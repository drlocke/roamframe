import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
} from "./vendor/media-codecs.mjs";

const BYTE_LIMIT = 160 * 1024 * 1024;
const configurations = new Map();
const abortError = () => new DOMException("Export cancelled", "AbortError");

async function videoConfiguration({
  width,
  height,
  fps = 30,
  bitrate = 16000000,
}) {
  if (
    typeof VideoEncoder === "undefined" ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 2 ||
    height < 2 ||
    width % 2 ||
    height % 2 ||
    ![24, 30, 60].includes(fps)
  )
    return null;
  const key = `${width}:${height}:${fps}:${bitrate}`;
  if (!configurations.has(key))
    configurations.set(
      key,
      (async () => {
        // Level 4.0 supports the 1080x1920 / 30 fps Reel preset and level 4.2
        // its 60 fps variant. Prefer High profile for detailed road labels,
        // with Main and Baseline as compatibility fall-backs.
        const level = fps > 30 ? "2a" : "28";
        for (const codec of [
          `avc1.6400${level}`,
          `avc1.4d00${level}`,
          `avc1.4200${level}`,
        ]) {
          try {
            const config = {
              codec,
              width,
              height,
              framerate: fps,
              bitrate,
              avc: { format: "avc" },
              latencyMode: "quality",
            };
            if ((await VideoEncoder.isConfigSupported(config)).supported)
              return config;
          } catch {
            /* Try the next actual browser encoder configuration. */
          }
        }
        return null;
      })(),
    );
  return configurations.get(key);
}

export async function canEncodeMp4(options) {
  return !!(await videoConfiguration(options));
}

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

/** Deterministic, frame-timed H.264 MP4. Map loading/painting may take any
 * amount of wall time: encoded frame timestamps still remain exactly n/fps.
 * The Story renderer is intentionally video-only; no audio track is created.
 */
export async function exportMp4({
  canvas,
  duration,
  fps = 30,
  drawFrame,
  audioBuffer = null,
  onProgress = () => {},
  signal,
  bitrate = 16000000,
}) {
  if (
    !canvas ||
    typeof drawFrame !== "function" ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 90
  )
    throw Error("Choose a film duration of up to 90 seconds.");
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
      "This browser cannot encode H.264 MP4 at the selected size. Try current Chrome, Edge, or Safari, or use the WebM fallback.",
    );
  const frameCount = Math.round(duration * fps),
    target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "reserve" }),
    target,
  });
  let encodedBytes = 0,
    encodedFrames = 0,
    fatal = null,
    videoCodec = config.codec;
  const countPacket = (packet) => {
    encodedBytes += packet.byteLength;
    if (encodedBytes > BYTE_LIMIT)
      fatal = Error(
        "Video exceeded the 160 MiB memory limit. Choose 720p or a shorter film.",
      );
    if (fatal) void output.cancel().catch(() => {});
    encodedFrames++;
    onProgress(Math.min(0.98, encodedFrames / frameCount));
  };
  const videoSource = new CanvasSource(canvas, {
    codec: "avc",
    fullCodecString: config.codec,
    quality: new Quality({ bitrate }),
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
  try {
    onProgress(0);
    await withAbort(output.start(), signal);
    for (let frame = 0; frame < frameCount; frame++) {
      check();
      await withAbort(drawFrame(frame / fps), signal);
      check();
      await withAbort(
        videoSource.add(frame / fps, 1 / fps, {
          keyFrame: frame % (fps * 2) === 0,
        }),
        signal,
      );
      // Leave room for cancellation and browser UI between expensive map frames.
      if (frame % 6 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    videoSource.close();
    check();
    await withAbort(output.finalize(), signal);
    check();
    if (!target.buffer?.byteLength || target.buffer.byteLength > BYTE_LIMIT)
      throw Error(
        "The MP4 was empty or exceeded the memory limit. Try a shorter film.",
      );
    const mimeType = await output.getMimeType();
    const blob = new Blob([target.buffer], { type: mimeType });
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
  }
}
