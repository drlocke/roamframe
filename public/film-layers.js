/** Everything the film shows above its map: photos, videos, titles and the
 * film's own opening and closing transitions. The preview and the export draw
 * these layers with the same code; film-media.js has decided beforehand what
 * appears when. */
import { mercatorProject } from "./film-plan.js";
import { blockAt, variation, wordsOpacity } from "./film-media.js";
import { drawTitles } from "./film-titles.js";
import { setFace, textStyle } from "./film-type.js";
import { t } from "./i18n.js";
import { mediaSource } from "./media-source.js";
import {
  cardMove,
  drawBlurred,
  paintPin,
  paintsOver,
  pinShape,
  releaseSurfaces,
  smooth,
  surface,
  transition,
} from "./transitions.js";

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mix = (a, b, amount) => a + (b - a) * amount;
/** Seconds of the film's own opening and closing transition. */
const EDGE_SECONDS = 0.4;
/** How far ahead pictures are fetched, in seconds of the film. */
const AHEAD = { preview: 2.2, export: 1.2 };
/** Pictures the preview keeps for scrubbing back and forth. */
const KEPT = 8;
/** How strongly the map blurs and dims behind a card. */
const BACKDROP = { blur: 0.22, shade: 0.36 };
const SHADOW = { color: "rgba(8,20,16,.42)", blur: 0.045, drop: 0.012 };

/* ---------- where a picture lies in the frame ---------- */

/** Above this share of a picture lost to cropping it is no longer simply cut
 * to the frame, and above the second not even with a pan along its long side:
 * a 4:3 or 3:2 landscape photo pans in a portrait film, a 16:9 one or a
 * panorama is shown whole above a blurred enlargement of itself. */
const CROP_STILL = 0.45;
const CROP_PAN = 0.66;
/** "cover", "pan" or "contain" for a picture of this aspect in a frame. */
export function pictureFit(cue, aspect, frame) {
  if (cue.fit === "contain") return "contain";
  const cropped = 1 - Math.min(aspect / frame, frame / aspect),
    moves = cue.kind === "photo" && cue.motion !== "none";
  if (cropped <= CROP_STILL) return "cover";
  if (cue.fitChosen) return moves ? "pan" : "cover";
  return moves && cropped <= CROP_PAN ? "pan" : "contain";
}
/** Slow movement of a photo: how much it grows, and how far it travels along
 * its longer side in frame widths. Both follow the time on screen, so a short
 * shot is not faster than a long one. A video moves by itself. */
function drift(cue, time, fit) {
  if (cue.kind === "video" || cue.motion === "none")
    return { scale: 1, travel: 0, along: 0 };
  const seconds = cue.end - cue.start,
    lively = cue.motion === "lively",
    along = clamp((time - cue.start) / Math.max(0.01, seconds), 0, 1),
    calm = fit === "pan" ? 0.5 : 1,
    growth =
      calm *
      (lively
        ? clamp(seconds * 0.045, 0.05, 0.12)
        : clamp(seconds * 0.02, 0.03, 0.05)),
    speed = (fit === "pan" ? 0.075 : 0.012) * (lively ? 1.9 : 1),
    // Neighbouring photos move in opposite directions.
    inward = cue.order % 2 === 0;
  return {
    scale: 1 + growth * (inward ? along : 1 - along),
    travel: seconds * speed,
    along: (along - 0.5) * (cue.order % 4 < 2 ? 1 : -1),
  };
}
/** Rectangle of the whole picture within a box of `width` x `height` which it
 * fills ("cover", "pan") or fits into ("contain"). */
export function pictureRect(cue, time, picture, width, height, fit) {
  const { scale, travel, along } = drift(cue, time, fit),
    contain = fit === "contain",
    base = (contain ? Math.min : Math.max)(
      width / picture.width,
      height / picture.height,
    ),
    w = picture.width * base * scale,
    h = picture.height * base * scale;
  if (contain) {
    // A little above the middle: Instagram covers more at the bottom.
    const middle = height > width && h < height * 0.78 ? 0.47 : 0.5;
    return {
      x: (width - w) / 2,
      y: height * middle - h / 2,
      width: w,
      height: h,
    };
  }
  const place = (size, room, focus) => {
    const spare = size - room,
      rest = clamp(room / 2 - focus * size, -spare, 0),
      // The chosen point of the picture stays in view all along.
      point = rest + focus * size,
      reach = Math.max(0, Math.min(point, room - point) - room * 0.08),
      path = Math.min((travel * room) / 2, spare * 0.35, reach / 2),
      // The path is moved as a whole, so it never runs into the edge.
      centre = clamp(rest, path - spare, -path);
    return centre - along * 2 * path;
  };
  return {
    x: place(w, width, cue.item.focusX ?? 0.5),
    y: place(h, height, cue.item.focusY ?? 0.5),
    width: w,
    height: h,
  };
}
/** The part of the frame Instagram leaves free, with a margin. */
export function safeArea(width, height) {
  const portrait = height > width * 1.2;
  return {
    x: width * (portrait ? 0.07 : 0.06),
    y: height * (portrait ? 0.15 : 0.07),
    width: width * (portrait ? 0.86 : 0.88),
    height: height * (portrait ? 0.64 : 0.85),
  };
}
/** Place, size and turn of a card or an instant photo. */
export function cardRect(cue, aspect, width, height) {
  const area = safeArea(width, height),
    unit = Math.min(width, height);
  if (cue.style === "polaroid") {
    const photo = clamp(aspect, 0.8, 1.25),
      // Shares of the frame's width: its rim, and the strip for the writing.
      rim = 0.045,
      strip = 0.17,
      shape = rim + (1 - rim * 2) / photo + strip,
      w = Math.min(area.width * 0.9, (area.height * 0.96) / shape),
      h = w * shape,
      lone = cue.first && cue.last,
      stray = unit * (lone ? 0.01 : 0.035),
      tilt = mix(1, 2.7, variation(cue.id, 1)) * (cue.order % 2 ? 1 : -1);
    return {
      x: area.x + (area.width - w) / 2 + (variation(cue.id, 2) - 0.5) * stray,
      y: area.y + (area.height - h) / 2 + (variation(cue.id, 3) - 0.5) * stray,
      width: w,
      height: h,
      radius: unit * 0.006,
      rotation: (tilt * Math.PI) / 180,
      photo: {
        x: w * rim,
        y: w * rim,
        width: w * (1 - rim * 2),
        height: (w * (1 - rim * 2)) / photo,
      },
    };
  }
  const words = cue.words?.title ? unit * (cue.words.detail ? 0.115 : 0.08) : 0,
    room = area.height - words,
    shape = clamp(aspect, 0.62, 1.9),
    w = Math.min(area.width, room * shape),
    h = w / shape;
  return {
    x: area.x + (area.width - w) / 2,
    y: area.y + (room - h) / 2,
    width: w,
    height: h,
    radius: unit * 0.03,
    rotation: 0,
  };
}

/* ---------- pictures and video frames ---------- */

const stores = new WeakMap();
/** The pictures loaded for one canvas (or, without one, for one film plan). */
function storeOf(owner) {
  let store = stores.get(owner);
  if (!store) {
    store = { pictures: new Map(), shadows: new Map(), used: 0 };
    stores.set(owner, store);
  }
  return store;
}
const empty = (canvas) => {
  if (canvas) canvas.width = canvas.height = 1;
};
function forget(store, key) {
  const entry = store.pictures.get(key);
  store.pictures.delete(key);
  entry.gone = true;
  empty(entry.canvas);
  empty(entry.soft);
}
/** Frees everything loaded for a canvas that is no longer in use. */
export function releaseFilmLayers(owner) {
  const store = stores.get(owner);
  if (!store) return;
  for (const key of [...store.pictures.keys()]) forget(store, key);
  for (const { canvas } of store.shadows.values()) empty(canvas);
  stores.delete(owner);
  releaseSurfaces();
}
/** The size, on its long side, at which a picture is needed in this frame. */
function neededSide(cue, aspect, width, height) {
  const picture = { width: aspect, height: 1 },
    grown = { ...cue, start: 0, end: cue.end - cue.start, order: 0 };
  let box = { width, height },
    fit = pictureFit(cue, aspect, width / height);
  if (cue.style !== "full") {
    const card = cardRect(cue, aspect, width, height);
    box = card.photo ?? card;
    fit = "cover";
  }
  const rect = pictureRect(
    grown,
    grown.end,
    picture,
    box.width,
    box.height,
    fit,
  );
  return Math.ceil(Math.max(rect.width, rect.height));
}
const keyOf = (cue, width, height) =>
  `${cue.id}:${cue.style}:${width}x${height}`;
const pictureOf = (store, cue, width, height) => {
  const entry = store?.pictures.get(keyOf(cue, width, height));
  return entry?.ready ? entry : null;
};
/** An own, opaque copy no larger than needed. Whatever the source hands out may
 * then change or close, and transparent parts can never show the map. */
function keep(entry, image, side) {
  const scale = Math.min(1, side / Math.max(image.width, image.height)),
    width = Math.max(1, Math.round(image.width * scale)),
    height = Math.max(1, Math.round(image.height * scale));
  if (!entry.canvas) entry.canvas = document.createElement("canvas");
  if (entry.canvas.width !== width || entry.canvas.height !== height) {
    entry.canvas.width = width;
    entry.canvas.height = height;
  }
  const ctx = entry.canvas.getContext("2d", { alpha: false });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  entry.width = width;
  entry.height = height;
  entry.softFor = null;
}
const videoTime = (cue, video, time) => {
  const at = Math.max(0, cue.item.trim + time - cue.start);
  return video.duration > 0 ? Math.min(at, video.duration - 1e-3) : at;
};
/** The entry of `cue` in the store; the first request starts to load it. */
function request(store, cue, { width, height }) {
  const key = keyOf(cue, width, height);
  let entry = store.pictures.get(key);
  if (!entry) {
    const { item } = cue,
      source = mediaSource(),
      known = item.width > 0 && item.height > 0,
      side = known
        ? neededSide(cue, item.width / item.height, width, height)
        : Math.ceil(Math.max(width, height) * 1.6);
    entry = { ready: false, side };
    store.pictures.set(key, entry);
    entry.loading = (async () => {
      if (cue.kind === "video") entry.video = await source.video(cue.id);
      else {
        const image = await source.photo(cue.id, side);
        if (entry.gone) return;
        keep(entry, image, side);
        entry.ready = true;
      }
    })();
    // A file fetched ahead reports its failure when it is needed.
    entry.loading.catch(() => {});
  }
  entry.used = ++store.used;
  return entry;
}
/** The very frame of a video at film second `time`, for the export. */
async function exactFrame(entry, cue, time, signal) {
  await entry.loading;
  const at = videoTime(cue, entry.video, time);
  if (entry.at === at && entry.exact) return;
  const image = await entry.video.frame(at, { exact: true, signal });
  if (!image) throw new Error("The video has no picture at this time.");
  keep(entry, image, entry.side);
  Object.assign(entry, { at, exact: true, ready: true });
}
/** A recent frame for the preview. One request runs at a time and catches up
 * with the moment asked for last, so playing never queues up frames. */
async function recentFrame(entry, cue, time) {
  entry.wanted = time;
  if (entry.asking) return false;
  entry.asking = true;
  try {
    await entry.loading;
    let arrived = false;
    for (;;) {
      const at = videoTime(cue, entry.video, entry.wanted);
      if (entry.gone || entry.at === at) return arrived;
      const image = await entry.video.frame(at, { exact: false });
      if (entry.gone || !image) return arrived;
      keep(entry, image, entry.side);
      Object.assign(entry, { at, exact: false, ready: true });
      arrived = true;
    }
  } finally {
    entry.asking = false;
  }
}
/** Loads what the preview needs of `cue`; true when it was missing before.
 * Only the first one to wait for a photo is told that it has arrived. */
async function preview(entry, cue, time) {
  if (cue.kind === "video") return recentFrame(entry, cue, time);
  if (entry.ready || entry.awaited) return false;
  entry.awaited = true;
  await entry.loading;
  return true;
}
/** Shots visible at `time`. Instant photos stay on the pile until their block
 * ends or another kind of picture follows. */
function visibleCues(block, time) {
  return block.cues.filter(
    (cue) => time >= cue.start - 1e-9 && time < stays(block, cue) - 1e-9,
  );
}
function stays(block, cue) {
  if (cue.style !== "polaroid") return cue.end;
  let last = cue;
  // Older photos vanish under the pile rather than being drawn forever.
  for (const next of block.cues.slice(cue.index + 1, cue.index + 4)) {
    if (next.style !== "polaroid") return last.end;
    last = next;
  }
  return last.end;
}
const problem = (cue) =>
  new Error(
    t(
      "“{name}” could not be read, so the film was not finished. Leave it out of the film or add the file again.",
      { name: cue.item.name || t("A photo or video") },
    ),
  );

/** Loads the pictures the frame at `state` needs and fetches the next ones
 * ahead. Resolves to true when something arrived that the last drawn frame was
 * missing. With `exact`, every picture and the very video frame of this moment
 * are there afterwards, or the promise is rejected with the file's name. */
export async function prepareFilmLayers(
  plan,
  state,
  { canvas = plan, width = 1080, height = 1920, exact = false, signal } = {},
) {
  if (!plan.film?.cues?.length || !mediaSource()) return false;
  const time = state.filmTime ?? 0,
    store = storeOf(canvas),
    size = { width, height },
    block = blockAt(plan, time),
    now = block ? visibleCues(block, time) : [],
    ahead = exact ? AHEAD.export : AHEAD.preview,
    soon = plan.film.cues.filter(
      (cue) =>
        cue.start > time && cue.start <= time + ahead && !now.includes(cue),
    ),
    wanted = new Set([...now, ...soon].map((cue) => keyOf(cue, width, height)));
  let arrived = false;
  await Promise.all(
    now.map(async (cue) => {
      const entry = request(store, cue, size);
      try {
        if (!exact) arrived = (await preview(entry, cue, time)) || arrived;
        else if (cue.kind === "video")
          await exactFrame(entry, cue, time, signal);
        else await entry.loading;
      } catch (error) {
        if (signal?.aborted)
          throw new DOMException("Export cancelled", "AbortError");
        if (exact) throw Object.assign(problem(cue), { cause: error });
      }
    }),
  );
  for (const cue of soon) {
    const entry = request(store, cue, size);
    // The first frame of a video is there when its picture starts to come.
    if (cue.kind === "video" && !exact && !entry.ready)
      preview(entry, cue, cue.start).catch(() => {});
  }
  const spare = [...store.pictures]
    .filter(([key]) => !wanted.has(key))
    .sort((a, b) => a[1].used - b[1].used);
  for (const [key] of exact
    ? spare
    : spare.slice(0, Math.max(0, spare.length - KEPT)))
    forget(store, key);
  return arrived;
}

/* ---------- drawing pictures ---------- */

/** A much enlarged, blurred and darkened copy behind a picture that does not
 * fill the frame. It is kept, except for a video, whose every frame differs. */
function drawSoftBackdrop(ctx, entry, width, height) {
  const token = entry.at ?? "photo";
  if (entry.softFor !== token || !entry.soft) {
    const w = Math.max(2, Math.round(width / 6)),
      h = Math.max(2, Math.round(height / 6)),
      scale = Math.max(w / entry.width, h / entry.height) * 1.12,
      { canvas, ctx: small } = surface("backdrop", w, h);
    // Halfway first: one large reduction would leave a coarse, busy pattern.
    const half = surface("backdrop-half", w * 2, h * 2);
    half.ctx.drawImage(
      entry.canvas,
      w - entry.width * scale,
      h - entry.height * scale,
      entry.width * scale * 2,
      entry.height * scale * 2,
    );
    small.drawImage(half.canvas, 0, 0, w, h);
    entry.soft ??= document.createElement("canvas");
    if (entry.soft.width !== w || entry.soft.height !== h) {
      entry.soft.width = w;
      entry.soft.height = h;
    }
    const soft = entry.soft.getContext("2d", { alpha: false });
    drawBlurred(soft, canvas, 0.38, { width: w, height: h, name: "backdrop" });
    entry.softFor = token;
  }
  ctx.drawImage(entry.soft, 0, 0, width, height);
  // Multiplied, so it gets darker without turning grey.
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "#8a9391";
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}
/** A shot that fills the frame. */
function drawFull(ctx, entry, cue, time, width, height) {
  const fit = pictureFit(cue, entry.width / entry.height, width / height),
    rect = pictureRect(cue, time, entry, width, height, fit);
  if (fit === "contain") drawSoftBackdrop(ctx, entry, width, height);
  ctx.drawImage(entry.canvas, rect.x, rect.y, rect.width, rect.height);
  return { x: 0, y: 0, width, height };
}
/** The soft shadow of a card, drawn once per size at a quarter of it. */
function cardShadow(store, width, height, radius, unit) {
  const key = `${Math.round(width)}x${Math.round(height)}:${unit}`;
  let shadow = store.shadows.get(key);
  if (!shadow) {
    const quality = 0.25,
      margin = unit * SHADOW.blur * 2.4,
      canvas = document.createElement("canvas");
    canvas.width = Math.ceil((width + margin * 2) * quality);
    canvas.height = Math.ceil((height + margin * 2) * quality);
    const ctx = canvas.getContext("2d");
    ctx.shadowColor = SHADOW.color;
    ctx.shadowBlur = unit * SHADOW.blur * quality;
    // Only the shadow falls onto this canvas; its caster stays outside.
    ctx.shadowOffsetX = canvas.width * 2;
    ctx.beginPath();
    ctx.roundRect(
      margin * quality - canvas.width * 2,
      margin * quality,
      width * quality,
      height * quality,
      radius * quality,
    );
    ctx.fill();
    shadow = { canvas, margin };
    store.shadows.set(key, shadow);
  }
  return shadow;
}
/** Picture, rim and writing of a card within `box`. `grown` runs from 0, a
 * bare picture in a pin, to 1, the finished card. */
function drawFace(ctx, entry, cue, card, box, time, grown = 1) {
  let photo = box;
  if (card.photo) {
    const k = box.width / card.width,
      l = box.height / card.height,
      amount = smooth(grown);
    ctx.fillStyle = "#fdfbf5";
    ctx.fillRect(box.x, box.y, box.width, box.height);
    photo = {
      x: box.x + card.photo.x * k * amount,
      y: box.y + card.photo.y * l * amount,
      width: mix(box.width, card.photo.width * k, amount),
      height: mix(box.height, card.photo.height * l, amount),
    };
  }
  const still = card.photo ? { ...cue, motion: "none" } : cue,
    rect = pictureRect(still, time, entry, photo.width, photo.height, "cover");
  ctx.save();
  ctx.beginPath();
  ctx.rect(photo.x, photo.y, photo.width, photo.height);
  ctx.clip();
  ctx.drawImage(
    entry.canvas,
    photo.x + rect.x,
    photo.y + rect.y,
    rect.width,
    rect.height,
  );
  ctx.restore();
  if (!card.photo) return;
  // The print's edge, as faint as on paper.
  ctx.lineWidth = Math.max(1, card.width * 0.0015);
  ctx.strokeStyle = "rgba(30,36,32,.16)";
  ctx.strokeRect(photo.x, photo.y, photo.width, photo.height);
  const { title, detail } = cue.words;
  if (!title || grown < 0.75) return;
  const k = box.width / card.width,
    size = card.width * 0.054,
    text = detail ? `${title} · ${detail}` : title,
    room = card.photo.width * 0.96,
    baseline =
      card.photo.y +
      card.photo.height +
      (card.height - card.photo.y - card.photo.height) * 0.5 +
      size * 0.34;
  ctx.save();
  ctx.translate(box.x, box.y);
  ctx.scale(k, box.height / card.height);
  ctx.globalAlpha *= smooth((grown - 0.75) / 0.25);
  ctx.fillStyle = "#2c3a34";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  let fitted = size;
  do ctx.font = `italic 400 ${fitted}px Georgia,serif`;
  while (ctx.measureText(text).width > room && (fitted -= 1) > size * 0.6);
  ctx.fillText(text, card.width / 2, baseline, room);
  ctx.restore();
}
/** A finished card, moved, turned and scaled about its middle. */
function drawCard(ctx, store, entry, cue, time, width, height, move) {
  if (move.opacity <= 0.002) return null;
  const unit = Math.min(width, height),
    card = cardRect(cue, entry.width / entry.height, width, height),
    shadow = cardShadow(store, card.width, card.height, card.radius, unit),
    // Something printed does not zoom inside its frame; the print itself
    // comes a touch closer instead.
    nearer =
      card.photo && cue.motion !== "none"
        ? 1 + 0.018 * clamp((time - cue.start) / 6, 0, 1)
        : 1,
    paint = (target) => {
      target.save();
      target.translate(
        card.x + card.width / 2 + move.x,
        card.y + card.height / 2 + move.y,
      );
      target.rotate(card.rotation + move.turn);
      target.scale(move.scale * nearer, move.scale * nearer);
      target.translate(-card.width / 2, -card.height / 2);
      target.drawImage(
        shadow.canvas,
        -shadow.margin,
        unit * SHADOW.drop - shadow.margin,
        card.width + shadow.margin * 2,
        card.height + shadow.margin * 2,
      );
      target.beginPath();
      target.roundRect(0, 0, card.width, card.height, card.radius);
      target.clip();
      drawFace(
        target,
        entry,
        cue,
        card,
        { x: 0, y: 0, width: card.width, height: card.height },
        time,
      );
      target.restore();
    };
  if (move.opacity >= 0.998) paint(ctx);
  else {
    // Faded as one piece, so the shadow never shines through the picture.
    const { canvas, ctx: layer } = surface("card", width, height);
    layer.clearRect(0, 0, width, height);
    paint(layer);
    ctx.save();
    ctx.globalAlpha *= move.opacity;
    ctx.drawImage(canvas, 0, 0);
    ctx.restore();
  }
  return {
    x: card.x + move.x + (card.width * (1 - move.scale)) / 2,
    y: card.y + move.y + (card.height * (1 - move.scale)) / 2,
    width: card.width * move.scale,
    height: card.height * move.scale,
  };
}
/** A card on its way out of its marker, or back into it. */
function drawPinnedCard(ctx, entry, cue, time, width, height, change) {
  const unit = Math.min(width, height),
    card = cardRect(cue, entry.width / entry.height, width, height),
    shape = pinShape(
      change.progress,
      change.origin,
      card,
      unit,
      change.leaving,
    );
  paintPin(ctx, shape, unit, () =>
    drawFace(ctx, entry, cue, card, shape, time, shape.grown),
  );
  return { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
}
function drawBackdrop(ctx, map, amount, width, height) {
  drawBlurred(ctx, map, BACKDROP.blur * amount, {
    width,
    height,
    name: "map",
  });
  ctx.fillStyle = `rgba(9,20,17,${(BACKDROP.shade * amount).toFixed(4)})`;
  ctx.fillRect(0, 0, width, height);
}

/* ---------- one moment of a block ---------- */

/** Where on the frame the marker of a shot is; a shot without one belongs to
 * the car, and without a car to the middle. */
export function markerPoint(point, state, width, height) {
  const position = point ?? state.position;
  if (!position || !state.center) return { x: width / 2, y: height / 2 };
  const turn = 360 * Math.round((state.center.lng - position.lng) / 360),
    at = mercatorProject({ ...position, lng: position.lng + turn }),
    centre = mercatorProject(state.center),
    scale = 2 ** state.zoom,
    margin = Math.min(width, height) * 0.04;
  // A marker outside the frame still sends its picture from that side.
  return {
    x: clamp((at.x - centre.x) * scale + width / 2, -margin, width + margin),
    y: clamp((at.y - centre.y) * scale + height / 2, -margin, height + margin),
  };
}
/** What changes at `time`: `{ from, to, name, progress, leaving }`, in which
 * null stands for the map, or `{ to }` alone while a shot simply stays. */
export function changeAt(block, time) {
  let cue = block.cues[0];
  for (const next of block.cues) if (next.start <= time + 1e-9) cue = next;
  if (time < cue.shown - 1e-9)
    return {
      from: block.cues[cue.index - 1] ?? null,
      to: cue,
      name: cue.enter.name,
      progress: (time - cue.start) / (cue.shown - cue.start),
      leaving: false,
    };
  if (cue.last && time > cue.leave + 1e-9)
    return {
      from: cue,
      to: null,
      name: cue.exit.name,
      progress: (time - cue.leave) / (cue.end - cue.leave),
      leaving: true,
    };
  return { from: null, to: cue, name: null, progress: 1, leaving: false };
}
const isCard = (cue) => !!cue && cue.style !== "full";
/** Changes of a card that concern the whole frame, not the card alone. */
const FRAME_CHANGES = new Set(["blur", "circle", "wipe"]);

/** Draws the photos and videos of this moment; returns what is visible. */
function drawMedia(canvas, plan, state, store) {
  const block = blockAt(plan, state.filmTime);
  if (!block) return [];
  const ctx = canvas.getContext("2d"),
    { width, height } = canvas,
    time = state.filmTime,
    picture = (cue) => cue && pictureOf(store, cue, width, height),
    change = changeAt(block, time);
  // The preview may still be loading: what is missing is simply not there yet.
  if (change.to && !picture(change.to)) {
    if (!change.name || !picture(change.from)) return [];
    Object.assign(change, { to: change.from, from: null, name: null });
  } else if (change.from && !picture(change.from)) {
    if (change.leaving) return [];
    change.from = null;
  }
  const { from, to, name } = change,
    subject = to ?? from,
    origin = markerPoint(subject.point, state, width, height),
    options = { width, height, origin, leaving: change.leaving },
    shown = [],
    note = (cue, opacity, rect) =>
      rect &&
      shown.push({
        id: cue.id,
        style: cue.style,
        opacity: +clamp(opacity, 0, 1).toFixed(3),
        rect: Object.fromEntries(
          Object.entries(rect).map(([key, value]) => [key, Math.round(value)]),
        ),
      });
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const mapCopy = () => {
      const { canvas: copy, ctx: layer } = surface("map-copy", width, height);
      layer.globalCompositeOperation = "copy";
      layer.drawImage(canvas, 0, 0);
      layer.globalCompositeOperation = "source-over";
      return copy;
    },
    /** The frame as it looks while `cue` is simply shown. */
    scene = (cue, layerName, map) => {
      if (!cue) return map;
      const { canvas: layer, ctx: target } = surface(layerName, width, height);
      if (isCard(cue)) {
        drawBackdrop(target, map, 1, width, height);
        for (const card of pile(cue))
          drawCard(
            target,
            store,
            picture(card),
            card,
            time,
            width,
            height,
            STILL,
          );
      } else drawFull(target, picture(cue), cue, time, width, height);
      return layer;
    },
    /** A card and the instant photos lying under it. */
    pile = (cue) =>
      cue.style === "polaroid"
        ? visibleCues(block, time).filter(
            (card) =>
              card.index <= cue.index &&
              card.style === "polaroid" &&
              picture(card),
          )
        : [cue];

  if (!name) {
    if (isCard(to)) {
      drawBackdrop(ctx, mapCopy(), 1, width, height);
      for (const card of pile(to))
        note(
          card,
          1,
          drawCard(ctx, store, picture(card), card, time, width, height, STILL),
        );
    } else note(to, 1, drawFull(ctx, picture(to), to, time, width, height));
  } else if (
    // Cards move on their own above the dimmed map. Everything that involves a
    // full picture, or an edge crossing the frame, changes the whole frame.
    (isCard(from) || !from) &&
    (isCard(to) || !to) &&
    !(FRAME_CHANGES.has(name) && !(from && to?.style === "polaroid"))
  )
    drawCardChange();
  else {
    const map =
        paintsOver(name) && !isCard(from) && !isCard(to) && !from
          ? canvas
          : mapCopy(),
      before = scene(from, "scene-from", map),
      after = scene(to, "scene-to", map);
    transition(name)(ctx, before, after, change.progress, options);
    const full = { x: 0, y: 0, width, height };
    if (from) note(from, 1 - change.progress, full);
    if (to) note(to, change.progress, full);
  }
  ctx.restore();
  return shown;

  function drawCardChange() {
    const p = change.progress,
      amount = from && to ? 1 : change.leaving ? 1 - smooth(p) : smooth(p),
      draw = (cue, move, opacity = 1) =>
        note(
          cue,
          opacity * move.opacity,
          drawCard(ctx, store, picture(cue), cue, time, width, height, move),
        );
    drawBackdrop(ctx, mapCopy(), amount, width, height);
    if (from && to) {
      const stacks = from.style === "polaroid" && to.style === "polaroid";
      if (stacks) {
        // The pile stays; its oldest photo fades once three lie above it.
        const cards = pile(from);
        cards.forEach((card, i) =>
          draw(card, {
            ...STILL,
            opacity: i === 0 && cards.length > 3 ? 1 - smooth(p) : 1,
          }),
        );
        draw(to, landing(name, p, options));
        return;
      }
      for (const card of pile(from)) draw(card, giving(name, p, width));
      draw(to, cardMove(name, p, options));
      return;
    }
    const cue = to ?? from,
      cards = pile(cue);
    if (name === "pin")
      for (const card of cards)
        note(
          card,
          change.leaving ? 1 - p : p,
          drawPinnedCard(ctx, picture(card), card, time, width, height, {
            progress: change.leaving ? 1 - p : p,
            leaving: change.leaving,
            origin,
          }),
        );
    else
      for (const card of cards)
        draw(card, cardMove(name, change.leaving ? 1 - p : p, options));
  }
}
const STILL = Object.freeze({ x: 0, y: 0, scale: 1, turn: 0, opacity: 1 });
/** How a card makes room for the next one. It fades only once the next card
 * covers most of it, so the pair never turns pale halfway. */
function giving(name, p, width) {
  const out = cardMove(name === "slide" ? "push" : name, 1 - p, {
    width,
    height: 0,
    leaving: true,
  });
  if (name === "push") return out;
  if (name === "slide")
    return { ...out, x: out.x * 0.35, opacity: 1 - smooth(p / 0.8) };
  return {
    ...STILL,
    scale: name === "zoom" ? out.scale : 1,
    opacity: 1 - smooth((p - 0.3) / 0.7),
  };
}
/** An instant photo laid onto the pile. */
function landing(name, p, options) {
  if (name === "slide" || name === "push") return cardMove("slide", p, options);
  const e = smooth(p);
  return {
    ...STILL,
    scale: mix(1.14, 1, e),
    turn: (1 - e) * 0.05,
    y: -(1 - e) * options.height * 0.018,
    opacity: smooth(p / 0.35),
  };
}

/* ---------- words on pictures ---------- */

/** Place and date, or a caption of the user's own, above Instagram's own
 * controls. Titles never share a moment with them (see film-media.js). */
function drawWords(canvas, plan, state) {
  const block = blockAt(plan, state.filmTime);
  if (!block?.words.length) return;
  const ctx = canvas.getContext("2d"),
    { width, height } = canvas,
    unit = Math.min(width, height),
    area = safeArea(width, height),
    // The same faces as the film's titles, in every text style.
    { headline, detail } = textStyle(plan.project.settings);
  for (const run of block.words) {
    if (state.filmTime < run.start || state.filmTime > run.end) continue;
    const opacity = wordsOpacity(run, state.filmTime);
    if (opacity <= 0) continue;
    const card = run.style === "card",
      size = unit * 0.05,
      small = unit * 0.024,
      middle = card ? width / 2 : area.x,
      bottom = area.y + area.height - unit * 0.012,
      room = area.width,
      rows = wrap(ctx, headline, run.title, size, room);
    ctx.save();
    ctx.globalAlpha = opacity;
    if (!card) {
      // Just enough shade behind the words. It stays light, because it comes
      // and goes with them and must not change the picture's mood.
      const top = bottom - unit * 0.34,
        gradient = ctx.createLinearGradient(0, top, 0, height);
      for (let i = 0; i <= 8; i++)
        gradient.addColorStop(
          i / 8,
          `rgba(6,14,12,${(0.44 * smooth((i / 8) * 1.5)).toFixed(3)})`,
        );
      ctx.fillStyle = gradient;
      ctx.fillRect(0, top, width, height - top);
    }
    const align = card ? "center" : "left";
    ctx.fillStyle = "#fffdf6";
    ctx.shadowColor = "rgba(0,0,0,.6)";
    ctx.shadowBlur = unit * 0.022;
    let y = bottom;
    if (run.detail) {
      setFace(ctx, detail, small);
      ctx.textAlign = align;
      ctx.globalAlpha = opacity * 0.88;
      ctx.fillText(
        detail.caps ? run.detail.toLocaleUpperCase() : run.detail,
        middle,
        y,
        room,
      );
      ctx.globalAlpha = opacity;
      y -= small * 1.75;
    }
    setFace(ctx, headline, rows.size);
    ctx.textAlign = align;
    rows.lines.forEach((line, i) =>
      ctx.fillText(
        line,
        middle,
        y - (rows.lines.length - 1 - i) * rows.size * headline.leading,
        room,
      ),
    );
    ctx.restore();
  }
}
/** Up to two lines, a little smaller when they would not fit. */
function wrap(ctx, face, text, size, room) {
  let lines = [];
  for (const factor of [1, 0.88, 0.76]) {
    setFace(ctx, face, size * factor);
    lines = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(longer).width > room) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    lines.push(line);
    if (lines.length <= 2 || factor === 0.76)
      return { lines: lines.slice(0, 2), size: size * factor };
  }
}

/* ---------- the film's own beginning and end ---------- */

/** How far the film's opening or closing transition covers this frame. The
 * very first and the very last frame are covered completely. */
export function edgeAmount(plan, time) {
  const { filmStart, filmEnd, fps } = plan.project.settings,
    left = plan.film.duration - 1 / (fps || 30) - time;
  if (filmStart !== "none" && time < EDGE_SECONDS)
    return { kind: filmStart, amount: 1 - smooth(time / EDGE_SECONDS) };
  if (filmEnd !== "none" && left < EDGE_SECONDS)
    return { kind: filmEnd, amount: 1 - smooth(left / EDGE_SECONDS) };
  return null;
}
function drawEdge(canvas, plan, time) {
  const edge = edgeAmount(plan, time);
  if (!edge?.amount) return;
  const ctx = canvas.getContext("2d"),
    { width, height } = canvas;
  ctx.save();
  if (edge.kind === "blur") {
    const { canvas: copy, ctx: layer } = surface("map-copy", width, height);
    layer.globalCompositeOperation = "copy";
    layer.drawImage(canvas, 0, 0);
    layer.globalCompositeOperation = "source-over";
    drawBlurred(ctx, copy, edge.amount, { width, height, name: "edge" });
  } else {
    ctx.fillStyle = edge.kind === "white" ? "#fff" : "#000";
    ctx.globalAlpha = edge.amount;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

/* ---------- the layers ---------- */

/** Whether opaque layers hide the whole map, so it need not be rendered. With
 * a `canvas`, only if their pictures have arrived for it. */
export function layersCoverMap(plan, state, canvas = null) {
  const time = state.filmTime,
    block = plan.film?.blocks?.length ? blockAt(plan, time) : null;
  if (!block) return false;
  const change = changeAt(block, time),
    cues = change.name ? [change.from, change.to] : [change.to],
    store = canvas && stores.get(canvas);
  return cues.every(
    (cue) =>
      cue?.style === "full" &&
      (!canvas || !!pictureOf(store, cue, canvas.width, canvas.height)),
  );
}
export function drawFilmLayers(canvas, plan, state) {
  if (!plan.film || state.filmTime === undefined) return;
  const store = stores.get(canvas) ?? stores.get(plan),
    shown =
      plan.film.blocks?.length && store
        ? drawMedia(canvas, plan, state, store)
        : [];
  if (shown.length) drawWords(canvas, plan, state);
  canvas.dataset.filmMedia = JSON.stringify(shown);
  drawTitles(canvas, plan, state);
  drawEdge(canvas, plan, state.filmTime);
}
