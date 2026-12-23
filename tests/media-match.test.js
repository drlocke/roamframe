import test from "node:test";
import assert from "node:assert/strict";
import { createProject, mediaItem, validateProject } from "../public/model.js";
import { journeyTime, placeMedia, takenAt } from "../public/media-match.js";

/** An invented drive from Pau over the Pyrenees to Huesca and on to Teruel.
 * `z` writes every time in UTC, as old exports do. */
function journey({ z = false, settings = {} } = {}) {
  const time = (day, hour, minute = 0) => {
      const local = `2026-05-0${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`;
      return z
        ? new Date(Date.parse(`${local}+02:00`)).toISOString()
        : `${local}.000+02:00`;
    },
    stop = (id, name, lat, lng, day, hour, minutes, include = null) => ({
      id,
      name,
      lat,
      lng,
      arrival: time(day, hour),
      durationMinutes: minutes,
      include,
    }),
    point = (lat, lng, day, hour, minute) => ({
      lat,
      lng,
      time: time(day, hour, minute),
    }),
    day = (n, trace, stops) => ({
      date: `2026-05-0${n}`,
      included: true,
      title: "",
      caption: "",
      trace,
      stops,
      activities: [],
    });
  const project = createProject([
    day(
      4,
      [
        point(43.295, -0.37, 4, 8),
        point(43.295, -0.37, 4, 9),
        // A quick coffee, too short to be a story stop.
        point(42.9, -0.55, 4, 10),
        point(42.9, -0.55, 4, 10, 10),
        point(42.57, -0.55, 4, 11),
        point(42.57, -0.55, 4, 14),
        point(42.14, -0.41, 4, 15, 30),
        point(42.14, -0.41, 4, 22),
      ],
      [
        stop("pau", "Pau", 43.295, -0.37, 4, 8, 60),
        stop("coffee", "Café", 42.9, -0.55, 4, 10, 10),
        stop("jaca", "Jaca", 42.57, -0.55, 4, 11, 180),
        stop("huesca", "Huesca", 42.14, -0.41, 4, 15, 420),
      ],
    ),
    day(
      5,
      [
        point(42.14, -0.41, 5, 9),
        point(41.65, -0.88, 5, 10),
        point(40.98, -1.29, 5, 12),
        point(40.34, -1.1, 5, 13),
        point(40.34, -1.1, 5, 20),
      ],
      [stop("teruel", "Teruel", 40.34, -1.1, 5, 13, 420)],
    ),
  ]);
  Object.assign(project.settings, { retainEndpoints: false }, settings);
  return project;
}
let count = 0;
const photo = (time, fields = {}) =>
    mediaItem({
      id: `m${++count}`,
      name: `IMG_${count}.jpg`,
      width: 4000,
      height: 3000,
      takenAt: time && `2026-05-${time}:00+02:00`,
      ...fields,
    }),
  video = (time, fields = {}) =>
    photo(time, {
      kind: "video",
      duration: 12,
      name: `V${count}.mp4`,
      ...fields,
    });
const place = (project, ...media) => {
  project.media = media;
  validateProject(project);
  const placed = placeMedia(project);
  assert.equal(placed.length, media.length);
  return placed;
};
const only = (project, item) => place(project, item)[0];
const summary = ({ place: p, included, reason }) => [
  p?.kind === "stop" ? p.stop : (p?.kind ?? null),
  included,
  reason,
];

test("A photo goes to the visit it was taken in", () => {
  assert.deepEqual(only(journey(), photo("04T12:30")).place, {
    kind: "stop",
    stop: "jaca",
    date: "2026-05-04",
  });
  // The same instant on another clock.
  const utc = photo(null, { takenAt: "2026-05-04T10:30:00Z" });
  assert.deepEqual(summary(only(journey(), utc)), ["jaca", true, "auto"]);
});

test("On the road it goes to a stop close by, and otherwise stays on the road", () => {
  // Ten minutes after leaving Jaca.
  assert.equal(only(journey(), photo("04T14:15")).place.stop, "jaca");
  // Between Huesca and Teruel, a hundred kilometres from either.
  const { place: far } = only(journey(), photo("05T11:30"));
  assert.equal(far.kind, "moment");
  assert.equal(far.date, "2026-05-05");
  assert.equal(Date.parse(far.time), Date.parse("2026-05-05T11:30:00+02:00"));
  assert.ok(far.lat < 41.65 && far.lat > 40.98);
});

test("A visit that is not a story stop holds its photos as a moment there", () => {
  const { place: coffee } = only(journey(), photo("04T10:05"));
  assert.equal(coffee.kind, "moment");
  assert.deepEqual([coffee.lat, coffee.lng], [42.9, -0.55]);
  // Skipping a stop in the editor has the same effect.
  const skipped = journey();
  skipped.days[0].stops[2].include = false;
  assert.equal(only(skipped, photo("04T12:30")).place.kind, "moment");
  assert.equal(only(skipped, photo("04T12:30")).place.lat, 42.57);
});

test("The position decides without a time, or when the clock is clearly wrong", () => {
  const jaca = { lat: 42.571, lng: -0.549 };
  assert.equal(only(journey(), photo(null, jaca)).place.stop, "jaca");
  // The camera says Teruel's afternoon, but it was at Jaca.
  assert.equal(only(journey(), photo("05T15:00", jaca)).place.stop, "jaca");
  // A walk of a few kilometres is no contradiction.
  assert.equal(
    only(journey(), photo("05T15:00", { lat: 40.4, lng: -1.15 })).place.stop,
    "teruel",
  );
  // A position nowhere near the route does not overrule a good time.
  assert.equal(
    only(journey(), photo("04T12:30", { lat: 52, lng: 5 })).place.stop,
    "jaca",
  );
  // A guessed time gives way to a position.
  assert.equal(
    only(journey(), photo("09T12:00", { ...jaca, uncertain: true })).place.stop,
    "jaca",
  );
});

test("Outside the dates, on an excluded day or without any hint there is no place", () => {
  assert.deepEqual(summary(only(journey(), photo("07T12:00"))), [
    null,
    false,
    "outside",
  ]);
  const excluded = journey();
  excluded.days[1].included = false;
  assert.equal(only(excluded, photo("05T15:00")).reason, "outside");
  const shorter = journey();
  shorter.endDate = "2026-05-04";
  assert.equal(only(shorter, photo("05T15:00")).reason, "outside");
  assert.equal(only(journey(), photo(null)).reason, "unknown");
  assert.equal(
    only(journey(), photo("07T12:00", { uncertain: true })).reason,
    "unknown",
  );
  assert.equal(
    only(journey(), photo(null, { lat: 52, lng: 5 })).reason,
    "outside",
  );
});

test("A date without any records belongs to the days around it", () => {
  const project = journey();
  // Nothing was recorded on the 5th, and the journey went on on the 6th.
  const last = project.days[1];
  last.date = "2026-05-06";
  for (const p of last.trace) p.time = p.time.replace("-05T", "-06T");
  last.stops[0].arrival = last.stops[0].arrival.replace("-05T", "-06T");
  project.endDate = "2026-05-06";
  assert.equal(only(project, photo("05T10:00")).place.stop, "huesca");
});

test("What the user sets wins over everything found automatically", () => {
  const at = (kind, more = {}) => ({ place: { kind, ...more } });
  const placed = place(
    journey({ settings: { mediaPerStop: 1 } }),
    photo("04T12:00", at("stop", { stop: "teruel" })),
    photo("04T12:01", at("opening")),
    photo("07T12:00", at("finale")),
    photo("04T12:02", at("moment", { time: "2026-05-05T11:30:00+02:00" })),
    photo("04T12:03", { use: false }),
    photo("04T12:04", at("stop", { stop: "coffee" })),
  );
  assert.deepEqual(placed.map(summary), [
    ["opening", true, "chosen"],
    ["moment", true, "chosen"],
    ["jaca", false, "off"],
    ["moment", true, "chosen"],
    ["teruel", true, "chosen"],
    ["finale", true, "chosen"],
  ]);
  // A place that does not exist any more falls back to the automatic one.
  assert.equal(
    only(journey(), photo("04T12:00", at("stop", { stop: "gone" }))).place.stop,
    "jaca",
  );
  const excluded = journey();
  excluded.days[1].included = false;
  assert.deepEqual(
    summary(only(excluded, photo("04T12:00", at("stop", { stop: "teruel" })))),
    [null, false, "outside"],
  );
});

test("The limit per stop picks a spread over the visit, not the first ones", () => {
  const times = ["11:00", "11:01", "11:02", "11:03", "12:20", "13:40", "13:41"],
    placed = place(
      journey({ settings: { mediaPerStop: 3 } }),
      ...times.map((time) => photo(`04T${time}`)),
    ),
    shown = placed.filter((p) => p.included);
  assert.deepEqual(
    shown.map((p) => p.item.takenAt.slice(11, 16)),
    ["11:00", "12:20", "13:41"],
  );
  assert.ok(
    placed.every((p) => p.included || p.reason === "limit"),
    "the others are left out by the limit",
  );
  // Each stop has a limit of its own.
  const two = place(
    journey({ settings: { mediaPerStop: 1 } }),
    photo("04T11:30"),
    photo("04T12:30"),
    photo("05T15:00"),
  );
  assert.deepEqual(
    two.filter((p) => p.included).map((p) => p.place.stop),
    ["jaca", "teruel"],
  );
});

test("Photos and videos are mixed, and forced ones always stay", () => {
  const mixed = place(
    journey({ settings: { mediaPerStop: 3 } }),
    ...[0, 10, 20, 30, 40, 50].map((m) =>
      photo(`04T12:${String(m).padStart(2, "0")}`),
    ),
    video("04T12:25"),
  ).filter((p) => p.included);
  assert.equal(mixed.length, 3);
  assert.equal(mixed.filter((p) => p.item.kind === "video").length, 1);
  const forced = place(
    journey({ settings: { mediaPerStop: 2 } }),
    photo("04T12:00", { use: true }),
    photo("04T12:01", { use: true }),
    photo("04T12:02", { use: true }),
    photo("04T13:00"),
  );
  assert.deepEqual(
    forced.map((p) => p.reason),
    ["chosen", "chosen", "chosen", "limit"],
  );
});

test("Near-duplicates and the moving part of live photos are skipped", () => {
  const second = (s) => `2026-05-04T12:00:${s}+02:00`,
    placed = place(
      journey({ settings: { mediaPerStop: 12 } }),
      photo(null, { takenAt: second("01"), name: "a.jpg" }),
      photo(null, { takenAt: second("03"), name: "b.jpg" }),
      photo(null, { takenAt: second("05"), name: "IMG_9.HEIC" }),
      video(null, { takenAt: second("05"), name: "IMG_9.MOV", duration: 2.8 }),
      photo(null, { takenAt: second("40"), name: "c.jpg" }),
    );
  assert.deepEqual(
    placed.filter((p) => p.included).map((p) => p.item.name),
    ["IMG_9.HEIC", "c.jpg"],
  );
  assert.equal(placed[0].reason, "duplicate");
  // Files copied together share their date: that says nothing about them.
  const copied = place(
    journey(),
    photo("04T12:00", { uncertain: true }),
    photo("04T12:00", { uncertain: true }),
  );
  assert.ok(copied.every((p) => p.included));
});

test("As moments, photos wait where they were taken, and neighbours merge", () => {
  const placed = place(
    journey({ settings: { mediaPlace: "moments" } }),
    photo("05T11:00"),
    photo("05T11:06"),
    photo("05T12:30"),
    photo("05T15:00"),
  );
  assert.deepEqual(
    placed.map((p) => p.place.kind),
    ["moment", "moment", "moment", "stop"],
  );
  assert.deepEqual(placed[0].place, placed[1].place);
  assert.equal(
    Date.parse(placed[0].place.time),
    Date.parse("2026-05-05T11:06:00+02:00"),
  );
  assert.notDeepEqual(placed[1].place, placed[2].place);
});

test("Before the recap, every stop is still represented", () => {
  const placed = place(
    journey({ settings: { mediaPlace: "finale", mediaPerStop: 1 } }),
    photo("05T15:00"),
    photo("04T12:00"),
    photo("04T12:30"),
    photo("04T13:00"),
    photo(null),
    photo("07T10:00"),
  );
  const shown = placed.filter((p) => p.included);
  assert.ok(shown.every((p) => p.place.kind === "finale"));
  assert.deepEqual(
    shown.map((p) => p.item.takenAt?.slice(5, 16) ?? null),
    ["05-04T12:30", "05-05T15:00", null],
  );
  assert.equal(placed.at(-1).reason, "outside");
});

test("Kinds can be switched off, and files can be missing", () => {
  const project = journey({ settings: { showVideos: false } });
  const [a, b] = place(project, photo("04T12:00"), video("04T12:10"));
  assert.deepEqual(
    [a.included, b.included, b.reason],
    [true, false, "kind-off"],
  );
  const [gone] = placeMedia(project, { has: () => false });
  assert.deepEqual(summary(gone), ["jaca", false, "missing"]);
});

test("The result is in film order and does not depend on the order of the files", () => {
  const media = [
    photo("05T15:00"),
    photo("04T12:00"),
    photo("05T11:30"),
    photo("04T08:30"),
    photo("04T12:30"),
  ];
  const order = (list) =>
    place(journey(), ...list).map((p) => [p.item.id, p.included]);
  assert.deepEqual(order(media), order([...media].reverse()));
  assert.deepEqual(
    order(media).map(([id]) => id),
    [3, 1, 4, 2, 0].map((i) => media[i].id),
  );
});

test("A camera without an offset is on the traveller's clock", () => {
  const days = journey().days,
    meta = { local: "2026-05-04T12:30:00", offset: null, utc: null };
  assert.equal(takenAt(meta, days), "2026-05-04T12:30:00.000+02:00");
  assert.equal(
    takenAt({ ...meta, offset: 60 }, days),
    "2026-05-04T12:30:00.000+01:00",
  );
  // A video knows the instant only.
  assert.equal(
    takenAt({ local: null, offset: null, utc: Date.UTC(2026, 4, 4, 10) }, days),
    "2026-05-04T12:00:00.000+02:00",
  );
  assert.equal(takenAt({ local: null, offset: null, utc: null }, days), null);
  assert.equal(
    journeyTime("2026-05-05T11:30:00", days),
    "2026-05-05T11:30:00.000+02:00",
  );
});

test("An export in UTC takes the offset from the device, if that is plausible", () => {
  const { days } = journey({ z: true }),
    meta = { local: "2026-05-04T12:30:00", offset: null, utc: null },
    on = (offset) => takenAt(meta, days, { deviceOffset: () => offset });
  assert.equal(on(120), "2026-05-04T12:30:00.000+02:00");
  // Edited later in Tokyo: the sun over the Pyrenees is closer to the truth.
  assert.equal(on(540), "2026-05-04T12:30:00.000Z");
});

test("A long history with many photos is placed quickly", () => {
  const project = journey(),
    [sample] = project.days[0].trace;
  project.days[0].trace = Array.from({ length: 100000 }, (_, i) => ({
    ...sample,
    lat: 43.295 - i * 1e-5,
    time: new Date(Date.parse("2026-05-04T06:00:00Z") + i * 500).toISOString(),
  }));
  project.media = Array.from({ length: 300 }, (_, i) =>
    photo(null, i % 2 ? { lat: 42.6, lng: -0.5 } : { lat: 52, lng: 5 }),
  );
  const start = performance.now();
  placeMedia(project);
  assert.ok(performance.now() - start < 5000);
});
