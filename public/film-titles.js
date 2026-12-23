/** The film's titles: the opening, the day cards, the chapter text and the
 * distance counter. When each text appears is planned once per film, in film
 * seconds, so a frame only looks up what it shows. */
import { chapterStart } from "./film-plan.js";
import { isSatelliteStyle, mapCredits } from "./map-provider.js";
import { MAX_FILM_SECONDS } from "./model.js";
import { MILES_PER_KM, odometerReading } from "./trip-stats.js";
import {
  capitalDates,
  cardDate,
  dateRange,
  dayNumber,
  filmCapitals,
  shortDate,
  travelTime,
} from "./film-text.js";
import {
  drawFigure,
  drawMoved,
  drawVeil,
  entrance,
  figureWidth,
  filmColors,
  fitText,
  inReference,
  leftEdge,
  setFace,
  settle,
  smooth,
  textStyle,
  textWidth,
  textZone,
} from "./film-type.js";

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const clean = (value) =>
  String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
/** Titles nobody chose: they say nothing about the journey. */
const PLACEHOLDER_TITLES = new Set([
  "My new journey",
  "Meine neue Reise",
  "Minha nova viagem",
  "Untitled journey",
]);
/** A card appears, stays about a second and leaves. */
const ENTER = 0.45,
  STAY = 1,
  LEAVE = 0.35,
  // Cards following each other faster than this change their text in place.
  JOIN = 1.6,
  CHANGE = 0.36,
  // No text is shown for less than this; days in between are passed over.
  READABLE = 0.6,
  OPENING_LEAVE = 0.4;

/** Journeys handed over without the newer settings have no cards. */
const showsCards = ({ dayCards }) => !!dayCards && dayCards !== "none";
const filmClock = (state) => state.filmTime ?? state.time;
const filmSeconds = (plan) => plan.film?.duration ?? plan.duration;
const toFilm = (plan, time) =>
  plan.film ? plan.film.timeline.filmTime(time) : time;

/** The pauses the titles need: the map waits on its wide opening view while the
 * title stands, and on the finished recap when it is to stay longer. A film at
 * the encoder's limit gets its title over the moving map instead. */
export function titleInserts(plan) {
  const { settings } = plan.project,
    inserts = [];
  let room = Math.max(0, MAX_FILM_SECONDS - plan.duration);
  const add = (kind, at, seconds, ramp) => {
    const hold = Math.min(seconds, room);
    room -= hold;
    if (hold > 0) inserts.push({ kind, at, hold, ramp });
  };
  if (!plan.days.length) return inserts;
  // The opening zoom starts gently by itself; a film without one eases in.
  if (settings.showOpening)
    add("title", 0, settings.openingSeconds, plan.intro > 0 ? 0 : 0.5);
  if (plan.showStats && settings.recapSeconds > 0)
    add("recap", plan.duration, settings.recapSeconds, 0);
  return inserts;
}

/** Whether a text names a stop the film has yet to reach. */
function givesAway(text, plan) {
  const names = plan.days
      .flatMap((day) => day.stops)
      .map((stop) => clean(stop.name).split(/\s*[,·(]/)[0])
      .filter((name) => name.length > 2),
    escape = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return names.some(
    (name) =>
      name !== names[0] &&
      new RegExp(`(^|[^\\p{L}])${escape(name)}($|[^\\p{L}])`, "u").test(text),
  );
}
/** The opening's headline and the line of dates below it. Without a text of its
 * own it takes the journey's title, unless that would give the destination
 * away, and otherwise says when the journey was. */
export function openingContent(plan) {
  const { project, days } = plan,
    { settings } = project,
    language = settings.countryLanguage,
    start = days[0]?.date,
    end = days.at(-1)?.date,
    own = clean(settings.openingText),
    title = clean(project.title).replace(/^DEMO\s*[·:—-]?\s*/i, ""),
    usable = title && !PLACEHOLDER_TITLES.has(title) && !givesAway(title, plan),
    headline =
      own ||
      (usable
        ? title
        : travelTime(
            start,
            end,
            language,
            (plan.bounds.minLat + plan.bounds.maxLat) / 2,
          )),
    // A headline such as "June 2026" already names the year.
    options = { year: !!own || usable },
    dates = textStyle(settings).detail.caps ? capitalDates : dateRange;
  return { headline, dates: dates(start, end, language, options) };
}

/** Texts that follow each other, each `{ start, end, text }` in film seconds.
 * `joined` ones take over from the text before them in place. */
function cueList(entries, end, stay) {
  const kept = [];
  for (const entry of entries) {
    const previous = kept.at(-1);
    if (!entry.text || end - entry.start < READABLE) continue;
    if (previous && entry.start - previous.start < READABLE) continue;
    kept.push(entry);
  }
  return kept.map((entry, i) => {
    const next = kept[i + 1],
      until = next?.start ?? end,
      joins = !!next && (stay === Infinity || until - entry.start < JOIN),
      length = stay === Infinity ? stay : ENTER + stay + LEAVE;
    return {
      ...entry,
      end: joins ? until : Math.min(entry.start + length, until),
      joins,
      joined:
        i > 0 && (stay === Infinity || entry.start - kept[i - 1].start < JOIN),
    };
  });
}
/** Film seconds at which each included day begins. */
function dayStarts(plan) {
  const { settings } = plan.project,
    opening = settings.showOpening ? settings.openingSeconds + 0.1 : 0;
  return plan.days.map((day) =>
    Math.max(opening, toFilm(plan, chapterStart(plan, day.date))),
  );
}
const mainEnd = (plan) =>
  plan.outro > 0 ? toFilm(plan, plan.duration - plan.outro) : filmSeconds(plan);

/** The day cards of the film. A card whose day opens with photos or videos
 * waits until they have left the map. */
export function dayCards(plan) {
  const { settings } = plan.project,
    { dayCards: kind, countryLanguage: language } = settings;
  if (!showsCards(settings) || !plan.days.length) return [];
  const starts = dayStarts(plan),
    end = mainEnd(plan),
    pictures = (plan.film?.timeline.stops ?? []).filter((stop) =>
      stop.inserts.some(({ kind }) => kind !== "title" && kind !== "recap"),
    ),
    entries = plan.days.map((day, i) => {
      let start = starts[i];
      const limit = (starts[i + 1] ?? end) - READABLE;
      for (const stop of pictures)
        if (start < stop.end && start + ENTER + 0.4 > stop.start)
          if (stop.end < limit) start = stop.end;
      return {
        start,
        index: i,
        text:
          kind === "day"
            ? dayNumber(i + 1, language)
            : // Chapter text already shows the title: the card gives the date.
              (kind === "title" &&
                !settings.showCaptions &&
                clean(day.title)) ||
              cardDate(day.date, language),
      };
    });
  return cueList(entries, end, STAY);
}
/** The chapter text of the film: each day's title or caption, all day long. */
export function chapterCues(plan, field) {
  const { settings } = plan.project;
  if (!settings.showCaptions) return [];
  const starts = dayStarts(plan);
  // Without an opening title the first chapter is there from the start.
  if (!settings.showOpening && starts.length) starts[0] = 0;
  const entries = plan.days.map((day, i) => ({
      start: starts[i],
      index: i,
      text: clean(day[field]),
    })),
    end = mainEnd(plan) + (plan.outro > 0 ? LEAVE : 0);
  // A day without text ends the one before it.
  const cues = cueList(
    entries.filter(({ text }) => text),
    end,
    Infinity,
  );
  return cues.map((cue, i) => {
    const following = entries[cue.index + 1],
      gap = following && !following.text;
    if (cues[i - 1] && !entries[cue.index - 1]?.text) cue.joined = false;
    return gap ? { ...cue, end: following.start, joins: false } : cue;
  });
}

/** Which texts of `cues` the film shows at `t`, and how. `presence` belongs to
 * what stays while joined texts change: their background. */
export function cueFrame(cues, t, motion) {
  const shown = [];
  let presence = 0;
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i],
      next = cues[i + 1],
      change = (cue) => Math.min(CHANGE, (cue.end - cue.start) * 0.5),
      after = cue.joins ? change(next) : 0;
    if (t < cue.start) break;
    if (t >= cue.end + after) continue;
    const length = cue.end - cue.start,
      enter = Math.min(ENTER, length * 0.45),
      leave = Math.min(LEAVE, length * 0.35),
      cut = motion === "none",
      arriving = cue.joined
        ? cut
          ? { alpha: 1, shift: 0 }
          : {
              alpha: smooth(((t - cue.start) / change(cue) - 0.15) / 0.85),
              shift: 0,
            }
        : entrance(motion, t - cue.start, enter),
      leaving = cut
        ? t < cue.end
          ? 1
          : 0
        : cue.joins
          ? 1 - smooth((t - cue.end) / after / 0.85)
          : 1 - smooth((t - cue.end + leave) / leave),
      alpha = Math.min(arriving.alpha, leaving);
    presence = Math.max(
      presence,
      Math.min(
        cue.joined ? 1 : arriving.alpha,
        cue.joins && t < cue.end + after ? 1 : leaving,
      ),
    );
    if (alpha > 0) shown.push({ cue, alpha, shift: arriving.shift });
  }
  return { shown, presence };
}

/** Road-map credits stand below the recap's heading, for the whole film where
 * the film has no recap: the opening then moves to the lower part. */
const creditOnTop = (plan) => {
  const { settings } = plan.project;
  return (
    settings.showCredits !== false &&
    !isSatelliteStyle(settings.style) &&
    (!!mapCredits(settings.style) || plan.roadFilled) &&
    plan.outro < 2
  );
};

const layouts = new WeakMap();
/** Everything the titles of a film need, measured once per film and shape. */
function titleLayout(c, plan, width, height) {
  const key = `${width.toFixed(1)}x${height.toFixed(1)}`,
    cached = layouts.get(plan);
  if (cached?.key === key) return cached;
  const { settings } = plan.project,
    language = settings.countryLanguage,
    style = textStyle(settings),
    { sizes } = style,
    zone = textZone(width, height),
    value = {
      key,
      zone,
      style,
      colors: filmColors(settings),
      opening: null,
      cards: dayCards(plan),
      titles: chapterCues(plan, "title"),
      captions: chapterCues(plan, "caption"),
      odometer: null,
    };
  // The lower part is stacked from the bottom: counter, caption, day card.
  let bottom = zone.bottom;
  if (settings.showOdometer && plan.days.length) {
    const unit = settings.units === "mi" ? "mi" : "km",
      size = sizes.text,
      total =
        plan.days.reduce((sum, day) => sum + day.travelKm, 0) *
        (unit === "mi" ? MILES_PER_KM : 1),
      digits = String(Math.ceil(total)).replace(/\d/g, "8"),
      date = (text) =>
        style.detail.caps ? filmCapitals(text, language) : text;
    value.odometer = {
      unit,
      date,
      baseline: bottom,
      size,
      dateSize: style.detail.caps ? sizes.detail * 0.92 : size * 0.94,
      dateWidth: 0,
      numberWidth: figureWidth(
        c,
        style.figure,
        size,
        Number(digits).toLocaleString("en-US"),
      ),
      unitWidth: textWidth(c, style.label, size * 0.86, unit),
    };
    for (const day of plan.days)
      value.odometer.dateWidth = Math.max(
        value.odometer.dateWidth,
        textWidth(
          c,
          style.detail,
          value.odometer.dateSize,
          date(shortDate(day.date, language)),
        ),
      );
    bottom -= size + 40;
  }
  const column = Math.min(zone.width, 980),
    fitAll = (cues, face, size, min) => {
      let tallest = 0;
      for (const cue of cues) {
        cue.fit = fitText(c, cue.text, face, {
          width: column,
          size,
          min,
          lines: 2,
        });
        tallest = Math.max(tallest, cue.fit.height);
      }
      return tallest;
    };
  value.captionBase = bottom;
  value.captionTallest = fitAll(
    value.captions,
    style.text,
    sizes.text,
    sizes.text * 0.86,
  );
  if (value.captions.length) bottom -= value.captionTallest + 46;
  value.cardBase = bottom;
  value.cardTallest = fitAll(value.cards, style.headline, ...sizes.card);
  // "Day 3" becomes "Day 4": only the number changes.
  if (settings.dayCards === "day" && value.cards.length) {
    const first = value.cards[0];
    value.cardPrefix = first.text.replace(/[\d.,]+$/, "");
    value.prefixWidth = textWidth(
      c,
      style.headline,
      first.fit.size,
      value.cardPrefix,
    );
  }
  value.titleTallest = fitAll(value.titles, style.headline, ...sizes.chapter);
  if (settings.showOpening && plan.days.length) {
    const content = openingContent(plan),
      low = creditOnTop(plan),
      dateSize = sizes.detail,
      below = content.dates ? sizes.gap + dateSize * style.detail.cap : 0,
      above = style.headline.weight === 400 ? 34 : 0,
      room = (height > width * 1.2 ? 0.25 : 0.27) * height - above - below,
      fit = fitText(c, content.headline, style.headline, {
        width: zone.width,
        height: room,
        size: sizes.opening[0],
        min: sizes.opening[1],
        lines: 4,
      }),
      total = above + fit.height + below,
      top = low ? zone.bottom - total : zone.top;
    value.opening = {
      ...content,
      fit,
      low,
      top,
      rule: above > 0,
      first: top + above + fit.size * style.headline.cap,
      bottom: top + total,
      dateSize,
    };
  }
  layouts.set(plan, value);
  return value;
}

/** Where the first line stands when the last one stands at `baseline`. */
const lastRowAt = (baseline, { rows, size }, face) =>
  baseline - (rows.length - 1) * size * face.leading;
function drawRows(c, face, fit, x, baseline, color) {
  const { rows, size } = fit;
  setFace(c, face, size);
  c.fillStyle = color;
  rows.forEach((row, i) =>
    c.fillText(row, x, baseline + i * size * face.leading),
  );
}

function drawOpening(c, plan, layout, t, cover, width) {
  const { settings } = plan.project,
    { opening, zone, style, colors } = layout,
    length = settings.openingSeconds;
  if (!opening || t >= length) return;
  const motion = settings.textMotion,
    leave = 1 - smooth((t - length + OPENING_LEAVE) / OPENING_LEAVE),
    away = motion === "none" ? 1 : leave,
    pace = Math.min(1, length / 1.8),
    // A film that fades in shows its title once there is something to see.
    begin = settings.filmStart === "none" ? 0.08 : 0.35,
    visible = (1 - cover) * away,
    shift = motion === "rise" ? -10 * (1 - leave) : 0;
  let turn = 0;
  const line = (y, tall, paint, stagger = 0.09) => {
    const at = begin + turn * pace,
      frame =
        motion === "none"
          ? { alpha: 1, shift: 0 }
          : entrance(motion, t - at, 0.58 * pace);
    turn += stagger;
    drawMoved(
      c,
      { x: 0, y: y - tall, width, height: tall * 1.6 },
      { alpha: frame.alpha * visible, shift: frame.shift + shift },
      paint,
    );
  };
  const { fit } = opening,
    face = style.headline;
  if (opening.rule)
    line(opening.top + 4, 8, (c) => {
      const grown = motion === "none" ? 1 : settle((t - begin) / (0.7 * pace));
      c.fillStyle = colors.accent;
      c.fillRect(zone.x, opening.top, 64 * grown, 4);
    });
  fit.rows.forEach((row, i) =>
    line(opening.first + i * fit.size * face.leading, fit.size * 1.1, (c) => {
      setFace(c, face, fit.size);
      c.fillStyle = colors.ink;
      c.fillText(
        row,
        zone.x + leftEdge(c, face, fit.size, row),
        opening.first + i * fit.size * face.leading,
      );
    }),
  );
  if (opening.dates)
    line(opening.bottom, opening.dateSize * 1.3, (c) => {
      setFace(c, style.detail, opening.dateSize);
      c.fillStyle = colors.muted;
      c.fillText(opening.dates, zone.x, opening.bottom);
    });
}

function drawCards(c, plan, layout, t, cover) {
  const { cards, cardTallest, cardBase, zone, style, colors } = layout;
  if (!cards.length || cover >= 1) return;
  const { shown, presence } = cueFrame(
    cards,
    t,
    plan.project.settings.textMotion,
  );
  if (!shown.length && !presence) return;
  const face = style.headline,
    tallest = cardTallest,
    shift = shown.length === 1 && !shown[0].cue.joined ? shown[0].shift : 0;
  const area = (size, height) => ({
      x: 0,
      y: cardBase - height - size,
      width: zone.x * 2 + zone.width,
      height: height + size * 2,
    }),
    prefix = layout.cardPrefix;
  if (prefix)
    drawMoved(
      c,
      area(cards[0].fit.size, tallest),
      { alpha: presence * (1 - cover), shift },
      (c) => {
        setFace(c, face, cards[0].fit.size);
        c.fillStyle = colors.ink;
        c.fillText(prefix, zone.x, cardBase);
      },
    );
  for (const { cue, alpha, shift } of shown)
    drawMoved(
      c,
      area(cue.fit.size, tallest),
      { alpha: alpha * (1 - cover), shift },
      (c) =>
        prefix
          ? drawRows(
              c,
              face,
              { ...cue.fit, rows: [cue.text.slice(prefix.length)] },
              zone.x + layout.prefixWidth,
              cardBase,
              colors.ink,
            )
          : drawRows(
              c,
              face,
              cue.fit,
              zone.x,
              cardBase -
                (cue.fit.rows.length - 1) * cue.fit.size * face.leading,
              colors.ink,
            ),
    );
}

/** Draws the titles above the map: the opening and the day cards. Where photos
 * and videos cover the map they make room. */
export function drawTitles(canvas, plan, state) {
  if (state.phase === "empty") return;
  const { settings } = plan.project;
  if (!settings.showOpening && !showsCards(settings)) return;
  const context = canvas.getContext("2d"),
    t = filmClock(state),
    cover = clamp(state.media?.cover ?? 0, 0, 1);
  if (cover >= 1) return;
  inReference(context, canvas.width, canvas.height, (c, width, height) => {
    const layout = titleLayout(c, plan, width, height);
    drawCards(c, plan, layout, t, cover);
    drawOpening(c, plan, layout, t, cover, width);
  });
}

/** How solid the veil behind the titles is: enough for text on fresh snow, and
 * thinner on the pale maps, which are a quiet background by themselves. */
const VEIL = {
  dark: { top: 0.92, bottom: 0.8 },
  light: { top: 0.94, bottom: 0.76 },
};
/** One veil for several texts at the same edge: it reaches behind the furthest
 * one, and glides there as that text appears instead of darkening twice. */
function sharedVeil(texts) {
  let edge = 0,
    alpha = 0;
  for (const text of texts) {
    if (!text || text.alpha <= 0) continue;
    const most = Math.max(alpha, text.alpha);
    edge = alpha ? edge + (text.edge - edge) * (text.alpha / most) : text.edge;
    alpha = most;
  }
  return { edge, alpha };
}
const openingAlpha = (plan, t) => {
  const { showOpening, openingSeconds } = plan.project.settings;
  return showOpening
    ? 1 - smooth((t - openingSeconds + OPENING_LEAVE) / OPENING_LEAVE)
    : 0;
};
/** The counter waits for the opening and leaves before the recap arrives. */
function odometerAlpha(plan, state, t) {
  const { settings } = plan.project,
    leaving =
      plan.showStats && plan.outro > 0
        ? smooth(
            (state.time - plan.duration + plan.outro) /
              Math.max(0.01, plan.endingZoomDuration * 0.6),
          )
        : 0;
  return (
    (settings.showOpening ? smooth((t - settings.openingSeconds) / 0.4) : 1) *
    (1 - Math.max(leaving, state.statsOpacity ?? 0))
  );
}

/** Draws what belongs to the map itself: the veils behind all titles, which
 * must stay below the map's credits, the chapter text and the counter. */
export function drawChapter(context, plan, state, canvasWidth, canvasHeight) {
  const { settings } = plan.project;
  if (
    !settings.showCaptions &&
    !settings.showOdometer &&
    !settings.showOpening &&
    !showsCards(settings)
  )
    return;
  const t = filmClock(state),
    motion = settings.textMotion === "none" ? "none" : "fade";
  inReference(context, canvasWidth, canvasHeight, (c, width, height) => {
    const layout = titleLayout(c, plan, width, height),
      { zone, style, colors, opening, odometer } = layout,
      titles = cueFrame(layout.titles, t, motion),
      captions = cueFrame(layout.captions, t, motion),
      cards = cueFrame(layout.cards, t, motion),
      counter = odometer ? odometerAlpha(plan, state, t) : 0,
      reach = height > width * 1.2 ? 250 : 150,
      solid = colors.dark ? VEIL.dark : VEIL.light,
      openingText = opening && {
        edge: opening.low ? opening.top : opening.bottom,
        alpha: openingAlpha(plan, t),
      },
      top = sharedVeil([
        {
          edge: zone.top + layout.titleTallest,
          alpha: titles.presence,
        },
        !opening?.low && openingText,
      ]),
      bottom = sharedVeil([
        odometer && {
          edge: odometer.baseline - odometer.size,
          alpha: counter,
        },
        {
          edge: layout.captionBase - layout.captionTallest,
          alpha: captions.presence,
        },
        {
          edge: layout.cardBase - layout.cardTallest,
          alpha: cards.presence,
        },
        opening?.low && openingText,
      ]),
      veil = (from, to, alpha, opacity) => {
        if (alpha <= 0) return;
        c.save();
        c.globalAlpha = alpha;
        drawVeil(c, width, height, from, to, colors.base, opacity);
        c.restore();
      };
    veil(top.edge, top.edge + reach, top.alpha, solid.top);
    veil(bottom.edge, bottom.edge - reach, bottom.alpha, solid.bottom);
    const texts = (shown, face, tallest, baseline) => {
      for (const { cue, alpha } of shown)
        drawMoved(
          c,
          {
            x: 0,
            y: baseline(cue) - cue.fit.size * 1.2,
            width,
            height: tallest + cue.fit.size * 1.8,
          },
          { alpha },
          (c) => drawRows(c, face, cue.fit, zone.x, baseline(cue), colors.ink),
        );
    };
    texts(
      titles.shown,
      style.headline,
      layout.titleTallest,
      (cue) => zone.top + cue.fit.size * style.headline.cap,
    );
    texts(captions.shown, style.text, layout.captionTallest, (cue) =>
      lastRowAt(layout.captionBase, cue.fit, style.text),
    );
    if (counter > 0) drawOdometer(c, plan, state, layout, counter);
  });
}

/** The counter: the date on the left, the distance growing towards it, so the
 * unit and the digits keep their places for the whole film. */
function drawOdometer(c, plan, state, layout, alpha) {
  const { odometer, zone, style, colors } = layout,
    reading = odometerReading(plan, state);
  if (!reading) return;
  const { baseline, size, dateSize, dateWidth, numberWidth, unitWidth } =
      odometer,
    gap = 22,
    width = dateWidth + gap * 2 + numberWidth + size * 0.3 + unitWidth,
    top = baseline - size * style.figure.cap,
    numberEnd = zone.x + dateWidth + gap * 2 + numberWidth;
  drawMoved(
    c,
    { x: zone.x - 10, y: top - 20, width: width + 20, height: size + 40 },
    { alpha },
    (c) => {
      setFace(c, style.detail, dateSize);
      c.fillStyle = colors.muted;
      c.fillText(odometer.date(reading.date), zone.x, baseline);
      c.fillStyle = colors.hairline;
      c.fillRect(zone.x + dateWidth + gap - 1, top - 4, 2, baseline - top + 8);
      c.fillStyle = colors.ink;
      drawFigure(
        c,
        style.figure,
        size,
        reading.distance,
        numberEnd - figureWidth(c, style.figure, size, reading.distance),
        baseline,
      );
      setFace(c, style.label, size * 0.86);
      c.fillStyle = colors.muted;
      c.fillText(reading.unit, numberEnd + size * 0.3, baseline);
    },
  );
}
