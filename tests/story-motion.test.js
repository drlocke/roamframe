import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createProject } from "../public/model.js";
import {
  prepareFilm,
  frameState,
  sampleRoute,
  mercatorProject,
  MAX_CAR_TURN_RATE,
} from "../public/film-plan.js";

function zigzag() {
  const trace = Array.from({ length: 161 }, (_, i) => ({
    lat: 48 + (i % 2 ? 0.001 : -0.001),
    lng: 8 + i * 0.0004,
    time: new Date(Date.UTC(2026, 8, 1, 8, 0, i)).toISOString(),
  }));
  const p = createProject(
    [
      {
        date: "2026-09-01",
        included: true,
        title: "A quiet road",
        caption: "",
        trace,
        stops: [0, 160].map((i, n) => ({
          id: "stop-" + n,
          name: n ? "Arrival" : "Departure",
          lat: trace[i].lat,
          lng: trace[i].lng,
          arrival: trace[i].time,
          durationMinutes: 60,
          include: true,
        })),
      },
    ],
    "DEMO",
  );
  p.settings.duration = 8;
  return p;
}
const angleDifference = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

test("The opening zoom stays centered on the departure from its first wide frame", () => {
  const plan = prepareFilm(zigzag()),
    departure = sampleRoute(plan.days[0], 0).position;
  const first = frameState(plan, 0);
  for (let i = 0; i < 30; i++) {
    const state = frameState(plan, (plan.intro * i) / 30);
    assert.equal(state.phase, "intro");
    assert.deepEqual(state.center, departure);
    assert.deepEqual(state.position, departure);
    assert(state.zoom >= first.zoom);
  }
  assert.equal(plan.intro, 0.65);
  assert.equal(plan.outro, 2.4);
  assert(Math.abs(plan.endingZoomDuration - 0.8) < 1e-12);
});

test("Skipping every marker does not create an abrupt jump after the opening zoom", () => {
  const p = zigzag();
  p.settings.stopZoom = 11.5;
  p.days[0].stops.forEach((stop) => (stop.include = false));
  const plan = prepareFilm(p),
    before = frameState(plan, plan.intro - 1e-6),
    after = frameState(plan, plan.intro);
  assert.equal(plan.days[0].storyStops.length, 0);
  assert.equal(after.phase, "travel");
  assert(Math.abs(before.zoom - after.zoom) < 1e-6);
  assert.deepEqual(before.position, after.position);
  assert.deepEqual(after.center, after.position);
});

test("Street/GPS zigzags cannot produce abrupt car rotations and seeking is deterministic", () => {
  const plan = prepareFilm(zigzag()),
    dt = 1 / 240;
  let previous = frameState(plan, 0),
    rawVariation = 0,
    quietVariation = 0;
  for (let time = dt; time <= plan.duration; time += dt) {
    const state = frameState(plan, time),
      turn = Math.abs(angleDifference(state.bearing, previous.bearing));
    assert(
      turn <= MAX_CAR_TURN_RATE * dt + 1e-9,
      `Heading changed by ${turn / dt} radians/sec`,
    );
    rawVariation += Math.abs(
      angleDifference(state.rawBearing, previous.rawBearing),
    );
    quietVariation += turn;
    previous = state;
  }
  assert(
    quietVariation < rawVariation * 0.1,
    "The visible car must suppress almost all sample-edge wobble",
  );
  const expected = frameState(plan, 3.4125);
  for (const t of [7.9, 0, 4, 0.2, 6, 1]) frameState(plan, t);
  assert.deepEqual(frameState(plan, 3.4125), expected);
});

test("A parked car has no heading drift during a stop", () => {
  const plan = prepareFilm(zigzag());
  const stop = plan.days[0].segments.find(
    (s) => s.type === "stop" && s.from === 1,
  );
  const t = plan.intro + stop.start;
  const a = frameState(plan, t + stop.duration * 0.35),
    b = frameState(plan, t + stop.duration * 0.75);
  assert.equal(a.phase, "stop");
  assert.equal(b.phase, "stop");
  assert.equal(a.bearing, b.bearing);
  assert.deepEqual(a.position, b.position);
});

test("A broad road bend gives the car visible steering and movement across the frame", () => {
  const p = zigzag();
  p.settings.camera = "follow";
  const trace = Array.from({ length: 101 }, (_, i) => {
    const angle = ((i / 100) * Math.PI) / 2;
    return {
      lat: 48 + Math.sin(angle) * 0.02,
      lng: 8 + (1 - Math.cos(angle)) * 0.035,
      time: new Date(Date.UTC(2026, 8, 1, 8, i)).toISOString(),
    };
  });
  p.days[0].trace = trace;
  p.days[0].stops = [0, 100].map((i, n) => ({
    ...p.days[0].stops[n],
    lat: trace[i].lat,
    lng: trace[i].lng,
    arrival: trace[i].time,
  }));
  const plan = prepareFilm(p),
    angles = [],
    x = [],
    y = [];
  for (let t = 0; t <= 8; t += 1 / 30) {
    const state = frameState(plan, t);
    if (state.phase !== "travel") continue;
    const a = mercatorProject(state.position),
      b = mercatorProject(state.center);
    angles.push(state.bearing);
    x.push((a.x - b.x) * 2 ** state.zoom);
    y.push((a.y - b.y) * 2 ** state.zoom);
  }
  assert(
    Math.max(...angles) - Math.min(...angles) > 1.2,
    "The car visibly follows the real bend",
  );
  assert(Math.max(...x) - Math.min(...x) > 100);
  assert(Math.max(...y) - Math.min(...y) > 100);
});

test("Tracking lets the car move within a bounded frame while preserving the GPS prefix", () => {
  const project = zigzag();
  project.settings.camera = "follow";
  const before = JSON.stringify(project),
    plan = prepareFilm(project);
  let maximumOffset = 0;
  for (let time = 0; time <= 8; time += 0.013) {
    const frame = frameState(plan, time),
      original = sampleRoute(frame.day, frame.routeProgress);
    assert.deepEqual(frame.position, original.position);
    assert.equal(frame.sampleIndex, original.sampleIndex);
    assert.equal(frame.sampleFraction, original.sampleFraction);
    if (frame.phase === "travel") {
      const center = mercatorProject(frame.center),
        position = mercatorProject(frame.position);
      const offset =
        Math.hypot(center.x - position.x, center.y - position.y) *
        2 ** frame.zoom;
      assert(offset <= 146.400001);
      maximumOffset = Math.max(maximumOffset, offset);
    }
    const small = frameState(plan, time, 540, 960);
    assert(Math.abs(small.vehicleZoom - frame.vehicleZoom) < 1e-9);
  }
  assert(
    maximumOffset > 120,
    "The car must no longer remain locked at the centre",
  );
  assert.equal(JSON.stringify(project), before);
});

test("The short three-country Story reaches selected city detail with calmer regional travel", async () => {
  const project = JSON.parse(
    await readFile(
      new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
      "utf8",
    ),
  ).project;
  project.settings.duration = 8;
  project.settings.stopZoom = 11.5;
  project.settings.camera = "follow";
  const before = JSON.stringify(project),
    plan = prepareFilm(project);
  assert.equal(plan.duration, 8);
  assert.equal(plan.days.length, 4);
  assert(Math.abs(plan.intro + plan.outro + plan.dayDuration * 4 - 8) < 1e-10);
  for (const day of plan.days) {
    assert(
      Math.abs(
        day.segments.reduce((n, s) => n + s.duration, 0) - day.duration,
      ) < 1e-9,
    );
    for (const stop of day.segments.filter((s) => s.type === "stop"))
      assert(stop.duration <= 0.180001);
  }
  let maximumOffset = 0,
    maximumOffsetStep = 0,
    previousOffset = null;
  for (let t = 0; t <= 8; t += 1 / 30) {
    const state = frameState(plan, t);
    assert(state.vehicleZoom <= project.settings.stopZoom + 1e-9);
    if (state.phase === "stop" && (state.dayIndex || state.routeProgress))
      assert.equal(state.vehicleZoom, 11.5);
    if (state.phase === "travel") {
      const a = mercatorProject(state.position),
        b = mercatorProject(state.center),
        offset = {
          x: (a.x - b.x) * 2 ** state.zoom,
          y: (a.y - b.y) * 2 ** state.zoom,
        };
      maximumOffset = Math.max(maximumOffset, Math.hypot(offset.x, offset.y));
      if (previousOffset)
        maximumOffsetStep = Math.max(
          maximumOffsetStep,
          Math.hypot(offset.x - previousOffset.x, offset.y - previousOffset.y),
        );
      previousOffset = offset;
      if (state.routeProgress > 0.4 && state.routeProgress < 0.6)
        assert(
          state.vehicleZoom < 9,
          "Mid-leg international travel stays regional",
        );
    } else previousOffset = null;
  }
  assert(maximumOffset > 120);
  assert(
    maximumOffsetStep < 28,
    "Camera lead eases smoothly without single-frame jumps",
  );
  const firstLeg = plan.days[0].segments.find((s) => s.type === "travel");
  const early = frameState(
    plan,
    plan.intro + firstLeg.start + firstLeg.duration * 0.1,
  );
  assert(
    early.routeProgress < 0.01,
    "Deep departure views have low route speed",
  );
  const end = frameState(plan, 8),
    last = project.days.at(-1).trace.at(-1);
  assert.equal(end.position.lat, last.lat);
  assert.equal(end.position.lng, last.lng);
  assert.equal(end.routeProgress, 1);
  assert.equal(JSON.stringify(project), before);
});

/** Mean and largest change of the camera's pan between frames, in pixels at
 * the zoom shown, while the car travels: the visible shake. */
function cameraShake(plan) {
  let previous = null,
    pan = null,
    total = 0,
    largest = 0,
    count = 0;
  for (let frame = 0; frame <= plan.duration * 30; frame++) {
    const state = frameState(plan, frame / 30);
    if (state.phase !== "travel" || previous?.phase !== "travel") {
      previous = state;
      pan = null;
      continue;
    }
    const now = mercatorProject(state.center, state.zoom),
      before = mercatorProject(previous.center, state.zoom),
      step = { x: now.x - before.x, y: now.y - before.y };
    if (pan) {
      const change = Math.hypot(step.x - pan.x, step.y - pan.y);
      total += change;
      largest = Math.max(largest, change);
      count++;
    }
    pan = step;
    previous = state;
  }
  return { mean: total / count, largest };
}

test("The smooth camera glides without shake, meets every stop and keeps the car in frame", async () => {
  const example = JSON.parse(
    await readFile(
      new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
      "utf8",
    ),
  ).project;
  for (const [project, ratio] of [
    [zigzag(), 0.25],
    [{ ...example, settings: { ...example.settings, duration: 8 } }, 0.25],
    [{ ...example, settings: { ...example.settings, duration: 30 } }, 0.15],
  ]) {
    assert.notEqual(project.settings.camera, "follow");
    const smooth = prepareFilm(project),
      follow = prepareFilm({
        ...project,
        settings: { ...project.settings, camera: "follow" },
      }),
      calm = cameraShake(smooth),
      close = cameraShake(follow);
    assert(
      calm.mean < close.mean * ratio,
      `Smooth shake ${calm.mean} against ${close.mean}`,
    );
    assert(calm.largest < close.largest * 0.5);
    for (let time = 0; time <= smooth.duration; time += 1 / 60) {
      const state = frameState(smooth, time),
        car = mercatorProject(state.position, state.zoom),
        center = mercatorProject(state.center, state.zoom);
      if (state.phase === "travel")
        assert(Math.hypot(car.x - center.x, car.y - center.y) <= 432 + 1e-6);
      if (state.phase === "stop" || state.phase === "intro")
        assert.deepEqual(state.center, state.position);
    }
    const start = frameState(smooth, smooth.intro);
    assert.deepEqual(start.center, start.position);
    const expected = frameState(smooth, smooth.duration * 0.43);
    for (const t of [smooth.duration * 0.9, 0, smooth.duration * 0.2])
      frameState(smooth, t);
    assert.deepEqual(frameState(smooth, smooth.duration * 0.43), expected);
  }
});

test("The smooth camera ignores GPS zigzag while the car still moves in frame", () => {
  const plan = prepareFilm(zigzag());
  let lowest = Infinity,
    highest = -Infinity;
  for (let time = 0; time <= plan.duration; time += 1 / 30) {
    const state = frameState(plan, time);
    if (state.phase !== "travel") continue;
    const car = mercatorProject(state.position, state.zoom),
      center = mercatorProject(state.center, state.zoom);
    lowest = Math.min(lowest, car.y - center.y);
    highest = Math.max(highest, car.y - center.y);
  }
  assert(highest - lowest > 5, "The camera is not locked onto the car");
  assert(cameraShake(plan).largest < 3);
});
