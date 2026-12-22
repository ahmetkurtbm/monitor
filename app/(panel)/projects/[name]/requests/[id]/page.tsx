import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, Empty, PageHead } from "@/components/ui";
import { findProject } from "@/lib/config";
import { requireAdmin } from "@/lib/current-user";
import { formatDate, formatMs } from "@/lib/format";
import { getRequest, hasTelemetry, isRequestId } from "@/lib/telemetry";

export const metadata = { title: "İstek ayrıntısı" };

export default async function RequestPage({ params }: PageProps<"/projects/[name]/requests/[id]">) {
  await requireAdmin();
  const { name, id } = await params;
  if (!findProject(name) || !isRequestId(id) || !hasTelemetry()) notFound();

  const spans = await getRequest(id);
  const start = Math.min(...spans.map((span) => span.startMs));
  const total = Math.max(1, ...spans.map((span) => span.startMs + span.durationMs - start));

  return (
    <>
      <PageHead title={spans[0]?.name ?? "İstek"}>
        {spans.length > 0 && <>{formatDate(new Date(start))} · {formatMs(total)} · </>}<Link className="link" href={`/projects/${name}`}>{name} sayfasına dön</Link>
      </PageHead>
      <Card title="Adımlar" description="Çubuk, adımın ne zaman başladığını ve ne kadar sürdüğünü gösterir.">
        {spans.length === 0 ? <Empty title="Kayıt bulunamadı">Grafana bu isteği artık saklamıyor olabilir.</Empty> : (
          <ul className="rows">
            {spans.map((span) => (
              <li key={span.id} className="row">
                <div className="row-main">
                  <strong>{span.name}{span.isError && <Badge tone="red">Hata</Badge>}</strong>
                  <div className="span-track" aria-hidden="true">
                    <span className={span.isError ? "down" : undefined} style={{ left: `${((span.startMs - start) / total) * 100}%`, width: `${(span.durationMs / total) * 100}%` }} />
                  </div>
                  {Object.keys(span.attributes).length > 0 && (
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer">Ayrıntılar</summary>
                      <table className="table"><tbody>{Object.entries(span.attributes).map(([key, value]) => <tr key={key}><td>{key}</td><td><code>{value}</code></td></tr>)}</tbody></table>
                    </details>
                  )}
                </div>
                <span className="tabular text-sm">{formatMs(span.durationMs)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
