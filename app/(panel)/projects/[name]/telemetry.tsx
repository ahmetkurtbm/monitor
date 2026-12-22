import Link from "next/link";
import { Chart } from "@/components/chart";
import { Badge, Card, Empty, Notice } from "@/components/ui";
import { formatDate, formatMs, formatNumber } from "@/lib/format";
import type { RANGES } from "@/lib/ranges";
import { getTraffic, listLogs, listRequests } from "@/lib/telemetry";

/* Grafana'dan gelen bölümler. Her biri ayrı yüklenir; biri okunamazsa diğerleri ve kontroller yine görünür. */

async function attempt<T>(read: Promise<T>): Promise<T | null> {
  try { return await read; }
  catch (error) { console.error("Grafana okunamadı:", error); return null; }
}

const unreadable = <Notice tone="red">Grafana&apos;dan okunamadı. Birazdan yeniden denenecek.</Notice>;

export async function Traffic({ project, minutes }: { project: string; minutes: number }) {
  const traffic = await attempt(getTraffic(project, minutes));
  if (!traffic) return <Card title="İstekler">{unreadable}</Card>;
  const { requests, errors, p50, p95, requestSeries, errorSeries, latencySeries, routes } = traffic;
  if (requests === 0 && requestSeries.length === 0) {
    return <Card title="İstekler"><Empty title="Ölçüm yok">Bu aralıkta istek gelmemiş ya da proje ölçüm göndermiyor.</Empty></Card>;
  }
  return (
    <Card title="İstekler" description="Projenin kendi gönderdiği ölçümler.">
      <dl className="stats">
        <div><dt>İstek</dt><dd>{formatNumber(Math.round(requests))}</dd></div>
        <div><dt>Hata</dt><dd>{formatNumber(Math.round(errors))}{requests > 0 && errors > 0 && ` (%${formatNumber((errors / requests) * 100)})`}</dd></div>
        <div><dt>İsteklerin yarısı</dt><dd>{p50 === null ? "–" : `< ${formatMs(p50)}`}</dd></div>
        <div><dt>İsteklerin %95&apos;i</dt><dd>{p95 === null ? "–" : `< ${formatMs(p95)}`}</dd></div>
      </dl>
      <div className="charts">
        <Chart title="Dakikadaki istek" unit="istek" points={requestSeries} />
        <Chart title="Dakikadaki hata" unit="hata" points={errorSeries} tone="red" />
        <Chart title="Süre (isteklerin %95'i bundan hızlı)" unit="ms" points={latencySeries} />
      </div>
      {routes.length > 0 && (
        <div className="mt-6 overflow-x-auto">
          <table className="table">
            <thead><tr><th scope="col">En çok istek alan adresler</th><th scope="col" className="num">İstek</th><th scope="col" className="num">Hata</th></tr></thead>
            <tbody>
              {routes.map((route) => (
                <tr key={route.name}><td>{route.name}</td><td className="num">{formatNumber(Math.round(route.requests))}</td><td className="num">{formatNumber(Math.round(route.errors))}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export async function Requests({ project, range, errorsOnly }: { project: string; range: (typeof RANGES)[number]; errorsOnly: boolean }) {
  const requests = await attempt(listRequests(project, range.minutes, { errorsOnly }));
  const filter = (
    <nav className="tabs" aria-label="İstek süzgeci">
      <Link href={`?range=${range.id}`} scroll={false} aria-current={errorsOnly ? undefined : "true"}>Hepsi</Link>
      <Link href={`?range=${range.id}&errors=1`} scroll={false} aria-current={errorsOnly ? "true" : undefined}>Hatalı</Link>
    </nav>
  );
  return (
    <Card title="Son istekler" description="Birine tıkla, hangi adımın ne kadar sürdüğünü gör." action={filter}>
      {!requests ? unreadable : requests.length === 0 ? <Empty title="İstek yok">Bu aralıkta kayıt bulunamadı.</Empty> : (
        <ul className="rows">
          {requests.map(({ id, name, startedAt, durationMs }) => (
            <li key={id} className="row">
              <div className="row-main">
                <strong><Link className="link" href={`/projects/${project}/requests/${id}`}>{name}</Link></strong>
                <small>{formatDate(startedAt)}</small>
              </div>
              <span className="tabular text-sm">{formatMs(durationMs)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export async function Logs({ project, minutes }: { project: string; minutes: number }) {
  const logs = await attempt(listLogs(project, minutes));
  return (
    <Card title="Loglar">
      {!logs ? unreadable : logs.length === 0 ? <Empty title="Log yok">Bu aralıkta bu projeden log gelmedi.</Empty> : (
        <ul className="rows">
          {logs.map(({ time, level, text }, index) => (
            <li key={index} className="row">
              <div className="row-main">
                <code>{text}</code>
                <small>{formatDate(time)}</small>
              </div>
              {level && <Badge tone={/ERR|FATAL/.test(level) ? "red" : undefined}>{level}</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
