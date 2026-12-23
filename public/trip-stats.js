import { distanceKm, filmDays, isStopIncluded } from "./model.js";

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
    distance = estimatedDistance * (miles ? 0.621371192237334 : 1),
    overnightStays = recordedNights(days),
    metrics = [
      {
        key: "distance",
        value: Math.round(distance).toLocaleString("en-US"),
        label: miles ? "mi · est." : "km · est.",
      },
      {
        key: "days",
        value: String(days.length),
        label: days.length === 1 ? "day" : "days",
      },
      {
        key: "places",
        value: String(places.size),
        label: places.size === 1 ? "place" : "places",
      },
    ];
  if (overnightStays)
    metrics.push({
      key: "nights",
      value: String(overnightStays),
      label: overnightStays === 1 ? "night" : "nights",
    });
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

/** "12 Oct · 1,234 km": the day's date and the distance driven so far, in the
 * country-name language and the film's distance unit. */
export function odometerText(plan, state) {
  const index = plan.days.indexOf(state.day);
  if (index < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(state.day.date ?? "")) return "";
  const settings = plan.project.settings,
    locale = settings.countryLanguage || "en",
    miles = settings.units === "mi",
    km =
      plan.days
        .slice(0, index)
        .reduce((sum, day) => sum + (day.travelKm ?? day.distanceKm), 0) +
      (state.travelledKm ?? state.routeKm ?? 0),
    date = new Date(`${state.day.date}T12:00:00Z`).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }),
    distance = Math.round(miles ? km * 0.621371 : km).toLocaleString(locale);
  return `${date} · ${distance} ${miles ? "mi" : "km"}`;
}
