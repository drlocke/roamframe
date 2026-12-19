/**
 * Original vector vehicle artwork for the animated map.
 * Coordinates are centred on the car, its nose faces +x, and heading is in
 * screen-space radians. No downloaded manufacturer imagery is used.
 */
export const vehicleInfo = Object.freeze({
  bmw: Object.freeze({
    name: "BMW M3 Touring",
    generation: "G81",
    paintName: "Isle of Man Green metallic",
    defaultPaint: "#165c45",
    description:
      "Full-length estate roof and rails, rear cargo quarter windows, upright hatch, M twin-kidney nose and four exhaust outlets.",
  }),
  porsche: Object.freeze({
    name: "Porsche 911",
    generation: "992",
    paintName: "Guards Red",
    defaultPaint: "#b74636",
    description:
      "Rounded 911 nose, oval headlights, short coupé cabin and a wide rear engine deck.",
  }),
  defender: Object.freeze({
    name: "Land Rover Defender",
    generation: "110",
    paintName: "Sahara Sand",
    defaultPaint: "#d3bf95",
    description:
      "Upright squared body, contrast roof, round front lamps and rear-mounted spare wheel.",
  }),
});

export const vehicleArtwork = Object.freeze({
  width: 166,
  height: 84,
  noseDirection: "+x",
});

function polygon(c, points, fill, stroke = "#122c25", width = 1.2) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

function rounded(c, x, y, w, h, radius, fill, stroke = null, width = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

function line(c, points, stroke, width = 1) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = stroke;
  c.lineWidth = width;
  c.stroke();
}

function ellipse(c, x, y, rx, ry, fill, stroke = null, width = 1) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

function metalPaint(c, paint, y = 33) {
  const gradient = c.createLinearGradient(0, -y, 0, y);
  gradient.addColorStop(0, "#d9e8e160");
  gradient.addColorStop(0.2, paint);
  gradient.addColorStop(0.63, paint);
  gradient.addColorStop(1, "#072e24");
  return gradient;
}

function wheelPair(c, x, width = 22) {
  for (const side of [-1, 1]) {
    const y = side < 0 ? -36.5 : 29.5;
    rounded(c, x - width / 2, y, width, 7, 2.2, "#14201e", "#08120f", 0.8);
    // A visible strip of forged rim, with separate double-spoke highlights.
    line(
      c,
      [
        [x - width * 0.34, side * 33],
        [x + width * 0.34, side * 33],
      ],
      "#899b98",
      1.25,
    );
    for (let i = -1; i <= 1; i++)
      line(
        c,
        [
          [x + i * 4 - 1, side * 31.3],
          [x + i * 4 + 1.8, side * 34.2],
        ],
        "#c6d2ce",
        0.65,
      );
  }
}

function glass(c) {
  const gradient = c.createLinearGradient(-25, -25, 30, 25);
  gradient.addColorStop(0, "#a5c1c1");
  gradient.addColorStop(0.22, "#4d727b");
  gradient.addColorStop(0.65, "#223e49");
  gradient.addColorStop(1, "#658b94");
  return gradient;
}

function mBadge(c, x, y, scale = 1) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  ["#59a4df", "#294d95", "#c84442"].forEach((color, i) =>
    polygon(
      c,
      [
        [i * 2.3, -2],
        [i * 2.3 + 1.5, -2],
        [i * 2.3 + 0.2, 2],
        [i * 2.3 - 1.3, 2],
      ],
      color,
      null,
    ),
  );
  c.fillStyle = "#f4f6ef";
  c.font = "italic 700 5px Arial,sans-serif";
  c.textAlign = "left";
  c.textBaseline = "middle";
  c.fillText("M3", 7, 0.4);
  c.restore();
}

function bmw(c, paint) {
  wheelPair(c, -48, 23);
  wheelPair(c, 43, 24);
  // G81 wagon plan: broad shoulders, a long cargo roof and a tapered M nose.
  polygon(
    c,
    [
      [-78, -24],
      [-74, -29],
      [-58, -34],
      [-31, -32],
      [23, -31],
      [38, -34],
      [55, -33],
      [68, -28],
      [76, -21],
      [77, 21],
      [68, 28],
      [55, 33],
      [38, 34],
      [23, 31],
      [-31, 32],
      [-58, 34],
      [-74, 29],
      [-78, 24],
    ],
    metalPaint(c, paint),
    "#102b22",
    1.6,
  );
  // A near-vertical tailgate and short rear glass leave no saloon-like boot
  // deck. The continuous black roof reaches the cargo area almost to the tail.
  rounded(c, -80, -24, 5, 48, 1.8, "#162e28");
  for (const y of [-23, -16, 16, 23])
    ellipse(c, -79.5, y, 2.8, 2.8, "#9caeab", "#111c18", 1.1);
  rounded(c, -77, -28, 3.5, 16, 1, "#dd4f49");
  rounded(c, -77, 12, 3.5, 16, 1, "#dd4f49");
  for (const side of [-1, 1])
    line(
      c,
      [
        [-75, side * 26],
        [-68, side * 24],
        [-66, side * 18],
      ],
      "#ff9f87",
      1.1,
    );

  // The estate glazing envelope runs through the full rear load compartment.
  polygon(
    c,
    [
      [-72, -21],
      [-64, -25],
      [-34, -27],
      [17, -25],
      [33, -19],
      [33, 19],
      [17, 25],
      [-34, 27],
      [-64, 25],
      [-72, 21],
    ],
    "#101f22",
    "#0c241d",
    1,
  );
  // The steep hatch window reads as a narrow strip from above, not a long
  // sloping coupé rear screen. It ends immediately against the estate roof.
  polygon(
    c,
    [
      [-71, -20],
      [-65, -22],
      [-61, -19],
      [-61, 19],
      [-65, 22],
      [-71, 20],
    ],
    glass(c),
    "#173331",
    0.8,
  );

  // A larger windshield leaves a restrained bonnet while the cabin/load roof
  // occupies more than half the visible body length.
  polygon(
    c,
    [
      [17, -23],
      [33, -18],
      [33, 18],
      [17, 23],
      [14, 18],
      [14, -18],
    ],
    glass(c),
    "#0b2220",
    0.9,
  );

  // Distinct, long quarter lights continue behind the rear doors. The pillars
  // break the side strips into rear load, rear passenger and front windows.
  for (const side of [-1, 1]) {
    polygon(
      c,
      [
        [-64, side * 23],
        [-59, side * 27],
        [-38, side * 28],
        [-38, side * 23],
        [-59, side * 22],
      ],
      side < 0 ? "#64868c" : "#284a54",
      "#102c27",
      0.8,
    );
    polygon(
      c,
      [
        [-35, side * 23],
        [-35, side * 28],
        [-11, side * 28],
        [-11, side * 23],
      ],
      side < 0 ? "#73979b" : "#315864",
      "#102c27",
      0.8,
    );
    polygon(
      c,
      [
        [-8, side * 23],
        [-8, side * 28],
        [14, side * 27],
        [24, side * 23],
      ],
      side < 0 ? "#88a8a9" : "#365e69",
      "#102c27",
      0.8,
    );
  }

  // Gloss-black Touring roof: 79 drawing units from -62 to +17, versus the
  // previous 58. The added length is cargo roof, not an enlarged windscreen.
  rounded(c, -62, -20, 79, 40, 3.5, "#102522", "#354d43", 0.9);
  polygon(
    c,
    [
      [-59, -17],
      [13, -17],
      [8, -11],
      [-59, -11],
    ],
    "#b6d0c624",
    null,
  );
  line(
    c,
    [
      [-59, 17],
      [12, 17],
    ],
    "#071b18",
    1.1,
  );
  // Full-length rails continue above the cargo quarter lights to the hatch.
  for (const side of [-1, 1]) {
    line(
      c,
      [
        [-68, side * 26],
        [-58, side * 29],
        [-33, side * 30],
        [10, side * 29],
        [24, side * 25],
      ],
      "#102620",
      2.5,
    );
    line(
      c,
      [
        [-66, side * 26],
        [-57, side * 28],
        [-33, side * 29],
        [12, side * 28],
      ],
      side < 0 ? "#9db6a6" : "#365547",
      0.7,
    );
  }
  // Rear spoiler sits over the hatch, distinct from the extended cargo roof.
  rounded(c, -75, -28, 4, 56, 1.2, "#112820", "#536f62", 0.6);
  // Subtle doors, flared front arches and characteristic sculpted bonnet lines.
  for (const y of [-29, 29]) {
    line(
      c,
      [
        [-21, y],
        [-17, y],
      ],
      "#b9d5c3",
      1.1,
    );
    line(
      c,
      [
        [6, y],
        [10, y],
      ],
      "#b9d5c3",
      1.1,
    );
    line(
      c,
      [
        [-10, y - 1],
        [-10, y + 1],
      ],
      "#113a2b",
      0.8,
    );
  }
  line(
    c,
    [
      [34, -21],
      [58, -19],
      [67, -15],
    ],
    "#a6cfb263",
    1.3,
  );
  line(
    c,
    [
      [34, 21],
      [58, 19],
      [67, 15],
    ],
    "#08291e",
    1.2,
  );
  line(
    c,
    [
      [37, -17],
      [59, -15],
    ],
    "#0c3c2b",
    0.7,
  );
  line(
    c,
    [
      [37, 17],
      [59, 15],
    ],
    "#7bac8d70",
    0.8,
  );
  // M mirrors sit on separate black stalks rather than body-colour blobs.
  polygon(
    c,
    [
      [25, -28],
      [29, -37],
      [37, -36],
      [33, -30],
    ],
    "#162b27",
    "#0b1c18",
    0.8,
  );
  polygon(
    c,
    [
      [25, 28],
      [29, 37],
      [37, 36],
      [33, 30],
    ],
    "#162b27",
    "#0b1c18",
    0.8,
  );
  line(
    c,
    [
      [30, -35],
      [35, -34],
    ],
    "#75938a",
    0.65,
  );
  line(
    c,
    [
      [30, 35],
      [35, 34],
    ],
    "#75938a",
    0.65,
  );
  // The tall double kidney, signature vertical LED units and low air intakes.
  rounded(c, 68, -16, 8, 14.5, 2.5, "#061713", "#a2b6a5", 0.65);
  rounded(c, 68, 1.5, 8, 14.5, 2.5, "#061713", "#a2b6a5", 0.65);
  for (const y of [-12, -8, -4, 5, 9, 13])
    line(
      c,
      [
        [69, y],
        [75, y],
      ],
      "#31463d",
      0.75,
    );
  polygon(
    c,
    [
      [64, -27],
      [72, -22],
      [70, -17],
      [63, -20],
    ],
    "#e7eee0",
    "#172e25",
    0.8,
  );
  polygon(
    c,
    [
      [64, 27],
      [72, 22],
      [70, 17],
      [63, 20],
    ],
    "#e7eee0",
    "#172e25",
    0.8,
  );
  for (const y of [-23, -19, 19, 23])
    line(
      c,
      [
        [65.5, y],
        [70, y * 0.91],
      ],
      "#ffffff",
      1.4,
    );
  line(
    c,
    [
      [74, -21],
      [77, -15],
      [77, 15],
      [74, 21],
    ],
    "#0a211a",
    1.6,
  );
  // Small bonnet roundel is drawn geometrically, not sourced from a logo image.
  ellipse(c, 62, 0, 2.8, 2.8, "#dbe5de", "#09221a", 0.65);
  c.fillStyle = "#467dba";
  c.beginPath();
  c.moveTo(62, 0);
  c.arc(62, 0, 1.9, 0, Math.PI / 2);
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(62, 0);
  c.arc(62, 0, 1.9, Math.PI, Math.PI * 1.5);
  c.closePath();
  c.fill();
  mBadge(c, 40, 0, 0.85);
  // Rear glass wiper, shut lines and cargo roof highlight finish the Touring.
  line(
    c,
    [
      [-68, 0],
      [-64, 7],
    ],
    "#102c2a",
    1.2,
  );
  line(
    c,
    [
      [-73, -23],
      [-72, 0],
      [-73, 23],
    ],
    "#476e55",
    0.65,
  );
  line(
    c,
    [
      [-74, -29],
      [-51, -33],
      [-29, -31],
      [20, -30],
    ],
    "#c7e1cb7a",
    0.8,
  );
}

function porsche(c, paint) {
  wheelPair(c, -43, 25);
  wheelPair(c, 43, 22);
  c.beginPath();
  c.moveTo(-72, -14);
  c.bezierCurveTo(-73, -29, -55, -35, -35, -33);
  c.bezierCurveTo(-16, -31, 25, -30, 52, -28);
  c.bezierCurveTo(80, -25, 81, 25, 52, 28);
  c.bezierCurveTo(25, 30, -16, 31, -35, 33);
  c.bezierCurveTo(-55, 35, -73, 29, -72, 14);
  c.closePath();
  c.fillStyle = metalPaint(c, paint);
  c.fill();
  c.strokeStyle = "#293126";
  c.lineWidth = 1.6;
  c.stroke();
  // Short teardrop cabin and wide rear-engine shoulders distinguish the 911.
  polygon(
    c,
    [
      [-36, -23],
      [-14, -27],
      [14, -23],
      [30, -16],
      [30, 16],
      [14, 23],
      [-14, 27],
      [-36, 23],
    ],
    "#15272a",
    "#283a31",
    1,
  );
  polygon(
    c,
    [
      [12, -21],
      [29, -15],
      [29, 15],
      [12, 21],
      [5, 16],
      [5, -16],
    ],
    glass(c),
    "#142b29",
    0.8,
  );
  polygon(
    c,
    [
      [-33, -21],
      [-18, -24],
      [-11, -19],
      [-11, 19],
      [-18, 24],
      [-33, 21],
    ],
    glass(c),
    "#142b29",
    0.8,
  );
  rounded(c, -10, -18, 22, 36, 6, paint, "#33443a", 0.8);
  line(
    c,
    [
      [-8, -15],
      [9, -15],
    ],
    "#e6d4bf70",
    1.2,
  );
  for (let x = -56; x < -37; x += 3.5)
    line(
      c,
      [
        [x, -18],
        [x, 18],
      ],
      "#1d3029",
      1.5,
    );
  rounded(c, -69, -26, 3.5, 52, 1.5, "#ca4946");
  line(
    c,
    [
      [-65, -24],
      [-65, 24],
    ],
    "#e49d86",
    0.8,
  );
  ellipse(c, 59, -21, 8, 6.3, "#e7eee4", "#27392f", 1);
  ellipse(c, 59, 21, 8, 6.3, "#e7eee4", "#27392f", 1);
  ellipse(c, 59, -21, 3.7, 3.5, "#7c9694");
  ellipse(c, 59, 21, 3.7, 3.5, "#7c9694");
  line(
    c,
    [
      [31, -17],
      [48, -15],
    ],
    "#d6ded18a",
    1.2,
  );
  line(
    c,
    [
      [31, 17],
      [48, 15],
    ],
    "#4c40346b",
    1,
  );
  rounded(c, 71, -15, 3.5, 30, 1, "#26332b");
  for (const y of [-29, 29]) {
    polygon(
      c,
      [
        [17, y],
        [22, y * 1.23],
        [29, y * 1.2],
        [24, y],
      ],
      "#1c302b",
      "#14221d",
      0.8,
    );
    line(
      c,
      [
        [-5, y],
        [0, y],
      ],
      "#eee6d2",
      0.8,
    );
  }
  for (const y of [-18, 18]) ellipse(c, -73, y, 3, 3, "#aebbb4", "#19251e", 1);
  c.save();
  c.translate(-57, 0);
  c.rotate(-Math.PI / 2);
  c.fillStyle = "#c8d4c7";
  c.font = "600 4.5px Arial,sans-serif";
  c.textAlign = "center";
  c.fillText("PORSCHE", 0, 0);
  c.restore();
}

function defender(c, paint) {
  wheelPair(c, -43, 25);
  wheelPair(c, 43, 25);
  rounded(c, -71, -32, 143, 64, 7, metalPaint(c, paint), "#25372a", 1.7);
  // Squared wheel-arch protectors and upright proportions of the Defender 110.
  for (const x of [-43, 43])
    for (const side of [-1, 1])
      rounded(
        c,
        x - 15,
        side < 0 ? -35 : 28,
        30,
        7,
        2,
        "#25352c",
        "#14241c",
        0.8,
      );
  rounded(c, -66, -28, 94, 56, 3, "#eee9d8", "#465348", 1.2);
  rounded(c, -62, -23, 16, 46, 2, glass(c), "#263a35", 1.2);
  rounded(c, 17, -25, 17, 50, 2, glass(c), "#21362c", 1.4);
  rounded(c, -43, -22, 58, 44, 3, "#dedfcf", "#9fa999", 0.9);
  line(
    c,
    [
      [-22, -21],
      [-22, 21],
    ],
    "#acb6a6",
    1.3,
  );
  line(
    c,
    [
      [-39, -21],
      [-39, 21],
    ],
    "#acb6a6",
    1.3,
  );
  for (const y of [-29, 29]) {
    line(
      c,
      [
        [-58, y],
        [13, y],
      ],
      "#1e3328",
      2.7,
    );
    line(
      c,
      [
        [-56, y - 1],
        [12, y - 1],
      ],
      "#6d7e6a",
      0.7,
    );
  }
  // The spare wheel is fixed to the rear door, not drawn as a roof accessory.
  rounded(c, -76, -22, 7, 44, 2, "#203028");
  ellipse(c, -75.5, 0, 6.8, 17.5, "#1a2721", "#0e1d15", 1.1);
  ellipse(c, -76, 0, 4, 11.5, "#657463", "#0c2016", 1);
  ellipse(c, -76.3, 0, 1.4, 3.4, "#a9b6a3");
  rounded(c, 39, -24, 25, 48, 2, paint, "#56664b", 1);
  rounded(c, 44, -15, 16, 30, 1.5, "#46533e", "#a4ae92", 0.7);
  for (let y = -11; y <= 11; y += 4)
    line(
      c,
      [
        [46, y],
        [58, y],
      ],
      "#182e24",
      1,
    );
  rounded(c, 66, -19, 7, 38, 1.6, "#20382b", "#6f7d66", 0.8);
  for (const y of [-25, 25]) {
    ellipse(c, 65, y, 5.3, 5.3, "#e5eddb", "#263e2d", 1);
    ellipse(c, 65, y, 2.4, 2.4, "#b8c9ad");
  }
  for (const side of [-1, 1]) {
    rounded(c, 20, side < 0 ? -39 : 31, 12, 8, 1.3, "#1c3225", "#0e2618", 0.9);
    rounded(c, -69, side < 0 ? -29 : 22, 3, 7, 1, "#d66b4a");
  }
  c.save();
  c.translate(37, 0);
  c.rotate(-Math.PI / 2);
  c.fillStyle = "#e1e6ce";
  c.font = "700 4px Arial,sans-serif";
  c.textAlign = "center";
  c.fillText("DEFENDER", 0, 0);
  c.restore();
}

/** Draw one vehicle at any heading. Callers can use a 0.5–2.5 scale for maps/gallery. */
export function drawVehicle(
  ctx,
  x,
  y,
  heading = 0,
  vehicle = "bmw",
  paint = "#165c45",
  scale = 1,
) {
  if (!ctx || ![x, y, heading, scale].every(Number.isFinite) || scale <= 0)
    return;
  const color =
    typeof paint === "string" && /^#[0-9a-f]{6}$/i.test(paint)
      ? paint
      : vehicleInfo[vehicle]?.defaultPaint || "#165c45";
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(scale, scale);
  // The Touring is a long, relatively slim estate. Narrow its local silhouette
  // slightly so the long roof reads as a wagon rather than a broad hatchback.
  if (vehicle === "bmw") ctx.scale(1, 0.9);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // A warm off-white separation edge keeps a dark car legible against road labels.
  ctx.shadowColor = "rgba(12,34,25,.32)";
  ctx.shadowBlur = 7;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 4;
  rounded(
    ctx,
    vehicle === "bmw" ? -80 : -76,
    -34,
    vehicle === "bmw" ? 157 : 152,
    68,
    15,
    "#fffef3",
  );
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  if (vehicle === "porsche") porsche(ctx, color);
  else if (vehicle === "defender") defender(ctx, color);
  else bmw(ctx, color);
  ctx.restore();
}

/** Original pictograms for travel that is not by car: a top-down aircraft for
 * flights, heading along the route, and an upright walker badge for walks.
 * `length` is the on-screen size the car would have at this zoom. */
export function drawTravelIcon(
  ctx,
  x,
  y,
  heading = 0,
  mode = "flight",
  paint = "#165c45",
  length = 60,
) {
  if (!ctx || ![x, y, heading, length].every(Number.isFinite) || length <= 0)
    return;
  const color =
    typeof paint === "string" && /^#[0-9a-f]{6}$/i.test(paint)
      ? paint
      : "#165c45";
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(12,34,25,.32)";
  ctx.shadowBlur = Math.max(2, length * 0.06);
  ctx.shadowOffsetY = Math.max(1, length * 0.03);
  if (mode === "walk") {
    // Upright badge: a walker never turns upside down with the route.
    const r = Math.max(9, length * 0.24),
      s = r / 10;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = Math.max(1.5, r * 0.14);
    ctx.strokeStyle = "#fffef3";
    ctx.stroke();
    ctx.fillStyle = "#fffef3";
    ctx.strokeStyle = "#fffef3";
    ctx.beginPath();
    ctx.arc(0.6 * s, -5.4 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.7 * s;
    ctx.beginPath();
    // Torso, stride and swinging arms.
    ctx.moveTo(0.2 * s, -3.4 * s);
    ctx.lineTo(-0.6 * s, 1.4 * s);
    ctx.lineTo(-3.2 * s, 6 * s);
    ctx.moveTo(-0.6 * s, 1.4 * s);
    ctx.lineTo(1.8 * s, 3.6 * s);
    ctx.lineTo(2.6 * s, 6.4 * s);
    ctx.moveTo(-3.2 * s, -0.6 * s);
    ctx.lineTo(-0.1 * s, -2.6 * s);
    ctx.lineTo(2.4 * s, 0.4 * s);
    ctx.stroke();
  } else {
    // Swept-wing airliner seen from above, nose along +x like the cars.
    const s = length / 100;
    ctx.rotate(heading);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(48, 0);
    ctx.bezierCurveTo(46, -5, 38, -6.5, 30, -6.5);
    ctx.lineTo(6, -6.5);
    ctx.lineTo(-14, -44);
    ctx.lineTo(-24, -44);
    ctx.lineTo(-10, -6.5);
    ctx.lineTo(-34, -6);
    ctx.lineTo(-42, -20);
    ctx.lineTo(-49, -20);
    ctx.lineTo(-45, 0);
    ctx.lineTo(-49, 20);
    ctx.lineTo(-42, 20);
    ctx.lineTo(-34, 6);
    ctx.lineTo(-10, 6.5);
    ctx.lineTo(-24, 44);
    ctx.lineTo(-14, 44);
    ctx.lineTo(6, 6.5);
    ctx.lineTo(30, 6.5);
    ctx.bezierCurveTo(38, 6.5, 46, 5, 48, 0);
    ctx.closePath();
    ctx.fillStyle = "#fffef3";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "#1e3d31";
    ctx.stroke();
    // Paint-coloured fuselage stripe ties the aircraft to the chosen car.
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(-40, 0);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.restore();
}
