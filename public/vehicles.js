/**
 * Original vector artwork for everything that travels along the map's route.
 * Coordinates are centred on the vehicle, its nose faces +x, and heading is in
 * screen-space radians. No downloaded manufacturer imagery is used.
 *
 * The artwork itself is in vehicle-originals.js, vehicle-cars.js and
 * vehicle-travel.js. This module describes the vehicles, gives them their size
 * and puts them on a canvas.
 */
import { onGraphicsLoss } from "./graphics.js";
import { VEHICLES } from "./transport.js";
import { tones } from "./vehicle-brush.js";
import {
  classic,
  convertible,
  electric,
  hatchback,
  motorhome,
  pickup,
  sedan,
  suv,
  van,
} from "./vehicle-cars.js";
import { bmw, defender, porsche } from "./vehicle-originals.js";
import {
  airliner,
  bicycle,
  coach,
  ferry,
  ferryGround,
  highspeed,
  motorcycle,
  propeller,
  propellerAir,
  sailboat,
  sailboatGround,
  sailboatRig,
  train,
  tram,
  walker,
} from "./vehicle-travel.js";

const info = (id, defaultPaint, description, more = {}) =>
  Object.freeze({
    name: VEHICLES[id].name,
    ...more,
    defaultPaint,
    description,
  });
export const vehicleInfo = Object.freeze({
  bmw: info(
    "bmw",
    "#165c45",
    "Full-length estate roof and rails, rear cargo quarter windows, upright hatch, M twin-kidney nose and four exhaust outlets.",
    { generation: "G81", paintName: "Isle of Man Green metallic" },
  ),
  porsche: info(
    "porsche",
    "#b74636",
    "Rounded 911 nose, oval headlights, short coupé cabin and a wide rear engine deck.",
    { generation: "992", paintName: "Guards Red" },
  ),
  defender: info(
    "defender",
    "#d3bf95",
    "Upright squared body, contrast roof, round front lamps and rear-mounted spare wheel.",
    { generation: "110", paintName: "Sahara Sand" },
  ),
  hatchback: info(
    "hatchback",
    "#e0a93b",
    "Short and round, with a contrasting roof and big friendly headlights.",
  ),
  sedan: info(
    "sedan",
    "#3f5f7d",
    "Long bonnet, separate boot and slim chrome lines around the windows.",
  ),
  suv: info(
    "suv",
    "#7d8f86",
    "Tall family car with dark cladding, silver rails and a holiday roof box.",
  ),
  electric: info(
    "electric",
    "#8fb9c9",
    "One smooth shape with a full glass roof, closed wheels and light bars front and rear.",
  ),
  convertible: info(
    "convertible",
    "#b23b3b",
    "Roof down, tan leather seats and the folded hood behind them.",
  ),
  classic: info(
    "classic",
    "#7fb3a8",
    "Sixties curves, chrome bumpers, whitewall tyres and a suitcase on the rack.",
  ),
  pickup: info(
    "pickup",
    "#a4512f",
    "Double cab with roof lamps in front of a long open bed.",
  ),
  van: info(
    "van",
    "#5f9aa6",
    "Raised pop-top, surfboard, solar panel and a rolled-up awning.",
  ),
  motorhome: info(
    "motorhome",
    "#2f6f8f",
    "Long white living box with skylights, solar panels and air conditioning.",
  ),
  motorcycle: info(
    "motorcycle",
    "#c4452f",
    "Motorcycle with its rider, seen from above.",
  ),
  coach: info(
    "coach",
    "#2f6f8f",
    "Touring coach with a panoramic screen and forward mirrors.",
  ),
  bicycle: info(
    "bicycle",
    "#d9694b",
    "A cyclist on a round badge that always stays upright.",
  ),
  walker: info(
    "walker",
    "#165c45",
    "A hiker with backpack and pole on a round badge that always stays upright.",
  ),
  train: info(
    "train",
    "#c4452f",
    "Two short carriages with a driver's cab at both ends.",
  ),
  highspeed: info(
    "highspeed",
    "#2c5d8f",
    "Sleek carriages with bullet noses, a smooth pale roof and speed stripes.",
  ),
  tram: info(
    "tram",
    "#d1a02f",
    "Three short modules with panoramic glass at both ends.",
  ),
  ferry: info(
    "ferry",
    "#24557a",
    "Car ferry with an open vehicle deck, lifeboats and a coloured funnel.",
  ),
  sailboat: info(
    "sailboat",
    "#24557a",
    "Yacht heeling under full sail, with a coloured band in the mainsail.",
  ),
  airliner: info(
    "airliner",
    "#165c45",
    "Twin-engined airliner with broad coloured wings and a light body.",
  ),
  propeller: info(
    "propeller",
    "#c4452f",
    "Small high-winged touring aeroplane with a turning propeller.",
  ),
});

export const vehicleArtwork = Object.freeze({
  width: 166,
  height: 84,
  noseDirection: "+x",
});

/** How each vehicle is drawn. `length` and `width` are what the solid artwork
 * covers, in the units of `vehicleArtwork`: this is what makes a coach longer
 * than a car. `min` is the smallest length, in pixels of a 1080 pixel wide
 * frame, at which it can still be recognised. `ground` and `air` are
 * translucent parts below and above it that reach as far as `reach`. `rig` is
 * drawn for each heading anew, and `drop` moves the vehicle down the screen so
 * that both together are centred on the route. */
const art = (draw, length, width, min, more = {}) =>
  Object.freeze({ draw, length, width, min, ...more });
/** The three original cars take a plain colour and share one drawing size. */
const original =
  (draw, stretch = 1) =>
  (c, tone) => {
    c.scale(1, stretch);
    draw(c, tone.base);
  };
/** Two-wheelers are drawn larger than life, or they would vanish next to a car. */
const enlarged = (draw, factor) => (c, tone) => {
  c.scale(factor, factor);
  draw(c, tone);
};
const ARTWORK = Object.freeze({
  // The Touring is a long, relatively slim estate: a slightly narrower
  // silhouette makes the long roof read as a wagon.
  bmw: art(original(bmw, 0.9), 164, 68, 0),
  porsche: art(original(porsche), 152, 76, 0),
  defender: art(original(defender), 166, 80, 0),
  hatchback: art(hatchback, 134, 76, 0),
  sedan: art(sedan, 166, 76, 0),
  suv: art(suv, 164, 84, 0),
  electric: art(electric, 156, 76, 0),
  convertible: art(convertible, 154, 76, 0),
  classic: art(classic, 154, 64, 0),
  pickup: art(pickup, 188, 88, 0),
  van: art(van, 186, 88, 0),
  motorhome: art(motorhome, 242, 94, 34),
  motorcycle: art(enlarged(motorcycle, 1.12), 142, 76, 88),
  coach: art(coach, 326, 88, 96),
  bicycle: art(bicycle, 84, 84, 62, { upright: true }),
  walker: art(walker, 84, 84, 62, { upright: true }),
  train: art(train, 278, 62, 122),
  highspeed: art(highspeed, 362, 56, 140),
  tram: art(tram, 236, 52, 104),
  ferry: art(ferry, 276, 90, 104, { ground: ferryGround, reach: [214, 72] }),
  sailboat: art(sailboat, 156, 124, 100, {
    ground: sailboatGround,
    rig: sailboatRig,
    reach: [112, 30],
    drop: 20,
  }),
  airliner: art(airliner, 232, 204, 126),
  propeller: art(propeller, 214, 200, 118, { air: propellerAir }),
});

/** Width of the pale edge around every vehicle, in drawing units. It keeps a
 * dark car legible against roads, labels, water and imagery. */
const EDGE = 4.3,
  EDGE_COLOR = "#fffef3",
  MARGIN = EDGE + 3;
const known = (id) => (Object.hasOwn(ARTWORK, id) ? id : "bmw");
const validPaint = (paint, id) =>
  typeof paint === "string" && /^#[0-9a-f]{6}$/i.test(paint)
    ? paint.toLowerCase()
    : vehicleInfo[id].defaultPaint;
/** Pixels per drawing unit where a car would be `length` pixels long. */
function unitsToPixels(entry, length, frame) {
  return Math.max(
    length / vehicleArtwork.width,
    (entry.min * frame) / 1080 / entry.length,
  );
}

/** The room a vehicle takes on screen, pale edge included, for keeping labels
 * clear of it: `length` along its heading and `width` across. The argument is
 * the size a car would have at this zoom, `frame` the short side of the frame. */
export function transportSize(id, length, frame = 1080) {
  if (![length, frame].every(Number.isFinite) || length <= 0 || frame < 0)
    return { length: 0, width: 0 };
  const entry = ARTWORK[known(id)],
    s = unitsToPixels(entry, length, frame);
  return {
    length: (entry.length + EDGE * 2) * s,
    width: (entry.width + EDGE * 2) * s,
  };
}

/* ---------------------------------------------------------------- sprites
 * The artwork has far too many paths and gradients to draw it for each of the
 * thousands of frames in a film. Every vehicle is therefore drawn once per
 * paint and resolution. A sprite depends on nothing else, so a frame looks the
 * same no matter which frames were drawn before it. */
const sprites = new Map(),
  SPRITE_PIXELS = 12e6;
let spritePixels = 0;

onGraphicsLoss(() => {
  sprites.clear();
  spritePixels = 0;
});

function surface(width, height) {
  if (typeof OffscreenCanvas === "function")
    return new OffscreenCanvas(width, height);
  if (typeof document === "undefined") return null;
  return Object.assign(document.createElement("canvas"), { width, height });
}
function cached(key, create) {
  let sprite = sprites.get(key);
  if (sprite) {
    // Most recently used last: the first ones are dropped when room is needed.
    sprites.delete(key);
    sprites.set(key, sprite);
    return sprite;
  }
  sprite = create();
  if (!sprite) return null;
  sprites.set(key, sprite);
  spritePixels += sprite.width * sprite.height;
  for (const [old, { width, height }] of sprites) {
    if (spritePixels <= SPRITE_PIXELS || old === key) break;
    sprites.delete(old);
    spritePixels -= width * height;
  }
  return sprite;
}
/** Half the extent of everything that belongs to a vehicle, in units. */
function reach(entry) {
  return [
    Math.max(entry.length / 2 + MARGIN, entry.reach?.[0] ?? 0),
    Math.max(entry.width / 2 + MARGIN, entry.reach?.[1] ?? 0),
  ];
}
function layer(entry, resolution) {
  const [rx, ry] = reach(entry),
    canvas = surface(
      Math.ceil(rx * 2 * resolution),
      Math.ceil(ry * 2 * resolution),
    ),
    c = canvas?.getContext("2d");
  if (!c) return null;
  c.lineCap = "round";
  c.lineJoin = "round";
  return { canvas, c };
}
function inUnits(target, resolution, draw) {
  const { canvas, c } = target;
  c.save();
  c.translate(canvas.width / 2, canvas.height / 2);
  c.scale(resolution, resolution);
  draw(c);
  c.restore();
}
/** The vehicle's outline, widened by the pale edge, in one flat colour. */
function silhouette(entry, tone, resolution, color, artwork = null) {
  const solid = artwork ?? layer(entry, resolution),
    flat = layer(entry, resolution),
    wide = layer(entry, resolution);
  if (!solid || !flat || !wide) return null;
  if (!artwork) inUnits(solid, resolution, (c) => entry.draw(c, tone));
  flat.c.drawImage(solid.canvas, 0, 0);
  flat.c.globalCompositeOperation = "source-in";
  flat.c.fillStyle = color;
  flat.c.fillRect(0, 0, flat.canvas.width, flat.canvas.height);
  // Enough steps for a smooth rim at this resolution.
  const steps = Math.max(16, Math.ceil(EDGE * resolution * 5));
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    wide.c.drawImage(
      flat.canvas,
      Math.cos(angle) * EDGE * resolution,
      Math.sin(angle) * EDGE * resolution,
    );
  }
  wide.c.drawImage(flat.canvas, 0, 0);
  return wide;
}
function bodySprite(id, paint, resolution) {
  return cached(`${id} ${paint} ${resolution}`, () => {
    const entry = ARTWORK[id],
      tone = tones(paint),
      solid = layer(entry, resolution);
    if (!solid) return null;
    inUnits(solid, resolution, (c) => entry.draw(c, tone));
    const edge = silhouette(entry, tone, resolution, EDGE_COLOR, solid),
      result = layer(entry, resolution);
    result.c.drawImage(edge.canvas, 0, 0);
    result.c.drawImage(solid.canvas, 0, 0);
    if (entry.air) inUnits(result, resolution, (c) => entry.air(c, tone));
    return result.canvas;
  });
}
/** What lies around a ship on the water, apart from the ship itself: it fades
 * when the ship stops. */
function groundSprite(id, resolution) {
  return cached(`${id} ground ${resolution}`, () => {
    const entry = ARTWORK[id],
      result = layer(entry, resolution);
    if (!result) return null;
    inUnits(result, resolution, (c) => entry.ground(c));
    return result.canvas;
  });
}
/** A blurred silhouette. One resolution serves every size: it has no detail,
 * and a second one would make the shadow jump while the map zooms. */
function shadowSprite(id, blur, color) {
  return cached(`${id} shadow ${blur}`, () => {
    const entry = ARTWORK[id],
      shape = silhouette(entry, tones("#165c45"), 1, "#000000"),
      canvas =
        shape &&
        surface(shape.canvas.width + blur * 4, shape.canvas.height + blur * 4),
      c = canvas?.getContext("2d");
    if (!c) return null;
    // Only the shadow falls onto the sprite, its caster stays outside.
    const away = canvas.width * 2;
    c.shadowColor = color;
    c.shadowBlur = blur;
    c.shadowOffsetX = away;
    c.drawImage(shape.canvas, blur * 2 - away, blur * 2);
    return canvas;
  });
}
/** Resolutions grow by √2, so a sprite is only ever reduced, and never by more
 * than it takes to stay sharp at any angle. */
function spriteResolution(pixelsPerUnit) {
  const step = Math.ceil(Math.log2(pixelsPerUnit * 1.2) * 2) / 2;
  return 2 ** Math.max(-2.5, Math.min(3, step));
}
function stamp(ctx, sprite, scale) {
  const w = sprite.width * scale,
    h = sprite.height * scale;
  ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
}

/** Draw any vehicle of the catalogue at any heading.
 *
 * `length` is the size on screen that a car would have at this zoom; every
 * vehicle keeps its own proportion to it (see `transportSize`). Options:
 * - `lift` 0…1 raises an aircraft: it grows a little while its shadow moves
 *   away and softens.
 * - `opacity` and `scale` are for one vehicle replacing another.
 * - `moving` 0…1 fades the wake of a ship that slows down and stops.
 * - `frame` is the short side of the frame, for the smallest readable size. It
 *   comes from the canvas unless the frame is only a part of it. */
export function drawTransport(
  ctx,
  x,
  y,
  heading = 0,
  id = "bmw",
  paint = undefined,
  length = 60,
  options = {},
) {
  const { lift = 0, opacity = 1, scale = 1, moving = 1 } = options ?? {};
  if (
    !ctx ||
    ![x, y, heading, length, lift, opacity, scale, moving].every(
      Number.isFinite,
    ) ||
    length <= 0 ||
    opacity <= 0 ||
    scale <= 0
  )
    return;
  const vehicle = known(id),
    entry = ARTWORK[vehicle],
    color = validPaint(paint, vehicle),
    m = ctx.getTransform?.(),
    zoom = (m && Math.hypot(m.a, m.b)) || 1,
    frame = Number.isFinite(options?.frame)
      ? options.frame
      : ctx.canvas
        ? Math.min(ctx.canvas.width, ctx.canvas.height) / zoom
        : 1080,
    raised = Math.max(0, Math.min(1, lift)),
    s =
      unitsToPixels(entry, length, Math.max(0, frame)) *
      scale *
      (1 + 0.12 * raised),
    angle = entry.upright ? 0 : heading,
    resolution = spriteResolution(s * zoom),
    sprite = bodySprite(vehicle, color, resolution);
  ctx.save();
  ctx.globalAlpha *= Math.min(1, opacity);
  ctx.translate(x, y + (entry.drop ?? 0) * s);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (!sprite) {
    // No second canvas available: the bare artwork is still right.
    ctx.rotate(angle);
    ctx.scale(s, s);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    entry.draw(ctx, tones(color));
    entry.rig?.(ctx, tones(color), angle);
    ctx.restore();
    return;
  }
  const alpha = ctx.globalAlpha,
    foam = Math.max(0, Math.min(1, moving));
  if (entry.ground && foam > 0) {
    ctx.save();
    ctx.globalAlpha = alpha * foam;
    ctx.rotate(angle);
    stamp(ctx, groundSprite(vehicle, resolution), s / resolution);
    ctx.restore();
  }
  // Light comes from the top of the screen, whichever way the vehicle points.
  // On the way up the contact shadow gives way to a wide, faint one, too soft
  // to be taken for a second aircraft.
  for (const [blur, shade, strength] of [
    [9, "rgba(12,34,25,.5)", 1 - raised],
    [46, "rgba(12,34,25,.34)", raised],
  ]) {
    if (strength <= 0) continue;
    const shadow = shadowSprite(vehicle, blur, shade);
    if (!shadow) continue;
    ctx.save();
    ctx.globalAlpha = alpha * strength;
    ctx.translate((1.5 + 15 * raised) * s, (5 + 41 * raised) * s);
    ctx.rotate(angle);
    stamp(ctx, shadow, s * (1 - 0.08 * raised));
    ctx.restore();
  }
  ctx.rotate(angle);
  const rig = (edge) => {
    if (!entry.rig) return;
    ctx.save();
    ctx.scale(s, s);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    entry.rig(ctx, tones(color), angle, edge);
    ctx.restore();
  };
  rig({ color: EDGE_COLOR, width: EDGE * 2 });
  stamp(ctx, sprite, s / resolution);
  rig();
  ctx.restore();
}

/** Draw one vehicle at any heading. Callers can use a 0.5–2.5 scale for maps/gallery. */
export function drawVehicle(
  ctx,
  x,
  y,
  heading = 0,
  vehicle = "bmw",
  paint = "#165c45",
  scale = 1,
) {
  drawTransport(
    ctx,
    x,
    y,
    heading,
    vehicle,
    paint,
    scale * vehicleArtwork.width,
    { frame: 0 },
  );
}

/** Travel that is not by car: a top-down aircraft for flights, heading along
 * the route, and an upright walker badge for walks. Here `length` is close to
 * the size of the aircraft itself. */
export function drawTravelIcon(
  ctx,
  x,
  y,
  heading = 0,
  mode = "flight",
  paint = "#165c45",
  length = 60,
) {
  const id = mode === "walk" ? "walker" : "airliner";
  drawTransport(
    ctx,
    x,
    y,
    heading,
    id,
    paint,
    id === "airliner"
      ? (length * vehicleArtwork.width) / ARTWORK.airliner.length
      : length,
    { frame: 0 },
  );
}
