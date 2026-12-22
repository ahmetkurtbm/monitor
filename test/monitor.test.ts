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
    expect(subjects()).toEqual(["api çalışmıyor", "api yeniden çalışıyor"]);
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
    expect(subjects()).toEqual(["api çalışmıyor", "api çalışmıyor"]);
  });

  it("art arda gelen isteklerde ikinci kez çalışmaz", async () => {
    await query("update last_run set started_at = '-infinity'");
    expect((await Promise.all([runChecks(), runChecks()])).sort()).toEqual([false, true]);
    expect(await runChecks()).toBe(false);
    expect(hits).toBe(1);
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
