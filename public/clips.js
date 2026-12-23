/** One film as several files: cut into parts, or one clip for every day. Pure
 * functions; renderer.js turns what they return into files. */
import { filmDays } from "./model.js";
import { chapterStart } from "./film-plan.js";
import { storyTime } from "./film-story.js";

/** "Day 2 of 5" inside the film, in the language of its country names. */
const DAY_OF = Object.freeze({
  en: "Day {day} of {days}",
  de: "Tag {day} von {days}",
  "pt-BR": "Dia {day} de {days}",
});
const dayOf = (day, days, language) =>
  (DAY_OF[language] ?? DAY_OF.en).replace("{day}", day).replace("{days}", days);

/** What a cut costs at different places, and what an additional file costs. A
 * further file is worth it to cut between two days instead of within one. */
const COST = Object.freeze({
  day: 0,
  picture: 1.5,
  rest: 1.7,
  drive: 2.2,
  slowing: 3,
  recap: 200,
  inside: 1000,
  file: 1.3,
  short: 60,
  uneven: 0.6,
});
const CUT_STEP = 0.1;
/** Instagram takes no Story shorter than this. */
const SHORTEST_PART = 3;

/** Stretches of a film, each at most `limit` seconds long, that continue each
 * other frame by frame. Cuts fall between two days where possible, otherwise
 * where the car rests, and never into a photo or video, its transitions or the
 * recap. */
export function filmParts(plan, limit, fps = 30) {
  const length = plan.film.duration,
    frames = Math.round(length * fps);
  if (length <= limit + 0.5 / fps) return [{ from: 0, to: length }];
  const { timeline, cues = [], blocks = [] } = plan.film,
    spans = (list) =>
      list.filter(
        ({ start, end }) => Number.isFinite(start) && Number.isFinite(end),
      ),
    pictures = [
      ...spans(blocks),
      ...spans(cues),
      ...timeline.stops.flatMap((stop) => spans(stop.inserts)),
    ],
    slowing = timeline.stops.map(({ start, end, slow, rise }) => ({
      start: start - slow,
      end: end + rise,
    })),
    // A continuous film runs on its own clock and rests nowhere.
    rests = plan.clock
      ? []
      : plan.days.flatMap((day) =>
          day.segments
            .filter(({ type }) => type === "stop")
            .map(({ start, duration }) => {
              const at = plan.intro + day.start + start;
              return {
                start: storyTime(plan, at),
                end: storyTime(plan, at + duration, true),
              };
            }),
        ),
    recap = plan.outro ? storyTime(plan, plan.duration - plan.outro) : Infinity,
    // Half a frame of tolerance: cuts are rounded to whole frames.
    near = 0.5 / fps,
    within = (list, time) =>
      list.some(({ start, end }) => time > start + near && time < end - near),
    places = new Map();
  const offer = (time, cost) => {
    const frame = Math.round(time * fps),
      at = frame / fps;
    if (frame <= 0 || frame >= frames) return;
    const real = within(pictures, at)
      ? COST.inside
      : at > recap + near
        ? COST.recap
        : cost;
    places.set(frame, Math.min(real, places.get(frame) ?? Infinity));
  };
  for (let time = CUT_STEP; time < length; time += CUT_STEP)
    offer(
      time,
      within(slowing, time)
        ? COST.slowing
        : within(rests, time)
          ? COST.rest
          : COST.drive,
    );
  for (const { start, end } of pictures) {
    offer(start, COST.picture);
    offer(end, COST.picture);
  }
  for (const day of plan.days.slice(1))
    offer(storyTime(plan, chapterStart(plan, day.date)), COST.day);
  // The cheapest way through all possible cuts.
  const cuts = [[0, 0], ...places, [frames, 0]].sort((a, b) => a[0] - b[0]),
    ideal = length / Math.ceil(length / limit - 1e-9),
    best = [{ cost: 0, previous: -1 }];
  for (let i = 1; i < cuts.length; i++) {
    best[i] = { cost: Infinity, previous: -1 };
    for (let j = i - 1; j >= 0; j--) {
      const seconds = (cuts[i][0] - cuts[j][0]) / fps;
      if (seconds > limit + near) break;
      const cost =
        best[j].cost +
        cuts[i][1] +
        COST.file +
        (seconds < SHORTEST_PART - near ? COST.short : 0) +
        COST.uneven * ((seconds - ideal) / ideal) ** 2;
      if (cost < best[i].cost) best[i] = { cost, previous: j };
    }
  }
  const parts = [];
  for (let i = cuts.length - 1; i > 0; i = best[i].previous)
    parts.unshift({
      from: cuts[best[i].previous][0] / fps,
      to: i === cuts.length - 1 ? length : cuts[i][0] / fps,
    });
  return parts;
}

/** The day a photo or video belongs to, or null. */
function mediaDay({ place, takenAt, lat, lng }, days) {
  if (place?.kind === "stop")
    return days.find((day) => day.stops.some(({ id }) => id === place.stop));
  if (place?.kind === "opening") return days[0];
  if (place?.kind === "finale") return days.at(-1);
  const date = (place?.kind === "moment" ? place.time : takenAt)?.slice(0, 10);
  if (date) return days.find((day) => day.date === date);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // Without a time, the day that came closest to where it was taken.
  const squeeze = Math.cos((lat * Math.PI) / 180);
  let nearest = null,
    best = Infinity;
  for (const day of days)
    for (const point of [...day.stops, ...day.trace]) {
      const distance = Math.hypot((point.lng - lng) * squeeze, point.lat - lat);
      if (distance < best) {
        best = distance;
        nearest = day;
      }
    }
  return nearest;
}
/** The included days that have a route to draw. */
export const drawnDays = (project) =>
  filmDays(project).filter((day) => day.trace.length);

/** One journey for every included day with a route, in order:
 * `{ project, day, days, date, ending }`. Every clip has the film's length and
 * look and closes on its own day, so each can stand alone; the last one ends on
 * the whole journey (`ending`, see renderer.js) when the film has a closing. */
export function dayClips(project) {
  const days = drawnDays(project),
    count = days.length;
  if (count < 2)
    return days.map(({ date }) => ({
      project,
      day: 1,
      days: 1,
      date,
      ending: null,
    }));
  const { settings } = project,
    { openingText, countryLanguage } = settings,
    media = new Map(days.map((day) => [day, []]));
  for (const item of project.media ?? [])
    media.get(mediaDay(item, days))?.push(item);
  return days.map((day, index) => {
    const number = dayOf(index + 1, count, countryLanguage),
      // A card counting the days of its own clip would always say "Day 1".
      numbered = settings.dayCards === "day" && !settings.showCaptions;
    return {
      project: {
        ...project,
        startDate: day.date,
        endDate: day.date,
        days: [numbered ? { ...day, title: number } : day],
        settings: {
          ...settings,
          clips: "single",
          openingText: openingText ? `${openingText} · ${number}` : number,
          // A title for the whole journey does not fit the recap of one day.
          endingTitle: "",
          ...(numbered && { dayCards: "title" }),
        },
        ...(project.media && { media: media.get(day) }),
      },
      day: index + 1,
      days: count,
      date: day.date,
      ending: index === count - 1 && settings.outro ? project : null,
    };
  });
}

/** The files the settings ask for, ready for `exportClips` in renderer.js:
 * `{ project, from, to, ending, kind, number, count, date, seconds, suffix }`.
 * `seconds` is the length before photos and videos where only the film's own
 * planning knows more; `suffix` tells the files' names apart. */
export function plannedClips(project, plan) {
  const { clips, clipSeconds, fps } = project.settings;
  if (clips === "days") {
    const days = dayClips(project);
    if (days.length > 1)
      return days.map(({ day, days: count, ...clip }) => ({
        ...clip,
        kind: "day",
        number: day,
        count,
        seconds: project.settings.duration,
        suffix: `-day-${day}`,
      }));
  }
  const parts =
    clips === "parts"
      ? filmParts(plan, clipSeconds, fps)
      : [{ from: 0, to: plan.film.duration }];
  return parts.map((part, index) => ({
    ...part,
    project,
    ending: null,
    kind: parts.length > 1 ? "part" : "film",
    number: index + 1,
    count: parts.length,
    date: null,
    seconds: part.to - part.from,
    suffix: parts.length > 1 ? `-part-${index + 1}` : "",
  }));
}

/** Progress over all files, and how long the rest will take at the speed
 * measured so far. `weights` are the files' lengths in seconds. */
export function progressMeter(weights) {
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1,
    // Speed changes between a calm drive and a busy city: the recent past
    // counts half, the whole time the other half.
    samples = [];
  return {
    /** `fraction` of file `index` is done at `now` milliseconds. */
    update(index, fraction, now) {
      const done =
        weights.slice(0, index).reduce((sum, weight) => sum + weight, 0) +
        (weights[index] ?? 0) * Math.min(1, Math.max(0, fraction));
      if (!samples.length || now - samples.at(-1).now >= 250)
        samples.push({ now, done });
      while (samples.length > 60) samples.splice(1, 1);
      const first = samples[0],
        recent = samples[Math.max(0, samples.length - 25)],
        speed = (from) => (done - from.done) / Math.max(1, now - from.now),
        rate = (speed(first) + speed(recent)) / 2,
        enough = now - first.now >= 3000 && (done - first.done) / total >= 0.03;
      return {
        progress: Math.min(1, done / total),
        left: enough && rate > 0 ? (total - done) / rate / 1000 : null,
      };
    },
  };
}
/** Remaining seconds as a value that does not flicker: whole minutes, or
 * steps of five seconds, or 0 for "a few seconds". */
export function coarseSeconds(seconds) {
  if (seconds >= 55) return Math.max(1, Math.round(seconds / 60)) * 60;
  return seconds < 8 ? 0 : Math.max(10, Math.round(seconds / 5) * 5);
}
