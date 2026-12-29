import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Boxes, boxTree, rootBox, smallestPair, someItem } from "./box-tree.ts";

/** A small integer box, so that many boxes meet and many gaps are equal. */
const box = fc
  .tuple(fc.integer({ min: -40, max: 40 }), fc.integer({ min: -40, max: 40 }), fc.integer({ min: 0, max: 4 }), fc.integer({ min: 0, max: 4 }))
  .map(([x, y, width, height]): readonly number[] => [x, y, x + width, y + height]);
const boxes = (maxLength: number): fc.Arbitrary<Boxes> => fc.array(box, { maxLength }).map((list) => Float64Array.from(list.flat()));

/** The gap of two boxes: the larger of the gaps on the two axes, or 0. */
const gapOf = (a: Boxes, i: number, b: Boxes, j: number): number => {
  const at = (list: Boxes, index: number): number => list[index] as number;
  return Math.max(0, at(b, 4 * j) - at(a, 4 * i + 2), at(a, 4 * i) - at(b, 4 * j + 2), at(b, 4 * j + 1) - at(a, 4 * i + 3), at(a, 4 * i + 1) - at(b, 4 * j + 3));
};

/** A row of `count` boxes of 1 x 1 with a gap of 1 between them, from the longitude `start`. */
const row = (count: number, start: number): Boxes => Float64Array.from(Array.from({ length: count }, (_, i) => [start + 2 * i, 0, start + 2 * i + 1, 1]).flat());

describe("the tree of boxes", () => {
  it("keeps each item one time, and each node has the boxes of its children in it", async () => {
    await fc.assert(
      fc.property(boxes(300), (list) => {
        const tree = boxTree(list);
        const count = list.length / 4;
        expect([...tree.items].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
        tree.items.forEach((item, place) => expect(tree.levels[0]?.slice(4 * place, 4 * place + 4)).toEqual(list.slice(4 * item, 4 * item + 4)));
        for (let level = 1; level < tree.levels.length; level += 1) {
          const own = tree.levels[level] as Boxes;
          const below = tree.levels[level - 1] as Boxes;
          expect(own.length / 4).toBe(Math.ceil(below.length / 4 / 8));
          for (let node = 0; node < own.length / 4; node += 1) {
            const children = Array.from(below.slice(32 * node, 32 * node + 32));
            const side = (offset: number): number[] => children.filter((_, index) => index % 4 === offset);
            expect(Array.from(own.slice(4 * node, 4 * node + 4))).toEqual([Math.min(...side(0)), Math.min(...side(1)), Math.max(...side(2)), Math.max(...side(3))]);
          }
        }
      }),
    );
  });

  it("gives the box of all items, or undefined with no item", () => {
    expect(rootBox(boxTree(row(20, 5)))).toEqual([5, 0, 44, 1]);
    expect(rootBox(boxTree(new Float64Array(0)))).toBeUndefined();
  });

  it("gives the smallest value of all pairs of two trees", async () => {
    await fc.assert(
      fc.property(boxes(120), boxes(120), (a, b) => {
        let expected = Number.POSITIVE_INFINITY;
        for (let i = 0; i < a.length / 4; i += 1) for (let j = 0; j < b.length / 4; j += 1) expected = Math.min(expected, gapOf(a, i, b, j));
        expect(smallestPair(boxTree(a), boxTree(b), gapOf, (i, j) => gapOf(a, i, b, j))).toBe(expected);
      }),
    );
  });

  it("finds an item exactly when one box holds the point", async () => {
    await fc.assert(
      fc.property(boxes(200), fc.integer({ min: -45, max: 45 }), fc.integer({ min: -45, max: 45 }), (list, x, y) => {
        const holds = (minX: number, minY: number, maxX: number, maxY: number): boolean => minX <= x && x <= maxX && minY <= y && y <= maxY;
        const of = (item: number): boolean => holds(...(Array.from(list.slice(4 * item, 4 * item + 4)) as [number, number, number, number]));
        const expected = Array.from({ length: list.length / 4 }, (_, item) => item).some(of);
        expect(someItem(boxTree(list), holds, of)).toBe(expected);
      }),
    );
  });

  it("examines few pairs of two rows of 4,096 boxes, and not the 16,777,216 pairs", () => {
    const a = row(4096, 0);
    const b = row(4096, 10_000);
    let values = 0;
    let bounds = 0;
    const value = smallestPair(
      boxTree(a),
      boxTree(b),
      (...args) => ((bounds += 1), gapOf(...args)),
      (i, j) => ((values += 1), gapOf(a, i, b, j)),
    );
    expect(value).toBe(10_000 - (2 * 4095 + 1));
    expect(values).toBe(1);
    expect(bounds).toBeLessThanOrEqual(8 * 8);
  });

  it("examines few boxes of 4,096 for one point", () => {
    let tests = 0;
    const found: number[] = [];
    someItem(
      boxTree(row(4096, 0)),
      (minX, _minY, maxX) => ((tests += 1), minX <= 2000 && 2000 <= maxX),
      (item) => (found.push(item), false),
    );
    expect(found).toEqual([1000]);
    expect(tests).toBeLessThanOrEqual(1 + 4 * 8);
  });
});
