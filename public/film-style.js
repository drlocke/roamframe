/** Film-only styling. Sizes use the camera's normalized zoom so a car is a
 * small route marker in an overview and a recognizable estate at closer stops. */
import { transportSize } from "./vehicles.js";

/** On-screen length of a plain car at this zoom, before the user's size. */
export function roadCarLength(state, width, height) {
  const short = Math.min(width, height);
  const zoom = state.vehicleZoom ?? state.zoom - Math.log2(short / 1080);
  const t = Math.max(0, Math.min(1, (zoom - 5) / 8.2));
  const smooth = t * t * (3 - 2 * t);
  return short * (0.025 + 0.087 * smooth);
}
/** On-screen size of the vehicle shown at `state`, whatever it is and however
 * large the user wants it, as the length of a car that needs the same room:
 * labels keep clear of it with the margin they give a car. */
export function vehicleLength(state, width, height) {
  const short = Math.min(width, height),
    car = roadCarLength(state, width, height),
    half = (id) =>
      (transportSize(id, car, short).length / CAR_ROOM / 2) *
      (1 + 0.12 * (state.lift ?? 0));
  if (!state.vehicle) return car * (state.vehicleScale ?? 1);
  let reach = half(state.vehicle);
  // Glides through a change of vehicle, so that labels do not jump.
  if (state.vehicleOther)
    reach += (half(state.vehicleOther) - reach) * state.vehicleShare;
  return (reach * (state.vehicleScale ?? 1) + 0.15 * car) / 0.65;
}
/** Room `transportSize` gives a car with the length 1. */
const CAR_ROOM = transportSize("bmw", 1, 0).length;
/** What to draw at `state`: usually one vehicle, two in the short moment in
 * which one gives way to the next. `length` is the on-screen length a car would
 * have there. Timed by the film's own clock, so a change never freezes halfway
 * under a photo; deterministic like everything else. */
export function vehicleParts(plan, state, width, height, changeSeconds) {
  const { settings } = plan.project,
    size = (settings.vehicleSize ?? 100) / 100,
    length = roadCarLength(state, width, height),
    part = (id, scale = 1, opacity = 1, heading = state.bearing) => ({
      id,
      scale: scale * size,
      opacity,
      heading,
      length,
    }),
    track = plan.motion?.vehicles ?? [];
  if (settings.vehicleChange !== "cut" && track.length > 1) {
    const clock = plan.film?.timeline,
      now = clock ? (state.filmTime ?? clock.filmTime(state.time)) : state.time;
    for (let i = 1; i < track.length; i++) {
      // Far-away changes need no exact film time.
      if (Math.abs(track[i].time - state.time) > changeSeconds) continue;
      const at = clock ? clock.filmTime(track[i].time) : track[i].time,
        t = (now - at) / changeSeconds + 0.5;
      if (t <= 0 || t >= 1) continue;
      const ease = t * t * (3 - 2 * t),
        // Each of the two keeps facing its own way.
        { bearings, step } = plan.motion,
        first = Math.min(bearings.length - 1, Math.ceil(track[i].time / step)),
        arriving = state.time < first * step,
        before = arriving ? state.bearing : bearings[Math.max(0, first - 1)],
        after = arriving ? bearings[first] : state.bearing;
      if (settings.vehicleChange === "fade")
        return [
          part(track[i - 1].id, 1, 1 - ease, before),
          part(track[i].id, 1, ease, after),
        ];
      // The old one shrinks away while the new one grows out of it. Both stay
      // visible around the middle, so the map is never empty for a frame.
      const away = Math.min(1, t / 0.6),
        grown = Math.max(0, (t - 0.4) / 0.6);
      return [
        part(track[i - 1].id, 1 - 0.65 * away * away, 1 - away ** 3, before),
        part(
          track[i].id,
          0.35 + 0.65 * (1 - (1 - grown) ** 2),
          Math.min(1, grown * 2.5),
          after,
        ),
      ].filter(({ opacity }) => opacity > 0);
    }
  }
  return [part(state.vehicle ?? settings.vehicle)];
}
/** How far the vehicle is under way, from 0 where it stands to 1: a ship at its
 * berth has no wake. It fades within half a second of the map's clock next to a
 * stop, and with that clock itself while a photo or a video holds the map. */
export function underWay(plan, state) {
  const { segment, dayIndex, dayLocal, filmTime } = state;
  if (state.phase !== "travel" || !segment) return 0;
  const { segments } = plan.days[dayIndex],
    i = segments.indexOf(segment),
    before = segments[i - 1] ?? plan.days[dayIndex - 1]?.segments.at(-1),
    after = segments[i + 1] ?? plan.days[dayIndex + 1]?.segments[0],
    fade = Math.min(0.5, segment.duration / 2),
    ramp = (seconds) => Math.max(0, Math.min(1, seconds / fade)),
    since = dayLocal - segment.start,
    // Map seconds per film second.
    pace =
      plan.film && filmTime > 0.02
        ? (plan.film.timeline.mapTime(filmTime + 0.02) -
            plan.film.timeline.mapTime(filmTime - 0.02)) /
          0.04
        : 1;
  return (
    (before && before.type !== "stop" ? 1 : ramp(since)) *
    (after && after.type !== "stop" ? 1 : ramp(segment.duration - since)) *
    Math.max(0, Math.min(1, pace))
  );
}
export function storyInsets(width, height) {
  const short = Math.min(width, height),
    portrait = height > width;
  return {
    x: short * 0.065,
    top: height * (portrait ? 0.13 : 0.08),
    caption: height * (portrait ? 0.76 : 0.72),
    credit: height - short * 0.008,
  };
}
