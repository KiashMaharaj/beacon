import { directory, group, publicReport, type Place } from "../coverage";
test("regional comparison excludes parks, duplicates and owner data", () => {
  const rows: Place[] = [
    ["a", "Private name", -29.86, 31.02, "Vets"],
    ["a", "Duplicate", -29.86, 31.02, "Vets"],
    ["b", "Park", -29.86, 31.02, "Parks"],
    ["c", "Remote", -30, 22, "Boarding"],
    ["d", "Other", NaN, 0, ""],
  ];
  const x = directory(rows, ["a"]);
  expect(group(x, "region")).toEqual([
    { name: "Durban", total: 1, verified: 1 },
    { name: "Outside hubs", total: 1, verified: 0 },
    { name: "Unknown", total: 1, verified: 0 },
  ]);
  expect(publicReport(x, "today")).toBe(
    publicReport(directory(rows, []), "today"),
  );
  expect(publicReport(x, "today")).not.toMatch(
    /Durban|Private name|31.02|verified/i,
  );
  expect(group([], "sector")).toEqual([]);
});
test("dense verified coverage has explicit denominator", () => {
  const x = directory(
    Array.from({ length: 500 }, (_, n) => [
      String(n),
      "",
      -33.925,
      18.424,
      "Vets",
    ]),
    ["1", "2"],
  );
  expect(group(x, "region")).toEqual([
    { name: "Cape Town", total: 500, verified: 2 },
  ]);
});
