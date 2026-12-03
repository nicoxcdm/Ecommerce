require("dotenv").config();
const { PrismaClient } = require("@prisma/client");

async function ensureEcommerceSchema(externalPrisma) {
  const prisma = externalPrisma || new PrismaClient();
  const shouldDisconnect = !externalPrisma;

  try {
    const statements = [
      `DO $$ BEGIN CREATE TYPE "EcommerceOrderStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,

      `CREATE TABLE IF NOT EXISTS "EcommerceCategory" (
        "id" SERIAL NOT NULL,
        "name" TEXT NOT NULL,
        "slug" TEXT NOT NULL,
        "description" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "EcommerceCategory_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "EcommerceCategory_name_key" ON "EcommerceCategory"("name")`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "EcommerceCategory_slug_key" ON "EcommerceCategory"("slug")`,

      `CREATE TABLE IF NOT EXISTS "EcommerceLaboratory" (
        "laboratorio_id" SERIAL NOT NULL,
        "name" TEXT NOT NULL,
        "slug" TEXT NOT NULL,
        "description" TEXT,
        "logoUrl" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "EcommerceLaboratory_pkey" PRIMARY KEY ("laboratorio_id")
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "EcommerceLaboratory_name_key" ON "EcommerceLaboratory"("name")`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "EcommerceLaboratory_slug_key" ON "EcommerceLaboratory"("slug")`,

      `CREATE TABLE IF NOT EXISTS "EcommerceProduct" (
        "id" SERIAL NOT NULL,
        "product_id" TEXT,
        "name" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "price" DOUBLE PRECISION NOT NULL,
        "listPrice" DOUBLE PRECISION,
        "imageUrl" TEXT NOT NULL,
        "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
        "stock" INTEGER NOT NULL DEFAULT 10,
        "weightGrams" INTEGER NOT NULL DEFAULT 500,
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "categoryId" INTEGER,
        "laboratorio_id" INTEGER,
        "createdById" INTEGER,
        CONSTRAINT "EcommerceProduct_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE INDEX IF NOT EXISTS "EcommerceProduct_product_id_idx" ON "EcommerceProduct"("product_id")`,
      `CREATE INDEX IF NOT EXISTS "EcommerceProduct_categoryId_idx" ON "EcommerceProduct"("categoryId")`,
      `CREATE INDEX IF NOT EXISTS "EcommerceProduct_laboratorio_id_idx" ON "EcommerceProduct"("laboratorio_id")`,
      `CREATE INDEX IF NOT EXISTS "EcommerceProduct_isActive_idx" ON "EcommerceProduct"("isActive")`,

      `CREATE TABLE IF NOT EXISTS "EcommerceReview" (
        "id" SERIAL NOT NULL,
        "productId" INTEGER NOT NULL,
        "userId" INTEGER NOT NULL,
        "rating" INTEGER NOT NULL,
        "comment" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "EcommerceReview_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE INDEX IF NOT EXISTS "EcommerceReview_productId_idx" ON "EcommerceReview"("productId")`,
      `CREATE INDEX IF NOT EXISTS "EcommerceReview_userId_idx" ON "EcommerceReview"("userId")`,

      `CREATE TABLE IF NOT EXISTS "EcommerceOrder" (
        "id" SERIAL NOT NULL,
        "userId" INTEGER,
        "buyerEmail" TEXT,
        "total" DOUBLE PRECISION NOT NULL,
        "currency" TEXT NOT NULL DEFAULT 'ARS',
        "status" "EcommerceOrderStatus" NOT NULL DEFAULT 'PENDING',
        "paymentProvider" TEXT NOT NULL DEFAULT 'PAYWAY',
        "paywayPaymentId" TEXT,
        "mpPreferenceId" TEXT,
        "mpPaymentId" TEXT,
        "shippingMethod" TEXT,
        "shippingCarrier" TEXT,
        "shippingCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
        "shippingPostalCode" TEXT,
        "shippingAddress" TEXT,
        "shippingCity" TEXT,
        "shippingProvince" TEXT,
        "trackingCode" TEXT,
        "billingIvaCondition" TEXT NOT NULL DEFAULT 'CONSUMIDOR_FINAL',
        "billingInvoiceType" TEXT NOT NULL DEFAULT 'FACTURA_B',
        "billingName" TEXT,
        "billingCuit" TEXT,
        "invoiceFullNumber" TEXT,
        "invoiceCae" TEXT,
        "invoiceCaeDueDate" TEXT,
        "invoiceAfipStatus" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "EcommerceOrder_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE INDEX IF NOT EXISTS "EcommerceOrder_userId_idx" ON "EcommerceOrder"("userId")`,
      `CREATE INDEX IF NOT EXISTS "EcommerceOrder_status_idx" ON "EcommerceOrder"("status")`,

      `CREATE TABLE IF NOT EXISTS "EcommerceOrderItem" (
        "id" SERIAL NOT NULL,
        "orderId" INTEGER NOT NULL,
        "productId" INTEGER NOT NULL,
        "productName" TEXT NOT NULL,
        "quantity" INTEGER NOT NULL,
        "unitPrice" DOUBLE PRECISION NOT NULL,
        CONSTRAINT "EcommerceOrderItem_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE INDEX IF NOT EXISTS "EcommerceOrderItem_orderId_idx" ON "EcommerceOrderItem"("orderId")`,

      `ALTER TABLE "EcommerceProduct" ADD COLUMN IF NOT EXISTS "weightGrams" INTEGER NOT NULL DEFAULT 500`,
      `ALTER TABLE "EcommerceProduct" ADD COLUMN IF NOT EXISTS "ivaRate" DOUBLE PRECISION NOT NULL DEFAULT 21`,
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

    const defaultCategories = [
      ["Laboratorios", "laboratorios", "Productos de laboratorios dermatológicos y cosmiátricos"],
      ["Aparatología", "aparatologia", "Equipos profesionales de estética y aparatología"],
      ["Cosméticos", "cosmeticos", "Cosmética profesional de uso en gabinete y domiciliario"],
      ["Cuidado Corporal", "cuidado-corporal", "Tratamientos y productos para cuidado corporal"],
      ["Cuidado Facial", "cuidado-facial", "Limpieza, hidratación y activos para rostro"],
      ["Insumos", "insumos", "Descartables e insumos esenciales para estética"],
    ];

    for (const [name, slug, description] of defaultCategories) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "EcommerceCategory" ("name", "slug", "description") VALUES ($1, $2, $3) ON CONFLICT ("slug") DO NOTHING`,
        name,
        slug,
        description
      );
    }

    const defaultLabs = [
      ["MIRA DROR", "mira-dror"],
      ["BUSTOS", "bustos"],
      ["GENERICO", "generico"],
      ["MORO", "moro"],
      ["ESPECIFICOS", "especificos"],
    ];

    for (const [name, slug] of defaultLabs) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "EcommerceLaboratory" ("name", "slug") VALUES ($1, $2) ON CONFLICT ("slug") DO NOTHING`,
        name,
        slug
      );
    }

    console.log("Tablas y columnas de E-Commerce verificadas correctamente (sin tocar tablas de Plataforma ni Control Stock).");
  } finally {
    if (shouldDisconnect) {
      await prisma.$disconnect();
    }
  }
}

if (require.main === module) {
  ensureEcommerceSchema().catch((e) => {
    console.error("Error asegurando tablas/columnas:", e);
    process.exit(1);
  });
}

module.exports = { ensureEcommerceSchema };
