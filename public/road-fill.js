/** Bridge recording gaps along real roads with an OSRM-compatible router.
 *
 * Opt-in only: the editor asks before anything is sent. Each request carries
 * just the two coordinates around one gap; no times, names or other samples
 * leave the browser. The returned road geometry is stored in the project as
 * route points marked `source: "road"`, so previews, exports and backups
 * work offline afterwards and the fill can be removed again.
 *
 * Route geometry is derived from OpenStreetMap (ODbL). Films that contain
 * filled gaps show ROAD_FILL_CREDIT with the closing recap.
 */
import { filmDays } from "./model.js";
import { haversineKm, roadGaps } from "./journey.js";

/** Default router. Operators may set another OSRM-compatible base URL in the
 * `roamframe-routing` meta tag of index.html; its origin must also be allowed
 * in the Content-Security-Policy `connect-src`. */
export const DEFAULT_ROUTER = Object.freeze({
  endpoint: "https://routing.openstreetmap.de/routed-car",
  name: "routing.openstreetmap.de (FOSSGIS e.V.)",
});
export const ROAD_FILL_CREDIT = "Route gaps © OpenStreetMap contributors";
export const ROAD_FILL_NOTES =
  "Recording gaps were bridged along roads computed by an OSRM router from OpenStreetMap data.\nRoute data © OpenStreetMap contributors, Open Database License (ODbL).\nhttps://www.openstreetmap.org/copyright\nOnly the start and end coordinates of each gap were sent to the router.";
/** The router must find a road this close to each end of a gap. */
const MAX_SNAP_METRES = 1500;
/** Highest plausible average road speed over a gap (unrestricted motorway). */
const MAX_ROAD_KMH = 250;
/** Simplification keeps the road shape within this tolerance. */
const SIMPLIFY_METRES = 25;

export const hasRoadFills = (project) =>
  project.days.some((day) =>
    day.trace.some((point) => point.source === "road"),
  );

/** Gaps a road route could bridge on the film's included days. */
export function fillableGaps(project) {
  return roadGaps(filmDays(project));
}

function offsetMinutes(time) {
  const match = /([+-])(\d{2}):(\d{2})$/.exec(time);
  return match ? (match[1] === "+" ? 1 : -1) * (+match[2] * 60 + +match[3]) : 0;
}
/** ISO time in the local offset of `reference`, as the importer writes it. */
function localTime(ms, reference) {
  const offset = offsetMinutes(reference),
    local = new Date(ms + offset * 60000).toISOString().slice(0, 23),
    a = Math.abs(offset);
  return offset === 0 && reference.endsWith("Z")
    ? `${local}Z`
    : `${local}${offset < 0 ? "-" : "+"}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

/** Douglas–Peucker in local metres; keeps the first and last vertex. */
export function simplifyPath(points, tolerance = SIMPLIFY_METRES) {
  if (points.length <= 2) return points;
  const lat0 = (points[0].lat * Math.PI) / 180,
    project = (p) => ({
      x: p.lng * 111320 * Math.cos(lat0),
      y: p.lat * 110540,
    }),
    xy = points.map(project),
    keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop(),
      a = xy[start],
      b = xy[end],
      dx = b.x - a.x,
      dy = b.y - a.y,
      length = dx * dx + dy * dy;
    let worst = tolerance,
      index = -1;
    for (let i = start + 1; i < end; i++) {
      const p = xy[i],
        t = length
          ? Math.max(
              0,
              Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length),
            )
          : 0,
        d = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
      if (d > worst) {
        worst = d;
        index = i;
      }
    }
    if (index > 0) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Validate one OSRM answer and turn it into timed road points between the
 * gap's samples. Returns { points } or { reason }. */
export function routePoints(gap, response) {
  const route = response?.code === "Ok" ? response.routes?.[0] : null,
    line = route?.geometry?.coordinates;
  if (!Array.isArray(line) || line.length < 2)
    return { reason: "no road route found" };
  if (
    (response.waypoints ?? []).some(
      (waypoint) => !(Number(waypoint?.distance) <= MAX_SNAP_METRES),
    )
  )
    return { reason: "no road near the gap" };
  const path = line
    .filter(
      (c) =>
        Array.isArray(c) &&
        Number.isFinite(c[0]) &&
        Number.isFinite(c[1]) &&
        Math.abs(c[1]) <= 90 &&
        Math.abs(c[0]) <= 180,
    )
    .map(([lng, lat]) => ({ lat, lng }));
  if (path.length < 2) return { reason: "no road route found" };
  const roadKm = path.reduce(
      (sum, p, i) => (i ? sum + haversineKm(path[i - 1], p) : 0),
      0,
    ),
    hours = (Date.parse(gap.to.time) - Date.parse(gap.from.time)) / 3600000;
  if (roadKm > Math.max(gap.km * 3, gap.km + 30))
    return { reason: "the road detour is implausible" };
  if (!(hours > 0) || roadKm / hours > MAX_ROAD_KMH)
    return { reason: "the road route is too long for the recorded time" };
  const simplified = simplifyPath(path),
    lead = haversineKm(gap.from, simplified[0]),
    tail = haversineKm(simplified.at(-1), gap.to);
  let along = lead;
  const total = lead + roadKm + tail,
    start = Date.parse(gap.from.time),
    span = Date.parse(gap.to.time) - start,
    points = simplified.map((p, i) => {
      if (i) along += haversineKm(simplified[i - 1], p);
      const fraction = Math.min(
        1 - 1e-6,
        Math.max(1e-6, total > 0 ? along / total : i / simplified.length),
      );
      return {
        lat: Math.round(p.lat * 1e6) / 1e6,
        lng: Math.round(p.lng * 1e6) / 1e6,
        time: localTime(Math.round(start + span * fraction), gap.from.time),
        source: "road",
      };
    });
  return { points, roadKm };
}

/** Request road routes for every fillable gap, one after another, and return
 * a new project with the road points added. Gaps the router cannot bridge
 * plausibly stay as they are and are listed in `skipped`. */
export async function fillRoadGaps(
  project,
  {
    endpoint = DEFAULT_ROUTER.endpoint,
    fetchImpl = fetch,
    signal,
    onProgress = () => {},
  } = {},
) {
  const gaps = fillableGaps(project),
    dates = new Set(project.days.map((day) => day.date)),
    added = new Map(),
    skipped = [];
  let filled = 0;
  for (const [index, gap] of gaps.entries()) {
    if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
    onProgress({ done: index, total: gaps.length });
    const coordinates = [gap.from, gap.to]
        .map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`)
        .join(";"),
      url = `${endpoint.replace(/\/+$/, "")}/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=false&alternatives=false`;
    let result;
    try {
      const response = await fetchImpl(url, {
        signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      result = response.ok
        ? routePoints(gap, await response.json())
        : { reason: `router answered ${response.status}` };
    } catch (error) {
      if (error?.name === "AbortError") throw error;
      result = { reason: "router unreachable" };
    }
    if (
      result.points &&
      !result.points.every((p) => dates.has(p.time.slice(0, 10)))
    )
      result = { reason: "the gap spans a day without records" };
    if (!result.points) {
      skipped.push({
        from: gap.from.time,
        to: gap.to.time,
        reason: result.reason,
      });
      continue;
    }
    filled++;
    for (const point of result.points) {
      const date = point.time.slice(0, 10);
      if (!added.has(date)) added.set(date, []);
      added.get(date).push(point);
    }
  }
  onProgress({ done: gaps.length, total: gaps.length });
  const days = project.days.map((day) =>
    added.has(day.date)
      ? {
          ...day,
          trace: [...day.trace, ...added.get(day.date)].sort(
            (a, b) => Date.parse(a.time) - Date.parse(b.time),
          ),
        }
      : day,
  );
  return {
    project: { ...project, days },
    filled,
    skipped,
    points: [...added.values()].reduce((sum, list) => sum + list.length, 0),
  };
}

/** A new project without any road-filled points. */
export function removeRoadFills(project) {
  return {
    ...project,
    days: project.days.map((day) =>
      day.trace.some((point) => point.source === "road")
        ? {
            ...day,
            trace: day.trace.filter((point) => point.source !== "road"),
          }
        : day,
    ),
  };
}
