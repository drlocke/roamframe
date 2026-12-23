import {
  defaults,
  filmDays,
  isNeutralStopName,
  isStopIncluded,
} from "./model.js";
import { endingLayout, overnightStays } from "./trip-stats.js";
import { analyseJourney } from "./journey.js";
import { directPath, flightClock, flightSeconds } from "./direct-path.js";
import { VEHICLES, vehicleForMode } from "./transport.js";
import { supportsCountryContext } from "./map-provider.js";
import { roadCarLength } from "./film-style.js";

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
 * recording gap on the road, or the line of another way of travelling. */
export const ROUTE_STYLE = Object.freeze({
  solid: 0,
  gap: 1,
  flight: 2,
  walk: 3,
  cycle: 4,
  rail: 5,
  boat: 6,
});
const MODE_STYLE = Object.freeze({
  flight: ROUTE_STYLE.flight,
  walk: ROUTE_STYLE.walk,
  cycle: ROUTE_STYLE.cycle,
  rail: ROUTE_STYLE.rail,
  tram: ROUTE_STYLE.rail,
  boat: ROUTE_STYLE.boat,
});
/** A flight crosses its distance faster than the road: by nature it takes this
 * share of the film time the same distance would take on the ground. How long
 * it really lasts, see `paceFlights`. */
const FLIGHT_PACE = 0.3;
/** Outside a standstill an aircraft takes off and lands at this share of its
 * cruising speed on screen, so the film does not lurch between car and plane. */
const FLIGHT_END_SPEED = 0.45;
/** Share of its way over which an aircraft climbs, and descends again. */
const LIFT_SHARE = 0.2;
/** A direct flight is framed as a whole inside this part of the frame, clear of
 * Instagram's own interface. */
const FLIGHT_FRAME = Object.freeze({
  portrait: { left: 0.2, right: 0.8, top: 0.21, bottom: 0.73 },
  other: { left: 0.18, right: 0.82, top: 0.19, bottom: 0.78 },
});
/** An aircraft crosses at most this share of the short frame side per second.
 * A flight that has little time is therefore shown on a wider map. */
const FLIGHT_SPEED = 0.95;
/** Near a flight the camera widens and closes in by at most this many zoom
 * levels per second. A short hop between two flights keeps their framing. */
const FLIGHT_ZOOM_RATE = 3.4;
/** Share of a travel segment with a flight over which the view opens after a
 * close-up, and closes in on the next one; and the mean zoom levels per second
 * it may take. A close-up beside a short flight is therefore less deep. */
const FLIGHT_CLOSE_UP_SHARE = 0.42;
const FLIGHT_CLOSE_UP_RATE = 5;
/** A recorded connection longer than this is drawn along its straight line on
 * the map in several steps, so the vehicle stays exactly on it. */
const LONG_EDGE_KM = 60;
/** Below this average pause per story stop the whole film drives through its
 * stops without halting; shorter pauses only read as a stutter. */
const MIN_DWELL = 0.06;
/** A film pauses only when it has this many seconds for each place it halts at.
 * With less, the camera would do nothing but close in and widen again. */
const MIN_LEG_SECONDS = 1.2;
/** Halts closer together than this, such as an evening and the next morning,
 * are one place for the camera. */
const SAME_PLACE_KM = 2;
/** Beside a pause the zoom may only be as far from the pause's as it can move in
 * the time between: slowly at first, then up to this many levels per second. */
const ZOOM_RATE = 12;
const zoomReach = (seconds) => (ZOOM_RATE * seconds ** 2) / (seconds + 0.3);
/** A leg on which the map would otherwise run by at more than this share of the
 * picture's height per second widens faster, up to this many times. */
const MAP_SPEED = 0.6;
const ZOOM_HURRY = 4;
/** Automatic pauses lie at least this many seconds of driving apart, unless the
 * places are so near each other that one close-up shows the way between them. */
const MIN_HOP_SECONDS = 0.8;
const NEAR_KM = 6;
/** Stops with less driving than this between them share the depth of their
 * close-up. */
const SHORT_HOP_SECONDS = 0.5;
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
/** A vehicle on screen for less than this never appears: its neighbour simply
 * carries on. */
const MIN_VEHICLE_SECONDS = 0.35;
/** One vehicle gives way to the next over this many seconds of film. */
export const VEHICLE_CHANGE_SECONDS = 0.26;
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
  const chosen = dwell > 0 ? chooseHalts(day, anchors, travelBudget) : null,
    pauses = (anchor) => !!chosen?.has(anchor);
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

/** The stops an automatically paced day halts at. Where there is no time for all
 * of them the longest stays win; the vehicle passes the others, whose names
 * and markers appear as it does. */
function chooseHalts(day, anchors, travelBudget) {
  const minutes = ({ entries }) =>
      Math.max(...entries.map(({ stop }) => Number(stop.durationMinutes) || 0)),
    chosen = [];
  for (const anchor of anchors
    .filter(({ entries }) => entries.length)
    .sort((a, b) => minutes(b) - minutes(a)))
    if (
      chosen.every((other) => {
        const share = Math.abs(other.progress - anchor.progress);
        return (
          share * travelBudget >= MIN_HOP_SECONDS ||
          share * day.distanceKm <= NEAR_KM
        );
      })
    )
      chosen.push(anchor);
  return new Set(chosen);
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

const haversine = (a, b) => km([a.lng, a.lat], [b.lng, b.lat]);

/** How the line of a flight or of an edited section runs: "recorded",
 * "straight" or "arc". Everything else follows the recorded points. */
function linePath(edge, settings) {
  const own = edge.section?.path ?? "auto";
  if (own !== "auto") return own;
  return edge.mode === "flight" ? settings.flightPath : "recorded";
}

/** One continuous, cleaned route across the included days: per day its `route`
 * vertices and the `edges` between them, plus the journey's `flights`. Each
 * day starts where the previous one ended, so a drive past midnight or an
 * excluded day in between never makes the car jump. A flight, however many
 * samples were recorded in the air, runs directly from take-off to landing. */
function journeyDays(sources, settings) {
  const { points, owners, edges } = analyseJourney(sources),
    days = sources.map((source) => ({
      source,
      route: [],
      edges: [],
      bridged: false,
    })),
    flights = [];
  let last = points[0] ?? null;
  if (last) days[owners[0]].route.push(last);
  const add = (owner, point, edge) => {
    const day = days[owner];
    if (!day.route.length) {
      day.route.push(last);
      day.bridged = true;
    }
    day.route.push(point);
    day.edges.push(edge);
    last = point;
  };
  for (let i = 0; i < edges.length;) {
    const edge = edges[i],
      { section } = edge,
      automatic = settings.autoTransport === false && !section,
      // Without the recording's word for it, only a flight stays what it is:
      // no car could have driven that line.
      mode = automatic && edge.mode !== "flight" ? "drive" : edge.mode,
      path = linePath(edge, settings),
      vehicle = !section
        ? vehicleForMode(mode, settings)
        : section.vehicle === "car"
          ? settings.vehicle
          : section.vehicle,
      look = {
        mode,
        vehicle,
        gap: false,
        style: MODE_STYLE[mode] ?? ROUTE_STYLE.solid,
        flight: null,
      };
    if (mode !== "flight" && path === "recorded") {
      const b = points[i + 1],
        style =
          edge.gap && look.style === ROUTE_STYLE.solid
            ? ROUTE_STYLE.gap
            : look.style,
        // Road geometry from a router belongs to a vehicle on the road.
        bridge = b.source === "road" && look.style !== ROUTE_STYLE.solid;
      let end = i + 1;
      if (bridge)
        while (
          points[end].source === "road" &&
          edges[end]?.section === section &&
          edges[end].mode === edge.mode
        )
          end++;
      const from = points[i],
        to = points[end],
        length = haversine(from, to),
        steps =
          length > LONG_EDGE_KM
            ? directPath(from, to)
            : [null, { lat: to.lat, lng: to.lng, share: 1 }];
      steps.slice(1).forEach((step, k) =>
        add(owners[end], step.share === 1 ? to : between(from, to, step), {
          ...look,
          style,
          gap: edge.gap,
          km: length * (step.share - (steps[k]?.share ?? 0)),
        }),
      );
      i = end;
      continue;
    }
    // A flight, or a section drawn as one direct line.
    let end = i + 1;
    while (
      end < edges.length &&
      edges[end].section === section &&
      edges[end].flight === edge.flight &&
      edges[end].mode === edge.mode
    )
      end++;
    const from = points[i],
      to = points[end],
      direct = haversine(from, to),
      flight =
        mode === "flight" ? { from, to, km: 0, seconds: 0, pieces: [] } : null;
    if (flight) flights.push(flight);
    if (path === "recorded" || direct < 0.05) {
      const total = edges.slice(i, end).reduce((sum, e) => sum + e.km, 0);
      let done = 0;
      for (let k = i; k < end; k++) {
        const start = total > 0 ? done / total : 0;
        done += edges[k].km;
        add(owners[k + 1], points[k + 1], {
          ...look,
          km: edges[k].km,
          flight,
          shares: [start, total > 0 ? done / total : 1],
        });
      }
      if (flight) flight.km = total;
    } else {
      const same = (a, b) => haversine(a, b) < direct * 0.1,
        // There and back again: the two arcs open like a lens instead of
        // lying on top of each other.
        flip =
          flights.filter(
            (other) =>
              other !== flight &&
              other.arc &&
              ((same(other.from, from) && same(other.to, to)) ||
                (same(other.from, to) && same(other.to, from))),
          ).length %
            2 ===
          1,
        curve =
          path === "arc"
            ? section?.path === "arc"
              ? settings.flightCurve || defaults.flightCurve
              : settings.flightCurve
            : 0,
        line = directPath(from, to, { curve, flip });
      if (flight) Object.assign(flight, { km: direct, arc: true });
      // Midnights on the way hand the line over to the next day.
      const start = Date.parse(from.time),
        span = Date.parse(to.time) - start,
        nights = [];
      for (let k = i + 1; k < end; k++)
        if (owners[k + 1] !== owners[k] && span > 0)
          nights.push({
            share: clamp((Date.parse(points[k].time) - start) / span, 0, 1),
            owner: owners[k + 1],
          });
      let owner = owners[i + 1],
        previous = 0;
      const reach = (step) => {
        if (step.share <= previous) return;
        add(owner, step.share === 1 ? to : between(from, to, step), {
          ...look,
          km: direct * (step.share - previous),
          flight,
          shares: [previous, step.share],
        });
        previous = step.share;
      };
      line.slice(1).forEach((step, k) => {
        while (nights.length && nights[0].share <= step.share) {
          const { share, owner: next } = nights.shift(),
            before = line[k],
            t = (share - before.share) / (step.share - before.share);
          if (share < 1)
            reach({
              lat: mix(before.lat, step.lat, t),
              lng: mix(before.lng, step.lng, t),
              share,
            });
          owner = next;
        }
        reach(step);
      });
    }
    i = end;
  }
  // On a day without a way of its own the vehicle stands where it is.
  let standing = points[0] ?? null;
  for (const day of days) {
    if (!day.route.length && standing) day.route.push(standing);
    standing = day.route.at(-1) ?? standing;
  }
  return {
    days,
    flights,
    // What the recording says, whatever the film makes of it.
    recordedModes: [
      ...new Set(
        edges.filter(({ km }) => km > 0.05).map(({ recorded }) => recorded),
      ),
    ],
  };
}
/** An illustration vertex on the way from `a` to `b`, timed by its share. */
function between(a, b, { lat, lng, share }) {
  const start = Date.parse(a.time);
  return {
    lat,
    lng,
    time: new Date(start + (Date.parse(b.time) - start) * share).toISOString(),
    synthetic: true,
  };
}

/** Give every flight its film time (see `flightSeconds`) by stretching or
 * shrinking its part of the pacing distance. Film time goes to days evenly in a
 * film that pauses at its stops, and along the whole distance otherwise. */
function paceFlights(days, flights, { travel, pause }) {
  const pieces = flights.flatMap((flight) => flight.pieces);
  if (!pieces.length) return false;
  const chapters = pause
    ? days.map((day) => ({
        days: [day],
        // Pauses at stops come out of the day's own time.
        seconds:
          travel / days.length -
          Math.min(
            (travel / days.length) * 0.16,
            stopGroups(day).length * 0.18,
          ),
      }))
    : [{ days, seconds: travel }];
  for (const chapter of chapters) {
    const flown = pieces.filter(({ day }) => chapter.days.includes(day));
    if (!flown.length) continue;
    const natural = flown.reduce(
        (sum, piece) => sum + piece.km * FLIGHT_PACE,
        0,
      ),
      ground = Math.max(
        0,
        chapter.days.reduce((sum, day) => sum + day.distanceKm, 0) - natural,
      ),
      seconds = flightSeconds(
        flown.map((piece) => piece.km),
        ground > 0.5 ? ground : 0,
        chapter.seconds,
        FLIGHT_PACE,
      ),
      total = seconds.reduce((sum, s) => sum + s, 0),
      rest = chapter.seconds - total,
      // Pacing kilometres per second of film.
      rate =
        ground > 0.5 && rest > EPSILON
          ? ground / rest
          : natural / Math.max(EPSILON, total);
    flown.forEach((piece, i) => {
      const near = (progress) =>
        pause &&
        piece.day.storyStops.some(
          (entry) =>
            Math.abs(entry.progress - progress) * piece.day.distanceKm <
            0.02 * piece.km * FLIGHT_PACE,
        );
      piece.pace = seconds[i] * rate;
      // Easing into and out of close-ups leaves less time for the way.
      piece.flight.seconds += seconds[i] * (pause ? 0.65 : 1);
      // Where the car already stands at a stop, the pause brings the ease.
      piece.clock = flightClock([
        piece.shares[0] > 0 || near(piece.from) ? 1 : FLIGHT_END_SPEED,
        piece.shares[1] < 1 || near(piece.to) ? 1 : FLIGHT_END_SPEED,
      ]);
    });
  }
  for (const day of days) if (day.flights.length) measurePace(day);
  return true;
}

/** Cumulative pacing distance along a day's vertices. */
function measurePace(day) {
  let total = 0;
  for (let i = 1; i < day.cumulative.length; i++) {
    const edge = day.edges[i - 1],
      piece = edge.flight && day.flights.find((p) => p.flight === edge.flight);
    if (!piece) total += day.lengths[i - 1];
    else if (!piece.clock) total += edge.km * FLIGHT_PACE;
    else {
      const [from, to] = piece.shares,
        at = (share) =>
          to > from ? piece.clock((share - from) / (to - from)) : 1;
      total += piece.pace * (at(edge.shares[1]) - at(edge.shares[0]));
    }
    day.cumulative[i] = total;
  }
  day.distanceKm = total;
  for (const piece of day.flights) {
    piece.from = total > EPSILON ? day.cumulative[piece.first] / total : 0;
    piece.to = total > EPSILON ? day.cumulative[piece.last] / total : 1;
  }
}

/** Whether a travel segment starts from, and ends at, a stop's close-up. */
function closeUps(segment, dayIndex, closeOpening, intro) {
  const opening = dayIndex === 0 && segment.from === 0;
  return [
    segment.easeIn &&
      (closeOpening || !opening) &&
      (segment.leavesHalt ||
        segment.fromEntries?.length > 0 ||
        (opening && intro > 0)),
    segment.easeOut && (segment.reachesHalt || segment.toEntries?.length > 0),
  ];
}

/** Mark the drives that set off from a pause or end in one, also where the
 * pause belongs to the day before or after. */
function markHalts(days) {
  const segments = days.flatMap((day) => day.segments);
  segments.forEach((segment, i) => {
    segment.leavesHalt = segments[i - 1]?.type === "stop";
    segment.reachesHalt = segments[i + 1]?.type === "stop";
  });
}

/** Prepare the travel segments that contain a flight, once their times are set.
 * Between two close-ups the view opens to the whole flight and closes in again.
 * The aircraft moves in step with that zoom: slowly while the map is large,
 * at full speed once the whole arc is in view, so it always crosses the frame
 * calmly. Every such segment gets the depth of its close-ups (`closeUp`, as
 * zoom at 1080p; also set on the stops beside it) and its speed `profile`. */
function flightSegments(project, days, intro, { width, height }) {
  const settings = project.settings,
    segments = days.flatMap((day) =>
      day.segments.map((segment) => ({ day, segment })),
    ),
    deepest = clamp(
      Number.isFinite(Number(settings.stopZoom))
        ? Number(settings.stopZoom)
        : 11.5,
      9,
      16,
    ),
    limits = segments.map(() => deepest);
  segments.forEach(({ day, segment }, i) => {
    if (segment.type !== "travel" || !day.flights.length) return;
    const flights = segmentViews(day, segment).filter((view) => view.flight);
    if (!flights.length) return;
    segment.flightZoom = Math.min(
      ...flights.map((view) => flightFrame(view.flight, width, height).zoom),
    );
    const limit = clamp(
      segment.flightZoom +
        Math.max(
          1.5,
          segment.duration * FLIGHT_CLOSE_UP_SHARE * FLIGHT_CLOSE_UP_RATE,
        ),
      Math.min(segment.flightZoom + 1.5, deepest),
      deepest,
    );
    for (const k of [i - 1, i, i + 1])
      if (k >= 0 && k < limits.length) limits[k] = Math.min(limits[k], limit);
  });
  // Stops that follow each other, such as an evening and the next morning in
  // one place, share one close-up, also across a few metres between them.
  const joined = (item) =>
    item &&
    (item.segment.type === "stop" || item.segment.duration < SHORT_HOP_SECONDS);
  for (const order of [1, -1])
    segments.forEach((_, k) => {
      const i = order > 0 ? k : segments.length - 1 - k,
        j = i - order;
      if (joined(segments[i]) && joined(segments[j]))
        limits[i] = Math.min(limits[i], limits[j]);
    });
  segments.forEach(({ day, segment }, i) => {
    const before = segments[i - 1]?.segment,
      after = segments[i + 1]?.segment;
    if (segment.type === "stop") {
      segment.closeUp = limits[i];
      return;
    }
    // A stop without a pause between two days has no segment of its own.
    segment.closeUpFrom =
      before?.type === "stop" ? limits[i - 1] : Math.min(limits[i], deepest);
    segment.closeUpTo =
      after?.type === "stop" ? limits[i + 1] : Math.min(limits[i], deepest);
    if (
      !Number.isFinite(segment.flightZoom) ||
      !(segment.easeIn || segment.easeOut)
    )
      return;
    const values = new Float64Array(PROFILE_SAMPLES + 1),
      focus = closeUps(
        segment,
        day.index,
        settings.opening === "closeup",
        intro,
      ),
      near = (t, halts, focused, deep) =>
        (halts ? smooth(t / 0.16) : 1) *
        2 **
          (focused
            ? (segment.flightZoom - deep) *
              (1 - smooth(t / FLIGHT_CLOSE_UP_SHARE))
            : 0);
    let sum = 0;
    for (let k = 1; k <= PROFILE_SAMPLES; k++) {
      const u = (k - 0.5) / PROFILE_SAMPLES;
      sum +=
        near(u, segment.easeIn, focus[0], segment.closeUpFrom) *
        near(1 - u, segment.easeOut, focus[1], segment.closeUpTo);
      values[k] = sum;
    }
    for (let k = 1; k <= PROFILE_SAMPLES; k++) values[k] /= sum;
    segment.profile = values;
  });
}

/** A day's story stops at their places along the route, in travel order. */
function placeStops(day, settings) {
  return day.stops
    .filter((stop, i) => isStopIncluded(stop, i, day.stops, settings))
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
  const stops = sources.flatMap((day) =>
      day.stops.filter((stop, i) =>
        isStopIncluded(stop, i, day.stops, project.settings),
      ),
    ),
    places = stops.filter(
      (stop, i) => !i || haversine(stops[i - 1], stop) > SAME_PLACE_KM,
    ).length;
  return (
    !stops.length ||
    ((movement * 0.16) / stops.length >= MIN_DWELL &&
      movement / Math.max(1, places - 1) >= MIN_LEG_SECONDS)
  );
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
    chosen = filmDays(project),
    // Without a single known place there is nothing to show.
    sources = chosen.some((day) => day.trace.length || day.stops.length)
      ? chosen
      : [];
  const dayDuration = movement / Math.max(1, sources.length),
    bounds = newBounds();
  let previousLongitude = null;
  const built = journeyDays(sources, project.settings),
    days = built.days.map(({ source, route, edges, bridged }, index) => {
      const n = route.length,
        coordinates = [],
        times = new Float64Array(n),
        travelled = new Float64Array(n),
        lengths = new Float64Array(Math.max(0, n - 1)),
        bearings = new Float64Array(Math.max(1, n - 1)),
        localBounds = newBounds();
      let projectedLength = 0,
        validTimes = true,
        ordered = true,
        flightKm = 0;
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
            distance = km(prior, coordinate);
          lengths[i - 1] = distance;
          // Real-world distance: a direct line counts its great-circle length.
          travelled[i] = travelled[i - 1] + edges[i - 1].km;
          if (edges[i - 1].mode === "flight") flightKm += edges[i - 1].km;
          const projectedPrior = mercatorProject({
              lng: prior[0],
              lat: prior[1],
            }),
            projectedCurrent = mercatorProject({ lng, lat: p.lat });
          projectedLength += Math.hypot(
            projectedCurrent.x - projectedPrior.x,
            projectedCurrent.y - projectedPrior.y,
          );
          bearings[i - 1] =
            distance > EPSILON
              ? Math.atan2(
                  -(p.lat - prior[1]),
                  (lng - prior[0]) * Math.cos(rad((p.lat + prior[1]) / 2)),
                )
              : NaN;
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
      const gaps = Uint8Array.from(edges, (edge) => (edge.gap ? 1 : 0)),
        day = {
          ...source,
          index,
          referenceLongitude: coordinates[0]?.[0] ?? previousLongitude,
          coordinates,
          cumulative: new Float64Array(n),
          times,
          gaps,
          styles: Uint8Array.from(edges, (edge) => edge.style),
          modes: edges.map((edge) => edge.mode),
          vehicles: edges.map((edge) => edge.vehicle),
          edges,
          lengths,
          bearings,
          distanceKm: 0,
          travelled,
          travelKm: travelled.at(-1) ?? 0,
          flightKm,
          flights: [],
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
      // The part of each flight that belongs to this day.
      edges.forEach((edge, i) => {
        if (!edge.flight) return;
        let piece = day.flights.at(-1);
        if (piece?.flight !== edge.flight) {
          piece = { flight: edge.flight, day, first: i, shares: edge.shares };
          day.flights.push(piece);
          edge.flight.pieces.push(piece);
        }
        piece.last = i + 1;
        piece.shares = [piece.shares[0], edge.shares[1]];
        piece.km = edge.flight.km * (piece.shares[1] - piece.shares[0]);
      });
      measurePace(day);
      return day;
    });
  for (const day of days) {
    day.storyStops = placeStops(day, project.settings);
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
  if (
    paceFlights(days, built.flights, {
      travel: movement - (timing?.total ?? 0),
      pause,
    })
  )
    for (const day of days) day.storyStops = placeStops(day, project.settings);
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
  const halts = (day, atEnd) => {
    const groups = pause ? stopGroups(day) : [],
      group = atEnd ? groups.at(-1) : groups[0];
    if (!group) return false;
    if (day.distanceKm <= EPSILON) return true;
    return (
      (atEnd ? group.progress > 1 - 1e-7 : group.progress < 1e-7) &&
      (!timing || timing.of(group).pause > 0)
    );
  };
  for (const day of days) {
    paceDay(day, day.duration, {
      timing: timing?.of ?? null,
      // The vehicle also sets off from, or halts for, a neighbouring day's pause.
      first: day.index === 0 || halts(days[day.index - 1], true),
      last: day.index === days.length - 1 || halts(days[day.index + 1], false),
      pause,
    });
  }
  const reference = referenceSize({ project });
  markHalts(days);
  if (built.flights.length) flightSegments(project, days, intro, reference);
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
    recordedModes: built.recordedModes,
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
  const carLength = roadCarLength(state, 1080, 1920) / 2 ** state.zoom,
    { sampleIndex, nextIndex, sampleFraction } = state,
    here = mix(
      table.arc[sampleIndex] ?? 0,
      table.arc[nextIndex] ?? 0,
      sampleFraction ?? 0,
    ),
    total = table.arc.at(-1),
    next = plan.days[day.index + 1],
    flying = day.edges?.[sampleIndex]?.flight ?? null;
  if (flying) {
    // An aircraft points exactly along its arc, up to the very landing.
    const piece = day.flights.find((p) => p.flight === flying),
      from = table.arc[piece.first],
      to = table.arc[piece.last],
      reach = (to - from) / 200,
      a = pointAtArc(table, Math.max(from, here - reach)),
      b = pointAtArc(table, Math.min(to, here + reach));
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  const takeOff = day.flights?.find((p) => table.arc[p.first] >= here),
    // A car on its way to the airport does not turn towards the flight yet.
    reach = takeOff ? table.arc[takeOff.first] - here : Infinity;
  if (reach < carLength * 0.3) {
    const end = here + reach,
      back = pointAtArc(table, Math.max(0, end - carLength * 0.3)),
      front = pointAtArc(table, end);
    return Math.hypot(front.x - back.x, front.y - back.y) > 0
      ? Math.atan2(front.y - back.y, front.x - back.x)
      : null;
  }
  const along = (distance) =>
      here + Math.min(distance, reach) <= total || !next
        ? pointAtArc(table, here + Math.min(distance, reach))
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
  const vehicles = vehicleTrack(plan, count, step),
    changes = new Set(
      vehicles.slice(1).map(({ time }) => Math.ceil(time / step)),
    );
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
    // The next vehicle appears already facing its own way, instead of turning
    // on the spot like the one before it.
    if (changes.has(i))
      previous = headingAfter(plan, i, count, step) ?? previous;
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
    vehicles,
    ...cameraTables(plan, count, step),
  };
}

/** Where the vehicle points once it moves on after sample `from`. */
function headingAfter(plan, from, count, step) {
  for (let i = from; i <= count; i++) {
    const state = frameState(plan, i * step);
    if (state.phase === "outro") return null;
    if (state.phase !== "travel" || state.routeKm <= EPSILON) continue;
    if (state.segment && state.routeProgress - state.segment.from < 1e-9)
      continue;
    return headingBearing(plan, state, mercatorProject(state.position));
  }
  return null;
}

/** Which vehicle is on screen when: `[{ time, id, mode }]`, each from its time
 * until the next. A vehicle changes where its connection begins, or halfway
 * through a pause made there. One that would only flicker by (see
 * MIN_VEHICLE_SECONDS) is left out, and its longer neighbour carries on. */
function vehicleTrack(plan, count, step) {
  const list = [],
    start = plan.intro,
    end = plan.duration - plan.outro;
  for (let i = 0; i <= count; i++) {
    const time = clamp(i * step, start, Math.max(start, end - 1e-6)),
      state = frameState(plan, time),
      edge = state.day && edgeAt(plan, state);
    if (!edge) continue;
    const last = list.at(-1);
    if (last?.id === edge.vehicle) last.to = i + 1;
    else list.push({ id: edge.vehicle, mode: edge.mode, from: i, to: i + 1 });
  }
  const minimum = MIN_VEHICLE_SECONDS / step;
  while (list.length > 1) {
    let shortest = 0;
    for (let i = 1; i < list.length; i++)
      if (list[i].to - list[i].from < list[shortest].to - list[shortest].from)
        shortest = i;
    const run = list[shortest],
      before = list[shortest - 1],
      after = list[shortest + 1];
    if (run.to - run.from >= minimum) break;
    // An aircraft does not carry on along a road if anything else can.
    const weight = (other) =>
      other && other.to - other.from - (other.mode === "flight" ? 1e6 : 0);
    if (!after || (before && weight(before) >= weight(after)))
      before.to = run.to;
    else after.from = run.from;
    list.splice(shortest, 1);
    for (let i = list.length - 1; i > 0; i--)
      if (list[i].id === list[i - 1].id) {
        list[i - 1].to = list[i].to;
        list.splice(i, 1);
      }
  }
  return list.map(({ id, mode, from }, i) => ({
    time: i ? (from - 0.5) * step : 0,
    id,
    mode,
  }));
}
/** The connection whose vehicle `state` shows. */
function edgeAt(plan, state) {
  const { day, sampleIndex } = state,
    current = day.edges[sampleIndex] ?? null;
  if (state.phase !== "stop") return current;
  const { segment } = state,
    halfway =
      state.dayLocal >= segment.start + Math.max(EPSILON, segment.duration) / 2;
  // Standing at a stop: first the vehicle that arrived, then the one that
  // leaves, which may only be found on a later day.
  if (halfway) {
    const at = day.distanceKm * state.routeProgress + 1e-9;
    for (let i = sampleIndex; i < day.edges.length; i++)
      if (day.cumulative[i + 1] > at) return day.edges[i];
    for (const next of plan.days.slice(day.index + 1)) {
      const edge = next.edges.find((_, i) => next.lengths[i] > EPSILON);
      if (edge) return edge;
    }
  } else if (state.routeProgress <= 1e-9)
    for (const previous of plan.days.slice(0, day.index).reverse()) {
      const edge = previous.edges.findLast(
        (_, i) => previous.lengths[i] > EPSILON,
      );
      if (edge) return edge;
    }
  return current;
}
/** Index of the vehicle on screen at map time `time`. */
function vehicleAt(track, time) {
  let low = 0,
    high = track.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >>> 1;
    if (track[middle].time <= time) low = middle;
    else high = middle - 1;
  }
  return low;
}
/** What `vehicleLength` needs to know about the vehicle on screen: the size the
 * user chose and, around a change, the other vehicle and its share. */
function vehicleSize(plan, time) {
  const track = plan.motion?.vehicles ?? [],
    vehicleScale = (plan.project.settings.vehicleSize ?? 100) / 100,
    index = vehicleAt(track, time);
  for (const other of [index - 1, index + 1]) {
    if (!track[other]) continue;
    const share = smooth(
      0.5 -
        Math.abs(time - track[Math.max(index, other)].time) /
          VEHICLE_CHANGE_SECONDS,
    );
    if (share > 0)
      return {
        vehicleScale,
        vehicleOther: track[other].id,
        vehicleShare: share,
      };
  }
  return { vehicleScale };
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

/** The centre moved by `amount` of what keeps a frame between the map's upper
 * and lower edge. */
function withinWorld(center, zoom, height, amount) {
  const half = height / 2 / 2 ** zoom,
    { x, y } = mercatorProject(center),
    inside = half < 256 ? clamp(y, half, 512 - half) : 256;
  return Math.abs(inside - y) * amount < EPSILON
    ? center
    : mercatorUnproject({ x, y: mix(y, inside, amount) });
}

/** The framing that shows a whole flight at once: the centre, in Mercator world
 * units, and the zoom. */
function flightFrame(flight, width, height) {
  const cached = (flight.frames ??= new Map()),
    key = `${width}x${height}`;
  if (cached.has(key)) return cached.get(key);
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    length = 0;
  for (const { day, first, last } of flight.pieces) {
    const { arc, points } = arcTable(day);
    length += arc[last] - arc[first];
    for (const { x, y } of points.slice(first, last + 1)) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  const area = FLIGHT_FRAME[height > width * 1.2 ? "portrait" : "other"],
    offset = Math.log2(Math.min(width, height) / 1080),
    zoom = clamp(
      Math.log2(
        Math.min(
          ((area.right - area.left) * width) / Math.max(1e-9, maxX - minX),
          ((area.bottom - area.top) * height) / Math.max(1e-9, maxY - minY),
          (FLIGHT_SPEED * Math.min(width, height) * (flight.seconds || 1)) /
            Math.max(1e-9, length),
        ),
      ),
      2 + offset,
      10 + offset,
    ),
    scale = 2 ** zoom,
    // The map has no picture beyond the poles.
    half = height / 2 / scale,
    y =
      (minY + maxY) / 2 -
      (((area.top + area.bottom) / 2 - 0.5) * height) / scale,
    frame = {
      x: (minX + maxX) / 2,
      y: half < 256 ? clamp(y, half, 512 - half) : 256,
      zoom,
    };
  cached.set(key, frame);
  return frame;
}

/** Smooth the travel camera's zoom with a Gaussian in time, blended back to the
 * exact value at the start and end of the drive so the intro and ending stay
 * unchanged. */
function cameraTables(plan, count, step) {
  const { width, height } = referenceSize(plan),
    raw = new Float64Array(count + 1),
    // With flights: each sample's flight, the zoom of plain travel there, and
    // how far a stop's close-up has taken over.
    flights = plan.days.some((day) => day.flights.length)
      ? new Array(count + 1).fill(null)
      : null,
    travel = new Float64Array(count + 1),
    closeness = new Float64Array(count + 1),
    closeUp = new Float64Array(count + 1),
    departing = new Array(count + 1).fill(false),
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
    // The first sample of the drive must not miss it by a rounding error.
    const state = frameState(
        plan,
        inDrive(i) ? Math.max(start, i * step) : i * step,
        width,
        height,
      ),
      car = mercatorProject(state.position || state.center);
    // Unwrap across the antimeridian so averages stay on the route.
    carX[i] = i ? car.x + 512 * Math.round((carX[i - 1] - car.x) / 512) : car.x;
    carY[i] = car.y;
    raw[i] =
      continuous && inDrive(i) && state.day?.distanceKm <= EPSILON
        ? NaN
        : state.zoom;
    if (state.phase === "stop") pauseDistance[i] = 0;
    departing[i] = state.departing;
    if (flights) {
      if (state.phase === "travel") flights[i] = state.flight;
      travel[i] = state.travelZoom;
      closeness[i] = state.closeness;
      closeUp[i] = state.closeUpZoom;
    }
  }
  const framing = flights
    ? flightFraming({ flights, travel, pauseDistance, inDrive, count, step })
    : null;
  if (framing)
    for (let i = 0; i <= count; i++)
      if (inDrive(i) && !Number.isNaN(raw[i]) && pauseDistance[i] > 0)
        raw[i] = mix(framing.zooms[i], closeUp[i], closeness[i]);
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
  if (!continuous)
    reachPauses(raw, {
      pauseDistance,
      departing,
      inDrive,
      count,
      step,
      carX,
      carY,
      height,
      // The close-up opening hands over like a pause.
      opened: start > 0 && plan.project.settings.opening === "closeup",
    });
  // A direct opening waits at the departure in the framing it drives off with,
  // which a flight ahead may have widened.
  for (let i = count - 1; i >= 0; i--)
    if (departing[i] && inDrive(i) && inDrive(i + 1)) raw[i] = raw[i + 1];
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
  const zooms = Float64Array.from(raw);
  for (let i = 0; i <= count; i++) {
    const time = i * step;
    if (continuous ? !inDrive(i) : time <= start || time >= end) continue;
    // Towards a pause the average narrows, so that it ends exactly in the
    // pause's zoom and still leaves no edge on the way there.
    const sigma =
      (continuous
        ? ZOOM_SMOOTHING
        : Math.min(
            ZOOM_SMOOTHING,
            Math.min(time - start, end - time, pauseDistance[i]) / 2,
          )) / step;
    if (sigma < 0.1) continue;
    const reach = Math.ceil(sigma * 3);
    let sum = 0,
      weight = 0;
    for (let k = -reach; k <= reach; k++) {
      const j = i + k;
      if (j < 0 || j > count || j * step < start || j * step > end) continue;
      const share = Math.exp(-((k / sigma) ** 2) / 2);
      sum += raw[j] * share;
      weight += share;
    }
    zooms[i] = sum / weight;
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
    width,
    height,
    launchZoom,
    ...(plan.project.settings.camera === "follow"
      ? {}
      : smoothCamera(
          {
            carX,
            carY,
            zooms: shown,
            pauseDistance,
            inDrive,
            count,
            step,
            framing,
          },
          { width, height, start, end },
        )),
  };
}

/** Keep the zoom of a pausing film within reach of its pauses, so that no short
 * way between two of them, and no day that sets off at once, cuts from one view
 * to another. The pauses themselves keep their zoom. */
function reachPauses(
  raw,
  {
    pauseDistance,
    departing,
    inDrive,
    count,
    step,
    carX,
    carY,
    height,
    opened,
  },
) {
  const low = new Float64Array(count + 1).fill(-Infinity),
    high = new Float64Array(count + 1).fill(Infinity),
    isPause = (i) =>
      inDrive(i) &&
      ((pauseDistance[i] === 0 && !departing[i]) ||
        (opened && (i === 0 || !inDrive(i - 1)))),
    // The closest view in which the map does not run by too fast.
    calmZoom = (i) => {
      const a = Math.max(0, i - 1),
        b = Math.min(count, i + 1),
        speed =
          Math.hypot(carX[b] - carX[a], carY[b] - carY[a]) / ((b - a) * step);
      return Math.log2((MAP_SPEED * height) / Math.max(EPSILON, speed));
    };
  for (const direction of [1, -1]) {
    const within = (i) => i >= 0 && i <= count;
    for (let i = direction > 0 ? 0 : count; within(i); i += direction) {
      const next = i + direction;
      if (!isPause(i) || !within(next) || !inDrive(next) || isPause(next))
        continue;
      let hurry = 1;
      const leg = (use) => {
        for (
          let j = next;
          within(j) && inDrive(j) && !isPause(j);
          j += direction
        )
          use(j, zoomReach(Math.abs(j - i) * step));
      };
      leg((j, reach) => {
        hurry = Math.max(hurry, (raw[i] - calmZoom(j)) / reach);
      });
      hurry = Math.min(hurry, ZOOM_HURRY);
      leg((j, reach) => {
        low[j] = Math.max(low[j], raw[i] - reach * hurry);
        high[j] = Math.min(high[j], raw[i] + reach);
      });
    }
  }
  let last = -1;
  for (let i = 0; i <= count; i++) {
    if (!inDrive(i)) continue;
    last = i;
    if (!isPause(i))
      raw[i] =
        low[i] > high[i]
          ? (low[i] + high[i]) / 2
          : clamp(raw[i], low[i], high[i]);
  }
  // The ending widens from the zoom the drive arrived at.
  if (last >= 0 && last < count) raw[last + 1] = raw[last];
}

/** Lead the camera into and out of the framing of flights. On the ground next
 * to a flight the zoom may differ from the flight's only as far as
 * FLIGHT_ZOOM_RATE allows in the time between, so the view widens early, closes
 * in gently and never pumps on a short hop. A pause at a stop starts afresh.
 * Returns the travel `zooms`, the nearest flight per sample and its `weights`:
 * 1 where the camera frames the flight, falling to 0 as the ground's own
 * framing takes over. */
function flightFraming({
  flights,
  travel,
  pauseDistance,
  inDrive,
  count,
  step,
}) {
  const zooms = Float64Array.from(travel),
    weights = new Float64Array(count + 1),
    nearest = [...flights];
  for (const direction of [1, -1]) {
    let limit = Infinity,
      flight = null,
      base = 0;
    for (
      let i = direction > 0 ? 0 : count;
      i >= 0 && i <= count;
      i += direction
    ) {
      if (!inDrive(i) || pauseDistance[i] === 0) {
        limit = Infinity;
        flight = null;
        continue;
      }
      limit += FLIGHT_ZOOM_RATE * step;
      if (flights[i]) {
        // A hop beside a long flight keeps the view the long one needs.
        flight = flights[i];
        base = limit = Math.min(limit, travel[i]);
        zooms[i] = Math.min(zooms[i], limit);
        weights[i] = 1;
        continue;
      }
      if (limit < zooms[i]) zooms[i] = limit;
      const weight = flight ? 1 - smooth(limit - base) : 0;
      if (weight > weights[i]) {
        weights[i] = weight;
        nearest[i] = flight;
      }
    }
  }
  return { zooms, weights, flights: nearest };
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
  { carX, carY, zooms, pauseDistance, inDrive, count, step, framing },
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
    // How far the car may be from the centre, across and down. A flight crosses
    // the frame while the camera holds the whole of it in view.
    flown = (i) => (anchored(i) ? 0 : (framing?.weights[i] ?? 0)),
    roomX = Float64Array.from(zooms, (_, i) =>
      mix(CAMERA_SAFE * short, 0.36 * width, flown(i)),
    ),
    roomY = Float64Array.from(zooms, (_, i) =>
      mix(CAMERA_SAFE * short, 0.33 * height, flown(i)),
    ),
    // Distance from the centre as a share of that room.
    strain = (i, dx, dy) =>
      Math.hypot(dx / roomX[i], dy / roomY[i]) * 2 ** zooms[i];
  for (let i = 0; i <= count; i++) {
    let j = i;
    while (!anchored(i) && j < i + shift && j < count && !anchored(j)) j++;
    const scale = 2 ** zooms[i],
      dx = carX[j] - carX[i],
      dy = carY[j] - carY[i],
      lead = Math.min(1, (CAMERA_LEAD * short) / (Math.hypot(dx, dy) * scale));
    let offsetX = dx * lead,
      offsetY = dy * lead;
    if (flown(i) > 0) {
      const frame = flightFrame(framing.flights[i], width, height),
        x = frame.x + 512 * Math.round((carX[i] - frame.x) / 512) - carX[i],
        y = frame.y - carY[i],
        fit = Math.min(1, 0.92 / Math.max(EPSILON, strain(i, x, y)));
      offsetX = mix(offsetX, x * fit, flown(i));
      offsetY = mix(offsetY, y * fit, flown(i));
    }
    targetX[i] = carX[i] + offsetX;
    targetY[i] = carY[i] + offsetY;
    weights[i] = (anchored(i) ? anchor : 1) * pixels[i];
  }
  let cameraX, cameraY;
  for (let round = 0; round < 10; round++) {
    cameraX = smoothPath(targetX, weights, lambda);
    cameraY = smoothPath(targetY, weights, lambda);
    let outside = false;
    for (let i = 0; i <= count; i++) {
      if (strain(i, carX[i] - cameraX[i], carY[i] - cameraY[i]) > 1) {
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
  return { cameraX, cameraY, ...(framing && { roomX, roomY }) };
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

/** The stretches of a travel segment in the air and on the ground, each of which
 * the camera frames on its own: [{ from, to, flight, bounds }]. */
function segmentViews(day, segment) {
  if (segment.views) return segment.views;
  const views = [],
    add = (from, to, piece) => {
      if (to - from <= 1e-9) return;
      const a = sampleRoute(day, from),
        b = sampleRoute(day, to),
        { arc } = arcTable(day),
        at = (s) => mix(arc[s.sampleIndex], arc[s.nextIndex], s.sampleFraction);
      views.push({
        from,
        to,
        flight: piece?.flight ?? null,
        bounds: boundsBetween(day, from, to),
        projectedLength: at(b) - at(a),
        duration:
          (segment.duration * (to - from)) /
          Math.max(EPSILON, segment.to - segment.from),
      });
    };
  let cursor = segment.from;
  for (const piece of day.flights) {
    const from = clamp(piece.from, segment.from, segment.to),
      to = clamp(piece.to, segment.from, segment.to);
    if (to - from <= 1e-9) continue;
    add(cursor, from, null);
    add(from, to, piece);
    cursor = to;
  }
  add(cursor, segment.to, null);
  segment.views = views;
  return views;
}
/** The travel zoom of a segment at `progress` along its day. */
function travelZoomAt(day, segment, progress, size) {
  const { width, height, stopZoom, zoomOffset } = size;
  if (!day.flights?.length)
    return segmentZoom(day, segment, width, height, stopZoom, zoomOffset);
  const views = segmentViews(day, segment),
    view = views.find((item) => progress <= item.to) ?? views.at(-1);
  if (!view)
    return segmentZoom(day, segment, width, height, stopZoom, zoomOffset);
  return view.flight
    ? flightFrame(view.flight, width, height).zoom
    : segmentZoom(
        { ...view, passThrough: day.passThrough },
        view,
        width,
        height,
        stopZoom,
        zoomOffset,
      );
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
  const closeOpening = plan.project.settings.opening === "closeup",
    size = { width, height, stopZoom, zoomOffset };
  let routeProgress = 0,
    zoom = stopZoom,
    phase = "travel",
    activeStop = null,
    upcomingStop = null,
    travelFraction = 0,
    travelZoom = stopZoom,
    closeUpZoom = stopZoom,
    closeness = 0,
    departing = false,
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
      if (segment.closeUp) zoom = segment.closeUp + zoomOffset;
      // A direct opening pauses at the departure in the drive's framing.
      if (!closeOpening && dayIndex === 0 && segment.from === 0) {
        const next = day.segments.find((item) => item.type === "travel");
        if (next) {
          zoom = travelZoomAt(day, next, 0, size);
          departing = true;
        }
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
      travelZoom = travelZoomAt(day, segment, routeProgress, size);
      // Close-ups belong to stops where the car actually pauses. A direct
      // opening starts the drive at its travel framing instead.
      const [hasDepartureFocus, hasArrivalFocus] = closeUps(
          segment,
          dayIndex,
          closeOpening,
          plan.intro,
        ),
        // The way from a close-up to the view of a whole flight is long.
        share = segment.flightZoom ? FLIGHT_CLOSE_UP_SHARE : 0.3,
        departure = hasDepartureFocus ? 1 - smooth(u / share) : 0;
      const arrival = hasArrivalFocus ? smooth((u - 1 + share) / share) : 0;
      closeness = Math.max(departure, arrival);
      const deep =
        departure > arrival ? segment.closeUpFrom : segment.closeUpTo;
      if (deep) closeUpZoom = deep + zoomOffset;
      zoom = mix(travelZoom, closeUpZoom, closeness);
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
  if (tableMatches && (phase === "travel" || departing) && !inIntro)
    // The ending widens from the zoom the drive arrived at.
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
      x = tableValue(table.cameraX, index),
      y = tableValue(table.cameraY, index),
      // The hard limit lies a little outside the room the path was planned in.
      slack = (CAMERA_LIMIT / CAMERA_SAFE) * (width / table.width),
      room = CAMERA_LIMIT * Math.min(width, height),
      fit = Math.min(
        1,
        1 /
          (scale *
            Math.hypot(
              x /
                (table.roomX
                  ? Math.min(
                      0.42 * width,
                      tableValue(table.roomX, index) * slack,
                    )
                  : room),
              y /
                (table.roomY
                  ? Math.min(
                      0.4 * height,
                      tableValue(table.roomY, index) * slack,
                    )
                  : room),
            )),
      ),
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
    // The opening zooms straight to the framing the drive starts with, or to
    // the close-up of the departure.
    const target =
      launchZoom ?? frameState(plan, plan.intro, width, height).zoom;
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
  // The closing card covers the edges of its map; everywhere else the frame
  // stays on the map, which ends short of the poles.
  center = withinWorld(
    center,
    zoom,
    height,
    inOutro && plan.showStats ? 1 - smooth(endingProgress * 4) : 1,
  );
  const edge = day.edges?.[sample.sampleIndex],
    mode = phase === "travel" ? (edge?.mode ?? "drive") : "drive",
    // Until the film's vehicles are planned, each connection shows its own.
    shown = plan.motion?.vehicles?.[vehicleAt(plan.motion.vehicles, time)] ?? {
      id: edge?.vehicle ?? plan.project.settings.vehicle,
      mode: edge?.mode ?? "drive",
    },
    flight = edge?.flight ?? null,
    flown = flight
      ? mix(edge.shares[0], edge.shares[1], sample.sampleFraction)
      : 0,
    lift =
      flight &&
      phase !== "outro" &&
      VEHICLES[shown.id]?.mode === "flight" &&
      plan.project.settings.flightLift !== false
        ? smooth(flown / LIFT_SHARE) * smooth((1 - flown) / LIFT_SHARE)
        : 0;
  return {
    phase,
    mode,
    vehicle: shown.id,
    vehicleMode: shown.mode,
    ...vehicleSize(plan, time),
    flight,
    flightProgress: flown,
    lift,
    time,
    dayIndex,
    day,
    dayProgress,
    dayLocal,
    departing: departing && phase === "stop",
    travelZoom,
    closeness,
    closeUpZoom,
    routeProgress,
    routeKm: day.distanceKm * routeProgress,
    // Kilometres really travelled on this day so far.
    travelledKm: day.travelled?.length
      ? mix(
          day.travelled[sample.sampleIndex],
          day.travelled[sample.nextIndex],
          sample.sampleFraction,
        )
      : 0,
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
