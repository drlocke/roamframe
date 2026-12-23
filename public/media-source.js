/** Where the film gets the pixels of photos and videos from. The editor
 * registers its library (media-library.js); tests register a stand-in.
 *
 * A source offers:
 * - `has(id)`: whether the file is available in this browser.
 * - `photo(id, maxSide)`: Promise of an upright drawable image with `width` and
 *   `height`, no longer than `maxSide` on its long side.
 * - `video(id)`: Promise of `{ width, height, duration, frame(seconds,
 *   { exact, signal }) }`. `frame` resolves to an upright drawable with `width`
 *   and `height`. With `exact` it is the very frame shown at that time, so an
 *   export is reproducible; without, a recent frame may do for the preview. */
let source = null;
export const setMediaSource = (next) => {
  source = next;
};
export const mediaSource = () => source;
