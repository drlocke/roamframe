import test from "node:test";
import assert from "node:assert/strict";
import {
  cardMove,
  glide,
  pinShape,
  slideOffsets,
  transition,
} from "../public/transitions.js";
import { SETTING_CHOICES } from "../public/model.js";

const frame = { x: 0, y: 0, width: 1080, height: 1920 },
  origin = { x: 700, y: 1100 };

/** A context that only notes which images it was asked to draw. */
function recorder() {
  const drawn = [];
  return {
    drawn,
    canvas: {},
    globalAlpha: 1,
    save() {},
    restore() {},
    drawImage: (image, ...rect) => drawn.push([image, ...rect]),
  };
}

test("every transition begins as the old picture and ends as the new one", () => {
  const names = new Set([
    ...SETTING_CHOICES.mediaTransition,
    ...SETTING_CHOICES.mediaBetween,
  ]);
  for (const name of names)
    for (const leaving of [false, true]) {
      const options = { width: 1080, height: 1920, origin, leaving };
      const start = recorder(),
        end = recorder();
      transition(name)(start, "old", "new", 0, options);
      transition(name)(end, "old", "new", 1, options);
      assert.deepEqual(start.drawn, [["old", 0, 0, 1080, 1920]], name);
      assert.deepEqual(end.drawn, [["new", 0, 0, 1080, 1920]], name);
    }
});

test("a pin grows steadily out of its marker into the whole frame", () => {
  for (const leaving of [false, true]) {
    const at = (p) => pinShape(p, origin, frame, 1080, leaving),
      first = at(0),
      last = at(1);
    // It stands on the marker, not over it, and starts too small to pop up.
    assert.ok(first.width < 50 && first.opacity === 0);
    assert.ok(
      Math.abs(first.x + first.width / 2 - origin.x) < 1e-6 &&
        Math.abs(first.y + first.height + first.tail - origin.y) < 1e-6,
    );
    for (const key of ["x", "y", "width", "height"])
      assert.ok(Math.abs(last[key] - frame[key]) < 1e-6);
    assert.equal(last.radius, 0);
    assert.equal(last.rim, 0);
    assert.equal(last.tail, 0);
    let previous = first;
    for (let i = 1; i <= 60; i++) {
      const shape = at(i / 60);
      assert.ok(shape.width >= previous.width - 1e-9);
      // No single frame of a half-second change leaps ahead.
      assert.ok(Math.log(shape.width / previous.width) < 0.2);
      assert.ok(shape.radius <= Math.min(shape.width, shape.height) / 2 + 1e-6);
      previous = shape;
    }
  }
});

test("sliding pictures never leave a gap between them", () => {
  for (const options of [{}, { push: true }, { leaving: true }])
    for (let p = 0; p <= 1; p += 0.05) {
      const { from, to } = slideOffsets(p, options);
      // Both move to the left; together they cover 0 to 1.
      assert.ok(from <= 0 && to >= 0);
      assert.ok(from + 1 >= to - 1e-9, `${from} ${to}`);
      if (p === 0) assert.ok(from === 0);
    }
});

test("cards arrive exactly in their place and leave without a jump", () => {
  const size = { width: 1080, height: 1920 };
  for (const name of SETTING_CHOICES.mediaTransition)
    for (const leaving of [false, true]) {
      const still = cardMove(name, 1, { ...size, leaving }),
        almost = cardMove(name, 0.995, { ...size, leaving });
      assert.deepEqual(still, { x: 0, y: 0, scale: 1, turn: 0, opacity: 1 });
      assert.ok(Math.hypot(almost.x, almost.y) < 8, name);
      assert.ok(Math.abs(almost.scale - 1) < 0.01);
      const gone = cardMove(name, 0, { ...size, leaving });
      assert.ok(gone.opacity === 0 || Math.abs(gone.x) >= 1080, name);
    }
});

test("movement curves start and end at rest", () => {
  assert.equal(glide(0), 0);
  assert.equal(glide(1), 1);
  assert.ok(glide(0.02) < 0.01);
  assert.ok(glide(0.98) > 0.999);
  let previous = 0;
  for (let t = 0; t <= 1; t += 0.01) {
    assert.ok(glide(t) >= previous - 1e-9);
    previous = glide(t);
  }
});
