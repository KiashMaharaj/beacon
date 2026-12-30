export type Place = [string, string, number, number, string, ...string[]];
const hubs: [string, number, number][] = [
  ["Cape Town", -33.925, 18.424],
  ["Johannesburg", -26.204, 28.047],
  ["Pretoria", -25.747, 28.229],
  ["Durban", -29.859, 31.021],
  ["Gqeberha", -33.96, 25.602],
  ["East London", -33.016, 27.91],
  ["Bloemfontein", -29.085, 26.16],
  ["Polokwane", -23.905, 29.46],
  ["Mbombela", -25.466, 30.985],
  ["Kimberley", -28.73, 24.77],
  ["Rustenburg", -25.67, 27.24],
];
export function directory(rows: Place[], ids: string[]) {
  const verified = new Set(ids),
    seen = new Set<string>();
  return rows.flatMap(([id, , lat, lon, sector]) => {
    if (!id || seen.has(id) || sector === "Parks" || sector === "Dog parks")
      return [];
    seen.add(id);
    let region = "Outside hubs",
      best = 35 ** 2;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) region = "Unknown";
    else
      for (const [city, y, x] of hubs) {
        const d =
          ((lat - y) * 111.2) ** 2 +
          ((lon - x) * 111.2 * Math.cos((y * Math.PI) / 180)) ** 2;
        if (d < best) {
          region = city;
          best = d;
        }
      }
    return [
      { region, sector: sector || "Unknown", verified: verified.has(id) },
    ];
  });
}
export function group(
  rows: ReturnType<typeof directory>,
  key: "region" | "sector",
) {
  const counts = new Map<
    string,
    { name: string; total: number; verified: number }
  >();
  for (const row of rows) {
    const name = row[key];
    const item = counts.get(name) ?? { name, total: 0, verified: 0 };
    item.total++;
    if (row.verified) item.verified++;
    counts.set(name, item);
  }
  return Array.from(counts.values()).sort((a, b) => b.total - a.total);
}
export function publicReport(rows: ReturnType<typeof directory>, date: string) {
  return [
    "Beacon  /  South Africa",
    "Public directory coverage • " + date,
    "Directory snapshot: December 2026",
    rows.length +
      " listed places excluding parks. Listings are not partnerships or evidence of active customers.",
    "",
    "Category · listed places",
    ...group(rows, "sector").map((x) => x.name + " · " + x.total),
    "",
    "Source: Beacon directory, © OpenStreetMap contributors (ODbL). https://www.openstreetmap.org/copyright",
  ].join("\n");
}
