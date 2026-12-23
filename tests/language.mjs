/** The German interface in a real browser, served below a sub-path like on
 * GitHub Pages: language choice, switching, completeness, layout and access.
 * Screenshots of every tab and dialog are written to artifacts/language/. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import german from "../public/locales/de.js";
import { collect } from "../scripts/check-translations.mjs";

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
/** Parts that other changes are about to rewrite: their texts follow then. */
const PENDING =
  "#vehicleDescription, #codecNote, #rangeSummary, #importFound, #importContinue, #importNotes, #importDialog:has(#importDates:not([hidden])) #importTitle";
/** Every text and label a person can see or hear now. */
const shownTexts = (page) =>
  page.evaluate((pending) => {
    const texts = [],
      visible = (element) =>
        element.checkVisibility({
          checkVisibilityCSS: true,
          checkOpacity: true,
        }) &&
        !element.closest(
          `[lang]:not(html), [translate=no], [inert], ${pending}`,
        ),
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
  }, PENDING);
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
async function open(options = {}, { welcome = false, url = "" } = {}) {
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      ...options,
    }),
    page = await context.newPage();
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

/** A trip with a recording gap, invented, for the texts about gaps. */
const at = (time, lat, lng) => ({
  time: `2026-05-0${time}:00.000+02:00`,
  lat,
  lng,
});
function timeline() {
  const visit = (start, end, lat, lng, name) => ({
      startTime: start,
      endTime: end,
      visit: {
        probability: 0.9,
        topCandidate: {
          semanticType: name,
          placeLocation: { latLng: `${lat}°, ${lng}°` },
        },
      },
    }),
    drive = (points) => ({
      startTime: points[0].time,
      endTime: points.at(-1).time,
      timelinePath: points.map(({ time, lat, lng }) => ({
        point: `${lat}°, ${lng}°`,
        time,
      })),
    });
  return JSON.stringify({
    semanticSegments: [
      visit(
        "2026-05-01T08:00:00.000+02:00",
        "2026-05-01T09:00:00.000+02:00",
        43.3,
        -0.37,
        "Pau",
      ),
      drive([
        at("1T09:05", 43.3, -0.37),
        at("1T09:20", 43.25, -0.2),
        at("1T11:30", 43.1, 0.7),
        at("1T11:50", 43.05, 0.72),
      ]),
      visit(
        "2026-05-01T12:00:00.000+02:00",
        "2026-05-02T09:00:00.000+02:00",
        42.79,
        0.59,
        "Luchon",
      ),
      drive([
        at("2T09:05", 42.79, 0.59),
        at("2T09:30", 42.9, 0.65),
        at("2T10:00", 43.1, 0.72),
      ]),
    ],
  });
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
        // MapLibre labels its own hidden canvas, whenever it makes one.
        return [...pageTexts(document)]
          .filter(({ node }) => !node.closest?.("[inert]"))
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
  for (const tab of ["film", "car", "trip"])
    await page.locator(`#tab-${tab}`).click();
  await page.waitForTimeout(400);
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
    // A trip with a recording gap, chosen from the calendar of the import.
    await p.locator("#tab-trip").click();
    await p.locator("#importBtn").click();
    await p.locator("#timelineFiles").setInputFiles({
      name: "location-history.json",
      mimeType: "application/json",
      buffer: Buffer.from(timeline()),
    });
    await p.locator("#importDates").waitFor({ state: "visible" });
    await look("import-dates");
    await p.locator("#mergeImport").uncheck();
    await p.locator("#importContinue").click();
    await p.waitForFunction(
      () =>
        document.querySelector("#confirmDialog").open ||
        !document.querySelector("#importDialog").open,
    );
    if (await p.locator("#confirmDialog").isVisible())
      await p.locator("#confirmYes").click();
    await p.waitForFunction(
      () => !document.querySelector("#importDialog").open,
    );
    assert.match(
      await p.locator("#fillGapsBtn").textContent(),
      /^\s*\d+ Lücken? über Straßen schließen\s*$/,
    );
    await p.locator("#fillGapsBtn").click();
    await look("gaps");
    await p.locator("#confirmNo").click();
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
