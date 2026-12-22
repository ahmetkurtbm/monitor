import "server-only";
import { projects } from "@/lib/config";
import { query } from "@/lib/db";

export const HISTORY_DAYS = 30;

export type Day = { date: string; total: number; failed: number };
export type Status = {
  name: string;
  /** Henüz hiç kontrol edilmediyse null. */
  last: { ok: boolean; latencyMs: number; error: string | null; checkedAt: Date } | null;
  days: Day[];
  /** Son 30 günde başarılı kontrollerin yüzdesi. */
  uptime: number | null;
};

export async function getStatuses(): Promise<Status[]> {
  const [latest, daily] = await Promise.all([
    query<{ project: string; ok: boolean; latency_ms: number; error: string | null; checked_at: Date }>(
      "select distinct on (project) project, ok, latency_ms, error, checked_at from checks order by project, checked_at desc"),
    query<{ project: string; date: string; total: number; failed: number }>(
      `select project, to_char(checked_at at time zone 'Europe/Istanbul', 'YYYY-MM-DD') as date,
              count(*)::int as total, count(*) filter (where not ok)::int as failed
       from checks where checked_at > now() - make_interval(days => $1) group by 1, 2`, [HISTORY_DAYS]),
  ]);

  return projects.map(({ name }) => {
    const row = latest.find(({ project }) => project === name);
    const days = lastDays().map((date) => {
      const day = daily.find((item) => item.project === name && item.date === date);
      return { date, total: day?.total ?? 0, failed: day?.failed ?? 0 };
    });
    const total = days.reduce((sum, day) => sum + day.total, 0);
    const failed = days.reduce((sum, day) => sum + day.failed, 0);
    return {
      name, days,
      last: row ? { ok: row.ok, latencyMs: row.latency_ms, error: row.error, checkedAt: row.checked_at } : null,
      uptime: total > 0 ? ((total - failed) / total) * 100 : null,
    };
  });
}

function lastDays() {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" });
  return Array.from({ length: HISTORY_DAYS }, (_, i) => day.format(Date.now() - (HISTORY_DAYS - 1 - i) * 86_400_000));
}

export type Incident = { id: string; project: string; reason: string; startedAt: Date; endedAt: Date | null };

export async function listIncidents({ project, limit = 50 }: { project?: string; limit?: number } = {}): Promise<Incident[]> {
  return query<Incident>(
    `select id::text, project, reason, started_at as "startedAt", ended_at as "endedAt" from incidents
     where $1::text is null or project = $1 order by started_at desc limit $2`, [project ?? null, limit]);
}

/** Kontrollerin cevap süresi. Uzun aralıkta noktalar ortalanır. */
export async function latencyHistory(project: string, minutes: number) {
  const step = Math.max(900, (minutes * 60) / 120);
  return query<{ time: number; value: number }>(
    `select (floor(extract(epoch from checked_at) / $3) * $3 * 1000)::float8 as time, avg(latency_ms)::float8 as value
     from checks where project = $1 and ok and checked_at > now() - make_interval(mins => $2) group by 1 order by 1`, [project, minutes, step]);
}

/** Kontrol 15 dakikada bir yapılır; bu süre geçtiyse zamanlayıcı durmuş demektir. */
const STALE_MINUTES = 45;

export function lastCheck(statuses: Status[]) {
  const times = statuses.flatMap(({ last }) => (last ? [last.checkedAt.getTime()] : []));
  if (times.length === 0) return null;
  const at = new Date(Math.max(...times));
  return { at, isStale: Date.now() - at.getTime() > STALE_MINUTES * 60_000 };
}
