/** What the finished file is: its size in pixels, its codec settings and how
 * many bytes it takes. Free of the DOM and of the encoder library, so that the
 * editor can describe a film before it loads either. */

/** Instagram accepts Stories as H.264 in 4:2:0 with at most 25 Mbit/s and
 * 100 MB, at 23 to 60 frames per second, and splits anything beyond 60 seconds.
 * https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
 * "High" stays below all of that for a 60-second Story at 30 fps, yet spends
 * enough on thin map lines and photos that Instagram's own compression starts
 * from a clean picture. */
const BITS_PER_SECOND = Object.freeze({
  high: { 1080: 13_000_000, 720: 8_000_000 },
  standard: { 1080: 7_000_000, 720: 4_000_000 },
});
/** A Story longer than this is split by Instagram. */
export const STORY_SECONDS = 60;
/** The encoder may miss its target; beyond this a file is no longer practical
 * to keep in a phone's browser or to send on. The longest film at the highest
 * quality needs about 210 MiB. */
export const MAX_FILE_BYTES = 320 * 1024 * 1024;

/** Pixels of the film: the short side is the resolution. */
export function dimensions(s = {}) {
  const short = s.resolution === 720 ? 720 : 1080;
  return s.aspect === "landscape"
    ? { width: Math.round((short * 16) / 9), height: short }
    : s.aspect === "square"
      ? { width: short, height: short }
      : { width: short, height: Math.round((short * 16) / 9) };
}
/** Target bits per second for a picture of this size. */
export function videoBitrate({ width, height, fps = 30, quality = "high" }) {
  const rates = BITS_PER_SECOND[quality] ?? BITS_PER_SECOND.high,
    short = Math.min(width, height) <= 720 ? 720 : 1080,
    // Rates are for 9:16 and 16:9; a square has fewer pixels to describe.
    share = (width * height) / ((short * short * 16) / 9);
  // Twice the frames change half as much each: 60 fps needs half again as much.
  return Math.round(
    rates[short] * Math.min(1, share) ** 0.75 * (fps > 30 ? 1.5 : 1),
  );
}

const configurations = new Map();
/** The H.264 settings this browser's encoder accepts for a picture of this
 * size, or null. */
export async function videoConfiguration({
  width,
  height,
  fps = 30,
  bitrate = videoBitrate({ width, height, fps }),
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
              // Calm stretches take few bits and leave them to busy ones.
              bitrateMode: "variable",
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
