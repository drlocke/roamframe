/** Direct lines and arcs between two places, for flights and for sections whose
 * recorded points the editor replaces. Pure geometry on the Mercator map. */
import { mercatorProject, mercatorUnproject } from "./film-plan.js";

/** The angle in radians between an arc and the straight line at its two ends,
 * per percent of `flightCurve`: 40 leaves at 28 degrees. */
const CURVE_ANGLE = (0.7 * Math.PI) / 180;
/** An arc never climbs beyond this latitude, where the map stretches wildly. */
const HIGHEST_LATITUDE = 80;
/** Vertices per arc: fine enough to look round at any zoom of the film. */
const ARC_STEPS = 96;

/** The way from `a` to `b` as `{ lat, lng, share }`, both ends included and
 * evenly spaced on the map; `share` runs from 0 to 1. Longitudes continue from
 * `a`, so a way across the antimeridian leaves the ±180° range. A `curve` above
 * 0 bends it into part of a circle, which an aircraft follows with one steady,
 * gentle turn. Like a great circle it bows towards the nearer pole, or to the
 * other side with `flip`. */
export function directPath(a, b, { curve = 0, flip = false } = {}) {
  const lng = b.lng + 360 * Math.round((a.lng - b.lng) / 360),
    from = mercatorProject(a),
    to = mercatorProject({ lat: b.lat, lng }),
    dx = to.x - from.x,
    dy = to.y - from.y,
    length = Math.hypot(dx, dy),
    steps = curve > 0 ? ARC_STEPS : ARC_STEPS / 4,
    south = a.lat + b.lat < 0,
    // The normal that points north, or east where the way runs north–south.
    north = dx > 0 || (dx === 0 && dy > 0) ? 1 : -1,
    side = (south ? -1 : 1) * (flip ? -1 : 1) * north,
    normal = { x: (dy / length) * side, y: (-dx / length) * side };
  if (!(length > 0)) return [a, b].map((p, share) => ({ ...p, share }));
  let angle = Math.min(100, Math.max(0, curve)) * CURVE_ANGLE;
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
    limit = [HIGHEST_LATITUDE, -HIGHEST_LATITUDE].map(
      (lat) => mercatorProject({ lat, lng: 0 }).y,
    ),
    peak = () => middle.y + (normal.y * length * Math.tan(angle / 2)) / 2;
  while (angle > 0.01 && (peak() < limit[0] || peak() > limit[1])) angle *= 0.8;
  const radius = angle > 1e-6 ? length / (2 * Math.sin(angle)) : 0;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const share = i / steps;
    if (i === 0) return { lat: a.lat, lng: a.lng, share };
    if (i === steps) return { lat: b.lat, lng, share };
    const turn = (2 * share - 1) * angle,
      along = radius ? radius * Math.sin(turn) : (share - 0.5) * length,
      bow = radius ? radius * (Math.cos(turn) - Math.cos(angle)) : 0;
    return {
      ...mercatorUnproject({
        x: middle.x + (dx / length) * along + normal.x * bow,
        y: middle.y + (dy / length) * along + normal.y * bow,
      }),
      share,
    };
  });
}

/** Where a flight is after the share `time` of its film time: it leaves and
 * arrives at `ends` times its cruising speed ([start, end], 1 = no easing).
 * Returns the inverse, the share of film time at which it reaches a share of
 * its way, as a function. */
export function flightClock(ends) {
  const steps = 240,
    ramp = 0.24,
    ease = (t) => {
      const u = Math.min(1, Math.max(0, t));
      return u * u * (3 - 2 * u);
    },
    way = new Float64Array(steps + 1);
  for (let i = 1; i <= steps; i++) {
    const t = (i - 0.5) / steps;
    way[i] =
      way[i - 1] +
      Math.min(
        ends[0] + (1 - ends[0]) * ease(t / ramp),
        ends[1] + (1 - ends[1]) * ease((1 - t) / ramp),
      );
  }
  return (share) => {
    const target = Math.min(1, Math.max(0, share)) * way[steps];
    let low = 0,
      high = steps;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (way[mid] < target) low = mid + 1;
      else high = mid;
    }
    if (low === 0) return 0;
    return (
      (low - 1 + (target - way[low - 1]) / (way[low] - way[low - 1])) / steps
    );
  };
}

/** Film seconds for each flight of a chapter that lasts `seconds` and also
 * covers `groundKm` on the ground. In proportion to distance a long flight
 * would eat the film and a hop would flash by, so the ground keeps more than
 * its share of a long flight, and every flight stays between a second or so
 * and a few seconds. `naturalPace` is the film time of a flown kilometre
 * relative to one on the ground. */
export function flightSeconds(kilometres, groundKm, seconds, naturalPace) {
  const air = kilometres.reduce((sum, km) => sum + km, 0),
    weights = kilometres.map(Math.sqrt),
    weight = weights.reduce((sum, w) => sum + w, 0);
  if (!(air > 0)) return kilometres.map(() => 0);
  if (!(groundKm > 0)) return weights.map((w) => (seconds * w) / weight);
  const ground = (groundKm / (groundKm + air * naturalPace)) ** 0.8,
    // A film that is almost only a flight has nothing better to show.
    longest = Math.max(2.4 + 0.15 * seconds, seconds * (1 - 1.7 * ground)),
    shortest = Math.min(0.9, (0.3 * seconds) / kilometres.length),
    result = kilometres.map((km, i) =>
      Math.min(
        longest,
        Math.max(
          (seconds * (1 - ground) * weights[i]) / weight,
          // Never slower than a car would cover the same distance.
          Math.min(shortest, (1.5 * seconds * km) / groundKm),
        ),
      ),
    ),
    total = result.reduce((sum, s) => sum + s, 0),
    most = 0.85 * seconds;
  return total > most ? result.map((s) => (s * most) / total) : result;
}
