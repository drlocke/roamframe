/** Low-priority, local country context for satellite maps. It never changes
 * the journey geometry and never moves a city marker or its name. */
import { frameState, mercatorProject, mercatorUnproject } from "./film-plan.js";
import {
  placeLabelBoxes,
  planPlaceLabels,
  labelScale,
  placeLabelSize,
} from "./place-labels.js";
import { vehicleLength } from "./film-style.js";
import { countryName, countryRings, pointInCountry } from "./country-data.js";
import { routeObstacleIndex, countryRectsOverlap } from "./country-layout.js";
import { clipRoute, routeViewport } from "./route-clip.js";
import { endingLayout } from "./trip-stats.js";
import { storyInsets } from "./film-style.js";
import { fadeRuns } from "./label-layout.js";
import { areasAt, titleAreas } from "./film-titles.js";
const geometry = new WeakMap(),
  routeGeometry = new WeakMap(),
  positionsCache = new WeakMap(),
  routeCountryCache = new WeakMap();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function ringsOf(country) {
  let result = geometry.get(country);
  if (!result) {
    result = countryRings(country, country.label.lng).map((ring) => {
      const points = ring.map(([lng, lat]) => mercatorProject({ lng, lat }));
      const bounds = points.reduce(
        (b, p) => ({
          minX: Math.min(b.minX, p.x),
          maxX: Math.max(b.maxX, p.x),
          minY: Math.min(b.minY, p.y),
          maxY: Math.max(b.maxY, p.y),
        }),
        { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
      );
      return { points, bounds };
    });
    geometry.set(country, result);
  }
  return result;
}
function routePoints(day) {
  let points = routeGeometry.get(day.coordinates);
  if (!points) {
    points = day.coordinates.map(([lng, lat]) => mercatorProject({ lng, lat }));
    routeGeometry.set(day.coordinates, points);
  }
  return points;
}
function screenPoint(point, state, width, height) {
  const center = mercatorProject(state.center),
    scale = 2 ** state.zoom;
  return {
    x: width / 2 + (point.x - center.x) * scale,
    y: height / 2 + (point.y - center.y) * scale,
  };
}
function unproject(point, state, width, height) {
  const center = mercatorProject(state.center),
    scale = 2 ** state.zoom;
  return mercatorUnproject({
    x: center.x + (point.x - width / 2) / scale,
    y: center.y + (point.y - height / 2) / scale,
  });
}
/** Simplify only a conservative exclusion mask, never the displayed GPS trace.
 * Omitted vertices are within three pixels; collision padding includes them. */
export function visiblePaths(plan, state, width, height) {
  const bounds = routeViewport(state, width, height, 32),
    paths = [];
  for (const day of plan.days)
    for (const path of clipRoute(routePoints(day), bounds)) {
      const line = [];
      for (let i = 0; i < path.points.length; i++) {
        const point = screenPoint(path.points[i], state, width, height),
          last = line.at(-1);
        if (
          !last ||
          i === path.points.length - 1 ||
          Math.hypot(point.x - last.x, point.y - last.y) >= 3
        )
          line.push(point);
      }
      if (line.length > 1) paths.push(line);
    }
  return paths;
}
export function countryContextOpacity(state, width, height) {
  const zoom =
    state.vehicleZoom ?? state.zoom - Math.log2(Math.min(width, height) / 1080);
  return clamp((zoom - 2.6) / 1.1, 0, 1) * clamp((8.6 - zoom) / 1.3, 0, 1);
}
function geographicCandidates(country) {
  if (positionsCache.has(country)) return positionsCache.get(country);
  const b = country.bounds,
    dx = Math.min(15, (b.maxLng - b.minLng) * 0.24),
    dy = Math.min(9, (b.maxLat - b.minLat) * 0.24);
  const preferred = [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
    [-0.5, -1],
    [0.5, -1],
    [-0.5, 1],
    [0.5, 1],
    [0, -1.5],
    [0, 1.5],
  ];
  // Stable geographic alternatives allow a country to name a clear part of
  // its territory instead of forcing its label across the journey corridor.
  const grid = [];
  for (const y of [-1.4, -1.1, -0.8, -0.5, -0.2, 0.1, 0.4, 0.7, 1, 1.3])
    for (const x of [-1.3, -1, -0.7, -0.4, -0.1, 0.2, 0.5, 0.8, 1.1, 1.4])
      grid.push([x, y]);
  const positions = [...preferred, ...grid]
    .map(([x, y]) => ({
      lng: country.label.lng + x * dx,
      lat: country.label.lat + y * dy,
    }))
    .filter((p) => pointInCountry(p, country));
  positionsCache.set(country, positions);
  return positions;
}
function routeCountries(plan, countries) {
  let ids = routeCountryCache.get(plan);
  if (ids) return ids;
  ids = new Set();
  for (const day of plan.days)
    for (
      let i = 0;
      i < day.coordinates.length;
      i += Math.max(1, Math.ceil(day.coordinates.length / 64))
    ) {
      const [lng, lat] = day.coordinates[i];
      for (const country of countries) {
        if (ids.has(country.id)) continue;
        const b = country.bounds,
          x = lng + 360 * Math.round(((b.minLng + b.maxLng) / 2 - lng) / 360);
        if (x < b.minLng || x > b.maxLng || lat < b.minLat || lat > b.maxLat)
          continue;
        if (pointInCountry({ lng: x, lat }, country)) ids.add(country.id);
      }
    }
  routeCountryCache.set(plan, ids);
  return ids;
}
/** Areas country lettering must leave free: city names (padded), every stop
 * marker, the car, chapter text and, at the ending, the recap typography. */
export function protectedAreas(plan, state, width, height, cityBoxes, carRect) {
  const u = Math.min(width, height),
    rects = cityBoxes.filter(Boolean).map((b) => ({
      x: b.x - u * 0.006,
      y: b.y - u * 0.006,
      width: b.width + u * 0.012,
      height: b.height + u * 0.012,
    }));
  for (const day of plan.days)
    for (const { stop } of day.storyStops) {
      const point = screenPoint(
        mercatorProject({
          ...stop,
          lng: stop.lng + 360 * Math.round((state.center.lng - stop.lng) / 360),
        }),
        state,
        width,
        height,
      );
      rects.push({
        x: point.x - u * 0.014,
        y: point.y - u * 0.014,
        width: u * 0.028,
        height: u * 0.028,
      });
    }
  if (carRect) rects.push(carRect);
  if (
    plan.project.settings.showCaptions &&
    state.day &&
    state.phase !== "outro"
  ) {
    const inset = storyInsets(width, height);
    rects.push({
      x: inset.x,
      y: inset.top,
      width: width - inset.x * 2,
      height: u * 0.15,
    });
    if (state.day.caption)
      rects.push({
        x: inset.x,
        y: inset.caption,
        width: width - inset.x * 2,
        height: u * 0.12,
      });
  }
  if (plan.project.settings.showOdometer && state.day) {
    const inset = storyInsets(width, height);
    rects.push({
      x: width * 0.2,
      y: inset.caption + u * 0.11,
      width: width * 0.6,
      height: u * 0.07,
    });
  }
  if (state.phase === "outro" && plan.showStats) {
    const layout = endingLayout(width, height);
    rects.push(
      { x: 0, y: 0, width, height: layout.map.top },
      {
        x: 0,
        y: layout.map.bottom,
        width,
        height: height - layout.map.bottom,
      },
    );
  }
  return rects;
}

/** Country lettering for a frame whose short side is `u` pixels. Spaced
 * capitals in a muted colour (the default) set country names apart from the
 * place names; "plain" keeps them in the place names' type. */
function letterSizes(u, style = "caps", scale = 1) {
  const caps = style !== "plain",
    font = u * (caps ? 0.0165 : 0.02) * scale,
    flagWidth = u * 0.027 * scale;
  return {
    caps,
    font,
    fontSpec: `${caps ? 600 : 500} ${font}px Arial,sans-serif`,
    spacing: caps ? font * 0.16 : 0,
    flagWidth,
    flagHeight: flagWidth * 0.75,
    gap: u * 0.008,
    inner: u * 0.004,
  };
}
/** The text a country name is drawn with. */
function countryText(name, language, sizes) {
  return sizes.caps ? name.toLocaleUpperCase(language) : name;
}
/** Set a canvas context to the country lettering. */
function useLettering(context, sizes) {
  context.font = sizes.fontSpec;
  if ("letterSpacing" in context) context.letterSpacing = `${sizes.spacing}px`;
}
function endLettering(context) {
  if ("letterSpacing" in context) context.letterSpacing = "0px";
}

/** Frames sampled per second when planning country names, at most in all,
 * the fade (seconds) and the shortest appearance worth showing. */
const PLAN_RATE = 12;
const PLAN_MAX = 600;
const LABEL_FADE = 0.3;
const SHORTEST_SHOW = 0.6;
const CANDIDATE_LIMIT = 128;

/** One fixed place for every country name the film shows, chosen before
 * playback from every sampled frame: the geographic anchor at which the name
 * stays clear of the whole route, city names, markers, the car and the frame
 * edge for longest, after names of higher priority. A name never moves on
 * the map; where its place is not clear it fades out and back in. Returns
 * { step, labels: [{ id, name, flag, anchor, width, height, opacity }] } in
 * the reference frame `width` × `height`; `opacity` holds one value per
 * sample. */
export function planCountryLabels(
  plan,
  assets,
  {
    width,
    height,
    context,
    language = "en",
    flags = true,
    sides = null,
    style = "caps",
    towns = null,
  },
) {
  const u = Math.min(width, height),
    sizes = letterSizes(u, style, labelScale(plan.project.settings)),
    count = Math.min(
      PLAN_MAX,
      Math.max(2, Math.ceil(plan.duration * PLAN_RATE)),
    ),
    step = plan.duration / (count - 1),
    settings = plan.project.settings,
    placeFont = `500 ${placeLabelSize(plan, u)}px Arial,sans-serif`,
    measure = (text, font) => {
      context.font = font;
      return context.measureText(text).width;
    },
    texts = titleAreas(context, plan, width, height),
    frames = [];
  for (let i = 0; i < count; i++) {
    const state = frameState(plan, i * step, width, height),
      paths = visiblePaths(plan, state, width, height),
      car = state.position
        ? screenPoint(mercatorProject(state.position), state, width, height)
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
      weight: countryContextOpacity(state, width, height),
      viewport: routeViewport(state, width, height, u * 0.05),
      routeIndex: routeObstacleIndex(paths, {
        width,
        height,
        padding: u * 0.014 + 3,
        cellSize: Math.max(16, u * 0.06),
      }),
      protectedRects: protectedAreas(
        plan,
        state,
        width,
        height,
        // Town names planned for the same frames are avoided as well.
        [
          ...cityBoxes,
          ...(towns?.width === width && towns.height === height
            ? (towns.boxes[i] ?? [])
            : []),
          ...areasAt(texts, i * step),
        ],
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
  const relevant = routeCountries(plan, assets.countries),
    margin = u * 0.02,
    gap = u * 0.008,
    countries = assets.countries
      .filter((country) =>
        frames.some(
          ({ state, viewport }) =>
            state.zoom - Math.log2(u / 1080) >= country.minZoom &&
            ringsOf(country).some((ring) => {
              const shift =
                512 * Math.round((state.center.lng - country.label.lng) / 360);
              return !(
                ring.bounds.maxX + shift < viewport.minX ||
                ring.bounds.minX + shift > viewport.maxX ||
                ring.bounds.maxY < viewport.minY ||
                ring.bounds.minY > viewport.maxY
              );
            }),
        ),
      )
      .map((country) => ({
        country,
        priority:
          100 -
          (country.labelRank || 10) +
          (relevant.has(country.id) ? 1000 : 0),
      }))
      .sort((a, b) => b.priority - a.priority),
    labels = [];
  for (const { country } of countries) {
    const name = countryName(country, language),
      text = countryText(name, language, sizes);
    // Try the name with its flag and without; a long name with a flag may
    // find no fixed place in a small or crossed country.
    const search = (withFlag) => {
      const hasFlag = withFlag,
        textWidth = (() => {
          useLettering(context, sizes);
          const width = context.measureText(text).width;
          endLettering(context);
          return width;
        })(),
        boxWidth =
          textWidth +
          (hasFlag ? sizes.flagWidth + sizes.gap : 0) +
          sizes.inner * 2,
        boxHeight =
          Math.max(sizes.font * 1.3, sizes.flagHeight) + sizes.inner * 2,
        // Points that must lie inside the country, relative to the box centre.
        probes = [
          { x: 0, y: 0 },
          {
            x:
              -boxWidth / 2 +
              sizes.inner +
              (hasFlag ? sizes.flagWidth / 2 : boxWidth / 2),
            y: 0,
          },
          {
            x:
              -boxWidth / 2 +
              sizes.inner +
              (hasFlag ? sizes.flagWidth + sizes.gap : 0) +
              textWidth / 2,
            y: 0,
          },
        ],
        inside = new Map(),
        eligible = frames.map(
          ({ state }) => state.zoom - Math.log2(u / 1080) >= country.minZoom,
        ),
        total = frames.reduce(
          (sum, frame, i) => sum + (eligible[i] ? frame.weight : 0),
          0,
        );
      let best = null;
      for (const [index, anchor] of geographicCandidates(country)
        .slice(0, CANDIDATE_LIMIT)
        .entries()) {
        const world = mercatorProject(anchor),
          clear = new Uint8Array(count);
        let score = 0,
          remaining = total;
        for (let i = 0; i < count; i++) {
          const frame = frames[i];
          if (!eligible[i]) continue;
          remaining -= frame.weight;
          const state = frame.state,
            shift = 512 * Math.round((state.center.lng - anchor.lng) / 360),
            center = screenPoint(
              { x: world.x + shift, y: world.y },
              state,
              width,
              height,
            ),
            rect = {
              x: center.x - boxWidth / 2,
              y: center.y - boxHeight / 2,
              width: boxWidth,
              height: boxHeight,
            };
          if (
            rect.x < margin ||
            rect.y < margin ||
            rect.x + rect.width > width - margin ||
            rect.y + rect.height > height - margin ||
            frame.protectedRects.some((box) =>
              countryRectsOverlap(rect, box, gap),
            ) ||
            frame.placed.some((box) => countryRectsOverlap(rect, box, gap)) ||
            !frame.routeIndex.rectIsClear(rect)
          ) {
            if (best && score + remaining <= best.score) break;
            continue;
          }
          // Whether the lettering lies inside the country depends only on the
          // zoom; reuse the answer for nearby zooms.
          // The bucket's lowest zoom spans the most ground, so a name that
          // lies inside the country there does so at every zoom of the bucket.
          const bucket = Math.floor(state.zoom * 10),
            key = `${index}:${bucket}`;
          if (!inside.has(key)) {
            const scale = 2 ** (bucket / 10);
            inside.set(
              key,
              probes.every((probe) =>
                pointInCountry(
                  mercatorUnproject({
                    x: world.x + probe.x / scale,
                    y: world.y + probe.y / scale,
                  }),
                  country,
                ),
              ),
            );
          }
          if (!inside.get(key)) {
            if (best && score + remaining <= best.score) break;
            continue;
          }
          clear[i] = 1;
          score += frame.weight;
        }
        // Each separate appearance costs a little: fewer, longer showings.
        let runs = 0;
        for (let i = 0; i < count; i++) if (clear[i] && !clear[i - 1]) runs++;
        score -= (runs * 0.25) / step;
        if (!best || score > best.score) best = { index, anchor, clear, score };
      }
      return { best, boxWidth, boxHeight, hasFlag };
    };
    const flagged =
        flags && country.flag && assets.flagRects[country.flag]
          ? search(true)
          : null,
      plain = search(false),
      { best, boxWidth, boxHeight, hasFlag } =
        flagged?.best &&
        (!plain.best || flagged.best.score >= plain.best.score * 0.8)
          ? flagged
          : plain;
    if (!best || best.score <= 0) continue;
    // Drop appearances too brief to read, then fade in and out within the
    // clear stretch so the name never covers anything at full strength.
    const clear = best.clear,
      opacity = fadeRuns(clear, step, {
        fade: LABEL_FADE,
        shortest: SHORTEST_SHOW,
      });
    if (!opacity.some((value) => value > 0)) continue;
    for (let i = 0; i < count; i++)
      if (clear[i]) {
        const state = frames[i].state,
          shift = 512 * Math.round((state.center.lng - best.anchor.lng) / 360),
          world = mercatorProject(best.anchor),
          center = screenPoint(
            { x: world.x + shift, y: world.y },
            state,
            width,
            height,
          );
        frames[i].placed.push({
          x: center.x - boxWidth / 2,
          y: center.y - boxHeight / 2,
          width: boxWidth,
          height: boxHeight,
        });
      }
    labels.push({
      id: country.id,
      name,
      text,
      flag: hasFlag ? country.flag : null,
      anchor: best.anchor,
      opacity,
    });
  }
  return { step, labels };
}

/** Canvas and placement state belong to a view/export, not persistent storage. */
export class CountryContext {
  constructor() {
    this.canvas = null;
    this.plans = new WeakMap();
  }
  /** Tint every country in view with its own flag, faint and clipped to the
   * country's outline, so the extent of each country reads at a glance. The
   * flag covers the bounds of the country's largest landmass. */
  static drawFlagFill(
    target,
    assets,
    state,
    width,
    height,
    { light = true } = {},
  ) {
    const opacity = countryContextOpacity(state, width, height);
    if (!opacity || !assets?.flagAtlas) return;
    const c = target.getContext("2d"),
      bounds = routeViewport(state, width, height),
      center = mercatorProject(state.center),
      scale = 2 ** state.zoom;
    c.save();
    // Country outlines are generalised and bridge bays and straits; the
    // detailed land outline keeps the tint off the water.
    if (assets.land) {
      const shifts = [-512, 0, 512].filter(
          (shift) => bounds.maxX - shift >= 0 && bounds.minX - shift <= 512,
        ),
        tolerance = 0.75 / scale;
      c.beginPath();
      for (const shift of shifts)
        for (const ring of assets.land) {
          const b = ring.bounds;
          if (
            b.maxX + shift < bounds.minX ||
            b.minX + shift > bounds.maxX ||
            b.maxY < bounds.minY ||
            b.minY > bounds.maxY
          )
            continue;
          let lastX = Infinity,
            lastY = Infinity;
          for (let i = 0; i < ring.x.length; i++) {
            const x = ring.x[i] + shift,
              y = ring.y[i];
            // Skip vertices closer than a pixel to the previous one.
            if (
              i &&
              i < ring.x.length - 1 &&
              Math.abs(x - lastX) < tolerance &&
              Math.abs(y - lastY) < tolerance
            )
              continue;
            const sx = width / 2 + (x - center.x) * scale,
              sy = height / 2 + (y - center.y) * scale;
            if (i) c.lineTo(sx, sy);
            else c.moveTo(sx, sy);
            lastX = x;
            lastY = y;
          }
          c.closePath();
        }
      c.clip("evenodd");
    }
    c.imageSmoothingEnabled = true;
    c.globalAlpha = (light ? 0.2 : 0.3) * opacity;
    for (const country of assets.countries) {
      const source = country.flag && assets.flagRects[country.flag];
      if (!source) continue;
      const shift =
          512 * Math.round((state.center.lng - country.label.lng) / 360),
        rings = ringsOf(country);
      if (
        !rings.some(
          ({ bounds: b }) =>
            !(
              b.maxX + shift < bounds.minX ||
              b.minX + shift > bounds.maxX ||
              b.maxY < bounds.minY ||
              b.minY > bounds.maxY
            ),
        )
      )
        continue;
      const toScreen = (p) => ({
        x: width / 2 + (p.x + shift - center.x) * scale,
        y: height / 2 + (p.y - center.y) * scale,
      });
      c.save();
      c.beginPath();
      for (const ring of rings)
        ring.points.forEach((p, i) => {
          const q = toScreen(p);
          if (i) c.lineTo(q.x, q.y);
          else c.moveTo(q.x, q.y);
        });
      c.clip("evenodd");
      const main = rings.reduce((a, b) =>
          (b.bounds.maxX - b.bounds.minX) * (b.bounds.maxY - b.bounds.minY) >
          (a.bounds.maxX - a.bounds.minX) * (a.bounds.maxY - a.bounds.minY)
            ? b
            : a,
        ),
        topLeft = toScreen({ x: main.bounds.minX, y: main.bounds.minY }),
        bottomRight = toScreen({ x: main.bounds.maxX, y: main.bounds.maxY }),
        boxWidth = bottomRight.x - topLeft.x,
        boxHeight = bottomRight.y - topLeft.y,
        // Stretch the flag towards the country's shape, by at most half or
        // double its own proportions, so the bands of a tricolour each cover
        // their share of the land instead of the outer ones being cut off.
        flagAspect = source[2] / source[3],
        aspect = Math.min(
          flagAspect * 2,
          Math.max(flagAspect / 2, boxWidth / boxHeight),
        ),
        drawWidth = Math.max(boxWidth, boxHeight * aspect),
        drawHeight = drawWidth / aspect;
      c.drawImage(
        assets.flagAtlas,
        ...source,
        topLeft.x + (boxWidth - drawWidth) / 2,
        topLeft.y + (boxHeight - drawHeight) / 2,
        drawWidth,
        drawHeight,
      );
      c.restore();
    }
    c.restore();
  }
  /** The film's country-name plan, made once per plan and frame shape at the
   * plan's own motion size; frames of other sizes scale it. */
  labelPlan(
    plan,
    assets,
    width,
    height,
    { language, flags, sides, style, towns = null },
  ) {
    const key = `${(width / height).toFixed(3)}|${language}|${flags}|${style}`,
      cached = this.plans.get(plan),
      settings = plan.project.settings,
      measureContext = this.canvas.getContext("2d"),
      motionWidth = plan.motion?.width ?? width,
      motionHeight = plan.motion?.height ?? height;
    // Without the film's planned city-name sides, plan them the same way.
    let ownSides = cached?.ownSides ?? null;
    if (sides === undefined) {
      if (settings.showLabels && settings.clearLabels !== false) {
        ownSides ??= planPlaceLabels(plan, {
          width: motionWidth,
          height: motionHeight,
          showStays: settings.showStays !== false,
          measure: (text) => {
            measureContext.font = `500 ${placeLabelSize(
              plan,
              Math.min(motionWidth, motionHeight),
            )}px Arial,sans-serif`;
            return measureContext.measureText(text).width;
          },
        });
        sides = ownSides;
      } else sides = null;
    }
    if (cached?.key === key && cached.sides === sides && cached.towns === towns)
      return cached.value;
    const reference =
        plan.motion &&
        Math.abs(plan.motion.width / plan.motion.height - width / height) < 0.01
          ? { width: plan.motion.width, height: plan.motion.height }
          : { width, height },
      value = planCountryLabels(plan, assets, {
        ...reference,
        context: this.canvas.getContext("2d"),
        language,
        flags,
        sides,
        style,
        towns,
      });
    this.plans.set(plan, { key, sides, ownSides, towns, value });
    return value;
  }
  /** GWELD is a land-focused mosaic. At regional zoom, give ocean gaps a
   * consistent map-water colour using the same generalized public land mask.
   * Fade the mask away before close-up imagery, retaining its finer coast. */
  drawWater(target, assets, state, width, height) {
    const opacity = countryContextOpacity(state, width, height);
    if (!opacity || !assets) return;
    const c = target.getContext("2d"),
      bounds = routeViewport(state, width, height),
      center = mercatorProject(state.center),
      scale = 2 ** state.zoom;
    c.save();
    c.globalAlpha = opacity;
    c.beginPath();
    c.rect(0, 0, width, height);
    for (const country of assets.countries) {
      const shift =
        512 * Math.round((state.center.lng - country.label.lng) / 360);
      for (const ring of ringsOf(country)) {
        const b = ring.bounds;
        if (
          b.maxX + shift < bounds.minX ||
          b.minX + shift > bounds.maxX ||
          b.maxY < bounds.minY ||
          b.minY > bounds.maxY
        )
          continue;
        ring.points.forEach((p, i) => {
          const x = width / 2 + (p.x + shift - center.x) * scale,
            y = height / 2 + (p.y - center.y) * scale;
          if (i) c.lineTo(x, y);
          else c.moveTo(x, y);
        });
        c.closePath();
      }
    }
    c.fillStyle = "#102a3c";
    c.fill("evenodd");
    c.restore();
  }
  /** `borders: false` leaves boundaries to a basemap that draws its own;
   * `light` sets dark lettering with a white halo for a pale road map;
   * `language` picks the country names' language (en, de or pt-BR). */
  draw(
    target,
    assets,
    plan,
    state,
    width,
    height,
    cityLabels,
    carRect,
    {
      borders = true,
      light = false,
      language = "en",
      flags = true,
      sides,
      style = "caps",
      towns = null,
    } = {},
  ) {
    const opacity = countryContextOpacity(state, width, height),
      u = Math.min(width, height);
    if (!opacity || !assets) return { labels: [], opacity: 0 };
    if (!this.canvas) this.canvas = document.createElement("canvas");
    const canvas = this.canvas;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const c = canvas.getContext("2d"),
      bounds = routeViewport(state, width, height, u * 0.02),
      center = mercatorProject(state.center),
      scale = 2 ** state.zoom;
    c.clearRect(0, 0, width, height);
    const paths = visiblePaths(plan, state, width, height),
      pad = u * 0.014 + 3,
      protectedRects = protectedAreas(
        plan,
        state,
        width,
        height,
        cityLabels.map((l) => l.box),
        carRect,
      );
    // Borders occupy their own transparent layer. Cut out the full recorded
    // route and city/caption areas before any country lettering is painted.
    c.beginPath();
    for (const country of assets.countries) {
      const shift =
          512 * Math.round((state.center.lng - country.label.lng) / 360),
        localBounds = {
          ...bounds,
          minX: bounds.minX - shift,
          maxX: bounds.maxX - shift,
        };
      for (const ring of ringsOf(country)) {
        const b = ring.bounds;
        if (
          b.maxX < localBounds.minX ||
          b.minX > localBounds.maxX ||
          b.maxY < bounds.minY ||
          b.minY > bounds.maxY
        )
          continue;
        for (const path of clipRoute(ring.points, localBounds))
          path.points.forEach((p, i) => {
            const x = width / 2 + (p.x + shift - center.x) * scale,
              y = height / 2 + (p.y - center.y) * scale;
            if (i) c.lineTo(x, y);
            else c.moveTo(x, y);
          });
      }
    }
    if (borders) {
      c.strokeStyle = "rgba(243,248,233,.4)";
      c.lineWidth = Math.max(0.7, u * 0.00125);
      c.lineJoin = "round";
      c.stroke();
    }
    c.globalCompositeOperation = "destination-out";
    c.strokeStyle = "#000";
    c.lineWidth = pad * 2;
    c.lineCap = "round";
    for (const path of paths) {
      c.beginPath();
      path.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.stroke();
    }
    for (const r of protectedRects) c.fillRect(r.x, r.y, r.width, r.height);
    c.globalCompositeOperation = "source-over";
    const sizes = letterSizes(u, style, labelScale(plan.project.settings)),
      { font, flagWidth, flagHeight, gap, inner } = sizes,
      labelPlan = this.labelPlan(plan, assets, width, height, {
        language,
        style,
        flags,
        towns,
        sides,
      }),
      index = clamp(state.time / labelPlan.step, 0, Infinity),
      labels = [];
    for (const item of labelPlan.labels) {
      const before = Math.min(Math.floor(index), item.opacity.length - 1),
        after = Math.min(before + 1, item.opacity.length - 1),
        // Between two samples a name is never stronger than at either, so it
        // has faded out before a sample that finds its place covered.
        strength = Math.min(item.opacity[before], item.opacity[after]);
      if (strength <= 0.01) continue;
      useLettering(c, sizes);
      const textWidth = c.measureText(item.text).width,
        boxWidth = textWidth + (item.flag ? flagWidth + gap : 0) + inner * 2,
        boxHeight = Math.max(font * 1.3, flagHeight) + inner * 2,
        world = mercatorProject(item.anchor),
        shift = 512 * Math.round((state.center.lng - item.anchor.lng) / 360),
        middle = screenPoint(
          { x: world.x + shift, y: world.y },
          state,
          width,
          height,
        ),
        r = {
          x: middle.x - boxWidth / 2,
          y: middle.y - boxHeight / 2,
          width: boxWidth,
          height: boxHeight,
        },
        cy = middle.y;
      let x = r.x + inner;
      if (item.flag) {
        const rect = assets.flagRects[item.flag];
        c.globalAlpha = (light ? 0.8 : 0.6) * strength;
        c.drawImage(
          assets.flagAtlas,
          ...rect,
          x,
          cy - flagHeight / 2,
          flagWidth,
          flagHeight,
        );
        x += flagWidth + gap;
      }
      // Over flag colours the halo is fuller so the name stays legible.
      const tinted = !flags;
      c.globalAlpha =
        (light ? (sizes.caps ? 0.88 : 0.78) : tinted ? 0.8 : 0.62) * strength;
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.lineWidth = u * (light ? (tinted ? 0.005 : 0.004) : 0.0032);
      c.strokeStyle = light
        ? "rgba(255,255,250,.94)"
        : tinted
          ? "rgba(12,27,28,.7)"
          : "rgba(12,27,28,.5)";
      c.fillStyle = sizes.caps
        ? light
          ? "#6b5568"
          : "#f4e9f1"
        : light
          ? "#4a5f56"
          : "#f3f5e9";
      c.lineJoin = "round";
      c.strokeText(item.text, x, cy);
      c.fillText(item.text, x, cy);
      endLettering(c);
      labels.push({
        id: item.id,
        name: item.name,
        text: item.text,
        flag: item.flag,
        rect: r,
        anchor: item.anchor,
        opacity: strength,
      });
    }
    c.globalAlpha = 1;
    const t = target.getContext("2d");
    t.save();
    t.globalAlpha = opacity;
    t.drawImage(canvas, 0, 0);
    t.restore();
    return {
      labels,
      opacity,
      routePadding: pad,
      borderRouteCutout: true,
      protectedRects,
    };
  }
  destroy() {
    if (this.canvas) {
      this.canvas.width = 1;
      this.canvas.height = 1;
    }
    this.canvas = null;
    this.plans = new WeakMap();
  }
}
