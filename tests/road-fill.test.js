import test from "node:test";
import assert from "node:assert/strict";
import {
  fillRoadGaps,
  hasRoadFills,
  removeRoadFills,
  routePoints,
  simplifyPath,
} from "../public/road-fill.js";
import {
  createProject,
  isNeutralStopName,
  validateProject,
} from "../public/model.js";
import { nameStops, placeIndex } from "../public/place-names.js";

const gapDay = () => ({
  date: "2026-05-09",
  included: true,
  title: "",
  caption: "",
  trace: [
    { lat: 44.53, lng: -0.51, time: "2026-05-09T21:30:00.000+02:00" },
    { lat: 44.533, lng: -0.505, time: "2026-05-09T21:37:00.000+02:00" },
    { lat: 44.419, lng: 0.636, time: "2026-05-09T22:03:00.000+02:00" },
    { lat: 44.418, lng: 0.64, time: "2026-05-09T22:06:00.000+02:00" },
  ],
  stops: [],
  activities: [
    {
      start: "2026-05-09T21:30:00.000+02:00",
      end: "2026-05-09T22:06:00.000+02:00",
      mode: "drive",
    },
  ],
});
// A motorway, bending south of the straight line.
const road = Array.from({ length: 41 }, (_, i) => [
  -0.505 + (0.636 - -0.505) * (i / 40),
  44.533 + (44.419 - 44.533) * (i / 40) - 0.05 * Math.sin((Math.PI * i) / 40),
]);
const osrm = (coordinates = road, snap = 20) => ({
  code: "Ok",
  routes: [{ geometry: { type: "LineString", coordinates } }],
  waypoints: [{ distance: snap }, { distance: snap }],
});

test("Only the two gap coordinates are sent and road points are stored", async () => {
  const project = createProject([gapDay()]),
    requests = [];
  const result = await fillRoadGaps(project, {
    endpoint: "https://router.example/osrm/",
    fetchImpl: async (url, init) => {
      requests.push({ url, init });
      return { ok: true, json: async () => osrm() };
    },
  });
  assert.equal(requests.length, 1);
  assert.equal(
    requests[0].url,
    "https://router.example/osrm/route/v1/driving/-0.505000,44.533000;0.636000,44.419000?overview=full&geometries=geojson&steps=false&alternatives=false",
  );
  assert.equal(requests[0].init.credentials, "omit");
  assert.equal(result.filled, 1);
  assert(result.points > 2);
  const filled = validateProject(result.project),
    trace = filled.days[0].trace,
    roadPoints = trace.filter((p) => p.source === "road");
  assert.equal(roadPoints.length, result.points);
  // Times stay strictly between the recorded samples and in order.
  for (let i = 1; i < trace.length; i++)
    assert(Date.parse(trace[i].time) >= Date.parse(trace[i - 1].time));
  assert(roadPoints.every((p) => p.time.endsWith("+02:00")));
  // The source project is untouched; the fill can be removed again.
  assert.equal(project.days[0].trace.length, 4);
  assert(hasRoadFills(filled));
  assert.deepEqual(
    removeRoadFills(filled).days[0].trace,
    project.days[0].trace,
  );
});

test("Implausible routes leave the gap as it was", async () => {
  const gap = {
    from: gapDay().trace[1],
    to: gapDay().trace[2],
    km: 91,
  };
  assert.match(routePoints(gap, { code: "NoRoute" }).reason, /no road route/);
  assert.match(routePoints(gap, osrm(road, 5000)).reason, /no road near/);
  const detour = road.map(([lng, lat], i) => [
    lng,
    lat - 2 * Math.sin((Math.PI * i) / 40),
  ]);
  assert.match(routePoints(gap, osrm(detour)).reason, /detour|too long/);
  const project = createProject([gapDay()]);
  const result = await fillRoadGaps(project, {
    fetchImpl: async () => ({ ok: false, status: 429 }),
  });
  assert.equal(result.filled, 0);
  assert.equal(result.skipped[0].reason, "router answered 429");
  assert.equal(result.project.days[0].trace.length, 4);
});

test("Simplification keeps the road shape and both ends", () => {
  const points = road.map(([lng, lat]) => ({ lat, lng })),
    simple = simplifyPath(points, 25);
  assert(simple.length < points.length);
  assert.deepEqual(simple[0], points[0]);
  assert.deepEqual(simple.at(-1), points.at(-1));
});

test("Unnamed stops take a nearby atlas town name, distant ones stay neutral", () => {
  const index = placeIndex([
    { name: "Toulouse", lat: 43.6045, lng: 1.4442 },
    { name: "Barcelona", lat: 41.3888, lng: 2.159 },
  ]);
  const stop = (name, lat, lng) => ({
    id: name,
    name,
    lat,
    lng,
    arrival: "2026-05-09T08:00:00Z",
    durationMinutes: 60,
    include: null,
  });
  const days = [
    {
      date: "2026-05-09",
      stops: [
        stop("Stop · 43.640, 1.420", 43.6402, 1.4203),
        stop("Day end", 41.36, 2.08),
        stop("Stop · 42.200, 0.900", 42.2002, 0.9004),
        stop("Grandma's house", 43.64, 1.42),
      ],
    },
  ];
  const { days: named, renamed } = nameStops(days, index);
  assert.equal(renamed, 2);
  assert.deepEqual(
    named[0].stops.map((s) => s.name),
    ["Toulouse", "Barcelona", "Stop · 42.200, 0.900", "Grandma's house"],
  );
  assert(isNeutralStopName("Stop · 42.200, 0.900"));
  assert(isNeutralStopName("Day start"));
  assert(!isNeutralStopName("Benasque"));
});
