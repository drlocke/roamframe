import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  parseCountryDataset,
  pointInCountry,
  countryRings,
  countryBounds,
} from "../public/country-data.js";
const bytes = await readFile(
  new URL("../public/data/countries.geojson", import.meta.url),
);
const data = JSON.parse(bytes),
  { countries, flagRects } = parseCountryDataset(data);
const byId = (id) => countries.find((country) => country.id === id);

test("Global context is bounded, keeps real interior anchors and includes correct Pyrenean geography", () => {
  assert.equal(countries.length, 242);
  assert(bytes.length < 1.5 * 1024 * 1024);
  assert.equal(new Set(countries.map((c) => c.id)).size, countries.length);
  for (const country of countries)
    assert(pointInCountry(country.label, country), country.name);
  assert(pointInCountry({ lat: 42.5063, lng: 1.5218 }, byId("ad")));
  assert(!pointInCountry({ lat: 42.5063, lng: 1.5218 }, byId("es")));
  assert(pointInCountry({ lat: 44.8378, lng: -0.5792 }, byId("fr")));
  assert(pointInCountry({ lat: 43.6045, lng: 1.4442 }, byId("fr")));
  assert(pointInCountry({ lat: 41.3874, lng: 2.1686 }, byId("es")));
  assert(pointInCountry({ lat: 39.4699, lng: -0.3763 }, byId("es")));
  assert.equal(byId("fr").iso2, "FR");
  assert.equal(byId("ru").iso2, "RU");
});
test("Polygon holes and date-line islands do not become false countries across the map", () => {
  const shape = {
    type: "Polygon",
    coordinates: [
      [
        [179, -2],
        [-179, -2],
        [-179, 2],
        [179, 2],
        [179, -2],
      ],
      [
        [179.5, -0.5],
        [-179.5, -0.5],
        [-179.5, 0.5],
        [179.5, 0.5],
        [179.5, -0.5],
      ],
    ],
  };
  assert(pointInCountry({ lat: 1, lng: 180 }, shape));
  assert(pointInCountry({ lat: 1, lng: -180 }, shape));
  assert(!pointInCountry({ lat: 0, lng: 180 }, shape));
  assert(!pointInCountry({ lat: 1, lng: 0 }, shape));
  const fiji = byId("fj"),
    bounds = countryBounds(fiji, 178);
  assert(bounds.maxLng - bounds.minLng < 10);
  for (const ring of countryRings(fiji, 178))
    for (let i = 1; i < ring.length; i++)
      assert(Math.abs(ring[i][0] - ring[i - 1][0]) < 180);
  assert(pointInCountry(fiji.label, fiji));
});
test("Flags use one global atlas with correct local rectangles and retained source licensing", async () => {
  assert.equal(data.meta.flags.url, "/data/flags-atlas.png");
  const atlas = await readFile(
    new URL("../public/data/flags-atlas.png", import.meta.url),
  );
  assert.equal(atlas.readUInt32BE(16), data.meta.flags.width);
  assert.equal(atlas.readUInt32BE(20), data.meta.flags.height);
  assert.equal(Object.keys(flagRects).length, 257);
  for (const id of [
    "de",
    "at",
    "si",
    "rs",
    "gr",
    "mk",
    "hr",
    "fr",
    "ru",
    "us",
    "au",
    "jp",
  ]) {
    assert.equal(byId(id).flag, id);
    assert.equal(flagRects[id].length, 4);
  }
  const code = await readFile(
    new URL("../public/country-data.js", import.meta.url),
    "utf8",
  );
  assert(!code.includes("/flags/"));
  assert(!/https?:/.test(code));
  assert.match(
    await readFile(
      new URL("../public/data/flags-LICENSE.txt", import.meta.url),
      "utf8",
    ),
    /MIT License/,
  );
  const provenance = JSON.parse(
    await readFile(
      new URL("../public/data/countries-PROVENANCE.json", import.meta.url),
    ),
  );
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    provenance.output.sha256,
  );
  assert.equal(
    createHash("sha256").update(atlas).digest("hex"),
    provenance.output.atlasSha256,
  );
});
test("Corrupt or unbounded public context data is rejected before drawing", () => {
  for (const mutate of [
    (p) => p.features.push(p.features[0]),
    (p) => (p.features[0].properties.label = { lat: 0, lng: 0 }),
    (p) => (p.features[0].geometry.coordinates = null),
    (p) => (p.meta.flags.url = "https://example.invalid/flag.png"),
    (p) => (p.meta.flags.rects.de = [0, 0, 9999, 45]),
  ]) {
    const bad = structuredClone(data);
    mutate(bad);
    assert.throws(() => parseCountryDataset(bad));
  }
});
