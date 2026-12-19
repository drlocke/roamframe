import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { mapStyle } from "../public/map-provider.js";

const publicFile = (relative) =>
  new URL(`../public/${relative}`, import.meta.url);
const provenance = JSON.parse(
  await readFile(publicFile("data/atlas-PROVENANCE.json"), "utf8"),
);
const expectedFeatures = {
  land: 11,
  roads: 56600,
  urban: 11878,
  rivers: 1454,
  lakes: 1355,
  places: 7342,
};

test("Clean atlas assets match their pinned provenance and contain only bounded static geography", async () => {
  assert.match(provenance.licence, /public domain.*attribution not required/i);
  assert.equal(
    provenance.terms,
    "https://www.naturalearthdata.com/about/terms-of-use/",
  );
  assert.match(provenance.sourceCommit, /^[a-f0-9]{40}$/);
  assert.equal(provenance.decimalPlaces, 4);
  assert.match(provenance.limitations, /not street-level/);
  for (const [name, expected] of Object.entries(expectedFeatures)) {
    const source = provenance.layers[name],
      data = await readFile(publicFile(`data/${source.file}`));
    assert.equal(source.file, `atlas-${name}.geojson`);
    assert.equal(data.length, source.bytes, name);
    assert.equal(
      createHash("sha256").update(data).digest("hex"),
      source.sha256,
      name,
    );
    assert(source.source.includes(`/${provenance.sourceCommit}/`));
    const layer = JSON.parse(data);
    assert.equal(layer.type, "FeatureCollection");
    assert.equal(layer.features.length, expected, name);
    assert.equal(layer.features.length, source.features, name);
    let vertices = 0;
    function coordinates(value) {
      assert(Array.isArray(value) && value.length > 0, name);
      if (typeof value[0] === "number") {
        assert.equal(value.length, 2, name);
        assert(value.every(Number.isFinite), name);
        assert(Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90, name);
        for (const number of value)
          assert(
            Math.abs(number * 10000 - Math.round(number * 10000)) < 0.00001,
            name,
          );
        vertices++;
      } else for (const child of value) coordinates(child);
    }
    for (const feature of layer.features) {
      assert.equal(feature.type, "Feature");
      assert.match(
        feature.geometry.type,
        /^(?:Multi)?(?:Point|LineString|Polygon)$/,
      );
      assert.equal(typeof feature.properties.name, "string");
      assert.doesNotMatch(feature.properties.name, /[^\x20-\x7E]/);
      assert(Number.isFinite(feature.properties.rank));
      assert(Number.isFinite(feature.properties.minzoom));
      assert(
        feature.properties.minzoom >= 0 && feature.properties.minzoom <= 10,
      );
      assert.equal(typeof feature.properties.kind, "string");
      coordinates(feature.geometry.coordinates);
    }
    assert(vertices >= expected, name);
  }
});

test("Atlas style refers to shipped geography and locally licensed glyphs", async () => {
  const style = mapStyle("road-clean");
  for (const source of Object.values(style.sources)) {
    const data = JSON.parse(await readFile(new URL(source.data), "utf8"));
    assert.equal(data.type, "FeatureCollection");
  }
  assert.match(style.glyphs, /\/fonts\/atlas\/\{fontstack\}\/\{range\}\.pbf$/);
  for (const [name, details] of Object.entries(provenance.fonts)) {
    const data = await readFile(publicFile(`fonts/atlas/${name}`));
    assert.equal(data.length, details.bytes, name);
    assert.equal(
      createHash("sha256").update(data).digest("hex"),
      details.sha256,
      name,
    );
  }
  const notice = await readFile(publicFile("fonts/atlas/NOTICE.txt"), "utf8");
  assert.match(notice, /Open Sans/);
  assert.match(notice, /Apache/);
});
