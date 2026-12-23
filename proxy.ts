import { NextResponse, type NextRequest } from "next/server";
import { MONITOR_URL, isDemoMode, missingSettings } from "@/lib/config";
import { cookieOptions } from "@/lib/sealed";
import { SESSION_COOKIE, readSession, refreshSession, sealSession } from "@/lib/session";

/** Tasarım dosyaları, /health, yalnızca Vercel zamanlayıcısının çağırdığı /api/check ve kimliği kendisi doğrulayan /api/backup dışında her adres. */
export const config = { matcher: "/((?!_next/static/|icon\\.svg$|health$|api/check$|api/backup$).*)" };

/** Giriş yapmadan açılan sayfalar */
const OPEN_PAGES = ["/login", "/callback", "/logout", "/signed-out", "/login-error", "/denied"];

/** Panel gate'in arkasında değildir: gate çökünce de açılabilmelidir. Girişi doğrudan auth ile yapar. */
export async function proxy(request: NextRequest) {
  const missing = missingSettings();
  if (missing.length > 0) {
    console.error(`Eksik ayar: ${missing.join(", ")}`);
    return refuse(503, "monitor şu an hazır değil.");
  }
  if (isDemoMode()) return request.nextUrl.pathname === "/login" ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  if (request.method === "POST" && !isSameSite(request)) return refuse(403, "Bu istek başka bir siteden geldi.");
  if (OPEN_PAGES.includes(request.nextUrl.pathname)) return NextResponse.next();

  const saved = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  const session = saved && await refreshSession(saved);
  if (!session) {
    const response = NextResponse.redirect(loginUrl(request), 303);
    if (saved) response.cookies.delete({ name: SESSION_COOKIE, ...cookieOptions(0) });
    return response;
  }

  const response = session.user.role === "admin"
    ? NextResponse.next()
    : NextResponse.redirect(new URL("/denied", MONITOR_URL), 303);
  if (session !== saved) response.cookies.set(SESSION_COOKIE, await sealSession(session), cookieOptions(session.exp));
  return response;
}

function loginUrl(request: NextRequest) {
  const url = new URL("/login", MONITOR_URL);
  if (request.method === "GET") url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return url;
}

/** Başka bir sitenin, giriş yapmış yöneticinin adına işlem göndermesini engeller. */
function isSameSite(request: NextRequest) {
  const origin = request.headers.get("origin");
  return origin ? origin === new URL(MONITOR_URL).origin : request.headers.get("sec-fetch-site") === "same-origin";
}

function refuse(status: number, message: string) {
  return new NextResponse(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
