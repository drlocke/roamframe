/** Which photo and video belongs where in the film.
 *
 * Capture times are compared with the visits and the recorded route, positions
 * with the places along it. The result depends on the journey alone, so the
 * editor, the preview and the export always agree. */
import {
  filmDays,
  isStopIncluded,
  localOffset,
  projectMedia,
  withOffset,
} from "./model.js";
import { haversineKm } from "./journey.js";
import { mediaSource } from "./media-source.js";

const MINUTE = 60000,
  HOUR = 60 * MINUTE;
/** Photos of an arrival or a departure still belong to the visit. */
const VISIT_MARGIN = 5 * MINUTE;
/** A photo between two stops goes to a stop no further away than this. Beyond
 * it, showing it under that stop's name would be wrong. */
const NEAR_STOP_KM = 30;
/** A position further from the whole route than this is not on it. */
const NEAR_ROUTE_KM = 30;
/** How far a position may be from the recorded one before the camera's clock
 * is doubted, plus what can be travelled where the recording has a gap. */
const CLOCK_DOUBT_KM = 25;
const GAP_KMH = 110;
/** Photos taken within these seconds show the same thing. */
const BURST = 8000;
/** The moving part of a phone's live photo is about this long. */
const LIVE_PHOTO_SECONDS = 4;

const at = (value) => (value ? Date.parse(value) : NaN);
/** Sort key: what has no time comes last. */
const last = (ms) => (Number.isFinite(ms) ? ms : Number.MAX_VALUE);
const hasPosition = (item) => item.lat !== null && item.lng !== null;

/** Times and distances of a recorded trace. The editor never changes a trace,
 * so they are worked out once. */
const traces = new WeakMap();
function traceTable(trace) {
  let table = traces.get(trace);
  if (!table) {
    const times = Float64Array.from(trace, (p) => Date.parse(p.time)),
      km = new Float64Array(trace.length);
    for (let i = 1; i < trace.length; i++)
      km[i] = km[i - 1] + haversineKm(trace[i - 1], trace[i]);
    table = { times, km };
    traces.set(trace, table);
  }
  return table;
}
/** Index of the last value that is not after `target`, or -1. */
function lastBefore(values, target) {
  let low = 0,
    high = values.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (values[middle] <= target) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** The journey as photos see it: visits and route of the days in the film. */
function journeyMap(project) {
  const known = new Set(project.days.map((day) => day.date));
  let base = 0,
    previous = null;
  const days = filmDays(project).map((day) => {
    const table = traceTable(day.trace);
    if (previous && day.trace.length)
      base += haversineKm(previous, day.trace[0]);
    const entry = {
      day,
      ...table,
      base,
      visits: day.stops.map((stop, i) => ({
        stop,
        date: day.date,
        start: at(stop.arrival),
        end: at(stop.arrival) + stop.durationMinutes * MINUTE,
        story: isStopIncluded(stop, i, day.stops, project.settings),
      })),
    };
    if (day.trace.length) {
      base += table.km.at(-1);
      previous = day.trace.at(-1);
    }
    return entry;
  });
  const byDate = new Map(days.map((entry) => [entry.day.date, entry])),
    recorded = days.filter((entry) => entry.day.trace.length);

  /** The place of the route on film day `entry` at `ms`, within that day. */
  function onDay(entry, ms) {
    const { day, times, km } = entry,
      i = lastBefore(times, ms),
      spot = (index) => ({
        ms: times[index],
        date: day.date,
        time: day.trace[index].time,
        lat: day.trace[index].lat,
        lng: day.trace[index].lng,
        km: entry.base + km[index],
        gap: Math.abs(ms - times[index]),
      });
    if (i < 0) return spot(0);
    if (i === times.length - 1) return spot(i);
    const a = day.trace[i],
      b = day.trace[i + 1],
      share = (ms - times[i]) / (times[i + 1] - times[i] || 1);
    return {
      ms,
      date: day.date,
      time: withOffset(ms, localOffset(a.time)),
      lat: a.lat + (b.lat - a.lat) * share,
      lng: a.lng + (b.lng - a.lng) * share,
      km: entry.base + km[i] + (km[i + 1] - km[i]) * share,
      gap: Math.min(ms - times[i], times[i + 1] - ms),
    };
  }
  return {
    days,
    byDate,
    km: base,
    /** Whether the film shows this date. A date without any records, between
     * others, belongs to the days around it; an excluded one does not. */
    shows: (date) =>
      byDate.has(date) ||
      (!known.has(date) &&
        date >= project.startDate &&
        date <= project.endDate &&
        days.length > 0),
    /** The recorded place at an instant; without route points on that day, a
     * visit, or the nearest recorded day. */
    at(ms, date) {
      const own = byDate.get(date);
      if (own?.day.trace.length) return onDay(own, ms);
      if (own?.visits.length) {
        const visit = own.visits.reduce((a, b) =>
          distanceInTime(b, ms) < distanceInTime(a, ms) ? b : a,
        );
        return {
          ms,
          date,
          time: visit.stop.arrival,
          lat: visit.stop.lat,
          lng: visit.stop.lng,
          km: null,
          gap: 0,
        };
      }
      let best = null;
      for (const entry of recorded) {
        const spot = onDay(entry, ms);
        if (!best || spot.gap < best.gap) best = spot;
      }
      return best;
    },
    /** Where the route comes closest to a position. When it passes there more
     * than once, the pass nearest to `ms` counts. */
    closest(position, ms) {
      let best = null;
      for (const entry of recorded) {
        const { trace } = entry.day;
        for (let i = 0; i < trace.length; i++) {
          // Latitude alone rules out most samples without trigonometry.
          if (Math.abs(trace[i].lat - position.lat) * 111 > NEAR_ROUTE_KM)
            continue;
          const away = haversineKm(trace[i], position);
          if (away > NEAR_ROUTE_KM) continue;
          const wait = Number.isFinite(ms)
              ? Math.abs(entry.times[i] - ms) / HOUR
              : 0,
            // Three kilometres weigh as much as an hour.
            score = away + wait * 3;
          if (!best || score < best.score)
            best = { score, entry, ms: entry.times[i] };
        }
      }
      return best && onDay(best.entry, best.ms);
    },
  };
}
const distanceInTime = (visit, ms) =>
  Math.max(visit.start - ms, ms - visit.end, 0);

/** Where on the route an item was taken, or why that is not known. */
function locate(item, map) {
  const ms = at(item.takenAt),
    timed = Number.isFinite(ms),
    positioned = hasPosition(item);
  if (!timed && !positioned) return { reason: "unknown" };
  if (positioned && (!timed || item.uncertain)) {
    const spot = map.closest(item, timed ? ms : NaN);
    if (spot) return { spot };
    if (!timed) return { reason: "outside" };
  }
  // The date of a file is a guess: another day than the trip says nothing.
  const away = {
      reason: item.uncertain && !positioned ? "unknown" : "outside",
    },
    date = item.takenAt.slice(0, 10);
  if (!map.shows(date)) return away;
  const spot = map.at(ms, date);
  if (!spot) return away;
  if (
    positioned &&
    haversineKm(spot, item) > CLOCK_DOUBT_KM + (spot.gap / HOUR) * GAP_KMH
  ) {
    // The camera's clock is wrong, or was never moved to the local time.
    const actual = map.closest(item, ms);
    if (actual) return { spot: actual };
  }
  return { spot: { ...spot, taken: ms } };
}

/** The visit a spot belongs to: the one it was taken in, else with `nearby` the
 * closest story stop within reach. */
function visitOf(item, spot, map, nearby) {
  const ms = spot.taken ?? spot.ms,
    index = map.days.findIndex(({ day }) => day.date === spot.date),
    around = map.days
      .slice(Math.max(0, index - 1), index + 2)
      .flatMap((entry) => entry.visits),
    away = (visit) =>
      hasPosition(item)
        ? haversineKm(visit.stop, item)
        : haversineKm(visit.stop, spot),
    during = around.filter(
      (visit) =>
        ms >= visit.start - VISIT_MARGIN && ms <= visit.end + VISIT_MARGIN,
    );
  if (during.length)
    return during.reduce((a, b) =>
      a.story !== b.story ? (a.story ? a : b) : away(b) < away(a) ? b : a,
    );
  if (!nearby) return null;
  let best = null;
  for (const visit of around) {
    const km = away(visit);
    if (!visit.story || km > NEAR_STOP_KM) continue;
    const score = km + distanceInTime(visit, ms) / (6 * MINUTE);
    if (!best || score < best.score) best = { visit, score };
  }
  return best?.visit ?? null;
}

const stopPlace = (visit) => ({
  place: { kind: "stop", stop: visit.stop.id, date: visit.date },
  order: visit.start,
});
const momentPlace = ({ ms, date, time, lat, lng, km }) => ({
  place: { kind: "moment", date, time, lat, lng },
  order: ms,
  km,
});
/** The place of a visit that is not a story stop: a moment during it. */
const visitMoment = (visit, spot) => {
  const ms = Math.min(visit.end, Math.max(visit.start, spot.ms));
  return momentPlace({
    ...spot,
    ms,
    date: visit.date,
    time: withOffset(ms, localOffset(visit.stop.arrival)),
    lat: visit.stop.lat,
    lng: visit.stop.lng,
  });
};

function chosenPlace(item, map, project) {
  const { place } = item;
  if (place.kind === "opening" || place.kind === "finale")
    return { place: { kind: place.kind }, order: at(item.takenAt) };
  if (place.kind === "moment") {
    const date = place.time.slice(0, 10),
      spot = map.shows(date) ? map.at(at(place.time), date) : null;
    return spot ? momentPlace(spot) : { place: null, reason: "outside" };
  }
  for (const entry of map.days)
    for (const visit of entry.visits)
      if (visit.stop.id === place.stop)
        return visit.story
          ? stopPlace(visit)
          : visitMoment(visit, {
              ms: visit.start,
              km: map.at(visit.start, visit.date)?.km ?? null,
            });
  // The stop exists on a day that is not in the film, or not at all any more.
  return project.days.some((day) =>
    day.stops.some((stop) => stop.id === place.stop),
  )
    ? { place: null, reason: "outside" }
    : null;
}
function automaticPlace(item, map, mode) {
  const { spot, reason } = locate(item, map);
  if (!spot)
    return reason === "unknown" && mode === "finale"
      ? { place: { kind: "finale" }, order: NaN }
      : { place: null, reason };
  const visit = visitOf(item, spot, map, mode !== "moments"),
    found = !visit
      ? momentPlace(spot)
      : visit.story
        ? stopPlace(visit)
        : visitMoment(visit, spot);
  return { ...found, taken: spot.taken ?? spot.ms };
}

/** Moments close to each other become one: a film that stops and starts every
 * few kilometres is restless. The car is then where the last of them was taken,
 * so no picture shows a place before the car has been there. */
function mergeMoments(entries, map) {
  const reach = Math.min(20, Math.max(1, map.km * 0.03)),
    moments = entries
      .filter((entry) => entry.place?.kind === "moment")
      .sort((a, b) => a.order - b.order || a.index - b.index);
  let first = null,
    group = [];
  const close = () => {
    // A moment the user picked stays exactly there.
    const shown =
      group.findLast((entry) => entry.item.place.kind === "moment") ??
      group.at(-1);
    for (const entry of group)
      Object.assign(entry, {
        place: shown.place,
        order: shown.order,
        group: `moment ${shown.place.time}`,
      });
  };
  for (const entry of moments) {
    const near =
      first &&
      first.place.date === entry.place.date &&
      (first.km !== null && entry.km !== null
        ? Math.abs(entry.km - first.km) <= reach
        : haversineKm(first.place, entry.place) <= reach);
    if (!near) {
      if (group.length) close();
      first = entry;
      group = [];
    }
    group.push(entry);
  }
  if (group.length) close();
}

/** Drops all but the best of several pictures of the same thing, taken within
 * seconds, and the moving part of live photos. */
function withoutDuplicates(entries) {
  const stem = ({ item }) => item.name.replace(/\.[^.]*$/, "").toLowerCase(),
    photos = new Set(
      entries.filter(({ item }) => item.kind === "photo").map(stem),
    ),
    kept = [];
  let burst = null;
  for (const entry of entries) {
    const { item } = entry;
    if (
      item.kind === "video" &&
      item.duration > 0 &&
      item.duration <= LIVE_PHOTO_SECONDS &&
      photos.has(stem(entry))
    ) {
      entry.reason = "duplicate";
      continue;
    }
    // Copied files share the date of the copy: a guess proves nothing.
    if (item.kind !== "photo" || item.uncertain || !item.takenAt) {
      kept.push(entry);
      continue;
    }
    if (burst && at(item.takenAt) - burst.start <= BURST) {
      // The last attempt is usually the one people were happy with.
      const better =
        item.width * item.height >=
        burst.entry.item.width * burst.entry.item.height;
      (better ? burst.entry : entry).reason = "duplicate";
      if (better) {
        kept[kept.indexOf(burst.entry)] = entry;
        burst.entry = entry;
      }
      continue;
    }
    burst = { start: at(item.takenAt), entry };
    kept.push(entry);
  }
  return kept;
}

/** The `count` entries that show the most different things: spread over time and
 * place, away from what is `shown` already, photos and videos in proportion. */
function mostVaried(entries, count, shown) {
  if (entries.length <= count) return new Set(entries);
  const all = [...entries, ...shown],
    times = all.map((entry) => entry.taken).filter(Number.isFinite),
    start = Math.min(...times),
    span = Math.max(...times) - start,
    positions = all.filter(({ item }) => hasPosition(item)),
    reach = Math.max(
      ...positions.map(({ item }) => haversineKm(item, positions[0].item)),
      0.05,
    ),
    when = (entry) =>
      span > 0 && Number.isFinite(entry.taken)
        ? (entry.taken - start) / span
        : all.indexOf(entry) / all.length,
    apart = (a, b) =>
      Math.abs(when(a) - when(b)) +
      (hasPosition(a.item) && hasPosition(b.item)
        ? 0.5 * Math.min(1, haversineKm(a.item, b.item) / reach)
        : 0),
    videos = entries.filter(({ item }) => item.kind === "video").length,
    wanted = { video: count, photo: count };
  if (videos && videos < entries.length && count > 1) {
    wanted.video = Math.min(
      count - 1,
      Math.max(1, Math.round((count * videos) / entries.length)),
    );
    wanted.photo = count - wanted.video;
  }
  const chosen = new Set();
  while (chosen.size < count) {
    const reference = [...shown, ...chosen];
    let best = null;
    for (const entry of entries) {
      if (chosen.has(entry) || !wanted[entry.item.kind]) continue;
      const score = reference.length
        ? Math.min(...reference.map((other) => apart(entry, other)))
        : // One picture alone comes from the middle of the visit; several start
          // with the first.
          -Math.abs(when(entry) - (count === 1 ? 0.5 : 0));
      if (!best || score > best.score + 1e-9) best = { entry, score };
    }
    if (!best) break;
    chosen.add(best.entry);
    wanted[best.entry.item.kind]--;
  }
  return chosen;
}

/** Every photo and video of the journey in film order, as `{ item, place,
 * included, reason }`.
 *
 * `place` is `{ kind: "stop", stop, date }` with the id of a story stop,
 * `{ kind: "moment", date, time, lat, lng }` for a point of the route on a day
 * of the film (the items of a cluster share the same one), `{ kind: "opening" }`,
 * `{ kind: "finale" }`, or null.
 *
 * `reason` says why it is or is not `included`:
 * - in the film: `auto`, or `chosen` when the user wants it or set its place;
 * - left out: `off` (by the user), `kind-off` (all photos or all videos),
 *   `missing` (no file in this browser), `outside` (not on a day or near the
 *   route of the film), `unknown` (neither time nor place), `duplicate` (one of
 *   several taken within seconds), `limit` (enough others at this place).
 *
 * `has` tells whether a file is available; by default the film's own source of
 * pictures answers. */
export function placeMedia(
  project,
  { has = (id) => mediaSource()?.has(id) ?? true } = {},
) {
  const media = projectMedia(project);
  if (!media.length) return [];
  const { settings } = project,
    map = journeyMap(project),
    entries = media.map((item, index) => {
      const chosen =
          item.place.kind === "auto" ? null : chosenPlace(item, map, project),
        found = chosen ?? automaticPlace(item, map, settings.mediaPlace);
      return {
        item,
        index,
        reason: null,
        taken: at(item.takenAt),
        ...found,
        chosen: !!chosen,
        group: found.place?.kind === "stop" ? found.place.stop : null,
      };
    });
  mergeMoments(entries, map);
  if (settings.mediaPlace === "finale")
    for (const entry of entries)
      if (entry.place && !entry.chosen) {
        // Chosen as if shown on the way, so that every place is represented.
        entry.order = entry.taken;
        entry.place = { kind: "finale" };
      }
  const groups = new Map();
  for (const entry of entries) {
    const { item } = entry;
    if (item.use === false) entry.reason = "off";
    else if (!settings[item.kind === "photo" ? "showPhotos" : "showVideos"])
      entry.reason = "kind-off";
    else if (!has(item.id)) entry.reason = "missing";
    else if (entry.place) {
      if (item.use === true || entry.chosen) entry.reason = "chosen";
      const group = groups.get(entry.group) ?? [];
      groups.set(entry.group, group);
      group.push(entry);
    }
  }
  const byTime = (a, b) => last(a.taken) - last(b.taken) || a.index - b.index;
  for (const [key, group] of groups) {
    group.sort(byTime);
    const shown = group.filter((entry) => entry.reason === "chosen"),
      automatic = withoutDuplicates(group.filter((entry) => !entry.reason)),
      picked =
        key === null
          ? new Set(automatic)
          : mostVaried(
              automatic,
              Math.max(0, settings.mediaPerStop - shown.length),
              shown,
            );
    for (const entry of automatic)
      entry.reason = picked.has(entry) ? "auto" : "limit";
  }
  const phase = { opening: 0, stop: 1, moment: 1, finale: 2 };
  return entries
    .sort(
      (a, b) =>
        (phase[a.place?.kind] ?? 3) - (phase[b.place?.kind] ?? 3) ||
        (a.place && b.place ? last(a.order) - last(b.order) : 0) ||
        byTime(a, b),
    )
    .map(({ item, place, reason }) => ({
      item,
      place,
      included: reason === "auto" || reason === "chosen",
      reason,
    }));
}

/** Minutes east of UTC on the traveller's clock, at a local time or an instant.
 * The journey's own records know it; exports that write everything in UTC do
 * not, and the time zone of this device or the sun's position has to do. */
function journeyOffset(days, ms, local, deviceOffset) {
  const recorded = days.filter((day) => day.trace.length || day.stops.length),
    stamps = (day) => [
      ...day.trace.map(({ time, lng }) => ({ time, lng })),
      ...day.stops.map(({ arrival, lng }) => ({ time: arrival, lng })),
    ],
    distance = (day) => Math.abs(Date.parse(`${day.date}T12:00:00Z`) - ms);
  let best = null;
  // The days next to that time are enough; a history can span years.
  for (const day of recorded
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, 3))
    for (const { time, lng } of stamps(day)) {
      const offset = localOffset(time),
        away = Math.abs(Date.parse(time) + (local ? offset * MINUTE : 0) - ms);
      if (!best || away < best.away) best = { away, offset, lng };
    }
  if (
    recorded.some((day) =>
      [day.trace[0]?.time, day.stops[0]?.arrival].some(
        (time) => time && !time.endsWith("Z"),
      ),
    )
  )
    return best.offset;
  const device = deviceOffset(ms),
    sun = best ? best.lng * 4 : device;
  return Math.abs(device - sun) <= 150 ? device : Math.round(sun / 60) * 60;
}
/** When an item was taken, as a timestamp of the journey, from what its file
 * says (see media-meta.js); null when that is not known. */
export function takenAt(
  meta,
  days,
  { deviceOffset = (ms) => -new Date(ms).getTimezoneOffset() } = {},
) {
  if (meta.local) {
    const ms = Date.parse(`${meta.local}Z`),
      offset = meta.offset ?? journeyOffset(days, ms, true, deviceOffset);
    return withOffset(ms - offset * MINUTE, offset);
  }
  return meta.utc === null
    ? null
    : withOffset(meta.utc, journeyOffset(days, meta.utc, false, deviceOffset));
}
/** The timestamp of a local time a person typed, on the journey's clock. */
export const journeyTime = (local, days) =>
  takenAt({ local, offset: null, utc: null }, days);
