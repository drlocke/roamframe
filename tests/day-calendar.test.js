import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseTimeline } from "../public/model.js";
import {
  MIN_LEVEL,
  describeDay,
  describeTotals,
  formatDistance,
  formatSpan,
  inRange,
  monthDates,
  pickDay,
  rangeTotals,
  recordedMonths,
  shiftDate,
  snapRange,
  summarizeDays,
} from "../public/day-calendar.js";

const at = (date, hour, lat, lng = -1) => ({
  lat,
  lng,
  time: `${date}T${String(hour).padStart(2, "0")}:00:00Z`,
});
/** An invented day: a drive of roughly `km` north, and some visits. */
const day = (date, km, visits = 0, extra = {}) => ({
  date,
  trace: [at(date, 8, 45), at(date, 12, 45 + km / 111.2)],
  stops: Array.from({ length: visits }, (_, i) => ({ name: `Place ${i}` })),
  activities: [],
  ...extra,
});

test("Day summaries report distance, real visits and travel modes", () => {
  const [summary] = summarizeDays([
    day("2026-05-02", 100, 2, {
      stops: [
        { name: "Day start" },
        { name: "Harbour" },
        { name: "Stop · 45.000, -1.000" },
        { name: "Day end" },
      ],
      activities: [{ mode: "drive" }, { mode: "walk" }, { mode: "drive" }],
    }),
  ]);
  assert.ok(Math.abs(summary.km - 100) < 1);
  assert.equal(summary.visits, 2);
  assert.deepEqual(summary.modes, ["drive", "walk"]);
  assert.equal(
    describeDay(summary, "km"),
    "about 100 km · 2 visits · driving, walking",
  );
});

test("The fill level grows with activity and never hides a recorded day", () => {
  const levels = summarizeDays([
    day("2026-05-01", 0),
    day("2026-05-02", 20, 1),
    day("2026-05-03", 200, 3),
    day("2026-05-04", 400, 6),
  ]).map((s) => s.level);
  assert.equal(levels[0], MIN_LEVEL);
  assert.equal(levels.at(-1), 1);
  for (let i = 1; i < levels.length; i++) assert.ok(levels[i] > levels[i - 1]);
});

test("One flight does not flatten the other days", () => {
  const days = [
      day("2026-03-01", 60, 2),
      day("2026-03-02", 400, 3),
      day("2026-03-03", 5000, 2),
    ],
    [ordinary, drive, flight] = summarizeDays(days).map((s) => s.level);
  assert.ok(ordinary > 0.3);
  assert.ok(drive > 0.6);
  assert.ok(flight > drive);
});

test("A rare trip stands out in a long uniform history", () => {
  const days = Array.from({ length: 200 }, (_, i) =>
    day(shiftDate("2026-01-01", i), 15, 2),
  );
  days[150] = day(days[150].date, 420, 6);
  const levels = summarizeDays(days).map((s) => s.level);
  assert.ok(levels[150] > 0.9);
  assert.ok(levels[10] < 0.4);
});

test("Raw GPS histories without visits use the full scale", () => {
  const levels = summarizeDays([
    day("2026-05-01", 10),
    day("2026-05-02", 300),
  ]).map((s) => s.level);
  assert.ok(levels[1] > 0.99);
  assert.ok(levels[0] < 0.3);
});

test("A file without any movement or visits still has valid levels", () => {
  for (const { level } of summarizeDays([
    day("2026-05-01", 0),
    day("2026-05-02", 0),
  ]))
    assert.equal(level, MIN_LEVEL);
});

test("A stale far-away sample does not count as distance", () => {
  const date = "2026-05-02",
    [summary] = summarizeDays([
      day(date, 0, 0, {
        trace: [at(date, 8, 45), at(date, 9, 55), at(date, 10, 45.01)],
      }),
    ]);
  assert.ok(summary.km < 5);
});

test("Two taps choose a range in either order", () => {
  let range = { start: "", end: "", active: "start" };
  range = pickDay(range, "2026-05-10");
  assert.deepEqual(range, {
    start: "2026-05-10",
    end: "2026-05-10",
    active: "end",
  });
  assert.deepEqual(pickDay(range, "2026-05-14"), {
    start: "2026-05-10",
    end: "2026-05-14",
    active: "start",
  });
  assert.deepEqual(pickDay(range, "2026-05-03"), {
    start: "2026-05-03",
    end: "2026-05-10",
    active: "start",
  });
});

test("Each end of a finished range can be changed on its own", () => {
  const range = { start: "2026-05-10", end: "2026-05-14" };
  assert.deepEqual(pickDay({ ...range, active: "start" }, "2026-05-12"), {
    start: "2026-05-12",
    end: "2026-05-14",
    active: "end",
  });
  assert.deepEqual(pickDay({ ...range, active: "end" }, "2026-05-20"), {
    start: "2026-05-10",
    end: "2026-05-20",
    active: "start",
  });
  // A first day after the last one begins a new range.
  assert.deepEqual(pickDay({ ...range, active: "start" }, "2026-06-01"), {
    start: "2026-06-01",
    end: "2026-06-01",
    active: "end",
  });
});

test("Range totals count recorded days and the empty ones between them", () => {
  const summaries = summarizeDays([
      day("2026-05-30", 10, 1),
      day("2026-05-31", 20, 1),
      day("2026-06-03", 30, 2),
      day("2026-06-09", 40, 4),
    ]),
    totals = rangeTotals(summaries, { start: "2026-05-31", end: "2026-06-03" });
  assert.equal(totals.days, 2);
  assert.equal(totals.visits, 3);
  assert.equal(totals.emptyDays, 2);
  assert.equal(
    describeTotals(totals, "km"),
    "2 days · about 50 km · 3 visits · 2 days without records skipped",
  );
  assert.deepEqual(rangeTotals(summaries, { start: "", end: "" }), {
    days: 0,
    km: 0,
    visits: 0,
    emptyDays: 0,
  });
  assert.equal(inRange("2026-06-01", { start: "", end: "" }), false);
});

test("A saved range is narrowed to the recorded days inside it", () => {
  const days = ["2026-05-02", "2026-05-03", "2026-05-09"].map((date) => ({
    date,
  }));
  assert.deepEqual(
    snapRange(days, { start: "2026-05-01", end: "2026-05-07" }),
    { start: "2026-05-02", end: "2026-05-03" },
  );
  // Without a recorded day inside, all days are offered.
  for (const range of [
    { start: "2026-05-05", end: "2026-05-06" },
    { start: "", end: "" },
  ])
    assert.deepEqual(snapRange(days, range), {
      start: "2026-05-02",
      end: "2026-05-09",
    });
});

test("Months list only recorded ones and start their weeks on Monday", () => {
  assert.deepEqual(
    recordedMonths([
      { date: "2025-12-31" },
      { date: "2026-02-01" },
      { date: "2026-02-28" },
    ]),
    [
      { month: "2025-12", days: 1 },
      { month: "2026-02", days: 2 },
    ],
  );
  // 1 February 2026 is a Sunday; 1 June 2026 is a Monday.
  assert.equal(monthDates("2026-02").lead, 6);
  assert.equal(monthDates("2026-02").dates.length, 28);
  assert.equal(monthDates("2026-06").lead, 0);
  assert.equal(monthDates("2028-02").dates.at(-1), "2028-02-29");
  assert.equal(monthDates("2026-12").dates.at(-1), "2026-12-31");
});

test("Distances and dates read naturally", () => {
  assert.equal(formatDistance(0.4), "under 1 km");
  assert.equal(formatDistance(1609.344, "mi"), "about 1,000 mi");
  assert.equal(formatSpan("2026-05-02", "2026-05-02"), "2 May 2026");
  assert.match(formatSpan("2026-05-02", "2026-05-09"), /^2\s?–\s?9 May 2026$/);
});

test("Summaries match the example Timeline and leave its days unchanged", async () => {
  const { days } = parseTimeline(
      await readFile(
        new URL("../examples/bordeaux-valencia-timeline.json", import.meta.url),
        "utf8",
      ),
    ),
    before = JSON.stringify(days),
    summaries = summarizeDays(days);
  assert.equal(JSON.stringify(days), before);
  assert.deepEqual(
    summaries.map((s) => s.date),
    ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04"],
  );
  assert.ok(summaries.every((s) => s.km > 100 && s.level > 0.5));
});

test("The offline app shell includes the calendar", async () => {
  const worker = await readFile(
    new URL("../public/sw.js", import.meta.url),
    "utf8",
  );
  assert.match(worker, /"day-calendar\.js"/);
});
