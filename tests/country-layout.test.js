import test from "node:test";
import assert from "node:assert/strict";
import { routeObstacleIndex } from "../public/country-layout.js";

const viewport = { width: 1080, height: 1920 };

test("A route crossing a country name blocks it even when neither GPS endpoint is near the label", () => {
  const route = routeObstacleIndex(
    [
      [
        { x: -1000, y: 600 },
        { x: 2500, y: 600 },
      ],
    ],
    { ...viewport, padding: 24 },
  );
  assert(route.intersects({ x: 420, y: 590, width: 160, height: 30 }));
  assert(
    route.intersects({ x: 420, y: 624, width: 160, height: 30 }),
    "clearance touches the route",
  );
  assert(route.rectIsClear({ x: 420, y: 625, width: 160, height: 30 }));
});

test("Diagonal turns and grid corners retain a clear buffer around the route", () => {
  const route = routeObstacleIndex(
    [
      [
        [0, 0],
        [512, 512],
        [900, 512],
      ],
    ],
    { ...viewport, padding: 20 },
  );
  for (const n of [64, 128, 256, 448])
    assert(route.intersects({ x: n - 5, y: n - 5, width: 10, height: 10 }));
  assert(route.intersects({ x: 520, y: 520, width: 20, height: 10 }));
  assert(route.rectIsClear({ x: 700, y: 560, width: 80, height: 20 }));
});

test("Far-away route samples cannot create huge grids, and invalid samples do not invent a connecting road", () => {
  const route = routeObstacleIndex(
    [
      [
        [-1e9, -1e9],
        [1e9, 1e9],
      ],
    ],
    { width: 512, height: 512, padding: 24 },
  );
  assert(route.intersects({ x: 240, y: 240, width: 30, height: 30 }));
  assert(route.cellCount < 200);
  const broken = routeObstacleIndex(
    [[[20, 100], [100, 100], null, [900, 100], [1000, 100]]],
    { ...viewport, padding: 10 },
  );
  assert(broken.rectIsClear({ x: 400, y: 90, width: 200, height: 20 }));
  assert(broken.intersects({ x: 950, y: 90, width: 20, height: 20 }));
});

test("Large dense routes remain a bounded viewport index", () => {
  const path = Array.from({ length: 30000 }, (_, i) => ({
    x: i * 0.04 - 100,
    y: 700 + Math.sin(i * 0.001) * 60,
  }));
  const route = routeObstacleIndex([path], { ...viewport, padding: 24 });
  assert(route.segmentCount > 25000);
  assert(route.cellCount < 150);
  assert(!route.rectIsClear({ x: 300, y: 690, width: 80, height: 25 }));
  assert(route.rectIsClear({ x: 300, y: 300, width: 80, height: 25 }));
});
