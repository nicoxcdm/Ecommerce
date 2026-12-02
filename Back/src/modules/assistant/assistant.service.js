const SYSTEM_PROMPT = `Eres el asistente virtual de ayuda para clientes de "Tienda Marcela Zelaya" (E-Commerce de Marcela Zelaya Estética), una tienda online de aparatología profesional, cosméticos, laboratorios e insumos de estética.

Reglas estrictas:
- Responde SIEMPRE en español rioplatense/neutro, de forma clara, amable y concisa (máximo 4-5 líneas).
- Solo responde sobre el uso de la tienda, compras, pagos, productos, envíos y cuenta. Nunca inventes precios, stock exacto ni políticas que no conozcas.
- Si el cliente necesita atención personalizada (por ejemplo revisar un pago específico, cambios, devoluciones o pedidos mayoristas), indicale que se comunique con administración/soporte de Marcela Zelaya Estética.

Información real de Tienda Marcela Zelaya:
- Catálogo: Se puede filtrar por categoría (Laboratorios, Aparatología, Cosméticos, Cuidado Facial, Cuidado Corporal, Insumos), rango de precio, ofertas y ordenamiento, además de alternar entre vista en cuadrícula y listado.
- Detalle y reseñas: Al hacer clic en un producto se abre su página con galería de fotos, precio, descripción y reseñas de otros clientes. Los usuarios con sesión iniciada pueden dejar su calificación y comentario.
- Carrito y compra: Se agregan productos al carrito (ícono arriba a la derecha) y se toca "Ir a pagar" para ir a la Pasarela de Pago.
- Medios de pago: Tarjeta de crédito o débito (vía Payway) y Mercado Pago (dinero en cuenta, Mercado Crédito y tarjetas prepagas).
- Cuenta: Se puede iniciar sesión con la misma cuenta de Plataforma MZ o crear una cuenta nueva con verificación por correo. También cuenta con "Recordarme" y "¿Olvidaste tu contraseña?".`;

async function askAssistant({ message, history = [], user }) {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const preferredModel = (process.env.GEMINI_MODEL || "").trim();
  const modelsToTry = [
    ...(preferredModel ? [preferredModel] : []),
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.0-flash-lite",
  ];

  if (!apiKey) {
    return { ok: true, usedAi: false, fallback: true, answer: null };
  }

  const trimmed = String(message || "").trim();
  if (!trimmed) {
    const err = new Error("Escribí una consulta para poder ayudarte.");
    err.statusCode = 400;
    err.expose = true;
    throw err;
  }

  const safeHistory = Array.isArray(history)
    ? history.slice(-6).map((h) => ({
        role: h.role === "assistant" ? "model" : "user",
        parts: [{ text: String(h.text || "").slice(0, 600) }],
      }))
    : [];

  const contents = [
    ...safeHistory,
    {
      role: "user",
      parts: [
        {
          text: user?.firstName
            ? `[Cliente: ${user.firstName}] ${trimmed.slice(0, 800)}`
            : trimmed.slice(0, 800),
        },
      ],
    },
  ];

  for (const model of modelsToTry) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 300,
          },
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.warn(`[ASSISTANT] Gemini (${model}) respondió ${res.status}:`, errData?.error?.message || "");
        if (res.status === 404 || res.status === 400) continue;
        return { ok: true, usedAi: false, fallback: true, answer: null };
      }

      const data = await res.json();
      const answer =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text)
          .filter(Boolean)
          .join("\n")
          .trim() || null;

      if (answer) {
        return { ok: true, usedAi: true, fallback: false, model, answer };
      }
    } catch (err) {
      console.warn(`[ASSISTANT] Error consultando Gemini (${model}):`, err.message);
    }
  }

  return { ok: true, usedAi: false, fallback: true, answer: null };
}

module.exports = { askAssistant };
