/** Everything that is not a car: two-wheelers, the walker, buses, trains, ships
 * and aircraft. Seen from above like the cars, except for the walker's badge.
 * See vehicle-brush.js for the units.
 *
 * `…Ground` functions draw what lies on the water around a ship and `…Air`
 * functions a turning propeller: both are translucent and take no part in the
 * pale edge and the shadow. */
import {
  across,
  along,
  body,
  both,
  CHROME,
  clipped,
  curve,
  CREAM,
  ellipse,
  glass,
  hull,
  INK,
  LAMP,
  mix,
  paintPath,
  rounded,
  RUBBER,
  shape,
  smooth,
  TAIL,
  trace,
} from "./vehicle-brush.js";

const PANE_EDGE = "#0e2522",
  SKIN = "#d9a47c",
  DENIM = "#34495a";

/** An arm or a leg: a rounded limb with an outline. */
function limb(c, flat, color, width, outline = INK) {
  trace(c, flat, outline, width + 2.2);
  trace(c, flat, color, width);
}

/** A touring motorcycle with hard cases and its rider. */
export function motorcycle(c, tone) {
  // Tyres, swing arm and exhaust.
  for (const [x, w] of [
    [-55, 31],
    [27, 30],
  ]) {
    rounded(c, x, -5, w, 10, 4.6, RUBBER, "#08120f", 1);
    trace(c, [x + 5, 0, x + w - 5, 0], "#5c6b67", 1.8);
  }
  rounded(c, -42, 6, 28, 5, 2.4, CHROME, INK, 0.9);
  // Panniers and top case, lids in the paint colour.
  both(c, (side) => {
    rounded(c, -46, 10, 27, 14, 3, "#26332f", INK, 1.3);
    rounded(c, -44, 12, 23, 10, 2, side < 0 ? tone.bright : tone.base);
    trace(c, [-39, 12, -39, 22], "#04120e66", 1);
    trace(c, [-26, 12, -26, 22], "#04120e66", 1);
  });
  // Seat, tank and front fairing.
  paintPath(
    c,
    hull([-48, 0, -47, 6, -40, 8, -14, 7, 2, 6, 6, 0]),
    "#2a2622",
    INK,
    1.2,
  );
  // Handlebar with hand guards and mirrors.
  trace(c, [13, -26, 18, -14, 20, 0, 18, 14, 13, 26], INK, 5);
  trace(c, [13, -26, 18, -14, 20, 0, 18, 14, 13, 26], "#8b9a95", 2.6);
  both(c, () => {
    trace(c, [11.5, 27.5, 14.8, 18.5], "#101b18", 5.4);
    trace(c, [20, 15, 24, 20], "#101b18", 1.6);
    ellipse(c, 25, 21.5, 2.6, 4, "#26332f", INK, 0.9);
  });
  body(
    c,
    hull([-6, 0, -5, 7, 4, 11.5, 14, 11, 24, 12, 35, 9, 41, 4, 42, 0]),
    12,
    tone,
  );
  shape(
    c,
    [21, -9.5, 28, -9, 32.5, -4, 33, 0, 32.5, 4, 28, 9, 21, 9.5, 24.5, 0],
    "#a9cbd0",
    PANE_EDGE,
    1,
  );
  both(c, () => ellipse(c, 37.6, 3.6, 2.4, 2.3, LAMP, tone.ink, 0.7));
  // Rider: legs along the tank, arms to the grips, broad jacket and helmet.
  both(c, () => {
    limb(c, [-15, 6, 1, 15, -9, 17.5], DENIM, 7);
    rounded(c, -17, 14.5, 10, 6, 2.6, "#1c2523", INK, 0.9);
    limb(c, [-13, 14, 0, 22.5, 11.5, 22], "#3a4744", 6.6);
    ellipse(c, 12.5, 22, 3.6, 3.6, "#171f1d", INK, 0.8);
  });
  paintPath(
    c,
    smooth([
      -25, 0, -23, 10, -16, 16.5, -8, 16, -5, 8, -4, 0, -5, -8, -8, -16, -16,
      -16.5, -23, -10,
    ]),
    "#46544f",
    INK,
    1.5,
  );
  trace(c, [-21, -8, -15, -13, -10, -13], "#ffffff4d", 2);
  trace(c, [-19, 0, -9, 0], tone.light ? tone.base : tone.bright, 3.2);
  ellipse(c, -3, 0, 9.6, 8.8, tone.contrast, INK, 1.5);
  shape(c, [1.5, -7, 6, -4, 7, 0, 6, 4, 1.5, 7, 2.8, 0], "#1d3d47", INK, 0.8);
  trace(c, [-11.5, 0, 0.5, 0], tone.light ? tone.pale : tone.base, 3.6);
}

/** A cyclist: thin wheels, narrow bar, a jersey in the paint colour. */
export function bicycle(c, tone) {
  // The pale edge almost fills the gap between the arms; fill the rest of it.
  shape(c, [0, -13, 23, -13, 23, 13, 0, 13], "#fffef3");
  for (const x of [-50, 17]) {
    rounded(c, x, -2.8, 33, 5.6, 2.8, RUBBER, "#08120f", 0.8);
    trace(c, [x + 6, 0, x + 27, 0], "#8d9b97", 1.3);
  }
  // Frame, saddle bag and drop bar.
  trace(c, [-34, 0, 24, 0], INK, 5);
  trace(c, [-34, 0, 24, 0], tone.bright, 2.8);
  rounded(c, -41, -6, 15, 12, 3.4, "#a5683a", "#3c2110", 1.1);
  trace(c, [-37, -6, -37, 6], "#e3b682", 1.4);
  trace(c, [17, -15.5, 23.5, -14.5, 25.5, 0, 23.5, 14.5, 17, 15.5], INK, 4.8);
  trace(
    c,
    [17, -15.5, 23.5, -14.5, 25.5, 0, 23.5, 14.5, 17, 15.5],
    "#e9efec",
    2.4,
  );
  ellipse(c, 28.5, 0, 2.6, 2.4, LAMP, INK, 0.9);
  // One leg is stretched, the other bent: it reads as pedalling.
  limb(c, [-20, 6, -3, 9.5, -12, 11], DENIM, 6.6);
  limb(c, [-20, -6, -1, -8.5, 4, -9], DENIM, 6.6);
  rounded(c, -17, 8.6, 11, 5, 2.4, "#f6f2e5", INK, 0.9);
  rounded(c, 0, -12, 11, 5, 2.4, "#f6f2e5", INK, 0.9);
  both(c, () => {
    limb(c, [-6, 10.5, 6, 15.5, 17.5, 14.6], SKIN, 4.4);
    limb(c, [-7, 9.5, 2, 14], tone.base, 6);
  });
  const jersey = smooth([
    -27, 0, -25, 7.5, -15, 9.5, -5, 13, 1, 11, 4, 0, 1, -11, -5, -13, -15, -9.5,
    -25, -7.5,
  ]);
  body(c, jersey, 13, tone);
  trace(c, [-14, -8.5, -13, 0, -14, 8.5], tone.light ? tone.dark : CREAM, 3);
  // Vented helmet.
  ellipse(c, 6, 0, 9.4, 7.6, tone.contrast, INK, 1.4);
  for (const y of [-3.4, 0, 3.4])
    trace(c, [1, y, 10.5, y * 0.8], tone.light ? "#93a5a0" : "#5a6b66", 1.6);
}

/** An upright badge: a walker never turns upside down with the route. */
export function walker(c, tone) {
  const figure = tone.light ? "#1f3a30" : "#fffef3",
    pack = tone.light ? "#d9694b" : "#f0c38b";
  ellipse(c, 0, 0, 41, 41, tone.base, tone.ink, 1.8);
  const sheen = c.createLinearGradient(0, -40, 0, 40);
  sheen.addColorStop(0, "#ffffff3d");
  sheen.addColorStop(0.5, "#ffffff00");
  sheen.addColorStop(1, "#04120e3d");
  ellipse(c, 0, 0, 40, 40, sheen);
  c.beginPath();
  c.arc(0, 0, 36.6, 0, Math.PI * 2);
  c.strokeStyle = figure;
  c.globalAlpha = 0.5;
  c.lineWidth = 1.4;
  c.stroke();
  c.globalAlpha = 1;
  // Trekking pole, far leg, backpack, near limbs: from back to front.
  trace(c, [14, -4, 19.5, 26], figure, 2.4);
  curve(c, [-1, 4, -6.5, 14, -14.5, 25], figure, 6.8);
  c.save();
  c.rotate(0.12);
  rounded(c, -15, -15, 12.5, 19.5, 5, pack, tone.base, 1.8);
  c.restore();
  ellipse(c, 5, -21.5, 6.6, 6.6, figure);
  trace(c, [2.4, -8.6, 0.6, 5], figure, 10.4);
  curve(c, [0.6, 5, 7.6, 13, 10.5, 25], figure, 6.8);
  curve(c, [3.6, -9.5, 7.6, -2.6, 14.4, -3.4], figure, 4.8);
}

/** A touring coach: big screen, mirrors like antennae, units on the roof. */
export function coach(c, tone) {
  both(c, () => {
    for (const x of [-98, -72, 92])
      rounded(c, x - 13, 33, 26, 7.5, 2.4, RUBBER, "#08120f", 0.9);
    // Mirrors reach forward around the corners.
    curve(c, [139, 33, 151, 41, 159, 38], INK, 5.4);
    rounded(c, 151, 34.5, 11, 7.5, 2.6, "#26332f", INK, 1);
  });
  body(
    c,
    hull([
      -150, 0, -150, 32, -150, 32, -145, 38, -128, 39, 128, 39, 143, 36, 151,
      26, 154, 12, 154.5, 0,
    ]),
    39,
    tone,
  );
  // Side glass shows as a dark ribbon just inside both shoulders.
  both(c, (side) => {
    rounded(c, -140, 33, 268, 4.2, 1.8, side < 0 ? "#6f9397" : "#274a55");
    for (let x = -104; x < 120; x += 36)
      trace(c, [x, 33, x, 37.2], tone.ink, 1.6);
    rounded(c, -151.5, 22, 4.5, 12, 1.4, TAIL, tone.ink, 0.9);
    shape(
      c,
      [143, 34, 150, 27, 152.5, 18, 147, 21, 142, 28],
      LAMP,
      tone.ink,
      1,
    );
  });
  paintPath(
    c,
    hull([122, 0, 122, 34.5, 122, 34.5, 137, 34, 145.6, 27, 148.6, 13, 149, 0]),
    "#101f22",
    PANE_EDGE,
    1.2,
  );
  paintPath(
    c,
    hull([126, 0, 126, 31, 126, 31, 136, 30.6, 143, 24, 146, 12, 146.5, 0]),
    glass(c, -30, 30),
  );
  trace(c, [128, 0, 146.5, 0], "#101f22", 1.4);
  // A pale roof panel with a sweeping stripe of paint across it.
  const roof = hull([
    -144, 0, -144, 27, -144, 27, -138, 30, 108, 30, 118, 26, 122, 14, 123, 0,
  ]);
  const pale = tone.light ? "#fffdf6" : CREAM;
  paintPath(c, roof, pale, "#0b1b1688", 1);
  clipped(c, roof, () => {
    const stripe = tone.light ? tone.dark : tone.base;
    shape(c, [44, -31, 74, -31, 44, 31, 14, 31], stripe);
    shape(c, [82, -31, 92, -31, 62, 31, 52, 31], stripe);
    c.fillStyle = across(c, 30, [
      [0, "#ffffff90"],
      [0.2, "#ffffff00"],
      [0.75, "#04120e00"],
      [1, "#04120e33"],
    ]);
    c.fillRect(-150, -30, 280, 60);
  });
  // Air conditioning, hatches and the engine grille at the tail.
  for (const [x, w] of [
    [-98, 50],
    [88, 24],
  ]) {
    rounded(c, x + 1.5, -18, w, 40, 6, "#0b1b1638");
    rounded(c, x, -20, w, 40, 6, "#dfe5df", "#46554f", 1.4);
    for (let i = x + 7; i < x + w - 3; i += 7)
      trace(c, [i, -13, i, 13], "#8f9e98", 2.2);
  }
  for (const x of [-36, 0])
    rounded(c, x, -11, 20, 22, 3.6, glass(c, -20, 20), "#5b6a65", 1.6);
  for (const y of [-18, -9, 0, 9, 18])
    trace(c, [-136, y, -116, y], "#6e7d77", 2.6);
}

/** The dark folds between two carriages. */
function bellows(c, x, half, width = 9) {
  rounded(c, x - width / 2, -half, width, half * 2, 1.5, "#1a2523", INK, 1);
  for (const dx of [-width / 5, width / 5])
    trace(c, [x + dx, -half + 2, x + dx, half - 2], "#596863", 1);
}
/** A single-arm current collector standing across the roof. */
function pantograph(c, x, half, dir = 1) {
  rounded(c, x - 13, -9, 26, 18, 2, "#4b5a55", INK, 1);
  trace(c, [x - 10 * dir, -6, x + 9 * dir, 0, x - 10 * dir, 6], "#c4452f", 2.4);
  trace(c, [x + 9 * dir, -half, x + 9 * dir, half], INK, 4.6);
  trace(c, [x + 9 * dir, -half, x + 9 * dir, half], "#e4ebe8", 2.2);
}
function roofUnit(c, x, y, w, h, fill = "#dfe5df") {
  rounded(c, x + 1.4, y + 2, w, h, 3, "#0b1b1640");
  rounded(c, x, y, w, h, 3, fill, "#46554f", 1.2);
  for (let i = x + 5; i < x + w - 2; i += 6)
    trace(c, [i, y + 4, i, y + h - 4], "#8f9e98", 1.6);
}

/** Three short carriages with doors, a driver's cab at both ends. */
export function train(c, tone) {
  const half = 29,
    roof = "#cdd5cf";
  for (const x of [-66, 66]) bellows(c, x, 22, 11);
  const middle = hull([
      -62, 0, -62, 27, -62, 27, -58, 29, 58, 29, 62, 27, 62, 27, 62, 0,
    ]),
    end = hull([
      70, 0, 70, 27, 70, 27, 74, 29, 158, 29, 178, 26, 191, 18, 197, 8, 198, 0,
    ]);
  const carriage = (path, from, to) => {
    body(c, path, half, tone);
    // Door leaves show as pale notches in the painted shoulders.
    both(c, () => {
      for (const at of [0.25, 0.75]) {
        const x = from + (to - from) * at;
        rounded(c, x - 8, 24.6, 16, 3.8, 1.2, "#f6f2e5", tone.ink, 0.8);
        trace(c, [x, 24.6, x, 28.4], tone.ink, 1);
      }
    });
    rounded(c, from + 4, -17, to - from - 8, 34, 3.5, roof, "#0b1b1680", 1);
    c.fillStyle = across(c, 17, [
      [0, "#ffffff90"],
      [0.4, "#ffffff00"],
      [1, "#04120e30"],
    ]);
    c.fillRect(from + 4, -17, to - from - 8, 34);
    for (let x = from + 14; x < to - 8; x += 11)
      trace(c, [x, -15.5, x, 15.5], "#9fada6", 0.9);
  };
  carriage(middle, -62, 62);
  for (const dir of [1, -1]) {
    c.save();
    // The rear end is the front one turned round, with the light kept above.
    c.scale(dir, 1);
    carriage(end, 70, 164);
    paintPath(
      c,
      hull([168, 0, 166, 22, 166, 22, 177, 21, 185.6, 14, 188.6, 6, 189, 0]),
      "#101f22",
      PANE_EDGE,
      1,
    );
    paintPath(
      c,
      hull([
        172, 0, 170, 18.4, 170, 18.4, 177, 17.4, 183, 11.6, 185.6, 5, 186, 0,
      ]),
      glass(c, -20, 20),
    );
    both(c, () =>
      ellipse(c, 189, 14.5, 3.2, 3.6, dir > 0 ? LAMP : TAIL, tone.ink, 0.9),
    );
    roofUnit(c, 92, -11.5, 44, 23);
    c.restore();
  }
  roofUnit(c, -50, -11.5, 34, 23);
  roofUnit(c, 26, -10, 26, 20);
  pantograph(c, 0, 18);
}

/** Four sleek carriages: bullet noses, a smooth pale roof, speed stripes. */
export function highspeed(c, tone) {
  const half = 27,
    edge = "#22332e",
    stripe = tone.light ? tone.dark : tone.base,
    shell = tone.light ? "#fdfbf4" : "#f4f3ec";
  for (const x of [-73, 0, 73]) bellows(c, x, 23, 8);
  const middle = hull([
      4, 0, 4, 26, 4, 26, 7, 27, 66, 27, 69, 26, 69, 26, 69, 0,
    ]),
    end = hull([
      77, 0, 77, 26, 77, 26, 80, 27, 150, 27, 177, 25, 198, 18.5, 211, 9.5,
      215.5, 3.5, 216, 0,
    ]);
  const carriage = (path, band) => {
    body(c, path, half, { ...tone, ink: edge }, shell);
    clipped(c, path, () =>
      both(c, (side) => {
        band();
        c.fillStyle = side < 0 ? stripe : mix(stripe, "#06140f", 0.18);
        c.fill();
      }),
    );
    paintPath(c, path, null, edge, 1.7);
  };
  for (const dir of [1, -1]) {
    c.save();
    c.scale(dir, 1);
    carriage(middle, () => {
      c.beginPath();
      c.rect(0, 14.5, 74, 8);
    });
    // On the end carriage the stripes flow down the nose and meet at its tip.
    carriage(end, () => {
      c.beginPath();
      c.moveTo(70, 14.5);
      c.lineTo(148, 14.5);
      c.bezierCurveTo(178, 14.5, 197, 9, 204, 0);
      c.lineTo(220, 0);
      c.lineTo(213, 8);
      c.bezierCurveTo(198, 18.5, 178, 22, 148, 22.5);
      c.lineTo(70, 22.5);
      c.closePath();
    });
    both(c, (side) => {
      const window = side < 0 ? "#86a9ac" : "#274a55";
      trace(c, [11, 24.8, 62, 24.8], window, 2);
      trace(c, [84, 24.8, 146, 24.8], window, 2);
    });
    // One curved windscreen, set back on the nose.
    paintPath(
      c,
      hull([160, 0, 160, 8, 166, 12.5, 177, 10.5, 188, 5, 192, 0]),
      glass(c, -22, 60),
      "#101f22",
      2.4,
    );
    trace(c, [161, 0, 191, 0], "#101f22", 1.2);
    both(c, () =>
      shape(
        c,
        [196, 14.5, 206, 9.5, 209, 6, 197, 10.5],
        dir > 0 ? LAMP : TAIL,
        edge,
        0.8,
      ),
    );
    for (const [x, w] of [
      [dir > 0 ? 36 : 14, dir > 0 ? 24 : 44],
      [88, 56],
    ]) {
      rounded(c, x, -9, w, 18, 5, "#dde2dc", "#93a19b", 1);
      trace(c, [x + 7, -3.5, x + w - 7, -3.5], "#aab6b0", 1.4);
      trace(c, [x + 7, 3.5, x + w - 7, 3.5], "#aab6b0", 1.4);
    }
    c.restore();
  }
  pantograph(c, 20, 16);
}

/** Five short, boxy modules with generous glass ends. */
export function tram(c, tone) {
  const half = 25,
    cream = tone.light ? "#fffdf6" : CREAM;
  for (const x of [-94, -34, 34, 94]) bellows(c, x, 21, 12);
  const module = (path, from, to) => {
    body(c, path, half, tone);
    rounded(c, from + 2, -13.5, to - from - 4, 27, 3, cream, "#0b1b1680", 1);
    c.fillStyle = across(c, 13.5, [
      [0, "#ffffffa0"],
      [0.4, "#ffffff00"],
      [1, "#04120e2e"],
    ]);
    c.fillRect(from + 2, -13.5, to - from - 4, 27);
    both(c, (side) =>
      rounded(
        c,
        from + 5,
        20,
        to - from - 10,
        3.2,
        1.4,
        side < 0 ? "#86a9ac" : "#274a55",
        tone.ink,
        0.8,
      ),
    );
  };
  const box = (a, b) =>
    hull([a, 0, a, 23, a, 23, a + 3, 25, b - 3, 25, b, 23, b, 23, b, 0]);
  module(box(-28, 28), -28, 28);
  module(box(-88, -40), -88, -40);
  module(box(40, 88), 40, 88);
  const end = hull([
    100, 0, 100, 23, 100, 23, 103, 25, 134, 25, 146, 22, 153, 14, 155.5, 0,
  ]);
  for (const dir of [1, -1]) {
    c.save();
    c.scale(dir, 1);
    module(end, 100, 130);
    // Panoramic driver's glass takes up most of the rounded end.
    const front = hull([
      131, 0, 130, 14, 131, 20, 138, 20.5, 146, 16.5, 150, 8, 151, 0,
    ]);
    paintPath(c, front, "#101f22", PANE_EDGE, 1.2);
    shape(
      c,
      [135, -17, 141, -16, 146, -11, 148, 0, 146, 11, 141, 16, 135, 17, 137, 0],
      glass(c, -18, 18),
    );
    both(c, () =>
      ellipse(c, 149.5, 14.5, 2.6, 3.2, dir > 0 ? LAMP : TAIL, tone.ink, 0.9),
    );
    roofUnit(c, 105, -9, 20, 18);
    c.restore();
  }
  roofUnit(c, -80, -9, 32, 18);
  roofUnit(c, 48, -9, 32, 18);
  pantograph(c, -2, 20);
}

/** Foam on both sides of a hull and the wake behind it. */
function wake(c, tail, half, length, nose) {
  const fade = along(c, tail - length, tail + 10, [
    [0, "#ffffff00"],
    [0.55, "#ffffff8c"],
    [1, "#ffffffe0"],
  ]);
  both(c, () => {
    c.beginPath();
    c.moveTo(tail + 8, half * 0.72);
    c.quadraticCurveTo(
      tail - length * 0.45,
      half * 0.95,
      tail - length,
      half * 1.5,
    );
    c.quadraticCurveTo(tail - length * 0.4, half * 0.62, tail + 8, half * 0.3);
    c.closePath();
    c.fillStyle = fade;
    c.fill();
  });
  c.beginPath();
  c.moveTo(tail + 6, -half * 0.5);
  c.quadraticCurveTo(tail - length * 0.5, 0, tail - length * 0.85, 0);
  c.quadraticCurveTo(tail - length * 0.5, 0, tail + 6, half * 0.5);
  c.closePath();
  c.fillStyle = fade;
  c.fill();
  // The bow wave peels off the shoulders.
  both(c, () => {
    c.beginPath();
    c.moveTo(nose, 2);
    c.quadraticCurveTo(nose * 0.72, half * 0.98, nose * 0.22, half * 1.32);
    c.quadraticCurveTo(nose * 0.55, half * 0.85, nose * 0.8, half * 0.3);
    c.closePath();
    c.fillStyle = "#ffffffc4";
    c.fill();
  });
}
export function ferryGround(c) {
  wake(c, -132, 44, 74, 142);
}
/** A car ferry: lanes of cars on the open stern, decks, bridge and funnel. */
export function ferry(c, tone) {
  const outline = hull([
    -134, 0, -134, 34, -134, 34, -126, 40, -80, 43, 34, 43, 76, 37, 108, 24,
    128, 10, 137, 0, 137, 0,
  ]);
  body(c, outline, 43, tone);
  // Pale deck inside the painted bulwark.
  const deck = hull([
    -129, 0, -129, 31, -129, 31, -122, 35, -78, 37.5, 32, 37.5, 72, 32, 102, 20,
    119, 8, 125, 0, 125, 0,
  ]);
  paintPath(c, deck, "#8fa89e", "#0b1b1680", 1);
  // Car deck with marked lanes.
  rounded(c, -127, -29, 62, 58, 3, "#4d5d5b", "#26332f", 1.1);
  for (const y of [-14.5, 0, 14.5])
    trace(c, [-124, y, -68, y], "#f6f2e5a0", 1.1);
  const lots = [
    [-122, -26, "#e8e3d3"],
    [-95, -26, "#c4574a"],
    [-111, -11.6, "#7fa7bd"],
    [-122, 3, "#e0b25e"],
    [-94, 3, "#f6f2e5"],
    [-106, 17.4, "#5f8f78"],
  ];
  for (const [x, y, color] of lots) {
    rounded(c, x, y, 21, 9, 3, color, INK, 0.9);
    rounded(c, x + 6, y + 1.4, 9, 6.2, 1.6, "#26383d");
  }
  // Superstructure in three steps, each with its shade and window line.
  const level = (x, w, half, fill) => {
    rounded(c, x + 2, -half + 4, w, half * 2, 5, "#0b1b1652");
    rounded(c, x, -half, w, half * 2, 5, fill, "#46554f", 1.4);
  };
  level(-60, 128, 33, "#f1eee2");
  both(c, (side) => {
    for (let x = -52; x < 60; x += 9)
      rounded(c, x, 28.3, 5.6, 2.8, 0.8, side < 0 ? "#7c9ea2" : "#315864");
    // Lifeboats hang along both sides.
    for (const x of [-46, -16, 14])
      paintPath(
        c,
        smooth([
          x,
          36,
          x + 3,
          39.8,
          x + 17,
          39.8,
          x + 22,
          36,
          x + 17,
          32.4,
          x + 3,
          32.4,
        ]),
        "#e8873c",
        "#5c2f10",
        1.1,
      );
  });
  level(-50, 104, 24, "#fffdf5");
  level(30, 26, 38, "#fffdf5");
  rounded(c, 48, -36, 7, 72, 2.6, glass(c, -34, 34), "#26383d", 1.1);
  level(-8, 34, 15, "#eef0e8");
  // Funnel in the paint colour with a dark top, mast and radar.
  rounded(c, -41, -12, 27, 28, 9, "#0b1b1660");
  rounded(c, -43, -14, 27, 28, 9, tone.base, tone.ink, 1.7);
  rounded(c, -37, -14, 5, 28, 1, CREAM);
  ellipse(c, -25, 0, 5.4, 8, "#1a2523", tone.ink, 1.1);
  trace(c, [8, -11, 8, 11], "#46554f", 2.6);
  ellipse(c, 8, 0, 3, 3, "#46554f");
  // Helicopter deck on the bow.
  ellipse(c, 84, 0, 9.5, 9.5, "#a9bdb4", "#f6f2e5", 1.6);
  trace(c, [80.5, -4.5, 80.5, 4.5], "#f6f2e5", 1.7);
  trace(c, [87.5, -4.5, 87.5, 4.5], "#f6f2e5", 1.7);
  trace(c, [80.5, 0, 87.5, 0], "#f6f2e5", 1.7);
  both(c, () => ellipse(c, 106, 7, 2.4, 2.4, "#46554f"));
}

/** The sails swing out to one side: moving the hull the other way keeps the
 * whole boat centred on its route. */
const LEEWAY = -11;
export function sailboatGround(c) {
  c.translate(0, LEEWAY);
  wake(c, -72, 22, 40, 78);
}
/** A yacht under full sail, wind from the lit side. */
export function sailboat(c, tone) {
  c.translate(0, LEEWAY);
  const outline = hull([
    -74, 0, -74, 15, -74, 15, -56, 21, -24, 25, 8, 24.5, 38, 18, 60, 9, 77, 0,
    77, 0,
  ]);
  body(c, outline, 25, tone);
  // Teak deck with planks.
  const deck = hull([
    -70, 0, -70, 12, -70, 12, -54, 17.4, -24, 21, 7, 20.5, 35, 14.6, 55, 7, 67,
    0, 67, 0,
  ]);
  paintPath(c, deck, "#dcb988", "#5a3d1f", 1);
  clipped(c, deck, () => {
    for (let y = -18; y <= 18; y += 4)
      trace(c, [-72, y, 70, y], "#a97f4c70", 0.8);
  });
  // Cockpit, wheel and coachroof.
  rounded(c, -62, -11, 34, 22, 4, "#7c5a35", "#3c2814", 1.2);
  rounded(c, -58, -6.5, 26, 13, 2.5, "#a98455");
  ellipse(c, -50, 0, 1.6, 6, "#fffdf5", INK, 0.9);
  paintPath(
    c,
    hull([-25, 0, -25, 13, -25, 13, 6, 12.5, 26, 8, 31, 0]),
    "#fffdf5",
    "#46554f",
    1.2,
  );
  both(c, (side) =>
    rounded(c, -18, 8, 22, 2.8, 1.2, side < 0 ? "#7c9ea2" : "#315864"),
  );
  // Sails fill to leeward; a band of paint crosses the mainsail.
  const main = new Path2D(),
    jib = new Path2D();
  main.moveTo(16, 0);
  main.bezierCurveTo(12, 34, -26, 60, -66, 35);
  main.quadraticCurveTo(-26, 22, 16, 0);
  main.closePath();
  jib.moveTo(75, 0);
  jib.bezierCurveTo(68, 29, 38, 50, 4, 42);
  jib.quadraticCurveTo(40, 22, 75, 0);
  jib.closePath();
  for (const [sail, a, b] of [
    [jib, 4, 42],
    [main, 4, 48],
  ]) {
    // The shade of a sail falls on the boat only, not on its pale edge.
    clipped(c, outline, () => {
      c.translate(-3, 6);
      paintPath(c, sail, "#0b1b1650");
    });
    const cloth = c.createLinearGradient(0, a, 0, b);
    cloth.addColorStop(0, "#ffffff");
    cloth.addColorStop(0.6, "#fbf7ea");
    cloth.addColorStop(1, "#d5d3c3");
    paintPath(c, sail, cloth, "#3d4f49", 1.5);
  }
  const band = tone.light ? tone.dark : tone.base;
  clipped(c, main, () => {
    shape(c, [-12, 0, 0, 0, -16, 60, -32, 60], band);
    curve(c, [9, 0, 2, 24, -4, 50], "#9aa69f", 0.9);
    curve(c, [-34, 8, -42, 30, -48, 60], "#9aa69f", 0.9);
  });
  clipped(c, jib, () => shape(c, [40, 0, 51, 0, 37, 56, 23, 56], band));
  trace(c, [16, 0, -66, 35], INK, 4.2);
  trace(c, [16, 0, -66, 35], "#e3b682", 2.2);
  trace(c, [15, 0, 76, 0], "#46554f", 1);
  ellipse(c, 15, 0, 3.6, 3.6, "#e4ebe8", INK, 1.3);
}

/** A twin-engined airliner; fin, winglets and engines carry the paint. */
export function airliner(c, tone) {
  const shell = "#fbfaf3",
    metal = "#dfe5e0",
    edge = "#22332e",
    accent = tone.light ? tone.dark : tone.base;
  both(c, (side) => {
    // Engine first: the wing covers its rear half.
    rounded(c, 10, 35, 31, 14, 6, accent, tone.ink, 1.5);
    rounded(c, 34, 35.6, 7.5, 12.8, 3, "#eef2ee", edge, 1.1);
    trace(c, [15, 38.5, 32, 38.5], side < 0 ? "#ffffff80" : "#ffffff30", 1.8);
    // Swept wing with its flaps and a painted tip.
    c.beginPath();
    c.moveTo(38, 9);
    c.quadraticCurveTo(26, 22, 14, 40);
    c.lineTo(-20, 103);
    c.quadraticCurveTo(-26, 113, -37, 114);
    c.lineTo(-34, 100);
    c.lineTo(-15, 46);
    c.quadraticCurveTo(-13, 26, -19, 9);
    c.closePath();
    c.fillStyle = side < 0 ? "#f0f3ee" : metal;
    c.fill();
    c.save();
    c.clip();
    shape(c, [0, 98, -60, 92, -60, 130, 0, 130], accent);
    trace(c, [-10, 14, -8.5, 45, -27.5, 98], "#8f9e98", 1.2);
    trace(c, [30, 14, 9, 42, -24, 100], side < 0 ? "#ffffff" : "#ffffffa0", 2);
    c.restore();
    c.strokeStyle = edge;
    c.lineWidth = 1.7;
    c.stroke();
    // Tailplane.
    c.beginPath();
    c.moveTo(-84, 6);
    c.lineTo(-109, 38);
    c.quadraticCurveTo(-113, 42, -119, 42);
    c.lineTo(-117, 34);
    c.lineTo(-106, 6);
    c.closePath();
    c.fillStyle = side < 0 ? "#f0f3ee" : metal;
    c.fill();
    c.strokeStyle = edge;
    c.lineWidth = 1.5;
    c.stroke();
    trace(c, [-101, 11, -114, 35], "#8f9e98", 1.1);
  });
  // Fuselage.
  const tube = hull([
    -127, 0, -122, 4, -100, 9, -72, 12.5, -30, 13.5, 70, 13.5, 92, 12, 108, 8,
    117, 3.5, 119, 0,
  ]);
  body(c, tube, 13.5, { ...tone, ink: edge }, shell);
  // Flight deck windows wrap around the nose.
  shape(
    c,
    [
      98, -8.6, 104, -7.6, 108.5, -4, 109.5, 0, 108.5, 4, 104, 7.6, 98, 8.6,
      102, 4, 103, 0, 102, -4,
    ],
    "#1d3d47",
    PANE_EDGE,
    0.8,
  );
  trace(c, [103, 0, 109.5, 0], "#dfe5e0", 1);
  // The fin from above: a slim blade; its root runs forward as a stripe.
  trace(c, [-64, 0, 86, 0], accent, 3.6);
  shape(
    c,
    [-60, 0, -92, -3.4, -124, -2.6, -131, 0, -124, 2.6, -92, 3.4],
    accent,
    tone.ink,
    1.3,
  );
  trace(c, [-88, -1.2, -122, -1], "#ffffff70", 1.2);
}

export function propellerAir(c) {
  // The turning propeller: a faint disc seen edge-on, with two blades in it.
  ellipse(c, 84, 0, 4.6, 34, "#dfe9e766", "#ffffffb0", 1);
  trace(c, [84, -32, 84, 32], "#26332f66", 2.4);
}
/** A high-winged touring aeroplane. */
export function propeller(c, tone) {
  const shell = "#fbfaf3",
    edge = "#22332e",
    accent = tone.light ? tone.dark : tone.base;
  // Wheels in their fairings show in front of the wing.
  both(c, () => {
    rounded(c, 26, 17, 22, 9, 4.4, accent, tone.ink, 1.2);
    trace(c, [22, 12, 32, 20], edge, 2.6);
  });
  // Tailplane.
  const tail = hull([
    -90, 0, -91, 34, -88, 38, -80, 38, -72, 33, -66, 8, -66, 0,
  ]);
  paintPath(c, tail, "#eef1ec", edge, 1.6);
  clipped(c, tail, () =>
    both(c, () => shape(c, [-95, 27, -60, 27, -60, 42, -95, 42], accent)),
  );
  trace(c, [-82, -36, -82, 36], "#8f9e98", 1.2);
  // Fuselage with a painted cowling.
  const fuselage = hull([
    -97, 0, -94, 3, -70, 5.5, -36, 11, -8, 15.5, 40, 15.5, 64, 14, 76, 10.5, 80,
    5, 80.5, 0,
  ]);
  body(c, fuselage, 15.5, { ...tone, ink: edge }, shell);
  clipped(c, fuselage, () => {
    c.fillStyle = across(c, 15.5, [
      [0, mix(accent, "#ffffff", 0.35)],
      [0.35, accent],
      [0.7, accent],
      [1, mix(accent, "#06140f", 0.45)],
    ]);
    c.fillRect(50, -16, 34, 32);
    both(c, () =>
      shape(c, [-98, 0, -98, 5, -30, 16, 54, 16, 54, 9, -30, 7], accent),
    );
  });
  paintPath(c, fuselage, null, edge, 1.7);
  // Windscreen ahead of the wing.
  shape(
    c,
    [34, -13, 45, -11.5, 50, -6, 51, 0, 50, 6, 45, 11.5, 34, 13],
    glass(c, -12, 40),
    PANE_EDGE,
    1.2,
  );
  trace(c, [36, 0, 50.5, 0], "#101f22", 1.2);
  // The straight wing lies across the cabin roof.
  const wing = hull([
    2, 0, 2, 60, 4, 106, 8, 114, 18, 117, 30, 114, 35, 104, 37, 60, 37, 0,
  ]);
  clipped(c, fuselage, () => {
    c.translate(-4, 0);
    paintPath(c, wing, "#0b1b1648");
  });
  paintPath(c, wing, shell);
  clipped(c, wing, () => {
    c.fillStyle = along(c, 2, 37, [
      [0, "#04120e38"],
      [0.35, "#04120e00"],
      [0.8, "#ffffff00"],
      [1, "#ffffffc0"],
    ]);
    c.fillRect(0, -120, 40, 240);
    both(c, () => {
      shape(c, [0, 84, 40, 84, 40, 96, 0, 96], accent);
      shape(c, [0, 101, 40, 101, 40, 120, 0, 120], accent);
      trace(c, [9.5, 18, 9.5, 82], "#8f9e98", 1.2);
      trace(c, [2, 50, 9.5, 50], "#8f9e98", 1.2);
    });
  });
  paintPath(c, wing, null, edge, 1.7);
  rounded(c, 12, -7, 15, 14, 3, glass(c, -12, 30), "#46554f", 1.1);
  // Fin and spinner.
  shape(
    c,
    [-62, 0, -84, -2.4, -100, -2, -103, 0, -100, 2, -84, 2.4],
    accent,
    tone.ink,
    1.2,
  );
  both(c, () => ellipse(c, 73, 9, 2.6, 1.7, "#1a2523"));
  paintPath(c, hull([79, 0, 79, 5, 79, 5, 86, 4, 90, 0]), CHROME, edge, 1.2);
}
