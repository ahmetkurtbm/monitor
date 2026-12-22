"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import { checkNow } from "@/app/(panel)/actions";
import { Button, Notice } from "@/components/ui";

export function CheckNow() {
  const [result, action, isPending] = useActionState(checkNow, null);
  return (
    <form action={action} className="actions items-center">
      <Button type="submit" variant="primary" disabled={isPending}><RefreshCw size={16} />{isPending ? "Kontrol ediliyor…" : "Şimdi kontrol et"}</Button>
      {result && !isPending && <Notice tone={result.ok ? "green" : "red"}>{result.message}</Notice>}
    </form>
  );
}
