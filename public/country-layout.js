/** Screen-space geometry for low-priority country context. This module never
 * moves city labels or changes routes. Country positions must come from stable
 * geographic candidates; an unavailable label is omitted, never edge-clamped. */
const finite = Number.isFinite;
const point = (value) => {
  const p = Array.isArray(value) ? { x: value[0], y: value[1] } : value;
  return p && finite(p.x) && finite(p.y) ? p : null;
};
const validRect = (r) =>
  r &&
  [r.x, r.y, r.width, r.height].every(finite) &&
  r.width >= 0 &&
  r.height >= 0;
const bounds = (r, padding = 0) => ({
  left: r.x - padding,
  top: r.y - padding,
  right: r.x + r.width + padding,
  bottom: r.y + r.height + padding,
});
export function countryRectsOverlap(a, b, gap = 0) {
  return (
    a.x <= b.x + b.width + gap &&
    a.x + a.width + gap >= b.x &&
    a.y <= b.y + b.height + gap &&
    a.y + a.height + gap >= b.y
  );
}

/** Liang–Barsky clipping catches a crossing even when both GPS vertices are
 * outside the viewport or label. Boundary contact counts as an obstruction. */
function clipSegment(a, b, box) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  let enter = 0,
    leave = 1;
  for (const [p, q] of [
    [-dx, a.x - box.left],
    [dx, box.right - a.x],
    [-dy, a.y - box.top],
    [dy, box.bottom - a.y],
  ]) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const t = q / p;
      if (p < 0) enter = Math.max(enter, t);
      else leave = Math.min(leave, t);
      if (enter > leave) return null;
    }
  }
  return [
    { x: a.x + dx * enter, y: a.y + dy * enter },
    { x: a.x + dx * leave, y: a.y + dy * leave },
  ];
}

/** Build once per camera composition, reuse for every country candidate.
 * `paths` is an array of polylines; points may be {x,y} or [x,y]. All recorded
 * route sections, including future/dashed sections, should be supplied.
 * The fixed grid indexes only clipped segments, not a long segment's entire
 * bounding rectangle. It therefore remains bounded at close map zooms. */
export function routeObstacleIndex(
  paths,
  { width, height, padding = 20, cellSize = 64 } = {},
) {
  if (![width, height].every((n) => finite(n) && n > 0 && n <= 32768))
    throw new RangeError(
      "Route collision index needs finite viewport dimensions.",
    );
  if (!finite(padding) || padding < 0 || padding > Math.max(width, height))
    throw new RangeError("Route collision padding is invalid.");
  if (!finite(cellSize) || cellSize < 8 || cellSize > 1024)
    throw new RangeError("Route collision cell size is invalid.");
  const viewport = {
      left: -padding,
      top: -padding,
      right: width + padding,
      bottom: height + padding,
    },
    cells = new Map(),
    segments = [];
  const key = (x, y) => `${x},${y}`;
  function addCell(x, y, id, occupied) {
    const k = key(x, y);
    if (occupied.has(k)) return;
    occupied.add(k);
    const values = cells.get(k);
    if (values) values.push(id);
    else cells.set(k, [id]);
  }
  function indexSegment(a, b) {
    const clipped = clipSegment(a, b, viewport);
    if (!clipped) return;
    [a, b] = clipped;
    const id = segments.length,
      occupied = new Set();
    segments.push([a, b]);
    let x = Math.floor(a.x / cellSize),
      y = Math.floor(a.y / cellSize);
    const endX = Math.floor(b.x / cellSize),
      endY = Math.floor(b.y / cellSize),
      dx = b.x - a.x,
      dy = b.y - a.y,
      sx = Math.sign(dx),
      sy = Math.sign(dy),
      stepX = dx ? cellSize / Math.abs(dx) : Infinity,
      stepY = dy ? cellSize / Math.abs(dy) : Infinity;
    let nextX = dx
        ? ((sx > 0 ? (x + 1) * cellSize : x * cellSize) - a.x) / dx
        : Infinity,
      nextY = dy
        ? ((sy > 0 ? (y + 1) * cellSize : y * cellSize) - a.y) / dy
        : Infinity;
    addCell(x, y, id, occupied);
    while (x !== endX || y !== endY) {
      if (nextX < nextY) {
        x += sx;
        nextX += stepX;
      } else if (nextY < nextX) {
        y += sy;
        nextY += stepY;
      } else {
        // Supercover: also index the side cells touched at a grid corner.
        addCell(x + sx, y, id, occupied);
        addCell(x, y + sy, id, occupied);
        x += sx;
        y += sy;
        nextX += stepX;
        nextY += stepY;
      }
      addCell(x, y, id, occupied);
    }
  }
  const polylines = point(paths?.[0]) ? [paths] : paths || [];
  for (const path of polylines) {
    let previous = null;
    for (const value of path || []) {
      const current = point(value);
      if (current && previous) indexSegment(previous, current);
      previous = current;
    }
  }
  function intersects(rect) {
    if (!validRect(rect))
      throw new TypeError("Country collision rectangle is invalid.");
    const box = bounds(rect, padding);
    if (
      box.right < viewport.left ||
      box.left > viewport.right ||
      box.bottom < viewport.top ||
      box.top > viewport.bottom
    )
      return false;
    const left = Math.floor(Math.max(viewport.left, box.left) / cellSize),
      right = Math.floor(Math.min(viewport.right, box.right) / cellSize),
      top = Math.floor(Math.max(viewport.top, box.top) / cellSize),
      bottom = Math.floor(Math.min(viewport.bottom, box.bottom) / cellSize),
      visited = new Set();
    for (let x = left; x <= right; x++)
      for (let y = top; y <= bottom; y++)
        for (const id of cells.get(key(x, y)) || []) {
          if (visited.has(id)) continue;
          visited.add(id);
          const [a, b] = segments[id];
          if (clipSegment(a, b, box)) return true;
        }
    return false;
  }
  return {
    intersects,
    rectIsClear: (rect) => !intersects(rect),
    segmentCount: segments.length,
    cellCount: cells.size,
  };
}
