/** Journey analysis shared by the film plan, the road-gap filler and the
 * editor's list of legs.
 *
 * Works on the recorded samples of the included days as one continuous
 * sequence. It never changes the source arrays. It removes isolated samples
 * that contradict their neighbours, labels each connection with a travel mode,
 * and finds real recording gaps.
 *
 * How a connection's mode is decided, first match wins:
 * 1. A transport section of the editor (`day.transport`) covers it: its vehicle.
 * 2. An activity label of the export covers it and is plausible: its mode.
 *    Implausible are a pace the mode cannot reach (a "walk" at 90 km/h, a
 *    "tram" at 160 km/h, see MODE_PACE), a "flight" that ends where it began
 *    or creeps along, and a blip of under BLIP_MINUTES inside other travel.
 * 3. It is far and fast like nothing on the ground, or so far without a single
 *    sample that nobody drove it in that time: a flight.
 * 4. Anything else is the journey's own car. Doubt always means the car.
 */
import { ROAD_MODES, VEHICLES } from "./transport.js";

const EARTH_KM = 6371.0088;
const rad = (degrees) => (degrees * Math.PI) / 180;

/** A detour to one sample and straight back, reached or left at this speed,
 * contradicts the recording around it. Google activity endpoints occasionally
 * carry such a stale location at the same minute as a visit elsewhere. */
export const SPIKE_KMH = 200;
/** Unlabelled connections this long and this fast are flights. */
export const FLIGHT_MIN_KM = 100;
export const FLIGHT_MIN_KMH = 250;
/** So is one connection this long without a sample on the way when even the
 * average, with all waiting and every night, stays above this pace. */
const SILENT_FLIGHT = Object.freeze({ minKm: 1000, minKmh: 60 });
const silentFlight = (km, speed) =>
  km >= SILENT_FLIGHT.minKm && speed >= SILENT_FLIGHT.minKmh;
/** A labelled flight covers at least this distance between its ends, at least
 * this fast unless it is so far that waiting must be part of the label. */
const LABELLED_FLIGHT = Object.freeze({ minKm: 30, minKmh: 70, anyKm: 300 });
/** The fastest believable pace of each labelled mode in km/h: on average over
 * the labelled stretch, and between two samples over a kilometre apart. */
const MODE_PACE = Object.freeze({
  walk: [16, 30],
  cycle: [45, 75],
  tram: [90, 120],
  boat: [100, 130],
  bus: [130, 170],
  motorcycle: [200, 270],
  rail: [380, 450],
});
/** Other travel for less than this inside one and the same way of travelling
 * is a slip of the activity recognition. */
const BLIP_MINUTES = 3;
/** A visit of this many minutes on the way ends a flight: it was a landing. */
const LANDING_MINUTES = 15;
/** A road connection is a recording gap when samples are missing over a
 * distance a straight chord would visibly misdraw. Normal motorway sampling
 * (every five or six minutes, about 12 km) is not a gap. */
export const ROAD_GAP = Object.freeze({
  minKm: 8,
  minMinutes: 7,
  anyKm: 20,
  maxKmh: 250,
});

export function haversineKm(a, b) {
  const lat1 = rad(a.lat),
    lat2 = rad(b.lat),
    q =
      Math.sin((lat2 - lat1) / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return EARTH_KM * 2 * Math.atan2(Math.sqrt(q), Math.sqrt(Math.max(0, 1 - q)));
}

const hoursBetween = (a, b) =>
  (Date.parse(b.time) - Date.parse(a.time)) / 3600000;

/** Speed in km/h. Samples can share a minute; at least 30 s is assumed so one
 * rounding step cannot turn a short hop into an impossible speed. */
function speedKmh(a, b, km = haversineKm(a, b)) {
  return km / Math.max(Math.abs(hoursBetween(a, b)), 1 / 120);
}

/** Sorted, non-overlapping view of all activity intervals. */
export function activityIndex(days) {
  const intervals = days
    .flatMap((day) => day.activities ?? [])
    .map((a) => ({
      start: Date.parse(a.start),
      end: Date.parse(a.end),
      mode: a.mode,
    }))
    .filter((a) => Number.isFinite(a.start) && a.end >= a.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const starts = intervals.map((a) => a.start);
  return {
    size: intervals.length,
    /** Mode of the shortest labelled interval containing `ms`, or null. */
    modeAt(ms) {
      let low = 0,
        high = starts.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (starts[middle] <= ms) low = middle + 1;
        else high = middle;
      }
      let best = null;
      // Intervals rarely overlap; a short look-back covers the overlapping ones.
      for (let i = low - 1; i >= 0 && i >= low - 8; i--) {
        const a = intervals[i];
        if (a.end >= ms && (!best || a.end - a.start < best.end - best.start))
          best = a;
      }
      return best?.mode ?? null;
    },
    /** The mode labelled for the largest part of `from`–`to`, or null when
     * labels cover too little of it to speak for the whole connection. A
     * flight's connection usually includes the wait before and after it. */
    modeBetween(from, to) {
      if (!(to > from)) return this.modeAt(from);
      let low = 0,
        high = starts.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (starts[middle] < to) low = middle + 1;
        else high = middle;
      }
      const covered = new Map();
      for (let i = low - 1; i >= 0 && i >= low - 64; i--) {
        const overlap =
          Math.min(to, intervals[i].end) - Math.max(from, intervals[i].start);
        if (overlap > 0)
          covered.set(
            intervals[i].mode,
            (covered.get(intervals[i].mode) ?? 0) + overlap,
          );
      }
      let best = null;
      for (const [mode, overlap] of covered)
        if (!best || overlap > covered.get(best)) best = mode;
      const needed = best === "flight" ? 0.25 : 0.5;
      return best && covered.get(best) >= needed * (to - from) ? best : null;
    },
  };
}

/** Return the samples without isolated contradictory ones: a sample p whose
 * neighbours lie close together while p is far from both, and which is reached
 * or left at an impossible surface speed. Road-filled points and samples inside
 * a labelled flight are never removed. The result keeps order and objects. */
export function withoutSpikes(points, activities = null) {
  const kept = [];
  for (let i = 0; i < points.length; i++) {
    const a = kept.at(-1),
      p = points[i],
      b = points[i + 1];
    if (a && b && p.source !== "road") {
      const da = haversineKm(a, p),
        db = haversineKm(p, b);
      if (
        Math.min(da, db) > 2 &&
        haversineKm(a, b) < 0.35 * (da + db) &&
        Math.max(speedKmh(a, p, da), speedKmh(p, b, db)) > SPIKE_KMH &&
        activities?.modeAt(Date.parse(p.time)) !== "flight"
      )
        continue;
    }
    kept.push(p);
  }
  return kept;
}

/** Describe the connection a → b on its own. `label` is its activity mode or
 * null. Unknown surface travel is drawn like driving. */
export function classifyEdge(a, b, label = null) {
  const km = haversineKm(a, b),
    hours = Math.max(0, hoursBetween(a, b)),
    speed = speedKmh(a, b, km),
    believable = plausible(label, km, speed, true),
    // Trains run fast enough to look like a flight between two sparse samples.
    flight =
      (label === "flight" && believable) ||
      (!(label === "rail" && believable) &&
        km >= FLIGHT_MIN_KM &&
        speed >= FLIGHT_MIN_KMH) ||
      (!(label && believable) && silentFlight(km, speed)),
    mode = flight ? "flight" : (believable && label) || "drive";
  return {
    km,
    hours,
    speed,
    mode,
    gap: !flight && recordingGap(a, b, km, hours),
    labelled: !!label,
  };
}
const recordingGap = (a, b, km, hours) =>
  a.source !== "road" &&
  b.source !== "road" &&
  (km >= ROAD_GAP.anyKm ||
    (km >= ROAD_GAP.minKm && hours * 60 >= ROAD_GAP.minMinutes));

/** Whether a mode can have covered `km` at `speed`: on average over a stretch,
 * or between two samples. */
function plausible(mode, km, speed, single = false) {
  if (mode === "flight")
    return (
      km >= LABELLED_FLIGHT.minKm &&
      (speed >= LABELLED_FLIGHT.minKmh || km >= LABELLED_FLIGHT.anyKm)
    );
  const limits = MODE_PACE[mode];
  if (!limits) return true;
  // A few metres of GPS noise within one minute say nothing about the pace.
  return single ? km < 1 || speed <= limits[1] : speed <= limits[0];
}

/** Consecutive connections with the same `key`: [{ key, from, to }], `to`
 * being one past the last. */
function runs(edges, key) {
  const list = [];
  edges.forEach((edge, i) => {
    const value = key(edge, i),
      last = list.at(-1);
    if (last && last.key === value) last.to = i + 1;
    else list.push({ key: value, from: i, to: i + 1 });
  });
  return list;
}
const sum = (edges, { from, to }, field) => {
  let total = 0;
  for (let i = from; i < to; i++) total += edges[i][field];
  return total;
};

/** Classify every connection of a continuous sample sequence. Labels are
 * judged over their whole stretch, not sample by sample (see the rule at the
 * top). Connections of one flight share a `flight` number; `landings` are
 * recorded visits ({ arrival, durationMinutes, lat, lng }) that divide two. */
export function classifyJourney(points, activities, landings = []) {
  const edges = points.slice(1).map((b, i) => {
    const a = points[i],
      label = activities.modeBetween(Date.parse(a.time), Date.parse(b.time));
    return {
      km: haversineKm(a, b),
      hours: Math.max(0, hoursBetween(a, b)),
      speed: speedKmh(a, b),
      labelled: !!label,
      mode: label,
    };
  });
  for (const run of runs(edges, (edge) => edge.mode)) {
    if (!run.key || run.key === "drive") continue;
    const km =
        run.key === "flight"
          ? haversineKm(points[run.from], points[run.to])
          : sum(edges, run, "km"),
      average = km / Math.max(sum(edges, run, "hours"), 1 / 120),
      believable = plausible(run.key, km, average);
    for (let i = run.from; i < run.to; i++)
      if (
        !believable ||
        (run.key !== "flight" &&
          !plausible(run.key, edges[i].km, edges[i].speed, true))
      )
        edges[i].mode = null;
  }
  // Physical evidence, also over several samples recorded in the air.
  const airborne = (edge) =>
    edge.speed >= FLIGHT_MIN_KMH && edge.mode !== "rail";
  for (const run of runs(edges, airborne))
    if (run.key && sum(edges, run, "km") >= FLIGHT_MIN_KM)
      for (let i = run.from; i < run.to; i++) edges[i].mode = "flight";
  for (const edge of edges)
    edge.mode ??= silentFlight(edge.km, edge.speed) ? "flight" : "drive";
  absorbBlips(edges);
  let flight = 0,
    previous = -2;
  const landed = landingTest(landings);
  edges.forEach((edge, i) => {
    if (edge.mode === "flight") {
      if (previous !== i - 1 || landed(points[i])) flight++;
      edge.flight = flight;
      previous = i;
    }
    edge.gap =
      edge.mode !== "flight" &&
      recordingGap(points[i], points[i + 1], edge.km, edge.hours);
  });
  return edges;
}

/** Give short slips of the recognition the mode of the travel around them. */
function absorbBlips(edges) {
  const list = runs(edges, (edge) => edge.mode),
    short = (run) =>
      run.key !== "drive" &&
      run.key !== "flight" &&
      sum(edges, run, "hours") * 60 < BLIP_MINUTES;
  for (let i = 1; i < list.length - 1; i++) {
    if (!short(list[i])) continue;
    let end = i,
      minutes = 0;
    while (end < list.length && short(list[end]))
      minutes += sum(edges, list[end++], "hours") * 60;
    const around = list[i - 1].key;
    if (
      end < list.length &&
      minutes < BLIP_MINUTES &&
      list[end].key === around &&
      around !== "flight"
    )
      for (let k = list[i].from; k < list[end].from; k++)
        edges[k].mode = around;
    i = end;
  }
}

/** Whether a sample was recorded during a visit, that is, on the ground. */
function landingTest(visits) {
  const long = visits
    .filter((visit) => visit.durationMinutes >= LANDING_MINUTES)
    .map((visit) => {
      const start = Date.parse(visit.arrival);
      return { visit, start, end: start + visit.durationMinutes * 60000 };
    });
  return (point) => {
    const time = Date.parse(point.time);
    return long.some(
      ({ visit, start, end }) =>
        time >= start - 60000 &&
        time <= end + 60000 &&
        haversineKm(visit, point) < 25,
    );
  };
}

/** ISO time in the local offset of `reference`, as the importer writes it. */
export function localTime(ms, reference) {
  const match = /([+-])(\d{2}):(\d{2})$/.exec(reference),
    offset = match
      ? (match[1] === "+" ? 1 : -1) * (+match[2] * 60 + +match[3])
      : 0,
    local = new Date(ms + offset * 60000).toISOString().slice(0, 23);
  return match ? local + match[0] : `${local}Z`;
}

/** The transport sections of `days` as time spans that never overlap, in
 * order. Where a hand-written backup has overlapping ones, the later start
 * wins for its own span. */
export function transportSections(days) {
  const result = [];
  for (const section of days
    .flatMap((day) => day.transport ?? [])
    .map((entry) => ({
      entry,
      start: Date.parse(entry.start),
      end: Date.parse(entry.end),
    }))
    .filter(({ start, end }) => end > start)
    .sort((a, b) => a.start - b.start)) {
    for (let i = result.length - 1; i >= 0; i--) {
      const other = result[i];
      if (other.end <= section.start || other.start >= section.end) continue;
      const pieces = [
        { ...other, end: section.start },
        { ...other, start: section.end },
      ].filter(({ start, end }) => end > start);
      result.splice(i, 1, ...pieces);
    }
    result.push(section);
    result.sort((a, b) => a.start - b.start);
  }
  return result.map(({ entry, start, end }) => ({
    entry,
    start,
    end,
    vehicle: entry.vehicle,
    mode: entry.vehicle === "car" ? "drive" : VEHICLES[entry.vehicle].mode,
    path: entry.path,
  }));
}

/** What a day's way is made of: its recorded samples, or, where nothing was
 * recorded between them, its visits. */
const daySamples = (day) =>
  day.trace.length
    ? day.trace
    : (day.stops ?? [])
        .map(({ lat, lng, arrival }) => ({ lat, lng, time: arrival }))
        .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));

/** The whole journey over `days` as one sequence: `points` (recorded samples
 * without contradictory ones, plus a `synthetic` one where a transport section
 * begins or ends between two samples), `owners` (index of the day each point
 * belongs to) and `edges` (see `classifyJourney`), each with the mode the
 * recording suggests in `recorded` and its `section` or null. */
export function analyseJourney(days, sections = transportSections(days)) {
  const activities = activityIndex(days),
    recordings = days.map(daySamples),
    kept = new Set(withoutSpikes(recordings.flat(), activities)),
    samples = [],
    sampleOwners = [];
  recordings.forEach((recording, owner) => {
    for (const point of recording) {
      const before = samples.at(-1);
      if (
        !kept.has(point) ||
        (before &&
          before.lat === point.lat &&
          before.lng === point.lng &&
          before.time === point.time)
      )
        continue;
      samples.push(point);
      sampleOwners.push(owner);
    }
  });
  const recorded = classifyJourney(
    samples,
    activities,
    days.flatMap((day) => day.stops ?? []),
  );
  if (!sections.length)
    return {
      points: samples,
      owners: sampleOwners,
      edges: recorded.map((edge) => ({
        ...edge,
        recorded: edge.mode,
        section: null,
      })),
      sections,
    };
  // Sections begin and end at any time. Cut the connections there, so that
  // every connection lies inside one section or outside all of them.
  const cuts = [
      ...new Set(sections.flatMap(({ start, end }) => [start, end])),
    ].sort((a, b) => a - b),
    points = samples.slice(0, 1),
    owners = sampleOwners.slice(0, 1),
    edges = [];
  recorded.forEach((edge, i) => {
    const a = samples[i],
      b = samples[i + 1],
      from = Date.parse(a.time),
      to = Date.parse(b.time),
      turn = 360 * Math.round((a.lng - b.lng) / 360),
      inner = cuts.filter((time) => time > from && time < to);
    let start = from;
    for (const end of [...inner, to]) {
      const share = to > from ? (end - from) / (to - from) : 1,
        middle = (start + end) / 2,
        // An instant at a boundary belongs to the section that begins there.
        section =
          sections.find((s) => s.start <= middle && middle < s.end) ?? null;
      points.push(
        end === to
          ? b
          : {
              lat: a.lat + (b.lat - a.lat) * share,
              lng: a.lng + (b.lng + turn - a.lng) * share,
              time: localTime(end, b.time),
              synthetic: true,
            },
      );
      owners.push(sampleOwners[i + 1]);
      const mode = section?.mode ?? edge.mode,
        piece = {
          ...edge,
          recorded: edge.mode,
          section,
          mode,
          gap:
            mode !== "flight" &&
            (edge.gap ||
              (edge.mode === "flight" && recordingGap(a, b, edge.km, 1))),
        };
      if (inner.length) {
        piece.km = haversineKm(points.at(-2), points.at(-1));
        piece.hours = (end - start) / 3600000;
      }
      if (section) piece.flight = mode === "flight" ? section : undefined;
      edges.push(piece);
      start = end;
    }
  });
  return { points, owners, edges, sections };
}

/** Recording gaps on included days that a road route can bridge: travel on
 * roads (or unlabelled travel at road speed) over a distance where samples are
 * missing. Walking, cycling, trains, trams, ferries and flights are never
 * routed by road, nor is a section the editor draws as a direct line. */
export function roadGaps(days) {
  const { points, edges } = analyseJourney(days),
    gaps = [],
    byRoad = (edge) =>
      edge.gap &&
      ROAD_MODES.includes(edge.mode) &&
      !["straight", "arc"].includes(edge.section?.path) &&
      edge.speed <= ROAD_GAP.maxKmh &&
      (edge.labelled || edge.section || edge.speed >= 25);
  for (let i = 0; i < edges.length; i++) {
    // Only recorded places are sent to a router: a gap that a section cuts in
    // two is bridged as a whole, or not at all.
    let end = i;
    while (points[end + 1].synthetic) end++;
    const pieces = edges.slice(i, end + 1);
    if (pieces.every(byRoad))
      gaps.push({
        from: points[i],
        to: points[end + 1],
        km: haversineKm(points[i], points[end + 1]),
      });
    i = end;
  }
  return gaps;
}
