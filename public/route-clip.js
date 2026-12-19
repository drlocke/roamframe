import { mercatorProject } from "./film-plan.js";

/** Bounds in the same Mercator world coordinates used by the recorded trace.
 * Padding is expressed in output pixels so rounded strokes are not cut at the
 * video edge. The camera zoom already includes the output's physical pixels.
 */
export function routeViewport(state, width, height, padding = 16) {
  const center = mercatorProject(state.center),
    scale = 2 ** state.zoom,
    halfWidth = (width / 2 + padding) / scale,
    halfHeight = (height / 2 + padding) / scale;
  return {
    minX: center.x - halfWidth,
    minY: center.y - halfHeight,
    maxX: center.x + halfWidth,
    maxY: center.y + halfHeight,
  };
}

/** Liang–Barsky clipping preserves the segment direction and exact fractional
 * positions on the original line. It never snaps the route onto a viewport edge.
 */
export function clipRouteSegment(a, b, bounds) {
  if (
    Math.max(a.x, b.x) < bounds.minX ||
    Math.min(a.x, b.x) > bounds.maxX ||
    Math.max(a.y, b.y) < bounds.minY ||
    Math.min(a.y, b.y) > bounds.maxY
  )
    return null;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  let t0 = 0,
    t1 = 1;
  for (let i = 0; i < 4; i++) {
    const p = i === 0 ? -dx : i === 1 ? dx : i === 2 ? -dy : dy,
      q =
        i === 0
          ? a.x - bounds.minX
          : i === 1
            ? bounds.maxX - a.x
            : i === 2
              ? a.y - bounds.minY
              : bounds.maxY - a.y;
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) return null;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return null;
      if (t < t1) t1 = t;
    }
  }
  return {
    start: { x: a.x + dx * t0, y: a.y + dy * t0 },
    end: { x: a.x + dx * t1, y: a.y + dy * t1 },
    t0,
    t1,
  };
}

/** Return only visible, contiguous pieces of an actual projected GPS trace.
 * `lastIndex` is the last complete recorded vertex; `endPoint` optionally adds
 * the exact interpolated car position after it. This is the driven prefix,
 * without inventing a connection to the next untravelled sample.
 * `gaps[i]` describes the original points[i] -> points[i + 1] segment: a
 * boolean gap flag, or a numeric stroke style (1 is a recording gap). Each
 * returned path has one style; `gap` is true for style 1.
 * Distances remain measured from the original path start, for stable dash phase.
 */
export function clipRoute(
  points,
  bounds,
  { lastIndex = points.length - 1, endPoint = null, gaps = [] } = {},
) {
  if (!points.length) return [];
  const last = Math.max(0, Math.min(points.length - 1, lastIndex)),
    paths = [];
  let distance = 0,
    current = null,
    previousIndex = -2,
    previousEndedAtVertex = false;
  const add = (a, b, index) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y),
      clipped = clipRouteSegment(a, b, bounds),
      style = Number(gaps[index]) || 0;
    if (clipped && length > 0 && clipped.t1 > clipped.t0) {
      const contiguous =
        current &&
        current.style === style &&
        previousIndex === index - 1 &&
        previousEndedAtVertex &&
        clipped.t0 === 0;
      if (!contiguous) {
        current = {
          gap: style === 1,
          style,
          points: [clipped.start],
          startDistance: distance + length * clipped.t0,
          endDistance: 0,
        };
        paths.push(current);
      }
      current.points.push(clipped.end);
      current.endDistance = distance + length * clipped.t1;
      previousIndex = index;
      previousEndedAtVertex = clipped.t1 === 1;
    } else {
      current = null;
      previousEndedAtVertex = false;
    }
    distance += length;
  };
  for (let i = 1; i <= last; i++) add(points[i - 1], points[i], i - 1);
  if (endPoint) add(points[last], endPoint, last);
  return paths;
}
