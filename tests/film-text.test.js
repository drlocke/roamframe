import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createProject, validateProject } from "../public/model.js";
import { prepareFilm, frameState } from "../public/film-plan.js";
import { countryName } from "../public/country-data.js";
import { odometerText } from "../public/trip-stats.js";
import { labelBox, LABEL_SIDES } from "../public/label-layout.js";
import {
  PLACE_LABEL_SIZE,
  placeKey,
  planPlaceLabels,
} from "../public/place-labels.js";
import {
  parsePlaceList,
  placeIndex,
  nameStops,
} from "../public/place-names.js";

const example = async () =>
  JSON.parse(
    await readFile(
      new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
      "utf8",
    ),
  ).project;

test("Country names follow the chosen language and fall back to English", () => {
  const germany = { name: "Germany", iso2: "DE" },
    bosnia = { name: "Bosnia and Herzegovina", iso2: "BA" },
    somaliland = { name: "Somaliland", iso2: null };
  assert.equal(countryName(germany), "Germany");
  assert.equal(countryName(bosnia, "en"), "Bosnia & Herzegovina");
  assert.equal(countryName(germany, "de"), "Deutschland");
  assert.equal(countryName(bosnia, "de"), "Bosnien und Herzegowina");
  assert.equal(countryName(germany, "pt-BR"), "Alemanha");
  assert.equal(countryName({ name: "Kosovo", iso2: "XK" }, "de"), "Kosovo");
  assert.equal(countryName(somaliland, "de"), "Somaliland");
});

test("New film settings have defaults, strict values and older backups gain them", () => {
  const project = createProject([], "Test");
  assert.equal(project.settings.countryLanguage, "en");
  assert.equal(project.settings.camera, "smooth");
  assert.equal(project.settings.clearLabels, true);
  assert.equal(project.settings.showOdometer, false);
  assert.equal(project.settings.countryFill, false);
  const backup = structuredClone(project);
  for (const key of [
    "countryLanguage",
    "camera",
    "clearLabels",
    "showOdometer",
    "countryFill",
  ])
    delete backup.settings[key];
  assert.deepEqual(validateProject(backup).settings, project.settings);
  assert.equal(
    validateProject({ ...project, settings: { ...project.settings, fps: 60 } })
      .settings.fps,
    60,
  );
  for (const [key, value] of [
    ["countryLanguage", "fr"],
    ["camera", "shaky"],
    ["clearLabels", "yes"],
    ["showOdometer", 1],
    ["countryFill", "yes"],
    ["fps", 50],
  ])
    assert.throws(() =>
      validateProject({
        ...project,
        settings: { ...project.settings, [key]: value },
      }),
    );
});

test("The counter shows the day's date and the distance driven so far", async () => {
  const project = await example();
  project.settings.duration = 8;
  const plan = prepareFilm(project),
    start = frameState(plan, 0),
    end = frameState(plan, plan.duration),
    total = Math.round(plan.days.reduce((sum, day) => sum + day.distanceKm, 0));
  assert.equal(odometerText(plan, start), "Sep 1 · 0 km");
  assert.equal(
    odometerText(plan, end),
    `Sep 4 · ${total.toLocaleString("en")} km`,
  );
  project.settings.countryLanguage = "de";
  project.settings.units = "mi";
  const german = prepareFilm(project);
  assert.match(
    odometerText(german, frameState(german, 0)),
    /^1\. Sept?\. · 0 mi$/,
  );
  project.settings.countryLanguage = "pt-BR";
  const portuguese = prepareFilm(project);
  assert.match(
    odometerText(portuguese, frameState(portuguese, 0)),
    /^1 de set\.? · 0 mi$/,
  );
  let previous = -1;
  for (let t = 0; t <= plan.duration; t += 0.25) {
    const km = Number(
      odometerText(plan, frameState(plan, t))
        .split(" · ")[1]
        .replace(/\D/g, ""),
    );
    assert(km >= previous, "The counter never runs backwards");
    previous = km;
  }
});

test("Names take every side around their marker at a fixed distance", () => {
  const point = { x: 500, y: 800 },
    boxes = LABEL_SIDES.map((side) =>
      labelBox(point, 120, 1080, { side, fontSize: 20 }),
    );
  for (const box of boxes) {
    assert(box.width === 120 && box.height === 25);
    // No box covers the marker itself.
    assert(
      !(
        point.x > box.x + 1 &&
        point.x < box.x + box.width - 1 &&
        point.y > box.y + 1 &&
        point.y < box.y + box.height - 1
      ),
    );
  }
  const [right, left, above, below] = boxes;
  assert(right.x > point.x && left.x + left.width < point.x);
  assert(above.y + above.height < point.y && below.y > point.y);
});

/** A road that runs east from A, bends at the town and leaves to the south
 * east, so a name to the east would sit on the departing road. */
function bendProject() {
  const points = [
    ...Array.from({ length: 40 }, (_, i) => [8 + i * 0.01, 48]),
    ...Array.from({ length: 40 }, (_, i) => [8.4 + i * 0.008, 48 - i * 0.004]),
  ];
  const trace = points.map(([lng, lat], i) => ({
    lat,
    lng,
    time: new Date(Date.UTC(2026, 8, 1, 8, i)).toISOString(),
  }));
  const project = createProject(
    [
      {
        date: "2026-09-01",
        included: true,
        title: "A bend",
        caption: "",
        trace,
        stops: [0, 40, 79].map((i, n) => ({
          id: `stop-${n}`,
          name: ["Start", "Bendtown", "Finish"][n],
          lat: trace[i].lat,
          lng: trace[i].lng,
          arrival: trace[i].time,
          durationMinutes: 60,
          include: true,
        })),
      },
    ],
    "Bend",
  );
  project.settings.duration = 8;
  return project;
}

test("Planned name sides avoid the drawn route and stay fixed", () => {
  const plan = prepareFilm(bendProject()),
    options = {
      width: plan.motion.width,
      height: plan.motion.height,
      measure: (text) => text.length * 1080 * PLACE_LABEL_SIZE * 0.55,
    },
    planned = planPlaceLabels(plan, options),
    eastOnly = planPlaceLabels(plan, {
      ...options,
      candidates: () => ["right"],
    });
  const town = plan.days[0].storyStops.find((s) => s.stop.name === "Bendtown");
  assert(planned.has(placeKey(town.stop)));
  assert.notEqual(planned.get(placeKey(town.stop)), "right");
  assert(planned.cost < eastOnly.cost * 0.5);
  assert.deepEqual(planPlaceLabels(plan, options), planned);
});

test("Offline naming prefers a town over a closer hamlet within reach", () => {
  const places = parsePlaceList(
    [
      "Cadaqués\t42.2888\t3.2779\t3.47",
      "Portlligat\t42.3542\t3.2058\t2.10",
      "Broken\tx\t18\t3",
      "",
    ].join("\n"),
  );
  assert.equal(places.length, 2);
  const index = placeIndex(places);
  // A hamlet right beside the stop wins over a town 8 km away.
  assert.equal(index.nearest({ lat: 42.3547, lng: 3.2063 }).name, "Portlligat");
  // Within a few kilometres the town wins over a closer hamlet.
  assert.equal(index.nearest({ lat: 42.32, lng: 3.245 }).name, "Cadaqués");
  assert.equal(index.nearest({ lat: 42.295, lng: 3.27 }).name, "Cadaqués");
  assert.equal(index.nearest({ lat: 43.4, lng: 3.2 }), null);
  const { days, renamed } = nameStops(
    [{ stops: [{ name: "Stop · 42.295, 3.27", lat: 42.295, lng: 3.27 }] }],
    index,
  );
  assert.equal(renamed, 1);
  assert.equal(days[0].stops[0].name, "Cadaqués");
});
