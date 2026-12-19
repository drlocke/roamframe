import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { defaults, validateProject, withPreferences } from "../public/model.js";
import { prepareFilm, frameState } from "../public/film-plan.js";
import { placeLabelItems } from "../public/place-labels.js";
import { overviewContent } from "../public/overview-card.js";
import {
  readPreferences,
  writePreferences,
  PREFERENCES_KEY,
} from "../public/storage.js";

const example = async (settings = {}) => {
  const project = validateProject(
    JSON.parse(
      await readFile(
        new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
        "utf8",
      ),
    ).project,
  );
  Object.assign(project.settings, { duration: 15, ...settings });
  return project;
};
const stopsOf = (plan) =>
  plan.days.flatMap((day) => day.segments.filter((s) => s.type === "stop"));
/** Mean on-screen route speed (route progress per second) over a window. */
function speed(plan, from, to) {
  const a = frameState(plan, from),
    b = frameState(plan, to);
  return (
    (b.dayIndex - a.dayIndex + b.routeProgress - a.routeProgress) / (to - from)
  );
}

test("Every stop pauses for the chosen seconds and the film keeps its length", async () => {
  const plan = prepareFilm(
    await example({ stopTiming: "custom", stopPause: 0.5 }),
  );
  const stops = stopsOf(plan);
  assert(stops.length >= 6);
  for (const stop of stops) assert(Math.abs(stop.duration - 0.5) < 1e-9);
  assert(plan.pausesAtStops);
  for (const day of plan.days)
    assert(
      Math.abs(
        day.segments.reduce((sum, s) => sum + s.duration, 0) - day.duration,
      ) < 1e-9,
    );
  assert(
    Math.abs(
      plan.days.reduce((sum, day) => sum + day.duration, 0) - plan.movement,
    ) < 1e-9,
  );
});

test("Pauses beyond the film's room shrink together", async () => {
  const plan = prepareFilm(
    await example({ duration: 8, stopTiming: "custom", stopPause: 10 }),
  );
  const stops = stopsOf(plan),
    total = stops.reduce((sum, s) => sum + s.duration, 0);
  assert(Math.abs(total - plan.movement * 0.6) < 1e-6);
  assert(stops.every((s) => Math.abs(s.duration - stops[0].duration) < 1e-9));
});

test("Without a pause the car slows down around a stop and drives through", async () => {
  const film = await example({
      stopTiming: "custom",
      stopPause: 0,
      stopSlowdown: 70,
    }),
    plan = prepareFilm(film);
  assert.equal(stopsOf(plan).length, 0);
  assert(!plan.pausesAtStops);
  // Around Toulouse, the first stop the car passes, it drives at about 30 %
  // of the speed it has between stops.
  const day = plan.days[0],
    travel = day.segments.find(
      (s) => s.type === "travel" && s.toEntries.length,
    ),
    arrival = plan.intro + day.start + travel.start + travel.duration;
  assert(travel.profile, "the segment has a speed profile");
  const clockStart = frameState(plan, arrival).time;
  assert.equal(clockStart, arrival);
  const slow = speed(plan, arrival - 0.04, arrival + 0.04),
    cruise = speed(
      plan,
      plan.intro + day.start + travel.start + travel.duration * 0.45,
      plan.intro + day.start + travel.start + travel.duration * 0.55,
    );
  assert(slow > 0, "the car keeps moving");
  assert(slow / cruise < 0.45, `${slow} vs ${cruise}`);
  // Monotonic progress, no standstill.
  let last = -1;
  for (let t = 0; t <= plan.duration; t += 1 / 60) {
    const state = frameState(plan, t),
      value = state.dayIndex + state.routeProgress;
    assert(value >= last - 1e-12);
    last = value;
  }
});

test("Ramps shape the speed change and one stop can keep its own timing", async () => {
  const project = await example({
    stopTiming: "custom",
    stopPause: 0,
    stopSlowdown: 60,
    stopRamp: "linear",
  });
  const own = project.days[1].stops.find((s) => s.name === "Andorra la Vella");
  own.timing = { pause: 1.2, slowdown: 0, ramp: "curve" };
  validateProject(project);
  const plan = prepareFilm(project),
    stops = stopsOf(plan);
  assert.equal(stops.length, 1);
  assert(Math.abs(stops[0].duration - 1.2) < 1e-9);
  assert.equal(stops[0].entries[0].stop.name, "Andorra la Vella");
  const curve = prepareFilm(
      await example({ stopTiming: "custom", stopPause: 0, stopSlowdown: 60 }),
    ),
    profileOf = (p) =>
      p.days[0].segments.find((s) => s.profile && s.toEntries.length).profile;
  assert.notDeepEqual(profileOf(curve), profileOf(plan));
  // Invalid timing is refused.
  own.timing = { pause: -1, slowdown: 0, ramp: "curve" };
  assert.throws(() => validateProject(project), /stop timing/);
});

test("A stop's name and marker appear only once the car reaches it", async () => {
  const plan = prepareFilm(await example()),
    day = plan.days[0],
    toulouse = day.storyStops.find((e) => e.stop.name === "Toulouse");
  assert(toulouse.time > plan.intro);
  const names = (t) =>
    placeLabelItems(plan, frameState(plan, t), false)
      .filter((item) => (item.fade ?? 1) > 0)
      .map((item) => item.stop.name);
  assert(!names(toulouse.time - 0.2).includes("Toulouse"));
  assert(names(toulouse.time + 0.5).includes("Toulouse"));
  assert(names(0.5).includes("Bordeaux"));
  const ahead = prepareFilm(await example({ revealStops: "ahead" }));
  assert(
    placeLabelItems(ahead, frameState(ahead, 0.5), false).some(
      (item) => item.stop.name === "Toulouse",
    ),
  );
});

test("A custom ending title replaces the departure → destination heading", async () => {
  const project = await example({ endingTitle: "Pyrenees summer" }),
    content = overviewContent(project, prepareFilm(project), {
      metrics: [],
      distance: 2000,
      distanceUnit: "km",
    });
  assert.equal(content.destination, "Pyrenees summer");
  assert.equal(content.origin, "");
  assert.equal(content.samePlace, false);
});

test("Saved film settings become the next journey's defaults, without journey data", () => {
  const memory = new Map(),
    storage = {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
      removeItem: (key) => memory.delete(key),
    };
  assert(
    writePreferences(
      {
        ...defaults,
        style: "satellite-clean",
        fps: 60,
        endingTitle: "Private trip",
      },
      ["endingTitle"],
      storage,
    ),
  );
  assert(!memory.get(PREFERENCES_KEY).includes("Private trip"));
  const saved = { ...readPreferences(storage), duration: 7, bogus: 1 },
    project = withPreferences(
      {
        schemaVersion: 1,
        title: "New",
        startDate: "",
        endDate: "",
        days: [],
        settings: { ...defaults },
      },
      { ...saved, endingTitle: "Sneaky" },
    );
  assert.equal(project.settings.style, "satellite-clean");
  assert.equal(project.settings.fps, 60);
  assert.equal(project.settings.duration, defaults.duration, "invalid kept");
  assert.equal(project.settings.endingTitle, "");
  assert(!Object.hasOwn(project.settings, "bogus"));
  validateProject(project);
});
