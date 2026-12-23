import { filmDays } from "./model.js";
import { chapterStart as planChapterStart } from "./film-plan.js";
import { prepareStory, storyTime } from "./film-story.js";
import {
  roadMapView,
  requestRoadFrame,
  disposeRoadMap,
  retryRoadMap,
} from "./road-map.js";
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
export function dimensions(s = {}) {
  const short = s.resolution === 720 ? 720 : 1080;
  return s.aspect === "landscape"
    ? { width: Math.round((short * 16) / 9), height: short }
    : s.aspect === "square"
      ? { width: short, height: short }
      : { width: short, height: Math.round((short * 16) / 9) };
}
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
export function supportedVideo() {
  if (typeof VideoEncoder !== "undefined")
    return { mimeType: "video/mp4", extension: "mp4", pipeline: "webcodecs" };
  if (
    typeof MediaRecorder === "undefined" ||
    typeof MediaRecorder.isTypeSupported !== "function" ||
    typeof HTMLCanvasElement === "undefined" ||
    !HTMLCanvasElement.prototype.captureStream
  )
    return null;
  const mimeType = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ].find((m) => MediaRecorder.isTypeSupported(m));
  return mimeType
    ? { mimeType, extension: "webm", pipeline: "recorder" }
    : null;
}
/** Renders the film, or only its part between `from` and `to` seconds. */
export async function exportVideo(
  project,
  { onProgress = () => {}, signal, from = 0, to = Infinity } = {},
) {
  if (!filmDays(project).some((d) => d.trace.length))
    throw new Error("Include a day with recorded route points.");
  if (signal?.aborted) throw new DOMException("Export cancelled", "AbortError");
  const { width, height } = dimensions(project.settings),
    canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const view = roadMapView(canvas),
    plan = prepareStory(project),
    end = Math.min(plan.film.duration, to),
    duration = end - from,
    // 60 fps spends half as many bits per frame at the same rate; give it
    // half again as much so fast pans stay sharp.
    bitrate =
      (width * height >= 1900000 ? 16000000 : 9000000) *
      (project.settings.fps > 30 ? 1.5 : 1);
  view.enableExportSnapshots();
  try {
    onProgress({ progress: 0, message: "Loading the map…" });
    await view.draw(plan, from, { signal });
    // Prefer deterministic silent H.264 MP4. Tile loading can take as long as needed
    // between encoded frames without introducing pauses into the finished film.
    if (typeof VideoEncoder !== "undefined") {
      const { canEncodeMp4, exportMp4 } = await import("./mp4-export.js");
      if (
        await canEncodeMp4({
          width,
          height,
          fps: project.settings.fps,
          bitrate,
        })
      ) {
        onProgress({ progress: 0.01, message: "Preparing your Story clip…" });
        return await exportMp4({
          canvas,
          duration,
          fps: project.settings.fps,
          drawFrame: async (seconds) => {
            await view.draw(plan, from + seconds, { signal });
          },
          onProgress: (progress) =>
            onProgress({
              progress:
                0.01 +
                0.99 *
                  (typeof progress === "number" ? progress : progress.progress),
              message: "Rendering map and encoding MP4…",
            }),
          signal,
          bitrate,
        });
      }
    }
    return await recordCompatibility(canvas, view, plan, project, {
      onProgress,
      signal,
      from,
      duration,
    });
  } finally {
    disposeRoadMap(canvas);
    canvas.width = 1;
    canvas.height = 1;
  }
}
async function recordCompatibility(
  canvas,
  view,
  plan,
  project,
  { onProgress, signal, from, duration },
) {
  const mime = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ].find(
    (m) =>
      typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m),
  );
  if (!mime || !canvas.captureStream)
    throw new Error(
      "H.264 MP4 encoding is unavailable here. Use current Chrome, Edge, or Safari for the Instagram preset.",
    );
  const s = project.settings,
    stream = canvas.captureStream(s.fps);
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
          if (bytes > 160 * 1024 * 1024) {
            failed = true;
            failure = new Error(
              "Video exceeded the 160 MiB memory limit. Choose a shorter film or 720p.",
            );
            if (recorder.state !== "inactive") recorder.stop();
            reject(failure);
          } else chunks.push(e.data);
        }
      };
      recorder.onerror = () => {
        failed = true;
        failure = new Error(
          "The video recorder failed. Try a current browser or 720p.",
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
            audioCodec: null,
          });
      };
    });
    // Map loads can be awaiting a frame when the recorder fails. Attach a
    // rejection handler immediately; the loop below propagates the same error.
    void result.catch(() => {});
    const abort = () => {
      failed = true;
      failure = new DOMException("Export cancelled", "AbortError");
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
        if (signal?.aborted)
          throw new DOMException("Export cancelled", "AbortError");
        elapsed = Math.min(duration, (performance.now() - started) / 1000);
        await view.draw(plan, from + elapsed, { signal });
        if (failure) throw failure;
        onProgress({
          progress: elapsed / duration,
          message: "Recording WebM compatibility video…",
        });
        await new Promise((r) => setTimeout(r, 1000 / s.fps));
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
