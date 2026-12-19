import test from "node:test";
import assert from "node:assert/strict";
import {
  mapStyle,
  mapCredits,
  MAP_CREDITS,
  SATELLITE_CREDITS,
  CLEAN_SATELLITE_TILES,
  isSatelliteStyle,
  satelliteInfo,
  exportCredits,
  creditLines,
} from "../public/map-provider.js";

test("Satellite explicitly uses the freely licensed historical 2016 layer and bounded raster detail", () => {
  const style = mapStyle("satellite");
  assert.equal(style.version, 8);
  assert.equal(style.metadata["roamframe:imagery-year"], 2016);
  assert.equal(style.metadata["roamframe:licence"], "CC BY 4.0");
  assert.match(
    style.sources.satellite.tiles[0],
    /s2cloudless_3857\/default\/GoogleMapsCompatible\/\{z\}\/\{y\}\/\{x\}\.jpg$/,
  );
  assert.equal(style.sources.satellite.tileSize, 256);
  assert.equal(style.sources.satellite.maxzoom, 14);
  assert.equal(style.sources.satellite.attribution, SATELLITE_CREDITS);
  assert.equal(mapStyle("night"), "https://tiles.openfreemap.org/styles/dark");
});
test("Clean satellite is an explicit historical public-domain Landsat choice", () => {
  const style = mapStyle("satellite-clean"),
    info = satelliteInfo("satellite-clean");
  assert.equal(style.metadata["roamframe:imagery-year"], 2000);
  assert.equal(style.metadata["roamframe:resolution-metres"], 30);
  assert.equal(
    style.metadata["roamframe:licence"],
    "Public domain (Landsat data)",
  );
  assert.equal(style.sources.satellite.tileSize, 256);
  assert.equal(style.sources.satellite.maxzoom, 12);
  assert.deepEqual(style.sources.satellite.tiles, [CLEAN_SATELLITE_TILES]);
  assert.match(
    CLEAN_SATELLITE_TILES,
    /gibs\.earthdata\.nasa\.gov\/.*\/2000-12-01\/GoogleMapsCompatible_Level12\/\{z\}\/\{y\}\/\{x\}\.jpeg$/,
  );
  assert.equal(mapCredits("satellite-clean"), "");
  assert.match(exportCredits("satellite-clean"), /NASA\/USGS Landsat GWELD/);
  assert.match(exportCredits("satellite-clean"), /public domain/);
  assert.match(info.hint, /Older and less detailed/);
  assert.match(info.hint, /excludes Antarctica/);
  assert.equal(isSatelliteStyle("satellite-clean"), true);
  assert.equal(isSatelliteStyle("satellite"), true);
  assert.equal(isSatelliteStyle("comic"), false);
  assert.equal(satelliteInfo("comic"), null);
  // Adding the clean option never reinterprets an old EOX project.
  assert.equal(satelliteInfo("satellite").year, 2016);
  assert.equal(mapCredits("satellite"), SATELLITE_CREDITS);
  assert.match(exportCredits("comic"), /openstreetmap\.org\/copyright/);
});
test("Bottom credit wrapping preserves every required provider word", () => {
  assert.equal(mapCredits("comic"), MAP_CREDITS);
  assert.equal(mapCredits("satellite"), SATELLITE_CREDITS);
  for (const width of [150, 300, 700, 1080]) {
    const rows = creditLines(SATELLITE_CREDITS, (s) => s.length * 8, width);
    assert.equal(rows.join(" "), SATELLITE_CREDITS);
    assert.ok(
      rows.every((line) => line.length * 8 <= width || !line.includes(" ")),
    );
  }
});

test("Clean road atlas has only local public-domain data and no on-video source text", () => {
  const style = mapStyle("road-clean");
  assert.equal(typeof style, "object");
  assert.equal(style.version, 8);
  assert.equal(mapCredits("road-clean"), "");
  assert.equal(isSatelliteStyle("road-clean"), false);
  assert.equal(satelliteInfo("road-clean"), null);
  assert.match(exportCredits("road-clean"), /Natural Earth/);
  assert.match(exportCredits("road-clean"), /public[ -]domain/i);
  assert.doesNotMatch(
    JSON.stringify(style),
    /openfreemap|openmaptiles|openstreetmap|eox|gibs\.earthdata/i,
  );
  const sources = Object.values(style.sources);
  assert(sources.length >= 2, "Clean atlas needs geographic land and roads");
  for (const source of sources) {
    assert.equal(source.type, "geojson");
    assert.match(source.data, /\/data\/(?:atlas-[a-z-]+|countries)\.geojson$/);
  }
  // Glyphs come from this installation, beside the app modules.
  if (style.glyphs)
    assert(
      style.glyphs.startsWith(new URL("../public/", import.meta.url).href),
    );
  assert(style.layers.some((layer) => layer.type === "fill"));
  assert(style.layers.some((layer) => layer.type === "line"));
  assert(style.layers.some((layer) => layer.type === "symbol"));
  // Existing detailed map styles still identify their licensed sources.
  for (const legacy of ["comic", "postcard", "night"])
    assert.equal(mapCredits(legacy), MAP_CREDITS);
});
