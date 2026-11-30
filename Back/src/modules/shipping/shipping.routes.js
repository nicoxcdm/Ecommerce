const express = require("express");
const { prisma } = require("../../db/prisma");
const { requireAuth, requireEcommerceAdmin } = require("../../middlewares/auth");
const { sendTrackingEmail } = require("../../utils/mailer");

const router = express.Router();

function estimateByPostalCode(postalCode, totalWeightGrams) {
  const cp = Number(String(postalCode).replace(/\D/g, ""));
  const extraKg = Math.max(0, Math.ceil((totalWeightGrams - 1000) / 1000));
  const weightSurcharge = extraKg * 1200;

  let zone = "interior";
  let sucursalBase = 6200;
  let domicilioBase = 8900;
  let etaSucursal = "3 a 6 días hábiles";
  let etaDomicilio = "4 a 7 días hábiles";

  if (cp >= 1000 && cp <= 1999) {
    zone = "amba";
    sucursalBase = 4500;
    domicilioBase = 6500;
    etaSucursal = "2 a 4 días hábiles";
    etaDomicilio = "2 a 5 días hábiles";
  } else if (cp >= 6000 && cp <= 9999) {
    zone = "patagonia_norte";
    sucursalBase = 7800;
    domicilioBase = 10900;
    etaSucursal = "5 a 8 días hábiles";
    etaDomicilio = "5 a 9 días hábiles";
  }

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
    {
      id: "correo_sucursal",
      carrier: "Andreani / OCA",
      title: "Envío a sucursal de correo",
      description: "Retirás en la sucursal más cercana a tu código postal con tu DNI.",
      eta: etaSucursal,
      cost: sucursalBase + weightSurcharge,
      requiresAddress: true,
    },
    {
      id: "correo_domicilio",
      carrier: "Andreani / OCA",
      title: "Envío a domicilio",
      description: "Entrega en la puerta de tu domicilio con código de seguimiento.",
      eta: etaDomicilio,
      cost: domicilioBase + weightSurcharge,
      requiresAddress: true,
    },
  ];

  if (zone === "amba") {
    options.push({
      id: "moto_express",
      carrier: "Mensajería Express AMBA",
      title: "Envío rápido en moto (CABA / GBA)",
      description: "Entrega prioritaria en el día o siguiente hábil.",
      eta: "24 a 48 hs hábiles",
      cost: 7900 + Math.round(weightSurcharge * 0.5),
      requiresAddress: true,
    });
  }

  return options;
}

// POST /api/shipping/quote
router.post("/quote", async (req, res, next) => {
  try {
    const { postalCode, items = [] } = req.body || {};
    const cleanCp = String(postalCode || "").replace(/\D/g, "");

    if (!cleanCp || cleanCp.length < 4 || cleanCp.length > 4) {
      return res.status(400).json({ error: "Ingresá un código postal argentino válido de 4 dígitos (ej: 1425)." });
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
        (sum, i) => sum + (weightMap.get(Number(i.productId)) || 500) * Math.max(1, Number(i.quantity || 1)),
        0
      );
    }

    const options = estimateByPostalCode(cleanCp, totalWeightGrams);
    res.json({ postalCode: cleanCp, totalWeightGrams, options });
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
        updated.shippingCarrier || "Correo"
      );
    }

    res.json({ ok: true, order: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
