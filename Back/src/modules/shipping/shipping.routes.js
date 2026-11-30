const express = require("express");
const { prisma } = require("../../db/prisma");
const { requireAuth, requireEcommerceAdmin } = require("../../middlewares/auth");
const { sendTrackingEmail } = require("../../utils/mailer");

const router = express.Router();

function getAndreaniConfig() {
  const user = (process.env.ANDREANI_USER || "").trim();
  const pass = (process.env.ANDREANI_PASS || "").trim();
  const clientNumber = (process.env.ANDREANI_CLIENT_NUMBER || "").trim();
  const contractDomicilio = (process.env.ANDREANI_CONTRACT_DOMICILIO || "").trim();
  const contractSucursal = (process.env.ANDREANI_CONTRACT_SUCURSAL || "").trim();
  const envMode = (process.env.ANDREANI_ENV || "sandbox").trim();
  const baseUrl =
    envMode === "production" ? "https://apis.andreani.com" : "https://apisqa.andreani.com";

  if (!user || !pass || !clientNumber || (!contractDomicilio && !contractSucursal)) {
    return null;
  }

  return { user, pass, clientNumber, contractDomicilio, contractSucursal, baseUrl };
}

async function getAndreaniToken(cfg) {
  const basic = Buffer.from(`${cfg.user}:${cfg.pass}`).toString("base64");
  const res = await fetch(`${cfg.baseUrl}/login`, {
    method: "GET",
    headers: { Authorization: `Basic ${basic}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`Andreani login falló (${res.status})`);
  }
  const token = res.headers.get("x-authorization-token");
  if (!token) {
    throw new Error("Andreani no devolvió x-authorization-token");
  }
  return token;
}

async function quoteAndreaniTarifa(cfg, token, { postalCode, contract, kilos }) {
  const params = new URLSearchParams({
    cpDestino: String(postalCode),
    contrato: String(contract),
    cliente: String(cfg.clientNumber),
    "bultos[0][kilos]": String(Math.max(0.1, Number(kilos.toFixed(2)))),
    "bultos[0][volumen]": "1000",
  });

  const res = await fetch(`${cfg.baseUrl}/v1/tarifas?${params.toString()}`, {
    method: "GET",
    headers: { "x-authorization-token": token },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  const totalConIva = Number(data?.tarifaConIva?.total);
  if (Number.isNaN(totalConIva) || totalConIva <= 0) return null;
  return Math.round(totalConIva);
}

function estimateFallbackByPostalCode(postalCode, totalWeightGrams) {
  const cp = Number(String(postalCode).replace(/\D/g, ""));
  const extraKg = Math.max(0, Math.ceil((totalWeightGrams - 1000) / 1000));
  const weightSurcharge = extraKg * 1200;

  let sucursalBase = 6200;
  let domicilioBase = 8900;
  let etaSucursal = "3 a 6 días hábiles";
  let etaDomicilio = "4 a 7 días hábiles";

  if (cp >= 1000 && cp <= 1999) {
    sucursalBase = 4500;
    domicilioBase = 6500;
    etaSucursal = "2 a 4 días hábiles";
    etaDomicilio = "2 a 5 días hábiles";
  } else if (cp >= 6000 && cp <= 9999) {
    sucursalBase = 7800;
    domicilioBase = 10900;
    etaSucursal = "5 a 8 días hábiles";
    etaDomicilio = "5 a 9 días hábiles";
  }

  return [
    {
      id: "retiro_local",
      carrier: "Retiro por local (Marcela Zelaya)",
      title: "Retiro en sucursal",
      description: "Sin costo. Te avisamos por correo cuando tu pedido esté listo.",
      eta: "Listo en 24 hs hábiles",
      cost: 0,
      requiresAddress: false,
    },
    {
      id: "correo_argentino_sucursal",
      carrier: "Correo Argentino",
      title: "Correo Argentino a sucursal",
      description: "Retirás en la sucursal de Correo Argentino más cercana a tu código postal con tu DNI.",
      eta: etaSucursal,
      cost: sucursalBase + weightSurcharge,
      requiresAddress: true,
    },
    {
      id: "correo_argentino_domicilio",
      carrier: "Correo Argentino",
      title: "Correo Argentino a domicilio",
      description: "Entrega en la puerta de tu domicilio con código de seguimiento.",
      eta: etaDomicilio,
      cost: domicilioBase + weightSurcharge,
      requiresAddress: true,
    },
  ];
}

// POST /api/shipping/quote
router.post("/quote", async (req, res, next) => {
  try {
    const { postalCode, items = [] } = req.body || {};
    const cleanCp = String(postalCode || "").replace(/\D/g, "");

    if (!cleanCp || cleanCp.length !== 4) {
      return res
        .status(400)
        .json({ error: "Ingresá un código postal argentino válido de 4 dígitos (ej: 1425)." });
    }

    let totalWeightGrams = 500;
    if (Array.isArray(items) && items.length > 0) {
      const ids = items.map((i) => Number(i.productId)).filter((id) => !Number.isNaN(id));
      const dbProducts = await prisma.ecommerceProduct.findMany({
        where: { id: { in: ids } },
        select: { id: true, weightGrams: true },
      });
      const weightMap = new Map(dbProducts.map((p) => [p.id, p.weightGrams || 500]));
      totalWeightGrams = items.reduce(
        (sum, i) =>
          sum + (weightMap.get(Number(i.productId)) || 500) * Math.max(1, Number(i.quantity || 1)),
        0
      );
    }

    const andreani = getAndreaniConfig();
    if (andreani) {
      try {
        const token = await getAndreaniToken(andreani);
        const kilos = totalWeightGrams / 1000;
        const options = [
          {
            id: "retiro_local",
            carrier: "Retiro por local (Marcela Zelaya)",
            title: "Retiro en sucursal",
            description: "Sin costo. Te avisamos por correo cuando tu pedido esté listo.",
            eta: "Listo en 24 hs hábiles",
            cost: 0,
            requiresAddress: false,
          },
        ];

        if (andreani.contractSucursal) {
          const costSuc = await quoteAndreaniTarifa(andreani, token, {
            postalCode: cleanCp,
            contract: andreani.contractSucursal,
            kilos,
          });
          if (costSuc) {
            options.push({
              id: "andreani_sucursal",
              carrier: "Andreani",
              title: "Andreani a sucursal",
              description: "Retirás en la sucursal Andreani más cercana con tu DNI.",
              eta: "3 a 6 días hábiles",
              cost: costSuc,
              requiresAddress: true,
            });
          }
        }

        if (andreani.contractDomicilio) {
          const costDom = await quoteAndreaniTarifa(andreani, token, {
            postalCode: cleanCp,
            contract: andreani.contractDomicilio,
            kilos,
          });
          if (costDom) {
            options.push({
              id: "andreani_domicilio",
              carrier: "Andreani",
              title: "Andreani a domicilio",
              description: "Entrega en la puerta de tu domicilio con código de seguimiento.",
              eta: "3 a 6 días hábiles",
              cost: costDom,
              requiresAddress: true,
            });
          }
        }

        if (options.length > 1) {
          return res.json({ postalCode: cleanCp, totalWeightGrams, provider: "andreani", options });
        }
      } catch (err) {
        console.warn("[ANDREANI] Error cotizando en vivo, usando estimado:", err.message);
      }
    }

    const options = estimateFallbackByPostalCode(cleanCp, totalWeightGrams);
    res.json({ postalCode: cleanCp, totalWeightGrams, provider: "estimated", options });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/shipping/orders/:id/tracking (ADMIN / DIRECTORA)
router.patch("/orders/:id/tracking", requireAuth, requireEcommerceAdmin, async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    const { trackingCode, shippingCarrier } = req.body || {};

    if (Number.isNaN(orderId)) {
      return res.status(400).json({ error: "ID de orden inválido" });
    }
    if (!trackingCode || !String(trackingCode).trim()) {
      return res.status(400).json({ error: "El código de seguimiento es obligatorio" });
    }

    const updated = await prisma.ecommerceOrder.update({
      where: { id: orderId },
      data: {
        trackingCode: String(trackingCode).trim(),
        ...(shippingCarrier ? { shippingCarrier: String(shippingCarrier).trim() } : {}),
      },
    });

    if (updated.buyerEmail) {
      await sendTrackingEmail(
        updated.buyerEmail,
        updated.id,
        updated.trackingCode,
        updated.shippingCarrier || "Correo Argentino"
      );
    }

    res.json({ ok: true, order: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
