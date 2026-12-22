"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Açık duran sayfayı dakikada bir tazeler; sekme arkadayken beklemede kalır. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) router.refresh(); }, 60_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
