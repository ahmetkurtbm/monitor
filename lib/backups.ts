import "server-only";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { MONITOR_URL, backupRepo } from "@/lib/config";
import { query } from "@/lib/db";

/** Yedek her gece alınır. GitHub işi saatlerce geciktirebildiği için iki gün beklenir. */
const STALE_HOURS = 48;
const KEEP_DAYS = 90;

export type BackupSource = { name: string; tables: number; rows: number; bytes: number };
export type BackupReport = { sources: BackupSource[]; copies: string[]; problems: string[] };
export type Backup = BackupReport & { id: string; createdAt: Date };

const GITHUB = "https://token.actions.githubusercontent.com";
const githubKeys = createRemoteJWKSet(new URL(`${GITHUB}/.well-known/jwks`));

/**
 * İstek gerçekten backup deposunun main dalında çalışan işten mi geliyor?
 * GitHub her işe kısa ömürlü, imzalı bir kimlik verir; bu yüzden ortak bir şifre gerekmez.
 */
export async function isFromBackup(authorization: string | null, keys: JWTVerifyGetKey = githubKeys) {
  const token = authorization?.match(/^Bearer (\S+)$/)?.[1];
  const repo = backupRepo();
  if (!token || !repo) return false;
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: GITHUB, audience: MONITOR_URL, algorithms: ["RS256"], requiredClaims: ["exp"] });
    return payload.repository === repo && payload.ref === "refs/heads/main";
  } catch {
    return false;
  }
}

/** Beklenen biçimde değilse null döner. */
export function parseReport(value: unknown): BackupReport | null {
  if (typeof value !== "object" || value === null) return null;
  const { sources, copies, problems } = value as Record<string, unknown>;
  if (!isList(sources, isSource) || !isList(copies, isText) || !isList(problems, isText)) return null;
  return { sources: sources.map(({ name, tables, rows, bytes }) => ({ name, tables, rows, bytes })), copies, problems };
}

const isList = <T>(value: unknown, isItem: (item: unknown) => item is T): value is T[] => Array.isArray(value) && value.length <= 50 && value.every(isItem);
const isText = (value: unknown): value is string => typeof value === "string" && value.length <= 500;
const isCount = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
function isSource(value: unknown): value is BackupSource {
  if (typeof value !== "object" || value === null) return false;
  const { name, tables, rows, bytes } = value as Record<string, unknown>;
  return isText(name) && [tables, rows, bytes].every(isCount);
}

export async function saveBackup({ sources, copies, problems }: BackupReport) {
  await query("insert into backups (sources, copies, problems) values ($1::jsonb, $2::jsonb, $3::jsonb)", [sources, copies, problems].map((list) => JSON.stringify(list)));
  await query("delete from backups where created_at < now() - make_interval(days => $1)", [KEEP_DAYS]);
}

export async function listBackups(limit = 30): Promise<Backup[]> {
  return query<Backup>(`select id::text, sources, copies, problems, created_at as "createdAt" from backups order by created_at desc limit $1`, [limit]);
}

/** Son yedekte sorun varsa ya da yedek gecikmişse nedenini, her şey yolundaysa null döner. */
export function backupProblem(last: Backup | undefined): string | null {
  if (!last) return null; // ilk yedek henüz alınmadı
  if (Date.now() - last.createdAt.getTime() > STALE_HOURS * 3_600_000) return `${STALE_HOURS} saattir yedek alınmadı`;
  return last.problems.length > 0 ? last.problems.join("; ") : null;
}
