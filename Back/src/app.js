const express = require("express");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const { env } = require("./config/env");
const { errorHandler } = require("./middlewares/errorHandler");
const {
  apiLimiter,
  authLimiter,
  checkoutLimiter,
  assistantLimiter,
} = require("./middlewares/rateLimiters");

const authRoutes = require("./modules/auth/auth.routes");
const categoriesRoutes = require("./modules/categories/categories.routes");
const laboratoriesRoutes = require("./modules/laboratories/laboratories.routes");
const productsRoutes = require("./modules/products/products.routes");
const paymentsRoutes = require("./modules/payments/payments.routes");
const assistantRoutes = require("./modules/assistant/assistant.routes");
const uploadsRoutes = require("./modules/uploads/uploads.routes");
const shippingRoutes = require("./modules/shipping/shipping.routes");
const ordersRoutes = require("./modules/orders/orders.routes");

const app = express();

// Confiar en proxy inverso (Render) para IP real y HTTPS
app.set("trust proxy", 1);
app.disable("x-powered-by");

// Forzar HTTPS en producción
app.use((req, res, next) => {
  if (env.nodeEnv === "production" && req.headers["x-forwarded-proto"] === "http") {
    return res.redirect(301, `https://${req.headers.host}${req.url}`);
  }
  next();
});

// Bloquear acceso a archivos ocultos o sensibles (.env, .git, .bak, etc.)
app.use((req, res, next) => {
  if (/\/(\.env|\.git|\.htaccess|.*\.bak|.*\.sql)/i.test(req.path)) {
    return res.status(403).json({ error: "Acceso denegado" });
  }
  next();
});

// Headers de seguridad (Helmet + Permissions-Policy)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    noSniff: true,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  })
);

app.use((_req, res, next) => {
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), interest-cohort=()"
  );
  next();
});

// CORS restringido solo a dominios autorizados
const allowedOrigins = new Set(
  [
    env.frontendOrigin,
    "https://marcelazelaya.com",
    "https://www.marcelazelaya.com",
    "https://tienda.marcelazelaya.com",
    "https://ecommercemz.vercel.app",
    "https://ecommerce-nu-cyan-29.vercel.app",
    ...(env.nodeEnv !== "production"
      ? ["http://localhost:5173", "http://localhost:5174", "https://localhost:5173"]
      : []),
  ].filter(Boolean)
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origen no permitido por CORS"), false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

if (env.nodeEnv !== "production") {
  app.use(morgan("dev"));
}

app.use(express.json({ limit: "1mb" }));

// Rate limiting global de API
app.use("/api", apiLimiter);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "ecommerce-mz-back" });
});

// Archivos subidos locales (solo lectura, sin ejecución de scripts)
app.use(
  "/uploads",
  (_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'");
    next();
  },
  express.static(path.join(__dirname, "../uploads"))
);

app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/laboratories", laboratoriesRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/payments", checkoutLimiter, paymentsRoutes);
app.use("/api/assistant", assistantLimiter, assistantRoutes);
app.use("/api/uploads", uploadsRoutes);
app.use("/api/shipping", shippingRoutes);
app.use("/api/orders", ordersRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});

const { ensureEcommerceSchema } = require("../prisma/ensureSchema");

app.use((err, req, res, next) => {
  if (err && err.code === "P2021") {
    ensureEcommerceSchema().catch((e) =>
      console.error("[AUTO-HEAL] Error recreando tablas E-Commerce:", e.message)
    );
  }
  next(err);
});

app.use(errorHandler);

module.exports = { app };
