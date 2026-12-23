import { isFromBackup, parseReport, saveBackup } from "@/lib/backups";
import { missingSettings } from "@/lib/config";

const MAX_LENGTH = 64 * 1024;

/** backup projesi her gece sonucunu buraya yazar. Yalnızca GitHub'ın imzaladığı kimlikle kabul edilir. */
export async function POST(request: Request) {
  if (missingSettings().length > 0) return answer(503);
  if (!(await isFromBackup(request.headers.get("authorization")))) return answer(401);
  if (Number(request.headers.get("content-length") ?? Infinity) > MAX_LENGTH) return answer(413);
  const report = parseReport(await request.json().catch(() => null));
  if (!report) return answer(400);
  await saveBackup(report);
  return answer(200);
}

const answer = (status: number) => Response.json({ ok: status === 200 }, { status, headers: { "cache-control": "no-store" } });
