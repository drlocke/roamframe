/** The German interface in a real browser, served below a sub-path like on
 * GitHub Pages: language choice, switching, completeness, layout and access.
 * Screenshots of every tab and dialog are written to artifacts/language/. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import german from "../public/locales/de.js";
import { collect } from "../scripts/check-translations.mjs";
import { exifBlock } from "./media-fixtures.js";
import { clip, photo } from "./media-scenes.js";
import { openSettingGroups } from "./setting-groups.js";

const SHOTS = path.resolve("artifacts/language"),
  SUB = "/film/studio/";
await mkdir(SHOTS, { recursive: true });
const listen = (server) =>
  new Promise((resolve) =>
    server.listen(0, () => resolve(server.address().port)),
  );
const probe = createServer(),
  appPort = await listen(probe);
await new Promise((resolve) => probe.close(resolve));
const app = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    NODE_ENV: "development",
    BASE_URL: `http://localhost:${appPort}`,
    PORT: String(appPort),
  },
  stdio: "ignore",
});
/** The real server with its security headers, one folder down. Everything
 * outside of that folder is a mistake in a link. */
const outside = [];
const proxy = createServer(async (request, response) => {
  if (!request.url.startsWith(SUB)) {
    outside.push(request.url);
    return response.writeHead(404).end();
  }
  const answer = await fetch(
    `http://localhost:${appPort}/${request.url.slice(SUB.length)}`,
  );
  const headers = Object.fromEntries(answer.headers);
  for (const name of ["content-encoding", "content-length", "connection"])
    delete headers[name];
  response.writeHead(answer.status, headers);
  response.end(Buffer.from(await answer.arrayBuffer()));
});
const base = `http://localhost:${await listen(proxy)}${SUB}`;
const check = (name, data = {}) =>
  console.log("PASS", name, JSON.stringify(data));

/* ------------------------------------------------- what is still English */

const escaped = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
const { uses } = await collect(),
  sources = new Set([
    ...Object.keys(german).filter((key) => german[key] !== key),
    ...uses.map(({ text }) => text).filter((text) => german[text] !== text),
  ]),
  patterns = [...sources]
    .filter((text) => /\{\w*\}/.test(text) && /\p{L}{3}/u.test(text))
    .map(
      (text) =>
        new RegExp(
          `^${text
            .split(/\{\w*\}/)
            .map(escaped)
            .join("[\\s\\S]+?")}$`,
        ),
    ),
  spoken = new Set(Object.values(german)),
  /** Words that no German sentence of the interface contains. */
  ENGLISH =
    /\b(the|and|your|of|with|is|are|from|this|not|for|days?|stops?|when|only|choose|download|loading)\b/i;
/** Names, credits and other texts that are the same in both languages. */
const NEUTRAL =
  /OpenStreetMap|OpenFreeMap|OpenMapTiles|NASA|EOX|GitHub|Browser-Tab|^Open Source/;
/** Every text and label a person can see or hear now. */
const shownTexts = (page) =>
  page.evaluate(() => {
    const texts = [],
      visible = (element) =>
        element.checkVisibility({
          checkVisibilityCSS: true,
          checkOpacity: true,
        }) && !element.closest("[lang]:not(html), [translate=no], [inert]"),
      top = [...document.querySelectorAll("dialog[open]")].at(-1),
      root = top ?? document.body,
      walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const element = walk.currentNode.parentElement,
        text = walk.currentNode.data.replace(/\s+/g, " ").trim();
      if (
        text &&
        !element.closest("script, style, video") &&
        visible(element.closest("select") ?? element)
      )
        texts.push(text);
    }
    for (const element of root.querySelectorAll("*"))
      if (visible(element))
        for (const name of [
          "aria-label",
          "title",
          "placeholder",
          "aria-valuetext",
        ])
          if (element.getAttribute(name))
            texts.push(element.getAttribute(name));
    texts.push(document.title);
    return texts;
  });
async function noEnglish(page, where) {
  const texts = await shownTexts(page),
    found = texts.filter(
      (text) =>
        /\p{L}{2}/u.test(text) &&
        !spoken.has(text) &&
        (sources.has(text) ||
          patterns.some((pattern) => pattern.test(text)) ||
          (ENGLISH.test(text) && !NEUTRAL.test(text))),
    );
  assert.deepEqual([...new Set(found)], [], `${where} still shows English`);
  return texts.length;
}
/** Nothing sticks out of the page or its dialog, and no label is cut off. */
async function fits(page, where) {
  const problems = await page.evaluate(() => {
    const found = [],
      root = document.documentElement,
      canvas = document.createElement("canvas").getContext("2d");
    if (root.scrollWidth > root.clientWidth + 1)
      found.push(`page is ${root.scrollWidth - root.clientWidth}px too wide`);
    const top = [...document.querySelectorAll("dialog[open]")].at(-1);
    if (top && top.scrollWidth > top.clientWidth + 1)
      found.push(
        `#${top.id} is ${top.scrollWidth - top.clientWidth}px too wide`,
      );
    for (const element of (top ?? document.body).querySelectorAll(
      "button, a, label, .tag, .eyebrow, h1, h2, h3, option:checked, output, .badge, summary",
    )) {
      if (!element.checkVisibility() && element.tagName !== "OPTION") continue;
      if (element.tagName === "OPTION") {
        const select = element.closest("select"),
          style = getComputedStyle(select);
        if (!select.checkVisibility()) continue;
        canvas.font = style.font;
        const room =
          select.clientWidth -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight);
        // A long option ends in "…" once it is chosen. What is left of it has
        // to tell it from the others; the open list shows it in full.
        const width = (text) => canvas.measureText(text).width,
          all = [...select.options].map((option) => option.text.trim());
        for (const text of all) {
          if (width(text) <= room + 1) continue;
          let left = text;
          while (left && width(`${left}…`) > room) left = left.slice(0, -1);
          if (
            left.length < 8 ||
            all.some((o) => o !== text && o.startsWith(left))
          )
            found.push(`option cut off: ${text}`);
        }
      } else if (
        element.scrollWidth > element.clientWidth + 1 &&
        element.clientWidth
      )
        found.push(`cut off: ${element.textContent.trim().slice(0, 50)}`);
      // The trips found are a row to scroll sideways.
      if (element.closest(".trips-list")) continue;
      const box = element.getBoundingClientRect();
      if (box.width && (box.right > innerWidth + 1 || box.left < -1))
        found.push(`outside: ${element.textContent.trim().slice(0, 50)}`);
    }
    return found;
  });
  assert.deepEqual([...new Set(problems)], [], `${where} does not fit`);
}

/* ------------------------------------------------------------- the suite */

let browser;
const errors = [];
async function open(options = {}, { welcome = false, url = "", journey } = {}) {
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      ...options,
    }),
    page = await context.newPage();
  await openSettingGroups(page);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (/Content Security Policy/.test(message.text()))
      errors.push(message.text());
  });
  page.on("dialog", (dialog) => dialog.accept());
  if (!welcome)
    await page.addInitScript(() =>
      sessionStorage.setItem("roamframe-welcome", "seen"),
    );
  if (journey)
    await page.addInitScript(
      (saved) => sessionStorage.setItem("roamframe-tab-journey-v1", saved),
      JSON.stringify(journey),
    );
  await page.goto(base + url);
  await page.waitForFunction(
    () => document.querySelector("#languageBtn").onclick,
  );
  await page.waitForFunction(
    () => document.querySelector("#importBtn").onclick,
  );
  return page;
}
const changes = (before, after) =>
  before
    .map((text, i) => [text, after[i]])
    .filter(([was, is]) => was !== is)
    .slice(0, 10);
const languageOf = (page) =>
  page.evaluate(() => ({
    lang: document.documentElement.lang,
    title: document.title,
    tab: document.querySelector("#tab-trip").textContent.trim(),
    button: document.querySelector("#importBtn").textContent.trim(),
    stored: localStorage.getItem("roamframe-language-v1"),
  }));
async function demo(page) {
  await page.locator("#demoBtn").click();
  await page.waitForFunction(
    () => !document.querySelector("#playBtn").disabled,
  );
  await page.waitForSelector('#preview[data-map-state="ready"]', {
    timeout: 60000,
  });
}

/** Invented weeks at home in Pau with a trip in April, a day trip, and a trip
 * in May with a recording gap, a train, a ferry and a flight. */
const PLACES = {
  Pau: [43.3, -0.37],
  Jaca: [42.57, -0.55],
  Luchon: [42.79, 0.59],
  Toulouse: [43.6, 1.44],
  Barcelona: [41.38, 2.18],
  Palma: [39.57, 2.65],
};
function timeline() {
  const pad = (n) => String(n).padStart(2, "0"),
    /** `at(1, "09:05")` is on 1 May; day 0 is the last of April. */
    at = (day, time) =>
      `${new Date(Date.UTC(2026, 4, day)).toISOString().slice(0, 10)}T${time}:00.000+02:00`,
    where = ([lat, lng]) => ({ latLng: `${lat}°, ${lng}°` }),
    visit = (place, startTime, endTime) => ({
      startTime,
      endTime,
      visit: {
        probability: 0.9,
        topCandidate: {
          semanticType: place,
          placeLocation: where(PLACES[place]),
        },
      },
    }),
    ride = (type, from, to, startTime, endTime) => ({
      startTime,
      endTime,
      activity: {
        start: where(PLACES[from]),
        end: where(PLACES[to]),
        topCandidate: { type },
      },
    }),
    drive = (day, points) => ({
      startTime: at(day, points[0][0]),
      endTime: at(day, points.at(-1)[0]),
      timelinePath: points.map(([time, lat, lng]) => ({
        point: `${lat}°, ${lng}°`,
        time: at(day, time),
      })),
    }),
    night = (place, day) =>
      visit(place, at(day, "18:00"), at(day + 1, "08:00")),
    records = [];
  for (let day = -40; day <= 0; day++) {
    const away = day >= -22 && day <= -20;
    if (day === -22)
      records.push(
        ride(
          "IN_PASSENGER_VEHICLE",
          "Pau",
          "Jaca",
          at(day, "09:00"),
          at(day, "11:00"),
        ),
      );
    if (day === -19)
      records.push(
        ride(
          "IN_PASSENGER_VEHICLE",
          "Jaca",
          "Pau",
          at(day, "09:00"),
          at(day, "11:00"),
        ),
      );
    if (day === -10)
      records.push(
        ride(
          "IN_PASSENGER_VEHICLE",
          "Pau",
          "Toulouse",
          at(day, "09:00"),
          at(day, "11:00"),
        ),
        visit("Toulouse", at(day, "11:00"), at(day, "15:00")),
        ride(
          "IN_PASSENGER_VEHICLE",
          "Toulouse",
          "Pau",
          at(day, "15:00"),
          at(day, "17:00"),
        ),
      );
    records.push(night(away ? "Jaca" : "Pau", day));
  }
  records.push(
    visit("Pau", at(1, "08:00"), at(1, "09:00")),
    drive(1, [
      ["09:05", 43.3, -0.37],
      ["09:20", 43.25, -0.2],
      ["11:30", 43.1, 0.7],
      ["11:50", 43.05, 0.72],
    ]),
    visit("Luchon", at(1, "12:00"), at(2, "09:00")),
    drive(2, [
      ["09:05", 42.79, 0.59],
      ["09:30", 42.9, 0.65],
      ["10:00", 43.1, 0.72],
      ["10:50", 43.58, 1.4],
    ]),
    visit("Toulouse", at(2, "11:00"), at(2, "12:00")),
    ride("IN_TRAIN", "Toulouse", "Barcelona", at(2, "12:00"), at(2, "15:30")),
    visit("Barcelona", at(2, "15:30"), at(3, "09:00")),
    ride("IN_FERRY", "Barcelona", "Palma", at(3, "09:00"), at(3, "16:00")),
    visit("Palma", at(3, "16:00"), at(4, "10:00")),
    ride("FLYING", "Palma", "Toulouse", at(4, "10:00"), at(4, "11:10")),
    visit("Toulouse", at(4, "11:30"), at(4, "14:00")),
    ride(
      "IN_PASSENGER_VEHICLE",
      "Toulouse",
      "Pau",
      at(4, "14:00"),
      at(4, "16:00"),
    ),
  );
  for (let day = 4; day <= 14; day++) records.push(night("Pau", day));
  return JSON.stringify({ semanticSegments: records });
}
/** Photos and videos of that trip: at a stop, on the road, on another day,
 * without a date, and a file that is broken. */
async function pictures(page) {
  const taken = (time, more = {}) =>
    exifBlock({ taken: `2026:05:0${time}`, offset: "+02:00", ...more });
  return [
    await photo(page, "IMG_0001.jpg", taken("1 13:05:00"), { seed: 1 }),
    await photo(page, "IMG_0002.jpg", taken("1 15:30:00"), { seed: 2 }),
    await photo(page, "IMG_0003.jpg", taken("2 09:32:00"), { seed: 3 }),
    await photo(
      page,
      "IMG_0004.jpg",
      exifBlock({ taken: "2026:04:09 12:00:00", offset: "+02:00" }),
      { seed: 4 },
    ),
    await photo(page, "Scan.jpg", null, { seed: 5 }),
    await clip(page, "MOV_0001.mp4", "2026-05-03T15:10:00Z"),
    {
      name: "Kaputt.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("not a picture"),
    },
  ];
}

try {
  // A busy machine may need long to start the server.
  for (let i = 0; i < 600; i++) {
    if (
      await fetch(`http://localhost:${appPort}/healthz`).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({ args: ["--no-sandbox"] });
  // Its scripts are at the root of the server, not below the sub-path.
  const studio = await browser.newPage();
  await studio.goto(`http://localhost:${appPort}/privacy.html`);
  const files = await pictures(studio);
  await studio.close();

  // The browser's language decides, a stored choice wins, ?lang= is for once.
  const page = await open({ locale: "de-DE" });
  assert.deepEqual(await languageOf(page), {
    lang: "de",
    title: german["Roamframe — Every journey, a story"],
    tab: "Reise",
    button: "Zeitachse importieren",
    stored: null,
  });
  const english = await open({ locale: "fr-FR" });
  assert.equal((await languageOf(english)).lang, "en");
  assert.equal(await english.locator("#languageBtn").textContent(), "Deutsch");
  await english.goto(`${base}?lang=de`);
  await english.waitForFunction(() => document.documentElement.lang === "de");
  assert.equal((await languageOf(english)).stored, null);
  await english.locator("#languageBtn").click();
  await english.waitForFunction(() => document.documentElement.lang === "en");
  assert.equal(new URL(english.url()).search, "");
  await english.locator("#languageBtn").click();
  await english.waitForFunction(() => document.documentElement.lang === "de");
  await english.reload();
  await english.waitForFunction(
    () => document.querySelector("#importBtn").onclick,
  );
  assert.deepEqual(
    [(await languageOf(english)).lang, (await languageOf(english)).stored],
    ["de", "de"],
  );
  await english.context().close();
  check("Browser language, stored choice and ?lang= override");

  // Nothing English is ever painted while the dictionary is on its way, and
  // the page still works when it never arrives.
  for (const outcome of ["late", "missing"]) {
    const context = await browser.newContext({ locale: "de-DE" }),
      slow = await context.newPage();
    await slow.route("**/locales/de.js", async (route) => {
      if (outcome === "missing") return route.abort();
      await new Promise((resolve) => setTimeout(resolve, 700));
      await route.continue();
    });
    await slow.addInitScript(() => {
      sessionStorage.setItem("roamframe-welcome", "seen");
      window.painted = new Set();
      const look = () => {
        const button = document.querySelector("#importBtn");
        if (button?.checkVisibility({ checkVisibilityCSS: true }))
          window.painted.add(button.textContent.trim());
        requestAnimationFrame(look);
      };
      look();
    });
    await slow.goto(base);
    await slow.waitForFunction(
      () => window.painted.size && document.querySelector("#importBtn").onclick,
    );
    assert.deepEqual(await slow.evaluate(() => [...window.painted]), [
      outcome === "late" ? "Zeitachse importieren" : "Import Timeline",
    ]);
    await context.close();
  }
  check("No flash of English, and a working page without the dictionary");

  // Switching keeps the journey and every text, there and back.
  const journey = () =>
      page.evaluate(() => sessionStorage.getItem("roamframe-tab-journey-v1")),
    everything = () =>
      page.evaluate(async () => {
        const { pageTexts } = await import("./i18n.js");
        // MapLibre labels its own hidden canvas, whenever it makes one, and
        // the closed photo dialog describes its picture when it opens.
        return [...pageTexts(document)]
          .filter(({ node }) => !node.closest?.("[inert], .media-stage canvas"))
          .map((piece) => piece.text);
      }),
    turn = async (lang) => {
      await page.locator("#languageBtn").click();
      await page.waitForFunction(
        (l) => document.documentElement.lang === l,
        lang,
      );
    };
  await demo(page);
  assert.equal(
    JSON.parse(await journey()).settings.countryLanguage,
    "de",
    "a new journey names countries in the language of the interface",
  );
  // Panels and a dialog that scripts have built, in the language of then.
  await page.locator("#tab-media").click();
  await page.locator("#mediaFiles").setInputFiles(files);
  await page
    .locator(".media-result > div")
    .waitFor({ state: "visible", timeout: 120000 });
  await page.locator(".media-edit").first().click();
  await page.locator("#mediaDialog[open]").waitFor();
  await page.locator("#mediaDialog [data-shut]").click();
  for (const tab of ["film", "car", "trip"])
    await page.locator(`#tab-${tab}`).click();
  await page.waitForTimeout(1000);
  const kept = await journey(),
    before = await everything();
  await turn("en");
  assert.equal(
    await page.evaluate(() => document.activeElement.id),
    "languageBtn",
  );
  assert.equal(await page.locator("#dayCount").textContent(), "3 days");
  assert.equal(
    await page
      .locator("#tab-trip")
      .textContent()
      .then((s) => s.trim()),
    "Journey",
  );
  const inEnglish = await everything();
  assert.deepEqual(
    inEnglish.filter((text) => !before.includes(text) && spoken.has(text)),
    [],
    "nothing stays German",
  );
  const briefs = () =>
    page
      .locator(".setting-brief")
      .evaluateAll((all) => all.map((brief) => brief.textContent));
  assert.ok((await briefs()).includes("Automatic"));
  await turn("de");
  assert.deepEqual(changes(before, await everything()), []);
  await turn("en");
  assert.deepEqual(changes(inEnglish, await everything()), []);
  const german2 = new Set(before.filter((text) => !inEnglish.includes(text)));
  assert.ok(
    german2.size > 250,
    `${german2.size} texts change with the language`,
  );
  await turn("de");
  assert.equal(await journey(), kept);
  assert.equal(
    await page.locator("#journeyTitle").inputValue(),
    "DEMO · Der Weg durch die Alpen",
  );
  check("Switching there and back restores every text and keeps the journey", {
    texts: before.length,
  });
  await page.context().close();

  // The film has a language of its own: the interface changes none of it.
  const example = JSON.parse(
    await readFile("public/examples/bordeaux-valencia.json", "utf8"),
  ).project;
  Object.assign(example.settings, {
    showOpening: true,
    dayCards: "day",
    showStats: true,
    showCountries: true,
  });
  const written = async (locale, countryLanguage) => {
    const film = await open(
      { locale },
      {
        journey: {
          ...example,
          settings: { ...example.settings, countryLanguage },
        },
      },
    );
    assert.equal(
      await film.evaluate(() => document.documentElement.lang),
      locale.slice(0, 2),
    );
    await film.waitForSelector('#preview[data-map-state="ready"]', {
      timeout: 120000,
    });
    await film.evaluate(() => {
      window.written = new Set();
      for (const { prototype } of [
        CanvasRenderingContext2D,
        OffscreenCanvasRenderingContext2D,
      ])
        for (const name of ["fillText", "strokeText"]) {
          const draw = prototype[name];
          prototype[name] = function (text, ...rest) {
            window.written.add(text);
            return draw.call(this, text, ...rest);
          };
        }
    });
    const length = Number(await film.locator("#seek").getAttribute("max"));
    for (const share of [0.02, 0.1, 0.3, 0.5, 0.7, 0.85, 0.95, 1]) {
      await film
        .locator("#seek")
        .fill(String(Math.round(length * share * 20) / 20));
      await film.waitForTimeout(700);
      await film.waitForSelector('#preview[data-map-state="ready"]', {
        timeout: 120000,
      });
    }
    const words = await film.evaluate(() => [...window.written].sort());
    await film.context().close();
    return words.filter((text) => /\p{L}{2}/u.test(text));
  };
  const films = {};
  for (const film of ["en", "de"]) {
    const [inGerman, inEnglish] = [
      await written("de-DE", film),
      await written("en-GB", film),
    ];
    assert.deepEqual(inGerman, inEnglish, `the film in ${film}`);
    films[film] = inGerman;
  }
  assert.ok(films.en.length > 10, films.en.join());
  assert.notDeepEqual(films.en, films.de);
  check("The film keeps its own language", {
    en: films.en.slice(0, 8),
    de: films.de.slice(0, 8),
  });

  // Every tab and dialog, on a phone and on a desktop.
  let texts = 0;
  const findings = [];
  for (const [device, viewport] of [
    ["phone", { width: 375, height: 812 }],
    ["desktop", { width: 1440, height: 1000 }],
  ]) {
    const p = await open(
      {
        locale: "de-AT",
        viewport,
        deviceScaleFactor: device === "phone" ? 2 : 1,
      },
      { welcome: true },
    );
    let step = 0;
    const look = async (name, { full = false, axe = false } = {}) => {
      await p.waitForTimeout(250);
      // The sticky header belongs at the top of a picture of the whole page.
      if (full) await p.evaluate(() => scrollTo(0, 0));
      await p.screenshot({
        path: path.join(
          SHOTS,
          `${device}-${String(++step).padStart(2, "0")}-${name}.png`,
        ),
        fullPage: full,
      });
      await noEnglish(p, `${device} ${name}`).then(
        (n) => (texts += n),
        (error) => findings.push(error.message),
      );
      await fits(p, `${device} ${name}`).catch((error) =>
        findings.push(error.message),
      );
      if (axe) {
        const { violations } = await new AxeBuilder({ page: p }).analyze();
        for (const { id, nodes } of violations)
          findings.push(
            `${device} ${name}: ${id} ${nodes.map((n) => n.target.join()).join(" ")}`,
          );
      }
    };
    const close = () => p.locator("dialog[open] [data-close]").first().click();
    await p.locator("#welcomeDialog").waitFor({ state: "visible" });
    await look("welcome", { axe: true });
    await close();
    await look("start", { full: true, axe: true });
    await p.locator("#importBtn").click();
    await look("import", { axe: true });
    await close();
    await p.locator("#examplesBtn").click();
    await look("example", { axe: true });
    await close();
    await p.locator("#installBtn").click();
    await look("toast");
    await demo(p);
    await look("journey", { full: true, axe: true });
    await p.locator("#startDate").click();
    await look("dates", { axe: true });
    await p
      .locator("#filmCalendar .calendar-day:not(:disabled)")
      .first()
      .click();
    await look("dates-day");
    await close();
    await p.locator("[data-stop-edit]").first().click();
    await p.locator("#stopTimingMode").selectOption("own");
    await look("stop", { axe: true });
    await close();
    await p.locator("#clearSessionBtn").click();
    await look("clear");
    await p.locator("#confirmNo").click();
    for (const tab of ["film", "media", "car"]) {
      await p.locator(`#tab-${tab}`).click();
      if (tab === "film") {
        await p.locator('[data-setting="stopTiming"]').selectOption("custom");
        await p.waitForSelector('#preview[data-map-state="ready"]', {
          timeout: 60000,
        });
      }
      // The desktop panel scrolls inside: let it show everything once.
      await p.addStyleTag({
        content:
          ".settings-panel{max-height:none!important;position:static!important}",
      });
      await look(tab, { full: true, axe: true });
    }
    await p.locator("#tab-film").click();
    await p.locator('[data-setting="showCredits"]').click();
    await look("credits");
    await p.locator("#confirmNo").click();
    await p.locator("#resetPreferences").click();
    await look("reset");
    await p.locator("#confirmNo").click();
    // One of the trips found in a longer history.
    await p.locator("#tab-trip").click();
    await p.locator("#importBtn").click();
    await p.locator("#timelineFiles").setInputFiles({
      name: "location-history.json",
      mimeType: "application/json",
      buffer: Buffer.from(timeline()),
    });
    await p.locator("#importDates").waitFor({ state: "visible" });
    await p.locator("#importTrips:not(.naming) .trip-card").first().waitFor();
    await look("import-trips", { full: true, axe: true });
    await p.locator("#importTrips .trip-card").first().click();
    await p.locator("#mergeImport").uncheck();
    await p.locator("#importContinue").click();
    await p.waitForFunction(
      () =>
        document.querySelector("#confirmDialog").open ||
        !document.querySelector("#importDialog").open,
    );
    if (await p.locator("#confirmDialog").isVisible()) {
      await look("replace");
      await p.locator("#confirmYes").click();
    }
    await p.waitForFunction(
      () => !document.querySelector("#importDialog").open,
    );
    await look("imported");
    assert.equal(
      await p.locator("#journeyTitle").inputValue(),
      "Meine neue Reise",
    );
    assert.match(
      await p.locator("#fillGapsBtn").textContent(),
      /^\s*\d+ Lücken? über Straßen schließen\s*$/,
    );
    await p.locator("#fillGapsBtn").click();
    await look("gaps");
    await p.locator("#confirmNo").click();
    // How the days were travelled, with everything that can be changed.
    const days = p.locator("#dayNav button");
    for (let i = 0; i < (await days.count()); i++) {
      await days.nth(i).click();
      const legs = p.locator(".leg-more:not([open]) > summary");
      while (await legs.count()) await legs.first().click();
      await look(`legs-${i + 1}`, { full: true, axe: i === 1 });
    }
    await p.locator("#tab-car").click();
    const modes = p.locator(".travel-more > summary");
    if (await modes.isVisible()) await modes.click();
    await look("vehicles", { full: true, axe: true });
    for (const vehicle of await p
      .locator("[data-setting=vehicle] option")
      .evaluateAll((options) => options.map(({ value }) => value))) {
      await p.locator("[data-setting=vehicle]").selectOption(vehicle);
      await noEnglish(p, `${device} ${vehicle}`).catch((error) =>
        findings.push(error.message),
      );
    }

    // Photos and videos: added, placed, edited and removed.
    await p.locator("#tab-media").click();
    await look("media-empty", { full: true });
    await p.locator("#mediaFiles").setInputFiles(files);
    await p
      .locator(".media-result > div")
      .waitFor({ state: "visible", timeout: 120000 });
    await look("media-added", { full: true, axe: true });
    await p.locator('[data-view="settings"]').click();
    await look("media-settings", { full: true, axe: true });
    await p.locator('[data-view="items"]').click();
    for (const [name, picture] of [
      ["photo", "IMG_0001"],
      ["photo-road", "IMG_0003"],
      ["photo-outside", "IMG_0004"],
      ["photo-undated", "Scan"],
      ["video", "MOV_0001"],
    ]) {
      await p
        .locator(".media-tile", {
          has: p.locator(`.media-toggle[aria-label*="${picture}"]`),
        })
        .locator(".media-edit")
        .click();
      await p.locator("#mediaDialog[open]").waitFor();
      if (name === "photo-undated")
        await p
          .locator("#mediaDialog [name=place]")
          .selectOption({ label: "Zu einem Zeitpunkt der Reise" });
      await p.waitForTimeout(500);
      await look(name, { axe: name === "photo" || name === "video" });
      await p.locator("#mediaDialog [name=caption]").scrollIntoViewIfNeeded();
      await look(`${name}-end`);
      await p.locator("#mediaDialog [data-shut]").click();
    }

    // The film: every way to save it, making it, and pictures of it.
    await p.locator("#tab-film").click();
    for (const [setting, value] of [
      ["duration", "8"],
      ["resolution", "720"],
      ["fps", "24"],
    ])
      await p.locator(`[data-setting="${setting}"]`).selectOption(value);
    await p.locator("[data-setting=showOpening]").check();
    await look("film-all", { full: true });
    await p.locator("#exportOptions summary").click();
    await p.locator("#pictureTools summary").click();
    await p.waitForFunction(
      () => !/geprüft/.test(document.querySelector("#codecNote").textContent),
    );
    for (const clips of ["parts", "days", "single"]) {
      await p.locator('[data-setting="clips"]').selectOption(clips);
      await p.locator("#exportOptions").scrollIntoViewIfNeeded();
      await look(`export-${clips}`, { axe: clips === "parts" });
    }
    if (device === "phone")
      await p.locator('[data-setting="clips"]').selectOption("days");
    await p.locator("#exportBtn").click();
    await p.waitForFunction(
      () =>
        /%/.test(document.querySelector("#progressLabel").textContent) ||
        document.querySelector("#exportProgress").hidden,
      null,
      { timeout: 300000 },
    );
    await look("export-running");
    await p.waitForFunction(
      () => document.querySelector("#exportProgress").hidden,
      null,
      { timeout: 900000 },
    );
    assert.ok(
      await p.locator("#exportResult").isVisible(),
      await p.locator("#toast").textContent(),
    );
    await p.locator("#exportResult").scrollIntoViewIfNeeded();
    await look("export-result", { full: true, axe: true });
    assert.match(
      await p.evaluate(() =>
        [...document.querySelectorAll("#exportResult [download]")]
          .map((a) => a.download)
          .join(),
      ),
      device === "phone"
        ? /^meine-neue-reise-tag-1\.mp4,.*-tag-2\.mp4/
        : /^meine-neue-reise\.mp4/,
    );
    // What is made already speaks the other language, too, and back again.
    for (const [lang, said] of [
      ["en", /^(Your film is|4 clips are) ready$/],
      ["de", /^(Dein Film ist|4 Clips sind) fertig$/],
    ]) {
      await p.locator("#languageBtn").click();
      await p.waitForFunction((l) => document.documentElement.lang === l, lang);
      assert.match(await p.locator("#exportResultTitle").textContent(), said);
      if (device === "phone")
        assert.match(
          await p.locator("#resultList strong").first().textContent(),
          lang === "de" ? /^Tag 1 von 4 · 1\. Mai$/ : /^Day 1 of 4 · /,
        );
    }
    await p.locator("#saveRoute").click();
    await p.locator("#pictureResult").waitFor({ timeout: 120000 });
    await p.locator("#pictureResult").scrollIntoViewIfNeeded();
    await look("picture");
    assert.equal(
      await p.locator("#downloadPicture").getAttribute("download"),
      "meine-neue-reise-route.jpg",
    );
    // A change after the export.
    await p.locator("[data-setting=showOpening]").uncheck();
    await look("export-stale", { full: true });
    await p.locator("#tab-media").click();
    await p.locator("[data-remove-all]").click();
    await look("media-remove");
    await p.locator("#confirmNo").click();
    await p.locator("#tab-trip").click();
    // An error of the importer, translated where it is shown.
    await p.locator("#importBtn").click();
    await p.locator("#backupFile").setInputFiles({
      name: "alt.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        '{"format":"roamframe-journey","version":1,"project":{"schemaVersion":1}}',
      ),
    });
    await p.waitForFunction(() =>
      document.querySelector("#toast").textContent.startsWith("Ungültige"),
    );
    assert.equal(
      await p.locator("#toast").textContent(),
      "Ungültige Sicherung: fehlende Pflichtfelder bei: Reise.",
    );
    await p.context().close();
  }
  assert.deepEqual(findings, []);
  check("Every tab and dialog is German, fits and is accessible", { texts });

  // Guide and privacy page: the right version, with a way to the other.
  const reader = await open({
    locale: "de-DE",
    viewport: { width: 375, height: 812 },
  });
  assert.deepEqual(
    await reader.evaluate(() => [
      ...new Set(
        [
          ...document.querySelectorAll('a[href*="guide"], a[href*="privacy"]'),
        ].map((a) => a.getAttribute("href")),
      ),
    ]),
    ["guide.de.html", "privacy.de.html"],
  );
  for (const name of ["guide", "privacy"]) {
    await reader.goto(`${base}${name}.de.html`);
    assert.equal(
      await reader.evaluate(() => document.documentElement.lang),
      "de",
    );
    await reader.screenshot({
      path: path.join(SHOTS, `phone-${name}.png`),
      fullPage: true,
    });
    await fits(reader, name);
    const { violations } = await new AxeBuilder({ page: reader }).analyze();
    assert.deepEqual(
      violations.map((v) => [v.id, v.nodes[0].target]),
      [],
    );
    await reader.locator("a.language-link").click();
    await reader.waitForURL(`${base}${name}.html`);
    await fits(reader, `${name} in English`);
    assert.equal(
      await reader.evaluate(() =>
        localStorage.getItem("roamframe-language-v1"),
      ),
      "en",
    );
    await reader.locator("a.language-link").click();
    await reader.waitForURL(`${base}${name}.de.html`);
  }
  await reader.locator("footer a").first().click();
  await reader.waitForFunction(
    () => document.querySelector("#importBtn")?.onclick,
  );
  assert.equal((await languageOf(reader)).lang, "de");
  check("Guide and privacy page in both languages");

  // Offline, the service worker answers with the dictionary as well.
  await reader.evaluate(() => navigator.serviceWorker.ready);
  await reader.waitForFunction(async () =>
    (await Promise.all((await caches.keys()).map((k) => caches.open(k))))[0]
      ?.keys()
      .then((all) => all.some((r) => r.url.endsWith("locales/de.js"))),
  );
  await reader.reload();
  await reader.context().setOffline(true);
  await reader.reload();
  await reader.waitForFunction(
    () => document.querySelector("#importBtn")?.onclick,
  );
  assert.equal((await languageOf(reader)).button, "Zeitachse importieren");
  await reader.goto(`${base}guide.de.html`);
  assert.match(await reader.title(), /Anleitung/);
  await reader.context().close();
  check("German stays available offline");

  assert.deepEqual(outside, [], "every request stays below the sub-path");
  assert.deepEqual(errors, []);
  check("Only relative links, no page or policy errors");
} finally {
  await browser?.close();
  proxy.close();
  app.kill();
}
process.exit(0);
