/** Import of GPX files: recorded tracks and planned routes from Komoot, Strava,
 * Garmin, OsmAnd and others.
 *
 * A small tolerant reader instead of the browser's XML parser: it also runs in
 * workers and tests, keeps what an interrupted recording managed to write, and
 * never expands entities a file defines itself. The result has the same shape
 * as that of `parseTimeline`. Everything happens in memory.
 */
import {
  isNeutralStopName,
  journeyBuilder,
  limits,
  mergeDays,
  withOffset,
} from "./model.js";
import { haversineKm } from "./journey.js";
import { t, tn } from "./i18n.js";

/** Thinned tracks keep their shape within this distance ... */
export const TRACK_TOLERANCE_M = 5;
/** ... and a recorded sample at least this often, for speeds and for the edge
 * lengths that tell a recording from a gap. */
export const TRACK_MAX_GAP_S = 60;
/** Staying within this distance for this long is a stop. */
export const PAUSE_RADIUS_M = 120;
export const PAUSE_MINUTES = 10;
/** Recording ends and resumes at the same place: a night or a long break, but
 * not the days between two outings from the same front door. */
const PAUSE_MAX_GAP_MS = 18 * 3600000;
/** A waypoint belongs to a track that passes it this closely. */
const WAYPOINT_M = 150;
const MAX_WAYPOINTS = 300;
/** Up to this many named waypoints a day were placed by hand, for the story;
 * more than that is a list of places along the way. */
const STORY_WAYPOINTS = 8;
const MAX_RAW_POINTS = 1500000;
const MINUTE = 60000;

const deviceOffset = (ms) => -new Date(ms).getTimezoneOffset();

/** Text of a file, by its byte order mark, its zero bytes or its declaration. */
export function decodeText(buffer) {
  const bytes = new Uint8Array(buffer),
    [a, b] = bytes;
  let encoding = "utf-8";
  if ((a === 0xff && b === 0xfe) || (a && b === 0)) encoding = "utf-16le";
  else if ((a === 0xfe && b === 0xff) || (a === 0 && b)) encoding = "utf-16be";
  else {
    const head = String.fromCharCode(...bytes.subarray(0, 200)),
      declared = head.match(/<\?xml[^>]*?encoding\s*=\s*["']([\w.:-]+)/i)?.[1];
    // A file without zero bytes is not UTF-16, whatever it says about itself.
    if (declared && !/^(utf|ucs|iso-10646)/i.test(declared))
      encoding = declared;
  }
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
/** Whether a file is XML rather than JSON, whatever its name says. */
export const isXml = (text) => /^\uFEFF?\s*</.test(text);

/* ------------------------------------------------------------ XML reader */
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
/** Only the predefined entities and character references. */
function decodeEntities(text) {
  if (!text.includes("&")) return text;
  return text.replace(
    /&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]{2,4}));/gi,
    (match, hex, decimal, name) => {
      if (name) return ENTITIES[name] ?? match;
      const code = hex ? parseInt(hex, 16) : Number(decimal);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    },
  );
}
/** End of the tag that starts before `from`, skipping quoted attributes. */
function tagEnd(text, from) {
  const mark = /["'>]/g;
  for (let i = from; ;) {
    mark.lastIndex = i;
    const match = mark.exec(text);
    if (!match) return -1;
    if (match[0] === ">") return match.index;
    const quote = text.indexOf(match[0], match.index + 1);
    if (quote < 0) return -1;
    i = quote + 1;
  }
}
const MAX_DEPTH = 64,
  MAX_TEXT = 1000;
/** Elements whose text is needed; that of all others is skipped. */
const TEXT_ELEMENTS = new Set([
  "name",
  "time",
  "type",
  "activity",
  "route_activity",
]);
/** Walk the elements of an XML text. `open(name, parent, tag)` receives the raw
 * tag for its attributes, `close(name, parent, text)` the element's own text.
 * Names come without their namespace prefix. Returns whether the text was
 * complete. */
function readXml(text, { open, close }) {
  const stack = [];
  let content = "",
    i = 0;
  const add = (part) => {
    if (TEXT_ELEMENTS.has(stack.at(-1)) && content.length < MAX_TEXT)
      content += part.slice(0, MAX_TEXT);
  };
  const local = (name) => name.slice(name.indexOf(":") + 1);
  const pop = () => {
    const name = stack.pop();
    close(name, stack.at(-1), content.trim());
    content = "";
  };
  for (;;) {
    const at = text.indexOf("<", i);
    if (at < 0) break;
    if (at > i) add(decodeEntities(text.slice(i, Math.min(at, i + MAX_TEXT))));
    const skip = (from, end) => {
      const found = text.indexOf(end, from);
      return found < 0 ? -1 : found + end.length;
    };
    if (text.startsWith("<!--", at)) i = skip(at + 4, "-->");
    else if (text.startsWith("<![CDATA[", at)) {
      i = skip(at + 9, "]]>");
      if (i > 0) add(text.slice(at + 9, i - 3));
    } else if (text.startsWith("<?", at)) i = skip(at + 2, "?>");
    else if (text.startsWith("<!", at)) {
      // A document type may hold its own declarations in brackets. They are
      // skipped as a whole, so nothing in a file can define an entity.
      i = skip(at, ">");
      if (i > 0 && text.slice(at, i).includes("[")) {
        i = skip(at, "]");
        if (i > 0) i = skip(i, ">");
      }
    } else if (text[at + 1] === "/") {
      const end = text.indexOf(">", at);
      if (end < 0) return false;
      const name = local(text.slice(at + 2, Math.min(end, at + 200)).trim()),
        level = stack.lastIndexOf(name);
      // Unclosed elements end with the one around them.
      if (level >= 0) while (stack.length > level) pop();
      i = end + 1;
    } else {
      const end = tagEnd(text, at + 1);
      if (end < 0) return false;
      const tag = text.slice(at + 1, Math.min(end, at + 4000)),
        name = local(tag.match(/^[^\s/>]*/)[0]);
      open(name, stack.at(-1), tag);
      if (stack.length >= MAX_DEPTH)
        throw Error(t("This GPX file is nested too deeply to be a recording."));
      stack.push(name);
      content = "";
      if (text[end - 1] === "/") pop();
      i = end + 1;
    }
    if (i <= 0) return false;
  }
  return !stack.length;
}

/* ------------------------------------------------------------- GPX values */
const TIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;
/** `{ ms, offset }` of a GPX time, or null. The standard asks for UTC, so a time
 * without a zone is read as UTC; a zone that is given is kept as local time. */
export function gpxTime(text) {
  const m = TIME.exec(text);
  if (!m) return null;
  const [year, month, day, hour, minute, second] = m
    .slice(1, 7)
    .map((part) => Number(part ?? 0));
  // Devices without a fix write the start of their own calendar.
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1)
    return null;
  if (hour > 23 || minute > 59 || second > 60) return null;
  const local = Date.UTC(year, month - 1, day, hour, minute, second);
  if (new Date(local).getUTCDate() !== day && hour < 23) return null;
  const zone = m[7] && !/z/i.test(m[7]) ? m[7].replace(":", "") : "",
    offset = zone
      ? (zone[0] === "-" ? -1 : 1) *
        (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(3)))
      : null;
  if (offset !== null && Math.abs(offset) > 840) return null;
  return { ms: local - (offset ?? 0) * MINUTE, offset };
}
/** Position of a point tag, or null. No fix is often written as 0, 0. */
function tagPosition(tag) {
  let lat = NaN,
    lng = NaN;
  for (const [, key, double, single] of tag.matchAll(
    /\s(lat|lon)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
  )) {
    const text = (double ?? single).trim(),
      value = text ? Number(text) : NaN;
    if (key === "lat") lat = value;
    else lng = value;
  }
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)
    ? { lat, lng }
    : null;
}
const cleanName = (text) =>
  text
    .replace(/[\p{Cc}\s]+/gu, " ")
    .trim()
    .slice(0, 160);

/** Other formats people try, by their outermost element. */
const OTHER_FORMATS = {
  kml: "KML",
  TrainingCenterDatabase: "TCX",
  html: "HTML",
  svg: "SVG",
};
/** The tracks, routes and waypoints of a GPX text, with their raw points. */
function readGpx(text) {
  const doc = {
    root: null,
    time: null,
    activity: "",
    tracks: [],
    waypoints: [],
    invalid: 0,
    points: 0,
    complete: true,
  };
  let track = null,
    point = null;
  const addPoint = (tag) => {
    const position = tagPosition(tag);
    if (!position) {
      doc.invalid++;
      return null;
    }
    if (++doc.points > MAX_RAW_POINTS)
      throw Error(
        t("This GPX file has too many points. Split it into smaller files."),
      );
    return { ...position, ms: NaN, offset: null };
  };
  const newTrack = (route) => {
    track = { route, name: "", type: "", segments: [] };
    doc.tracks.push(track);
  };
  doc.complete = readXml(text, {
    open(name, parent, tag) {
      if (doc.root === null) {
        doc.root = name;
        if (name !== "gpx")
          throw Error(
            OTHER_FORMATS[name]
              ? t(
                  "This is a {format} file. Roamframe reads GPX and Google Timeline JSON; most apps can export the same recording as GPX.",
                  { format: OTHER_FORMATS[name] },
                )
              : t(
                  "This XML file is not a GPX recording. Export the activity as GPX.",
                ),
          );
      }
      if (name === "trk" || name === "rte") newTrack(name === "rte");
      else if (name === "trkseg") track?.segments.push([]);
      else if (["trkpt", "rtept", "rpt"].includes(name) && track) {
        const added = addPoint(tag);
        // `rpt` is Garmin's shape of a route between two of its points.
        if (name !== "rpt") point = added;
        if (added) {
          if (!track.segments.length) track.segments.push([]);
          track.segments.at(-1).push(added);
        }
      } else if (name === "wpt") {
        point = addPoint(tag);
        if (point) doc.waypoints.push(Object.assign(point, { name: "" }));
      }
    },
    close(name, parent, content) {
      if (name === "trk" || name === "rte") track = null;
      else if (["trkpt", "rtept", "wpt"].includes(name)) point = null;
      else if (!content) return;
      else if (name === "time") {
        if (["trkpt", "rtept", "wpt"].includes(parent)) {
          const time = point && gpxTime(content);
          if (time) Object.assign(point, time);
        } else if (parent === "metadata" || parent === "gpx")
          doc.time ??= gpxTime(content);
      } else if (name === "name") {
        if ((parent === "trk" || parent === "rte") && track)
          track.name = cleanName(content);
        else if (parent === "wpt" && point) point.name = cleanName(content);
      } else if (name === "type") {
        if ((parent === "trk" || parent === "rte") && track)
          track.type = content;
      } else if (name.endsWith("activity") && parent === "extensions") {
        // OsmAnd keeps the activity in its extensions.
        if (track) track.type ||= content;
        else doc.activity ||= content;
      }
    },
  });
  if (doc.root === null)
    throw Error(t("This file is empty or not a GPX recording."));
  return doc;
}

/* ----------------------------------------------------------- travel modes */
/** The words apps use for an activity, and people for their tracks. The order
 * matters: a motorcycle is not a bicycle, and a "ski run" is no train. */
const MODE_WORDS = [
  ["flight", /\b(fly|flying|flights?|airplane|aeroplane|aircraft|flug)\b/],
  [
    "motorcycle",
    /\b(motor ?cycl\w*|motor ?bik\w*|moped|scooter|motocross|enduro|motorrad\w*|moto)\b/,
  ],
  ["tram", /\b(tram|streetcar|light rail|strassenbahn|straßenbahn)\b/],
  [
    "rail",
    /\b(trains?|rail|railway|subway|metro|underground|zugfahrt|bahnfahrt)\b/,
  ],
  ["bus", /\b(bus|busfahrt)\b/],
  [
    "boat",
    /\b(sail\w*|boat\w*|motorboat\w*|ferry|kayak\w*|canoe\w*|rowing|paddl\w*|yacht\w*|cruise|rafting|segel\w*|fähre|bateau|barco)\b/,
  ],
  [
    "cycle",
    /(cycling|bicycl|bik(e|ing)\b|\b(cycle|rides?|mtb|gravel|velo|vélo|bici|ciclismo|radtour|rad|radfahr\w*|fahrrad\w*|radln)\b)/,
  ],
  [
    "walk",
    /\b(walk\w*|hik\w*|run|running|trail ?running|jog\w*|trek\w*|mountaineer\w*|foot|pedestrian|climb\w*|snowshoe\w*|ski\w*|snowboard\w*|skat\w*|swim\w*|horse\w*|wander\w*|spaziergang|lauf|laufen|randonn\w*|rando|senderismo|caminata|marche)\b/,
  ],
  [
    "drive",
    /\b(driv(e|ing)|car|automotive|vehicle|taxi|road ?trip|offroad\w*|autofahrt|voiture|coche)\b/,
  ],
];
/** Strava's older exports write numbers instead of words. */
const STRAVA_TYPES = { 1: "cycle", 9: "walk" };
/** The travel mode an app's activity type or a track's name stands for. */
export function trackMode(text) {
  const words = String(text ?? "")
    .toLowerCase()
    .replace(/[_\-./]+/g, " ")
    .trim();
  return (
    STRAVA_TYPES[words] ??
    MODE_WORDS.find(([, pattern]) => pattern.test(words))?.[0] ??
    null
  );
}
/** Typical speeds in km/h: `[slowest, fastest]` a name must agree with, as a
 * name may also be a place, and `plan`, the pace of a planned route. */
const PACE = {
  walk: { range: [0, 16], plan: 4.5 },
  cycle: { range: [5, 45], plan: 18 },
  motorcycle: { range: [12, 180], plan: 60 },
  drive: { range: [12, 200], plan: 60 },
  bus: { range: [8, 130], plan: 50 },
  tram: { range: [5, 90], plan: 20 },
  rail: { range: [20, 330], plan: 90 },
  boat: { range: [0, 90], plan: 15 },
  flight: { range: [150, 1200], plan: 700 },
};
/** Labels `travelMode` understands. */
const LABELS = {
  walk: "WALKING",
  cycle: "CYCLING",
  motorcycle: "MOTORCYCLING",
  drive: "DRIVING",
  bus: "IN_BUS",
  tram: "IN_TRAM",
  rail: "IN_TRAIN",
  boat: "BOATING",
  flight: "FLYING",
};
/** Speeds between samples about a minute apart: single fixes are too noisy. */
function paceSamples(points) {
  const samples = [];
  let from = points[0];
  for (const p of points)
    if (p.ms - from.ms >= MINUTE) {
      const km = haversineKm(from, p);
      samples.push({ from, to: p, km, speed: km / ((p.ms - from.ms) / 36e5) });
      from = p;
    }
  return samples;
}
const quantile = (sorted, share) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
/** Labelled spans of one recorded track: by its type, by its name when the
 * speed agrees, else only what the speed alone makes unmistakable. Everything
 * in doubt stays unlabelled and is drawn as the journey's car. */
function trackSpans(points, { type, name }) {
  if (points.length < 2) return [];
  const whole = (mode) => [{ mode, from: points[0], to: points.at(-1) }],
    typed = trackMode(type);
  if (typed) return whole(typed);
  const samples = paceSamples(points),
    moving = samples
      .map((s) => s.speed)
      .filter((speed) => speed > 1)
      .sort((a, b) => a - b),
    named = trackMode(name);
  if (!moving.length) return named ? whole(named) : [];
  const typical = quantile(moving, 0.5),
    fastest = quantile(moving, 0.97);
  if (named) {
    const [low, high] = PACE[named].range;
    if (typical >= low && typical <= high) return whole(named);
  }
  if (moving.length >= 10 && typical < 7 && fastest < 11) return whole("walk");
  // Cruising faster than any train; climb and descent belong to the flight.
  const spans = [];
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].speed < 380) continue;
    let first = i,
      last = i;
    while (first > 0 && samples[first - 1].speed > 130) first--;
    while (last < samples.length - 1 && samples[last + 1].speed > 130) last++;
    const km = samples.slice(first, last + 1).reduce((sum, s) => sum + s.km, 0);
    if (km >= 100)
      spans.push({
        mode: "flight",
        from: samples[first].from,
        to: samples[last].to,
      });
    i = last;
  }
  return spans;
}
/** One activity from start to finish: a break between two parts of a hike must
 * not be drawn as a drive of a few metres. */
function joinSpans(spans) {
  const joined = [];
  for (const span of spans.sort((a, b) => a.from.ms - b.from.ms)) {
    const last = joined.at(-1);
    if (last && last.mode === span.mode) {
      const km = haversineKm(last.to, span.from),
        hours = (span.from.ms - last.to.ms) / 36e5;
      if (
        hours <= 18 &&
        (km < 1 || km <= Math.max(0, hours) * PACE[span.mode].range[1])
      ) {
        if (span.to.ms > last.to.ms) last.to = span.to;
        continue;
      }
    }
    joined.push({ ...span });
  }
  return joined;
}

/* --------------------------------------------------------------- geometry */
/** Metres east and north of `origin`; exact enough within a few kilometres. */
function planar(origin) {
  const north = 111195,
    east = north * Math.cos((origin.lat * Math.PI) / 180);
  return (p) => [(p.lng - origin.lng) * east, (p.lat - origin.lat) * north];
}
/** Distance in metres from the origin of `project` to the line a–b, and the
 * share of the line where it comes closest. */
function lineDistance([ax, ay], [bx, by], [x, y] = [0, 0]) {
  const dx = bx - ax,
    dy = by - ay,
    length = dx * dx + dy * dy,
    share = length
      ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length))
      : 0;
  return {
    share,
    metres: Math.hypot(ax + share * dx - x, ay + share * dy - y),
  };
}
/** Mark the points between `first` and `last` that a line within the tolerance
 * needs (Douglas–Peucker, on short pieces so that no input makes it slow). */
function markShape(points, first, last, keep) {
  const PIECE = 1000;
  for (let start = first; start < last; start += PIECE) {
    const end = Math.min(last, start + PIECE),
      project = planar(points[start]),
      flat = points.slice(start, end + 1).map(project),
      open = [[0, end - start]];
    keep[start] = keep[end] = 1;
    while (open.length) {
      const [a, b] = open.pop();
      let far = 0,
        index = -1;
      for (let i = a + 1; i < b; i++) {
        const { metres } = lineDistance(flat[a], flat[b], flat[i]);
        if (metres > far) {
          far = metres;
          index = i;
        }
      }
      if (far <= TRACK_TOLERANCE_M) continue;
      keep[start + index] = 1;
      open.push([a, index], [index, b]);
    }
  }
}
/** The recorded points a film needs: the shape of the track, a sample every
 * minute, and only the first and last point of a pause. */
export function thinTrack(points, pauses = []) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length),
    last = points.length - 1;
  let from = 0;
  for (const pause of [...pauses, { first: last, last }]) {
    if (pause.first > from) markShape(points, from, pause.first, keep);
    keep[from] = keep[pause.first] = keep[pause.last] = 1;
    from = pause.last;
  }
  const thinned = [];
  let pause = 0;
  for (let i = 0; i <= last; i++) {
    while (pauses[pause]?.last <= i) pause++;
    const paused = pauses[pause]?.first < i,
      late =
        i < last &&
        points[i + 1].ms - (thinned.at(-1)?.ms ?? -Infinity) >
          TRACK_MAX_GAP_S * 1000;
    if (keep[i] || (late && !paused)) thinned.push(points[i]);
  }
  return thinned;
}
/** Stops of a recording: at least `PAUSE_MINUTES` within `PAUSE_RADIUS_M`. Also
 * finds the pause of a device that stops recording while nobody moves. */
export function findPauses(points) {
  const pauses = [];
  for (let i = 0; i < points.length - 1;) {
    const project = planar(points[i]);
    let j = i + 1;
    for (; j < points.length; j++) {
      const [x, y] = project(points[j]);
      if (
        x * x + y * y > PAUSE_RADIUS_M ** 2 ||
        points[j].ms - points[j - 1].ms > PAUSE_MAX_GAP_MS
      )
        break;
    }
    const minutes = (points[j - 1].ms - points[i].ms) / MINUTE;
    if (minutes < PAUSE_MINUTES) {
      // Start again a little later. Trying every second of a dense track
      // would only find the same pause.
      const next = points[i].ms + 15000;
      do i++;
      while (i < points.length - 1 && points[i].ms < next);
      continue;
    }
    // Where the time was spent, not where the points are: the last steps
    // towards the place are inside the circle too.
    let lat = 0,
      lng = 0,
      total = 0;
    for (let k = i; k < j; k++) {
      const spent =
        (points[Math.min(k + 1, j - 1)].ms - points[Math.max(k - 1, i)].ms) / 2;
      lat += points[k].lat * spent;
      lng += points[k].lng * spent;
      total += spent;
    }
    const centre = { lat: lat / total, lng: lng / total },
      near = (p) => haversineKm(p, centre) * 1000 < PAUSE_RADIUS_M / 3;
    let first = i,
      last = j - 1;
    while (first < last && !near(points[first])) first++;
    while (last > first && !near(points[last])) last--;
    if (points[last].ms - points[first].ms < PAUSE_MINUTES * MINUTE) {
      first = i;
      last = j - 1;
    }
    const previous = pauses.at(-1);
    // One stray fix does not make two stops out of one.
    if (
      previous &&
      points[first].ms - points[previous.last].ms < 5 * MINUTE &&
      haversineKm(previous, centre) * 1000 < PAUSE_RADIUS_M
    )
      previous.last = last;
    else pauses.push({ ...centre, first, last, name: "" });
    i = j;
  }
  return pauses;
}

/* ------------------------------------------------------------- the import */
/** Times for the points of a segment. Single missing ones follow from their
 * neighbours; without two different times there is nothing to go by. */
function timedPoints(points) {
  const timed = points.filter((p) => Number.isFinite(p.ms));
  if (timed.length === points.length && points.length === 1) return points;
  const distinct = timed.some((p) => p.ms !== timed[0].ms);
  if (!distinct) return null;
  if (timed.length === points.length) return points;
  const result = [];
  let previous = null,
    waiting = [];
  for (const p of points) {
    if (!Number.isFinite(p.ms)) {
      if (previous) waiting.push(p);
      continue;
    }
    if (waiting.length) {
      const path = [previous, ...waiting, p],
        reached = [0];
      for (let i = 1; i < path.length; i++)
        reached.push(reached[i - 1] + haversineKm(path[i - 1], path[i]));
      waiting.forEach((w, i) => {
        const share = reached.at(-1)
          ? reached[i + 1] / reached.at(-1)
          : (i + 1) / (waiting.length + 1);
        w.ms = Math.round(previous.ms + share * (p.ms - previous.ms));
        w.offset = p.offset;
        result.push(w);
      });
      waiting = [];
    }
    result.push(p);
    previous = p;
  }
  return result;
}
/** Give a planned route evenly spaced times, from nine in the morning. */
function planTimes(points, mode, date, offsetAt) {
  const reached = [0];
  for (let i = 1; i < points.length; i++)
    reached.push(reached[i - 1] + haversineKm(points[i - 1], points[i]));
  const nine = Date.parse(`${date}T09:00:00Z`),
    start = nine - offsetAt(nine) * MINUTE,
    km = reached.at(-1),
    // Everything fits into one day, however long the route is.
    hours = Math.min(12, Math.max(0.25, km / (PACE[mode]?.plan ?? 60)));
  points.forEach((p, i) => {
    p.ms = start + Math.round((km ? reached[i] / km : 0) * hours * 3600) * 1000;
    p.offset = null;
  });
}
/** Where a waypoint belongs on the track: `{ ms, pause? }`, or null when the
 * track does not pass it. */
function placeWaypoint(waypoint, points, pauses) {
  if (Number.isFinite(waypoint.ms)) {
    // The time counts only while the track was there; many waypoints carry
    // the date on which somebody saved them.
    let low = 0,
      high = points.length - 1;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (points[middle].ms < waypoint.ms) low = middle + 1;
      else high = middle;
    }
    const near = [points[low - 1], points[low]].filter(Boolean);
    if (
      near.some(
        (p) =>
          Math.abs(p.ms - waypoint.ms) < 30 * MINUTE &&
          haversineKm(p, waypoint) < 1,
      )
    )
      return {
        ms: waypoint.ms,
        pause: pauses.find(
          (pause) =>
            haversineKm(pause, waypoint) * 1000 <= WAYPOINT_M &&
            waypoint.ms >= points[pause.first].ms - 10 * MINUTE &&
            waypoint.ms <= points[pause.last].ms + 10 * MINUTE,
        ),
      };
  }
  const pause = pauses
    .filter((p) => haversineKm(p, waypoint) * 1000 <= WAYPOINT_M)
    .sort(
      (a, b) =>
        points[b.last].ms -
        points[b.first].ms -
        (points[a.last].ms - points[a.first].ms),
    )[0];
  if (pause) return { ms: points[pause.first].ms, pause };
  const project = planar(waypoint),
    reach = WAYPOINT_M / 111195;
  let best = null;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[i + 1] ?? a;
    if (
      Math.min(a.lat, b.lat) > waypoint.lat + reach ||
      Math.max(a.lat, b.lat) < waypoint.lat - reach
    )
      continue;
    const { metres, share } = lineDistance(project(a), project(b));
    if (metres <= WAYPOINT_M && !(best?.metres <= metres))
      best = { metres, ms: Math.round(a.ms + share * (b.ms - a.ms)) };
  }
  return best;
}
/** Read a GPX file into `{ days, warnings, stats }`, like `parseTimeline`.
 *
 * GPX times are UTC. `offsetAt(ms)` returns the minutes that local time is
 * ahead of UTC at that moment; by default, those of this device. `stats.planned`
 * is the date given to a planned route, which has no times of its own: the date
 * of the file, else that of `now`, moved on to the first one not in `taken`. */
export function parseGpx(
  text,
  { offsetAt = deviceOffset, now = Date.now(), taken = new Set() } = {},
) {
  if (text.length > limits.bytes)
    throw Error(
      t("This GPX file exceeds the 50 MiB import limit. Use a smaller file."),
    );
  const doc = readGpx(text),
    builder = journeyBuilder(),
    { counts } = builder,
    localTime = (ms, offset = null) =>
      withOffset(ms, offset ?? offsetAt(ms)).replace(".000", "");
  counts.records = doc.tracks.length + doc.waypoints.length;
  counts.invalid = doc.invalid;

  // Recorded tracks count; plans are used only when a file holds nothing else.
  const recorded = [],
    plans = [];
  for (const track of doc.tracks)
    for (const segment of track.segments) {
      if (!segment.length) continue;
      const points = timedPoints(segment);
      if (points) {
        counts.missingTimes += segment.length - points.length;
        recorded.push({ track, points });
      } else plans.push({ track, points: segment });
    }
  let planned = null,
    planMode = null,
    used = recorded;
  if (!recorded.length && plans.some(({ points }) => points.length > 1)) {
    // A route is often saved next to a denser track of the same way.
    used = plans.some(({ track }) => !track.route)
      ? plans.filter(({ track }) => !track.route)
      : plans;
    const points = used.flatMap((plan) => plan.points),
      own = points.find((p) => Number.isFinite(p.ms)) ?? doc.time,
      day = (ms) => localTime(ms).slice(0, 10);
    planned = day(own?.ms ?? now);
    while (taken.has(planned))
      planned = new Date(Date.parse(planned) + 864e5)
        .toISOString()
        .slice(0, 10);
    const { type, name } = used[0].track;
    planMode = trackMode(type) ?? trackMode(doc.activity) ?? trackMode(name);
    planTimes(points, planMode, planned, offsetAt);
  }
  used.sort((a, b) => a.points[0].ms - b.points[0].ms);
  const points = used.flatMap((part) => part.points);
  // Parts of one recording follow each other; two devices may overlap.
  if (points.some((p, i) => i && p.ms < points[i - 1].ms))
    points.sort((a, b) => a.ms - b.ms);

  const pauses = planned ? [] : findPauses(points),
    waypoints = doc.waypoints.filter((w) => w.name),
    placed = [];
  let away = Math.max(0, waypoints.length - MAX_WAYPOINTS);
  for (const waypoint of waypoints.slice(0, MAX_WAYPOINTS)) {
    const place = points.length
      ? placeWaypoint(waypoint, points, pauses)
      : Number.isFinite(waypoint.ms)
        ? { ms: waypoint.ms }
        : null;
    if (!place) away++;
    else if (place.pause && !place.pause.name) {
      place.pause.name = waypoint.name;
      placed.push({ date: localTime(place.ms).slice(0, 10) });
    } else
      placed.push({
        date: localTime(place.ms, waypoint.offset).slice(0, 10),
        ms: place.ms,
        waypoint,
      });
  }
  if (!points.length && !placed.length)
    throw Error(
      waypoints.length
        ? t(
            "This GPX file holds only places without times. Export a recorded track or a route.",
          )
        : t("This GPX file contains no track, route or waypoint."),
    );

  const perDay = new Map();
  for (const { date } of placed) perDay.set(date, (perDay.get(date) ?? 0) + 1);
  // Named by hand: such a stop belongs in the story, however short it was.
  const chosen = (date) => (perDay.get(date) ?? 0) <= STORY_WAYPOINTS || null,
    micro = (degrees) => Math.round(degrees * 1e6) / 1e6,
    position = (p) => ({ lat: micro(p.lat), lng: micro(p.lng) });
  for (const pause of pauses) {
    const from = points[pause.first],
      start = localTime(from.ms, from.offset);
    builder.stop(
      position(pause),
      start,
      localTime(points[pause.last].ms, from.offset),
      pause.name,
      undefined,
      false,
      pause.name ? chosen(start.slice(0, 10)) : null,
    );
  }
  for (const { date, ms, waypoint } of placed) {
    if (!waypoint) continue;
    const time = localTime(ms, waypoint.offset);
    // Without a track, the places themselves are the route.
    builder.stop(
      position(waypoint),
      time,
      time,
      waypoint.name,
      0,
      !points.length,
      chosen(date),
    );
  }
  const thinned = thinTrack(points, pauses);
  for (const p of thinned)
    builder.point(position(p), localTime(p.ms, p.offset));
  const spans = planned
    ? planMode
      ? [{ mode: planMode, from: points[0], to: points.at(-1) }]
      : []
    : used.flatMap(({ track, points }) =>
        trackSpans(points, {
          type: track.type || doc.activity,
          name: track.name,
        }),
      );
  for (const { mode, from, to } of joinSpans(spans)) {
    // Labels belong to the day on which they start.
    for (let start = from.ms; start < to.ms;) {
      const local = localTime(start, from.offset),
        midnight =
          Date.parse(`${local.slice(0, 10)}T00:00:00Z`) +
          864e5 -
          (from.offset ?? offsetAt(start)) * MINUTE,
        end = Math.min(to.ms, midnight);
      builder.activity(LABELS[mode], local, localTime(end, from.offset));
      start = Math.max(end, start + MINUTE);
    }
  }
  const days = builder.finish();

  const stats = {
    ...counts,
    planned,
    pauses: pauses.length,
    thinned: points.length - thinned.length,
    away,
    unusedPlans:
      recorded.length > 0 &&
      plans.some(
        ({ points }) =>
          points.length > 1 && points.every((p) => !Number.isFinite(p.ms)),
      ),
    cut: !doc.complete,
  };
  return { days, warnings: gpxNotes([stats]), stats };
}
/** What there is to say about the import of these files, from their `stats`:
 * once for all of them, as a tour may well consist of twenty. */
export function gpxNotes(files) {
  const sum = (key) => files.reduce((total, stats) => total + stats[key], 0),
    some = (key) => files.some((stats) => stats[key]),
    count = (key, one, many) => sum(key) && tn(sum(key), one, many);
  return [
    files.some((stats) => !stats.planned) &&
      t(
        "GPX files store times in UTC. Days and arrival times follow the time zone of this device.",
      ),
    some("cut") &&
      t(
        "A GPX file ends early, probably because its recording was interrupted. Everything before that was read.",
      ),
    some("unusedPlans") &&
      t(
        "Planned routes without times were left out, because the same file holds a recording.",
      ),
    some("thinned") &&
      t(
        "Closely spaced GPX points were thinned out; every track keeps its shape within {n} metres.",
        { n: TRACK_TOLERANCE_M },
      ),
    count(
      "pauses",
      "{n} pause of ten minutes or more became an editable stop.",
      "{n} pauses of ten minutes or more became editable stops.",
    ),
    count(
      "away",
      "{n} waypoint away from the track was left out.",
      "{n} waypoints away from the track were left out.",
    ),
    count(
      "invalid",
      "{n} GPX point without a valid position was left out.",
      "{n} GPX points without a valid position were left out.",
    ),
    count(
      "missingTimes",
      "{n} GPX point without a time was left out.",
      "{n} GPX points without a time were left out.",
    ),
  ].filter(Boolean);
}

/* ---------------------------------------------------- tracks and Timeline */
/** Time spans in which a day's samples follow each other closely. */
function coveredSpans(trace) {
  const spans = [];
  for (let i = 1; i < trace.length; i++) {
    const start = Date.parse(trace[i - 1].time),
      end = Date.parse(trace[i].time);
    if (
      end - start > 2 * TRACK_MAX_GAP_S * 1000 &&
      haversineKm(trace[i - 1], trace[i]) * 1000 > PAUSE_RADIUS_M
    )
      continue;
    if (spans.at(-1)?.end === start) spans.at(-1).end = end;
    else spans.push({ start, end });
  }
  return spans;
}
/** `days` without what `tracks`, days from GPX recordings, know better. Timeline
 * samples the same walk every few minutes and up to a hundred metres off:
 * between the points of a dense track they would only pull the line away from
 * the path. The track replaces them while it runs, and so do its labels. */
export function clearCovered(days, tracks) {
  const byDate = new Map(tracks.map((day) => [day.date, day]));
  return days.map((day) => {
    const track = byDate.get(day.date);
    if (!track) return day;
    const spans = coveredSpans(track.trace),
      covered = (ms) => spans.some((s) => ms > s.start && ms < s.end),
      labelled = (ms) =>
        track.activities.some(
          (a) => ms >= Date.parse(a.start) && ms <= Date.parse(a.end),
        );
    return {
      ...day,
      trace: day.trace.filter((p) => !covered(Date.parse(p.time))),
      activities: (day.activities ?? []).filter(
        (a) => !labelled((Date.parse(a.start) + Date.parse(a.end)) / 2),
      ),
    };
  });
}
/** Merge `tracks`, days from GPX recordings, into `days`. */
export function mergeTracks(days, tracks) {
  const recorded = new Set(tracks.map((day) => day.date)),
    known = new Map(days.map((day) => [day.date, day]));
  const dense = tracks.map((day) => {
    const visits = known.get(day.date)?.stops ?? [];
    if (!visits.length) return day;
    // Timeline knows more about a visit than a pause without a name.
    return {
      ...day,
      stops: day.stops.filter(
        (stop) =>
          !isNeutralStopName(stop.name) ||
          !stop.durationMinutes ||
          !visits.some((visit) => {
            const start = Date.parse(stop.arrival),
              from = Date.parse(visit.arrival);
            return (
              from < start + stop.durationMinutes * MINUTE &&
              from + visit.durationMinutes * MINUTE > start &&
              haversineKm(stop, visit) < 0.3
            );
          }),
      ),
    };
  });
  return mergeDays(clearCovered(days, tracks), dense).map((day) => {
    if (!recorded.has(day.date) || !known.has(day.date)) return day;
    // The start of one recording is no longer the start of the day.
    const ends = [day.trace[0]?.time, day.trace.at(-1)?.time];
    return {
      ...day,
      stops: day.stops.filter(
        (stop) =>
          !["Day start", "Day end"].includes(stop.name) ||
          stop.durationMinutes ||
          ends.some((time) => Date.parse(time) === Date.parse(stop.arrival)),
      ),
    };
  });
}
