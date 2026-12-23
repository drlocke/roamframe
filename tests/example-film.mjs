import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { createApp } from "../server.js";
import { openSettingGroups } from "./setting-groups.js";

const verifyExisting = process.argv.includes("--verify-existing");
const cleanSatellite = process.argv.includes("--clean-satellite");
const satellite = cleanSatellite || process.argv.includes("--satellite");
const selectedStyle = cleanSatellite
  ? "satellite-clean"
  : satellite
    ? "satellite"
    : "road-clean";
if (satellite && verifyExisting)
  throw Error("Satellite proof requests a real export.");
const videoFile = satellite
  ? "artifacts/bordeaux-valencia-satellite.mp4"
  : "public/examples/bordeaux-valencia.mp4";
const resultFile = satellite
  ? "artifacts/satellite-film-results.json"
  : "artifacts/example-film-results.json";
const shotPrefix = satellite
  ? "artifacts/satellite-frame"
  : "public/docs/example-frame";
const temp = await mkdtemp(path.join(os.tmpdir(), "roamframe-example-film-"));
const app = await createApp({
  production: false,
});
const server = app.listen(0);
await new Promise((r) => server.once("listening", r));
let browser, progressTimer;
try {
  browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    acceptDownloads: true,
  });
  const page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openSettingGroups(page);
  await page.addInitScript(() => {
    sessionStorage.setItem("roamframe-welcome", "seen");
    window.filmText = new Set();
    window.creditDraws = new Map();
    window.finalOverviewFrame = null;
    window.nativeCreditFrames = [];
    window.nativeTextRuns = new Map();
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (this.canvas.width === 1080 && this.canvas.height === 1920) {
        window.filmText.add(String(text));
        if (String(text).length === 1) {
          const key = `${this.font}:${args[1]}`,
            previous = window.nativeTextRuns.get(key);
          const run =
            !previous || args[0] <= previous.lastX
              ? { text: "", lastX: -Infinity }
              : previous;
          run.text += String(text);
          run.lastX = args[0];
          window.nativeTextRuns.set(key, run);
        }
        if (/OpenMapTiles|EOxCloudless|Copernicus/.test(String(text)))
          window.creditDraws.set(String(text), {
            text: String(text),
            x: args[0],
            y: args[1],
          });
        if (
          this.canvas.dataset.statsOpacity === "1" &&
          this.canvas.dataset.overviewContent &&
          this.canvas.dataset.storyLabels
        )
          window.finalOverviewFrame = {
            content: JSON.parse(this.canvas.dataset.overviewContent),
            labels: JSON.parse(this.canvas.dataset.storyLabels),
            width: this.canvas.width,
            height: this.canvas.height,
            countryContext: JSON.parse(
              this.canvas.dataset.countryContext || '{"labels":[],"opacity":0}',
            ),
            creditVisible: this.canvas.dataset.creditVisible === "true",
            creditPosition: this.canvas.dataset.creditPosition,
          };
      }
      if (
        this.canvas.width === 1080 &&
        this.canvas.height === 1920 &&
        /OpenMapTiles|EOxCloudless|Copernicus/.test(String(text))
      )
        window.nativeCreditFrames.push({
          text: String(text),
          y: args[1],
          phase: this.canvas.dataset.filmPhase,
          position: this.canvas.dataset.creditPosition,
        });
      return original.call(this, text, ...args);
    };
  });
  await page.goto(`http://localhost:${server.address().port}`);
  await page.locator("#examplesBtn").click();
  assert.ok(await page.locator("#exampleDialog").isVisible());
  await page.locator("#loadExampleDemo").click();
  await page.waitForFunction(() =>
    document.querySelector("#journeyTitle").value.includes("Valencia"),
  );
  assert.equal(await page.locator(".day-chip").count(), 4);
  assert.match(await page.locator("#projectTag").textContent(), /FICTIONAL/);
  for (const [key, value] of Object.entries({
    aspect: "portrait",
    resolution: "1080",
    fps: "30",
    duration: "8",
  }))
    assert.equal(
      await page.locator(`[data-setting="${key}"]`).inputValue(),
      value,
    );
  assert.equal(
    await page
      .locator('[data-setting="music"], [data-setting="volume"]')
      .count(),
    0,
  );
  assert.equal(
    await page.locator('[data-setting="showCaptions"]').isChecked(),
    false,
  );
  await page.locator("#tab-film").click();
  if (satellite) {
    await page.locator('[data-setting="style"]').selectOption(selectedStyle);
    assert.match(
      await page.locator("#satelliteHint").textContent(),
      cleanSatellite ? /2000.*30 m/ : /2016.*10 m/,
    );
  }
  assert.equal(await page.locator("#stopZoom").inputValue(), "11.5");
  const timing = await page.evaluate(async (selectedStyle) => {
    const { prepareFilm, frameState, mercatorProject } =
      await import("/film-plan.js");
    const { vehicleLength } = await import("/film-style.js");
    const { getTripStats, endingLayout } = await import("/trip-stats.js");
    const { overviewContent } = await import("/overview-card.js");
    const p = (await (await fetch("/examples/bordeaux-valencia.json")).json())
      .project;
    p.settings.style = selectedStyle;
    const plan = prepareFilm(p);
    const hotels = plan.days.slice(0, 3).map((d, i) => {
      const s = d.segments.filter((s) => s.type === "stop").at(-1);
      return plan.intro + i * plan.dayDuration + s.start + s.duration / 2;
    });
    const sizes = Array.from({ length: 241 }, (_, i) =>
      vehicleLength(frameState(plan, i / 30, 1080, 1920), 1080, 1920),
    );
    let maxTrackingOffset = 0;
    for (let n = 0; n < 240; n++) {
      const state = frameState(plan, n / 30);
      if (state.phase !== "travel") continue;
      const a = mercatorProject(state.position),
        b = mercatorProject(state.center);
      maxTrackingOffset = Math.max(
        maxTrackingOffset,
        Math.hypot(a.x - b.x, a.y - b.y) * 2 ** state.zoom,
      );
    }
    const start = frameState(plan, 0),
      middle = frameState(plan, plan.intro * 0.5),
      end = frameState(plan, plan.intro * 0.99);
    return {
      duration: plan.duration,
      outro: plan.outro,
      endingZoomDuration: plan.endingZoomDuration,
      stats: getTripStats(p, plan),
      overview: overviewContent(p, plan, getTripStats(p, plan)),
      endState: (() => {
        const e = frameState(plan, plan.duration - 1 / 30);
        return { center: e.center, zoom: e.zoom, statsOpacity: e.statsOpacity };
      })(),
      endLayout: endingLayout(1080, 1920),
      maxTrackingOffset,
      hotels,
      shots: [
        plan.intro + plan.dayDuration * 0.6,
        hotels[0],
        plan.intro + plan.dayDuration * 1.6,
        hotels[1],
        hotels[2],
        plan.intro + plan.dayDuration * 3.6,
        plan.duration - 1 / 30,
      ],
      minCar: Math.min(...sizes),
      maxCar: Math.max(...sizes),
      introCenters: [start.center, middle.center, end.center],
    };
  }, selectedStyle);
  assert.equal(timing.duration, 8);
  assert.equal(timing.outro, 2.4);
  assert.equal(timing.stats.includedDays, 4);
  assert.equal(timing.stats.places, 5);
  assert.equal(timing.stats.overnightStays, 3);
  assert.equal(timing.endState.statsOpacity, 1);
  assert.ok(
    timing.endLayout.card.y + timing.endLayout.card.height <= 1920 * 0.87,
  );
  assert.ok(timing.minCar < timing.maxCar);
  assert.ok(timing.maxCar < 125);
  // The smooth camera lets the car move in the frame but keeps it well inside.
  assert.ok(timing.maxTrackingOffset > 40 && timing.maxTrackingOffset < 300);
  assert.deepEqual(timing.introCenters[0], timing.introCenters[1]);
  assert.deepEqual(timing.introCenters[0], timing.introCenters[2]);
  await page.locator("#seek").evaluate((el, time) => {
    el.value = String(time);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, timing.hotels[0]);
  await page.waitForSelector('#preview[data-map-state="ready"]', {
    timeout: 90000,
  });
  await page.waitForFunction(() => document.querySelector("#toast").hidden);
  await page.locator("#tab-car").click();
  await mkdir("public/docs", { recursive: true });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: satellite
      ? "public/docs/example-satellite-editor.png"
      : "public/docs/example-editor.png",
    fullPage: true,
  });
  await page.locator("#tab-film").click();
  console.log(
    "PASS fictional example, silent Story with settled full-route recap",
    JSON.stringify({
      ...timing,
      endState: {
        center: timing.endState.center,
        zoom: timing.endState.zoom,
        statsOpacity: timing.endState.statsOpacity,
      },
    }),
  );
  let last = "";
  progressTimer = setInterval(async () => {
    try {
      const message = await page.locator("#progressLabel").textContent();
      if (message !== last) {
        last = message;
        console.log(new Date().toISOString(), message);
      }
    } catch {}
  }, 10000);
  if (verifyExisting) {
    // Recheck the actual previously exported file without repeating WebGL work.
    // Movie frames below are decoded from that MP4. Only the overlay text audit
    // is composed separately in this mode, without a map download.
    await page.evaluate(async () => {
      const { prepareFilm, frameState } = await import("/film-plan.js");
      const { composeRoadFrame } = await import("/road-map.js");
      const p = (await (await fetch("/examples/bordeaux-valencia.json")).json())
        .project;
      const plan = prepareFilm(p),
        base = document.createElement("canvas"),
        overlay = document.createElement("canvas");
      base.width = overlay.width = 1080;
      base.height = overlay.height = 1920;
      for (let n = 0; n < 240; n++)
        composeRoadFrame(
          overlay,
          base,
          plan,
          frameState(plan, n / 30, 1080, 1920),
        );
      const blob = await (
        await fetch("/examples/bordeaux-valencia.mp4", { cache: "reload" })
      ).blob();
      const link = document.querySelector("#downloadVideo");
      link.href = URL.createObjectURL(blob);
      link.hidden = false;
      link.download = "Bordeaux-Valencia.mp4";
    });
    console.log(
      "Rechecking the previously UI-exported MP4; overlay text separately composed.",
    );
  } else {
    await page.locator("#exportBtn").click();
    await page.waitForFunction(
      () =>
        !document.querySelector("#downloadVideo").hidden ||
        document.querySelector("#exportProgress").hidden,
      {},
      { timeout: 3600000 },
    );
    if (await page.locator("#downloadVideo").isHidden())
      throw Error(await page.locator("#toast").textContent());
  }
  clearInterval(progressTimer);
  const metadata = await page.evaluate(async (times) => {
    const url = document.querySelector("#downloadVideo").href,
      blob = await (await fetch(url)).blob(),
      video = document.createElement("video");
    video.muted = true;
    video.src = url;
    video.preload = "auto";
    document.body.append(video);
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(Error("Film metadata decode failed"));
    });
    const info = {
      width: video.videoWidth,
      height: video.videoHeight,
      duration: video.duration,
      bytes: blob.size,
      mimeType: blob.type,
    };
    await video.play();
    await new Promise((resolve, reject) => {
      video.onended = resolve;
      video.onerror = () => reject(Error("Film playback failed"));
      setTimeout(
        () => reject(Error("Film playback did not reach its end")),
        20000,
      );
    });
    info.playedToEnd = video.ended;
    info.audioTracks = video.captureStream
      ? video.captureStream().getAudioTracks().length
      : null;
    const shots = [];
    for (const time of times) {
      video.currentTime = time;
      await new Promise((resolve) =>
        video.addEventListener("seeked", resolve, { once: true }),
      );
      const c = document.createElement("canvas");
      c.width = 1080;
      c.height = 1920;
      c.getContext("2d").drawImage(video, 0, 0);
      shots.push({ time, data: c.toDataURL("image/jpeg", 0.9).split(",")[1] });
    }
    video.remove();
    return {
      info,
      shots,
      text: [...window.filmText],
      credits: [...window.creditDraws.values()],
      endingOverlay: window.finalOverviewFrame,
      textRuns: [...window.nativeTextRuns.values()].map((run) => run.text),
      creditFrames: window.nativeCreditFrames,
    };
  }, timing.shots);
  assert.equal(metadata.info.width, 1080);
  assert.equal(metadata.info.height, 1920);
  assert.ok(metadata.info.duration >= 7.99 && metadata.info.duration < 8.01);
  assert.ok(metadata.info.bytes > 100000);
  assert.ok(metadata.info.playedToEnd);
  assert(
    new Set(metadata.shots.map((shot) => shot.data)).size >= 6,
    "Decoded journey frames must change as the car and map progress",
  );
  if (metadata.info.audioTracks !== null)
    assert.equal(metadata.info.audioTracks, 0);
  assert.ok(metadata.text.length > 0);
  assert.equal(
    metadata.text.some((t) =>
      /imported track|ROAMFRAME|YOUR ROAD STORY|Every mile|A moment|recorded|chapter \d|THE JOURNEY/i.test(
        t,
      ),
    ),
    false,
    JSON.stringify(metadata.text),
  );
  if (cleanSatellite || !satellite) {
    assert.equal(
      metadata.text.some((t) =>
        /EOxCloudless|OpenMapTiles|OpenStreetMap|Copernicus/.test(t),
      ),
      false,
      "Public-domain map styles may not burn provider text into any movie frame",
    );
    assert.deepEqual(metadata.credits, []);
  } else
    assert.ok(
      metadata.text.some((t) =>
        satellite ? /EOxCloudless/.test(t) : /OpenMapTiles/.test(t),
      ),
    );
  for (const text of [
    timing.overview.origin,
    timing.overview.destination,
    "971",
    "km",
    "estimated",
    "days",
    "places",
    "nights",
  ])
    assert.ok(
      metadata.text.includes(text),
      `Missing actual ending stats text: ${text}`,
    );
  assert(
    metadata.endingOverlay,
    "No real native-resolution ending composition captured",
  );
  assert.deepEqual(metadata.endingOverlay.content, timing.overview);
  assert(
    metadata.text.includes(timing.overview.dateRange) ||
      metadata.textRuns.includes(timing.overview.dateRange),
    "The local date range must actually be drawn, including letter-spaced text",
  );
  assert.equal(metadata.endingOverlay.width, 1080);
  assert.equal(metadata.endingOverlay.height, 1920);
  const andorra = metadata.endingOverlay.labels.find(
    (label) => label.name === "Andorra la Vella",
  );
  assert(
    andorra?.box,
    "Native ending must draw the corrected Andorra la Vella name",
  );
  assert(
    Math.abs(andorra.box.y + andorra.box.height / 2 - andorra.y) <= 35,
    "Andorra la Vella name has moved north of its real stop in the native film",
  );
  if (satellite && !cleanSatellite) {
    assert.ok(metadata.credits.length > 0);
    assert.ok(metadata.credits.every((c) => c.y > 1920 * 0.975 && c.y < 1916));
    assert.equal(metadata.endingOverlay.creditVisible, true);
    assert.equal(metadata.endingOverlay.creditPosition, "bottom");
  } else {
    assert.equal(metadata.endingOverlay.creditVisible, false);
    assert.equal(metadata.endingOverlay.creditPosition, "none");
  }
  if (satellite) {
    const context = metadata.endingOverlay.countryContext;
    assert.ok(context?.opacity > 0 && context.borderRouteCutout);
    assert.ok(
      context.labels.length >= 2,
      "The native satellite overview should show country context where clear space exists",
    );
    assert.ok(context.labels.some((label) => label.flag));
  }
  // Source notes belong to the completed movie, even when a later UI edit
  // selects another basemap before the viewer downloads that movie.
  assert(await page.locator("#creditsBtn").isVisible());
  await page
    .locator('[data-setting="style"]')
    .selectOption(cleanSatellite ? "comic" : "satellite-clean");
  const sourceDownload = page.waitForEvent("download");
  await page.locator("#creditsBtn").click();
  const sourceFile = await sourceDownload,
    sourceText = await readFile(await sourceFile.path(), "utf8");
  assert.match(sourceFile.suggestedFilename(), /-sources\.txt$/);
  if (cleanSatellite) {
    for (const name of ["NASA", "USGS", "GIBS"])
      assert(sourceText.includes(name));
    assert(!/EOxCloudless|OpenMapTiles/.test(sourceText));
  } else if (satellite) assert(sourceText.includes("EOxCloudless"));
  else {
    assert.match(sourceText, /Natural Earth/);
    assert.match(sourceText, /public.domain/);
    assert(!/OpenMapTiles|OpenStreetMap|EOxCloudless/.test(sourceText));
  }
  assert(
    !/Bordeaux|Toulouse|Andorra la Vella|Barcelona|Valencia|2026-09-0[1-4]|44\.8378|42\.5063|"(?:trace|stops|days)"\s*:/.test(
      sourceText,
    ),
    "Source notes must not contain the private journey or location records",
  );
  const sourceAcknowledgments = {
    downloaded: true,
    filename: sourceFile.suggestedFilename(),
    bytes: Buffer.byteLength(sourceText),
    style: selectedStyle,
    genericOnly: true,
    keptEncodedSourceAfterEdit: true,
  };
  // Keep documentation screenshots on the source whose movie was exported.
  await page.locator('[data-setting="style"]').selectOption(selectedStyle);
  const pending = page.waitForEvent("download");
  await page.locator("#downloadVideo").click();
  await (await pending).saveAs(videoFile);
  const bytes = await readFile(videoFile),
    tracks = [];
  function inspect(start, end, track) {
    for (let offset = start; offset + 8 <= end;) {
      let size = bytes.readUInt32BE(offset),
        header = 8;
      const type = bytes.toString("ascii", offset + 4, offset + 8);
      if (size === 1) {
        size = Number(bytes.readBigUInt64BE(offset + 8));
        header = 16;
      }
      if (!size) size = end - offset;
      if (size < header || offset + size > end) break;
      let current = track;
      if (type === "trak") {
        current = {};
        tracks.push(current);
      }
      if (["moov", "trak", "mdia", "minf", "stbl"].includes(type))
        inspect(offset + header, offset + size, current);
      if (current && type === "hdlr")
        current.handler = bytes.toString(
          "ascii",
          offset + header + 8,
          offset + header + 12,
        );
      if (current && type === "stsd")
        current.codec = bytes.toString(
          "ascii",
          offset + header + 12,
          offset + header + 16,
        );
      if (current && type === "stsz")
        current.samples = bytes.readUInt32BE(offset + header + 8);
      offset += size;
    }
  }
  inspect(0, bytes.length, null);
  assert.deepEqual(tracks, [{ handler: "vide", codec: "avc1", samples: 240 }]);
  for (let i = 0; i < metadata.shots.length; i++)
    await writeFile(
      `${shotPrefix}-${i + 1}.jpg`,
      Buffer.from(metadata.shots[i].data, "base64"),
    );
  await writeFile(
    satellite
      ? "public/docs/satellite-preview.jpg"
      : "public/examples/bordeaux-valencia.jpg",
    Buffer.from(metadata.shots[2].data, "base64"),
  );
  if (!satellite) {
    await page.locator("#examplesBtn").click();
    await page.locator("#exampleVideo").evaluate(async (v) => {
      v.load();
      await v.play();
    });
    await page.waitForTimeout(300);
    assert.ok(
      await page.locator("#exampleVideo").evaluate((v) => v.currentTime > 0),
    );
    await page.locator("#exampleDialog [data-close]").click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#seek").evaluate((el, time) => {
    el.value = String(time);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, timing.hotels[1]);
  await page.waitForSelector('#preview[data-map-state="ready"]', {
    timeout: 90000,
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: satellite
      ? "public/docs/example-satellite-mobile.png"
      : "public/docs/example-mobile.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  await writeFile(
    resultFile,
    JSON.stringify(
      {
        testedAt: new Date().toISOString(),
        verificationMode: verifyExisting
          ? "Previously UI-exported MP4 rechecked; overlay text separately composed"
          : "Full UI export and verification",
        browser: browser.version(),
        ...metadata.info,
        videoCodec: "avc1 / H.264",
        audioCodec: null,
        fps: 30,
        frames: 240,
        tracks,
        style: selectedStyle,
        imageryYear: cleanSatellite ? 2000 : satellite ? 2016 : null,
        imageryResolutionMeters: cleanSatellite ? 30 : satellite ? 10 : null,
        stopZoom: 11.5,
        endingStats: timing.stats,
        overview: timing.overview,
        endingOverlay: metadata.endingOverlay,
        endingDuration: timing.outro,
        finalCamera: {
          center: timing.endState.center,
          zoom: timing.endState.zoom,
        },
        finalLayout: timing.endLayout,
        sessionOnly: true,
        trackingOffset: timing.maxTrackingOffset,
        bottomCredits: metadata.credits,
        creditFrames: metadata.creditFrames,
        imageryCreditOnVideo: satellite && !cleanSatellite,
        sourceAcknowledgments,
        exampleUiPlayback: !satellite,
        desktopAndMobile: true,
        frameTimes: metadata.shots.map((s) => s.time),
        vehicleSize: { min: timing.minCar, max: timing.maxCar },
        filmText: metadata.text,
        filmTextRuns: metadata.textRuns,
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS actual silent 8s map example MP4, 1080x1920, H.264, 240 frames, end-to-end playback, no audio or technical text",
    JSON.stringify(metadata.info),
  );
} finally {
  clearInterval(progressTimer);
  if (browser) await browser.close();
  await new Promise((r) => server.close(r));
  await rm(temp, { recursive: true, force: true });
}
