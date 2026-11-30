require("dotenv").config();
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function ensureEcommerceColumns() {
  const statements = [
    `ALTER TABLE "EcommerceProduct" ADD COLUMN IF NOT EXISTS "weightGrams" INTEGER NOT NULL DEFAULT 500`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "paymentProvider" TEXT NOT NULL DEFAULT 'PAYWAY'`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "paywayPaymentId" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "shippingMethod" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "shippingCarrier" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "shippingCost" DOUBLE PRECISION NOT NULL DEFAULT 0`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "shippingPostalCode" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "shippingAddress" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "shippingCity" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "shippingProvince" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "trackingCode" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "billingIvaCondition" TEXT NOT NULL DEFAULT 'CONSUMIDOR_FINAL'`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "billingInvoiceType" TEXT NOT NULL DEFAULT 'FACTURA_B'`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "billingName" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "billingCuit" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "invoiceFullNumber" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "invoiceCae" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "invoiceCaeDueDate" TEXT`,
    `ALTER TABLE "EcommerceOrder" ADD COLUMN IF NOT EXISTS "invoiceAfipStatus" TEXT`,
  ];

  for (const sql of statements) {
    await prisma.$executeRawUnsafe(sql);
  }
  console.log("Columnas de E-Commerce verificadas correctamente (sin tocar tablas de Plataforma ni Control Stock).");
}

ensureEcommerceColumns()
  .catch((e) => {
    console.error("Error asegurando columnas:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
