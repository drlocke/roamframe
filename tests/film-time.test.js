import test from "node:test";
import assert from "node:assert/strict";
import { filmTimeline } from "../public/film-time.js";

const close = (a, b, tolerance = 1e-6) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
/** Map time never runs backwards, never faster than the film and never jumps. */
function assertSmooth(timeline, length) {
  let previous = 0,
    rate = null;
  const step = 1 / 240;
  for (let t = step; t <= timeline.duration + step / 2; t += step) {
    const value = timeline.mapTime(t),
      moved = value - previous;
    assert.ok(moved >= -1e-9 && moved <= step + 1e-9, `moved ${moved} at ${t}`);
    if (rate !== null && t < timeline.duration)
      assert.ok(Math.abs(moved - rate) < step * 0.06, `jerk at ${t}`);
    rate = moved;
    previous = value;
  }
  close(timeline.mapTime(timeline.duration), length);
}

test("a film without inserts keeps its own time", () => {
  const timeline = filmTimeline(8);
  close(timeline.duration, 8);
  for (const t of [0, 0.4, 3.217, 8]) {
    close(timeline.mapTime(t), t);
    close(timeline.filmTime(t), t);
  }
});

test("the map slows to a standstill for an insert and moves on after it", () => {
  const insert = { at: 3, hold: 2, ramp: 0.5 },
    timeline = filmTimeline(8, [insert]);
  // Each ramp needs its length in film time for half of it in map time.
  close(timeline.duration, 8 + 2 + 0.5);
  close(insert.start, 3 + 0.25);
  close(insert.end - insert.start, 2);
  close(timeline.mapTime(insert.start + 1), 3);
  assertSmooth(timeline, 8);
  close(timeline.filmTime(3), insert.start, 1e-3);
  close(timeline.filmTime(3, true), insert.end, 1e-3);
});

test("inserts at one place wait one after the other in a single standstill", () => {
  const inserts = [
      { at: 5, hold: 1, ramp: 0.4 },
      { at: 2, hold: 1.5, ramp: 0.4 },
      { at: 2, hold: 0.7, ramp: 0.4 },
    ],
    timeline = filmTimeline(8, inserts);
  assert.equal(timeline.stops.length, 2);
  close(timeline.duration, 8 + 1.5 + 0.7 + 1 + 0.8);
  close(inserts[2].start, inserts[1].end);
  assert.ok(inserts[0].start > inserts[2].end);
  assertSmooth(timeline, 8);
});

test("close neighbours and the film's ends share the room for their ramps", () => {
  const timeline = filmTimeline(4, [
    { at: 0, hold: 1, ramp: 0.6 },
    { at: 1, hold: 1, ramp: 0.6 },
    { at: 1.2, hold: 1, ramp: 0.6 },
    { at: 4, hold: 1, ramp: 0.6 },
  ]);
  let previous = 0;
  for (let t = 0; t <= timeline.duration; t += 1 / 120) {
    const value = timeline.mapTime(t);
    assert.ok(value >= previous - 1e-9);
    previous = value;
  }
  close(timeline.mapTime(0.5), 0);
  close(timeline.mapTime(timeline.duration - 0.5), 4);
  close(timeline.mapTime(timeline.duration), 4);
});
