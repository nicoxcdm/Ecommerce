const express = require("express");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const { env } = require("./config/env");
const { errorHandler } = require("./middlewares/errorHandler");

const authRoutes = require("./modules/auth/auth.routes");
const categoriesRoutes = require("./modules/categories/categories.routes");
const laboratoriesRoutes = require("./modules/laboratories/laboratories.routes");
const productsRoutes = require("./modules/products/products.routes");
const paymentsRoutes = require("./modules/payments/payments.routes");
const assistantRoutes = require("./modules/assistant/assistant.routes");
const uploadsRoutes = require("./modules/uploads/uploads.routes");
const shippingRoutes = require("./modules/shipping/shipping.routes");

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const allowed = [
        env.frontendOrigin,
        "http://localhost:5173",
        "http://localhost:5174",
        "https://localhost:5173",
      ].filter(Boolean);
      if (allowed.includes(origin) || /\.vercel\.app$/.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(morgan("dev"));
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "ecommerce-mz-back" });
});

app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

app.use("/api/auth", authRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/laboratories", laboratoriesRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/payments", paymentsRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/uploads", uploadsRoutes);
app.use("/api/shipping", shippingRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});

app.use(errorHandler);

module.exports = { app };
