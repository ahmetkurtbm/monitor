import { missingSettings } from "@/lib/config";

export const dynamic = "force-dynamic";

/** Ayakta mı? Giriş istemez, yalnızca evet ya da hayır der. */
export async function GET() {
  const ok = missingSettings().length === 0;
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
