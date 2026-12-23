import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { Input, BufferSource, ALL_FORMATS } from "mediabunny";
import { openSettingGroups } from "./setting-groups.js";
const uiOnly = process.argv.includes("--ui-only");
const temp = await mkdtemp(path.join(tmpdir(), "roamframe-browser-"));
/** A port nothing else uses, so suites can run side by side. */
const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
const port = Number(process.env.BROWSER_TEST_PORT) || (await freePort()),
  base = `http://localhost:${port}`;
const server = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    NODE_ENV: "development",
    BASE_URL: base,
    PORT: String(port),
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let logs = "";
server.stdout.on("data", (b) => (logs += b));
server.stderr.on("data", (b) => (logs += b));
let browser;
const results = [];
const skippedVideos = [];
const skipVideo = (name) => {
  const reason =
    "Explicit --ui-only run; this video group was not executed. Full native video proof is recorded by separate example/satellite checks and is not counted in this UI suite.";
  skippedVideos.push({ name, reason });
  console.log("SKIP", name, JSON.stringify({ reason }));
};
const check = (name, data = {}) => {
  results.push({ name, ...data });
  console.log("PASS", name, JSON.stringify(data));
};
try {
  // A busy machine can take a while to start the server.
  for (const deadline = Date.now() + 60_000; ;) {
    try {
      if ((await fetch(base + "/healthz")).ok) break;
    } catch {}
    if (server.exitCode !== null) throw new Error("Server exited: " + logs);
    if (Date.now() > deadline)
      throw new Error("Server did not answer within 60 seconds: " + logs);
    await new Promise((r) => setTimeout(r, 100));
  }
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
  /** Accept the preselected dates of a short import. */
  async function continueImport(p) {
    await p.locator("#importDates").waitFor({ state: "visible" });
    await p.locator("#importContinue").click();
    await p.waitForFunction(
      () => !document.querySelector("#importDialog").open,
    );
  }
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  const privateRequests = [];
  page.on("request", (request) => {
    if (/\/(?:api|auth)(?:\/|$)/.test(new URL(request.url()).pathname))
      privateRequests.push(request.url());
  });
  await openSettingGroups(page);
  await page.addInitScript(() =>
    sessionStorage.setItem("roamframe-welcome", "seen"),
  );
  await page.goto(base);
  await page.waitForSelector("#demoBtn");
  assert.match(await page.title(), /Roamframe/);
  assert.equal(
    await page.locator("#accountBtn, #libraryBtn, #saveBtn").count(),
    0,
  );
  assert.match(
    await page.locator(".privacy-note").textContent(),
    /no account or\s+journey uploads/i,
  );
  check("No sign-in, account storage or journey-upload controls");
  await page.locator("#demoBtn").click();
  await page.waitForFunction(
    () => !document.querySelector("#playBtn").disabled,
  );
  assert.match(await page.locator("#projectTag").textContent(), /DEMO/);
  assert.equal(await page.locator(".day-chip").count(), 3);
  await page.waitForSelector('#preview[data-map-state="ready"]', {
    timeout: 45000,
  });
  assert.equal(
    await page.locator('[data-setting="aspect"]').inputValue(),
    "portrait",
  );
  assert.equal(
    await page.locator('[data-setting="resolution"]').inputValue(),
    "1080",
  );
  assert.equal(await page.locator('[data-setting="fps"]').inputValue(), "30");
  assert.equal(
    await page.locator('[data-setting="duration"]').inputValue(),
    "8",
  );
  assert.equal(
    await page.locator('[data-setting="showCaptions"]').isChecked(),
    false,
  );
  assert.equal(await page.locator('[data-setting="music"]').count(), 0);
  assert.equal(await page.locator('[data-setting="volume"]').count(), 0);
  assert.equal(await page.locator("#stopZoom").inputValue(), "11.5");
  assert.equal(
    await page.locator('[data-setting="style"]').inputValue(),
    "road-clean",
  );
  assert.equal(
    await page
      .locator('[data-setting="style"] option[value="satellite"]')
      .count(),
    1,
  );
  assert.equal(
    await page
      .locator('[data-setting="style"] option[value="satellite-clean"]')
      .count(),
    1,
  );
  assert(await page.locator('[data-setting="showCountries"]').isChecked());
  // The clean atlas has no country names of its own; Roamframe adds them.
  assert(await page.locator('[data-setting="showCountries"]').isEnabled());
  assert(await page.locator('[data-setting="showStays"]').isChecked());
  check(
    "Explicit fictional demo, clean public-domain road map and silent 8-second Instagram defaults",
  );
  await page.locator("#playBtn").click();
  await page.waitForTimeout(650);
  assert.ok(+(await page.locator("#seek").inputValue()) > 0.3);
  await page.locator("#playBtn").click();
  await page.locator("#seek").fill("8");
  await page.locator("#seek").dispatchEvent("input");
  assert.match(await page.locator("#currentTime").textContent(), /0:08/);
  check("Play, pause, seek and accurate controls");
  await page.locator("#journeyTitle").fill("Browser tested journey");
  await page.locator("#journeyTitle").dispatchEvent("change");
  async function backup() {
    const pending = page.waitForEvent("download");
    await page.locator("#backupBtn").click();
    const d = await pending;
    return JSON.parse(await readFile(await d.path(), "utf8"));
  }
  const first = await backup(),
    originalTrace = first.project.days[0].trace;
  await page.locator("[data-stop-toggle]").first().uncheck();
  let b = await backup();
  assert.deepEqual(b.project.days[0].trace, originalTrace);
  assert.equal(b.project.days[0].stops[0].include, false);
  check("Skipping story stop preserves all trace samples");
  await page.locator("[data-stop-edit]").first().click();
  await page.locator("#stopName").fill("Edited stop");
  await page.locator("#stopDuration").fill("5");
  await page.locator("#stopInclude").selectOption("auto");
  await page.getByRole("button", { name: "Save stop", exact: true }).click();
  assert.match(
    await page.locator(".stop-row").first().textContent(),
    /Edited stop/,
  );
  await page.locator("#undoBtn").click();
  assert.doesNotMatch(
    await page.locator(".stop-row").first().textContent(),
    /Edited stop/,
  );
  check("Stop edit and undo");
  await page.locator("#startDate").click();
  await page.locator('#filmCalendar [data-date="2026-06-13"]').click();
  await page.locator("#applyDates").click();
  assert.equal(await page.locator("#dayCount").textContent(), "2 days");
  await page.locator('[data-day="1"]').click();
  assert.equal(
    await page.locator('[data-day="1"]').getAttribute("aria-pressed"),
    "true",
  );
  await page.locator("#includeDay").uncheck();
  assert.equal(await page.locator("#dayCount").textContent(), "1 day");
  await page.locator("#undoBtn").click();
  await page.locator("#undoBtn").click();
  check("Inclusive dates and complete day exclusion");
  await page.waitForFunction(
    () =>
      JSON.parse(sessionStorage.getItem("roamframe-tab-journey-v1") || "null")
        ?.title === "Browser tested journey",
  );
  await page.evaluate(async () => {
    localStorage.setItem("roamframe-login-draft", "pending");
    localStorage.setItem("roamframe-welcome", "seen");
    await new Promise((resolve, reject) => {
      const request = indexedDB.open("roamframe-local", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("draft");
      request.onerror = reject;
      request.onsuccess = () => {
        const db = request.result,
          tx = db.transaction("draft", "readwrite");
        tx.objectStore("draft").put(
          { title: "Legacy private draft" },
          "journey",
        );
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
      };
    });
  });
  await page.reload();
  await page.waitForFunction(
    () =>
      document.querySelector("#journeyTitle").value ===
      "Browser tested journey",
  );
  await page.waitForFunction(
    async () =>
      !(await indexedDB.databases()).some(
        (db) => db.name === "roamframe-local",
      ),
  );
  assert.equal(
    await page.evaluate(() => localStorage.getItem("roamframe-login-draft")),
    null,
  );
  assert.equal(
    await page.evaluate(() => localStorage.getItem("roamframe-welcome")),
    null,
  );
  assert.deepEqual((await backup()).project.days[0].trace, originalTrace);
  check(
    "Automatic same-tab reload recovery and removal of retired persistent drafts",
  );
  const separateTab = await context.newPage();
  await separateTab.addInitScript(() =>
    sessionStorage.setItem("roamframe-welcome", "seen"),
  );
  await separateTab.goto(base);
  assert.ok(await separateTab.locator("#playBtn").isDisabled());
  assert.equal(
    await separateTab.evaluate(() =>
      sessionStorage.getItem("roamframe-tab-journey-v1"),
    ),
    null,
  );
  await separateTab.close();
  check("A separate tab starts without another tab's private journey");
  await page.locator("#importBtn").click();
  await page.locator("#timelineFiles").setInputFiles("public/demo.json");
  await continueImport(page);
  b = await backup();
  assert.equal(b.project.days.length, 3);
  assert.equal(b.project.days[0].trace.length, originalTrace.length);
  check("Multiple export merge deduplicates trace");
  await page.locator("#importBtn").click();
  await page.locator("#backupFile").setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      '{"format":"roamframe-journey","version":1,"project":{},"unexpected":true}',
    ),
  });
  await page.waitForFunction(() =>
    /not a supported/.test(document.querySelector("#toast").textContent),
  );
  assert.match(await page.locator("#toast").textContent(), /not a supported/);
  await page.locator("#importDialog [data-close]").click();
  check("Strict invalid backup rejection");
  const legacy = structuredClone(b);
  delete legacy.project.settings.stopZoom;
  await page.locator("#importBtn").click();
  await page.locator("#backupFile").setInputFiles({
    name: "legacy-without-zoom.roamframe.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(legacy)),
  });
  await page.waitForFunction(
    () =>
      document.querySelector("#confirmDialog").open ||
      !document.querySelector("#importDialog").open,
  );
  if (await page.locator("#confirmDialog").isVisible())
    await page.locator("#confirmYes").click();
  await page.waitForFunction(
    () => !document.querySelector("#importDialog").open,
  );
  const migrated = await backup();
  assert.equal(migrated.project.settings.stopZoom, 11.5);
  assert.deepEqual(
    migrated.project.days.map((d) => d.trace),
    legacy.project.days.map((d) => d.trace),
  );
  check(
    "Legacy backup adds the closer default without changing recorded routes",
  );
  await page.locator("#tab-film").click();
  async function waitForCloseUp(p, zoom) {
    await p.waitForFunction(
      (target) => {
        const c = document.querySelector("#preview");
        const nativeZoom =
          +c.dataset.filmZoom - Math.log2(Math.min(c.width, c.height) / 1080);
        return (
          c.dataset.mapState === "ready" &&
          c.dataset.filmPhase === "stop" &&
          Math.abs(nativeZoom - target) < 0.001 &&
          document.querySelector("#zoomExampleStatus").textContent ===
            "Live detail from your preview"
        );
      },
      zoom,
      { timeout: 90000 },
    );
  }
  function miniProbe(c) {
    const pixels = c
      .getContext("2d")
      .getImageData(0, 0, c.width, c.height).data;
    let darkest = 255,
      lightest = 0,
      opacity = 255;
    for (let i = 0; i < pixels.length; i += 64) {
      const value = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
      darkest = Math.min(darkest, value);
      lightest = Math.max(lightest, value);
      opacity = Math.min(opacity, pixels[i + 3]);
    }
    return { opacity, range: lightest - darkest, data: c.toDataURL() };
  }
  // Nine places in eight seconds: the car passes them. The slider still moves
  // the camera, and says why it stays further out.
  const filmZoom = () =>
    page.locator("#preview").evaluate((c) => +c.dataset.filmZoom);
  assert.match(await page.locator("#zoomHint").textContent(), /passes/);
  await page.locator("#stopZoom").focus();
  await page.keyboard.press("Home");
  await page.waitForFunction(
    () => +document.querySelector("#preview").dataset.filmZoom < 7,
  );
  const far = await filmZoom();
  await page.keyboard.press("End");
  await page.waitForFunction(
    (before) =>
      +document.querySelector("#preview").dataset.filmZoom > before + 2,
    far,
  );
  await page.locator("#undoBtn").click();
  await page.locator("#undoBtn").click();
  check("The close-up zoom moves the camera of a film without halts as well");
  await page.locator('[data-setting="duration"]').selectOption("15");
  assert.match(await page.locator("#zoomHint").textContent(), /selected stop/);
  await page.locator("#journeyTitle").fill("Before a zoom gesture");
  await page.locator("#journeyTitle").press("Tab");
  await page.locator("#stopZoom").evaluate((el) => {
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    el.value = "9";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await waitForCloseUp(page, 9);
  const regional = await page.locator("#zoomExample").evaluate(miniProbe);
  assert.equal(regional.opacity, 255);
  assert.ok(regional.range > 15);
  assert.match(await page.locator("#zoomLevel").textContent(), /Regional/);
  await page.locator("#stopZoom").evaluate((el) => {
    for (const value of [
      9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16,
    ]) {
      el.value = String(value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await waitForCloseUp(page, 16);
  const street = await page.locator("#zoomExample").evaluate(miniProbe);
  assert.equal(street.opacity, 255);
  assert.ok(street.range > 15);
  assert.notEqual(street.data, regional.data);
  assert.match(
    await page.locator("#zoomLevel").textContent(),
    /Magnified atlas/,
  );
  assert.equal(await page.locator("#zoomExampleCredit").textContent(), "");
  assert(await page.locator("#atlasHint").isVisible());
  assert.equal((await backup()).project.settings.stopZoom, 16);
  // The way to the stop ends at the new depth: no cut on arrival.
  const approach = await page.evaluate(
    async (saved) => {
      const { filmState, prepareStory } = await import("./film-story.js"),
        { validateProject } = await import("./model.js"),
        { width, height } = document.querySelector("#preview"),
        plan = prepareStory(validateProject(saved)),
        at = (time) => filmState(plan, time, width, height);
      let time = 3;
      while (at(time).phase === "stop") time += 0.01;
      while (at(time).phase !== "stop") time += 0.01;
      // The slider of the preview moves in steps of a twentieth of a second.
      time = Math.floor((time - 0.03) * 20) / 20;
      return { time, zoom: at(time).zoom };
    },
    (await backup()).project,
  );
  await page.locator("#seek").fill(String(approach.time));
  await page.waitForFunction(
    (zoom) =>
      Math.abs(+document.querySelector("#preview").dataset.filmZoom - zoom) <
      0.01,
    approach.zoom,
  );
  check(
    "Live zoom slider reaches regional and magnified atlas views with a painted mini example",
  );
  await page.locator("#undoBtn").click();
  assert.equal((await backup()).project.settings.stopZoom, 11.5);
  assert.equal(
    await page.locator("#journeyTitle").inputValue(),
    "Before a zoom gesture",
  );
  await page.locator("#undoBtn").click();
  assert.equal(
    await page.locator("#journeyTitle").inputValue(),
    legacy.project.title,
  );
  check(
    "A long slider gesture takes one undo entry and preserves the previous edit",
  );
  await page.locator("#stopZoom").focus();
  await page.keyboard.press("End");
  assert.equal(await page.locator("#stopZoom").inputValue(), "16");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.locator("#stopZoom").inputValue(), "15.5");
  assert.match(
    await page.locator("#stopZoom").getAttribute("aria-valuetext"),
    /Magnified atlas view, zoom 15\.5/,
  );
  await waitForCloseUp(page, 15.5);
  check("Close-up depth supports keyboard input and a useful spoken value");
  await page.locator('[data-setting="duration"]').selectOption("15");
  await page.locator('[data-setting="aspect"]').selectOption("landscape");
  await page.locator('[data-setting="resolution"]').selectOption("720");
  await page.locator('[data-setting="fps"]').selectOption("24");
  await page.locator('[data-setting="showCaptions"]').check();
  await page.locator("#reelPreset").click();
  const story = (await backup()).project.settings;
  assert.equal(story.duration, 8);
  assert.equal(story.aspect, "portrait");
  assert.equal(story.resolution, 1080);
  assert.equal(story.fps, 30);
  assert.equal(story.showCaptions, false);
  assert.equal(story.music, "none");
  assert.equal(story.volume, 0);
  assert.equal(story.intro, true);
  assert.equal(story.outro, true);
  assert.equal(story.stopZoom, 11.5);
  assert.equal(story.showStats, true);
  check(
    "Story preset restores silent 8-second portrait 1080p / 30fps and city close-ups",
  );
  const recap = page.locator('[data-setting="showStats"]');
  await page.locator('[data-setting="outro"]').uncheck();
  assert.ok(await recap.isDisabled());
  assert.ok(await recap.isChecked());
  assert.match(
    await page.locator("#tripStatsHint").textContent(),
    /Enable Closing zoom/,
  );
  await page.locator('[data-setting="outro"]').check();
  assert.ok(await recap.isEnabled());
  await recap.uncheck();
  await page.locator('[data-setting="outro"]').uncheck();
  assert.equal(await recap.isChecked(), false);
  await page.locator('[data-setting="outro"]').check();
  assert.equal(await recap.isChecked(), false);
  await page.locator("#reelPreset").click();
  assert.ok(await recap.isChecked());
  check(
    "Closing recap control preserves its preference when closing zoom is disabled and the Story preset enables it",
  );
  await page.locator("#seek").fill("7");
  await page.locator("#seek").dispatchEvent("input");
  const a11y = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    a11y.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target),
    })),
    [],
  );
  check("Automated WCAG A/AA editor checks");
  await page.locator("#journeyTitle").fill("DEMO · The Alpine way");
  await page.locator("#journeyTitle").dispatchEvent("change");
  await page.locator('[data-day="1"]').click();
  await page.locator("#seek").fill("7");
  await page.locator("#seek").dispatchEvent("input");
  await page.waitForFunction(() => document.querySelector("#toast").hidden);
  await page.waitForSelector('#preview[data-map-state="ready"]', {
    timeout: 45000,
  });
  await page.waitForTimeout(200);
  await mkdir("public/docs", { recursive: true });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: "public/docs/editor-desktop.png",
    fullPage: true,
  });
  await page.locator("#exportBtn").click();
  await page.waitForTimeout(700);
  await page.locator("#cancelExport").click();
  await page.waitForFunction(
    () => document.querySelector("#exportProgress").hidden,
  );
  assert.match(await page.locator("#toast").textContent(), /cancelled/i);
  check("Real export cancellation");
  await page.locator('[data-setting="aspect"]').selectOption("portrait");
  if (uiOnly) {
    skipVideo(
      "Real silent Instagram MP4, playable H264 portrait 1080p, 8 seconds",
    );
    skipVideo(
      "Downloaded MP4 contains 240 AVC video frames at 30fps and no audio track",
    );
  } else {
    await page.locator("#exportBtn").click();
    await page.waitForSelector("#downloadVideo:not([hidden])", {
      timeout: 1800000,
    });
    const probe = await page.evaluate(async () => {
      const url = document.querySelector("#downloadVideo").href,
        blob = await (await fetch(url)).blob(),
        v = document.createElement("video");
      v.muted = true;
      v.src = url;
      v.preload = "auto";
      document.body.append(v);
      await new Promise((resolve, reject) => {
        v.onloadedmetadata = resolve;
        v.onerror = () => reject(new Error("Video metadata decode failed"));
      });
      const info = {
        bytes: blob.size,
        mimeType: blob.type,
        width: v.videoWidth,
        height: v.videoHeight,
        duration: Number.isFinite(v.duration) ? v.duration : null,
      };
      if (!Number.isFinite(v.duration)) {
        v.currentTime = 1e6;
        await new Promise((r) => {
          v.onseeked = r;
          setTimeout(r, 1500);
        });
        if (Number.isFinite(v.duration)) info.duration = v.duration;
      }
      v.currentTime = 0;
      await new Promise((r) => {
        v.onseeked = r;
        setTimeout(r, 300);
      });
      await v.play();
      await new Promise((r) => setTimeout(r, 100));
      info.played = v.currentTime > 0;
      if (v.captureStream)
        info.audioTracks = v.captureStream().getAudioTracks().length;
      v.pause();
      v.remove();
      return info;
    });
    assert.ok(probe.bytes > 20000);
    assert.match(probe.mimeType, /video\/mp4/);
    assert.equal(probe.width, 1080);
    assert.equal(probe.height, 1920);
    assert.ok(probe.played);
    assert.ok(Math.abs(probe.duration - 8) < 0.05);
    if (probe.audioTracks !== undefined) assert.equal(probe.audioTracks, 0);
    check(
      "Real silent Instagram MP4, playable H264 portrait 1080p, 8 seconds",
      probe,
    );
    const pending = page.waitForEvent("download");
    await page.locator("#downloadVideo").click();
    const video = await pending;
    await mkdir("artifacts", { recursive: true });
    await video.saveAs("artifacts/" + video.suggestedFilename());
    const mp4Bytes = await readFile(await video.path());
    assert.ok(mp4Bytes.includes(Buffer.from("avc1")));
    const input = new Input({
      source: new BufferSource(mp4Bytes),
      formats: ALL_FORMATS,
    });
    let encoded;
    try {
      const track = await input.getPrimaryVideoTrack();
      const stats = await track.computePacketStats();
      assert.equal(stats.packetCount, 240);
      assert.equal(stats.averagePacketRate, 30);
      assert.equal(await input.getPrimaryAudioTrack(), null);
      encoded = {
        frames: stats.packetCount,
        fps: stats.averagePacketRate,
        audioTracks: 0,
      };
    } finally {
      input.dispose();
    }
    check(
      "Downloaded MP4 contains 240 AVC video frames at 30fps and no audio track",
      encoded,
    );
  }
  await page.locator("#tab-car").click();
  await page.locator('[data-setting="vehicle"]').selectOption("porsche");
  await page.locator("#paintPreset").selectOption("#b74636");
  await page.locator("#tab-film").click();
  await page.locator('[data-setting="aspect"]').selectOption("square");
  const size = await page
    .locator("#preview")
    .evaluate((c) => ({ w: c.width, h: c.height }));
  assert.equal(size.w, size.h);
  check("Garage, paint and square aspect controls");
  await page.locator("#expandBtn").click();
  assert.ok(
    await page
      .locator("#previewWrap")
      .evaluate((e) => e.classList.contains("expanded")),
  );
  await page.keyboard.press("Escape");
  check("Expanded preview and Escape access");
  await page.goto(base + "/guide.html");
  await page.getByRole("tab", { name: "iPhone / iPad" }).click();
  assert.ok(await page.locator("#ios").isVisible());
  await page.getByRole("tab", { name: "Computer", exact: true }).click();
  assert.ok(await page.locator("#computer").isVisible());
  await page.getByRole("tab", { name: "Android", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  assert.ok(await page.locator("#ios").isVisible());
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: "public/docs/guide-desktop.png",
    fullPage: true,
  });
  check("Device guide tabs and keyboard navigation");
  await page.emulateMedia({ media: "print" });
  await page.pdf({
    path: "docs/Roamframe-Field-Guide.pdf",
    format: "A4",
    printBackground: true,
  });
  await page.emulateMedia({ media: "screen" });
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  const phone = await mobile.newPage();
  phone.on("pageerror", (e) => errors.push(e.message));
  await openSettingGroups(phone);
  await phone.addInitScript(() =>
    sessionStorage.setItem("roamframe-welcome", "seen"),
  );
  await phone.goto(base);
  await phone.locator("#demoBtn").click();
  await phone.waitForFunction(
    () => !document.querySelector("#playBtn").disabled,
  );
  assert.ok(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await phone.locator("#seek").fill("7");
  await phone.locator("#seek").dispatchEvent("input");
  await phone.waitForFunction(() => document.querySelector("#toast").hidden);
  await phone.locator("#tab-film").click();
  // Long enough to halt at the nine places of the demo.
  await phone.locator('[data-setting="duration"]').selectOption("15");
  await phone.locator("#stopZoom").evaluate((el) => {
    el.value = "14";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await waitForCloseUp(phone, 14);
  const phoneMini = await phone.locator("#zoomExample").evaluate(miniProbe);
  assert.equal(phoneMini.opacity, 255);
  assert.ok(phoneMini.range > 15);
  assert.ok(
    await phone.locator("#zoomExample").evaluate((c) => {
      const r = c.getBoundingClientRect();
      return (
        r.left >= 0 &&
        r.right <= innerWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1
      );
    }),
  );
  check(
    "390px phone has a working live close-up example without horizontal overflow",
  );
  const ratio = await phone
    .locator("#preview")
    .evaluate(
      (c) => c.getBoundingClientRect().width / c.getBoundingClientRect().height,
    );
  assert.ok(Math.abs(ratio - 9 / 16) < 0.02);
  await phone.evaluate(() => scrollTo(0, 0));
  await phone.screenshot({
    path: "public/docs/editor-mobile.png",
    fullPage: true,
  });
  check("390px mobile editor without horizontal overflow");
  await phone.locator("#importBtn").click();
  await phone.locator("#timelineFiles").setInputFiles("examples/iphone.json");
  await continueImport(phone);
  check("Mobile normal JSON picker");
  await phone.goto(base + "/guide.html");
  assert.ok(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  check("Responsive mobile guide");
  // The Share Target is intercepted locally; no Timeline body reaches the server.
  // Staging contains only unconsumed shared files and is cleared before import.
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const shared = await page.evaluate(async () => {
    const file = await (await fetch("/demo.json")).blob(),
      fd = new FormData();
    fd.append("timeline", file, "shared.json");
    const res = await fetch("/share-target", { method: "POST", body: fd });
    const names = await caches.keys(),
      keys = (
        await Promise.all(
          names.map(async (n) =>
            (await (await caches.open(n)).keys()).map(
              (r) => new URL(r.url).pathname,
            ),
          ),
        )
      ).flat();
    return {
      ok: res.ok,
      privateCached: keys.some(
        (k) => k.startsWith("/api/") || k.startsWith("/auth/"),
      ),
    };
  });
  assert.ok(shared.ok);
  assert.equal(shared.privateCached, false);
  await page.goto(base + "/?shared=1");
  await page.locator("#importDates").waitFor({ state: "visible" });
  const staging = await page.evaluate(async () => {
    const { database } = await import("/storage.js"),
      db = await database();
    const names = [...db.objectStoreNames];
    const count = await new Promise((resolve) => {
      const tx = db.transaction("shares", "readonly"),
        request = tx.objectStore("shares").count();
      request.onsuccess = () => resolve(request.result);
    });
    db.close();
    return { names, count };
  });
  assert.deepEqual(staging, { names: ["shares"], count: 0 });
  check(
    "Share Target is local, consumed files are deleted and no private APIs are cached",
  );
  await continueImport(page);
  await page.locator("[data-stop-edit]").first().click();
  await page.locator("#stopName").fill("Private edit to erase");
  await page.locator("#stopDialog [data-close]").click();
  await page.evaluate(() => {
    document.querySelector("#preview").dataset.storyLabels =
      '["Private label to erase"]';
    const mini = document.querySelector("#zoomExample"),
      c = mini.getContext("2d");
    c.fillStyle = "red";
    c.fillRect(0, 0, mini.width, mini.height);
  });
  await page.locator("#clearSessionBtn").click();
  await page.locator("#confirmYes").click();
  await page.waitForFunction(() => document.querySelector("#playBtn").disabled);
  assert.equal(
    await page.evaluate(() =>
      sessionStorage.getItem("roamframe-tab-journey-v1"),
    ),
    null,
  );
  assert.equal(await page.locator(".day-chip, .stop-row").count(), 0);
  assert.equal(await page.locator("#stopName").inputValue(), "");
  assert.equal(await page.locator("#stopLat").inputValue(), "");
  assert.deepEqual(
    await page.locator("#preview").evaluate((c) => Object.keys(c.dataset)),
    [],
  );
  assert.equal(
    await page
      .locator("#zoomExample")
      .evaluate((c) => c.getContext("2d").getImageData(0, 0, 1, 1).data[3]),
    0,
  );
  assert.ok(await page.locator("#downloadVideo").isHidden());
  await page.reload();
  assert.ok(await page.locator("#playBtn").isDisabled());
  assert.deepEqual(privateRequests, []);
  check(
    "Clear session removes draft, visible travel data and video; reload remains empty with no API requests",
  );
  const unsupported = await browser.newContext();
  await unsupported.addInitScript(() => {
    sessionStorage.setItem("roamframe-welcome", "seen");
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "roamframe-tab-journey-v1")
        throw new DOMException("Full tab quota", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
    Object.defineProperty(window, "MediaRecorder", {
      value: undefined,
      configurable: true,
    });
    Object.defineProperty(window, "VideoEncoder", {
      value: undefined,
      configurable: true,
    });
  });
  const unsupportedPage = await unsupported.newPage();
  await unsupportedPage.goto(base);
  await unsupportedPage.locator("#demoBtn").click();
  await unsupportedPage.waitForFunction(
    () => !document.querySelector("#playBtn").disabled,
  );
  await unsupportedPage.waitForFunction(() =>
    document.querySelector("#sessionStatus").classList.contains("warning"),
  );
  assert.match(
    await unsupportedPage.locator("#sessionStatus").textContent(),
    /stays in memory.*download/i,
  );
  assert.equal(
    await unsupportedPage.evaluate(() =>
      sessionStorage.getItem("roamframe-tab-journey-v1"),
    ),
    null,
  );
  const fallbackDownload = unsupportedPage.waitForEvent("download");
  await unsupportedPage.locator("#backupBtn").click();
  assert.ok(
    (await readFile(await (await fallbackDownload).path())).length > 1000,
  );
  check(
    "Full tab storage gives an honest memory-only warning and keeps backup download working",
  );
  assert.ok(await unsupportedPage.locator("#exportBtn").isDisabled());
  assert.match(
    await unsupportedPage.locator("#codecNote").textContent(),
    /unsupported/i,
  );
  // The film panel's groups: most start closed, say what they are set to, and
  // stay the way they were left.
  const group = (id) => unsupportedPage.locator(`#${id}`),
    isOpen = (id) => group(id).evaluate((element) => element.open);
  await unsupportedPage.locator("#tab-film").click();
  assert.equal(await isOpen("mapSettings"), true);
  assert.equal(await isOpen("cameraSettings"), false);
  assert.match(
    await group("cameraSettings").locator(".setting-brief").textContent(),
    /^Smooth glide, City$/,
  );
  await group("cameraSettings").locator("summary").click();
  await unsupportedPage
    .locator('[data-setting="camera"]')
    .selectOption("follow");
  assert.doesNotMatch(
    await group("cameraSettings").locator(".setting-brief").textContent(),
    /Smooth glide/,
  );
  await group("mapSettings").locator("summary").click();
  // The browser reports the change a moment after the click.
  await unsupportedPage.waitForFunction(() => {
    const open = localStorage.getItem("roamframe-open-groups-v1");
    return open?.includes("cameraSettings") && !open.includes("mapSettings");
  });
  await unsupportedPage.reload();
  assert.equal(await isOpen("mapSettings"), false);
  assert.equal(await isOpen("cameraSettings"), true);
  check("Groups of film settings say what they are set to and stay as left");
  await unsupported.close();
  check(
    "Unsupported recorder state keeps editing available and explains export limit",
  );
  assert.deepEqual(errors, []);
  check("No uncaught application browser errors");
  await writeFile(
    "artifacts/browser-results.json",
    JSON.stringify(
      {
        browser: browser.version(),
        testedAt: new Date().toISOString(),
        mode: uiOnly ? "ui-only" : "full",
        skippedVideos,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) {
    const stopped = new Promise((r) => server.once("exit", r));
    server.kill("SIGTERM");
    await stopped;
  }
  await rm(temp, { recursive: true, force: true });
}
