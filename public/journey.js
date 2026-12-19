/** Journey analysis shared by the film plan and the road-gap filler.
 *
 * Works on the recorded samples of the included days as one continuous
 * sequence. It never changes the source arrays. It removes isolated samples
 * that contradict their neighbours, labels each connection with a travel mode,
 * and finds real recording gaps. Labels come from the export's activity
 * records; speed decides only where no label covers a connection.
 */

const EARTH_KM = 6371.0088;
const rad = (degrees) => (degrees * Math.PI) / 180;

/** A detour to one sample and straight back, reached or left at this speed,
 * contradicts the recording around it. Google activity endpoints occasionally
 * carry such a stale location at the same minute as a visit elsewhere. */
export const SPIKE_KMH = 200;
/** Unlabelled connections this long and this fast are flights. */
export const FLIGHT_MIN_KM = 100;
export const FLIGHT_MIN_KMH = 250;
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

/** Describe the connection a → b. `label` is the activity mode at its
 * midpoint, or null. Unknown surface travel is drawn like driving. */
export function classifyEdge(a, b, label = null) {
  const km = haversineKm(a, b),
    hours = Math.max(0, hoursBetween(a, b)),
    speed = speedKmh(a, b, km),
    flight =
      (label === "flight" && km > 30) ||
      (km >= FLIGHT_MIN_KM && speed >= FLIGHT_MIN_KMH),
    mode = flight ? "flight" : label === "flight" ? "drive" : label || "drive",
    road = a.source === "road" || b.source === "road",
    gap =
      !flight &&
      !road &&
      (km >= ROAD_GAP.anyKm ||
        (km >= ROAD_GAP.minKm && hours * 60 >= ROAD_GAP.minMinutes));
  return { km, hours, speed, mode, gap, labelled: !!label };
}

/** Classify every connection of a continuous sample sequence. */
export function classifyJourney(points, activities) {
  return points.slice(1).map((b, i) => {
    const a = points[i],
      middle = (Date.parse(a.time) + Date.parse(b.time)) / 2;
    return classifyEdge(a, b, activities.modeAt(middle));
  });
}

/** Recording gaps on included days that a road route can bridge: driving (or
 * unlabelled travel at road speed) over a distance where samples are missing.
 * Walking, cycling, rail, ferries and flights are never routed by road. */
export function roadGaps(days) {
  const activities = activityIndex(days),
    points = withoutSpikes(
      days.flatMap((day) => day.trace),
      activities,
    ),
    edges = classifyJourney(points, activities),
    gaps = [];
  edges.forEach((edge, i) => {
    if (!edge.gap || edge.mode !== "drive") return;
    if (edge.speed > ROAD_GAP.maxKmh) return;
    if (!edge.labelled && edge.speed < 25) return;
    gaps.push({ from: points[i], to: points[i + 1], km: edge.km });
  });
  return gaps;
}
