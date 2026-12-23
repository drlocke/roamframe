import {
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
  VideoSample,
  VideoSampleSource,
} from "./vendor/media-codecs.mjs";
import { t } from "./i18n.js";
import { frameConverter } from "./video-frames.js";
import {
  MAX_FILE_BYTES,
  canEncodeMp4,
  videoBitrate,
  videoConfiguration,
} from "./video-format.js";

export { canEncodeMp4 };

const PIECE_BYTES = 4 * 1024 * 1024;
const PICTURES_AHEAD = 2;
const abortError = () => new DOMException("Export cancelled", "AbortError");

function withAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(promise)
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", onAbort));
  });
}

/** The file while it is written. Finished pieces become Blobs, which a browser
 * can move out of memory, so a long film never needs one block of its size.
 * Only the first piece stays writable: the index of the film goes there last. */
function filePieces() {
  let head = null;
  const pieces = [];
  let end = 0;
  return {
    stream: new WritableStream({
      write({ data, position }) {
        if (position === end) {
          if (head) pieces.push(new Blob([data]));
          else head = data.slice();
          end += data.byteLength;
        } else if (position + data.byteLength <= head.byteLength)
          head.set(data, position);
        else throw new Error("The film's index does not fit its file.");
      },
    }),
    blob: (type) => new Blob(head ? [head, ...pieces] : [], { type }),
  };
}

/** Lets the page react to a cancel button between two frames. Unlike a timer,
 * a message is not slowed down while the tab is in the background. */
function breather() {
  const { port1, port2 } = new MessageChannel();
  let last = performance.now();
  return {
    async pause() {
      if (performance.now() - last < 40) return;
      await new Promise((resolve) => {
        port1.onmessage = resolve;
        port2.postMessage(null);
      });
      last = performance.now();
    },
    close: () => port1.close(),
  };
}

/** Deterministic, frame-timed H.264 MP4 as Instagram takes it: High profile,
 * limited-range BT.709 in 4:2:0, closed groups of two seconds, square pixels,
 * the index at the front of the file and no edit list. Map loading/painting may
 * take any amount of wall time: encoded frame timestamps still remain exactly
 * n/fps. The Story renderer is intentionally video-only; no audio track is
 * created.
 */
export async function exportMp4({
  canvas,
  duration,
  fps = 30,
  drawFrame,
  audioBuffer = null,
  onProgress = () => {},
  signal,
  bitrate = videoBitrate({ width: canvas?.width, height: canvas?.height, fps }),
  maxBytes = MAX_FILE_BYTES,
}) {
  if (
    !canvas ||
    typeof drawFrame !== "function" ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 90
  )
    throw Error(t("Choose a film duration of up to 90 seconds."));
  if (signal?.aborted) throw abortError();
  if (audioBuffer !== null && audioBuffer !== undefined)
    throw Error("Audio export is unavailable: Roamframe films are silent.");
  const config = await videoConfiguration({
    width: canvas.width,
    height: canvas.height,
    fps,
    bitrate,
  });
  if (!config)
    throw Error(
      t(
        "This browser cannot encode H.264 MP4 at the selected size. Try current Chrome, Edge, or Safari, or use the WebM fallback.",
      ),
    );
  const frameCount = Math.max(1, Math.round(duration * fps)),
    file = filePieces();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "reserve" }),
    target: new StreamTarget(file.stream, {
      chunked: true,
      chunkSize: PIECE_BYTES,
    }),
  });
  let encodedBytes = 0,
    encodedFrames = 0,
    fatal = null,
    videoCodec = config.codec;
  const countPacket = (packet) => {
    encodedBytes += packet.byteLength;
    if (encodedBytes > maxBytes)
      fatal ??= Error(
        t(
          "The film grew beyond {size} MiB, more than a browser can reliably keep. Choose standard quality, 30 fps, 720p or a shorter film.",
          { size: Math.round(maxBytes / 1024 / 1024) },
        ),
      );
    if (fatal) void output.cancel().catch(() => {});
    encodedFrames++;
    onProgress(Math.min(0.99, encodedFrames / frameCount));
  };
  const videoSource = new VideoSampleSource({
    codec: "avc",
    fullCodecString: config.codec,
    quality: new Quality({ bitrate, bitrateMode: "variable" }),
    latencyMode: "quality",
    keyFrameInterval: 2,
    onEncoderConfig: (c) => (videoCodec = c.codec),
    onEncodedPacket: countPacket,
  });
  output.addVideoTrack(videoSource, {
    frameRate: fps,
    maximumPacketCount: frameCount,
  });
  const check = () => {
    if (signal?.aborted) throw abortError();
    if (fatal) throw fatal;
  };
  const onAbort = () => {
    void output.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  const converter = frameConverter(canvas),
    rest = breather();
  try {
    onProgress(0);
    await withAbort(output.start(), signal);
    // The next picture is drawn while the last ones are still being converted
    // and encoded; `encode` waits while the encoder has four frames to do.
    const captured = [];
    let next = 0;
    const encode = async () => {
      const { frame, picture } = captured.shift(),
        timing = { timestamp: frame / fps, duration: 1 / fps },
        converted = await withAbort(
          converter.frame(picture, timing.timestamp, timing.duration),
          signal,
        );
      if (!converted) {
        captured.length = 0;
        next = frame;
        return;
      }
      const sample = new VideoSample(converted, timing);
      try {
        await withAbort(
          videoSource.add(sample, { keyFrame: frame % (fps * 2) === 0 }),
          signal,
        );
      } finally {
        sample.close();
      }
    };
    while (next < frameCount || captured.length) {
      check();
      if (next < frameCount) {
        await withAbort(drawFrame(next / fps), signal);
        check();
        captured.push({ frame: next++, picture: converter.capture() });
      }
      if (captured.length > PICTURES_AHEAD || next >= frameCount)
        await encode();
      await rest.pause();
    }
    videoSource.close();
    check();
    await withAbort(output.finalize(), signal);
    check();
    const mimeType = await output.getMimeType(),
      blob = file.blob(mimeType);
    if (!encodedFrames || !blob.size)
      throw Error(t("The browser’s encoder returned an empty film. Try 720p."));
    onProgress(1);
    return {
      blob,
      extension: "mp4",
      mimeType,
      width: canvas.width,
      height: canvas.height,
      duration: frameCount / fps,
      fps,
      frames: frameCount,
      videoCodec,
      audioCodec: null,
    };
  } catch (e) {
    if (output.state !== "finalized" && output.state !== "canceled")
      await output.cancel().catch(() => {});
    if (signal?.aborted) throw abortError();
    if (fatal) throw fatal;
    throw e;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    converter.close();
    rest.close();
  }
}
