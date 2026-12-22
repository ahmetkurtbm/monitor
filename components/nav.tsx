"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Box, TriangleAlert } from "lucide-react";

export function Nav({ projects }: { projects: string[] }) {
  const path = usePathname();
  const links = [
    { href: "/", label: "Durum", icon: Activity },
    { href: "/incidents", label: "Olaylar", icon: TriangleAlert },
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
