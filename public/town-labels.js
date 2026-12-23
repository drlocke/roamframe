/** Town names of the clean road atlas, drawn by Roamframe above the route
 * instead of by the map beneath it. Each name takes one place beside its town
 * for the whole film, chosen before playback from every frame it appears in:
 * on the town, or beside a small dot where the red route would cross it.
 * Where that place is not clear of the route, the stop names, the car and the
 * film's text, the name fades out instead of moving. */
import { frameState, mercatorProject } from "./film-plan.js";
import {
  LABEL_SIDES,
  fadeRuns,
  labelBox,
  normalisePlaceName,
} from "./label-layout.js";
import { labelScale, placeLabelBoxes, placeLabelSize } from "./place-labels.js";
import { vehicleLength } from "./film-style.js";
import { routeObstacleIndex, countryRectsOverlap } from "./country-layout.js";
import { protectedAreas, visiblePaths } from "./country-context.js";
import { areasAt, titleAreas } from "./film-titles.js";

/** Town name size as a share of the short frame side: quieter than stops. */
export const TOWN_LABEL_SIZE = 0.0155;
/** Sampling shared with the country-name plan, so their frames line up. */
export const PLAN_RATE = 12;
export const PLAN_MAX = 600;
/** Placements in order of preference: on the town, then beside its dot. */
const PLACEMENTS = ["center", ...LABEL_SIDES];
const PLACEMENT_COST = {
  center: 0,
  right: 0.04,
  left: 0.06,
  above: 0.08,
  below: 0.08,
  "above-right": 0.1,
  "above-left": 0.1,
  "below-right": 0.1,
  "below-left": 0.1,
};
/** At most this many town names at once keep the map calm. */
const MAX_PER_FRAME = 28;

let request = null,
  loaded = null;
/** The atlas's populated places, loaded once from this installation. */
export function getAtlasPlaces(fetchImpl = fetch) {
  request ??= fetchImpl(
    new URL("data/atlas-places.geojson", import.meta.url).href,
  )
    .then((response) => {
      if (!response.ok) throw Error("The atlas town names are unavailable.");
      return response.json();
    })
    .then((collection) => {
      loaded = parseAtlasPlaces(collection);
      return loaded;
    })
    .catch((error) => {
      request = null;
      throw error;
    });
  return request;
}
/** The places once loaded, else null. */
export function loadedAtlasPlaces() {
  return loaded;
}
export function parseAtlasPlaces(collection) {
  return (collection?.features ?? [])
    .filter(
      (feature) =>
        feature?.geometry?.type === "Point" &&
        typeof feature.properties?.name === "string",
    )
    .map((feature) => ({
      name: feature.properties.name,
      lng: feature.geometry.coordinates[0],
      lat: feature.geometry.coordinates[1],
      minzoom: Number(feature.properties.minzoom) || 0,
      rank: Number(feature.properties.rank) || 10,
      population: Number(feature.properties.population) || 0,
    }));
}

/** The box of a town name in `placement` around `point`, in pixels. */
export function townBox(point, textWidth, unit, placement, scale = 1) {
  const size = unit * TOWN_LABEL_SIZE * scale;
  if (placement === "center") {
    const height = size * 1.25;
    return {
      x: point.x - textWidth / 2,
      y: point.y - height / 2,
      width: textWidth,
      height,
      baseline: point.y + size * 0.36,
      textX: point.x,
      align: "center",
    };
  }
  return labelBox(point, textWidth, unit, {
    side: placement,
    offset: unit * 0.009,
    fontSize: size,
  });
}
export function townFont(unit, scale = 1) {
  return `500 ${unit * TOWN_LABEL_SIZE * scale}px Arial,sans-serif`;
}

function screenPoint(place, state, width, height) {
  const center = mercatorProject(state.center),
    point = mercatorProject({
      lat: place.lat,
      lng: place.lng + 360 * Math.round((state.center.lng - place.lng) / 360),
    }),
    scale = 2 ** state.zoom;
  return {
    x: width / 2 + (point.x - center.x) * scale,
    y: height / 2 + (point.y - center.y) * scale,
  };
}

/** Plan every town name of the film at `width` × `height`:
 * { step, labels: [{ name, lng, lat, placement, opacity }], boxes } where
 * `boxes[i]` holds the names' boxes at sample i for other layers to avoid. */
export function planTownLabels(
  plan,
  places,
  { width, height, context, sides = null },
) {
  const unit = Math.min(width, height),
    count = Math.min(
      PLAN_MAX,
      Math.max(2, Math.ceil(plan.duration * PLAN_RATE)),
    ),
    step = plan.duration / (count - 1),
    scale = labelScale(plan.project.settings),
    result = {
      step,
      scale,
      width,
      height,
      labels: [],
      boxes: Array.from({ length: count }, () => []),
    };
  if (!plan.days.length || !places?.length) return result;
  const settings = plan.project.settings,
    margin = unit * 0.012,
    pad = unit * 0.004,
    measure = (text, font) => {
      context.font = font;
      return context.measureText(text).width;
    },
    placeFont = `500 ${placeLabelSize(plan, unit)}px Arial,sans-serif`,
    // Stops and overnight places carry their own names.
    named = [
      ...plan.days.flatMap((day) => day.storyStops),
      ...(plan.stays ?? []),
    ].map(({ stop }) => stop),
    taken = new Set(named.map((stop) => normalisePlaceName(stop.name))),
    texts = titleAreas(context, plan, width, height),
    frames = [];
  let deepest = -Infinity;
  for (let i = 0; i < count; i++) {
    const state = frameState(plan, i * step, width, height),
      zoom = state.vehicleZoom ?? state.zoom - Math.log2(unit / 1080);
    deepest = Math.max(deepest, zoom);
    if (state.phase === "outro" || state.phase === "empty") {
      frames.push(null);
      continue;
    }
    const car = state.position
        ? screenPoint(state.position, state, width, height)
        : null,
      radius = vehicleLength(state, width, height) * 0.65,
      cityBoxes = settings.showLabels
        ? placeLabelBoxes(plan, state, width, height, {
            sides,
            showStays: settings.showStays !== false,
            measure: (text) => measure(text, placeFont),
          }).map((label) => label.box)
        : [];
    frames.push({
      state,
      zoom,
      routeIndex: routeObstacleIndex(visiblePaths(plan, state, width, height), {
        width,
        height,
        padding: unit * 0.006 + 2,
        cellSize: Math.max(16, unit * 0.06),
      }),
      protectedRects: protectedAreas(
        plan,
        state,
        width,
        height,
        [...cityBoxes, ...areasAt(texts, i * step)],
        car && {
          x: car.x - radius,
          y: car.y - radius,
          width: radius * 2,
          height: radius * 2,
        },
      ),
      placed: [],
    });
  }
  const bounds = plan.bounds,
    pad360 = 2,
    font = townFont(unit, scale),
    candidates = places
      .filter(
        (place) =>
          place.minzoom <= deepest &&
          place.lat >= bounds.minLat - pad360 &&
          place.lat <= bounds.maxLat + pad360 &&
          !taken.has(normalisePlaceName(place.name)) &&
          // A stop's town is named by the stop, whatever its spelling.
          !named.some(
            (stop) =>
              Math.abs(stop.lat - place.lat) < 0.03 &&
              Math.abs(stop.lng - place.lng) < 0.04,
          ),
      )
      .sort((a, b) => a.rank - b.rank || b.population - a.population);
  for (const place of candidates) {
    const visible = [];
    for (let i = 0; i < count; i++) {
      const frame = frames[i];
      if (!frame || frame.zoom < place.minzoom) continue;
      if (frame.placed.length >= MAX_PER_FRAME) continue;
      const point = screenPoint(place, frame.state, width, height);
      if (
        point.x < margin ||
        point.y < margin ||
        point.x > width - margin ||
        point.y > height - margin
      )
        continue;
      visible.push({ i, point });
    }
    if (!visible.length) continue;
    const textWidth = measure(place.name, font);
    let best = null;
    for (const placement of PLACEMENTS) {
      const clear = new Uint8Array(count);
      let score = -PLACEMENT_COST[placement] * visible.length;
      // The upper bound cannot beat the best placement found so far.
      if (best && visible.length + score <= best.score) continue;
      for (const { i, point } of visible) {
        const frame = frames[i],
          box = townBox(point, textWidth, unit, placement, scale),
          area = {
            x: box.x - pad,
            y: box.y - pad,
            width: box.width + pad * 2,
            height: box.height + pad * 2,
          };
        if (
          box.x < margin ||
          box.y < margin ||
          box.x + box.width > width - margin ||
          box.y + box.height > height - margin ||
          !frame.routeIndex.rectIsClear(area) ||
          frame.protectedRects.some((r) => countryRectsOverlap(area, r)) ||
          frame.placed.some((r) => countryRectsOverlap(area, r))
        )
          continue;
        clear[i] = 1;
        score++;
      }
      if (!best || score > best.score) best = { placement, clear, score };
    }
    if (!best || best.score <= 0) continue;
    const opacity = fadeRuns(best.clear, step);
    if (!opacity.some((value) => value > 0)) continue;
    for (const { i, point } of visible) {
      if (!(opacity[i] > 0)) continue;
      const box = townBox(point, textWidth, unit, best.placement, scale);
      frames[i].placed.push(box);
      result.boxes[i].push(box);
    }
    result.labels.push({
      name: place.name,
      lng: place.lng,
      lat: place.lat,
      placement: best.placement,
      opacity,
    });
  }
  return result;
}

/** Draw the planned town names of `state` on `c`, above the route. Returns
 * what was drawn, in pixels, for inspection. */
export function drawTownLabels(c, townPlan, state, width, height) {
  const unit = Math.min(width, height),
    index = Math.max(0, state.time / townPlan.step),
    drawn = [];
  c.save();
  c.font = townFont(unit, townPlan.scale);
  c.lineJoin = "round";
  for (const label of townPlan.labels) {
    const before = Math.min(Math.floor(index), label.opacity.length - 1),
      after = Math.min(before + 1, label.opacity.length - 1),
      strength = Math.min(label.opacity[before], label.opacity[after]);
    if (strength <= 0.01) continue;
    const point = screenPoint(label, state, width, height),
      box = townBox(
        point,
        c.measureText(label.name).width,
        unit,
        label.placement,
        townPlan.scale,
      );
    if (label.placement !== "center") {
      c.globalAlpha = 0.85 * strength;
      c.beginPath();
      c.arc(point.x, point.y, unit * 0.0032, 0, Math.PI * 2);
      c.fillStyle = "#6f7f71";
      c.fill();
      c.lineWidth = unit * 0.0012;
      c.strokeStyle = "#f5f6ee";
      c.stroke();
    }
    c.globalAlpha = 0.92 * strength;
    c.textAlign = box.align;
    c.textBaseline = "alphabetic";
    c.lineWidth = unit * 0.0032;
    c.strokeStyle = "rgba(245,246,238,.95)";
    c.fillStyle = "#5c6d5e";
    c.strokeText(label.name, box.textX, box.baseline);
    c.fillText(label.name, box.textX, box.baseline);
    drawn.push({
      name: label.name,
      placement: label.placement,
      x: point.x,
      y: point.y,
      box: { x: box.x, y: box.y, width: box.width, height: box.height },
      opacity: strength,
    });
  }
  c.restore();
  return drawn;
}
