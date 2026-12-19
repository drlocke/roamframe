import test from "node:test";
import assert from "node:assert/strict";
import {
  anchoredLabel,
  customLabelOpacity,
  nativePlaceMatches,
  labelsOverlap,
} from "../public/label-layout.js";
test("Geographic labels stay beside their anchor instead of appearing in a country to its north", () => {
  for (const [width, height] of [
    [1080, 1920],
    [540, 960],
    [720, 1280],
    [1920, 1080],
    [1080, 1080],
  ]) {
    const unit = Math.min(width, height),
      point = { x: width / 2, y: height / 2 },
      right = anchoredLabel(point, unit * 0.15, width, height),
      left = anchoredLabel(point, unit * 0.15, width, height, {
        side: "left",
      });
    assert.equal(right.align, "left");
    assert.equal(left.align, "right");
    assert.equal(right.textX, right.x);
    assert.equal(left.textX, left.x + left.width);
    for (const box of [right, left]) {
      assert(Math.abs(box.baseline - point.y) < unit * (35 / 1080));
      assert(Math.abs(box.textX - point.x) < unit * (40 / 1080));
      assert.equal(box.connector.y1, point.y);
      assert.equal(box.connector.y2, point.y);
      assert(
        Math.abs(box.connector.x2 - box.connector.x1) < unit * (18 / 1080),
      );
      // The text's conservative rectangle straddles the actual marker's
      // latitude. The old baseline 92px north of it failed this condition.
      assert(box.y <= point.y && box.y + box.height >= point.y);
    }
  }
});
test("Geographic labels travel with their anchor and leave the frame without edge clamping or side switching", () => {
  const a = anchoredLabel({ x: 300, y: 500 }, 180, 1080, 1920);
  const b = anchoredLabel({ x: 200, y: 520 }, 180, 1080, 1920);
  assert.equal(b.x - a.x, -100);
  assert.equal(b.y - a.y, 20);
  assert.equal(b.textX - a.textX, -100);
  assert.equal(b.baseline - a.baseline, 20);
  assert.equal(b.connector.x1 - a.connector.x1, -100);
  assert.equal(b.connector.y1 - a.connector.y1, 20);
  assert.equal(
    anchoredLabel({ x: 70, y: 500 }, 180, 1080, 1920, { side: "left" }),
    null,
  );
  // Although there is space on the other side, the chosen right-side label
  // leaves the frame instead of reversing sides as its marker moves.
  assert.equal(anchoredLabel({ x: 1010, y: 500 }, 180, 1080, 1920), null);
  assert.equal(anchoredLabel({ x: 500, y: 10 }, 180, 1080, 1920), null);
  assert.equal(anchoredLabel({ x: 500, y: 2050 }, 180, 1080, 1920), null);
  assert.equal(anchoredLabel({ x: -1, y: 500 }, 180, 1080, 1920), null);
});
test("A custom label size changes typography without moving the geographic baseline", () => {
  const p = { x: 400, y: 600 },
    box = anchoredLabel(p, 180, 1080, 1920, {
      side: "left",
      fontSize: 30,
      offset: 18,
    });
  assert.equal(box.textX, 382);
  assert.equal(box.baseline, 609.6);
  assert.equal(box.align, "right");
});
test("Rendered native place names suppress duplicates; street closeups fade, satellite stays labelled", () => {
  const stop = { name: "Andorra la Vella", lat: 42.5, lng: 1.52 };
  const places = [{ names: ["Andorra la Vella"], lat: 42.502, lng: 1.522 }];
  assert(nativePlaceMatches(stop, places));
  assert.equal(customLabelOpacity("comic", 8, stop, places), 0);
  assert.equal(customLabelOpacity("comic", 9, stop, []), 1);
  assert(customLabelOpacity("comic", 10.5, stop, []) > 0);
  assert.equal(customLabelOpacity("comic", 11.5, stop, []), 0);
  assert.equal(customLabelOpacity("satellite", 16, stop, places), 1);
  assert.equal(customLabelOpacity("road-clean", 16, stop, places), 1);
  assert(!nativePlaceMatches({ ...stop, lat: 40 }, places));
  assert(
    nativePlaceMatches(
      { ...stop, name: "ANDÓRRA LA VELLA · overnight hotel" },
      places,
    ),
  );
});
test("Label collisions hide overlapping names instead of moving them", () => {
  const a = { x: 20, y: 30, width: 120, height: 27 };
  assert(labelsOverlap(a, { ...a, x: 80 }));
  assert(!labelsOverlap(a, { ...a, x: 160 }));
});
