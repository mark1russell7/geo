/**
 * This module has a tree of boxes: an index of items by their extents in the plane of longitude and latitude. A search
 * drops each group of items whose box cannot give a result, so it does not examine each item.
 *
 * The tree:
 *
 * - The items go into strips of latitude, and each strip is in the order of the longitudes. This order is the packing
 *   "sort-tile-recursive". So the items of one group are near each other, also when the input has no order.
 * - A node has the box of 8 items or of 8 nodes of the level below it. The tree is flat arrays with no links.
 * - The tree knows no rule of the sphere. The caller gives the bound of a box, or the test of a box.
 *
 * The tree takes approximately 40 bytes for each item. The time to make it is in proportion to n log n.
 *
 * @internal
 * @packageDocumentation
 */

/** The count of the children of a node. */
const FANOUT = 8;

/** The extents of the items or of the nodes: `minX`, `minY`, `maxX` and `maxY` of the box `i` start at `4 * i`. */
export type Boxes = Float64Array<ArrayBuffer>;

/** The tree of boxes. The level 0 has the boxes of the items, and the last level has one box. */
export interface BoxTree {
  /** The item at each place of the level 0. */
  readonly items: Uint32Array;
  readonly levels: readonly Boxes[];
}

/** This function gives the order of the items: strips of latitude, and the longitudes in each strip. */
function tileOrder(boxes: Boxes, count: number): Uint32Array {
  const items = Uint32Array.from({ length: count }, (_, index) => index);
  if (count <= FANOUT) return items;
  // The sum of the two ends is two times the middle, so it gives the same order.
  const x = Float64Array.from(items, (item) => (boxes[4 * item] as number) + (boxes[4 * item + 2] as number));
  const y = Float64Array.from(items, (item) => (boxes[4 * item + 1] as number) + (boxes[4 * item + 3] as number));
  items.sort((a, b) => (y[a] as number) - (y[b] as number));
  const groups = Math.ceil(count / FANOUT);
  const strip = FANOUT * Math.ceil(Math.sqrt(groups));
  for (let start = 0; start < count; start += strip) {
    items.subarray(start, start + strip).sort((a, b) => (x[a] as number) - (x[b] as number));
  }
  return items;
}

/** This function gives the boxes of the level above `boxes`. */
function levelAbove(boxes: Boxes): Boxes {
  const count = boxes.length / 4;
  const above = new Float64Array(4 * Math.ceil(count / FANOUT));
  for (let node = 0; 4 * node < above.length; node += 1) {
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (let child = node * FANOUT; child < Math.min(count, (node + 1) * FANOUT); child += 1) {
      minX = Math.min(minX, boxes[4 * child] as number);
      minY = Math.min(minY, boxes[4 * child + 1] as number);
      maxX = Math.max(maxX, boxes[4 * child + 2] as number);
      maxY = Math.max(maxY, boxes[4 * child + 3] as number);
    }
    above.set([minX, minY, maxX, maxY], 4 * node);
  }
  return above;
}

/** This function gives the tree of the items with the boxes `boxes`. The item `i` has the box `i`. */
export function boxTree(boxes: Boxes): BoxTree {
  const count = boxes.length / 4;
  const items = tileOrder(boxes, count);
  const sorted = new Float64Array(4 * count);
  items.forEach((item, place) => sorted.set(boxes.subarray(4 * item, 4 * item + 4), 4 * place));
  const levels = [sorted];
  let top: Boxes = sorted;
  while (top.length > 4) {
    top = levelAbove(top);
    levels.push(top);
  }
  return { items, levels };
}

/** A test of a box, from its `minX`, `minY`, `maxX` and `maxY`. */
export type BoxTest = (minX: number, minY: number, maxX: number, maxY: number) => boolean;

/** A bound for the pairs of an item in the box at `4 * i` of `a` and an item in the box at `4 * j` of `b`. */
export type PairBound = (a: Boxes, i: number, b: Boxes, j: number) => number;

/**
 * This function gives the smallest value of the pairs of an item of `a` and an item of `b`. It gives `Infinity` when a
 * tree has no item. The bound of two boxes is not more than the value of each pair in them. The search looks at the pair of
 * boxes with the smallest bound first. It drops each pair whose bound is not less than the best value.
 */
export function smallestPair(a: BoxTree, b: BoxTree, bound: PairBound, valueOf: (itemA: number, itemB: number) => number): number {
  let result = Number.POSITIVE_INFINITY;
  const search = (levelA: number, nodeA: number, levelB: number, nodeB: number): void => {
    if (levelA === 0 && levelB === 0) {
      result = Math.min(result, valueOf(a.items[nodeA] as number, b.items[nodeB] as number));
      return;
    }
    // The node of the higher level opens, so the two boxes keep a similar count of items.
    const openA = levelA >= levelB;
    const nextA = openA ? levelA - 1 : levelA;
    const nextB = openA ? levelB : levelB - 1;
    const boxesA = a.levels[nextA] as Boxes;
    const boxesB = b.levels[nextB] as Boxes;
    const first = (openA ? nodeA : nodeB) * FANOUT;
    const count = Math.min(FANOUT, (openA ? boxesA : boxesB).length / 4 - first);
    const bounds: number[] = [];
    for (let child = first; child < first + count; child += 1) bounds.push(openA ? bound(boxesA, child, boxesB, nodeB) : bound(boxesA, nodeA, boxesB, child));
    for (;;) {
      let next = 0;
      for (let child = 1; child < count; child += 1) if ((bounds[child] as number) < (bounds[next] as number)) next = child;
      if (!((bounds[next] as number) < result)) return;
      bounds[next] = Number.POSITIVE_INFINITY;
      search(nextA, openA ? first + next : nodeA, nextB, openA ? nodeB : first + next);
    }
  };
  if (a.items.length > 0 && b.items.length > 0) search(a.levels.length - 1, 0, b.levels.length - 1, 0);
  return result;
}

/**
 * This function gives `true` when the test `holds` gives `true` for an item. The test `reaches` gives `true` for each
 * box that has such an item in it. The search stops at the first item.
 */
export function someItem(tree: BoxTree, reaches: BoxTest, holds: (item: number) => boolean): boolean {
  const search = (level: number, node: number): boolean => {
    const boxes = tree.levels[level] as Boxes;
    if (!reaches(boxes[4 * node] as number, boxes[4 * node + 1] as number, boxes[4 * node + 2] as number, boxes[4 * node + 3] as number)) return false;
    if (level === 0) return holds(tree.items[node] as number);
    const end = Math.min((tree.levels[level - 1] as Boxes).length / 4, (node + 1) * FANOUT);
    for (let child = node * FANOUT; child < end; child += 1) if (search(level - 1, child)) return true;
    return false;
  };
  return tree.items.length > 0 && search(tree.levels.length - 1, 0);
}

/** This function gives the box of all items, or `undefined` for a tree with no item. */
export function rootBox(tree: BoxTree): readonly [minX: number, minY: number, maxX: number, maxY: number] | undefined {
  if (tree.items.length === 0) return undefined;
  const [minX, minY, maxX, maxY] = tree.levels[tree.levels.length - 1] as Boxes;
  return [minX as number, minY as number, maxX as number, maxY as number];
}
