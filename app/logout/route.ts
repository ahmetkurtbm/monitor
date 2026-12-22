import { NextResponse, type NextRequest } from "next/server";
import { MONITOR_URL } from "@/lib/config";
import { revokeAccess } from "@/lib/oidc";
import { cookieOptions } from "@/lib/sealed";
import { SESSION_COOKIE, forgetAnswer, readSession } from "@/lib/session";

/** "Çıkış yap" düğmesi buraya form gönderir. Yalnızca POST: bir bağlantı çıkış yaptıramaz. */
export async function POST(request: NextRequest) {
  const session = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (session) {
    await revokeAccess(session.accessToken);
    forgetAnswer(session.accessToken);
  }
  const response = NextResponse.redirect(new URL("/signed-out", MONITOR_URL), 303);
  response.cookies.delete({ name: SESSION_COOKIE, ...cookieOptions(0) });
  return response;
}
