import { mercatorProject } from "./film-plan.js";

// A snapshot is rendered at its own native pixel resolution and a zoom at least
// as detailed as the requested camera. Intermediate frames only crop/downsample
// it; the route, car and labels are still painted for every exact film frame.
export const SNAPSHOT_ZOOM_STEP = 0.2;
export function snapshotZoom(zoom) {
  return Math.ceil((zoom - 1e-10) / SNAPSHOT_ZOOM_STEP) * SNAPSHOT_ZOOM_STEP;
}

/** Map a north-up Mercator snapshot into an output viewport. Both zoom values
 * include the physical pixel ratio, as frameState() does. No CSS-pixel or
 * latitude-linear approximation is involved, so projected roads and GPS agree.
 */
export function snapshotTransform(snapshot, state, width, height) {
  const source = mercatorProject(snapshot.center),
    target = mercatorProject(state.center),
    scale = 2 ** (state.zoom - snapshot.zoom),
    worldScale = 2 ** state.zoom;
  return {
    scale,
    x:
      width / 2 +
      (source.x - target.x) * worldScale -
      (snapshot.width * scale) / 2,
    y:
      height / 2 +
      (source.y - target.y) * worldScale -
      (snapshot.height * scale) / 2,
  };
}

export function snapshotCovers(snapshot, state, width, height) {
  // Never upscale the basemap. Refresh before zoom-dependent labels change by
  // more than one fifth of a zoom level, or any part of the viewport is exposed.
  const delta = snapshot.zoom - state.zoom;
  if (delta < -1e-8 || delta > SNAPSHOT_ZOOM_STEP + 1e-8) return false;
  const t = snapshotTransform(snapshot, state, width, height);
  return (
    t.x <= -1 &&
    t.y <= -1 &&
    t.x + snapshot.width * t.scale >= width + 1 &&
    t.y + snapshot.height * t.scale >= height + 1
  );
}
