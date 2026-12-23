import { readFile, unlink } from "node:fs/promises";
import { basename, extname } from "node:path";
import { randomBytes } from "node:crypto";
import type { Response } from "express";
import multer from "multer";
import { query } from "./db.js";
import { env } from "./env.js";
import { join } from "node:path";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function ensureUploadDir() {
  // Files are stored in PostgreSQL. The directory remains for older local uploads.
}

function extensionFor(file: Express.Multer.File) {
  const ext = extname(file.originalname).toLowerCase();
  return [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
}

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.has(file.mimetype)) {
      cb(new Error("unsupported_type"));
      return;
    }
    cb(null, true);
  },
});

export async function saveUpload(file: Express.Multer.File) {
  const id = `${Date.now()}-${randomBytes(8).toString("hex")}${extensionFor(file)}`;
  await query(`INSERT INTO dong_files (id, mime, bytes) VALUES ($1, $2, $3)`, [id, file.mimetype, file.buffer]);
  return id;
}

export async function removeUpload(filename: string | null | undefined) {
  if (!filename || filename !== basename(filename)) return;
  await query(`DELETE FROM dong_files WHERE id = $1`, [filename]);
  await unlink(join(env.uploadDir, filename)).catch(() => undefined);
}

export async function sendStoredFile(res: Response, filename: string) {
  if (!filename || filename !== basename(filename)) return false;
  const stored = await query<{ mime: string; bytes: Buffer }>(`SELECT mime, bytes FROM dong_files WHERE id = $1`, [filename]);
  const row = stored.rows[0];
  if (row) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", row.mime);
    res.send(row.bytes);
    return true;
  }
  try {
    const bytes = await readFile(join(env.uploadDir, filename));
    res.setHeader("Cache-Control", "private, no-store");
    res.send(bytes);
    return true;
  } catch {
    return false;
  }
}
