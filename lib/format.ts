const TIME_ZONE = "Europe/Istanbul";
const dateTime = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE });
const number = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

export const formatDate = (value: Date) => dateTime.format(value);
export const formatNumber = (value: number) => number.format(value);

export function formatMs(ms: number) {
  return ms >= 1000 ? `${formatNumber(ms / 1000)} sn` : `${Math.round(ms)} ms`;
}

export function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? `${formatNumber(bytes / 1024 / 1024)} MB` : `${formatNumber(Math.ceil(bytes / 1024))} KB`;
}

/** İki an arasındaki süre: "12 dakika", "3 saat 5 dakika", "2 gün 4 saat" */
export function formatDuration(from: Date, to: Date) {
  const minutes = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60_000));
  const [days, hours, rest] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60];
  if (days > 0) return `${days} gün${hours ? ` ${hours} saat` : ""}`;
  if (hours > 0) return `${hours} saat${rest ? ` ${rest} dakika` : ""}`;
  return `${rest} dakika`;
}
