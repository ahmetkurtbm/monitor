import Link from "next/link";
import { CheckNow } from "@/components/check-now";
import { History, StatusBadge } from "@/components/status";
import { Badge, Card, Notice, PageHead } from "@/components/ui";
import { backupProblem, listBackups } from "@/lib/backups";
import { hasBackup, mailSettings } from "@/lib/config";
import { requireAdmin } from "@/lib/current-user";
import { formatDate, formatMs } from "@/lib/format";
import { getStatuses, lastCheck } from "@/lib/status";

export const metadata = { title: "Durum" };

export default async function StatusPage() {
  await requireAdmin();
  const [statuses, [backup]] = await Promise.all([getStatuses(), hasBackup() ? listBackups(1) : []]);
  const problem = backupProblem(backup);
  const broken = statuses.filter(({ last }) => last && !last.ok);
  const checked = lastCheck(statuses);

  return (
    <>
      <PageHead title={broken.length > 0 ? `${broken.map(({ name }) => name).join(", ")} çalışmıyor` : problem ? "Yedekte sorun var" : checked ? "Her şey çalışıyor" : "Henüz kontrol yapılmadı"}>
        {checked ? <>Son kontrol: {formatDate(checked.at)}. </> : null}Projeler 15 dakikada bir kontrol edilir.
      </PageHead>
      <div className="stack">
        {checked?.isStale && <Notice tone="red">Uzun süredir kontrol yapılmadı, aşağıdaki durum eski olabilir. Vercel&apos;de monitor projesinin Schedules sayfasına bak.</Notice>}
        {!mailSettings() && <Notice tone="red">E-posta ayarlı değil: bir proje bozulursa haber gelmez. GMAIL_USER, GMAIL_APP_PASSWORD ve ALERT_EMAIL ayarlarını ekle.</Notice>}
        <CheckNow />
        <div className="projects">
          {statuses.map(({ name, last, days, uptime }) => (
            <Card key={name} title={name} action={<StatusBadge last={last} />}
              description={last ? (last.ok ? `${formatMs(last.latencyMs)} içinde cevap verdi` : last.error ?? undefined) : undefined}>
              <History days={days} uptime={uptime} />
              <p className="mt-4 text-sm"><Link className="link" href={`/projects/${name}`} aria-label={`${name} ayrıntıları`}>Ayrıntılar</Link></p>
            </Card>
          ))}
          {hasBackup() && (
            <Card title="backup" description={problem ?? (backup ? `Son yedek: ${formatDate(backup.createdAt)}` : undefined)}
              action={backup ? <Badge tone={problem ? "red" : "green"}>{problem ? "Sorun var" : "Tamam"}</Badge> : <Badge>Henüz yedek yok</Badge>}>
              <p className="text-sm"><Link className="link" href="/backups">Yedekleri gör</Link></p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
