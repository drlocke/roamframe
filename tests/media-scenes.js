/** Draws invented photos and videos in a browser page, for the tests. */
import { jpegWithExif } from "./media-fixtures.js";

/** Runs in the page: a hilly landscape, different for each `seed`. */
function drawScene({ width, height, seed }) {
  const canvas = document.createElement("canvas"),
    g = canvas.getContext("2d"),
    hue = (seed * 67) % 360,
    random = (n) => Math.abs(Math.sin(seed * 12.9898 + n * 78.233)) % 1;
  canvas.width = width;
  canvas.height = height;
  const sky = g.createLinearGradient(0, 0, 0, height * 0.7);
  sky.addColorStop(0, `hsl(${200 + random(1) * 30} 60% 62%)`);
  sky.addColorStop(1, `hsl(${20 + random(2) * 30} 80% 84%)`);
  g.fillStyle = sky;
  g.fillRect(0, 0, width, height);
  g.fillStyle = "#fff6d8";
  g.beginPath();
  g.arc(
    width * (0.2 + random(3) * 0.6),
    height * 0.24,
    height * 0.06,
    0,
    Math.PI * 2,
  );
  g.fill();
  for (let layer = 0; layer < 4; layer++) {
    g.fillStyle = `hsl(${(hue + layer * 14) % 360} ${24 + layer * 7}% ${62 - layer * 12}%)`;
    g.beginPath();
    g.moveTo(0, height);
    for (let x = 0; x <= width; x += width / 60)
      g.lineTo(
        x,
        height * (0.42 + layer * 0.14) +
          Math.sin((x / width) * (5 + layer * 2) + seed + layer) *
            height *
            0.06,
      );
    g.lineTo(width, height);
    g.fill();
  }
  return new Promise((resolve) =>
    canvas.toBlob(
      (blob) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.readAsDataURL(blob);
      },
      "image/jpeg",
      0.9,
    ),
  );
}

/** Runs in the page: an MP4 in which every frame carries its number, as eight
 * black or white bars across the upper half (lowest bit first). */
async function drawVideo({ frames, fps, width, height, rotation, created }) {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output } =
      await import("/vendor/media-codecs.mjs"),
    canvas = document.createElement("canvas"),
    g = canvas.getContext("2d"),
    output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target: new BufferTarget(),
    });
  canvas.width = width;
  canvas.height = height;
  const source = new CanvasSource(canvas, {
    codec: "avc",
    bitrate: 2e6,
    // Seldom, as in files from phones, so seeking has something to do.
    keyFrameInterval: 1,
  });
  output.addVideoTrack(source, { frameRate: fps, rotation });
  await output.start();
  for (let i = 0; i < frames; i++) {
    g.fillStyle = `hsl(${(i * 3) % 360} 40% 60%)`;
    g.fillRect(0, 0, width, height);
    for (let bit = 0; bit < 8; bit++) {
      g.fillStyle = (i >> bit) & 1 ? "#fff" : "#000";
      g.fillRect((bit * width) / 8, 0, width / 8, height / 2);
    }
    await source.add(i / fps, 1 / fps);
  }
  await output.finalize();
  const bytes = new Uint8Array(output.target.buffer);
  if (created) {
    // The creation time in the movie header counts seconds from 1904.
    const at = bytes.findIndex(
        (_, i) =>
          bytes[i] === 109 &&
          bytes[i + 1] === 118 &&
          bytes[i + 2] === 104 &&
          bytes[i + 3] === 100,
      ),
      view = new DataView(bytes.buffer),
      seconds = Math.round(Date.parse(created) / 1000) + 2082844800;
    if (bytes[at + 4] === 1) view.setBigUint64(at + 8, BigInt(seconds));
    else view.setUint32(at + 8, seconds);
  }
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

/** A JPEG as a file for `setInputFiles`; `exif` as in `exifBlock`. */
export async function photo(
  page,
  name,
  exif,
  { width = 1200, height = 900, seed = 1 } = {},
) {
  const jpeg = Buffer.from(
    await page.evaluate(drawScene, { width, height, seed }),
    "base64",
  );
  return {
    name,
    mimeType: "image/jpeg",
    buffer: exif ? Buffer.from(jpegWithExif(exif, jpeg)) : jpeg,
  };
}
/** An MP4 whose recording started at `created` (an ISO time). */
export async function clip(
  page,
  name,
  created,
  { frames = 90, fps = 30, width = 640, height = 360, rotation = 0 } = {},
) {
  return {
    name,
    mimeType: "video/mp4",
    buffer: Buffer.from(
      await page.evaluate(drawVideo, {
        frames,
        fps,
        width,
        height,
        rotation,
        created,
      }),
      "base64",
    ),
  };
}
