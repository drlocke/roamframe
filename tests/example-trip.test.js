import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  parseTimeline,
  validateProject,
  mergeDays,
  distanceKm,
} from "../public/model.js";
import { prepareFilm, frameState } from "../public/film-plan.js";

const source = JSON.parse(
  await readFile(
    new URL("../examples/bordeaux-valencia-timeline.json", import.meta.url),
    "utf8",
  ),
);
const backup = JSON.parse(
  await readFile(
    new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
    "utf8",
  ),
);

test("Bordeaux example is an explicit fictional, restorable four-day road journey", () => {
  assert.match(source._note, /FICTIONAL DEMO/);
  assert.match(source._note, /not recorded GPS history/);
  assert.equal(backup.format, "roamframe-journey");
  assert.equal(backup.version, 1);
  const project = validateProject(backup.project);
  assert.match(project.title, /^DEMO/);
  assert.equal(project.startDate, "2026-09-01");
  assert.equal(project.endDate, "2026-09-04");
  assert.equal(project.days.length, 4);
  assert.deepEqual(
    [
      project.settings.aspect,
      project.settings.resolution,
      project.settings.fps,
    ],
    ["portrait", 1080, 30],
  );
  assert.equal(project.settings.vehicle, "bmw");
  assert.equal(project.settings.paint, "#165c45");
  assert.equal(project.settings.routeColor, "#dc3545");
  assert.equal(project.settings.duration, 8);
  assert.equal(project.settings.music, "none");
  assert.equal(project.settings.showCaptions, false);
  const points = project.days.flatMap((d) => d.trace);
  assert(points.length > 15000);
  assert(points[0].lat > 44.8 && points[0].lng < -0.5);
  assert(points.at(-1).lat < 39.5 && points.at(-1).lng < -0.3);
  // The second day climbs into Andorra; the fourth follows the coast south.
  assert(
    project.days[1].trace.some(
      (p) => p.lng > 1.4 && p.lng < 1.8 && p.lat > 42.45 && p.lat < 42.65,
    ),
  );
  assert(
    project.days[3].trace.some(
      (p) => p.lng > 0.3 && p.lng < 1.0 && p.lat > 40.4 && p.lat < 41.0,
    ),
  );
  const km = project.days.reduce((n, day) => n + distanceKm(day.trace), 0);
  assert(km > 940 && km < 1000);
});

test("Three hotel visits retain their entire overnight duration and resume the following morning", () => {
  const parsed = parseTimeline(source);
  assert.equal(parsed.days.length, 4);
  for (const [city, minutes] of [
    ["Toulouse", 1230],
    ["Andorra la Vella", 1140],
    ["Barcelona", 1140],
  ]) {
    const stay = parsed.days
      .flatMap((d) => d.stops)
      .filter((s) => s.name === `${city} · overnight hotel`);
    assert.equal(stay.length, 2, `${city} hotel splits across two local days`);
    assert.equal(
      stay.reduce((sum, s) => sum + s.durationMinutes, 0),
      minutes,
    );
    assert.equal(
      Date.parse(stay[0].arrival) + stay[0].durationMinutes * 60000,
      Date.parse(stay[1].arrival),
    );
  }
  assert.equal(parsed.stats.invalid, 0);
  assert.equal(parsed.stats.missingTimes, 0);
  assert(
    parsed.days.every((d) => d.trace.every((p) => p.time.endsWith("+02:00"))),
  );
  assert.deepEqual(mergeDays(parsed.days, parsed.days), parsed.days);
  assert.deepEqual(
    backup.project.days.map((d) => d.trace),
    parsed.days.map((d) => d.trace),
  );
  const plan = prepareFilm(backup.project);
  assert.equal(plan.days.length, 4);
  assert.equal(
    plan.days.reduce((n, d) => n + d.storyStops.length, 0),
    8,
  );
  for (const [index, expected] of [
    [1, "09:00"],
    [2, "08:30"],
    [3, "08:00"],
  ]) {
    const day = plan.days[index];
    assert.equal(
      day.storyStops[0].stop.name,
      ["", "Toulouse", "Andorra la Vella", "Barcelona"][index],
    );
    assert.equal(day.storyStops[0].stop.arrival.slice(11, 16), expected);
    assert.equal(day.storyStops[0].progress, 0);
  }
});

test("Fictional road trace has no artificial gap markers and the completed red trail reaches Valencia", () => {
  const project = validateProject(backup.project),
    plan = prepareFilm(project);
  assert.equal(plan.hasGaps, false);
  for (const day of plan.days)
    assert.equal(
      day.gaps.reduce((a, b) => a + b, 0),
      0,
    );
  const final = frameState(plan, plan.duration, 1080, 1920);
  assert.equal(final.routeProgress, 1);
  assert.equal(final.completedDayCount, 3);
  assert(final.position.lat < 39.5 && final.position.lng < -0.3);
  const trace = structuredClone(project.days[1].trace);
  project.days[1].stops.forEach((s) => {
    s.include = false;
  });
  assert.deepEqual(prepareFilm(project).days[1].trace, trace);
});
