import type { ReactNode } from "react";
import { Brand } from "@/components/brand";

/** Tek kutulu sayfalar: hata, yetki yok, çıkış. */
export function BoxPage({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Brand />
        <header>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        {children}
      </section>
    </main>
  );
}
