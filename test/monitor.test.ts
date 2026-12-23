import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sendMail = vi.hoisted(() => vi.fn());
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));

/* Gerçek bir sunucuya istek atılır, veritabanı demo modunun PGlite'ıdır. */
let server: Server;
let status = 200;
let hits = 0;
let query: typeof import("@/lib/db").query;
let runChecks: typeof import("@/lib/checks").runChecks;

beforeAll(async () => {
  server = createServer((_, response) => { hits += 1; response.writeHead(status, { location: "/x" }).end("{}"); });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  vi.stubEnv("API_URL", `http://localhost:${(server.address() as AddressInfo).port}/`);
  vi.stubEnv("GMAIL_USER", "monitor@example.com");
  vi.stubEnv("GMAIL_APP_PASSWORD", "x");
  vi.stubEnv("ALERT_EMAIL", "a@example.com, b@example.com");
  const config = await import("@/lib/config");
  config.projects.splice(0, config.projects.length, ...config.projects.filter(({ name }) => name === "api"));
  ({ query } = await import("@/lib/db"));
  ({ runChecks } = await import("@/lib/checks"));
}, 60_000);

afterAll(() => { server.close(); });

beforeEach(async () => {
  await query("delete from incidents");
  await query("delete from checks");
  await query("delete from backups");
  sendMail.mockReset().mockResolvedValue(undefined);
  status = 200;
  hits = 0;
});

/** Aradan zaman geçmiş gibi yapar. */
async function check() {
  await query("update last_run set started_at = '-infinity'");
  return runChecks({ retryAfterMs: 1 });
}
const subjects = () => sendMail.mock.calls.map(([mail]) => mail.subject);

describe("kontroller", () => {
  it("çalışan projede olay açmaz, e-posta atmaz", async () => {
    await check();
    expect(await query("select ok, error from checks")).toEqual([{ ok: true, error: null }]);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("bozulunca bir, düzelince bir e-posta atar", async () => {
    status = 503;
    await check();
    await check();
    expect(await query("select reason from incidents where ended_at is null")).toEqual([{ reason: "HTTP 503 döndü" }]);
    status = 200;
    await check();
    await check();
    expect(subjects()).toEqual(["api: sorun var", "api: sorun düzeldi"]);
    expect(sendMail.mock.calls[0][0].to).toEqual(["a@example.com", "b@example.com"]);
    expect(await query("select 1 from incidents where ended_at is null")).toEqual([]);
  });

  it("tek seferlik hatayı tekrar deneyerek geçer", async () => {
    status = 500;
    server.prependOnceListener("request", (_, response) => { response.on("finish", () => { status = 200; }); });
    await check();
    expect(hits).toBe(2);
    expect(await query("select ok from checks")).toEqual([{ ok: true }]);
  });

  it("yönlendirmeyi çalışıyor saymaz", async () => {
    status = 307;
    await check();
    expect(await query("select error from checks")).toEqual([{ error: "HTTP 307 döndü" }]);
  });

  it("e-posta gitmezse sonraki kontrolde yeniden dener", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    status = 503;
    sendMail.mockRejectedValueOnce(new Error("bağlantı yok"));
    await check();
    await check();
    expect(subjects()).toEqual(["api: sorun var", "api: sorun var"]);
  });

  it("art arda gelen isteklerde ikinci kez çalışmaz", async () => {
    await query("update last_run set started_at = '-infinity'");
    expect((await Promise.all([runChecks(), runChecks()])).sort()).toEqual([false, true]);
    expect(await runChecks()).toBe(false);
    expect(hits).toBe(1);
  });
});

describe("yedekler", () => {
  const report = { sources: [{ name: "auth", tables: 14, rows: 3, bytes: 100 }], copies: ["GitHub"], problems: [] as string[] };
  const reasons = () => query("select project, reason from incidents where ended_at is null");

  it("sorunlu yedekte olay açar, sorunsuz yedekte kapatır", async () => {
    const { saveBackup } = await import("@/lib/backups");
    await check();
    expect(await reasons()).toEqual([]);
    await saveBackup({ ...report, problems: ["auth: yedek alınamadı"] });
    await check();
    expect(await reasons()).toEqual([{ project: "backup", reason: "auth: yedek alınamadı" }]);
    await saveBackup(report);
    await check();
    expect(subjects()).toEqual(["backup: sorun var", "backup: sorun düzeldi"]);
  });

  it("sorun sürerken nedeni değişirse yeniden haber verir", async () => {
    const { saveBackup } = await import("@/lib/backups");
    await saveBackup({ ...report, problems: ["ikinci depoya konamadı"] });
    await check();
    await check();
    await query("update incidents set started_at = now() - interval '3 days', reason_at = now() - interval '3 days'");
    await saveBackup({ ...report, problems: ["auth: kayıtlar azaldı"] });
    await check();
    await check();
    expect(subjects()).toEqual(["backup: sorun var", "backup: sorun var"]);
    expect(await reasons()).toEqual([{ project: "backup", reason: "auth: kayıtlar azaldı" }]);
  });

  it("yedek gecikince olay açar", async () => {
    const { saveBackup } = await import("@/lib/backups");
    await saveBackup(report);
    await query("update backups set created_at = now() - interval '49 hours'");
    await check();
    expect(await reasons()).toEqual([{ project: "backup", reason: "48 saattir yedek alınmadı" }]);
  });

  it("yalnızca backup deposunun main dalından gelen imzalı isteği kabul eder", async () => {
    const { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } = await import("jose");
    const { isFromBackup } = await import("@/lib/backups");
    const { MONITOR_URL } = await import("@/lib/config");
    vi.stubEnv("BACKUP_REPO", "ben/backup");
    const real = await generateKeyPair("RS256");
    const fake = await generateKeyPair("RS256");
    const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(real.publicKey)), alg: "RS256" }] });
    const good = { repository: "ben/backup", ref: "refs/heads/main", iss: "https://token.actions.githubusercontent.com", aud: MONITOR_URL };
    const send = async (claims: object, key = real.privateKey, exp = "5m") =>
      isFromBackup(`Bearer ${await new SignJWT({ ...good, ...claims }).setProtectedHeader({ alg: "RS256" }).setExpirationTime(exp).sign(key)}`, keys);

    expect(await send({})).toBe(true);
    expect(await send({ repository: "baskasi/backup" })).toBe(false);
    expect(await send({ ref: "refs/heads/deneme" })).toBe(false);
    expect(await send({ aud: "https://baska.example" })).toBe(false);
    expect(await send({ iss: "https://evil.example" })).toBe(false);
    expect(await send({}, fake.privateKey)).toBe(false);
    expect(await send({}, real.privateKey, "-1m")).toBe(false);
    expect(await isFromBackup(null, keys)).toBe(false);
    vi.stubEnv("BACKUP_REPO", "");
    expect(await send({})).toBe(false);
  });

  it("bozuk raporu kabul etmez", async () => {
    const { parseReport } = await import("@/lib/backups");
    expect(parseReport(report)).toEqual(report);
    for (const bad of [null, "x", {}, { ...report, problems: [1] }, { ...report, sources: [{ name: "a", tables: -1, rows: 0, bytes: 0 }] }, { ...report, copies: Array(51).fill("a") }]) {
      expect(parseReport(bad)).toBeNull();
    }
  });
});

describe("yetki", () => {
  it("canlıda demo modu açılmaz", async () => {
    const { isDemoMode, missingSettings } = await import("@/lib/config");
    expect(isDemoMode()).toBe(true);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isDemoMode()).toBe(false);
    expect(missingSettings()).toContain("SESSION_SECRET");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
  });

  it("girişten sonra başka siteye yönlendirmez", async () => {
    const { safeNext } = await import("@/lib/oidc");
    expect(safeNext("/incidents?x=1")).toBe("/incidents?x=1");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "//[", null]) expect(safeNext(bad)).toBe("/");
  });
});

describe("süre yazısı", () => {
  it.each([[1, "1 dakika"], [60, "1 saat"], [185, "3 saat 5 dakika"], [1500, "1 gün 1 saat"]])("%i dakika", async (minutes, text) => {
    const { formatDuration } = await import("@/lib/format");
    expect(formatDuration(new Date(0), new Date(minutes * 60_000))).toBe(text);
  });
});
