import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createProject, validateProject } from "../public/model.js";
import {
  prepareFilm,
  frameState,
  mercatorProject,
} from "../public/film-plan.js";
import { parseAtlasPlaces, planTownLabels } from "../public/town-labels.js";
import { townBox } from "../public/town-labels.js";

const angle = (a, b) => {
  const d = (((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI);
  return Math.abs(d - Math.PI);
};

/** A mountain drive: three long, slightly wobbly legs joined by hairpin
 * bends that turn the road around within a few hundred metres. */
function hairpins(carHeading) {
  const trace = [],
    start = Date.UTC(2026, 8, 1, 8),
    push = (lat, lng) =>
      trace.push({
        lat,
        lng,
        time: new Date(start + trace.length * 30000).toISOString(),
      });
  let lat = 47,
    lng = 11;
  for (let leg = 0; leg < 3; leg++) {
    const east = leg % 2 ? -1 : 1;
    for (let i = 0; i < 60; i++) {
      lng += east * 0.004;
      push(lat + (i % 2 ? 0.0002 : -0.0002), lng);
    }
    if (leg === 2) break;
    // A hairpin of radius 0.003° turning the road around to the north.
    const centerLat = lat + 0.003;
    for (let k = 1; k <= 8; k++) {
      const a = -Math.PI / 2 + (k / 8) * Math.PI;
      push(centerLat + Math.sin(a) * 0.003, lng + east * Math.cos(a) * 0.004);
    }
    lat = centerLat + 0.003;
  }
  const stop = (id, point) => ({
    id,
    name: id,
    lat: point.lat,
    lng: point.lng,
    arrival: point.time,
    durationMinutes: 60,
    include: true,
  });
  const project = createProject([
    {
      date: "2026-09-01",
      included: true,
      title: "",
      caption: "",
      trace,
      stops: [stop("Start", trace[0]), stop("End", trace.at(-1))],
      activities: [],
    },
  ]);
  Object.assign(project.settings, { duration: 10, carHeading });
  return validateProject(project);
}
/** The route's direction a little ahead of the car. */
function routeDirection(state) {
  const day = state.day,
    a = day.coordinates[state.sampleIndex],
    b =
      day.coordinates[
        Math.min(day.coordinates.length - 1, state.nextIndex + 3)
      ],
    pa = mercatorProject({ lng: a[0], lat: a[1] }),
    pb = mercatorProject({ lng: b[0], lat: b[1] });
  return Math.atan2(pb.y - pa.y, pb.x - pa.x);
}

test("The car always faces forward along its route, at every steering setting", () => {
  for (const heading of [0, 30, 70, 100]) {
    const plan = prepareFilm(hairpins(heading));
    let worst = 0,
      backwards = 0;
    for (let t = 0; t <= plan.duration; t += 1 / 60) {
      const state = frameState(plan, t);
      if (state.phase !== "travel" || state.routeProgress < 0.03) continue;
      if (state.routeProgress > 0.97) continue;
      const off = angle(state.bearing, routeDirection(state));
      worst = Math.max(worst, off);
      if (off > Math.PI / 2) backwards += 1 / 60;
    }
    assert(worst < Math.PI * 0.6, `steering ${heading}: ${worst}`);
    assert.equal(backwards, 0, `steering ${heading} points backwards`);
  }
});

test("Higher steering follows the road more closely; 0 points at the next stop", () => {
  const deviation = (heading) => {
    const plan = prepareFilm(hairpins(heading));
    let sum = 0,
      n = 0;
    for (let t = 0; t <= plan.duration; t += 1 / 30) {
      const state = frameState(plan, t);
      if (state.phase !== "travel") continue;
      sum += angle(state.bearing, routeDirection(state));
      n++;
    }
    return sum / n;
  };
  assert(deviation(100) < deviation(30));
  const plan = prepareFilm(hairpins(0)),
    // On the first leg the destination lies ahead of the car.
    state = frameState(plan, plan.intro + plan.movement * 0.15),
    car = mercatorProject(state.position),
    end = mercatorProject(state.upcomingStop),
    toStop = Math.atan2(end.y - car.y, end.x - car.x);
  assert(angle(state.bearing, toStop) < 0.2);
});

test("Atlas town names sit off the route at full strength and never move", async () => {
  const project = JSON.parse(
      await readFile(
        new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
      ),
    ).project,
    places = parseAtlasPlaces(
      JSON.parse(
        await readFile(
          new URL("../public/data/atlas-places.geojson", import.meta.url),
        ),
      ),
    ),
    plan = prepareFilm({
      ...project,
      settings: { ...project.settings, duration: 15 },
    }),
    context = {
      font: "",
      measureText(text) {
        return {
          width: text.length * Number(/([\d.]+)px/.exec(this.font)[1]) * 0.55,
        };
      },
    },
    width = 1080,
    height = 1920,
    towns = planTownLabels(plan, places, { width, height, context });
  const names = towns.labels.map((label) => label.name);
  assert(names.includes("Agen"), "the drive passes Agen");
  for (const stop of ["Toulouse", "Andorra la Vella", "Barcelona", "Valencia"])
    assert(!names.includes(stop), `${stop} is named by its stop`);
  assert.equal(new Set(names).size, names.length);
  const route = plan.days.flatMap((day) =>
    day.coordinates.map(([lng, lat]) => mercatorProject({ lng, lat })),
  );
  for (const label of towns.labels)
    for (let i = 0; i < label.opacity.length; i++) {
      if (label.opacity[i] < 0.99) continue;
      const state = frameState(plan, i * towns.step, width, height),
        center = mercatorProject(state.center),
        scale = 2 ** state.zoom,
        at = (p) => ({
          x: width / 2 + (p.x - center.x) * scale,
          y: height / 2 + (p.y - center.y) * scale,
        }),
        unit = Math.min(width, height);
      context.font = `500 ${unit * 0.0155 * towns.scale}px Arial`;
      const box = townBox(
        at(mercatorProject(label)),
        context.measureText(label.name).width,
        unit,
        label.placement,
        towns.scale,
      );
      for (let k = 1; k < route.length; k++) {
        const a = at(route[k - 1]),
          b = at(route[k]);
        // Points along each route segment stay outside the name's box.
        for (let f = 0; f <= 1; f += 0.25) {
          const x = a.x + (b.x - a.x) * f,
            y = a.y + (b.y - a.y) * f;
          assert(
            !(
              x > box.x &&
              x < box.x + box.width &&
              y > box.y &&
              y < box.y + box.height
            ),
            `${label.name} is crossed by the route`,
          );
        }
      }
    }
});
