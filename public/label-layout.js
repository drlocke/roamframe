/** Names sit immediately beside their geographic marker, never far above it.
 * The caller chooses a stable side; names leave the frame instead of changing
 * sides, clamping to an edge or chasing the vehicle. All sizes are pixels. */
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
/** The places a name may take around its marker. */
export const LABEL_SIDES = [
  "right",
  "left",
  "above",
  "below",
  "above-right",
  "above-left",
  "below-right",
  "below-left",
];
/** The box of a name on `side` of `point`, wherever it falls. */
export function labelBox(point, textWidth, unit, options = {}) {
  const size = options.fontSize ?? unit * 0.025,
    side = LABEL_SIDES.includes(options.side) ? options.side : "right",
    offset = options.offset ?? (unit * 14) / 1080,
    height = size * 1.25;
  if (side === "right" || side === "left") {
    const sign = side === "left" ? -1 : 1,
      textX = point.x + sign * offset,
      baseline = point.y + size * 0.32;
    return {
      x: sign === 1 ? textX : textX - textWidth,
      y: baseline - size,
      width: textWidth,
      height,
      baseline,
      textX,
      align: sign === 1 ? "left" : "right",
      connector: {
        x1: point.x + sign * unit * 0.008,
        y1: point.y,
        x2: textX - sign * unit * 0.003,
        y2: point.y,
      },
    };
  }
  const up = side.startsWith("above"),
    across = side.endsWith("right") ? 1 : side.endsWith("left") ? -1 : 0,
    // Diagonal names start beside the marker; centred ones clear it fully.
    gap = across ? offset * 0.55 : offset * 0.8 + size * 0.1,
    top = up ? point.y - gap - height : point.y + gap,
    textX = point.x + across * offset * 0.55;
  return {
    x:
      across === 1
        ? textX
        : across === -1
          ? textX - textWidth
          : textX - textWidth / 2,
    y: top,
    width: textWidth,
    height,
    baseline: top + size,
    textX,
    align: across === 1 ? "left" : across === -1 ? "right" : "center",
    connector: null,
  };
}
/** A name's box, or null where marker or name would leave the frame. */
export function anchoredLabel(point, textWidth, width, height, options = {}) {
  const unit = Math.min(width, height),
    box = labelBox(point, textWidth, unit, options),
    margin = unit * 0.012;
  return point.x >= margin &&
    point.x <= width - margin &&
    point.y >= margin &&
    point.y <= height - margin &&
    box.x >= margin &&
    box.y >= margin &&
    box.x + box.width <= width - margin &&
    box.y + box.height <= height - margin
    ? box
    : null;
}
export function labelsOverlap(a, b, gap = 0) {
  return (
    a.x < b.x + b.width + gap &&
    a.x + a.width + gap > b.x &&
    a.y < b.y + b.height + gap &&
    a.y + a.height + gap > b.y
  );
}
export function normalisePlaceName(name) {
  return String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s*[·|].*$/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
/** Native place labels are queried from the actual rendered style, not inferred
 * from a tile's presence. A geographic check avoids suppressing namesakes. */
export function nativePlaceMatches(stop, nativePlaces = []) {
  const name = normalisePlaceName(stop.name);
  if (!name) return false;
  return nativePlaces.some(
    (place) =>
      place.names.some((n) => normalisePlaceName(n) === name) &&
      Math.abs(place.lat - stop.lat) < 0.2 &&
      Math.abs(((place.lng - stop.lng + 540) % 360) - 180) < 0.3,
  );
}
export function customLabelOpacity(style, zoom, stop, nativePlaces = []) {
  if (
    style === "satellite" ||
    style === "satellite-clean" ||
    style === "road-clean"
  )
    return 1;
  if (nativePlaceMatches(stop, nativePlaces)) return 0;
  // At street detail the basemap handles place names. Extra story labels are
  // useful in regional overviews, then fade away before the stop close-up.
  return 1 - clamp((zoom - 9.5) / 2, 0, 1);
}

/** Opacity per sample for a name shown where `clear` is set: appearances
 * shorter than `shortest` seconds are dropped, and the name fades in and out
 * over `fade` seconds inside each clear stretch, so it never covers anything
 * at full strength. Samples are `step` seconds apart. */
export function fadeRuns(clear, step, { fade = 0.3, shortest = 0.6 } = {}) {
  const count = clear.length,
    runs = Uint8Array.from(clear),
    shortestSamples = Math.ceil(shortest / step);
  for (let i = 0; i < count;) {
    if (!runs[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < count && runs[j]) j++;
    if (j - i < shortestSamples && !(i === 0 && j === count))
      runs.fill(0, i, j);
    i = j;
  }
  const fadeSamples = fade / step,
    opacity = new Float32Array(count);
  let lastOff = -Infinity;
  for (let i = 0; i < count; i++) {
    if (!runs[i]) lastOff = i;
    opacity[i] = runs[i] ? i - lastOff : 0;
  }
  let nextOff = Infinity;
  for (let i = count - 1; i >= 0; i--) {
    if (!runs[i]) {
      nextOff = i;
      continue;
    }
    const room = Math.min(opacity[i], nextOff - i),
      t = Math.min(1, room / fadeSamples);
    opacity[i] = t * t * (3 - 2 * t);
  }
  return opacity;
}
