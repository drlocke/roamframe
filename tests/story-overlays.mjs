/** Real-map layout checks without repeating expensive native movie encoding. */
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createApp } from "../server.js";
import { openSettingGroups } from "./setting-groups.js";
const app = await createApp({ production: false });
const server = app.listen(0);
await new Promise((r) => server.once("listening", r));
let browser;
const results = [];
try {
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({
      viewport: { width: 1440, height: 1100 },
    }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openSettingGroups(page);
  await page.addInitScript(() =>
    sessionStorage.setItem("roamframe-welcome", "seen"),
  );
  await page.goto(`http://localhost:${server.address().port}`);
  await page.locator("#examplesBtn").click();
  await page.locator("#loadExampleDemo").click();
  await page.waitForFunction(() =>
    document.querySelector("#journeyTitle").value.includes("Valencia"),
  );
  await page.locator("#tab-film").click();
  await page.locator('[data-setting="style"]').selectOption("comic");
  await page.evaluate(async () => {
    window.qaRoadMap = (await import("/road-map.js")).roadMapView;
  });
  await page.waitForFunction(
    () => {
      const c = document.querySelector("#preview"),
        v = window.qaRoadMap(c);
      return (
        v.map?.loaded() &&
        v.map.areTilesLoaded() &&
        v.renderedKey === v.cameraKey &&
        c.dataset.mapState === "ready"
      );
    },
    null,
    { timeout: 90000 },
  );
  const initialSymbols = await page.evaluate(() => {
    const map = window.qaRoadMap(document.querySelector("#preview")).map;
    return Object.fromEntries(
      map
        .getStyle()
        .layers.filter((layer) => layer.type === "symbol")
        .map((layer) => [layer.id, layer.layout?.visibility || "visible"]),
    );
  });
  assert(
    Object.values(initialSymbols).includes("visible"),
    "The ordinary driving map must retain its native labels before the recap",
  );
  for (const style of ["comic", "satellite-clean"]) {
    await page.locator('[data-setting="style"]').selectOption(style);
    for (const aspect of ["portrait", "landscape", "square"]) {
      await page.locator('[data-setting="aspect"]').selectOption(aspect);
      await page.locator("#seek").evaluate((el) => {
        el.value = "7.9666666667";
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await page.waitForFunction(
        () => {
          const c = document.querySelector("#preview");
          const v = window.qaRoadMap(c);
          return (
            v.renderedKey === v.cameraKey &&
            v.map?.loaded() &&
            v.map.areTilesLoaded() &&
            v.latest?.state.time > 7.9 &&
            v.latest.plan.project.settings.aspect ===
              document.querySelector('[data-setting="aspect"]').value &&
            c.dataset.mapState === "ready" &&
            c.dataset.filmPhase === "outro" &&
            c.dataset.statsOpacity === "1"
          );
        },
        null,
        { timeout: 90000 },
      );
      const proof = await page.evaluate(
        async ({ style, aspect }) => {
          const { prepareFilm, frameState, mercatorProject } =
            await import("/film-plan.js");
          const { endingLayout, getTripStats } = await import("/trip-stats.js");
          const { nativePlaceMatches } = await import("/label-layout.js");
          const { roadMapView } = await import("/road-map.js");
          const { overviewContent } = await import("/overview-card.js");
          const p = (
            await (await fetch("/examples/bordeaux-valencia.json")).json()
          ).project;
          p.settings.style = style;
          p.settings.aspect = aspect;
          const plan = prepareFilm(p),
            c = document.querySelector("#preview"),
            w = c.width,
            h = c.height,
            s = frameState(plan, 7.9666666667, w, h),
            center = mercatorProject(s.center),
            layout = endingLayout(w, h),
            labels = JSON.parse(
              c.dataset.storyLabels ||
                (() => {
                  throw new Error(
                    "Missing labels metadata: " +
                      JSON.stringify({ ...c.dataset }),
                  );
                })(),
            ),
            native = roadMapView(c).renderedPlaces();
          let clipped = 0;
          for (const day of plan.days)
            for (const q of day.coordinates) {
              const xy = mercatorProject({ lng: q[0], lat: q[1] }),
                x = w / 2 + (xy.x - center.x) * 2 ** s.zoom,
                y = h / 2 + (xy.y - center.y) * 2 ** s.zoom;
              if (
                x < layout.map.left ||
                x > layout.map.right ||
                y < layout.map.top ||
                y > layout.map.bottom
              )
                clipped++;
            }
          return {
            style,
            aspect,
            width: w,
            height: h,
            clipped,
            stats: getTripStats(p, plan),
            labels,
            labelPositions: labels.map((label) => {
              const stop = plan.days
                .flatMap((day) => day.storyStops)
                .find((item) => item.stop.name === label.name)?.stop;
              if (!stop) throw Error(`Unknown drawn stop: ${label.name}`);
              const point = mercatorProject({
                ...stop,
                lng:
                  stop.lng + 360 * Math.round((s.center.lng - stop.lng) / 360),
              });
              return {
                name: label.name,
                x: w / 2 + (point.x - center.x) * 2 ** s.zoom,
                y: h / 2 + (point.y - center.y) * 2 ** s.zoom,
              };
            }),
            overview: overviewContent(p, plan, getTripStats(p, plan)),
            drawnOverview: JSON.parse(c.dataset.overviewContent || "null"),
            countryContext: JSON.parse(
              c.dataset.countryContext || '{"labels":[],"opacity":0}',
            ),
            creditVisible: c.dataset.creditVisible === "true",
            creditPosition: c.dataset.creditPosition,
            creditBaseline: +c.dataset.creditBottom,
            nativeCount: native.length,
            visibleNativeSymbols: roadMapView(c)
              .map.getStyle()
              .layers.filter(
                (layer) =>
                  layer.type === "symbol" &&
                  layer.layout?.visibility !== "none",
              )
              .map((layer) => layer.id),
            duplicateNames: labels
              .filter((l) =>
                plan.days.some((d) =>
                  d.storyStops.some(
                    ({ stop }) =>
                      stop.name === l.name && nativePlaceMatches(stop, native),
                  ),
                ),
              )
              .map((l) => l.name),
            cardBottom: layout.card.y + layout.card.height,
            cardTop: layout.card.y,
            mapBottom: layout.map.bottom,
          };
        },
        { style, aspect },
      );
      assert.equal(proof.clipped, 0);
      assert.equal(proof.stats.includedDays, 4);
      assert.equal(proof.stats.places, 5);
      assert.equal(proof.stats.overnightStays, 3);
      assert(proof.mapBottom < proof.cardTop);
      if (aspect === "portrait")
        assert(proof.cardBottom <= proof.height * 0.87);
      assert.equal(proof.nativeCount, 0);
      if (style === "satellite-clean") {
        assert.equal(proof.creditVisible, false);
        assert.equal(proof.creditPosition, "none");
        assert(
          proof.countryContext.opacity > 0 &&
            proof.countryContext.borderRouteCutout,
        );
        assert(proof.countryContext.labels.some((label) => label.flag));
      } else {
        assert.equal(proof.creditVisible, true);
        assert.equal(proof.creditPosition, "recap");
        assert(proof.creditBaseline < proof.height * 0.35);
      }
      assert.deepEqual(proof.visibleNativeSymbols, []);
      assert.deepEqual(proof.duplicateNames, []);
      assert.equal(
        proof.labels.length,
        5,
        `The uncluttered overview must identify every distinct example stop; drawn: ${proof.labels.map((label) => label.name).join(", ")}`,
      );
      assert.equal(proof.overview.origin, "Bordeaux");
      assert.equal(proof.overview.destination, "Valencia");
      assert.deepEqual(proof.drawnOverview, proof.overview);
      for (const label of proof.labels) {
        const expected = proof.labelPositions.find(
            (p) => p.name === label.name,
          ),
          unit = Math.min(proof.width, proof.height);
        assert(Math.abs(label.x - expected.x) < 0.05);
        assert(Math.abs(label.y - expected.y) < 0.05);
        assert(
          label.box && Number.isFinite(label.textX),
          `Actual text geometry missing for ${label.name}`,
        );
        const middleY = label.box.y + label.box.height / 2;
        assert(
          Math.abs(middleY - expected.y) <= unit * 0.035,
          `${label.name} text is too far north/south of its real point`,
        );
        // The text starts beside the marker, or is centred on it when the
        // name sits above or below.
        const edgeX =
          label.align === "right"
            ? label.box.x + label.box.width
            : label.align === "center"
              ? label.box.x + label.box.width / 2
              : label.box.x;
        assert(
          Math.abs(edgeX - expected.x) <= unit * 0.035,
          `${label.name} text is too far east/west of its real point`,
        );
      }
      if (aspect === "portrait")
        assert(
          proof.labels.some((label) => label.name === "Andorra la Vella"),
          "The corrected Andorra la Vella label must appear next to its Andorran stop",
        );
      if (aspect === "portrait")
        await page.locator("#preview").screenshot({
          path: `public/docs/ending-${style === "comic" ? "street-credited" : "satellite"}.png`,
        });
      results.push(proof);
      console.log(
        "PASS full route recap",
        style,
        aspect,
        "native labels",
        proof.nativeCount,
        "custom labels",
        proof.labels.length,
      );
    }
  }
  // Isolated compositor checks show that label positions never clamp or acquire
  // opaque boxes; these do not depend on whichever native names a provider draws.
  const anchored = await page.evaluate(async () => {
    const { composeRoadFrame } = await import("/road-map.js");
    const { prepareFilm, frameState } = await import("/film-plan.js");
    const p = (await (await fetch("/examples/bordeaux-valencia.json")).json())
      .project;
    p.settings.style = "satellite";
    const plan = prepareFilm(p),
      c = document.createElement("canvas"),
      base = document.createElement("canvas");
    c.width = base.width = 1080;
    c.height = base.height = 1920;
    const s = frameState(plan, 0, 1080, 1920);
    s.phase = "stop";
    s.position = null;
    s.zoom = 8;
    s.vehicleZoom = 8;
    s.day = { ...s.day, storyStops: [s.day.storyStops[0]] };
    const ctx = c.getContext("2d");
    let boxes = 0;
    const original = ctx.roundRect.bind(ctx);
    ctx.roundRect = (...a) => {
      boxes++;
      return original(...a);
    };
    composeRoadFrame(c, base, plan, s);
    const a = JSON.parse(c.dataset.storyLabels)[0];
    s.center = { ...s.center, lng: s.center.lng + 0.5 };
    composeRoadFrame(c, base, plan, s);
    const b = JSON.parse(c.dataset.storyLabels)[0];
    s.center = { ...s.center, lng: s.center.lng + 1.2 };
    composeRoadFrame(c, base, plan, s);
    const edge = JSON.parse(c.dataset.storyLabels);
    return { a, b, edge, boxes };
  });
  assert(anchored.a && anchored.b);
  assert(anchored.b.x < anchored.a.x);
  assert.equal(
    anchored.a.baseline - anchored.a.y,
    anchored.b.baseline - anchored.b.y,
  );
  assert(Math.abs(anchored.a.baseline - anchored.a.y) < 35);
  assert.equal(anchored.boxes, 0);
  assert.equal(anchored.edge.length, 0);
  console.log(
    "PASS transparent labels stay at geographic anchors and disappear past the edge",
  );
  await page.locator('[data-setting="style"]').selectOption("comic");
  await page.locator("#seek").evaluate((el) => {
    el.value = "1.838";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForFunction(
    () => {
      const c = document.querySelector("#preview"),
        v = window.qaRoadMap(c);
      return (
        v.map?.loaded() &&
        v.map.areTilesLoaded() &&
        v.renderedKey === v.cameraKey &&
        v.latest?.state.phase !== "outro" &&
        v.latest?.plan.project.settings.style === "comic" &&
        c.dataset.mapState === "ready"
      );
    },
    null,
    { timeout: 90000 },
  );
  const restoredSymbols = await page.evaluate(() => {
    const map = window.qaRoadMap(document.querySelector("#preview")).map;
    return Object.fromEntries(
      map
        .getStyle()
        .layers.filter((layer) => layer.type === "symbol")
        .map((layer) => [layer.id, layer.layout?.visibility || "visible"]),
    );
  });
  assert.deepEqual(restoredSymbols, initialSymbols);
  console.log(
    "PASS native map labels return when seeking from recap to the journey",
  );
  await page.locator('[data-setting="outro"]').uncheck();
  assert(await page.locator('[data-setting="showStats"]').isDisabled());
  assert(await page.locator('[data-setting="showStats"]').isChecked());
  await page.locator('[data-setting="outro"]').check();
  assert(await page.locator('[data-setting="showStats"]').isEnabled());
  assert.deepEqual(errors, []);
  await writeFile(
    "artifacts/story-overlays-results.json",
    JSON.stringify(
      {
        testedAt: new Date().toISOString(),
        browser: browser.version(),
        results,
        anchored,
        nativeLabelsRestored: true,
        statsPreferenceRetained: true,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await new Promise((r) => server.close(r));
}
