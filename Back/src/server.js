const { app } = require("./app");
const { env } = require("./config/env");
const { prisma } = require("./config/prisma");
const { ensureEcommerceSchema } = require("../prisma/ensureSchema");

ensureEcommerceSchema(prisma).catch((err) => {
  console.error("[E-Commerce MZ Back] Error verificando esquema inicial:", err.message);
});

app.listen(env.port, () => {
  console.log(`[E-Commerce MZ Back] Servidor corriendo en http://localhost:${env.port}`);
});
