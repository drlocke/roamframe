/** Type inside the film: three text styles, the way a text is fitted into its
 * place and the way it appears.
 *
 * Everything is measured and laid out at one reference size, a frame whose
 * short side is 1080, and only then scaled to the canvas. System fonts change
 * their spacing with their size, so a preview measured at its own size could
 * break a title differently from the export. */
import { isSatelliteStyle } from "./map-provider.js";

export const REFERENCE = 1080;
const SERIF = 'Georgia,"Times New Roman",serif',
  PLAIN = '"Helvetica Neue",Helvetica,Arial,sans-serif',
  // The platform's own grotesk, the only one with truly heavy and light cuts.
  GROTESK = 'system-ui,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
/** A face: weight and family, letter spacing and line height as a share of the
 * size, the height of its capitals, and whether it is set in capitals. */
const face = (weight, family, options = {}) =>
  Object.freeze({
    weight,
    family,
    tracking: 0,
    leading: 1.2,
    cap: 0.715,
    caps: false,
    ...options,
  });
/** The faces of each text style by what they set, and its sizes. */
export const TEXT_STYLES = Object.freeze({
  // The recap's own look: a serif headline, details in small spaced capitals.
  editorial: Object.freeze({
    headline: face(400, SERIF, { tracking: -0.004, leading: 1.12, cap: 0.692 }),
    detail: face(600, PLAIN, { tracking: 0.09, leading: 1.5, caps: true }),
    text: face(400, PLAIN, { leading: 1.36 }),
    figure: face(700, PLAIN, { tracking: -0.012 }),
    label: face(400, PLAIN),
    sizes: Object.freeze({
      opening: [112, 54],
      card: [62, 40],
      chapter: [54, 36],
      name: [100, 46],
      detail: 25,
      text: 30,
      gap: 50,
    }),
  }),
  bold: Object.freeze({
    headline: face(800, GROTESK, {
      tracking: -0.028,
      leading: 1.0,
      cap: 0.705,
    }),
    detail: face(600, GROTESK, { tracking: 0, leading: 1.35, cap: 0.705 }),
    text: face(500, GROTESK, { leading: 1.32, cap: 0.705 }),
    figure: face(800, GROTESK, { tracking: -0.02, cap: 0.705 }),
    label: face(500, GROTESK, { cap: 0.705 }),
    sizes: Object.freeze({
      opening: [128, 58],
      card: [68, 42],
      chapter: [58, 38],
      name: [106, 48],
      detail: 32,
      text: 31,
      gap: 46,
    }),
  }),
  minimal: Object.freeze({
    headline: face(300, GROTESK, { tracking: 0, leading: 1.2, cap: 0.705 }),
    detail: face(400, GROTESK, { tracking: 0.02, leading: 1.4, cap: 0.705 }),
    text: face(400, GROTESK, { leading: 1.4, cap: 0.705 }),
    figure: face(300, GROTESK, { tracking: -0.01, cap: 0.705 }),
    label: face(400, GROTESK, { cap: 0.705 }),
    sizes: Object.freeze({
      opening: [72, 46],
      card: [46, 34],
      chapter: [42, 32],
      name: [70, 40],
      detail: 26,
      text: 27,
      gap: 40,
    }),
  }),
});
export const textStyle = (settings) =>
  TEXT_STYLES[settings.textStyle] ?? TEXT_STYLES.editorial;

/** The colours of everything written over a map, by how dark the map is. */
export function filmColors(settings) {
  const dark = settings.style === "night" || isSatelliteStyle(settings.style);
  return dark
    ? {
        dark,
        ink: "#fffdf5",
        muted: "#d5ddd4",
        // Small print standing on the open map instead of a plain ground.
        soft: "#f8f9f2",
        hairline: "rgba(231,236,217,.34)",
        base: settings.style === "night" ? "12,18,20" : "11,27,27",
        accent: settings.routeColor || "#dc3545",
      }
    : {
        dark,
        ink: "#173b30",
        muted: "#54695c",
        soft: "#33503f",
        hairline: "rgba(46,79,60,.26)",
        base: "248,247,239",
        accent: settings.routeColor || "#dc3545",
      };
}

/** The film's text on a photo or video instead of the map. */
export const PICTURE_COLORS = Object.freeze({
  dark: true,
  ink: "#fffdf5",
  muted: "#e2e5dc",
  soft: "#f8f9f2",
  hairline: "rgba(255,253,245,.34)",
  base: "10,14,14",
  accent: "#fffdf5",
});

/** Where text may stand, in reference units. Instagram's interface covers the
 * top and the bottom of a Story; other shapes only need a margin. */
export function textZone(width, height) {
  const portrait = height > width * 1.2;
  return {
    x: width * 0.1,
    width: width * 0.8,
    top: height * (portrait ? 0.15 : 0.09),
    bottom: height * (portrait ? 0.79 : 0.91),
  };
}

export function setFace(c, face, size) {
  c.font = `${face.weight} ${size}px ${face.family}`;
  // Engines without letter spacing keep the same words, normally spaced.
  if ("letterSpacing" in c) c.letterSpacing = `${face.tracking * size}px`;
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
}
export function textWidth(c, face, size, text) {
  setFace(c, face, size);
  return c.measureText(text).width;
}

/** How far to move a line so that its first letter, not the empty space every
 * letter brings along, stands on the margin. */
export function leftEdge(c, face, size, text) {
  setFace(c, face, size);
  return c.measureText(text).actualBoundingBoxLeft || 0;
}

const segmenter =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
      : null,
  // An emoji of several code points must never be cut in half.
  graphemes = (text) =>
    segmenter
      ? [...segmenter.segment(text)].map(({ segment }) => segment)
      : [...text];
/** Pieces a line may be broken between: words, and the parts of a hyphenated
 * compound, which join without a space. */
function pieces(text) {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((word) =>
      word
        .split(/(?<=[^\s-][-–/])(?=[^\s-])/)
        .map((part, i) => ({ part, glue: i ? "" : " " })),
    );
}
function breakLines(parts, width, measure) {
  const rows = [];
  let row = "";
  for (const { part, glue } of parts) {
    const next = row ? row + glue + part : part;
    if (row && measure(next) > width) {
      rows.push(row);
      row = part;
    } else row = next;
  }
  if (row) rows.push(row);
  return rows;
}
/** Lines of similar length: the narrowest column that needs no extra line. */
function balancedLines(parts, width, measure) {
  const rows = breakLines(parts, width, measure);
  if (rows.length < 2) return rows;
  let low = width / rows.length / 1.5,
    high = width,
    best = rows;
  for (let i = 0; i < 9; i++) {
    const middle = (low + high) / 2,
      candidate = breakLines(parts, middle, measure);
    if (
      candidate.length <= rows.length &&
      candidate.every((row) => measure(row) <= middle)
    ) {
      best = candidate;
      high = middle;
    } else low = middle;
  }
  return best;
}
/** Fits `text` into a column: as large as `size` allows, smaller while it does
 * not fit, down to `min`. What is still too long there is hyphenated, then cut.
 * Returns `{ rows, size, height }`, the height from the capitals of the first
 * line to the baseline of the last. */
export function fitText(
  c,
  text,
  face,
  { width, height = Infinity, size, min = size, lines = 2 },
) {
  const parts = pieces(text),
    high = Math.floor(size),
    low = Math.min(high, Math.ceil(min)),
    tall = (rows, px) => (rows - 1) * px * face.leading + px * face.cap;
  let measure = null;
  for (let px = high; px >= low; px--) {
    setFace(c, face, px);
    measure = (value) => c.measureText(value).width;
    if (parts.some(({ part }) => measure(part) > width)) continue;
    const rows = balancedLines(parts, width, measure);
    if (rows.length <= lines && tall(rows.length, px) <= height)
      return { rows, size: px, height: tall(rows.length, px) };
  }
  const short = parts.flatMap(({ part, glue }) => {
    const out = [];
    let rest = graphemes(part);
    while (measure(rest.join("")) > width) {
      let n = rest.length - 1;
      while (n > 1 && measure(`${rest.slice(0, n).join("")}-`) > width) n--;
      // No lonely pair of letters on the next line.
      if (rest.length - n < 3) n = Math.max(1, rest.length - 3);
      out.push({ part: `${rest.slice(0, n).join("")}-`, glue: " " });
      rest = rest.slice(n);
    }
    out.push({ part: rest.join(""), glue: out.length ? "" : glue });
    if (out.length > 1) out[0].glue = glue;
    return out;
  });
  let rows = breakLines(short, width, measure);
  const room = Math.max(
    1,
    Math.min(
      lines,
      Math.floor((height - low * face.cap) / (low * face.leading) + 1),
    ),
  );
  if (rows.length > room) {
    rows = rows.slice(0, room);
    let last = graphemes(rows[room - 1]);
    while (last.length && measure(`${last.join("").trimEnd()}…`) > width)
      last = last.slice(0, -1);
    rows[room - 1] = `${last.join("").trimEnd()}…`;
  }
  return { rows, size: low, height: tall(rows.length, low) };
}

const cells = new Map();
/** The width of a digit's cell, or 0 where all digits are equally wide anyway
 * and a number can be drawn as one run. */
function digitCell(c, face, size) {
  const key = `${face.weight}|${face.family}|${size}`;
  if (!cells.has(key)) {
    setFace(c, { ...face, tracking: 0 }, size);
    const widths = [..."0123456789"].map((n) => c.measureText(n).width),
      widest = Math.max(...widths);
    cells.set(key, widest - Math.min(...widths) > 0.01 * size ? widest : 0);
  }
  return cells.get(key);
}
/** Width of a number whose digits all take the same room. */
export function figureWidth(c, face, size, text) {
  const cell = digitCell(c, face, size);
  if (!cell) return textWidth(c, face, size, text);
  setFace(c, face, size);
  let width = 0;
  for (const glyph of text)
    width += /\d/.test(glyph)
      ? cell + face.tracking * size
      : c.measureText(glyph).width;
  return width;
}
/** Draws a number whose digits keep their places while it changes. */
export function drawFigure(c, face, size, text, x, y) {
  const cell = digitCell(c, face, size);
  setFace(c, face, size);
  if (!cell) {
    c.fillText(text, x, y);
    return;
  }
  for (const glyph of text) {
    const width = c.measureText(glyph).width;
    if (/\d/.test(glyph)) {
      const room = cell + face.tracking * size;
      c.fillText(glyph, x + (room - width) / 2, y);
      x += room;
    } else {
      c.fillText(glyph, x, y);
      x += width;
    }
  }
}
/** Draws a number on its way to `final`: every digit stands where the finished
 * number has its own, so nothing moves and the last frame is set naturally. */
export function drawCounting(c, face, size, text, final, x, y) {
  setFace(c, face, size);
  if (text === final) {
    c.fillText(final, x, y);
    return;
  }
  const skipped = final.length - text.length,
    width = (value) => c.measureText(value).width;
  for (let i = Math.max(0, skipped); i < final.length; i++) {
    const glyph = text[i - skipped],
      end = width(final.slice(0, i + 1)),
      room = width(final[i]);
    c.fillText(glyph, x + end - room + (room - width(glyph)) / 2, y);
  }
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const smooth = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};
/** Fast at first, then a long, soft settling. */
export const settle = (value) => 1 - (1 - clamp(value, 0, 1)) ** 4;
/** How a line looks `seconds` after its turn to appear, over `length`. */
export function entrance(motion, seconds, length, rise = 26) {
  if (motion === "none" || seconds >= length)
    return { alpha: seconds >= 0 ? 1 : 0, shift: 0 };
  return {
    alpha: smooth(seconds / (length * 0.8)),
    shift: motion === "rise" ? rise * (1 - settle(seconds / length)) : 0,
  };
}

const scratches = new WeakMap();
/** Room around moved text for its halo. */
const MARGIN = 60;
/** Paints `paint` faded and moved as one picture. Text drawn at a fraction of a
 * pixel snaps to whole ones, which makes a slow movement stutter; a picture of
 * the text glides. At rest it is painted straight onto the frame. */
export function drawMoved(c, box, { alpha = 1, shift = 0 }, paint) {
  if (alpha <= 0.002) return;
  if (alpha >= 0.998 && Math.abs(shift) < 0.01) {
    c.save();
    paint(c);
    c.restore();
    return;
  }
  const k = c.getTransform().a,
    x = Math.floor((box.x - MARGIN) * k),
    y = Math.floor((box.y - MARGIN) * k),
    width = Math.max(1, Math.ceil((box.x + box.width + MARGIN) * k) - x),
    height = Math.max(1, Math.ceil((box.y + box.height + MARGIN) * k) - y);
  let scratch = scratches.get(c);
  if (!scratch) {
    scratch = document.createElement("canvas");
    scratches.set(c, scratch);
  }
  if (scratch.width < width) scratch.width = width;
  if (scratch.height < height) scratch.height = height;
  const s = scratch.getContext("2d");
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.clearRect(0, 0, scratch.width, scratch.height);
  s.setTransform(k, 0, 0, k, -x, -y);
  s.save();
  paint(s);
  s.restore();
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha *= alpha;
  c.drawImage(scratch, 0, 0, width, height, x, y + shift * k, width, height);
  c.restore();
}

const STEPS = 10;
/** A full-width veil in the map's own colour: solid from the frame's edge to
 * `from`, gone at `to`. Text on it needs no box, and its colour leaves and
 * arrives softly, so there is no visible edge. */
export function drawVeil(c, width, height, from, to, base, opacity) {
  const top = to > from,
    gradient = c.createLinearGradient(0, from, 0, to);
  for (let i = 0; i <= STEPS; i++)
    gradient.addColorStop(
      i / STEPS,
      `rgba(${base},${(opacity * (1 - smooth(i / STEPS))).toFixed(4)})`,
    );
  c.fillStyle = gradient;
  if (top) c.fillRect(0, 0, width, to);
  else c.fillRect(0, to, width, height - to);
}

/** How far outside the frame the letters stand whose halo falls into it. */
const ASIDE = 6000;
/** The soft glow of the map's own tone around a text of this size. Only the
 * shadows are painted, so the letters drawn on top keep their fine edges. */
export function drawHalo(c, base, size, paint) {
  // Shadows are measured in pixels of the canvas, whatever its scale.
  const k = c.getTransform().a;
  c.save();
  c.translate(-ASIDE, 0);
  c.shadowOffsetX = ASIDE * k;
  for (const [blur, opacity] of [
    [Math.max(64, size * 1.1), 0.75],
    [Math.max(26, size * 0.42), 0.85],
    [Math.max(9, size * 0.14), 0.9],
  ]) {
    c.shadowColor = `rgba(${base},${opacity})`;
    c.shadowBlur = blur * k;
    paint(c);
  }
  c.restore();
}

/** The patch is painted small and enlarged: it holds nothing but softness. */
const COARSE = 8;
const patches = new WeakMap();
/** Colour stops from `from` to `to` that start and end without an edge. */
const eased = (gradient, from, to, color) => {
  for (let i = 0; i <= STEPS; i++)
    gradient.addColorStop(
      from + ((to - from) * i) / STEPS,
      color(smooth(i / STEPS)),
    );
};
/** A veil no larger than it has to be behind `block`, a text at the left of the
 * frame. It is a glow rather than a panel: it begins to thin out within the
 * text already and is gone `above`, `below` and to the `side` of it. */
export function drawPatch(c, block, reach, base, opacity) {
  const top = block.top - reach.above,
    height = block.bottom + reach.below - top,
    width = block.right + reach.side,
    inside = (block.bottom - block.top) * 0.35,
    w = Math.ceil(width / COARSE),
    h = Math.ceil(height / COARSE);
  let patch = patches.get(c);
  if (!patch) {
    patch = document.createElement("canvas");
    patches.set(c, patch);
  }
  if (patch.width < w) patch.width = w;
  if (patch.height < h) patch.height = h;
  const s = patch.getContext("2d"),
    tone = (alpha) => `rgba(${base},${alpha.toFixed(4)})`,
    down = s.createLinearGradient(0, 0, 0, h),
    across = s.createLinearGradient(0, 0, w, 0);
  eased(down, 0, (reach.above + inside) / height, tone);
  eased(down, 1 - (reach.below + inside) / height, 1, (share) =>
    tone(1 - share),
  );
  across.addColorStop(0, tone(1));
  eased(across, (block.right * 0.55) / width, 1, (share) => tone(1 - share));
  s.globalCompositeOperation = "copy";
  s.fillStyle = down;
  s.fillRect(0, 0, w, h);
  s.globalCompositeOperation = "destination-in";
  s.fillStyle = across;
  s.fillRect(0, 0, w, h);
  c.save();
  c.globalAlpha *= opacity;
  c.imageSmoothingEnabled = true;
  c.drawImage(patch, 0, 0, w, h, 0, top, w * COARSE, h * COARSE);
  c.restore();
}
/** Runs `draw(c, width, height)` in reference units, whatever the canvas. */
export function inReference(c, width, height, draw) {
  const k = Math.min(width, height) / REFERENCE;
  c.save();
  c.scale(k, k);
  draw(c, width / k, height / k);
  c.restore();
}
