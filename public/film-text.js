/** Words, dates and numbers inside the film, in the film's own language.
 *
 * The interface has its own language (see i18n.js). Whatever is drawn into the
 * video follows the setting `countryLanguage` instead, so a German editor can
 * make an English film. The names are kept here rather than asked from the
 * browser, whose wording changes between versions: a preview, an export and
 * the same export next year have to read alike. */
const WORDS = {
  en: {
    locale: "en-US",
    months: [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ],
    shortMonths: [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ],
    weekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    seasons: ["Winter", "Spring", "Summer", "Autumn"],
    counted: {
      days: ["day", "days"],
      places: ["place", "places"],
      nights: ["night", "nights"],
    },
    travelled: {
      flight: "{distance} by plane",
      rail: "{distance} by train",
      boat: "{distance} by boat",
    },
    estimated: "estimated",
    estimatedShort: "est.",
    journey: "Your journey",
    dayNumber: "Day {n}",
    date: (d, month) => `${d.day} ${month}`,
    odometer: (d, month) => `${month} ${d.day}`,
    card: (d, weekday, month) => `${weekday} ${d.day} ${month}`,
    year: (text, year) => `${text} ${year}`,
    sameMonth: (a, b, month) => `${a.day}–${b.day} ${month}`,
    range: (a, b) => `${a} – ${b}`,
  },
  de: {
    locale: "de-DE",
    months: [
      "Januar",
      "Februar",
      "März",
      "April",
      "Mai",
      "Juni",
      "Juli",
      "August",
      "September",
      "Oktober",
      "November",
      "Dezember",
    ],
    shortMonths: [
      "Jan.",
      "Feb.",
      "März",
      "Apr.",
      "Mai",
      "Juni",
      "Juli",
      "Aug.",
      "Sept.",
      "Okt.",
      "Nov.",
      "Dez.",
    ],
    weekdays: ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"],
    seasons: ["Winter", "Frühling", "Sommer", "Herbst"],
    counted: {
      days: ["Tag", "Tage"],
      places: ["Ort", "Orte"],
      nights: ["Nacht", "Nächte"],
    },
    travelled: {
      flight: "{distance} mit dem Flugzeug",
      rail: "{distance} mit der Bahn",
      boat: "{distance} mit dem Schiff",
    },
    estimated: "geschätzt",
    estimatedShort: "ca.",
    journey: "Deine Reise",
    dayNumber: "Tag {n}",
    date: (d, month) => `${d.day}. ${month}`,
    odometer: (d, month) => `${d.day}. ${month}`,
    card: (d, weekday, month) => `${weekday}, ${d.day}. ${month}`,
    year: (text, year) => `${text} ${year}`,
    sameMonth: (a, b, month) => `${a.day}.–${b.day}. ${month}`,
    range: (a, b) => `${a} – ${b}`,
  },
  "pt-BR": {
    locale: "pt-BR",
    months: [
      "janeiro",
      "fevereiro",
      "março",
      "abril",
      "maio",
      "junho",
      "julho",
      "agosto",
      "setembro",
      "outubro",
      "novembro",
      "dezembro",
    ],
    shortMonths: [
      "jan.",
      "fev.",
      "mar.",
      "abr.",
      "mai.",
      "jun.",
      "jul.",
      "ago.",
      "set.",
      "out.",
      "nov.",
      "dez.",
    ],
    weekdays: ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"],
    seasons: ["Inverno", "Primavera", "Verão", "Outono"],
    counted: {
      days: ["dia", "dias"],
      places: ["lugar", "lugares"],
      nights: ["noite", "noites"],
    },
    travelled: {
      flight: "{distance} de avião",
      rail: "{distance} de trem",
      boat: "{distance} de barco",
    },
    estimated: "estimados",
    estimatedShort: "est.",
    journey: "Sua viagem",
    dayNumber: "Dia {n}",
    date: (d, month) => `${d.day} de ${month}`,
    odometer: (d, month) => `${d.day} de ${month}`,
    card: (d, weekday, month) => `${weekday}, ${d.day} de ${month}`,
    year: (text, year) => `${text} de ${year}`,
    sameMonth: (a, b, month) =>
      `${a.day} ${b.day - a.day === 1 ? "e" : "a"} ${b.day} de ${month}`,
    range: (a, b) => `${a} a ${b}`,
  },
};
const words = (language) => WORDS[language] ?? WORDS.en;
const fill = (text, values) =>
  text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** A calendar date as written in the source, never shifted by a time zone. */
export function calendarDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match || +match[2] < 1 || +match[2] > 12) return null;
  return { year: +match[1], month: +match[2] - 1, day: +match[3] };
}
export const filmNumber = (value, language) =>
  Math.round(value).toLocaleString(words(language).locale);
/** Text in capitals by the rules of the film's language. */
export const filmCapitals = (text, language) =>
  text.toLocaleUpperCase(words(language).locale);
/** The word after a counted fact: "4" → "days". */
export function countedWord(key, n, language) {
  const [one, many] = words(language).counted[key];
  return n === 1 ? one : many;
}
export const estimatedWord = (language) => words(language).estimated;
export const estimatedShort = (language) => words(language).estimatedShort;
export const journeyWord = (language) => words(language).journey;
export const dayNumber = (n, language) =>
  fill(words(language).dayNumber, { n: filmNumber(n, language) });
/** "640 km by plane", or null for a way to travel that is not told apart. */
export function travelledText(mode, distance, language) {
  const text = words(language).travelled[mode];
  return text ? fill(text, { distance }) : null;
}
/** "Tue 9 June": the day a chapter begins. */
export function cardDate(value, language) {
  const date = calendarDate(value),
    w = words(language);
  if (!date) return "";
  const weekday = new Date(`${value}T12:00:00Z`).getUTCDay();
  return w.card(date, w.weekdays[weekday], w.months[date.month]);
}
/** "Sep 1": the date in front of the distance counter. */
export function shortDate(value, language) {
  const date = calendarDate(value),
    w = words(language);
  return date ? w.odometer(date, w.shortMonths[date.month]) : "";
}
/** "8–21 June 2026" with every part that repeats named once. Without `year`
 * only the days and months, for a line below a headline that names the year. */
export function dateRange(start, end, language, { year = true } = {}) {
  const a = calendarDate(start),
    b = calendarDate(end),
    w = words(language);
  if (!a || !b) return "";
  const named = (d) => w.date(d, w.months[d.month]),
    dated = (text, d) => (year ? w.year(text, d.year) : text);
  if (start === end) return dated(named(a), a);
  if (a.year !== b.year) return w.range(dated(named(a), a), dated(named(b), b));
  return dated(
    a.month === b.month
      ? w.sameMonth(a, b, w.months[a.month])
      : w.range(named(a), named(b)),
    b,
  );
}
/** The same range in capitals, as the editorial style sets it. English keeps
 * two-digit days: "08–21 JUNE 2026". */
export function capitalDates(start, end, language, { year = true } = {}) {
  const a = calendarDate(start),
    b = calendarDate(end);
  if (words(language) !== WORDS.en)
    return filmCapitals(dateRange(start, end, language, { year }), language);
  if (!a || !b) return "";
  const day = (d) => String(d.day).padStart(2, "0"),
    named = (d) => `${day(d)} ${WORDS.en.months[d.month].toUpperCase()}`,
    dated = (d) => (year ? `${named(d)} ${d.year}` : named(d));
  if (start === end) return dated(a);
  if (a.year !== b.year) return `${dated(a)} — ${dated(b)}`;
  return a.month === b.month
    ? `${day(a)}–${dated(b)}`
    : `${named(a)} — ${dated(b)}`;
}
/** "June 2026", "Summer 2026" or "June – October 2026": a headline that gives
 * nothing away. Seasons need a hemisphere that has them, hence the latitude. */
export function travelTime(start, end, language, latitude = NaN) {
  const a = calendarDate(start),
    b = calendarDate(end),
    w = words(language);
  if (!a || !b) return "";
  const month = (d) => w.months[d.month],
    months = (b.year - a.year) * 12 + b.month - a.month;
  if (!months) return capital(w.year(month(a), a.year));
  const season = (d) =>
      (Math.floor(((d.month + 1) % 12) / 3) + (latitude < 0 ? 2 : 0)) % 4,
    seasonal = Math.abs(latitude) >= 23.5 && months < 3;
  if (seasonal && season(a) === season(b))
    return w.year(
      w.seasons[season(a)],
      a.year === b.year
        ? a.year
        : `${a.year}/${String(b.year % 100).padStart(2, "0")}`,
    );
  return capital(
    a.year === b.year
      ? w.year(w.range(month(a), month(b)), a.year)
      : w.range(w.year(month(a), a.year), w.year(month(b), b.year)),
  );
}
