/** Drawing tools shared by all vehicle artwork.
 *
 * One drawing unit is the same everywhere: a car is about 160 units long and 64
 * wide, its nose faces +x, and light falls from the -y side. The artwork is
 * drawn once into a sprite (see vehicles.js), so gradients and clipping are
 * free to use here. */

/** Colours that every vehicle has in common. */
export const INK = "#122c25",
  RUBBER = "#14201e",
  CREAM = "#f6f2e5",
  CHROME = "#d5dedb",
  LAMP = "#fdf6d8",
  TAIL = "#dd4f49";

const channels = (hex) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
export function mix(a, b, amount) {
  const from = channels(a),
    to = channels(b);
  return (
    "#" +
    from
      .map((v, i) =>
        Math.round(v + (to[i] - v) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
/** Perceived brightness from 0 to 1. */
export function brightness(hex) {
  const [r, g, b] = channels(hex);
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255;
}
/** The shades of one paint that an artwork needs. `contrast` is a roof or
 * figure colour that stands out from the paint, whatever the paint is. */
export function tones(paint) {
  const light = brightness(paint) > 0.62;
  return {
    base: paint,
    bright: mix(paint, "#ffffff", 0.32),
    pale: mix(paint, "#ffffff", 0.62),
    dark: mix(paint, "#06140f", 0.32),
    deep: mix(paint, "#06140f", 0.62),
    ink: mix(paint, "#0b1b16", 0.84),
    light,
    contrast: light ? "#2a3b37" : CREAM,
  };
}

/** Fill and outline the current path. */
function finish(c, path, fill, stroke, width) {
  if (fill) {
    c.fillStyle = fill;
    path ? c.fill(path) : c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    path ? c.stroke(path) : c.stroke();
  }
}
export function polygon(c, points, fill, stroke = INK, width = 1.2) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  finish(c, null, fill, stroke, width);
}
export function rounded(c, x, y, w, h, radius, fill, stroke = null, width = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  finish(c, null, fill, stroke, width);
}
export function line(c, points, stroke, width = 1) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  finish(c, null, null, stroke, width);
}
export function ellipse(c, x, y, rx, ry, fill, stroke = null, width = 1) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  finish(c, null, fill, stroke, width);
}
/** `polygon` and `line` for a flat list of coordinates: x, y, x, y, … */
export function shape(c, flat, fill, stroke = null, width = 1) {
  c.beginPath();
  for (let i = 0; i < flat.length; i += 2) c.lineTo(flat[i], flat[i + 1]);
  c.closePath();
  finish(c, null, fill, stroke, width);
}
export function trace(c, flat, stroke, width = 1) {
  c.beginPath();
  for (let i = 0; i < flat.length; i += 2) c.lineTo(flat[i], flat[i + 1]);
  finish(c, null, null, stroke, width);
}
export function paintPath(c, path, fill, stroke = null, width = 1) {
  finish(c, path, fill, stroke, width);
}

/** A smooth curve through a flat list of points, closed unless told otherwise.
 * A point given twice is a sharp corner. */
export function smooth(flat, closed = true) {
  const path = new Path2D(),
    n = flat.length / 2,
    at = (i) => {
      const k = closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i));
      return [flat[k * 2], flat[k * 2 + 1]];
    };
  path.moveTo(flat[0], flat[1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [ax, ay] = at(i - 1),
      [bx, by] = at(i),
      [cx, cy] = at(i + 1),
      [dx, dy] = at(i + 2);
    // The step between the two halves of a corner would otherwise draw a knot.
    if (bx === cx && by === cy) continue;
    // Both handles are a third of this step long, however far away the next
    // points are: a long straight side cannot make the corner before it bulge.
    const third = Math.hypot(cx - bx, cy - by) / 3,
      start = third / (Math.hypot(cx - ax, cy - ay) || 1),
      end = third / (Math.hypot(dx - bx, dy - by) || 1);
    path.bezierCurveTo(
      bx + (cx - ax) * start,
      by + (cy - ay) * start,
      cx - (dx - bx) * end,
      cy - (dy - by) * end,
      cx,
      cy,
    );
  }
  if (closed) path.closePath();
  return path;
}
/** `trace` along a smooth curve. */
export function curve(c, flat, stroke, width = 1) {
  finish(c, smooth(flat, false), null, stroke, width);
}
/** A symmetric outline from its half with y ≥ 0, listed from tail to nose. */
export function hull(half) {
  const full = [...half];
  for (let i = half.length - 2; i >= 0; i -= 2)
    if (half[i + 1] !== 0) full.push(half[i], -half[i + 1]);
  return smooth(full);
}
/** Draw something on both sides: `draw(side)` works on the +y side, and the
 * second call mirrors it. `side` is -1 on the sunlit side. */
export function both(c, draw) {
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    draw(side);
    c.restore();
  }
}
export function clipped(c, path, draw) {
  c.save();
  c.clip(path);
  draw();
  c.restore();
}
/** A gradient across the vehicle, from `-half` (sunlit) to `half`. */
export function across(c, half, stops) {
  const gradient = c.createLinearGradient(0, -half, 0, half);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}
/** A gradient along the vehicle, from `a` to `b`. */
export function along(c, a, b, stops) {
  const gradient = c.createLinearGradient(a, 0, b, 0);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

/** A painted body: the sides fall away from the light, so the sunlit edge is
 * bright and the far one dark, and a crisp outline closes it. */
export function body(c, path, half, tone, fill = tone.base) {
  paintPath(c, path, fill);
  clipped(c, path, () => {
    c.fillStyle = across(c, half, [
      [0, "#ffffff8c"],
      [0.1, "#ffffff52"],
      [0.24, "#ffffff00"],
      [0.7, "#04120e00"],
      [0.9, "#04120e4a"],
      [1, "#04120e80"],
    ]);
    c.fillRect(-300, -half, 600, half * 2);
  });
  paintPath(c, path, null, tone.ink, 1.7);
}
/** The simpler metallic paint of the original cars: opaque, so that tyres do
 * not shine through, and shaded in its own colour. */
export function metalPaint(c, paint, y = 33) {
  return across(c, y, [
    [0, mix(paint, "#eef4ea", 0.62)],
    [0.2, paint],
    [0.63, paint],
    [1, mix(paint, "#06201a", 0.68)],
  ]);
}
/** Dark glass with the sky in it. */
export function glass(c, a = -25, b = 30) {
  const gradient = c.createLinearGradient(a, a, b, -a);
  gradient.addColorStop(0, "#a5c1c1");
  gradient.addColorStop(0.22, "#4d727b");
  gradient.addColorStop(0.65, "#223e49");
  gradient.addColorStop(1, "#658b94");
  return gradient;
}

export function wheelPair(c, x, width = 22) {
  for (const side of [-1, 1]) {
    const y = side < 0 ? -36.5 : 29.5;
    rounded(c, x - width / 2, y, width, 7, 2.2, RUBBER, "#08120f", 0.8);
    // A visible strip of forged rim, with separate double-spoke highlights.
    line(
      c,
      [
        [x - width * 0.34, side * 33],
        [x + width * 0.34, side * 33],
      ],
      "#899b98",
      1.25,
    );
    for (let i = -1; i <= 1; i++)
      line(
        c,
        [
          [x + i * 4 - 1, side * 31.3],
          [x + i * 4 + 1.8, side * 34.2],
        ],
        "#c6d2ce",
        0.65,
      );
  }
}
/** Tyres that show `out` units beyond a body of this half width. */
export function tyres(c, positions, half, out = 2.6, width = 23, rim = null) {
  both(c, () => {
    for (const x of positions) {
      rounded(
        c,
        x - width / 2,
        half + out - 9,
        width,
        9,
        2.6,
        RUBBER,
        "#08120f",
        0.8,
      );
      if (rim)
        trace(
          c,
          [
            x - width * 0.32,
            half + out - 1.5,
            x + width * 0.32,
            half + out - 1.5,
          ],
          rim,
          1.4,
        );
    }
  });
}
/** Door mirrors on short stalks. */
export function mirrors(c, x, half, color, reach = 7) {
  both(c, () =>
    shape(
      c,
      [
        x,
        half - 3,
        x + 3,
        half + reach,
        x + 9.5,
        half + reach - 1,
        x + 6,
        half - 3,
      ],
      color,
      "#0b1c18",
      0.9,
    ),
  );
}
