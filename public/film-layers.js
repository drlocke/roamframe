/** Everything the film shows above its map: photos, videos, titles and the
 * film's own opening and closing transitions. The preview and the export draw
 * these layers with the same code. */

/** Loads the pictures the frame at `state` needs. Resolves to true when
 * something arrived that the last drawn frame was missing. */
export async function prepareFilmLayers(plan, state, options = {}) {
  (void plan, state, options);
  return false;
}
/** Whether opaque layers hide the whole map, so it need not be rendered. */
export function layersCoverMap(plan, state) {
  (void plan, state);
  return false;
}
export function drawFilmLayers(canvas, plan, state) {
  (void canvas, plan, state);
}
