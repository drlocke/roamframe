import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createProject, distanceKm } from "../public/model.js";
import {
  prepareFilm,
  frameState,
  mercatorProject,
  endingCamera,
} from "../public/film-plan.js";
import { endingLayout, getTripStats } from "../public/trip-stats.js";
import { vehicleLength } from "../public/film-style.js";

const stop = (arrival, lat, lng, durationMinutes = 60, include = true) => ({
  id: arrival + lat,
  name: "A place",
  arrival,
  lat,
  lng,
  durationMinutes,
  include,
});
function fixture() {
  return createProject(
    [
      {
        date: "2026-06-01",
        included: true,
        title: "First day",
        caption: "",
        trace: [
          { lat: 44, lng: 1, time: "2026-06-01T08:00:00+02:00" },
          { lat: 47, lng: 13, time: "2026-06-01T17:00:00+02:00" },
        ],
        stops: [
          stop("2026-06-01T08:00:00+02:00", 49, 8),
          stop("2026-06-01T17:00:00+02:00", 47, 13, 420),
        ],
      },
      {
        date: "2026-06-02",
        included: true,
        title: "Second day",
        caption: "",
        trace: [
          { lat: 47, lng: 13, time: "2026-06-02T09:00:00+02:00" },
          { lat: 39.4, lng: 21.7, time: "2026-06-02T20:00:00+03:00" },
        ],
        stops: [
          stop("2026-06-02T00:00:00+02:00", 47, 13, 540, false),
          stop("2026-06-02T09:00:00+02:00", 47.0001, 13.0001, 0),
          stop("2026-06-02T20:00:00+03:00", 39.4, 21.7),
        ],
      },
    ],
    "A journey",
  );
}

test("Trip statistics use included GPS distances, distinct selected places and local timed nights", () => {
  const p = fixture(),
    before = JSON.stringify(p),
    stats = getTripStats(p),
    planStats = getTripStats(p, prepareFilm(p));
  assert(Math.abs(planStats.distanceKm - stats.distanceKm) < 1e-9);
  assert.deepEqual(planStats.metrics, stats.metrics);
  assert.equal(
    stats.distanceKm,
    p.days.reduce((s, d) => s + distanceKm(d.trace), 0),
  );
  assert.equal(stats.includedDays, 2);
  assert.equal(stats.places, 3);
  assert.equal(stats.overnightStays, 1);
  assert.equal(stats.metrics[0].label, "km · est.");
  assert.equal(JSON.stringify(p), before);
  p.settings.units = "mi";
  const miles = getTripStats(p);
  assert.equal(miles.distanceKm, stats.distanceKm);
  assert(
    Math.abs(miles.distance / stats.distanceKm - 0.621371192237334) < 1e-12,
  );
  assert.equal(miles.metrics[0].label, "mi · est.");
});

test("Excluded days and inclusive date filters affect every trip statistic", () => {
  const p = fixture();
  p.days[0].included = false;
  const stats = getTripStats(p);
  assert.equal(stats.includedDays, 1);
  assert.equal(stats.distanceKm, distanceKm(p.days[1].trace));
  assert.equal(stats.places, 2);
  assert.equal(stats.overnightStays, 0);
  p.days[0].included = true;
  p.startDate = "2026-06-02";
  assert.deepEqual(getTripStats(p), stats);
  p.startDate = "2026-06-01";
  p.endDate = "2026-06-01";
  assert.equal(getTripStats(p).includedDays, 1);
  assert.equal(getTripStats(p).overnightStays, 1);
});

test("Short midnight visits and raw GPS gaps never invent overnight stays", () => {
  const p = fixture();
  p.days[0].stops = [stop("2026-06-01T23:50:00+02:00", 47, 13, 10)];
  p.days[1].stops = [stop("2026-06-02T00:00:00+02:00", 47, 13, 10)];
  assert.equal(getTripStats(p).overnightStays, 0);
  p.days.forEach((d) => (d.stops = []));
  const stats = getTripStats(p);
  assert.equal(stats.overnightStays, 0);
  assert.equal(stats.places, 0);
  assert(!stats.metrics.some((m) => m.key === "nights"));
});

test("Place clustering crosses the antimeridian and poles without merging distant places", () => {
  const p = fixture();
  p.days = [p.days[0]];
  p.days[0].stops = [
    stop("2026-06-01T08:00:00Z", 0, 179.9995),
    stop("2026-06-01T08:00:00Z", 0, -179.9995),
    stop("2026-06-01T08:00:00Z", 89.9995, 0),
    stop("2026-06-01T08:00:00Z", 89.9995, 180),
    stop("2026-06-01T08:00:00Z", 10, 0),
    stop("2026-06-01T08:00:00Z", 10.00125, 0),
    stop("2026-06-01T08:00:00Z", 10.0015, 0),
  ];
  // Each first pair is within 150 m, while the final point is over 150 m
  // from its cluster's representative, even though it is near another member.
  assert.equal(getTripStats(p).places, 4);
});

test("Nearby visits keep the first matching place when more than one cluster is in range", () => {
  const p = fixture();
  p.days = [p.days[0]];
  p.days[0].stops = [
    stop("2026-06-01T20:00:00Z", 0, 0, 120),
    stop("2026-06-01T08:00:00Z", 0, 0.002, 60),
    stop("2026-06-01T22:00:00Z", 0, 0.001, 120),
  ];
  const stats = getTripStats(p);
  assert.equal(stats.places, 2);
  assert.equal(stats.overnightStays, 1);
});

test("The supported 20,000-stop bound yields correct statistics without all-pairs comparisons", () => {
  const p = fixture();
  p.days = [p.days[0]];
  p.days[0].stops = Array.from({ length: 20000 }, (_, index) => ({
    ...stop(
      "2026-06-01T08:00:00Z",
      -24.5 + Math.floor(index / 400),
      -179.55 + (index % 400) * 0.9,
    ),
    id: String(index),
  }));
  const stats = getTripStats(p);
  assert.equal(stats.places, 20000);
  assert.equal(stats.overnightStays, 0);
  assert.equal(stats.includedDays, 1);
});

test("The example recaps four days, five places and three recorded overnight stays", async () => {
  const p = JSON.parse(
    await readFile(
      new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
    ),
  ).project;
  const stats = getTripStats(p);
  assert.equal(stats.includedDays, 4);
  assert.equal(stats.places, 5);
  assert.equal(stats.overnightStays, 3);
  assert(stats.distanceKm > 940 && stats.distanceKm < 1000);
  for (const [width, height] of [
    [1080, 1920],
    [1920, 1080],
    [1080, 1080],
  ])
    assertFits(p, width, height);
  const state = frameState(prepareFilm(p), p.settings.duration, 1080, 1920),
    c = mercatorProject(state.center),
    q = mercatorProject(state.position),
    carRadius = vehicleLength(state, 1080, 1920) * 0.6,
    x = 540 + (q.x - c.x) * 2 ** state.zoom,
    y = 960 + (q.y - c.y) * 2 ** state.zoom,
    { map, card } = endingLayout(1080, 1920);
  assert(x - carRadius >= 0 && x + carRadius < 1080);
  assert(y - carRadius >= 0 && y + carRadius < map.bottom);
  assert(card.y + card.height <= 1920 * 0.87);
});

function assertFits(p, width, height) {
  const plan = prepareFilm(p),
    state = frameState(plan, plan.duration, width, height),
    center = mercatorProject(state.center),
    rect = endingLayout(width, height).map;
  for (const day of plan.days) {
    const points = [
      ...day.coordinates.map(([lng, lat]) => ({ lng, lat })),
      ...day.storyStops.map(({ stop }) => ({
        lat: stop.lat,
        lng:
          stop.lng +
          360 *
            Math.round(
              ((day.coordinates[0]?.[0] ?? stop.lng) - stop.lng) / 360,
            ),
      })),
    ];
    for (const point of points) {
      const q = mercatorProject(point),
        x = width / 2 + (q.x - center.x) * 2 ** state.zoom,
        y = height / 2 + (q.y - center.y) * 2 ** state.zoom;
      assert(
        x >= rect.left && x <= rect.right,
        `x=${x} outside ${rect.left}..${rect.right}`,
      );
      assert(
        y >= rect.top && y <= rect.bottom,
        `y=${y} outside ${rect.top}..${rect.bottom}`,
      );
    }
  }
  const card = endingLayout(width, height).card;
  assert(rect.bottom < card.y);
  assert(card.y + card.height < height * 0.94);
  assert.equal(state.statsOpacity, 1);
}

test("Closing overview fits the complete route and edited markers above the card in every aspect", () => {
  const p = fixture();
  p.days[0].stops[0].lat = 61;
  p.days[0].stops[0].lng = -15;
  for (const [width, height] of [
    [1080, 1920],
    [1920, 1080],
    [1080, 1080],
    [540, 960],
  ])
    assertFits(p, width, height);
  p.days[0].included = false;
  assertFits(p, 1080, 1920);
});

test("Closing framing uses exact Mercator for polar and antimeridian routes", () => {
  const p = fixture();
  p.days = [p.days[0]];
  p.endDate = p.days[0].date;
  p.days[0].trace[0] = { ...p.days[0].trace[0], lat: 72, lng: 179 };
  p.days[0].trace[1] = { ...p.days[0].trace[1], lat: 84, lng: -178 };
  p.days[0].stops = [
    stop("2026-06-01T08:00:00+02:00", 72, 179),
    stop("2026-06-01T17:00:00+02:00", 84, -178),
  ];
  // Without this label so long a silence would count as a flight.
  p.days[0].activities = [
    {
      start: "2026-06-01T08:00:00+02:00",
      end: "2026-06-01T17:00:00+02:00",
      mode: "drive",
    },
  ];
  assertFits(p, 1080, 1920);
  const plan = prepareFilm(p),
    native = endingCamera(plan, 1080, 1920),
    preview = endingCamera(plan, 540, 960);
  assert.deepEqual(native.center, preview.center);
  assert(Math.abs(native.zoom - preview.zoom - 1) < 1e-12);
  assert(plan.bounds.maxLng - plan.bounds.minLng < 4);
});

test("Stats fade in after the ending camera settles and the final route holds still", () => {
  const p = fixture();
  p.settings.duration = 8;
  const plan = prepareFilm(p),
    start = plan.duration - plan.outro,
    fitTime = start + plan.endingZoomDuration;
  assert.equal(plan.outro, 2.4);
  assert(Math.abs(plan.endingZoomDuration - 0.8) < 1e-12);
  assert.equal(frameState(plan, start).statsOpacity, 0);
  assert.equal(frameState(plan, fitTime - 0.01).statsOpacity, 0);
  assert(frameState(plan, fitTime + 0.1).statsOpacity > 0);
  const a = frameState(plan, fitTime + 0.3),
    b = frameState(plan, 8);
  assert.deepEqual(a.center, b.center);
  assert.equal(a.zoom, b.zoom);
  assert.equal(b.statsOpacity, 1);
  assert(plan.duration - fitTime >= 1.5);
  p.settings.showStats = false;
  const short = prepareFilm(p);
  assert.equal(short.outro, 0.55);
  assert.equal(frameState(short, 8).statsOpacity, 0);
  p.settings.showStats = true;
  p.settings.outro = false;
  const disabled = prepareFilm(p);
  assert.equal(disabled.outro, 0);
  assert.equal(frameState(disabled, 8).statsOpacity, 0);
});
