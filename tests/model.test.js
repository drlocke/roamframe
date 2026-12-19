import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  parseTimeline,
  mergeDays,
  createProject,
  validateProject,
  isStopIncluded,
  filmDays,
  defaults,
  distanceKm,
  coordinates,
} from "../public/model.js";
const load = async (name) =>
  JSON.parse(
    await readFile(new URL("../examples/" + name, import.meta.url), "utf8"),
  );
const visit = (
  start = "2026-06-01T23:20:00+02:00",
  end = "2026-06-02T01:10:00+02:00",
) => ({
  startTime: start,
  endTime: end,
  visit: {
    topCandidate: {
      placeLocation: { latLng: "47.2692°, 11.4041°" },
      name: "Innsbruck",
    },
  },
});
test("Android degree coordinates, activities, path offsets and rawSignals", async () => {
  const source = await load("android.json");
  source.rawSignals = [
    {
      position: {
        LatLng: "47.26°, 11.40°",
        timestamp: "2026-06-12T22:30:00+02:00",
      },
    },
  ];
  const r = parseTimeline(source);
  assert.equal(r.days.length, 3);
  assert(r.days[0].trace.some((p) => p.lat === 47.26));
  assert.equal(r.days[0].stops[0].name, "Garmisch morning");
  assert(r.days[0].trace.some((p) => p.time.endsWith("+02:00")));
});
test("iPhone bare array, geo and minute offsets retain local dates", async () => {
  const r = parseTimeline(await load("iphone.json"));
  assert.equal(r.days.length, 2);
  assert.equal(r.days[0].date, "2026-07-01");
  assert(
    r.days[1].trace.some((p) => p.time === "2026-07-02T08:15:00.000-07:00"),
  );
  assert.match(r.days[0].stops[0].name, /Stop/);
  assert.equal(
    r.days.reduce(
      (n, d) => n + d.stops.reduce((s, v) => s + v.durationMinutes, 0),
      0,
    ),
    110,
  );
});
test("Legacy semantic E7 and waypointPath preserve coordinates", async () => {
  const r = parseTimeline(await load("legacy-semantic.json"));
  assert(r.days[0].trace.some((p) => p.lat === 48.5 && p.lng === 11.5));
  assert(r.warnings.some((w) => w.includes("interpolated")));
});
test("Legacy simplifiedRawPath timestampMs", () => {
  const r = parseTimeline({
    timelineObjects: [
      {
        activitySegment: {
          startLocation: { latitudeE7: 500000000, longitudeE7: 100000000 },
          endLocation: { latitudeE7: 510000000, longitudeE7: 110000000 },
          duration: {
            startTimestampMs: "1704067200000",
            endTimestampMs: "1704070800000",
          },
          simplifiedRawPath: {
            points: [
              {
                latE7: 505000000,
                lngE7: 105000000,
                timestampMs: "1704069000000",
              },
            ],
          },
        },
      },
    ],
  });
  assert(r.days[0].trace.some((p) => p.lat === 50.5));
});
test("Raw stationary clusters retain every original GPS sample exactly", async () => {
  const r = parseTimeline(await load("raw.json"));
  assert.equal(r.days[0].trace.length, 4);
  assert.equal(r.days[0].stops.length, 1);
  assert.equal(r.days[0].stops[0].durationMinutes, 25);
  assert.equal(r.stats.rawClusters, 1);
});
test("Overnight visits split at local midnight without duration loss", () => {
  const r = parseTimeline({
    semanticSegments: [
      visit("2026-06-01T23:20:00-07:00", "2026-06-03T01:10:00-07:00"),
    ],
  });
  assert.deepEqual(
    r.days.map((d) => d.date),
    ["2026-06-01", "2026-06-02", "2026-06-03"],
  );
  assert.equal(
    r.days.reduce(
      (n, d) => n + d.stops.reduce((s, v) => s + v.durationMinutes, 0),
      0,
    ),
    1550,
  );
  assert.equal(r.days[0].stops[0].durationMinutes, 40);
});
test("Monthly/duplicate merging preserves edited markers and chapters", () => {
  const one = parseTimeline({ semanticSegments: [visit()] }).days,
    edited = structuredClone(one);
  edited[0].title = "Edited chapter";
  edited[0].included = false;
  Object.assign(edited[0].stops[0], {
    name: "My hotel",
    include: false,
    lat: 42,
    arrival: "2026-06-01T23:30:00+02:00",
  });
  const merged = mergeDays(edited, one);
  assert.equal(merged[0].title, "Edited chapter");
  assert.equal(merged[0].included, false);
  assert.equal(merged[0].stops.length, edited[0].stops.length);
  assert.equal(merged[0].stops[0].name, "My hotel");
  assert.deepEqual(merged[0].trace, one[0].trace);
});
test("Major-stop duration, endpoints, include-all and individual overrides", () => {
  const stops = [
    { durationMinutes: 0, include: null },
    { durationMinutes: 29, include: null },
    { durationMinutes: 5, include: null },
  ];
  assert.equal(isStopIncluded(stops[0], 0, stops, defaults), true);
  assert.equal(isStopIncluded(stops[1], 1, stops, defaults), false);
  stops[1].durationMinutes = 31;
  assert.equal(isStopIncluded(stops[1], 1, stops, defaults), true);
  stops[1].include = false;
  assert.equal(
    isStopIncluded(stops[1], 1, stops, { ...defaults, allStops: true }),
    false,
  );
  stops[1].include = true;
  assert.equal(
    isStopIncluded(stops[1], 1, stops, { ...defaults, minStopMinutes: 1000 }),
    true,
  );
  assert.equal(
    isStopIncluded(stops[2], 2, stops, { ...defaults, retainEndpoints: false }),
    false,
  );
});
test("Skipping/moving markers leaves actual trace unchanged", () => {
  const p = createProject(parseTimeline({ semanticSegments: [visit()] }).days),
    before = JSON.stringify(p.days.map((d) => d.trace));
  p.days[0].stops[0].include = false;
  p.days[0].stops[0].lat = 0;
  assert.equal(JSON.stringify(p.days.map((d) => d.trace)), before);
});
test("Date filter is inclusive and whole-day exclusion affects film", () => {
  const p = createProject(
    parseTimeline({
      semanticSegments: [
        visit("2026-01-01T08:00:00Z", "2026-01-01T09:00:00Z"),
        visit("2026-01-02T08:00:00Z", "2026-01-02T09:00:00Z"),
        visit("2026-01-03T08:00:00Z", "2026-01-03T09:00:00Z"),
      ],
    }).days,
  );
  p.startDate = "2026-01-02";
  p.days[2].included = false;
  assert.deepEqual(
    filmDays(p).map((d) => d.date),
    ["2026-01-02"],
  );
});
test("Strict backup roundtrip, stable IDs, isolated clone and invalid fields", () => {
  const p = createProject(
    parseTimeline({ semanticSegments: [visit()] }).days,
    "Alpine loop",
  );
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(p))), p);
  const q = validateProject(p);
  q.title = "Other";
  assert.equal(p.title, "Alpine loop");
  for (const mutate of [
    (x) => (x.schemaVersion = 2),
    (x) => (x.extra = "secret"),
    (x) => (x.settings.music = "bad"),
    (x) => (x.days[0].trace[0].lat = 91),
    (x) => (x.days[0].stops[0].durationMinutes = -1),
    (x) => (x.days[0].stops[0].id = "../etc/passwd"),
    (x) => (x.days[0].stops[0].extra = true),
    (x) => (x.days[0].date = "2026-02-31"),
    (x) => x.days.push(structuredClone(x.days[0])),
    (x) => (x.settings.volume = 10),
  ]) {
    const bad = structuredClone(p);
    mutate(bad);
    assert.throws(() => validateProject(bad), /Invalid journey backup/);
  }
});
test("Invalid imports and individual invalid records produce accurate warnings", () => {
  for (const v of [
    "not json",
    null,
    {},
    [],
    { semanticSegments: [{}] },
    {
      locations: [
        {
          latitudeE7: 910000000,
          longitudeE7: 0,
          timestamp: "2026-01-01T00:00:00Z",
        },
      ],
    },
  ])
    assert.throws(() => parseTimeline(v));
  const r = parseTimeline({
    semanticSegments: [
      visit(),
      {
        startTime: "2026-06-01T08:00:00Z",
        endTime: "2026-06-01T09:00:00Z",
        timelinePath: [{ point: "geo:95,2", time: "2026-06-01T08:10:00Z" }],
      },
    ],
  });
  assert(r.warnings.some((w) => w.includes("invalid")));
  assert.equal(r.stats.invalid, 1);
});
test("Coordinates reject impossible input and distance is estimated between points", () => {
  assert.equal(coordinates("geo:91,3"), null);
  assert.equal(coordinates("garbage"), null);
  assert.equal(coordinates({ lat: 10 }), null);
  assert.equal(coordinates({ latitude: null, longitude: null }), null);
  assert(
    Math.abs(
      distanceKm([
        { lat: 0, lng: 0 },
        { lat: 0, lng: 1 },
      ]) - 111.195,
    ) < 0.01,
  );
});
test("Activity UTC samples inherit explicit local offset and Android offset metadata", () => {
  const r = parseTimeline({
    semanticSegments: [
      {
        startTime: "2026-01-01T23:00:00Z",
        endTime: "2026-01-01T23:50:00Z",
        startTimeTimezoneUtcOffsetMinutes: 120,
        endTimeTimezoneUtcOffsetMinutes: 120,
        timelinePath: [{ point: "geo:48,11", time: "2026-01-01T23:30:00Z" }],
      },
    ],
  });
  assert.equal(r.days[0].date, "2026-01-02");
  assert.equal(r.days[0].trace[0].time, "2026-01-02T01:30:00.000+02:00");
});

test("Activity-only days receive selected endpoint markers without trace changes", () => {
  const r = parseTimeline({
    semanticSegments: [
      {
        startTime: "2026-01-01T08:00:00Z",
        endTime: "2026-01-01T09:00:00Z",
        timelinePath: [
          { point: "geo:48,11", time: "2026-01-01T08:00:00Z" },
          { point: "geo:49,12", time: "2026-01-01T09:00:00Z" },
        ],
      },
    ],
  });
  const d = r.days[0];
  assert.equal(d.trace.length, 2);
  assert.deepEqual(
    d.stops.map((s) => s.name),
    ["Day start", "Day end"],
  );
  assert(d.stops.every((s, i) => isStopIncluded(s, i, d.stops, defaults)));
  assert(
    d.stops.every(
      (s, i) =>
        !isStopIncluded(s, i, d.stops, { ...defaults, retainEndpoints: false }),
    ),
  );
});

test("Close-up zoom validates bounded half-steps and preserves strict backup fields", () => {
  const p = createProject(parseTimeline({ semanticSegments: [visit()] }).days);
  assert.equal(p.settings.stopZoom, 11.5);
  for (const value of [9, 11.5, 16]) {
    p.settings.stopZoom = value;
    assert.equal(validateProject(p).settings.stopZoom, value);
  }
  for (const value of [
    8.5,
    16.5,
    11.25,
    "11.5",
    null,
    undefined,
    NaN,
    Infinity,
  ]) {
    const invalid = structuredClone(p);
    invalid.settings.stopZoom = value;
    assert.throws(() => validateProject(invalid), /close-up zoom/);
  }
  const missing = structuredClone(p);
  delete missing.settings.duration;
  assert.throws(() => validateProject(missing), /missing required fields/);
  const unknown = structuredClone(p);
  unknown.settings.zoom = 11.5;
  assert.throws(() => validateProject(unknown), /unexpected fields/);
});

test("Older schema-1 journeys gain new optional defaults without mutation", () => {
  const original = createProject(
    parseTimeline({ semanticSegments: [visit()] }).days,
  );
  delete original.settings.stopZoom;
  delete original.settings.showStats;
  original.settings.duration = 60;
  original.settings.music = "wander";
  const restored = validateProject(original);
  assert.equal(Object.hasOwn(original.settings, "stopZoom"), false);
  assert.equal(Object.hasOwn(original.settings, "showStats"), false);
  assert.equal(restored.settings.stopZoom, defaults.stopZoom);
  assert.equal(restored.settings.showStats, true);
  assert.equal(restored.settings.duration, 60);
  assert.equal(restored.settings.music, "wander");
  restored.settings.style = "satellite";
  assert.equal(validateProject(restored).settings.style, "satellite");
  const incomplete = structuredClone(original);
  delete incomplete.settings.fps;
  assert.throws(() => validateProject(incomplete), /missing required fields/);
});

test("Trip stats is a strict boolean and preserves preference when the ending is disabled", () => {
  const p = createProject(parseTimeline({ semanticSegments: [visit()] }).days);
  assert.equal(p.settings.showStats, true);
  p.settings.outro = false;
  for (const value of [true, false]) {
    p.settings.showStats = value;
    const validated = validateProject(p);
    assert.equal(validated.settings.showStats, value);
    assert.equal(validated.settings.outro, false);
  }
  for (const value of [null, 0, 1, "true", undefined, {}, []]) {
    const invalid = structuredClone(p);
    invalid.settings.showStats = value;
    assert.throws(() => validateProject(invalid), /showStats must be boolean/);
  }
});

test("A pre-recap backup gains stats without changing its chosen zoom, timing or ending", () => {
  const previous = createProject(
    parseTimeline({ semanticSegments: [visit()] }).days,
  );
  delete previous.settings.showStats;
  Object.assign(previous.settings, {
    stopZoom: 14,
    duration: 10,
    outro: false,
    showCaptions: true,
  });
  const restored = validateProject(previous);
  assert.equal(Object.hasOwn(previous.settings, "showStats"), false);
  assert.equal(restored.settings.showStats, true);
  assert.equal(restored.settings.stopZoom, 14);
  assert.equal(restored.settings.duration, 10);
  assert.equal(restored.settings.outro, false);
  assert.equal(restored.settings.showCaptions, true);
  const missingRequired = structuredClone(previous);
  delete missingRequired.settings.intro;
  assert.throws(
    () => validateProject(missingRequired),
    /missing required fields/,
  );
});

test("Country context is a strict optional schema-1 setting and preserves legacy imagery", () => {
  const previous = createProject(
    parseTimeline({ semanticSegments: [visit()] }).days,
  );
  previous.settings.style = "satellite";
  delete previous.settings.showCountries;
  const restored = validateProject(previous);
  assert.equal(restored.settings.style, "satellite");
  assert.equal(restored.settings.showCountries, true);
  assert.equal(Object.hasOwn(previous.settings, "showCountries"), false);
  for (const value of [true, false]) {
    restored.settings.showCountries = value;
    restored.settings.style = "satellite-clean";
    assert.equal(validateProject(restored).settings.showCountries, value);
    assert.equal(validateProject(restored).settings.style, "satellite-clean");
  }
  for (const value of [null, 1, "true", undefined, {}, []]) {
    const invalid = structuredClone(restored);
    invalid.settings.showCountries = value;
    assert.throws(
      () => validateProject(invalid),
      /showCountries must be boolean/,
    );
  }
  const incomplete = structuredClone(previous);
  delete incomplete.settings.fps;
  assert.throws(() => validateProject(incomplete), /missing required fields/);
});

test("New journeys use the clean road atlas while restored source choices remain explicit", () => {
  const project = createProject(
    parseTimeline({ semanticSegments: [visit()] }).days,
  );
  assert.equal(defaults.style, "road-clean");
  assert.equal(project.settings.style, "road-clean");
  const trace = structuredClone(project.days.map((day) => day.trace));
  for (const style of [
    "road-clean",
    "comic",
    "postcard",
    "night",
    "satellite",
    "satellite-clean",
  ]) {
    project.settings.style = style;
    const restored = validateProject(project);
    assert.equal(restored.settings.style, style);
    assert.deepEqual(
      restored.days.map((day) => day.trace),
      trace,
    );
  }
  for (const style of ["road_clean", "clean", "", null]) {
    project.settings.style = style;
    assert.throws(() => validateProject(project), /style/);
  }
});
