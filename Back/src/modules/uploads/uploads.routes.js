const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const multer = require("multer");
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
const { requireAuth, requireEcommerceAdmin } = require("../../middlewares/auth");
const { env } = require("../../config/env");

const router = express.Router();

// Detectar tipo real de imagen por magic bytes (no confiar solo en Content-Type o extensión)
function detectImageSignature(buffer) {
  if (!buffer || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: ".jpg", mime: "image/jpeg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: ".png", mime: "image/png" };
  }
  // GIF: 47 49 46 38
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38
  ) {
    return { ext: ".gif", mime: "image/gif" };
  }
  // WEBP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { ext: ".webp", mime: "image/webp" };
  }
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (file.mimetype && allowed.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error("Solo se permiten imágenes JPG, PNG, WEBP o GIF (sin SVG ni scripts)."));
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
        const detected = detectImageSignature(file.buffer);
        if (!detected) {
          return res.status(400).json({
            error: "Archivo rechazado: el contenido real no corresponde a una imagen válida (JPG/PNG/WEBP/GIF).",
          });
        }

        const uniqueName = `${Date.now()}-${crypto.randomBytes(12).toString("hex")}${detected.ext}`;

        if (r2) {
          const key = `ecommerce/products/${uniqueName}`;
          await r2.client.send(
            new PutObjectCommand({
              Bucket: r2.bucket,
              Key: key,
              Body: file.buffer,
              ContentType: detected.mime,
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
