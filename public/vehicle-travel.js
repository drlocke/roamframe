/** Everything that is not a car: motorcycle, buses, trains, ships and aircraft,
 * seen from above like the cars, and the upright badges of walker and cyclist.
 * A phone shows the film at a third of its size, so each of them is built around
 * the one shape that tells it from the others.
 * See vehicle-brush.js for the units.
 *
 * `…Ground` functions draw what lies on the water around a ship and `…Air`
 * functions a turning propeller: both are translucent and take no part in the
 * pale edge and the shadow. A `…Rig` depends on the heading. */
import {
  across,
  along,
  body,
  both,
  brightness,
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

const PANE_EDGE = "#0e2522";

/** The colours of an aircraft. Its wings have to stand out from pale land and
 * water: the lighter the paint, the more it is deepened. */
function livery(tone) {
  const amount = Math.max(
      0,
      Math.min(0.6, (brightness(tone.base) - 0.5) * 1.4),
    ),
    paint = mix(tone.base, "#0c2a24", amount);
  return {
    paint,
    deep: mix(paint, "#06140f", 0.45),
    ink: mix(paint, "#081713", 0.86),
  };
}

/** An arm or a leg: a rounded limb with an outline. */
function limb(c, flat, color, width, outline = INK) {
  trace(c, flat, outline, width + 2.2);
  trace(c, flat, color, width);
}

/** A motorcycle and its rider. What tells it from above is the long thin line
 * of the wheels, the wide bar and the helmet: nothing else competes with them. */
export function motorcycle(c, tone) {
  for (const x of [-62, 28]) {
    rounded(c, x, -6.5, 35, 13, 6, RUBBER, "#08120f", 1.4);
    trace(c, [x + 7, 0, x + 28, 0], "#6d7d78", 2.2);
  }
  // A wide bar with dark grips.
  const bar = [15, -29, 23, -16, 25, 0, 23, 16, 15, 29];
  curve(c, bar, INK, 7.4);
  curve(c, bar, CHROME, 3.6);
  both(c, () => trace(c, [14, 30, 18.6, 22], "#101b18", 7.6));
  // Tail, tank and headlamp fairing are one painted shape.
  const frame = hull([
    -47, 0, -45, 6, -32, 8.5, -8, 8, 8, 12, 22, 11, 34, 10, 44, 6, 48, 0,
  ]);
  body(c, frame, 12, tone);
  paintPath(c, frame, null, INK, 2.2);
  ellipse(c, 41, 0, 5, 5.6, LAMP, INK, 1.6);
  // The rider's jacket stays pale or dark, whichever leaves the paint alone.
  const jacket = tone.light ? "#33423e" : "#56655f";
  both(c, () => limb(c, [-12, 14, 3, 24, 15, 25], jacket, 8));
  paintPath(
    c,
    smooth([
      -25, 0, -23, 12, -14, 19, -5, 17, -2, 8, -1, 0, -2, -8, -5, -17, -14, -19,
      -23, -12,
    ]),
    jacket,
    INK,
    2.2,
  );
  ellipse(c, 0, 0, 12.4, 11.6, CREAM, INK, 2.2);
  shape(c, [5, -9, 10.4, -5.4, 12, 0, 10.4, 5.4, 5, 9, 6.6, 0], "#1d3d47");
  trace(c, [-11, 0, 3, 0], tone.light ? tone.dark : tone.base, 4.4);
}

/** An upright badge for travel on foot or by bicycle: a figure this small says
 * at once what a view from above cannot. */
function badge(c, tone) {
  const figure = tone.light ? "#1f3a30" : "#fffef3";
  ellipse(c, 0, 0, 41, 41, tone.base, tone.ink, 1.8);
  const sheen = c.createLinearGradient(0, -40, 0, 40);
  sheen.addColorStop(0, "#ffffff3d");
  sheen.addColorStop(0.5, "#ffffff00");
  sheen.addColorStop(1, "#04120e3d");
  ellipse(c, 0, 0, 40, 40, sheen);
  return { figure, second: tone.light ? "#d9694b" : "#f0c38b" };
}

/** A touring cyclist on the badge: the wheels are the largest thing on it. */
export function bicycle(c, tone) {
  const { figure, second } = badge(c, tone),
    ring = (x) => {
      c.beginPath();
      c.arc(x, 11, 11.6, 0, Math.PI * 2);
      c.strokeStyle = figure;
      c.lineWidth = 3.8;
      c.stroke();
    };
  ring(-17.5);
  ring(17.5);
  // Frame: stays, seat tube, top and down tube, fork and bar.
  trace(c, [-17.5, 11, -8.5, -4.5, 10.5, -4.5, -1, 11, -17.5, 11], second, 3.2);
  trace(c, [-8.5, -4.5, -1, 11], second, 3.2);
  trace(c, [17.5, 11, 9.8, -8.5, 14.5, -9.5], second, 3.2);
  // Rider: one leg on the pedal, back bent over the bar, arm, head.
  trace(c, [-8, -8, 3.4, -1, 0, 11], figure, 5.4);
  trace(c, [-8, -8.6, 2.6, -19], figure, 8.4);
  trace(c, [3, -18, 7.4, -10.4, 13.6, -9.6], figure, 4.4);
  ellipse(c, 9.4, -25.4, 5.6, 5.6, figure);
}

/** A hiker with a backpack and a pole. */
export function walker(c, tone) {
  const { figure, second } = badge(c, tone);
  // Trekking pole, far leg, backpack, near limbs: from back to front.
  trace(c, [14, -4, 19.5, 26], figure, 2.4);
  curve(c, [-1, 4, -6.5, 14, -14.5, 25], figure, 6.8);
  c.save();
  c.rotate(0.12);
  rounded(c, -15, -15, 12.5, 19.5, 5, second, tone.base, 1.8);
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

/** Two short carriages with doors, a driver's cab at both ends. More of them
 * would only make a thin line of it on a phone. */
export function train(c, tone) {
  const half = 29,
    roof = "#cdd5cf";
  bellows(c, 0, 22, 12);
  const end = hull([
    5, 0, 5, 27, 5, 27, 9, 29, 98, 29, 118, 26, 131, 18, 137, 8, 138, 0,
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
  for (const dir of [1, -1]) {
    c.save();
    // The rear end is the front one turned round, with the light kept above.
    c.scale(dir, 1);
    carriage(end, 5, 104);
    paintPath(
      c,
      hull([
        107, 0, 105, 22.5, 105, 22.5, 117, 21.5, 125.6, 14, 128.6, 6, 129, 0,
      ]),
      "#101f22",
      PANE_EDGE,
      1,
    );
    paintPath(
      c,
      hull([111, 0, 109, 19, 109, 19, 117, 17.8, 123, 11.6, 125.6, 5, 126, 0]),
      glass(c, -20, 20),
    );
    both(c, () =>
      ellipse(c, 128.6, 15, 3.8, 4.2, dir > 0 ? LAMP : TAIL, tone.ink, 0.9),
    );
    roofUnit(c, dir > 0 ? 46 : 20, -11.5, 40, 23);
    if (dir < 0) roofUnit(c, 70, -10, 24, 20);
    c.restore();
  }
  pantograph(c, 26, 19);
}

/** Three sleek carriages: bullet noses, a smooth pale roof, speed stripes. */
export function highspeed(c, tone) {
  const half = 27,
    edge = "#22332e",
    stripe = tone.light ? tone.dark : tone.base,
    shell = tone.light ? "#fdfbf4" : "#f4f3ec";
  for (const x of [-37, 37]) bellows(c, x, 23, 8);
  const middle = hull([
      -33, 0, -33, 26, -33, 26, -30, 27, 30, 27, 33, 26, 33, 26, 33, 0,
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
  carriage(middle, () => {
    c.beginPath();
    c.rect(-40, 14.5, 80, 8);
  });
  for (const dir of [1, -1]) {
    c.save();
    c.scale(dir, 1);
    c.translate(-36, 0);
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
    rounded(c, 88, -9, 56, 18, 5, "#dde2dc", "#93a19b", 1);
    trace(c, [95, -3.5, 137, -3.5], "#aab6b0", 1.4);
    trace(c, [95, 3.5, 137, 3.5], "#aab6b0", 1.4);
    c.restore();
  }
  pantograph(c, -2, 17);
}

/** Three short, boxy modules with generous glass ends. */
export function tram(c, tone) {
  const half = 25,
    cream = tone.light ? "#fffdf6" : CREAM;
  for (const x of [-36, 36]) bellows(c, x, 21, 12);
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
  module(
    hull([-30, 0, -30, 23, -30, 23, -27, 25, 27, 25, 30, 23, 30, 23, 30, 0]),
    -30,
    30,
  );
  const end = hull([
    42, 0, 42, 23, 42, 23, 45, 25, 96, 25, 108, 22, 115, 14, 117.5, 0,
  ]);
  for (const dir of [1, -1]) {
    c.save();
    c.scale(dir, 1);
    module(end, 42, 92);
    // Panoramic driver's glass takes up most of the rounded end.
    const front = hull([
      93, 0, 92, 14, 93, 20, 100, 20.5, 108, 16.5, 112, 8, 113, 0,
    ]);
    paintPath(c, front, "#101f22", PANE_EDGE, 1.2);
    paintPath(
      c,
      hull([99, 0, 97, 17, 97, 17, 103, 16, 108.4, 10, 110, 4, 110.2, 0]),
      glass(c, -18, 18),
    );
    both(c, () =>
      ellipse(c, 111.4, 14.5, 3, 3.6, dir > 0 ? LAMP : TAIL, tone.ink, 0.9),
    );
    roofUnit(c, 52, -9, 30, 18);
    c.restore();
  }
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

export function sailboatGround(c) {
  wake(c, -70, 19, 36, 76);
}
/** The hull of a yacht. Its sails are a separate part, see below. */
export function sailboat(c, tone) {
  const outline = hull([
    -72, 0, -72, 13, -72, 13, -54, 18, -22, 21, 10, 20.5, 40, 15, 62, 7.5, 78,
    0, 78, 0,
  ]);
  body(c, outline, 21, tone);
  paintPath(c, outline, null, INK, 2.4);
  const deck = hull([
    -66, 0, -66, 9, -66, 9, -52, 13, -22, 15.5, 9, 15, 36, 10.5, 54, 5, 64, 0,
    64, 0,
  ]);
  paintPath(c, deck, "#e3c394", "#5a3d1f", 1);
  clipped(c, deck, () => {
    for (let y = -12; y <= 12; y += 4)
      trace(c, [-70, y, 66, y], "#a97f4c70", 0.8);
  });
  rounded(c, -58, -7.5, 30, 15, 3.4, "#7c5a35", "#3c2814", 1.2);
  ellipse(c, -48, 0, 1.6, 5, "#fffdf5", INK, 0.9);
  rounded(c, -20, -8, 38, 16, 6, "#fffdf5", "#46554f", 1.2);
}
/** The sails of the yacht. From straight above they are thin lines, so they are
 * drawn as if seen from a little to the south: the mast always points up the
 * screen while the hull turns below it. The shape follows the heading without a
 * jump, and it never sails upside down. With an `edge` colour and width only
 * the outer edge is drawn, to go beneath the hull. */
export function sailboatRig(c, tone, heading, edge = null) {
  const up = [-Math.sin(heading), -Math.cos(heading)],
    // Sailing up or down the screen, the sails swing out to the side on which
    // they open widest. Between the two sides they pass over the hull, full.
    fill = up[0] ** 2,
    side = Math.max(-1, Math.min(1, (up[0] * up[1]) / 0.08)),
    belly = 60 * fill * (1 - Math.abs(side)),
    foot = [13, 0],
    boom = [-61 + 9 * fill, -4 * (1 - fill) + 46 * fill * side],
    clew = [23, -4 * (1 - fill) + 36 * fill * side],
    bow = [74, 0],
    top = (height, rake) => [
      foot[0] + up[0] * height - rake,
      foot[1] + up[1] * height,
    ],
    head = top(80, 14),
    hoist = top(66, 6),
    between = (a, b, dx, dy) => [
      (a[0] + b[0]) / 2 + dx,
      (a[1] + b[1]) / 2 + dy,
      ...b,
    ],
    // A short edge bulges less than a long one.
    bulge = Math.min(1, Math.hypot(head[0] - boom[0], head[1] - boom[1]) / 90),
    main = new Path2D(),
    jib = new Path2D();
  main.moveTo(...foot);
  main.lineTo(...head);
  main.quadraticCurveTo(
    ...between(head, boom, -20 * bulge, 16 * fill * side * bulge + belly),
  );
  main.quadraticCurveTo(...between(boom, foot, 0, 5 - 2 * fill));
  main.closePath();
  jib.moveTo(...bow);
  jib.lineTo(...hoist);
  jib.quadraticCurveTo(
    ...between(hoist, clew, -4 + 10 * fill, 20 * fill * side + belly),
  );
  jib.quadraticCurveTo(...between(clew, bow, 0, 6));
  jib.closePath();
  const mast = [...foot, ...head],
    spar = [...foot, ...boom];
  if (edge) {
    for (const sail of [jib, main])
      paintPath(c, sail, edge.color, edge.color, edge.width + 2.4);
    trace(c, mast, edge.color, edge.width + 4.6);
    trace(c, spar, edge.color, edge.width + 4.6);
    return;
  }
  const band = tone.light ? tone.dark : tone.base,
    across = (share) => {
      const at = (from, k) => from[k] + (head[k] - from[k]) * share,
        luff = [at(foot, 0), at(foot, 1)];
      // Beyond the rear edge, which is curved.
      return [
        ...luff,
        luff[0] + (at(boom, 0) - luff[0]) * 1.7,
        luff[1] + (at(boom, 1) - luff[1]) * 1.7,
      ];
    },
    low = across(0.3),
    high = across(0.52);
  for (const [sail, color] of [
    [jib, "#efeee2"],
    [main, "#fffef8"],
  ])
    paintPath(c, sail, color);
  clipped(c, main, () =>
    shape(c, [...low, high[2], high[3], high[0], high[1]], band),
  );
  for (const sail of [jib, main]) paintPath(c, sail, null, INK, 2.4);
  trace(c, mast, INK, 4.6);
  trace(c, mast, "#e4ebe8", 2);
  trace(c, spar, INK, 4.6);
  trace(c, spar, "#e3b682", 2.2);
}

/** A twin-engined airliner. It crosses pale maps, dark seas and imagery at the
 * smallest scale of the film, so it is plump and simple: broad wings and tail in
 * the paint colour, a light body between them, and a strong dark outline. */
export function airliner(c, tone) {
  const { paint, deep, ink } = livery(tone),
    shell = "#fdfcf6",
    outline = 3.2;
  both(c, (side) => {
    // Engines first: the wing covers their rear half.
    rounded(c, 8, 33.5, 43, 18, 8, shell, ink, outline);
    rounded(c, 41, 35, 8.6, 15, 4, "#22363a");
    const wing = new Path2D(),
      tail = new Path2D();
    wing.moveTo(46, 10);
    wing.quadraticCurveTo(38, 24, 26, 40);
    wing.lineTo(-13, 92);
    wing.quadraticCurveTo(-20, 101, -34, 100);
    wing.quadraticCurveTo(-39, 99, -38, 94);
    wing.lineTo(-22, 46);
    wing.quadraticCurveTo(-20, 28, -28, 10);
    wing.closePath();
    tail.moveTo(-62, 6);
    tail.lineTo(-88, 40);
    tail.quadraticCurveTo(-93, 46, -104, 45);
    tail.quadraticCurveTo(-107, 44, -106, 40);
    tail.lineTo(-98, 6);
    tail.closePath();
    for (const surface of [wing, tail]) {
      paintPath(c, surface, side < 0 ? mix(paint, "#ffffff", 0.14) : paint);
      clipped(c, surface, () => {
        // The front edge catches the light, flaps darken the rear one.
        if (surface === wing) {
          shape(c, [-60, 78, 40, 78, 40, 87, -60, 87], shell);
          trace(c, [-18, 14, -11, 46, -29, 98], deep, 2.2);
          trace(c, [41, 14, 21, 40, -17, 91], "#ffffff70", 3.4);
        } else trace(c, [-66, 6, -92, 40], "#ffffff70", 3);
      });
      paintPath(c, surface, null, ink, outline);
    }
  });
  const tube = hull([
    -108, 0, -103, 5, -84, 11, -56, 16, -24, 17.5, 58, 17.5, 80, 15.5, 95, 10,
    103, 4, 105, 0,
  ]);
  body(c, tube, 17.5, { ink }, shell);
  paintPath(c, tube, null, ink, outline);
  // The flight deck: one dark band around the nose.
  shape(
    c,
    [
      76, -13, 86, -11, 94, -6, 96, 0, 94, 6, 86, 11, 76, 13, 82, 6, 83.5, 0,
      82, -6,
    ],
    "#1d3d47",
    ink,
    1,
  );
  trace(c, [84, 0, 95, 0], shell, 1.6);
  // The fin from above: a slim blade that runs into the spine.
  trace(c, [-50, 0, 62, 0], paint, 4.4);
  shape(
    c,
    [-44, 0, -84, -5, -110, -4.4, -115, 0, -110, 4.4, -84, 5],
    paint,
    ink,
    2.6,
  );
}

export function propellerAir(c) {
  // The turning propeller: a faint disc seen edge-on, with two blades in it.
  ellipse(c, 88, 0, 5.4, 38, "#dfe9e780", "#ffffffc0", 1.2);
  trace(c, [88, -36, 88, 36], "#26332f80", 3.2);
}
/** A high-winged touring aeroplane: one broad straight wing across a stout
 * light body, painted like the airliner. */
export function propeller(c, tone) {
  const { paint, deep, ink } = livery(tone),
    shell = "#fdfcf6",
    outline = 3.2;
  // Wheels in their fairings show in front of the wing.
  both(c, () => {
    trace(c, [26, 12, 38, 24], ink, 4);
    rounded(c, 30, 20, 26, 11, 5.4, shell, ink, 2.4);
  });
  const tail = hull([
    -90, 0, -92, 34, -88, 41, -76, 42, -66, 37, -58, 8, -58, 0,
  ]);
  paintPath(c, tail, paint);
  clipped(c, tail, () => {
    trace(c, [-80, -40, -80, 40], deep, 2);
    both(c, () => trace(c, [-59, 8, -67, 40], "#ffffff70", 3));
  });
  paintPath(c, tail, null, ink, outline);
  const fuselage = hull([
    -98, 0, -95, 4, -70, 7.5, -36, 13, -8, 18.5, 44, 18.5, 66, 17, 79, 12.5, 84,
    6, 84.5, 0,
  ]);
  body(c, fuselage, 18.5, { ink }, shell);
  clipped(c, fuselage, () => {
    // A painted cowling, and a cheat line that narrows towards the tail.
    c.fillStyle = across(c, 18.5, [
      [0, mix(paint, "#ffffff", 0.35)],
      [0.35, paint],
      [0.7, paint],
      [1, deep],
    ]);
    c.fillRect(60, -20, 30, 40);
    trace(c, [-96, 0, 0, 0], paint, 5);
  });
  paintPath(c, fuselage, null, ink, outline);
  paintPath(
    c,
    hull([36, 0, 36, 15, 36, 15, 48, 13.5, 55, 8, 57, 0]),
    glass(c, -12, 40),
    ink,
    2,
  );
  const wing = hull([
    -6, 0, -6, 60, -4, 86, 1, 95, 18, 98, 34, 95, 40, 86, 42, 60, 42, 0,
  ]);
  clipped(c, fuselage, () => {
    c.translate(-6, 0);
    paintPath(c, wing, "#0b1b1650");
  });
  paintPath(c, wing, paint);
  clipped(c, wing, () => {
    both(c, () => shape(c, [-10, 70, 46, 70, 46, 81, -10, 81], shell));
    trace(c, [4, -92, 4, 92], deep, 2.2);
    trace(c, [38.5, -92, 38.5, 92], "#ffffff70", 3.6);
    c.fillStyle = across(c, 98, [
      [0, "#ffffff38"],
      [0.5, "#ffffff00"],
    ]);
    c.fillRect(-10, -100, 60, 200);
  });
  paintPath(c, wing, null, ink, outline);
  rounded(c, 9, -9, 20, 18, 4, glass(c, -14, 34), ink, 2);
  shape(
    c,
    [-52, 0, -80, -4, -100, -3.6, -105, 0, -100, 3.6, -80, 4],
    paint,
    ink,
    2.4,
  );
  paintPath(c, hull([83, 0, 83, 6, 83, 6, 92, 4.5, 97, 0]), CHROME, ink, 2);
}
