/** Finds the trips in a longer history and offers them above the calendar.
 *
 * A trip is a run of nights away from where somebody usually sleeps. Those
 * places are worked out in memory for one call and used for nothing else: they
 * are never returned, named, shown or stored.
 */
import { formatSpan, shiftDate, summarizeDays } from "./day-calendar.js";
import { activityIndex, haversineKm, withoutSpikes } from "./journey.js";
import { number, t, tn } from "./i18n.js";

/** A night this far from every usual place is a night away. */
const AWAY_KM = 30;
/** Shorter outings are an evening with friends rather than a trip. */
const MIN_REACH_KM = 50;
/** A day trip goes at least this far, and further than that person's days
 * usually do. */
const DAY_TRIP_KM = 120;
/** This many days without records do not split a trip. */
const MAX_GAP_DAYS = 14;
/** Without any usual place, a longer history cannot be read as one trip. */
const MAX_WHOLE_DAYS = 60;
/** Nights looked at to find the usual place of a time. Long enough that weeks
 * in one holiday home stay a trip, short enough to notice a move. */
const WINDOW = 150;

const DAY_MS = 86400000;
const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
/** Local minutes of the day of a recorded time. */
const clockMinutes = (time) =>
  Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16));

/** Where the night after each day was spent, as far as the records tell: the
 * place with the longest visit between ten and eight, else where the evening
 * ended. `null` when neither is certain. */
function nightPlaces(days) {
  const visits = days.map(() => []);
  const add = (index, stop, from, to) => {
    const minutes = Math.min(to, 32 * 60) - Math.max(from, 22 * 60);
    if (minutes <= 0) return;
    const known = visits[index].find((v) => haversineKm(v.place, stop) < 0.5);
    if (known) known.minutes += minutes;
    else visits[index].push({ place: stop, minutes });
  };
  days.forEach((day, n) => {
    if (!day) return;
    for (const stop of day.stops) {
      if (!(stop.durationMinutes > 0)) continue;
      const from = clockMinutes(stop.arrival),
        to = from + stop.durationMinutes;
      add(n, stop, from, to);
      // The importer splits visits at midnight; the second half counts too.
      if (n && from < 8 * 60 && days[n - 1])
        add(n - 1, stop, from + 1440, to + 1440);
    }
  });
  return days.map((day, n) => {
    if (!day) return null;
    const longest = visits[n].reduce(
      (best, v) => (v.minutes > (best?.minutes ?? 0) ? v : best),
      null,
    );
    if (longest?.minutes >= 180) return longest.place;
    const evening = day.trace.at(-1),
      morning = days[n + 1]?.trace[0];
    if (!evening) return null;
    if (morning && clockMinutes(morning.time) <= 9 * 60)
      return haversineKm(evening, morning) < AWAY_KM ? evening : null;
    return clockMinutes(evening.time) >= 20 * 60 ? evening : null;
  });
}

/** Give nights within a kilometre of each other the same place number. */
function numberPlaces(nights) {
  const places = [];
  const numbers = nights.map((night) => {
    if (!night) return -1;
    let index = places.findIndex(
      (p) => Math.abs(p.lat - night.lat) < 0.01 && haversineKm(p, night) < 1,
    );
    if (index < 0) index = places.push({ lat: night.lat, lng: night.lng }) - 1;
    return index;
  });
  return { places, numbers };
}

/** The most frequent place around every night, from `before` nights earlier to
 * `after` nights later, with its number of nights and that of all known ones. */
function frequentPlaces(numbers, before, after) {
  const counts = new Map();
  let known = 0;
  const change = (place, by) => {
    if (place === undefined || place < 0) return;
    known += by;
    const count = (counts.get(place) ?? 0) + by;
    if (count) counts.set(place, count);
    else counts.delete(place);
  };
  for (let n = 0; n < after; n++) change(numbers[n], 1);
  return numbers.map((_, n) => {
    change(numbers[n + after], 1);
    change(numbers[n - before - 1], -1);
    let place = -1,
      count = 0;
    for (const [candidate, nights] of counts)
      if (nights > count) {
        place = candidate;
        count = nights;
      }
    return { place, count, known };
  });
}

/** Separate stays per place: `{ from, to }` in day numbers. */
function separateStays(numbers) {
  const stays = new Map();
  let previous = -1;
  numbers.forEach((place, n) => {
    if (place < 0) return;
    const list = stays.get(place) ?? [];
    if (place === previous) list.at(-1).to = n;
    else list.push({ from: n, to: n });
    stays.set(place, list);
    previous = place;
  });
  return stays;
}

/** The places that are everyday life at the time of each night: where most
 * nights are spent around then, and any place somebody keeps returning to. */
function usualPlaces(numbers) {
  const usual = numbers.map(() => new Set()),
    stays = separateStays(numbers),
    known = numbers.filter((place) => place >= 0).length;
  // Looking back and ahead as well as around lets both sides of a move see
  // the place they belong to.
  for (const [before, after, least] of [
    [WINDOW / 2, WINDOW / 2, 14],
    [WINDOW, 0, 45],
    [0, WINDOW, 45],
  ])
    frequentPlaces(numbers, before, after).forEach((found, n) => {
      const share = found.count / found.known;
      if (found.known < least || found.count < 7 || share < 0.3) return;
      // A few weeks of records may be nothing but one long journey. Only a
      // place somebody came back to, or clearly lived at, counts there.
      if (
        known < 60 &&
        !(share >= 0.4 && stays.get(found.place).length > 1) &&
        !(share >= 0.6 && found.count >= 21)
      )
        return;
      usual[n].add(found.place);
    });
  // A partner's or the parents' place, or the hotel of a weekly job: five
  // separate stays within a year, and not all of them during one journey.
  for (const [place, list] of stays) {
    let first = 0;
    list.forEach(({ to }, i) => {
      while (to - list[first].from > 365) first++;
      const { from } = list[first];
      if (i - first < 4 || to - from < 60) return;
      for (let n = from; n <= to; n++) usual[n].add(place);
    });
  }
  // A long journey has no usual place of its own: the last one still counts.
  let last = null;
  usual.forEach((set, n) => {
    if (set.size) last = set;
    else if (last) usual[n] = last;
  });
  const first = usual.find((set) => set.size);
  return first ? usual.map((set) => (set.size ? set : first)) : null;
}

/** How far a day leads away from `places`, and where to. */
function reach(trace, places) {
  let km = 0,
    point = null;
  for (const p of trace) {
    let nearest = Infinity;
    for (const place of places)
      nearest = Math.min(nearest, haversineKm(p, place));
    if (nearest > km) {
      km = nearest;
      point = p;
    }
  }
  return { km, point };
}
const cleanTrace = (day) => withoutSpikes(day.trace, activityIndex([day]));

/** The part of a history from day `from` to day `to` as a trip. */
function describeTrip(days, from, to, origins, place) {
  const recorded = days.slice(from, to + 1).filter(Boolean),
    summaries = summarizeDays(recorded),
    sum = (key) => summaries.reduce((total, s) => total + s[key], 0);
  return {
    start: recorded[0].date,
    end: recorded.at(-1).date,
    days: to - from + 1,
    nights: to - from,
    distanceKm: sum("km"),
    farthestKm: Math.max(
      ...recorded.map((day) => reach(cleanTrace(day), origins).km),
    ),
    stops: sum("visits"),
    place: { lat: place.lat, lng: place.lng },
  };
}
/** The place a trip is named after: where most of its nights were spent, or
 * the farthest one when it moved on every day. */
function mainPlace(nights, origins) {
  const { places, numbers } = numberPlaces(nights),
    counts = places.map((_, i) => numbers.filter((n) => n === i).length),
    most = Math.max(...counts),
    known = numbers.filter((n) => n >= 0).length;
  if (most > 1 && most / known >= 0.3) return places[counts.indexOf(most)];
  return reach(places, origins).point ?? places[0];
}

/** Without a usual place, parts of the history far apart in time are separate
 * trips, for example those already chosen for a journey. So are parts that all
 * begin and end at the same place. */
function wholeTrips(days, nights) {
  const parts = [];
  days.forEach((day, n) => {
    if (!day?.trace.length) return;
    const last = parts.at(-1);
    if (last) {
      const gap = n - last.to - 1,
        start = days[last.from].trace[0],
        end = days[last.to].trace.at(-1),
        next = day.trace[0],
        returned =
          haversineKm(start, end) < AWAY_KM &&
          haversineKm(start, next) < AWAY_KM;
      if (gap <= MAX_GAP_DAYS && !(gap >= 3 && returned)) {
        last.to = n;
        return;
      }
    }
    parts.push({ from: n, to: n });
  });
  return parts.flatMap(({ from, to }) => {
    const inside = nights.slice(from, to).filter(Boolean),
      origins = [days[from].trace[0]];
    if (to === from || to - from >= MAX_WHOLE_DAYS || !inside.length) return [];
    return [
      describeTrip(days, from, to, origins, mainPlace(inside, origins)),
    ].filter((trip) => trip.farthestKm >= MIN_REACH_KM);
  });
}

/** Trips in `days`, newest first: `{ start, end, days, nights, distanceKm,
 * farthestKm, stops, place }`. Day trips have no nights. `place` is a position
 * on the trip, for a name. A history without a place somebody returns to is one
 * trip when it is short enough, else it has none: a wrong guess helps nobody. */
export function detectTrips(input) {
  if (input.length < 2) return [];
  const origin = dayNumber(input[0].date),
    days = Array(dayNumber(input.at(-1).date) - origin + 1).fill(null);
  for (const day of input) days[dayNumber(day.date) - origin] = day;
  const nights = nightPlaces(days),
    { places, numbers } = numberPlaces(nights),
    usual = usualPlaces(numbers),
    newestFirst = (trips) =>
      trips.sort((a, b) => b.start.localeCompare(a.start));
  if (!usual) return newestFirst(wholeTrips(days, nights));

  const origins = usual.map((set) => [...set].map((index) => places[index])),
    distance = (n, point) =>
      Math.min(...origins[n].map((place) => haversineKm(place, point))),
    away = nights.map((night, n) => night && distance(n, night) > AWAY_KM),
    reaches = days.map((day, n) => day && reach(day.trace, origins[n])),
    left = (n) => reaches[n]?.km > AWAY_KM,
    startsAway = (n) =>
      !!days[n]?.trace.length && distance(n, days[n].trace[0]) > AWAY_KM,
    trips = [];

  let taken = -1;
  for (let n = 0; n < days.length; n++) {
    if (!away[n]) continue;
    let last = n;
    for (let i = n + 1; i < days.length && i - last <= MAX_GAP_DAYS + 1; i++) {
      if (away[i]) last = i;
      else if (away[i] === false) break;
    }
    let from = n,
      to = last;
    // Days on the road whose night is unknown belong to the trip.
    while (from - 1 > taken && !nights[from - 1] && left(from - 1)) from--;
    // Somebody who wakes up far away left the evening before.
    if (
      from - 1 > taken &&
      startsAway(from) &&
      days[from - 1]?.trace.length &&
      distance(from - 1, days[from - 1].trace.at(-1)) > 3
    )
      from--;
    // The day of the return, even when days without records precede it.
    let next = to + 1;
    while (next < days.length && !days[next] && next - to <= MAX_GAP_DAYS)
      next++;
    if (startsAway(next) || (next === to + 1 && left(next))) to = next;
    while (!nights[to] && left(to + 1)) to++;
    const middle = Math.floor((n + last) / 2),
      trip = describeTrip(
        days,
        from,
        to,
        origins[middle],
        mainPlace(nights.slice(n, last + 1), origins[middle]),
      );
    if (trip.farthestKm >= MIN_REACH_KM) trips.push(trip);
    taken = to;
    n = Math.max(last, to - 1);
  }

  return newestFirst([...trips, ...dayTrips()]);

  /** Days there and back that are out of the ordinary for this person. */
  function dayTrips() {
    const inTrip = new Set();
    for (const trip of trips)
      for (let date = trip.start; date <= trip.end; date = shiftDate(date, 1))
        inTrip.add(date);
    const ordinary = days
      .map((day, n) => n)
      .filter(
        (n) =>
          days[n] &&
          !inTrip.has(days[n].date) &&
          !away[n] &&
          (nights[n] || nights[n - 1]) &&
          // On the way from one usual place to another.
          !(
            nights[n] &&
            nights[n - 1] &&
            haversineKm(nights[n], nights[n - 1]) > AWAY_KM
          ),
      );
    if (!ordinary.length) return [];
    const sorted = ordinary.map((n) => reaches[n].km).sort((a, b) => a - b),
      least = Math.max(
        DAY_TRIP_KM,
        sorted[Math.floor((sorted.length - 1) * 0.95)],
      ),
      far = ordinary
        .filter((n) => reaches[n].km >= least)
        .map((n) => ({ n, ...reach(cleanTrace(days[n]), origins[n]) }))
        .filter(({ km }) => km >= least);
    return far
      .filter(
        ({ n, point }) =>
          far.filter(
            (other) =>
              Math.abs(other.n - n) <= 183 &&
              haversineKm(other.point, point) < 25,
          ).length <= 3,
      )
      .map(({ n, point }) => describeTrip(days, n, n, origins[n], point));
  }
}

/** A trip to start with: a recent one of some length, when the history holds
 * more than that trip. Everything else is left to the person. */
export function suggestedTrip(trips, days) {
  const first = days[0].date,
    last = days.at(-1).date,
    trip = trips.find(({ nights }) => nights >= 2);
  return trip &&
    trip.end >= shiftDate(last, -MAX_GAP_DAYS) &&
    (trip.start > first || trip.end < last)
    ? trip
    : null;
}

/** Names after a nearby town from the bundled list, see place-names.js. */
export function nameTrips(trips, index) {
  return trips.map((trip) => {
    const town = index.nearest(trip.place, 12);
    return town ? { ...trip, name: town.name } : trip;
  });
}

/** "14 days · 2,300 km" */
export function describeTripSize(trip, units = "km") {
  const distance = number(
    Math.round(units === "mi" ? trip.distanceKm * 0.621371 : trip.distanceKm),
  );
  return [
    tn(trip.days, "{n} day", "{n} days"),
    t(units === "mi" ? "{n} mi" : "{n} km", { n: distance }),
  ].join(" · ");
}

/** Fill `root` with the list of trips. `onChoose` receives the chosen trip. */
export function tripList(root, { onChoose = () => {} } = {}) {
  let trips = [],
    range = { start: "", end: "" };
  const make = (tag, className, text) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    },
    head = make("div", "trips-head"),
    title = make("h3"),
    toggle = make("button", "quiet trips-toggle"),
    scroller = make("div", "trips-list");
  title.id = `${root.id}Title`;
  scroller.id = `${root.id}List`;
  toggle.type = "button";
  toggle.setAttribute("aria-controls", scroller.id);
  scroller.setAttribute("role", "group");
  scroller.setAttribute("aria-labelledby", title.id);
  head.append(title, toggle);
  root.replaceChildren(head, scroller);
  root.hidden = true;

  const cards = () => [...scroller.querySelectorAll(".trip-card")],
    shown = () => cards().filter((card) => card.offsetParent),
    expanded = () => root.classList.contains("all");

  function card(trip) {
    const button = make("button", "trip-card");
    button.type = "button";
    button.dataset.trip = trips.indexOf(trip);
    button.append(
      make("strong", "", formatSpan(trip.start, trip.end)),
      make(
        "span",
        "trip-place",
        trip.name ? t("Around {place}", { place: trip.name }) : "",
      ),
      make("span", "trip-size"),
    );
    return button;
  }
  function group(className, label, list) {
    const element = make("div", className);
    if (label) element.append(make("h4", "", label));
    const items = make("ul");
    items.append(
      ...list.map((trip) => {
        const item = make("li");
        item.append(card(trip));
        return item;
      }),
    );
    element.append(items);
    return element;
  }
  /** One card is in the tab order; arrow keys reach the others. */
  function setTabStop(target) {
    for (const button of cards()) button.tabIndex = button === target ? 0 : -1;
  }
  function paint() {
    let chosen = null;
    for (const button of cards()) {
      const trip = trips[button.dataset.trip],
        pressed = trip.start === range.start && trip.end === range.end;
      button.setAttribute("aria-pressed", pressed);
      if (pressed) chosen = button;
    }
    const visible = shown();
    setTabStop(visible.includes(chosen) ? chosen : visible[0]);
    return chosen;
  }
  /** Bring a card into view sideways only: the dialog must not move. */
  function reveal(button) {
    if (!button?.offsetParent || expanded()) return;
    const row = button.closest("ul"),
      frame = row.getBoundingClientRect(),
      box = button.getBoundingClientRect();
    if (box.left < frame.left) row.scrollLeft += box.left - frame.left - 12;
    else if (box.right > frame.right)
      row.scrollLeft += box.right - frame.right + 12;
  }
  function expand(on) {
    root.classList.toggle("all", on);
    toggle.setAttribute("aria-expanded", on);
    toggle.textContent = on
      ? t("Show fewer")
      : t("Show all ({n})", { n: number(trips.length) });
    reveal(paint());
  }
  toggle.onclick = () => expand(!expanded());
  scroller.onclick = (event) => {
    const button = event.target.closest(".trip-card");
    if (!button) return;
    range = trips[button.dataset.trip];
    if (expanded()) expand(false);
    else paint();
    // A day trip is only listed while the list is open.
    if (!button.offsetParent) toggle.focus();
    onChoose(range);
  };
  scroller.onkeydown = (event) => {
    const buttons = shown(),
      index = buttons.indexOf(event.target.closest(".trip-card")),
      target = {
        ArrowLeft: index - 1,
        ArrowUp: index - 1,
        ArrowRight: index + 1,
        ArrowDown: index + 1,
        Home: 0,
        End: buttons.length - 1,
      }[event.key];
    if (index < 0 || target === undefined) return;
    event.preventDefault();
    const next = buttons[target];
    if (!next) return;
    setTabStop(next);
    next.focus({ preventScroll: !expanded() });
    reveal(next);
  };

  return {
    /** Show these trips, or nothing when there are none. `naming` keeps room
     * for names that are still to come, so that nothing moves then. */
    setTrips(list, { units = "km", naming = false } = {}) {
      const focused = scroller.contains(document.activeElement)
          ? document.activeElement.dataset.trip
          : null,
        left = scroller.querySelector("ul")?.scrollLeft ?? 0,
        open = expanded();
      trips = list;
      root.classList.toggle("naming", naming);
      root.hidden = !trips.length;
      const long = trips.filter((trip) => trip.nights),
        short = trips.filter((trip) => !trip.nights);
      title.textContent = long.length ? t("Trips found") : t("Day trips found");
      scroller.replaceChildren(
        ...(long.length ? [group("trips-long", "", long)] : []),
        ...(short.length
          ? [
              group(
                long.length ? "trips-short" : "trips-long",
                long.length ? t("Day trips") : "",
                short,
              ),
            ]
          : []),
      );
      for (const button of cards())
        button.querySelector(".trip-size").textContent = describeTripSize(
          trips[button.dataset.trip],
          units,
        );
      toggle.hidden = trips.length < 3 && !(long.length && short.length);
      expand(open);
      if (!trips.length) return;
      // The same trips again, now with their names: keep the place.
      if (left) scroller.querySelector("ul").scrollLeft = left;
      if (focused)
        scroller.querySelector(`[data-trip="${focused}"]`)?.focus({
          preventScroll: true,
        });
    },
    /** Mark the trip that is exactly this range, if there is one. */
    mark(next) {
      range = next;
      reveal(paint());
    },
    clear() {
      trips = [];
      range = { start: "", end: "" };
      root.hidden = true;
      root.classList.remove("all");
      scroller.replaceChildren();
    },
  };
}
