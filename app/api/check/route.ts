import { handleSchedule } from "@vercel/schedules";
import { missingSettings } from "@/lib/config";
import { runChecks } from "@/lib/checks";

/** Vercel 15 dakikada bir çağırır (vercel.json). Dışarıya açık adresi yoktur. */
export const POST = handleSchedule(async () => {
  const missing = missingSettings();
  if (missing.length > 0) throw new Error(`Eksik ayar: ${missing.join(", ")}`);
  await runChecks();
});
