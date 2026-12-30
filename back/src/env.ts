import { config } from "dotenv";
import { resolve } from "node:path";
import { normalizePhone } from "./phone.js";

config({ path: resolve(process.cwd(), ".env") });

export const env = {
  databaseUrl: process.env.DATABASE_URL ?? "postgres://127.0.0.1:5432/dakhl",
  port: Number(process.env.PORT ?? 4000),
  sessionSecret: process.env.SESSION_SECRET ?? "dakhl-local-dev-secret",
  adminPhone: normalizePhone(process.env.ADMIN_PHONE ?? "") ?? "",
  welcomePhone: process.env.WELCOME_PHONE?.trim(),
  welcomeMessage: process.env.WELCOME_MESSAGE?.trim(),
  adminPassword: process.env.ADMIN_PASSWORD ?? "",
  uploadDir: resolve(process.cwd(), process.env.UPLOAD_DIR ?? "./uploads"),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
  appOrigin: (process.env.APP_ORIGIN ?? process.env.CORS_ORIGIN ?? "http://localhost:3000").replace(/\/$/, ""),
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY ?? "",
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  vapidSubject: process.env.VAPID_SUBJECT ?? "",
  cronSecret: process.env.CRON_SECRET ?? "",
};
