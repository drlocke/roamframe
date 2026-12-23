/** Photos and videos as part of the film: which of them it shows, at which
 * point of the map's film, for how long, and how each comes and goes.
 *
 * Everything is decided here, once per film. The drawing code (film-layers.js)
 * only looks up what a moment needs, so preview and export cannot differ.
 *
 * Words used below: a *shot* is one photo or video on screen. A *block* is a
 * row of shots for which the map stands still once; it opens out of the map,
 * its shots give way to each other, and it closes into the map again. A shot's
 * seconds count from the middle of the change before it to the middle of the
 * change after it, as an editor counts them. */
import { frameState } from "./film-plan.js";
import { filmTimeline } from "./film-time.js";
import { isNeutralStopName } from "./model.js";
import { mediaSource } from "./media-source.js";
import { placeMedia } from "./media-match.js";

/** Shots are not shortened below this to make room for others. */
export const SHORTEST_SHOT = 0.7;
/** Shots the user insists on may get this short before one has to go. */
const SHORTEST_FORCED = 0.5;
/** At most this share of a film of fixed length goes to photos and videos;
 * somewhat more when the user insists on more of them than fit. */
export const MEDIA_SHARE = 0.65;
const FORCED_SHARE = 0.8;
/** Film added on top may use what the encoder's limit leaves. A film that is
 * itself close to that limit gives up to this share of it. */
const LONG_FILM_SHARE = 0.4;
/** Stops passed within this many seconds share one standstill, or within the
 * length of a long change. Between two separate ones the map would only
 * twitch. */
const SHARED_SECONDS = 0.45;
/** A change takes at most this share of the shots it joins. */
const CHANGE_SHARE = 0.4;
/** An instant before the ending, whose labels differ from the drive's. */
const BEFORE_ENDING = 1e-4;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const smooth = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

/** The photos and videos this film shows, in its order. Files this browser
 * does not have are left out here, before anything is timed. */
export function chosenMedia(project) {
  const source = mediaSource();
  if (!source || !project.media?.length) return [];
  return placeMedia(project).filter(
    ({ item, place, included }) => included && place && source.has(item.id),
  );
}

/* ---------- where on the map's film ---------- */

/** Map time at which the car is `progress` of the way through a day. */
function passTime(plan, day, progress) {
  let low = plan.intro,
    high = plan.duration - plan.outro;
  for (let i = 0; i < 32; i++) {
    const middle = (low + high) / 2,
      state = frameState(plan, middle);
    if (
      state.dayIndex > day.index ||
      (state.dayIndex === day.index && state.routeProgress >= progress - 1e-7)
    )
      high = middle;
    else low = middle;
  }
  return high;
}
/** Middle of the pause the film makes at a stop, or null. */
function pauseTime(plan, day, entry) {
  const segment = day.segments.find(
    (part) => part.type === "stop" && part.entries?.includes(entry),
  );
  return segment
    ? plan.intro + day.start + segment.start + segment.duration / 2
    : null;
}
/** Progress along a day's route at a moment, or at the recorded point nearest
 * to where a photo was taken around then. */
function momentProgress(day, { time, lat, lng }) {
  const count = day.coordinates.length;
  if (count < 2 || day.distanceKm <= 0) return 0;
  const at = Date.parse(time),
    timed = Number.isFinite(at) && day.hasValidTimes && day.timesOrdered;
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const squeeze = Math.cos((lat * Math.PI) / 180);
    let nearest = -1,
      best = Infinity;
    for (let i = 0; i < count; i++) {
      if (timed && Math.abs(day.times[i] - at) > 45 * 60000) continue;
      const [x, y] = day.coordinates[i],
        turn = (((x - lng + 540) % 360) + 360) % 360,
        distance = Math.hypot((turn - 180) * squeeze, y - lat);
      if (distance < best) {
        best = distance;
        nearest = i;
      }
    }
    // Around 5 km: further off, the recording knows better than the camera.
    if (nearest >= 0 && (best < 0.045 || !timed))
      return day.cumulative[nearest] / day.distanceKm;
  }
  if (!timed) return 0;
  let low = 0,
    high = count - 1;
  if (at <= day.times[0]) return 0;
  if (at >= day.times[high]) return 1;
  while (high - low > 1) {
    const middle = (low + high) >>> 1;
    if (day.times[middle] <= at) low = middle;
    else high = middle;
  }
  const span = day.times[high] - day.times[low],
    share = span > 0 ? (at - day.times[low]) / span : 0;
  return (
    (day.cumulative[low] +
      (day.cumulative[high] - day.cumulative[low]) * share) /
    day.distanceKm
  );
}
/** The name the film gives a place: that of its story stop, also for photos
 * taken during another visit there, such as the morning after a night. */
function placeName(plan, stop, entry) {
  const known = entry
    ? stop
    : (plan.days
        .flatMap((day) => day.storyStops)
        .map((item) => item.stop)
        .find(
          (other) =>
            Math.hypot(other.lat - stop.lat, other.lng - stop.lng) < 0.003 &&
            !isNeutralStopName(other.name),
        ) ?? stop);
  return isNeutralStopName(known.name) ? "" : known.name.trim();
}
/** `{ at, point, name, date }`: map time, marker and words of a place. */
function anchor(plan, place) {
  const ending = plan.duration - plan.outro,
    last = plan.outro > 0 ? ending - BEFORE_ENDING : ending,
    within = (time) => clamp(time, Math.min(plan.intro, last), last),
    dated = (day) => plan.days.find((candidate) => candidate.date === day);
  if (place.kind === "opening")
    return { at: 0, point: null, name: "", date: plan.days[0]?.date ?? null };
  if (place.kind === "finale")
    return {
      at: last,
      point: null,
      name: "",
      date: plan.days.at(-1)?.date ?? null,
    };
  if (place.kind === "stop") {
    const id = place.stop?.id ?? place.stop,
      has = (day) => day?.stops.find((stop) => stop.id === id),
      day = has(dated(place.date)) ? dated(place.date) : plan.days.find(has);
    if (!day) return null;
    const stop = has(day),
      entry = day.storyStops.find((item) => item.stop === stop),
      at = entry
        ? (pauseTime(plan, day, entry) ?? entry.time)
        : passTime(
            plan,
            day,
            momentProgress(day, {
              time: stop.arrival,
              lat: stop.lat,
              lng: stop.lng,
            }),
          );
    return {
      at: within(at),
      point: { lat: stop.lat, lng: stop.lng },
      name: placeName(plan, stop, entry),
      date: day.date,
    };
  }
  const day = dated(place.date) ?? dated(place.time?.slice(0, 10));
  if (!day) return null;
  return {
    at: within(passTime(plan, day, momentProgress(day, place))),
    // The car itself is the marker of a moment on the road.
    point: null,
    // A moment at a place the film knows carries its name.
    name: Number.isFinite(place.lat)
      ? placeName(plan, { lat: place.lat, lng: place.lng, name: "" })
      : "",
    date: day.date,
  };
}

/* ---------- words ---------- */

const LOCALES = { en: "en-GB", de: "de-DE", "pt-BR": "pt-BR" };
/** A calendar date in the film's language, never in the viewer's time zone. */
export function mediaDate(date, language) {
  const value = Date.parse(`${date}T12:00:00Z`);
  return Number.isNaN(value)
    ? ""
    : new Intl.DateTimeFormat(LOCALES[language] ?? "en-GB", {
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      }).format(value);
}
/** What is written on a shot: its own caption, or what the settings ask for. */
export function mediaWords(item, where, settings) {
  const own = item.caption?.trim();
  if (own) return { title: own, detail: "" };
  const kind = settings.mediaText,
    name = kind.includes("place") ? where.name : "",
    date = kind.includes("date")
      ? mediaDate(
          item.takenAt?.slice(0, 10) ?? where.date,
          settings.countryLanguage,
        )
      : "";
  return name ? { title: name, detail: date } : { title: date, detail: "" };
}

/* ---------- how long ---------- */

/** Length of the change `name` between shots of these seconds. */
const changeSeconds = (name, settings, ...shots) =>
  name === "cut"
    ? 0
    : Math.min(
        settings.mediaTransitionSeconds,
        ...shots.map((seconds) => seconds * CHANGE_SHARE),
      );
/** Seconds the map takes to come to rest for a block. A picture that grows out
 * of its marker waits until the car has all but reached it: with a ramp twice
 * as long as the change, less than a tenth of a second of driving is left. */
function rampSeconds(name, change, settings) {
  const own =
    name === "cut"
      ? 0.4
      : name === "pin" || name === "circle"
        ? change * 2
        : change * 1.6;
  return Math.max(own, settings.mediaCamera === "closeup" ? 1.5 : 0.35);
}
/** The seconds a shot wants. A video never runs past its end: it also plays
 * during the changes around it. */
function wantedSeconds(item, settings) {
  if (item.kind !== "video") return item.seconds ?? settings.photoSeconds;
  const wanted = item.seconds ?? settings.videoSeconds,
    left = item.duration > 0 ? item.duration - item.trim : Infinity,
    change = changeSeconds("", settings, wanted);
  return clamp(left - change, Math.min(SHORTEST_FORCED, wanted), wanted);
}
/** Whether the user picked this one: it is only left out as a last resort. */
const insisted = ({ item }) => item.use === true || item.place?.kind !== "auto";

/** The shots of a film with their place on its map time. */
function castShots(plan, entries) {
  const { settings } = plan.project;
  return entries
    .map((entry, order) => {
      const where = anchor(plan, entry.place);
      return (
        where && {
          entry,
          item: entry.item,
          kind: entry.place.kind,
          where,
          order,
          wanted: wantedSeconds(entry.item, settings),
          insisted: insisted(entry),
        }
      );
    })
    .filter(Boolean)
    .sort((a, b) => a.where.at - b.where.at || a.order - b.order);
}
/** Rows of shots that share a standstill. */
function castBlocks(shots, settings) {
  const blocks = [],
    shared = Math.max(SHARED_SECONDS, settings.mediaTransitionSeconds * 0.9);
  for (const shot of shots) {
    const block = blocks.at(-1);
    if (block && shot.where.at - block.shots[0].where.at < shared)
      block.shots.push(shot);
    else blocks.push({ shots: [shot] });
  }
  // The later place decides: a picture never shows where the car is yet to go.
  for (const block of blocks) block.at = block.shots.at(-1).where.at;
  return blocks;
}

/** Puts blocks on the film's clock. `seconds` gives each shot's length and
 * `others` are further inserts (titles), which keep their own time. Only an
 * opening title does not wait for the opening pictures: it lies over them. */
function arrange(plan, shots, others, seconds) {
  const { settings } = plan.project,
    blocks = castBlocks(shots, settings),
    opening = blocks[0]?.at <= 1e-6 ? blocks[0] : null,
    over = opening ? others.filter((insert) => insert.at <= 1e-6) : [],
    title = over.reduce((sum, insert) => sum + insert.hold, 0),
    enter = (shot) => shot.item.transition ?? settings.mediaTransition,
    between = (shot) => shot.item.transition ?? settings.mediaBetween;
  for (const block of blocks) {
    let lengths = block.shots.map(seconds);
    const total = lengths.reduce((sum, value) => sum + value, 0);
    if (block === opening && total < title)
      lengths = lengths.map((value) => (value * title) / total);
    const opens = block.at > 1e-6,
      closes = block.at < plan.duration - 1e-6;
    block.lengths = lengths;
    // Change before each shot, plus the one after the last. A film may begin
    // or end with a picture; nothing opens or closes there.
    block.changes = block.shots.map((shot, i) => {
      const name = i ? between(shot) : opens ? enter(shot) : "cut";
      return {
        name,
        seconds: i
          ? changeSeconds(name, settings, lengths[i - 1], lengths[i])
          : changeSeconds(name, settings, lengths[0]),
      };
    });
    const last = closes ? enter(block.shots.at(-1)) : "cut";
    block.changes.push({
      name: last,
      seconds: changeSeconds(last, settings, lengths.at(-1)),
    });
    block.length =
      lengths.reduce((sum, value) => sum + value, 0) +
      (block.changes[0].seconds + block.changes.at(-1).seconds) / 2;
    block.insert = {
      at: block.at,
      hold: 0,
      ramp: Math.max(
        rampSeconds(block.changes[0].name, block.changes[0].seconds, settings),
        rampSeconds(last, block.changes.at(-1).seconds, settings),
      ),
      block,
    };
  }
  const inserts = [
    ...others.filter((insert) => !over.includes(insert)),
    ...blocks.map((block) => block.insert),
  ];
  // How long the map takes to stop depends on its neighbours, not on how long
  // it then waits; so the first pass finds the ramps and the second the holds.
  for (const { slow, inserts: row } of filmTimeline(plan.duration, inserts)
    .stops)
    row.forEach((insert, i) => {
      const { block } = insert;
      if (!block) return;
      const entrance = block.changes[0].seconds,
        exit = block.changes.at(-1).seconds;
      // The picture covers the map just as the map comes to rest, and starts
      // to go just as the map moves on.
      block.lead = i ? 0 : Math.min(entrance, slow / 2);
      insert.hold = Math.max(
        0,
        block.length - block.lead - (i === row.length - 1 ? exit : 0),
      );
    });
  const timeline = filmTimeline(plan.duration, inserts);
  let start = 0;
  for (const insert of over) {
    insert.start = start;
    start = insert.end = start + insert.hold;
  }
  if (opening) opening.titled = over.length > 0;
  return { blocks, timeline };
}

/** Which shot to leave out next: from the place with the most of them, and
 * among equals the one closest to its neighbours, so what stays is spread
 * evenly over the journey. */
function nextToDrop(shots, any = false) {
  const free = shots.filter((shot) => any || !shot.insisted);
  if (!free.length) return null;
  const places = new Map();
  for (const shot of free) {
    const key = shot.where.at.toFixed(3);
    places.set(key, [...(places.get(key) ?? []), shot]);
  }
  const most = Math.max(...[...places.values()].map((row) => row.length));
  if (most > 1) {
    const row = [...places.values()].filter((r) => r.length === most).at(-1);
    return row[Math.floor(row.length / 2)];
  }
  let choice = free[0],
    closest = Infinity;
  for (const shot of free) {
    const i = shots.indexOf(shot),
      before = shots[i - 1]?.where.at ?? -Infinity,
      after = shots[i + 1]?.where.at ?? Infinity,
      room = Math.min(shot.where.at - before, after - shot.where.at);
    if (room < closest) {
      closest = room;
      choice = shot;
    }
  }
  return choice;
}

/** Shortens the shots evenly, then leaves some out, until they add at most
 * `limit` seconds to the film. */
function fit(plan, shots, others, limits) {
  const base = filmTimeline(plan.duration, others).duration,
    added = (row, seconds) =>
      arrange(plan, row, others, seconds).timeline.duration - base,
    floor = (shot, shortest) => Math.min(shot.wanted, shortest);
  let row = [...shots];
  const settle = (shortest, limit) => {
    const at = (share) => (shot) =>
      floor(shot, shortest) + (shot.wanted - floor(shot, shortest)) * share;
    if (added(row, at(1)) <= limit) return at(1);
    if (added(row, at(0)) > limit) return null;
    let low = 0,
      high = 1;
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (added(row, at(middle)) <= limit) low = middle;
      else high = middle;
    }
    return at(low);
  };
  for (;;) {
    let seconds = settle(SHORTEST_SHOT, limits.usual);
    const drop = seconds ? null : nextToDrop(row);
    if (!seconds && !drop) {
      seconds = settle(SHORTEST_FORCED, limits.forced);
      if (!seconds) {
        const last = nextToDrop(row, true);
        if (!last) return { shots: [], seconds: () => 0, added: 0 };
        row = row.filter((shot) => shot !== last);
        continue;
      }
    }
    if (seconds) {
      const lengths = new Map(row.map((shot) => [shot.item.id, seconds(shot)])),
        length = (shot) => lengths.get(shot.item.id);
      return { shots: row, seconds: length, added: added(row, length) };
    }
    row = row.filter((shot) => shot !== drop);
  }
}

/** Seconds the film's photos and videos may add, given what is in it. */
function limitsFor(plan, others, longest) {
  const { settings } = plan.project,
    length = filmTimeline(plan.duration, others).duration;
  if (settings.mediaTime === "within")
    return {
      usual: plan.duration * MEDIA_SHARE,
      forced: plan.duration * FORCED_SHARE,
    };
  const left = Math.max(0, longest - length);
  return {
    usual: Math.max(left, plan.duration * LONG_FILM_SHARE),
    forced: Math.max(left, plan.duration * FORCED_SHARE),
  };
}

/** Plans the film's photos and videos. `prepare(length)` plans the map's film
 * with another length; it is needed when photos and videos take their time out
 * of the film. `titles(plan)` gives the film's other inserts. */
export function planMedia(plan, entries, { prepare, titles, longest }) {
  let others = titles(plan);
  const cast = castShots(plan, entries),
    fitted = fit(plan, cast, others, limitsFor(plan, others, longest));
  let { shots, seconds } = fitted;
  const within = plan.project.settings.mediaTime === "within",
    length = filmTimeline(plan.duration, others).duration,
    target = within ? length : Math.min(longest, length + fitted.added);
  if (shots.length && length + fitted.added > target + 1e-6) {
    // The map gets the time that is left, and every place a new moment.
    plan = prepare(plan.duration - (length + fitted.added - target));
    others = titles(plan);
    shots = castShots(
      plan,
      shots.map((shot) => shot.entry),
    );
    // Fewer or more standstills fit the shorter film. Whatever that changes
    // is shared by the photos, so the film ends exactly on time.
    const lengths = new Map(shots.map((shot) => [shot.item.id, seconds(shot)])),
      elastic = shots.filter((shot) => shot.item.kind === "photo"),
      flexible = elastic.length ? elastic : shots;
    seconds = (shot) => lengths.get(shot.item.id);
    for (let i = 0; i < 40; i++) {
      const off =
        target - arrange(plan, shots, others, seconds).timeline.duration;
      if (Math.abs(off) < 1e-9) break;
      for (const shot of flexible)
        lengths.set(
          shot.item.id,
          Math.max(0.2, seconds(shot) + off / flexible.length),
        );
    }
  }
  const { blocks, timeline } = arrange(plan, shots, others, seconds),
    cues = blocks.flatMap((block, index) => blockCues(plan, block, index));
  cues.forEach((cue, order) => (cue.order = order));
  const shown = new Set(cues.map((cue) => cue.id));
  return {
    plan,
    timeline,
    cues,
    blocks: blocks.map(({ start, end, titled, cues: row }) => ({
      start,
      end,
      titled: !!titled,
      cues: row,
      // A title over the opening pictures is the only text there.
      words: titled ? [] : blockWords(row),
    })),
    media: {
      shown: cues.length,
      dropped: entries.length - cues.length,
      droppedIds: entries
        .map(({ item }) => item.id)
        .filter((id) => !shown.has(id)),
      // How much longer the film is, or how much of it they take.
      seconds: cues.reduce((sum, cue) => sum + cue.seconds, 0),
      shortened: shots.some((shot) => seconds(shot) < shot.wanted - 0.05),
    },
  };
}

/** A stable number from 0 to 1 for an item, for small variations. */
export function variation(id, salt = 0) {
  let hash = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++)
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

/** The film times and looks of a block's shots. */
function blockCues(plan, block, index) {
  const { settings } = plan.project,
    { insert, lengths, changes } = block;
  // Titles can share the standstill; then the block starts within it.
  block.start = insert.start - block.lead;
  block.end = block.start + block.length;
  let middle = block.start + changes[0].seconds / 2;
  block.cues = block.shots.map((shot, i) => {
    const { item, where } = shot,
      before = changes[i],
      after = changes[i + 1],
      from = middle;
    middle += lengths[i];
    return {
      id: item.id,
      item,
      kind: item.kind,
      place: shot.kind,
      block: index,
      index: i,
      first: i === 0,
      last: i === block.shots.length - 1,
      seconds: lengths[i],
      // Starts to come, is fully there, starts to go, is gone.
      start: from - before.seconds / 2,
      shown: from + before.seconds / 2,
      leave: middle - after.seconds / 2,
      end: middle + after.seconds / 2,
      enter: before,
      exit: after,
      style: item.style ?? settings.mediaStyle,
      fit: item.fit ?? settings.mediaFit,
      // Asked for by name, a full crop is kept even where it hides a lot.
      fitChosen: item.fit !== null && item.fit !== undefined,
      motion: settings.mediaMotion,
      point: where.point,
      words: mediaWords(item, where, settings),
    };
  });
  return block.cues;
}
/** Words that several shots in a row share stay in place across the changes
 * between them instead of blinking with every picture. */
function blockWords(cues) {
  const runs = [];
  for (const cue of cues) {
    const { title, detail } = cue.words,
      run = runs.at(-1);
    if (!title || cue.style === "polaroid") {
      runs.push(null);
      continue;
    }
    if (
      run &&
      run.title === title &&
      run.detail === detail &&
      run.style === cue.style
    ) {
      run.leave = cue.leave;
      run.end = cue.end;
    } else
      runs.push({
        title,
        detail,
        style: cue.style,
        start: cue.start,
        shown: cue.shown,
        leave: cue.leave,
        end: cue.end,
      });
  }
  return runs.filter(Boolean);
}
/** Opacity of a run of words: they come as their picture settles, and are gone
 * before it leaves. */
export function wordsOpacity(run, time) {
  const from = Math.max(run.start, run.shown - 0.06),
    lasts = Math.max(0.05, run.leave - from),
    rise = Math.min(0.3, lasts * 0.35),
    fall = Math.min(0.22, lasts * 0.3);
  return Math.min(
    smooth((time - from) / rise),
    smooth((run.leave - time) / fall),
  );
}

/* ---------- during the film ---------- */

/** The block on screen at film second `time`, or null. */
export const blockAt = (plan, time) =>
  plan.film?.blocks?.find(
    (block) => time >= block.start - 1e-9 && time < block.end - 1e-9,
  ) ?? null;

/** How far photos and videos have taken the map's place at a film time, from 0
 * to 1: what stands on the map leaves and returns with them. `titled` says that
 * the opening title stands on these pictures. */
export function mediaPresence(plan, time) {
  const block = blockAt(plan, time);
  if (!block) return null;
  const first = block.cues[0],
    last = block.cues.at(-1),
    share = (from, to) =>
      to > from ? clamp((time - from) / (to - from), 0, 1) : 1,
    amount = Math.min(
      share(first.start, first.shown),
      1 - (time > last.leave ? share(last.leave, last.end) : 0),
    );
  return {
    cover: amount * amount * (3 - 2 * amount),
    titled: block.titled,
  };
}

/** How far the camera has moved in on the place of a block, 0 to 1. It closes
 * in while the map comes to rest and widens again as the drive goes on. */
export function closeUpAmount(plan, time) {
  let amount = 0;
  for (const stop of plan.film.timeline.stops) {
    const blocks = stop.inserts.filter((insert) => insert.block);
    if (!blocks.length || stop.at <= 0) continue;
    const from = stop.start - stop.slow,
      to = stop.end + stop.rise;
    if (time <= from || time >= to) continue;
    amount = Math.max(
      amount,
      Math.min(
        stop.slow > 0 ? smooth((time - from) / stop.slow) : 1,
        stop.rise > 0 ? smooth((to - time) / stop.rise) : 1,
      ),
    );
  }
  return amount;
}

/** Film second at which photo or video `id` is fully visible, or null when the
 * film does not show it. */
export const mediaStart = (plan, id) =>
  plan.film?.cues?.find((cue) => cue.id === id)?.shown ?? null;
