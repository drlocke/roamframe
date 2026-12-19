import test from "node:test";
import assert from "node:assert/strict";
import { mercatorProject } from "../public/film-plan.js";
import {
  clipRouteSegment,
  clipRoute,
  routeViewport,
} from "../public/route-clip.js";
const box = { minX: 0, minY: 0, maxX: 10, maxY: 10 };

test("Segment clipping preserves exact crossing points and direction", () => {
  const forward = clipRouteSegment({ x: -5, y: 2 }, { x: 15, y: 8 }, box);
  assert.deepEqual(forward, {
    start: { x: 0, y: 3.5 },
    end: { x: 10, y: 6.5 },
    t0: 0.25,
    t1: 0.75,
  });
  const reverse = clipRouteSegment({ x: 15, y: 8 }, { x: -5, y: 2 }, box);
  assert.deepEqual(reverse.start, forward.end);
  assert.deepEqual(reverse.end, forward.start);
  assert.equal(clipRouteSegment({ x: -1, y: -5 }, { x: -1, y: 15 }, box), null);
  assert.equal(clipRouteSegment({ x: 2, y: 11 }, { x: 8, y: 11 }, box), null);
  assert.deepEqual(
    clipRouteSegment({ x: 5, y: -5 }, { x: 5, y: 15 }, box).start,
    { x: 5, y: 0 },
  );
});

test("Inside, boundary, stationary and corner-touching segments remain well defined", () => {
  const a = { x: 2, y: 3 },
    b = { x: 4, y: 5 };
  assert.deepEqual(clipRouteSegment(a, b, box), {
    start: a,
    end: b,
    t0: 0,
    t1: 1,
  });
  assert.deepEqual(clipRouteSegment(a, a, box), {
    start: a,
    end: a,
    t0: 0,
    t1: 1,
  });
  assert.deepEqual(
    clipRouteSegment({ x: -5, y: 5 }, { x: 5, y: -5 }, box).start,
    { x: 0, y: 0 },
  );
  assert.deepEqual(
    clipRouteSegment({ x: -5, y: 0 }, { x: 15, y: 0 }, box).end,
    { x: 10, y: 0 },
  );
});

test("Clipping a driven prefix stops exactly at the interpolated car position", () => {
  const points = [
      { x: -5, y: 5 },
      { x: 5, y: 5 },
      { x: 15, y: 5 },
    ],
    before = structuredClone(points),
    prefix = clipRoute(points, box, { lastIndex: 1, endPoint: { x: 7, y: 5 } });
  assert.deepEqual(prefix[0].points, [
    { x: 0, y: 5 },
    { x: 5, y: 5 },
    { x: 7, y: 5 },
  ]);
  assert.equal(prefix[0].startDistance, 5);
  assert.equal(prefix[0].endDistance, 12);
  assert.deepEqual(points, before);
  assert.deepEqual(
    clipRoute(points, box, { lastIndex: 0, endPoint: { x: -2, y: 5 } }),
    [],
  );
});

test("Visible GPS gaps retain their flags and original cumulative distances", () => {
  const points = [-5, 2, 8, 15].map((x) => ({ x, y: 5 })),
    paths = clipRoute(points, box, { gaps: [0, 1, 0] });
  assert.deepEqual(
    paths.map((p) => p.gap),
    [false, true, false],
  );
  assert.deepEqual(
    paths.map((p) => p.points),
    [
      [
        { x: 0, y: 5 },
        { x: 2, y: 5 },
      ],
      [
        { x: 2, y: 5 },
        { x: 8, y: 5 },
      ],
      [
        { x: 8, y: 5 },
        { x: 10, y: 5 },
      ],
    ],
  );
  assert.deepEqual(
    paths.map((p) => [p.startDistance, p.endDistance]),
    [
      [5, 7],
      [7, 13],
      [13, 15],
    ],
  );
});

test("A route leaving and reentering the viewport gains no false edge connection", () => {
  const points = [
      { x: 2, y: 2 },
      { x: 12, y: 2 },
      { x: 12, y: 8 },
      { x: 2, y: 8 },
    ],
    paths = clipRoute(points, box);
  assert.equal(paths.length, 2);
  assert.deepEqual(paths[0].points, [
    { x: 2, y: 2 },
    { x: 10, y: 2 },
  ]);
  assert.deepEqual(paths[1].points, [
    { x: 10, y: 8 },
    { x: 2, y: 8 },
  ]);
});

test("Mercator viewport bounds match physical pixels and retain stroke padding", () => {
  for (const [width, height] of [
    [1080, 1920],
    [1920, 1080],
    [720, 720],
  ]) {
    const state = { center: { lat: 70, lng: 180.2 }, zoom: 15 },
      center = mercatorProject(state.center),
      bounds = routeViewport(state, width, height, 20),
      scale = 2 ** state.zoom;
    assert(Math.abs((center.x - bounds.minX) * scale - width / 2 - 20) < 1e-8);
    assert(Math.abs((bounds.maxY - center.y) * scale - height / 2 - 20) < 1e-8);
  }
});
