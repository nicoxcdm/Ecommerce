const fs = require('fs');
const https = require('https');
const forge = require('node-forge');

// Helper HTTPS compatible con OpenSSL 3 / Node 20+ para servidores AFIP (DH key legacy)
function afipSoapPost(url, soapAction, xml) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: 'POST',
        ciphers: 'DEFAULT@SECLEVEL=1',
        headers: {
          'Content-Type': 'text/xml; charset=utf-8',
          SOAPAction: soapAction,
          'Content-Length': Buffer.byteLength(xml, 'utf8'),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            text: async () => data,
          });
        });
      }
    );
    req.on('error', reject);
    req.write(xml);
    req.end();
  });
}

// Servicio AFIP / ARCA real (WSAA + WSFEv1) + Generador de QR oficial RG 4892/2020
const FISCAL_TYPES = {
  FACTURA_A: { code: 1, label: 'FACTURA A', short: 'FA A', letter: 'A' },
  NOTA_DEBITO_A: { code: 2, label: 'NOTA DE DEBITO A', short: 'ND A', letter: 'A' },
  NOTA_CREDITO_A: { code: 3, label: 'NOTA DE CREDITO A', short: 'NC A', letter: 'A' },
  FACTURA_B: { code: 6, label: 'FACTURA B', short: 'FA B', letter: 'B' },
  NOTA_DEBITO_B: { code: 7, label: 'NOTA DE DEBITO B', short: 'ND B', letter: 'B' },
  NOTA_CREDITO_B: { code: 8, label: 'NOTA DE CREDITO B', short: 'NC B', letter: 'B' },
  FACTURA_C: { code: 11, label: 'FACTURA C', short: 'FA C', letter: 'C' },
  NOTA_DEBITO_C: { code: 12, label: 'NOTA DE DEBITO C', short: 'ND C', letter: 'C' },
  NOTA_CREDITO_C: { code: 13, label: 'NOTA DE CREDITO C', short: 'NC C', letter: 'C' },
  REMITO: { code: 0, label: 'REMITO', short: 'RM-R', letter: 'X' },
  PRESUPUESTO: { code: 0, label: 'PRESUPUESTO', short: 'PR-P', letter: 'X' },
};

const ENDPOINTS = {
  homologacion: {
    wsaa: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms',
    wsfe: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx',
  },
  produccion: {
    wsaa: 'https://wsaa.afip.gov.ar/ws/services/LoginCms',
    wsfe: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx',
  },
};

// Cache en memoria del Ticket de Acceso (TA) para evitar rechazos de WSAA por pedido duplicado
let cachedTA = null; // { env, token, sign, expirationTime }

function getCompanyConfig() {
  return {
    razonSocial: process.env.AFIP_RAZON_SOCIAL || 'CENTRO ZELAYA - DE MARCELA ZELAYA',
    cuit: (process.env.AFIP_CUIT || '27258615508').replace(/\D/g, ''),
    cuitFormatted: '27-25861550-8',
    domicilio: process.env.AFIP_DOMICILIO || 'ZUVIRIA 381 - (4400) SALTA - CAPITAL',
    condicionIva: process.env.AFIP_CONDICION_IVA || 'Responsable Inscripto',
    puntoVenta: Number(process.env.AFIP_PUNTO_VENTA) || 4,
    env: (process.env.AFIP_ENV || 'homologacion').toLowerCase(),
  };
}

function formatFullNumber(type, pointOfSale, number) {
  const meta = FISCAL_TYPES[type] || FISCAL_TYPES.FACTURA_B;
  const pv = String(pointOfSale).padStart(4, '0');
  const num = String(number).padStart(8, '0');
  if (type === 'PRESUPUESTO' || type === 'REMITO') {
    return `${meta.short}-${pv}-${num}`;
  }
  return `${meta.short} ${pv} ${num}`;
}

function isFiscalType(type) {
  return (FISCAL_TYPES[type]?.code || 0) > 0;
}

function decodePemEnv(value) {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.includes('-----BEGIN')) return trimmed.replace(/\\n/g, '\n');
  // Soporta base64 (ideal para variables de entorno en Render)
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
    if (decoded.includes('-----BEGIN')) return decoded;
  } catch {}
  return trimmed;
}

function loadCertificates() {
  let certPem = decodePemEnv(process.env.AFIP_CERT_CONTENT);
  let keyPem = decodePemEnv(process.env.AFIP_KEY_CONTENT);

  if (!certPem && process.env.AFIP_CERT_PATH && fs.existsSync(process.env.AFIP_CERT_PATH)) {
    certPem = fs.readFileSync(process.env.AFIP_CERT_PATH, 'utf8');
  }
  if (!keyPem && process.env.AFIP_KEY_PATH && fs.existsSync(process.env.AFIP_KEY_PATH)) {
    keyPem = fs.readFileSync(process.env.AFIP_KEY_PATH, 'utf8');
  }

  if (!certPem || !keyPem) return null;
  return { certPem, keyPem };
}

function extractXmlTag(xml, tag) {
  const re = new RegExp(`<[^>]*${tag}[^>]*>([\\s\\S]*?)<\\/[^>]*${tag}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : null;
}

function unescapeXml(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

// 1. Firma TRA con PKCS#7/CMS usando node-forge (100% JS, compatible con Render Linux y Windows)
function buildSignedTraCms(certPem, keyPem, service = 'wsfe') {
  const now = new Date();
  const genTime = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
  const expTime = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
  const uniqueId = Math.floor(now.getTime() / 1000);

  const traXml = `<?xml version="1.0" encoding="UTF-8"?>
<loginTicketRequest version="1.0">
  <header>
    <uniqueId>${uniqueId}</uniqueId>
    <generationTime>${genTime}</generationTime>
    <expirationTime>${expTime}</expirationTime>
  </header>
  <service>${service}</service>
</loginTicketRequest>`;

  const cert = forge.pki.certificateFromPem(certPem);
  const privateKey = forge.pki.privateKeyFromPem(keyPem);

  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(traXml, 'utf8');
  p7.addCertificate(cert);
  p7.addSigner({
    key: privateKey,
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date() },
    ],
  });
  p7.sign();

  const derBytes = forge.asn1.toDer(p7.toAsn1()).getBytes();
  return Buffer.from(derBytes, 'binary').toString('base64');
}

// 2. Obtener Ticket de Acceso (Token + Sign) desde WSAA con cache
async function getWsaaTicket(env, certs) {
  const now = Date.now();
  if (cachedTA && cachedTA.env === env && cachedTA.expirationTime - 5 * 60 * 1000 > now) {
    return cachedTA;
  }

  const cmsBase64 = buildSignedTraCms(certs.certPem, certs.keyPem, 'wsfe');
  const soapBody = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:wsaa="http://wsaa.view.sua.dvadac.desein.afip.gov">
  <soapenv:Header/>
  <soapenv:Body>
    <wsaa:loginCms>
      <wsaa:in0>${cmsBase64}</wsaa:in0>
    </wsaa:loginCms>
  </soapenv:Body>
</soapenv:Envelope>`;

  const url = ENDPOINTS[env]?.wsaa || ENDPOINTS.homologacion.wsaa;
  const resp = await afipSoapPost(url, '""', soapBody);

  const text = await resp.text();
  if (!resp.ok) {
    const fault = extractXmlTag(text, 'faultstring') || text.slice(0, 300);
    throw new Error(`WSAA Error: ${fault}`);
  }

  const loginCmsReturn = unescapeXml(extractXmlTag(text, 'loginCmsReturn'));
  const token = extractXmlTag(loginCmsReturn, 'token');
  const sign = extractXmlTag(loginCmsReturn, 'sign');
  const expStr = extractXmlTag(loginCmsReturn, 'expirationTime');

  if (!token || !sign) {
    throw new Error('WSAA no devolvio token/sign validos');
  }

  cachedTA = {
    env,
    token,
    sign,
    expirationTime: expStr ? new Date(expStr).getTime() : now + 10 * 60 * 60 * 1000,
  };
  return cachedTA;
}

// 3. Consultar ultimo comprobante autorizado en WSFEv1
async function getLastAuthorizedNumber(env, ta, cuit, ptoVta, cbteTipo) {
  const soapBody = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="http://ar.gov.afip.dif.FEV1/">
  <soapenv:Header/>
  <soapenv:Body>
    <ar:FECompUltimoAutorizado>
      <ar:Auth>
        <ar:Token>${ta.token}</ar:Token>
        <ar:Sign>${ta.sign}</ar:Sign>
        <ar:Cuit>${cuit}</ar:Cuit>
      </ar:Auth>
      <ar:PtoVta>${ptoVta}</ar:PtoVta>
      <ar:CbteTipo>${cbteTipo}</ar:CbteTipo>
    </ar:FECompUltimoAutorizado>
  </soapenv:Body>
</soapenv:Envelope>`;

  const url = ENDPOINTS[env]?.wsfe || ENDPOINTS.homologacion.wsfe;
  const resp = await afipSoapPost(url, '"http://ar.gov.afip.dif.FEV1/FECompUltimoAutorizado"', soapBody);

  const text = await resp.text();
  const nro = extractXmlTag(text, 'CbteNro');
  return nro ? Number(nro) : 0;
}

// 4. Solicitar CAE real via FECAESolicitar en WSFEv1
async function requestRealCae(env, ta, company, invoice) {
  const meta = FISCAL_TYPES[invoice.type];
  const cbteTipo = meta.code;
  const ptoVta = invoice.pointOfSale;
  const cuit = company.cuit;

  const lastNro = await getLastAuthorizedNumber(env, ta, cuit, ptoVta, cbteTipo);
  const cbteNro = lastNro + 1;

  const cleanDoc = String(invoice.clientCuit || '').replace(/\D/g, '');
  let docTipo = 99; // Consumidor Final sin identificar
  let docNro = 0;
  if (cleanDoc.length === 11 && cleanDoc !== '00000000000') {
    docTipo = 80; // CUIT
    docNro = Number(cleanDoc);
  } else if (cleanDoc.length >= 7 && cleanDoc.length <= 8) {
    docTipo = 96; // DNI
    docNro = Number(cleanDoc);
  }

  const dt = new Date(invoice.issueDate);
  const cbteFch = `${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}`;

  const impTotal = Number(invoice.total.toFixed(2));
  const impNeto = Number(invoice.subtotal.toFixed(2));
  const impIVA = Number((impTotal - impNeto).toFixed(2));

  // Condicion IVA receptor (RG 5616)
  const ivaReceptorMap = {
    RESPONSABLE_INSCRIPTO: 1,
    EXENTO: 4,
    CONSUMIDOR_FINAL: 5,
    MONOTRIBUTO: 6,
  };
  const condicionIVAReceptorId = ivaReceptorMap[invoice.clientIva] || 5;

  const ivaBlock =
    cbteTipo !== 11 && cbteTipo !== 12 && cbteTipo !== 13
      ? `<ar:Iva>
          <ar:AlicIva>
            <ar:Id>5</ar:Id>
            <ar:BaseImp>${impNeto.toFixed(2)}</ar:BaseImp>
            <ar:Importe>${impIVA.toFixed(2)}</ar:Importe>
          </ar:AlicIva>
        </ar:Iva>`
      : '';

  const soapBody = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="http://ar.gov.afip.dif.FEV1/">
  <soapenv:Header/>
  <soapenv:Body>
    <ar:FECAESolicitar>
      <ar:Auth>
        <ar:Token>${ta.token}</ar:Token>
        <ar:Sign>${ta.sign}</ar:Sign>
        <ar:Cuit>${cuit}</ar:Cuit>
      </ar:Auth>
      <ar:FeCAEReq>
        <ar:FeCabReq>
          <ar:CantReg>1</ar:CantReg>
          <ar:PtoVta>${ptoVta}</ar:PtoVta>
          <ar:CbteTipo>${cbteTipo}</ar:CbteTipo>
        </ar:FeCabReq>
        <ar:FeDetReq>
          <ar:FECAEDetRequest>
            <ar:Concepto>1</ar:Concepto>
            <ar:DocTipo>${docTipo}</ar:DocTipo>
            <ar:DocNro>${docNro}</ar:DocNro>
            <ar:CbteDesde>${cbteNro}</ar:CbteDesde>
            <ar:CbteHasta>${cbteNro}</ar:CbteHasta>
            <ar:CbteFch>${cbteFch}</ar:CbteFch>
            <ar:ImpTotal>${impTotal.toFixed(2)}</ar:ImpTotal>
            <ar:ImpTotConc>0.00</ar:ImpTotConc>
            <ar:ImpNeto>${cbteTipo === 11 ? impTotal.toFixed(2) : impNeto.toFixed(2)}</ar:ImpNeto>
            <ar:ImpOpEx>0.00</ar:ImpOpEx>
            <ar:ImpTrib>0.00</ar:ImpTrib>
            <ar:ImpIVA>${cbteTipo === 11 ? '0.00' : impIVA.toFixed(2)}</ar:ImpIVA>
            <ar:MonId>PES</ar:MonId>
            <ar:MonCotiz>1</ar:MonCotiz>
            <ar:CondicionIVAReceptorId>${condicionIVAReceptorId}</ar:CondicionIVAReceptorId>
            ${ivaBlock}
          </ar:FECAEDetRequest>
        </ar:FeDetReq>
      </ar:FeCAEReq>
    </ar:FECAESolicitar>
  </soapenv:Body>
</soapenv:Envelope>`;

  const url = ENDPOINTS[env]?.wsfe || ENDPOINTS.homologacion.wsfe;
  const resp = await afipSoapPost(url, '"http://ar.gov.afip.dif.FEV1/FECAESolicitar"', soapBody);

  const text = await resp.text();
  const resultado = extractXmlTag(text, 'Resultado');
  const cae = extractXmlTag(text, 'CAE');
  const caeFchVto = extractXmlTag(text, 'CAEFchVto');

  if (resultado === 'A' && cae) {
    return {
      status: env === 'produccion' ? 'AUTORIZADO' : 'HOMOLOGACION',
      cae,
      caeDueDate: caeFchVto,
      afipNumber: cbteNro,
      error: null,
    };
  }

  const errMsg = extractXmlTag(text, 'Msg') || extractXmlTag(text, 'faultstring') || 'Comprobante rechazado por AFIP/ARCA';
  return {
    status: 'ERROR',
    cae: null,
    caeDueDate: null,
    afipNumber: null,
    error: errMsg,
  };
}

// Genera URL oficial del QR de AFIP/ARCA (RG 4892/2020)
function buildAfipQrUrl(invoice) {
  if (!invoice.cae || !isFiscalType(invoice.type)) return null;
  const company = getCompanyConfig();
  const meta = FISCAL_TYPES[invoice.type];
  const dateObj = new Date(invoice.issueDate);
  const fecha = dateObj.toISOString().slice(0, 10);
  const cleanClientDoc = String(invoice.clientCuit || '0').replace(/\D/g, '');
  const tipoDocRec = cleanClientDoc.length === 11 && cleanClientDoc !== '00000000000' ? 80 : 99;
  const nroDocRec = tipoDocRec === 80 ? Number(cleanClientDoc) : 0;

  const payload = {
    ver: 1,
    fecha,
    cuit: Number(company.cuit),
    ptoVta: invoice.pointOfSale,
    tipoCmp: meta.code,
    nroCmp: invoice.number,
    importe: Number(invoice.total.toFixed(2)),
    moneda: 'PES',
    ctz: 1,
    tipoDocRec,
    nroDocRec,
    tipoCodAut: 'E',
    codAut: Number(invoice.cae),
  };

  const base64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
  return `https://www.afip.gob.ar/fe/qr/?p=${base64}`;
}

// Autoriza comprobante en AFIP/ARCA:
// - Si hay certificados (.crt/.key por path o env), conecta REAL a WSAA + WSFEv1.
// - Si no hay certificados configurados todavia, cae en simulacion segura para desarrollo local.
async function authorizeInvoice(invoice) {
  if (!isFiscalType(invoice.type)) {
    return { status: 'NO_FISCAL', cae: null, caeDueDate: null, error: null };
  }

  const company = getCompanyConfig();
  const certs = loadCertificates();

  if (!certs) {
    const due = new Date(invoice.issueDate);
    due.setDate(due.getDate() + 10);
    return {
      status: 'SIMULACION',
      cae: `76${String(Date.now()).slice(-12)}`,
      caeDueDate: due.toISOString().slice(0, 10).replace(/-/g, ''),
      error: null,
    };
  }

  try {
    const env = company.env === 'produccion' ? 'produccion' : 'homologacion';
    const ta = await getWsaaTicket(env, certs);
    return await requestRealCae(env, ta, company, invoice);
  } catch (err) {
    console.error('AFIP/ARCA Error:', err);
    return {
      status: 'ERROR',
      cae: null,
      caeDueDate: null,
      error: err.message || 'Error de comunicacion con AFIP/ARCA',
    };
  }
}

module.exports = {
  FISCAL_TYPES,
  getCompanyConfig,
  formatFullNumber,
  isFiscalType,
  buildAfipQrUrl,
  authorizeInvoice,
};
