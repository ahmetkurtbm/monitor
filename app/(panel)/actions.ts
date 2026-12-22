"use server";

import { revalidatePath } from "next/cache";
import { runChecks } from "@/lib/checks";
import { requireAdmin } from "@/lib/current-user";

export type CheckNowResult = { ok: boolean; message: string } | null;

export async function checkNow(): Promise<CheckNowResult> {
  await requireAdmin();
  try {
    const hasRun = await runChecks();
    revalidatePath("/", "layout");
    return { ok: true, message: hasRun ? "Kontrol edildi." : "Az önce kontrol edildi, bir dakika sonra yeniden dene." };
  } catch (error) {
    console.error("Kontrol tamamlanamadı:", error);
    return { ok: false, message: "Kontrol tamamlanamadı. Biraz sonra yeniden dene." };
  }
}
