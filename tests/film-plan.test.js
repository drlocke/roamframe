import test from "node:test";
import assert from "node:assert/strict";
import { createProject } from "../public/model.js";
import {
  prepareFilm,
  frameState,
  mercatorProject,
  mercatorUnproject,
  sampleRoute,
  chapterStart,
  fitZoom,
} from "../public/film-plan.js";

function fixture() {
  const trace = Array.from({ length: 21 }, (_, index) => ({
    lat: 47.2 + Math.sin(index / 4) * 0.02,
    lng: 11 + index * 0.008,
    time: `2026-06-01T${String(8 + Math.floor(index / 4)).padStart(2, "0")}:${String((index % 4) * 15).padStart(2, "0")}:00+02:00`,
  }));
  const stops = [0, 10, 20].map((index, i) => ({
    id: `stop-${i}`,
    name: ["Morning", "Lake", "Evening"][i],
    lat: trace[index].lat,
    lng: trace[index].lng,
    arrival: trace[index].time,
    durationMinutes: 60,
    include: null,
  }));
  return createProject(
    [
      {
        date: "2026-06-01",
        included: true,
        title: "The scenic way",
        caption: "A fictional road trip",
        trace,
        stops,
      },
    ],
    "DEMO",
  );
}

test("Film plan leaves imported GPS and edited markers untouched", () => {
  const project = fixture(),
    before = JSON.stringify(project);
  const plan = prepareFilm(project);
  for (let second = 0; second <= project.settings.duration; second += 0.2)
    frameState(plan, second, 1080, 1920);
  assert.equal(JSON.stringify(project), before);
  assert.equal(plan.days[0].trace, project.days[0].trace);
  assert.equal(plan.days[0].coordinates.length, project.days[0].trace.length);
  assert(plan.days[0].distanceKm > 10);
});

test("Stops pause on the recorded route while the camera zooms in and out", () => {
  const plan = prepareFilm(fixture()),
    day = plan.days[0];
  const dwell = day.segments.find(
    (segment) =>
      segment.type === "stop" && segment.from > 0.1 && segment.from < 0.9,
  );
  const travel = day.segments.find(
    (segment) => segment.type === "travel" && segment.duration > 1,
  );
  const arrival = frameState(
    plan,
    plan.intro + dwell.start + dwell.duration * 0.3,
    1080,
    1920,
  );
  const later = frameState(
    plan,
    plan.intro + dwell.start + dwell.duration * 0.7,
    1080,
    1920,
  );
  const moving = frameState(
    plan,
    plan.intro + travel.start + travel.duration * 0.5,
    1080,
    1920,
  );
  assert.equal(arrival.phase, "stop");
  assert.equal(arrival.activeStop.name, "Lake");
  assert.deepEqual(arrival.position, later.position);
  assert.equal(arrival.routeProgress, later.routeProgress);
  assert(arrival.zoom > moving.zoom + 1);
  assert.equal(arrival.zoom, 11.5);
  assert(moving.position.lng !== arrival.position.lng);
});

test("Selected stop depth reaches every stop and is independent of film length", () => {
  const p = fixture();
  for (const duration of [6, 8, 15, 30]) {
    p.settings.duration = duration;
    for (const stopZoom of [9, 11.5, 14, 16]) {
      p.settings.stopZoom = stopZoom;
      const plan = prepareFilm(p);
      for (const stop of plan.days[0].segments.filter(
        (s) => s.type === "stop",
      )) {
        const t = plan.intro + stop.start + stop.duration / 2;
        const frame = frameState(plan, t, 1080, 1920);
        // A direct opening pauses at the departure in the drive's framing.
        if (stop.from === 0) {
          assert(frame.zoom < stopZoom);
          continue;
        }
        assert.equal(frame.zoom, stopZoom);
        assert.equal(frame.vehicleZoom, stopZoom);
        const preview = frameState(plan, t, 540, 960);
        assert.equal(preview.vehicleZoom, stopZoom);
        assert.equal(preview.zoom, stopZoom - 1);
      }
    }
  }
});

test("Movie route progression is monotonic and end frame covers the complete trace", () => {
  const plan = prepareFilm(fixture());
  let last = -1;
  for (let t = 0; t <= plan.duration; t += 0.031) {
    const f = frameState(plan, t);
    assert(f.routeProgress >= last - 1e-12);
    last = f.routeProgress;
  }
  const end = frameState(plan, plan.duration),
    trace = plan.days[0].trace;
  assert.equal(end.routeProgress, 1);
  assert.equal(end.nextIndex, trace.length - 1);
  assert.equal(end.sampleFraction, 1);
  assert.equal(end.position.lat, trace.at(-1).lat);
  assert.equal(end.position.lng, trace.at(-1).lng);
});

test("Moving a marker never changes the driven route or stop anchor time", () => {
  const project = fixture(),
    before = prepareFilm(project),
    original = before.days[0].storyStops[1];
  project.days[0].stops[1].lat = 0;
  project.days[0].stops[1].lng = -150;
  const after = prepareFilm(project),
    edited = after.days[0].storyStops[1];
  assert.equal(edited.progress, original.progress);
  assert.deepEqual(edited.routePosition, original.routePosition);
  assert.deepEqual(after.days[0].coordinates, before.days[0].coordinates);
});

test("Included days share exact timing and completed days remain available for the red trail", () => {
  const p = fixture(),
    second = structuredClone(p.days[0]);
  second.date = "2026-06-02";
  second.trace.forEach(
    (point) => (point.time = point.time.replace("06-01", "06-02")),
  );
  second.stops.forEach((stop) => {
    stop.arrival = stop.arrival.replace("06-01", "06-02");
    stop.id += "-second";
  });
  p.days.push(second);
  p.endDate = second.date;
  const plan = prepareFilm(p),
    transition = chapterStart(plan, second.date),
    frame = frameState(plan, transition + 1);
  assert.equal(frame.dayIndex, 1);
  assert.equal(frame.completedDayCount, 1);
  assert.equal(frame.completedDays[0], plan.days[0]);
  assert(
    Math.abs(plan.intro + plan.dayDuration * 2 + plan.outro - plan.duration) <
      1e-10,
  );
  assert.equal(chapterStart(p, second.date), chapterStart(plan, second.date));
  p.days[0].included = false;
  assert.equal(prepareFilm(p).days.length, 1);
});

test("Map camera covers the same geography in preview and 1080p output", () => {
  const plan = prepareFilm(fixture());
  for (const t of [0, 3, 7, 15, 25, 30]) {
    const preview = frameState(plan, t, 540, 960),
      output = frameState(plan, t, 1080, 1920);
    assert(Math.abs(output.zoom - preview.zoom - 1) < 1e-10);
    assert.deepEqual(preview.center, output.center);
  }
  const wide = fitZoom(plan.bounds, 1920, 1080),
    portrait = fitZoom(plan.bounds, 1080, 1920);
  assert(wide >= portrait);
});

test("Antimeridian samples use the short crossing and preserve their original longitudes", () => {
  const p = fixture();
  p.days[0].trace = [
    { lat: 10, lng: 179.8, time: "2026-06-01T08:00:00Z" },
    { lat: 10, lng: -179.8, time: "2026-06-01T09:00:00Z" },
  ];
  p.days[0].stops = [];
  const plan = prepareFilm(p),
    day = plan.days[0],
    half = sampleRoute(day, 0.5);
  assert(Math.abs(day.coordinates[1][0] - day.coordinates[0][0]) < 1);
  assert(Math.abs(half.position.lng - 180) < 1e-10);
  assert.equal(p.days[0].trace[1].lng, -179.8);
  assert(day.distanceKm < 50);
});

test("Mercator projection round trips and sparse recorded gaps are identified", () => {
  for (const p of [
    { lat: 47.4, lng: 11.2 },
    { lat: -33, lng: 151 },
    { lat: 10, lng: 180.2 },
  ]) {
    const q = mercatorUnproject(mercatorProject(p, 11), 11);
    assert(Math.abs(q.lat - p.lat) < 1e-9);
    assert(Math.abs(q.lng - p.lng) < 1e-9);
  }
  const p = fixture();
  p.days[0].trace = [
    { lat: 47, lng: 11, time: "2026-06-01T08:00:00Z" },
    { lat: 48, lng: 12, time: "2026-06-01T09:00:00Z" },
  ];
  p.days[0].stops = [];
  const plan = prepareFilm(p);
  assert.equal(plan.hasGaps, true);
  assert.equal(frameState(plan, 15).gap, true);
});

test("Empty, single-point, stationary and endpoint samples remain finite", () => {
  const p = fixture();
  p.days = [];
  p.startDate = p.endDate = "";
  const empty = prepareFilm(p);
  assert.equal(frameState(empty, 0).phase, "empty");
  assert.equal(chapterStart(empty, "unknown"), 0);
  const stationary = fixture();
  stationary.days[0].trace = [stationary.days[0].trace[0]];
  stationary.days[0].stops = stationary.days[0].stops.slice(0, 1);
  const one = prepareFilm(stationary);
  for (const t of [0, 3, 15, 30]) {
    const f = frameState(one, t);
    assert(Number.isFinite(f.zoom));
    assert(Number.isFinite(f.center.lat));
    assert.equal(f.position.lng, 11);
  }
  stationary.days[0].trace.push({
    ...stationary.days[0].trace[0],
    time: "2026-06-01T09:00:00+02:00",
  });
  assert.equal(prepareFilm(stationary).days[0].distanceKm, 0);
});
