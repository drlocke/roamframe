import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createProject } from "../public/model.js";
import { prepareFilm } from "../public/film-plan.js";
import { endingLayout, getTripStats } from "../public/trip-stats.js";
import { overviewContent, overviewDates } from "../public/overview-card.js";

const fixture = async () =>
  JSON.parse(
    await readFile(
      new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
    ),
  ).project;

test("The editorial overview describes the actual included example without branding or guessed facts", async () => {
  const p = await fixture(),
    before = JSON.stringify(p),
    plan = prepareFilm(p),
    content = overviewContent(p, plan, getTripStats(p, plan));
  assert.equal(content.origin, "Bordeaux");
  assert.equal(content.destination, "Valencia");
  assert.equal(content.dateRange, "01–04 SEPTEMBER 2026");
  assert.equal(content.distance, "971");
  assert.equal(content.distanceUnit, "km");
  assert.equal(content.estimateLabel, "estimated");
  assert.deepEqual(content.secondary, [
    { key: "days", value: "4", label: "days" },
    { key: "places", value: "5", label: "places" },
    { key: "nights", value: "3", label: "nights" },
  ]);
  assert.equal(content.samePlace, false);
  assert.equal(JSON.stringify(p), before);
});

test("Overview endpoints and dates follow included days, while units follow the journey", async () => {
  const p = await fixture();
  p.days[0].included = false;
  p.settings.units = "miles";
  const plan = prepareFilm(p),
    content = overviewContent(p, plan, getTripStats(p, plan));
  assert.equal(content.origin, "Toulouse");
  assert.equal(content.destination, "Valencia");
  assert.equal(content.dateRange, "02–04 SEPTEMBER 2026");
  assert.equal(content.distanceUnit, "mi");
  assert.equal(content.secondary.find((s) => s.key === "days").value, "3");
});

test("Calendar typography preserves original local dates across months and years", () => {
  assert.equal(overviewDates("2026-09-01", "2026-09-01"), "01 SEPTEMBER 2026");
  assert.equal(
    overviewDates("2026-08-30", "2026-09-04"),
    "30 AUGUST — 04 SEPTEMBER 2026",
  );
  assert.equal(
    overviewDates("2026-12-30", "2027-01-02"),
    "30 DECEMBER 2026 — 02 JANUARY 2027",
  );
  assert.equal(overviewDates(undefined, "2026-09-04"), "");
  assert.equal(overviewDates("2026-13-01", "2026-09-04"), "");
});

test("A route without named places retains a useful custom title rather than inventing cities", () => {
  const p = createProject([], "DEMO · Along the coast"),
    plan = prepareFilm(p),
    content = overviewContent(p, plan, getTripStats(p, plan));
  assert.equal(content.origin, "");
  assert.equal(content.destination, "Along the coast");
  assert.equal(content.dateRange, "");
});

test("The portrait overview reserves Story-safe type without covering its route", () => {
  for (const [width, height] of [
    [1080, 1920],
    [540, 960],
    [1080, 1080],
    [1920, 1080],
  ]) {
    const layout = endingLayout(width, height);
    assert(layout.header.y >= 0);
    assert(layout.header.y + layout.header.height < layout.map.top);
    assert(layout.map.bottom < layout.recap.y);
    assert(layout.recap.y + layout.recap.height < height * 0.94);
    assert.equal(layout.card, layout.recap);
    if (height > width * 1.2) {
      assert(layout.header.y >= height * 0.13);
      assert(layout.recap.y + layout.recap.height <= height * 0.87);
      assert(layout.map.bottom - layout.map.top >= height * 0.37);
    }
  }
});
