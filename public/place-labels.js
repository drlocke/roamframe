/** City and overnight names: which are on the map at a moment, and where each
 * one sits. A name's side is chosen once for the whole film from every frame
 * it appears in, so it never jumps. The chosen side keeps the name clear of
 * the red route as it is drawn up to each of those frames, of the frame edge
 * and of names placed before it. */
import { frameState, mercatorProject } from "./film-plan.js";
import { LABEL_SIDES, labelBox, labelsOverlap } from "./label-layout.js";
import { isNeutralStopName } from "./model.js";
import { vehicleLength } from "./film-style.js";

/** Name size as a share of the short frame side; country names use 0.02. */
export const PLACE_LABEL_SIZE = 0.019;
/** The user's lettering size for all names on the map, as a factor. */
export const labelScale = (settings) =>
  (Number(settings?.labelSize) || 100) / 100;
/** Font size of the place names in a frame whose short side is `unit` pixels. */
export const placeLabelSize = (plan, unit) =>
  unit * PLACE_LABEL_SIZE * labelScale(plan.project?.settings);
/** Frames sampled per second of film, and at most in all. */
const SAMPLE_RATE = 12;
const MAX_SAMPLES = 720;
/** Costs per second of film, in pixels of covered route: a slight preference
 * for the usual reading positions, then the frame edge and other names. */
const SIDE_COST = {
  right: 0,
  left: 0.5,
  above: 1.5,
  below: 1.5,
  "above-right": 2.5,
  "above-left": 3,
  "below-right": 2.5,
  "below-left": 3,
};
const EDGE_COST = 150;
const LABEL_COST = 250;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

/** Distance of a name from its marker: a short connector, eased outwards
 * around a passing vehicle so the text never jumps on arrival or departure. */
export function labelOffset(point, carPoint, carLength, unit) {
  const base = (unit * 14) / 1080,
    clearance = carPoint
      ? Math.max(
          0,
          1 -
            Math.hypot(point.x - carPoint.x, point.y - carPoint.y) /
              (carLength * 0.7),
        )
      : 0;
  return (
    base +
    Math.max(0, carLength * 0.52 + unit * 0.01 - base) *
      clearance *
      clearance *
      (3 - 2 * clearance)
  );
}

/** One key per marker position; two records of one place share it. */
export const placeKey = (stop) =>
  `${stop.lat.toFixed(3)}:${stop.lng.toFixed(3)}`;

/** The markers on the map at `state`: the current day's stops (every day's at
 * the ending), then reached overnight places, most recent first. */
/** A stop's name fades in during the last moment of the car's approach and
 * stands fully when the car arrives, even at a very short pause. */
const REVEAL_LEAD = 0.2;
const REVEAL_FADE = 0.2;
export function placeLabelItems(plan, state, showStays = true) {
  if (!state.day) return [];
  // A stop appears as the car reaches it: its name fades in over the last
  // moment of the approach and stands fully as the car arrives. The film may
  // instead show the day's stops ahead of the car.
  const ahead = plan.project.settings.revealStops === "ahead",
    items =
      state.phase === "outro"
        ? plan.days.flatMap((day) => day.storyStops)
        : ahead || !Number.isFinite(state.day.storyStops[0]?.time)
          ? [...state.day.storyStops]
          : state.day.storyStops
              .filter((entry) => entry.time - REVEAL_LEAD < state.time)
              .map((entry) => ({
                ...entry,
                fade: clamp(
                  (state.time - entry.time + REVEAL_LEAD) / REVEAL_FADE,
                  0,
                  1,
                ),
              }));
  if (showStays)
    for (const stay of [...(plan.stays ?? [])].reverse())
      if (state.phase === "outro" || stay.time <= state.time)
        items.push({
          stop: stay.stop,
          visited: true,
          fade:
            state.phase === "outro"
              ? 1
              : clamp((state.time - stay.time) / 0.35, 0, 1),
        });
  const seen = new Set();
  return items.filter((item) => {
    const key = placeKey(item.stop);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** A name's planned side, else the side facing the journey's geographic
 * centre: never chosen from a viewport edge, so zooming cannot move it. */
export function placeLabelSide(plan, stop, state, sides) {
  return (
    sides?.get(placeKey(stop)) ??
    (stop.lng + 360 * Math.round((state.center.lng - stop.lng) / 360) >
    (plan.bounds.minLng + plan.bounds.maxLng) / 2
      ? "left"
      : "right")
  );
}

/** Where the film's place names sit at `state`, for other layers to avoid:
 * [{ box }] for every named marker on screen. */
export function placeLabelBoxes(
  plan,
  state,
  width,
  height,
  { sides = null, measure, showStays = true } = {},
) {
  const unit = Math.min(width, height),
    size = placeLabelSize(plan, unit),
    car = state.position
      ? screenPoint(state.position, state, width, height)
      : null,
    carLength = vehicleLength(state, width, height),
    boxes = [];
  for (const item of placeLabelItems(plan, state, showStays)) {
    const stop = item.stop;
    if (isNeutralStopName(stop.name)) continue;
    const point = screenPoint(stop, state, width, height);
    if (point.x < 0 || point.y < 0 || point.x > width || point.y > height)
      continue;
    boxes.push({
      name: stop.name,
      box: labelBox(point, Math.min(measure(stop.name), unit * 0.55), unit, {
        side: placeLabelSide(plan, stop, state, sides),
        offset: labelOffset(point, car, carLength, unit),
        fontSize: size,
      }),
    });
  }
  return boxes;
}

/** Screen position of a place, on the world copy nearest the camera. */
function screenPoint(position, state, width, height) {
  const scale = 2 ** state.zoom,
    center = mercatorProject(state.center),
    point = mercatorProject({
      ...position,
      lng:
        position.lng +
        360 * Math.round((state.center.lng - position.lng) / 360),
    });
  return {
    x: (point.x - center.x) * scale + width / 2,
    y: (point.y - center.y) * scale + height / 2,
  };
}

/** Film time at which the car reaches each route vertex, from the sampled
 * frames (Infinity where it never does). */
function reachTimes(plan, frames) {
  const reach = plan.days.map((day) =>
      new Float64Array(day.coordinates.length).fill(Infinity),
    ),
    next = plan.days.map(() => 0);
  for (const { time, state } of frames) {
    const completed = new Set(state.completedDays ?? []);
    plan.days.forEach((day, d) => {
      const n = day.coordinates.length,
        limit = completed.has(day)
          ? Infinity
          : day === state.day
            ? day.distanceKm * state.routeProgress + 1e-9
            : -Infinity;
      let k = next[d];
      while (k < n && (day.cumulative?.[k] ?? 0) <= limit) reach[d][k++] = time;
      next[d] = k;
    });
  }
  return reach;
}

/** Route segments with the time each is drawn, thinned so that no segment is
 * much shorter than `tolerance` world units. */
function routeSegments(plan, reach, tolerance) {
  const ax = [],
    ay = [],
    bx = [],
    by = [],
    at = [];
  plan.days.forEach((day, d) => {
    let last = null;
    day.coordinates.forEach(([lng, lat], k) => {
      const point = mercatorProject({ lng, lat }),
        final = k === day.coordinates.length - 1;
      if (!last) {
        last = point;
        return;
      }
      if (!final && Math.hypot(point.x - last.x, point.y - last.y) < tolerance)
        return;
      ax.push(last.x);
      ay.push(last.y);
      bx.push(point.x);
      by.push(point.y);
      at.push(reach[d][k]);
      last = point;
    });
  });
  return { ax, ay, bx, by, at, count: at.length };
}

/** Length of the segment (x1,y1)-(x2,y2) inside the box. */
function clippedLength(x1, y1, x2, y2, box) {
  const dx = x2 - x1,
    dy = y2 - y1;
  let t0 = 0,
    t1 = 1;
  for (const [p, q] of [
    [-dx, x1 - box.x],
    [dx, box.x + box.width - x1],
    [-dy, y1 - box.y],
    [dy, box.y + box.height - y1],
  ]) {
    if (p === 0) {
      if (q < 0) return 0;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return 0;
    }
  }
  return (t1 - t0) * Math.hypot(dx, dy);
}

/** Choose a side for every name the film shows. `measure(text)` gives the
 * text width in pixels at `placeLabelSize` of the reference frame
 * (`width` × `height`, the plan's motion size). `candidates(stop)` may limit
 * the sides tried. Returns Map(placeKey → side); its `cost` is the total. */
export function planPlaceLabels(
  plan,
  { width, height, measure, showStays = true, candidates = () => LABEL_SIDES },
) {
  const result = new Map();
  result.cost = 0;
  if (!plan.days.length) return result;
  const unit = Math.min(width, height),
    size = placeLabelSize(plan, unit),
    pad = unit * 0.006,
    margin = unit * 0.012,
    count = Math.min(MAX_SAMPLES, Math.ceil(plan.duration * SAMPLE_RATE)),
    dt = plan.duration / count,
    frames = Array.from({ length: count }, (_, i) => {
      const time = (i + 0.5) * dt;
      return { time, state: frameState(plan, time, width, height) };
    }),
    reach = reachTimes(plan, frames),
    levels = new Map(),
    level = (zoom) => {
      const key = clamp(Math.floor(zoom), 0, 22);
      if (!levels.has(key))
        levels.set(key, routeSegments(plan, reach, 1.5 / 2 ** key));
      return { key, segments: levels.get(key) };
    };
  // Every name with the frames it is on screen in, in order of appearance.
  const labels = new Map();
  frames.forEach(({ state }, index) => {
    for (const item of placeLabelItems(plan, state, showStays)) {
      const stop = item.stop;
      if (isNeutralStopName(stop.name)) continue;
      const key = placeKey(stop);
      if (!labels.has(key))
        labels.set(key, {
          key,
          stop,
          width: Math.min(measure(stop.name), unit * 0.55),
          frames: [],
        });
      const point = screenPoint(stop, state, width, height);
      if (
        point.x < margin ||
        point.y < margin ||
        point.x > width - margin ||
        point.y > height - margin
      )
        continue;
      const car = state.position
        ? screenPoint(state.position, state, width, height)
        : null;
      labels.get(key).frames.push({
        index,
        point,
        fade: item.fade ?? 1,
        offset: labelOffset(
          point,
          car,
          vehicleLength(state, width, height),
          unit,
        ),
      });
    }
  });
  const placed = [];
  for (const label of labels.values()) {
    const reachPx =
        label.width +
        Math.max(...label.frames.map((frame) => frame.offset), 0) +
        size * 2 +
        pad,
      nearby = new Map(),
      near = (zoom) => {
        const { key, segments } = level(zoom);
        if (!nearby.has(key)) {
          const stop = mercatorProject(label.stop),
            radius = reachPx / 2 ** key,
            list = [];
          for (let i = 0; i < segments.count; i++)
            if (
              Math.max(segments.ax[i], segments.bx[i]) >= stop.x - radius &&
              Math.min(segments.ax[i], segments.bx[i]) <= stop.x + radius &&
              Math.max(segments.ay[i], segments.by[i]) >= stop.y - radius &&
              Math.min(segments.ay[i], segments.by[i]) <= stop.y + radius
            )
              list.push(i);
          nearby.set(key, { segments, list, stop });
        }
        return nearby.get(key);
      };
    let best = null;
    for (const side of candidates(label.stop)) {
      let cost = SIDE_COST[side] * label.frames.length * dt;
      const boxes = new Map();
      for (const { index, point, fade, offset } of label.frames) {
        const { time, state } = frames[index],
          box = labelBox(point, label.width, unit, {
            side,
            offset,
            fontSize: size,
          });
        boxes.set(index, box);
        if (
          box.x < margin ||
          box.y < margin ||
          box.x + box.width > width - margin ||
          box.y + box.height > height - margin
        ) {
          cost += EDGE_COST * dt * fade;
          continue;
        }
        const area = {
            x: box.x - pad,
            y: box.y - pad,
            width: box.width + pad * 2,
            height: box.height + pad * 2,
          },
          { segments, list, stop } = near(state.zoom),
          scale = 2 ** state.zoom;
        let covered = 0;
        for (const i of list) {
          if (segments.at[i] > time) continue;
          covered += clippedLength(
            point.x + (segments.ax[i] - stop.x) * scale,
            point.y + (segments.ay[i] - stop.y) * scale,
            point.x + (segments.bx[i] - stop.x) * scale,
            point.y + (segments.by[i] - stop.y) * scale,
            area,
          );
        }
        cost += covered * dt * fade;
        for (const other of placed) {
          const theirs = other.boxes.get(index);
          if (theirs && labelsOverlap(theirs, box, unit * 0.008))
            cost += LABEL_COST * dt * fade;
        }
        if (best && cost >= best.cost) break;
      }
      if (!best || cost < best.cost) best = { side, cost, boxes };
    }
    result.set(label.key, best.side);
    result.cost += best.cost;
    placed.push(best);
  }
  return result;
}
