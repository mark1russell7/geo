/**
 * This module gives the great-circle distance from a point to a GeoJSON geometry, and between two GeoJSON geometries.
 * A geometry is a point, a line, a polygon or a collection of them.
 *
 * The rules of the distance from a point:
 *
 * - An edge is a straight line in longitude and latitude (RFC 7946, section 3.1), as in the polygon tests. The
 *   distance to an edge is the distance on the sphere to the nearest point of that line.
 * - The distance to a polygon is 0 when `locatePoint` does not give `outside`. Otherwise, it is the distance to the
 *   nearest edge of a ring, also of a hole.
 * - The distance is 0 only when the point is on the geometry. A point that is not on the geometry gets a distance of
 *   `Number.MIN_VALUE` or more. Thus a test `distance <= limit` with a limit of 0 agrees with `locatePoint`.
 * - The distance to a geometry with no position is `Infinity`.
 *
 * The method:
 *
 * - An exact test with the predicates of the polygon tests finds a point on the geometry.
 * - For another point, the function divides each edge into pieces of 1 degree or less. In each piece, it finds the
 *   nearest point with a bisection on the slope of the haversine function.
 * - A piece with two near points is possible only when the point is near the center of the curve of the piece. Then
 *   the two distances are almost equal, and the error is very small. The property tests compare the result with a
 *   dense sample of each edge.
 *
 * The rules of the distance between two geometries:
 *
 * - The distance is 0 when the geometries share a point. Then two edges meet, or a position of one geometry is on the
 *   other geometry or in its polygon. The test is exact.
 * - Otherwise, the distance is the smallest distance from a position of one geometry to the other geometry, in the two
 *   directions. Each distance from a position uses the method above.
 * - The result does not change when the two geometries change places.
 * - The distance to a geometry with no position is `Infinity`.
 *
 * Why the positions are sufficient:
 *
 * - Two edges that do not meet have a nearest pair of points with an end of one edge in it. Then the nearest pair of
 *   two geometries that do not share a point has a position of one geometry in it.
 * - This statement has no proof at this time. It is a result of a study of 1,600 random pairs of edges: no pair had
 *   its nearest points inside the two edges. A property test compares the result with a dense sample of two edges in
 *   each CI run.
 *
 * The cost: each geometry gets one index of its points and edges, a tree of boxes on the sphere. The measure looks at
 * the nearest boxes first, and the tests of a common point look only at the boxes that meet. So the time grows as
 * n log n for two areas with n positions each, and not as n x n. The worst case has many pairs with almost the
 * same distance, for example a very small ring at the center of a circle.
 *
 * Why the index does not change a result:
 *
 * - The value of a position and an edge does not depend on the pairs that the function examined before it.
 * - The bound of a box has a margin for the rounding, so it is not more than the value of each edge in the box.
 * - Thus the function skips only pairs that cannot change the smallest value. A property test compares the result with
 *   the smallest value of all pairs of a position and an edge, with no tolerance.
 *
 * @packageDocumentation
 */

import { type Boxes, type BoxTree, boxTree, rootBox, smallestPair, someItem } from "./box-tree.ts";
import { checkGeometry, type Geometry } from "./geojson.ts";
import { type BandedPart, bandedPart, inBands } from "./locator.ts";
import {
  checkGeometryLongitudes,
  edgesMeet,
  onLine,
  overlappingShifts,
  partOf,
  shiftsInto,
  type Part,
  type Ring,
  type Rings,
} from "./planar.ts";
import { inRings, locateInParts, type PlaneTest } from "./polygon.ts";
import { checkPoint, normalizeLon, type LatLon, type Position } from "./point.ts";
import { checkRadius, EARTH_MEAN_RADIUS_KM, EARTH_MEAN_RADIUS_METERS } from "./sphere.ts";

const RADIANS = Math.PI / 180;

/** The largest change of latitude or of longitude in one piece of an edge, in degrees. */
const PIECE_DEGREES = 1;

/** The count of rounds of split points near the root of the slope, before the halving of a bracket. */
const SPLIT_ROUNDS = 4;

/**
 * The parts of a geometry, by kind.
 *
 * @internal
 */
export interface Shapes {
  readonly points: Position[];
  readonly lines: Part[];
  readonly polygons: Part[];
}

/** The point of view: the point from which the function measures, with its latitude and longitude in degrees. */
export interface Viewer {
  readonly lat: number;
  readonly lon: number;
  readonly cosLat: number;
}

const memberPath = (path: string, name: string): string => (path === "" ? name : `${path}.${name}`);

function addLine(line: readonly Position[], path: string, shapes: Shapes): void {
  checkGeometryLongitudes(line, path);
  if (line.length > 0) shapes.lines.push(partOf([line]));
}

function addPolygon(rings: Rings, path: string, shapes: Shapes): void {
  rings.forEach((ring, index) => checkGeometryLongitudes(ring, `${path}[${index}]`));
  if (rings.length > 0) shapes.polygons.push(partOf(rings));
}

/** This function puts the points, the lines and the polygons of a valid geometry into the shapes. */
function collect(geometry: Geometry, path: string, shapes: Shapes): void {
  const coordinates = memberPath(path, "coordinates");
  switch (geometry.type) {
    case "Point":
      shapes.points.push(geometry.coordinates);
      break;
    case "MultiPoint":
      shapes.points.push(...geometry.coordinates);
      break;
    case "LineString":
      addLine(geometry.coordinates, coordinates, shapes);
      break;
    case "MultiLineString":
      geometry.coordinates.forEach((line, index) => addLine(line, `${coordinates}[${index}]`, shapes));
      break;
    case "Polygon":
      addPolygon(geometry.coordinates, coordinates, shapes);
      break;
    case "MultiPolygon":
      geometry.coordinates.forEach((rings, index) => addPolygon(rings, `${coordinates}[${index}]`, shapes));
      break;
    case "GeometryCollection": {
      const geometries = memberPath(path, "geometries");
      geometry.geometries.forEach((member, index) => collect(member, `${geometries}[${index}]`, shapes));
      break;
    }
  }
}

/** The plane test of a line: a point on an edge is on the line. The line has no inside. */
const onLines: PlaneTest = (part, x, y, dx) => (part.rings.some((line) => onLine(line, x, y, dx)) ? "boundary" : "outside");

/** This function gives `true` when two positions are the same point of the sphere. The test has no rounding. */
function samePoint(point: LatLon, position: Position): boolean {
  const lat = position[1];
  if (lat !== point.lat) return false;
  return Math.abs(lat) === 90 || normalizeLon(position[0]) === normalizeLon(point.lon);
}

/** This function gives a longitude difference in degrees, moved by a multiple of 360 into the range -180 to 180. */
const reduceLon = (difference: number): number => difference - 360 * Math.round(difference / 360);

/**
 * This function gives the haversine value `sin²(Δφ/2) + cos φv cos φ sin²(Δλ/2)` of a point at the latitude `lat`. The
 * differences from the viewer are `dLat` and `dLon`, in degrees. The value increases with the central angle.
 */
function haversine(viewer: Viewer, lat: number, dLat: number, dLon: number): number {
  const a = Math.sin((dLat * RADIANS) / 2);
  const b = Math.sin((dLon * RADIANS) / 2);
  return a * a + viewer.cosLat * Math.cos(lat * RADIANS) * b * b;
}

/** This function gives the haversine value of a position of the geometry. */
function haversineOf(viewer: Viewer, position: Position): number {
  const lat = position[1];
  return haversine(viewer, lat, lat - viewer.lat, reduceLon(normalizeLon(position[0]) - viewer.lon));
}

/** This function gives the smallest haversine value for a latitude gap in degrees. */
function gapBound(gap: number): number {
  const a = Math.sin((gap * RADIANS) / 2);
  return a * a;
}

/** This function gives `true` when the position `b` comes before the position `a`, by longitude and then by latitude. */
const comesBefore = (b: Position, a: Position): boolean => b[0] < a[0] || (b[0] === a[0] && b[1] < a[1]);

/** This function gives the latitude gap from the viewer to the edge from `a` to `b`, in degrees, or 0. */
const gapOf = (viewer: Viewer, a: Position, b: Position): number =>
  Math.max(0, Math.min(a[1], b[1]) - viewer.lat, viewer.lat - Math.max(a[1], b[1]));

/**
 * This function gives a haversine value that is not more than the value at each point of the edge from `a` to `b`. The
 * position `a` does not come after `b`, so the longitude increases from `a` to `b`. For each point of the edge, the
 * latitude difference is not less than the latitude gap. The longitude difference is also not less than the longitude
 * gap. The cosine of the latitude of the point is not less than the smaller cosine of the two ends.
 */
function boxBound(viewer: Viewer, a: Position, b: Position): number {
  const latGap = gapBound(gapOf(viewer, a, b));
  // The longitudes of the edge from the viewer are from `p` to `q`. The gap is the distance to the nearest multiple of 360.
  const p = reduceLon(a[0] - viewer.lon);
  const q = p + (b[0] - a[0]);
  const lonGap = p <= 0 ? Math.max(0, -q) : q >= 360 ? 0 : Math.min(p, 360 - q);
  if (lonGap === 0) return latGap;
  const s = Math.sin((lonGap * RADIANS) / 2);
  return latGap + viewer.cosLat * Math.min(Math.cos(a[1] * RADIANS), Math.cos(b[1] * RADIANS)) * s * s;
}

/**
 * This function gives the haversine value at one point of the edge from `a` to `b`. That point is the nearest point to
 * the viewer in a local plane. In that plane, a longitude difference counts with the cosine of the latitude of the
 * viewer. Thus the value is near the smallest value of the edge, and it is not less than it.
 */
function probeValue(viewer: Viewer, a: Position, b: Position): number {
  const latA = a[1];
  const dLat = b[1] - latA;
  const dLon = b[0] - a[0];
  const lat0 = latA - viewer.lat;
  const lon0 = reduceLon(a[0] - viewer.lon);
  const scale = viewer.cosLat * viewer.cosLat;
  const length = dLat * dLat + scale * dLon * dLon;
  const u = length > 0 ? Math.min(1, Math.max(0, -(lat0 * dLat + scale * lon0 * dLon) / length)) : 0;
  return haversine(viewer, latA + u * dLat, lat0 + u * dLat, lon0 + u * dLon);
}

/**
 * This function gives the smallest haversine value from the viewer to the edge from `a` to `b`, or `best` when that is
 * smaller. A point of the edge is `(latA + u dLat, lonA + u dLon)`, with `u` from 0 to 1. The function measures each
 * edge from its first position by longitude and latitude. Thus the edge from `b` to `a` gives the same value.
 *
 * The result is not more than `edgeBound` of the edge, for each `best`. With a `slack` more than 0, the search stops
 * when its bracket is short. Then the angle of the result is not more than the smallest angle plus the slack.
 */
function edgeMinimum(viewer: Viewer, from: Position, to: Position, best: number, slack = 0): number {
  const swap = comesBefore(to, from);
  const a = swap ? to : from;
  const b = swap ? from : to;
  if (boxBound(viewer, a, b) >= best) {
    return best;
  }
  const latA = a[1];
  const dLat = b[1] - latA;
  const dLon = b[0] - a[0];
  const lat0 = latA - viewer.lat;
  const lon0 = reduceLon(a[0] - viewer.lon);
  const valueAt = (u: number): number => haversine(viewer, latA + u * dLat, lat0 + u * dLat, lon0 + u * dLon);
  // The sign of the derivative of the haversine value by u. The form has no cancellation near the viewer.
  const slopeAt = (u: number): number => {
    const phi = (latA + u * dLat) * RADIANS;
    const dPhi = (lat0 + u * dLat) * RADIANS;
    const dLambda = (lon0 + u * dLon) * RADIANS;
    const s = Math.sin(dLambda / 2);
    const cosLat = viewer.cosLat;
    return dLat * (Math.sin(dPhi) - 2 * cosLat * Math.sin(phi) * s * s) + dLon * cosLat * Math.cos(phi) * Math.sin(dLambda);
  };
  // A change of u moves the point of the edge by this angle or less for each unit of u. A bracket shorter than the
  // slack over this angle has a point whose angle is not more than the smallest angle plus the slack.
  const cosMax = latA <= 0 === b[1] <= 0 ? Math.cos(Math.min(Math.abs(latA), Math.abs(b[1])) * RADIANS) : 1;
  const width = slack > 0 ? slack / ((Math.abs(dLat) + cosMax * Math.abs(dLon)) * RADIANS) : 0;
  // The probe makes the result not more than the bound. A small result also skips more pieces.
  let result = Math.min(best, probeValue(viewer, a, b));
  const pieces = Math.max(1, Math.ceil(Math.max(Math.abs(dLat), Math.abs(dLon)) / PIECE_DEGREES));
  let u0 = 0;
  let slope0 = slopeAt(0);
  for (let index = 1; index <= pieces; index += 1) {
    const u1 = index / pieces;
    const slope1 = slopeAt(u1);
    result = Math.min(result, valueAt(u1));
    if (slope0 < 0 && slope1 > 0) {
      const lat1 = latA + u0 * dLat;
      const lat2 = latA + u1 * dLat;
      const pieceGap = Math.max(0, Math.min(lat1, lat2) - viewer.lat, viewer.lat - Math.max(lat1, lat2));
      if (gapBound(pieceGap) < result) {
        // Each split keeps the slope less than 0 at `low` and not less than 0 at `high`, and the bisection ends at two
        // adjacent doubles. When the sign of the slope changes one time, each order of splits gives the same two doubles.
        let low = u0;
        let high = u1;
        let slopeLow = slope0;
        let slopeHigh = slope1;
        // The split points near the root of the slope make the bracket small with few steps.
        for (let round = 0; round < SPLIT_ROUNDS && high - low > width; round += 1) {
          const root = low + (high - low) * (slopeLow / (slopeLow - slopeHigh));
          if (!(root > low && root < high)) break;
          const slope = slopeAt(root);
          if (slope < 0) {
            low = root;
            slopeLow = slope;
          } else {
            high = root;
            slopeHigh = slope;
          }
          // A second split past the root, on the other side, closes the bracket from that side.
          const next = low + (high - low) * (slopeLow / (slopeLow - slopeHigh));
          const reach = 2 * Math.abs(next - root);
          const other = slope < 0 ? next + reach : next - reach;
          if (!(other > low && other < high)) continue;
          const otherSlope = slopeAt(other);
          if (otherSlope < 0) {
            low = other;
            slopeLow = otherSlope;
          } else {
            high = other;
            slopeHigh = otherSlope;
          }
        }
        while (high - low > width) {
          const middle = low + (high - low) / 2;
          if (middle <= low || middle >= high) break;
          if (slopeAt(middle) < 0) low = middle;
          else high = middle;
        }
        result = Math.min(result, valueAt(low), valueAt(high));
      }
    }
    u0 = u1;
    slope0 = slope1;
  }
  return result;
}

/**
 * This function gives a haversine value that is not less than the result of `edgeMinimum` for the edge, for each
 * `best`. It measures one point of the edge, so it is fast.
 *
 * The result of `edgeMinimum` is not more than its probe value, or it is `best` when the box bound is not less than
 * `best`. Thus the larger of the probe value and the box bound is not less than the result, also in floating point.
 * In exact arithmetic, the box bound is not more than the probe value, so the bound is the probe value.
 */
function edgeBound(viewer: Viewer, from: Position, to: Position): number {
  const swap = comesBefore(to, from);
  const a = swap ? to : from;
  const b = swap ? from : to;
  return Math.max(boxBound(viewer, a, b), probeValue(viewer, a, b));
}

/** The margin of `gapFloor` for the rounding of a difference of two degrees, in degrees. The rounding is less than 1e-12. */
const FLOOR_DEGREES = 1e-11;

/** The margin of `gapFloor` for the rounding of the cosine of a latitude. */
const FLOOR_COSINE = 1e-15;

/** This function gives a cosine that is less than the cosine of each latitude from `minY` to `maxY`, or 0. */
const cosFloor = (minY: number, maxY: number): number => Math.max(0, Math.min(Math.cos(minY * RADIANS), Math.cos(maxY * RADIANS)) - FLOOR_COSINE);

/**
 * This function gives a haversine value that is less than the value of each pair of points with these differences, or 0.
 * The latitudes differ by `latGap` degrees or more. The longitudes differ by a value from `p` to `q`, with `p` from -180
 * to 180. The function `cosines` gives a product of the two cosines that is not too large.
 *
 * The margins are more than the rounding. Thus the result is also less than each value of `edgeValue` and of
 * `haversineOf` for such a pair, in floating point.
 */
function gapFloor(latGap: number, p: number, q: number, cosines: () => number): number {
  // The gap of the longitudes is the distance from the range to the nearest multiple of 360.
  const lonGap = (p <= 0 ? Math.max(0, -q) : q >= 360 ? 0 : Math.min(p, 360 - q)) - FLOOR_DEGREES;
  const value = gapBound(Math.max(0, latGap - FLOOR_DEGREES));
  return (lonGap > 0 ? value + cosines() * gapBound(lonGap) : value) * (1 - 2 ** -40);
}

/** This function gives the bound `gapFloor` of the viewer and a box of longitudes and latitudes, in degrees. */
function boxFloor(viewer: Viewer, minX: number, minY: number, maxX: number, maxY: number): number {
  const p = reduceLon(minX - viewer.lon);
  return gapFloor(Math.max(minY - viewer.lat, viewer.lat - maxY), p, p + (maxX - minX), () => viewer.cosLat * cosFloor(minY, maxY));
}

/** This function gives the bound `boxFloor` of the edge from `a` to `b`. */
const edgeFloor = (viewer: Viewer, a: Position, b: Position): number =>
  boxFloor(viewer, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));

/**
 * This function gives the smallest haversine value from the viewer to the edge from `a` to `b`. The value depends only on
 * the viewer and the edge. Thus the smallest value of many edges does not depend on their order.
 */
const edgeValue = (viewer: Viewer, a: Position, b: Position): number =>
  edgeMinimum(viewer, a, b, Math.min(haversineOf(viewer, a), haversineOf(viewer, b)));

function ringsMinimum(viewer: Viewer, rings: Rings, best: number): number {
  let result = best;
  for (const ring of rings) {
    for (let index = 0; index + 1 < ring.length; index += 1) {
      const a = ring[index] as Position;
      const b = ring[index + 1] as Position;
      if (edgeFloor(viewer, a, b) < result) result = Math.min(result, edgeValue(viewer, a, b));
    }
  }
  return result;
}

/** This function gives the central angle in radians for a haversine value. */
const angleOfHaversine = (value: number): number => 2 * Math.asin(Math.min(1, Math.sqrt(value)));

/**
 * This function gives the viewer at a valid position.
 *
 * @internal
 */
export function viewerAt(position: Position): Viewer {
  const lat = position[1];
  return { lat, lon: normalizeLon(position[0]), cosLat: Math.cos(lat * RADIANS) };
}

/**
 * This function gives the central angle in radians from the viewer to the edge from `a` to `b`, with the method of
 * `distanceToGeometryKm`. The edge from `b` to `a` gives the same angle. The angle can be 0 for a viewer that is
 * very near the edge but not on it.
 *
 * @internal
 */
export function angleToEdge(viewer: Viewer, a: Position, b: Position): number {
  return angleOfHaversine(edgeValue(viewer, a, b));
}

/**
 * This function gives the smallest central angle in radians from the viewer to the edges `from[k]` to `to[k]` of the
 * list. It is the smallest `angleToEdge` of the list. With a `slack` more than 0, the angle can be more than the
 * smallest angle by the slack or less. The scan gives its best value to each next edge, so an edge that is farther than
 * that value needs no search. An empty list gives `Infinity`.
 *
 * @internal
 */
export function angleToEdges(viewer: Viewer, from: readonly Position[], to: readonly Position[], list: Int32Array, slack = 0): number {
  let best = Number.POSITIVE_INFINITY;
  for (const k of list) {
    const a = from[k] as Position;
    const b = to[k] as Position;
    best = edgeMinimum(viewer, a, b, Math.min(best, haversineOf(viewer, a), haversineOf(viewer, b)), slack);
  }
  return best === Number.POSITIVE_INFINITY ? best : angleOfHaversine(best);
}

/**
 * This function gives the smallest central angle in radians from the viewer to the edges of the list, as
 * `angleToEdges`. It also writes a bound for each edge into `bounds`, at the index of the edge in the list. The bound is
 * an angle that is not more than the angle to the edge. Thus a caller can drop the edges whose bound is too large. This
 * function searches only the edges that can be the nearest. The `slack` has the effect that it has in `angleToEdges`.
 *
 * @internal
 */
export function scanEdges(
  viewer: Viewer,
  from: readonly Position[],
  to: readonly Position[],
  list: Int32Array,
  bounds: Float64Array,
  slack = 0,
): number {
  // The first pass gives the bound of each edge, and the smallest value of one point of each edge.
  let best = Number.POSITIVE_INFINITY;
  for (let index = 0; index < list.length; index += 1) {
    const k = list[index] as number;
    const swap = comesBefore(to[k] as Position, from[k] as Position);
    const a = (swap ? to[k] : from[k]) as Position;
    const b = (swap ? from[k] : to[k]) as Position;
    bounds[index] = boxBound(viewer, a, b);
    best = Math.min(best, probeValue(viewer, a, b));
  }
  // The second pass finds the exact value only for the edges whose bound is less than the best value.
  for (let index = 0; index < list.length; index += 1) {
    if ((bounds[index] as number) >= best) continue;
    const k = list[index] as number;
    const a = from[k] as Position;
    const b = to[k] as Position;
    best = edgeMinimum(viewer, a, b, Math.min(best, haversineOf(viewer, a), haversineOf(viewer, b)), slack);
  }
  // The factor is more than the rounding of `Math.asin`, so the angle of a smaller haversine value is not larger.
  for (let index = 0; index < list.length; index += 1) bounds[index] = angleOfHaversine(bounds[index] as number) * (1 - 2 ** -40);
  return best === Number.POSITIVE_INFINITY ? best : angleOfHaversine(best);
}

/**
 * This function gives an angle in radians that is not less than `angleToEdge(viewer, a, b)`. It measures one point of
 * the edge, so it is fast. A scan skips each edge whose bound is not more than its best angle.
 *
 * @internal
 */
export function angleBoundToEdge(viewer: Viewer, a: Position, b: Position): number {
  // The factor is more than the rounding of `Math.asin`, so a larger haversine value does not give a smaller angle.
  return angleOfHaversine(edgeBound(viewer, a, b)) * (1 + 2 ** -40);
}

/** This function gives `true` when a valid point is on the shapes or in a polygon of the shapes. The test is exact. */
function onShapes(point: LatLon, shapes: Shapes): boolean {
  if (locateInParts(shapes.polygons, point, inRings) !== "outside") return true;
  if (shapes.points.some((position) => samePoint(point, position))) return true;
  return locateInParts(shapes.lines, point, onLines) !== "outside";
}

/** This function gives the bound `boxFloor` of the extent of a part. */
const partFloor = (viewer: Viewer, part: Part): number => boxFloor(viewer, part.minX, part.minY, part.maxX, part.maxY);

/**
 * This function gives the smallest haversine value from the viewer to a position or an edge of the shapes. The bound of
 * the extent skips each part that cannot give a smaller value.
 */
function shapesMinimum(viewer: Viewer, shapes: Shapes): number {
  let result = Number.POSITIVE_INFINITY;
  const parts = [...shapes.lines, ...shapes.polygons];
  // The vertices first: they give a small bound, so the bound of the extents skips more parts and edges.
  for (const position of shapes.points) result = Math.min(result, haversineOf(viewer, position));
  for (const part of parts) {
    if (partFloor(viewer, part) >= result) continue;
    for (const ring of part.rings) for (const position of ring) result = Math.min(result, haversineOf(viewer, position));
  }
  for (const part of parts) {
    if (partFloor(viewer, part) < result) result = ringsMinimum(viewer, part.rings, result);
  }
  return result;
}

/**
 * This function gives the central angle in radians for the haversine value of shapes that do not share a point. The
 * angle is more than 0, or `Infinity` when the shapes have no position.
 */
function angleApart(value: number): number {
  if (value === Number.POSITIVE_INFINITY) return value;
  // The shapes do not share a point, so the angle is more than 0. A rounding can give 0 for very near shapes.
  return Math.max(Number.MIN_VALUE, angleOfHaversine(value));
}

/** This function gives the central angle from a valid point to the shapes, in radians. */
function angleToShapes(point: LatLon, shapes: Shapes): number {
  if (onShapes(point, shapes)) return 0;
  return angleApart(shapesMinimum(viewerAt([point.lon, point.lat]), shapes));
}

/**
 * This function examines a geometry and gives its shapes. The path of an error starts with `path`.
 *
 * @internal
 */
export function shapesOf(geometry: Geometry, path: string): Shapes {
  checkGeometry(geometry, path);
  const shapes: Shapes = { points: [], lines: [], polygons: [] };
  collect(geometry, path, shapes);
  return shapes;
}

function angleToGeometry(point: LatLon, geometry: Geometry): number {
  checkPoint(point);
  return angleToShapes(point, shapesOf(geometry, ""));
}

/** The index of the shapes of one geometry. */
interface ShapeIndex {
  readonly shapes: Shapes;
  /** The name of each point of `shapes.points`, from `pointKey`. */
  readonly points: ReadonlySet<string>;
  readonly polygons: readonly BandedPart[];
  /** The two ends of each item of the tree. The first items are the points, with two equal ends. The next items are the edges. */
  readonly from: readonly Position[];
  readonly to: readonly Position[];
  readonly tree: BoxTree;
  readonly touchesNorthPole: boolean;
  readonly touchesSouthPole: boolean;
}

/** This function gives a name of a position. Two positions have the same name when they are the same point of the sphere. */
const pointKey = (position: Position): string => (Math.abs(position[1]) === 90 ? `${position[1]}` : `${position[1]},${normalizeLon(position[0])}`);

/** This function gives the index of the shapes. */
function shapeIndex(shapes: Shapes): ShapeIndex {
  const parts = [...shapes.lines, ...shapes.polygons];
  const from: Position[] = [...shapes.points];
  const to: Position[] = [...shapes.points];
  for (const part of parts) {
    for (const ring of part.rings) {
      for (let index = 0; index + 1 < ring.length; index += 1) {
        from.push(ring[index] as Position);
        to.push(ring[index + 1] as Position);
      }
    }
  }
  const boxes = new Float64Array(4 * from.length);
  from.forEach((a, item) => {
    const b = to[item] as Position;
    // A point can have each finite longitude, and an edge keeps its longitudes from -540 to 540.
    const isPoint = item < shapes.points.length;
    const x = isPoint ? normalizeLon(a[0]) : a[0];
    const end = isPoint ? x : b[0];
    boxes.set([Math.min(x, end), Math.min(a[1], b[1]), Math.max(x, end), Math.max(a[1], b[1])], 4 * item);
  });
  return {
    shapes,
    points: new Set(shapes.points.map(pointKey)),
    polygons: shapes.polygons.map(bandedPart),
    from,
    to,
    tree: boxTree(boxes),
    touchesNorthPole: parts.some((part) => part.maxY === 90),
    touchesSouthPole: parts.some((part) => part.minY === -90),
  };
}

/** The margin of a test of a box after a move by a multiple of 360, in degrees. The rounding of the move is less than 1e-12. */
const MOVE_DEGREES = 1e-9;

/**
 * This function gives `true` when the point is on the shapes of the index or in a polygon of them. The test is exact,
 * and it gives the result of `onShapes`.
 */
function onIndex(position: Position, index: ShapeIndex): boolean {
  if (index.points.has(pointKey(position))) return true;
  const lat = position[1];
  // All the longitudes of a pole are one point.
  if (lat === 90) return index.touchesNorthPole;
  if (lat === -90) return index.touchesSouthPole;
  const lon = normalizeLon(position[0]);
  if (locateInParts(index.polygons, { lat, lon }, inBands) !== "outside") return true;
  const root = rootBox(index.tree);
  if (index.shapes.lines.length === 0 || root === undefined) return false;
  return shiftsInto(lon, root[0], root[2]).some((shift) =>
    someItem(
      index.tree,
      (minX, minY, maxX, maxY) => minY <= lat && lat <= maxY && Math.max(minX - (lon + shift), lon + shift - maxX) <= MOVE_DEGREES,
      (item) => item >= index.shapes.points.length && onLine([index.from[item] as Position, index.to[item] as Position], lon, lat, 0 - shift),
    ),
  );
}

/**
 * This function gives `true` when an edge of `a` meets an edge of `b`. It also gives `true` when a line or a polygon of
 * each of the two shapes touches one pole. The shapes `b` move by each multiple of 360 that makes the extents meet. The test is exact.
 */
function indexEdgesMeet(a: ShapeIndex, b: ShapeIndex): boolean {
  // All the longitudes of a pole are one point.
  if ((a.touchesNorthPole && b.touchesNorthPole) || (a.touchesSouthPole && b.touchesSouthPole)) return true;
  const rootA = rootBox(a.tree);
  const rootB = rootBox(b.tree);
  if (rootA === undefined || rootB === undefined) return false;
  return overlappingShifts(rootA[0], rootA[2], rootB[0], rootB[2]).some((shift) => {
    for (let edge = a.shapes.points.length; edge < a.from.length; edge += 1) {
      const own = partOf([[a.from[edge] as Position, a.to[edge] as Position]]);
      const west = own.minX - shift - MOVE_DEGREES;
      const east = own.maxX - shift + MOVE_DEGREES;
      const meets = someItem(
        b.tree,
        (minX, minY, maxX, maxY) => Math.max(minX, west) <= Math.min(maxX, east) && Math.max(minY, own.minY) <= Math.min(maxY, own.maxY),
        (item) => item >= b.shapes.points.length && edgesMeet(own, partOf([[b.from[item] as Position, b.to[item] as Position]]), shift),
      );
      if (meets) return true;
    }
    return false;
  });
}

/**
 * This function gives `true` when a position of `from` is on `to` or in a polygon of `to`. The positions are the
 * points, and the first position of each part. The first position of a polygon is on its exterior, so it is a point of
 * the polygon.
 */
function firstPositionsOn(from: Shapes, to: ShapeIndex): boolean {
  return (
    from.points.some((position) => onIndex(position, to)) ||
    [...from.lines, ...from.polygons].some((part) => onIndex((part.rings[0] as Ring)[0] as Position, to))
  );
}

/**
 * This function gives `true` when the shapes share a point. The test is exact.
 *
 * When no edge of `a` meets an edge of `b`, each line and each ring is fully inside or fully outside the other shapes.
 * Then one position of each line and of each exterior decides.
 */
function sharePoint(a: ShapeIndex, b: ShapeIndex): boolean {
  return indexEdgesMeet(a, b) || firstPositionsOn(a.shapes, b) || firstPositionsOn(b.shapes, a);
}

/**
 * This function gives a haversine value for two boxes, or 0. It is less than the value of each pair of a point of one
 * box and a point of the other box. It has the margins of `gapFloor` for the rounding. A longitude difference of two points is in the range
 * from `p` to `q`, moved by a multiple of 360.
 */
function boxPairFloor(a: Boxes, i: number, b: Boxes, j: number): number {
  const [aMinX, aMinY, aMaxX, aMaxY] = [a[4 * i] as number, a[4 * i + 1] as number, a[4 * i + 2] as number, a[4 * i + 3] as number];
  const [bMinX, bMinY, bMaxX, bMaxY] = [b[4 * j] as number, b[4 * j + 1] as number, b[4 * j + 2] as number, b[4 * j + 3] as number];
  const p = reduceLon(bMinX - aMaxX);
  return gapFloor(Math.max(bMinY - aMaxY, aMinY - bMaxY), p, p + (aMaxX - aMinX) + (bMaxX - bMinX), () => cosFloor(aMinY, aMaxY) * cosFloor(bMinY, bMaxY));
}

/** This function gives the smallest haversine value of a position of one index and the other index, in the two directions. */
function nearest(a: ShapeIndex, b: ShapeIndex): number {
  const valueFrom = (from: ShapeIndex, item: number, to: ShapeIndex, other: number): number => {
    const measure = (position: Position): number => {
      const viewer = viewerAt(position);
      const start = to.from[other] as Position;
      return other < to.shapes.points.length ? haversineOf(viewer, start) : edgeValue(viewer, start, to.to[other] as Position);
    };
    const value = measure(from.from[item] as Position);
    return item < from.shapes.points.length ? value : Math.min(value, measure(from.to[item] as Position));
  };
  return smallestPair(a.tree, b.tree, boxPairFloor, (itemA, itemB) => Math.min(valueFrom(a, itemA, b, itemB), valueFrom(b, itemB, a, itemA)));
}

/** This function gives the point of shapes that are one point only, or `undefined`. */
function onlyPoint(shapes: Shapes): LatLon | undefined {
  const position = shapes.points[0];
  if (position === undefined || shapes.points.length + shapes.lines.length + shapes.polygons.length > 1) return undefined;
  return { lat: position[1], lon: position[0] };
}

function angleBetweenGeometries(a: Geometry, b: Geometry): number {
  const shapesA = shapesOf(a, "a");
  const shapesB = shapesOf(b, "b");
  // One point examines each edge one time, so it needs no index. The value of a pair is the same in the two directions.
  const pointA = onlyPoint(shapesA);
  if (pointA !== undefined) return angleToShapes(pointA, shapesB);
  const pointB = onlyPoint(shapesB);
  if (pointB !== undefined) return angleToShapes(pointB, shapesA);
  const indexA = shapeIndex(shapesA);
  const indexB = shapeIndex(shapesB);
  if (sharePoint(indexA, indexB)) return 0;
  return angleApart(nearest(indexA, indexB));
}

/**
 * This function multiplies the angle by the radius. An angle that is more than 0 gives a distance that is more than 0.
 *
 * @internal
 */
export function scale(angle: number, radius: number): number {
  return angle === 0 ? 0 : Math.max(Number.MIN_VALUE, angle * radius);
}

/**
 * This function gives the great-circle distance in kilometres from a point to the nearest point of a GeoJSON geometry.
 * The rules are in the description of this module. The model is a sphere.
 *
 * - The distance to a polygon is 0 when the polygon contains the point.
 * - The distance is 0 only when the point is on the geometry.
 * - The distance to a geometry with no position is `Infinity`.
 *
 * @param point - The point.
 * @param geometry - The GeoJSON geometry.
 * @param radiusKm - The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`.
 * @throws GeoError - The codes of `locatePoint` and of `parseGeometry`, and `radius`.
 */
export function distanceToGeometryKm(point: LatLon, geometry: Geometry, radiusKm: number = EARTH_MEAN_RADIUS_KM): number {
  checkRadius(radiusKm);
  return scale(angleToGeometry(point, geometry), radiusKm);
}

/**
 * This function gives the great-circle distance in metres from a point to the nearest point of a GeoJSON geometry. It
 * uses the rules of `distanceToGeometryKm`.
 *
 * @param point - The point.
 * @param geometry - The GeoJSON geometry.
 * @param radiusMeters - The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`.
 * @throws GeoError - As `distanceToGeometryKm`.
 */
export function distanceToGeometryMeters(
  point: LatLon,
  geometry: Geometry,
  radiusMeters: number = EARTH_MEAN_RADIUS_METERS,
): number {
  checkRadius(radiusMeters);
  return scale(angleToGeometry(point, geometry), radiusMeters);
}

/**
 * This function gives the great-circle distance in kilometres between the nearest points of two GeoJSON geometries.
 * The rules are in the description of this module. The model is a sphere.
 *
 * - The distance is 0 when the geometries share a point. A polygon in a hole of the other polygon does not share a
 *   point with it, unless they touch.
 * - The distance is 0 only when the geometries share a point.
 * - The result does not change when `a` and `b` change places.
 * - The distance to a geometry with no position is `Infinity`.
 *
 * The function measures from the positions only. A study of 1,600 pairs of edges supports this method, but it has no
 * proof at this time. A property test with a dense sample holds it in each CI run.
 *
 * The time grows as n log n for two areas with n positions each, because an index of the edges finds the nearest pairs.
 *
 * @param a - The first geometry.
 * @param b - The second geometry.
 * @param radiusKm - The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`.
 * @throws GeoError - As `distanceToGeometryKm`. The path of an error starts with `a` or `b`, for the geometry of the
 *   error.
 */
export function distanceBetweenGeometriesKm(a: Geometry, b: Geometry, radiusKm: number = EARTH_MEAN_RADIUS_KM): number {
  checkRadius(radiusKm);
  return scale(angleBetweenGeometries(a, b), radiusKm);
}

/**
 * This function gives the great-circle distance in metres between the nearest points of two GeoJSON geometries. It
 * uses the rules of `distanceBetweenGeometriesKm`.
 *
 * @param a - The first geometry.
 * @param b - The second geometry.
 * @param radiusMeters - The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`.
 * @throws GeoError - As `distanceBetweenGeometriesKm`.
 */
export function distanceBetweenGeometriesMeters(
  a: Geometry,
  b: Geometry,
  radiusMeters: number = EARTH_MEAN_RADIUS_METERS,
): number {
  checkRadius(radiusMeters);
  return scale(angleBetweenGeometries(a, b), radiusMeters);
}
