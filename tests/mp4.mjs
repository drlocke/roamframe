import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createApp } from "../server.js";
import { readMp4 } from "./mp4-boxes.mjs";
import { openSettingGroups } from "./setting-groups.js";

const temp = await mkdtemp(path.join(os.tmpdir(), "roamframe-mp4-"));
const app = await createApp({
  production: false,
});
const server = app.listen(0);
await new Promise((r) => server.once("listening", r));
const base = `http://localhost:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const context = await browser.newContext({ acceptDownloads: true }),
    page = await context.newPage();
  await openSettingGroups(page);
  await page.addInitScript(() =>
    localStorage.setItem("roamframe-welcome", "seen"),
  );
  await page.goto(base);
  const result = await page.evaluate(async () => {
    const { canEncodeMp4, exportMp4 } = await import("/mp4-export.js"),
      canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    if (!(await canEncodeMp4({ width: 1080, height: 1920, fps: 30 })))
      throw Error(
        "The browser lacks the H.264 encoder required by this MP4 test.",
      );
    let progress = 0;
    const encoded = await exportMp4({
      canvas,
      duration: 15,
      fps: 30,
      onProgress: (p) => (progress = p),
      drawFrame: async (time) => {
        ctx.fillStyle = "#e8eedc";
        ctx.fillRect(0, 0, 1080, 1920);
        ctx.strokeStyle = "#dc3545";
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(50, 1700);
        ctx.lineTo(100 + time * 50, 200 + time * 80);
        ctx.stroke();
        ctx.fillStyle = "#165c45";
        ctx.fillRect(100 + time * 50, 200 + time * 80, 160, 80);
        ctx.fillStyle = "#244439";
        ctx.font = "40px sans-serif";
        ctx.fillText("Synthetic codec validation", 50, 100);
      },
    });
    const url = URL.createObjectURL(encoded.blob),
      video = document.createElement("video");
    video.muted = true;
    video.src = url;
    document.body.append(video);
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(Error("MP4 decode failed"));
    });
    await video.play();
    await new Promise((r) => setTimeout(r, 200));
    const played = video.currentTime > 0;
    video.pause();
    const audioTracks = video.captureStream
      ? video.captureStream().getAudioTracks().length
      : null;
    let rejectedAudio = false;
    try {
      await exportMp4({
        canvas,
        duration: 8,
        fps: 30,
        drawFrame: async () => {},
        audioBuffer: { legacyMusic: true },
      });
    } catch (error) {
      rejectedAudio = /films are silent/.test(error.message);
    }
    const controller = new AbortController();
    let cancelled = false,
      draws = 0;
    try {
      await exportMp4({
        canvas,
        duration: 15,
        fps: 30,
        signal: controller.signal,
        drawFrame: async () => {
          if (++draws === 3) controller.abort();
        },
      });
    } catch (error) {
      cancelled = error.name === "AbortError";
    }
    const originalEncoder = window.VideoEncoder;
    Object.defineProperty(window, "VideoEncoder", {
      value: undefined,
      configurable: true,
    });
    const unsupported = await canEncodeMp4({
      width: 720,
      height: 1280,
      fps: 24,
    });
    Object.defineProperty(window, "VideoEncoder", {
      value: originalEncoder,
      configurable: true,
    });
    window.testMp4 = url;
    return {
      mimeType: encoded.mimeType,
      width: video.videoWidth,
      height: video.videoHeight,
      duration: encoded.duration,
      decodedDuration: video.duration,
      fps: encoded.fps,
      frames: encoded.frames,
      videoCodec: encoded.videoCodec,
      audioCodec: encoded.audioCodec,
      bytes: encoded.blob.size,
      played,
      audioTracks,
      rejectedAudio,
      progress,
      cancelled,
      draws,
      unsupported,
    };
  });
  assert.equal(result.width, 1080);
  assert.equal(result.height, 1920);
  assert.equal(result.duration, 15);
  assert.equal(result.frames, 450);
  assert.equal(result.fps, 30);
  assert.match(result.videoCodec, /^avc1/);
  assert.equal(result.audioCodec, null);
  assert.ok(result.played);
  if (result.audioTracks !== null) assert.equal(result.audioTracks, 0);
  assert.ok(result.rejectedAudio);
  assert.ok(result.decodedDuration >= 14.99 && result.decodedDuration < 15.01);
  assert.equal(result.progress, 1);
  assert.ok(result.cancelled);
  assert.equal(result.draws, 3);
  assert.equal(result.unsupported, false);
  await mkdir("artifacts", { recursive: true });
  const download = page.waitForEvent("download");
  await page.evaluate(() => {
    const a = document.createElement("a");
    a.href = window.testMp4;
    a.download = "mp4-codec-proof.mp4";
    a.click();
  });
  await (await download).saveAs("artifacts/mp4-codec-proof.mp4");
  const { order, tracks } = readMp4(
      await readFile("artifacts/mp4-codec-proof.mp4"),
    ),
    [video] = tracks;
  assert.equal(tracks.length, 1, "The film is silent: one video track");
  assert.equal(video.handler, "vide");
  assert.equal(video.codec, "avc1");
  assert.equal(video.samples, 450);
  assert.deepEqual([video.width, video.height], [1080, 1920]);
  // What Instagram asks for: the index at the front and no edit list.
  assert.ok(order.indexOf("moov") < order.indexOf("mdat"), order.join());
  assert.equal(video.edits, undefined);
  // High profile at level 4.0, which every phone decodes in hardware.
  assert.equal(video.profile, 100);
  assert.equal(video.level, 40);
  // Colours are declared as what they are, so that no player has to guess.
  assert.deepEqual(video.colour, {
    kind: "nclx",
    primaries: 1,
    transfer: 1,
    matrix: 1,
    fullRange: false,
  });
  if (video.pixel) assert.equal(video.pixel[0], video.pixel[1]);
  // A keyframe every two seconds, all pictures in order and evenly spaced.
  assert.deepEqual(
    video.keyframes,
    [0, 60, 120, 180, 240, 300, 360, 420],
    "closed groups of two seconds",
  );
  assert.equal(video.reordered, undefined);
  assert.equal(video.times.length, 1);
  assert.equal(video.times[0].ticks / video.timescale, 1 / 30);
  await writeFile(
    "artifacts/mp4-results.json",
    JSON.stringify({ browser: browser.version(), result, tracks }, null, 2),
  );
  console.log(
    "PASS silent deterministic H.264 MP4, 1080x1920 / 30fps / 450 frames / 15s, playback, no audio track, rejected audio input, cancellation and unsupported encoder",
    JSON.stringify(result),
  );
} finally {
  if (browser) await browser.close();
  await new Promise((r) => server.close(r));
  await rm(temp, { recursive: true, force: true });
}
