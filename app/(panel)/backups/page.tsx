import { notFound } from "next/navigation";
import { Badge, Card, Empty, Notice, PageHead } from "@/components/ui";
import { backupProblem, listBackups } from "@/lib/backups";
import { hasBackup } from "@/lib/config";
import { requireAdmin } from "@/lib/current-user";
import { formatBytes, formatDate, formatNumber } from "@/lib/format";

export const metadata = { title: "Yedekler" };

export default async function BackupsPage() {
  await requireAdmin();
  if (!hasBackup()) notFound();
  const backups = await listBackups();
  const [last] = backups;
  const problem = backupProblem(last);

  return (
    <>
      <PageHead title={!last ? "Henüz yedek alınmadı" : problem ? "Yedekte sorun var" : "Yedekler tamam"}>
        {last && <>Son yedek: {formatDate(last.createdAt)}. </>}Listedeki veritabanları her gece yedeklenir.
      </PageHead>
      <div className="stack">
        {problem && <Notice tone="red">{problem}</Notice>}
        {last && (
          <Card title="Son yedekte ne var" description={last.copies.length > 0 ? `Durduğu yer: ${last.copies.join(" ve ")}` : "Hiçbir yere konamadı"}>
            {last.sources.length === 0 ? <Empty title="Hiçbir veritabanı yedeklenemedi">Nedeni aşağıdaki listede.</Empty> : (
              <ul className="rows">
                {last.sources.map(({ name, tables, rows, bytes }) => (
                  <li key={name} className="row">
                    <div className="row-main">
                      <strong>{name}</strong>
                      <small>{formatNumber(tables)} tablo · {formatNumber(rows)} kayıt · {formatBytes(bytes)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        <Card title="Son 30 yedek">
          {backups.length === 0 ? <Empty title="Yedek yok">backup ilk kez çalışınca burada görünür.</Empty> : (
            <ul className="rows">
              {backups.map(({ id, createdAt, copies, problems }) => (
                <li key={id} className="row">
                  <div className="row-main">
                    <strong>{formatDate(createdAt)}<Badge tone={problems.length > 0 ? "red" : "green"}>{problems.length > 0 ? "Sorunlu" : "Tamam"}</Badge></strong>
                    {problems.map((text) => <small key={text}>{text}</small>)}
                    <small>{copies.length > 0 ? copies.join(", ") : "Kopya yok"}</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
