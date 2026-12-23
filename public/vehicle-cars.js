/** Everyday cars, seen from above. Generic designs of our own: none of them
 * depicts a particular make, and none carries a badge. See vehicle-brush.js for
 * the units; every function gets a context and the `tones` of the paint. */
import {
  along,
  across,
  body,
  both,
  CHROME,
  clipped,
  CREAM,
  curve,
  ellipse,
  glass,
  hull,
  INK,
  LAMP,
  mirrors,
  paintPath,
  rounded,
  shape,
  TAIL,
  trace,
  tyres,
} from "./vehicle-brush.js";

const CABIN = "#101f22",
  PANE_EDGE = "#0e2522";

function pane(c, flat, a, b) {
  shape(c, flat, glass(c, a, b), PANE_EDGE, 0.8);
}
/** A curved windscreen from its half outline; its rear corners are sharp. */
function screen(c, half, edge = PANE_EDGE, width = 0.8) {
  paintPath(c, hull(half), glass(c), edge, width);
}
/** Side windows between the roof and the shoulders; the lit side is brighter. */
function sideWindows(c, ...windows) {
  both(c, (side) => {
    for (const flat of windows)
      shape(c, flat, side < 0 ? "#83a5a8" : "#315864", PANE_EDGE, 0.8);
  });
}
/** A roof panel with a soft reflection on the lit side. */
function roof(c, path, half, fill) {
  paintPath(c, path, fill);
  clipped(c, path, () => {
    c.fillStyle = across(c, half, [
      [0, "#ffffff80"],
      [0.3, "#ffffff26"],
      [0.45, "#ffffff00"],
      [0.75, "#04120e00"],
      [1, "#04120e3d"],
    ]);
    c.fillRect(-300, -half, 600, half * 2);
  });
  paintPath(c, path, null, "#0b1b1699", 0.9);
}
/** Two creases that run along the bonnet. */
function creases(c, flat) {
  both(c, (side) =>
    curve(c, flat, side < 0 ? "#ffffff70" : "#04120e66", side < 0 ? 1.3 : 1.1),
  );
}
function doors(c, half, seams, handles) {
  both(c, (side) => {
    for (const x of seams)
      trace(c, [x, half - 4.5, x, half - 0.5], "#04120e80", 0.9);
    for (const x of handles)
      trace(
        c,
        [x, half - 1.8, x + 5, half - 1.8],
        side < 0 ? "#ffffffb0" : "#ffffff70",
        1.1,
      );
  });
}

/** Short, round and two-tone, with the roof running right to the tail. */
export function hatchback(c, tone) {
  tyres(c, [-41, 39], 31, 2.4, 22, "#a9b7b3");
  body(
    c,
    hull([
      -65, 0, -64, 19, -60, 27, -46, 32, -20, 30.5, 14, 30, 35, 32, 49, 29.5,
      59, 21, 64, 10, 65, 0,
    ]),
    32,
    tone,
  );
  rounded(c, -66.5, -20, 5, 40, 2, "#22302c", INK, 0.8);
  paintPath(
    c,
    hull([-59, 0, -58, 19, -52, 25, -34, 27.5, 2, 26.5, 19, 23, 29, 16, 31, 0]),
    CABIN,
    PANE_EDGE,
  );
  pane(c, [-59, -18, -51, -19, -50, 0, -51, 19, -59, 18], -20, 20);
  screen(c, [8, 0, 8, 20, 8, 20, 19, 20.4, 27, 15, 30, 8, 31, 0]);
  sideWindows(
    c,
    [-46, 22.5, -43, 26.5, -22, 27.5, -22, 22.5],
    [-19, 22.5, -19, 27.5, 2, 26.5, 15, 22.8],
  );
  roof(
    c,
    hull([-51, 0, -50, 17, -46, 21.5, -28, 22.5, 0, 21.5, 7, 18, 9.5, 0]),
    22.5,
    tone.contrast,
  );
  rounded(c, -26, -13, 22, 26, 4, glass(c, -20, 20), "#0b1b16aa", 0.9);
  rounded(c, -55, -17, 4, 34, 1.6, tone.contrast, "#0b1b1699", 0.8);
  creases(c, [33, 14, 48, 13, 56, 10]);
  doors(c, 31, [-20.5, 9], [-31, -9]);
  mirrors(c, 17, 31, tone.contrast, 6.5);
  // Big round lamps give the small car its friendly face.
  both(c, () => {
    ellipse(c, 53, 20.5, 6.2, 5.6, LAMP, tone.ink, 1.1);
    ellipse(c, 54, 20.5, 2.6, 2.4, "#ffffff", "#8fa3a0", 0.8);
    rounded(c, -64.5, 20, 4, 8, 1.6, TAIL, tone.ink, 0.7);
  });
  rounded(c, 60.5, -10, 4.5, 20, 2, "#14231f", CHROME, 0.8);
}

/** Three clear boxes: long bonnet, cabin in the middle and a boot lid. */
export function sedan(c, tone) {
  tyres(c, [-49, 49], 30.5, 2.6, 24, "#a9b7b3");
  body(
    c,
    hull([
      -82, 0, -81, 20, -76, 27, -60, 31, -30, 30.5, 20, 30, 46, 31, 64, 29, 76,
      21, 81, 10, 82, 0,
    ]),
    31,
    tone,
  );
  paintPath(
    c,
    hull([-58, 0, -56, 18, -46, 24, -28, 27, 4, 26.5, 20, 23, 31, 17, 33, 0]),
    CABIN,
    PANE_EDGE,
  );
  pane(c, [-57, -16, -36, -20, -33, 0, -36, 20, -57, 16, -58, 0], -22, 22);
  screen(c, [5, 0, 5, 20, 5, 20, 19, 20.6, 29, 16, 32.4, 8, 33, 0]);
  sideWindows(
    c,
    [-45, 22, -40, 25, -17, 27.5, -17, 22.3],
    [-14, 22.3, -14, 27.5, 5, 26.5, 17, 22.6],
  );
  roof(
    c,
    hull([-37, 0, -36, 17, -32, 21, -18, 22, 0, 21, 4.5, 18, 7, 0]),
    22,
    tone.base,
  );
  // Boot lid, bonnet seams and a slim chrome line around the windows.
  curve(c, [-61, -22, -64, 0, -61, 22], "#04120e70", 1);
  curve(c, [-79, -17, -78, 0, -79, 17], "#ffffff45", 1);
  creases(c, [35, 18, 56, 17, 72, 12]);
  creases(c, [36, 8, 60, 7, 75, 5]);
  both(c, () => {
    trace(c, [-46, 25.4, -28, 28.6, 5, 28, 20, 24.6], "#d5dedbb0", 0.9);
    shape(c, [66, 27.5, 75, 22, 79, 14, 74, 15.5, 68, 21], LAMP, tone.ink, 0.9);
    shape(c, [-81, 12, -77.5, 13, -75, 26, -79, 23.5], TAIL, tone.ink, 0.8);
  });
  doors(c, 30.5, [-15.5, 11], [-26, -4]);
  mirrors(c, 20, 30.5, tone.base, 7);
  rounded(c, 77, -12, 5, 24, 2.2, "#14231f", CHROME, 1);
  for (let y = -8; y <= 8; y += 4) trace(c, [78.5, y, 81, y], "#7f908b", 0.8);
  shape(c, [-31, -1.6, -23, 0, -31, 1.6], tone.dark, tone.ink, 0.6);
}

/** Tall and broad, with dark cladding, silver rails and a holiday roof box. */
export function suv(c, tone) {
  tyres(c, [-47, 47], 34, 3, 27, "#a9b7b3");
  // Cladding shows as a dark skirt around the painted body.
  paintPath(
    c,
    hull([
      -81, 0, -81, 26, -81, 26, -74, 33, -58, 36, -34, 34, 30, 34, 46, 36, 62,
      34, 74, 28, 80, 16, 81, 0,
    ]),
    "#26332f",
    INK,
    1.4,
  );
  body(
    c,
    hull([
      -78, 0, -78, 24, -78, 24, -71, 30, -54, 32.5, -30, 32, 30, 32, 48, 32.5,
      64, 30, 74, 23, 78, 12, 79, 0,
    ]),
    32.5,
    tone,
  );
  paintPath(
    c,
    hull([-74, 0, -73, 22, -66, 27, -40, 29, 10, 28.5, 24, 25, 35, 19, 37, 0]),
    CABIN,
    PANE_EDGE,
  );
  pane(c, [-73, -20, -66, -22, -65, 0, -66, 22, -73, 20], -22, 22);
  screen(c, [15, 0, 15, 22, 15, 22, 25, 22.3, 33.4, 18, 36.4, 9, 37, 0]);
  sideWindows(
    c,
    [-64, 24, -60, 27.5, -40, 29, -40, 24.5],
    [-37, 24.5, -37, 29, -13, 29, -13, 24.5],
    [-10, 24.5, -10, 29, 10, 28.5, 21, 24.5],
  );
  roof(
    c,
    hull([-66, 0, -65, 20, -60, 24, -30, 24.5, 6, 24, 14, 20, 17, 0]),
    24.5,
    tone.base,
  );
  rounded(c, -4, -18, 16, 36, 3.5, glass(c, -20, 20), "#0b1b16", 0.9);
  both(c, (side) => {
    trace(c, [-59, 22.4, 7, 22.4], "#0b1b16", 3.4);
    trace(c, [-58, 21.9, 6, 21.9], side < 0 ? "#e9efec" : "#9fb0ab", 1.7);
  });
  for (const x of [-47, -17]) {
    rounded(c, x - 2.2, -23, 4.4, 46, 1.4, "#c3cecb", INK, 0.8);
  }
  // Roof box: charcoal, tapered towards the front.
  const box = hull([
    -61, 0, -61, 11, -61, 11, -55, 13.5, -30, 13.5, -16, 10.5, -9, 5, -8, 0,
  ]);
  paintPath(c, box, "#33423e", "#0b1b16", 1.4);
  clipped(c, box, () => {
    c.fillStyle = across(c, 14, [
      [0, "#ffffff80"],
      [0.32, "#ffffff1f"],
      [1, "#00000040"],
    ]);
    c.fillRect(-62, -14, 60, 28);
  });
  trace(c, [-54, 0, -15, 0], "#ffffff2e", 1.2);
  creases(c, [40, 21, 60, 20, 72, 15]);
  creases(c, [41, 10, 72, 9]);
  doors(c, 32.3, [-38, -11.5, 15], [-26, -1]);
  mirrors(c, 24, 33, "#26332f", 8);
  both(c, () => {
    shape(c, [68, 27, 75, 21, 77.5, 12, 72, 13, 67, 20], LAMP, tone.ink, 0.9);
    rounded(c, -79.5, 14, 4.5, 14, 1.4, TAIL, tone.ink, 0.8);
  });
  rounded(c, 74.5, -11, 5.5, 22, 1.8, "#14231f", CHROME, 1);
}

/** One uninterrupted drop: a glass canopy from bonnet to tail, light bars
 * instead of a grille and closed aero wheels. */
export function electric(c, tone) {
  tyres(c, [-46, 47], 31, 2.8, 26, "#e4ebe8");
  body(
    c,
    hull([
      -76, 0, -75, 17, -69, 26, -52, 32, -24, 31, 20, 31, 48, 32, 64, 27, 74,
      16, 78, 0,
    ]),
    32,
    tone,
  );
  const canopy = hull([
    -66, 0, -63, 15, -50, 22, -26, 26, 8, 25.5, 28, 20, 39, 11, 42, 0,
  ]);
  paintPath(c, canopy, "#0f2329", PANE_EDGE, 1.2);
  clipped(c, canopy, () => {
    c.fillStyle = along(c, -66, 42, [
      [0, "#6f98a166"],
      [0.25, "#1b3b4800"],
      [0.62, "#2c5866"],
      [1, "#8fb7bd"],
    ]);
    c.fillRect(-70, -30, 116, 60);
    // One long reflection that follows the curve of the glass.
    shape(
      c,
      [
        -60, -9, -40, -17, -10, -20.5, 16, -19, 30, -12, 12, -14, -14, -15.5,
        -40, -12,
      ],
      "#e4f6f680",
    );
    shape(c, [22, -26, 30, -26, 22, 26, 14, 26], "#ffffff24");
  });
  both(c, () => {
    trace(c, [8, 25.5, 14, 17, 17, 6, 17.5, 0], "#0b1b16", 2);
    trace(c, [-30, 25.6, -33, 14, -34, 0], "#0b1b16", 1.6);
  });
  sideWindows(
    c,
    [-44, 24.5, -28, 28, -12, 28.4, -12, 25.4],
    [-9, 25.4, -9, 28.4, 8, 28, 24, 23],
  );
  creases(c, [44, 13, 58, 13, 70, 9]);
  doors(c, 31, [-10.5, 17], []);
  mirrors(c, 24, 31, "#1c2b28", 6);
  // Light signature: one bar around the whole nose and one across the tail.
  c.lineJoin = "round";
  const nose = [63.5, -26, 71.5, -17, 75.4, 0, 71.5, 17, 63.5, 26],
    tail = [-66, -26, -71.6, -16, -73.6, 0, -71.6, 16, -66, 26];
  curve(c, nose, "#0d2a2c", 5);
  curve(c, nose, "#d9fbff", 2.8);
  curve(c, tail, "#3a1210", 4.8);
  curve(c, tail, "#ff6a5c", 2.6);
  // A small lightning bolt on the bonnet.
  shape(
    c,
    [66, 1.6, 56, -5.2, 56.5, -0.9, 47, -1.6, 57.5, 5.2, 57, 0.9],
    tone.light ? "#1f6b70" : "#c9fbff",
    tone.ink,
    0.8,
  );
}

function seat(c, x, y, w = 17, h = 17) {
  const leather = "#d19a63";
  rounded(c, x, y - h / 2, w, h, 4, leather, "#4a2c17", 1);
  rounded(c, x + 5, y - h / 2 + 3, w - 7, h - 6, 2.5, "#e3b682");
  rounded(c, x - 3, y - h / 2 + 1, 6.5, h - 2, 3, "#b77c47", "#4a2c17", 1);
  rounded(c, x - 5, y - 4.5, 4.5, 9, 2, "#dca873", "#4a2c17", 0.9);
}
/** Roof down: tan seats, a steering wheel and the folded hood behind them. */
export function convertible(c, tone) {
  tyres(c, [-46, 45], 30.5, 2.6, 24, "#c4cfcb");
  body(
    c,
    hull([
      -75, 0, -74, 15, -68, 25, -50, 31.5, -26, 30, 14, 29.5, 42, 31, 60, 27.5,
      71, 17, 76, 0,
    ]),
    31.5,
    tone,
  );
  // The open cabin: carpet, then seats, dashboard and wheel.
  const tub = hull([
    -44, 0, -44, 20, -44, 20, -38, 25, -10, 25.5, 16, 24, 22, 20, 24, 0,
  ]);
  paintPath(c, tub, "#2b211b", tone.ink, 1.6);
  for (const y of [-12, 12]) {
    seat(c, -36, y, 13, 18);
    seat(c, -10, y, 17, 18);
  }
  rounded(c, -9, -2.2, 24, 4.4, 1.6, "#4b382b");
  paintPath(
    c,
    hull([15, 0, 13, 23.5, 13, 23.5, 20, 22, 23.4, 12, 24, 0]),
    "#3b2c23",
    "#1a120d",
    0.8,
  );
  c.beginPath();
  c.ellipse(11, -12, 2.6, 7, 0, 0, Math.PI * 2);
  c.strokeStyle = "#f0e8d8";
  c.lineWidth = 1.8;
  c.stroke();
  // Windscreen in a bright frame.
  screen(
    c,
    [25.5, 0, 24, 12, 18, 24.4, 18, 24.4, 26, 22, 32, 13, 34, 0],
    CHROME,
    1.6,
  );
  // Folded hood under its cover.
  const hood = hull([-59, 0, -58, 15, -53, 23, -46, 25, -43, 22, -42, 0]);
  paintPath(c, hood, "#e9dfc9", "#4b3f30", 1.2);
  curve(c, [-54, -21, -56, 0, -54, 21], "#a8987c", 1);
  curve(c, [-48, -23, -49.5, 0, -48, 23], "#a8987c", 1);
  curve(c, [-63, -15, -65, 0, -63, 15], "#04120e66", 1);
  creases(c, [36, 16, 54, 15, 67, 9]);
  creases(c, [38, 6, 71, 4]);
  doors(c, 30, [-20, 17], [-15]);
  mirrors(c, 18, 30, CHROME, 6.5);
  both(c, () => {
    ellipse(c, 61, 19.5, 6.4, 4.8, LAMP, tone.ink, 1);
    ellipse(c, 62, 19.5, 2.6, 2.2, "#ffffff", "#8fa3a0", 0.7);
    shape(c, [-73, 10, -70, 11, -65.5, 24, -69.5, 21], TAIL, tone.ink, 0.8);
  });
  rounded(c, 71, -9, 4.6, 18, 2.2, "#14231f", CHROME, 1);
}

/** Sixties curves: pontoon wings, chrome all around, a cream roof and a
 * suitcase on the luggage rack. */
export function classic(c, tone) {
  tyres(c, [-44, 42], 28, 2.6, 21, "#fbf7ea");
  // Chrome bumpers wrap around both ends.
  for (const [x, dir] of [
    [71, 1],
    [-71, -1],
  ]) {
    const bar = [-9, -26, -1, -18, 3, 0, -1, 18, -9, 26].map((v, i) =>
      i % 2 ? v : x + dir * v,
    );
    curve(c, bar, INK, 6.4);
    curve(c, bar, CHROME, 4);
    curve(c, bar, "#ffffff", 1.3);
  }
  body(
    c,
    hull([
      -69, 0, -68, 12, -63, 23, -50, 30.5, -34, 30, -21, 26.5, 4, 26, 20, 27,
      34, 30.5, 50, 29.5, 62, 22, 67, 11, 68, 0,
    ]),
    30.5,
    tone,
  );
  // The bonnet and boot rise between the wings.
  const bonnet = hull([24, 0, 22, 19, 22, 19, 38, 18.5, 54, 13, 63, 5, 64, 0]),
    boot = hull([-65, 0, -63, 8, -54, 16, -40, 19, -34, 18, -34, 0]);
  for (const panel of [bonnet, boot]) {
    paintPath(c, panel, "#ffffff2b", "#04120e75", 1.1);
  }
  both(c, (side) =>
    trace(
      c,
      [24, 22.5, 40, 23.5, 54, 20],
      side < 0 ? "#ffffff7a" : "#ffffff33",
      1.6,
    ),
  );
  trace(c, [22, 0, 65, 0], "#6c7a76", 2.8);
  trace(c, [22, 0, 65, 0], "#f6faf8", 1.4);
  paintPath(
    c,
    hull([
      -38, 0, -37, 16, -29, 22.5, -12, 24.5, 6, 23.5, 16, 19.5, 24, 13, 25.5, 0,
    ]),
    CABIN,
    PANE_EDGE,
  );
  // A small oval rear window and a curved screen, both framed in chrome.
  c.beginPath();
  c.ellipse(-32.5, 0, 4, 12, 0, 0, Math.PI * 2);
  c.fillStyle = glass(c, -15, 15);
  c.fill();
  c.strokeStyle = CHROME;
  c.lineWidth = 1.3;
  c.stroke();
  screen(
    c,
    [8, 0, 8, 18.6, 8, 18.6, 16, 18, 22.8, 11.5, 25, 5, 25.5, 0],
    CHROME,
    1.3,
  );
  sideWindows(
    c,
    [-28, 20, -25, 23.5, -11, 25, -11, 20.5],
    [-8, 20.5, -8, 25, 5, 24, 13, 20],
  );
  roof(
    c,
    hull([-29, 0, -28, 13, -23, 18.5, -10, 20, 2, 19, 8, 14, 10.5, 0]),
    20,
    tone.contrast,
  );
  mirrors(c, 22, 25.5, CHROME, 5.5);
  doors(c, 26.5, [-9.5, 14], [-5]);
  // Luggage rack with a strapped leather suitcase.
  for (const y of [-12, -4, 4, 12]) trace(c, [-60, y, -40, y], CHROME, 1.6);
  rounded(c, -59, -12.5, 17, 25, 2.4, "#a5683a", "#3c2110", 1.3);
  rounded(c, -57, -10.5, 13, 21, 1.6, "#bd8150");
  for (const y of [-6, 6]) trace(c, [-59, y, -42, y], "#4d2b15", 2.2);
  both(c, () => {
    ellipse(c, 57, 21, 5.6, 5.6, CHROME, tone.ink, 1);
    ellipse(c, 57.6, 21, 3.7, 3.7, LAMP, "#9fb0ab", 0.7);
    ellipse(c, -62, 21, 3, 3.6, TAIL, CHROME, 1.1);
  });
}

/** A double cab in front of a long open bed. */
export function pickup(c, tone) {
  tyres(c, [-56, 57], 34, 3, 27, "#a9b7b3");
  body(
    c,
    hull([
      -93, 0, -93, 30, -93, 30, -88, 34, -70, 35, -16, 34, 40, 34, 58, 35, 76,
      32.5, 87, 25, 92, 12, 93, 0,
    ]),
    35,
    tone,
  );
  // The bed: a dark ribbed liner between painted walls.
  rounded(c, -87, -28, 69, 56, 3.5, "#1d2927", tone.ink, 1.5);
  rounded(c, -84, -25, 63, 50, 2.5, "#33423f");
  for (let y = -21; y <= 21; y += 6) {
    trace(c, [-82, y, -23, y], "#182421", 2);
    trace(c, [-82, y - 1.6, -23, y - 1.6], "#5b6e69", 0.9);
  }
  both(c, () => {
    rounded(c, -69, 17.5, 26, 9, 3, "#26332f", "#101b18", 1);
    trace(c, [-86, 31.2, -20, 31.2], "#04120e80", 2);
    rounded(c, -92.5, 23.5, 5, 9, 1.4, TAIL, tone.ink, 0.8);
  });
  trace(c, [-89.6, -22, -89.6, 22], "#04120e80", 1.3);
  // Shade that the cab throws into the bed.
  c.fillStyle = along(c, -34, -20, [
    [0, "#00000000"],
    [1, "#00000070"],
  ]);
  c.fillRect(-34, -26, 14, 52);
  paintPath(
    c,
    hull([
      -17, 0, -17, 25, -17, 25, -10, 29, 10, 30, 28, 29.5, 38, 26, 47, 20, 49.5,
      0,
    ]),
    CABIN,
    PANE_EDGE,
  );
  pane(c, [-16, -20, -10, -20, -10, 20, -16, 20], -20, 20);
  screen(c, [29, 0, 29, 23, 29, 23, 37, 23.4, 45.5, 19, 48.8, 9.5, 49.5, 0]);
  sideWindows(
    c,
    [-12, 26, -9, 29.5, 9, 30.5, 9, 26],
    [12, 26, 12, 30.5, 28, 30, 37, 25.8],
  );
  roof(
    c,
    hull([-10, 0, -9.5, 21, -5, 25, 10, 25.5, 24, 25, 29, 21, 31.5, 0]),
    25.5,
    tone.base,
  );
  // Roof bar with work lamps.
  rounded(c, -9, -21, 6, 42, 2.4, "#22302c", "#0b1b16", 1);
  for (const y of [-15, -5, 5, 15])
    ellipse(c, -4.8, y, 2.2, 3, LAMP, "#46524e", 0.7);
  creases(c, [51, 22, 70, 21, 83, 16]);
  creases(c, [52, 10, 85, 9]);
  doors(c, 34, [-18, 10.5, 32], [-1, 20]);
  mirrors(c, 36, 34, "#22302c", 9);
  both(c, () =>
    shape(c, [80, 29, 87.5, 22, 90, 13, 84, 14, 79, 22], LAMP, tone.ink, 0.9),
  );
  rounded(c, 86.5, -12, 6.5, 24, 2, "#14231f", CHROME, 1.1);
  trace(c, [89.5, -10, 89.5, 10], CHROME, 1.1);
}

/** A panel van turned camper: raised pop-top, solar panel, surfboard and a
 * rolled-up awning. */
export function van(c, tone) {
  tyres(c, [-58, 55], 34.5, 2.6, 25, "#a9b7b3");
  body(
    c,
    hull([
      -91, 0, -91, 29, -91, 29, -86, 34, -66, 35.5, 40, 35.5, 64, 34.5, 80, 30,
      88, 20, 91, 9, 91.5, 0,
    ]),
    35.5,
    tone,
  );
  // A steep screen and a stubby bonnet.
  paintPath(
    c,
    hull([53, 0, 53, 29, 53, 29, 65, 29.5, 75, 24.5, 79.6, 12, 80, 0]),
    CABIN,
    PANE_EDGE,
    1.1,
  );
  screen(c, [57, 0, 57, 26, 57, 26, 65, 26.4, 73, 21.5, 77, 11, 77.5, 0]);
  both(c, (side) => {
    shape(
      c,
      [36, 32, 36, 35, 54, 34.5, 65, 31],
      side < 0 ? "#83a5a8" : "#315864",
      PANE_EDGE,
      0.9,
    );
    rounded(
      c,
      -72,
      31.6,
      46,
      3.6,
      1.4,
      side < 0 ? "#83a5a8" : "#315864",
      PANE_EDGE,
      0.8,
    );
    trace(c, [-22, 32, -22, 35], "#04120e80", 1);
    shape(c, [80, 28, 86, 20, 88, 12, 83, 14, 79, 22], LAMP, tone.ink, 0.9);
    rounded(c, -92.5, 20, 4.5, 11, 1.4, TAIL, tone.ink, 0.8);
  });
  // The whole roof is cream; the pop-top sits on it, held by its canvas edge.
  roof(
    c,
    hull([
      -86, 0, -86, 26, -86, 26, -82, 29.5, -60, 30.5, 36, 30.5, 50, 28, 55, 20,
      57, 0,
    ]),
    30.5,
    CREAM,
  );
  rounded(c, -79, -26, 118, 45, 7, "#0b1b1650");
  rounded(c, -80, -27, 118, 44, 7, "#c9824f", "#4a2c17", 1.2);
  rounded(c, -77, -26, 114, 40, 6, "#fffdf5", "#8b8571", 0.9);
  // Surfboard in the paint colour, solar panel, roof hatch.
  const board = surfboard();
  paintPath(c, board, tone.light ? "#d9694b" : tone.bright, INK, 1.3);
  trace(c, [-66, -16.5, 6, -16.5], "#fffdf5", 1.7);
  for (const x of [-48, -12]) trace(c, [x, -26, x, -7], "#26332f", 2);
  rounded(c, -70, -3, 48, 15, 1.6, "#1f3b52", "#dfe6e2", 1.3);
  for (const x of [-58, -46, -34]) trace(c, [x, -2, x, 11], "#5f86a1", 0.9);
  trace(c, [-69, 4.5, -23, 4.5], "#5f86a1", 0.9);
  rounded(c, -13, -4, 19, 16, 3, glass(c, -18, 18), "#6f7d78", 1.2);
  rounded(c, 14, -20, 17, 28, 4, "#e7e2d0", "#a7a08a", 1);
  // The awning is rolled up in its case along the far side.
  rounded(c, -74, 24.5, 100, 8.5, 3.6, "#f4efe0", "#4b5a55", 1.2);
  for (let x = -68; x < 22; x += 12) trace(c, [x, 26, x, 31.5], "#d9694b", 3.2);
  mirrors(c, 62, 34, "#22302c", 9);
  trace(c, [85, -9, 88.5, 0, 85, 9], "#04120e80", 1.2);
  rounded(c, 86.5, -10, 4, 20, 1.8, "#14231f", CHROME, 0.9);
}
function surfboard() {
  const path = new Path2D();
  path.moveTo(16, -16.5);
  path.bezierCurveTo(2, -23.5, -40, -24, -73, -19.5);
  path.quadraticCurveTo(-75.5, -16.5, -73, -13.5);
  path.bezierCurveTo(-40, -9, 2, -9.5, 16, -16.5);
  path.closePath();
  return path;
}

/** A coach-built motorhome: a long white box over the painted cab, with the
 * roof furniture that gives it away from above. */
export function motorhome(c, tone) {
  tyres(c, [-66, 82], 38, 2.4, 26, "#a9b7b3");
  // Painted cab with its bonnet, below the overhanging bunk.
  body(
    c,
    hull([60, 0, 60, 35, 60, 35, 84, 36, 104, 31, 115, 20, 119, 8, 119.5, 0]),
    36,
    tone,
  );
  paintPath(
    c,
    hull([80, 0, 80, 32, 80, 32, 95, 30, 104, 23, 107.6, 11, 108, 0]),
    CABIN,
    PANE_EDGE,
    1.1,
  );
  screen(c, [84, 0, 84, 28, 84, 28, 94, 27, 101.6, 20.5, 105, 10, 105.5, 0]);
  both(c, () => {
    shape(c, [106, 29, 113, 21, 116, 12, 110, 14, 105, 22], LAMP, tone.ink, 1);
  });
  mirrors(c, 88, 35, "#22302c", 11);
  rounded(c, 113.5, -11, 5, 22, 2, "#14231f", CHROME, 1);
  // The living box.
  const box = hull([
    -119, 0, -119, 36, -119, 36, -114, 41, -90, 41.5, 60, 41.5, 80, 38, 90, 27,
    94, 12, 94.5, 0,
  ]);
  paintPath(c, box, "#fbf8ee");
  clipped(c, box, () => {
    // Paint returns as two side bands that sweep across the front.
    both(c, () => {
      c.beginPath();
      c.moveTo(-122, 31);
      c.lineTo(52, 31);
      c.bezierCurveTo(72, 31, 82, 22, 84, 0);
      c.lineTo(98, 0);
      c.lineTo(98, 44);
      c.lineTo(-122, 44);
      c.closePath();
      c.fillStyle = tone.base;
      c.fill();
      trace(
        c,
        [-122, 28.4, 50, 28.4],
        tone.light ? tone.dark : tone.bright,
        1.6,
      );
    });
    c.fillStyle = across(c, 41.5, [
      [0, "#ffffff80"],
      [0.12, "#ffffff00"],
      [0.8, "#04120e00"],
      [1, "#04120e52"],
    ]);
    c.fillRect(-122, -42, 220, 84);
  });
  paintPath(c, box, null, "#33443f", 1.7);
  // Bunk window, skylights, solar panels, air conditioning and a dish.
  rounded(c, 58, -14, 18, 28, 4, glass(c, -18, 18), "#46554f", 1.3);
  for (const x of [22, -104]) {
    rounded(c, x, -11, 22, 22, 4, "#dfe5df", "#46554f", 1.3);
    rounded(c, x + 3.5, -7.5, 15, 15, 2.5, glass(c, -14, 14));
  }
  for (const y of [-24, 2]) {
    rounded(c, -74, y, 46, 22, 1.6, "#1f3b52", "#dfe6e2", 1.4);
    for (const x of [-62.5, -51, -39.5])
      trace(c, [x, y + 1, x, y + 21], "#5f86a1", 0.9);
    trace(c, [-73, y + 11, -29, y + 11], "#5f86a1", 0.9);
  }
  rounded(c, -20, -15, 32, 30, 5, "#0b1b1638");
  rounded(c, -21, -16, 32, 30, 5, "#e9ece4", "#46554f", 1.3);
  for (let x = -15; x <= 5; x += 5) trace(c, [x, -10, x, 8], "#93a19b", 1.5);
  ellipse(c, -92, 21, 7, 7, "#ffffff", "#46554f", 1.2);
  trace(c, [-92, 21, -88, 17], "#46554f", 1.3);
  both(c, () => rounded(c, -120, 24, 4.5, 12, 1.4, TAIL, "#33443f", 0.9));
}
