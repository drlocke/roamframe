/** Film-only styling. Sizes use the camera's normalized zoom so a car is a
 * small route marker in an overview and a recognizable estate at closer stops. */

export function vehicleLength(state, width, height) {
  const short = Math.min(width, height);
  const zoom = state.vehicleZoom ?? state.zoom - Math.log2(short / 1080);
  const t = Math.max(0, Math.min(1, (zoom - 5) / 8.2));
  const smooth = t * t * (3 - 2 * t);
  return short * (0.025 + 0.087 * smooth);
}
export function storyInsets(width, height) {
  const short = Math.min(width, height),
    portrait = height > width;
  return {
    x: short * 0.065,
    top: height * (portrait ? 0.13 : 0.08),
    caption: height * (portrait ? 0.76 : 0.72),
    credit: height - short * 0.008,
  };
}
