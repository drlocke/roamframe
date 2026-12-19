/** Create and verify a small silent preview of the verified eight-second example.
 * Requires installed Playwright Chromium and its system libraries. Uses only a
 * temporary loopback server; no files are uploaded or published.
 * Usage: node scripts/small-preview.mjs [input.mp4] [output.mp4]
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { chromium } from "playwright";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";

const root = fileURLToPath(new URL("..", import.meta.url));
const inputPath = path.resolve(
  process.argv[2] ||
    path.join(root, "public/examples/bordeaux-valencia.mp4"),
);
const outputPath = path.resolve(
  process.argv[3] || path.join(root, "delivery/Roamframe-1.7.0-preview.mp4"),
);
if (process.argv.length > 4 || outputPath === inputPath)
  throw new Error(
    "Use distinct input/output paths: node scripts/small-preview.mjs [input.mp4] [output.mp4]",
  );
if (path.extname(outputPath).toLowerCase() !== ".mp4")
  throw new Error("Output must have an .mp4 extension");
const metadataPath = outputPath.replace(/\.mp4$/i, ".metadata.json");
const pendingPath = outputPath + ".pending";
const sourceBytes = await readFile(inputPath);
const source = new Input({
  source: new BufferSource(sourceBytes),
  formats: ALL_FORMATS,
});
let sourceInfo;
try {
  const track = await source.getPrimaryVideoTrack();
  assert.ok(track, "Source has no video track");
  const stats = await track.computePacketStats();
  sourceInfo = {
    width: await track.getDisplayWidth(),
    height: await track.getDisplayHeight(),
    duration: await source.computeDuration(),
    frames: stats.packetCount,
    fps: stats.averagePacketRate,
    videoCodec: track.codec,
    audioCodec: (await source.getPrimaryAudioTrack())?.codec ?? null,
    bytes: sourceBytes.byteLength,
    sha256: createHash("sha256").update(sourceBytes).digest("hex"),
  };
  assert.equal(sourceInfo.width, 1080, "Use the new Full HD example as source");
  assert.equal(sourceInfo.height, 1920);
  assert.equal(
    sourceInfo.frames,
    240,
    "Use the new eight-second example, not the older 60-second film",
  );
  assert.equal(sourceInfo.fps, 30);
  assert.ok(Math.abs(sourceInfo.duration - 8) < 0.04);
} finally {
  source.dispose();
}
await mkdir(path.dirname(outputPath), { recursive: true });
const app = express();
app.disable("x-powered-by");
app.get("/", (_req, res) =>
  res
    .type("html")
    .send(
      "<!doctype html><html lang='en'><head><meta charset='utf-8'><title>Local Roamframe preview verification</title></head><body><p>Local preview verification.</p></body></html>",
    ),
);
app.get("/mediabunny.mjs", (_req, res) =>
  res.sendFile(
    path.join(root, "node_modules/mediabunny/dist/bundles/mediabunny.min.mjs"),
  ),
);
app.get("/source.mp4", (_req, res) => res.sendFile(inputPath));
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve, reject) => {
  server.once("listening", resolve);
  server.once("error", reject);
});
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
  });
  const context = await browser.newContext({ acceptDownloads: true });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.hostname === "127.0.0.1" ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  await page.exposeFunction("report", (value) =>
    console.log(JSON.stringify(value)),
  );
  await page.goto("http://127.0.0.1:" + server.address().port + "/");
  const info = await page.evaluate(async () => {
    const {
      ALL_FORMATS,
      BufferTarget,
      Conversion,
      Input,
      Mp4OutputFormat,
      Output,
      Quality,
      UrlSource,
    } = await import("/mediabunny.mjs");
    const input = new Input({
      source: new UrlSource("/source.mp4"),
      formats: ALL_FORMATS,
    });
    const target = new BufferTarget();
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target,
    });
    let result;
    const started = performance.now();
    try {
      const conversion = await Conversion.init({
        input,
        output,
        tracks: "primary",
        video: {
          width: 540,
          height: 960,
          fit: "contain",
          frameRate: 30,
          codec: "avc",
          quality: new Quality({ bitrate: 1000000, bitrateMode: "constant" }),
          keyFrameInterval: 2,
          forceTranscode: true,
        },
        audio: { discard: true },
      });
      const unexpected = conversion.discardedTracks.filter(
        (track) => track.reason !== "discarded_by_user",
      );
      if (!conversion.isValid || unexpected.length)
        throw new Error(
          "Preview conversion unavailable: " +
            JSON.stringify(unexpected.map((track) => track.reason)),
        );
      let last = -1;
      conversion.onProgress = (progress, processedTime) => {
        const step = Math.floor(progress * 10);
        if (step !== last) {
          last = step;
          window.report({
            progress,
            processedTime,
            seconds: (performance.now() - started) / 1000,
          });
        }
      };
      await conversion.execute();
      if (!target.buffer) throw new Error("Conversion produced no video");
      const blob = new Blob([target.buffer], { type: "video/mp4" });
      window.smallPreview = URL.createObjectURL(blob);
      const video = document.createElement("video");
      video.muted = true;
      video.src = window.smallPreview;
      document.body.append(video);
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = () =>
          reject(new Error("Preview metadata failed to decode"));
      });
      result = {
        width: video.videoWidth,
        height: video.videoHeight,
        duration: video.duration,
        bytes: blob.size,
        mimeType: blob.type,
      };
      await video.play();
      await new Promise((resolve) => setTimeout(resolve, 250));
      result.played = video.currentTime > 0;
      video.pause();
      result.playbackAudioTracks = video.captureStream
        ? video.captureStream().getAudioTracks().length
        : null;
      const canvas = document.createElement("canvas");
      canvas.width = 54;
      canvas.height = 96;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      result.seeks = [];
      for (const time of [0.32, 2.08, 4, 5.92, 7.8]) {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(
            () => reject(new Error("Preview seek timed out at " + time)),
            15000,
          );
          video.addEventListener(
            "seeked",
            () => {
              clearTimeout(timeout);
              resolve();
            },
            { once: true },
          );
          video.currentTime = time;
        });
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let darkest = 255,
          lightest = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const value = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
          darkest = Math.min(darkest, value);
          lightest = Math.max(lightest, value);
        }
        if (lightest - darkest < 10)
          throw new Error("Preview frame appears blank at " + time);
        result.seeks.push({
          time,
          decodedTime: video.currentTime,
          luminanceRange: lightest - darkest,
        });
      }
      result.transcodeSeconds = (performance.now() - started) / 1000;
    } finally {
      input.dispose();
    }
    return result;
  });
  assert.equal(info.width, 540);
  assert.equal(info.height, 960);
  assert.ok(Math.abs(info.duration - 8) < 0.04);
  assert.ok(info.played, "Preview must actually play");
  if (info.playbackAudioTracks !== null)
    assert.equal(info.playbackAudioTracks, 0);
  assert.ok(
    info.bytes > 50000 && info.bytes < 3000000,
    "Preview should remain a small useful transfer",
  );
  const download = page.waitForEvent("download");
  await page.evaluate(() => {
    const a = document.createElement("a");
    a.href = window.smallPreview;
    a.download = "Roamframe-preview.mp4";
    a.click();
  });
  await (await download).saveAs(pendingPath);
  const bytes = await readFile(pendingPath);
  const decoded = new Input({
    source: new BufferSource(bytes),
    formats: ALL_FORMATS,
  });
  try {
    const video = await decoded.getPrimaryVideoTrack();
    assert.ok(video);
    assert.equal(
      await decoded.getPrimaryAudioTrack(),
      null,
      "Preview must contain no audio track",
    );
    const stats = await video.computePacketStats();
    assert.equal(video.codec, "avc");
    assert.equal(stats.packetCount, 240);
    assert.equal(stats.averagePacketRate, 30);
    assert.equal(await video.getDisplayWidth(), 540);
    assert.equal(await video.getDisplayHeight(), 960);
    assert.ok(Math.abs((await decoded.computeDuration()) - 8) < 0.04);
    Object.assign(info, {
      videoCodec: video.codec,
      audioCodec: null,
      frames: stats.packetCount,
      fps: stats.averagePacketRate,
      tracks: { video: stats },
      sha256: createHash("sha256").update(bytes).digest("hex"),
    });
  } finally {
    decoded.dispose();
  }
  await rename(pendingPath, outputPath);
  const metadata = {
    testedAt: new Date().toISOString(),
    browser: browser.version(),
    source:
      "Verified full-resolution fictional Bordeaux–Valencia example, transcoded locally without rerendering maps",
    sourceVideo: sourceInfo,
    ...info,
  };
  await writeFile(metadataPath, JSON.stringify(metadata, null, 2) + "\n");
  console.log(
    "PASS small silent Story preview",
    JSON.stringify({ output: outputPath, metadata: metadataPath, ...info }),
  );
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
  await unlink(pendingPath).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
}
