import test from "node:test";
import assert from "node:assert/strict";
import {
  createProject,
  parseTimeline,
  validateProject,
} from "../public/model.js";
import { haversineKm } from "../public/journey.js";
import {
  decodeText,
  findPauses,
  gpxNotes,
  gpxTime,
  isXml,
  mergeTracks,
  parseGpx,
  trackMode,
} from "../public/gpx.js";

const summer = { offsetAt: () => 120 };
const iso = (ms) => new Date(ms).toISOString().replace(".000", "");
const START = Date.UTC(2026, 5, 9, 6);
/** An invented path from the Aragón valley: `[seconds, metres north, east]`. */
const walk = (steps, start = START) =>
  steps.map(([seconds, north, east = 0]) => ({
    lat: 42.7 + north / 111195,
    lng: -0.52 + east / (111195 * Math.cos((42.7 * Math.PI) / 180)),
    ms: start + seconds * 1000,
  }));
const pt = (p, tag = "trkpt") =>
  `<${tag} lat="${p.lat}" lon="${p.lng}"><ele>810.2</ele>${p.ms ? `<time>${iso(p.ms)}</time>` : ""}</${tag}>`;
const gpx = (body, head = "") =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">${head}${body}</gpx>`;
const trk = (points, { name = "", type = "" } = {}) =>
  `<trk>${name && `<name>${name}</name>`}${type && `<type>${type}</type>`}<trkseg>${points.map((p) => pt(p)).join("\n")}</trkseg></trk>`;
/** Steady travel at `speed` m/s with a sample every `step` seconds. */
const steady = (seconds, speed, step = 60) =>
  Array.from({ length: Math.floor(seconds / step) + 1 }, (_, i) => [
    i * step,
    i * step * speed,
  ]);

test("A recorded track becomes local days with labels and a valid journey", () => {
  // Leaves at 23:00 local time and arrives after midnight.
  const start = Date.UTC(2026, 5, 9, 21),
    { days, stats, warnings } = parseGpx(
      gpx(
        trk(walk(steady(7200, 5), start), { name: "Night", type: "cycling" }),
      ),
      summer,
    );
  assert.deepEqual(
    days.map((d) => d.date),
    ["2026-06-09", "2026-06-10"],
  );
  assert.equal(days[0].trace[0].time, "2026-06-09T23:00:00+02:00");
  assert.deepEqual(
    days.map((d) => d.activities),
    [
      [
        {
          start: "2026-06-09T23:00:00+02:00",
          end: "2026-06-10T00:00:00+02:00",
          mode: "cycle",
        },
      ],
      [
        {
          start: "2026-06-10T00:00:00+02:00",
          end: "2026-06-10T01:00:00+02:00",
          mode: "cycle",
        },
      ],
    ],
  );
  assert.equal(stats.points, 121);
  assert.equal(stats.planned, null);
  assert.match(warnings.join(" "), /UTC.*time zone of this device/);
  validateProject(createProject(days));
});

test("Prefixes, CDATA, entities, comments and foreign extensions are read", () => {
  const points = walk(steady(1200, 1.2)),
    text = `\uFEFF<?xml version="1.0"?>
<!DOCTYPE gpx [ <!ENTITY a "aaaaaaaaaa"> <!ENTITY b "&a;&a;&a;&a;"> ]>
<g:gpx xmlns:g="http://www.topografix.com/GPX/1/1" xmlns:x="urn:x"><!-- <g:trk> -->
<g:metadata><g:name>File</g:name><g:time>2020-01-01T00:00:00Z</g:time></g:metadata>
<g:wpt lon='${points[10].lng}' lat = '${points[10].lat}'><g:name><![CDATA[Ibón <de> Estanés & co]]></g:name></g:wpt>
<g:wpt lat="${points[15].lat}" lon="${points[15].lng}"><g:name>Caf&#xE9; &amp; bar &b; &unknown;</g:name></g:wpt>
<g:trk><g:name>Day</g:name><g:type>hiking</g:type><g:link href="a>b"><g:type>text/html</g:type></g:link><g:trkseg>
${points
  .map(
    (p) =>
      `<g:trkpt lat="${p.lat}" lon="${p.lng}"><g:time>${iso(p.ms)}</g:time><g:extensions><x:TrackPointExtension><x:hr>90</x:hr><x:time>1999-01-01T00:00:00Z</x:time><x:name>no</x:name></x:TrackPointExtension></g:extensions></g:trkpt>`,
  )
  .join("")}
</g:trkseg></g:trk></g:gpx>`,
    { days } = parseGpx(text, summer);
  assert.equal(days.length, 1);
  assert.deepEqual(
    days[0].stops.map((s) => s.name),
    // An entity the file defines itself is not expanded.
    [
      "Day start",
      "Ibón <de> Estanés & co",
      "Café & bar &b; &unknown;",
      "Day end",
    ],
  );
  assert.deepEqual(
    days[0].activities.map((a) => a.mode),
    ["walk"],
  );
});

test("Files in UTF-16 or an older encoding are decoded", () => {
  const text = gpx(trk(walk(steady(600, 1)), { name: "Peña" })),
    wide = (swap) => {
      const bytes = Buffer.from(`\uFEFF${text}`, "utf16le");
      return swap ? bytes.swap16() : bytes;
    };
  for (const bytes of [wide(false), wide(true), wide(false).subarray(2)]) {
    const decoded = decodeText(bytes);
    assert.ok(isXml(decoded));
    assert.equal(parseGpx(decoded, summer).stats.points, 11);
  }
  const latin = '<?xml version="1.0" encoding="ISO-8859-1"?><gpx>é</gpx>';
  assert.match(decodeText(Buffer.from(latin, "latin1")), /é/);
  // Converters leave the old declaration in a file that is UTF-8 by now.
  assert.match(
    decodeText(
      Buffer.from('<?xml version="1.0" encoding="UTF-16"?><gpx>é</gpx>'),
    ),
    /é/,
  );
  assert.equal(
    isXml(decodeText(Buffer.from('{"semanticSegments":[]}'))),
    false,
  );
});

test("Times without a zone are UTC, and impossible ones do not count", () => {
  const ms = Date.UTC(2026, 5, 9, 6, 30);
  assert.deepEqual(gpxTime("2026-06-09T06:30:00Z"), { ms, offset: null });
  assert.deepEqual(gpxTime("2026-06-09T06:30:00.123"), { ms, offset: null });
  assert.deepEqual(gpxTime("2026-06-09 08:30:00+02:00"), { ms, offset: 120 });
  assert.deepEqual(gpxTime("2026-06-09T04:00:00-0230"), { ms, offset: -150 });
  for (const bad of [
    "",
    "yesterday",
    "1970-01-01T00:00:00Z",
    "2026-13-01T00:00:00Z",
    "2026-02-31T10:00:00Z",
    "2026-06-09T25:00:00Z",
  ])
    assert.equal(gpxTime(bad), null, bad);
});

test("Dense tracks are thinned without losing their shape or their pace", () => {
  // Two hours at 1 Hz along a winding path, with a little noise.
  const steps = Array.from({ length: 7200 }, (_, s) => [
      s,
      s * 1.1 + Math.sin(s * 1.7),
      180 * Math.sin(s / 260) + Math.cos(s * 2.3),
    ]),
    raw = walk(steps),
    { days, stats, warnings } = parseGpx(gpx(trk(raw)), summer),
    trace = days[0].trace;
  assert.ok(stats.points < 600, `${stats.points} points kept`);
  assert.match(warnings.join(" "), /within 5 metres/);
  let index = 0,
    worst = 0;
  for (const p of raw) {
    while (
      index < trace.length - 2 &&
      Date.parse(trace[index + 1].time) <= p.ms
    )
      index++;
    const a = trace[index],
      b = trace[index + 1],
      length = haversineKm(a, b) * 1000,
      da = haversineKm(a, p) * 1000,
      db = haversineKm(b, p) * 1000,
      half = (length + da + db) / 2,
      area = Math.sqrt(
        Math.max(0, half * (half - length) * (half - da) * (half - db)),
      );
    worst = Math.max(worst, length ? (2 * area) / length : da);
  }
  assert.ok(worst < 5.5, `${worst} m off`);
  for (let i = 1; i < trace.length; i++)
    assert.ok(
      Date.parse(trace[i].time) - Date.parse(trace[i - 1].time) <= 60000,
    );
  // Unmistakably on foot, even without a type.
  assert.deepEqual(
    days[0].activities.map((a) => a.mode),
    ["walk"],
  );
});

test("Pauses become stops, with or without samples during the pause", () => {
  const jitter = Array.from({ length: 90 }, (_, i) => [
      1200 + i * 10,
      1440 + 12 * Math.sin(i),
      12 * Math.cos(i * 1.3),
    ]),
    // Then on for 15 minutes, and an hour with the recorder switched off.
    after = steady(900, 1.2).map(([s, m]) => [2100 + s, 1440 + m]),
    later = steady(900, 1.2).map(([s, m]) => [6600 + s, 2530 + m]),
    points = walk([...steady(1200, 1.2), ...jitter, ...after, ...later]),
    pauses = findPauses(points);
  assert.equal(pauses.length, 2);
  const hut = walk([[0, 1445, 30]])[0],
    wpt = (p, name, time = "") =>
      `<wpt lat="${p.lat}" lon="${p.lng}">${time && `<time>${time}</time>`}<name>${name}</name></wpt>`,
    { days, stats } = parseGpx(
      gpx(
        wpt(hut, "Refugio") +
          wpt(walk([[0, 60]])[0], "Trailhead", "2019-03-01T10:00:00Z") +
          wpt({ lat: 43.4, lng: -1 }, "Elsewhere", "2019-03-01T10:00:00Z") +
          trk(points, { type: "hiking" }),
      ),
      summer,
    ),
    stops = days[0].stops;
  // The old date of a saved place opens no day of its own.
  assert.equal(days.length, 1);
  assert.equal(stats.pauses, 2);
  assert.deepEqual(
    stops.map((s) => [
      s.name.replace(/^Stop.*/, "neutral"),
      Math.round(s.durationMinutes),
      s.include,
    ]),
    [
      ["Day start", 0, null],
      ["Trailhead", 0, true],
      ["Refugio", 15, true],
      ["neutral", 60, null],
      ["Day end", 0, null],
    ],
  );
  assert.equal(stops[2].arrival.slice(0, 16), "2026-06-09T08:20");
  assert.ok(haversineKm(stops[2], walk([[0, 1440]])[0]) < 0.02);
  // One activity: the break is not drawn as a drive of a few metres.
  assert.equal(days[0].activities.length, 1);
});

test("A night between two recorded days is a stay, days between are not", () => {
  const evening = walk(steady(3600, 1.2), Date.UTC(2026, 5, 9, 15)),
    end = evening.at(-1),
    from = (ms) =>
      walk(steady(3600, 1.2), ms).map((p) => ({
        ...p,
        lat: end.lat + p.lat - 42.7,
      })),
    next = parseGpx(
      gpx(trk(evening) + trk(from(Date.UTC(2026, 5, 10, 6)))),
      summer,
    ).days;
  assert.deepEqual(
    next.map((d) => d.stops.map((s) => Math.round(s.durationMinutes))),
    // From 18:00 to midnight, and on to eight in the morning.
    [
      [0, 360],
      [480, 0],
    ],
  );
  const apart = parseGpx(
    gpx(trk(evening) + trk(from(Date.UTC(2026, 5, 14, 6)))),
    summer,
  ).days;
  assert.deepEqual(
    apart.map((d) => d.date),
    ["2026-06-09", "2026-06-14"],
  );
});

test("Activity types and names stand for a mode only where they fit", () => {
  for (const [text, mode] of [
    ["cycling", "cycle"],
    ["mountain_biking", "cycle"],
    ["touringbicycle", "cycle"],
    ["E-Bike Ride", "cycle"],
    ["Ride", "cycle"],
    ["1", "cycle"],
    ["9", "walk"],
    ["Run", "walk"],
    ["trail_running", "walk"],
    ["Wanderung", "walk"],
    ["motorcycling", "motorcycle"],
    ["sailing_v2", "boat"],
    ["Ferry to Mull", "boat"],
    ["Train to Inverness", "rail"],
    ["driving_general", "drive"],
    ["Interval training", null],
    ["Other", null],
    ["", null],
  ])
    assert.equal(trackMode(text), mode, text);
  const modes = (speed, options) =>
    parseGpx(gpx(trk(walk(steady(5400, speed)), options)), summer).days.flatMap(
      (d) => d.activities.map((a) => a.mode),
    );
  assert.deepEqual(modes(5.5, { name: "Morning Ride" }), ["cycle"]);
  // At 80 km/h this was no bicycle; without a clear sign it is the car.
  assert.deepEqual(modes(22, { name: "Sunday ride" }), []);
  assert.deepEqual(modes(5.5, { name: "To the lake" }), []);
  assert.deepEqual(modes(22, { type: "cycling" }), ["cycle"]);
  // OsmAnd names the activity in its extensions.
  const osmand = gpx(
    trk(walk(steady(5400, 5.5))),
    `<metadata><extensions><osmand:activity>road_cycling</osmand:activity></extensions></metadata>`,
  );
  assert.equal(parseGpx(osmand, summer).days[0].activities[0].mode, "cycle");
});

test("A flight inside a recording is told from the ways to the airports", () => {
  const legs = [];
  let s = 0,
    m = 0;
  for (const [minutes, speed] of [
    [30, 20],
    [40, 0.1],
    [8, 110],
    [60, 230],
    [10, 80],
    [30, 20],
  ])
    for (let i = 0; i < minutes * 6; i++) {
      s += 10;
      m += speed * 10;
      legs.push([s, m]);
    }
  const [activity, ...others] = parseGpx(gpx(trk(walk(legs))), summer).days[0]
    .activities;
  assert.equal(activity.mode, "flight");
  assert.deepEqual(others, []);
  const minutes = (time) => (Date.parse(time) - START) / 60000;
  assert.ok(Math.abs(minutes(activity.start) - 70) < 3);
  assert.ok(Math.abs(minutes(activity.end) - 148) < 3);
});

test("A planned route is placed on one day with evenly spaced times", () => {
  const plan = walk(steady(36000, 1)).map(({ lat, lng }) => ({ lat, lng })),
    body = `<rte><name>Hike to the lake</name>${plan.map((p) => pt(p, "rtept")).join("")}</rte>`,
    now = Date.UTC(2026, 6, 1, 22, 30),
    { days, stats } = parseGpx(gpx(body), { ...summer, now });
  // Half past midnight of the next day, where the person is.
  assert.equal(stats.planned, "2026-07-02");
  const [day] = days,
    minutes =
      (Date.parse(day.trace.at(-1).time) - Date.parse(day.trace[0].time)) /
      60000;
  assert.equal(days.length, 1);
  assert.equal(day.trace[0].time, "2026-07-02T09:00:00+02:00");
  assert.ok(
    Math.abs(minutes - 480) < 2,
    `${minutes} minutes for 36 km on foot`,
  );
  assert.deepEqual(
    day.activities.map((a) => a.mode),
    ["walk"],
  );
  validateProject(createProject(days));

  // The file's own date, moved on where another day is taken already.
  const dated = gpx(
    body,
    "<metadata><time>2026-05-02T10:00:00Z</time></metadata>",
  );
  assert.equal(parseGpx(dated, summer).stats.planned, "2026-05-02");
  assert.equal(
    parseGpx(dated, { ...summer, taken: new Set(["2026-05-02", "2026-05-03"]) })
      .stats.planned,
    "2026-05-04",
  );
  // Next to a recording, the plan of the same way is left out.
  const both = parseGpx(gpx(body + trk(walk(steady(3600, 1)))), summer);
  assert.equal(both.stats.planned, null);
  assert.equal(both.days[0].trace.at(-1).time, "2026-06-09T09:00:00+02:00");
  assert.match(both.warnings.join(" "), /Planned routes/);
});

test("Damaged files keep what can be read, others explain themselves", () => {
  const points = walk(steady(3600, 5)),
    whole = gpx(trk(points)),
    cut = parseGpx(whole.slice(0, whole.length * 0.6), summer);
  assert.ok(cut.stats.points > 30 && cut.stats.points < 45);
  assert.match(cut.warnings.join(" "), /ends early/);
  // Several files share one list of notes.
  const notes = gpxNotes([
    { ...cut.stats, away: 1 },
    { ...cut.stats, away: 2 },
  ]);
  assert.equal(notes.length, cut.warnings.length + 1);
  assert.ok(notes.includes("3 waypoints away from the track were left out."));
  const odd = gpx(
    `<trk><trkseg>${pt(points[0])}<trkpt lat="0" lon="0"><time>${iso(START)}</time></trkpt><trkpt lat="95" lon="1"/><trkpt lat="" lon="1"/>${pt({ ...points[1], ms: 0 })}${pt(points[2])}<unclosed>${pt(points[3])}${pt({ ...points[4], ms: 0 })}</trkseg></trk>`,
  );
  const { stats, days } = parseGpx(odd, summer);
  assert.equal(stats.invalid, 3);
  assert.equal(stats.missingTimes, 1);
  // A single missing time follows from its neighbours.
  assert.equal(days[0].trace[1].time, "2026-06-09T08:01:00+02:00");

  for (const [text, message] of [
    ["", /empty/],
    ["<kml><Document/></kml>", /KML/],
    ["<TrainingCenterDatabase/>", /TCX/],
    ["<rss/>", /not a GPX/],
    [gpx(""), /no track/],
    [gpx('<wpt lat="42" lon="1"><name>Spring</name></wpt>'), /places without/],
    [`<gpx>${"<a>".repeat(100)}`, /nested/],
  ])
    assert.throws(() => parseGpx(text, summer), message);
});

test("Hostile markup is read in linear time", () => {
  for (const text of [
    `<gpx>${"<!a>".repeat(300000)}</gpx>`,
    `<gpx>${"<!a [".repeat(200000)}`,
    `<gpx ${"a".repeat(2000000)}>`,
    `<gpx><trk><name>${"&amp;".repeat(400000)}</name></trk></gpx>`,
    `<gpx>${"</b>".repeat(400000)}</gpx>`,
    `<gpx>${"<wpt lat='1' ".repeat(100000)}`,
  ]) {
    const started = performance.now();
    assert.throws(() => parseGpx(text, summer));
    assert.ok(performance.now() - started < 1500);
  }
});

test("Places with times and no track form the route themselves", () => {
  const places = [
      [43.36, -5.85, "Oviedo", 8],
      [43.46, -3.81, "Santander", 12],
      [43.26, -2.93, "Bilbao", 16],
    ],
    { days } = parseGpx(
      gpx(
        places
          .map(
            ([lat, lon, name, hour]) =>
              `<wpt lat="${lat}" lon="${lon}"><time>${iso(Date.UTC(2026, 5, 9, hour))}</time><name>${name}</name></wpt>`,
          )
          .join(""),
      ),
      summer,
    );
  assert.deepEqual(
    days[0].stops.map((s) => s.name),
    places.map(([, , name]) => name),
  );
  assert.equal(days[0].trace.length, 3);
});

test("A dense track replaces the coarse Timeline samples of the same walk", () => {
  const track = parseGpx(
      gpx(trk(walk(steady(7200, 1.2, 10)), { type: "hiking" })),
      summer,
    ).days,
    local = (minutes) =>
      new Date(START + 7200000 + minutes * 60000)
        .toISOString()
        .replace(".000Z", "+02:00"),
    geo = (north, east = 0) => {
      const p = walk([[0, north, east]])[0];
      return `geo:${p.lat},${p.lng}`;
    },
    timeline = parseTimeline({
      semanticSegments: [
        {
          startTime: local(-120),
          endTime: local(-5),
          visit: { topCandidate: { placeLocation: geo(-300), name: "Hotel" } },
        },
        {
          startTime: local(0),
          endTime: local(120),
          activity: {
            start: geo(0),
            end: geo(8640),
            topCandidate: { type: "in passenger vehicle" },
          },
        },
        {
          startTime: local(0),
          endTime: local(120),
          // Up to 90 m beside the path.
          timelinePath: [20, 50, 80].map((minutes) => ({
            point: geo(minutes * 72, 90),
            time: local(minutes),
          })),
        },
        {
          startTime: local(130),
          endTime: local(300),
          visit: { topCandidate: { placeLocation: geo(8900), name: "Hut" } },
        },
      ],
    }).days,
    [day] = mergeTracks(timeline, track);
  assert.ok(
    day.trace
      .filter((p) => p.time > local(0) && p.time < local(120))
      .every((p) => Math.abs(p.lng + 0.52) < 1e-5),
  );
  assert.deepEqual(
    day.activities.map((a) => a.mode),
    ["walk"],
  );
  // The hike starts and ends in the middle of the day.
  assert.deepEqual(
    day.stops.map((s) => s.name),
    ["Hotel", "Hut"],
  );
  // Days without a track are untouched, and new ones are added.
  assert.deepEqual(mergeTracks(timeline, []), timeline);
  assert.deepEqual(mergeTracks([], track), track);
  // The same ride from two devices is not drawn twice.
  assert.equal(
    mergeTracks(track, track)[0].trace.length,
    track[0].trace.length,
  );
  validateProject(createProject([day]));
});
