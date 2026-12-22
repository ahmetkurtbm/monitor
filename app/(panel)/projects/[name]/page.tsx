import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Chart } from "@/components/chart";
import { IncidentList } from "@/components/incident-list";
import { History, StatusBadge } from "@/components/status";
import { Card, PageHead } from "@/components/ui";
import { findProject } from "@/lib/config";
import { requireAdmin } from "@/lib/current-user";
import { formatMs } from "@/lib/format";
import { RANGES, findRange } from "@/lib/ranges";
import { getStatuses, latencyHistory, listIncidents } from "@/lib/status";
import { hasTelemetry } from "@/lib/telemetry";
import { Logs, Requests, Traffic } from "./telemetry";

export async function generateMetadata({ params }: PageProps<"/projects/[name]">) {
  return { title: (await params).name };
}

export default async function ProjectPage({ params, searchParams }: PageProps<"/projects/[name]">) {
  await requireAdmin();
  const { name } = await params;
  if (!findProject(name)) notFound();

  const { range: rangeId, errors } = await searchParams;
  const range = findRange(rangeId);
  const errorsOnly = errors === "1";
  const [statuses, latency, incidents] = await Promise.all([getStatuses(), latencyHistory(name, range.minutes), listIncidents({ project: name, limit: 10 })]);
  const status = statuses.find((item) => item.name === name)!;
  const { last } = status;
  const loading = <Card title="Yükleniyor…" />;

  return (
    <>
      <PageHead title={name}>
        <StatusBadge last={last} /> {last && (last.ok ? `${formatMs(last.latencyMs)} içinde cevap verdi` : last.error)}
      </PageHead>
      <div className="stack">
        <nav className="tabs" aria-label="Zaman aralığı">
          {RANGES.map(({ id, label }) => <Link key={id} href={`?range=${id}${errorsOnly ? "&errors=1" : ""}`} scroll={false} aria-current={id === range.id ? "true" : undefined}>{label}</Link>)}
        </nav>

        <Card title="Kontroller" description="monitor'ün 15 dakikada bir sorduğu soruya verilen cevaplar.">
          <History days={status.days} uptime={status.uptime} />
          <div className="charts"><Chart title="Cevap süresi" unit="ms" points={latency} /></div>
        </Card>

        {hasTelemetry() ? (
          <>
            <Suspense key={`traffic-${range.id}`} fallback={loading}><Traffic project={name} minutes={range.minutes} /></Suspense>
            <Suspense key={`requests-${range.id}-${errorsOnly}`} fallback={loading}><Requests project={name} range={range} errorsOnly={errorsOnly} /></Suspense>
            <Suspense key={`logs-${range.id}`} fallback={loading}><Logs project={name} minutes={range.minutes} /></Suspense>
          </>
        ) : (
          <Card title="İstekler" description="İstek sayısı, hatalar ve loglar Grafana bağlanınca burada görünür. Gereken ayarlar README dosyasında yazıyor." />
        )}

        <Card title="Son olaylar"><IncidentList incidents={incidents} /></Card>
      </div>
    </>
  );
}
