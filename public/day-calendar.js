/** The calendar of the import and the editor: which days hold records, how much
 * was recorded on each of them, and the chosen from–to range.
 *
 * Only days with records can be chosen. Everything is computed in the browser
 * from the parsed days; nothing here changes them.
 */
import { activityIndex, haversineKm, withoutSpikes } from "./journey.js";
import { locale, number, t, tn } from "./i18n.js";

/** Up to this many recorded days, the whole file is selected to begin with.
 * A longer history starts without a selection, so that years of records are
 * never evaluated by accident. */
export const PRESELECT_DAYS = 31;
/** A recorded day never looks empty, however quiet it was. */
export const MIN_LEVEL = 0.08;

const DAY_MS = 86400000;
const toMs = (date) => Date.parse(`${date}T00:00:00Z`);
const toDate = (ms) => new Date(ms).toISOString().slice(0, 10);
export const shiftDate = (date, days) => toDate(toMs(date) + days * DAY_MS);

/** A full day by distance and by visits. The busiest day of the file sets the
 * scale within these bounds: a flight counts as a long day on the road instead
 * of flattening all others, and a walk around the block never looks busy. */
const FULL_KM = { min: 50, max: 800 };
const FULL_VISITS = { min: 4, max: 10 };
function scale(values, { min, max }) {
  const full = Math.min(max, Math.max(min, ...values));
  return (value) => Math.min(1, value / full);
}

/** Distance, visits, travel modes and a 0–1 activity level for every day.
 * The level combines distance and visits, relative to the busiest days. */
export function summarizeDays(days) {
  const summaries = days.map((day) => {
    const points = withoutSpikes(day.trace, activityIndex([day]));
    let km = 0;
    for (let i = 1; i < points.length; i++)
      km += haversineKm(points[i - 1], points[i]);
    return {
      date: day.date,
      km,
      // Neutral start and end markers are not places somebody visited.
      visits: day.stops.filter(
        (s) => s.name !== "Day start" && s.name !== "Day end",
      ).length,
      modes: [...new Set((day.activities ?? []).map((a) => a.mode))],
      level: 0,
    };
  });
  const distance = scale(
      summaries.map((s) => s.km),
      FULL_KM,
    ),
    visits = scale(
      summaries.map((s) => s.visits),
      FULL_VISITS,
    ),
    // Raw GPS histories hold no visits; there, distance alone fills the day.
    visitShare = summaries.some((s) => s.visits) ? 0.4 : 0;
  for (const s of summaries)
    // The square root keeps an ordinary day visible beside a long drive.
    s.level = Math.max(
      MIN_LEVEL,
      Math.sqrt(distance(s.km)) * (1 - visitShare) +
        visits(s.visits) * visitShare,
    );
  return summaries.sort((a, b) => a.date.localeCompare(b.date));
}

/** The range after a tap on `date`. `active` names the end being set. Setting
 * the first day moves on to the last one; a last day before the first swaps
 * the two, so the range is always in order. */
export function pickDay({ start, end, active }, date) {
  if (active === "end" && start)
    return date < start
      ? { start: date, end: start, active: "start" }
      : { start, end: date, active: "start" };
  return { start: date, end: end && end >= date ? end : date, active: "end" };
}

export const inRange = (date, { start, end }) =>
  !!start && date >= start && date <= end;

/** The range narrowed to its first and last recorded day. A range without any
 * records gives way to all days. */
export function snapRange(summaries, range) {
  const inside = summaries.filter((s) => inRange(s.date, range)),
    days = inside.length ? inside : summaries;
  return { start: days[0].date, end: days.at(-1).date };
}

/** What the chosen range contains. */
export function rangeTotals(summaries, range) {
  const chosen = summaries.filter((s) => inRange(s.date, range));
  return {
    days: chosen.length,
    km: chosen.reduce((sum, s) => sum + s.km, 0),
    visits: chosen.reduce((sum, s) => sum + s.visits, 0),
    emptyDays: range.start
      ? (toMs(range.end) - toMs(range.start)) / DAY_MS + 1 - chosen.length
      : 0,
  };
}

/** Months with records, in order: `{ month: "2026-09", days: 4 }`. */
export function recordedMonths(summaries) {
  const months = new Map();
  for (const { date } of summaries) {
    const month = date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  return [...months].map(([month, days]) => ({ month, days }));
}

/** The dates of one month, and how many cells precede it in a Monday week. */
export function monthDates(month) {
  const first = `${month}-01`,
    dates = [];
  for (let date = first; date.startsWith(month); date = shiftDate(date, 1))
    dates.push(date);
  return { lead: (new Date(toMs(first)).getUTCDay() + 6) % 7, dates };
}

/** One formatter per interface language, made when it is first needed. */
const format = (options) => {
  const made = {};
  return () =>
    (made[locale()] ??= new Intl.DateTimeFormat(locale(), {
      timeZone: "UTC",
      ...options,
    }));
};
const longDay = format({
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }),
  shortDay = format({
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }),
  monthName = format({ month: "short", year: "numeric" }),
  span = format({ day: "numeric", month: "short", year: "numeric" });
export const formatSpan = (start, end) =>
  start === end
    ? span().format(toMs(start))
    : span().formatRange(toMs(start), toMs(end));
const modeWord = (mode) =>
  ({
    drive: t("driving"),
    walk: t("walking"),
    cycle: t("cycling"),
    rail: t("train"),
    boat: t("boat"),
    flight: t("flight"),
    bus: t("bus"),
    motorcycle: t("motorcycle"),
    tram: t("tram"),
  })[mode] ?? mode;
export function formatDistance(km, units = "km") {
  const value = units === "mi" ? km * 0.621371 : km;
  return value < 1
    ? t("under 1 {units}", { units })
    : t("about {distance} {units}", {
        distance: number(Math.round(value)),
        units,
      });
}
export function describeDay(summary, units) {
  return [
    formatDistance(summary.km, units),
    tn(summary.visits, "{n} visit", "{n} visits"),
    summary.modes.map(modeWord).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function describeTotals(totals, units) {
  return [
    tn(totals.days, "{n} day", "{n} days"),
    formatDistance(totals.km, units),
    tn(totals.visits, "{n} visit", "{n} visits"),
    totals.emptyDays
      ? tn(
          totals.emptyDays,
          "{n} day without records skipped",
          "{n} days without records skipped",
        )
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Fill `root` with a copy of the calendar template and connect it. `onChange`
 * runs whenever the range changes, with the range and its totals. */
export function dayCalendar(root, { onChange = () => {} } = {}) {
  root.replaceChildren(
    document.querySelector("#calendarTemplate").content.cloneNode(true),
  );
  const $ = (selector) => root.querySelector(selector),
    grid = $("[data-calendar-days]"),
    select = $("[data-calendar-month]"),
    detail = $("[data-calendar-detail]"),
    ends = [...root.querySelectorAll("[data-range-end]")],
    noRange = { start: "", end: "", active: "start" };
  let summaries = [],
    byDate = new Map(),
    months = [],
    month = "",
    range = noRange,
    units = "km";

  const cells = () => [...grid.querySelectorAll("button[data-date]")];
  const cell = (date) => grid.querySelector(`button[data-date="${date}"]`);

  function showDetail(date) {
    const summary = byDate.get(date);
    detail.textContent = summary
      ? `${shortDay().format(toMs(date))}: ${describeDay(summary, units)}`
      : t("Tap a day to see what was recorded.");
  }
  function paintRange() {
    for (const button of cells()) {
      const { date } = button.dataset,
        chosen = inRange(date, range);
      button.classList.toggle("in-range", chosen);
      button.classList.toggle(
        "range-end",
        chosen && (date === range.start || date === range.end),
      );
      if (!button.disabled) button.setAttribute("aria-pressed", chosen);
    }
    for (const button of ends) {
      const date = range[button.dataset.rangeEnd];
      button.setAttribute(
        "aria-pressed",
        range.active === button.dataset.rangeEnd,
      );
      button.querySelector("strong").textContent = date
        ? shortDay().format(toMs(date))
        : t("Choose a day");
    }
  }
  /** One day per month is in the tab order; arrow keys reach the others. */
  function setTabStop(date) {
    for (const button of cells())
      button.tabIndex = button.dataset.date === date ? 0 : -1;
  }
  function showMonth(next) {
    month = next;
    select.value = month;
    const index = months.findIndex((m) => m.month === month);
    $("[data-calendar-prev]").disabled = index <= 0;
    $("[data-calendar-next]").disabled = index >= months.length - 1;
    $("[data-range-month]").disabled = index < 0;
    const { lead, dates } = monthDates(month);
    grid.replaceChildren(
      ...dates.map((date, i) => {
        const button = document.createElement("button"),
          summary = byDate.get(date);
        button.type = "button";
        button.className = "calendar-day";
        button.dataset.date = date;
        button.textContent = String(i + 1);
        if (i === 0) button.style.gridColumnStart = String(lead + 1);
        button.disabled = !summary;
        if (summary) button.style.setProperty("--level", summary.level);
        button.setAttribute(
          "aria-label",
          `${longDay().format(toMs(date))}, ${summary ? describeDay(summary, units) : t("no records")}`,
        );
        return button;
      }),
    );
    const recorded = dates.filter((date) => byDate.has(date));
    setTabStop(
      recorded.find((date) => date === range.start || date === range.end) ??
        recorded[0],
    );
    paintRange();
  }
  function setRange(next) {
    range = next;
    paintRange();
    onChange({ ...range }, rangeTotals(summaries, range));
  }
  function focusDay(date) {
    if (!byDate.has(date)) return;
    if (!date.startsWith(month)) showMonth(date.slice(0, 7));
    setTabStop(date);
    cell(date).focus();
  }
  const stepMonth = (step) => {
    const next = months[months.findIndex((m) => m.month === month) + step];
    if (next) showMonth(next.month);
  };

  $("[data-calendar-prev]").onclick = () => stepMonth(-1);
  $("[data-calendar-next]").onclick = () => stepMonth(1);
  select.onchange = () => showMonth(select.value);
  for (const button of ends)
    button.onclick = () => {
      const active = button.dataset.rangeEnd;
      // There is no last day to set before a first one is chosen.
      setRange({ ...range, active: range.start ? active : "start" });
      const date = range[range.active];
      if (date) showMonth(date.slice(0, 7));
    };
  $("[data-range-month]").onclick = () => {
    const dates = summaries
      .map((s) => s.date)
      .filter((date) => date.startsWith(month));
    setRange({ start: dates[0], end: dates.at(-1), active: "start" });
  };
  $("[data-range-all]").onclick = () =>
    setRange({
      start: summaries[0].date,
      end: summaries.at(-1).date,
      active: "start",
    });
  grid.onclick = (event) => {
    const date = event.target.closest("button[data-date]")?.dataset.date;
    if (!byDate.has(date)) return;
    setTabStop(date);
    showDetail(date);
    setRange(pickDay(range, date));
  };
  for (const type of ["pointerover", "focusin"])
    grid.addEventListener(type, (event) => {
      const date = event.target.closest("button[data-date]")?.dataset.date;
      if (byDate.has(date)) showDetail(date);
    });
  grid.onkeydown = (event) => {
    const date = event.target.dataset.date;
    if (!byDate.has(date)) return;
    const dates = summaries.map((s) => s.date),
      index = dates.indexOf(date),
      targets = {
        ArrowLeft: () => dates[index - 1],
        ArrowRight: () => dates[index + 1],
        ArrowUp: () => dates.findLast((d) => d <= shiftDate(date, -7)),
        ArrowDown: () => dates.find((d) => d >= shiftDate(date, 7)),
        PageUp: () => dates.findLast((d) => d < `${month}-01`),
        PageDown: () => dates.find((d) => d > `${month}-31`),
      };
    if (!targets[event.key]) return;
    event.preventDefault();
    focusDay(targets[event.key]());
  };

  return {
    get range() {
      return { ...range };
    },
    /** Show these days. `options.range` is a range to start from, with its
     * `active` end; without one, a short history starts fully selected. */
    setDays(days, options = {}) {
      units = options.units ?? "km";
      summaries = summarizeDays(days);
      byDate = new Map(summaries.map((s) => [s.date, s]));
      months = recordedMonths(summaries);
      select.replaceChildren(
        ...months.map(({ month, days }) => {
          const option = document.createElement("option");
          option.value = month;
          option.textContent = `${monthName().format(toMs(`${month}-01`))} · ${tn(days, "{n} day", "{n} days")}`;
          return option;
        }),
      );
      if (options.range)
        range = {
          ...snapRange(summaries, options.range),
          active: options.range.active ?? "start",
        };
      else if (summaries.length <= PRESELECT_DAYS)
        range = {
          start: summaries[0].date,
          end: summaries.at(-1).date,
          active: "start",
        };
      else range = noRange;
      // A long history opens at its latest month: recent trips come first.
      showMonth(range[range.active]?.slice(0, 7) || months.at(-1).month);
      showDetail(null);
      setRange(range);
    },
    /** Choose a range from outside, and show where it begins. */
    select(next) {
      const { start, end } = snapRange(summaries, next);
      range = { start, end, active: "start" };
      showMonth(start.slice(0, 7));
      setRange(range);
    },
    /** Forget the days, including every date in the markup. */
    clear() {
      summaries = [];
      byDate = new Map();
      months = [];
      month = "";
      range = noRange;
      select.replaceChildren();
      grid.replaceChildren();
      showDetail(null);
      paintRange();
    },
  };
}
