import "server-only";

/*
 * Grafana Cloud'dan okuma. Projeler ölçümlerini oraya gönderir (OpenTelemetry), monitor oradan çeker.
 * Üç ayrı deposu vardır: prom = sayılar, loki = loglar, tempo = tek tek istekler.
 */
const stores = {
  prom: { url: process.env.GRAFANA_PROM_URL, user: process.env.GRAFANA_PROM_USER },
  loki: { url: process.env.GRAFANA_LOKI_URL, user: process.env.GRAFANA_LOKI_USER },
  tempo: { url: process.env.GRAFANA_TEMPO_URL, user: process.env.GRAFANA_TEMPO_USER },
};
export type Store = keyof typeof stores;

export const isGrafanaConnected = () =>
  Boolean(process.env.GRAFANA_API_TOKEN && Object.values(stores).every(({ url, user }) => url && user));

/** Kayıt yoksa (404) null döner, başka her sorunda hata fırlatır. */
export async function readGrafana<T>(store: Store, path: string, params: Record<string, string | number> = {}): Promise<T | null> {
  const { url: base, user } = stores[store];
  const url = new URL(base!.trim().replace(/\/+$/, "") + path);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
  const token = Buffer.from(`${user!.trim()}:${process.env.GRAFANA_API_TOKEN!.trim()}`).toString("base64");
  const response = await fetch(url, {
    headers: { authorization: `Basic ${token}`, accept: "application/json" },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Grafana (${store}) ${response.status} döndü: ${(await response.text()).slice(0, 300)}`);
  return response.json() as Promise<T>;
}
