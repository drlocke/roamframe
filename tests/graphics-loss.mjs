/** The browser's graphics process crashes while a film is made, as it does on a
 * phone that runs out of memory. The film has to come out as if nothing had
 * happened, and the page has to recover by itself. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createApp } from "../server.js";
import { exifBlock } from "./media-fixtures.js";
import { clip, photo } from "./media-scenes.js";
import { openSettingGroups } from "./setting-groups.js";

const server = (await createApp({ production: false })).listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://localhost:${server.address().port}`,
  EXPORT_TIME = 600000;
// Two days of the fictional example.
const { project } = JSON.parse(
  await readFile("public/examples/bordeaux-valencia.json", "utf8"),
);
project.days = project.days.slice(0, 2);
project.endDate = project.days.at(-1).date;
Object.assign(project.settings, { resolution: 720, duration: 6 });
const taken = (day, time) =>
  exifBlock({ taken: `2026:09:${day} ${time}`, offset: "+02:00" });

/** Shares of the film at which the graphics crash. After a second crash Chrome
 * keeps WebGL from the page for two minutes, so usually there is only one:
 * `CRASHES=0.2,0.6 node tests/graphics-loss.mjs` waits for that, too. */
const CRASHES = (process.env.CRASHES ?? "0.4").split(",").map(Number);
const check = (name, details = {}) =>
  console.log("PASS", name, JSON.stringify(details));
const browsers = [];
/** The journey with its photos in a browser of its own: crashes are counted for
 * the whole browser. */
async function open() {
  // The complete browser, not the lighter one for tests: with a graphics card
  // it keeps prepared pictures and the video encoder there and loses them too.
  const browser = await chromium.launch({
    channel: "chromium",
    args: ["--no-sandbox"],
  });
  browsers.push(browser);
  const system = await browser.newBrowserCDPSession(),
    page = await browser.newPage({ viewport: { width: 1280, height: 900 } }),
    errors = [];
  /** Kills the process that draws maps and canvases for every page. */
  const crash = () => system.send("Browser.crashGpuProcess");
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") console.log("page:", message.text());
  });
  await openSettingGroups(page);
  await page.addInitScript((project) => {
    if (location.protocol !== "http:") return;
    sessionStorage.setItem("roamframe-welcome", "seen");
    sessionStorage.setItem("roamframe-tab-journey-v1", JSON.stringify(project));
  }, project);
  await page.goto(base);
  await page.locator("#tab-media").click();
  await page
    .locator("#mediaFiles")
    .setInputFiles([
      await photo(page, "evening.jpg", taken("01", "19:30:00"), { seed: 1 }),
      await photo(page, "morning.jpg", taken("02", "08:10:00"), { seed: 2 }),
      await clip(page, "walk.mp4", "2026-09-01T17:00:00Z"),
    ]);
  await page
    .locator(".media-result > div")
    .waitFor({ state: "visible", timeout: 60000 });
  const colours = (selector) => page.locator(selector).evaluate(countColours),
    ready = () =>
      page.waitForFunction(
        () => document.querySelector("#preview").dataset.mapState === "ready",
        null,
        { timeout: 60000 },
      );
  await ready();
  return { page, crash, ready, colours, errors };
}
/** Colours in what a canvas shows: an emptied one has a single one. */
function countColours(canvas) {
  const copy = document.createElement("canvas"),
    c = copy.getContext("2d", { willReadFrequently: true });
  copy.width = copy.height = 60;
  c.drawImage(canvas, 0, 0, 60, 60);
  const { data } = c.getImageData(0, 0, 60, 60),
    found = new Set();
  for (let i = 0; i < data.length; i += 4)
    found.add(data.slice(i, i + 4).join());
  return found.size;
}

/** The finished film, with and without a crash. */
async function film() {
  const { page, crash, ready, errors } = await open();
  /** Makes the film; `at` are the shares of it at which the graphics crash. */
  async function make(at = []) {
    await page.locator("#exportBtn").click();
    for (const share of at) {
      await page.waitForFunction(
        (share) => document.querySelector("#progress").value >= share,
        share,
        { timeout: EXPORT_TIME },
      );
      await crash();
    }
    await page.waitForFunction(
      () => document.querySelector("#exportProgress").hidden,
      null,
      { timeout: EXPORT_TIME },
    );
    assert.ok(
      await page.locator("#exportResult").isVisible(),
      `No film: ${await page.locator("#toast").textContent()}`,
    );
  }
  /** Small pictures of the film, evenly spread over its length. */
  const frames = () =>
    page.evaluate(async () => {
      const video = document.createElement("video"),
        canvas = document.createElement("canvas"),
        c = canvas.getContext("2d", { willReadFrequently: true }),
        pictures = [];
      video.muted = true;
      video.src = document.querySelector("#downloadVideo").href;
      await new Promise((resolve, reject) => {
        video.onloadeddata = resolve;
        video.onerror = () => reject(Error("The film does not play"));
      });
      canvas.width = 90;
      canvas.height = 160;
      for (let i = 0; i < 40; i++) {
        video.currentTime = ((i + 0.5) / 40) * video.duration;
        // A damaged film stops here without an error.
        await new Promise((resolve, reject) => {
          setTimeout(
            () => reject(Error(`The film cannot be read at picture ${i}`)),
            30000,
          );
          video.addEventListener("seeked", resolve, { once: true });
        });
        c.drawImage(video, 0, 0, 90, 160);
        pictures.push([...c.getImageData(0, 0, 90, 160).data]);
      }
      return { duration: video.duration, pictures };
    });
  /** The largest mean difference of a 10 × 10 block, for every picture: small
   * enough a block to miss the car. */
  const differences = (a, b) =>
    a.map((picture, n) => {
      let worst = 0;
      for (let y = 0; y < 160; y += 10)
        for (let x = 0; x < 90; x += 10) {
          let sum = 0;
          for (let row = y; row < y + 10; row++)
            for (let i = (row * 90 + x) * 4; i < (row * 90 + x + 10) * 4; i++)
              sum += Math.abs(picture[i] - b[n][i]);
          worst = Math.max(worst, sum / 300);
        }
      return Math.round(worst * 10) / 10;
    });

  await make();
  const calm = await frames();
  await make(CRASHES);
  const shaken = await frames(),
    apart = differences(calm.pictures, shaken.pictures);
  assert.equal(shaken.duration, calm.duration);
  assert.ok(
    Math.max(...apart) < 8,
    `The film differs after a crash: ${apart.join(" ")}`,
  );
  check("The same film after a crash while it was made", {
    crashes: CRASHES,
    seconds: calm.duration,
    largestDifference: Math.max(...apart),
  });

  // The preview waits until the film is done and then comes back as well.
  await ready();
  assert.ok(await page.locator("#retryMap").isHidden());
  assert.deepEqual(errors, []);
}
/** The page itself, without an export. */
async function editor() {
  const { page, crash, ready, colours, errors } = await open(),
    seen = async () => [
      await colours("#preview"),
      await colours("#garagePreview"),
    ];
  await page.locator("#tab-car").click();
  await page.locator("#garagePreview").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const before = await seen();
  await crash();
  await page.waitForFunction(
    () => document.querySelector("#preview").dataset.mapState !== "ready",
  );
  await ready();
  await page.waitForTimeout(300);
  const after = await seen();
  assert.ok(await page.locator("#retryMap").isHidden());
  for (const i of [0, 1])
    assert.ok(
      before[i] > 20 && after[i] > before[i] * 0.8,
      `Emptied canvas: ${before} → ${after}`,
    );
  check("Preview and garage come back by themselves", { before, after });
  assert.deepEqual(errors, []);
}

try {
  await editor();
  await film();
} finally {
  await Promise.all(browsers.map((browser) => browser.close()));
  server.close();
}
