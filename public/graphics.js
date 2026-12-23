/** Getting over a lost graphics card.
 *
 * A browser's graphics process can crash or run out of memory, above all on
 * phones and while a film is made. The page lives on, but every map and every
 * canvas is empty afterwards, the hidden ones with prepared pictures too. A
 * film that simply went on would be missing its map or its car. */

/** How often in a row the graphics may fail before a person hears about it. */
export const MAX_LOSSES = 3;
/** After a second crash Chrome keeps WebGL from a page for two minutes. A film
 * waits for that, a preview does not. */
export const PATIENCE = Object.freeze({ film: 150000, preview: 10000 });
const STEP = 150;

export const graphicsLoss = () =>
  Object.assign(
    new Error(
      "The browser lost its map graphics context. Retry the map or use 720p.",
    ),
    { graphics: true },
  );

const caches = new Set();
let losses = 0;
/** Grows with every loss: a picture kept from before is empty. */
export const graphicsLosses = () => losses;
/** `clear` forgets prepared pictures, so that they are drawn again. */
export function onGraphicsLoss(clear) {
  caches.add(clear);
}
/** Whether what was drawn on this canvas is gone. */
export const isEmptied = (canvas) =>
  !!canvas.getContext("2d")?.isContextLost?.();

function draws() {
  const gl = document.createElement("canvas").getContext("webgl2"),
    works = !!gl && !gl.isContextLost();
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return works;
}
/** Resolves once the browser can draw again, on `canvas` too, and all emptied
 * pictures are forgotten. */
export async function graphicsBack(canvas, { patience, signal }) {
  const started = performance.now();
  for (let step = STEP; performance.now() - started < patience;) {
    await new Promise((resolve) => setTimeout(resolve, step));
    step = Math.min(2000, step * 1.3);
    if (signal?.aborted)
      throw new DOMException("Export cancelled", "AbortError");
    if (!isEmptied(canvas) && draws()) {
      losses++;
      for (const clear of caches) clear();
      return;
    }
  }
  throw graphicsLoss();
}
