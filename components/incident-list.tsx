import { Badge, Empty } from "@/components/ui";
import { formatDate, formatDuration } from "@/lib/format";
import type { Incident } from "@/lib/status";

export function IncidentList({ incidents }: { incidents: Incident[] }) {
  if (incidents.length === 0) return <Empty title="Olay yok">Bir proje cevap vermezse burada görünür.</Empty>;
  return (
    <ul className="rows">
      {incidents.map(({ id, project, reason, startedAt, endedAt }) => (
        <li key={id} className="row">
          <div className="row-main">
            <strong>{project}<Badge tone={endedAt ? "green" : "red"}>{endedAt ? "Düzeldi" : "Sürüyor"}</Badge></strong>
            <small>{reason}</small>
            <small>{formatDate(startedAt)} · {endedAt ? `${formatDuration(startedAt, endedAt)} sürdü` : `${formatDuration(startedAt, new Date())} oldu`}</small>
          </div>
        </li>
      ))}
    </ul>
  );
}
