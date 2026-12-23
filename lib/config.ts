import "server-only";

/** Sondaki eğik çizgiyi atar; boş değer "tanımlı değil" sayılır. */
function address(value: string | undefined) {
  return value?.trim().replace(/\/+$/, "") || undefined;
}

export const MONITOR_URL = address(process.env.MONITOR_URL) ?? "http://localhost:3000";

export const authConfig = {
  url: address(process.env.AUTH_URL),
  clientId: process.env.AUTH_CLIENT_ID?.trim(),
  clientSecret: process.env.AUTH_CLIENT_SECRET?.trim(),
};

/** better-auth'un OpenID Connect adresi. */
export const AUTH_ISSUER = `${authConfig.url}/api/auth`;

export type Project = { name: string; healthUrl: string };

/** İzlenen projeler. Yeni proje eklemek için buraya bir satır, Vercel'e bir adres ekle. */
const candidates = [
  { name: "auth", url: authConfig.url, health: "/api/health" },
  { name: "gate", url: address(process.env.GATE_URL), health: "/gate/health" },
  { name: "api", url: address(process.env.API_URL), health: "/health" },
  { name: "web", url: address(process.env.WEB_URL), health: "/health" },
];

export const projects: Project[] = candidates
  .filter(({ url }) => url || isDemoMode())
  .map(({ name, url, health }) => ({ name, healthUrl: `${url ?? "http://demo.invalid"}${health}` }));

export const findProject = (name: string) => projects.find((project) => project.name === name);

/** Yedekleri alan GitHub deposu, ör. "kullanici/backup". Boşsa yedekler izlenmez. */
export const backupRepo = () => process.env.BACKUP_REPO?.trim() || undefined;
export const hasBackup = () => Boolean(backupRepo()) || isDemoMode();

export function sessionSecret() {
  const value = process.env.SESSION_SECRET?.trim();
  if (value && value.length >= 32) return value;
  throw new Error("SESSION_SECRET en az 32 karakter olmalı.");
}

/** Demo: hiçbir ayar yokken örnek veriyle deneme. Canlıda hiçbir zaman açılmaz. */
export function isDemoMode() {
  const isProduction = process.env.VERCEL ? process.env.VERCEL_ENV !== "preview" : process.env.NODE_ENV === "production";
  return !authConfig.url && !process.env.DATABASE_URL && !isProduction;
}

/** Eksik ayar varsa panel açılmaz. */
export function missingSettings() {
  if (isDemoMode()) return [];
  const settings = {
    MONITOR_URL: process.env.MONITOR_URL,
    AUTH_URL: authConfig.url,
    AUTH_CLIENT_ID: authConfig.clientId,
    AUTH_CLIENT_SECRET: authConfig.clientSecret,
    SESSION_SECRET: (process.env.SESSION_SECRET?.trim().length ?? 0) >= 32,
    DATABASE_URL: process.env.DATABASE_URL,
  };
  return Object.entries(settings).filter(([, value]) => !value).map(([name]) => name);
}

/** Haber e-postası. Ayarlardan biri eksikse null döner ve panel bunu söyler. */
export function mailSettings() {
  const user = process.env.GMAIL_USER?.trim();
  const password = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  const to = (process.env.ALERT_EMAIL ?? "").split(",").map((email) => email.trim()).filter(Boolean);
  return user && password && to.length > 0 ? { user, password, to } : null;
}
