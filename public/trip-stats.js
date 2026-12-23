import { distanceKm, filmDays, isStopIncluded } from "./model.js";
import {
  countedWord,
  estimatedShort,
  filmNumber,
  shortDate,
} from "./film-text.js";

export const MILES_PER_KM = 0.621371192237334;

/** Shared editorial layout. Map bounds leave room for Story-safe type above
 * and a compact distance-led recap below; no opaque statistics panel is needed. */
export function endingLayout(width, height) {
  const portrait = height > width * 1.2,
    landscape = width > height * 1.2,
    x = width * 0.1,
    contentWidth = width * 0.8;
  const header = {
    x,
    y: height * (portrait ? 0.14 : landscape ? 0.065 : 0.08),
    width: contentWidth,
    height: height * (portrait ? 0.105 : landscape ? 0.17 : 0.16),
  };
  const recap = {
    x,
    y: height * (portrait ? 0.715 : landscape ? 0.715 : 0.705),
    width: contentWidth,
    height: height * (portrait ? 0.145 : landscape ? 0.2 : 0.205),
  };
  return {
    map: {
      left: width * 0.1,
      top: height * (portrait ? 0.285 : landscape ? 0.285 : 0.28),
      right: width * 0.9,
      bottom: height * (portrait ? 0.665 : landscape ? 0.66 : 0.655),
    },
    header,
    recap,
    // Compatibility alias for camera/geometry checks written before the
    // overview changed from a panel to an unboxed editorial composition.
    card: recap,
  };
}

function offsetMinutes(time) {
  const match = time.match(/([+-])(\d{2}):(\d{2})$/);
  return match ? (match[1] === "+" ? 1 : -1) * (+match[2] * 60 + +match[3]) : 0;
}

/** Index 150 m place clusters on a three-dimensional Earth-centred grid.
 * Nearby surface points are also nearby in each Cartesian axis, including at
 * the poles and antimeridian. Check only 27 adjacent cells, then use the actual
 * geodesic distance; preserve the first matching cluster's insertion order.
 * Clusters' representatives are always more than 150 m apart, which bounds
 * the number of candidates in these fixed-size neighbouring cells. */
function placeIndex() {
  const cells = new Map(),
    radius = 0.15;
  let size = 0;
  const cellAt = ({ lat, lng }) => {
    const latitude = (lat * Math.PI) / 180,
      longitude = (lng * Math.PI) / 180,
      r = 6371.0088 / radius,
      horizontal = r * Math.cos(latitude);
    return [
      Math.floor(horizontal * Math.cos(longitude)),
      Math.floor(horizontal * Math.sin(longitude)),
      Math.floor(r * Math.sin(latitude)),
    ];
  };
  return {
    get size() {
      return size;
    },
    getOrAdd(position, create = () => ({})) {
      const [x, y, z] = cellAt(position);
      let match = null;
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++) {
            const entries = cells.get(`${x + dx},${y + dy},${z + dz}`);
            if (!entries) continue;
            for (const candidate of entries)
              if (
                (!match || candidate.order < match.order) &&
                distanceKm([candidate.position, position]) <= radius
              )
                match = candidate;
          }
      if (match) return match.value;
      const key = `${x},${y},${z}`,
        value = create(),
        entry = { position, value, order: size++ };
      if (cells.has(key)) cells.get(key).push(entry);
      else cells.set(key, [entry]);
      return value;
    },
  };
}

/** Visits may be split by the importer at midnight. Join adjacent intervals at
 * the same place before checking a recorded stay, without guessing from gaps in
 * GPS samples. A night requires a stay of at least four hours across midnight.
 * Only nights whose preceding local calendar day is included are counted.
 * Returns each overnight stay's arrival stop and its counted nights, in
 * arrival order. */
export function overnightStays(days) {
  const dates = new Set(days.map((day) => day.date)),
    clusters = [],
    index = placeIndex();
  for (const day of days) {
    for (const stop of day.stops) {
      if (!(stop.durationMinutes > 0)) continue;
      const start = Date.parse(stop.arrival);
      if (!Number.isFinite(start)) continue;
      const cluster = index.getOrAdd(stop, () => {
        const value = { intervals: [] };
        clusters.push(value);
        return value;
      });
      cluster.intervals.push({
        start,
        end: start + stop.durationMinutes * 60000,
        offset: offsetMinutes(stop.arrival),
        stop,
      });
    }
  }
  const stays = [];
  for (const cluster of clusters) {
    cluster.intervals.sort((a, b) => a.start - b.start);
    const merged = [];
    for (const interval of cluster.intervals) {
      const previous = merged.at(-1);
      if (previous && interval.start <= previous.end + 60000)
        previous.end = Math.max(previous.end, interval.end);
      else merged.push({ ...interval });
    }
    for (const interval of merged) {
      if (interval.end - interval.start < 4 * 3600000) continue;
      const start = interval.start + interval.offset * 60000,
        end = interval.end + interval.offset * 60000,
        dayMs = 86400000;
      // The first boundary is strictly after arrival: a midnight continuation
      // cannot invent a night on an excluded/unrecorded previous day.
      const nights = [];
      for (
        let midnight = (Math.floor(start / dayMs) + 1) * dayMs;
        midnight <= end;
        midnight += dayMs
      ) {
        const date = new Date(midnight - dayMs).toISOString().slice(0, 10);
        if (dates.has(date)) nights.push(date);
      }
      if (nights.length)
        stays.push({ stop: interval.stop, arrival: interval.start, nights });
    }
  }
  return stays.sort((a, b) => a.arrival - b.arrival);
}
function recordedNights(days) {
  return new Set(overnightStays(days).flatMap((stay) => stay.nights)).size;
}

/** Statistics describe only included film days. Distance is an estimate between
 * recorded points, places are selected markers within 150 m, and nights are
 * evidenced by timed visits. No country, hotel or continuous-driving inference. */
export function getTripStats(project, plan) {
  const days = plan?.days || filmDays(project),
    estimatedDistance = days.reduce(
      (sum, day) =>
        sum + (day.travelKm ?? day.distanceKm ?? distanceKm(day.trace)),
      0,
    ),
    places = placeIndex();
  for (const day of days) {
    const stops = day.storyStops
      ? day.storyStops.map((item) => item.stop)
      : day.stops.filter((stop, index) =>
          isStopIncluded(stop, index, day.stops, project.settings),
        );
    for (const stop of stops) places.getOrAdd(stop);
  }
  const miles = ["mi", "miles"].includes(project.settings.units),
    language = project.settings.countryLanguage,
    distance = estimatedDistance * (miles ? MILES_PER_KM : 1),
    overnightStays = recordedNights(days),
    counted = (key, n) => ({
      key,
      value: filmNumber(n, language),
      label: countedWord(key, n, language),
    }),
    metrics = [
      {
        key: "distance",
        value: filmNumber(distance, language),
        label: `${miles ? "mi" : "km"} · ${estimatedShort(language)}`,
      },
      counted("days", days.length),
      counted("places", places.size),
    ];
  if (overnightStays) metrics.push(counted("nights", overnightStays));
  return {
    distanceKm: estimatedDistance,
    distance,
    distanceUnit: miles ? "mi" : "km",
    includedDays: days.length,
    places: places.size,
    overnightStays,
    hasDistanceEstimate: true,
    metrics,
  };
}

/** Kilometres covered by plane, train or boat, the longest first: only what the
 * data says, and only where it is a real part of the way. A flight counts the
 * great circle between its airports, not the arc drawn for it. */
export function distanceByMode(plan) {
  const sums = { flight: 0, rail: 0, boat: 0 };
  let total = 0;
  for (const day of plan.days) {
    total += day.travelKm;
    sums.flight += day.flightKm ?? 0;
    for (let i = 1; i < day.coordinates.length; i++) {
      const mode = day.modes?.[i - 1];
      if (mode === "rail" || mode === "boat")
        sums[mode] += day.travelled[i] - day.travelled[i - 1];
    }
  }
  return Object.entries(sums)
    .map(([mode, km]) => ({ mode, km }))
    .filter(({ km }) => km >= 10 && km >= total * 0.02)
    .sort((a, b) => b.km - a.km);
}

/** What the counter shows: the day's date and the distance covered so far, in
 * the film's language and distance unit; null outside a dated day. */
export function odometerReading(plan, state) {
  const index = plan.days.indexOf(state.day),
    { countryLanguage: language, units } = plan.project.settings,
    date = index < 0 ? "" : shortDate(state.day.date, language);
  if (!date) return null;
  const km =
    plan.days.slice(0, index).reduce((sum, day) => sum + day.travelKm, 0) +
    (state.travelledKm ?? 0);
  return {
    date,
    distance: filmNumber(units === "mi" ? km * MILES_PER_KM : km, language),
    unit: units === "mi" ? "mi" : "km",
  };
}
/** "Sep 1 · 1,234 km" */
export function odometerText(plan, state) {
  const reading = odometerReading(plan, state);
  return reading ? `${reading.date} · ${reading.distance} ${reading.unit}` : "";
}
