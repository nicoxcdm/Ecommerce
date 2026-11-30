const express = require("express");
const { prisma } = require("../../db/prisma");
const { requireAuth, requireEcommerceAdmin } = require("../../middlewares/auth");
const { sendOrderStatusEmail } = require("../../utils/mailer");

const router = express.Router();

// GET /api/orders/my — Pedidos del usuario logueado
router.get("/my", requireAuth, async (req, res, next) => {
  try {
    const orders = await prisma.ecommerceOrder.findMany({
      where: {
        OR: [{ userId: req.user.id }, { buyerEmail: req.user.email }],
      },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(orders);
  } catch (err) {
    next(err);
  }
});

// GET /api/orders — Todos los pedidos (solo ADMIN / DIRECTORA)
router.get("/", requireAuth, requireEcommerceAdmin, async (_req, res, next) => {
  try {
    const orders = await prisma.ecommerceOrder.findMany({
      include: {
        items: true,
        user: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    res.json(orders);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/orders/:id/status — Actualizar estado y/o tracking (ADMIN / DIRECTORA)
router.patch("/:id/status", requireAuth, requireEcommerceAdmin, async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    if (Number.isNaN(orderId)) {
      return res.status(400).json({ error: "ID de orden inválido" });
    }

    const { status, trackingCode, shippingCarrier } = req.body || {};
    const allowedStatuses = ["PENDING", "PAID", "CANCELLED"];
    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ error: "Estado inválido" });
    }

    const existing = await prisma.ecommerceOrder.findUnique({ where: { id: orderId } });
    if (!existing) {
      return res.status(404).json({ error: "Pedido no encontrado" });
    }

    const updated = await prisma.ecommerceOrder.update({
      where: { id: orderId },
      data: {
        ...(status ? { status } : {}),
        ...(trackingCode !== undefined ? { trackingCode: String(trackingCode).trim() || null } : {}),
        ...(shippingCarrier ? { shippingCarrier: String(shippingCarrier).trim() } : {}),
      },
      include: { items: true },
    });

    const statusChanged = status && status !== existing.status;
    const trackingChanged =
      trackingCode !== undefined && String(trackingCode).trim() !== (existing.trackingCode || "");

    if ((statusChanged || trackingChanged) && updated.buyerEmail) {
      await sendOrderStatusEmail(updated.buyerEmail, {
        orderId: updated.id,
        status: updated.status,
        total: updated.total,
        trackingCode: updated.trackingCode,
        carrier: updated.shippingCarrier,
      });
    }

    res.json({ ok: true, order: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
