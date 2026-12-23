import test from "node:test";
import assert from "node:assert/strict";
import {
  activityIndex,
  classifyEdge,
  roadGaps,
  withoutSpikes,
} from "../public/journey.js";
import { parseTimeline, travelMode, validateProject } from "../public/model.js";
import {
  prepareFilm,
  frameState,
  chapterStart,
  ROUTE_STYLE,
} from "../public/film-plan.js";
import { createProject } from "../public/model.js";

const at = (minute, lat, lng, extra = {}) => ({
  lat,
  lng,
  time: new Date(Date.UTC(2026, 4, 9, 8, minute)).toISOString(),
  ...extra,
});

test("Activity labels map to broad travel modes", () => {
  assert.equal(travelMode("IN_PASSENGER_VEHICLE"), "drive");
  assert.equal(travelMode("in passenger vehicle"), "drive");
  assert.equal(travelMode("WALKING"), "walk");
  assert.equal(travelMode("RUNNING"), "walk");
  assert.equal(travelMode("FLYING"), "flight");
  assert.equal(travelMode("IN_FERRY"), "boat");
  assert.equal(travelMode("IN_TRAIN"), "rail");
  assert.equal(travelMode("UNKNOWN_ACTIVITY_TYPE"), null);
  assert.equal(travelMode(undefined), null);
});

test("A stale activity endpoint far from both neighbours is dropped", () => {
  const a = at(0, 40, 22),
    stale = at(1, 40.7, 22.7),
    b = at(1, 40.001, 22.001),
    c = at(10, 40.05, 22.05),
    points = [a, stale, b, c];
  assert.deepEqual(withoutSpikes(points), [a, b, c]);
  // The input array is untouched.
  assert.equal(points.length, 4);
});

test("A real excursion at road speed is kept", () => {
  const points = [at(0, 40, 22), at(30, 40.2, 22.2), at(60, 40.001, 22.001)];
  assert.equal(withoutSpikes(points).length, 3);
});

test("Flights are recognised from labels or speed, never routed by road", () => {
  const toulouse = at(0, 43.63, 1.37),
    edinburgh = { ...at(0, 55.95, -3.36), time: "2026-05-09T10:30:00.000Z" };
  assert.equal(classifyEdge(toulouse, edinburgh).mode, "flight");
  assert.equal(classifyEdge(toulouse, edinburgh).gap, false);
  // A slow labelled flight still draws as a flight.
  const slow = { ...edinburgh, time: "2026-05-09T20:00:00.000Z" };
  assert.equal(classifyEdge(toulouse, slow, "flight").mode, "flight");
  // Taxiing a few hundred metres is not a flight.
  assert.equal(
    classifyEdge(at(0, 50, 8.5), at(5, 50.001, 8.5), "flight").mode,
    "drive",
  );
});

test("A long silence is a flight only when nobody could have driven it", () => {
  const athens = at(0, 37.94, 23.95),
    later = (hours, lat, lng) => ({
      ...at(0, lat, lng),
      time: new Date(Date.UTC(2026, 4, 9, 8 + hours)).toISOString(),
    });
  // 2,200 km within a day and an hour, waiting and sleeping included.
  assert.equal(classifyEdge(athens, later(25, 55.62, 12.65)).mode, "flight");
  // The same way within three days may well have been a drive.
  assert.equal(classifyEdge(athens, later(72, 55.62, 12.65)).mode, "drive");
  // So may a night on the motorway, and any drive the recording confirms.
  assert.equal(classifyEdge(athens, later(9, 43.3, 18)).mode, "drive");
  assert.equal(
    classifyEdge(athens, later(25, 55.62, 12.65), "drive").mode,
    "drive",
  );
});

test("Normal motorway sampling is not a gap; missing samples are", () => {
  // 12 km in 5 minutes: ordinary sparse sampling at speed.
  assert.equal(classifyEdge(at(0, 48, 9), at(5, 48.108, 9)).gap, false);
  // 91 km in 27 minutes without samples.
  assert.equal(classifyEdge(at(0, 44.53, -0.5), at(27, 44.42, 0.64)).gap, true);
  // A road-filled point never forms a gap.
  assert.equal(
    classifyEdge(at(0, 44.53, -0.5), at(27, 44.42, 0.64, { source: "road" }))
      .gap,
    false,
  );
});

test("Only driving gaps are offered for road routing", () => {
  const day = (activities) => ({
    date: "2026-05-09",
    trace: [at(0, 44.53, -0.5), at(27, 44.42, 0.64)],
    activities,
  });
  const drive = [
      { start: at(0, 0, 0).time, end: at(27, 0, 0).time, mode: "drive" },
    ],
    rail = [{ start: at(0, 0, 0).time, end: at(27, 0, 0).time, mode: "rail" }];
  assert.equal(roadGaps([day(drive)]).length, 1);
  assert.equal(roadGaps([day(rail)]).length, 0);
  // Unlabelled travel at road speed counts as driving.
  assert.equal(roadGaps([day([])]).length, 1);
  assert.equal(
    activityIndex([day(rail)]).modeAt(Date.parse(at(10, 0, 0).time)),
    "rail",
  );
});

test("Import keeps activity intervals and backups validate them", () => {
  const { days } = parseTimeline({
    semanticSegments: [
      {
        startTime: "2026-05-09T08:00:00.000+02:00",
        endTime: "2026-05-09T09:00:00.000+02:00",
        activity: {
          start: { latLng: "48.0°, 9.0°" },
          end: { latLng: "48.5°, 9.5°" },
          topCandidate: { type: "IN_PASSENGER_VEHICLE" },
        },
      },
      {
        startTime: "2026-05-09T09:00:00.000+02:00",
        endTime: "2026-05-09T09:20:00.000+02:00",
        activity: {
          start: { latLng: "48.5°, 9.5°" },
          end: { latLng: "48.51°, 9.51°" },
          topCandidate: { type: "WALKING" },
        },
      },
    ],
  });
  assert.deepEqual(
    days[0].activities.map((a) => a.mode),
    ["drive", "walk"],
  );
  const project = createProject(days);
  project.days[0].trace.push({
    lat: 48.2,
    lng: 9.2,
    time: "2026-05-09T08:30:00.000+02:00",
    source: "road",
  });
  assert.doesNotThrow(() => validateProject(project));
  // Older backups without activities stay valid.
  const legacy = structuredClone(project);
  delete legacy.days[0].activities;
  assert.deepEqual(validateProject(legacy).days[0].activities, []);
  const bad = structuredClone(project);
  bad.days[0].trace[0].source = "guess";
  assert.throws(() => validateProject(bad));
  const badMode = structuredClone(project);
  badMode.days[0].activities[0].mode = "teleport";
  assert.throws(() => validateProject(badMode));
});

function journey(days, settings = {}) {
  const project = createProject(days);
  Object.assign(project.settings, settings);
  return project;
}
const dayOf = (date, trace, stops = [], activities = []) => ({
  date,
  included: true,
  title: "",
  caption: "",
  trace,
  stops,
  activities,
});

test("Consecutive days join without a jump, also across midnight", () => {
  const first = dayOf("2026-11-17", [
      { lat: 43.6, lng: 1.44, time: "2026-11-17T20:00:00.000+01:00" },
      { lat: 43.93, lng: 2.15, time: "2026-11-17T23:55:00.000+01:00" },
    ]),
    second = dayOf("2026-11-18", [
      { lat: 43.95, lng: 1.9, time: "2026-11-18T00:03:00.000+01:00" },
      { lat: 43.64, lng: 1.42, time: "2026-11-18T00:40:00.000+01:00" },
    ]);
  const plan = prepareFilm(journey([first, second]));
  assert.equal(plan.days[1].bridged, true);
  assert.deepEqual(
    plan.days[1].coordinates[0],
    plan.days[0].coordinates.at(-1),
  );
  // The midnight connection counts once in the total distance.
  const legs = plan.days.reduce((sum, day) => sum + day.travelKm, 0);
  assert(Math.abs(plan.distanceKm - legs) < 1e-9);
  assert(plan.distanceKm > 60);
});

test("A flight is drawn as an arc, paced faster, and shows the aircraft", () => {
  const trip = dayOf(
    "2026-05-09",
    [
      { lat: 43.63, lng: 1.37, time: "2026-05-09T08:00:00.000Z" },
      { lat: 43.64, lng: 1.36, time: "2026-05-09T08:20:00.000Z" },
      { lat: 55.95, lng: -3.36, time: "2026-05-09T10:30:00.000Z" },
      { lat: 55.94, lng: -3.3, time: "2026-05-09T11:00:00.000Z" },
    ],
    [],
    [
      {
        start: "2026-05-09T08:20:00.000Z",
        end: "2026-05-09T10:30:00.000Z",
        mode: "flight",
      },
    ],
  );
  const plan = prepareFilm(journey([trip], { duration: 15 })),
    day = plan.days[0];
  assert(day.coordinates.length > 4, "the arc adds illustration vertices");
  assert(day.styles.includes(ROUTE_STYLE.flight));
  assert.equal(
    day.gaps.reduce((a, b) => a + b, 0),
    0,
  );
  // Great-circle length, not the longer arc, counts as travel distance.
  assert(Math.abs(day.flightKm - 1410) < 25, `flight ${day.flightKm}`);
  const modes = new Set();
  for (let t = 0; t <= plan.duration; t += 1 / 30)
    modes.add(frameState(plan, t).vehicleMode);
  assert(modes.has("flight"));
  assert(modes.has("drive"));
});

function longTrip() {
  const days = [];
  for (let i = 0; i < 12; i++) {
    const date = `2026-05-${String(9 + i).padStart(2, "0")}`,
      lng = 8 + i,
      stops = [0, 1, 2, 3].map((k) => ({
        id: `s${i}-${k}`,
        name: `Place ${i}-${k}`,
        lat: 48,
        lng: lng + k * 0.25,
        arrival: `${date}T${String(9 + k * 2).padStart(2, "0")}:00:00.000Z`,
        durationMinutes: 45,
        include: null,
      }));
    days.push(
      dayOf(
        date,
        [0, 1, 2, 3, 4].map((k) => ({
          lat: 48,
          lng: lng + k * 0.25,
          time: `${date}T${String(8 + k * 2).padStart(2, "0")}:30:00.000Z`,
        })),
        stops,
      ),
    );
  }
  return days;
}

test("A long multi-day film drives through its stops instead of stuttering", () => {
  const plan = prepareFilm(journey(longTrip(), { duration: 8 }));
  assert.equal(plan.pausesAtStops, false);
  assert(
    plan.days.every((day) => !day.segments.some((s) => s.type === "stop")),
  );
  // Day timing covers the drive exactly and stays in calendar order.
  const total = plan.days.reduce((sum, day) => sum + day.duration, 0);
  assert(Math.abs(total - plan.movement) < 1e-9);
  for (let i = 1; i < plan.days.length; i++)
    assert(plan.days[i].start > plan.days[i - 1].start);
  // Smoothed travel zoom never jumps between frames.
  let previous = null,
    largest = 0;
  for (
    let t = plan.intro + 0.05;
    t < plan.duration - plan.outro - 0.05;
    t += 1 / 30
  ) {
    const zoom = frameState(plan, t).zoom;
    if (previous !== null)
      largest = Math.max(largest, Math.abs(zoom - previous));
    previous = zoom;
  }
  assert(largest < 0.35, `zoom step ${largest}`);
});

test("A continuous film opens on its departure and widens without a cut", () => {
  for (const duration of [8, 15]) {
    const plan = prepareFilm(
        journey(longTrip(), { duration, opening: "closeup" }),
      ),
      end = plan.intro + plan.movement,
      zoomAt = (t) => frameState(plan, t).zoom;
    assert(plan.clock, "continuous films run on a drive clock");
    // Across the intro/drive and drive/ending joints the camera moves in
    // small steps; there is no cut back to the wide view.
    for (const [from, to] of [
      [plan.intro - 2 / 30, plan.intro + 1.6],
      [end - 1.6, end + 0.4],
    ]) {
      let largest = 0;
      for (let t = from; t < to; t += 1 / 30)
        largest = Math.max(largest, Math.abs(zoomAt(t + 1 / 30) - zoomAt(t)));
      assert(largest < 0.35, `${duration}s zoom step ${largest} near ${from}`);
    }
    // The opening lands closer than the drive, never past the stop close-up,
    // and the camera then widens while the car pulls away from a standstill.
    const opening = zoomAt(plan.intro),
      cruising = zoomAt(plan.intro + plan.clock.launch + 0.3);
    assert(opening <= 11.5 + 1e-9);
    assert(opening - cruising > 2, `${opening} -> ${cruising}`);
    assert(frameState(plan, plan.intro + 0.05).routeProgress < 0.01);
    // The drive ends at its destination before the ending widens.
    const last = frameState(plan, end - 1e-6);
    assert.equal(last.dayIndex, plan.days.length - 1);
    assert(last.routeProgress > 0.999);
    // Jumping to a chapter lands on that day despite the drive clock.
    for (const index of [0, 5, plan.days.length - 1])
      assert.equal(
        frameState(plan, chapterStart(plan, plan.days[index].date)).dayIndex,
        index,
      );
  }
});

test("A direct opening only zooms in, then drives at its framing", () => {
  for (const duration of [8, 15]) {
    const plan = prepareFilm(journey(longTrip(), { duration })),
      zoomAt = (t) => frameState(plan, t).zoom;
    let previous = zoomAt(0);
    for (let t = 1 / 60; t <= plan.intro; t += 1 / 60) {
      assert(zoomAt(t) >= previous - 1e-9, "the opening never widens");
      previous = zoomAt(t);
    }
    // No dive towards the departure city and back: the drive keeps the
    // framing the opening arrived at.
    const opening = zoomAt(plan.intro);
    for (let t = plan.intro; t < plan.intro + 1.5; t += 1 / 30)
      assert(
        Math.abs(zoomAt(t) - opening) < 0.6,
        `${duration}s: ${opening} -> ${zoomAt(t)}`,
      );
  }
});

test("Overnight places stay on the map from the car's arrival", () => {
  const stay = (id, name, date, lat, lng, minutes = 720) => ({
    id,
    name,
    lat,
    lng,
    arrival: `${date}T20:00:00.000+02:00`,
    durationMinutes: minutes,
    include: null,
  });
  const route = (date, from, to) =>
    [0, 1, 2, 3].map((k) => ({
      lat: 47.8,
      lng: from + ((to - from) * k) / 3,
      time: `${date}T${String(9 + k * 3).padStart(2, "0")}:00:00.000+02:00`,
    }));
  const days = [
    dayOf("2026-05-09", route("2026-05-09", 8.4, 13.0), [
      stay("a", "Harbour", "2026-05-09", 47.8, 13.0),
    ]),
    dayOf("2026-05-10", route("2026-05-10", 13.0, 19.7), [
      stay("b", "Stop · 47.800, 19.700", "2026-05-10", 47.8, 19.7),
      // A short visit is not a night.
      stay("c", "Lunch", "2026-05-10", 47.8, 16, 60),
    ]),
    dayOf("2026-05-11", route("2026-05-11", 19.7, 13.004), [
      // A second night in the same town keeps its first label.
      stay("d", "Harbour", "2026-05-11", 47.8, 13.004),
    ]),
    dayOf("2026-05-12", route("2026-05-12", 13.004, 12.0)),
  ];
  const project = journey(days, { duration: 15 });
  assert.equal(project.settings.showStays, true);
  const plan = prepareFilm(project);
  assert.deepEqual(
    plan.stays.map((s) => s.stop.id),
    ["a", "b"],
  );
  for (let i = 0; i < plan.stays.length; i++) {
    const item = plan.stays[i],
      at = frameState(plan, item.time);
    assert(item.time > 0 && item.time < plan.duration);
    assert(i === 0 || item.time >= plan.stays[i - 1].time);
    // Reached exactly when the car arrives, not a frame before.
    assert(
      at.dayIndex > item.dayIndex || at.routeProgress >= item.progress - 1e-6,
    );
    const before = frameState(plan, item.time - 0.05);
    assert(
      before.dayIndex < item.dayIndex || before.routeProgress < item.progress,
    );
  }
  // The preference is a strict boolean and older backups gain its default.
  const backup = structuredClone(project);
  delete backup.settings.showStays;
  assert.equal(validateProject(backup).settings.showStays, true);
  backup.settings.showStays = "yes";
  assert.throws(() => validateProject(backup), /showStays must be boolean/);
});

test("A day without a recorded way neither breaks the film nor moves the car by itself", () => {
  const stop = (id, minute, lat, lng) => ({
      id,
      name: id,
      lat,
      lng,
      arrival: at(minute, lat, lng).time,
      durationMinutes: 60,
    }),
    journey = (middle) =>
      createProject(
        [
          { trace: [at(0, 40, -1), at(90, 40.5, -1)], stops: [] },
          middle,
          { trace: [at(2900, 41, -1), at(2990, 41.4, -1)], stops: [] },
        ].map((day, i) => ({
          date: `2026-05-${String(9 + i).padStart(2, "0")}`,
          included: true,
          title: "",
          caption: "",
          ...day,
        })),
      ),
    film = (middle) => {
      const plan = prepareFilm(journey(middle));
      for (let time = 0; time <= plan.duration; time += 0.2)
        assert(Number.isFinite(frameState(plan, time, 1080, 1920).bearing));
      return plan.days[1];
    };
  // Nothing at all: the car waits where the day before ended.
  assert.deepEqual(film({ trace: [], stops: [] }).coordinates, [[-1, 40.5]]);
  // Only visits: they are the day's way, drawn like any gap in a recording.
  const visited = film({
    trace: [],
    stops: [stop("b", 1700, 40.9, -1), stop("a", 1500, 40.7, -1)],
  });
  assert.deepEqual(
    visited.coordinates.map(([, lat]) => lat),
    [40.5, 40.7, 40.9],
  );
  assert(visited.styles.every((style) => style === ROUTE_STYLE.gap));
  // No place anywhere: no days, as if none was chosen.
  const empty = journey({ trace: [], stops: [] });
  for (const day of empty.days) day.trace = [];
  assert.equal(prepareFilm(empty).days.length, 0);
});
