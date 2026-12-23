/** The whole film: the map's plan with everything inserted into it. */
import { prepareFilm, frameState } from "./film-plan.js";
import { filmTimeline } from "./film-time.js";

/** The map's film plan (see `prepareFilm`), whose times are map times, with
 * `plan.film` = `{ duration, timeline }` describing the finished film. */
export function prepareStory(project) {
  const plan = prepareFilm(project),
    timeline = filmTimeline(plan.duration, []);
  plan.film = { duration: timeline.duration, timeline };
  return plan;
}

/** The frame of the finished film at `seconds`: the map's state at the map time
 * shown then (`state.time` stays a map time), plus `filmTime`. */
export function filmState(plan, seconds, width, height) {
  const length = plan.film?.duration ?? plan.duration,
    filmTime = Math.max(0, Math.min(length, Number(seconds) || 0)),
    time = plan.film ? plan.film.timeline.mapTime(filmTime) : filmTime;
  return { ...frameState(plan, time, width, height), filmTime };
}

/** Film seconds at which map time `time` is shown. */
export const storyTime = (plan, time, after = false) =>
  plan.film ? plan.film.timeline.filmTime(time, after) : time;
