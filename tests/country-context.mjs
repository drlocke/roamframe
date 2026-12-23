/** Real-map country/flag context and provider-credit checks. Run on its own:
 * one Chromium at a time, followed separately by native movie export tests. */
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createApp } from "../server.js";
import { openSettingGroups } from "./setting-groups.js";
const app = await createApp({ production: false }),
  server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
let browser;
const results = [];
const check = (name, proof = {}) => {
  results.push({ name, ...proof });
  console.log("PASS", name, JSON.stringify(proof));
};
try {
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({
      viewport: { width: 1440, height: 1100 },
    }),
    errors = [],
    requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) =>
    requests.push(new URL(request.url()).pathname),
  );
  await openSettingGroups(page);
  await page.addInitScript(() => {
    sessionStorage.setItem("roamframe-welcome", "seen");
    window.countryCreditPaints = [];
    window.countryUnitPaints = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (
        this.canvas.id === "preview" &&
        /OpenMapTiles|OpenStreetMap|EOxCloudless|Copernicus/.test(String(text))
      )
        window.countryCreditPaints.push({ text: String(text), y: args[1] });
      if (this.canvas.id === "preview" && /^(km|mi|miles)$/.test(String(text)))
        window.countryUnitPaints.push(String(text));
      return original.call(this, text, ...args);
    };
  });
  await page.goto(`http://localhost:${server.address().port}`);
  await page.locator("#examplesBtn").click();
  await page.locator("#loadExampleDemo").click();
  await page.waitForFunction(() =>
    document.querySelector("#journeyTitle").value.includes("Valencia"),
  );
  await page.locator("#tab-film").click();
  // These checks exercise the explicitly credited detailed street source.
  // New projects now start with the public-domain clean atlas instead.
  await page.locator('[data-setting="style"]').selectOption("comic");
  await page.evaluate(
    async () =>
      (window.countryQaView = (await import("/road-map.js")).roadMapView),
  );
  async function seek(time) {
    await page.locator("#seek").evaluate((input, time) => {
      input.value = String(time);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, time);
    await page.waitForFunction(
      () => {
        const c = document.querySelector("#preview"),
          v = window.countryQaView(c);
        return (
          v.map?.loaded() &&
          v.map.areTilesLoaded() &&
          v.renderedKey === v.cameraKey &&
          v.contextReady() &&
          c.dataset.mapState === "ready"
        );
      },
      null,
      { timeout: 90000 },
    );
  }
  async function repaintAndCredits() {
    await page.evaluate(() => {
      window.countryCreditPaints = [];
      const s = document.querySelector("#seek");
      s.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForTimeout(120);
    return page.evaluate(() => ({
      paints: window.countryCreditPaints,
      data: { ...document.querySelector("#preview").dataset },
    }));
  }
  assert(await page.locator('[data-setting="showCountries"]').isDisabled());
  assert(await page.locator('[data-setting="showCountries"]').isChecked());
  await seek(1.4);
  let credit = await repaintAndCredits();
  assert.equal(credit.data.creditVisible, "false");
  assert.deepEqual(credit.paints, []);
  await seek(7.95);
  credit = await repaintAndCredits();
  assert.equal(credit.data.creditVisible, "true");
  assert.equal(credit.data.creditPosition, "recap");
  assert(
    credit.paints.length > 0 && credit.paints.every((p) => p.y < 960 * 0.35),
  );
  check(
    "Road map credit leaves the lower edge and appears with the closing recap",
  );
  await page.locator('[data-setting="outro"]').uncheck();
  await seek(7.95);
  const fallbackCredit = await repaintAndCredits();
  assert.equal(fallbackCredit.data.creditVisible, "true");
  assert(
    fallbackCredit.paints.some((p) => /OpenMapTiles/.test(p.text)) &&
      fallbackCredit.paints.every((p) => p.y < 960 * 0.35),
  );
  await page.locator('[data-setting="outro"]').check();
  await page.locator("#tab-trip").click();
  await page.evaluate(() => {
    window.countryUnitPaints = [];
  });
  await page.locator('[data-setting="units"]').selectOption("mi");
  await seek(7.95);
  const miles = await page.evaluate(() => ({
    content: JSON.parse(
      document.querySelector("#preview").dataset.overviewContent,
    ),
    painted: window.countryUnitPaints,
  }));
  assert.equal(miles.content.distanceUnit, "mi");
  assert.equal(
    miles.content.distance,
    Math.round(971.4423417514784 * 0.621371192237334).toLocaleString("en-US"),
  );
  assert(miles.painted.includes("mi") && !miles.painted.includes("miles"));
  await page.locator('[data-setting="units"]').selectOption("km");
  await page.locator("#tab-film").click();
  check(
    "Road credit remains visible when no ending exists, and the rendered mileage unit matches the figure",
  );

  await page.locator('[data-setting="style"]').selectOption("satellite-clean");
  await seek(7.95);
  assert(await page.locator('[data-setting="showCountries"]').isEnabled());
  assert.match(
    await page.locator("#satelliteHint").textContent(),
    /2000.*30 m/,
  );
  credit = await repaintAndCredits();
  assert.deepEqual(credit.paints, []);
  assert.equal(credit.data.creditVisible, "false");
  assert.equal(credit.data.creditPosition, "none");
  const frame = JSON.parse(credit.data.countryContext),
    cityLabels = JSON.parse(credit.data.storyLabels);
  assert(
    frame.opacity > 0 && frame.borderRouteCutout && frame.labels.length >= 2,
  );
  assert(frame.labels.some((l) => l.flag));
  assert.equal(cityLabels.length, 5);
  check(
    "Clean NASA satellite loads real tiles without burned imagery-provider text",
    { countries: frame.labels.map((x) => x.name) },
  );

  const geometry = await page.evaluate(async () => {
    const { getCountryAssets, pointInCountry } =
      await import("/country-data.js");
    const { CountryContext } = await import("/country-context.js");
    const { prepareFilm, frameState, mercatorProject, mercatorUnproject } =
      await import("/film-plan.js");
    const { routeObstacleIndex, countryRectsOverlap } =
      await import("/country-layout.js");
    const { vehicleLength } = await import("/film-style.js");
    const p = (await (await fetch("/examples/bordeaux-valencia.json")).json())
      .project;
    p.settings.style = "satellite-clean";
    const plan = prepareFilm(p),
      source = document.querySelector("#preview"),
      width = source.width,
      height = source.height,
      state = frameState(plan, 7.95, width, height),
      center = mercatorProject(state.center),
      scale = 2 ** state.zoom;
    const project = (point) => {
      const q = mercatorProject(point);
      return {
        x: width / 2 + (q.x - center.x) * scale,
        y: height / 2 + (q.y - center.y) * scale,
      };
    };
    const unproject = (point) =>
      mercatorUnproject({
        x: center.x + (point.x - width / 2) / scale,
        y: center.y + (point.y - height / 2) / scale,
      });
    const paths = plan.days.map((day) =>
        day.coordinates.map(([lng, lat]) => project({ lng, lat })),
      ),
      assets = await getCountryAssets(),
      city = JSON.parse(source.dataset.storyLabels),
      car = project(state.position),
      radius = vehicleLength(state, width, height) * 0.65;
    const target = document.createElement("canvas");
    target.width = width;
    target.height = height;
    const context = new CountryContext(),
      data = context.draw(target, assets, plan, state, width, height, city, {
        x: car.x - radius,
        y: car.y - radius,
        width: radius * 2,
        height: radius * 2,
      }),
      index = routeObstacleIndex(paths, {
        width,
        height,
        padding: Math.max(0, data.routePadding - 3),
      });
    let overlaps = 0,
      outsideCountry = 0,
      badFlags = 0;
    for (const label of data.labels) {
      if (
        index.intersects(label.rect) ||
        data.protectedRects.some((r) => countryRectsOverlap(label.rect, r))
      )
        overlaps++;
      const country = assets.countries.find((c) => c.id === label.id),
        r = label.rect;
      const unit = Math.min(width, height),
        hasFlag = label.flag && assets.flagRects[label.flag],
        measure = target.getContext("2d");
      // Spaced capitals, the default country lettering.
      measure.font = `600 ${unit * 0.0165}px Arial,sans-serif`;
      measure.letterSpacing = `${unit * 0.0165 * 0.16}px`;
      const nameWidth = measure.measureText(label.text).width,
        cy = r.y + r.height / 2;
      const centres = [
        { x: r.x + r.width / 2, y: cy },
        {
          x: r.x + unit * 0.004 + (hasFlag ? (unit * 0.027) / 2 : r.width / 2),
          y: cy,
        },
        {
          x:
            r.x +
            unit * 0.004 +
            (hasFlag ? unit * (0.027 + 0.008) : 0) +
            nameWidth / 2,
          y: cy,
        },
      ];
      if (!pointInCountry(label.anchor, country)) outsideCountry++;
      for (const q of centres)
        if (!pointInCountry(unproject(q), country)) outsideCountry++;
      if (label.flag && !assets.flagRects[label.flag]) badFlags++;
    }
    const c = context.canvas.getContext("2d"),
      pixels = c.getImageData(0, 0, width, height).data,
      alpha = (x, y) => pixels[(Math.floor(y) * width + Math.floor(x)) * 4 + 3];
    let testedRoutePoints = 0,
      routeAlpha = 0,
      cityAlpha = 0,
      borderPixels = 0,
      flagPixels = 0;
    for (const path of paths)
      for (
        let i = 0;
        i < path.length;
        i += Math.max(1, Math.floor(path.length / 300))
      ) {
        const q = path[i];
        if (q.x >= 2 && q.x < width - 2 && q.y >= 2 && q.y < height - 2) {
          testedRoutePoints++;
          routeAlpha = Math.max(routeAlpha, alpha(q.x, q.y));
        }
      }
    for (const label of city) {
      const r = label.box;
      cityAlpha = Math.max(
        cityAlpha,
        alpha(r.x + r.width / 2, r.y + r.height / 2),
      );
    }
    for (let i = 3; i < pixels.length; i += 4)
      if (pixels[i] > 0) borderPixels++;
    for (const label of data.labels.filter((x) => x.flag)) {
      const r = label.rect;
      for (let y = r.y + r.height / 2 - 3; y < r.y + r.height / 2 + 3; y++)
        for (let x = r.x + 3; x < r.x + 10; x++)
          if (x >= 0 && y >= 0 && x < width && y < height && alpha(x, y) > 0)
            flagPixels++;
    }
    context.destroy();
    return {
      countries: data.labels.map((l) => ({
        id: l.id,
        name: l.name,
        flag: l.flag,
      })),
      overlaps,
      outsideCountry,
      badFlags,
      testedRoutePoints,
      routeAlpha,
      cityAlpha,
      borderPixels,
      flagPixels,
      atlas: {
        width: assets.flagAtlas.naturalWidth,
        height: assets.flagAtlas.naturalHeight,
      },
    };
  });
  assert.equal(geometry.overlaps, 0);
  assert.equal(geometry.outsideCountry, 0);
  assert.equal(geometry.badFlags, 0);
  assert(geometry.testedRoutePoints > 300);
  assert.equal(geometry.routeAlpha, 0);
  assert.equal(geometry.cityAlpha, 0);
  assert(
    geometry.borderPixels > 500 &&
      geometry.flagPixels > 10 &&
      geometry.atlas.width > 0,
  );
  check(
    "Country flags/names remain in-country and avoid the actual full route and city boxes",
    geometry,
  );
  check(
    "Actual country canvas has transparent cutouts at GPS paths and city names",
  );
  await page.waitForFunction(() => document.querySelector("#toast").hidden);
  await page
    .locator("#preview")
    .screenshot({ path: "public/docs/country-context-satellite.png" });

  await page.locator('[data-setting="showCountries"]').uncheck();
  await seek(7.95);
  assert.equal(
    await page
      .locator("#preview")
      .evaluate((c) => JSON.parse(c.dataset.countryContext).opacity),
    0,
  );
  await page.locator('[data-setting="style"]').selectOption("comic");
  await seek(7.95);
  assert(await page.locator('[data-setting="showCountries"]').isDisabled());
  assert.equal(
    await page.locator('[data-setting="showCountries"]').isChecked(),
    false,
  );
  await page.locator('[data-setting="style"]').selectOption("satellite-clean");
  await seek(7.95);
  assert.equal(
    await page.locator('[data-setting="showCountries"]').isChecked(),
    false,
  );
  await page.locator('[data-setting="showCountries"]').check();
  await seek(1.838);
  const close = await page.locator("#preview").evaluate((c) => ({
    zoom: +c.dataset.filmZoom,
    context: JSON.parse(c.dataset.countryContext),
  }));
  assert(close.zoom > 8.6);
  assert.equal(close.context.opacity, 0);
  assert.deepEqual(close.context.labels, []);
  check(
    "Country toggle preserves its value on road styles and context fades out at stop close-ups",
  );

  await page.locator('[data-setting="style"]').selectOption("satellite");
  await seek(7.95);
  credit = await repaintAndCredits();
  assert.equal(credit.data.creditVisible, "true");
  assert.equal(credit.data.creditPosition, "bottom");
  assert(
    credit.paints.some((p) => /EOxCloudless/.test(p.text)) &&
      credit.paints.every((p) => p.y > 960 * 0.97),
  );
  check(
    "Detailed EOX source remains explicitly labelled and retains its required video credit",
  );
  const dataRequests = [
    ...new Set(
      requests.filter((path) =>
        /^\/data\/(?:countries\.geojson|flags-atlas\.png)$/.test(path),
      ),
    ),
  ].sort();
  assert.deepEqual(dataRequests, [
    "/data/countries.geojson",
    "/data/flags-atlas.png",
  ]);
  assert.equal(
    requests.some((path) => /\/flags\/[a-z]{2}\./.test(path)),
    false,
  );
  check(
    "Country context loads the same global data and flag atlas instead of per-country requests",
    { dataRequests },
  );
  assert.deepEqual(errors, []);
  await writeFile(
    "artifacts/country-context-results.json",
    JSON.stringify(
      {
        testedAt: new Date().toISOString(),
        browser: browser.version(),
        checks: results.length,
        results,
        geometry,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
