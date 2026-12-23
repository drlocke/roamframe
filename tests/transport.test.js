import test from "node:test";
import assert from "node:assert/strict";
import {
  analyseJourney,
  haversineKm,
  roadGaps,
  transportSections,
} from "../public/journey.js";
import { directPath, flightSeconds } from "../public/direct-path.js";
import {
  frameState,
  mercatorProject,
  prepareFilm,
  ROUTE_STYLE,
  VEHICLE_CHANGE_SECONDS,
} from "../public/film-plan.js";
import { vehicleLength, vehicleParts } from "../public/film-style.js";
import { createProject, validateProject } from "../public/model.js";
import {
  chooseTransport,
  changeVehicleAt,
  dayLegs,
  momentInFilm,
  resetTransport,
  setLeg,
  timeWithin,
} from "../public/legs.js";

// Every journey here is invented.
const DATE = "2026-07-02",
  ATHENS = [37.94, 23.95],
  COPENHAGEN = [55.62, 12.65],
  WEST = [52, 5],
  EAST = [52, 8];
const iso = (time, date = DATE) =>
  time.length > 5 ? time : `${date}T${time}:00.000Z`;
/** Samples from `a` to `b` in even steps, both ends included. */
function way(a, b, from, to, count, date = DATE) {
  const start = Date.parse(iso(from, date)),
    end = Date.parse(iso(to, date));
  return Array.from({ length: count + 1 }, (_, i) => ({
    lat: a[0] + ((b[0] - a[0]) * i) / count,
    lng: a[1] + ((b[1] - a[1]) * i) / count,
    time: new Date(start + ((end - start) * i) / count).toISOString(),
  }));
}
const label = (from, to, mode, date = DATE) => ({
  start: iso(from, date),
  end: iso(to, date),
  mode,
});
const section = (from, to, vehicle, path = "auto") => ({
  start: iso(from),
  end: iso(to),
  vehicle,
  path,
});
let ids = 0;
const stop = (name, [lat, lng], arrival, minutes, date = DATE) => ({
  id: `stop-${++ids}`,
  name,
  lat,
  lng,
  arrival: iso(arrival, date),
  durationMinutes: minutes,
  include: null,
});
const day = (trace, more = {}) => ({
  date: DATE,
  included: true,
  title: "",
  caption: "",
  trace: trace.flat(),
  stops: [],
  activities: [],
  ...more,
});
const journey = (days, settings = {}) => {
  const project = createProject([days].flat(), "Invented");
  Object.assign(project.settings, settings);
  return validateProject(project);
};
const modesOf = (source) => [
  ...new Set(analyseJourney([source]).edges.map((edge) => edge.mode)),
];
/** A 300 km drive after a flight of more than 2,000 km. */
const farAway = (settings = {}) =>
  journey(
    day(
      [
        way(ATHENS, COPENHAGEN, "08:00", "11:20", 1),
        way(COPENHAGEN, [57.3, 14.5], "12:30", "16:00", 40),
      ],
      {
        stops: [
          stop("Athens", ATHENS, "06:00", 120),
          stop("Copenhagen", COPENHAGEN, "11:20", 70),
          stop("Småland", [57.3, 14.5], "16:00", 300),
        ],
        activities: [label("08:00", "11:20", "flight")],
      },
    ),
    settings,
  );
const frames = (plan, fps = 30, size = [1080, 1920]) =>
  Array.from({ length: Math.floor(plan.duration * fps) + 1 }, (_, i) =>
    frameState(plan, i / fps, ...size),
  );
const onScreen = (state, place, [w, h] = [1080, 1920]) => {
  const p = mercatorProject(place),
    c = mercatorProject(state.center),
    scale = 2 ** state.zoom,
    dx = p.x - c.x - 512 * Math.round((p.x - c.x) / 512);
  return { x: w / 2 + dx * scale, y: h / 2 + (p.y - c.y) * scale };
};

test("A plausible label chooses its mode, an implausible one keeps the car", () => {
  const hour = (mode, km, minutes = 60, count = 20) =>
    modesOf(
      day(
        [way([50, 8], [50 + km / 111.2, 8], "10:00", "11:00", count)].map(
          (trace) =>
            trace.map((point, i) => ({
              ...point,
              time: new Date(
                Date.parse(iso("10:00")) + (minutes * 60000 * i) / count,
              ).toISOString(),
            })),
        ),
        { activities: [label("10:00", "13:00", mode)] },
      ),
    );
  for (const [mode, km] of [
    ["walk", 5],
    ["cycle", 22],
    ["tram", 20],
    ["boat", 40],
    ["bus", 80],
    ["motorcycle", 110],
    ["rail", 240],
  ])
    assert.deepEqual(hour(mode, km), [mode], `${mode} at ${km} km/h`);
  for (const [mode, km] of [
    ["walk", 90],
    ["cycle", 110],
    ["tram", 160],
    ["boat", 180],
  ])
    assert.deepEqual(hour(mode, km), ["drive"], `${mode} at ${km} km/h`);
  // A "flight" that goes nowhere, and one that creeps along.
  assert.deepEqual(hour("flight", 5), ["drive"]);
  assert.deepEqual(hour("flight", 60, 180), ["drive"]);
  // Without a label nothing but a flight is ever assumed.
  assert.deepEqual(modesOf(day(way([50, 8], [50.2, 8], "10:00", "11:00", 9))), [
    "drive",
  ]);
});

test("A tram for half a minute within a drive is a slip of the recognition", () => {
  const trace = way([50, 8], [50.5, 8], "10:00", "10:50", 100),
    drive = (activities) => modesOf(day(trace, { activities }));
  assert.deepEqual(
    drive([
      label("10:00", "10:20", "drive"),
      { start: trace[40].time, end: trace[41].time, mode: "tram" },
      label("10:21", "10:50", "drive"),
    ]),
    ["drive"],
  );
  // At the end of the drive a short walk is real.
  const walk = way([50.5, 8], [50.501, 8], "10:51", "10:53", 4);
  assert.deepEqual(
    modesOf(
      day([trace, walk], { activities: [label("10:51", "10:53", "walk")] }),
    ),
    ["drive", "walk"],
  );
});

test("Gaps are offered to a road router for vehicles on roads only", () => {
  const gap = (activities, transport) =>
    roadGaps([
      day(way([50, 8], [50.5, 8], "10:00", "10:50", 1), {
        activities,
        transport,
      }),
    ]).length;
  for (const mode of ["drive", "bus", "motorcycle"])
    assert.equal(gap([label("10:00", "10:50", mode)]), 1, mode);
  for (const mode of ["rail", "tram", "boat"])
    assert.equal(gap([label("10:00", "10:50", mode)]), 0, mode);
  // A section decides over the label, and a direct line needs no roads.
  const rail = [label("10:00", "10:50", "rail")];
  assert.equal(gap(rail, [section("10:00", "10:50", "car")]), 1);
  assert.equal(gap(rail, [section("10:00", "10:50", "coach")]), 1);
  assert.equal(gap(rail, [section("10:00", "10:50", "car", "straight")]), 0);
  assert.equal(gap([], [section("10:00", "10:50", "ferry")]), 0);
  assert.equal(gap([], [section("10:00", "10:50", "airliner")]), 0);
  // Only recorded places are sent: half a gap is not offered.
  assert.equal(gap([], [section("10:20", "10:50", "ferry")]), 0);
});

test("A section gives its span another vehicle and leaves the rest alone", () => {
  const source = day(way(WEST, EAST, "10:00", "14:00", 48), {
      transport: [section("11:02", "12:58", "ferry")],
    }),
    before = structuredClone(source.trace),
    project = journey(source),
    [film] = prepareFilm(project).days;
  assert.deepEqual(project.days[0].trace, before, "the recording is untouched");
  const during = film.edges.map(
    (_, i) => (film.times[i] + film.times[i + 1]) / 2,
  );
  during.forEach((time, i) => {
    const ferry =
      time > Date.parse(iso("11:02")) && time < Date.parse(iso("12:58"));
    assert.equal(film.vehicles[i], ferry ? "ferry" : "bmw");
    assert.equal(film.modes[i], ferry ? "boat" : "drive");
    assert.equal(film.styles[i], ferry ? ROUTE_STYLE.boat : ROUTE_STYLE.solid);
  });
  assert.ok(new Set(film.vehicles).size === 2);
  // Cutting connections at the section's ends adds no distance.
  assert.ok(
    Math.abs(
      film.travelKm - haversineKm(source.trace[0], source.trace.at(-1)),
    ) < 0.5,
  );
});

test("Sections may last longer than the recording, or cross midnight", () => {
  const next = "2026-07-03",
    night = [
      day(way(WEST, [52, 6], "20:00", "23:30", 20), {
        transport: [
          { ...section("22:00", "23:00", "ferry"), end: iso("03:00", next) },
        ],
      }),
      {
        ...day(way([52, 6.5], EAST, "01:00", "06:00", 20, next)),
        date: next,
      },
    ],
    film = prepareFilm(journey(night)),
    at = (time) => {
      for (const { times, vehicles } of film.days)
        for (let i = 0; i < vehicles.length; i++)
          if (times[i] <= time && time < times[i + 1]) return vehicles[i];
      return null;
    };
  assert.equal(at(Date.parse(iso("21:00"))), "bmw");
  assert.equal(at(Date.parse(iso("23:45"))), "ferry");
  assert.equal(at(Date.parse(iso("02:30", next))), "ferry");
  assert.equal(at(Date.parse(iso("04:00", next))), "bmw");
  const beyond = prepareFilm(
    journey(
      day(way(WEST, EAST, "10:00", "12:00", 12), {
        transport: [
          { ...section("01:00", "02:00", "train"), end: iso("20:00", next) },
        ],
      }),
    ),
  );
  assert.deepEqual([...new Set(beyond.days[0].vehicles)], ["train"]);
  for (const state of frames(beyond, 10))
    assert.ok(Number.isFinite(state.zoom + state.center.lat + state.bearing));
});

test("Overlapping sections of a hand-written backup never fight", () => {
  const spans = transportSections([
    day([], {
      transport: [
        section("10:00", "14:00", "train"),
        section("11:00", "12:00", "ferry"),
      ],
    }),
  ]).map(({ vehicle, start, end }) => [
    vehicle,
    new Date(start).toISOString().slice(11, 16),
    new Date(end).toISOString().slice(11, 16),
  ]);
  assert.deepEqual(spans, [
    ["train", "10:00", "11:00"],
    ["ferry", "11:00", "12:00"],
    ["train", "12:00", "14:00"],
  ]);
});

test("Straight lines and arcs replace the recorded way, distances stay true", () => {
  const detour = [
      way(WEST, [53.5, 6.5], "10:00", "12:00", 12),
      way([53.5, 6.5], EAST, "12:00", "14:00", 12).slice(1),
    ],
    direct = haversineKm({ lat: 52, lng: 5 }, { lat: 52, lng: 8 }),
    film = (path, vehicle = "ferry") =>
      prepareFilm(
        journey(
          day(detour, {
            transport: [section("10:00", "14:00", vehicle, path)],
          }),
        ),
      ).days[0];
  assert.ok(film("recorded").travelKm > direct * 1.5);
  for (const path of ["straight", "arc"]) {
    const line = film(path);
    assert.ok(Math.abs(line.travelKm - direct) < 0.5, path);
    assert.deepEqual(line.coordinates[0], [5, 52]);
    assert.deepEqual(line.coordinates.at(-1), [8, 52]);
    const highest = Math.max(...line.coordinates.map(([, lat]) => lat));
    if (path === "straight") assert.ok(highest < 52.01);
    else assert.ok(highest > 52.1 && highest < 53.4);
  }
  // An aircraft flies the setting's path unless its section names another.
  assert.ok(film("auto", "airliner").flightKm > 0);
  assert.ok(Math.abs(film("auto", "airliner").travelKm - direct) < 0.5);
});

test("An arc is one calm curve, also across the antimeridian", () => {
  const plain = directPath({ lat: 0, lng: 0 }, { lat: 0, lng: 40 }, {}),
    arc = directPath({ lat: 50, lng: 0 }, { lat: 50, lng: 40 }, { curve: 40 }),
    wide = directPath(
      { lat: 50, lng: 0 },
      { lat: 50, lng: 40 },
      { curve: 100 },
    ),
    pacific = directPath(
      { lat: 35, lng: 140 },
      { lat: 49, lng: -123 },
      { curve: 40 },
    ),
    top = (line) => Math.max(...line.map(({ lat }) => lat));
  assert.ok(plain.every(({ lat }) => Math.abs(lat) < 1e-9));
  assert.ok(top(arc) > 52 && top(wide) > top(arc));
  // Bows towards the nearer pole.
  assert.ok(
    directPath(
      { lat: -30, lng: 0 },
      { lat: -30, lng: 40 },
      { curve: 40 },
    ).every(({ lat }) => lat <= -30 + 1e-9),
  );
  assert.equal(pacific.at(-1).lng, 237);
  for (const line of [arc, wide, pacific]) {
    const points = line.map((point) => mercatorProject(point)),
      turns = points.slice(2).map((c, i) => {
        const [a, b] = [points[i], points[i + 1]];
        return Math.sin(
          Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x),
        );
      });
    // The same gentle turn at every vertex: nothing wiggles.
    assert.ok(Math.max(...turns) - Math.min(...turns) < 1e-3);
    assert.ok(turns.every((turn) => Math.sign(turn) === Math.sign(turns[0])));
  }
});

test("Samples recorded in the air join into one direct arc", () => {
  const wobble = way(ATHENS, COPENHAGEN, "08:00", "11:20", 30).map((p, i) => ({
      ...p,
      lat: p.lat + (i % 30 ? Math.sin(i * 2) * 0.6 : 0),
    })),
    source = day(wobble, {
      activities: [label("08:00", "11:20", "flight")],
    }),
    build = (settings) => prepareFilm(journey(source, settings)).days[0],
    arc = build({}),
    straight = build({ flightPath: "straight" }),
    flat = build({ flightCurve: 0 }),
    recorded = build({ flightPath: "recorded" }),
    direct = haversineKm(wobble[0], wobble.at(-1));
  assert.equal(arc.flights.length, 1);
  assert.equal(new Set(arc.edges.map((edge) => edge.flight)).size, 1);
  assert.ok(Math.abs(arc.travelKm - direct) < 1);
  assert.ok(arc.edges.every((edge) => edge.style === ROUTE_STYLE.flight));
  assert.deepEqual(straight.coordinates, flat.coordinates);
  assert.notDeepEqual(arc.coordinates, straight.coordinates);
  assert.equal(recorded.coordinates.length, wobble.length);
  assert.ok(recorded.travelKm > direct);
});

test("A landing on the way divides two flights", () => {
  const middle = [47.46, 19.26],
    source = day(
      [
        way(ATHENS, middle, "08:00", "11:00", 4),
        way(middle, COPENHAGEN, "12:30", "13:50", 3),
      ],
      {
        stops: [stop("Budapest", middle, "11:00", 90)],
        activities: [
          label("08:00", "11:00", "flight"),
          label("12:30", "13:50", "flight"),
        ],
      },
    ),
    [film] = prepareFilm(journey(source)).days;
  assert.equal(film.flights.length, 2);
  assert.ok(
    film.coordinates.some(
      ([lng, lat]) =>
        Math.abs(lng - middle[1]) < 1e-9 && Math.abs(lat - middle[0]) < 1e-9,
    ),
  );
});

test("Without the recording's word the car travels, except where edited", () => {
  const source = day(
      [
        way(WEST, [52, 6], "10:00", "11:00", 10),
        way([52, 6], EAST, "11:00", "13:00", 10).slice(1),
      ],
      {
        activities: [
          label("10:00", "11:00", "rail"),
          label("11:00", "13:00", "boat"),
        ],
        transport: [section("11:00", "13:00", "sailboat")],
      },
    ),
    used = (settings) => [
      ...new Set(prepareFilm(journey(source, settings)).days[0].vehicles),
    ];
  assert.deepEqual(used({}), ["train", "sailboat"]);
  assert.deepEqual(used({ railVehicle: "highspeed" }), [
    "highspeed",
    "sailboat",
  ]);
  assert.deepEqual(used({ railVehicle: "car", vehicle: "van" }), [
    "van",
    "sailboat",
  ]);
  assert.deepEqual(used({ autoTransport: false, vehicle: "van" }), [
    "van",
    "sailboat",
  ]);
});

test("A vehicle appears for long enough to be seen, or not at all", () => {
  // Ten minutes of ferry in two weeks of driving.
  const source = day(
      [
        way(WEST, [52, 6.4], "06:00", "12:00", 60),
        way([52, 6.4], [52, 6.41], "12:00", "12:10", 5).slice(1),
        way([52, 6.41], EAST, "12:10", "20:00", 60).slice(1),
      ],
      { activities: [label("12:00", "12:10", "boat")] },
    ),
    plan = prepareFilm(journey(source, { duration: 8 }));
  assert.ok(
    plan.days[0].vehicles.includes("ferry"),
    "the line is still a ferry's",
  );
  const shown = frames(plan).map((state) => state.vehicle);
  assert.deepEqual([...new Set(shown)], ["bmw"]);
  for (const project of [farAway({ duration: 8 }), farAway({ duration: 15 })]) {
    let since = 0;
    const film = prepareFilm(project),
      list = frames(film, 60).map((state) => state.vehicle);
    list.forEach((vehicle, i) => {
      if (i && vehicle !== list[i - 1]) {
        assert.ok((i - since) / 60 >= 0.3, `${list[i - 1]} flickers`);
        since = i;
      }
    });
  }
});

test("A long flight does not eat the film and a hop does not flash by", () => {
  for (const [duration, least, most] of [
    [8, 1.4, 3.8],
    [15, 2, 6],
  ]) {
    const plan = prepareFilm(farAway({ duration })),
      list = frames(plan),
      seconds = (vehicle) =>
        list.filter(
          (state) => state.phase === "travel" && state.vehicle === vehicle,
        ).length / 30;
    assert.ok(
      seconds("airliner") > least && seconds("airliner") < most,
      `${duration} s: ${seconds("airliner")} s in the air`,
    );
    assert.ok(
      seconds("bmw") > duration * 0.15,
      `${duration} s: ${seconds("bmw")} s on the road`,
    );
  }
  const [hop] = flightSeconds([120], 900, 8, 0.3),
    [long] = flightSeconds([9000], 900, 8, 0.3);
  assert.ok(hop > 0.5 && long < 0.8 * 8, `${hop} ${long}`);
  // Two hops share what one long flight gets.
  const shared = flightSeconds([800, 800, 800, 800, 800, 800], 50, 8, 0.3);
  assert.ok(shared.reduce((a, b) => a + b) <= 0.85 * 8 + 1e-9);
});

test("The camera shows a whole flight and moves calmly", () => {
  for (const size of [
    [1080, 1920],
    [1920, 1080],
    [1080, 1080],
  ])
    for (const duration of [8, 15]) {
      const aspect =
          size[0] > size[1]
            ? "landscape"
            : size[0] < size[1]
              ? "portrait"
              : "square",
        plan = prepareFilm(farAway({ duration, aspect })),
        list = frames(plan, 60, size).filter(({ phase }) => phase === "travel"),
        // Around the middle of the way: at its ends the camera already comes
        // from, or closes in on, the stops beside the flight.
        cruise = list.filter(
          ({ flight, flightProgress: way }) =>
            flight && way > 0.25 && way < 0.65,
        );
      assert.ok(cruise.length > 30, `${aspect} ${duration}`);
      for (const state of cruise) {
        for (const [lat, lng] of [ATHENS, COPENHAGEN]) {
          const { x, y } = onScreen(state, { lat, lng }, size);
          assert.ok(
            x > 0.03 * size[0] && x < 0.97 * size[0],
            `${aspect} ${duration} s x ${x}`,
          );
          assert.ok(y > 0.05 * size[1] && y < 0.95 * size[1]);
        }
      }
      const zooms = cruise.map(({ zoom }) => zoom);
      assert.ok(Math.max(...zooms) - Math.min(...zooms) < 0.7, "no pumping");
      // No jolt from take-off to landing, and the vehicle never leaves the frame.
      for (let i = 1; i < list.length; i++)
        if (Math.abs(list[i].time - list[i - 1].time - 1 / 60) < 1e-6) {
          if (list[i].flight && list[i - 1].flight)
            assert.ok(Math.abs(list[i].zoom - list[i - 1].zoom) < 0.13);
          const { x, y } = onScreen(list[i], list[i].position, size);
          assert.ok(x > 0 && x < size[0] && y > 0 && y < size[1]);
        }
    }
});

test("The zoom never jumps between two frames, wherever a film pauses", () => {
  const near = [37.97, 23.88],
    evening = [57.33, 14.55],
    // A ride to the airport first, and a first stop of the next day only a few
    // hundred metres from where it begins.
    days = [
      day(
        [
          way(near, ATHENS, "06:20", "06:50", 12),
          way(ATHENS, COPENHAGEN, "08:00", "11:20", 1),
          way(COPENHAGEN, evening, "12:30", "16:00", 40),
        ],
        {
          stops: [
            stop("Hotel", near, "05:00", 80),
            stop("Copenhagen", COPENHAGEN, "11:20", 70),
            stop("Småland", evening, "16:00", 300),
          ],
          activities: [label("08:00", "11:20", "flight")],
        },
      ),
      day(
        [
          way(evening, [57.3305, 14.5508], "08:00", "08:05", 2, "2026-07-03"),
          way(
            [57.3305, 14.5508],
            [59.27, 15.2],
            "09:00",
            "13:00",
            40,
            "2026-07-03",
          ),
        ],
        {
          date: "2026-07-03",
          stops: [
            stop("Bakery", [57.3305, 14.5508], "08:05", 55, "2026-07-03"),
            stop("Örebro", [59.27, 15.2], "13:00", 300, "2026-07-03"),
          ],
        },
      ),
    ];
  for (const opening of ["direct", "closeup"])
    for (const duration of [6, 8, 10, 15, 30]) {
      const zooms = frames(
        prepareFilm(journey(days, { opening, duration })),
        120,
      ).map(({ zoom }) => zoom);
      for (let i = 1; i < zooms.length - 1; i++) {
        const jolt = Math.abs(zooms[i + 1] - 2 * zooms[i] + zooms[i - 1]);
        assert.ok(
          jolt < 0.15,
          `${opening}, ${duration} s: ${jolt.toFixed(2)} at ${(i / 120).toFixed(2)}`,
        );
      }
    }
});

test("A short film with many places drives through instead of pumping", () => {
  const places = Array.from({ length: 7 }, (_, i) => [48 + i * 0.9, 9 + i]),
    tour = places.slice(1).map((place, i) => {
      const date = `2026-07-0${i + 2}`;
      return day([way(places[i], place, "09:00", "12:00", 20, date)], {
        date,
        stops: [
          stop(`Stop ${i + 1}`, place, "12:00", 600, date),
          // The next morning begins at the same place.
          ...(i ? [stop(`Stop ${i}`, places[i], "06:00", 180, date)] : []),
        ],
      });
    }),
    turns = (duration) => {
      const zooms = frames(prepareFilm(journey(tour, { duration }))).map(
        ({ zoom }) => zoom,
      );
      let count = 0,
        from = zooms[0],
        way = 1;
      for (const zoom of zooms)
        if ((zoom - from) * way > 0) from = zoom;
        else if (Math.abs(zoom - from) > 0.8) {
          count++;
          way = -way;
          from = zoom;
        }
      return count;
    };
  // Closing in and widening once for the opening and the ending is all.
  assert.ok(turns(8) <= 2, `${turns(8)} turns`);
  // With time for each place the camera visits them one by one.
  assert.ok(turns(30) >= 8, `${turns(30)} turns`);
});

test("The aircraft follows its arc, lifts off and lands", () => {
  const plan = prepareFilm(farAway({ duration: 15 })),
    air = frames(plan, 60).filter(
      ({ flight, phase }) => flight && phase === "travel",
    ),
    lifts = air.map(({ lift }) => lift),
    top = lifts.indexOf(Math.max(...lifts));
  assert.ok(lifts[0] < 0.1 && lifts.at(-1) < 0.1);
  assert.equal(Math.max(...lifts), 1);
  for (let i = 1; i < lifts.length; i++)
    assert.ok(
      i <= top || lifts[i] <= lifts[i - 1] + 1e-9,
      "goes up once and comes down once",
    );
  for (let i = 2; i < air.length - 2; i++) {
    const a = mercatorProject(air[i - 1].position),
      b = mercatorProject(air[i + 1].position);
    if (Math.hypot(b.x - a.x, b.y - a.y) * 2 ** air[i].zoom < 6) continue;
    if (air[i].vehicle !== air[i - 2].vehicle) continue;
    const off = Math.atan2(b.y - a.y, b.x - a.x) - air[i].bearing;
    assert.ok(Math.abs(Math.sin(off)) < 0.12, `off course by ${off}`);
  }
  assert.ok(
    frames(prepareFilm(farAway({ flightLift: false }))).every(
      ({ lift }) => lift === 0,
    ),
  );
});

test("A flight over the Pacific takes the short way", () => {
  const tokyo = [35.55, 139.78],
    vancouver = [49.19, -123.18],
    plan = prepareFilm(
      journey(
        day(
          [
            way(tokyo, vancouver, "08:00", "17:00", 1),
            way(vancouver, [49.28, -122.9], "18:00", "18:40", 8),
          ],
          { activities: [label("08:00", "17:00", "flight")] },
        ),
      ),
    );
  let previous = null;
  for (const state of frames(plan, 60)) {
    const { x, y } = onScreen(state, state.position);
    assert.ok(x > 0 && x < 1080 && y > 0 && y < 1920);
    if (previous && state.phase === "travel" && previous.phase === "travel") {
      const moved = onScreen(state, previous.position);
      assert.ok(Math.hypot(moved.x - x, moved.y - y) < 200, "no jump");
    }
    previous = state;
  }
  assert.ok(plan.days[0].coordinates.every(([lng]) => lng > 130 && lng < 240));
});

test("One vehicle gives way to the next without a flash or an empty map", () => {
  const film = (vehicleChange) => {
    const plan = prepareFilm(farAway({ duration: 15, vehicleChange })),
      change = plan.motion.vehicles.find(({ id }) => id === "bmw").time;
    return Array.from({ length: 61 }, (_, i) => {
      const time = change + ((i - 30) / 60) * 2 * VEHICLE_CHANGE_SECONDS,
        state = frameState(plan, time);
      return vehicleParts(plan, state, 1080, 1920, VEHICLE_CHANGE_SECONDS);
    });
  };
  for (const mode of ["swap", "fade", "cut"]) {
    const list = film(mode);
    assert.deepEqual(
      list[0].map(({ id }) => id),
      ["airliner"],
    );
    assert.deepEqual(
      list.at(-1).map(({ id }) => id),
      ["bmw"],
    );
    assert.ok(list[0][0].scale === 1 && list.at(-1)[0].opacity === 1);
    for (const [i, parts] of list.entries()) {
      const visible = Math.max(...parts.map(({ opacity }) => opacity));
      assert.ok(visible > 0.4, `${mode}: empty in frame ${i}`);
      if (i && mode !== "cut")
        for (const part of parts) {
          const before = list[i - 1].find(({ id }) => id === part.id);
          assert.ok(
            Math.abs(part.opacity - (before?.opacity ?? 0)) < 0.35,
            `${mode}: jumps in frame ${i}`,
          );
        }
    }
    assert.equal(
      list.some((parts) => parts.length === 2),
      mode !== "cut",
    );
  }
  assert.deepEqual(film("swap"), film("swap"));
});

test("The size of the vehicle scales what is drawn and what labels avoid", () => {
  const at = (vehicleSize) => {
      const plan = prepareFilm(farAway({ duration: 15, vehicleSize })),
        state = frameState(plan, 10);
      assert.equal(state.vehicle, "bmw");
      return [
        vehicleParts(plan, state, 1080, 1920, VEHICLE_CHANGE_SECONDS)[0].scale,
        vehicleLength(state, 1080, 1920),
      ];
    },
    [scale, room] = at(100),
    [smallScale, smallRoom] = at(60),
    [largeScale, largeRoom] = at(180);
  assert.deepEqual([smallScale, scale, largeScale], [0.6, 1, 1.8]);
  assert.ok(smallRoom < room && largeRoom > room * 1.5);
  // A train needs more room than a car at the same zoom.
  const zoom = { zoom: 11, vehicleScale: 1 };
  assert.ok(
    vehicleLength({ ...zoom, vehicle: "train" }, 1080, 1920) >
      1.5 * vehicleLength({ ...zoom, vehicle: "bmw" }, 1080, 1920),
  );
});

test("Legs run between story stops and changes of vehicle", () => {
  const project = journey(
      day(
        [
          way(ATHENS, COPENHAGEN, "08:00", "11:20", 6),
          way(COPENHAGEN, [55.85, 13.3], "12:30", "13:10", 8),
          way([55.85, 13.3], [57.2, 14.4], "13:10", "14:40", 16).slice(1),
          way([57.2, 14.4], [57.21, 14.42], "15:00", "15:25", 8),
        ],
        {
          stops: [
            stop("Athens", ATHENS, "06:00", 120),
            stop("Copenhagen", COPENHAGEN, "11:20", 70),
            stop("Kiosk", [55.85, 13.3], "13:10", 1),
            stop("Jönköping", [57.21, 14.42], "15:25", 300),
          ],
          activities: [
            label("08:00", "11:20", "flight"),
            label("12:30", "14:40", "rail"),
            label("15:00", "15:25", "walk"),
          ],
        },
      ),
    ),
    [source] = project.days,
    legs = dayLegs(project, source);
  assert.deepEqual(
    legs.map((leg) => [
      leg.from,
      leg.to,
      leg.mode,
      leg.automatic,
      leg.start.slice(11, 16),
      leg.end.slice(11, 16),
    ]),
    [
      ["Athens", "Copenhagen", "flight", "airliner", "08:00", "11:20"],
      ["Copenhagen", null, "rail", "train", "12:30", "14:40"],
      [null, "Jönköping", "walk", "walker", "15:00", "15:25"],
    ],
  );
  assert.ok(legs.every((leg) => leg.vehicle === "auto" && leg.path === "auto"));
  assert.ok(Math.abs(legs[1].km - 226) < 15, `${legs[1].km} km`);
  // A stop in the story divides the leg.
  source.stops[2].include = true;
  assert.deepEqual(
    dayLegs(project, source).map((leg) => leg.to),
    ["Copenhagen", "Kiosk", null, "Jönköping"],
  );
});

test("Editing a leg writes sections, and automatic removes them", () => {
  const project = journey(
      day(way(WEST, EAST, "10:00", "14:00", 48), {
        activities: [label("10:00", "14:00", "rail")],
      }),
    ),
    [source] = project.days,
    trace = structuredClone(source.trace),
    legs = () => dayLegs(project, source),
    chosen = () => legs().map(({ vehicle, path }) => `${vehicle} ${path}`);
  assert.deepEqual(chosen(), ["auto auto"]);
  setLeg(project, legs()[0], { vehicle: "tram" });
  assert.deepEqual(chosen(), ["tram auto"]);
  // Another line does not mean another vehicle.
  setLeg(project, legs()[0], { vehicle: "auto" });
  assert.equal(source.transport, undefined);
  setLeg(project, legs()[0], { path: "straight" });
  assert.deepEqual(chosen(), ["auto straight"]);
  assert.equal(source.transport[0].vehicle, "train");
  // Split: the time before keeps what it has.
  changeVehicleAt(project, legs()[0], iso("11:30"), "ferry");
  assert.deepEqual(chosen(), ["auto straight", "ferry auto"]);
  changeVehicleAt(project, legs()[1], iso("13:00"), "car");
  assert.deepEqual(chosen(), ["auto straight", "ferry auto", "car auto"]);
  validateProject(project);
  // Times outside the leg change nothing.
  changeVehicleAt(project, legs()[0], iso("16:00"), "bicycle");
  assert.equal(legs().length, 3);
  setLeg(project, legs()[1], { vehicle: "auto" });
  assert.deepEqual(chosen(), ["auto straight", "auto auto", "car auto"]);
  resetTransport(project, source);
  assert.deepEqual(chosen(), ["auto auto"]);
  assert.equal(source.transport, undefined);
  assert.deepEqual(source.trace, trace);
});

test("A leg across midnight is one leg on both days", () => {
  const next = "2026-07-03",
    project = journey([
      day(way(WEST, [52, 6], "20:00", "22:00", 12), {
        stops: [stop("Quay", [52, 6], "22:00", 30)],
      }),
      {
        ...day(way([52, 7], EAST, "07:00", "09:00", 12, next)),
        date: next,
        stops: [stop("Harbour", [52, 7], "07:00", 30, next)],
      },
    ]),
    [first, second] = project.days,
    [, night] = dayLegs(project, first);
  assert.equal(night.to, "Harbour");
  assert.equal(night.end.slice(0, 10), next);
  assert.deepEqual(dayLegs(project, second)[0], night);
  setLeg(project, night, { vehicle: "ferry" });
  assert.equal(first.transport.length, 1);
  assert.equal(second.transport, undefined);
  // Splitting after midnight stores the second half with its own date.
  const at = timeWithin(night, "03:00");
  assert.equal(at.slice(0, 16), `${next}T03:00`);
  assert.equal(timeWithin(night, "12:00"), null);
  changeVehicleAt(project, dayLegs(project, second)[0], at, "train");
  assert.equal(second.transport[0].vehicle, "train");
  validateProject(project);
  resetTransport(project, second);
  assert.equal(second.transport, undefined);
});

test("A choice keeps the clock of the place it was made for", () => {
  const local = (time) => time.replace("Z", "").concat("+02:00"),
    trace = way(WEST, EAST, "10:00", "14:00", 8).map((point) => ({
      ...point,
      time: local(point.time),
    })),
    project = journey(day(trace));
  chooseTransport(project, trace[0].time, trace.at(-1).time, {
    vehicle: "train",
    path: "auto",
  });
  chooseTransport(project, trace[2].time, trace[4].time, null);
  assert.deepEqual(
    project.days[0].transport.map(({ start, end }) => [
      start.slice(11, 16) + start.slice(-6),
      end.slice(11, 16) + end.slice(-6),
    ]),
    [
      ["10:00+02:00", "11:00+02:00"],
      ["12:00+02:00", "14:00+02:00"],
    ],
  );
  validateProject(project);
});

test("The preview finds the moment of a leg", () => {
  const project = farAway({ duration: 15 }),
    plan = prepareFilm(project),
    [flight, drive] = dayLegs(project, project.days[0]),
    middle = ({ start, end }) =>
      frameState(
        plan,
        momentInFilm(
          plan,
          new Date((Date.parse(start) + Date.parse(end)) / 2).toISOString(),
        ),
      ).vehicle;
  assert.equal(middle(flight), "airliner");
  assert.equal(middle(drive), "bmw");
});

test("The camera stays calm on days full of short hops and long ways", () => {
  // Five days, each with several places a few minutes apart, a long way, and
  // an evening that the next morning leaves again at once.
  const bases = [
      [43.26, -2.93],
      [39.47, -0.38],
      [41.65, -0.89],
      [44.84, -0.58],
      [47.22, -1.55],
      [43.6, 1.44],
    ],
    near = ([lat, lng], n) => [lat + 0.02 * n, lng + 0.03 * n],
    days = bases.slice(1).map((goal, i) => {
      const from = bases[i],
        date = `2026-07-0${i + 2}`,
        town = [from, near(from, 1), near(from, 3), near(from, 4)];
      return day(
        [
          way(town[0], town[1], "08:00", "08:10", 3, date),
          way(town[1], town[2], "09:00", "09:15", 4, date),
          way(town[2], town[3], "10:00", "10:08", 3, date),
          way(town[3], goal, "11:00", "15:30", 40, date),
        ],
        {
          date,
          stops: [
            stop("Bakery", town[1], "08:10", 50, date),
            stop("Museum", town[2], "09:15", 45, date),
            stop("Garden", town[3], "10:08", 52, date),
            stop(`Evening ${i + 1}`, goal, "15:30", 400, date),
          ],
        },
      );
    });
  for (const opening of ["direct", "closeup"])
    for (const duration of [8, 15, 30, 60]) {
      const plan = prepareFilm(journey(days, { opening, duration })),
        states = frames(plan, 30),
        zooms = states.map(({ zoom }) => zoom);
      for (let i = 1; i < zooms.length - 1; i++) {
        const jolt = Math.abs(zooms[i + 1] - 2 * zooms[i] + zooms[i - 1]);
        assert.ok(
          jolt < 0.45,
          `${opening}, ${duration} s: ${jolt.toFixed(2)} at ${(i / 30).toFixed(2)}`,
        );
      }
    }
});
