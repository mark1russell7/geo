/**
 * This module makes the seeded cases of the bench of `distanceBetweenGeometriesKm`: two polygons for each case. No real
 * map data goes into the repository.
 *
 * The shapes:
 *
 * - `apart`: two coasts of `shapes.ts` side by side, on the same latitudes. A bound of the latitudes skips no edge, so
 *   it is the hard case of a method with no index.
 * - `nested`: a rough disk in a round hole of the other polygon. Each position of the disk is almost as near as each
 *   other one. Thus it is the hard case of an index that looks at the nearest edges first.
 *
 * The two polygons of a case do not have a common point. Thus the function measures, and does not stop at a contact.
 *
 * @packageDocumentation
 */

import type { Polygon, Position } from "@mark1russell7/geo";
import { type Random, random } from "@mark1russell7/rigor-generators";
import { polygonOf } from "./shapes.ts";

/** The shape of the two polygons of a case. */
export type PairShape = "apart" | "nested";

/** A case of the bench of the distance between two polygons. */
export interface PairSpec {
  readonly id: string;
  readonly shape: PairShape;
  /** The target count of positions of each of the two polygons, with the closing position. */
  readonly vertices: number;
}

/** The cases of the bench. The 3 cases `apart-*` give the growth of the time with the vertices of each polygon. */
export const PAIR_CASES: readonly PairSpec[] = [
  { id: "apart-1e2", shape: "apart", vertices: 100 },
  { id: "apart-1e3", shape: "apart", vertices: 1_000 },
  { id: "apart-1e4", shape: "apart", vertices: 10_000 },
  { id: "nested-1e3", shape: "nested", vertices: 1_000 },
  { id: "nested-1e4", shape: "nested", vertices: 10_000 },
];

/** This function gives the case with the id, or a `RangeError`. */
export function pairCaseOf(id: string): PairSpec {
  const found = PAIR_CASES.find((spec) => spec.id === id);
  if (found === undefined) {
    throw new RangeError(`There is no distance case ${id}. The cases: ${PAIR_CASES.map((spec) => spec.id).join(", ")}`);
  }
  return found;
}

const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;

/** The move of the second coast to the east, in degrees. A coast is 10 degrees wide, and its bays make it wider, so the gap is some degrees. */
const APART_DEGREES = 16;

/** The center of the disk and of the hole, the two radii and the part of a radius that is rough, in degrees. */
const NESTED_CENTER: Position = [-99, 31.25];
const DISK_RADIUS = 4;
const HOLE_RADIUS = 5;
const ROUGH = 0.01;

/** This function gives a rough closed ring around the center. The angle of each vertex grows, so no edge crosses another edge. */
function ringAround(radius: number, positions: number, draw: Random): Position[] {
  const count = Math.max(3, positions - 1);
  const ring = Array.from({ length: count }, (_, index): Position => {
    const angle = (2 * Math.PI * index) / count;
    const reach = radius * draw.range(1 - ROUGH, 1 + ROUGH);
    return [round6(NESTED_CENTER[0] + reach * Math.cos(angle)), round6(NESTED_CENTER[1] + reach * Math.sin(angle))];
  });
  return [...ring, ring[0] as Position];
}

/** The exterior of the polygon with the hole: a rectangle around the hole. */
const FRAME: readonly Position[] = [
  [-106, 24],
  [-92, 24],
  [-92, 38],
  [-106, 38],
  [-106, 24],
];

/** This function gives the two polygons of a case. A different `drill` gives other polygons of the same shape and size. */
export function pairOf(spec: Pick<PairSpec, "shape" | "vertices">, drill = 0): readonly [Polygon, Polygon] {
  const name = `distance:${spec.shape}-${spec.vertices}:${drill}`;
  if (spec.shape === "nested") {
    const disk = ringAround(DISK_RADIUS, spec.vertices, random(`geo-bench:${name}:disk`));
    const hole = ringAround(HOLE_RADIUS, spec.vertices, random(`geo-bench:${name}:hole`));
    return [
      { type: "Polygon", coordinates: [disk] },
      { type: "Polygon", coordinates: [FRAME, hole.reverse()] },
    ];
  }
  const coast = (side: string): Polygon => polygonOf({ id: `${name}:${side}`, shape: "coast", vertices: spec.vertices, places: 0 }) as Polygon;
  const east = coast("east").coordinates.map((ring) => ring.map(([lon, lat]): Position => [round6(lon + APART_DEGREES), lat]));
  return [coast("west"), { type: "Polygon", coordinates: east }];
}
