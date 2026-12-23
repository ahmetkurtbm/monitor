import "server-only";
import { backupProblem, listBackups } from "@/lib/backups";
import { hasBackup, projects, type Project } from "@/lib/config";
import { query } from "@/lib/db";
import { sendIncidentMails } from "@/lib/mails";

const TIMEOUT_MS = 10_000;
/** Tek seferlik ağ hatası alarm vermesin diye başarısız kontrol bir kez tekrarlanır. */
const RETRY_AFTER_MS = 5_000;
const MIN_SECONDS_BETWEEN_RUNS = 60;
const KEEP_DAYS = 90;

export type CheckResult = { ok: boolean; latencyMs: number; error: string | null };

/** Bütün projeleri kontrol eder, olayları açıp kapatır, gerekirse e-posta atar. Az önce çalıştıysa false döner. */
export async function runChecks({ retryAfterMs = RETRY_AFTER_MS } = {}): Promise<boolean> {
  // Tek sorguda hem sorulur hem sıra alınır: aynı anda gelen iki kontrolden yalnızca biri çalışır.
  const turn = await query("update last_run set started_at = now() where started_at < now() - make_interval(secs => $1) returning 1", [MIN_SECONDS_BETWEEN_RUNS]);
  if (turn.length === 0) return false;

  await Promise.all(projects.map(async (project) => {
    let result = await checkOnce(project);
    if (!result.ok) {
      await new Promise((resolve) => setTimeout(resolve, retryAfterMs));
      result = await checkOnce(project);
    }
    await saveResult(project.name, result);
  }));

  if (hasBackup()) await saveState("backup", backupProblem((await listBackups(1))[0]), { mailOnNewReason: true });
  await sendIncidentMails();
  await query("delete from checks where checked_at < now() - make_interval(days => $1)", [KEEP_DAYS]);
  return true;
}

export async function checkOnce({ healthUrl }: Project): Promise<CheckResult> {
  const start = performance.now();
  const result = (error: string | null) => ({ ok: error === null, latencyMs: Math.round(performance.now() - start), error });
  try {
    const response = await fetch(healthUrl, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
    await response.body?.cancel();
    return result(response.status === 200 ? null : `HTTP ${response.status} döndü`);
  } catch (error) {
    return result(error instanceof Error && error.name === "TimeoutError" ? `${TIMEOUT_MS / 1000} saniyede cevap gelmedi` : "Bağlantı kurulamadı");
  }
}

export async function saveResult(project: string, { ok, latencyMs, error }: CheckResult) {
  await query("insert into checks (project, ok, latency_ms, error) values ($1, $2, $3, $4)", [project, ok, latencyMs, error]);
  await saveState(project, ok ? null : error);
}

/** Sorun varsa olay açar, yoksa açık olayı kapatır. Yedekte neden değişirse yeniden haber verilir: eski bir sorun yenisini gizlemesin. */
async function saveState(project: string, problem: string | null, { mailOnNewReason = false } = {}) {
  if (problem === null) await query("update incidents set ended_at = now() where project = $1 and ended_at is null", [project]);
  else await query(
    `insert into incidents (project, reason) values ($1, $2) on conflict (project) where ended_at is null
     do update set reason = excluded.reason, reason_at = now(), down_mail_at = null where $3 and incidents.reason <> excluded.reason`,
    [project, problem, mailOnNewReason]);
}
