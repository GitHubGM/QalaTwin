import assert from "node:assert/strict";
import { test } from "node:test";
import { placeMapLabels } from "../src/components/map-label-layout.ts";

test("eleven closely spaced districts keep separate selectable labels in a phone map", () => {
  const pins = Array.from({ length: 11 }, (_, i) => ({
    id: String(i), x: 100 + (i % 4) * 18, y: 90 + Math.floor(i / 3) * 12,
  }));
  const labels = [...placeMapLabels(pins, "1", 332, 295).values()];
  assert.equal(labels.length, pins.length);
  for (const [i, box] of labels.entries()) {
    assert.ok(box.x >= 0 && box.x + box.width <= 332);
    assert.ok(box.y >= 0 && box.y + box.height <= 295);
    for (const other of labels.slice(i + 1)) {
      assert.ok(box.x + box.width <= other.x || other.x + other.width <= box.x
        || box.y + box.height <= other.y || other.y + other.height <= box.y);
    }
  }
});
