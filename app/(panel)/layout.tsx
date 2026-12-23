import Link from "next/link";
import type { ReactNode } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Brand } from "@/components/brand";
import { Nav } from "@/components/nav";
import { SignOutButton } from "@/components/sign-out-button";
import { hasBackup, projects } from "@/lib/config";
import { requireAdmin } from "@/lib/current-user";

/** Panelin iskeleti: solda menü, sağda sayfa. */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await requireAdmin();
  return (
    <div className="shell">
      <AutoRefresh />
      <aside className="sidebar">
        <Link href="/"><Brand /></Link>
        <Nav projects={projects.map(({ name }) => name)} hasBackup={hasBackup()} />
        <div className="sidebar-user">
          <div><strong>{user.name}</strong><small>{user.email}</small></div>
          <SignOutButton />
        </div>
      </aside>
      <main className="content">{children}</main>
    </div>
  );
}
