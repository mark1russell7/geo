/**
 * These tests compare `distanceBetweenGeometriesKm` with its plain form, which examines each pair of a position and an
 * edge. The two values must be equal, with no tolerance: the index can skip only a pair that does not change the result.
 * The plain form uses no bound of a box, so a bound that is too large cannot hide in the two forms.
 */
import * as fc from "fast-check";
import { uniformDouble } from "@mark1russell7/rigor-testkit/arbitrary";
import { describe, expect, it } from "vitest";
import { angleToEdge, scale, shapesOf, type Shapes, viewerAt } from "./distance.ts";
import { distanceBetweenGeometriesKm, distanceToGeometryKm, EARTH_MEAN_RADIUS_KM, type Geometry, locatePoint, type Position } from "./index.ts";
import { edgesMeet, overlappingShifts, type Part } from "./planar.ts";

const partsOf = (shapes: Shapes): Part[] => [...shapes.lines, ...shapes.polygons];
const positionsOf = (shapes: Shapes): Position[] => [...shapes.points, ...partsOf(shapes).flatMap((part) => part.rings.flat())];

/** The plain test of the edges of two parts. */
function partsTouch(a: Part, b: Part): boolean {
  if ((a.maxY === 90 && b.maxY === 90) || (a.minY === -90 && b.minY === -90)) return true;
  return overlappingShifts(a.minX, a.maxX, b.minX, b.maxX).some((shift) => edgesMeet(a, b, shift));
}

/** The smallest distance from a position to each point and each edge of the shapes, one after the other. No pair is skipped. */
function plainFrom(position: Position, shapes: Shapes): number {
  const [lon, lat] = position;
  const point = { lat, lon };
  if (shapes.polygons.some((part) => locatePoint(point, { type: "Polygon", coordinates: part.rings as Position[][] }) !== "outside")) return 0;
  let best = Number.POSITIVE_INFINITY;
  for (const other of shapes.points) best = Math.min(best, distanceToGeometryKm(point, { type: "Point", coordinates: other }));
  const viewer = viewerAt(position);
  let angle = Number.POSITIVE_INFINITY;
  for (const part of partsOf(shapes)) {
    for (const ring of part.rings) for (let k = 0; k + 1 < ring.length; k += 1) angle = Math.min(angle, angleToEdge(viewer, ring[k] as Position, ring[k + 1] as Position));
  }
  // A position on an edge gives 0 by the exact test. Each other position gives a distance that is more than 0.
  const onEdge = shapes.lines.some((part) => part.rings.some((ring) => distanceToGeometryKm(point, { type: "LineString", coordinates: ring as Position[] }) === 0));
  if (onEdge) return 0;
  return angle === Number.POSITIVE_INFINITY ? best : Math.min(best, scale(Math.max(Number.MIN_VALUE, angle), EARTH_MEAN_RADIUS_KM));
}

/** The plain form: 0 when two edges meet, or the smallest distance from a position of one geometry to the other geometry. */
function plainKm(a: Geometry, b: Geometry): number {
  const shapesA = shapesOf(a, "a");
  const shapesB = shapesOf(b, "b");
  if (partsOf(shapesA).some((partA) => partsOf(shapesB).some((partB) => partsTouch(partA, partB)))) return 0;
  let best = Number.POSITIVE_INFINITY;
  for (const position of positionsOf(shapesA)) best = Math.min(best, plainFrom(position, shapesB));
  for (const position of positionsOf(shapesB)) best = Math.min(best, plainFrom(position, shapesA));
  return best;
}

/** The places of the shapes: anywhere, near the two poles and near the antimeridian. */
const center = fc.oneof(
  fc.tuple(uniformDouble({ min: -180, max: 180 }), uniformDouble({ min: -80, max: 80 })),
  fc.tuple(uniformDouble({ min: -180, max: 180 }), fc.constantFrom(-1, 1).chain((side) => uniformDouble({ min: 84, max: 90 }).map((lat) => side * lat))),
  fc.tuple(fc.constantFrom(-180, 180).chain((lon) => uniformDouble({ min: lon - 3, max: lon + 3 })), uniformDouble({ min: -60, max: 60 })),
);

const clampLat = (lat: number): number => Math.max(-90, Math.min(90, lat));

/** Some rough positions around a center: the angle grows, so the ring of them does not cross itself. The integers give equal gaps. */
const loop = (count: { readonly min: number; readonly max: number }): fc.Arbitrary<Position[]> =>
  fc
    .tuple(center, fc.constantFrom(0.01, 1, 8), fc.array(uniformDouble({ min: 0.5, max: 1 }), { minLength: count.min, maxLength: count.max }), fc.constantFrom(-360, 0, 0, 360), fc.boolean())
    .map(([[lon, lat], radius, reaches, move, whole]) =>
      reaches.map((reach, index): Position => {
        const angle = (2 * Math.PI * index) / reaches.length;
        const x = Math.max(-540, Math.min(540, lon + move + radius * reach * Math.cos(angle)));
        const y = clampLat(lat + radius * reach * Math.sin(angle));
        return whole ? [Math.round(x), Math.round(y)] : [x, y];
      }),
    );

const closed = (positions: readonly Position[]): Position[] => [...positions, positions[0] as Position];
const many = { min: 3, max: 40 };
const few = { min: 3, max: 9 };

const simple: fc.Arbitrary<Geometry> = fc.oneof(
  loop(many).map((positions): Geometry => ({ type: "Polygon", coordinates: [closed(positions)] })),
  loop(many).map((positions): Geometry => ({ type: "LineString", coordinates: positions })),
  loop(many).map((positions): Geometry => ({ type: "MultiPoint", coordinates: positions })),
  fc.array(loop(few), { minLength: 1, maxLength: 6 }).map((rings): Geometry => ({ type: "MultiPolygon", coordinates: rings.map((ring) => [closed(ring)]) })),
  fc.array(loop(few), { minLength: 1, maxLength: 6 }).map((lines): Geometry => ({ type: "MultiLineString", coordinates: lines })),
);
const geometry: fc.Arbitrary<Geometry> = fc.oneof(
  { weight: 4, arbitrary: simple },
  { weight: 1, arbitrary: fc.array(simple, { maxLength: 3 }).map((geometries): Geometry => ({ type: "GeometryCollection", geometries })) },
);

/** This function moves a geometry by some degrees of latitude, so that the pair is near but often does not touch. */
function northOf(positions: readonly Position[], degrees: number): Position[] {
  return positions.map(([lon, lat]): Position => [lon, clampLat(lat + degrees)]);
}

describe("the index of the distance between two geometries", () => {
  it("gives the value of the plain form for each kind of geometry, near the poles and across the antimeridian", async () => {
    let zeros = 0;
    let apart = 0;
    await fc.assert(
      fc.property(geometry, geometry, (a, b) => {
        const expected = plainKm(a, b);
        if (expected === 0) zeros += 1;
        else apart += 1;
        expect(distanceBetweenGeometriesKm(a, b)).toBe(expected);
        expect(distanceBetweenGeometriesKm(b, a)).toBe(expected);
      }),
      { numRuns: 1500 },
    );
    // The test is empty when the pairs are of one kind only.
    expect(zeros).toBeGreaterThan(20);
    expect(apart).toBeGreaterThan(500);
  }, 60_000);

  it("gives the value of the plain form for one point also, which uses the bounds of the parts and the edges", async () => {
    await fc.assert(
      fc.property(center, geometry, ([lon, lat], b) => {
        const position: Position = [Math.max(-180, Math.min(180, lon)), lat];
        const expected = plainFrom(position, shapesOf(b, "b"));
        expect(distanceToGeometryKm({ lon: position[0], lat }, b)).toBe(expected);
        expect(distanceBetweenGeometriesKm({ type: "Point", coordinates: position }, b)).toBe(expected);
      }),
      { numRuns: 1500 },
    );
  }, 60_000);

  it("gives the value of the plain form for two near coasts of the same form", async () => {
    await fc.assert(
      fc.property(loop({ min: 10, max: 60 }), fc.constantFrom(1e-12, 1e-9, 1e-6, 0.01, 1, 20), fc.constantFrom(-360, 0, 360), (positions, degrees, move) => {
        const a: Geometry = { type: "LineString", coordinates: positions };
        const moved = northOf(positions, degrees).map(([lon, lat]): Position => [Math.max(-540, Math.min(540, lon + move)), lat]);
        const b: Geometry = { type: "LineString", coordinates: moved };
        expect(distanceBetweenGeometriesKm(a, b)).toBe(plainKm(a, b));
      }),
      { numRuns: 400 },
    );
  }, 60_000);

  it("finds a point on a line and in a polygon among many points, also with a longitude of many turns", () => {
    const far = Array.from({ length: 50 }, (_, i): Position => [i / 10, 60]);
    const line: Geometry = { type: "LineString", coordinates: [[179, 0], [180, 0], [181, 0]] };
    const polygon: Geometry = { type: "Polygon", coordinates: [closed([[175, -5], [185, -5], [185, 5], [175, 5]])] };
    for (const other of [line, polygon]) {
      expect(distanceBetweenGeometriesKm({ type: "MultiPoint", coordinates: [...far, [-179.5 + 3600, 0]] }, other)).toBe(0);
      expect(distanceBetweenGeometriesKm({ type: "MultiPoint", coordinates: far }, other)).toBeGreaterThan(0);
    }
    const poles: Geometry = { type: "MultiPoint", coordinates: [[10, 90], [10, -90]] };
    expect(distanceBetweenGeometriesKm(poles, { type: "MultiPoint", coordinates: [[-50, 90], [0, 0]] })).toBe(0);
    expect(distanceBetweenGeometriesKm(poles, { type: "LineString", coordinates: [[-50, 80], [70, 90]] })).toBe(0);
    expect(distanceBetweenGeometriesKm(poles, { type: "LineString", coordinates: [[-50, -80], [70, -90]] })).toBe(0);
    expect(distanceBetweenGeometriesKm(poles, { type: "LineString", coordinates: [[-50, 80], [70, 89]] })).toBeGreaterThan(0);
  });
});
