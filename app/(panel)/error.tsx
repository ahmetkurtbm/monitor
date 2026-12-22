"use client";

import { Button, Card } from "@/components/ui";

export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = (error as { digest?: string } | null)?.digest;
  return (
    <Card title="Sayfa açılamadı" description="Veriler alınırken bir sorun oldu. Biraz sonra yeniden dene.">
      <div className="actions"><Button variant="primary" onClick={() => retry()}>Yeniden dene</Button></div>
      {digest && <p className="mt-4 text-sm">Hata kodu: <code>{digest}</code></p>}
    </Card>
  );
}
