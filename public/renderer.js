import { filmDays } from "./model.js";
import { chapterStart as planChapterStart } from "./film-plan.js";
import { prepareStory, storyTime } from "./film-story.js";
import { t } from "./i18n.js";
import {
  MAX_FILE_BYTES,
  canEncodeMp4,
  dimensions,
  videoBitrate,
} from "./video-format.js";
import {
  roadMapView,
  requestRoadFrame,
  disposeRoadMap,
  retryRoadMap,
} from "./road-map.js";
import { MAX_LOSSES, graphicsLosses } from "./graphics.js";
const plans = new WeakMap();
export function invalidateFilm(project) {
  plans.delete(project);
}
export function getFilmPlan(project) {
  let plan = plans.get(project);
  if (!plan) {
    plan = prepareStory(project);
    plans.set(project, plan);
  }
  return plan;
}
/** How long the film really is: the chosen length, plus the time its photos
 * and videos add to it. */
export function filmSeconds(project) {
  return getFilmPlan(project).film.duration;
}
export { dimensions };
export function chapterStart(project, date) {
  const plan = getFilmPlan(project);
  return storyTime(plan, planChapterStart(plan, date));
}
export function renderFrame(canvas, project, seconds = 0) {
  return requestRoadFrame(canvas, getFilmPlan(project), seconds);
}
export function renderReadyFrame(canvas, project, seconds = 0, options = {}) {
  return roadMapView(canvas).draw(getFilmPlan(project), seconds, options);
}
export { retryRoadMap };
/** The WebM type this browser can record in real time, or null. */
export function supportedRecording() {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function" ||
    !globalThis.HTMLCanvasElement?.prototype.captureStream
  )
    return null;
  return (
    ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(
      (type) => MediaRecorder.isTypeSupported(type),
    ) ?? null
  );
}
const cancelled = () => new DOMException("Export cancelled", "AbortError");
/** How long a day's clip dissolves into the recap of the whole journey. Both
 * show the parked car from the same height, so it only hides small differences;
 * any longer, and the car would still be turning into its place. */
const ENDING_FADE = 0.2;

/** The pictures of one clip: a stretch of its film, or, with `ending`, the film
 * up to its own recap followed by the recap of the project in `ending`. */
function clipFrames(canvas, clip, plan, show) {
  const from = clip.from ?? 0;
  if (!clip.ending)
    return {
      duration: Math.min(plan.film.duration, clip.to ?? Infinity) - from,
      draw: (seconds) => show(plan, from + seconds),
    };
  const whole = prepareStory(clip.ending),
    leave = storyTime(plan, plan.duration - plan.outro, true) - from,
    enter = storyTime(whole, whole.duration - whole.outro, true),
    fade = Math.min(ENDING_FADE, leave / 4);
  let next = null,
    nextFrom = 0;
  const release = () => {
    if (next) next.width = next.height = 1;
    next = null;
  };
  return {
    duration: leave + whole.film.duration - enter,
    draw: async function draw(seconds) {
      if (seconds >= leave) {
        release();
        return show(whole, enter + seconds - leave);
      }
      const since = seconds - (leave - fade);
      if (since <= 0) return show(plan, from + seconds);
      if (nextFrom !== graphicsLosses()) release();
      if (!next) {
        // The recap's first picture appears while both maps rest and moves only
        // once it is alone: two moving maps on top of each other are restless.
        await show(whole, enter);
        next = document.createElement("canvas");
        next.width = canvas.width;
        next.height = canvas.height;
        next.getContext("2d", { alpha: false }).drawImage(canvas, 0, 0);
        nextFrom = graphicsLosses();
      }
      await show(plan, from + seconds);
      // Lost along with the graphics while the frame below was drawn.
      if (nextFrom !== graphicsLosses()) return draw(seconds);
      const c = canvas.getContext("2d"),
        u = since / fade;
      c.save();
      c.globalAlpha = u * u * (3 - 2 * u);
      c.drawImage(next, 0, 0);
      c.restore();
    },
    release,
  };
}
/** A small picture of the frame on the canvas, for the player and the list. */
function posterOf(canvas) {
  const small = document.createElement("canvas"),
    scale = Math.min(1, 480 / Math.min(canvas.width, canvas.height));
  small.width = Math.round(canvas.width * scale);
  small.height = Math.round(canvas.height * scale);
  const c = small.getContext("2d", { alpha: false });
  c.imageSmoothingQuality = "high";
  c.drawImage(canvas, 0, 0, small.width, small.height);
  return new Promise((resolve) => small.toBlob(resolve, "image/jpeg", 0.85));
}
/** Renders the film, or only its part between `from` and `to` seconds. */
export async function exportVideo(
  project,
  { onProgress = () => {}, signal, from = 0, to = Infinity } = {},
) {
  let result;
  await exportClips([{ project, from, to }], {
    onProgress,
    signal,
    onClip: (clip) => (result = clip),
  });
  return result;
}
/** Renders several clips one after the other on one map, so that it loads once
 * and stretches of the same film continue each other exactly. A clip is
 * `{ project, from, to, ending }` (see `clipFrames`); clips that share a
 * project share its film plan. Each finished file goes to `onClip`. */
export async function exportClips(
  clips,
  { onProgress = () => {}, onClip = () => {}, signal } = {},
) {
  if (
    !clips.length ||
    clips.some(({ project }) => !filmDays(project).some((d) => d.trace.length))
  )
    throw new Error(t("Include a day with recorded route points."));
  if (signal?.aborted) throw cancelled();
  const settings = clips[0].project.settings,
    { width, height } = dimensions(settings),
    canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const view = roadMapView(canvas),
    { fps, quality } = settings,
    bitrate = videoBitrate({ width, height, fps, quality });
  view.enableExportSnapshots();
  let shown = null,
    onWait = () => {};
  const show = (plan, seconds) => {
    // Map labels depend on the plan, so a picture of the map does too.
    if (shown !== plan) view.snapshot = null;
    shown = plan;
    return view.draw(plan, seconds, { signal, onWait: () => onWait() });
  };
  try {
    let project = null,
      plan = null;
    for (const [index, clip] of clips.entries()) {
      let done = 0;
      const report = (stage, progress) => {
        done = progress;
        onProgress({ stage, progress, clip: index, clips: clips.length });
      };
      onWait = () => report("graphics", done);
      if (clip.project !== project) {
        project = clip.project;
        plan = prepareStory(project);
      }
      report("map", 0);
      const frames = clipFrames(canvas, clip, plan, show);
      let result = null;
      for (let losses = 0; !result; losses++) {
        const before = graphicsLosses();
        try {
          await frames.draw(0);
          result = await encodeClip(canvas, frames, {
            fps,
            bitrate,
            signal,
            report,
          });
        } catch (error) {
          // A video encoder on the graphics card is lost together with it, and
          // half a file cannot be continued: this clip starts once more. The
          // map itself has already been given its time to come back.
          const encoder = error.encoder || !error.graphics;
          if (signal?.aborted || !encoder || losses >= MAX_LOSSES) throw error;
          await new Promise((resolve) => setTimeout(resolve, 500));
          if (!error.encoder && !view.lost && graphicsLosses() === before)
            throw error;
        } finally {
          frames.release?.();
        }
      }
      result.poster = await posterOf(canvas).catch(() => null);
      // Clearing the session may race with the last encoder promise. Never
      // hand over a private film after it was cancelled.
      if (signal?.aborted) throw cancelled();
      if (!result.blob.size)
        throw new Error(t("The recorder returned an empty video."));
      onClip(result, index);
    }
  } finally {
    disposeRoadMap(canvas);
    canvas.width = 1;
    canvas.height = 1;
  }
}
async function encodeClip(canvas, frames, { fps, bitrate, signal, report }) {
  // Prefer deterministic silent H.264 MP4. Tile loading can take as long as
  // needed between encoded frames without pauses in the finished film.
  const { width, height } = canvas;
  if (await canEncodeMp4({ width, height, fps, bitrate })) {
    const { exportMp4 } = await import("./mp4-export.js");
    return exportMp4({
      canvas,
      duration: frames.duration,
      fps,
      drawFrame: frames.draw,
      onProgress: (progress) => report("film", progress),
      signal,
      bitrate,
    });
  }
  return recordCompatibility(canvas, frames, { fps, signal, report });
}
/** Whether this browser writes the MP4 that Instagram needs. */
export async function encodesMp4(settings) {
  const { width, height } = dimensions(settings),
    { fps, quality } = settings;
  return canEncodeMp4({
    width,
    height,
    fps,
    bitrate: videoBitrate({ width, height, fps, quality }),
  });
}
async function recordCompatibility(
  canvas,
  { duration, draw },
  { fps, signal, report },
) {
  const mime = supportedRecording();
  if (!mime)
    throw new Error(
      t(
        "H.264 MP4 encoding is unavailable here. Use current Chrome, Edge, or Safari for the Instagram preset.",
      ),
    );
  const stream = canvas.captureStream(fps);
  // Legacy music/volume settings never add tracks: the captured canvas is silent.
  try {
    const recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 12000000,
    });
    let chunks = [],
      bytes = 0,
      failed = false,
      failure = null,
      rejectResult;
    const result = new Promise((resolve, reject) => {
      rejectResult = reject;
      recorder.ondataavailable = (e) => {
        if (e.data.size) {
          bytes += e.data.size;
          if (bytes > MAX_FILE_BYTES) {
            failed = true;
            failure = new Error(
              t(
                "The film grew beyond {size} MiB, more than a browser can reliably keep. Choose standard quality, 30 fps, 720p or a shorter film.",
                { size: Math.round(MAX_FILE_BYTES / 1024 / 1024) },
              ),
            );
            if (recorder.state !== "inactive") recorder.stop();
            reject(failure);
          } else chunks.push(e.data);
        }
      };
      recorder.onerror = () => {
        failed = true;
        failure = new Error(
          t("The video recorder failed. Try a current browser or 720p."),
        );
        if (recorder.state !== "inactive") recorder.stop();
        reject(failure);
      };
      recorder.onstop = () => {
        if (!failed)
          resolve({
            blob: new Blob(chunks, { type: recorder.mimeType }),
            extension: "webm",
            mimeType: recorder.mimeType,
            width: canvas.width,
            height: canvas.height,
            duration,
            fps,
            audioCodec: null,
          });
      };
    });
    // Map loads can be awaiting a frame when the recorder fails. Attach a
    // rejection handler immediately; the loop below propagates the same error.
    void result.catch(() => {});
    const abort = () => {
      failed = true;
      failure = cancelled();
      if (recorder.state !== "inactive") recorder.stop();
      rejectResult(failure);
    };
    signal?.addEventListener("abort", abort, { once: true });
    try {
      if (signal?.aborted) abort();
      if (failure) throw failure;
      recorder.start(250);
      const started = performance.now();
      let elapsed = 0;
      while (elapsed < duration) {
        if (failure) throw failure;
        if (signal?.aborted) throw cancelled();
        elapsed = Math.min(duration, (performance.now() - started) / 1000);
        await draw(elapsed);
        if (failure) throw failure;
        report("record", elapsed / duration);
        await new Promise((r) => setTimeout(r, 1000 / fps));
      }
      if (failure) throw failure;
      if (recorder.state !== "inactive") recorder.stop();
      return await result;
    } finally {
      signal?.removeEventListener("abort", abort);
      if (recorder.state !== "inactive") recorder.stop();
    }
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
