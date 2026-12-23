"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Box, DatabaseBackup, TriangleAlert } from "lucide-react";

export function Nav({ projects, hasBackup }: { projects: string[]; hasBackup: boolean }) {
  const path = usePathname();
  const links = [
    { href: "/", label: "Durum", icon: Activity },
    { href: "/incidents", label: "Olaylar", icon: TriangleAlert },
    ...(hasBackup ? [{ href: "/backups", label: "Yedekler", icon: DatabaseBackup }] : []),
    ...projects.map((name) => ({ href: `/projects/${name}`, label: name, icon: Box })),
  ];
  return (
    <nav className="nav" aria-label="Ana menü">
      {links.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-current={path === href || (href !== "/" && path.startsWith(`${href}/`)) ? "page" : undefined}>
          <Icon size={18} />{label}
        </Link>
      ))}
    </nav>
  );
}
