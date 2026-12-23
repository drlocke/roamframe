/** How a day was travelled, leg by leg, and the changes the editor offers for a
 * leg. Pure data: the controls live in transport-panel.js.
 *
 * A leg is the travel between two story stops with one vehicle. What the editor
 * changes is stored in `day.transport`; the recording stays as it is. */
import { analyseJourney, localTime, transportSections } from "./journey.js";
import { filmDays, isStopIncluded } from "./model.js";
import { MODE_VEHICLES } from "./transport.js";
import { frameState } from "./film-plan.js";

/** Shorter movement is GPS noise or the way across a car park, not a leg. */
const SHORTEST_LEG_KM = 0.3;
/** Movement during a visit is worth telling only from this distance on. */
const SHORTEST_OUTING_KM = 1;
/** A connection shorter than this counts as standing still. */
const STANDING_KM = 0.03;
const MINUTE = 60000;
/** Nothing that travels: standing still, or a night with a little GPS drift. */
const waiting = ({ km, speed }) => km < STANDING_KM || (km < 1 && speed < 1);

/** What the recording and the settings choose for a mode, as a transport
 * section would store it: "car" or a vehicle id. */
export function automaticVehicle(mode, settings) {
  const entry = MODE_VEHICLES[mode];
  return !entry || settings.autoTransport === false
    ? "car"
    : settings[entry.setting] || "car";
}

/** The days whose recording decides about `day`: the neighbours in the film, so
 * that a leg across midnight is whole. */
function neighbours(project, day) {
  const days = filmDays(project),
    index = days.indexOf(day);
  return index < 0 ? [day] : days.slice(Math.max(0, index - 1), index + 2);
}

/** Story stops as time spans, in order. */
function visits(days, settings) {
  return days
    .flatMap(({ stops }) =>
      stops.filter((stop, i) => isStopIncluded(stop, i, stops, settings)),
    )
    .map(({ name, arrival, durationMinutes }) => ({
      name,
      start: Date.parse(arrival),
      end: Date.parse(arrival) + durationMinutes * MINUTE,
    }))
    .sort((a, b) => a.start - b.start);
}

/** The legs of `day` in order. Each has
 * - `start`, `end`: local ISO times; `from`, `to`: names of the story stops it
 *   connects, null where it begins or ends on the way; `towards`: the next
 *   story stop; `around`: the stop an outing belongs to, otherwise null
 * - `km`, as recorded
 * - `mode`: what the recording says; `automatic`: the vehicle that means
 *   ("car" or an id); `vehicle`: "auto" or the one chosen by hand; `path`
 * - `edited`: whether it has a transport section of its own. */
export function dayLegs(project, day) {
  const days = neighbours(project, day),
    { settings } = project,
    stays = visits(days, settings),
    // A long crossing may have begun more than one day before.
    { points, owners, edges } = analyseJourney(
      days,
      transportSections(days.length > 1 ? filmDays(project) : days),
    ),
    owner = days.indexOf(day),
    time = points.map((point) => Date.parse(point.time)),
    groups = [];
  let stay = 0;
  edges.forEach((edge, i) => {
    const from = time[i],
      to = time[i + 1],
      middle = (from + to) / 2;
    while (
      stay < stays.length &&
      (stays[stay].start + stays[stay].end) / 2 < middle
    )
      stay++;
    // Either on the way to the visit `stay`, or during it or the one before.
    const visit = [stay - 1, stay].find(
        (k) =>
          stays[k] &&
          from >= stays[k].start - MINUTE &&
          to <= stays[k].end + MINUTE,
      ),
      last = groups.at(-1),
      place = visit ?? stay,
      outing = visit !== undefined;
    const same =
      last && last.stay === place && last.outing === outing
        ? last.section === edge.section &&
          (last.mode === edge.mode || (!edge.section && edge.km < STANDING_KM))
        : false;
    if (same && last.flight === edge.flight) {
      last.to = i + 1;
      last.km += edge.km;
    } else
      groups.push({
        from: i,
        to: i + 1,
        km: edge.km,
        mode: edge.mode,
        section: edge.section,
        flight: edge.flight,
        stay: place,
        outing,
      });
  });
  const long = ({ km, section, outing }) =>
      section || km >= (outing ? SHORTEST_OUTING_KM : SHORTEST_LEG_KM),
    legs = [];
  for (const group of groups) {
    const last = legs.at(-1);
    if (!long(group)) continue;
    // Something too short to mention does not divide a leg.
    if (
      last &&
      last.stay === group.stay &&
      last.outing === group.outing &&
      last.mode === group.mode &&
      last.section === group.section &&
      last.flight === group.flight
    ) {
      last.km += group.km;
      last.to = group.to;
    } else legs.push({ ...group });
  }
  return legs.flatMap((leg, index) => {
    const before = legs[index - 1],
      after = legs[index + 1],
      beside = (other) =>
        other && other.stay === leg.stay && other.outing === leg.outing,
      weight = new Map();
    for (const edge of edges.slice(leg.from, leg.to))
      weight.set(
        edge.recorded,
        (weight.get(edge.recorded) ?? 0) + edge.km + 1e-6,
      );
    const mode = [...weight].sort((a, b) => b[1] - a[1])[0][0],
      automatic = automaticVehicle(mode, settings),
      { section } = leg;
    // Waiting before and after is not part of the leg.
    let first = leg.from,
      end = leg.to;
    if (!section) {
      while (first < end - 1 && waiting(edges[first])) first++;
      while (end - 1 > first && waiting(edges[end - 1])) end--;
    }
    if (!owners.slice(first, end + 1).includes(owner)) return [];
    return [
      {
        start: points[first].time,
        end: points[end].time,
        from:
          leg.outing || beside(before)
            ? null
            : (stays[leg.stay - 1]?.name ?? null),
        to:
          leg.outing || beside(after) ? null : (stays[leg.stay]?.name ?? null),
        towards: leg.outing ? null : (stays[leg.stay]?.name ?? null),
        around: leg.outing ? stays[leg.stay].name : null,
        km: leg.km,
        mode,
        automatic,
        // Changing only the line does not choose a vehicle.
        vehicle:
          !section || (section.path !== "auto" && section.vehicle === automatic)
            ? "auto"
            : section.vehicle,
        path: section?.path ?? "auto",
        edited: !!section,
      },
    ];
  });
}

/** Replace what is chosen for the time from `start` to `end` (local ISO times)
 * by `choice` ({ vehicle, path }), or by what the recording says if null.
 * Choices for the time before and after stay. Changes `project`. */
export function chooseTransport(project, start, end, choice) {
  const from = Date.parse(start),
    to = Date.parse(end);
  if (!(to > from)) return;
  const sections = transportSections(project.days).flatMap((section) => {
    const { entry } = section,
      piece = (a, b) =>
        b > a
          ? [
              {
                ...entry,
                start:
                  a === Date.parse(entry.start)
                    ? entry.start
                    : localTime(a, a === to ? end : entry.start),
                end:
                  b === Date.parse(entry.end)
                    ? entry.end
                    : localTime(b, b === from ? start : entry.end),
              },
            ]
          : [];
    return section.end <= from || section.start >= to
      ? piece(section.start, section.end)
      : [...piece(section.start, from), ...piece(to, section.end)];
  });
  if (choice) sections.push({ start, end, ...choice });
  store(project, sections);
}

/** Change to `vehicle` at `time` (ISO) within a leg. The time before keeps what
 * it has. */
export function changeVehicleAt(project, leg, time, vehicle) {
  const at = Date.parse(time);
  if (!(at > Date.parse(leg.start) && at < Date.parse(leg.end))) return;
  chooseTransport(project, localTime(at, leg.start), leg.end, {
    vehicle,
    path: "auto",
  });
}

/** Set the vehicle ("auto", "car" or an id) and the path of a whole leg. */
export function setLeg(
  project,
  leg,
  { vehicle = leg.vehicle, path = leg.path },
) {
  chooseTransport(
    project,
    leg.start,
    leg.end,
    vehicle === "auto" && path === "auto"
      ? null
      : { vehicle: vehicle === "auto" ? leg.automatic : vehicle, path },
  );
}

/** Forget everything chosen for the legs of `day`. */
export function resetTransport(project, day) {
  for (const leg of dayLegs(project, day))
    if (leg.edited) chooseTransport(project, leg.start, leg.end, null);
  delete day.transport;
}

/** Sections belong to the day on whose local date they begin. */
function store(project, sections) {
  const days = new Map(project.days.map((day) => [day.date, []]));
  for (const section of sections.sort(
    (a, b) => Date.parse(a.start) - Date.parse(b.start),
  )) {
    let { start } = section,
      date = start.slice(0, 10);
    if (!days.has(date)) {
      // Nothing was recorded on this date: begin with the next day that has
      // something to show.
      date = [...days.keys()].find((other) => other > date);
      if (!date) continue;
      start = `${date}T00:00:00.000${/([+-]\d\d:\d\d|Z)$/.exec(section.end)?.[0] ?? "Z"}`;
      if (Date.parse(start) >= Date.parse(section.end)) continue;
    }
    days.get(date).push({
      start,
      end: section.end,
      vehicle: section.vehicle,
      path: section.path,
    });
  }
  for (const day of project.days) {
    const list = days.get(day.date);
    if (list.length) day.transport = list;
    else delete day.transport;
  }
}

/** The clock time `HH:MM` within a leg as an ISO time, or null outside it. A leg
 * across midnight may contain the time on either date. */
export function timeWithin(leg, clock) {
  const match = /^(\d{2}):(\d{2})/.exec(clock);
  if (!match) return null;
  const start = Date.parse(leg.start),
    end = Date.parse(leg.end),
    local = localTime(start, leg.start),
    minutes =
      (+match[1] - +local.slice(11, 13)) * 60 +
      +match[2] -
      +local.slice(14, 16),
    first = start - (start % MINUTE) + minutes * MINUTE;
  for (let at = first; at < end; at += 24 * 60 * MINUTE)
    if (at > start) return localTime(at, leg.start);
  return null;
}

/** The map time at which a film shows the recorded moment `time` (ISO), or null
 * if its day is not in the film. */
export function momentInFilm(plan, time) {
  const at = Date.parse(time),
    day =
      plan.days.find(({ times }) => times.length > 1 && times.at(-1) >= at) ??
      plan.days.at(-1);
  if (!day || day.times.length < 2 || !(day.distanceKm > 0)) return null;
  let i = 0;
  while (i < day.times.length - 2 && day.times[i + 1] < at) i++;
  const span = day.times[i + 1] - day.times[i],
    share = span > 0 ? Math.max(0, Math.min(1, (at - day.times[i]) / span)) : 0,
    km =
      day.cumulative[i] + (day.cumulative[i + 1] - day.cumulative[i]) * share;
  let low = plan.intro,
    high = plan.duration - plan.outro;
  for (let k = 0; k < 24; k++) {
    const middle = (low + high) / 2,
      state = frameState(plan, middle);
    if (
      state.dayIndex > day.index ||
      (state.dayIndex === day.index && state.routeKm >= km)
    )
      high = middle;
    else low = middle;
  }
  return high;
}
