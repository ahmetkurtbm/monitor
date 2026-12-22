import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/config";
import { SESSION_COOKIE, readSession, type User } from "@/lib/session";

const DEMO_ADMIN: User = { id: "demo", name: "Demo Yönetici", email: "demo@example.com", role: "admin" };

/** Her sayfa ve işlem bununla başlar; proxy.ts'ten bağımsız ikinci kontroldür. */
export const requireAdmin = cache(async (): Promise<User> => {
  if (isDemoMode()) return DEMO_ADMIN;
  const session = await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/login");
  if (session.user.role !== "admin") redirect("/denied");
  return session.user;
});
