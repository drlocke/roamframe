/** Invented photos and a video for the film tests, painted in the browser: no
 * picture files in the repository, and the same pixels on every run. */
import { mediaItem } from "/model.js";

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const PALETTES = [
  {
    sky: ["#2f6fb0", "#a9d0ea", "#f6ead2"],
    far: "#7f9bb3",
    near: "#24452f",
    sun: "#fff4d2",
  },
  {
    sky: ["#27305e", "#c8607a", "#ffbf7a"],
    far: "#7a5a7c",
    near: "#1f1d30",
    sun: "#ffe3a8",
  },
  {
    sky: ["#5aa3cf", "#cfe8f2", "#ffffff"],
    far: "#8fb0bf",
    near: "#3b5d2c",
    sun: "#ffffff",
  },
  {
    sky: ["#16314f", "#56809c", "#e2c9a6"],
    far: "#58708a",
    near: "#1a2a2c",
    sun: "#fbdcae",
  },
];
function hexMix(a, b, t) {
  const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t)).join(",")})`;
}
/** A landscape with ridges, haze, a lake or a street of houses in front. */
export function scenePhoto(seed, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d"),
    r = random(seed * 7919 + 13),
    palette = PALETTES[seed % PALETTES.length],
    horizon = height * (0.45 + r() * 0.12),
    u = Math.sqrt(width * height);
  const sky = c.createLinearGradient(0, 0, 0, horizon * 1.1);
  palette.sky.forEach((color, i) => sky.addColorStop(i / 2, color));
  c.fillStyle = sky;
  c.fillRect(0, 0, width, height);
  const sx = width * (0.25 + r() * 0.5),
    sy = horizon * (0.45 + r() * 0.35),
    glow = c.createRadialGradient(sx, sy, 0, sx, sy, u * 0.5);
  glow.addColorStop(0, palette.sun);
  glow.addColorStop(0.07, palette.sun);
  glow.addColorStop(0.1, "rgba(255,240,205,.5)");
  glow.addColorStop(1, "rgba(255,240,205,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, width, height);
  for (let i = 0; i < 60; i++) {
    const x = r() * width,
      y = r() * horizon * 0.7,
      size = u * (0.03 + r() * 0.09),
      cloud = c.createRadialGradient(x, y, 0, x, y, size);
    cloud.addColorStop(0, "rgba(255,255,255,.2)");
    cloud.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = cloud;
    c.save();
    c.translate(0, y * 0.65);
    c.scale(1, 0.35);
    c.fillRect(x - size, y - size, size * 2, size * 2);
    c.restore();
  }
  for (let layer = 0; layer < 5; layer++) {
    const t = layer / 4,
      base = horizon + height * 0.07 * layer,
      waves = Array.from({ length: 9 }, (_, i) => ({
        f: (1.5 + i * i * 0.9 + r()) / width,
        a: (height * (0.1 - t * 0.05)) / (1 + i * 1.1),
        p: r() * 9,
      }));
    c.beginPath();
    c.moveTo(0, height);
    for (let x = 0; x <= width; x += Math.max(1, width / 900))
      c.lineTo(
        x,
        base -
          Math.abs(
            waves.reduce((s, w) => s + w.a * Math.sin(x * w.f * 6.28 + w.p), 0),
          ),
      );
    c.lineTo(width, height);
    c.fillStyle = hexMix(palette.far, palette.near, t);
    c.fill();
  }
  if (seed % 3 === 1) {
    // A street of houses with lit windows.
    let x = -u * 0.02;
    while (x < width) {
      const w = u * (0.07 + r() * 0.06),
        h = u * (0.16 + r() * 0.16),
        y = height * 0.9 - h;
      c.fillStyle = `hsl(${20 + r() * 25} ${30 + r() * 25}% ${48 + r() * 24}%)`;
      c.fillRect(x, y, w, height);
      c.fillStyle = "#8c4a35";
      c.fillRect(x - u * 0.004, y - u * 0.012, w + u * 0.008, u * 0.014);
      for (let row = 0; row < 4; row++)
        for (let column = 0; column < 3; column++) {
          c.fillStyle = r() < 0.4 ? "#ffe6a3" : "#33424a";
          c.fillRect(
            x + w * (0.14 + column * 0.28),
            y + h * (0.1 + row * 0.22),
            w * 0.15,
            h * 0.12,
          );
        }
      x += w;
    }
    c.fillStyle = "#4b4a4c";
    c.fillRect(0, height * 0.9, width, height * 0.1);
  } else {
    // Water that mirrors the light.
    const top = height * 0.8,
      water = c.createLinearGradient(0, top, 0, height);
    water.addColorStop(0, palette.sky[1]);
    water.addColorStop(1, palette.sky[0]);
    c.fillStyle = water;
    c.fillRect(0, top, width, height);
    for (let i = 0; i < 700; i++) {
      const y = top + r() ** 1.5 * (height - top);
      c.fillStyle = `rgba(255,250,230,${0.08 + r() * 0.2})`;
      c.fillRect(
        r() * width,
        y,
        u * (0.005 + r() * 0.03),
        Math.max(1, u * 0.0011),
      );
    }
  }
  // Fine detail everywhere: it shows shimmer and lost sharpness.
  for (let i = 0; i < 5000; i++) {
    c.fillStyle = r() < 0.5 ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.1)";
    c.fillRect(r() * width, r() * height, u * 0.0012, u * 0.0012);
  }
  return canvas;
}
/** A video of a boat crossing a bay, with its frame number and time. */
export function sceneVideo(seed, width, height, duration, fps = 30) {
  const still = scenePhoto(seed, width, height);
  return {
    width,
    height,
    duration,
    asked: [],
    async frame(seconds, { exact } = {}) {
      this.asked.push({ seconds, exact });
      const number = Math.floor(
          Math.max(0, Math.min(seconds, duration)) * fps + 1e-6,
        ),
        canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const c = canvas.getContext("2d"),
        at = number / fps,
        x = width * (0.12 + 0.16 * at),
        y = height * 0.86 + Math.sin(at * 3) * height * 0.004;
      c.drawImage(still, 0, 0);
      c.fillStyle = "#fffdf7";
      c.beginPath();
      c.moveTo(x, y - height * 0.16);
      c.lineTo(x + height * 0.09, y - height * 0.02);
      c.lineTo(x, y - height * 0.02);
      c.fill();
      c.fillStyle = "#6d3b26";
      c.beginPath();
      c.moveTo(x - height * 0.06, y);
      c.lineTo(x + height * 0.11, y);
      c.lineTo(x + height * 0.08, y + height * 0.03);
      c.lineTo(x - height * 0.03, y + height * 0.03);
      c.fill();
      c.font = `600 ${height * 0.05}px Arial`;
      c.fillStyle = "#fff";
      c.fillText(`${number}`, width * 0.46, height * 0.1);
      return canvas;
    },
  };
}
/** Shapes of phone, camera and panorama pictures, in film order. */
export const SHAPES = [
  [3024, 4032],
  [4032, 3024],
  [2160, 3840],
  [3000, 2000],
  [2400, 2400],
  [3840, 2160],
  [4800, 1800],
  [2000, 3000],
];
/** Items for `count` photos and one video, taken near the journey's stops. */
export function sceneItems(project, { photos = 7, video = true } = {}) {
  const stops = project.days.flatMap((day) => day.stops),
    items = [];
  for (let i = 0; i < photos; i++) {
    const stop = stops[Math.floor((i / photos) * stops.length)],
      [width, height] = SHAPES[i % SHAPES.length];
    items.push(
      mediaItem({
        id: `scene-${i}`,
        name: `scene-${i}.jpg`,
        width,
        height,
        takenAt: stop.arrival,
        lat: stop.lat,
        lng: stop.lng,
        place: { kind: "stop", stop: stop.id },
      }),
    );
  }
  if (video) {
    const stop = stops[Math.floor(stops.length * 0.6)];
    items.push(
      mediaItem({
        id: "scene-video",
        kind: "video",
        name: "bay.mp4",
        width: 1080,
        height: 1920,
        duration: 6,
        takenAt: stop.arrival,
        place: { kind: "stop", stop: stop.id },
        trim: 0.5,
      }),
    );
  }
  return items;
}
/** A source with these items. `missing` are not in this browser and `broken`
 * cannot be decoded, although the library believes so. */
export function sceneSource(items, { missing = [], broken = [] } = {}) {
  const pictures = new Map(),
    videos = new Map(),
    byId = new Map(items.map((item) => [item.id, item]));
  return {
    videos,
    has: (id) => byId.has(id) && !missing.includes(id),
    async photo(id, maxSide) {
      if (broken.includes(id)) throw new Error("decoding failed");
      const item = byId.get(id),
        scale = Math.min(1, maxSide / Math.max(item.width, item.height)),
        key = `${id}:${maxSide}`;
      if (!pictures.has(key)) {
        const full = scenePhoto(
            [...byId.keys()].indexOf(id),
            item.width,
            item.height,
          ),
          canvas = document.createElement("canvas");
        canvas.width = Math.round(item.width * scale);
        canvas.height = Math.round(item.height * scale);
        const c = canvas.getContext("2d");
        c.imageSmoothingQuality = "high";
        c.drawImage(full, 0, 0, canvas.width, canvas.height);
        pictures.set(key, canvas);
      }
      return pictures.get(key);
    },
    async video(id) {
      if (broken.includes(id)) throw new Error("decoding failed");
      const item = byId.get(id);
      if (!videos.has(id))
        videos.set(id, sceneVideo(3, item.width, item.height, item.duration));
      return videos.get(id);
    },
  };
}
