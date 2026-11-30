const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { FISCAL_TYPES, getCompanyConfig, buildAfipQrUrl, isFiscalType } = require('./afip.service');

function formatMoney(n) {
  return Number(n || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateAR(d) {
  const dt = new Date(d);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatTimeAR(d) {
  const dt = new Date(d);
  return dt.toTimeString().slice(0, 8);
}

const IVA_LABELS = {
  CONSUMIDOR_FINAL: 'Consumidor Final',
  RESPONSABLE_INSCRIPTO: 'Resp. Inscripto',
  MONOTRIBUTO: 'Monotributo',
  EXENTO: 'Exento',
};

const PAY_SHORT = {
  EFECTIVO: 'EFECTIVO',
  TRANSFERENCIA: 'TRANSFERENCIA',
  DEBITO: 'DEBITO',
  CREDITO: 'CREDITO',
  MERCADO_PAGO: 'MERCADO PAGO',
  PAYWAY: 'PAYWAY',
  CUENTA_CORRIENTE: 'CTA CTE',
  OTRO: 'OTRO',
};

/**
 * Genera PDF en formato Media Hoja A4 (A5 apaisado: 595 x 420 pt),
 * replicando el diseno real de Centro Zelaya / Macross con mejoras de alineacion y QR oficial.
 */
async function generateInvoicePdfBuffer(invoice) {
  const company = getCompanyConfig();
  const meta = FISCAL_TYPES[invoice.type] || FISCAL_TYPES.FACTURA_B;
  const fiscal = isFiscalType(invoice.type);
  const qrUrl = buildAfipQrUrl(invoice);

  let qrBuffer = null;
  if (qrUrl) {
    qrBuffer = await QRCode.toBuffer(qrUrl, { margin: 1, width: 120 });
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [595.28, 419.53], // A5 apaisado (exactamente media hoja A4)
      margins: { top: 24, bottom: 20, left: 28, right: 28 },
    });

    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = 595.28;
    const left = 28;
    const right = pageW - 28;

    // Linea superior
    doc.moveTo(left, 22).lineTo(right, 22).lineWidth(1).strokeColor('#2B1E1A').stroke();

    // Encabezado Izquierdo: Datos Centro Zelaya
    doc.fillColor('#2B1E1A').font('Helvetica-BoldOblique').fontSize(12).text('CENTRO ZELAYA', left, 28);
    doc.font('Helvetica-Bold').fontSize(9).text('DE MARCELA ZELAYA', left, 43);
    doc.font('Helvetica').fontSize(8.5)
      .text(`CUIT: ${company.cuitFormatted}`, left, 56)
      .text('ZUVIRIA 381', left, 68)
      .text('(4400) - SALTA - CAPITAL', left, 80);

    // Centro: Tipo de Comprobante + QR AFIP
    doc.font('Helvetica-Bold').fontSize(12).text(meta.label, 215, 28, { width: 145, align: 'center' });
    if (qrBuffer) {
      doc.image(qrBuffer, 260, 44, { width: 52, height: 52 });
    }

    // Encabezado Derecho: Fechas, Numero y CAE
    const rightColX = 365;
    const rightColW = right - rightColX;
    doc.font('Helvetica-Bold').fontSize(8.5)
      .text(`Fecha Comp: ${formatDateAR(invoice.issueDate)}`, rightColX, 28, { width: rightColW, align: 'right' })
      .text(`Fecha Ped: ${formatDateAR(invoice.orderDate || invoice.issueDate)}`, rightColX, 41, { width: rightColW, align: 'right' });

    doc.font('Helvetica-Bold').fontSize(9)
      .text(`${formatTimeAR(invoice.issueDate)} - ${invoice.fullNumber}`, rightColX, 55, { width: rightColW, align: 'right' });

    if (fiscal && invoice.cae) {
      doc.font('Helvetica').fontSize(8)
        .text(`CAE: ${invoice.cae}`, rightColX, 70, { width: rightColW, align: 'right' })
        .text(`Venc.: ${invoice.caeDueDate || '-'}`, rightColX, 81, { width: rightColW, align: 'right' });
    }

    // Separador cliente
    doc.moveTo(left, 100).lineTo(right, 100).lineWidth(0.7).strokeColor('#4E3B34').stroke();

    // Datos del Cliente
    doc.font('Helvetica-Bold').fontSize(8.5).text('Señor/es: ', left, 107, { continued: true })
      .font('Helvetica').text((invoice.clientName || 'CONSUMIDOR FINAL').toUpperCase());

    doc.font('Helvetica-Bold').fontSize(8.5).text('Domicilio: ', left, 120, { continued: true })
      .font('Helvetica').text((invoice.clientAddress || '-').toUpperCase());

    doc.font('Helvetica-Bold').fontSize(8.5).text('CUIT: ', left, 133, { continued: true })
      .font('Helvetica').text(invoice.clientCuit || '00-00000000-0');

    // Centro cliente: Condicion IVA y Condicion de Venta
    doc.font('Helvetica-Bold').fontSize(8.5)
      .text(IVA_LABELS[invoice.clientIva] || 'Consumidor Final', 210, 133, { width: 130, align: 'center' })
      .text(invoice.saleCondition || 'Contado', 350, 133, { width: 90, align: 'center' });

    // Derecha cliente: Medio de pago y CC
    doc.font('Helvetica-Bold').fontSize(8.5)
      .text(`[${PAY_SHORT[invoice.paymentMethod] || invoice.paymentMethod}]`, rightColX, 107, { width: rightColW, align: 'right' });
    const ccText = invoice.client?.balance !== undefined ? `[CC: $ ${formatMoney(invoice.client.balance)}]` : '[CC: s/informe]';
    doc.font('Helvetica').fontSize(8)
      .text(ccText, rightColX, 120, { width: rightColW, align: 'right' });

    // Cabecera de Tabla
    const tableTop = 152;
    doc.moveTo(left, tableTop).lineTo(right, tableTop).lineWidth(0.8).strokeColor('#2B1E1A').stroke();
    doc.font('Helvetica-Bold').fontSize(8.5)
      .text('Cantidad', left, tableTop + 5, { width: 55 })
      .text('Descripción', left + 60, tableTop + 5, { width: 295 })
      .text('Precio U', left + 360, tableTop + 5, { width: 85, align: 'right' })
      .text('Importe', left + 450, tableTop + 5, { width: 89, align: 'right' });
    doc.moveTo(left, tableTop + 18).lineTo(right, tableTop + 18).lineWidth(0.6).strokeColor('#2B1E1A').stroke();

    // Filas de items
    let y = tableTop + 24;
    const items = invoice.items || [];
    doc.font('Helvetica').fontSize(8.5);
    for (const item of items) {
      if (y > 340) break;
      doc.text(String(item.quantity), left, y, { width: 55 })
        .text(`- ${String(item.description).toUpperCase()}`, left + 60, y, { width: 295 })
        .text(formatMoney(item.unitPrice), left + 360, y, { width: 85, align: 'right' })
        .text(formatMoney(item.subtotal), left + 450, y, { width: 89, align: 'right' });
      y += 15;
    }

    // Pie: Transparencia Fiscal (Ley 27.743) + Total
    const footerY = 358;
    doc.moveTo(left, footerY).lineTo(right, footerY).lineWidth(0.8).strokeColor('#2B1E1A').stroke();

    if (fiscal) {
      doc.font('Helvetica').fontSize(7.5).fillColor('#53403A')
        .text('Transparencia Fiscal (Ley 27.743)', left, footerY + 6)
        .text(`IVA Contenido: $ ${formatMoney(invoice.ivaAmount)}`, left, footerY + 17)
        .text(`Otros Imp.: $ ${formatMoney(invoice.otherTaxes || 0)}`, left, footerY + 27);
      if (invoice.type === 'FACTURA_A' && invoice.clientIva === 'MONOTRIBUTO') {
        doc.fontSize(6.5).text(
          'El crédito fiscal discriminado sólo podrá ser computado a efectos del Régimen Ley 27.618.',
          left,
          footerY + 37,
          { width: 300 }
        );
      }
    } else {
      doc.font('Helvetica-Oblique').fontSize(7.5).fillColor('#53403A')
        .text('Documento no válido como factura', left, footerY + 14);
    }

    doc.font('Helvetica-Bold').fontSize(13).fillColor('#2B1E1A')
      .text(`Total: $ ${formatMoney(invoice.total)}`, 330, footerY + 12, { width: right - 330, align: 'right' });

    doc.end();
  });
}

function buildPdfFilename(invoice) {
  const dt = new Date(invoice.issueDate || Date.now());
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const safeClient = String(invoice.clientName || 'consumidor-final')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'cliente';
  return `factura-${safeClient}-${dd}-${mm}-${yyyy}.pdf`;
}

module.exports = { generateInvoicePdfBuffer, buildPdfFilename };
