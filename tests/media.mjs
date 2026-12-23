/** Browser check of photos and videos: adding, placing, editing and keeping
 * them, and the pixels the film gets. All places, times and files are made up. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { createApp } from "../server.js";
import { exifBlock } from "./media-fixtures.js";
import { clip, photo } from "./media-scenes.js";
import { openSettingGroups } from "./setting-groups.js";

const server = (await createApp({ production: false })).listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://localhost:${server.address().port}`;
const check = (name) => console.log("PASS", name);

/** Two days in the Pyrenees: visits in the morning and the afternoon, with a
 * drive between them. */
const trip = [
  ["2026-06-12", [43.23, 0.08], [42.3, 0.15]],
  ["2026-06-13", [42.3, 0.15], [42.35, 0.9]],
].flatMap(([date, from, to]) => {
  const geo = ([lat, lng]) => `geo:${lat},${lng}`,
    at = (time) => `${date}T${time}:00+02:00`;
  return [
    {
      startTime: at("08:00"),
      endTime: at("10:00"),
      visit: { topCandidate: { placeLocation: geo(from) } },
    },
    {
      startTime: at("10:00"),
      endTime: at("13:00"),
      activity: {
        start: geo(from),
        end: geo(to),
        topCandidate: { type: "in passenger vehicle" },
      },
    },
    {
      startTime: at("13:00"),
      endTime: at("20:00"),
      visit: { topCandidate: { placeLocation: geo(to) } },
    },
  ];
});
const json = (value, name) => ({
  name,
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(value)),
});
const taken = (day, time, more = {}) =>
  exifBlock({ taken: `2026:06:${day} ${time}`, offset: "+02:00", ...more });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errors = [];
async function open(options = {}, prepare = null) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    ...options,
  });
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  await openSettingGroups(context);
  await context.addInitScript(() => {
    // The blank page axe opens for itself has no storage.
    if (location.protocol === "http:")
      sessionStorage.setItem("roamframe-welcome", "seen");
  });
  if (prepare) await context.addInitScript(prepare);
  const page = await context.newPage();
  await page.goto(base);
  await page.locator("#tab-media").click();
  return page;
}
async function importTrip(page) {
  await page.locator("#importBtn").click();
  await page.locator("#timelineFiles").setInputFiles(json(trip, "trip.json"));
  await page.locator("#importDates").waitFor({ state: "visible" });
  await page.locator("#importContinue").click();
  await page.waitForFunction(
    () => !document.querySelector("#importDialog").open,
  );
}
async function add(page, ...files) {
  await page.evaluate(() =>
    document.querySelector(".media-result").replaceChildren(),
  );
  await page.locator("#mediaFiles").setInputFiles(files);
  await page
    .locator(".media-result > div")
    .waitFor({ state: "visible", timeout: 60000 });
  return page.locator(".media-result").innerText();
}
/** Waits for debounced work. The page's own clock does the waiting, so on a busy
 * machine this timer still comes after those the page has set before. */
const settled = (page) =>
  page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
/** The files kept in the browser, once the page has tidied up. */
async function storedSoon(page, expected) {
  const end = Date.now() + 20000;
  let counts;
  do {
    counts = await stored(page);
    if (String(counts) === String(expected)) return;
    await page.waitForTimeout(150);
  } while (Date.now() < end);
  assert.deepEqual(counts, expected);
}
/** The journey as it is saved for this tab. */
async function saved(page) {
  await settled(page);
  return page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("roamframe-tab-journey-v1")),
  );
}
const named = async (page, name) =>
  (await saved(page)).media.find((item) => item.name === name);
const inFilm = (page) =>
  page.locator('.media-toggle[aria-pressed="true"]').count();
const tile = (page, name) =>
  page.locator(".media-tile", {
    has: page.locator(`.media-toggle[aria-label*="${name}"]`),
  });
const edit = async (page, name) => {
  await tile(page, name).locator(".media-edit").click();
  await page.locator("#mediaDialog[open]").waitFor();
};
const stored = (page) =>
  page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open("roamframe-media");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
      tx = db.transaction(["files", "details", "links"]),
      keys = (name) =>
        new Promise((resolve) => {
          const request = tx.objectStore(name).getAllKeys();
          request.onsuccess = () => resolve(request.result.length);
        }),
      counts = [
        await keys("files"),
        await keys("details"),
        await keys("links"),
      ];
    db.close();
    return counts;
  });
/** Reads the numbers of video frames: `requests` is a list of `[seconds,
 * options]` which are asked for one after the other. */
const frames = (page, id, requests) =>
  page.evaluate(
    async ([id, requests]) => {
      const { mediaSource } = await import("/media-source.js"),
        video = await mediaSource().video(id),
        numbers = [],
        canvas = document.createElement("canvas"),
        g = canvas.getContext("2d", { willReadFrequently: true });
      for (const [seconds, options] of requests) {
        const frame = await video.frame(seconds, options);
        canvas.width = frame.width;
        canvas.height = frame.height;
        g.drawImage(frame, 0, 0);
        // Upright, the bars run along the upper edge.
        let n = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = ((bit + 0.5) * frame.width) / 8,
            [value] = g.getImageData(x, frame.height / 4, 1, 1).data;
          if (value > 128) n |= 1 << bit;
        }
        numbers.push(n);
      }
      return numbers;
    },
    [id, requests],
  );
const axe = async (page, include) => {
  const { violations } = await new AxeBuilder({ page })
    .include(include)
    .analyze();
  assert.deepEqual(
    violations.map((v) => `${v.id}: ${v.nodes[0].html}`),
    [],
  );
};

const page = await open();
/** The files most checks work with. */
const files = {
  morning: await photo(page, "IMG_0001.jpg", taken(12, "08:30:00"), {
    seed: 1,
  }),
  // Stored on its side, as phones do.
  turned: await photo(
    page,
    "IMG_0002.jpg",
    taken(12, "09:15:00", { orientation: 6 }),
    { seed: 3, width: 1200, height: 800 },
  ),
  road: await photo(page, "IMG_0003.jpg", taken(12, "11:30:00"), { seed: 2 }),
  village: await photo(page, "IMG_0004.jpg", taken(12, "15:00:00"), {
    seed: 4,
  }),
  other: await photo(page, "IMG_0005.jpg", taken("01", "15:00:00"), {
    seed: 5,
  }),
  undated: await photo(page, "scan.jpg", null, { seed: 6 }),
  video: await clip(page, "VID_0006.mp4", "2026-06-13T13:30:00Z", {
    frames: 150,
  }),
  portrait: await clip(page, "VID_0007.mp4", "2026-06-13T14:30:00Z", {
    frames: 20,
    rotation: 90,
  }),
};

async function adding() {
  assert.ok(await page.locator("[data-add]").isDisabled());
  assert.ok(await page.locator(".media-views").isHidden());
  await importTrip(page);
  assert.ok(await page.locator("[data-add]").isEnabled());
  assert.match(
    await page.locator(".media-groups").innerText(),
    /Your pictures appear here/,
  );
  const outside = [];
  page.on("request", (request) => {
    if (!/^(blob|data):/.test(request.url()) && !request.url().startsWith(base))
      outside.push(request.url());
    if (request.method() !== "GET") outside.push(request.method());
  });
  const text = await add(page, ...Object.values(files), {
    name: "broken.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not a picture"),
  });
  assert.match(text, /6 photos added · 2 videos added/);
  assert.match(text, /1 is outside your dates/);
  assert.match(text, /1 has no date or place/);
  assert.match(text, /1 file could not be added/);
  assert.match(text, /broken\.jpg/);
  assert.deepEqual(
    outside.filter((url) => !/tile|atlas|openfreemap|versatiles/i.test(url)),
    [],
  );
  check("Photos and videos are added without a request to anywhere");
  const { media } = await saved(page);
  assert.equal(media.length, 8);
  const by = Object.fromEntries(media.map((item) => [item.name, item]));
  assert.deepEqual(
    [by["IMG_0002.jpg"].width, by["IMG_0002.jpg"].height],
    [800, 1200],
    "a photo stored on its side has its upright size",
  );
  assert.deepEqual(
    [by["VID_0007.mp4"].width, by["VID_0007.mp4"].height],
    [360, 640],
  );
  assert.equal(
    Date.parse(by["VID_0006.mp4"].takenAt),
    Date.parse("2026-06-13T15:30:00+02:00"),
  );
  assert.match(by["VID_0006.mp4"].takenAt, /\+02:00$/);
  assert.ok(Math.abs(by["VID_0006.mp4"].duration - 5) < 0.05);
  assert.equal(
    by["scan.jpg"].takenAt === null || by["scan.jpg"].uncertain,
    true,
  );
  const groups = await page.locator(".media-group h4").allTextContents();
  assert.ok(groups.includes("On the road"));
  assert.ok(groups.includes("Outside the film"));
  const order = await page
    .locator(".media-toggle")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("aria-label")));
  assert.ok(
    ["0001", "0002", "0003", "0004", "0006", "0007"].every((n, i) =>
      order[i].includes(n),
    ),
    `in film order: ${order.join(" | ")}`,
  );
  check("They are grouped by place in the order of the film");
  assert.match(
    await add(page, files.morning, files.video),
    /2 were already here/,
  );
  assert.equal((await saved(page)).media.length, 8);
  check("Files that are already there are not added twice");
}

async function choosing() {
  const before = await inFilm(page),
    toggle = tile(page, "IMG_0001").locator(".media-toggle");
  await toggle.click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  assert.equal(await inFilm(page), before - 1);
  assert.equal((await named(page, "IMG_0001.jpg")).use, false);
  assert.ok(await toggle.evaluate((node) => node === document.activeElement));
  await page.keyboard.press("Enter");
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  // Back to the automatic choice, not forced.
  assert.equal((await named(page, "IMG_0001.jpg")).use, null);
  await page.locator("#undoBtn").click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  await page.locator("#undoBtn").click();
  assert.equal(await inFilm(page), before);
  const group = page.locator(".media-group").first();
  await group.getByRole("button", { name: /Use none/ }).click();
  assert.equal(await inFilm(page), before - 2);
  await group.getByRole("button", { name: /Use all/ }).click();
  assert.equal(await inFilm(page), before);
  check("A tap takes a picture out of the film and back, and can be undone");
  await page.locator('[data-view="settings"]').click();
  await page.locator('[data-setting="showVideos"]').uncheck();
  assert.equal(await inFilm(page), before - 2);
  await page.locator('[data-setting="showVideos"]').check();
  await page.locator('[data-setting="mediaPlace"]').selectOption("finale");
  assert.equal((await saved(page)).settings.mediaPlace, "finale");
  await page.locator('[data-view="items"]').click();
  assert.ok(
    (await page.locator(".media-group h4").allTextContents()).includes(
      "Before the recap",
    ),
  );
  await page.locator('[data-setting="mediaPlace"]').evaluate((node) => {
    node.value = "stops";
    node.dispatchEvent(new Event("change", { bubbles: true }));
  });
  check("Settings change what is shown and where");
}

async function editing() {
  const steps = () => page.locator("#undoBtn").isEnabled(),
    dialog = page.locator("#mediaDialog");
  await edit(page, "IMG_0004");
  assert.match(await dialog.innerText(), /In the film at/);
  // The focus point: a click on the left edge of the picture.
  const box = await page.locator(".media-stage").boundingBox();
  await page.mouse.click(box.x + box.width * 0.1, box.y + box.height * 0.5);
  await page.keyboard.press("ArrowDown");
  await dialog.locator('[name="seconds"]').fill("2.5");
  await dialog.locator('[name="fit"]').selectOption("cover");
  await dialog.locator('[name="caption"]').fill("The square at noon");
  await dialog.locator('[name="place"]').selectOption("opening");
  assert.match(await dialog.innerText(), /In the film at the opening/);
  await dialog.locator("[data-save]").click();
  assert.ok(await dialog.isHidden());
  const item = await named(page, "IMG_0004.jpg");
  assert.ok(Math.abs(item.focusX - 0.1) < 0.02, `focus ${item.focusX}`);
  assert.ok(Math.abs(item.focusY - 0.55) < 0.02, `focus ${item.focusY}`);
  assert.equal(item.seconds, 2.5);
  assert.equal(item.fit, "cover");
  assert.equal(item.caption, "The square at noon");
  assert.deepEqual(item.place, { kind: "opening" });
  assert.ok(await steps());
  await page.locator("#undoBtn").click();
  assert.equal((await named(page, "IMG_0004.jpg")).caption, "");
  check("Everything set for a photo is one step to undo");

  await edit(page, "IMG_0004");
  await dialog.locator('[name="caption"]').fill("Not kept");
  await dialog.locator("[data-shut]").click();
  assert.equal((await named(page, "IMG_0004.jpg")).caption, "");
  await edit(page, "IMG_0005");
  assert.match(await dialog.innerText(), /Not on the dates or the route/);
  await dialog.locator('[name="place"]').selectOption("moment");
  await dialog.locator('[name="moment"]').fill("2026-06-13T11:15");
  assert.match(await dialog.innerText(), /In the film on the road, 13 Jun/);
  await dialog.locator("[data-save]").click();
  const moved = await named(page, "IMG_0005.jpg");
  assert.equal(moved.place.kind, "moment");
  assert.equal(
    Date.parse(moved.place.time),
    Date.parse("2026-06-13T11:15:00+02:00"),
  );
  check("A photo from another day can be given a moment of the journey");

  await edit(page, "VID_0006");
  const range = page.locator(".media-window");
  assert.equal(await range.getAttribute("aria-valuenow"), "0.0");
  await range.press("PageUp");
  await range.press("ArrowRight");
  assert.equal(await range.getAttribute("aria-valuenow"), "1.1");
  // The shown part cannot run past the end of the file.
  await range.press("End");
  assert.equal(await range.getAttribute("aria-valuenow"), "2.0");
  await dialog.locator("[data-play]").click();
  await page.waitForTimeout(300);
  await dialog.locator("[data-play]").click();
  await dialog.locator('[data-step="1"]').click();
  assert.match(await dialog.innerText(), /VID_0007/);
  await dialog.locator("[data-shut]").click();
  const { trim } = await named(page, "VID_0006.mp4");
  assert.ok(Math.abs(trim - 2) < 0.05, `trim ${trim}`);
  check("The shown part of a video is chosen with the keyboard");

  await edit(page, "VID_0006");
  await dialog.locator("[data-seek]").click();
  assert.ok(await dialog.isHidden());
  check("A picture can be looked up in the film");
  await page.locator(".day-chip").nth(0).click();
  assert.equal(
    await page.locator("#dayEditor .stop-row .day-media button").count(),
    3,
  );
  assert.equal(await page.locator("#dayEditor .day-road button").count(), 1);
  await page.locator("#dayEditor .day-media button").first().click();
  assert.match(await dialog.innerText(), /IMG_0001/);
  await dialog.locator("[data-shut]").click();
  check("The day editor shows the pictures at their stops");
}

async function pixels() {
  const { id } = await named(page, "VID_0006.mp4"),
    exact = { exact: true },
    forward = Array.from({ length: 150 }, (_, i) => i);
  assert.deepEqual(
    await frames(
      page,
      id,
      forward.map((i) => [i / 30, exact]),
    ),
    forward,
  );
  const jumps = [149, 3, 88, 87, 86, 12, 140, 0, 61, 60, 29, 30, 31];
  assert.deepEqual(
    await frames(
      page,
      id,
      jumps.map((i) => [i / 30, exact]),
    ),
    jumps,
  );
  // Between two frames the earlier one is on screen; past the end, the last.
  assert.deepEqual(
    await frames(page, id, [
      [10.6 / 30, exact],
      [-1, exact],
      [60, exact],
    ]),
    [10, 0, 149],
  );
  check("Videos deliver the exact frame, forwards, backwards and at the ends");
  const settled = await page.evaluate(async (id) => {
    const { mediaSource } = await import("/media-source.js"),
      video = await mediaSource().video(id);
    // As the preview asks while it is dragged: only the last one counts.
    for (let i = 0; i < 40; i++) void video.frame(i / 10);
    await new Promise((resolve) => setTimeout(resolve, 600));
    return true;
  }, id);
  assert.ok(settled);
  assert.deepEqual(await frames(page, id, [[3.9, {}]]), [117]);
  check("The preview settles on the frame that was asked for last");
  const portrait = await named(page, "VID_0007.mp4"),
    turned = await named(page, "IMG_0002.jpg"),
    sizes = await page.evaluate(
      async ([portrait, turned]) => {
        const { mediaSource } = await import("/media-source.js"),
          source = mediaSource(),
          frame = await (
            await source.video(portrait)
          ).frame(3 / 30, { exact: true }),
          large = await source.photo(turned, 4000),
          small = await source.photo(turned, 300),
          pixel = (picture, x, y) => {
            const canvas = document.createElement("canvas"),
              g = canvas.getContext("2d");
            canvas.width = picture.width;
            canvas.height = picture.height;
            g.drawImage(picture, 0, 0);
            return [
              ...g.getImageData(x * canvas.width, y * canvas.height, 1, 1).data,
            ];
          };
        // Turned to the right, what was on top in the file is on the right: the
        // bright sky of the photo and the bars of the video.
        const bright = (picture, x) => {
          const [r, g, b] = pixel(picture, x, 0.5);
          return r + g + b > 330;
        };
        return {
          sky: [large, small].map((p) => [bright(p, 0.02), bright(p, 0.98)]),
          bars: Array.from(
            { length: 8 },
            (_, i) => pixel(frame, 0.75, (i + 0.5) / 8)[0] > 128,
          ),
          frame: [frame.width, frame.height],
          large: [large.width, large.height],
          small: [small.width, small.height],
          again: small === (await source.photo(turned, 300)),
        };
      },
      [portrait.id, turned.id],
    );
  assert.deepEqual(sizes, {
    sky: [
      [false, true],
      [false, true],
    ],
    bars: [true, true, false, false, false, false, false, false],
    frame: [360, 640],
    large: [800, 1200],
    small: [200, 300],
    again: true,
  });
  check("Turned photos and videos are upright, scaled and never enlarged");
}

async function keeping() {
  await settled(page);
  await page.reload();
  await page.locator("#tab-media").click();
  await page.locator(".media-tile").first().waitFor();
  assert.equal(await page.locator(".media-tile").count(), 8);
  assert.equal(await page.locator(".media-tile.no-file").count(), 0);
  const { id } = await named(page, "VID_0006.mp4");
  assert.deepEqual(await frames(page, id, [[2, { exact: true }]]), [60]);
  assert.deepEqual(await stored(page), [8, 8, 8]);
  check("The files survive a reload");

  await edit(page, "scan.jpg");
  await page.locator("#mediaDialog [data-remove]").click();
  assert.equal(await page.locator(".media-tile").count(), 7);
  // Longer than the clean-up waits: undo still needs the file.
  await page.waitForTimeout(2000);
  assert.deepEqual(await stored(page), [8, 8, 8]);
  await page.locator("#undoBtn").click();
  assert.equal(await page.locator(".media-tile").count(), 8);
  assert.equal(await page.locator(".media-tile.no-file").count(), 0);
  await edit(page, "scan.jpg");
  await page.locator("#mediaDialog [data-remove]").click();
  for (let i = 0; i < 6; i++)
    await tile(page, "IMG_0001").locator(".media-toggle").click();
  await storedSoon(page, [7, 7, 7]);
  check("A removed file is deleted once undo cannot bring it back");
}

async function tabs() {
  const [copy] = await Promise.all([
    page.context().waitForEvent("page"),
    page.evaluate(() => void window.open(location.href)),
  ]);
  await copy.waitForLoadState();
  await copy.locator("#tab-media").click();
  await storedSoon(page, [7, 7, 14]);
  await copy.waitForFunction(
    () =>
      document.querySelectorAll(".media-tile").length === 7 &&
      !document.querySelector(".media-tile.no-file"),
  );
  await copy.locator("#tab-trip").click();
  await copy.locator("#clearSessionBtn").click();
  await copy.locator("#confirmYes").click();
  await storedSoon(page, [7, 7, 7]);
  const { id } = await named(page, "VID_0006.mp4");
  assert.deepEqual(await frames(page, id, [[1, { exact: true }]]), [30]);
  await copy.close();
  check("Clearing a duplicated tab leaves the first one its files");

  const project = await saved(page),
    [morning, village] = [files.morning, files.village],
    elsewhere = await open();
  await elsewhere.locator("#importBtn").click();
  await elsewhere
    .locator("#backupFile")
    .setInputFiles(
      json(
        { format: "roamframe-journey", version: 1, project },
        "trip.roamframe.json",
      ),
    );
  await elsewhere.locator(".media-tile").first().waitFor();
  assert.equal(await elsewhere.locator(".media-tile.no-file").count(), 7);
  assert.equal(await inFilm(elsewhere), 0);
  assert.match(
    await elsewhere.locator(".media-group h4").first().textContent(),
    /Files not in this browser/,
  );
  // One file as it was, one exported again: other bytes, same capture time.
  const again = await photo(elsewhere, "Square.jpg", taken(12, "15:00:00"), {
    seed: 4,
    width: 800,
    height: 600,
  });
  assert.notEqual(again.buffer.length, village.buffer.length);
  assert.match(
    await add(elsewhere, morning, again),
    /2 are back in their places/,
  );
  assert.equal(await elsewhere.locator(".media-tile").count(), 7);
  assert.equal(await elsewhere.locator(".media-tile.no-file").count(), 5);
  const item = await named(elsewhere, "Square.jpg");
  // The next picture of a burst has the same time, but is another picture.
  const burst = await photo(elsewhere, "IMG_0009.jpg", taken(12, "11:30:00"), {
    seed: 9,
  });
  assert.match(await add(elsewhere, burst), /1 photo added/);
  assert.equal(await elsewhere.locator(".media-tile").count(), 8);
  assert.equal(await elsewhere.locator(".media-tile.no-file").count(), 5);
  assert.equal(item.id, project.media.find((m) => m.name === village.name).id);
  assert.deepEqual([item.width, item.height], [800, 600]);
  await elsewhere.context().close();
  check("After a restore, files added again return to their places");
}

async function clearing() {
  // What a tab left behind that was closed two days ago.
  await page.evaluate(async () => {
    const db = await new Promise((resolve) => {
        const request = indexedDB.open("roamframe-media");
        request.onsuccess = () => resolve(request.result);
      }),
      tx = db.transaction(["files", "details", "links", "owners"], "readwrite");
    tx.objectStore("files").put({ id: "old", blob: new Blob(["old"]) });
    tx.objectStore("details").put({ id: "old" });
    tx.objectStore("links").put({ owner: "gone", id: "old" });
    tx.objectStore("owners").put({
      id: "gone",
      seen: Date.now() - 48 * 60 * 60 * 1000,
    });
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
  });
  assert.deepEqual(await stored(page), [8, 8, 8]);
  await page.reload();
  await storedSoon(page, [7, 7, 7]);
  check("Files of tabs that are gone for a day are deleted");
  await page.locator("#tab-trip").click();
  await page.locator("#clearSessionBtn").click();
  await page.locator("#confirmYes").click();
  await storedSoon(page, [0, 0, 0]);
  await page.locator("#tab-media").click();
  assert.equal(await page.locator(".media-tile").count(), 0);
  check("Clearing the session deletes every file");
}

async function limited() {
  const old = await open({}, () => {
    // A private window without a database, and a browser without WebCodecs.
    IDBFactory.prototype.open = () => {
      throw new DOMException("Not here", "SecurityError");
    };
    delete globalThis.VideoDecoder;
  });
  await importTrip(old);
  const text = await add(old, files.morning, files.video, files.portrait);
  assert.match(text, /1 photo added · 2 videos added/);
  assert.match(text, /cannot keep files/);
  const video = await named(old, "VID_0006.mp4"),
    portrait = await named(old, "VID_0007.mp4");
  assert.deepEqual([portrait.width, portrait.height], [360, 640]);
  assert.deepEqual(
    await frames(
      old,
      video.id,
      [0, 45, 46, 20, 140].map((i) => [(i + 0.2) / 30, { exact: true }]),
    ),
    [0, 45, 46, 20, 140],
  );
  // A backup that is full: no more can be added, and the reason is given.
  const project = await saved(old);
  project.media = Array.from({ length: 300 }, (_, i) => ({
    ...project.media[0],
    id: `full-${i}`,
    name: `full-${i}.jpg`,
  }));
  await old.locator("#importBtn").click();
  await old
    .locator("#backupFile")
    .setInputFiles(
      json(
        { format: "roamframe-journey", version: 1, project },
        "full.roamframe.json",
      ),
    );
  await old.locator("#confirmYes").click();
  await old.waitForFunction(
    () => document.querySelectorAll(".media-tile").length === 300,
  );
  assert.match(await add(old, files.road), /up to 300 photos and videos/);
  await old.context().close();
  check("Without a database or WebCodecs, pictures work until a reload");
}

async function phone() {
  const small = await open({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
      isMobile: true,
    }),
    fits = (selector) =>
      small.evaluate((selector) => {
        const host = document.querySelector(selector);
        return {
          sideways:
            document.documentElement.scrollWidth > innerWidth ||
            host.scrollWidth > host.clientWidth + 1,
          tiny: [...host.querySelectorAll("button, select, [role=slider]")]
            .filter((node) => node.offsetParent)
            .map((node) => [
              node.getAttribute("aria-label") || node.textContent,
              node.getBoundingClientRect(),
            ])
            .filter(([, r]) => Math.round(r.height) < 40 || r.width < 40)
            .map(([name, r]) => `${name} ${r.width}x${r.height}`),
        };
      }, selector),
    fine = { sideways: false, tiny: [] };
  await importTrip(small);
  await add(small, ...Object.values(files));
  assert.deepEqual(await fits("#mediaPanel"), fine);
  await axe(small, "#mediaPanel");
  await small.locator('[data-view="settings"]').click();
  assert.deepEqual(await fits("#mediaPanel"), fine);
  await axe(small, "#mediaPanel");
  await small.locator('[data-view="items"]').click();
  for (const name of ["IMG_0002", "VID_0006"]) {
    await edit(small, name);
    await small.waitForTimeout(300);
    assert.deepEqual(await fits("#mediaDialog"), fine);
    await axe(small, "#mediaDialog");
    // The picture and its frame have the same shape, or the crop would lie.
    const [stage, item] = [
      await small.locator(".media-stage").boundingBox(),
      await named(small, `${name}.${name[0] === "I" ? "jpg" : "mp4"}`),
    ];
    assert.ok(
      Math.abs(stage.width / stage.height - item.width / item.height) < 0.02,
    );
    await small.locator("[data-shut]").click();
  }
  await axe(small, "#dayEditor");
  await small.context().close();
  check("Panel, settings and dialog fit a phone and pass axe");
}

try {
  await adding();
  await choosing();
  await editing();
  await pixels();
  await keeping();
  await tabs();
  await clearing();
  await limited();
  await phone();
  assert.deepEqual(errors, []);
  check("No uncaught browser errors");
} finally {
  await browser.close();
  server.close();
}
