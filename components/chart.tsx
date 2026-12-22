"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Point = { time: number; value: number };

const clock = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
const day = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
const number = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const full = (time: number) => `${day.format(time)} ${clock.format(time)}`;

type ChartProps = { title: string; unit: string; points: Point[]; tone?: "green" | "red" };

/** Tek çizgili zaman grafiği. Altındaki tablo aynı değerleri yazıyla verir. */
export function Chart({ title, unit, points, tone = "green" }: ChartProps) {
  const isLong = points.length > 1 && points[points.length - 1].time - points[0].time > 36 * 3_600_000;
  return (
    <section className="chart">
      <h3>{title}</h3>
      {points.length < 2 ? <p className="empty">Bu aralıkta yeterli veri yok.</p> : (
        <>
          <ResponsiveContainer width="100%" height={180} initialDimension={{ width: 340, height: 180 }}>
            <AreaChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="time" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(time) => (isLong ? day : clock).format(time)}
                tick={{ fill: "var(--text-muted)", fontSize: 12 }} stroke="var(--line)" tickLine={false} minTickGap={40} />
              <YAxis width={44} tickFormatter={(value) => number.format(value)} tick={{ fill: "var(--text-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip isAnimationActive={false} cursor={{ stroke: "var(--line-strong)" }} content={({ active, payload }) => {
                const point = payload?.[0]?.payload as Point | undefined;
                return active && point ? <div className="chart-tip"><strong>{number.format(point.value)} {unit}</strong>{full(point.time)}</div> : null;
              }} />
              <Area dataKey="value" stroke={`var(--${tone})`} strokeWidth={2} fill={`var(--${tone}-soft)`} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
          <details>
            <summary>Tablo olarak göster</summary>
            <div className="chart-table" tabIndex={0} role="region" aria-label={title}>
              <table className="table">
                <thead><tr><th scope="col">Zaman</th><th scope="col" className="num">{unit}</th></tr></thead>
                <tbody>{points.map((point) => <tr key={point.time}><td>{full(point.time)}</td><td className="num">{number.format(point.value)}</td></tr>)}</tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
