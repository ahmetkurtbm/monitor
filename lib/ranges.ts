/** Proje sayfasındaki zaman aralıkları: ?range=24h */
export const RANGES = [
  { id: "1h", label: "1 saat", minutes: 60 },
  { id: "6h", label: "6 saat", minutes: 360 },
  { id: "24h", label: "24 saat", minutes: 1440 },
  { id: "7d", label: "7 gün", minutes: 10_080 },
] as const;

export const findRange = (id: unknown) => RANGES.find((range) => range.id === id) ?? RANGES[2];
