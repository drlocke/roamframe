/** Browser check of choosing recorded dates, during the import and in the editor. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import { createApp } from "../server.js";
import { shiftDate } from "../public/day-calendar.js";

const server = (await createApp({ production: false })).listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://localhost:${server.address().port}`;
const check = (name) => console.log("PASS", name);

/** Invented days on the French Atlantic coast; `size` sets how busy one is. */
const record = (date, size = 1) =>
  Array.from({ length: size }, (_, i) => {
    const hour = (h) => `${date}T${String(h).padStart(2, "0")}:00:00+02:00`,
      from = `geo:${(45.2 + i * 0.2).toFixed(3)},-1.1`,
      to = `geo:${(45.4 + i * 0.2).toFixed(3)},-1.1`;
    return [
      {
        startTime: hour(6 + i * 2),
        endTime: hour(7 + i * 2),
        visit: { topCandidate: { placeLocation: from } },
      },
      {
        startTime: hour(7 + i * 2),
        endTime: hour(8 + i * 2),
        activity: {
          start: from,
          end: to,
          topCandidate: { type: "in passenger vehicle" },
        },
      },
    ];
  }).flat();
const file = (records, name = "timeline.json") => ({
  name,
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(records)),
});
const pad = (n) => String(n).padStart(2, "0");
// March complete, nothing in April, May only on some days: 31 + 5 days.
const mayDays = [4, 5, 8, 9, 20];
const history = [
  ...Array.from({ length: 31 }, (_, i) => record(`2026-03-${pad(i + 1)}`)),
  ...mayDays.map((d) => record(`2026-05-${pad(d)}`, d === 8 ? 7 : 1)),
].flat();
const shortTrip = [4, 5, 8].flatMap((d) => record(`2026-05-${pad(d)}`, 2));

/** An invented life in Nantes with some journeys: `[town, nights]`. */
const TOWNS = {
  Nantes: [47.218, -1.554],
  Jaca: [42.569, -0.55],
  Zaragoza: [41.656, -0.877],
  Valencia: [39.47, -0.376],
  Inverness: [57.479, -4.224],
  Portree: [57.412, -6.196],
  Annecy: [45.9, 6.13],
  Brest: [48.39, -4.486],
};
function life(start, stays) {
  const geo = (town) => `geo:${TOWNS[town].join(",")}`,
    time = (date, hour) => `${date}T${pad(hour)}:00:00+02:00`,
    visit = (town, startTime, endTime) => ({
      startTime,
      endTime,
      visit: { topCandidate: { placeLocation: geo(town) } },
    }),
    drive = (from, to, startTime, endTime) => ({
      startTime,
      endTime,
      activity: {
        start: geo(from),
        end: geo(to),
        topCandidate: { type: "in passenger vehicle" },
      },
    });
  const nights = stays.flatMap(([town, count]) => Array(count).fill(town));
  return nights.flatMap((town, i) => {
    const date = shiftDate(start, i),
      before = nights[i - 1] ?? town;
    return [
      ...(before === town
        ? []
        : [drive(before, town, time(date, 9), time(date, 17))]),
      visit(town, time(date, 18), time(shiftDate(date, 1), 8)),
    ];
  });
}
const travelled = life("2025-09-01", [
  ["Nantes", 50],
  ["Annecy", 3],
  ["Nantes", 60],
  ["Brest", 1],
  ["Nantes", 70],
  ["Inverness", 1],
  ["Portree", 3],
  ["Nantes", 50],
  ["Jaca", 2],
  ["Zaragoza", 4],
  ["Valencia", 2],
  ["Nantes", 5],
]);
/** An invented hike near Jaca: a sample every ten seconds, in UTC. */
const hike = (date, { hours = 2, times = true } = {}) =>
  Array.from({ length: hours * 360 }, (_, i) => {
    const time = new Date(Date.parse(`${date}T07:00:00Z`) + i * 10000);
    return `<trkpt lat="${(42.7 + i * 0.0001).toFixed(6)}" lon="${(-0.52 + 0.004 * Math.sin(i / 60)).toFixed(6)}">${times ? `<time>${time.toISOString()}</time>` : ""}</trkpt>`;
  }).join("\n");
const gpxFile = (name, body, encoding = "utf8") => ({
  name,
  // What a phone reports for an extension it does not know.
  mimeType: "application/octet-stream",
  buffer: Buffer.from(
    `${encoding === "utf16le" ? "\uFEFF" : ""}<?xml version="1.0"?><gpx version="1.1" creator="test">${body}</gpx>`,
    encoding,
  ),
});
const hikeFile = (date, name = "hike.gpx", encoding) =>
  gpxFile(
    name,
    `<wpt lat="42.725" lon="-0.5234"><name>Refugio</name></wpt><trk><name>Up the valley</name><type>hiking</type><trkseg>${hike(date)}</trkseg></trk>`,
    encoding,
  );

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errors = [];
async function open(options = {}, welcomeSeen = true) {
  const context = await browser.newContext(options),
    page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  if (welcomeSeen)
    await page.addInitScript(() =>
      sessionStorage.setItem("roamframe-welcome", "seen"),
    );
  await page.goto(base);
  await page.waitForSelector("#importBtn");
  return page;
}
async function choose(page, ...files) {
  if (!(await page.locator("#importDialog").isVisible()))
    await page.locator("#importBtn").click();
  await page.locator("#timelineFiles").setInputFiles(files);
  await page.locator("#importDates").waitFor({ state: "visible" });
}
const dayButton = (page, date) =>
  page.locator(`dialog[open] [data-date="${date}"]`);
const proceed = (page) => page.locator("#importContinue");
const closed = (page) =>
  page.waitForFunction(() => !document.querySelector("#importDialog").open);
const savedDates = async (page) => {
  await page.waitForFunction(() =>
    sessionStorage.getItem("roamframe-tab-journey-v1"),
  );
  // Session saving is debounced; wait for the newest edit. A timer in the page
  // runs after that of the saving, however busy the computer is.
  await page.evaluate(() => new Promise((done) => setTimeout(done, 400)));
  return page.evaluate(() => {
    const p = JSON.parse(sessionStorage.getItem("roamframe-tab-journey-v1"));
    return {
      dates: p.days.map((d) => d.date),
      from: p.startDate,
      to: p.endDate,
    };
  });
};

async function longHistory() {
  const page = await open({ viewport: { width: 1280, height: 900 } });
  await choose(page, file(history));
  // Nothing is evaluated before the dates are chosen.
  assert.ok(await page.locator("#playBtn").isDisabled());
  assert.ok(await proceed(page).isDisabled());
  assert.match(
    await page.locator("#rangeSummary").textContent(),
    /Choose the first and last day/,
  );
  assert.match(
    await page.locator("#importFound").textContent(),
    /36 days.*1 Mar\S* – 20 May 2026/,
  );
  assert.ok(await page.locator("#mergeRow").isHidden());
  assert.deepEqual(
    await page
      .locator("dialog[open] .calendar-day:enabled")
      .evaluateAll((days) => days.map((d) => d.dataset.date)),
    mayDays.map((d) => `2026-05-${pad(d)}`),
  );
  assert.equal(await page.locator("dialog[open] .calendar-day").count(), 31);
  assert.match(
    await dayButton(page, "2026-05-06").getAttribute("aria-label"),
    /^Wednesday,? 6 May 2026, no records$/,
  );
  await dayButton(page, "2026-05-06").click({ force: true });
  assert.ok(await proceed(page).isDisabled());
  check("Only recorded days can be chosen, and nothing is evaluated before");

  const level = (date) =>
    dayButton(page, date).evaluate((d) =>
      Number(d.style.getPropertyValue("--level")),
    );
  assert.ok((await level("2026-05-08")) > (await level("2026-05-09")) + 0.2);
  await dayButton(page, "2026-05-08").hover();
  assert.match(
    await page.locator("dialog[open] [data-calendar-detail]").textContent(),
    /8 May 2026: about \d+ km · 7 visits · driving/,
  );
  check("The fill level and details show how busy a day was");

  // Months without records are skipped by the arrows and the list.
  assert.deepEqual(
    await page
      .locator("dialog[open] [data-calendar-month] option")
      .allTextContents(),
    ["Mar 2026 · 31 days", "May 2026 · 5 days"],
  );
  assert.ok(
    await page.locator("dialog[open] [data-calendar-next]").isDisabled(),
  );
  await page.locator("dialog[open] [data-calendar-prev]").click();
  await dayButton(page, "2026-03-30").click();
  assert.equal(await proceed(page).textContent(), "Continue with 1 day");
  await page.locator("dialog[open] [data-calendar-next]").click();
  await dayButton(page, "2026-05-05").click();
  assert.equal(await proceed(page).textContent(), "Continue with 4 days");
  assert.match(
    await page.locator("#rangeSummary").textContent(),
    /4 days · .*33 days without records skipped/,
  );
  // Move only the first day, then only the last one.
  await page.locator('dialog[open] [data-range-end="start"]').click();
  await dayButton(page, "2026-03-31").click();
  await page.locator('dialog[open] [data-range-end="end"]').click();
  assert.equal(
    await page.locator("dialog[open] [data-calendar-month]").inputValue(),
    "2026-05",
  );
  await dayButton(page, "2026-05-04").click();
  assert.equal(await proceed(page).textContent(), "Continue with 2 days");
  await page.locator("dialog[open] [data-range-month]").click();
  assert.equal(await proceed(page).textContent(), "Continue with 5 days");
  await page.locator("dialog[open] [data-range-all]").click();
  assert.equal(await proceed(page).textContent(), "Continue with 36 days");
  check("Ranges span months, and either end can be changed on its own");

  await dayButton(page, "2026-05-05").focus();
  await page.keyboard.press("ArrowRight");
  const focused = () =>
    page.evaluate(() => document.activeElement.dataset.date);
  assert.equal(await focused(), "2026-05-08");
  await page.keyboard.press("PageUp");
  assert.equal(await focused(), "2026-03-31");
  await page.keyboard.press("ArrowUp");
  assert.equal(await focused(), "2026-03-24");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  assert.equal(await proceed(page).textContent(), "Continue with 2 days");
  assert.equal(
    await page.locator('dialog[open] .calendar-day[tabindex="0"]').count(),
    1,
  );
  const a11y = await new AxeBuilder({ page })
    .include("#importDialog")
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    a11y.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    [],
  );
  check("Keyboard selection and automated WCAG A/AA calendar checks");

  await proceed(page).click();
  await closed(page);
  assert.deepEqual(await savedDates(page), {
    dates: ["2026-03-24", "2026-03-25"],
    from: "2026-03-24",
    to: "2026-03-25",
  });
  assert.equal(await page.locator(".day-chip").count(), 2);
  assert.match(
    await page.locator("#toast").textContent(),
    /2 days are ready to edit/,
  );
  check("Continue closes the dialog and keeps only the chosen days");

  // A second import joins the current journey, or replaces it on request.
  await choose(page, file(history));
  assert.ok(await page.locator("#mergeRow").isVisible());
  await dayButton(page, "2026-05-04").click();
  await proceed(page).click();
  await closed(page);
  assert.deepEqual(await savedDates(page), {
    dates: ["2026-03-24", "2026-03-25", "2026-05-04"],
    from: "2026-03-24",
    to: "2026-05-04",
  });
  await page.locator("#undoBtn").click();
  assert.equal(await page.locator(".day-chip").count(), 2);
  await choose(page, file(history));
  await dayButton(page, "2026-05-20").click();
  await page.locator("#mergeImport").uncheck();
  await proceed(page).click();
  await page.locator("#confirmNo").click();
  assert.ok(await page.locator("#importDates").isVisible());
  await page.waitForFunction(
    () => !document.querySelector("#importContinue").disabled,
  );
  assert.equal(await proceed(page).textContent(), "Continue with 1 day");
  await proceed(page).click();
  await page.locator("#confirmYes").click();
  await closed(page);
  assert.deepEqual((await savedDates(page)).dates, ["2026-05-20"]);
  check("Merging, undo and confirmed replacement use the chosen days");
  await page.context().close();
}

async function leaving() {
  const page = await open();
  await choose(page, file(shortTrip));
  // A short trip is selected as a whole.
  assert.equal(await proceed(page).textContent(), "Continue with 3 days");
  await page.locator("#importBack").click();
  assert.ok(await page.locator("#importPick").isVisible());
  await choose(page, file(shortTrip));
  await page.locator("#importDialog [data-close]").click();
  await closed(page);
  assert.ok(await page.locator("#playBtn").isDisabled());
  // Closing forgets the file, including its dates in the page.
  await page.waitForFunction(
    () => !document.querySelector("[data-date], [data-calendar-month] option"),
  );
  await page.locator("#importBtn").click();
  assert.ok(await page.locator("#importPick").isVisible());
  await choose(page, file(shortTrip));
  await page.keyboard.press("Escape");
  await closed(page);
  check("The dialog can be left by Back, the close button and Escape");

  await page.locator("#importBtn").click();
  await page
    .locator("#timelineFiles")
    .setInputFiles(file({ semanticSegments: [] }, "empty.json"));
  await page.waitForFunction(() =>
    document.querySelector("#importFeedback").classList.contains("warning"),
  );
  assert.ok(await page.locator("#importPick").isVisible());
  assert.ok(await page.locator("#timelineFiles").isEnabled());
  await choose(
    page,
    file(record("2026-05-04"), "a.json"),
    file(record("2026-06-02"), "b.json"),
  );
  assert.match(
    await page.locator("#importFound").textContent(),
    /Your 2 files have records on 2 days/,
  );
  assert.equal(await page.locator("#importFeedback").textContent(), "");
  check("An unusable file explains itself and another one can be chosen");
  await page.context().close();
}

async function filmDates() {
  const page = await open({ viewport: { width: 1280, height: 900 } });
  assert.ok(await page.locator("#startDate").isDisabled());
  await choose(page, file(history));
  await dayButton(page, "2026-05-04").click();
  await dayButton(page, "2026-05-20").click();
  await proceed(page).click();
  await closed(page);
  const film = async () => [
    await page.locator("#startDate strong").textContent(),
    await page.locator("#endDate strong").textContent(),
    await page.locator("#dayCount").textContent(),
  ];
  assert.deepEqual(await film(), ["4 May 2026", "20 May 2026", "5 days"]);

  // The last day alone, from its own button.
  await page.locator("#endDate").click();
  assert.equal(
    await page
      .locator('#filmCalendar [data-range-end="end"]')
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.ok(await dayButton(page, "2026-05-06").isDisabled());
  await dayButton(page, "2026-05-08").click();
  assert.match(
    await page.locator("#filmRange").textContent(),
    /3 days · .*2 days without records skipped$/,
  );
  // Nothing changes before the choice is confirmed.
  assert.deepEqual(await film(), ["4 May 2026", "20 May 2026", "5 days"]);
  await page.locator("#datesDialog .soft").click();
  assert.deepEqual(await film(), ["4 May 2026", "20 May 2026", "5 days"]);
  assert.ok(await page.locator("#undoBtn").isDisabled());

  await page.locator("#endDate").click();
  await dayButton(page, "2026-05-08").click();
  const a11y = await new AxeBuilder({ page })
    .include("#datesDialog")
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    a11y.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    [],
  );
  await page.locator("#applyDates").click();
  assert.deepEqual(await film(), ["4 May 2026", "8 May 2026", "3 days"]);
  // Days outside the range stay in the journey and can be chosen again.
  assert.equal(await page.locator(".day-chip").count(), 5);
  await page.locator("#undoBtn").click();
  assert.deepEqual(await film(), ["4 May 2026", "20 May 2026", "5 days"]);

  // An unchanged range adds no undo step; excluded days are pointed out.
  await page.locator("#startDate").click();
  await page.locator("#applyDates").click();
  assert.ok(await page.locator("#undoBtn").isDisabled());
  await page.locator('[data-day="1"]').click();
  await page.locator("#includeDay").uncheck();
  await page.locator("#startDate").click();
  assert.match(
    await page.locator("#filmRange").textContent(),
    /1 day excluded in the editor$/,
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => !document.querySelector("#filmCalendar [data-date]"),
  );
  check("The editor's film dates use the same calendar, with cancel and undo");
  await page.context().close();
}

async function phone(width, height) {
  const page = await open({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
  });
  await choose(page, file(history));
  await dayButton(page, "2026-05-04").tap();
  await dayButton(page, "2026-05-09").tap();
  assert.equal(await proceed(page).textContent(), "Continue with 4 days");
  // Both ways out stay on screen, wherever the dialog is scrolled to.
  for (const end of [false, true]) {
    await page.locator("#importDialog").evaluate((d, end) => {
      d.scrollTop = end ? d.scrollHeight : 0;
    }, end);
    for (const selector of ["#importContinue", "#importDialog [data-close]"])
      assert.ok(
        await page.locator(selector).evaluate((button) => {
          const r = button.getBoundingClientRect(),
            hit = document.elementFromPoint(
              r.left + r.width / 2,
              r.top + r.height / 2,
            );
          return r.top >= 0 && r.bottom <= innerHeight && button.contains(hit);
        }),
        `${selector} is covered or off screen at ${width}×${height}`,
      );
  }
  const layout = await page.evaluate(() => {
    const dialog = document.querySelector("#importDialog"),
      day = document
        .querySelector("dialog[open] .calendar-day")
        .getBoundingClientRect();
    return {
      sideways: dialog.scrollWidth - dialog.clientWidth,
      day: [day.width, day.height],
    };
  });
  assert.ok(layout.sideways <= 0);
  assert.ok(layout.day.every((size) => size >= 34));
  await proceed(page).tap();
  await closed(page);
  assert.equal(await page.locator(".day-chip").count(), 4);
  await page.waitForFunction(() => {
    const top = document
      .querySelector("#journeyTitle")
      .getBoundingClientRect().top;
    return top > 0 && top < innerHeight / 2;
  });
  await page.locator("#startDate").tap();
  await dayButton(page, "2026-05-05").tap();
  assert.ok(
    await page
      .locator("#applyDates")
      .evaluate((b) => b.getBoundingClientRect().bottom <= innerHeight),
  );
  await page.locator("#applyDates").tap();
  assert.equal(await page.locator("#dayCount").textContent(), "3 days");
  check(`Choosing dates and continuing on a ${width}×${height} phone`);
  await page.context().close();
}

const noViolations = async (page, dialog) => {
  const { violations } = await new AxeBuilder({ page })
    .include(dialog)
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  assert.deepEqual(
    violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    [],
  );
};
/** The cards on screen as `[dates, place, size, chosen]`. */
const tripCards = (page, root = "#importTrips") =>
  page.locator(`${root} .trip-card:visible`).evaluateAll((cards) =>
    cards.map((card) => [
      ...[...card.children].map((line) =>
        // Spaces inside a date range differ between browser versions.
        line.textContent.replace(/[\s\u2009]+/g, " "),
      ),
      card.getAttribute("aria-pressed") === "true",
    ]),
  );
const named = (page, root = "#importTrips") =>
  page.locator(`${root}:not(.naming) .trip-card`).first().waitFor();

async function trips() {
  const page = await open({ viewport: { width: 1280, height: 900 } });
  await choose(page, file(travelled));
  await named(page);
  // The latest trip is selected to begin with; nothing is imported yet.
  const cards = await tripCards(page);
  assert.deepEqual(
    cards.map(([dates, place, size, chosen]) => [
      dates.replace(/ ?– ?/, "–"),
      place,
      size.replace(/ · .*/, ""),
      chosen,
    ]),
    [
      ["27 Apr–5 May 2026", "Around Zaragoza", "9 days", true],
      ["4–8 Mar 2026", "Around Portree", "5 days", false],
      ["23–24 Dec 2025", "Around Brest", "2 days", false],
      ["21–24 Oct 2025", "Around Annecy", "4 days", false],
    ],
  );
  assert.ok(cards.every(([, , size]) => /^\d+ days · [\d,]+ km$/.test(size)));
  assert.equal(await proceed(page).textContent(), "Continue with 9 days");
  assert.ok(await page.locator("#playBtn").isDisabled());
  // The town somebody lives in is not mentioned anywhere.
  assert.doesNotMatch(
    await page.locator("#importDialog").textContent(),
    /Nantes|home/i,
  );
  check("Trips are offered with dates, place, days and distance");

  // One in the list: the calendar shows it and marks the range.
  await page.locator("#importTrips .trips-toggle").click();
  assert.equal(
    await page
      .locator("#importTrips .trips-toggle")
      .getAttribute("aria-expanded"),
    "true",
  );
  await noViolations(page, "#importDialog");
  await page.locator("#importTrips .trip-card", { hasText: "Annecy" }).click();
  assert.equal(
    await page
      .locator("#importTrips .trips-toggle")
      .getAttribute("aria-expanded"),
    "false",
  );
  assert.equal(
    await page.locator("dialog[open] [data-calendar-month]").inputValue(),
    "2025-10",
  );
  assert.equal(
    await page.locator("dialog[open] .calendar-day.in-range").count(),
    4,
  );
  assert.equal(await proceed(page).textContent(), "Continue with 4 days");
  await page.waitForTimeout(500);
  assert.ok(
    await page
      .locator("#importTrips .trip-card[aria-pressed=true]")
      .evaluate((card) => {
        const box = card.getBoundingClientRect(),
          dialog = card.closest("dialog").getBoundingClientRect();
        return box.left >= dialog.left && box.right <= dialog.right;
      }),
    "The chosen card is out of view",
  );
  // Another range is no trip any more; the exact one is again.
  await dayButton(page, "2025-10-22").click();
  assert.ok((await tripCards(page)).every(([, , , chosen]) => !chosen));
  // Arrow keys move between the cards, one of which is in the tab order.
  assert.equal(
    await page.locator('#importTrips .trip-card[tabindex="0"]').count(),
    1,
  );
  await page.locator('#importTrips .trip-card[tabindex="0"]').focus();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  assert.match(
    await page.evaluate(() => document.activeElement.textContent),
    /Brest/,
  );
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  assert.equal(await proceed(page).textContent(), "Continue with 5 days");
  await noViolations(page, "#importDialog");
  check("A trip is chosen by mouse or keyboard and shown in the calendar");

  await proceed(page).click();
  await closed(page);
  assert.deepEqual(await savedDates(page), {
    dates: [4, 5, 6, 7, 8].map((d) => `2026-03-${pad(d)}`),
    from: "2026-03-04",
    to: "2026-03-08",
  });
  // One trip needs no list in the editor, two do.
  await page.locator("#startDate").click();
  assert.ok(await page.locator("#filmTrips").isHidden());
  await page.keyboard.press("Escape");
  await choose(page, file(travelled));
  await proceed(page).click();
  await closed(page);
  await page.locator("#startDate").click();
  await named(page, "#filmTrips");
  assert.deepEqual(
    (await tripCards(page, "#filmTrips")).map(([, place]) => place),
    ["Around Zaragoza", "Around Portree"],
  );
  await page.locator("#filmTrips .trip-card", { hasText: "Zaragoza" }).click();
  await noViolations(page, "#datesDialog");
  await page.locator("#applyDates").click();
  assert.equal(await page.locator("#dayCount").textContent(), "9 days");
  assert.equal(await page.locator(".day-chip").count(), 14);
  assert.equal(await page.locator("#filmTrips .trip-card").count(), 0);
  check("The editor's dates offer the trips of a journey made of several");
  await page.context().close();
}

async function gpxFiles() {
  const page = await open({ timezoneId: "Europe/Madrid" });
  await choose(page, hikeFile("2026-06-09", "hike.gpx", "utf16le"));
  assert.match(
    await page.locator("#importFound").textContent(),
    /Your file has records on 1 day, 9 Jun 2026/,
  );
  assert.ok(await page.locator("#importPlanned").isHidden());
  await page.locator("#importNotes summary").click();
  assert.match(
    await page.locator("#importNotes").textContent(),
    /time zone of this device/,
  );
  await proceed(page).click();
  await closed(page);
  await savedDates(page);
  const saved = () =>
    page.evaluate(() =>
      JSON.parse(sessionStorage.getItem("roamframe-tab-journey-v1")),
    );
  const [day] = (await saved()).days;
  assert.equal(day.trace[0].time, "2026-06-09T09:00:00+02:00");
  assert.deepEqual(
    day.activities.map((a) => a.mode),
    ["walk"],
  );
  assert.ok(day.stops.some((s) => s.name === "Refugio" && s.include === true));
  assert.ok(day.trace.length < 200, `${day.trace.length} points`);
  check("A GPX recording becomes a day in the device's time zone");

  // Timeline and GPX in one go: the hike replaces the coarse samples.
  const coarse = [
    ...life("2026-06-08", [
      ["Jaca", 2],
      ["Zaragoza", 1],
    ]),
    {
      startTime: "2026-06-09T09:00:00+02:00",
      endTime: "2026-06-09T11:00:00+02:00",
      timelinePath: [30, 60, 90].map((offset) => ({
        point: "geo:42.71,-0.6",
        durationMinutesOffsetFromStartTime: String(offset),
      })),
    },
  ];
  const plan = gpxFile(
    "plan.gpx",
    `<metadata><time>2026-06-09T12:00:00Z</time></metadata><trk><name>Hike to the lake</name><trkseg>${hike("2026-06-09", { times: false })}</trkseg></trk>`,
  );
  await choose(page, plan, file(coarse), hikeFile("2026-06-09"));
  assert.match(
    await page.locator("#importFound").textContent(),
    /Your 3 files have records on 5 days/,
  );
  // The plan takes the first day nothing was recorded on.
  assert.match(
    await page.locator("#importPlanned").textContent(),
    /planned route has no recording times.*12 Jun 2026/,
  );
  await noViolations(page, "#importDialog");
  await page.locator("dialog[open] [data-range-all]").click();
  await page.locator("#mergeImport").uncheck();
  await proceed(page).click();
  await page.locator("#confirmYes").click();
  await closed(page);
  await savedDates(page);
  const mixed = (await saved()).days;
  assert.deepEqual(
    mixed.map((d) => d.date),
    [8, 9, 10, 11, 12].map((d) => `2026-06-${pad(d)}`),
  );
  assert.ok(mixed[1].trace.every((p) => p.lng !== -0.6));
  assert.ok(mixed[1].stops.some((s) => s.name === "Jaca"));
  assert.deepEqual(
    [mixed[4].trace[0].time, mixed[4].activities[0].mode],
    ["2026-06-12T09:00:00+02:00", "walk"],
  );
  // A track added later replaces the samples of the open journey as well.
  await page.locator("#clearSessionBtn").click();
  await page.locator("#confirmYes").click();
  await choose(page, file(coarse));
  await page.locator("dialog[open] [data-range-all]").click();
  await proceed(page).click();
  await closed(page);
  await choose(page, hikeFile("2026-06-09"));
  await page.locator("#mergeImport").check();
  await proceed(page).click();
  await closed(page);
  await savedDates(page);
  const later = (await saved()).days;
  assert.equal(later.length, 4);
  assert.ok(later[1].trace.every((p) => p.lng !== -0.6));
  assert.ok(later[1].trace.length > 50);
  check("Timeline, tracks and planned routes are imported together");

  const refused = async (name, body, message) => {
    if (!(await page.locator("#importDialog").isVisible()))
      await page.locator("#importBtn").click();
    await page.locator("#timelineFiles").setInputFiles({
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from(body),
    });
    await page.waitForFunction(
      (source) =>
        new RegExp(source).test(
          document.querySelector("#importFeedback.warning")?.textContent,
        ),
      message,
    );
  };
  await refused("ride.fit", "\x0e\x10", "FIT files cannot be read.*GPX");
  await refused("ride.gpx", "<kml/>", "KML file.*GPX");
  await refused("photo.jpg", "\xff\xd8", "photo.jpg.* is neither");
  await page
    .locator("#timelineFiles")
    .setInputFiles([
      hikeFile("2026-06-09", "good.gpx"),
      gpxFile("empty.gpx", ""),
    ]);
  await page.waitForFunction(() =>
    /^empty\.gpx: .*no track/.test(
      document.querySelector("#importFeedback.warning")?.textContent,
    ),
  );
  await refused("places.gpx", "<gpx></gpx>", "no track, route or waypoint");
  await noViolations(page, "#importDialog");
  check("Other formats are refused with the ones that work");
  await page.context().close();
}

async function tripsOnPhone() {
  const page = await open({
    viewport: { width: 375, height: 667 },
    isMobile: true,
    hasTouch: true,
  });
  await choose(page, file(travelled));
  await named(page);
  const onScreen = (selector) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => {
        const r = element.getBoundingClientRect(),
          hit = document.elementFromPoint(
            r.left + r.width / 2,
            r.top + r.height / 2,
          );
        return r.top >= 0 && r.bottom <= innerHeight && element.contains(hit);
      });
  for (const selector of [
    "#importTrips .trip-card",
    "#importCalendar .calendar-day:enabled",
    "#importContinue",
  ])
    assert.ok(await onScreen(selector), `${selector} is not in reach`);
  const sizes = await page
    .locator("#importTrips .trip-card, #importTrips .trips-toggle")
    .evaluateAll((all) => all.map((b) => b.getBoundingClientRect().height));
  assert.ok(sizes.every((height) => height >= 40));
  await page.locator("#importTrips .trips-toggle").tap();
  await noViolations(page, "#importDialog");
  await page.locator("#importTrips .trip-card", { hasText: "Portree" }).tap();
  await page.waitForTimeout(700);
  // The whole range and the button are in view without scrolling.
  assert.ok(await onScreen('#importCalendar [data-date="2026-03-04"]'));
  assert.ok(await onScreen('#importCalendar [data-date="2026-03-31"]'));
  assert.ok(await onScreen("#importContinue"));
  assert.ok(
    await page
      .locator("#importDialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  );
  await noViolations(page, "#importDialog");
  await proceed(page).tap();
  await closed(page);
  assert.equal(await page.locator(".day-chip").count(), 5);
  check("Trips, calendar and the way on fit on a 375 px phone");
  await page.context().close();
}

async function sharedFile() {
  // A first visit that starts with a shared file: the welcome dialog must not
  // cover the date step.
  const page = await open({}, false);
  await page.evaluate(async (text) => {
    sessionStorage.removeItem("roamframe-welcome");
    const { database } = await import("/storage.js"),
      db = await database();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("shares", "readwrite");
      tx.objectStore("shares").add({
        name: "shared.json",
        blob: new Blob([text]),
        created: Date.now(),
      });
      tx.oncomplete = resolve;
      tx.onerror = reject;
    });
    db.close();
  }, JSON.stringify(shortTrip));
  await page.reload();
  await page.locator("#importDates").waitFor({ state: "visible" });
  await page.waitForTimeout(300);
  assert.equal(await page.locator("#welcomeDialog").isVisible(), false);
  await proceed(page).click();
  await closed(page);
  assert.equal(await page.locator(".day-chip").count(), 3);
  check("A shared file opens the date step without the welcome dialog");

  // The operating system hands over a GPX file under whatever type it knows.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const share = (name, type) =>
    page.evaluate(
      async ([name, type, text]) => {
        const form = new FormData();
        form.append("timeline", new File([text], name, { type }));
        return (
          await fetch("/share-target", {
            method: "POST",
            body: form,
            redirect: "manual",
          })
        ).status;
      },
      [name, type, hikeFile("2026-06-09").buffer.toString()],
    );
  assert.equal(await share("photo.jpg", "image/jpeg"), 400);
  // A redirect to the editor is opaque to the page.
  assert.equal(await share("activity", "application/gpx+xml"), 0);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${base}/?shared=1`);
  await page.locator("#importDates").waitFor({ state: "visible" });
  assert.equal(await proceed(page).textContent(), "Continue with 1 day");
  check("A shared GPX recording is received");
  await page.context().close();
}

try {
  await Promise.all([
    longHistory(),
    leaving(),
    filmDates(),
    phone(390, 844),
    phone(360, 640),
    sharedFile(),
  ]);
  await Promise.all([trips(), gpxFiles(), tripsOnPhone()]);
  assert.deepEqual(errors, []);
  check("No uncaught browser errors during import");
} finally {
  await browser.close();
  server.close();
}
