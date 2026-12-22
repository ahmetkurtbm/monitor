import "server-only";
import { isDemoMode } from "@/lib/config";
import { demoLogs, demoRequest, demoRequests, demoTraffic } from "@/lib/demo";
import { isGrafanaConnected, readGrafana } from "@/lib/grafana";

export type Point = { time: number; value: number };
export type Route = { name: string; requests: number; errors: number };
export type Traffic = {
  requests: number; errors: number;
  /** Milisaniye: isteklerin yarısı p50'den, yüzde 95'i p95'ten hızlıdır. */
  p50: number | null; p95: number | null;
  requestSeries: Point[]; errorSeries: Point[]; latencySeries: Point[];
  routes: Route[];
};
export type RequestSummary = { id: string; name: string; startedAt: Date; durationMs: number };
export type Span = { id: string; parentId: string | null; name: string; startMs: number; durationMs: number; isError: boolean; attributes: Record<string, string> };
export type LogLine = { time: Date; level: string; text: string };

export const hasTelemetry = () => isDemoMode() || isGrafanaConnected();

/* Proje adları lib/config.ts'teki sabit listeden gelir; sorgulara ziyaretçinin yazdığı metin girmez. */

export async function getTraffic(project: string, minutes: number): Promise<Traffic> {
  if (isDemoMode()) return demoTraffic(project, minutes);
  const names = await metricNames(project);
  // Tempo sürümüne göre adlar değişir; hangisi yayınlanıyorsa o kullanılır.
  const calls = names.find((name) => /^traces_span_?metrics_calls_total$/.test(name)) ?? "traces_spanmetrics_calls_total";
  const latency = names.find((name) => /^traces_span_?metrics_(latency|duration_seconds|duration_milliseconds)_bucket$/.test(name))
    ?? names.find((name) => /^traces_span_?metrics_(latency|duration_seconds|duration_milliseconds)$/.test(name));

  const range = `${minutes}m`;
  const step = Math.max(60, Math.round((minutes * 60) / 120));
  const window = `${Math.max(300, step)}s`;
  const all = `{service="${project}",span_kind="SPAN_KIND_SERVER"}`;
  const failed = `{service="${project}",span_kind="SPAN_KIND_SERVER",status_code="STATUS_CODE_ERROR"}`;
  const quantile = (q: number, span: string) => {
    if (!latency) return null;
    const groups = latency.endsWith("_bucket") ? " by (le)" : "";
    const scale = latency.includes("milliseconds") ? "" : " * 1000";
    return `histogram_quantile(${q}, sum(rate(${latency}${all}[${span}]))${groups})${scale}`;
  };

  const [requests, errors, p50, p95, requestSeries, errorSeries, latencySeries, routes, failedRoutes] = await Promise.all([
    number(`sum(increase(${calls}${all}[${range}]))`),
    number(`sum(increase(${calls}${failed}[${range}]))`),
    number(quantile(0.5, range)),
    number(quantile(0.95, range)),
    series(`sum(rate(${calls}${all}[${window}])) * 60`, minutes, step),
    series(`sum(rate(${calls}${failed}[${window}])) * 60`, minutes, step),
    series(quantile(0.95, window), minutes, step),
    groups(`topk(10, sum by (span_name) (increase(${calls}${all}[${range}])))`),
    groups(`sum by (span_name) (increase(${calls}${failed}[${range}]))`),
  ]);

  return {
    requests: requests ?? 0, errors: errors ?? 0, p50, p95, requestSeries, errorSeries, latencySeries,
    routes: [...routes].map(([name, count]) => ({ name, requests: count, errors: failedRoutes.get(name) ?? 0 })).sort((a, b) => b.requests - a.requests),
  };
}

type PromAnswer = { data: { result: { metric: Record<string, string>; value?: [number, string]; values?: [number, string][] }[] } };

const metricNames = async (project: string) =>
  (await readGrafana<{ data?: string[] }>("prom", "/api/v1/label/__name__/values", { "match[]": `{service="${project}"}` }))?.data ?? [];

async function ask(query: string) {
  return (await readGrafana<PromAnswer>("prom", "/api/v1/query", { query }))?.data.result ?? [];
}

async function number(query: string | null) {
  if (!query) return null;
  const value = Number((await ask(query))[0]?.value?.[1]);
  return Number.isFinite(value) ? value : null;
}

async function groups(query: string) {
  return new Map((await ask(query)).map(({ metric, value }) => [nameOf(metric.span_name), Number(value?.[1] ?? 0)]));
}

/** İletilen isteklerde ve dosyalarda Next yalnızca "GET" yazar; ne olduğu anlaşılsın. */
const nameOf = (name = "") => (/^(RSC )?[A-Z]*$/.test(name) ? `${name || "?"} (iletilen istek ya da dosya)` : name);

async function series(query: string | null, minutes: number, step: number): Promise<Point[]> {
  if (!query) return [];
  const end = Math.floor(Date.now() / 1000);
  const answer = await readGrafana<PromAnswer>("prom", "/api/v1/query_range", { query, start: end - minutes * 60, end, step: `${step}s` });
  return (answer?.data.result[0]?.values ?? []).map(([time, value]) => ({ time: time * 1000, value: Number(value) })).filter(({ value }) => Number.isFinite(value));
}

export async function listRequests(project: string, minutes: number, { errorsOnly = false } = {}): Promise<RequestSummary[]> {
  if (isDemoMode()) return demoRequests(project, minutes, errorsOnly);
  const end = Math.floor(Date.now() / 1000);
  const answer = await readGrafana<{ traces?: { traceID: string; rootTraceName?: string; startTimeUnixNano?: string; durationMs?: number }[] }>("tempo", "/api/search", {
    q: `{ resource.service.name = "${project}"${errorsOnly ? " && status = error" : ""} } with (most_recent=true)`, start: end - minutes * 60, end, limit: 20,
  });
  return (answer?.traces ?? []).map((trace) => ({
    id: trace.traceID, name: nameOf(trace.rootTraceName), startedAt: new Date(Number(trace.startTimeUnixNano ?? 0) / 1e6), durationMs: trace.durationMs ?? 0,
  })).sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
}

type OtlpAttribute = { key: string; value?: Record<string, unknown> };
type OtlpSpan = { spanId: string; parentSpanId?: string; name?: string; startTimeUnixNano?: string; endTimeUnixNano?: string; status?: { code?: number | string }; attributes?: OtlpAttribute[] };

export const isRequestId = (id: string) => /^[0-9a-f]{1,32}$/i.test(id);

/** Bir isteğin adımları, başlama sırasıyla. */
export async function getRequest(id: string): Promise<Span[]> {
  if (!isRequestId(id)) return [];
  if (isDemoMode()) return demoRequest(id);
  const answer = await readGrafana<{ batches?: { scopeSpans?: { spans?: OtlpSpan[] }[] }[] }>("tempo", `/api/traces/${id}`);
  const spans = (answer?.batches ?? []).flatMap((batch) => batch.scopeSpans ?? []).flatMap((scope) => scope.spans ?? []);
  return spans.map((span) => {
    const start = Number(span.startTimeUnixNano ?? 0) / 1e6;
    return {
      id: span.spanId, parentId: span.parentSpanId || null, name: nameOf(span.name), startMs: start,
      durationMs: Number(span.endTimeUnixNano ?? 0) / 1e6 - start,
      isError: span.status?.code === 2 || span.status?.code === "STATUS_CODE_ERROR",
      attributes: Object.fromEntries((span.attributes ?? []).map(({ key, value }) => [key, String(Object.values(value ?? {})[0] ?? "")])),
    };
  }).sort((a, b) => a.startMs - b.startMs);
}

export async function listLogs(project: string, minutes: number): Promise<LogLine[]> {
  if (isDemoMode()) return demoLogs(project, minutes);
  const end = Date.now();
  const answer = await readGrafana<{ data?: { result?: { stream: Record<string, string>; values: [string, string][] }[] } }>("loki", "/loki/api/v1/query_range", {
    query: `{service_name="${project}"}`, limit: 50, start: `${end - minutes * 60_000}000000`, end: `${end}000000`, direction: "backward",
  });
  return (answer?.data?.result ?? [])
    .flatMap(({ stream, values }) => values.map(([time, text]) => ({ time: new Date(Number(time) / 1e6), level: (stream.severity_text ?? stream.detected_level ?? "").toUpperCase(), text })))
    .sort((a, b) => b.time.getTime() - a.time.getTime());
}
