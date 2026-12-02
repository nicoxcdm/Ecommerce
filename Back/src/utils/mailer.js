const nodemailer = require("nodemailer");

let transporter = null;

if (process.env.SMTP_HOST) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendVerificationEmail(email, code) {
  const subject = "Verificación de correo - E-Commerce Marcela Zelaya";
  const text = `Tu código de verificación es: ${code}`;
  const html = `
    <div style="font-family: sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #2563eb;">¡Te damos la bienvenida a la Tienda Marcela Zelaya!</h2>
      <p>Gracias por registrarte en el E-Commerce de Marcela Zelaya. Tu cuenta también es válida para la Plataforma.</p>
      <p>Tu código de verificación de 6 dígitos es:</p>
      <div style="background-color: #f3f4f6; padding: 15px; font-size: 24px; font-weight: bold; text-align: center; border-radius: 8px; letter-spacing: 4px; display: inline-block; min-width: 150px; margin: 10px 0; color: #1f2937;">
        ${code}
      </div>
      <p>Introduce este código en la pantalla de verificación para activar tu cuenta.</p>
      <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">Si no has solicitado este registro, puedes ignorar este correo.</p>
    </div>
  `;

  if (process.env.GMAIL_SCRIPT_URL) {
    try {
      await fetch(process.env.GMAIL_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: email,
          subject,
          text,
          html,
          name: "Escuela MZ",
        }),
      });
      return;
    } catch (err) {
      console.error("Error al enviar correo vía GMAIL_SCRIPT_URL:", err.message);
    }
  }

  if (!transporter) {
    console.warn("[MAILER] SMTP no configurado. El correo de verificación no pudo enviarse.");
    return;
  }

  const from = process.env.SMTP_FROM_AUTH || "Marcela Zelaya <no-reply@marcelazelaya.com>";
  try {
    await transporter.sendMail({ from, to: email, subject, text, html });
  } catch (err) {
    console.error("Error al enviar correo SMTP:", err.message);
  }
}

async function sendTrackingEmail(email, orderId, trackingCode, carrier) {
  const subject = `Tu pedido #${orderId} ya tiene código de seguimiento - Tienda Marcela Zelaya`;
  const text = `¡Hola! Tu pedido #${orderId} fue despachado por ${carrier}. Código de seguimiento: ${trackingCode}`;
  const html = `
    <div style="font-family: sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #A86B5A;">¡Tu pedido #${orderId} está en camino!</h2>
      <p>Despachamos tu compra a través de <strong>${carrier}</strong>.</p>
      <p>Tu código de seguimiento es:</p>
      <div style="background-color: #FBF7F4; padding: 14px 20px; font-size: 20px; font-weight: bold; text-align: center; border-radius: 8px; letter-spacing: 2px; border: 1px solid #ECDAD2; margin: 12px 0; color: #2B1E1A;">
        ${trackingCode}
      </div>
      <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">Gracias por comprar en Tienda Marcela Zelaya - Marcela Zelaya Estética.</p>
    </div>
  `;

  if (process.env.GMAIL_SCRIPT_URL) {
    try {
      await fetch(process.env.GMAIL_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: email, subject, text, html, name: "Tienda Marcela Zelaya" }),
      });
      return;
    } catch (err) {
      console.error("Error enviando tracking vía GMAIL_SCRIPT_URL:", err.message);
    }
  }

  if (!transporter) return;
  const from = process.env.SMTP_FROM_TIENDA || "Tienda Marcela Zelaya <no-reply-tienda@marcelazelaya.com>";
  try {
    await transporter.sendMail({ from, to: email, subject, text, html });
  } catch (err) {
    console.error("Error enviando tracking SMTP:", err.message);
  }
}

async function sendOrderStatusEmail(email, { orderId, status, total, trackingCode, carrier }) {
  if (!email) return;
  const statusLabels = {
    PAID: "Pago aprobado",
    PENDING: "Pendiente de pago",
    CANCELLED: "Pedido cancelado",
  };
  const label = statusLabels[status] || status;
  const subject = `Actualización de tu pedido #${orderId}: ${label} - Tienda Marcela Zelaya`;
  const trackingHtml = trackingCode
    ? `<p><strong>Código de seguimiento (${carrier || "Correo"}):</strong> <span style="font-size:16px;font-weight:bold;letter-spacing:1px;">${trackingCode}</span></p>`
    : "";
  const text = `Hola! Tu pedido #${orderId} cambió al estado: ${label}. Total: $${Number(total || 0).toLocaleString("es-AR")} ARS.${trackingCode ? ` Seguimiento: ${trackingCode}` : ""}`;
  const html = `
    <div style="font-family: sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #ECDAD2; border-radius: 10px;">
      <h2 style="color: #A86B5A;">Pedido #${orderId} — ${label}</h2>
      <p>Te informamos que tu pedido en <strong>Tienda Marcela Zelaya</strong> ahora se encuentra en estado: <strong>${label}</strong>.</p>
      <p><strong>Total:</strong> $${Number(total || 0).toLocaleString("es-AR")} ARS</p>
      ${trackingHtml}
      <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">Podés consultar tus pedidos en cualquier momento desde "Mis Pedidos" en Tienda Marcela Zelaya.</p>
    </div>
  `;

  if (process.env.GMAIL_SCRIPT_URL) {
    try {
      await fetch(process.env.GMAIL_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: email, subject, text, html, name: "Tienda Marcela Zelaya" }),
      });
      return;
    } catch (err) {
      console.error("Error enviando estado de pedido vía GMAIL_SCRIPT_URL:", err.message);
    }
  }

  if (!transporter) return;
  const from = process.env.SMTP_FROM_TIENDA || "Tienda Marcela Zelaya <no-reply-tienda@marcelazelaya.com>";
  try {
    await transporter.sendMail({ from, to: email, subject, text, html });
  } catch (err) {
    console.error("Error enviando estado de pedido SMTP:", err.message);
  }
}

async function sendInvoicePdfEmail(email, { fullNumber, total, cae }, pdfBuffer, filename) {
  if (!email || !transporter) return;
  const subject = `Factura Electrónica - Tienda Marcela Zelaya`;
  const text = `¡Hola! Adjuntamos tu comprobante ${fullNumber} por $${Number(total || 0).toLocaleString("es-AR")} ARS.${cae ? ` CAE: ${cae}` : ""}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #ECDAD2; border-radius: 12px; overflow: hidden; color: #2B1E1A;">
      <div style="background-color: #ad9468; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 19px;">Factura Electrónica - Tienda Marcela Zelaya</h2>
      </div>
      <div style="padding: 22px 24px; background-color: #FBF7F4;">
        <p style="margin-top: 0;">¡Gracias por tu compra! Adjuntamos tu comprobante en formato PDF:</p>
        <div style="background: #ffffff; border: 1px solid #ECDAD2; border-radius: 8px; padding: 14px; margin: 14px 0; font-size: 14px;">
          <p style="margin: 0 0 6px;"><strong>Comprobante:</strong> ${fullNumber}</p>
          <p style="margin: 0 0 6px;"><strong>Total:</strong> $${Number(total || 0).toLocaleString("es-AR")} ARS</p>
          ${cae ? `<p style="margin: 0;"><strong>CAE:</strong> ${cae}</p>` : ""}
        </div>
        <p style="font-size: 12px; color: #6b7280; margin-bottom: 0;">Marcela Zelaya Estética · Zuviría 381, Salta</p>
      </div>
    </div>
  `;

  const from = process.env.SMTP_FROM_TIENDA || "Tienda Marcela Zelaya <no-reply-tienda@marcelazelaya.com>";
  try {
    await transporter.sendMail({
      from,
      to: email,
      subject,
      text,
      html,
      attachments: [
        {
          filename: filename || "factura-mz.pdf",
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });
  } catch (err) {
    console.error("Error enviando factura PDF SMTP:", err.message);
  }
}

module.exports = { sendVerificationEmail, sendTrackingEmail, sendOrderStatusEmail, sendInvoicePdfEmail };
