/** Canvas-native closing composition shared by preview and video export. */
import { distanceByMode, endingLayout, MILES_PER_KM } from "./trip-stats.js";
import { isNeutralStopName } from "./model.js";
import {
  capitalDates,
  dateRange,
  estimatedWord,
  filmNumber,
  journeyWord,
  travelledText,
} from "./film-text.js";
import {
  drawCounting,
  drawMoved,
  drawVeil,
  entrance,
  filmColors,
  fitText,
  inReference,
  leftEdge,
  setFace,
  settle,
  textStyle,
  textWidth,
} from "./film-type.js";

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const cleanName = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ");
/** Display source calendar dates without parsing them in the viewer's timezone. */
export const overviewDates = (start, end, language = "en") =>
  capitalDates(start, end, language);

/** Endpoints are the story's named included places; no reverse-geocoding,
 * country guesses or inferred hotel bookings are introduced by the design. */
export function overviewContent(project, plan, stats) {
  const days = plan?.days || [],
    language = project.settings?.countryLanguage,
    named = days
      .flatMap((day) => day.storyStops || [])
      .map(({ stop }) => stop)
      .filter((stop) => cleanName(stop?.name) && !isNeutralStopName(stop.name)),
    origin = cleanName(named[0]?.name),
    destination = cleanName(named.at(-1)?.name),
    title = cleanName(project.title).replace(/^DEMO\s*[·:—-]?\s*/i, ""),
    // A title of the user's own replaces the departure → destination heading.
    custom = cleanName(project.settings?.endingTitle),
    distanceMetric = stats.metrics.find((metric) => metric.key === "distance");
  return {
    origin: custom ? "" : origin,
    destination: custom || destination || title || journeyWord(language),
    dateRange: overviewDates(days[0]?.date, days.at(-1)?.date, language),
    distance: distanceMetric?.value ?? String(Math.round(stats.distance || 0)),
    distanceUnit: stats.distanceUnit,
    estimateLabel: estimatedWord(language),
    secondary: stats.metrics.filter((metric) => metric.key !== "distance"),
    samePlace: !custom && !!origin && origin === destination,
  };
}
/** "640 km by plane · 120 km by train", when the recorded travel says so. */
export function travelledContent(plan, unit) {
  const { settings } = plan.project;
  if (settings.showModes === false) return "";
  return distanceByMode(plan)
    .slice(0, 2)
    .map(({ mode, km }) =>
      travelledText(
        mode,
        `${filmNumber(unit === "mi" ? km * MILES_PER_KM : km, settings.countryLanguage)} ${unit}`,
        settings.countryLanguage,
      ),
    )
    .join(" · ");
}

/** The least time the finished recap stands still before the film ends. */
const REST = 1.2;
/** Seconds the numbers take to count up, out of what the recap has. */
export function countSeconds(plan) {
  const { settings } = plan.project,
    shown =
      plan.outro -
      plan.endingZoomDuration +
      (plan.film ? (settings.recapSeconds ?? 0) : 0);
  return clamp(shown - REST, 0.35, 0.9);
}
/** The number shown `share` of the way through counting up to `text`. Large
 * numbers begin at their own length, so no digit is added on the way. */
export function countedFigure(text, share, language) {
  const digits = text.replace(/\D/g, ""),
    final = Number(digits),
    first = digits.length > 2 ? 10 ** (digits.length - 1) : 0;
  return share >= 1
    ? text
    : filmNumber(final - (final - first) * (1 - share) ** 3, language);
}

const layouts = new WeakMap();
/** The composition of one film and shape, in reference units. */
function overviewLayout(c, plan, width, height, stats) {
  const key = `${width.toFixed(1)}x${height.toFixed(1)}`,
    cached = layouts.get(plan);
  if (cached?.key === key && cached.stats === stats) return cached;
  const { settings } = plan.project,
    style = textStyle(settings),
    { header, recap, map } = endingLayout(width, height),
    content = overviewContent(plan.project, plan, stats),
    travelled = travelledContent(plan, content.distanceUnit),
    // The header is set from its last line upwards: the dates keep their place
    // above the map, the name grows into the room that is left.
    dates = style.detail.caps
      ? content.dateRange
      : dateRange(
          plan.days[0]?.date,
          plan.days.at(-1)?.date,
          settings.countryLanguage,
        ),
    dateBase = header.y + header.height,
    dateFit = fitText(c, dates || " ", style.detail, {
      width: header.width,
      size: Math.min(style.sizes.detail, header.height * 0.16),
      min: 16,
      lines: 1,
    }),
    nameBase = dates
      ? dateBase - dateFit.height - Math.min(34, header.height * 0.165)
      : dateBase,
    originSize = content.origin && !content.samePlace ? 34 : 0,
    originCap = originSize * style.label.cap,
    room = nameBase - header.y - (originSize ? originCap + 24 : 0),
    name = fitText(
      c,
      content.samePlace ? content.origin : content.destination,
      style.headline,
      {
        width: header.width,
        height: room,
        size: style.sizes.name[0],
        min: style.sizes.name[1] * 0.8,
        lines: originSize ? 2 : 3,
      },
    ),
    leading = name.size * style.headline.leading,
    nameFirst = nameBase - (name.rows.length - 1) * leading,
    heroSize = Math.min(126, recap.height * 0.46),
    heroBase = recap.y + heroSize * 0.94,
    unitSize = Math.min(38, heroSize * 0.32),
    heroEdge = leftEdge(c, style.figure, heroSize, content.distance[0]),
    heroWidth = textWidth(c, style.figure, heroSize, content.distance),
    ruleY = recap.y + recap.height * (travelled ? 0.7 : 0.645),
    column = recap.width / Math.max(1, content.secondary.length),
    numberSize = Math.min(40, recap.height * 0.16),
    labelSize = numberSize * 0.68;
  const value = {
    key,
    stats,
    style,
    colors: filmColors(settings),
    header,
    recap,
    map,
    dates,
    dateBase,
    dateSize: dateFit.size,
    name,
    leading,
    nameFirst,
    nameTop: nameFirst - name.size * style.headline.cap,
    origin: originSize
      ? {
          text: fitText(c, content.origin, style.label, {
            width: header.width - 90,
            size: originSize,
            min: 26,
            lines: 1,
          }),
          baseline: nameFirst - name.size * style.headline.cap - 24,
        }
      : null,
    hero: {
      text: content.distance,
      size: heroSize,
      baseline: heroBase,
      x: recap.x + heroEdge,
      width: heroWidth,
      unit: content.distanceUnit,
      unitSize,
      unitX: recap.x + heroEdge + heroWidth + 20,
      estimate: content.estimateLabel,
    },
    travelled: travelled
      ? {
          fit: fitText(c, travelled, style.label, {
            width: recap.width,
            size: 25,
            min: 19,
            lines: 1,
          }),
          baseline: heroBase + (ruleY - heroBase) * 0.62,
        }
      : null,
    ruleY,
    numberSize,
    labelSize,
    statBase: recap.y + recap.height * (travelled ? 0.92 : 0.89),
    metrics: content.secondary.map((metric, i) => ({
      ...metric,
      x: recap.x + column * i,
      width: textWidth(c, style.figure, numberSize, metric.value),
      labelWidth: textWidth(c, style.label, labelSize, metric.label),
    })),
  };
  layouts.set(plan, value);
  return value;
}

export function drawOverview(context, plan, state, width, height, stats) {
  const opacity = clamp(state.statsOpacity || 0, 0, 1);
  if (!opacity) return;
  inReference(context, width, height, (c, W, H) =>
    paintOverview(c, plan, state, W, H, opacity, stats),
  );
}

function paintOverview(c, plan, state, width, height, opacity, stats) {
  const { settings } = plan.project,
    layout = overviewLayout(c, plan, width, height, stats),
    { style, colors, header, recap, map, hero } = layout,
    // Seconds since the camera came to rest on the whole journey.
    elapsed = state.time - plan.duration + plan.outro - plan.endingZoomDuration,
    counting = settings.statsMotion === "count",
    count = countSeconds(plan),
    share = counting && elapsed < count ? elapsed / count : 1,
    // Without counting the whole composition fades in as one picture.
    motion =
      settings.textMotion === "rise" && counting
        ? "rise"
        : counting && settings.textMotion === "fade"
          ? "fade"
          : "none",
    pace = count / 0.4,
    line = (turn, y, tall, paint) => {
      const frame =
        motion === "none"
          ? { alpha: 1, shift: 0 }
          : entrance(motion, elapsed - turn * pace, 0.3 * pace, 18);
      drawMoved(
        c,
        { x: 0, y: y - tall, width, height: tall * 1.7 },
        { alpha: Math.min(frame.alpha, opacity), shift: frame.shift },
        paint,
      );
    };
  // Edge fades belong to the composition, not opaque rectangular widgets.
  // They stop at the reserved map bounds, leaving every route point visible.
  c.save();
  c.globalAlpha = opacity;
  drawVeil(
    c,
    width,
    height,
    header.y + header.height * 0.93,
    map.top,
    colors.base,
    0.985,
  );
  drawVeil(c, width, height, recap.y - 6, map.bottom, colors.base, 0.985);
  c.restore();

  const { origin, name } = layout;
  if (origin)
    line(0, origin.baseline, 40, (c) => {
      const [text] = origin.text.rows,
        { size } = origin.text;
      setFace(c, style.label, size);
      c.fillStyle = colors.muted;
      c.fillText(text, header.x, origin.baseline);
      const x = header.x + c.measureText(text).width + 24,
        y = origin.baseline - size * 0.31;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 34, y);
      c.moveTo(x + 26, y - 6);
      c.lineTo(x + 34, y);
      c.lineTo(x + 26, y + 6);
      c.strokeStyle = colors.accent;
      c.lineWidth = 2;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.stroke();
    });
  name.rows.forEach((row, i) => {
    const y = layout.nameFirst + i * layout.leading;
    line(0.04 + i * 0.03, y, name.size, (c) => {
      const x = header.x + leftEdge(c, style.headline, name.size, row);
      c.fillStyle = colors.ink;
      c.fillText(row, x, y);
    });
  });
  if (layout.dates)
    line(0.09, layout.dateBase, 34, (c) => {
      setFace(c, style.detail, layout.dateSize);
      c.fillStyle = colors.muted;
      c.fillText(layout.dates, header.x, layout.dateBase);
    });

  line(0, hero.baseline, hero.size, (c) => {
    const text = countedFigure(hero.text, share, settings.countryLanguage);
    c.fillStyle = colors.ink;
    drawCounting(
      c,
      style.figure,
      hero.size,
      text,
      hero.text,
      hero.x,
      hero.baseline,
    );
    setFace(c, style.label, hero.unitSize);
    c.fillStyle = colors.ink;
    c.fillText(hero.unit, hero.unitX, hero.baseline - 33);
    setFace(c, style.label, 24);
    c.fillStyle = colors.muted;
    c.fillText(hero.estimate, hero.unitX, hero.baseline);
  });
  if (layout.travelled)
    line(0.06, layout.travelled.baseline, 30, (c) => {
      setFace(c, style.label, layout.travelled.fit.size);
      c.fillStyle = colors.muted;
      c.fillText(
        layout.travelled.fit.rows[0],
        recap.x,
        layout.travelled.baseline,
      );
    });
  const grown =
    motion === "none" ? 1 : settle((elapsed - 0.05 * pace) / (0.42 * pace));
  c.save();
  c.globalAlpha = opacity;
  c.fillStyle = colors.hairline;
  c.fillRect(recap.x, layout.ruleY - 0.75, recap.width * grown, 1.5);
  c.restore();
  layout.metrics.forEach((metric, i) =>
    line(0.08 + i * 0.04, layout.statBase, 44, (c) => {
      const text = countedFigure(metric.value, share, settings.countryLanguage);
      c.fillStyle = colors.ink;
      drawCounting(
        c,
        style.figure,
        layout.numberSize,
        text,
        metric.value,
        metric.x,
        layout.statBase,
      );
      setFace(c, style.label, layout.labelSize);
      c.fillStyle = colors.muted;
      c.fillText(metric.label, metric.x + metric.width + 11, layout.statBase);
    }),
  );
}
