/** How one picture of the film gives way to the next.
 *
 * `transition(name)(ctx, from, to, progress, options)` paints one frame of a
 * change from the drawable `from` to the drawable `to`, both filling a frame of
 * `options.width` x `options.height`. Nothing here keeps time or state: the
 * same progress always paints the same frame, progress 0 is exactly `from` and
 * progress 1 exactly `to`, so a change neither jumps in nor jumps out.
 *
 * Options:
 * - `origin`: the point on the map a picture belongs to (pin, circle, zoom).
 * - `direction`: "left" (default), "right", "up" or "down", where things move.
 * - `leaving`: the change takes a picture away again. Pin, circle and slide
 *   then run backwards, so the picture returns to where it came from. */
import { onGraphicsLoss } from "./graphics.js";

const clamp = (value, low = 0, high = 1) =>
  Math.max(low, Math.min(high, value));
const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (value) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
/** A CSS-style timing curve, solved for x by bisection: exact enough to be
 * smooth at 60 fps and identical everywhere. */
function bezier(x1, y1, x2, y2) {
  const at = (a, b, t) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (value) => {
    const x = clamp(value);
    if (x === 0 || x === 1) return x;
    let low = 0,
      high = 1;
    for (let i = 0; i < 30; i++) {
      const middle = (low + high) / 2;
      if (at(x1, x2, middle) < x) low = middle;
      else high = middle;
    }
    return at(y1, y2, (low + high) / 2);
  };
}
/** Movement across the frame: leaves gently, travels, settles for long. */
export const glide = bezier(0.5, 0, 0.14, 1);
/** Something growing out of a point, and returning into it. */
const grow = bezier(0.4, 0, 0.32, 1),
  shrink = bezier(0.55, 0, 0.3, 1),
  depart = bezier(0.5, 0, 0.45, 1);

/* ---------- shared drawing surfaces ---------- */

const surfaces = new Map();
/** A reusable drawing surface. It keeps its last content, so whoever asks for
 * it paints all of it or clears it first. */
export function surface(name, width, height) {
  const w = Math.max(1, Math.round(width)),
    h = Math.max(1, Math.round(height)),
    key = `${name}:${w}x${h}`;
  let canvas = surfaces.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    surfaces.set(key, canvas);
  }
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
}
/** Gives the memory of all surfaces back; they are recreated when needed. */
export function releaseSurfaces() {
  for (const canvas of surfaces.values()) canvas.width = canvas.height = 1;
  surfaces.clear();
}
onGraphicsLoss(releaseSurfaces);

/* ---------- blur ---------- */

/** Halvings of the picture at full blur. */
const BLUR_LEVELS = 5;
/** The picture halved `level` times and enlarged again to half its size, one
 * doubling at a time. Repeated bilinear steps come close to a true Gaussian
 * blur at a fraction of its cost, and work without `ctx.filter`, which Safari
 * does not have. */
function blurLevels(source, width, height, count, name) {
  const down = [];
  let previous = source;
  for (let level = 1; level <= count; level++) {
    const { canvas, ctx } = surface(
      `${name}-down${level}`,
      width / 2 ** level,
      height / 2 ** level,
    );
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(previous, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
    down.push(canvas);
    previous = canvas;
  }
  return down;
}
function enlarged(down, level, name) {
  let image = down[level - 1];
  for (let step = level - 1; step >= 1; step--) {
    const size = down[step - 1],
      { canvas, ctx } = surface(
        `${name}-up${level}-${step}`,
        size.width,
        size.height,
      );
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
    image = canvas;
  }
  return image;
}
/** Paints `source` over the whole frame, blurred by `amount` (0 to 1), which is
 * proportional to the blur's radius. In between it mixes the two nearest
 * halvings, so a blur can grow without steps. */
export function drawBlurred(
  ctx,
  source,
  amount,
  { width, height, name = "blur" },
) {
  const strength = Math.log2(1 + clamp(amount) * (2 ** BLUR_LEVELS - 1));
  if (strength <= 0.001) {
    ctx.drawImage(source, 0, 0, width, height);
    return;
  }
  const lower = Math.floor(strength),
    share = strength - lower,
    down = blurLevels(
      source,
      width,
      height,
      Math.min(BLUR_LEVELS, lower + (share > 0.001 ? 1 : 0)),
      name,
    ),
    alpha = ctx.globalAlpha;
  ctx.drawImage(
    lower ? enlarged(down, lower, name) : source,
    0,
    0,
    width,
    height,
  );
  if (share > 0.001 && lower < BLUR_LEVELS) {
    ctx.globalAlpha = alpha * share;
    ctx.drawImage(enlarged(down, lower + 1, name), 0, 0, width, height);
    ctx.globalAlpha = alpha;
  }
}

/* ---------- geometry, separate so it can be checked without a canvas ---------- */

/** The outline of a picture growing out of its marker: first a small photo pin
 * standing on the marker, then a card, at last the whole target. Sizes grow
 * exponentially, which the eye reads as one steady approach. */
export function pinShape(progress, origin, target, unit, leaving = false) {
  const p = clamp(progress),
    g = leaving ? 1 - shrink(1 - p) : grow(p),
    seed = unit * 0.034,
    width = seed * (target.width / seed) ** g,
    height = seed * (target.height / seed) ** g,
    // The pin's tip stays on the marker while the picture is small.
    tail = height * 0.24 * (1 - smooth(g / 0.55)),
    base = { x: origin.x, y: origin.y - height / 2 - tail },
    middle = {
      x: target.x + target.width / 2,
      y: target.y + target.height / 2,
    },
    travel = smooth((width - seed) / Math.max(1, target.width - seed)),
    round = Math.min(width, height) / 2,
    x = mix(base.x, middle.x, travel) - width / 2,
    y = mix(base.y, middle.y, travel) - height / 2;
  return {
    x,
    y,
    width,
    height,
    tail: tail * (1 - travel),
    radius: mix(round, target.radius ?? 0, smooth((g - 0.3) / 0.7)),
    rotation: (target.rotation ?? 0) * smooth((g - 0.25) / 0.75),
    // The white rim of a photo pin, thinning out as the picture takes over.
    rim: unit * 0.0075 * (1 - smooth((g - 0.62) / 0.38)),
    opacity: smooth(p / 0.12),
    grown: g,
  };
}
/** Offsets of the two pictures of a sliding change, in frame widths. */
export function slideOffsets(progress, { push = false, leaving = false } = {}) {
  const e = glide(progress);
  // The picture underneath moves too, but less: that is what gives depth.
  if (push) return { from: -e * 0.88, to: 1 - e, over: "to" };
  return leaving
    ? { from: -e, to: 0.24 * (1 - e), over: "from" }
    : { from: -0.24 * e, to: 1 - e, over: "to" };
}

const VECTORS = {
  left: [1, 0],
  right: [-1, 0],
  up: [0, 1],
  down: [0, -1],
};
/** Opacity stops of a soft edge, shaped so it has no visible start or end. */
function softStops(gradient, from, to, inside = 1) {
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    gradient.addColorStop(
      clamp(mix(from, to, t)),
      `rgba(0,0,0,${(inside * (1 - smooth(t))).toFixed(4)})`,
    );
  }
}
/** Keeps of `source` only what the gradient covers. */
function masked(source, gradient, width, height) {
  const { canvas, ctx } = surface("mask", width, height);
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(source, 0, 0, width, height);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";
  return canvas;
}
function shade(ctx, opacity, x, y, width, height) {
  if (opacity <= 0) return;
  ctx.fillStyle = `rgba(8,16,14,${opacity.toFixed(4)})`;
  ctx.fillRect(x, y, width, height);
}

/** Outline of a pin: a rounded picture with a tip towards its marker. */
export function pinPath(ctx, shape, extra = 0) {
  const { x, y, width, height, tail } = shape,
    radius = Math.max(0, shape.radius + extra);
  ctx.beginPath();
  if (tail > 0.5) {
    const cx = x + width / 2,
      bottom = y + height + extra,
      half = Math.min(width * 0.3, tail * 1.15) + extra * 0.4;
    ctx.moveTo(cx - half, bottom - tail * 0.75);
    ctx.quadraticCurveTo(cx - half * 0.3, bottom, cx, bottom + tail);
    ctx.quadraticCurveTo(
      cx + half * 0.3,
      bottom,
      cx + half,
      bottom - tail * 0.75,
    );
    ctx.closePath();
  }
  ctx.roundRect(
    x - extra,
    y - extra,
    width + extra * 2,
    height + extra * 2,
    radius,
  );
}

/* ---------- the transitions ---------- */

/** Transitions which only paint over what is already in the frame. For all
 * others `from` must be another surface than the one painted on. */
const OVERLAYS = new Set(["fade", "cut"]);
export const paintsOver = (name) => OVERLAYS.has(name);

const paint = {
  /** One picture dissolves over the other, which stays fully opaque: fading
   * both at once would let the brightness dip halfway. */
  fade(ctx, from, to, p, { width, height, alpha }) {
    ctx.globalAlpha = alpha * smooth(p);
    ctx.drawImage(to, 0, 0, width, height);
    ctx.globalAlpha = alpha;
  },
  /** Out of focus, across, and into focus again. */
  blur(ctx, from, to, p, { width, height, alpha }) {
    const strength = 0.5,
      cross = smooth((p - 0.26) / 0.48),
      size = { width, height };
    if (cross < 1)
      drawBlurred(ctx, from, strength * smooth(p / 0.5), {
        ...size,
        name: "out",
      });
    if (cross <= 0) return;
    const into = { ...size, name: "in" },
      amount = strength * smooth((1 - p) / 0.5);
    if (cross >= 1) return drawBlurred(ctx, to, amount, into);
    // Mixed once as a whole: a blur itself may consist of two layers.
    const { canvas, ctx: layer } = surface("blurred", width, height);
    drawBlurred(layer, to, amount, into);
    ctx.globalAlpha = alpha * cross;
    ctx.drawImage(canvas, 0, 0, width, height);
    ctx.globalAlpha = alpha;
  },
  /** The picture grows out of its marker on the map, and returns into it. */
  pin(ctx, from, to, p, { width, height, origin, leaving }) {
    const picture = leaving ? from : to,
      map = leaving ? to : from,
      progress = leaving ? 1 - p : p,
      unit = Math.min(width, height),
      shape = pinShape(
        progress,
        origin,
        { x: 0, y: 0, width, height },
        unit,
        leaving,
      );
    ctx.drawImage(map, 0, 0, width, height);
    shade(ctx, 0.2 * smooth(shape.grown), 0, 0, width, height);
    paintPin(ctx, shape, unit, () => {
      const scale = Math.max(shape.width / width, shape.height / height),
        w = width * scale,
        h = height * scale;
      ctx.drawImage(
        picture,
        shape.x + (shape.width - w) / 2,
        shape.y + (shape.height - h) / 2,
        w,
        h,
      );
    });
  },
  /** An iris with a soft edge, opening from the marker. */
  circle(ctx, from, to, p, { width, height, origin, leaving }) {
    const picture = leaving ? from : to,
      map = leaving ? to : from,
      e = leaving ? 1 - shrink(p) : grow(p),
      reach = Math.max(
        ...[0, width].flatMap((x) =>
          [0, height].map((y) => Math.hypot(x - origin.x, y - origin.y)),
        ),
      ),
      feather = Math.min(width, height) * 0.16,
      inner = mix(-feather, reach, e),
      outer = inner + feather;
    ctx.drawImage(map, 0, 0, width, height);
    if (outer <= 0.5) return;
    const gradient = ctx.createRadialGradient(
      origin.x,
      origin.y,
      0,
      origin.x,
      origin.y,
      outer,
    );
    if (inner >= 0) softStops(gradient, inner / outer, 1);
    else softStops(gradient, 0, 1, smooth(outer / feather));
    ctx.drawImage(masked(picture, gradient, width, height), 0, 0);
  },
  slide: (ctx, from, to, p, options) =>
    slide(ctx, from, to, slideOffsets(p, options), p, options),
  push: (ctx, from, to, p, options) =>
    slide(ctx, from, to, slideOffsets(p, { push: true }), p, options),
  /** A soft diagonal edge crossing the frame. */
  wipe(ctx, from, to, p, { width, height, direction }) {
    const [dx, dy] = VECTORS[direction],
      // Leaning by a fifth keeps the edge from looking like a shutter.
      nx = dx * 0.93 + dy * 0.36,
      ny = dy * 0.93 + Math.abs(dx) * 0.36,
      corners = [0, width].flatMap((x) =>
        [0, height].map((y) => x * nx + y * ny),
      ),
      low = Math.min(...corners),
      high = Math.max(...corners),
      feather = (high - low) * 0.24,
      // The new picture enters from the side things move away from.
      edge = mix(high + feather, low, smoothMove(p)),
      gradient = ctx.createLinearGradient(
        nx * edge,
        ny * edge,
        nx * (edge - feather),
        ny * (edge - feather),
      );
    softStops(gradient, 0, 1);
    ctx.drawImage(from, 0, 0, width, height);
    ctx.drawImage(masked(to, gradient, width, height), 0, 0);
  },
  /** Moving on through the picture: the old one comes closer and dissolves
   * into the new one, which approaches in the same direction. Away from a
   * picture the camera moves back instead, out towards the map. */
  zoom(ctx, from, to, p, { width, height, origin, alpha, leaving }) {
    const e = glide(p),
      cross = smooth((p - 0.1) / 0.62),
      at = {
        x: mix(width / 2, origin.x, 0.5),
        y: mix(height / 2, origin.y, 0.5),
      },
      scaled = (target, image, scale) =>
        target.drawImage(
          image,
          at.x * (1 - scale),
          at.y * (1 - scale),
          width * scale,
          height * scale,
        ),
      picture = leaving ? from : to,
      scale = leaving ? mix(1, 0.88, e) : mix(0.86, 1, e);
    scaled(
      ctx,
      leaving ? to : from,
      leaving ? mix(1.14, 1, e) : mix(1, 1.24, e),
    );
    // Smaller than the frame, the picture continues out of focus around its
    // edges, so no border shows.
    const { canvas, ctx: layer } = surface("zoomed", width, height);
    if (scale < 0.9995) {
      drawBlurred(layer, picture, 0.35 * smooth((1 - scale) / 0.08), {
        width,
        height,
        name: "around",
      });
      scaled(layer, softEdges(picture, width, height), scale);
    }
    ctx.globalAlpha = alpha * (leaving ? 1 - cross : cross);
    if (ctx.globalAlpha > 0)
      ctx.drawImage(scale < 0.9995 ? canvas : picture, 0, 0, width, height);
    ctx.globalAlpha = alpha;
  },
  cut(ctx, from, to, p, { width, height }) {
    ctx.drawImage(p < 1 ? from : to, 0, 0, width, height);
  },
};
const smoothMove = (p) => mix(p, smooth(p), 0.85);

function slide(ctx, from, to, offsets, p, { width, height, direction }) {
  const [dx, dy] = VECTORS[direction],
    place = (image, offset) => {
      const x = dx * offset * width,
        y = dy * offset * height;
      ctx.drawImage(image, x, y, width, height);
      return { x, y };
    },
    over = offsets.over === "to",
    // The lower picture is dimmed as far as the upper one covers it.
    covered = over ? 1 - offsets.to : 1 + offsets.from,
    under = place(over ? from : to, over ? offsets.from : offsets.to);
  shade(ctx, 0.34 * covered, under.x, under.y, width, height);
  const at = {
      x: dx * (over ? offsets.to : offsets.from) * width,
      y: dy * (over ? offsets.to : offsets.from) * height,
    },
    // A narrow shadow at both edges lifts the upper picture off the lower.
    depth = Math.min(width, height) * 0.05,
    strength = 0.3 * smooth(Math.min(p, 1 - p) / 0.12);
  for (const side of [-1, 1]) {
    const edgeX = at.x + (side > 0 ? width : 0),
      edgeY = at.y + (side > 0 ? height : 0),
      gradient = dx
        ? ctx.createLinearGradient(edgeX, 0, edgeX + side * depth, 0)
        : ctx.createLinearGradient(0, edgeY, 0, edgeY + side * depth);
    softStops(gradient, 0, 1, strength);
    ctx.fillStyle = gradient;
    if (dx) ctx.fillRect(side > 0 ? edgeX : edgeX - depth, 0, depth, height);
    else ctx.fillRect(0, side > 0 ? edgeY : edgeY - depth, width, depth);
  }
  place(over ? to : from, over ? offsets.to : offsets.from);
}
/** The picture with edges that fade out. */
function softEdges(source, width, height) {
  const { canvas, ctx } = surface("soft", width, height),
    depth = 0.16;
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(source, 0, 0, width, height);
  ctx.globalCompositeOperation = "destination-in";
  for (const [x, y] of [
    [width, 0],
    [0, height],
  ]) {
    const gradient = ctx.createLinearGradient(0, 0, x, y);
    for (let i = 0; i <= 6; i++) {
      const t = i / 6,
        color = `rgba(0,0,0,${smooth(t).toFixed(4)})`;
      gradient.addColorStop(depth * t, color);
      gradient.addColorStop(1 - depth * t, color);
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.globalCompositeOperation = "source-over";
  return canvas;
}

/** Shadow, white rim and content of a pin-shaped picture. */
export function paintPin(ctx, shape, unit, content) {
  if (shape.opacity <= 0) return;
  ctx.save();
  if (shape.rotation) {
    const cx = shape.x + shape.width / 2,
      cy = shape.y + shape.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate(shape.rotation);
    ctx.translate(-cx, -cy);
  }
  ctx.globalAlpha *= shape.opacity;
  ctx.save();
  ctx.shadowColor = "rgba(8,20,16,.42)";
  ctx.shadowBlur = Math.min(unit * 0.045, shape.height * 0.22);
  ctx.shadowOffsetY = Math.min(unit * 0.012, shape.height * 0.06);
  ctx.fillStyle = "#fffdf7";
  pinPath(ctx, shape, shape.rim);
  ctx.fill();
  ctx.restore();
  pinPath(ctx, { ...shape, tail: 0 });
  ctx.clip();
  content();
  ctx.restore();
}

/** The transition called `name`; an unknown one is a cut. */
export function transition(name) {
  const draw = paint[name] ?? paint.cut;
  return (ctx, from, to, progress, options) => {
    const { width, height } = options,
      p = clamp(progress);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (p <= 0 || p >= 1) {
      const image = p <= 0 ? from : to;
      if (image !== ctx.canvas) ctx.drawImage(image, 0, 0, width, height);
    } else {
      if (draw === paint.fade && from !== ctx.canvas)
        ctx.drawImage(from, 0, 0, width, height);
      draw(ctx, from, to, p, {
        direction: "left",
        leaving: false,
        ...options,
        origin: options.origin ?? { x: width / 2, y: height / 2 },
        alpha: ctx.globalAlpha,
      });
    }
    ctx.restore();
  };
}

/* ---------- cards ---------- */

/** How a card or an instant photo comes in or goes: an offset in pixels, a
 * scale, a turn in radians and an opacity. `progress` 1 is its place on
 * screen. The map behind it dims on its own, so only the card moves. */
export function cardMove(
  name,
  progress,
  { width, height, direction = "left", leaving = false },
) {
  const p = clamp(progress),
    e = leaving ? 1 - depart(1 - p) : glide(p),
    [dx, dy] = VECTORS[direction],
    side = leaving ? -1 : 1,
    away = 1 - e,
    still = { x: 0, y: 0, scale: 1, turn: 0, opacity: 1 };
  if (p >= 1) return still;
  if (name === "slide" || name === "push")
    return {
      ...still,
      x: dx * side * away * width * 1.08,
      y: dy * side * away * height * 1.08,
      turn: name === "slide" ? side * away * 0.09 : 0,
    };
  if (name === "zoom")
    return {
      ...still,
      scale: leaving ? mix(1.12, 1, e) : mix(0.8, 1, e),
      opacity: smooth(p / 0.7),
    };
  // Everything else dissolves with a slight rise, like a page being laid down.
  return {
    ...still,
    y: (leaving ? -1 : 1) * away * height * 0.012,
    scale: mix(0.975, 1, e),
    opacity: smooth(p),
  };
}
