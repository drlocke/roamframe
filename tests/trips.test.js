import test from "node:test";
import assert from "node:assert/strict";
import { parseTimeline } from "../public/model.js";
import { shiftDate } from "../public/day-calendar.js";
import {
  describeTripSize,
  detectTrips,
  nameTrips,
  suggestedTrip,
} from "../public/trips.js";
import { placeIndex } from "../public/place-names.js";

// Invented lives between public places; nobody's recorded history.
const TOWN = {
  nantes: [47.218, -1.554],
  office: [47.205, -1.62],
  rennes: [48.112, -1.68],
  brest: [48.39, -4.486],
  jaca: [42.569, -0.55],
  zaragoza: [41.656, -0.877],
  teruel: [40.345, -1.107],
  valencia: [39.47, -0.376],
  inverness: [57.479, -4.224],
  skye: [57.412, -6.196],
  ullapool: [57.899, -5.16],
};
const at = (place) => {
  const [lat, lng] = Array.isArray(place) ? place : TOWN[place];
  return `geo:${lat},${lng}`;
};
const time = (date, clock) => `${date}T${clock}:00+02:00`;
const visit = (place, from, to) => ({
  startTime: from,
  endTime: to,
  visit: { topCandidate: { placeLocation: at(place) } },
});
const move = (from, to, start, end) => ({
  startTime: start,
  endTime: end,
  activity: {
    start: at(from),
    end: at(to),
    topCandidate: { type: "in passenger vehicle" },
  },
});
/** A life as a list of nights: `[place, nights]`. Every day goes from the last
 * night's place to the next one, or to work and back when nothing changes.
 * `null` leaves days without records. */
function life(start, stays, { work = {} } = {}) {
  const nights = stays.flatMap(([place, count]) => Array(count).fill(place)),
    segments = [];
  nights.forEach((place, i) => {
    const date = shiftDate(start, i),
      next = shiftDate(date, 1),
      before = i ? nights[i - 1] : place;
    if (!place) return;
    const from = before ?? place;
    if (from !== place)
      segments.push(
        move(from, place, time(date, "09:00"), time(date, "17:00")),
      );
    else {
      const office = work[place] ?? place;
      segments.push(
        move(place, office, time(date, "08:00"), time(date, "08:30")),
        visit(office, time(date, "08:30"), time(date, "17:00")),
        move(office, place, time(date, "17:00"), time(date, "17:30")),
      );
    }
    segments.push(visit(place, time(date, "18:00"), time(next, "07:30")));
  });
  return parseTimeline({ semanticSegments: segments }).days;
}
const spans = (trips) => trips.map(({ start, end }) => `${start} ${end}`);
const work = { nantes: "office" };

test("A trip runs from the day of leaving to the day of the return", () => {
  const days = life(
    "2026-03-01",
    [
      ["nantes", 60],
      ["jaca", 2],
      ["zaragoza", 4],
      ["valencia", 2],
      ["nantes", 30],
      ["inverness", 1],
      ["ullapool", 1],
      ["skye", 1],
      ["nantes", 20],
    ],
    { work },
  );
  const trips = detectTrips(days);
  assert.deepEqual(spans(trips), [
    "2026-06-07 2026-06-10",
    "2026-04-30 2026-05-08",
  ]);
  const [scotland, spain] = trips;
  assert.equal(spain.days, 9);
  assert.equal(spain.nights, 8);
  // Out through the Pyrenees to Valencia and home again.
  assert.ok(spain.distanceKm > 1600 && spain.distanceKm < 2000);
  assert.ok(spain.farthestKm > 850 && spain.farthestKm < 900);
  assert.ok(spain.stops >= 8);
  // Named after the longest stay, or the farthest night of a tour.
  const index = placeIndex(
    ["zaragoza", "ullapool", "skye", "nantes"].map((name) => ({
      name,
      lat: TOWN[name][0],
      lng: TOWN[name][1],
      importance: 5,
    })),
  );
  assert.deepEqual(
    nameTrips([spain, scotland], index).map((t) => t.name),
    ["zaragoza", "ullapool"],
  );
  assert.equal(
    describeTripSize({ days: 14, distanceKm: 2300.4 }),
    "14 days · 2,300 km",
  );
  assert.equal(
    describeTripSize({ days: 1, distanceKm: 160.934 }, "mi"),
    "1 day · 100 mi",
  );
  // Nothing returned points at the place somebody usually sleeps.
  for (const trip of trips)
    assert.ok(Math.abs(trip.place.lat - TOWN.nantes[0]) > 1);
});

test("Days without records do not split a trip or invent its end", () => {
  const days = life("2026-03-01", [
    ["nantes", 60],
    ["jaca", 2],
    [null, 4],
    ["valencia", 3],
    ["nantes", 20],
    ["zaragoza", 3],
    [null, 25],
    ["nantes", 10],
  ]);
  assert.deepEqual(spans(detectTrips(days)), [
    // The records resume at the usual place: the last known day is the end.
    "2026-05-29 2026-06-01",
    "2026-04-30 2026-05-09",
  ]);
});

test("Moving house is not a trip, and trips are found on both sides of it", () => {
  const days = life("2025-01-01", [
    ["nantes", 150],
    ["jaca", 6],
    ["nantes", 20],
    ["zaragoza", 60],
    ["skye", 21],
    ["zaragoza", 200],
  ]);
  assert.deepEqual(spans(detectTrips(days)), [
    "2025-08-25 2025-09-15",
    "2025-05-31 2025-06-06",
  ]);
});

test("A second regular place is everyday life, a rare visit is a trip", () => {
  const week = [
    ["nantes", 5],
    ["rennes", 2],
  ];
  const days = life(
    "2025-01-06",
    [
      ...Array(20).fill(week).flat(),
      ["rennes", 3],
      ["jaca", 5],
      ["rennes", 1],
      ...Array(15).fill(week).flat(),
      ["nantes", 3],
      ["brest", 2],
      ["nantes", 20],
    ],
    { work },
  );
  // The journey starts at the second place and ends there: only the days on
  // the road count.
  assert.deepEqual(spans(detectTrips(days)), [
    "2025-09-20 2025-09-22",
    "2025-05-29 2025-06-03",
  ]);
});

test("Weeks in one holiday home stay a trip, also at the end of the file", () => {
  const days = life("2025-10-01", [
    ["nantes", 120],
    ["valencia", 35],
    ["nantes", 60],
    ["inverness", 12],
  ]);
  const trips = detectTrips(days);
  assert.deepEqual(spans(trips), [
    "2026-05-04 2026-05-16",
    "2026-01-29 2026-03-05",
  ]);
  assert.equal(suggestedTrip(trips, days), trips[0]);
  assert.equal(
    suggestedTrip(trips, life("2025-10-01", [["nantes", 260]])),
    null,
  );
});

test("Day trips are offered only when they are unusual", () => {
  const out = (date, place, from = "nantes") => [
    move(from, place, time(date, "08:00"), time(date, "11:00")),
    visit(place, time(date, "11:00"), time(date, "17:00")),
    move(place, from, time(date, "17:00"), time(date, "20:00")),
  ];
  const record = (dates) => {
    const segments = [];
    for (let i = 0; i < 200; i++) {
      const date = shiftDate("2026-01-01", i);
      if (dates(i)) segments.push(...out(date, dates(i)));
      segments.push(
        visit("nantes", time(date, "21:00"), time(shiftDate(date, 1), "07:00")),
      );
    }
    return parseTimeline({ semanticSegments: segments }).days;
  };
  const once = detectTrips(record((i) => (i === 100 ? "brest" : null)));
  assert.deepEqual(spans(once), ["2026-04-11 2026-04-11"]);
  assert.deepEqual([once[0].days, once[0].nights], [1, 0]);
  assert.ok(once[0].farthestKm > 200);
  // Every other Tuesday at a branch office is not.
  assert.deepEqual(
    detectTrips(record((i) => (i % 14 === 5 ? "brest" : null))),
    [],
  );
  // A place in the neighbourhood is no day trip at all.
  assert.deepEqual(
    detectTrips(record((i) => (i === 100 ? "rennes" : null))),
    [],
  );
});

test("Coming home after midnight and leaving before dawn add no days", () => {
  const segments = [];
  for (let i = 0; i < 90; i++) {
    const date = shiftDate("2026-01-01", i),
      next = shiftDate(date, 1);
    if (i === 40)
      segments.push(
        visit("nantes", time(date, "18:00"), time(next, "03:00")),
        move("nantes", "jaca", time(next, "03:00"), time(next, "12:00")),
        visit("jaca", time(next, "12:00"), time("2026-02-12", "14:00")),
        move(
          "jaca",
          "nantes",
          time("2026-02-12", "14:00"),
          time("2026-02-13", "01:00"),
        ),
        visit(
          "nantes",
          time("2026-02-13", "01:00"),
          time("2026-02-13", "09:00"),
        ),
      );
    else if (i < 40 || i > 42)
      segments.push(visit("nantes", time(date, "18:00"), time(next, "07:00")));
  }
  const { days } = parseTimeline({ semanticSegments: segments });
  assert.deepEqual(spans(detectTrips(days)), ["2026-02-11 2026-02-12"]);
});

test("Short and unclear histories give the whole trip or nothing", () => {
  const tour = [
    ["jaca", 2],
    ["zaragoza", 1],
    ["teruel", 2],
    ["valencia", 3],
  ];
  const whole = life("2026-06-08", tour);
  assert.deepEqual(spans(detectTrips(whole)), ["2026-06-08 2026-06-16"]);
  // It is the whole file, so there is nothing to suggest.
  assert.equal(suggestedTrip(detectTrips(whole), whole), null);
  // Two trips already chosen for a journey, without the days between them.
  assert.deepEqual(
    spans(
      detectTrips(
        life("2026-06-08", [
          ...tour,
          [null, 60],
          ["inverness", 2],
          ["skye", 2],
        ]),
      ),
    ),
    ["2026-08-15 2026-08-19", "2026-06-08 2026-06-16"],
  );
  assert.deepEqual(detectTrips([]), []);
  assert.deepEqual(detectTrips(life("2026-06-08", [["jaca", 1]])), []);
  // A quiet fortnight at one place is no trip.
  assert.deepEqual(
    detectTrips(life("2026-06-08", [["nantes", 14]], { work })),
    [],
  );
});

test("Trips are found without visits, from where the evenings ended", () => {
  const days = life("2026-03-01", [
    ["nantes", 60],
    ["jaca", 3],
    ["nantes", 20],
  ]).map((day) => ({ ...day, stops: [] }));
  assert.deepEqual(spans(detectTrips(days)), ["2026-04-30 2026-05-03"]);
});

test("One stale position is neither a day trip nor a longer way", () => {
  const days = life("2026-03-01", [["nantes", 60]], { work }),
    day = days[30];
  day.trace.splice(3, 0, {
    lat: TOWN.valencia[0],
    lng: TOWN.valencia[1],
    time: day.trace[2].time,
  });
  assert.deepEqual(detectTrips(days), []);
});

test("Ten years with many samples are searched in a moment", () => {
  const stays = [];
  for (let i = 0; i < 40; i++)
    stays.push(
      ["nantes", 36],
      [[42.5 + i / 50, -0.5], 1 + (i % 3)],
      [[39.4 + i / 50, -0.4], 1 + (i % 5)],
    );
  const days = life("2020-01-01", stays, { work });
  assert.ok(days.length > 1600);
  let points = 0;
  for (const day of days) {
    // Between two samples of a day, as densely as an export has them.
    day.trace = day.trace.flatMap((p, i, all) => {
      const next = all[i + 1];
      if (!next) return [p];
      const start = Date.parse(p.time),
        step = (Date.parse(next.time) - start) / 24;
      return Array.from({ length: 24 }, (_, k) => ({
        lat: p.lat + ((next.lat - p.lat) * k) / 24,
        lng: p.lng + ((next.lng - p.lng) * k) / 24,
        time: new Date(start + k * step + 7200000)
          .toISOString()
          .replace("Z", "+02:00"),
      })).filter(({ time }) => time.startsWith(day.date));
    });
    points += day.trace.length;
  }
  assert.ok(points > 200000, `${points} points`);
  const started = performance.now(),
    trips = detectTrips(days),
    took = performance.now() - started;
  assert.equal(trips.length, 40);
  assert.ok(took < 1500, `took ${Math.round(took)} ms`);
});
