/** The whole film: the map's plan with everything inserted into it. */
import {
  frameState,
  mercatorProject,
  mercatorUnproject,
  prepareFilm,
} from "./film-plan.js";
import { filmTimeline } from "./film-time.js";
import {
  chosenMedia,
  closeUpAmount,
  mediaPresence,
  planMedia,
} from "./film-media.js";
import { titleInserts } from "./film-titles.js";
import { longestFilm } from "./model.js";
export { mediaStart } from "./film-media.js";

/** The camera moves in on a photo's place by at most this many zoom levels. */
const CLOSE_UP_DEPTH = 3.5;
/** Adding up times leaves tiny remainders. A film of 90 seconds has to be
 * exactly that: the encoder refuses anything longer. */
const tidy = (seconds) => {
  const whole = Math.round(seconds);
  return Math.abs(seconds - whole) < 1e-6 ? whole : seconds;
};
const NO_MEDIA = Object.freeze({
  shown: 0,
  dropped: 0,
  droppedIds: Object.freeze([]),
  seconds: 0,
  shortened: false,
});

/** The map's film plan (see `prepareFilm`), whose times are map times, with
 * `plan.film` describing the finished film:
 * - `duration` and `timeline` (see `filmTimeline`),
 * - `cues`: every photo and video with its film times and look,
 * - `blocks`: the cues for which the map stands still together,
 * - `media`: `{ shown, dropped, droppedIds, seconds, shortened }`, what became
 *   of the chosen photos and videos, for the editor to tell. */
export function prepareStory(project) {
  const prepare = (duration) => {
      const plan = prepareFilm({
        ...project,
        settings: { ...project.settings, duration },
      });
      plan.project = project;
      return plan;
    },
    entries = chosenMedia(project),
    plain = prepareFilm(project);
  if (!entries.length || !plain.days.length) {
    const timeline = filmTimeline(plain.duration, titleInserts(plain));
    plain.film = {
      duration: tidy(timeline.duration),
      timeline,
      cues: [],
      blocks: [],
      media: NO_MEDIA,
    };
    return plain;
  }
  const { plan, timeline, cues, blocks, media } = planMedia(plain, entries, {
    prepare,
    titles: titleInserts,
    longest: longestFilm(project.settings),
  });
  plan.film = {
    duration: tidy(timeline.duration),
    timeline,
    cues,
    blocks,
    media,
  };
  return plan;
}

/** The camera eased in on the place whose pictures are shown. It closes in on
 * the car, which keeps its spot in the frame, so nothing slides sideways. */
function closeUp(plan, state, seconds, width, height) {
  const amount = closeUpAmount(plan, seconds);
  if (!amount || !state.position) return state;
  const offset = Math.log2(Math.max(1, Math.min(width, height)) / 1080),
    chosen = Number(plan.project.settings.stopZoom),
    depth =
      Math.max(9, Math.min(16, Number.isFinite(chosen) ? chosen : 11.5)) +
      offset -
      state.zoom;
  if (depth <= 0) return state;
  const zoom = state.zoom + Math.min(CLOSE_UP_DEPTH, depth) * amount,
    shrink = 2 ** (state.zoom - zoom),
    car = mercatorProject(state.position),
    camera = mercatorProject(state.center),
    turn = 512 * Math.round((camera.x - car.x) / 512);
  return {
    ...state,
    zoom,
    vehicleZoom: zoom - offset,
    center: mercatorUnproject({
      x: car.x + turn + (camera.x - car.x - turn) * shrink,
      y: car.y + (camera.y - car.y) * shrink,
    }),
  };
}

/** The frame of the finished film at `seconds`: the map's state at the map time
 * shown then (`state.time` stays a map time), plus `filmTime`. */
export function filmState(plan, seconds, width, height) {
  const length = plan.film?.duration ?? plan.duration,
    filmTime = Math.max(0, Math.min(length, Number(seconds) || 0)),
    time = plan.film ? plan.film.timeline.mapTime(filmTime) : filmTime,
    state = { ...frameState(plan, time, width, height), filmTime },
    media = plan.film?.blocks.length ? mediaPresence(plan, filmTime) : null;
  if (media) state.media = media;
  return plan.film?.blocks.length &&
    plan.project.settings.mediaCamera === "closeup"
    ? closeUp(plan, state, filmTime, width, height)
    : state;
}

/** Film seconds at which map time `time` is shown. */
export const storyTime = (plan, time, after = false) =>
  plan.film ? plan.film.timeline.filmTime(time, after) : time;
