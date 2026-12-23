import {
  Map as LibreMap,
  setWorkerUrl,
  setWorkerCount,
  setMaxParallelImageRequests,
} from "./vendor/maplibre-gl.mjs";
import {
  mercatorProject,
  ROUTE_STYLE,
  VEHICLE_CHANGE_SECONDS,
} from "./film-plan.js";
import { filmState } from "./film-story.js";
import { drawTransport } from "./vehicles.js";
import {
  underWay,
  vehicleLength,
  vehicleParts,
  storyInsets,
} from "./film-style.js";
import {
  placeLabelSize,
  labelOffset,
  placeLabelItems,
  placeLabelSide,
  planPlaceLabels,
} from "./place-labels.js";
import {
  anchoredLabel,
  customLabelOpacity,
  labelsOverlap,
} from "./label-layout.js";
import { getTripStats } from "./trip-stats.js";
import { isNeutralStopName } from "./model.js";
import { t, translateMessage } from "./i18n.js";
import { drawOverview, overviewContent } from "./overview-card.js";
import { drawChapter } from "./film-titles.js";
import { endingLayout } from "./trip-stats.js";
import { CountryContext } from "./country-context.js";
import { atlasPlaceFilter } from "./atlas-style.js";
import { getCountryAssets, getLandMask } from "./country-data.js";
import {
  drawTownLabels,
  getAtlasPlaces,
  loadedAtlasPlaces,
  planTownLabels,
} from "./town-labels.js";
import {
  MAP_CREDITS,
  mapCredits,
  mapStyle,
  creditLines,
  isSatelliteStyle,
  supportsCountryContext,
} from "./map-provider.js";
import { clipRoute, routeViewport } from "./route-clip.js";
import { ROAD_FILL_CREDIT } from "./road-fill.js";
import {
  snapshotCovers,
  snapshotTransform,
  snapshotZoom,
} from "./map-snapshot.js";
import {
  MAX_LOSSES,
  PATIENCE,
  graphicsBack,
  graphicsLoss,
  isEmptied,
} from "./graphics.js";
import {
  drawFilmLayers,
  layersCoverMap,
  prepareFilmLayers,
  releaseFilmLayers,
} from "./film-layers.js";

setWorkerUrl(new URL("vendor/maplibre-gl-worker.mjs", import.meta.url).href);
setWorkerCount(2);
// Respect the public imagery service: visible tiles only, with a small request queue.
setMaxParallelImageRequests(4);
/** Maps that draw a film, and previews that wait for them to finish: after the
 * graphics failed, the film gets the memory first. */
const exporting = new Set(),
  resting = new Set();
const views = new WeakMap(),
  geometry = new WeakMap(),
  statsCache = new WeakMap(),
  countryContexts = new WeakMap();
export { MAP_CREDITS };
function label(c, text, x, y, size, color = "#244439", weight = "600", max) {
  c.font = `${weight} ${size}px Arial,sans-serif`;
  c.fillStyle = color;
  c.textAlign = "left";
  c.fillText(String(text), x, y, max);
}
function getGeometry(day) {
  let g = geometry.get(day.coordinates);
  if (g) return g;
  const bounds = {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
  };
  const points = day.coordinates.map(([lng, lat]) => {
    const point = mercatorProject({ lng, lat });
    bounds.minX = Math.min(bounds.minX, point.x);
    bounds.minY = Math.min(bounds.minY, point.y);
    bounds.maxX = Math.max(bounds.maxX, point.x);
    bounds.maxY = Math.max(bounds.maxY, point.y);
    return point;
  });
  // Stretches of one stroke, measured along the route in world units.
  const styles = day.styles ?? day.gaps ?? [],
    stretches = [];
  let distance = 0;
  for (let i = 1; i < points.length; i++) {
    const style = Number(styles[i - 1]) || 0,
      last = stretches.at(-1);
    if (last?.style !== style)
      stretches.push({ style, start: distance, end: distance });
    distance += Math.hypot(
      points[i].x - points[i - 1].x,
      points[i].y - points[i - 1].y,
    );
    stretches.at(-1).end = distance;
  }
  g = { points, bounds, stretches };
  geometry.set(day.coordinates, g);
  return g;
}
/** How each way of travelling is drawn, all in the route's colour so the
 * journey still reads as one line. Lengths are shares of the short frame side:
 * `width` relative to the road's line, `dash` and `gap` of a dashed line,
 * `dots` the spacing of a dotted one, `ties` the spacing of cross ties. */
const STROKES = Object.freeze({
  [ROUTE_STYLE.solid]: { width: 1 },
  [ROUTE_STYLE.gap]: { width: 1, dash: 0.006, gap: 0.0075 },
  [ROUTE_STYLE.flight]: { width: 0.72, dash: 0.0135, gap: 0.0095 },
  [ROUTE_STYLE.boat]: { width: 0.8, dash: 0.024, gap: 0.0115 },
  [ROUTE_STYLE.cycle]: { width: 0.72, dash: 0.0045, gap: 0.006 },
  [ROUTE_STYLE.walk]: { width: 0.85, dots: 0.0085 },
  [ROUTE_STYLE.rail]: { width: 0.62, ties: 0.0125 },
});
/** Periods of a pattern along a stretch `length` pixels long, at least
 * `period` pixels each: how long each is, and how far (0 to 1) the zoom has
 * come towards twice as many. The number of periods is a power of two, so the
 * pattern stays fixed to the map while the camera zooms: marks never crawl
 * along the line, new ones only open up between them. */
function patternPeriod(length, period) {
  const doublings = Math.max(0, Math.floor(Math.log2(length / period))),
    size = length / 2 ** doublings;
  return { size, detail: Math.min(1, Math.max(0, Math.log2(size / period))) };
}
const labelPlans = new WeakMap();
/** The film's planned name sides, computed once per plan at its motion size. */
const townPlans = new WeakMap();
/** Whether the film draws the atlas's town names itself, above the route. */
export function plansTownNames(settings) {
  return settings.style === "road-clean" && settings.mapNames !== "map";
}
/** The film's town-name plan at its motion size, or at the frame's size when
 * the frame has another shape; null until the places have loaded. */
function townLabels(plan, c, sides) {
  const places = loadedAtlasPlaces();
  if (!places || !plansTownNames(plan.project.settings)) return null;
  const w = c.canvas.width,
    h = c.canvas.height,
    motion = plan.motion,
    reference =
      motion && Math.abs(motion.width / motion.height - w / h) < 0.01
        ? { width: motion.width, height: motion.height }
        : { width: w, height: h },
    key = `${reference.width}x${reference.height}`,
    cached = townPlans.get(plan);
  if (cached?.key === key && cached.sides === sides) return cached.value;
  c.save();
  const value = planTownLabels(plan, places, {
    ...reference,
    context: c,
    sides,
  });
  c.restore();
  townPlans.set(plan, { key, sides, value });
  return value;
}
function labelSides(plan, c) {
  const showStays = plan.project.settings.showStays !== false;
  let cached = labelPlans.get(plan);
  if (cached?.showStays === showStays) return cached.sides;
  const width = plan.motion?.width ?? 1080,
    height = plan.motion?.height ?? 1920,
    size = placeLabelSize(plan, Math.min(width, height));
  c.save();
  c.font = `500 ${size}px Arial,sans-serif`;
  const sides = planPlaceLabels(plan, {
    width,
    height,
    showStays,
    measure: (text) => c.measureText(text).width,
  });
  c.restore();
  labelPlans.set(plan, { showStays, sides });
  return sides;
}
function screen(position, state, w, h) {
  const p = mercatorProject({
      ...position,
      lng:
        position.lng +
        360 * Math.round((state.center.lng - position.lng) / 360),
    }),
    center = mercatorProject(state.center),
    scale = 2 ** state.zoom;
  return {
    x: (p.x - center.x) * scale + w / 2,
    y: (p.y - center.y) * scale + h / 2,
  };
}
/** Draws a day's route, up to the vehicle when `progress` is given; `size` is
 * the line's width in percent. */
function route(c, day, state, w, h, progress, color, size = 100) {
  const g = getGeometry(day);
  if (g.points.length < 2) return;
  const u = Math.min(w, h),
    bounds = routeViewport(state, w, h, u * 0.02);
  if (
    g.bounds.maxX < bounds.minX ||
    g.bounds.minX > bounds.maxX ||
    g.bounds.maxY < bounds.minY ||
    g.bounds.minY > bounds.maxY
  )
    return;
  const center = mercatorProject(state.center),
    scale = 2 ** state.zoom,
    width = u * 0.0048 * (size / 100),
    styles = day.styles ?? day.gaps,
    halo = "rgba(255,255,255,.9)",
    border = u * 0.0018;
  c.save();
  c.lineJoin = "round";
  // Send only visible vertices to Canvas, already in screen coordinates. Long
  // offscreen road sections otherwise cause costly stroke/dash tessellation
  // when the camera is zoomed into a hotel or an individual stop.
  const paths = clipRoute(
    g.points,
    bounds,
    progress
      ? {
          gaps: styles,
          lastIndex: progress.sampleIndex,
          endPoint: mercatorProject(progress.position),
        }
      : { gaps: styles },
  ).map((path) => {
    const line = new Path2D();
    path.points.forEach((point, i) => {
      const x = (point.x - center.x) * scale + w / 2,
        y = (point.y - center.y) * scale + h / 2;
      if (i) line.lineTo(x, y);
      else line.moveTo(x, y);
    });
    return { ...path, line };
  });
  const stroke = (line, paint, lineWidth, dash = [], offset = 0) => {
    c.setLineDash(dash);
    c.lineDashOffset = offset;
    c.lineWidth = lineWidth;
    c.strokeStyle = paint;
    c.stroke(line);
  };
  for (const { line, style, startDistance } of paths) {
    const look = STROKES[style] ?? STROKES[ROUTE_STYLE.solid],
      lineWidth = width * look.width;
    c.lineCap = "round";
    if (!look.dash && !look.dots && !look.ties) {
      stroke(line, halo, lineWidth + border * 2);
      stroke(line, color, lineWidth);
      continue;
    }
    // Clipping must not make the pattern slide with the viewport: continue its
    // phase from where the whole stretch begins.
    const stretch =
        g.stretches.findLast((item) => item.start <= startDistance + 1e-12) ??
        g.stretches[0],
      { size: period, detail } = patternPeriod(
        (stretch.end - stretch.start) * scale,
        u * (look.dots ?? look.ties ?? look.dash + look.gap),
      ),
      phase = (startDistance - stretch.start) * scale,
      open = detail * detail * (3 - 2 * detail);
    if (look.dash) {
      // A second gap opens in the middle of each dash as they grow longer.
      const gap = Math.min(u * look.gap, period * 0.45),
        middle = gap * open,
        dash = Math.max(0.01, (period - gap - middle) / 2),
        pattern = [dash, gap, dash, middle];
      stroke(line, halo, lineWidth + border * 2, pattern, phase % period);
      stroke(line, color, lineWidth, pattern, phase % period);
      continue;
    }
    if (look.ties) {
      stroke(line, halo, lineWidth + border * 2);
      c.lineCap = "butt";
      const tie = Math.max(1.2, u * 0.0019),
        ties = (offset, height) =>
          height > lineWidth * 1.05 &&
          stroke(
            line,
            color,
            height,
            [tie, period - tie],
            (phase + tie / 2 + offset) % period,
          );
      ties(0, width * 2.1);
      ties(period / 2, width * 2.1 * open);
      c.lineCap = "round";
      stroke(line, color, lineWidth);
      continue;
    }
    // Dots: those between the others grow as the spacing widens.
    for (const [paint, extra] of [
      [halo, border * 2],
      [color, 0],
    ]) {
      stroke(
        line,
        paint,
        lineWidth + extra,
        [0.01, period - 0.01],
        phase % period,
      );
      if (open > 0.02)
        stroke(
          line,
          paint,
          (lineWidth + extra) * open,
          [0.01, period - 0.01],
          (phase + period / 2) % period,
        );
    }
  }
  c.restore();
}
export function composeRoadFrame(
  canvas,
  mapCanvas,
  plan,
  state,
  mapTransform = null,
  nativePlaces = [],
  countryAssets = null,
) {
  const c = canvas.getContext("2d", { alpha: false }),
    w = canvas.width,
    h = canvas.height,
    u = Math.min(w, h),
    s = plan.project.settings,
    night = s.style === "night" || isSatelliteStyle(s.style),
    ink = night ? "#f6f4eb" : "#244439";
  c.clearRect(0, 0, w, h);
  if (mapTransform)
    c.drawImage(
      mapCanvas,
      mapTransform.x,
      mapTransform.y,
      mapCanvas.width * mapTransform.scale,
      mapCanvas.height * mapTransform.scale,
    );
  else c.drawImage(mapCanvas, 0, 0, w, h);
  if (countryAssets && s.style === "satellite-clean") {
    let context = countryContexts.get(canvas);
    if (!context) {
      context = new CountryContext();
      countryContexts.set(canvas, context);
    }
    context.drawWater(canvas, countryAssets, state, w, h);
  }
  // Optional: each country tinted in its own flag, beneath the route.
  if (
    countryAssets &&
    s.countryFill &&
    supportsCountryContext(s.style) &&
    s.showCountries !== false
  )
    CountryContext.drawFlagFill(canvas, countryAssets, state, w, h, {
      light: !night,
    });
  const color = s.routeColor || "#dc3545";
  for (const day of state.completedDays)
    route(c, day, state, w, h, null, color, s.routeWidth);
  if (state.day && state.position)
    route(c, state.day, state, w, h, state, color, s.routeWidth);
  const carPoint = state.position ? screen(state.position, state, w, h) : null,
    drawnLabels = [],
    sides =
      s.showLabels && s.clearLabels !== false ? labelSides(plan, c) : null,
    overview = state.phase === "outro" && plan.showStats,
    towns = townLabels(plan, c, sides);
  // The atlas's town names lie above the route, beside it where it passes.
  canvas.dataset.townLabels = JSON.stringify(
    towns ? drawTownLabels(c, towns, state, w, h) : [],
  );
  if (state.day) {
    const occupied = [],
      // Overnight places stay on the map once reached, after the current
      // day's own stops; each name keeps one side for the whole film.
      items = placeLabelItems(plan, state, s.showStays !== false);
    for (const item of items) {
      const stop = item.stop,
        p = screen(stop, state, w, h);
      if (p.x < -40 || p.y < -40 || p.x > w + 40 || p.y > h + 40) continue;
      const visited =
          state.phase === "outro" ||
          item.visited ||
          item.progress <= state.routeProgress + 0.00001,
        fade = item.fade ?? 1;
      if (fade <= 0) continue;
      c.save();
      c.globalAlpha = fade;
      c.beginPath();
      c.arc(p.x, p.y, u * 0.006, 0, Math.PI * 2);
      c.fillStyle = visited ? color : "#fffef9";
      c.fill();
      c.lineWidth = u * 0.002;
      c.strokeStyle = "#fffef9";
      c.stroke();
      c.beginPath();
      c.arc(p.x, p.y, u * 0.002, 0, Math.PI * 2);
      c.fillStyle = visited ? "#fffef9" : "#285443";
      c.fill();
      c.restore();
      const opacity =
        fade *
        (overview
          ? 1
          : customLabelOpacity(
              s.style,
              state.vehicleZoom ?? state.zoom - Math.log2(u / 1080),
              stop,
              nativePlaces,
            ));
      // Two records of one town (a home stop and its overnight stay) share
      // one label.
      const repeated = drawnLabels.some(
        (label) =>
          label.name === stop.name &&
          Math.hypot(label.x - p.x, label.y - p.y) < u * 0.12,
      );
      if (
        s.showLabels &&
        opacity > 0 &&
        !repeated &&
        !isNeutralStopName(stop.name)
      ) {
        // Place names stay a little quieter than country names.
        const size = placeLabelSize(plan, u);
        c.font = `500 ${size}px Arial,sans-serif`;
        const tw = Math.min(c.measureText(stop.name).width, u * 0.55),
          // The planned side, else one from the journey's geographic centre,
          // never from a viewport edge: zooming cannot drag a name away.
          side = placeLabelSide(plan, stop, state, sides),
          offset = labelOffset(p, carPoint, vehicleLength(state, w, h), u),
          box = anchoredLabel(p, tw, w, h, { side, offset, fontSize: size });
        if (!box || occupied.some((q) => labelsOverlap(q, box, u * 0.012)))
          continue;
        c.save();
        c.globalAlpha = opacity * 0.9;
        c.textAlign = box.align;
        c.lineJoin = "round";
        c.fillStyle = night ? ink : "#34493f";
        if (box.connector) {
          c.beginPath();
          c.moveTo(box.connector.x1, box.connector.y1);
          c.lineTo(box.connector.x2, box.connector.y2);
          c.lineWidth = u * 0.0012;
          c.strokeStyle = night ? "rgba(255,253,246,.7)" : "rgba(30,61,49,.5)";
          c.stroke();
        }
        c.strokeStyle = night ? "rgba(8,23,27,.85)" : "rgba(255,255,255,.92)";
        c.lineWidth = u * 0.003;
        c.strokeText(stop.name, box.textX, box.baseline, tw);
        c.fillText(stop.name, box.textX, box.baseline, tw);
        c.restore();
        occupied.push(box);
        drawnLabels.push({
          name: stop.name,
          x: p.x,
          y: p.y,
          baseline: box.baseline,
          textX: box.textX,
          align: box.align,
          box: { x: box.x, y: box.y, width: box.width, height: box.height },
          connector: box.connector,
          opacity,
        });
      }
    }
  }
  if (carPoint)
    for (const part of vehicleParts(plan, state, w, h, VEHICLE_CHANGE_SECONDS))
      drawTransport(
        c,
        carPoint.x,
        carPoint.y,
        part.heading,
        part.id,
        s.paint,
        part.length,
        {
          lift: state.lift,
          moving: underWay(plan, state),
          opacity: part.opacity,
          scale: part.scale,
          frame: u,
        },
      );
  let countryFrame = { labels: [], opacity: 0 };
  if (
    countryAssets &&
    supportsCountryContext(s.style) &&
    s.showCountries !== false
  ) {
    let context = countryContexts.get(canvas);
    if (!context) {
      context = new CountryContext();
      countryContexts.set(canvas, context);
    }
    const radius = vehicleLength(state, w, h) * 0.65;
    countryFrame = context.draw(
      canvas,
      countryAssets,
      plan,
      state,
      w,
      h,
      drawnLabels,
      carPoint
        ? {
            x: carPoint.x - radius,
            y: carPoint.y - radius,
            width: radius * 2,
            height: radius * 2,
          }
        : null,
      // The clean atlas draws its own boundaries on a pale map.
      {
        borders: isSatelliteStyle(s.style),
        light: !night,
        language: s.countryLanguage,
        flags: !s.countryFill,
        style: s.countryLabelStyle,
        sides,
        towns,
      },
    );
  }
  // Keep the film clean. Editorial text is opt-in; operational metadata stays
  // in the editor. Public-domain atlas/imagery has no in-film source text.
  // Other sources retain the attribution required by their own licences.
  const inset = storyInsets(w, h);
  if (state.phase === "empty")
    label(c, t("Include a day to preview."), inset.x, inset.top, u * 0.03, ink);
  else drawChapter(c, plan, state, w, h);
  if (state.statsOpacity > 0) {
    let stats = statsCache.get(plan);
    if (!stats) {
      stats = getTripStats(plan.project, plan);
      statsCache.set(plan, stats);
    }
    drawOverview(c, plan, state, w, h, stats);
    canvas.dataset.overviewContent = JSON.stringify(
      overviewContent(plan.project, plan, stats),
    );
  } else delete canvas.dataset.overviewContent;
  const creditSize = u * 0.019;
  c.font = `500 ${creditSize}px Arial,sans-serif`;
  const credit = [mapCredits(s.style), plan.roadFilled ? ROAD_FILL_CREDIT : ""]
      .filter(Boolean)
      .join(" · "),
    roadCredit = !isSatelliteStyle(s.style),
    recapCredit = roadCredit && plan.outro >= 2,
    // The user may leave the credits out, after a warning in the editor.
    creditVisible =
      s.showCredits !== false &&
      !!credit &&
      (!recapCredit || state.phase === "outro"),
    creditMargin = roadCredit ? endingLayout(w, h).header.x : u * 0.01,
    creditBaseline = roadCredit
      ? endingLayout(w, h).header.y +
        endingLayout(w, h).header.height +
        u * 0.032
      : inset.credit,
    creditedText = roadCredit
      ? `${credit} · openstreetmap.org/copyright`
      : credit,
    rows = creditLines(
      creditedText,
      (text) => c.measureText(text).width,
      w - creditMargin * 2,
    );
  c.save();
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.lineJoin = "round";
  c.lineWidth = Math.max(1.4, u * 0.0022);
  c.strokeStyle =
    roadCredit && !night ? "rgba(248,247,239,.97)" : "rgba(0,0,0,.85)";
  c.fillStyle = roadCredit && !night ? "#5d7164" : "#fff";
  if (creditVisible)
    rows.forEach((row, i) => {
      const y =
        creditBaseline +
        (roadCredit ? i : -(rows.length - 1 - i)) * creditSize * 1.2;
      c.strokeText(row, creditMargin, y);
      c.fillText(row, creditMargin, y);
    });
  c.restore();
  canvas.dataset.mapCredits = credit;
  canvas.dataset.creditBottom = String(creditBaseline);
  canvas.dataset.creditVisible = String(creditVisible);
  canvas.dataset.creditPosition = !credit
    ? "none"
    : roadCredit
      ? "recap"
      : "bottom";
  canvas.dataset.countryContext = JSON.stringify(countryFrame);
  canvas.dataset.vehicleLength = String(vehicleLength(state, w, h));
  canvas.dataset.filmPhase = state.phase;
  canvas.dataset.travelMode = state.vehicleMode || "drive";
  canvas.dataset.vehicle = state.vehicle || s.vehicle;
  canvas.dataset.filmZoom = String(state.zoom);
  canvas.dataset.routeProgress = String(state.routeProgress);
  canvas.dataset.dayIndex = String(state.dayIndex);
  canvas.dataset.statsOpacity = String(state.statsOpacity || 0);
  canvas.dataset.storyLabels = JSON.stringify(drawnLabels);
  canvas.dataset.overviewMode = String(overview);
}
function placeholder(canvas, message, error = false) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height,
    u = Math.min(w, h);
  c.fillStyle = "#e8ece6";
  c.fillRect(0, 0, w, h);
  c.textAlign = "center";
  c.fillStyle = "#285443";
  c.font = `600 ${u * 0.038}px Arial`;
  c.fillText(
    error ? t("The map needs another try.") : t("Getting the road ready…"),
    w / 2,
    h * 0.45,
    w * 0.85,
  );
  c.font = `${u * 0.023}px Arial`;
  c.fillText(translateMessage(message), w / 2, h * 0.5, w * 0.88);
  c.textAlign = "left";
}
class RoadMapView {
  constructor(canvas) {
    this.canvas = canvas;
    this.container = null;
    this.map = null;
    this.latest = null;
    this.style = null;
    this.error = null;
    this.size = "";
    this.cameraKey = "";
    this.renderedKey = "";
    this.exportSnapshots = false;
    this.snapshot = null;
    this.snapshotCanvas = null;
    this.wantedOverview = false;
    this.appliedOverview = null;
    this.appliedAtlasPlan = null;
    this.symbolVisibility = new Map();
    this.countryAssets = null;
    this.countryLoading = null;
    this.countryError = null;
    // The graphics are gone and the map has to be built again.
    this.lost = false;
    this.lossTimes = [];
  }
  enableExportSnapshots() {
    if (this.map)
      throw new Error("Enable export snapshots before loading the map.");
    this.exportSnapshots = true;
    exporting.add(this);
  }
  renderedPlaces() {
    if (
      this.appliedOverview ||
      isSatelliteStyle(this.style) ||
      !this.map?.isStyleLoaded()
    )
      return [];
    const layers = this.map
      .getStyle()
      .layers.filter(
        (layer) =>
          layer.type === "symbol" &&
          /place|city|town|village/.test(layer.id) &&
          layer.layout?.["text-field"],
      )
      .map((layer) => layer.id);
    if (!layers.length) return [];
    return this.map
      .queryRenderedFeatures(undefined, { layers })
      .flatMap((feature) => {
        if (feature.geometry?.type !== "Point") return [];
        const names = Object.entries(feature.properties || {})
          .filter(
            ([key, value]) =>
              /^name($|[:_])/.test(key) && typeof value === "string",
          )
          .map(([, value]) => value);
        const [lng, lat] = feature.geometry.coordinates;
        return names.length ? [{ names, lng, lat }] : [];
      });
  }
  applyAtlasPlaces() {
    const plan = this.latest?.plan;
    if (
      this.style !== "road-clean" ||
      !plan ||
      this.appliedAtlasPlan === plan ||
      !this.map?.isStyleLoaded()
    )
      return false;
    // Town names the film draws itself are hidden in the map beneath.
    this.map.setFilter(
      "atlas-place-labels",
      plansTownNames(plan.project.settings)
        ? ["==", ["get", "name"], ""]
        : atlasPlaceFilter(plan),
    );
    this.appliedAtlasPlan = plan;
    this.renderedKey = "";
    // Title, caption and selection edits can rebuild the plan without changing
    // the filter/camera. MapLibre may skip an identical setFilter; still render
    // once so the new composition cannot remain waiting for a map event.
    this.map.triggerRepaint();
    return true;
  }
  countriesNeeded(plan) {
    return (
      plan.project.settings.style === "satellite-clean" ||
      (supportsCountryContext(plan.project.settings.style) &&
        plan.project.settings.showCountries !== false)
    );
  }
  contextNeeded(plan) {
    return this.countriesNeeded(plan) || plansTownNames(plan.project.settings);
  }
  contextReadyFor(plan) {
    return (
      (!this.countriesNeeded(plan) ||
        (!!this.countryAssets &&
          (!plan.project.settings.countryFill || !!this.countryAssets.land))) &&
      (!plansTownNames(plan.project.settings) || !!loadedAtlasPlaces())
    );
  }
  contextReady() {
    return !this.latest || this.contextReadyFor(this.latest.plan);
  }
  async loadCountryContext(plan) {
    if (plansTownNames(plan.project.settings) && !loadedAtlasPlaces())
      await getAtlasPlaces()
        .then(() => this.map?.triggerRepaint())
        .catch((error) => {
          this.countryError = error;
          throw error;
        });
    const fill = !!plan.project.settings.countryFill;
    if (
      !this.countriesNeeded(plan) ||
      (this.countryAssets && (!fill || this.countryAssets.land))
    )
      return;
    if (!this.countryLoading || (fill && !this.countryAssets?.land))
      this.countryLoading = Promise.all([
        getCountryAssets(),
        fill ? getLandMask() : null,
      ])
        .then(([assets, land]) => {
          // The land outline is static data shared by every view.
          if (land) assets.land = land;
          this.countryAssets = assets;
          this.map?.triggerRepaint();
        })
        .catch((error) => {
          this.countryLoading = null;
          this.countryError = error;
          throw error;
        });
    await this.countryLoading;
  }
  applyOverview() {
    if (
      !this.map?.isStyleLoaded() ||
      this.appliedOverview === this.wantedOverview
    )
      return false;
    if (!this.wantedOverview && this.appliedOverview === null) {
      this.appliedOverview = false;
      return false;
    }
    const overview = this.wantedOverview;
    this.appliedOverview = overview;
    for (const layer of this.map.getStyle().layers) {
      if (layer.type !== "symbol") continue;
      if (!this.symbolVisibility.has(layer.id))
        this.symbolVisibility.set(
          layer.id,
          layer.layout?.visibility || "visible",
        );
      this.map.setLayoutProperty(
        layer.id,
        "visibility",
        overview ? "none" : this.symbolVisibility.get(layer.id),
      );
    }
    this.renderedKey = "";
    this.map.triggerRepaint();
    return true;
  }
  status(state, message) {
    if (this.canvas.dataset.mapState === state && this.message === message)
      return;
    this.message = message;
    this.canvas.dataset.mapState = state;
    this.canvas.dispatchEvent(
      new CustomEvent("mapstate", { detail: { state, message } }),
    );
  }
  ensure(state, style) {
    const c = this.canvas;
    // High-DPI map output keeps road labels readable at the same geographic
    // framing as the 540px preview, without upscaling a low-resolution bitmap.
    const ratio = Math.max(0.5, Math.min(c.width, c.height) / 540);
    this.ratio = ratio;
    const mapWidth = this.exportSnapshots ? Math.ceil(c.width * 1.4) : c.width,
      mapHeight = this.exportSnapshots ? Math.ceil(c.height * 1.4) : c.height;
    if (!this.map) {
      this.container = document.createElement("div");
      Object.assign(this.container.style, {
        position: "fixed",
        left: "-20000px",
        top: "0",
        width: mapWidth / ratio + "px",
        height: mapHeight / ratio + "px",
        pointerEvents: "none",
      });
      this.container.setAttribute("aria-hidden", "true");
      this.container.inert = true;
      document.body.append(this.container);
      try {
        this.map = new LibreMap({
          container: this.container,
          style: mapStyle(style),
          center: [state.center.lng, state.center.lat],
          zoom: state.zoom - Math.log2(ratio),
          interactive: false,
          pixelRatio: ratio,
          fadeDuration: 0,
          attributionControl: false,
          renderWorldCopies: true,
          // The film decides the camera. MapLibre would otherwise move a view
          // of half the world on its own, away from the route drawn above it.
          transformConstrain: (center, zoom) => ({ center, zoom }),
          maxTileCacheSize: 256,
          canvasContextAttributes: {
            preserveDrawingBuffer: true,
            antialias: false,
          },
          projection: { type: "mercator" },
        });
      } catch {
        this.error = new Error(
          "Maps need WebGL 2. Try a current Chrome, Edge, or Safari browser.",
        );
        throw this.error;
      }
      this.style = style;
      this.size = `${mapWidth}:${mapHeight}`;
      const map = this.map;
      map.on("error", () => {
        if (this.map !== map || this.lost) return;
        this.error = new Error(
          "The map service could not load. Check your connection, then retry the map.",
        );
        this.status("error", this.error.message);
      });
      this.map.on("render", () => {
        if (!this.latest || !this.map.isStyleLoaded()) return;
        if (this.countryError && this.contextNeeded(this.latest.plan)) {
          this.status("error", this.countryError.message);
          return;
        }
        if (this.applyAtlasPlaces() || this.applyOverview()) return;
        this.renderedKey = this.cameraKey;
        if (
          !this.waiting &&
          !this.exportSnapshots &&
          this.map.areTilesLoaded() &&
          this.contextReady()
        )
          this.compose();
        this.status(
          this.map.areTilesLoaded() && this.contextReady()
            ? "ready"
            : "loading",
          !this.contextReady()
            ? "Loading country context…"
            : this.map.areTilesLoaded()
              ? ""
              : "Loading map detail…",
        );
      });
      map.on("webglcontextlost", () => {
        if (this.map !== map || this.lost) return;
        this.lost = true;
        this.error = graphicsLoss();
        // draw() builds its map again by itself.
        if (!this.waiting && !this.exportSnapshots) this.rebuildPreview();
      });
    }
    if (this.style !== style) {
      this.error = null;
      this.style = style;
      this.appliedOverview = null;
      this.appliedAtlasPlan = null;
      this.symbolVisibility.clear();
      this.renderedKey = "";
      this.status("loading", "Loading the selected map style…");
      // A URL-based diff keeps the previous loaded style while fetching JSON.
      // A full style swap clears it immediately, so draw() cannot mistake the
      // previous map's render for a completed frame in the newly chosen style.
      this.map.setStyle(mapStyle(style), { diff: false });
    }
    const size = `${mapWidth}:${mapHeight}`;
    if (this.size !== size) {
      Object.assign(this.container.style, {
        width: mapWidth / ratio + "px",
        height: mapHeight / ratio + "px",
      });
      this.map.setPixelRatio(ratio);
      this.map.resize();
      this.size = size;
      this.renderedKey = "";
    }
  }
  /** Draws the latest frame: the map, its route and the film's layers. */
  compose(source = this.map.getCanvas(), transform = null, places = null) {
    const { plan, state } = this.latest;
    // Nothing of the map shows behind a full-screen photo or video.
    if (layersCoverMap(plan, state, this.canvas)) {
      this.canvas.dataset.filmPhase = state.phase;
      drawFilmLayers(this.canvas, plan, state);
      return;
    }
    composeRoadFrame(
      this.canvas,
      source,
      plan,
      state,
      transform,
      places ?? this.renderedPlaces(),
      this.countryAssets,
    );
    drawFilmLayers(this.canvas, plan, state);
  }
  /** Loads the pictures of the latest preview frame, then draws it again. */
  requestLayers() {
    const latest = this.latest;
    prepareFilmLayers(latest.plan, latest.state, {
      canvas: this.canvas,
      width: this.canvas.width,
      height: this.canvas.height,
      exact: false,
    })
      .then((arrived) => {
        if (
          arrived &&
          this.map &&
          !this.waiting &&
          !this.exportSnapshots &&
          this.renderedKey === this.cameraKey &&
          this.map.areTilesLoaded() &&
          this.contextReady()
        )
          this.compose();
      })
      .catch(() => {});
  }
  request(plan, seconds, stateOverride = null) {
    const state =
      stateOverride ||
      filmState(plan, seconds, this.canvas.width, this.canvas.height);
    this.latest = { plan, state };
    // The rebuilt preview starts with the frame asked for last.
    if (this.lost && !this.waiting) return state;
    if (
      this.contextNeeded(plan) &&
      !this.contextReadyFor(plan) &&
      !this.countryError
    )
      this.loadCountryContext(plan).catch((error) => {
        this.status("error", error.message);
      });
    this.wantedOverview = state.phase === "outro" && plan.showStats;
    this.ensure(state, plan.project.settings.style);
    this.applyAtlasPlaces();
    this.applyOverview();
    const key = `${state.center.lng}:${state.center.lat}:${state.zoom}:${this.size}:${this.style}:${this.wantedOverview}`;
    // jumpTo() dirties the map even for an identical camera. A stationary hotel
    // scene needs a fresh overlay frame, not another expensive WebGL render.
    if (key !== this.cameraKey) {
      this.cameraKey = key;
      this.map.jumpTo({
        center: [state.center.lng, state.center.lat],
        zoom: state.zoom - Math.log2(this.ratio),
        bearing: 0,
        pitch: 0,
      });
    }
    if (
      !this.waiting &&
      !this.exportSnapshots &&
      this.renderedKey === this.cameraKey &&
      this.map.areTilesLoaded() &&
      this.contextReady()
    )
      this.compose();
    if (!this.waiting && !this.exportSnapshots) this.requestLayers();
    return state;
  }
  /** Draws a complete frame. When the browser loses its graphics meanwhile, the
   * map is built again and the same frame drawn once more. */
  async draw(plan, seconds, options = {}) {
    for (let losses = 0; ; losses++)
      try {
        if (this.lost) throw this.error;
        const state = await (this.exportSnapshots
          ? this.drawSnapshot(plan, seconds, options)
          : this.drawMap(plan, seconds, options));
        if (this.lost || isEmptied(this.canvas)) throw graphicsLoss();
        return state;
      } catch (error) {
        if (!error.graphics || losses >= MAX_LOSSES) throw error;
        this.waiting = true;
        try {
          options.onWait?.();
          await this.recover({ ...options, patience: PATIENCE.film });
        } finally {
          this.waiting = false;
        }
      }
  }
  /** Waits for the graphics and drops everything that was lost with them. */
  async recover({ patience, signal }) {
    this.lost = true;
    this.error ??= graphicsLoss();
    await graphicsBack(this.canvas, { patience, signal });
    if (views.get(this.canvas) !== this) return;
    this.dropMap();
    this.lost = false;
    this.error = null;
    this.style = null;
    this.size = "";
    this.cameraKey = "";
    this.renderedKey = "";
    this.appliedOverview = null;
    this.appliedAtlasPlan = null;
  }
  async rebuildPreview() {
    this.status("loading", "Loading the map…");
    if (exporting.size) {
      resting.add(this);
      return;
    }
    const now = performance.now();
    this.lossTimes = this.lossTimes.filter((time) => now - time < 60000);
    try {
      // A map that keeps failing is left to the person's own retry.
      if (this.lossTimes.push(now) > MAX_LOSSES) throw this.error;
      await this.recover({ patience: PATIENCE.preview });
      if (this.latest && !this.map)
        this.request(this.latest.plan, 0, this.latest.state);
    } catch (error) {
      if (views.get(this.canvas) !== this) return;
      this.error = error;
      this.status("error", error.message);
    }
  }
  async drawMap(
    plan,
    seconds,
    { signal, timeout = 25000, stateOverride = null, captureOnly = false } = {},
  ) {
    if (signal?.aborted)
      throw new DOMException("Export cancelled", "AbortError");
    await this.loadCountryContext(plan);
    this.waiting = true;
    try {
      this.request(plan, seconds, stateOverride);
      const key = this.cameraKey;
      if (this.error) throw this.error;
      await new Promise((resolve, reject) => {
        let timer;
        const stopPushing = redrawWhileHidden(this.map);
        const clean = () => {
          clearTimeout(timer);
          stopPushing();
          document.removeEventListener("visibilitychange", limit);
          this.map.off("render", check);
          this.map.off("idle", check);
          this.map.off("error", bad);
          this.map.off("webglcontextlost", bad);
          signal?.removeEventListener("abort", abort);
        };
        const done = (error) => {
          clean();
          error ? reject(error) : resolve();
        };
        const check = () => {
          if (
            this.renderedKey === key &&
            this.map.loaded() &&
            this.map.areTilesLoaded()
          )
            done();
        };
        const bad = () =>
          done(
            this.error ||
              new Error(
                "Map loading failed. Retry when your connection is available.",
              ),
          );
        const abort = () =>
          done(new DOMException("Export cancelled", "AbortError"));
        this.map.on("render", check);
        this.map.on("idle", check);
        this.map.on("error", bad);
        this.map.on("webglcontextlost", bad);
        signal?.addEventListener("abort", abort, { once: true });
        // Time in the background does not count: a map that has not read its
        // style yet can only do so once the tab is back.
        const limit = () => {
          clearTimeout(timer);
          timer = setTimeout(
            () =>
              document.hidden
                ? limit()
                : done(
                    new Error(
                      "Map loading timed out. Check your connection and retry; a complete map is required for export.",
                    ),
                  ),
            timeout,
          );
        };
        document.addEventListener("visibilitychange", limit);
        limit();
        check();
      });
      if (!captureOnly) {
        await prepareFilmLayers(plan, this.latest.state, {
          canvas: this.canvas,
          width: this.canvas.width,
          height: this.canvas.height,
          exact: true,
          signal,
        });
        this.compose();
      }
      this.status("ready", "");
      return this.latest.state;
    } finally {
      this.waiting = false;
    }
  }
  async drawSnapshot(plan, seconds, { signal, timeout } = {}) {
    if (signal?.aborted)
      throw new DOMException("Export cancelled", "AbortError");
    if (this.error) throw this.error;
    const width = this.canvas.width,
      height = this.canvas.height,
      state = filmState(plan, seconds, width, height),
      style = plan.project.settings.style,
      overview = state.phase === "outro" && plan.showStats;
    await prepareFilmLayers(plan, state, {
      canvas: this.canvas,
      width,
      height,
      exact: true,
      signal,
    });
    // Behind a full-screen photo or video there is no map to render.
    if (this.snapshot && layersCoverMap(plan, state, this.canvas)) {
      this.latest = { plan, state };
      this.compose();
      return state;
    }
    if (
      !this.snapshot ||
      this.snapshot.style !== style ||
      this.snapshot.overview !== overview ||
      this.snapshot.outputWidth !== width ||
      this.snapshot.outputHeight !== height ||
      !snapshotCovers(this.snapshot, state, width, height)
    ) {
      const reference = { ...state, zoom: snapshotZoom(state.zoom) };
      await this.drawMap(plan, seconds, {
        signal,
        timeout,
        stateOverride: reference,
        captureOnly: true,
      });
      if (signal?.aborted)
        throw new DOMException("Export cancelled", "AbortError");
      const source = this.map.getCanvas();
      if (!this.snapshotCanvas)
        this.snapshotCanvas = document.createElement("canvas");
      if (
        this.snapshotCanvas.width !== source.width ||
        this.snapshotCanvas.height !== source.height
      ) {
        this.snapshotCanvas.width = source.width;
        this.snapshotCanvas.height = source.height;
      }
      this.snapshotCanvas
        .getContext("2d", { alpha: false })
        .drawImage(source, 0, 0);
      this.snapshot = {
        center: { ...reference.center },
        zoom: reference.zoom,
        width: source.width,
        height: source.height,
        outputWidth: width,
        outputHeight: height,
        style,
        overview,
        nativePlaces: this.renderedPlaces(),
      };
      this.canvas.dataset.mapSnapshots = String(
        (Number(this.canvas.dataset.mapSnapshots) || 0) + 1,
      );
    }
    this.latest = { plan, state };
    this.compose(
      this.snapshotCanvas,
      snapshotTransform(this.snapshot, state, width, height),
      this.snapshot.nativePlaces,
    );
    this.status("ready", "");
    return state;
  }
  destroy() {
    this.dropMap();
    this.latest = null;
    this.waiting = false;
    this.countryAssets = null;
    resting.delete(this);
    exporting.delete(this);
    if (exporting.size) return;
    for (const view of [...resting]) {
      resting.delete(view);
      void view.rebuildPreview();
    }
  }
  /** Removes the map and every picture made for this canvas. */
  dropMap() {
    const { map } = this;
    this.map = null;
    releaseFilmLayers(this.canvas);
    map?.remove();
    this.container?.remove();
    this.container = null;
    this.symbolVisibility.clear();
    countryContexts.get(this.canvas)?.destroy();
    countryContexts.delete(this.canvas);
    this.snapshot = null;
    if (this.snapshotCanvas) {
      this.snapshotCanvas.width = 1;
      this.snapshotCanvas.height = 1;
      this.snapshotCanvas = null;
    }
  }
}
/** A tab in the background gets no animation frames, so its map would never
 * finish. Until the returned function is called, the map is drawn as soon as
 * new data arrives, and a few times more to settle its labels. */
function redrawWhileHidden(map) {
  const { port1, port2 } = new MessageChannel(),
    SETTLE = 12;
  let left = SETTLE,
    queued = false;
  const push = () => {
    if (queued || !document.hidden) return;
    queued = true;
    port2.postMessage(0);
  };
  const more = () => {
    left = SETTLE;
    push();
  };
  port1.onmessage = () => {
    queued = false;
    if (!document.hidden || left-- <= 0) return;
    map.redraw();
    push();
  };
  map.on("data", more);
  document.addEventListener("visibilitychange", more);
  push();
  return () => {
    left = 0;
    map.off("data", more);
    document.removeEventListener("visibilitychange", more);
    port1.close();
  };
}
export function roadMapView(canvas) {
  let view = views.get(canvas);
  if (!view) {
    view = new RoadMapView(canvas);
    views.set(canvas, view);
    placeholder(canvas, "Loading the map…");
    view.status("loading", "Loading the map…");
  }
  return view;
}
export function requestRoadFrame(canvas, plan, seconds) {
  const view = roadMapView(canvas);
  try {
    return view.request(plan, seconds);
  } catch (error) {
    view.status("error", error.message);
    placeholder(canvas, error.message, true);
    return null;
  }
}
export function retryRoadMap(canvas) {
  views.get(canvas)?.destroy();
  views.delete(canvas);
}
export function disposeRoadMap(canvas) {
  retryRoadMap(canvas);
}
