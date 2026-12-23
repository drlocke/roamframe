/* Shared Timeline model; source coordinates are independent from story markers. */
import {
  CARS,
  MODE_VEHICLES,
  SECTION_PATHS,
  VEHICLE_IDS,
} from "./transport.js";

export const limits = Object.freeze({
  bytes: 50 * 1024 * 1024,
  points: 300000,
  stops: 20000,
  days: 3660,
  media: 300,
  sections: 2000,
});
export const defaults = Object.freeze({
  minStopMinutes: 30,
  retainEndpoints: true,
  allStops: false,
  vehicle: "bmw",
  paint: "#165c45",
  style: "road-clean",
  aspect: "portrait",
  duration: 8,
  stopZoom: 11.5,
  resolution: 1080,
  fps: 30,
  routeColor: "#dc3545",
  showLabels: true,
  showStays: true,
  clearLabels: true,
  showCaptions: false,
  showOdometer: false,
  showStats: true,
  showCountries: true,
  countryLanguage: "en",
  countryFill: false,
  countryLabelStyle: "caps",
  revealStops: "arrival",
  mapNames: "planned",
  stopTiming: "auto",
  stopPause: 0.6,
  stopSlowdown: 50,
  stopRamp: "curve",
  camera: "smooth",
  carHeading: 70,
  opening: "direct",
  endingTitle: "",
  showCredits: true,
  intro: true,
  outro: true,
  units: "km",
  music: "none",
  volume: 0,
  // Travel other than by car: which vehicle draws it, and how flights run.
  autoTransport: true,
  walkVehicle: "walker",
  cycleVehicle: "bicycle",
  motorcycleVehicle: "motorcycle",
  busVehicle: "coach",
  railVehicle: "train",
  tramVehicle: "tram",
  boatVehicle: "ferry",
  flightVehicle: "airliner",
  vehicleSize: 100,
  vehicleChange: "swap",
  flightPath: "arc",
  flightCurve: 40,
  flightLift: true,
  // Photos and videos: whether, where, how long and how they appear.
  showPhotos: true,
  showVideos: true,
  mediaPlace: "stops",
  mediaPerStop: 3,
  mediaTime: "add",
  photoSeconds: 1.6,
  videoSeconds: 3,
  mediaStyle: "full",
  mediaFit: "cover",
  mediaMotion: "gentle",
  mediaTransition: "pin",
  mediaBetween: "fade",
  mediaTransitionSeconds: 0.5,
  mediaCamera: "hold",
  mediaText: "place",
  // Titles and the way text, the recap and the film itself appear.
  showOpening: false,
  openingText: "",
  openingSeconds: 1.8,
  dayCards: "none",
  textStyle: "editorial",
  textMotion: "rise",
  statsMotion: "count",
  // Extra seconds the finished recap stays, and what came by plane or train.
  recapSeconds: 0,
  showModes: true,
  filmStart: "none",
  filmEnd: "none",
  routeWidth: 100,
  // Percent of the original lettering of places and countries on the map.
  labelSize: 125,
  // Output. A Story takes 60 seconds before Instagram cuts it.
  longestFilm: 60,
  clips: "single",
  clipSeconds: 60,
  quality: "high",
});
/** Settings added after the first release of schema 1, filled in with their
 * defaults when an older backup does not have them. */
const NEWER_SETTINGS = Object.freeze([
  "stopZoom",
  "showStats",
  "showCountries",
  "showStays",
  "clearLabels",
  "showOdometer",
  "countryLanguage",
  "countryFill",
  "countryLabelStyle",
  "revealStops",
  "mapNames",
  "stopTiming",
  "stopPause",
  "stopSlowdown",
  "stopRamp",
  "camera",
  "carHeading",
  "opening",
  "endingTitle",
  "showCredits",
  "autoTransport",
  ...Object.values(MODE_VEHICLES).map(({ setting }) => setting),
  "vehicleSize",
  "vehicleChange",
  "flightPath",
  "flightCurve",
  "flightLift",
  "showPhotos",
  "showVideos",
  "mediaPlace",
  "mediaPerStop",
  "mediaTime",
  "photoSeconds",
  "videoSeconds",
  "mediaStyle",
  "mediaFit",
  "mediaMotion",
  "mediaTransition",
  "mediaBetween",
  "mediaTransitionSeconds",
  "mediaCamera",
  "mediaText",
  "showOpening",
  "openingText",
  "openingSeconds",
  "dayCards",
  "textStyle",
  "textMotion",
  "statsMotion",
  "recapSeconds",
  "showModes",
  "filmStart",
  "filmEnd",
  "routeWidth",
  "labelSize",
  "longestFilm",
  "clips",
  "clipSeconds",
  "quality",
]);
/** The choices of every setting that is one of a fixed list. */
export const SETTING_CHOICES = Object.freeze({
  vehicle: CARS,
  style: [
    "road-clean",
    "comic",
    "postcard",
    "night",
    "satellite",
    "satellite-clean",
  ],
  aspect: ["landscape", "portrait", "square"],
  units: ["km", "mi"],
  duration: [6, 8, 10, 15, 20, 30, 45, 60, 90],
  countryLanguage: ["en", "de", "pt-BR"],
  camera: ["smooth", "follow"],
  opening: ["direct", "closeup"],
  countryLabelStyle: ["caps", "plain"],
  revealStops: ["arrival", "ahead"],
  mapNames: ["planned", "map"],
  stopTiming: ["auto", "custom"],
  stopRamp: ["curve", "linear", "abrupt"],
  music: ["none", "wander", "open-road"],
  resolution: [720, 1080],
  fps: [24, 30, 60],
  ...Object.fromEntries(
    Object.values(MODE_VEHICLES).map(({ setting, choices }) => [
      setting,
      ["car", ...choices],
    ]),
  ),
  // The new vehicle replaces the old one in a short swap, a crossfade or a cut.
  vehicleChange: ["swap", "fade", "cut"],
  flightPath: ["arc", "straight", "recorded"],
  // At the matching stop, at the moment it was taken, or all before the recap.
  mediaPlace: ["stops", "moments", "finale"],
  // On top of the film length, or taken out of it.
  mediaTime: ["add", "within"],
  mediaStyle: ["full", "card", "polaroid"],
  mediaFit: ["cover", "contain"],
  mediaMotion: ["none", "gentle", "lively"],
  mediaTransition: [
    "pin",
    "fade",
    "blur",
    "circle",
    "slide",
    "push",
    "wipe",
    "zoom",
    "cut",
  ],
  mediaBetween: ["fade", "blur", "slide", "push", "wipe", "zoom", "cut"],
  mediaCamera: ["hold", "closeup"],
  mediaText: ["none", "place", "date", "place-date"],
  dayCards: ["none", "date", "day", "title"],
  textStyle: ["editorial", "bold", "minimal"],
  textMotion: ["none", "fade", "rise"],
  statsMotion: ["fade", "count"],
  filmStart: ["none", "black", "white", "blur"],
  filmEnd: ["none", "black", "white", "blur"],
  labelSize: [100, 125, 150, 180],
  longestFilm: [60, 90],
  clips: ["single", "days", "parts"],
  clipSeconds: [15, 30, 60],
  quality: ["standard", "high"],
});
/** The bounds of every numeric setting with a range. */
export const SETTING_RANGES = Object.freeze({
  minStopMinutes: [0, 1440],
  stopPause: [0, 10],
  stopSlowdown: [0, 90],
  carHeading: [0, 100],
  volume: [0, 1],
  vehicleSize: [60, 180],
  flightCurve: [0, 100],
  mediaPerStop: [1, 12],
  photoSeconds: [0.5, 8],
  videoSeconds: [1, 20],
  mediaTransitionSeconds: [0, 1.5],
  openingSeconds: [1, 5],
  recapSeconds: [0, 5],
  routeWidth: [50, 250],
});
/** The longest film the encoder accepts, photos and videos included. */
export const MAX_FILM_SECONDS = 90;
/** How long a film may get with its title, photos and videos. A journey that is
 * itself longer than the chosen limit asks for a long film. */
export const longestFilm = ({ longestFilm: limit, duration }) =>
  duration > 60 ? MAX_FILM_SECONDS : (limit ?? MAX_FILM_SECONDS);
const object = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const finite = (x) => typeof x === "number" && Number.isFinite(x);
const validCoord = (a, b) =>
  finite(a) && finite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180;
const validDate = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const validTime = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(
    s,
  ) &&
  validDate(s.slice(0, 10)) &&
  Number(s.slice(11, 13)) < 24 &&
  !Number.isNaN(Date.parse(s));
function timestamp(v, fallback = null) {
  if (validTime(v)) return v;
  if (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v))) {
    const d = new Date(Number(v));
    if (!Number.isNaN(d.valueOf())) return d.toISOString();
  }
  return fallback;
}
const scalar = (value) =>
  value === null ||
  value === undefined ||
  (typeof value === "string" && !value.trim())
    ? NaN
    : Number(value);
export function coordinates(v) {
  if (!v) return null;
  if (typeof v === "string") {
    const m = v
      .replace(/^geo:/i, "")
      .replace(/[°º]/g, "")
      .trim()
      .match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)(?:,.*)?$/);
    return m && validCoord(Number(m[1]), Number(m[2]))
      ? { lat: Number(m[1]), lng: Number(m[2]) }
      : null;
  }
  if (!object(v)) return null;
  for (const k of [
    "latLng",
    "LatLng",
    "point",
    "placeLocation",
    "location",
    "position",
  ])
    if (v[k] !== undefined) {
      const c = coordinates(v[k]);
      if (c) return c;
    }
  const lat =
      (v.latitudeE7 ?? v.latE7) !== undefined
        ? scalar(v.latitudeE7 ?? v.latE7) / 1e7
        : scalar(v.lat ?? v.latitude),
    lng =
      (v.longitudeE7 ?? v.lngE7) !== undefined
        ? scalar(v.longitudeE7 ?? v.lngE7) / 1e7
        : scalar(v.lng ?? v.longitude);
  return validCoord(lat, lng) ? { lat, lng } : null;
}
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
const pointKey = (p) =>
  `${Date.parse(p.time)}|${p.lat.toFixed(7)}|${p.lng.toFixed(7)}`;
const stopKey = (s) =>
  `${Date.parse(s.arrival)}|${s.lat.toFixed(6)}|${s.lng.toFixed(6)}`;
export function distanceKm(trace) {
  let sum = 0;
  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1],
      b = trace[i],
      r = Math.PI / 180,
      dl = (b.lat - a.lat) * r,
      dn = (b.lng - a.lng) * r,
      q =
        Math.sin(dl / 2) ** 2 +
        Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
    sum +=
      6371.0088 * 2 * Math.atan2(Math.sqrt(q), Math.sqrt(Math.max(0, 1 - q)));
  }
  return sum;
}
/** Travel modes recognised from Timeline activity labels. Only these broad
 * classes matter to the film: road routing is attempted for `drive` alone. */
export const travelModes = Object.freeze([
  "drive",
  "walk",
  "cycle",
  "rail",
  "boat",
  "flight",
  "bus",
  "motorcycle",
  "tram",
]);
const activityModes = Object.freeze({
  IN_PASSENGER_VEHICLE: "drive",
  IN_VEHICLE: "drive",
  IN_CAR: "drive",
  DRIVING: "drive",
  IN_TAXI: "drive",
  IN_BUS: "bus",
  MOTORCYCLING: "motorcycle",
  WALKING: "walk",
  RUNNING: "walk",
  ON_FOOT: "walk",
  HIKING: "walk",
  CYCLING: "cycle",
  ON_BICYCLE: "cycle",
  IN_TRAIN: "rail",
  IN_SUBWAY: "rail",
  IN_TRAM: "tram",
  IN_RAIL_VEHICLE: "rail",
  IN_FERRY: "boat",
  SAILING: "boat",
  BOATING: "boat",
  FLYING: "flight",
});
/** Map an Android, iPhone or legacy activity label to a travel mode, or null. */
export function travelMode(type) {
  if (typeof type !== "string") return null;
  return (
    activityModes[
      type
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, "_")
    ] ?? null
  );
}
/** Names the importer gives a stop without a known place name. They help in
 * the editor but are not film text: the film draws such a stop unlabelled. */
export function isNeutralStopName(name) {
  const text = String(name ?? "").trim();
  return (
    !text ||
    /^Stop · -?\d+(\.\d+)?, -?\d+(\.\d+)?$/.test(text) ||
    ["Day start", "Day end", "Stationary GPS cluster"].includes(text)
  );
}
export function isStopIncluded(stop, index, stops, settings = defaults) {
  if (stop.include === true || stop.include === false) return stop.include;
  return (
    settings.allStops ||
    stop.durationMinutes >= settings.minStopMinutes ||
    (settings.retainEndpoints && (index === 0 || index === stops.length - 1))
  );
}
/** The photos and videos of a journey; older journeys have none. */
export const projectMedia = (p) => p.media ?? [];
export function filmDays(p) {
  return p.days.filter(
    (d) => d.included && d.date >= p.startDate && d.date <= p.endDate,
  );
}
function emptyDay(date) {
  return {
    date,
    included: true,
    title: "",
    caption: "",
    trace: [],
    stops: [],
    activities: [],
  };
}
const activityKey = (a) =>
  `${Date.parse(a.start)}|${Date.parse(a.end)}|${a.mode}`;
/** Minutes east of UTC a timestamp was written in. */
export function localOffset(t) {
  const m = t.match(/([+-])(\d{2}):(\d{2})$/);
  return m ? (m[1] === "+" ? 1 : -1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}
/** The timestamp of an instant on a clock `offset` minutes east of UTC. */
export function withOffset(ms, offset) {
  const local = new Date(ms + offset * 60000).toISOString().slice(0, 23),
    sign = offset < 0 ? "-" : "+",
    a = Math.abs(offset);
  return offset === 0
    ? `${local}Z`
    : `${local}${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}
/** Collects recorded points, visits and activity labels into local calendar
 * days: the common core of the Timeline and the GPX importer, with the same
 * limits, duplicate checks, splits at midnight and neutral endpoint markers. */
export function journeyBuilder() {
  const byDate = new Map(),
    counts = {
      points: 0,
      stops: 0,
      invalid: 0,
      missingTimes: 0,
      duplicates: 0,
      rawClusters: 0,
      records: 0,
    },
    seenPoints = new Set(),
    seenStops = new Set(),
    seenActivities = new Set(),
    pendingActivities = [];
  let unknownTimezone = false,
    endpointMarkers = 0;
  function day(date) {
    if (!validDate(date)) return null;
    if (!byDate.has(date)) {
      if (byDate.size >= limits.days)
        throw Error("Import contains too many days (maximum 3,660).");
      byDate.set(date, emptyDay(date));
    }
    return byDate.get(date);
  }
  /** Returns the added point, or nothing when it was not usable or known. */
  function point(coord, time) {
    if (
      !validTime(time) &&
      time !== null &&
      time !== undefined &&
      time !== "" &&
      Number.isFinite(Number(time))
    )
      unknownTimezone = true;
    const c = coordinates(coord),
      t = timestamp(time);
    if (!c) {
      counts.invalid++;
      return;
    }
    if (!t) {
      counts.missingTimes++;
      return;
    }
    const p = { ...c, time: t },
      k = pointKey(p);
    if (seenPoints.has(k)) {
      counts.duplicates++;
      return;
    }
    if (++counts.points > limits.points)
      throw Error(
        "Import exceeds 300,000 recorded points. Use smaller exports.",
      );
    seenPoints.add(k);
    day(t.slice(0, 10)).trace.push(p);
    return p;
  }
  function stop(
    coord,
    arrival,
    end,
    name,
    explicitDuration,
    tracePosition = true,
    include = null,
  ) {
    const c = coordinates(coord),
      start = timestamp(arrival),
      finish = timestamp(end);
    if (!c) {
      counts.invalid++;
      return;
    }
    if (!start) {
      counts.missingTimes++;
      return;
    }
    const duration =
      explicitDuration === undefined
        ? finish
          ? (Date.parse(finish) - Date.parse(start)) / 60000
          : 0
        : Number(explicitDuration);
    if (!Number.isFinite(duration) || duration < 0 || duration > 5256000) {
      counts.invalid++;
      return;
    }
    const offset = localOffset(start);
    let cursor = Date.parse(start),
      remaining = duration,
      n = 0;
    do {
      const at = n === 0 ? start : withOffset(cursor, offset),
        date = at.slice(0, 10),
        nextMidnight =
          Date.parse(`${date}T00:00:00Z`) + 86400000 - offset * 60000,
        part = Math.min(
          remaining,
          Math.max(0, (nextMidnight - cursor) / 60000),
        );
      const s = {
          id: "",
          name:
            typeof name === "string" && name.trim()
              ? name.trim().slice(0, 160)
              : `Stop · ${c.lat.toFixed(3)}, ${c.lng.toFixed(3)}`,
          ...c,
          arrival: at,
          durationMinutes: part,
          include,
        },
        k = stopKey(s);
      s.id = `stop-${hash(k)}-${hash([...k].reverse().join(""))}`;
      if (seenStops.has(k)) counts.duplicates++;
      else {
        if (++counts.stops > limits.stops)
          throw Error("Import exceeds 20,000 stops. Use a smaller date range.");
        seenStops.add(k);
        day(date).stops.push(s);
      }
      if (tracePosition) point(c, at);
      remaining -= part;
      cursor += part * 60000;
      n++;
      if (part === 0 && remaining > 0) throw Error("Invalid visit interval.");
    } while (remaining > 0.000001);
    if (finish && tracePosition) point(c, finish);
  }
  // Activity labels describe how a time interval was travelled. They never add
  // coordinates; the film uses them to tell driving from walking or flying.
  function activity(type, begin, finish) {
    const mode = travelMode(type),
      start = timestamp(begin),
      end = timestamp(finish);
    if (!mode || !start || !end || Date.parse(end) < Date.parse(start)) return;
    const a = { start, end, mode },
      k = activityKey(a);
    if (seenActivities.has(k)) return;
    seenActivities.add(k);
    pendingActivities.push(a);
  }
  /** The collected days in order, with their labels and endpoint markers. */
  function finish() {
    const days = [...byDate.values()].sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    // Labels attach to the local day on which they start. A label alone never
    // creates a calendar day: it only describes days that have records.
    for (const a of pendingActivities)
      byDate.get(a.start.slice(0, 10))?.activities.push(a);
    for (const d of days)
      d.activities.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    for (const d of days) {
      d.trace.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
      // Neutral story endpoints reference the existing samples. They never add GPS data.
      if (d.trace.length) {
        for (const [p, name] of [
          [d.trace[0], "Day start"],
          [d.trace.at(-1), "Day end"],
        ]) {
          const instant = Date.parse(p.time);
          const covered = d.stops.some(
            (s) =>
              distanceKm([s, p]) < 0.05 &&
              instant >= Date.parse(s.arrival) - 300000 &&
              instant <=
                Date.parse(s.arrival) + s.durationMinutes * 60000 + 300000,
          );
          if (!covered) {
            stop(p, p.time, p.time, name, 0, false);
            endpointMarkers++;
          }
        }
      }
      d.stops.sort((a, b) => Date.parse(a.arrival) - Date.parse(b.arrival));
    }
    return days;
  }
  return {
    counts,
    day,
    point,
    stop,
    activity,
    finish,
    get unknownTimezone() {
      return unknownTimezone;
    },
    get endpointMarkers() {
      return endpointMarkers;
    },
  };
}
export function parseTimeline(input) {
  if (typeof input === "string") {
    if (new TextEncoder().encode(input).length > limits.bytes)
      throw Error(
        "This JSON exceeds the 50 MiB import limit. Use a smaller export.",
      );
    try {
      input = JSON.parse(input);
    } catch {
      throw Error(
        "This file is not valid JSON. Select Timeline JSON, not a ZIP, screenshot, or PDF.",
      );
    }
  }
  if (!object(input) && !Array.isArray(input))
    throw Error("Timeline JSON must contain records.");
  const builder = journeyBuilder(),
    { counts, day, stop, activity } = builder,
    warnings = [],
    rawPoints = [];
  let interpolated = false;
  function point(coord, time, raw = false) {
    const p = builder.point(coord, time);
    if (raw && p) rawPoints.push(p);
  }
  function path(items, start, finish, raw = false) {
    if (!Array.isArray(items)) return;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!object(p)) {
        counts.invalid++;
        continue;
      }
      let time =
        p.time ?? p.timestamp ?? p.timestampMs ?? p.position?.timestamp;
      // Point timestamps may be UTC even when their enclosing activity records
      // the traveller's local offset. Keep that known local calendar context.
      if (
        validTime(time) &&
        time.endsWith("Z") &&
        timestamp(start) &&
        localOffset(timestamp(start))
      )
        time = withOffset(Date.parse(time), localOffset(timestamp(start)));
      const off =
        p.durationMinutesOffsetFromStartTime ??
        p.durationMinutesOffsetFromStart ??
        p.minutesOffset ??
        p.minuteOffset;
      if (
        time === undefined &&
        off !== undefined &&
        timestamp(start) &&
        Number.isFinite(Number(off))
      )
        time = withOffset(
          Date.parse(timestamp(start)) + Number(off) * 60000,
          localOffset(timestamp(start)),
        );
      if (time === undefined && timestamp(start) && timestamp(finish)) {
        time = withOffset(
          Date.parse(timestamp(start)) +
            ((Date.parse(timestamp(finish)) - Date.parse(timestamp(start))) *
              (i + 1)) /
              (items.length + 1),
          localOffset(timestamp(start)),
        );
        interpolated = true;
      }
      point(p, time, raw);
    }
  }
  function segment(s) {
    counts.records++;
    if (!object(s)) {
      counts.invalid++;
      return;
    }
    const localTime = (value, offset) => {
      const t = timestamp(value);
      return t &&
        Number.isInteger(Number(offset)) &&
        offset !== undefined &&
        offset !== null &&
        Math.abs(Number(offset)) <= 840
        ? withOffset(Date.parse(t), Number(offset))
        : value;
    };
    const start = localTime(
        s.startTime ?? s.startTimeTimestamp,
        s.startTimeTimezoneUtcOffsetMinutes,
      ),
      end = localTime(
        s.endTime ?? s.endTimeTimestamp,
        s.endTimeTimezoneUtcOffsetMinutes ??
          s.startTimeTimezoneUtcOffsetMinutes,
      );
    if (s.visit) {
      const v = s.visit,
        p = v.topCandidate ?? v;
      stop(
        p.placeLocation ?? p.location ?? v.location,
        start ?? v.startTime,
        end ?? v.endTime,
        p.name ?? p.placeName ?? v.name,
      );
    }
    if (s.activity) {
      const a = s.activity;
      activity(a.topCandidate?.type ?? a.type, start, end);
      point(a.start ?? a.startLocation, start);
      path(a.timelinePath, start, end);
      point(a.end ?? a.endLocation, end);
    }
    path(s.timelinePath, start, end);
    if (s.placeVisit) {
      const v = s.placeVisit,
        d = v.duration ?? {};
      stop(
        v.location,
        d.startTimestamp ?? d.startTimestampMs,
        d.endTimestamp ?? d.endTimestampMs,
        v.location?.name ?? v.location?.address,
      );
    }
    if (s.activitySegment) {
      const a = s.activitySegment,
        d = a.duration ?? {},
        st = d.startTimestamp ?? d.startTimestampMs,
        en = d.endTimestamp ?? d.endTimestampMs;
      activity(a.activityType, st, en);
      point(a.startLocation, st);
      path(a.simplifiedRawPath?.points ?? a.waypointPath?.waypoints, st, en);
      point(a.endLocation, en);
    }
  }
  let recognized = false;
  if (Array.isArray(input)) {
    recognized = true;
    for (const s of input) segment(s);
  } else {
    for (const key of ["semanticSegments", "timelineObjects"])
      if (Array.isArray(input[key])) {
        recognized = true;
        for (const s of input[key]) segment(s);
      }
    if (Array.isArray(input.locations)) {
      recognized = true;
      path(input.locations, null, null, true);
      counts.records += input.locations.length;
    }
    if (Array.isArray(input.rawSignals)) {
      recognized = true;
      for (const s of input.rawSignals) {
        counts.records++;
        if (s.position)
          point(s.position, s.position.timestamp ?? s.timestamp, true);
      }
    }
  }
  if (!recognized)
    throw Error(
      "No supported Timeline records found. Maps searches and directions are not recorded travel history.",
    );
  const sorted = rawPoints.sort(
    (a, b) => Date.parse(a.time) - Date.parse(b.time),
  );
  let cluster = [];
  function flush() {
    if (cluster.length >= 2) {
      const first = cluster[0],
        last = cluster[cluster.length - 1],
        minutes = (Date.parse(last.time) - Date.parse(first.time)) / 60000;
      if (minutes >= 10) {
        const d = day(first.time.slice(0, 10));
        if (
          !d.stops.some(
            (s) =>
              Math.abs(Date.parse(s.arrival) - Date.parse(first.time)) <
                1800000 && distanceKm([s, first]) < 0.15,
          )
        ) {
          stop(
            first,
            first.time,
            last.time,
            "Stationary GPS cluster",
            undefined,
            false,
          );
          counts.rawClusters++;
        }
      }
    }
    cluster = [];
  }
  for (const p of sorted) {
    if (
      cluster.length &&
      (distanceKm([cluster[0], p]) > 0.15 ||
        Date.parse(p.time) - Date.parse(cluster[cluster.length - 1].time) >
          7200000)
    )
      flush();
    cluster.push(p);
  }
  flush();
  const days = builder.finish();
  if (!days.length)
    throw Error(
      "This file contains no usable timestamped coordinates. Check that it is a Timeline export.",
    );
  if (counts.invalid)
    warnings.push(
      `${counts.invalid} invalid coordinate or visit records could not be imported.`,
    );
  if (counts.missingTimes)
    warnings.push(
      `${counts.missingTimes} coordinate records had no usable timestamp and could not be assigned to a day.`,
    );
  if (counts.duplicates)
    warnings.push(`${counts.duplicates} duplicate records were merged.`);
  if (builder.unknownTimezone)
    warnings.push(
      "Some numeric timestamps contain no timezone offset; those records are grouped by UTC calendar date.",
    );
  if (interpolated)
    warnings.push(
      "Some legacy path point times were interpolated within their recorded activity interval; coordinates were preserved.",
    );
  if (counts.rawClusters)
    warnings.push(
      `${counts.rawClusters} stationary GPS clusters became editable stops; their names are not known.`,
    );
  if (builder.endpointMarkers)
    warnings.push(
      `${builder.endpointMarkers} neutral daily endpoint markers were prepared from recorded samples. No place names were inferred.`,
    );
  if (!days.some((d) => d.stops.length))
    warnings.push(
      "This export has route points but no named visits. Add story stops manually if desired.",
    );
  return { days, warnings, stats: counts };
}
export function mergeDays(existing, incoming) {
  const map = new Map(existing.map((d) => [d.date, structuredClone(d)]));
  for (const source of incoming) {
    if (!map.has(source.date)) {
      map.set(source.date, structuredClone(source));
      continue;
    }
    const target = map.get(source.date),
      points = new Set(target.trace.map(pointKey)),
      stops = new Set(target.stops.map(stopKey)),
      ids = new Set(target.stops.map((s) => s.id));
    target.activities ??= [];
    const activities = new Set(target.activities.map(activityKey));
    for (const a of source.activities ?? [])
      if (!activities.has(activityKey(a))) {
        target.activities.push({ ...a });
        activities.add(activityKey(a));
      }
    target.activities.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    for (const p of source.trace)
      if (!points.has(pointKey(p))) {
        target.trace.push(structuredClone(p));
        points.add(pointKey(p));
      }
    for (const s of source.stops)
      if (!ids.has(s.id) && !stops.has(stopKey(s))) {
        target.stops.push(structuredClone(s));
        stops.add(stopKey(s));
        ids.add(s.id);
      }
    target.trace.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
    target.stops.sort((a, b) => Date.parse(a.arrival) - Date.parse(b.arrival));
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}
/** Per-stop timing overrides the film's stop timing for one stop: seconds of
 * standstill, the percentage the car slows down around it when it does not
 * stop, and the shape of the speed change. */
export const STOP_RAMPS = SETTING_CHOICES.stopRamp;
export function validStopTiming(t) {
  return (
    object(t) &&
    Object.keys(t).length === 3 &&
    finite(t.pause) &&
    t.pause >= 0 &&
    t.pause <= 10 &&
    finite(t.slowdown) &&
    t.slowdown >= 0 &&
    t.slowdown <= 90 &&
    STOP_RAMPS.includes(t.ramp)
  );
}
/** Settings that belong to one journey and are never kept as preferences. */
export const JOURNEY_SETTINGS = Object.freeze(["endingTitle", "openingText"]);
/** The project with the user's saved film settings applied. Each saved value
 * is checked on its own; unknown, outdated or invalid ones keep the default,
 * and journey-specific settings are never taken from preferences. */
export function withPreferences(project, saved) {
  if (!object(saved)) return project;
  let settings = { ...project.settings };
  for (const [key, value] of Object.entries(saved)) {
    if (!Object.hasOwn(defaults, key) || JOURNEY_SETTINGS.includes(key))
      continue;
    const candidate = { ...settings, [key]: value };
    try {
      validateProject({
        schemaVersion: 1,
        title: "Preferences",
        startDate: "",
        endDate: "",
        days: [],
        settings: candidate,
      });
      settings = candidate;
    } catch {}
  }
  return { ...project, settings };
}
export function createProject(days, title = "My new journey") {
  const sorted = structuredClone(days).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  return {
    schemaVersion: 1,
    title,
    startDate: sorted[0]?.date ?? "",
    endDate: sorted[sorted.length - 1]?.date ?? "",
    days: sorted,
    settings: { ...defaults },
  };
}
function assert(ok, message) {
  if (!ok) throw Error(`Invalid journey backup: ${message}`);
}
function keys(v, allowed, label) {
  assert(object(v), `${label} must be an object.`);
  assert(
    Object.keys(v).every((k) => allowed.includes(k)),
    `${label} has unexpected fields.`,
  );
  assert(
    allowed.every((k) => Object.hasOwn(v, k)),
    `${label} is missing required fields.`,
  );
}
const textField = (x, max) => typeof x === "string" && x.length <= max;
/** A new entry for a photo or video. The file itself is never part of a
 * journey: it stays in this browser (see media-library.js) and is found again
 * by `id`. `null` means "as the film's settings say". */
export function mediaItem(fields) {
  return {
    id: "",
    kind: "photo",
    name: "",
    bytes: 0,
    width: 0,
    height: 0,
    // Length of a video in seconds; 0 for a photo.
    duration: 0,
    takenAt: null,
    // The time is a guess, for example from the date of the file.
    uncertain: false,
    lat: null,
    lng: null,
    // true: always in the film, false: never, null: automatic selection.
    use: null,
    place: { kind: "auto" },
    seconds: null,
    // Where the shown part of a video begins, in seconds.
    trim: 0,
    // The point of the picture that stays visible when it is cropped.
    focusX: 0.5,
    focusY: 0.5,
    fit: null,
    style: null,
    transition: null,
    caption: "",
    ...fields,
  };
}
/** Where a photo or video appears: chosen automatically, at a stop, at a moment
 * of the journey, under the opening or right before the recap. */
export const MEDIA_PLACES = Object.freeze([
  "auto",
  "stop",
  "moment",
  "opening",
  "finale",
]);
function validMediaPlace(place) {
  if (!object(place) || !MEDIA_PLACES.includes(place.kind)) return false;
  const fields = Object.keys(place).length;
  if (place.kind === "stop")
    return fields === 2 && /^[A-Za-z0-9_-]{1,100}$/.test(place.stop ?? "");
  if (place.kind === "moment") return fields === 2 && validTime(place.time);
  return fields === 1;
}
function validateMedia(media) {
  assert(
    Array.isArray(media) && media.length <= limits.media,
    "too many photos and videos.",
  );
  const fields = Object.keys(mediaItem()),
    ids = new Set(),
    choice = (key, value) =>
      value === null || SETTING_CHOICES[key].includes(value),
    share = (x) => finite(x) && x >= 0 && x <= 1;
  for (const m of media) {
    keys(m, fields, "photo or video");
    assert(
      typeof m.id === "string" &&
        /^[A-Za-z0-9_-]{1,100}$/.test(m.id) &&
        !ids.has(m.id),
      "duplicate or invalid photo or video ID.",
    );
    ids.add(m.id);
    assert(
      ["photo", "video"].includes(m.kind) &&
        textField(m.name, 200) &&
        finite(m.bytes) &&
        m.bytes >= 0 &&
        [m.width, m.height].every((n) => Number.isInteger(n) && n >= 0) &&
        finite(m.duration) &&
        m.duration >= 0,
      "photo or video details are invalid.",
    );
    assert(
      (m.takenAt === null || validTime(m.takenAt)) &&
        typeof m.uncertain === "boolean" &&
        ((m.lat === null && m.lng === null) || validCoord(m.lat, m.lng)),
      "photo or video time or coordinate is invalid.",
    );
    assert(
      (m.use === null || typeof m.use === "boolean") &&
        validMediaPlace(m.place) &&
        (m.seconds === null ||
          (finite(m.seconds) && m.seconds >= 0.5 && m.seconds <= 20)) &&
        finite(m.trim) &&
        m.trim >= 0 &&
        share(m.focusX) &&
        share(m.focusY) &&
        choice("mediaFit", m.fit) &&
        choice("mediaStyle", m.style) &&
        choice("mediaTransition", m.transition) &&
        textField(m.caption, 160),
      "photo or video selection is invalid.",
    );
  }
}
export function validateProject(v) {
  const projectFields = [
    "schemaVersion",
    "title",
    "startDate",
    "endDate",
    "days",
    "settings",
  ];
  // Photos, videos and own vehicles are optional: a journey without them, and
  // every older backup, does not carry the field.
  keys(
    v,
    Object.hasOwn(v ?? {}, "media")
      ? [...projectFields, "media"]
      : projectFields,
    "project",
  );
  assert(v.schemaVersion === 1, "unsupported schema version.");
  assert(
    textField(v.title, 160) && v.title.trim(),
    "title must have 1–160 characters.",
  );
  assert(
    Array.isArray(v.days) && v.days.length <= limits.days,
    "too many days.",
  );
  assert(
    (validDate(v.startDate) &&
      validDate(v.endDate) &&
      v.startDate <= v.endDate) ||
      (!v.days.length && v.startDate === "" && v.endDate === ""),
    "date range is invalid.",
  );
  let points = 0,
    stops = 0,
    previousDate = "";
  const dates = new Set(),
    ids = new Set();
  // Older backups have no activity labels. Add only that newer optional field.
  const days = v.days.map((d) =>
    object(d) && !Object.hasOwn(d, "activities") ? { ...d, activities: [] } : d,
  );
  let activityCount = 0,
    sectionCount = 0;
  const dayFields = [
    "date",
    "included",
    "title",
    "caption",
    "trace",
    "stops",
    "activities",
  ];
  for (const d of days) {
    keys(
      d,
      Object.hasOwn(d ?? {}, "transport")
        ? [...dayFields, "transport"]
        : dayFields,
      "day",
    );
    assert(
      validDate(d.date) && !dates.has(d.date),
      "duplicate or invalid calendar date.",
    );
    dates.add(d.date);
    assert(d.date > previousDate, "days must be in calendar order.");
    previousDate = d.date;
    assert(
      typeof d.included === "boolean" &&
        textField(d.title, 160) &&
        textField(d.caption, 1000),
      "day text or inclusion is invalid.",
    );
    assert(
      Array.isArray(d.trace) && Array.isArray(d.stops),
      "day route/stops must be arrays.",
    );
    points += d.trace.length;
    stops += d.stops.length;
    assert(
      points <= limits.points && stops <= limits.stops,
      "record limit exceeded.",
    );
    for (const p of d.trace) {
      // `source: "road"` marks a point routed along roads to bridge a gap in
      // the recording. Recorded samples carry only lat/lng/time.
      keys(
        p,
        Object.hasOwn(p ?? {}, "source")
          ? ["lat", "lng", "time", "source"]
          : ["lat", "lng", "time"],
        "route point",
      );
      assert(
        validCoord(p.lat, p.lng) &&
          validTime(p.time) &&
          p.time.slice(0, 10) === d.date &&
          (p.source === undefined || p.source === "road"),
        "route coordinate, timestamp, or local date is invalid.",
      );
    }
    assert(Array.isArray(d.activities), "day activities must be an array.");
    activityCount += d.activities.length;
    assert(activityCount <= limits.stops, "record limit exceeded.");
    for (const a of d.activities) {
      keys(a, ["start", "end", "mode"], "activity");
      assert(
        validTime(a.start) &&
          validTime(a.end) &&
          a.start.slice(0, 10) === d.date &&
          Date.parse(a.end) >= Date.parse(a.start) &&
          travelModes.includes(a.mode),
        "activity interval or travel mode is invalid.",
      );
    }
    assert(
      !Object.hasOwn(d, "transport") || Array.isArray(d.transport),
      "day transport must be an array.",
    );
    sectionCount += d.transport?.length ?? 0;
    assert(sectionCount <= limits.sections, "record limit exceeded.");
    for (const section of d.transport ?? []) {
      keys(section, ["start", "end", "vehicle", "path"], "transport section");
      assert(
        validTime(section.start) &&
          validTime(section.end) &&
          Date.parse(section.end) > Date.parse(section.start) &&
          section.start.slice(0, 10) === d.date &&
          (section.vehicle === "car" ||
            VEHICLE_IDS.includes(section.vehicle)) &&
          SECTION_PATHS.includes(section.path),
        "transport section is invalid.",
      );
    }
    for (const s of d.stops) {
      const stopFields = [
        "id",
        "name",
        "lat",
        "lng",
        "arrival",
        "durationMinutes",
        "include",
      ];
      keys(
        s,
        Object.hasOwn(s ?? {}, "timing")
          ? [...stopFields, "timing"]
          : stopFields,
        "stop",
      );
      assert(
        !Object.hasOwn(s, "timing") || validStopTiming(s.timing),
        "stop timing is invalid.",
      );
      assert(
        typeof s.id === "string" &&
          /^[A-Za-z0-9_-]{1,100}$/.test(s.id) &&
          !ids.has(s.id),
        "duplicate or invalid stop ID.",
      );
      ids.add(s.id);
      assert(
        textField(s.name, 160) && s.name.trim() && validCoord(s.lat, s.lng),
        "stop name or coordinate is invalid.",
      );
      assert(
        validTime(s.arrival) &&
          s.arrival.slice(0, 10) === d.date &&
          finite(s.durationMinutes) &&
          s.durationMinutes >= 0 &&
          s.durationMinutes <= 5256000,
        "stop arrival or duration is invalid.",
      );
      assert(
        s.include === null || typeof s.include === "boolean",
        "stop inclusion is invalid.",
      );
    }
  }
  // Add only newer optional fields when reading schema-1 backups. Missing
  // pre-existing fields and unknown fields still fail the strict key check.
  const s = object(v.settings) ? { ...v.settings } : v.settings;
  if (object(s)) {
    for (const key of NEWER_SETTINGS)
      if (!Object.hasOwn(s, key)) s[key] = defaults[key];
  }
  keys(s, Object.keys(defaults), "settings");
  assert(
    finite(s.minStopMinutes) &&
      s.minStopMinutes >= 0 &&
      s.minStopMinutes <= 1440,
    "minimum stop duration is invalid.",
  );
  for (const k of [
    "retainEndpoints",
    "allStops",
    "showLabels",
    "showStays",
    "clearLabels",
    "showCaptions",
    "showOdometer",
    "showStats",
    "showCountries",
    "countryFill",
    "showCredits",
    "intro",
    "outro",
    "autoTransport",
    "flightLift",
    "showPhotos",
    "showVideos",
    "showOpening",
    "showModes",
  ])
    assert(typeof s[k] === "boolean", `${k} must be boolean.`);
  for (const [k, allowed] of Object.entries(SETTING_CHOICES))
    assert(allowed.includes(s[k]), `${k} is unsupported.`);
  for (const k of ["paint", "routeColor"])
    assert(
      typeof s[k] === "string" && /^#[0-9a-fA-F]{6}$/.test(s[k]),
      `${k} must be a six-digit color.`,
    );
  for (const [k, [low, high]] of Object.entries(SETTING_RANGES))
    assert(
      finite(s[k]) && s[k] >= low && s[k] <= high,
      `${k} must be ${low}–${high}.`,
    );
  assert(Number.isInteger(s.mediaPerStop), "mediaPerStop must be whole.");
  assert(textField(s.endingTitle, 80), "ending title is too long.");
  assert(textField(s.openingText, 80), "opening title is too long.");
  assert(
    finite(s.stopZoom) &&
      s.stopZoom >= 9 &&
      s.stopZoom <= 16 &&
      Number.isInteger(s.stopZoom * 2),
    "close-up zoom must be 9–16 in half-step increments.",
  );
  if (Object.hasOwn(v, "media")) validateMedia(v.media);
  return structuredClone({ ...v, days, settings: s });
}
