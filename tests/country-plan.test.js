import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  prepareFilm,
  frameState,
  mercatorProject,
} from "../public/film-plan.js";
import { parseCountryDataset } from "../public/country-data.js";
import { planCountryLabels } from "../public/country-context.js";
import { areasAt, titleAreas } from "../public/film-titles.js";

const assets = parseCountryDataset(
  JSON.parse(
    await readFile(
      new URL("../public/data/countries.geojson", import.meta.url),
    ),
  ),
);
const example = JSON.parse(
  await readFile(
    new URL("../public/examples/bordeaux-valencia.json", import.meta.url),
  ),
).project;
/** Text widths close to Arial's, without a browser. */
const context = {
  font: "",
  measureText(text) {
    return {
      width: text.length * Number(/([\d.]+)px/.exec(this.font)[1]) * 0.55,
    };
  },
};

function plan(settings = {}) {
  return prepareFilm({
    ...example,
    settings: { ...example.settings, duration: 15, ...settings },
  });
}

/** Whether segment a-b passes through the rectangle. */
function crosses(a, b, r) {
  let t0 = 0,
    t1 = 1;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  for (const [p, q] of [
    [-dx, a.x - r.x],
    [dx, r.x + r.width - a.x],
    [-dy, a.y - r.y],
    [dy, r.y + r.height - a.y],
  ]) {
    if (p === 0) {
      if (q < 0) return false;
    } else if (p < 0) t0 = Math.max(t0, q / p);
    else t1 = Math.min(t1, q / p);
    if (t0 > t1) return false;
  }
  return true;
}

test("Country names keep one place for the whole film and fade instead of moving", () => {
  const film = plan({ countryLanguage: "de" }),
    width = 1080,
    height = 1920,
    u = 1080,
    result = planCountryLabels(film, assets, {
      width,
      height,
      context,
      language: "de",
    });
  const names = result.labels.map((label) => label.name);
  for (const name of ["Frankreich", "Spanien"])
    assert(names.includes(name), `${name} is named somewhere in the film`);
  assert.equal(
    new Set(result.labels.map((label) => label.id)).size,
    names.length,
  );
  const route = film.days.flatMap((day) =>
    day.coordinates.map(([lng, lat]) => mercatorProject({ lng, lat })),
  );
  for (const label of result.labels) {
    assert(label.anchor && Number.isFinite(label.anchor.lat));
    for (let i = 0; i < label.opacity.length; i++) {
      const value = label.opacity[i];
      assert(value >= 0 && value <= 1);
      if (i)
        assert(
          Math.abs(value - label.opacity[i - 1]) <=
            (result.step / 0.3) * 1.5 + 1e-6,
          `${label.name} fades rather than pops`,
        );
      if (value < 0.99) continue;
      // At full strength the name lies inside the frame and off the route.
      const state = frameState(film, i * result.step, width, height),
        scale = 2 ** state.zoom,
        center = mercatorProject(state.center),
        anchor = mercatorProject(label.anchor),
        x = width / 2 + (anchor.x - center.x) * scale,
        y = height / 2 + (anchor.y - center.y) * scale;
      // Spaced capitals, the default country lettering.
      context.font = `600 ${u * 0.0165}px Arial`;
      assert.equal(label.text, label.name.toLocaleUpperCase("de"));
      const boxWidth =
          context.measureText(label.text).width +
          (label.flag ? u * 0.035 : 0) +
          u * 0.008,
        rect = {
          x: x - boxWidth / 2,
          y: y - u * 0.018,
          width: boxWidth,
          height: u * 0.036,
        };
      assert(rect.x >= 0 && rect.x + rect.width <= width);
      for (let k = 1; k < route.length; k++) {
        const a = route[k - 1],
          b = route[k],
          p = {
            x: width / 2 + (a.x - center.x) * scale,
            y: height / 2 + (a.y - center.y) * scale,
          },
          q = {
            x: width / 2 + (b.x - center.x) * scale,
            y: height / 2 + (b.y - center.y) * scale,
          };
        if (Math.hypot(q.x - p.x, q.y - p.y) > 2000) continue;
        assert(!crosses(p, q, rect), `${label.name} stays off the route`);
      }
    }
  }
  assert.deepEqual(
    planCountryLabels(film, assets, { width, height, context, language: "de" }),
    result,
  );
});

test("Without flags every name is planned as plain text", () => {
  const result = planCountryLabels(plan(), assets, {
    width: 1080,
    height: 1920,
    context,
    flags: false,
  });
  assert(result.labels.length >= 2);
  assert(result.labels.every((label) => label.flag === null));
});

test("Country names keep clear of the day cards", () => {
  // The example stretched to twice its length, seen from further away.
  const far = JSON.parse(JSON.stringify(example.days), (key, value) =>
      typeof value?.lat === "number"
        ? {
            ...value,
            lat: 50 + (value.lat - 44.84) * 2,
            lng: 2 + (value.lng + 0.58) * 2,
          }
        : value,
    ),
    film = prepareFilm({
      ...example,
      days: far.map((day, i) => ({
        ...day,
        title: `${i + 1} long mornings and even longer evenings by the sea`,
      })),
      settings: {
        ...example.settings,
        duration: 15,
        dayCards: "title",
        showCaptions: false,
      },
    }),
    width = 1080,
    height = 1920,
    areas = titleAreas(context, film, width, height),
    { labels, step } = planCountryLabels(film, assets, {
      width,
      height,
      context,
      language: "en",
    });
  assert.equal(areas.length, film.days.length);
  let named = 0;
  for (const label of labels) {
    context.font = `600 ${width * 0.0165}px Arial`;
    const wide =
        context.measureText(label.text).width +
        (label.flag ? width * 0.035 : 0) +
        width * 0.008,
      tall = width * 0.029;
    label.opacity.forEach((value, i) => {
      if (!value) return;
      named++;
      const state = frameState(film, i * step, width, height),
        scale = 2 ** state.zoom,
        center = mercatorProject(state.center),
        anchor = mercatorProject(label.anchor),
        x = width / 2 + (anchor.x - center.x) * scale,
        y = height / 2 + (anchor.y - center.y) * scale;
      for (const area of areasAt(areas, i * step))
        assert(
          x + wide / 2 <= area.x ||
            x - wide / 2 >= area.x + area.width ||
            y + tall / 2 <= area.y ||
            y - tall / 2 >= area.y + area.height,
          `${label.name} at ${(i * step).toFixed(2)} s`,
        );
    });
  }
  assert(named > 0);
});
