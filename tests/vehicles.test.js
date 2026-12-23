import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { CARS, VEHICLES, VEHICLE_IDS } from "../public/transport.js";
import {
  drawTransport,
  drawTravelIcon,
  drawVehicle,
  transportSize,
  vehicleInfo,
} from "../public/vehicles.js";
import { underWay } from "../public/film-style.js";
import { filmTimeline } from "../public/film-time.js";

const read = (name) =>
  readFile(new URL(`../public/${name}`, import.meta.url), "utf8");

/** A canvas context that records what is asked of it and refuses numbers no
 * browser could draw. */
function recorder(canvas = { width: 1080, height: 1920 }) {
  const calls = [];
  const target = {
    canvas,
    calls,
    globalAlpha: 1,
    getTransform: () => ({ a: 1, b: 0 }),
  };
  return new Proxy(target, {
    get(object, key) {
      if (key in object) return object[key];
      return (...args) => {
        for (const value of args.flat())
          if (typeof value === "number")
            assert.ok(Number.isFinite(value), `${String(key)}(${args})`);
        calls.push([key, ...args]);
        return { addColorStop() {} };
      };
    },
    set(object, key, value) {
      object[key] = value;
      return true;
    },
  });
}
const named = (c, name) => c.calls.filter(([key]) => key === name);

const finite = (...args) => assert.ok(args.every(Number.isFinite), `${args}`);
globalThis.Path2D = class {
  closePath() {}
};
for (const name of ["moveTo", "lineTo", "bezierCurveTo", "quadraticCurveTo"])
  globalThis.Path2D.prototype[name] = finite;
/** Run with a stand-in for the browser's second canvas, and count them. */
function withSurfaces(run) {
  const made = [];
  globalThis.OffscreenCanvas = class {
    constructor(width, height) {
      Object.assign(this, { width, height });
      assert.ok(width > 0 && height > 0 && width * height < 40e6);
      this.context = recorder(this);
      made.push(this);
    }
    getContext() {
      return this.context;
    }
  };
  try {
    run(made);
  } finally {
    delete globalThis.OffscreenCanvas;
  }
}

test("every vehicle of the catalogue is described and named alike", () => {
  assert.deepEqual(Object.keys(vehicleInfo).sort(), [...VEHICLE_IDS].sort());
  for (const id of VEHICLE_IDS) {
    assert.equal(vehicleInfo[id].name, VEHICLES[id].name);
    assert.match(vehicleInfo[id].defaultPaint, /^#[0-9a-f]{6}$/);
    assert.ok(vehicleInfo[id].description.length > 20, id);
  }
  const texts = VEHICLE_IDS.map((id) => vehicleInfo[id].description);
  assert.equal(new Set(texts).size, texts.length);
});

test("the garage offers every car once, under its catalogue name", async () => {
  const html = await read("index.html"),
    select = html.match(/<select data-setting="vehicle">([\s\S]*?)<\/select>/),
    options = [...select[1].matchAll(/value="(\w+)">\s*([^<]+?)\s*</g)];
  assert.deepEqual(options.map(([, id]) => id).sort(), [...CARS].sort());
  for (const [, id, name] of options) assert.equal(name, VEHICLES[id].name);
});

test("the offline copy contains every module the artwork needs", async () => {
  const worker = await read("sw.js");
  for (const start of ["vehicles.js", "garage.js"]) {
    assert.ok(worker.includes(`"${start}"`), start);
    for (const [, file] of (await read(start)).matchAll(/from "\.\/(.+?)"/g))
      assert.ok(worker.includes(`"${file}"`), file);
  }
});

test("vehicles keep their proportions to a car", () => {
  const long = (id) => transportSize(id, 100, 0).length;
  assert.ok(long("coach") > long("motorhome"));
  assert.ok(long("motorhome") > long("van"));
  assert.ok(long("van") > long("hatchback"));
  assert.ok(long("hatchback") > long("bicycle"));
  assert.ok(long("airliner") > long("bmw") * 1.3);
  assert.ok(Math.abs(long("bmw") - 100) < 8);
  for (const id of VEHICLE_IDS) {
    const { length, width } = transportSize(id, 100, 0),
      double = transportSize(id, 200, 0);
    assert.ok(length > 0 && width > 0, id);
    assert.ok(Math.abs(double.length - 2 * length) < 1e-9, id);
    assert.ok(Math.abs(double.width - 2 * width) < 1e-9, id);
  }
});

test("small vehicles stay readable, alike in preview and export", () => {
  // The smallest size in a frame 1080 pixels wide, seen on a phone at a third.
  for (const [id, least] of Object.entries({
    walker: 60,
    bicycle: 60,
    motorcycle: 85,
    sailboat: 95,
    coach: 95,
    ferry: 100,
    tram: 100,
    train: 120,
    highspeed: 135,
  })) {
    const tiny = transportSize(id, 5),
      far = transportSize(id, 1);
    assert.ok(tiny.length >= least, id);
    assert.deepEqual(tiny, far);
    // The preview has half the pixels: everything in it is half as large.
    const preview = transportSize(id, 2.5, 540);
    assert.ok(Math.abs(preview.length * 2 - tiny.length) < 1e-9, id);
  }
  assert.ok(transportSize("bmw", 27).length < 30, "a car needs no minimum");
});

test("an aircraft in the air is the largest thing on the map of a continent", () => {
  withSurfaces(() => {
    for (const id of ["airliner", "propeller"]) {
      const c = recorder();
      drawTransport(c, 0, 0, 0, id, "#165c45", 27, { lift: 1, frame: 1080 });
      const flying = transportSize(id, 27).length * 1.12;
      assert.ok(flying >= 130 && flying <= 150, `${id} ${flying}`);
      // The sprite has a small margin around the aircraft.
      const drawn = named(c, "drawImage").at(-1)[4];
      assert.ok(drawn >= flying && drawn < flying * 1.05, `${id} ${drawn}`);
    }
  });
});

test("sizes of nonsense are empty and unknown vehicles count as a car", () => {
  const nothing = { length: 0, width: 0 };
  for (const length of [NaN, Infinity, 0, -4, undefined, "60"])
    assert.deepEqual(transportSize("van", length), nothing);
  assert.deepEqual(transportSize("van", 60, NaN), nothing);
  for (const id of ["hovercraft", "constructor", "__proto__", undefined])
    assert.deepEqual(transportSize(id, 60), transportSize("bmw", 60));
});

test("every vehicle draws with every kind of paint and restores the canvas", () => {
  for (const id of VEHICLE_IDS)
    for (const paint of ["#ffffff", "#000000", "#B74636", "red", null, 7]) {
      const c = recorder();
      drawTransport(c, 100, 200, 0.7, id, paint, 60);
      assert.ok(c.calls.length > 20, id);
      assert.equal(named(c, "save").length, named(c, "restore").length, id);
    }
});

test("unusable input draws nothing", () => {
  const c = recorder();
  drawTransport(null, 1, 1, 0, "van", "#165c45", 60);
  drawTransport(c, NaN, 1, 0, "van", "#165c45", 60);
  drawTransport(c, 1, 1, Infinity, "van", "#165c45", 60);
  drawTransport(c, 1, 1, 0, "van", "#165c45", 0);
  drawTransport(c, 1, 1, 0, "van", "#165c45", 60, { opacity: 0 });
  drawTransport(c, 1, 1, 0, "van", "#165c45", 60, { scale: 0 });
  drawTransport(c, 1, 1, 0, "van", "#165c45", 60, { lift: NaN });
  drawVehicle(c, 1, 1, 0, "bmw", "#165c45", -1);
  drawTravelIcon(c, 1, 1, 0, "walk", "#165c45", 0);
  assert.equal(c.calls.length, 0);
  drawTransport(c, 1, 1, 0, "hovercraft", "#165c45", 60, null);
  assert.ok(c.calls.length > 20, "an unknown vehicle is drawn as a car");
});

test("top-down vehicles turn with the route, badges stay upright", () => {
  withSurfaces(() => {
    const turns = (id) => {
      const c = recorder();
      drawTransport(c, 0, 0, 2.5, id, "#165c45", 60);
      return named(c, "rotate").map(([, angle]) => angle);
    };
    assert.ok(turns("van").every((angle) => angle === 2.5));
    for (const id of ["walker", "bicycle"])
      assert.ok(
        turns(id).every((angle) => angle === 0),
        id,
      );
  });
});

test("artwork is drawn once and then reused at any angle", () => {
  withSurfaces((made) => {
    const c = recorder();
    drawTransport(c, 0, 0, 0, "tram", "#445566", 60);
    const first = made.length;
    assert.ok(first > 0);
    for (let i = 0; i < 50; i++)
      drawTransport(c, i, i, i / 9, "tram", "#445566", 60 + i / 50);
    assert.equal(made.length, first);
    drawTransport(c, 0, 0, 0, "tram", "#665544", 60);
    assert.ok(made.length > first, "another paint needs its own artwork");
  });
});

test("the sails follow every heading without artwork of their own", () => {
  withSurfaces((made) => {
    const c = recorder();
    drawTransport(c, 0, 0, 0, "sailboat", "#24557a", 60);
    const first = made.length;
    for (let degree = 0; degree <= 360; degree++)
      drawTransport(c, 0, 0, (degree * Math.PI) / 180, "sailboat", "#24557a");
    assert.equal(made.length, first);
    assert.equal(named(c, "save").length, named(c, "restore").length);
  });
});

test("the wake belongs to a ship under way", () => {
  withSurfaces(() => {
    const pictures = (id, moving) => {
      const c = recorder();
      drawTransport(c, 0, 0, 1, id, "#165c45", 60, { moving });
      return named(c, "drawImage").length;
    };
    for (const id of ["ferry", "sailboat"]) {
      assert.equal(pictures(id, undefined), pictures(id, 1), id);
      assert.equal(pictures(id, 0.4), pictures(id, 1), id);
      assert.equal(pictures(id, 0), pictures(id, 1) - 1, id);
      assert.equal(pictures(id, NaN), 0, id);
    }
    assert.equal(pictures("van", 0), pictures("van", 1));
  });
});

test("a ship gets under way and comes to rest without a jump", () => {
  const segments = (...types) => {
      let start = 0;
      return types.map(([type, duration]) => {
        const segment = { type, start, duration };
        start += duration;
        return segment;
      });
    },
    days = [
      { segments: segments(["travel", 3], ["stop", 1]) },
      { segments: segments(["travel", 2], ["travel", 2]) },
    ],
    plan = { days },
    at = (dayIndex, index, since, more = {}) => {
      const segment = days[dayIndex].segments[index];
      return underWay(plan, {
        phase: segment.type,
        segment,
        dayIndex,
        dayLocal: segment.start + since,
        ...more,
      });
    };
  assert.equal(at(0, 0, 0), 0);
  assert.equal(at(0, 0, 0.25), 0.5);
  assert.equal(at(0, 0, 1.5), 1);
  assert.equal(at(0, 0, 3), 0);
  assert.equal(at(0, 1, 0.5), 0);
  assert.equal(at(1, 0, 0), 0, "the day before ended with a stop");
  assert.equal(at(1, 0, 2), 1, "it sails on");
  assert.equal(at(1, 1, 0), 1);
  assert.equal(at(1, 1, 2), 0, "the journey ends");
  assert.equal(underWay(plan, { phase: "intro" }), 0);
  // Film and map run alike without inserts.
  plan.film = { timeline: filmTimeline(8, []) };
  assert.ok(Math.abs(at(0, 0, 1.5, { filmTime: 1.5 }) - 1) < 1e-9);
  plan.film = { timeline: { mapTime: () => 1.5 } };
  assert.equal(at(0, 0, 1.5, { filmTime: 2 }), 0, "a photo holds the map");
});

test("a rising aircraft leaves its shadow behind without a jump", () => {
  withSurfaces(() => {
    // The shadow is the first picture; its offset is the second translation.
    const at = (lift) => {
      const c = recorder();
      drawTransport(c, 0, 0, 0.4, "airliner", "#165c45", 100, { lift });
      const [, , drop] = named(c, "translate")[1],
        body = named(c, "drawImage").at(-1);
      return {
        drop,
        width: body[4],
        shadows: named(c, "drawImage").length - 1,
      };
    };
    const ground = at(0);
    assert.deepEqual(at(undefined), ground);
    assert.equal(ground.shadows, 1);
    assert.ok(Math.abs(at(0.001).drop - ground.drop) < 0.2);
    let last = ground;
    for (const lift of [0.25, 0.5, 0.75, 1]) {
      const next = at(lift);
      assert.ok(next.drop > last.drop && next.width > last.width);
      last = next;
    }
    assert.ok(last.width < ground.width * 1.2, "it grows only slightly");
    assert.deepEqual(at(7), last);
  });
});
