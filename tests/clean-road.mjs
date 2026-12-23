/** Real-browser clean-atlas checks. Native MP4 export is verified separately by
 * tests/example-film.mjs; this suite never substitutes a mock movie for it. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createApp } from "../server.js";
import { openSettingGroups } from "./setting-groups.js";

const server = (await createApp({ production: false })).listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const results = [];
let browser;
const check = (name, proof = {}) => {
  results.push({ name, ...proof });
  console.log("PASS", name, JSON.stringify(proof));
};
try {
  await mkdir("artifacts", { recursive: true });
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({
      viewport: { width: 1440, height: 1100 },
    }),
    errors = [],
    requests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  await openSettingGroups(page);
  await page.addInitScript(() => {
    sessionStorage.setItem("roamframe-welcome", "seen");
    window.cleanRoadProviderPaints = [];
    for (const method of ["fillText", "strokeText"]) {
      const original = CanvasRenderingContext2D.prototype[method];
      CanvasRenderingContext2D.prototype[method] = function (text, ...args) {
        if (
          this.canvas.id === "preview" &&
          /openstreet|openmap|eoxcloudless|copernicus|natural earth|landsat|NASA|USGS/i.test(
            String(text),
          )
        )
          window.cleanRoadProviderPaints.push({
            method,
            text: String(text),
            y: args[1],
            phase: this.canvas.dataset.filmPhase,
          });
        return original.call(this, text, ...args);
      };
    }
  });
  await page.goto(`http://localhost:${server.address().port}`);
  await page.locator("#examplesBtn").click();
  await page.locator("#loadExampleDemo").click();
  await page.waitForFunction(() =>
    document.querySelector("#journeyTitle").value.includes("Valencia"),
  );
  await page.locator("#tab-film").click();
  assert.equal(
    await page.locator('[data-setting="style"]').inputValue(),
    "road-clean",
  );
  await page.evaluate(async () => {
    window.cleanRoadView = (await import("/road-map.js")).roadMapView;
  });
  async function ready(time) {
    const actualTime = await page.locator("#seek").evaluate((input, value) => {
      input.value = String(value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      // The range quantizes to its declared step. Wait for the actual control
      // value, not an unrepresentable fractional hotel midpoint.
      return Number(input.value);
    }, time);
    await page
      .waitForFunction(
        (time) => {
          const canvas = document.querySelector("#preview"),
            view = window.cleanRoadView(canvas);
          return (
            view.map?.loaded() &&
            view.map.areTilesLoaded() &&
            view.renderedKey === view.cameraKey &&
            view.contextReady() &&
            view.latest?.plan.project.settings.style ===
              document.querySelector('[data-setting="style"]').value &&
            Math.abs(view.latest.state.time - time) < 0.01 &&
            canvas.dataset.mapState === "ready"
          );
        },
        actualTime,
        { timeout: 90000 },
      )
      .catch(async (error) => {
        console.error(
          "Map wait diagnostic",
          JSON.stringify(
            await page.evaluate((expected) => {
              const canvas = document.querySelector("#preview"),
                view = window.cleanRoadView(canvas);
              return {
                expected,
                loaded: view.map?.loaded(),
                tiles: view.map?.areTilesLoaded(),
                renderedKey: view.renderedKey,
                cameraKey: view.cameraKey,
                contextReady: view.contextReady(),
                style: view.latest?.plan.project.settings.style,
                time: view.latest?.state.time,
                data: { ...canvas.dataset },
                error: view.error?.message,
              };
            }, actualTime),
          ),
        );
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({
          path: "artifacts/clean-road-failure.png",
          fullPage: true,
        });
        throw error;
      });
  }
  const phases = [];
  for (const time of [0, 0.2, 1.4, 2.7, 4.9, 5.8, 6.7, 7.95]) {
    await ready(time);
    const frame = await page.evaluate(() => {
      const canvas = document.querySelector("#preview");
      return {
        phase: canvas.dataset.filmPhase,
        creditVisible: canvas.dataset.creditVisible,
        creditPosition: canvas.dataset.creditPosition,
        mapCredits: canvas.dataset.mapCredits,
        providerPaints: window.cleanRoadProviderPaints,
        countries: JSON.parse(canvas.dataset.countryContext || "{}").labels
          ?.length,
      };
    });
    assert.equal(frame.creditVisible, "false");
    assert.equal(frame.creditPosition, "none");
    assert.equal(frame.mapCredits, "");
    assert.deepEqual(frame.providerPaints, []);
    phases.push({ time, phase: frame.phase, countries: frame.countries });
  }
  // The clean atlas has no country names of its own; Roamframe's context
  // names them during the regional drive.
  assert(
    phases.some((frame) => frame.phase !== "intro" && frame.countries > 0),
    JSON.stringify(phases),
  );
  assert(phases.some((frame) => frame.phase === "intro"));
  assert(phases.some((frame) => frame.phase === "travel"));
  assert(phases.some((frame) => frame.phase === "outro"));
  assert.equal(
    requests.some((url) =>
      /openfreemap|openstreetmap|openmaptiles|eox\.at/i.test(url),
    ),
    false,
    "Clean maps must not fetch the attribution-bearing providers",
  );
  assert(requests.some((url) => /\/data\/atlas-/.test(url)));
  check(
    "Default example is credit-free through intro, driving, and closing overview",
    {
      phases,
      atlasRequests: [
        ...new Set(requests.filter((url) => /\/data\/atlas-/.test(url))),
      ],
    },
  );

  for (const aspect of ["portrait", "landscape", "square"]) {
    await page.locator('[data-setting="aspect"]').selectOption(aspect);
    await ready(7.95);
    const proof = await page.evaluate(async () => {
      const { mercatorProject } = await import("/film-plan.js"),
        { endingLayout } = await import("/trip-stats.js"),
        canvas = document.querySelector("#preview"),
        view = window.cleanRoadView(canvas),
        { plan, state } = view.latest,
        center = mercatorProject(state.center),
        scale = 2 ** state.zoom,
        width = canvas.width,
        height = canvas.height,
        mapBox = endingLayout(width, height).map,
        labels = JSON.parse(canvas.dataset.storyLabels),
        data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
      const point = ([lng, lat]) => {
        const position = mercatorProject({ lng, lat });
        return {
          x: width / 2 + (position.x - center.x) * scale,
          y: height / 2 + (position.y - center.y) * scale,
        };
      };
      let clipped = 0,
        routePixels = 0,
        samples = 0;
      for (const day of plan.days) {
        for (const coordinate of day.coordinates) {
          const p = point(coordinate);
          if (
            p.x < mapBox.left ||
            p.x > mapBox.right ||
            p.y < mapBox.top ||
            p.y > mapBox.bottom
          )
            clipped++;
        }
        for (let n = 0; n < day.coordinates.length; n += 20) {
          const p = point(day.coordinates[n]);
          let red = false;
          for (let y = Math.floor(p.y) - 3; y <= Math.ceil(p.y) + 3; y++)
            for (let x = Math.floor(p.x) - 3; x <= Math.ceil(p.x) + 3; x++) {
              if (x < 0 || x >= width || y < 0 || y >= height) continue;
              const index = (y * width + x) * 4;
              if (
                data[index] > 150 &&
                data[index + 1] < 120 &&
                data[index + 2] < 140
              )
                red = true;
            }
          samples++;
          if (red) routePixels++;
        }
      }
      return {
        aspect: plan.project.settings.aspect,
        width,
        height,
        clipped,
        routePixels,
        samples,
        labels: labels.map((label) => {
          const stop = plan.days
            .flatMap((day) => day.storyStops)
            .find((item) => item.stop.name === label.name).stop;
          return { ...label, expected: point([stop.lng, stop.lat]) };
        }),
        overview: JSON.parse(canvas.dataset.overviewContent),
        creditVisible: canvas.dataset.creditVisible,
        providerPaints: window.cleanRoadProviderPaints,
      };
    });
    assert.equal(proof.aspect, aspect);
    assert.equal(proof.clipped, 0);
    assert(
      proof.routePixels / proof.samples > 0.7,
      `Actual red GPS-route pixels missing: ${JSON.stringify(proof)}`,
    );
    assert.equal(proof.labels.length, 5);
    for (const label of proof.labels) {
      assert(Math.abs(label.x - label.expected.x) < 0.05);
      assert(Math.abs(label.y - label.expected.y) < 0.05);
      assert(
        Math.abs(label.box.y + label.box.height / 2 - label.y) <
          Math.min(proof.width, proof.height) * 0.035,
      );
    }
    assert.equal(proof.overview.origin, "Bordeaux");
    assert.equal(proof.overview.destination, "Valencia");
    assert.equal(proof.overview.distance, "971");
    assert.equal(proof.creditVisible, "false");
    assert.deepEqual(proof.providerPaints, []);
    check(
      `Clean ${aspect} overview keeps the full GPS trace and five geographically anchored cities`,
      {
        width: proof.width,
        height: proof.height,
        redRouteSamples: proof.routePixels,
        samples: proof.samples,
        cities: proof.labels.map((label) => label.name),
      },
    );
    if (aspect === "portrait")
      await page
        .locator("#preview")
        .screenshot({ path: "public/docs/clean-road-overview.png" });
  }

  await page.locator('[data-setting="aspect"]').selectOption("portrait");
  await ready(7.95);
  const originalTitle = await page.locator("#journeyTitle").inputValue();
  await page.locator("#journeyTitle").fill("Clean atlas repaint regression");
  await page.locator("#journeyTitle").dispatchEvent("change");
  await ready(7.95);
  assert.equal(
    await page.locator("#preview").getAttribute("data-credit-visible"),
    "false",
  );
  await page.locator("#journeyTitle").fill(originalTitle);
  await page.locator("#journeyTitle").dispatchEvent("change");
  await ready(7.95);
  check(
    "Title edits repaint a stationary overview even when atlas labels and camera do not change",
  );
  const closeupTimes = await page.evaluate(() => {
    const { plan } = window.cleanRoadView(
      document.querySelector("#preview"),
    ).latest;
    return plan.days.map((day, index) => {
      const segment = day.segments
        .filter((part) => part.type === "stop")
        .at(-1);
      return {
        time:
          plan.intro +
          index * plan.dayDuration +
          segment.start +
          segment.duration / 2,
        name: day.storyStops.at(-1).stop.name,
      };
    });
  });
  const closeups = [];
  for (const target of closeupTimes) {
    console.log("Checking clean road close-up", JSON.stringify(target));
    await ready(target.time);
    const proof = await page.evaluate(async (name) => {
      const { mercatorProject } = await import("/film-plan.js"),
        { normalisePlaceName } = await import("/label-layout.js"),
        canvas = document.querySelector("#preview"),
        view = window.cleanRoadView(canvas),
        { plan, state } = view.latest,
        stop = plan.days
          .flatMap((day) => day.storyStops)
          .find((item) => item.stop.name === name).stop,
        position = mercatorProject(stop),
        center = mercatorProject(state.center),
        labels = JSON.parse(canvas.dataset.storyLabels),
        label = labels.find((item) => item.name === name),
        nativeNames = view.renderedPlaces().flatMap((place) => place.names);
      return {
        name,
        zoom: state.vehicleZoom,
        label,
        expected: {
          x: canvas.width / 2 + (position.x - center.x) * 2 ** state.zoom,
          y: canvas.height / 2 + (position.y - center.y) * 2 ** state.zoom,
        },
        duplicateNativeNames: nativeNames.filter(
          (native) => normalisePlaceName(native) === normalisePlaceName(name),
        ),
      };
    }, target.name);
    assert(proof.label, `Missing true-coordinate close-up label ${proof.name}`);
    assert.equal(proof.label.opacity, 1);
    assert(Math.abs(proof.label.x - proof.expected.x) < 0.05);
    assert(Math.abs(proof.label.y - proof.expected.y) < 0.05);
    assert.deepEqual(proof.duplicateNativeNames, []);
    closeups.push({
      name: proof.name,
      zoom: proof.zoom,
      opacity: proof.label.opacity,
    });
    if (proof.name === "Valencia")
      await page
        .locator("#preview")
        .screenshot({ path: "public/docs/clean-road-closeup.png" });
  }
  check(
    "Hotel and destination close-ups use true imported pins instead of generalized atlas city centres",
    { closeups },
  );
  await ready(1.4);
  await page.locator("#playBtn").click();
  await page.waitForFunction(
    () => Number(document.querySelector("#seek").value) > 1.65,
  );
  await page.locator("#playBtn").click();
  assert.deepEqual(
    await page.evaluate(() => window.cleanRoadProviderPaints),
    [],
  );
  check(
    "Clean road live play and pause advance the animated journey without provider text",
  );

  await page.locator('[data-setting="style"]').selectOption("comic");
  await ready(7.95);
  assert.equal(
    await page.locator("#preview").getAttribute("data-credit-visible"),
    "true",
  );
  assert(
    (await page.evaluate(() => window.cleanRoadProviderPaints)).some((draw) =>
      /OpenMapTiles/.test(draw.text),
    ),
  );
  await page.locator('[data-setting="style"]').selectOption("road-clean");
  await ready(7.95);
  await page.evaluate(() => {
    window.cleanRoadProviderPaints = [];
  });
  await ready(7.9);
  assert.equal(
    await page.locator("#preview").getAttribute("data-credit-visible"),
    "false",
  );
  assert.equal(
    await page.locator("#preview").getAttribute("data-map-credits"),
    "",
  );
  assert.deepEqual(
    await page.evaluate(() => window.cleanRoadProviderPaints),
    [],
  );
  await page.locator('[data-setting="outro"]').uncheck();
  await ready(4);
  assert.equal(
    await page.locator("#preview").getAttribute("data-credit-visible"),
    "false",
  );
  assert.deepEqual(
    await page.evaluate(() => window.cleanRoadProviderPaints),
    [],
  );
  await page.locator('[data-setting="outro"]').check();
  check(
    "Detailed street credits remain intact and cannot leak into clean maps, even without an outro",
  );

  await page.reload();
  assert.equal(
    await page.locator('[data-setting="style"]').inputValue(),
    "road-clean",
  );
  await page.locator("#tab-film").click();
  await page.evaluate(async () => {
    window.cleanRoadView = (await import("/road-map.js")).roadMapView;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(7.95);
  const mobile = await page.evaluate(() => ({
    width: innerWidth,
    bodyWidth: document.documentElement.scrollWidth,
    previewWidth: document.querySelector("#preview").getBoundingClientRect()
      .width,
    noCredit:
      document.querySelector("#preview").dataset.creditVisible === "false",
  }));
  assert(mobile.bodyWidth <= mobile.width);
  assert(mobile.previewWidth <= mobile.width);
  assert(mobile.noCredit);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: "public/docs/clean-road-mobile.png",
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  check(
    "Clean source survives same-tab recovery and fits a phone viewport",
    mobile,
  );
  await writeFile(
    "artifacts/clean-road-results.json",
    JSON.stringify(
      {
        testedAt: new Date().toISOString(),
        browser: browser.version(),
        checks: results.length,
        results,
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
