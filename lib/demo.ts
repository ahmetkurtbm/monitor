import "server-only";
import type { LogLine, Point, RequestSummary, Span, Traffic } from "@/lib/telemetry";

/* Ayar yapılmadan açılan yerel demo için uydurma veriler. Aynı girdi hep aynı sayıyı verir. */

const ROUTES: Record<string, string[]> = {
  auth: ["GET /login", "POST /api/auth/[...all]", "GET /api/auth/oauth2/userinfo"],
  gate: ["GET /", "GET /gate/login", "GET /gate/callback"],
  api: ["GET /api/notes", "POST /api/notes", "GET /api/public/announcements"],
  web: ["GET /", "GET /notes", "GET /announcements"],
};
const routesOf = (project: string) => ROUTES[project] ?? ROUTES.web;

function random(seed: string) {
  let hash = 2166136261;
  for (const letter of seed) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

function wave(seed: string, minutes: number, base: number): Point[] {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  return Array.from({ length: 120 }, (_, i) => {
    const time = now - ((119 - i) * minutes * 60_000) / 119;
    return { time, value: base * (1 + 0.4 * Math.sin(i / 14 + random(seed) * 6) + 0.25 * random(`${seed}${i}`)) };
  });
}

const total = (points: Point[], minutes: number) => (points.reduce((sum, point) => sum + point.value, 0) / points.length) * minutes;

export function demoTraffic(project: string, minutes: number): Traffic {
  const requestSeries = wave(`${project}r`, minutes, 4 + random(project) * 8);
  const errorSeries = requestSeries.map(({ time }, i) => ({ time, value: random(`${project}e${i}`) > 0.93 ? 1 : 0 }));
  const latencySeries = wave(`${project}l`, minutes, 120 + random(project) * 120);
  const requests = Math.round(total(requestSeries, minutes));
  const errors = Math.round(total(errorSeries, minutes));
  return {
    requests, errors, p50: latencySeries[60].value * 0.4, p95: latencySeries[60].value, requestSeries, errorSeries, latencySeries,
    routes: routesOf(project).map((name, i) => ({ name, requests: Math.round(requests * [0.55, 0.3, 0.15][i]), errors: i === 1 ? errors : 0 })),
  };
}

const requestId = (project: string, i: number) => [0, 1, 2, 3].map((part) => Math.floor(random(`${project}${i}${part}`) * 0xffffffff).toString(16).padStart(8, "0")).join("");
const hasFailed = (project: string, i: number) => random(`${project}f${i}`) > 0.85;

export function demoRequests(project: string, minutes: number, errorsOnly: boolean): RequestSummary[] {
  return Array.from({ length: 40 }, (_, i) => i).filter((i) => !errorsOnly || hasFailed(project, i)).slice(0, 20).map((i) => ({
    id: requestId(project, i), name: routesOf(project)[i % 3], startedAt: new Date(Date.now() - (i * minutes * 60_000) / 45), durationMs: 40 + random(`${project}d${i}`) * 400,
  }));
}

export function demoRequest(id: string): Span[] {
  const total = 60 + random(id) * 400;
  const span = (spanId: string, parentId: string | null, name: string, start: number, duration: number): Span =>
    ({ id: spanId, parentId, name, startMs: start * total, durationMs: duration * total, isError: false, attributes: { "demo": "evet" } });
  return [span("a", null, "GET /notes", 0, 1), span("b", "a", "resolve page components", 0.02, 0.1), span("c", "a", "fetch GET api /api/notes", 0.15, 0.6), span("d", "a", "render route (app) /notes", 0.78, 0.2)];
}

export function demoLogs(project: string, minutes: number): LogLine[] {
  return Array.from({ length: 12 }, (_, i) => {
    const level = random(`${project}g${i}`) > 0.8 ? "ERROR" : "INFO";
    return { time: new Date(Date.now() - (i * minutes * 60_000) / 14), level, text: `${routesOf(project)[i % 3]} ${level === "ERROR" ? "cevap alınamadı" : "tamamlandı"}` };
  });
}

/** Demo veritabanını son 30 günün kontrolleriyle doldurur. */
export const DEMO_SEED = `
  insert into checks (project, ok, latency_ms, checked_at)
  select project, not (project = 'api' and time between now() - interval '9 days 2 hours' and now() - interval '9 days'),
         60 + (abs(hashtext(project || time::text)) % 180), time
  from unnest(array['auth', 'gate', 'api', 'web']) as project,
       generate_series(now() - interval '29 days', now() - interval '5 minutes', interval '15 minutes') as time;
  insert into incidents (project, reason, started_at, ended_at) values
    ('api', 'HTTP 503 döndü', now() - interval '9 days 2 hours', now() - interval '9 days'),
    ('web', '10 saniyede cevap gelmedi', now() - interval '41 days', now() - interval '41 days' + interval '20 minutes');
  insert into backups (sources, copies, problems, created_at)
  select '[{"name":"auth","tables":14,"rows":320,"bytes":48200},{"name":"monitor","tables":4,"rows":11540,"bytes":212000}]', '["GitHub","Cloudflare R2"]',
         case when day = 6 then '["auth: yedek alınamadı (bağlantı kurulamadı)"]'::jsonb else '[]' end, now() - make_interval(days => day, hours => 5)
  from generate_series(0, 13) as day;`;
