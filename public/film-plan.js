import { filmDays, isNeutralStopName, isStopIncluded } from "./model.js";
import { endingLayout, overnightStays } from "./trip-stats.js";
import { activityIndex, classifyJourney, withoutSpikes } from "./journey.js";
import { supportsCountryContext } from "./map-provider.js";
import { vehicleLength } from "./film-style.js";

/** Geometry and deterministic editing-independent pacing for the map film.
 * prepareFilm is intentionally explicit: rebuild it after an edit, then reuse
 * the returned plan for all preview/export frames. Source trace arrays and
 * marker objects are never changed by this module.
 */
export const MERCATOR_LAT_LIMIT = 85.0511287798066;
const EARTH_KM = 6371.0088;
/** The car turns at most this fast (radians per second): quick enough for any
 * bend at any zoom, never a snap. */
export const MAX_CAR_TURN_RATE = (600 * Math.PI) / 180;
/** Seconds over which the car's heading settles on its target. */
const HEADING_SETTLE = 0.06;
/** The close-follow camera's lead direction turns at most this fast. */
const CAMERA_TURN_RATE = (90 * Math.PI) / 180;
/** The car points at the route this many car lengths ahead at
 * carHeading 100 (follows the road exactly); each step of HEADING_STEP below
 * doubles the distance, and 0 points at the next stop. */
const HEADING_NEAREST = 0.6;
const HEADING_STEP = 14;
const MAX_HEADING_SPREAD = (75 * Math.PI) / 180;
const MOTION_HZ = 120;
const EPSILON = 1e-10;
/** Route stroke per connection: recorded or road-filled travel, an unbridged
 * recording gap, a flight, or a walk. */
export const ROUTE_STYLE = Object.freeze({
  solid: 0,
  gap: 1,
  flight: 2,
  walk: 3,
});
/** A flight crosses its distance faster than the road: it takes this share of
 * the film time the same distance would take on the ground. */
const FLIGHT_PACE = 0.3;
/** Below this average pause per story stop the whole film drives through its
 * stops without halting; shorter pauses only read as a stutter. */
const MIN_DWELL = 0.06;
/** Share of film movement split evenly between days; the rest follows
 * distance. A film that pauses at its stops tells the trip day by day, one
 * equal chapter each. A continuous drive (many days or stops for its length)
 * follows distance, so rest days pass quickly and long driving days get the
 * time they need. */
const EVEN_DAY_SHARE = Object.freeze({ pausing: 1, continuous: 0.25 });
/** Gaussian camera-zoom smoothing (seconds) removes brief zoom pumping. */
const ZOOM_SMOOTHING = 0.22;
/** The smooth camera follows the smoothest path near the car's path: its
 * time constant (seconds) sets how much GPS wiggle and road zigzag it ignores.
 * It aims where the car will be a moment later, which leaves room ahead. */
const CAMERA_SMOOTHING = 0.35;
const CAMERA_LOOKAHEAD = 0.3;
/** The car stays within this share of the short frame side from the centre;
 * the path bends early and smoothly to keep it there, and a hard limit at the
 * zoom actually shown is the last resort. */
const CAMERA_SAFE = 0.26;
/** Room ahead of the car, at most this share of the short frame side. */
const CAMERA_LEAD = 0.1;
const CAMERA_LIMIT = 0.4;
/** A walk or flight shorter than this on screen keeps the car icon. */
const MIN_MODE_SECONDS = 0.3;
/** A continuous film opens on its departure city this many zoom levels closer
 * than the drive (never closer than the selected stop close-up), then widens
 * while the car pulls away. */
const LAUNCH_DEPTH = 4;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};
const journeyEase = (value) => {
  const t = clamp(value, 0, 1);
  // Zero velocity and acceleration at stops keep deeper city zooms calm.
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const rad = (degrees) => (degrees * Math.PI) / 180;
const unwrap = (lng, reference) =>
  reference === null ? lng : lng + 360 * Math.round((reference - lng) / 360);

export function mercatorProject(position, zoom = 0, tileSize = 512) {
  const lat = rad(clamp(position.lat, -MERCATOR_LAT_LIMIT, MERCATOR_LAT_LIMIT));
  const scale = tileSize * 2 ** zoom;
  return {
    x: ((position.lng + 180) / 360) * scale,
    y: ((1 - Math.log(Math.tan(Math.PI / 4 + lat / 2)) / Math.PI) / 2) * scale,
  };
}

export function mercatorUnproject(point, zoom = 0, tileSize = 512) {
  const scale = tileSize * 2 ** zoom;
  return {
    lng: (point.x / scale) * 360 - 180,
    lat:
      (Math.atan(Math.sinh(Math.PI * (1 - (2 * point.y) / scale))) * 180) /
      Math.PI,
  };
}

function km(a, b) {
  const lat1 = rad(a[1]),
    lat2 = rad(b[1]);
  const deltaLat = lat2 - lat1,
    deltaLng = rad(b[0] - a[0]);
  const q =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return EARTH_KM * 2 * Math.atan2(Math.sqrt(q), Math.sqrt(Math.max(0, 1 - q)));
}

function extend(bounds, position) {
  bounds.minLat = Math.min(bounds.minLat, position.lat);
  bounds.maxLat = Math.max(bounds.maxLat, position.lat);
  bounds.minLng = Math.min(bounds.minLng, position.lng);
  bounds.maxLng = Math.max(bounds.maxLng, position.lng);
}
const newBounds = () => ({
  minLat: Infinity,
  maxLat: -Infinity,
  minLng: Infinity,
  maxLng: -Infinity,
});
const validBounds = (bounds) => Number.isFinite(bounds.minLat);
const centerOf = (bounds) => ({
  lat: (bounds.minLat + bounds.maxLat) / 2,
  lng: (bounds.minLng + bounds.maxLng) / 2,
});

export function fitZoom(bounds, width, height, padding = 0.18) {
  if (!validBounds(bounds)) return 2;
  const a = mercatorProject({ lat: bounds.minLat, lng: bounds.minLng });
  const b = mercatorProject({ lat: bounds.maxLat, lng: bounds.maxLng });
  const availableWidth = Math.max(1, width * (1 - 2 * padding));
  const availableHeight = Math.max(1, height * (1 - 2 * padding));
  return Math.log2(
    Math.min(
      availableWidth / Math.max(1e-8, Math.abs(b.x - a.x)),
      availableHeight / Math.max(1e-8, Math.abs(b.y - a.y)),
    ),
  );
}

function lowerBound(values, target) {
  let low = 0,
    high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (values[middle] < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Sample only the supplied coordinate polyline; no road routing is invented. */
export function sampleRoute(day, progress) {
  const n = day.coordinates.length;
  if (!n)
    return {
      position: null,
      sampleIndex: 0,
      nextIndex: 0,
      sampleFraction: 0,
      bearing: 0,
      gap: false,
    };
  if (n === 1 || day.distanceKm <= EPSILON) {
    const index = progress >= 1 ? n - 1 : 0;
    const point = day.coordinates[index];
    return {
      position: { lng: point[0], lat: point[1] },
      sampleIndex: index,
      nextIndex: index,
      sampleFraction: 0,
      bearing: day.bearings[0] || 0,
      gap: false,
    };
  }
  if (progress >= 1) {
    const point = day.coordinates[n - 1];
    return {
      position: { lng: point[0], lat: point[1] },
      sampleIndex: n - 2,
      nextIndex: n - 1,
      sampleFraction: 1,
      bearing: day.bearings[n - 2],
      gap: !!day.gaps[n - 2],
    };
  }
  const distance = day.distanceKm * clamp(progress, 0, 1);
  const nextIndex = clamp(lowerBound(day.cumulative, distance), 1, n - 1);
  const sampleIndex = nextIndex - 1;
  const length = day.cumulative[nextIndex] - day.cumulative[sampleIndex];
  const fraction =
    length <= EPSILON
      ? progress >= 1
        ? 1
        : 0
      : clamp((distance - day.cumulative[sampleIndex]) / length, 0, 1);
  const a = day.coordinates[sampleIndex],
    b = day.coordinates[nextIndex];
  return {
    position: {
      lat: mix(a[1], b[1], fraction),
      lng: mix(a[0], b[0], fraction),
    },
    sampleIndex,
    nextIndex,
    sampleFraction: fraction,
    bearing: day.bearings[sampleIndex],
    gap: !!day.gaps[sampleIndex],
  };
}

function progressAtArrival(day, stop) {
  if (day.coordinates.length < 2 || day.distanceKm <= EPSILON) return 0;
  const arrival = Date.parse(stop.arrival);
  if (Number.isFinite(arrival) && day.hasValidTimes) {
    if (day.timesOrdered) {
      if (arrival <= day.times[0]) return 0;
      if (arrival >= day.times.at(-1)) return 1;
      const next = clamp(
          lowerBound(day.times, arrival),
          1,
          day.times.length - 1,
        ),
        before = next - 1;
      const delta = day.times[next] - day.times[before];
      const fraction =
        delta > 0 ? clamp((arrival - day.times[before]) / delta, 0, 1) : 0;
      return (
        mix(day.cumulative[before], day.cumulative[next], fraction) /
        day.distanceKm
      );
    }
    // A hand-written backup might contain nonchronological samples. Keep the
    // provided route order and use its nearest actual timestamp, never reorder it.
    let best = 0,
      difference = Infinity;
    for (let i = 0; i < day.times.length; i++) {
      const d = Math.abs(day.times[i] - arrival);
      if (d < difference) {
        best = i;
        difference = d;
      }
    }
    return day.cumulative[best] / day.distanceKm;
  }
  let nearest = 0,
    distance = Infinity;
  const location = [stop.lng, stop.lat];
  for (let i = 0; i < day.coordinates.length; i++) {
    const d = km(location, day.coordinates[i]);
    if (d < distance) {
      distance = d;
      nearest = i;
    }
  }
  return day.cumulative[nearest] / day.distanceKm;
}

function boundsBetween(day, from, to) {
  const bounds = newBounds();
  const first = sampleRoute(day, from),
    last = sampleRoute(day, to);
  if (!first.position) return bounds;
  extend(bounds, first.position);
  extend(bounds, last.position);
  for (let i = first.nextIndex; i <= last.sampleIndex; i++) {
    const point = day.coordinates[i];
    if (point) extend(bounds, { lng: point[0], lat: point[1] });
  }
  return bounds;
}

/** Film seconds over which the car changes speed around a stop with custom
 * timing, at most this share of the travel segment on each side. */
const RAMP_SECONDS = 0.8;
const RAMP_SHARE = 0.45;
const PROFILE_SAMPLES = 256;
/** At most this share of the film's movement may stand still at stops. */
const MAX_PAUSE_SHARE = 0.6;

/** Cumulative route progress over a travel segment whose speed falls to
 * `from.speed` and `to.speed` (relative to its cruising speed) at its two
 * ends, with each stop's ramp shape. Null when the speed stays constant. */
function speedProfile(from, to, duration) {
  if (from.speed >= 1 && to.speed >= 1) return null;
  const zone = Math.min(RAMP_SHARE, RAMP_SECONDS / Math.max(EPSILON, duration)),
    side = (spec, distance) => {
      if (spec.speed >= 1) return 1;
      // An abrupt halt drives at full speed right up to the stop.
      if (spec.ramp === "abrupt")
        return spec.speed > 0 && distance < zone ? spec.speed : 1;
      const t = clamp(distance / zone, 0, 1);
      return mix(spec.speed, 1, spec.ramp === "linear" ? t : smooth(t));
    },
    values = new Float64Array(PROFILE_SAMPLES + 1);
  let sum = 0;
  for (let k = 1; k <= PROFILE_SAMPLES; k++) {
    const u = (k - 0.5) / PROFILE_SAMPLES;
    sum += Math.min(side(from, u), side(to, 1 - u));
    values[k] = sum;
  }
  for (let k = 1; k <= PROFILE_SAMPLES; k++) values[k] /= sum;
  return values;
}

function paceDay(
  day,
  duration,
  { first = true, last = true, pause = true, timing = null } = {},
) {
  const groups = stopGroups(day);
  if (day.distanceKm <= EPSILON) {
    const entries = groups.flatMap((g) => g.entries);
    // A continuous film never halts for a close-up: a day without movement
    // keeps the car parked at the travel zoom of its neighbouring days.
    day.passThrough = !pause;
    day.segments = [
      {
        type: groups.length && pause ? "stop" : "travel",
        start: 0,
        duration,
        from: 0,
        to: 1,
        entries,
        fromEntries: entries,
        toEntries: [],
        bounds: day.bounds,
        easeIn: pause,
        easeOut: pause,
      },
    ];
    return;
  }
  if (timing) {
    paceCustom(day, duration, groups, { first, last, pause, timing });
    return;
  }
  const stopBudget = Math.min(duration * 0.16, groups.length * 0.18);
  // A film with time to spare pauses briefly at each story stop. When stops
  // would only flicker (see storyPauses), the car drives through: markers and
  // labels still appear, and consecutive days join into one continuous drive.
  const dwell = pause && groups.length ? stopBudget / groups.length : 0,
    travelBudget = duration - dwell * groups.length;
  day.passThrough = dwell === 0;
  const anchors = [{ progress: 0, entries: [] }];
  for (const group of groups) {
    if (group.progress < 1e-7) anchors[0].entries.push(...group.entries);
    else anchors.push(group);
  }
  if (anchors.at(-1).progress < 1 - 1e-7)
    anchors.push({ progress: 1, entries: [] });
  else anchors.at(-1).progress = 1;
  const segments = [];
  let cursor = 0,
    previous = anchors[0];
  const pauses = (anchor) => dwell > 0 && anchor.entries.length > 0;
  if (pauses(previous)) {
    segments.push({
      type: "stop",
      start: cursor,
      duration: dwell,
      from: 0,
      to: 0,
      entries: previous.entries,
      bounds: boundsBetween(day, 0, 0),
    });
    cursor += dwell;
  }
  for (let i = 1; i < anchors.length; i++) {
    const anchor = anchors[i],
      travel = travelBudget * Math.max(0, anchor.progress - previous.progress);
    if (travel > 0) {
      segments.push({
        type: "travel",
        start: cursor,
        duration: travel,
        from: previous.progress,
        to: anchor.progress,
        fromEntries: previous.entries,
        toEntries: anchor.entries,
        bounds: boundsBetween(day, previous.progress, anchor.progress),
        // The car slows to a halt only where it pauses, and at the very start
        // and end of a pausing film. Elsewhere speed carries through the
        // joint; a continuous film starts and stops on its drive clock.
        easeIn: pauses(previous) || (i === 1 && first && pause),
        easeOut: pauses(anchor) || (i === anchors.length - 1 && last && pause),
      });
      cursor += travel;
    }
    if (pauses(anchor)) {
      segments.push({
        type: "stop",
        start: cursor,
        duration: dwell,
        from: anchor.progress,
        to: anchor.progress,
        entries: anchor.entries,
        bounds: boundsBetween(day, anchor.progress, anchor.progress),
      });
      cursor += dwell;
    }
    previous = anchor;
  }
  // Floating point accumulation must not leave a blank/slightly shorter tail.
  if (segments.length) segments.at(-1).duration += duration - cursor;
  day.segments = segments;
}

/** Anchors of a day's travel: its start, every stop group, and its end. */
function dayAnchors(groups) {
  const anchors = [{ progress: 0, entries: [] }];
  for (const group of groups) {
    if (group.progress < 1e-7) anchors[0].entries.push(...group.entries);
    else anchors.push(group);
  }
  if (anchors.at(-1).progress < 1 - 1e-7)
    anchors.push({ progress: 1, entries: [] });
  else anchors.at(-1).progress = 1;
  return anchors;
}

/** A day paced by each stop's own timing: standstill seconds, the speed the
 * car slows to around a stop it passes, and the ramp between. */
function paceCustom(day, duration, groups, { first, last, pause, timing }) {
  const anchors = dayAnchors(groups),
    specs = anchors.map((anchor) =>
      anchor.entries.length
        ? timing(anchor)
        : { pause: 0, speed: 1, ramp: "curve" },
    );
  // A pausing film starts from and ends at a standstill.
  if (first && pause) specs[0] = { ...specs[0], speed: 0 };
  if (last && pause) specs[specs.length - 1] = { ...specs.at(-1), speed: 0 };
  const pauses = specs.reduce((sum, spec) => sum + spec.pause, 0),
    travelBudget = Math.max(0, duration - pauses),
    segments = [];
  day.passThrough = pauses === 0;
  let cursor = 0;
  const stopAt = (index) => {
    const anchor = anchors[index];
    if (!(specs[index].pause > 0)) return;
    segments.push({
      type: "stop",
      start: cursor,
      duration: specs[index].pause,
      from: anchor.progress,
      to: anchor.progress,
      entries: anchor.entries,
      bounds: boundsBetween(day, anchor.progress, anchor.progress),
    });
    cursor += specs[index].pause;
  };
  stopAt(0);
  for (let i = 1; i < anchors.length; i++) {
    const previous = anchors[i - 1],
      anchor = anchors[i],
      travel = travelBudget * Math.max(0, anchor.progress - previous.progress);
    if (travel > 0) {
      segments.push({
        type: "travel",
        start: cursor,
        duration: travel,
        from: previous.progress,
        to: anchor.progress,
        fromEntries: previous.entries,
        toEntries: anchor.entries,
        bounds: boundsBetween(day, previous.progress, anchor.progress),
        easeIn: specs[i - 1].speed === 0,
        easeOut: specs[i].speed === 0,
        profile: speedProfile(specs[i - 1], specs[i], travel),
      });
      cursor += travel;
    }
    stopAt(i);
  }
  if (segments.length) segments.at(-1).duration += duration - cursor;
  day.segments = segments;
}

/** Flight connections are drawn as a gentle arc in Mercator space, bowing
 * away from the equator like an airline route map. Only the illustration
 * bends; distances use the great-circle length. */
function flightArc(a, b) {
  const pa = mercatorProject({ lng: a.lng, lat: a.lat }),
    pb = mercatorProject({ lng: b.lng, lat: b.lat }),
    dx = pb.x - pa.x,
    dy = pb.y - pa.y,
    length = Math.hypot(dx, dy);
  if (length <= EPSILON) return [];
  // Normal pointing north on screen (negative y), or east for a north–south leg.
  let nx = dy / length,
    ny = -dx / length;
  if (ny > 0 || (Math.abs(ny) < 1e-9 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  const bow = length * 0.18,
    control = {
      x: (pa.x + pb.x) / 2 + nx * bow,
      y: (pa.y + pb.y) / 2 + ny * bow,
    },
    count = clamp(Math.round(haversine(a, b) / 40), 12, 64),
    start = Date.parse(a.time),
    span = Date.parse(b.time) - start,
    points = [];
  for (let i = 1; i < count; i++) {
    const t = i / count,
      x = (1 - t) ** 2 * pa.x + 2 * (1 - t) * t * control.x + t * t * pb.x,
      y = (1 - t) ** 2 * pa.y + 2 * (1 - t) * t * control.y + t * t * pb.y,
      position = mercatorUnproject({ x, y });
    points.push({
      lat: position.lat,
      lng: position.lng,
      time: new Date(start + span * t).toISOString(),
      synthetic: true,
    });
  }
  return points;
}
const haversine = (a, b) => km([a.lng, a.lat], [b.lng, b.lat]);

/** One continuous, cleaned route across the included days. Each day starts
 * where the previous one ended, so a drive past midnight or an excluded day in
 * between never makes the car jump. */
function journeyDays(sources) {
  const activities = activityIndex(sources),
    kept = new Set(
      withoutSpikes(
        sources.flatMap((day) => day.trace),
        activities,
      ),
    );
  let previous = null;
  return sources.map((source) => {
    const recorded = source.trace.filter((point) => kept.has(point)),
      first = recorded[0],
      points =
        previous &&
        first &&
        (previous.lat !== first.lat ||
          previous.lng !== first.lng ||
          previous.time !== first.time)
          ? [previous, ...recorded]
          : recorded;
    if (recorded.length) previous = recorded.at(-1);
    const edges = classifyJourney(points, activities),
      route = points.length ? [points[0]] : [],
      modes = [],
      styles = [];
    edges.forEach((edge, i) => {
      const b = points[i + 1],
        style =
          edge.mode === "flight"
            ? ROUTE_STYLE.flight
            : edge.gap
              ? ROUTE_STYLE.gap
              : edge.mode === "walk"
                ? ROUTE_STYLE.walk
                : ROUTE_STYLE.solid;
      const inserted = edge.mode === "flight" ? flightArc(points[i], b) : [];
      for (const point of [...inserted, b]) {
        route.push(point);
        modes.push(edge.mode);
        styles.push(style);
      }
    });
    return { source, route, modes, styles, bridged: points !== recorded };
  });
}

/** Whether the film has time to pause at its story stops. */
/** A continuous film runs its drive on a clock of its own. The car pulls away
 * while the camera widens from the departure close-up, keeping a steady
 * on-screen speed as the zoom falls by `depth` levels, and slows to a halt
 * before the ending. Day durations stay in drive time; only the speed near the
 * two ends of the film changes. */
function driveClock(movement, depth) {
  const launch = Math.min(clamp(movement * 0.1, 0.7, 1.1), movement * 0.4),
    landing = Math.min(clamp(movement * 0.05, 0.3, 0.6), movement * 0.2),
    count = Math.max(2, Math.ceil(movement * MOTION_HZ * 2)),
    step = movement / count,
    values = new Float64Array(count + 1),
    rate = (m) =>
      smooth(m / (launch * 0.4)) *
      2 ** (-depth * (1 - smooth(m / launch))) *
      smooth((movement - m) / landing);
  let sum = 0,
    previous = rate(0);
  for (let i = 1; i <= count; i++) {
    const current = rate(i * step);
    sum += ((previous + current) / 2) * step;
    values[i] = sum;
    previous = current;
  }
  if (!(sum > EPSILON)) return null;
  for (let i = 1; i <= count; i++) values[i] *= movement / sum;
  return { launch, landing, step, values };
}
/** Drive time reached `movementTime` seconds after the intro. */
function clockTime(plan, movementTime) {
  return plan.clock
    ? tableValue(plan.clock.values, movementTime / plan.clock.step)
    : movementTime;
}
/** Movement time at which the drive clock reaches `driveTime`. */
function clockMovementTime(plan, driveTime) {
  if (!plan.clock) return driveTime;
  const values = plan.clock.values;
  let lo = 0,
    hi = values.length - 1;
  if (driveTime <= values[lo]) return 0;
  if (driveTime >= values[hi]) return plan.movement;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (values[mid] <= driveTime) lo = mid;
    else hi = mid;
  }
  const span = values[hi] - values[lo];
  return (
    (lo + (span > EPSILON ? (driveTime - values[lo]) / span : 0)) *
    plan.clock.step
  );
}

/** Places where the journey spent a recorded night, in film order. Each stays
 * on the map from the moment the car arrives until the end of the film; an
 * unnamed place keeps its marker without a label. The same place is listed
 * once, at its first stay. */
function stayMarkers(days, stays) {
  const markers = [];
  for (const { stop } of stays) {
    const dayIndex = days.findIndex((day) => day.stops.includes(stop));
    if (dayIndex < 0) continue;
    const named = !isNeutralStopName(stop.name),
      name = named ? stop.name.trim().toLowerCase() : "";
    if (
      markers.some((marker) => {
        const distance = km(
          [marker.stop.lng, marker.stop.lat],
          [stop.lng, stop.lat],
        );
        return (
          distance < 1 ||
          (named &&
            distance < 10 &&
            marker.stop.name.trim().toLowerCase() === name)
        );
      })
    )
      continue;
    markers.push({
      stop,
      dayIndex,
      progress: progressAtArrival(days[dayIndex], stop),
      time: 0,
    });
  }
  return markers.sort(
    (a, b) => a.dayIndex - b.dayIndex || a.progress - b.progress,
  );
}

/** Stop groups of a day: story stops at the same route position. */
function stopGroups(day) {
  const groups = [];
  for (const entry of day.storyStops) {
    const previous = groups.at(-1);
    if (previous && Math.abs(previous.progress - entry.progress) < 1e-7)
      previous.entries.push(entry);
    else groups.push({ progress: entry.progress, entries: [entry] });
  }
  return groups;
}

/** Custom stop timing, when the film or any story stop asks for it: a timing
 * per stop group, the pauses per day and in all. Stops without their own
 * timing use the film's, or the automatic pause when only some stops have
 * one. Pauses beyond MAX_PAUSE_SHARE of the movement shrink proportionally. */
function stopTimings(project, days, sources, movement) {
  const settings = project.settings,
    everyStop = settings.stopTiming === "custom";
  if (
    !everyStop &&
    !days.some((day) => day.storyStops.some(({ stop }) => stop.timing))
  )
    return null;
  const count = days.reduce((sum, day) => sum + day.storyStops.length, 0),
    automatic = storyPauses(project, sources, movement)
      ? Math.min(movement * 0.16, count * 0.18) / Math.max(1, count)
      : 0,
    own = (stop) =>
      stop.timing ??
      (everyStop
        ? {
            pause: settings.stopPause,
            slowdown: settings.stopSlowdown,
            ramp: settings.stopRamp,
          }
        : {
            pause: automatic,
            slowdown: automatic > 0 ? 100 : 0,
            ramp: "curve",
          }),
    groupTiming = (group) => {
      const timings = group.entries.map(({ stop }) => own(stop)),
        pause = Math.max(...timings.map((t) => t.pause)),
        slowdown = Math.max(...timings.map((t) => t.slowdown));
      return {
        pause,
        speed: pause > 0 ? 0 : 1 - slowdown / 100,
        ramp: timings[0].ramp,
      };
    },
    dayPauses = new Map();
  let total = 0;
  for (const day of days) {
    // A day without movement pauses for its whole share already.
    const sum =
      day.distanceKm <= EPSILON
        ? 0
        : stopGroups(day).reduce(
            (sum, group) => sum + groupTiming(group).pause,
            0,
          );
    dayPauses.set(day, sum);
    total += sum;
  }
  const scale =
    total > movement * MAX_PAUSE_SHARE
      ? (movement * MAX_PAUSE_SHARE) / total
      : 1;
  for (const [day, sum] of dayPauses) dayPauses.set(day, sum * scale);
  return {
    total: total * scale,
    dayPauses,
    of: (group) => {
      const t = groupTiming(group);
      return { ...t, pause: t.pause * scale };
    },
  };
}

function storyPauses(project, sources, movement) {
  const count = sources.reduce(
    (sum, day) =>
      sum +
      day.stops.filter((stop, i) =>
        isStopIncluded(stop, i, day.stops, project.settings),
      ).length,
    0,
  );
  return !count || (movement * 0.16) / count >= MIN_DWELL;
}

export function prepareFilm(project) {
  const duration = Number.isFinite(Number(project?.settings?.duration))
    ? Math.max(1, Number(project.settings.duration))
    : 8;
  const intro = project.settings.intro ? Math.min(0.65, duration * 0.1) : 0;
  const showStats = project.settings.showStats !== false;
  const outro = project.settings.outro
    ? showStats
      ? Math.min(2.4, duration * 0.3)
      : Math.min(0.55, duration * 0.075)
    : 0;
  const movement = Math.max(0.01, duration - intro - outro),
    sources = filmDays(project);
  const dayDuration = movement / Math.max(1, sources.length),
    bounds = newBounds();
  let previousLongitude = null;
  const days = journeyDays(sources).map(
    ({ source, route, modes, styles, bridged }, index) => {
      const n = route.length,
        coordinates = [],
        cumulative = new Float64Array(n),
        times = new Float64Array(n),
        gaps = new Uint8Array(Math.max(0, n - 1)),
        bearings = new Float64Array(Math.max(1, n - 1)),
        localBounds = newBounds();
      let distanceKm = 0,
        travelKm = 0,
        projectedLength = 0,
        validTimes = true,
        ordered = true,
        flightKm = 0,
        flightStart = null;
      for (let i = 0; i < n; i++) {
        const p = route[i],
          lng = unwrap(p.lng, i ? coordinates[i - 1][0] : previousLongitude),
          coordinate = [lng, p.lat];
        coordinates.push(coordinate);
        extend(localBounds, { lng, lat: p.lat });
        extend(bounds, { lng, lat: p.lat });
        times[i] = Date.parse(p.time);
        if (!Number.isFinite(times[i])) validTimes = false;
        if (i && times[i] < times[i - 1]) ordered = false;
        if (i) {
          const prior = coordinates[i - 1],
            distance = km(prior, coordinate),
            flight = modes[i - 1] === "flight";
          // Pacing distance: a flight covers ground faster than the road.
          distanceKm += distance * (flight ? FLIGHT_PACE : 1);
          // Real-world distance: a flight counts its great-circle length once.
          if (flight) {
            flightStart ??= route[i - 1];
            if (!route[i].synthetic) {
              flightKm += haversine(flightStart, route[i]);
              flightStart = null;
            }
          } else travelKm += distance;
          const projectedPrior = mercatorProject({
              lng: prior[0],
              lat: prior[1],
            }),
            projectedCurrent = mercatorProject({ lng, lat: p.lat });
          projectedLength += Math.hypot(
            projectedCurrent.x - projectedPrior.x,
            projectedCurrent.y - projectedPrior.y,
          );
          cumulative[i] = distanceKm;
          bearings[i - 1] =
            distance > EPSILON
              ? Math.atan2(
                  -(p.lat - prior[1]),
                  (lng - prior[0]) * Math.cos(rad((p.lat + prior[1]) / 2)),
                )
              : NaN;
          gaps[i - 1] = styles[i - 1] === ROUTE_STYLE.gap ? 1 : 0;
        }
      }
      if (coordinates.length) previousLongitude = coordinates.at(-1)[0];
      let previousBearing = null;
      for (let i = 0; i < bearings.length; i++) {
        if (Number.isFinite(bearings[i])) previousBearing = bearings[i];
        else if (previousBearing !== null) bearings[i] = previousBearing;
      }
      let nextBearing = 0;
      for (let i = bearings.length - 1; i >= 0; i--) {
        if (Number.isFinite(bearings[i])) nextBearing = bearings[i];
        else bearings[i] = nextBearing;
      }
      return {
        ...source,
        index,
        referenceLongitude: coordinates[0]?.[0] ?? previousLongitude,
        coordinates,
        cumulative,
        times,
        gaps,
        styles: Uint8Array.from(styles),
        modes,
        bearings,
        distanceKm,
        travelKm: travelKm + flightKm,
        flightKm,
        bridged,
        projectedLength,
        hasGaps: gaps.some(Boolean),
        hasValidTimes: validTimes,
        timesOrdered: ordered,
        bounds: localBounds,
        duration: dayDuration,
        start: index * dayDuration,
        storyStops: [],
        segments: [],
      };
    },
  );
  for (const day of days) {
    day.storyStops = day.stops
      .filter((stop, i) => isStopIncluded(stop, i, day.stops, project.settings))
      .map((stop) => {
        const progress = progressAtArrival(day, stop),
          sample = sampleRoute(day, progress);
        return {
          stop,
          progress,
          routeKm: day.distanceKm * progress,
          traceIndex: sample.sampleIndex,
          routePosition: sample.position,
        };
      })
      .sort(
        (a, b) =>
          a.progress - b.progress ||
          Date.parse(a.stop.arrival) - Date.parse(b.stop.arrival),
      );
    // Edited markers can lie away from the original trace. Preserve that trace
    // while ensuring the final overview includes every visible story marker.
    const reference = day.referenceLongitude;
    for (const { stop } of day.storyStops)
      extend(bounds, {
        lat: stop.lat,
        lng: unwrap(stop.lng, reference),
      });
  }
  const timing = stopTimings(project, days, sources, movement),
    pause = timing ? timing.total > 0 : storyPauses(project, sources, movement),
    even = pause ? EVEN_DAY_SHARE.pausing : EVEN_DAY_SHARE.continuous;
  // Most of the film time follows distance; an even share keeps every day,
  // including rest days, briefly on screen in its calendar order. Custom
  // stop pauses come on top of each day's share of the travel time.
  const pacing = days.reduce((sum, day) => sum + day.distanceKm, 0),
    travel = movement - (timing?.total ?? 0);
  let cursor = 0;
  for (const day of days) {
    day.duration =
      (pacing > EPSILON
        ? travel * (even / days.length + (1 - even) * (day.distanceKm / pacing))
        : travel / Math.max(1, days.length)) +
      (timing?.dayPauses.get(day) ?? 0);
    day.start = cursor;
    cursor += day.duration;
  }
  if (days.length) days.at(-1).duration += movement - cursor;
  for (const day of days) {
    paceDay(day, day.duration, {
      timing: timing?.of ?? null,
      first: day.index === 0,
      last: day.index === days.length - 1,
      pause,
    });
  }
  const plan = {
    project,
    days,
    stays: stayMarkers(days, overnightStays(sources)),
    duration,
    intro,
    outro,
    endingZoomDuration: showStats ? Math.min(0.8, outro / 3) : outro,
    showStats: showStats && outro > 0,
    movement,
    dayDuration,
    pausesAtStops: pause,
    clock:
      pause || !days.length
        ? null
        : driveClock(
            movement,
            intro > 0 && project.settings.opening === "closeup"
              ? LAUNCH_DEPTH
              : 0,
          ),
    bounds,
    distanceKm: days.reduce((sum, day) => sum + day.travelKm, 0),
    hasGaps: days.some((day) => day.hasGaps),
    // Road geometry from a router (OpenStreetMap) needs its credit in the film.
    roadFilled: days.some((day) =>
      day.trace.some((point) => point.source === "road"),
    ),
  };
  prepareMotion(plan);
  return plan;
}

/** Fit the entire route in Mercator space, above the stats card, with marker
 * breathing room. The camera centre is shifted for the asymmetric map area;
 * a latitude-average centre would clip high-latitude journeys. */
export function endingCamera(plan, width, height) {
  const zoomOffset = Math.log2(Math.max(1, Math.min(width, height)) / 1080),
    layout = endingLayout(width, height),
    rect = plan.showStats
      ? layout.map
      : {
          left: width * 0.12,
          top: height * 0.12,
          right: width * 0.88,
          bottom: height * 0.88,
        };
  if (!validBounds(plan.bounds))
    return { center: { lat: 20, lng: 0 }, zoom: 1 + zoomOffset, rect };
  const a = mercatorProject({
      lat: plan.bounds.minLat,
      lng: plan.bounds.minLng,
    }),
    b = mercatorProject({
      lat: plan.bounds.maxLat,
      lng: plan.bounds.maxLng,
    }),
    // Country context needs space beyond the departure/destination so a
    // country name can stay inside its own territory clear of the route.
    countryContext =
      plan.project.settings.showCountries !== false &&
      supportsCountryContext(plan.project.settings.style),
    padding =
      Math.min(width, height) *
      (countryContext && height > width * 1.2 ? 0.08 : 0.035),
    availableWidth = Math.max(1, rect.right - rect.left - padding * 2),
    availableHeight = Math.max(1, rect.bottom - rect.top - padding * 2),
    zoom = Math.min(
      11.5 + zoomOffset,
      Math.log2(
        Math.min(
          availableWidth / Math.max(1e-8, Math.abs(b.x - a.x)),
          availableHeight / Math.max(1e-8, Math.abs(b.y - a.y)),
        ),
      ),
    ),
    scale = 2 ** zoom,
    targetX = (rect.left + rect.right) / 2,
    targetY = (rect.top + rect.bottom) / 2,
    center = mercatorUnproject({
      x: (a.x + b.x) / 2 - (targetX - width / 2) / scale,
      y: (a.y + b.y) / 2 - (targetY - height / 2) / scale,
    });
  return { center, zoom, rect };
}

export function chapterStart(projectOrPlan, date) {
  const plan =
      projectOrPlan.project && typeof projectOrPlan.movement === "number"
        ? projectOrPlan
        : prepareFilm(projectOrPlan),
    day = plan.days.find((candidate) => candidate.date === date);
  return day ? plan.intro + clockMovementTime(plan, day.start) + 0.001 : 0;
}

/** Index of the included day shown at `movementTime` seconds into the drive. */
function dayAt(plan, movementTime) {
  let lo = 0,
    hi = plan.days.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (plan.days[mid].start <= movementTime) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Position on a travel segment for local time u: eased to a halt only at the
 * ends where the car pauses (cubic Hermite with unit or zero end speed). */
function segmentEase(u, easeIn = true, easeOut = true) {
  const t = clamp(u, 0, 1);
  if (easeIn && easeOut) return journeyEase(t);
  if (easeIn) return t * t * (2 - t);
  if (easeOut) return t * (1 + t - t * t);
  return t;
}

function segmentAt(day, local) {
  if (!day.segments.length) return null;
  let lo = 0,
    hi = day.segments.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1,
      segment = day.segments[mid];
    if (local >= segment.start + segment.duration) lo = mid + 1;
    else hi = mid;
  }
  return day.segments[lo];
}

function blendPosition(a, b, amount) {
  const aa = mercatorProject(a),
    bb = mercatorProject(b);
  return mercatorUnproject({
    x: mix(aa.x, bb.x, amount),
    y: mix(aa.y, bb.y, amount),
  });
}

function angularDifference(target, current) {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

// Use a broad tangent along the supplied route, not the direction of one noisy
// GPS edge. This changes only the illustration's heading, never its position.
function broadRouteBearing(day, progress) {
  if (day.distanceKm <= EPSILON) return day.bearings[0] || 0;
  const radiusKm = Math.min(12, Math.max(0.12, day.distanceKm * 0.025)),
    radius = radiusKm / day.distanceKm,
    a = sampleRoute(day, clamp(progress - radius, 0, 1)).position,
    b = sampleRoute(day, clamp(progress + radius, 0, 1)).position;
  if (!a || !b) return 0;
  const aa = mercatorProject(a),
    bb = mercatorProject(b);
  return Math.hypot(bb.x - aa.x, bb.y - aa.y) > EPSILON
    ? Math.atan2(bb.y - aa.y, bb.x - aa.x)
    : sampleRoute(day, progress).bearing;
}

/** Cumulative projected (Mercator) length along a day's route. */
const arcTables = new WeakMap();
function arcTable(day) {
  let table = arcTables.get(day);
  if (!table) {
    const n = day.coordinates.length;
    table = { points: new Array(n), arc: new Float64Array(n) };
    for (let i = 0; i < n; i++) {
      const [lng, lat] = day.coordinates[i];
      table.points[i] = mercatorProject({ lng, lat });
      if (i)
        table.arc[i] =
          table.arc[i - 1] +
          Math.hypot(
            table.points[i].x - table.points[i - 1].x,
            table.points[i].y - table.points[i - 1].y,
          );
    }
    arcTables.set(day, table);
  }
  return table;
}
/** The point `distance` (Mercator units) further along a day's route. */
function pointAtArc(table, distance) {
  const { points, arc } = table,
    n = points.length;
  if (distance <= 0 || n < 2) return points[0];
  if (distance >= arc[n - 1]) return points[n - 1];
  const next = clamp(lowerBound(arc, distance), 1, n - 1),
    span = arc[next] - arc[next - 1],
    t = span > EPSILON ? (distance - arc[next - 1]) / span : 0;
  return {
    x: mix(points[next - 1].x, points[next].x, t),
    y: mix(points[next - 1].y, points[next].y, t),
  };
}
/** Where the car points, as a bearing: at a point of the route ahead, as far
 * ahead as the film's carHeading setting says, measured on screen in car
 * lengths so the steering looks the same at every zoom. A short distance
 * follows every bend of the road; a long one keeps the general direction; 0
 * points at the next stop. Whatever the setting, the car stays within
 * MAX_HEADING_SPREAD of the road's direction just ahead, so it never drifts
 * sideways or points backwards. Null where there is nothing ahead. */
function headingBearing(plan, state, car) {
  const setting = Number(plan.project.settings.carHeading),
    heading = Number.isFinite(setting) ? clamp(setting, 0, 100) : 70,
    day = state.day,
    table = arcTable(day);
  if (table.points.length < 2) return null;
  const carLength = vehicleLength(state, 1080, 1920) / 2 ** state.zoom,
    { sampleIndex, nextIndex, sampleFraction } = state,
    here = mix(
      table.arc[sampleIndex] ?? 0,
      table.arc[nextIndex] ?? 0,
      sampleFraction ?? 0,
    ),
    total = table.arc.at(-1),
    next = plan.days[day.index + 1],
    along = (distance) =>
      here + distance <= total || !next
        ? pointAtArc(table, here + distance)
        : // Past the day's end the route continues with the next day.
          pointAtArc(arcTable(next), here + distance - total),
    bearingTo = (point) =>
      Math.hypot(point.x - car.x, point.y - car.y) > carLength * 0.05
        ? Math.atan2(point.y - car.y, point.x - car.x)
        : null,
    // The direction the car is moving right now.
    road = bearingTo(along(carLength * 0.3));
  let target;
  if (heading <= 0) {
    // Towards the stop the car is heading for, else the day's destination.
    const stop = state.upcomingStop;
    target = bearingTo(
      stop
        ? mercatorProject({
            lat: stop.lat,
            lng: unwrap(stop.lng, state.position.lng),
          })
        : table.points.at(-1),
    );
  } else
    target = bearingTo(
      along(
        carLength * HEADING_NEAREST * 2 ** ((100 - heading) / HEADING_STEP),
      ),
    );
  if (road === null) return target;
  if (target === null) return road;
  const spread = angularDifference(target, road);
  return road + clamp(spread, -MAX_HEADING_SPREAD, MAX_HEADING_SPREAD);
}

// A fixed time-domain table makes damping independent of playback speed,
// frame rate, render order and scrubbing. Angles remain unwrapped while lerping.
function prepareMotion(plan) {
  if (!plan.days.length) return;
  const count = Math.max(1, Math.ceil(plan.duration * MOTION_HZ)),
    step = plan.duration / count,
    bearings = new Float64Array(count + 1),
    // The close-follow camera leads along a calmer, slower direction.
    cameraBearings = new Float64Array(count + 1);
  let cameraPrevious = broadRouteBearing(plan.days[0], 0),
    previous = cameraPrevious,
    priorState = null,
    nextStay = 0,
    nextStop = 0;
  // Story stops in film order, each revealed when the car reaches it.
  const stops = plan.days.flatMap((day) =>
    day.storyStops.map((entry) => ({ entry, dayIndex: day.index })),
  );
  for (let i = 0; i <= count; i++) {
    const state = frameState(plan, i * step),
      moving =
        state.phase === "travel" &&
        (!priorState ||
          state.dayIndex !== priorState.dayIndex ||
          Math.abs(state.routeKm - priorState.routeKm) > 1e-9);
    if (i && moving) {
      const broad = broadRouteBearing(state.day, state.routeProgress);
      cameraPrevious += clamp(
        angularDifference(broad, cameraPrevious) * (1 - Math.exp(-step / 0.16)),
        -CAMERA_TURN_RATE * step,
        CAMERA_TURN_RATE * step,
      );
      const target =
          headingBearing(plan, state, mercatorProject(state.position)) ?? broad,
        change =
          angularDifference(target, previous) *
          (1 - Math.exp(-step / HEADING_SETTLE));
      previous += clamp(
        change,
        -MAX_CAR_TURN_RATE * step,
        MAX_CAR_TURN_RATE * step,
      );
    }
    bearings[i] = previous;
    cameraBearings[i] = cameraPrevious;
    priorState = state;
    // An overnight place is labelled from the frame the car reaches it.
    for (
      let stay = plan.stays[nextStay];
      stay &&
      (stay.dayIndex < state.dayIndex ||
        (stay.dayIndex === state.dayIndex &&
          stay.progress <= state.routeProgress + 1e-6));
      stay = plan.stays[++nextStay]
    )
      stay.time = i * step;
    for (
      let item = stops[nextStop];
      item &&
      (item.dayIndex < state.dayIndex ||
        (item.dayIndex === state.dayIndex &&
          item.entry.progress <= state.routeProgress + 1e-6));
      item = stops[++nextStop]
    )
      item.entry.time = i * step;
  }
  for (const stay of plan.stays.slice(nextStay)) stay.time = plan.duration;
  for (const item of stops.slice(nextStop)) item.entry.time = plan.duration;
  plan.motion = {
    bearings,
    cameraBearings,
    step,
    ...cameraTables(plan, count, step),
  };
}

/** Output size at 1080 short side for the project's aspect. */
function referenceSize(plan) {
  const aspect = plan.project.settings.aspect;
  return aspect === "landscape"
    ? { width: 1920, height: 1080 }
    : aspect === "square"
      ? { width: 1080, height: 1080 }
      : { width: 1080, height: 1920 };
}

/** Smooth the travel camera zoom and settle the vehicle icon per travel mode.
 * Zoom is smoothed with a Gaussian in time, blended back to the exact value at
 * the start and end of the drive so the intro and ending stay unchanged. A walk
 * or flight shorter than MIN_MODE_SECONDS on screen keeps the car. */
function cameraTables(plan, count, step) {
  const { width, height } = referenceSize(plan),
    raw = new Float64Array(count + 1),
    modes = new Array(count + 1),
    start = plan.intro,
    end = plan.duration - plan.outro,
    // A continuous film smooths right up to its intro and ending, which take
    // their zoom from this table; a pausing film keeps exact ends.
    continuous = !!plan.clock,
    inDrive = (i) => i * step >= start - 1e-9 && i * step <= end + 1e-9;
  // Seconds to the nearest pause at a stop: the selected close-up depth is
  // reached exactly while the car stands still, so smoothing fades out there.
  const pauseDistance = new Float64Array(count + 1).fill(Infinity),
    carX = new Float64Array(count + 1),
    carY = new Float64Array(count + 1);
  for (let i = 0; i <= count; i++) {
    const state = frameState(plan, i * step, width, height),
      car = mercatorProject(state.position || state.center);
    // Unwrap across the antimeridian so averages stay on the route.
    carX[i] = i ? car.x + 512 * Math.round((carX[i - 1] - car.x) / 512) : car.x;
    carY[i] = car.y;
    raw[i] =
      continuous && inDrive(i) && state.day?.distanceKm <= EPSILON
        ? NaN
        : state.zoom;
    modes[i] = state.phase === "travel" ? state.mode : "drive";
    if (state.phase === "stop") pauseDistance[i] = 0;
  }
  // A day without movement holds the zoom of the drive around it.
  for (let i = 0; i <= count; i++) {
    if (!Number.isNaN(raw[i])) continue;
    let a = i - 1,
      b = i + 1;
    while (a >= 0 && inDrive(a) && Number.isNaN(raw[a])) a--;
    while (b <= count && inDrive(b) && Number.isNaN(raw[b])) b++;
    const before = a >= 0 && inDrive(a) ? raw[a] : NaN,
      after = b <= count && inDrive(b) ? raw[b] : NaN;
    raw[i] = Number.isNaN(before)
      ? Number.isNaN(after)
        ? frameState(plan, i * step, width, height).zoom
        : after
      : Number.isNaN(after)
        ? before
        : mix(before, after, (i - a) / (b - a));
  }
  for (let i = 1; i <= count; i++)
    pauseDistance[i] = Math.min(pauseDistance[i], pauseDistance[i - 1] + step);
  for (let i = count - 1; i >= 0; i--)
    pauseDistance[i] = Math.min(pauseDistance[i], pauseDistance[i + 1] + step);
  // While a continuous film slows to its final halt the camera holds its
  // framing; the last short errands must not pull it into a close-up that
  // the ending immediately widens again.
  if (continuous) {
    const hold = clamp(Math.round((end - plan.clock.landing) / step), 0, count);
    for (let i = hold + 1; i <= count && inDrive(i); i++) raw[i] = raw[hold];
  }
  const zooms = Float64Array.from(raw),
    sigma = ZOOM_SMOOTHING / step,
    reach = Math.ceil(sigma * 3),
    kernel = Array.from({ length: reach * 2 + 1 }, (_, k) =>
      Math.exp(-(((k - reach) / sigma) ** 2) / 2),
    );
  for (let i = 0; i <= count; i++) {
    const time = i * step;
    if (continuous ? !inDrive(i) : time <= start || time >= end) continue;
    let sum = 0,
      weight = 0;
    for (let k = -reach; k <= reach; k++) {
      const j = i + k;
      if (j < 0 || j > count || j * step < start || j * step > end) continue;
      sum += raw[j] * kernel[k + reach];
      weight += kernel[k + reach];
    }
    const edge = continuous
      ? 1
      : smooth(
          Math.min(time - start, end - time, pauseDistance[i]) /
            (2 * ZOOM_SMOOTHING),
        );
    zooms[i] = mix(raw[i], sum / weight, edge);
  }
  const minimum = Math.round(MIN_MODE_SECONDS / step);
  for (let i = 0; i <= count;) {
    let j = i;
    while (j <= count && modes[j] === modes[i]) j++;
    if (modes[i] !== "drive" && j - i < minimum)
      for (let k = i; k < j; k++) modes[k] = "drive";
    i = j;
  }
  const selected = Number(plan.project.settings.stopZoom),
    launchZoom =
      continuous && plan.project.settings.opening === "closeup"
        ? Math.min(
            clamp(Number.isFinite(selected) ? selected : 11.5, 9, 16),
            tableValue(zooms, start / step) + LAUNCH_DEPTH,
          )
        : null,
    // The zoom each frame shows, including a continuous film's launch.
    shown = zooms.map((zoom, i) =>
      launchZoom === null || !inDrive(i)
        ? zoom
        : mix(
            zoom,
            launchZoom,
            1 - smooth((i * step - start) / plan.clock.launch),
          ),
    );
  return {
    zooms,
    modes,
    width,
    height,
    launchZoom,
    ...(plan.project.settings.camera === "follow"
      ? {}
      : smoothCamera(
          { carX, carY, zooms: shown, pauseDistance, inDrive, count, step },
          { width, height, start, end },
        )),
  };
}

/** Whittaker smoothing: the series closest to `target` (weighted per sample)
 * whose second differences, the camera's acceleration, are penalised by
 * `lambda` (a number, or one value per sample for the difference centred
 * there). The system is pentadiagonal and solved in linear time. */
export function smoothPath(target, weights, lambda) {
  const n = target.length;
  if (n < 3) return Float64Array.from(target);
  const m = Float64Array.from(weights),
    u = new Float64Array(n),
    v = new Float64Array(n),
    rhs = new Float64Array(n);
  for (let i = 0; i < n; i++) rhs[i] = weights[i] * target[i];
  for (let r = 0; r + 2 < n; r++) {
    const l = typeof lambda === "number" ? lambda : lambda[r + 1];
    m[r] += l;
    m[r + 1] += 4 * l;
    m[r + 2] += l;
    u[r] -= 2 * l;
    u[r + 1] -= 2 * l;
    v[r] += l;
  }
  // Symmetric bands: row i holds u[i - 1] and v[i - 2] below the diagonal.
  const d = new Float64Array(n),
    e = new Float64Array(n);
  for (let i = 1; i < n; i++) d[i] = u[i - 1];
  for (let i = 2; i < n; i++) e[i] = v[i - 2];
  for (let k = 0; k < n; k++) {
    if (k + 1 < n) {
      const f = d[k + 1] / m[k];
      m[k + 1] -= f * u[k];
      u[k + 1] -= f * v[k];
      rhs[k + 1] -= f * rhs[k];
    }
    if (k + 2 < n) {
      const f = e[k + 2] / m[k];
      d[k + 2] -= f * u[k];
      m[k + 2] -= f * v[k];
      rhs[k + 2] -= f * rhs[k];
    }
  }
  const x = new Float64Array(n);
  for (let k = n - 1; k >= 0; k--)
    x[k] =
      (rhs[k] -
        (k + 1 < n ? u[k] * x[k + 1] : 0) -
        (k + 2 < n ? v[k] * x[k + 2] : 0)) /
      m[k];
  return x;
}

/** A calm camera path for the drive, precomputed for the whole film: the
 * smoothest path near where the car will be a moment later. It meets the car
 * exactly at stops, before the drive and after it, and bends early wherever
 * the car would otherwise come close to the frame edge. The tables hold the
 * camera's offset from the car in Mercator world units, valid for every
 * output size of the same aspect; the car's exact position anchors each
 * frame. */
function smoothCamera(
  { carX, carY, zooms, pauseDistance, inDrive, count, step },
  { width, height, start, end },
) {
  // Both terms are weighted by the squared screen scale, so the camera is
  // smoothed and kept near the car in pixels, at every zoom alike.
  const short = Math.min(width, height),
    top = Math.max(...zooms),
    pixels = zooms.map((zoom) => 4 ** (zoom - top)),
    base = (CAMERA_SMOOTHING / step) ** 4,
    lambda = pixels.map((scale) => base * scale),
    anchor = base * 1e4,
    shift = Math.round(CAMERA_LOOKAHEAD / step),
    // The camera sits on the car while it stands: before and after the drive,
    // at its first and last moment, and during a stop.
    anchored = (i) =>
      !inDrive(i) ||
      i * step <= start + 1e-9 ||
      i * step >= end - 1e-9 ||
      pauseDistance[i] === 0,
    targetX = new Float64Array(count + 1),
    targetY = new Float64Array(count + 1),
    weights = new Float64Array(count + 1),
    room = CAMERA_SAFE * short;
  for (let i = 0; i <= count; i++) {
    let j = i;
    while (!anchored(i) && j < i + shift && j < count && !anchored(j)) j++;
    const scale = 2 ** zooms[i],
      dx = carX[j] - carX[i],
      dy = carY[j] - carY[i],
      lead = Math.min(1, (CAMERA_LEAD * short) / (Math.hypot(dx, dy) * scale));
    targetX[i] = carX[i] + dx * lead;
    targetY[i] = carY[i] + dy * lead;
    weights[i] = (anchored(i) ? anchor : 1) * pixels[i];
  }
  let cameraX, cameraY;
  for (let round = 0; round < 10; round++) {
    cameraX = smoothPath(targetX, weights, lambda);
    cameraY = smoothPath(targetY, weights, lambda);
    let outside = false;
    for (let i = 0; i <= count; i++) {
      const offset = Math.hypot(carX[i] - cameraX[i], carY[i] - cameraY[i]);
      if (offset * 2 ** zooms[i] > room) {
        // Pull towards the car itself, harder each round, where it strays.
        targetX[i] = carX[i];
        targetY[i] = carY[i];
        weights[i] = Math.min(anchor * pixels[i], weights[i] * 8);
        outside = true;
      }
    }
    if (!outside) break;
  }
  for (let i = 0; i <= count; i++) {
    const exact = anchored(i);
    cameraX[i] = exact ? 0 : cameraX[i] - carX[i];
    cameraY[i] = exact ? 0 : cameraY[i] - carY[i];
  }
  return { cameraX, cameraY };
}

function tableValue(values, index) {
  const i = clamp(index, 0, values.length - 1),
    before = Math.floor(i),
    after = Math.min(before + 1, values.length - 1);
  return mix(values[before], values[after], i - before);
}

function cinematicBearing(plan, time, fallback, table = "bearings") {
  if (!plan.motion) return fallback;
  const { step } = plan.motion,
    bearings = plan.motion[table],
    index = clamp(time / step, 0, bearings.length - 1),
    before = Math.floor(index),
    after = Math.min(before + 1, bearings.length - 1);
  return mix(bearings[before], bearings[after], index - before);
}

function trackingCameraCenter(
  day,
  progress,
  zoom,
  width,
  height,
  amount,
  bearing,
  segmentDuration,
) {
  const exact = sampleRoute(day, progress).position;
  if (!exact || day.distanceKm <= EPSILON || amount <= 0) return exact;
  const radius =
      Math.min(10, Math.max(0.03, day.distanceKm * 0.008)) / day.distanceKm,
    weights = [1, 2, 2, 2, 1];
  let x = 0,
    y = 0;
  for (let i = 0; i < weights.length; i++) {
    const p = mercatorProject(
      sampleRoute(day, clamp(progress + ((i - 2) * radius) / 2, 0, 1)).position,
    );
    x += p.x * weights[i];
    y += p.y * weights[i];
  }
  const raw = mercatorProject(exact),
    dx = x / 8 - raw.x,
    dy = y / 8 - raw.y,
    distance = Math.hypot(dx, dy),
    // Reject tiny sample-edge wiggles while retaining the exact vehicle point.
    limit = Math.min(width, height) / 180 / 2 ** zoom,
    factor = distance > EPSILON ? Math.min(1, limit / distance) * amount : 0;
  // Frame the road ahead. The car eases away from the centre after departure,
  // follows broad bends across the frame, and returns to the stop centre. This
  // is deterministic camera composition, never added motion in the GPS trace.
  const lead =
    (Math.min(width, height) *
      0.13 *
      amount *
      clamp(segmentDuration / 0.8, 0, 1)) /
    2 ** zoom;
  return mercatorUnproject({
    x: raw.x + dx * factor + Math.cos(bearing) * lead,
    y: raw.y + dy * factor + Math.sin(bearing) * lead,
  });
}

/** The travel zoom of a segment: its stretch of route in view, and the car's
 * peak on-screen speed kept readable. */
function segmentZoom(day, segment, width, height, stopZoom, zoomOffset) {
  // Peak on-screen speed: eased stops nearly double the average speed,
  // a continuous drive through its stops does not.
  const peakWorldSpeed =
      (day.projectedLength /
        Math.max(0.01, day.duration * (day.passThrough ? 1 : 0.84))) *
      (day.passThrough ? 1.35 : 1.875),
    speedZoom =
      peakWorldSpeed > EPSILON
        ? Math.log2((Math.min(width, height) * 0.82) / peakWorldSpeed)
        : 11.8 + zoomOffset;
  return clamp(
    Math.min(fitZoom(segment.bounds, width, height, 0.15), speedZoom),
    2 + zoomOffset,
    Math.min(11.8 + zoomOffset, stopZoom - 1.3),
  );
}

export function frameState(plan, seconds, width = 1080, height = 1920) {
  const time = clamp(Number(seconds) || 0, 0, plan.duration),
    zoomOffset = Math.log2(Math.max(1, Math.min(width, height)) / 1080),
    overviewZoom = clamp(
      fitZoom(plan.bounds, width, height, 0.18),
      0.25 + zoomOffset,
      11 + zoomOffset,
    ),
    // This is a native-1080p zoom, shared by live preview and export. Film
    // length affects pacing, not the stop detail selected by the user.
    selectedStopZoom = Number(plan.project.settings.stopZoom),
    stopZoom =
      clamp(
        Number.isFinite(selectedStopZoom) ? selectedStopZoom : 11.5,
        9,
        16,
      ) + zoomOffset;
  if (!plan.days.length)
    return {
      phase: "empty",
      time,
      dayIndex: -1,
      day: null,
      dayProgress: 0,
      routeProgress: 0,
      routeKm: 0,
      position: null,
      center: { lat: 20, lng: 0 },
      zoom: 1 + zoomOffset,
      bearing: 0,
      vehicleZoom: 1,
      sampleIndex: 0,
      nextIndex: 0,
      sampleFraction: 0,
      completedDayCount: 0,
      completedDays: [],
      activeStop: null,
      upcomingStop: null,
      gap: false,
      statsOpacity: 0,
      endingProgress: 0,
    };
  const inIntro = plan.intro > 0 && time < plan.intro,
    inOutro = plan.outro > 0 && time >= plan.duration - plan.outro;
  const movementTime = clamp(time - plan.intro, 0, plan.movement),
    driveTime = clockTime(plan, movementTime);
  const dayIndex = dayAt(plan, driveTime);
  const day = plan.days[dayIndex],
    dayLocal = clamp(driveTime - day.start, 0, day.duration),
    dayProgress = clamp(dayLocal / Math.max(EPSILON, day.duration), 0, 1),
    segment = segmentAt(day, dayLocal);
  const closeOpening = plan.project.settings.opening === "closeup";
  let routeProgress = 0,
    zoom = stopZoom,
    phase = "travel",
    activeStop = null,
    upcomingStop = null,
    travelFraction = 0,
    statsOpacity = 0,
    endingProgress = 0;
  if (segment) {
    const u = clamp(
      (dayLocal - segment.start) / Math.max(EPSILON, segment.duration),
      0,
      1,
    );
    if (segment.type === "stop") {
      routeProgress = segment.from;
      phase = "stop";
      // A direct opening pauses at the departure in the drive's framing.
      if (!closeOpening && dayIndex === 0 && segment.from === 0) {
        const next = day.segments.find((item) => item.type === "travel");
        if (next)
          zoom = segmentZoom(day, next, width, height, stopZoom, zoomOffset);
      }
      const entries = segment.entries || [];
      activeStop =
        entries[Math.min(entries.length - 1, Math.floor(u * entries.length))]
          ?.stop || null;
    } else {
      travelFraction = u;
      routeProgress = mix(
        segment.from,
        segment.to,
        segment.profile
          ? tableValue(segment.profile, u * PROFILE_SAMPLES)
          : segmentEase(u, segment.easeIn, segment.easeOut),
      );
      const travelZoom = segmentZoom(
        day,
        segment,
        width,
        height,
        stopZoom,
        zoomOffset,
      );
      // Close-ups belong to stops where the car actually pauses. A direct
      // opening starts the drive at its travel framing instead.
      const opening = dayIndex === 0 && segment.from === 0,
        hasDepartureFocus =
          segment.easeIn &&
          (closeOpening || !opening) &&
          (segment.fromEntries?.length || (opening && plan.intro > 0)),
        departure = hasDepartureFocus ? 1 - smooth(u / 0.3) : 0;
      const arrival =
        segment.easeOut && segment.toEntries?.length
          ? smooth((u - 0.7) / 0.3)
          : 0;
      zoom = mix(travelZoom, stopZoom, Math.max(departure, arrival));
      upcomingStop = segment.toEntries?.[0]?.stop || null;
      if (u > 0.78) activeStop = upcomingStop;
      else if (u < 0.14) activeStop = segment.fromEntries?.[0]?.stop || null;
    }
  }
  if (inIntro) routeProgress = 0;
  if (inOutro || time === plan.duration) routeProgress = 1;
  const sample = sampleRoute(day, routeProgress);
  let center = sample.position
    ? { ...sample.position }
    : day.storyStops[0]?.stop
      ? { lat: day.storyStops[0].stop.lat, lng: day.storyStops[0].stop.lng }
      : { lat: 20, lng: 0 };
  const table = plan.motion?.zooms ? plan.motion : null,
    tableMatches =
      table && Math.abs(width / height - table.width / table.height) < 0.01,
    // A continuous film opens on its departure city, a little closer than the
    // drive, instead of the stop close-up it would immediately leave.
    launchZoom =
      plan.clock && plan.intro > 0 && Number.isFinite(table?.launchZoom)
        ? table.launchZoom + zoomOffset
        : null;
  if (
    tableMatches &&
    phase === "travel" &&
    !inIntro &&
    (!inOutro || plan.clock)
  )
    // A continuous ending widens from the smoothed drive zoom it arrived at.
    zoom =
      tableValue(
        table.zooms,
        Math.min(time, plan.intro + plan.movement) / table.step,
      ) + zoomOffset;
  if (launchZoom !== null && phase === "travel" && !inIntro && !inOutro)
    zoom = mix(zoom, launchZoom, 1 - smooth(movementTime / plan.clock.launch));
  if (
    tableMatches &&
    table.cameraX &&
    phase === "travel" &&
    !inIntro &&
    !inOutro &&
    center
  ) {
    // The precomputed smooth camera path (see smoothCamera), kept within the
    // frame at the zoom actually shown.
    const index = time / table.step,
      scale = 2 ** zoom,
      room = (CAMERA_LIMIT * Math.min(width, height)) / scale,
      x = tableValue(table.cameraX, index),
      y = tableValue(table.cameraY, index),
      fit = Math.min(1, room / Math.hypot(x, y)),
      dx = x * fit,
      dy = y * fit;
    if (dx || dy) {
      const car = mercatorProject(center);
      center = mercatorUnproject({ x: car.x + dx, y: car.y + dy });
    }
  } else if (phase === "travel" && !inIntro && !inOutro && center) {
    // The camera leads the car except where it halts; a drive through a stop
    // keeps its framing instead of recentering for every marker.
    const amount = plan.clock
        ? smooth(movementTime / plan.clock.launch) *
          smooth((plan.movement - movementTime) / plan.clock.landing)
        : (segment.easeIn ? smooth(travelFraction / 0.28) : 1) *
          (segment.easeOut ? smooth((1 - travelFraction) / 0.28) : 1),
      direction = cinematicBearing(
        plan,
        time,
        broadRouteBearing(day, routeProgress),
        "cameraBearings",
      );
    center =
      trackingCameraCenter(
        day,
        routeProgress,
        zoom,
        width,
        height,
        amount,
        direction,
        segment.easeIn || segment.easeOut ? segment.duration : 0.8,
      ) || center;
  }
  if (inIntro) {
    const amount = smooth(time / plan.intro);
    // The departure is already in the middle of the very first wide frame.
    // Zooming never drags the map sideways to find it.
    center = sampleRoute(plan.days[0], 0).position || center;
    // A direct opening zooms straight to the framing the drive starts with.
    const target = closeOpening
      ? (launchZoom ?? stopZoom)
      : frameState(plan, plan.intro, width, height).zoom;
    // Only ever zoom in: a drive framed wider than the whole journey
    // starts at that framing.
    zoom = mix(Math.min(overviewZoom, target), target, amount);
    phase = "intro";
    activeStop = null;
  } else if (inOutro) {
    const overview = endingCamera(plan, width, height),
      elapsed = time - plan.duration + plan.outro,
      local = clamp(elapsed / Math.max(EPSILON, plan.endingZoomDuration), 0, 1);
    // Widen first, then recenter the regional view rather than dragging streets
    // diagonally underneath the car during a simultaneous pan/zoom.
    center = blendPosition(
      center,
      overview.center,
      smooth((local - 0.35) / 0.65),
    );
    zoom = mix(zoom, overview.zoom, smooth(local / 0.8));
    phase = "outro";
    activeStop = null;
    endingProgress = clamp(elapsed / plan.outro, 0, 1);
    statsOpacity = plan.showStats
      ? smooth((elapsed - plan.endingZoomDuration) / 0.22)
      : 0;
  }
  center.lat = clamp(center.lat, -MERCATOR_LAT_LIMIT, MERCATOR_LAT_LIMIT);
  const mode =
      phase === "travel"
        ? (day.modes?.[sample.sampleIndex] ?? "drive")
        : "drive",
    vehicleMode =
      tableMatches && phase === "travel"
        ? table.modes[
            Math.round(clamp(time / table.step, 0, table.modes.length - 1))
          ]
        : mode;
  return {
    phase,
    mode,
    vehicleMode,
    time,
    dayIndex,
    day,
    dayProgress,
    routeProgress,
    routeKm: day.distanceKm * routeProgress,
    ...sample,
    rawBearing: sample.bearing,
    bearing: cinematicBearing(plan, time, sample.bearing),
    center,
    zoom,
    vehicleZoom: zoom - zoomOffset,
    completedDayCount: dayIndex,
    completedDays: plan.days.slice(0, dayIndex),
    activeStop,
    upcomingStop,
    gap: sample.gap,
    segment,
    statsOpacity,
    endingProgress,
  };
}
