/**
 * Distances, bearings, destinations and unit vectors on a sphere. The default radius is the mean radius of the Earth.
 *
 * @packageDocumentation
 */

import { GeoError } from "./errors.ts";
import { checkPoint, latLon, normalizeLon, type LatLon } from "./point.ts";

/** The mean radius of the Earth in kilometres: the value `R1` of the IUGG, `(2a + b) / 3` of WGS84. */
export const EARTH_MEAN_RADIUS_KM = 6371.0088;

/** The mean radius of the Earth in metres. It is equal to `EARTH_MEAN_RADIUS_KM` times 1000. */
export const EARTH_MEAN_RADIUS_METERS = 6_371_008.8;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
const toDegrees = (radians: number): number => (radians * 180) / Math.PI;

function checkFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new GeoError("not-finite", `The ${name} ${value} is not a finite number`);
}

/**
 * This function refuses a radius that is not finite or not more than 0.
 *
 * @internal
 */
export function checkRadius(value: number): void {
  checkFinite(value, "radius");
  if (value <= 0) throw new GeoError("radius", `The radius ${value} must be more than 0`);
}

/**
 * This function gives the angle between two points at the center of the sphere, in radians from 0 to pi. It uses the
 * haversine formula. The result is the same when the two points change places.
 *
 * @param a - The first point.
 * @param b - The second point.
 * @throws GeoError - The code is `not-finite` or `latitude-range`.
 */
export function centralAngleRadians(a: LatLon, b: LatLon): number {
  checkPoint(a);
  checkPoint(b);
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLon / 2) ** 2;
  // For two antipodal points, a rounding error can make h a little more than 1, and the asin of that is NaN.
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * This function gives the great-circle distance between two points in kilometres. The model is a sphere. On the
 * ellipsoid of WGS84, the true distance can be different by up to approximately 0.6 %.
 *
 * @param a - The first point.
 * @param b - The second point.
 * @param radiusKm - The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`.
 * @throws GeoError - The code is `not-finite`, `latitude-range` or `radius`.
 */
export function distanceKm(a: LatLon, b: LatLon, radiusKm: number = EARTH_MEAN_RADIUS_KM): number {
  checkRadius(radiusKm);
  return centralAngleRadians(a, b) * radiusKm;
}

/**
 * This function gives the great-circle distance between two points in metres. The model is a sphere.
 *
 * @param a - The first point.
 * @param b - The second point.
 * @param radiusMeters - The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`.
 * @throws GeoError - The code is `not-finite`, `latitude-range` or `radius`.
 */
export function distanceMeters(a: LatLon, b: LatLon, radiusMeters: number = EARTH_MEAN_RADIUS_METERS): number {
  checkRadius(radiusMeters);
  return centralAngleRadians(a, b) * radiusMeters;
}

/**
 * This function gives the initial bearing of the great circle from `from` to `to`, in degrees clockwise from north.
 * The result is from 0 to less than 360.
 *
 * - For two equal points, the result is 0. Two longitudes that are different by a multiple of 360 are equal, and all
 *   the longitudes of a pole are one point.
 * - At a pole, each direction is south or north. Then the bearing is measured from the meridian of `from.lon`, as
 *   the limit of the bearing along that meridian. `destinationKm` uses the same rule.
 *
 * @param from - The start point.
 * @param to - The end point.
 * @throws GeoError - The code is `not-finite` or `latitude-range`.
 */
export function initialBearing(from: LatLon, to: LatLon): number {
  checkPoint(from);
  checkPoint(to);
  if (from.lat === to.lat && (Math.abs(from.lat) === 90 || normalizeLon(from.lon) === normalizeLon(to.lon))) return 0;
  const phi1 = toRadians(from.lat);
  const phi2 = toRadians(to.lat);
  const dLon = toRadians(to.lon - from.lon);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  if (x === 0 && y === 0) return 0;
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

/**
 * This function gives the point at a central angle from a start point, along the great circle with a bearing. It uses
 * unit vectors, so it is correct at the poles and for each angle.
 *
 * @internal
 */
export function destinationByAngle(from: LatLon, bearingDegrees: number, angle: number): LatLon {
  checkPoint(from);
  checkFinite(bearingDegrees, "bearing");
  checkFinite(angle, "distance");
  const phi = toRadians(from.lat);
  const lambda = toRadians(from.lon);
  const theta = toRadians(bearingDegrees);
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinLambda = Math.sin(lambda);
  const cosLambda = Math.cos(lambda);
  // The start point p, and the unit vectors to the north and to the east at p.
  const px = cosPhi * cosLambda;
  const py = cosPhi * sinLambda;
  const pz = sinPhi;
  const dx = -sinPhi * cosLambda * Math.cos(theta) - sinLambda * Math.sin(theta);
  const dy = -sinPhi * sinLambda * Math.cos(theta) + cosLambda * Math.sin(theta);
  const dz = cosPhi * Math.cos(theta);
  const cosAngle = Math.cos(angle);
  const sinAngle = Math.sin(angle);
  const qx = px * cosAngle + dx * sinAngle;
  const qy = py * cosAngle + dy * sinAngle;
  const qz = pz * cosAngle + dz * sinAngle;
  const lat = toDegrees(Math.atan2(qz, Math.hypot(qx, qy)));
  const lon = toDegrees(Math.atan2(qy, qx));
  return latLon(Math.max(-90, Math.min(90, lat)), lon);
}

/**
 * This function gives the point at a distance from a start point, along the great circle with an initial bearing. The
 * longitude of the result is normalized. A negative distance goes in the opposite direction.
 *
 * @param from - The start point.
 * @param bearingDegrees - The initial bearing in degrees clockwise from north.
 * @param distance - The distance in kilometres.
 * @param radiusKm - The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`.
 * @throws GeoError - The code is `not-finite`, `latitude-range` or `radius`.
 */
export function destinationKm(
  from: LatLon,
  bearingDegrees: number,
  distance: number,
  radiusKm: number = EARTH_MEAN_RADIUS_KM,
): LatLon {
  checkRadius(radiusKm);
  return destinationByAngle(from, bearingDegrees, distance / radiusKm);
}

/**
 * This function gives the point at a distance in metres from a start point, along the great circle with an initial
 * bearing. The longitude of the result is normalized.
 *
 * @param from - The start point.
 * @param bearingDegrees - The initial bearing in degrees clockwise from north.
 * @param distance - The distance in metres.
 * @param radiusMeters - The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`.
 * @throws GeoError - The code is `not-finite`, `latitude-range` or `radius`.
 */
export function destinationMeters(
  from: LatLon,
  bearingDegrees: number,
  distance: number,
  radiusMeters: number = EARTH_MEAN_RADIUS_METERS,
): LatLon {
  checkRadius(radiusMeters);
  return destinationByAngle(from, bearingDegrees, distance / radiusMeters);
}

/**
 * A direction from the center of the Earth, as a vector. A point on the Earth has a vector with the length 1.
 *
 * The axes are the axes of ECEF (Earth-centered, Earth-fixed). `x` points to latitude 0 and longitude 0. `y` points to
 * latitude 0 and longitude 90 east. `z` points to the north pole.
 */
export interface UnitVector {
  /** The part toward the point with latitude 0 and longitude 0. */
  readonly x: number;
  /** The part toward the point with latitude 0 and longitude 90. */
  readonly y: number;
  /** The part toward the north pole. */
  readonly z: number;
}

/**
 * This function gives the unit vector of a point, from the center of a sphere to the point. A drawing in 3D
 * multiplies the vector by its radius.
 *
 * All the longitudes of a pole give one vector: `z` is 1 or -1, and `x` and `y` are 0.
 *
 * @param point - The point.
 * @throws GeoError - The code is `not-finite` or `latitude-range`.
 */
export function toUnitVector(point: LatLon): UnitVector {
  checkPoint(point);
  if (Math.abs(point.lat) === 90) return { x: 0, y: 0, z: point.lat > 0 ? 1 : -1 };
  const phi = toRadians(point.lat);
  const lambda = toRadians(point.lon);
  const cosPhi = Math.cos(phi);
  return { x: cosPhi * Math.cos(lambda), y: cosPhi * Math.sin(lambda), z: Math.sin(phi) };
}

/**
 * This function gives the point in the direction of a vector from the center of a sphere. The vector can have each
 * length other than 0. The longitude of the result is normalized.
 *
 * For a vector along the axis of the poles, the longitude of the result is 0.
 *
 * @param vector - The vector from the center of the sphere.
 * @throws GeoError - The code is `not-finite`, or `vector` for a vector with the length 0.
 */
export function fromUnitVector(vector: UnitVector): LatLon {
  checkFinite(vector.x, "vector coordinate");
  checkFinite(vector.y, "vector coordinate");
  checkFinite(vector.z, "vector coordinate");
  // The division by the largest coordinate prevents an overflow and an underflow of the length.
  const scale = Math.max(Math.abs(vector.x), Math.abs(vector.y), Math.abs(vector.z));
  if (scale === 0) throw new GeoError("vector", "A vector with the length 0 has no direction");
  const x = vector.x / scale;
  const y = vector.y / scale;
  const z = vector.z / scale;
  if (x === 0 && y === 0) return { lat: z > 0 ? 90 : -90, lon: 0 };
  const lat = toDegrees(Math.atan2(z, Math.hypot(x, y)));
  return latLon(Math.max(-90, Math.min(90, lat)), toDegrees(Math.atan2(y, x)));
}

/**
 * This function gives the point at a part of the way along the great circle from `from` to `to`. A part of 0 gives
 * the start, 0.5 gives the middle, and 1 gives the end. The longitude of the result is normalized.
 *
 * - A part of less than 0 gives a point before the start, on the same great circle. A part of more than 1 gives a
 *   point after the end.
 * - Two opposite points have many great circles between them. Then the function uses the great circle of
 *   `initialBearing`.
 *
 * @param from - The start point.
 * @param to - The end point.
 * @param part - The part of the way, as a number. Each finite value is correct.
 * @throws GeoError - The code is `not-finite` or `latitude-range`.
 */
export function intermediatePoint(from: LatLon, to: LatLon, part: number): LatLon {
  checkFinite(part, "part");
  const a = toUnitVector(from);
  const b = toUnitVector(to);
  // The angle from the cross product and the dot product is accurate for each angle, also near 0 and near pi.
  const cross = Math.hypot(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const angle = Math.atan2(cross, a.x * b.x + a.y * b.y + a.z * b.z);
  return destinationByAngle(from, initialBearing(from, to), angle * part);
}
