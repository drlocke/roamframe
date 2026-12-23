/** The garage: the journey's own car, large, and a picture of every other one.
 * The select with `data-setting="vehicle"` stays the control that saves the
 * choice; the pictures operate it, so undo and preferences work as usual. */
import { graphicsLosses } from "./graphics.js";
import { t } from "./i18n.js";
import { drawTransport, transportSize, vehicleInfo } from "./vehicles.js";

/** Give a canvas the pixels its place on the page has, and clear it. */
function fitCanvas(canvas, width, height) {
  const density = Math.min(3, globalThis.devicePixelRatio || 1),
    w = Math.round(width * density),
    h = Math.round(height * density);
  if (canvas.width !== w || canvas.height !== h)
    Object.assign(canvas, { width: w, height: h });
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, w, h);
  return [c, w, h];
}
/** Draw a car as large as `room` (a part of the canvas) allows. `even` from 0
 * to 1 keeps that much of the difference in size to other cars. */
function drawFitted([c, w, h], id, paint, room, even = 0) {
  const size = transportSize(id, 100, 0),
    longest = transportSize("motorhome", 100, 0).length,
    length =
      100 *
      Math.min((w * room) / size.length, (h * room) / size.width) *
      (size.length / longest) ** even;
  drawTransport(c, w / 2, h / 2, 0, id, paint, length, { frame: 0 });
}

export function garage() {
  const select = document.querySelector('[data-setting="vehicle"]'),
    preview = document.querySelector("#garagePreview"),
    picker = document.querySelector("#garagePicker"),
    description = document.querySelector("#vehicleDescription"),
    choices = [...select.options].map((option) => {
      const label = document.createElement("label"),
        input = Object.assign(document.createElement("input"), {
          type: "radio",
          name: "garageVehicle",
          value: option.value,
        }),
        canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      label.className = "garage-choice";
      label.append(input, canvas);
      input.onchange = () => {
        select.value = option.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      };
      return { option, label, input, canvas };
    });
  picker.append(...choices.map(({ label }) => label));
  let settings = null,
    width = 0,
    drawn = "";
  /** Called for every frame of the preview: works only when something changed,
   * and draws only while the garage is on screen. */
  function draw() {
    if (!settings) return;
    for (const { option, label, input } of choices) {
      const name = option.textContent.trim();
      input.checked = option.value === settings.vehicle;
      input.disabled = select.disabled;
      if (label.title === name) continue;
      label.title = name;
      input.setAttribute("aria-label", name);
    }
    const about = t(vehicleInfo[settings.vehicle].description);
    if (description.textContent !== about) description.textContent = about;
    const key = [
      settings.vehicle,
      settings.paint,
      width,
      globalThis.devicePixelRatio,
      graphicsLosses(),
    ].join();
    if (!width || key === drawn) return;
    drawn = key;
    drawFitted(
      fitCanvas(preview, width, (width * 8) / 15),
      settings.vehicle,
      settings.paint,
      0.94,
    );
    const { clientWidth, clientHeight } = choices[0].canvas;
    for (const { option, canvas } of choices)
      drawFitted(
        fitCanvas(canvas, clientWidth, clientHeight),
        option.value,
        settings.paint,
        0.94,
        0.4,
      );
  }
  // The panel is hidden at first and changes its width with the window.
  new ResizeObserver(() => {
    width = preview.clientWidth;
    draw();
  }).observe(preview.parentElement);
  return {
    paint(next) {
      settings = next;
      draw();
    },
  };
}
