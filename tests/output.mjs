/** From "Make my film" to the files: sharing, several clips, pictures, the safe
 * area and the screen lock, in a real browser with a real map and encoder. */
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { createApp } from "../server.js";
import { readMp4 } from "./mp4-boxes.mjs";
import { openSettingGroups } from "./setting-groups.js";

const app = await createApp({ production: false });
const server = app.listen(0);
await new Promise((r) => server.once("listening", r));
const base = `http://localhost:${server.address().port}`;
const EXPORT_TIME = 600000;
await mkdir("artifacts", { recursive: true });
// The fictional example, two days of it, small and short.
const example = JSON.parse(
  await readFile("public/examples/bordeaux-valencia.json", "utf8"),
).project;
function journey(settings = {}, days = 2) {
  const project = structuredClone(example);
  project.title = "Southern loop";
  project.days = project.days.slice(0, days);
  project.endDate = project.days.at(-1).date;
  Object.assign(project.settings, { resolution: 720, duration: 6 }, settings);
  return project;
}
let browser;
const check = (name, details) =>
  console.log("PASS", name, details ? JSON.stringify(details) : "");

/** A page with this journey open. `share` stubs the share sheet. */
async function open(project, { share = false, setup, ...options } = {}) {
  const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      acceptDownloads: true,
      serviceWorkers: "block",
      ...options,
    }),
    page = await context.newPage(),
    errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400 && response.url().startsWith(base))
      errors.push(`${response.status()} ${response.url()}`);
  });
  await openSettingGroups(page);
  await page.addInitScript(
    ({ project, share }) => {
      for (const store of [sessionStorage, localStorage])
        store.setItem("roamframe-welcome", "seen");
      if (!sessionStorage.getItem("opened")) {
        sessionStorage.setItem("opened", "yes");
        sessionStorage.setItem(
          "roamframe-tab-journey-v1",
          JSON.stringify(project),
        );
      }
      window.shared = [];
      window.shareAnswer = null;
      const define = (name, value) =>
        Object.defineProperty(navigator, name, { value, configurable: true });
      define("canShare", share ? ({ files }) => files?.length > 0 : undefined);
      define("share", async (data) => {
        window.shared.push({
          title: data.title,
          files: data.files.map(({ name, type, size }) => ({
            name,
            type,
            size,
          })),
          active: navigator.userActivation?.isActive,
        });
        if (window.shareAnswer)
          throw new DOMException("stub", window.shareAnswer);
      });
      window.locks = [];
      define("wakeLock", {
        async request(type) {
          const lock = new EventTarget();
          lock.type = type;
          lock.release = async () => {
            lock.released = true;
            lock.dispatchEvent(new Event("release"));
          };
          window.locks.push(lock);
          return lock;
        },
      });
    },
    { project, share },
  );
  if (setup) await page.addInitScript(setup);
  await page.goto(base);
  await page.waitForFunction(
    () => document.querySelector("#journeyTitle").value === "Southern loop",
  );
  return { page, context, errors };
}
const finished = (page) =>
  page.waitForFunction(
    () => document.querySelector("#exportProgress").hidden,
    null,
    { timeout: EXPORT_TIME },
  );
/** The film is there; if not, the test says what the page told the person. */
async function hasFilm(page) {
  assert.ok(
    await page.locator("#exportResult").isVisible(),
    `No film: ${await page.locator("#toast").textContent()}`,
  );
}
async function make(page) {
  await page.locator("#exportBtn").click();
  await finished(page);
  await hasFilm(page);
}
async function save(page, click, count = 1) {
  const files = [],
    done = new Promise((resolve) => {
      const take = async (download) => {
        files.push(download);
        if (files.length === count) {
          page.off("download", take);
          resolve();
        }
      };
      page.on("download", take);
    });
  await click();
  await done;
  return Promise.all(
    files.map(async (download) => ({
      name: download.suggestedFilename(),
      data: await readFile(await download.path()),
    })),
  );
}
/** Size and spread of brightness of an image file, decoded by the browser. */
const measure = (page, { name, data }) =>
  page.evaluate(
    async ({ base64, type }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
        image = await createImageBitmap(new Blob([bytes], { type })),
        canvas = document.createElement("canvas"),
        c = canvas.getContext("2d", { willReadFrequently: true });
      canvas.width = 200;
      canvas.height = Math.round((200 * image.height) / image.width);
      c.drawImage(image, 0, 0, canvas.width, canvas.height);
      const { data } = c.getImageData(0, 0, canvas.width, canvas.height),
        colours = new Set();
      let sum = 0,
        squares = 0;
      for (let i = 0; i < data.length; i += 4) {
        const y = 0.3 * data[i] + 0.6 * data[i + 1] + 0.1 * data[i + 2];
        sum += y;
        squares += y * y;
        colours.add(
          ((data[i] >> 4) << 8) |
            ((data[i + 1] >> 4) << 4) |
            (data[i + 2] >> 4),
        );
      }
      const n = data.length / 4;
      return {
        width: image.width,
        height: image.height,
        spread: Math.sqrt(squares / n - (sum / n) ** 2),
        colours: colours.size,
      };
    },
    {
      base64: data.toString("base64"),
      type: name.endsWith("png") ? "image/png" : "image/jpeg",
    },
  );
async function accessible(page, name) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    violations.map(({ id, nodes }) => ({ id, at: nodes.map((n) => n.target) })),
    [],
    name,
  );
}

try {
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

  // ------------------------------------------------- one film on a phone
  {
    const { page, context, errors } = await open(journey(), {
      share: true,
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    await page.waitForFunction(() =>
      /MP4/.test(document.querySelector("#codecNote").textContent),
    );
    await page.locator("#exportOptions summary").click();
    await page.locator("#exportBtn").click();
    await page.waitForFunction(() => window.locks.length === 1);
    assert.equal(await page.evaluate(() => window.locks[0].type), "screen");
    // The browser drops the lock with the page; it has to come back.
    await page.evaluate(async () => {
      await window.locks[0].release();
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForFunction(() => window.locks.length === 2);
    assert.ok(
      await page.evaluate(() => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      }),
      "Leaving during an export has to be confirmed",
    );
    await finished(page);
    assert.ok(await page.evaluate(() => window.locks[1].released));
    check("Screen kept awake during the export only");

    await hasFilm(page);
    const share = page.locator("#shareVideo"),
      link = page.locator("#downloadVideo");
    assert.match(await share.getAttribute("class"), /primary/);
    assert.match(await link.getAttribute("class"), /soft/);
    assert.match(
      await page.locator("#shareHint").textContent(),
      /Instagram.*Story/,
    );
    assert.match(
      await page.locator("#resultFacts").textContent(),
      /6\ss · 720\s×\s1280 · [\d.]+\s[KM]B · MP4/,
    );
    const player = await page.locator("#resultVideo").evaluate(async (v) => {
      if (v.readyState < 1) await new Promise((r) => (v.onloadedmetadata = r));
      return {
        muted: v.muted,
        loop: v.loop,
        inline: v.playsInline,
        poster: v.poster.startsWith("blob:"),
        width: v.videoWidth,
        height: v.videoHeight,
        paused: v.paused,
      };
    });
    assert.deepEqual(player, {
      muted: true,
      loop: true,
      inline: true,
      poster: true,
      width: 720,
      height: 1280,
      paused: true,
    });
    await share.click();
    await page.waitForFunction(() => window.shared.length === 1);
    const [sent] = await page.evaluate(() => window.shared);
    assert.equal(sent.title, "Southern loop");
    assert.equal(sent.files.length, 1);
    assert.equal(sent.files[0].name, "southern-loop.mp4");
    assert.equal(sent.files[0].type, "video/mp4");
    assert.ok(sent.files[0].size > 20000);
    assert.ok(sent.active, "The share sheet needs a real click");
    await page.evaluate(() => {
      document.querySelector("#toast").hidden = true;
      window.shareAnswer = "AbortError";
    });
    await share.click();
    await page.waitForFunction(() => window.shared.length === 2);
    await page.waitForTimeout(100);
    assert.ok(
      await page.locator("#toast").isHidden(),
      "Closing the share sheet is no error",
    );
    await page.evaluate(() => (window.shareAnswer = "NotAllowedError"));
    await share.click();
    await page.waitForSelector("#toast:not([hidden])");
    assert.match(await page.locator("#toast").textContent(), /could not share/);
    check("Share sheet with the finished file", sent);

    const [film] = await save(page, () => link.click());
    assert.equal(film.name, "southern-loop.mp4");
    const { order, tracks } = readMp4(film.data);
    assert.equal(tracks.length, 1);
    assert.equal(tracks[0].samples, 180);
    assert.ok(order.indexOf("moov") < order.indexOf("mdat"));

    await page.locator("#pictureTools summary").click();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Nothing may stick out at 375 px",
    );
    const small = await page
      .locator(
        ".export-area button:visible, .export-area a:visible, .export-area summary:visible, .export-area select:visible, #safeAreaBtn",
      )
      .evaluateAll((all) =>
        all
          .map((e) => [e.id || e.textContent.trim(), e.getBoundingClientRect()])
          .filter(([, r]) => r.height < 40 || r.width < 40)
          .map(([name, r]) => `${name} ${r.width}×${r.height}`),
      );
    assert.deepEqual(small, [], "Touch targets of at least 40 px");
    await accessible(page, "phone with a finished film");
    await page
      .locator(".export-area")
      .screenshot({ path: "artifacts/output-phone.png" });
    check("Phone layout, touch targets and WCAG A/AA checks");

    // An edit does not change the file: the panel says so.
    assert.ok(await page.locator("#staleHint").isHidden());
    await page.locator('[data-setting="clips"]').selectOption("days");
    assert.ok(await page.locator("#staleHint").isVisible());

    const url = await link.getAttribute("href");
    await page.locator("#clearSessionBtn").click();
    await page.locator("#confirmYes").click();
    await page.waitForFunction(
      () => document.querySelector("#playBtn").disabled,
    );
    assert.ok(await page.locator("#exportResult").isHidden());
    assert.ok(await link.isHidden());
    assert.equal(await link.getAttribute("href"), null);
    assert.equal(
      await page.evaluate(
        (url) =>
          fetch(url).then(
            () => "kept",
            () => "gone",
          ),
        url,
      ),
      "gone",
      "Clearing the session frees the film",
    );
    assert.deepEqual(errors, []);
    check("Clear session removes the film");
    await context.close();
  }

  // ---------------------------------------- several clips on a computer
  {
    const { page, context, errors } = await open(journey({ clips: "days" }));
    await page.waitForFunction(() =>
      /MP4/.test(document.querySelector("#codecNote").textContent),
    );
    assert.match(await page.locator("#clipsHint").textContent(), /2 clips/);
    // Cancelled while the second one is made.
    await page.locator("#exportBtn").click();
    await page.waitForFunction(
      () =>
        /File 2 of 2/.test(
          document.querySelector("#progressLabel").textContent,
        ),
      null,
      { timeout: EXPORT_TIME },
    );
    await page.locator("#cancelExport").click();
    await finished(page);
    assert.match(await page.locator("#toast").textContent(), /cancelled/i);
    assert.ok(await page.locator("#exportResult").isHidden());
    assert.ok(await page.locator("#exportBtn").isEnabled());
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "exportBtn",
    );
    check("Cancel in the middle of a series");

    await make(page);
    assert.match(
      await page.locator("#exportResultTitle").textContent(),
      /2 clips/,
    );
    assert.ok(await page.locator("#shareVideo").isHidden());
    assert.ok(await page.locator("#downloadVideo").isHidden());
    assert.match(
      await page.locator("#downloadAll").getAttribute("class"),
      /primary/,
    );
    assert.deepEqual(
      await page.locator("#resultList strong").allTextContents(),
      ["Day 1 of 2 · 1 Sept", "Day 2 of 2 · 2 Sept"],
    );
    const days = await save(
      page,
      () => page.locator("#downloadAll").click(),
      2,
    );
    assert.deepEqual(days.map(({ name }) => name).sort(), [
      "southern-loop-day-1.mp4",
      "southern-loop-day-2.mp4",
    ]);
    for (const { data } of days) {
      const [video] = readMp4(data).tracks;
      assert.deepEqual([video.width, video.height], [720, 1280]);
      assert.ok(Math.abs(video.samples - 180) < 60, `${video.samples} frames`);
    }
    await page.locator("#resultList .result-play").nth(1).click();
    await page.waitForFunction(
      () => document.querySelector("#resultVideo").currentTime > 0.1,
    );
    assert.match(
      await page.locator("#resultVideo").getAttribute("aria-label"),
      /Day 2/,
    );
    await accessible(page, "computer with two clips");
    await page
      .locator(".settings-panel")
      .screenshot({ path: "artifacts/output-days.png" });
    const [notes] = await save(page, () => page.locator("#creditsBtn").click());
    assert.equal(notes.name, "southern-loop-sources.txt");
    assert.ok(notes.data.length > 200);
    assert.deepEqual(errors, []);
    check(
      "One clip per day",
      days.map(({ data }) => data.length),
    );
    await context.close();
  }

  // ---------------------------------------------- parts, pictures, preview
  {
    const { page, context, errors } = await open(
      journey({ clips: "parts", clipSeconds: 15, duration: 30, fps: 24 }),
    );
    const planned = Number(
      (await page.locator("#clipsHint").textContent()).match(/^(\d+) files/)[1],
    );
    assert.ok(planned === 2 || planned === 3, `${planned} parts`);
    await make(page);
    const parts = await save(
        page,
        () => page.locator("#downloadAll").click(),
        planned,
      ),
      frames = parts
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(({ data }) => readMp4(data).tracks[0].samples);
    assert.deepEqual(
      parts.map(({ name }) => name),
      Array.from(
        { length: planned },
        (_, i) => `southern-loop-part-${i + 1}.mp4`,
      ),
    );
    assert.ok(Math.max(...frames) <= 15 * 24);
    assert.equal(
      frames.reduce((a, b) => a + b),
      720,
      "The parts are the whole film, no picture twice or missing",
    );
    // The last picture of a part and the first of the next are neighbours.
    const jump = await page.evaluate(async () => {
      const urls = [...document.querySelectorAll("#resultList a")].map(
          (a) => a.href,
        ),
        still = async (url, end) => {
          const v = document.createElement("video");
          v.muted = true;
          v.src = url;
          await new Promise((r) => (v.onloadeddata = r));
          v.currentTime = end ? v.duration - 1 / 60 : 1 / 60;
          await new Promise((r) => (v.onseeked = r));
          const canvas = document.createElement("canvas"),
            c = canvas.getContext("2d");
          canvas.width = 180;
          canvas.height = 320;
          c.drawImage(v, 0, 0, 180, 320);
          return c.getImageData(0, 0, 180, 320).data;
        },
        a = await still(urls[0], true),
        b = await still(urls[1], false);
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
      return sum / a.length;
    });
    assert.ok(jump < 4, `The parts do not continue each other: ${jump}`);
    check("Parts continue each other", { frames, jump });

    await page.locator("#pictureTools summary").click();
    const pictures = {};
    for (const [size, format, width, height, content] of [
      ["story", "jpeg", 1080, 1920, "recap"],
      ["square", "png", 1080, 1080, "names"],
      ["print", "jpeg", 2664, 4000, "route"],
    ]) {
      await page.locator("#pictureSize").selectOption(size);
      await page.locator("#pictureFormat").selectOption(format);
      await page.locator("#pictureContent").selectOption(content);
      await page.locator("#saveRoute").click();
      await page.waitForSelector("#pictureResult:not([hidden])", {
        timeout: 120000,
      });
      const [file] = await save(page, () =>
          page.locator("#downloadPicture").click(),
        ),
        info = await measure(page, file);
      assert.equal(
        file.name,
        `southern-loop-route.${format === "png" ? "png" : "jpg"}`,
      );
      assert.deepEqual([info.width, info.height], [width, height]);
      assert.ok(info.spread > 5 && info.colours > 8, JSON.stringify(info));
      pictures[size] = { ...info, bytes: file.data.length };
    }
    await page.locator("#seek").fill("5");
    await page.locator("#seek").dispatchEvent("input");
    await page.locator("#saveFrame").click();
    await page.waitForSelector("#pictureResult:not([hidden])", {
      timeout: 120000,
    });
    const [frame] = await save(page, () =>
        page.locator("#downloadPicture").click(),
      ),
      info = await measure(page, frame);
    assert.equal(frame.name, "southern-loop-frame.jpg");
    // Full resolution, whatever the film is saved at.
    assert.deepEqual([info.width, info.height], [1080, 1920]);
    assert.ok(info.spread > 3 && info.colours > 4, JSON.stringify(info));
    check("Pictures of the route and of a frame", pictures);

    const toggle = page.locator("#safeAreaBtn"),
      overlay = page.locator("#safeArea");
    assert.equal(await toggle.getAttribute("aria-pressed"), "false");
    assert.ok(await overlay.isHidden());
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-pressed"), "true");
    const fits = async () => {
      const a = await page.locator("#preview").boundingBox(),
        b = await overlay.boundingBox();
      for (const side of ["x", "y", "width", "height"])
        assert.ok(Math.abs(a[side] - b[side]) < 2.5, JSON.stringify({ a, b }));
    };
    await fits();
    await page.locator("#expandBtn").click();
    await page.waitForTimeout(200);
    await fits();
    await page
      .locator("#previewWrap")
      .screenshot({ path: "artifacts/output-safe-area.png" });
    await page.locator("#expandBtn").click();
    await page.locator("#tab-film").click();
    await page.locator('[data-setting="aspect"]').selectOption("landscape");
    assert.ok(await toggle.isHidden());
    assert.ok(await overlay.isHidden());
    // A Story ends after 60 seconds: said before anything is rendered.
    await page.locator('[data-setting="duration"]').selectOption("90");
    await page.locator("#exportOptions summary").click();
    await page.locator('[data-setting="clips"]').selectOption("single");
    assert.match(
      await page.locator("#clipsHint").textContent(),
      /Longer than 60 seconds/,
    );
    assert.deepEqual(errors, []);
    check("Instagram's safe area over the preview");
    await context.close();
  }

  // ------------------------------------------------- a tab in the background
  {
    const { page, context, errors } = await open(journey(), {
      setup: () => {
        const frame = window.requestAnimationFrame.bind(window);
        window.asleep = false;
        window.requestAnimationFrame = (run) =>
          window.asleep ? 0 : frame(run);
        for (const [name, value] of [
          ["hidden", () => window.asleep],
          ["visibilityState", () => (window.asleep ? "hidden" : "visible")],
        ])
          Object.defineProperty(document, name, {
            get: value,
            configurable: true,
          });
      },
    });
    const result = await page.evaluate(async (project) => {
      const { exportVideo } = await import("/renderer.js"),
        { validateProject } = await import("/model.js");
      const { blob, frames } = await exportVideo(validateProject(project), {
        from: 2,
        to: 5,
        // Somebody looks at another tab as soon as the export runs.
        onProgress: ({ stage }) => (window.asleep ||= stage === "film"),
      });
      return { frames, bytes: blob.size };
    }, journey());
    assert.equal(result.frames, 90);
    assert.deepEqual(errors, []);
    check("Export continues in a background tab", result);
    await context.close();
  }

  // --------------------------------------------- a browser without MP4
  {
    const { page, context, errors } = await open(journey(), {
      setup: () => {
        delete window.VideoEncoder;
      },
    });
    await page.waitForFunction(() =>
      /WebM/.test(document.querySelector("#codecNote").textContent),
    );
    assert.match(
      await page.locator("#codecNote").textContent(),
      /Instagram needs MP4/,
    );
    await make(page);
    const [film] = await save(page, () =>
      page.locator("#downloadVideo").click(),
    );
    assert.equal(film.name, "southern-loop.webm");
    assert.equal(film.data.readUInt32BE(0), 0x1a45dfa3, "A WebM file");
    assert.match(
      await page.locator("#shareHint").textContent(),
      /does not take WebM/,
    );
    assert.deepEqual(errors, []);
    check("WebM without an H.264 encoder", { bytes: film.data.length });
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise((r) => {
    server.closeAllConnections();
    server.close(r);
  });
}
