/** Photos and videos in the real film: the same frame every time, no jump in
 * any transition or style, a real export, and files that are not there. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createApp } from "../server.js";
import { openSettingGroups } from "./setting-groups.js";

const app = await createApp({ production: false }),
  server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({
      viewport: { width: 1200, height: 900 },
    }),
    errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openSettingGroups(page);
  await page.addInitScript(() =>
    sessionStorage.setItem("roamframe-welcome", "seen"),
  );
  await page.route("**/film-media-scenes.js", (route) =>
    route.fulfill({
      path: new URL("film-media-scenes.js", import.meta.url).pathname,
      contentType: "text/javascript",
    }),
  );
  await page.goto(`http://localhost:${server.address().port}`);
  await page.evaluate(async () => {
    const { sceneItems, sceneSource } = await import("/film-media-scenes.js"),
      { setMediaSource } = await import("/media-source.js"),
      { prepareStory } = await import("/film-story.js"),
      { roadMapView, disposeRoadMap } = await import("/road-map.js"),
      { defaults } = await import("/model.js"),
      example = (await (await fetch("/examples/bordeaux-valencia.json")).json())
        .project;
    const qa = (window.qa = {
      story(settings = {}, { items = {}, only = null, files = {}, each } = {}) {
        const project = structuredClone(example);
        project.settings = { ...defaults, ...project.settings, ...settings };
        project.media = sceneItems(project, items)
          .filter((_, i) => !only || only.includes(i))
          .map((item, i) => ({ ...item, ...each?.[i] }));
        qa.source = sceneSource(project.media, files);
        setMediaSource(qa.source);
        return { project, plan: prepareStory(project) };
      },
      /** A canvas drawn like the export draws its own. */
      screen(width, height) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const view = roadMapView(canvas);
        view.enableExportSnapshots();
        return {
          canvas,
          draw: (plan, time) => view.draw(plan, time, {}),
          close: () => disposeRoadMap(canvas),
        };
      },
      pixels: (canvas) =>
        canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height)
          .data,
      async digest(canvas) {
        const hash = await crypto.subtle.digest("SHA-256", qa.pixels(canvas));
        return [...new Uint8Array(hash)]
          .map((byte) => byte.toString(16).padStart(2, "0"))
          .join("");
      },
      /** A small copy, for comparing neighbouring frames. */
      small(canvas) {
        const copy = document.createElement("canvas");
        copy.width = 90;
        copy.height = Math.round((90 * canvas.height) / canvas.width);
        const c = copy.getContext("2d", { willReadFrequently: true });
        c.imageSmoothingQuality = "high";
        c.drawImage(canvas, 0, 0, copy.width, copy.height);
        return c.getImageData(0, 0, copy.width, copy.height).data;
      },
      difference(a, b) {
        let sum = 0;
        for (let i = 0; i < a.length; i += 4)
          sum +=
            Math.abs(a[i] - b[i]) +
            Math.abs(a[i + 1] - b[i + 1]) +
            Math.abs(a[i + 2] - b[i + 2]);
        return sum / ((a.length / 4) * 3);
      },
      brightness: (a) => {
        let sum = 0;
        for (let i = 0; i < a.length; i += 4) sum += a[i] + a[i + 1] + a[i + 2];
        return sum / ((a.length / 4) * 3);
      },
    });
  });

  // Exporting a film twice gives the same pixels. The export reuses map
  // pictures, so which one lies below a card depends on where drawing began;
  // the layers on top must be the same in any order and on any canvas.
  const repeated = await page.evaluate(async () => {
    const { filmState } = await import("/film-story.js"),
      { prepareFilmLayers, drawFilmLayers, releaseFilmLayers } =
        await import("/film-layers.js"),
      width = 540,
      height = 960,
      layers = async (plan, times) => {
        const canvas = document.createElement("canvas"),
          found = new Map();
        canvas.width = width;
        canvas.height = height;
        for (const time of times) {
          const state = filmState(plan, time, width, height),
            c = canvas.getContext("2d");
          await prepareFilmLayers(plan, state, {
            canvas,
            width,
            height,
            exact: true,
          });
          // Something uneven to blur and to shine through.
          c.fillStyle = "#d8e4dc";
          c.fillRect(0, 0, width, height);
          c.fillStyle = "#b05a4a";
          c.fillRect(width * 0.3, height * 0.2, width * 0.1, height * 0.6);
          drawFilmLayers(canvas, plan, state);
          found.set(time, await qa.digest(canvas));
        }
        releaseFilmLayers(canvas);
        return times.map((time) => found.get(time));
      },
      film = async (plan, times) => {
        const screen = qa.screen(width, height),
          found = [];
        for (const time of times) {
          await screen.draw(plan, time);
          found.push(await qa.digest(screen.canvas));
        }
        screen.close();
        return found;
      },
      results = [];
    for (const mediaStyle of ["full", "card", "polaroid"]) {
      const { plan } = qa.story({ mediaStyle }),
        cues = plan.film.cues,
        times = [
          (cues[1].start + cues[1].shown) / 2,
          (cues[1].shown + cues[1].leave) / 2,
          (cues[2].start + cues[2].shown) / 2,
          (cues[2].leave + cues[2].end) / 2,
          cues.find((cue) => cue.kind === "video").shown + 0.4,
        ];
      results.push({
        mediaStyle,
        forward: await layers(plan, times),
        backward: (await layers(plan, [...times].reverse())).reverse(),
        once: await film(plan, times),
        twice: await film(plan, times),
      });
    }
    return results;
  });
  for (const { mediaStyle, forward, backward, once, twice } of repeated) {
    assert.equal(new Set(forward).size, forward.length, mediaStyle);
    assert.equal(new Set(once).size, once.length, mediaStyle);
    assert.deepEqual(forward, backward, `${mediaStyle}: order matters`);
    assert.deepEqual(once, twice, `${mediaStyle}: a second film differs`);
  }
  console.log("PASS the same film gives the same frames, layers in any order");

  // The preview shows the export's frame: same state, layers and pixels.
  const preview = await page.evaluate(async () => {
    const { filmState } = await import("/film-story.js"),
      { requestRoadFrame, disposeRoadMap } = await import("/road-map.js"),
      { plan } = qa.story(),
      exported = qa.screen(540, 960),
      canvas = document.createElement("canvas");
    canvas.width = 540;
    canvas.height = 960;
    const cues = plan.film.cues,
      video = cues.find((cue) => cue.kind === "video"),
      results = [];
    for (const [time, covered] of [
      // While the map shows, the export's reused map picture is not the
      // preview's; state and layers still have to agree.
      [(cues[0].start + cues[0].shown) / 2, false],
      [(cues[0].shown + cues[0].leave) / 2, true],
      [(cues[2].start + cues[2].shown) / 2, true],
      [video.shown + 0.5, true],
    ]) {
      const state = requestRoadFrame(canvas, plan, time);
      for (let i = 0; i < 400; i++) {
        await new Promise((resolve) => setTimeout(resolve, 25));
        const shown = JSON.parse(canvas.dataset.filmMedia ?? "[]");
        if (shown.length && canvas.dataset.mapState === "ready") break;
      }
      // A video catches up with the moment asked for.
      await new Promise((resolve) => setTimeout(resolve, 300));
      await exported.draw(plan, time);
      results.push({
        covered,
        state:
          JSON.stringify({ ...state, day: 0, completedDays: 0, segment: 0 }) ===
          JSON.stringify({
            ...filmState(plan, time, 540, 960),
            day: 0,
            completedDays: 0,
            segment: 0,
          }),
        media: canvas.dataset.filmMedia,
        exported: exported.canvas.dataset.filmMedia,
        same: (await qa.digest(canvas)) === (await qa.digest(exported.canvas)),
      });
    }
    const asked = qa.source.videos.get("scene-video").asked;
    exported.close();
    disposeRoadMap(canvas);
    return { results, exact: asked.filter((frame) => frame.exact).length };
  });
  for (const { covered, state, media, exported, same } of preview.results) {
    assert.ok(state);
    assert.equal(media, exported);
    assert.ok(JSON.parse(media).length > 0);
    if (covered) assert.ok(same, "preview and export differ");
  }
  assert.ok(preview.exact > 0);
  console.log("PASS preview and export draw the same frames");

  // Every transition, for full pictures, cards and instant photos.
  const names = [
      "pin",
      "fade",
      "blur",
      "circle",
      "slide",
      "push",
      "wipe",
      "zoom",
      "cut",
    ],
    smoothness = [];
  for (const mediaStyle of ["full", "card", "polaroid"])
    for (const name of names) {
      const result = await page.evaluate(
        async ({ mediaStyle, name }) => {
          const { plan } = qa.story(
              {
                mediaStyle,
                mediaTransition: name,
                mediaBetween: ["pin", "circle"].includes(name) ? "fade" : name,
                mediaText: "none",
              },
              { only: [1, 2] },
            ),
            { cues } = plan.film,
            screen = qa.screen(270, 480),
            fps = 60,
            frames = [];
          let previous = null;
          for (
            let n = Math.floor((cues[0].start - 0.1) * fps);
            n <= (cues[1].end + 0.1) * fps;
            n++
          ) {
            const time = n / fps,
              // Between the changes there is little to see: every tenth frame.
              busy = cues.some(
                (cue) =>
                  (time > cue.start - 0.1 && time < cue.shown + 0.1) ||
                  (time > cue.leave - 0.1 && time < cue.end + 0.1),
              );
            if (!busy) {
              previous = null;
              continue;
            }
            await screen.draw(plan, time);
            const now = qa.small(screen.canvas);
            frames.push({
              time,
              change: previous && qa.difference(previous, now),
              brightness: qa.brightness(now),
              shown: JSON.parse(screen.canvas.dataset.filmMedia),
            });
            previous = now;
          }
          screen.close();
          return {
            frames,
            cues: cues.map(({ start, shown, leave, end }) => ({
              start,
              shown,
              leave,
              end,
            })),
          };
        },
        { mediaStyle, name },
      );
      const { frames, cues } = result,
        label = `${mediaStyle}/${name}`;
      assert.ok(
        frames.some((frame) => frame.shown.length > 0),
        label,
      );
      if (name === "cut") {
        for (const cue of cues) assert.equal(cue.start, cue.shown);
        continue;
      }
      let worst = 0;
      frames.forEach((frame, i) => {
        const before = frames[i - 1]?.change,
          after = frames[i + 1]?.change;
        if (!frame.change || before == null || after == null) return;
        // A jump is a frame that changes far more than both its neighbours.
        const ratio = frame.change / (Math.max(before, after) + 0.8);
        worst = Math.max(worst, ratio);
        assert.ok(
          ratio < 1.8,
          `${label}: jump of ${frame.change.toFixed(1)} between ${before.toFixed(1)} and ${after.toFixed(1)} at ${frame.time.toFixed(3)} s`,
        );
      });
      const levels = frames.map((frame) => frame.brightness);
      assert.ok(Math.min(...levels) > 45, `${label} has a black frame`);
      if (name === "fade" && mediaStyle === "full") {
        // No dip: a dissolve stays between the two pictures it joins.
        const between = frames.filter(
            (frame) =>
              frame.time >= cues[1].start && frame.time <= cues[1].shown,
          ),
          ends = [between[0].brightness, between.at(-1).brightness];
        for (const frame of between)
          assert.ok(
            frame.brightness > Math.min(...ends) - 1.5 &&
              frame.brightness < Math.max(...ends) + 1.5,
          );
      }
      smoothness.push(`${label} ${worst.toFixed(2)}`);
    }
  console.log(
    "PASS no jumps in any transition or style",
    smoothness.join(", "),
  );

  // Looks: how pictures of every shape lie in every frame.
  await mkdir("artifacts", { recursive: true });
  for (const [aspect, width, height] of [
    ["portrait", 540, 960],
    ["landscape", 960, 540],
    ["square", 540, 540],
  ]) {
    const look = await page.evaluate(
      async ({ aspect, width, height }) => {
        const sheet = document.createElement("canvas"),
          columns = 8,
          rows = [
            { mediaStyle: "full" },
            { mediaStyle: "full", mediaFit: "contain" },
            { mediaStyle: "card" },
            { mediaStyle: "polaroid" },
          ],
          w = width / 2,
          h = height / 2,
          screen = qa.screen(width, height),
          found = [];
        sheet.width = columns * w;
        sheet.height = rows.length * h;
        const c = sheet.getContext("2d");
        for (const [row, settings] of rows.entries()) {
          const { plan } = qa.story({ aspect, ...settings });
          for (const [column, cue] of plan.film.cues.entries()) {
            await screen.draw(plan, (cue.shown + cue.leave) / 2);
            c.drawImage(screen.canvas, column * w, row * h, w, h);
            found.push(
              ...JSON.parse(screen.canvas.dataset.filmMedia).map((shown) => ({
                ...shown,
                width,
                height,
              })),
            );
          }
        }
        screen.close();
        return { url: sheet.toDataURL("image/jpeg", 0.9), found };
      },
      { aspect, width, height },
    );
    assert.ok(look.found.length >= 32);
    for (const { style, rect, opacity } of look.found) {
      assert.equal(opacity, 1);
      if (style === "full")
        assert.deepEqual(rect, { x: 0, y: 0, width, height });
      else if (aspect === "portrait") {
        assert.ok(rect.y > height * 0.13, `${style} under Instagram's header`);
        assert.ok(rect.y + rect.height < height * 0.81);
      }
    }
    await writeFile(
      `artifacts/film-media-${aspect}.jpg`,
      Buffer.from(look.url.split(",")[1], "base64"),
    );
  }
  console.log("PASS full, contained, card and instant photos in every aspect");

  // The film's own opening and closing transition.
  const edges = await page.evaluate(async () => {
    const results = {},
      screen = qa.screen(270, 480);
    for (const kind of ["none", "black", "white", "blur"]) {
      const { plan } = qa.story(
          { filmStart: kind, filmEnd: kind },
          { items: { photos: 0, video: false } },
        ),
        levels = [];
      for (const time of [0, 0.2, 0.5, plan.film.duration - 1 / 30]) {
        await screen.draw(plan, time);
        levels.push(qa.brightness(qa.small(screen.canvas)));
      }
      results[kind] = levels;
    }
    screen.close();
    return results;
  });
  assert.equal(edges.black[0], 0);
  assert.equal(edges.black.at(-1), 0);
  assert.equal(edges.white[0], 255);
  assert.equal(edges.white.at(-1), 255);
  assert.ok(edges.black[1] > 20 && edges.black[1] < edges.black[2]);
  assert.ok(Math.abs(edges.blur[0] - edges.none[0]) < 6);
  console.log("PASS film start and end");

  // A real MP4, once without and once with photos and a video.
  const film = await page.evaluate(async () => {
    const { exportVideo } = await import("/renderer.js"),
      run = async (settings, options) => {
        const { project, plan } = qa.story(
            { duration: 6, resolution: 720, ...settings },
            options,
          ),
          started = performance.now(),
          result = await exportVideo(project, {});
        return {
          result,
          plan,
          seconds: (performance.now() - started) / 1000,
        };
      },
      plain = await run({}, { items: { photos: 0, video: false } }),
      full = await run({}, { items: { photos: 6 } }),
      asked = qa.source.videos.get("scene-video").asked,
      video = document.createElement("video");
    video.muted = true;
    video.src = URL.createObjectURL(full.result.blob);
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(Error("The film does not play"));
    });
    const cue = full.plan.film.cues[2],
      seen = [];
    for (const time of [(cue.shown + cue.leave) / 2, cue.end + 0.5]) {
      video.currentTime = time;
      await new Promise((resolve) =>
        video.addEventListener("seeked", resolve, { once: true }),
      );
      const canvas = document.createElement("canvas");
      canvas.width = full.result.width;
      canvas.height = full.result.height;
      canvas.getContext("2d").drawImage(video, 0, 0);
      seen.push(qa.small(canvas));
    }
    // What the MP4 shows is what the film's code draws for that moment.
    const screen = qa.screen(full.result.width, full.result.height),
      time = Math.round(((cue.shown + cue.leave) / 2) * 30) / 30;
    await screen.draw(full.plan, time);
    const drawn = qa.difference(qa.small(screen.canvas), seen[0]);
    screen.close();
    return {
      plain: { frames: plain.result.frames, seconds: plain.seconds },
      full: {
        frames: full.result.frames,
        seconds: full.seconds,
        duration: full.result.duration,
        planned: full.plan.film.duration,
        decoded: video.duration,
        bytes: full.result.blob.size,
      },
      drawn,
      exact: asked.every((frame) => frame.exact !== false),
      steps: asked.map((frame) => frame.seconds),
    };
  });
  assert.equal(film.plain.frames, 180);
  assert.equal(film.full.frames, Math.round(film.full.planned * 30));
  assert.ok(Math.abs(film.full.decoded - film.full.planned) < 0.05);
  assert.ok(film.drawn < 4, `decoded frame differs by ${film.drawn}`);
  assert.ok(film.exact, "an export asks for exact video frames only");
  // Real time: one frame of the film is one thirtieth of a second of video.
  const steps = film.steps.slice(1).map((time, i) => time - film.steps[i]);
  assert.ok(steps.length > 30);
  assert.ok(steps.every((step) => Math.abs(step - 1 / 30) < 1e-6));
  assert.ok(
    film.full.seconds < film.plain.seconds * 2.5 + 5,
    `photos slow the export down: ${JSON.stringify(film)}`,
  );
  console.log(
    "PASS export with photos and a video",
    JSON.stringify({ plain: film.plain, full: film.full }),
  );

  // Files that are gone, and files that turn out to be broken.
  const broken = await page.evaluate(async () => {
    const { exportVideo } = await import("/renderer.js"),
      gone = qa.story({}, { files: { missing: ["scene-1"] } }).plan,
      { project, plan } = qa.story(
        { duration: 6, resolution: 720 },
        { only: [0, 1], files: { broken: ["scene-1"] } },
      ),
      message = await exportVideo(project, {}).then(
        () => null,
        (error) => error.message,
      ),
      // The preview goes on without it and shows the map.
      { requestRoadFrame, disposeRoadMap } = await import("/road-map.js"),
      canvas = document.createElement("canvas"),
      cue = plan.film.cues.find((item) => item.id === "scene-1");
    canvas.width = 270;
    canvas.height = 480;
    requestRoadFrame(canvas, plan, (cue.shown + cue.leave) / 2);
    for (let i = 0; i < 400 && canvas.dataset.mapState !== "ready"; i++)
      await new Promise((resolve) => setTimeout(resolve, 25));
    requestRoadFrame(canvas, plan, (cue.shown + cue.leave) / 2);
    const shown = canvas.dataset.filmMedia,
      phase = canvas.dataset.filmPhase;
    disposeRoadMap(canvas);
    return {
      gone: gone.film.cues.map((item) => item.id),
      message,
      shown,
      phase,
    };
  });
  assert.ok(!broken.gone.includes("scene-1") && broken.gone.length === 7);
  assert.match(broken.message, /scene-1\.jpg/);
  assert.equal(broken.shown, "[]");
  assert.ok(broken.phase);
  console.log("PASS missing files are left out, broken ones are named");
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
