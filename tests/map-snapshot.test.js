import test from "node:test";
import assert from "node:assert/strict";
import { mercatorProject } from "../public/film-plan.js";
import {
  snapshotCovers,
  snapshotTransform,
  snapshotZoom,
  SNAPSHOT_ZOOM_STEP,
} from "../public/map-snapshot.js";

function projectedScreen(point, camera, width, height) {
  const p = mercatorProject(point),
    center = mercatorProject(camera.center);
  return {
    x: (p.x - center.x) * 2 ** camera.zoom + width / 2,
    y: (p.y - center.y) * 2 ** camera.zoom + height / 2,
  };
}
const close = (a, b) => assert(Math.abs(a - b) < 1e-7, `${a} != ${b}`);

test("Snapshot Mercator transform keeps actual map roads aligned with the GPS overlay", () => {
  for (const center of [
    { lat: 44, lng: 1.4 },
    { lat: 70, lng: 25 },
    { lat: 10, lng: 180.1 },
  ]) {
    const snapshot = { center, zoom: 12, width: 1512, height: 2688 };
    for (let i = 0; i < 20; i++) {
      const state = {
        center: { lat: center.lat + i * 0.0001, lng: center.lng - i * 0.0002 },
        zoom: 12 - i * 0.009,
      };
      const t = snapshotTransform(snapshot, state, 1080, 1920);
      for (const point of [
        center,
        { lat: center.lat + 0.02, lng: center.lng + 0.04 },
        { lat: center.lat - 0.03, lng: center.lng - 0.05 },
      ]) {
        const source = projectedScreen(
            point,
            snapshot,
            snapshot.width,
            snapshot.height,
          ),
          expected = projectedScreen(point, state, 1080, 1920);
        close(t.x + source.x * t.scale, expected.x);
        close(t.y + source.y * t.scale, expected.y);
      }
    }
  }
});

test("The export snapshot uses native pixels without enlarging a lower-detail map", () => {
  for (let zoom = 0.25; zoom <= 16; zoom += 0.013) {
    const reference = snapshotZoom(zoom);
    assert(reference >= zoom - 1e-9);
    assert(reference - zoom <= SNAPSHOT_ZOOM_STEP + 1e-9);
    const snapshot = {
        center: { lat: 47, lng: 14 },
        zoom: reference,
        width: 1512,
        height: 2688,
      },
      state = { center: snapshot.center, zoom };
    assert(snapshotCovers(snapshot, state, 1080, 1920));
    assert(snapshotTransform(snapshot, state, 1080, 1920).scale <= 1 + 1e-9);
  }
});

test("Cache refreshes before an uncovered edge, zoom upscaling or stale map detail", () => {
  const snapshot = {
    center: { lat: 44, lng: 1.4 },
    zoom: 12,
    width: 1512,
    height: 2688,
  };
  assert(
    snapshotCovers(snapshot, { center: snapshot.center, zoom: 12 }, 1080, 1920),
  );
  assert(
    snapshotCovers(
      snapshot,
      { center: { lat: 44.001, lng: 1.401 }, zoom: 11.9 },
      1080,
      1920,
    ),
  );
  for (const center of [
    { lat: 45, lng: 1.4 },
    { lat: 43, lng: 1.4 },
    { lat: 44, lng: 2.4 },
    { lat: 44, lng: 0.4 },
  ])
    assert.equal(
      snapshotCovers(snapshot, { center, zoom: 12 }, 1080, 1920),
      false,
    );
  assert.equal(
    snapshotCovers(
      snapshot,
      { center: snapshot.center, zoom: 12.01 },
      1080,
      1920,
    ),
    false,
  );
  assert.equal(
    snapshotCovers(
      snapshot,
      { center: snapshot.center, zoom: 11.79 },
      1080,
      1920,
    ),
    false,
  );
});

test("The cache transform supports portrait, landscape and square output at both resolutions", () => {
  for (const [width, height] of [
    [1080, 1920],
    [1920, 1080],
    [1080, 1080],
    [720, 1280],
    [1280, 720],
    [720, 720],
  ]) {
    const snapshot = {
        center: { lat: 39.4, lng: 21.7 },
        zoom: 13,
        width: Math.ceil(width * 1.4),
        height: Math.ceil(height * 1.4),
      },
      state = { center: snapshot.center, zoom: 12.83 },
      transform = snapshotTransform(snapshot, state, width, height);
    assert(snapshotCovers(snapshot, state, width, height));
    close(transform.x + (snapshot.width * transform.scale) / 2, width / 2);
    close(transform.y + (snapshot.height * transform.scale) / 2, height / 2);
  }
});
