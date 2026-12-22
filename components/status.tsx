import { Badge } from "@/components/ui";
import { formatNumber } from "@/lib/format";
import type { Day, Status } from "@/lib/status";

export function StatusBadge({ last }: Pick<Status, "last">) {
  if (!last) return <Badge>Henüz kontrol edilmedi</Badge>;
  return <Badge tone={last.ok ? "green" : "red"}>{last.ok ? "Çalışıyor" : "Çalışmıyor"}</Badge>;
}

const dayName = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });

function describe({ date, total, failed }: Day) {
  const name = dayName.format(new Date(date));
  if (total === 0) return `${name}: kontrol yok`;
  return failed === 0 ? `${name}: sorunsuz` : `${name}: ${total} kontrolün ${failed} tanesi başarısız`;
}

/** Her çubuk bir gün. Üstüne gelince ayrıntısı, ekran okuyucuda özeti okunur. */
export function History({ days, uptime }: Pick<Status, "days" | "uptime">) {
  const badDays = days.filter((day) => day.failed > 0);
  const summary = badDays.length === 0 ? "Son 30 günde sorun yok" : `Sorunlu günler: ${badDays.map(describe).join("; ")}`;
  return (
    <div>
      <div className="history" role="img" aria-label={summary}>
        {days.map((day) => <span key={day.date} title={describe(day)} className={day.total === 0 ? undefined : day.failed > 0 ? "down" : "up"} />)}
      </div>
      <p className="history-foot">
        <span>30 gün önce</span>
        <span>{uptime === null ? "Henüz kayıt yok" : `%${formatNumber(Math.floor(uptime * 10) / 10)} çalıştı`}</span>
        <span>Bugün</span>
      </p>
    </div>
  );
}
