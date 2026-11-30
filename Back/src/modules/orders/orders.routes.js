const express = require("express");
const { prisma } = require("../../db/prisma");
const { env } = require("../../config/env");
const { requireAuth, requireEcommerceAdmin } = require("../../middlewares/auth");
const { sendOrderStatusEmail, sendInvoicePdfEmail } = require("../../utils/mailer");
const { generateInvoicePdfBuffer, buildPdfFilename } = require("../../services/pdf.service");
const {
  getCompanyConfig,
  formatFullNumber,
  authorizeInvoice,
  buildAfipQrUrl,
} = require("../../services/afip.service");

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

// POST /api/orders/:id/cancel — Cliente cancela pedido pendiente o solicita devolución (Arrepentimiento)
router.post("/:id/cancel", requireAuth, async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    if (Number.isNaN(orderId)) {
      return res.status(400).json({ error: "ID de orden inválido" });
    }

    const order = await prisma.ecommerceOrder.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) {
      return res.status(404).json({ error: "Pedido no encontrado" });
    }

    const isOwner = order.userId === req.user.id || order.buyerEmail === req.user.email;
    if (!isOwner) {
      return res.status(403).json({ error: "No tenés permiso sobre este pedido" });
    }

    if (order.status === "CANCELLED") {
      return res.status(400).json({ error: "Este pedido ya está cancelado" });
    }

    if (order.status === "PENDING") {
      const updated = await prisma.ecommerceOrder.update({
        where: { id: orderId },
        data: { status: "CANCELLED" },
        include: { items: true },
      });
      if (updated.buyerEmail) {
        await sendOrderStatusEmail(updated.buyerEmail, {
          orderId: updated.id,
          status: "CANCELLED",
          total: updated.total,
        });
      }
      return res.json({ ok: true, cancelled: true, order: updated, message: "Pedido cancelado correctamente." });
    }

    // Si ya está PAID: registrar solicitud de devolución (Botón de Arrepentimiento) y avisar a administración
    const adminEmail = (process.env.SMTP_USER || "").trim();
    if (adminEmail) {
      await sendOrderStatusEmail(adminEmail, {
        orderId: order.id,
        status: `SOLICITUD DE DEVOLUCIÓN (${order.buyerEmail || "Cliente"})`,
        total: order.total,
        trackingCode: order.paywayPaymentId || order.mpPaymentId || null,
        carrier: order.paymentProvider || "PAYWAY",
      });
    }

    return res.json({
      ok: true,
      requested: true,
      message:
        "Recibimos tu solicitud de devolución / arrepentimiento. Administración procesará el reembolso a tu medio de pago y te avisaremos por correo.",
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/refund — Admin aprueba devolución automática (Payway / Mercado Pago) y repone stock
router.post("/:id/refund", requireAuth, requireEcommerceAdmin, async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    if (Number.isNaN(orderId)) {
      return res.status(400).json({ error: "ID de orden inválido" });
    }

    const order = await prisma.ecommerceOrder.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) {
      return res.status(404).json({ error: "Pedido no encontrado" });
    }
    if (order.status !== "PAID") {
      return res.status(400).json({ error: "Solo se pueden reembolsar pedidos en estado Pagado" });
    }

    let gatewayRefunded = false;

    if (order.paymentProvider === "PAYWAY" && order.paywayPaymentId && env.paywayPrivateKey) {
      const pwRes = await fetch(`${env.paywayBaseUrl}/payments/${order.paywayPaymentId}/refunds`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: env.paywayPrivateKey,
        },
        body: JSON.stringify({}),
      });
      if (!pwRes.ok) {
        const errData = await pwRes.json().catch(() => ({}));
        return res.status(400).json({
          error: `Payway no pudo procesar la devolución: ${errData?.message || pwRes.status}`,
        });
      }
      gatewayRefunded = true;
    } else if (order.paymentProvider === "MERCADOPAGO" && order.mpPaymentId && env.mercadoPagoAccessToken) {
      const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${order.mpPaymentId}/refunds`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.mercadoPagoAccessToken}`,
        },
        body: JSON.stringify({}),
      });
      if (!mpRes.ok) {
        const errData = await mpRes.json().catch(() => ({}));
        return res.status(400).json({
          error: `Mercado Pago no pudo procesar la devolución: ${errData?.message || mpRes.status}`,
        });
      }
      gatewayRefunded = true;
    }

    const updated = await prisma.ecommerceOrder.update({
      where: { id: orderId },
      data: { status: "CANCELLED" },
      include: { items: true },
    });

    // Reponer stock automáticamente
    for (const item of order.items) {
      await prisma.ecommerceProduct.update({
        where: { id: item.productId },
        data: { stock: { increment: item.quantity } },
      });
    }

    if (updated.buyerEmail) {
      await sendOrderStatusEmail(updated.buyerEmail, {
        orderId: updated.id,
        status: "CANCELLED",
        total: updated.total,
      });
    }

    res.json({
      ok: true,
      gatewayRefunded,
      order: updated,
      message: gatewayRefunded
        ? "Devolución aprobada en la pasarela, stock repuesto y cliente notificado."
        : "Pedido cancelado, stock repuesto y cliente notificado (sin ID de pasarela para refund automático).",
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/:id/invoice — Emitir Factura electrónica AFIP / ARCA (WSAA + WSFEv1)
router.post("/:id/invoice", requireAuth, requireEcommerceAdmin, async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    if (Number.isNaN(orderId)) {
      return res.status(400).json({ error: "ID de orden inválido" });
    }

    const order = await prisma.ecommerceOrder.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) {
      return res.status(404).json({ error: "Pedido no encontrado" });
    }
    if (order.invoiceCae) {
      return res.status(400).json({ error: `Este pedido ya fue facturado (${order.invoiceFullNumber})` });
    }

    const company = getCompanyConfig();
    const type = order.billingInvoiceType || "FACTURA_B";
    const total = Number(order.total || 0);
    const subtotal = Number((total / 1.21).toFixed(2));
    const ivaAmount = Number((total - subtotal).toFixed(2));

    const invoiceInput = {
      type,
      pointOfSale: company.puntoVenta,
      number: order.id,
      issueDate: new Date(),
      clientCuit: order.billingCuit || "0",
      clientIva: order.billingIvaCondition || "CONSUMIDOR_FINAL",
      subtotal,
      ivaAmount,
      total,
    };

    const afipRes = await authorizeInvoice(invoiceInput);
    const finalNumber = afipRes.afipNumber || order.id;
    const fullNumber = formatFullNumber(type, company.puntoVenta, finalNumber);

    const updated = await prisma.ecommerceOrder.update({
      where: { id: orderId },
      data: {
        invoiceFullNumber: fullNumber,
        invoiceCae: afipRes.cae || null,
        invoiceCaeDueDate: afipRes.caeDueDate || null,
        invoiceAfipStatus: afipRes.status || null,
      },
      include: { items: true },
    });

    const qrUrl = buildAfipQrUrl({
      ...invoiceInput,
      number: finalNumber,
      cae: afipRes.cae,
    });

    // Generar PDF de la factura y enviarlo adjunto por correo al cliente
    if (updated.buyerEmail) {
      try {
        const pdfInvoice = {
          type,
          pointOfSale: company.puntoVenta,
          number: finalNumber,
          fullNumber,
          issueDate: invoiceInput.issueDate,
          clientName: updated.billingName || "CONSUMIDOR FINAL",
          clientCuit: updated.billingCuit || "",
          clientIva: updated.billingIvaCondition || "CONSUMIDOR_FINAL",
          clientAddress: updated.shippingAddress || "",
          paymentMethod: updated.paymentProvider || "PAYWAY",
          subtotal,
          ivaAmount,
          total,
          cae: afipRes.cae,
          caeDueDate: afipRes.caeDueDate,
          items: (updated.items || []).map((it) => ({
            description: it.productName,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            subtotal: it.unitPrice * it.quantity,
          })),
        };
        const pdfBuffer = await generateInvoicePdfBuffer(pdfInvoice);
        const filename = buildPdfFilename(pdfInvoice);
        await sendInvoicePdfEmail(
          updated.buyerEmail,
          { fullNumber, total, cae: afipRes.cae },
          pdfBuffer,
          filename
        );
      } catch (pdfErr) {
        console.warn("[INVOICE PDF] No se pudo enviar PDF por mail:", pdfErr.message);
      }
    }

    res.json({
      ok: true,
      order: updated,
      afip: {
        status: afipRes.status,
        fullNumber,
        cae: afipRes.cae,
        caeDueDate: afipRes.caeDueDate,
        qrUrl,
        error: afipRes.error || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
