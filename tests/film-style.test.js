import test from "node:test";
import assert from "node:assert/strict";
import { vehicleLength, storyInsets } from "../public/film-style.js";

test("The overview car shrinks with the map instead of obscuring the route", () => {
  const wide = vehicleLength({ vehicleZoom: 5 }, 1080, 1920),
    close = vehicleLength({ vehicleZoom: 13.2 }, 1080, 1920);
  assert.ok(wide >= 24 && wide <= 30);
  assert.ok(close >= 105 && close <= 125);
  assert.ok(close / wide >= 3.5);
  let previous = 0;
  for (let zoom = 3; zoom <= 17; zoom += 0.05) {
    const length = vehicleLength({ vehicleZoom: zoom }, 1080, 1920);
    assert.ok(length >= previous - 1e-8);
    assert.ok(length <= 125);
    previous = length;
  }
});
test("Vehicle sizing is consistent between preview and exported aspect ratios", () => {
  for (const [width, height] of [
    [540, 960],
    [720, 1280],
    [1080, 1920],
    [1920, 1080],
    [1080, 1080],
  ]) {
    const short = Math.min(width, height),
      zoom = 10 + Math.log2(short / 1080);
    assert.ok(
      Math.abs(
        vehicleLength({ zoom }, width, height) / short -
          vehicleLength({ vehicleZoom: 10 }, 1080, 1920) / 1080,
      ) < 1e-9,
    );
  }
});
test("Optional text stays inside the Story while credits sit at the bottom edge", () => {
  const inset = storyInsets(1080, 1920);
  assert.ok(inset.x >= 64);
  assert.ok(inset.top >= 230);
  assert.ok(inset.caption < inset.credit - 100);
  assert.ok(inset.credit > 1920 - 12 && inset.credit < 1920 - 5);
});
