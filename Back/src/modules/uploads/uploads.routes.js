const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const multer = require("multer");
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
const { requireAuth, requireEcommerceAdmin } = require("../../middlewares/auth");
const { env } = require("../../config/env");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Solo se permiten archivos de imagen (JPG, PNG, WEBP, etc.)"));
    }
  },
});

function getR2Client() {
  const accountId = (process.env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucket = (process.env.R2_BUCKET_NAME || "").trim();
  const publicUrl = (process.env.R2_PUBLIC_URL || "").trim().replace(/\/$/, "");

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    return null;
  }

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });

  return { client, bucket, publicUrl };
}

// POST /api/uploads/product-images (ADMIN / DIRECTORA)
router.post(
  "/product-images",
  requireAuth,
  requireEcommerceAdmin,
  upload.array("images", 6),
  async (req, res, next) => {
    try {
      const files = req.files || [];
      if (files.length === 0) {
        return res.status(400).json({ error: "No se recibieron imágenes" });
      }

      const r2 = getR2Client();
      const urls = [];

      for (const file of files) {
        const ext = (path.extname(file.originalname || ".jpg") || ".jpg").toLowerCase();
        const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;

        if (r2) {
          const key = `ecommerce/products/${uniqueName}`;
          await r2.client.send(
            new PutObjectCommand({
              Bucket: r2.bucket,
              Key: key,
              Body: file.buffer,
              ContentType: file.mimetype || "image/jpeg",
            })
          );
          urls.push(`${r2.publicUrl}/${key}`);
        } else {
          const uploadDir = path.join(__dirname, "../../../uploads/products");
          fs.mkdirSync(uploadDir, { recursive: true });
          fs.writeFileSync(path.join(uploadDir, uniqueName), file.buffer);
          const base = (env.backendPublicUrl || "").replace(/\/$/, "");
          urls.push(`${base}/uploads/products/${uniqueName}`);
        }
      }

      res.status(201).json({ urls, storage: r2 ? "r2" : "local" });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
