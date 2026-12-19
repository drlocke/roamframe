/** Canvas-native closing composition shared by preview and video export. */
import { endingLayout } from "./trip-stats.js";
import { isNeutralStopName } from "./model.js";

const MONTHS = [
  "JANUARY",
  "FEBRUARY",
  "MARCH",
  "APRIL",
  "MAY",
  "JUNE",
  "JULY",
  "AUGUST",
  "SEPTEMBER",
  "OCTOBER",
  "NOVEMBER",
  "DECEMBER",
];
const cleanName = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ");
function calendarParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match || !MONTHS[+match[2] - 1]) return null;
  return { year: match[1], month: +match[2], day: match[3] };
}
/** Display source calendar dates without parsing them in the viewer's timezone. */
export function overviewDates(start, end) {
  const a = calendarParts(start),
    b = calendarParts(end);
  if (!a || !b) return "";
  const month = (p) => MONTHS[p.month - 1];
  if (start === end) return `${a.day} ${month(a)} ${a.year}`;
  if (a.year === b.year && a.month === b.month)
    return `${a.day}–${b.day} ${month(a)} ${a.year}`;
  if (a.year === b.year)
    return `${a.day} ${month(a)} — ${b.day} ${month(b)} ${b.year}`;
  return `${a.day} ${month(a)} ${a.year} — ${b.day} ${month(b)} ${b.year}`;
}

/** Endpoints are the story's named included places; no reverse-geocoding,
 * country guesses or inferred hotel bookings are introduced by the design. */
export function overviewContent(project, plan, stats) {
  const days = plan?.days || [],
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
    destination: custom || destination || title || "Your journey",
    dateRange: overviewDates(days[0]?.date, days.at(-1)?.date),
    distance: distanceMetric?.value ?? String(Math.round(stats.distance || 0)),
    distanceUnit: stats.distanceUnit,
    estimateLabel: "estimated",
    secondary: stats.metrics.filter((metric) => metric.key !== "distance"),
    samePlace: !custom && !!origin && origin === destination,
  };
}

function fittedLines(c, text, width, size, minSize, maxLines = 2) {
  const words = cleanName(text).split(" ");
  let rows = [];
  for (let fontSize = size; fontSize >= minSize; fontSize -= 1) {
    c.font = `400 ${fontSize}px Georgia,serif`;
    rows = [];
    let row = "";
    for (const word of words) {
      const next = row ? `${row} ${word}` : word;
      if (row && c.measureText(next).width > width) {
        rows.push(row);
        row = word;
      } else row = next;
    }
    if (row) rows.push(row);
    if (
      rows.length <= maxLines &&
      rows.every((line) => c.measureText(line).width <= width)
    )
      return { rows, size: fontSize };
  }
  // Extremely long unbroken names stay inside the composition, without
  // compressing their letter shapes or running off the exported frame.
  c.font = `400 ${minSize}px Georgia,serif`;
  const visible = rows.slice(0, maxLines);
  for (let i = 0; i < visible.length; i++) {
    let value = visible[i];
    const shortened = i === maxLines - 1 && rows.length > maxLines;
    while (
      value &&
      c.measureText(value + (shortened || value !== visible[i] ? "…" : ""))
        .width > width
    )
      value = value.slice(0, -1);
    visible[i] = value + (shortened || value !== visible[i] ? "…" : "");
  }
  return { rows: visible, size: minSize };
}
function fitText(c, text, width, size, minSize, weight = 500) {
  let value = size;
  do {
    c.font = `${weight} ${value}px Arial,sans-serif`;
    value -= 1;
  } while (c.measureText(text).width > width && value >= minSize);
  return value + 1;
}
function tracked(c, text, x, y, spacing) {
  c.save();
  // Modern Canvas can track a complete text run. Older engines keep the same
  // readable words at normal spacing rather than painting single characters.
  if ("letterSpacing" in c) c.letterSpacing = `${spacing}px`;
  c.fillText(text, x, y);
  c.restore();
}

function fade(c, x, y, width, height, start, end, color, opacity) {
  const gradient = c.createLinearGradient(0, start, 0, end);
  gradient.addColorStop(0, `${color},${opacity})`);
  gradient.addColorStop(1, `${color},0)`);
  c.fillStyle = gradient;
  c.fillRect(x, y, width, height);
}

export function drawOverview(c, plan, state, width, height, stats) {
  const opacity = Math.max(0, Math.min(1, state.statsOpacity || 0));
  if (!opacity) return;
  const { header, recap, map } = endingLayout(width, height),
    u = Math.min(width, height),
    content = overviewContent(plan.project, plan, stats),
    dark = ["satellite", "satellite-clean", "night"].includes(
      plan.project.settings.style,
    ),
    ink = dark ? "#fffdf5" : "#173b30",
    muted = dark ? "#d9e4d6" : "#5d7164",
    hairline = dark ? "rgba(231,236,217,.3)" : "rgba(46,79,60,.23)",
    base = dark ? "rgba(13,32,28" : "rgba(248,247,239",
    accent = plan.project.settings.routeColor || "#dc3545";
  c.save();
  c.globalAlpha = opacity;
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  // Edge fades belong to the composition, not opaque rectangular widgets.
  // They stop at the reserved map bounds, leaving every route point visible.
  fade(
    c,
    0,
    0,
    width,
    map.top,
    header.y + header.height * 0.9,
    map.top,
    base,
    0.99,
  );
  fade(
    c,
    0,
    map.bottom,
    width,
    height - map.bottom,
    recap.y,
    map.bottom,
    base,
    0.99,
  );

  const originSize = Math.min(u * 0.032, header.height * 0.18),
    originBaseline = header.y + originSize;
  c.fillStyle = muted;
  if (content.origin && !content.samePlace) {
    const textWidth = header.width - u * 0.075;
    fitText(c, content.origin, textWidth, originSize, originSize * 0.72, 500);
    c.fillText(content.origin, header.x, originBaseline, textWidth);
    const end = Math.min(
        header.x + c.measureText(content.origin).width + u * 0.023,
        header.x + header.width - u * 0.046,
      ),
      arrowY = originBaseline - originSize * 0.3,
      arrowWidth = u * 0.031;
    c.beginPath();
    c.moveTo(end, arrowY);
    c.lineTo(end + arrowWidth, arrowY);
    c.moveTo(end + arrowWidth - u * 0.007, arrowY - u * 0.005);
    c.lineTo(end + arrowWidth, arrowY);
    c.lineTo(end + arrowWidth - u * 0.007, arrowY + u * 0.005);
    c.strokeStyle = accent;
    c.lineWidth = Math.max(1, u * 0.0015);
    c.stroke();
  }
  const name = content.samePlace ? content.origin : content.destination,
    nameHeight = header.height * 0.58,
    target = Math.min(u * 0.069, nameHeight * 0.72),
    minName = Math.min(u * 0.043, nameHeight / 2.1),
    fitted = fittedLines(c, name, header.width, target, minName),
    nameTop = header.y + header.height * 0.25;
  c.font = `400 ${fitted.size}px Georgia,serif`;
  c.fillStyle = ink;
  const lineHeight = Math.min(
    fitted.size * 1.08,
    nameHeight / fitted.rows.length,
  );
  fitted.rows.forEach((line, i) =>
    c.fillText(line, header.x, nameTop + fitted.size * 0.88 + i * lineHeight),
  );

  const dateSize = Math.min(u * 0.022, header.height * 0.125),
    dateSpacing = u * 0.0016;
  c.font = `600 ${dateSize}px Arial,sans-serif`;
  c.fillStyle = muted;
  if (content.dateRange) {
    if (
      c.measureText(content.dateRange).width +
        dateSpacing * content.dateRange.length <=
      header.width
    )
      tracked(
        c,
        content.dateRange,
        header.x,
        header.y + header.height,
        dateSpacing,
      );
    else {
      fitText(
        c,
        content.dateRange,
        header.width,
        dateSize,
        dateSize * 0.7,
        600,
      );
      c.fillText(
        content.dateRange,
        header.x,
        header.y + header.height,
        header.width,
      );
    }
  }

  const heroSize = Math.min(u * 0.115, recap.height * 0.45),
    heroBaseline = recap.y + heroSize * 0.94;
  c.fillStyle = ink;
  fitText(
    c,
    content.distance,
    recap.width * 0.67,
    heroSize,
    heroSize * 0.6,
    700,
  );
  c.fillText(content.distance, recap.x, heroBaseline);
  const distanceWidth = c.measureText(content.distance).width,
    unitsX = recap.x + distanceWidth + u * 0.02,
    unitSize = Math.min(u * 0.035, heroSize * 0.32);
  c.font = `500 ${unitSize}px Arial,sans-serif`;
  c.fillStyle = ink;
  c.fillText(content.distanceUnit, unitsX, heroBaseline - unitSize * 0.55);
  c.font = `500 ${u * 0.022}px Arial,sans-serif`;
  c.fillStyle = muted;
  c.fillText(content.estimateLabel, unitsX, heroBaseline + u * 0.008);

  const ruleY = recap.y + recap.height * 0.64;
  c.beginPath();
  c.moveTo(recap.x, ruleY);
  c.lineTo(recap.x + recap.width, ruleY);
  c.strokeStyle = hairline;
  c.lineWidth = Math.max(1, u * 0.001);
  c.stroke();
  const column = recap.width / Math.max(1, content.secondary.length),
    statY = recap.y + recap.height * 0.88,
    numberSize = Math.min(u * 0.034, recap.height * 0.14),
    labelSize = Math.min(u * 0.024, numberSize * 0.7);
  content.secondary.forEach((metric, i) => {
    const x = recap.x + column * i;
    c.font = `600 ${numberSize}px Arial,sans-serif`;
    c.fillStyle = ink;
    c.fillText(metric.value, x, statY);
    const size = c.measureText(metric.value).width;
    c.font = `500 ${labelSize}px Arial,sans-serif`;
    c.fillStyle = muted;
    c.fillText(
      metric.label,
      x + size + u * 0.008,
      statY,
      column - size - u * 0.014,
    );
  });
  c.restore();
}
