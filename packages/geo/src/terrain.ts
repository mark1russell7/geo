/**
 * This module gives the shape of a terrain and the direct sun on it.
 *
 * - `planeFit` gives the plane of least squares through points with a height, on a local plane in metres.
 * - `slopeAspect` gives the slope of a plane and its aspect: the azimuth of the direction down the slope.
 * - `beamRatio` gives the direct sun on a tilted plane divided by the direct sun on a horizontal plane, for the steps of `sunPath`.
 * - `horizonAngle` gives the horizon of one ray over a profile of heights. `horizonAt` reads a horizon at an azimuth.
 * - `horizonShade` gives the share of the direct sun of the steps that a horizon blocks.
 *
 * The functions use a flat Earth. The curve of the Earth lowers a point at 5 km by approximately 2 m. Thus use them for
 * areas and rays of some kilometres or less. To put points of the Earth on a local plane, use `azimuthalEquidistant` of
 * the entry `./projection`.
 *
 * The direct sun has no loss in the air, no diffuse light and no reflection. Thus it is the model of a clear sky.
 *
 * @packageDocumentation
 */

import { GeoError } from "./errors.ts";
import type { SunStep } from "./sun.ts";

const RAD = Math.PI / 180;

/** One point with its height, on a local plane in metres: `x` to the east, `y` to the north and `z` up. */
export interface HeightPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The gradient of a plane: the rise to the east and to the north, in metres for each metre. */
export interface PlaneGradient {
  /** The rise to the east, in metres for each metre. */
  readonly east: number;
  /** The rise to the north, in metres for each metre. */
  readonly north: number;
}

/** The plane of a fit, with the root mean square of the residuals of the heights. */
export interface PlaneFit extends PlaneGradient {
  /** The root mean square of the residuals of the heights, in metres. */
  readonly rmsMeters: number;
}

/** The slope and the aspect of a plane. */
export interface SlopeAspect {
  /** The slope, as the rise for each 100 m of horizontal distance. */
  readonly slopePercent: number;
  /** The slope, in degrees from 0 to less than 90. */
  readonly slopeDegrees: number;
  /** The azimuth down the slope, in degrees from 0 to less than 360 from the north. It is `null` for a flat plane. */
  readonly aspectDegrees: number | null;
}

/** The options of `slopeAspect`. */
export interface SlopeAspectOptions {
  /** A slope of less than this percent is flat and has no aspect. The default is 0: only a slope of 0 is flat. */
  readonly flatPercent?: number | undefined;
}

/** A point of the compass of `COMPASS_POINTS`. */
export type CompassPoint = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

/** The 8 points of the compass, from the north in the clockwise direction. */
export const COMPASS_POINTS: readonly CompassPoint[] = Object.freeze(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]);

/** One point of a ray from an eye: its distance from the eye, and its height. A height of `null` is no value. */
export interface RaySample {
  /** The horizontal distance from the eye, in metres. It is more than 0. */
  readonly distanceMeters: number;
  /** The height of the point, in metres above the datum of the eye. */
  readonly heightMeters: number | null;
}

/** The options of `horizonShade`. */
export interface HorizonShadeOptions {
  /**
   * A second horizon, for example the horizon of the ground only. A step at or below it does not count, so the share
   * has only the shade of the first horizon above it. The default is no second horizon.
   */
  readonly base?: readonly number[] | undefined;
}

/** This function refuses a number that is not finite. */
function checkFinite(value: number, name: string, path: string = ""): void {
  if (!Number.isFinite(value)) throw new GeoError("not-finite", `The ${name} ${value} is not a finite number`, path);
}

/** This function refuses a gradient with a value that is not finite. */
function checkGradient(plane: PlaneGradient): void {
  checkFinite(plane.east, "rise to the east");
  checkFinite(plane.north, "rise to the north");
}

/**
 * This function gives the plane of least squares `z = a + east * x + north * y` through points, or `null`.
 *
 * The result is `null` for fewer than 3 points, or for points on one line. The fit centers the points first. Thus the
 * result does not change with the origin of the plane.
 *
 * @param points - The points, with `x` to the east and `y` to the north, in metres
 * @throws GeoError - The code is `not-finite` for a value of a point that is not finite.
 */
export function planeFit(points: readonly HeightPoint[]): PlaneFit | null {
  points.forEach((p, k) => {
    checkFinite(p.x, "x", `[${k}]`);
    checkFinite(p.y, "y", `[${k}]`);
    checkFinite(p.z, "z", `[${k}]`);
  });
  const n = points.length;
  if (n < 3) return null;
  const mx = points.reduce((sum, p) => sum + p.x, 0) / n;
  const my = points.reduce((sum, p) => sum + p.y, 0) / n;
  const mz = points.reduce((sum, p) => sum + p.z, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  let sxz = 0;
  let syz = 0;
  for (const p of points) {
    const x = p.x - mx;
    const y = p.y - my;
    const z = p.z - mz;
    sxx += x * x;
    sxy += x * y;
    syy += y * y;
    sxz += x * z;
    syz += y * z;
  }
  const det = sxx * syy - sxy * sxy;
  // Points on one line, or near one line, give a determinant of 0 to the rounding.
  if (!(Math.abs(det) > 1e-9 * Math.max(1, sxx * syy))) return null;
  const east = (sxz * syy - syz * sxy) / det;
  const north = (syz * sxx - sxz * sxy) / det;
  let squares = 0;
  for (const p of points) squares += (p.z - mz - east * (p.x - mx) - north * (p.y - my)) ** 2;
  return { east, north, rmsMeters: Math.sqrt(squares / n) };
}

/**
 * This function gives the slope and the aspect of a plane. The aspect is the azimuth of the direction down the slope.
 * For example, a plane that rises to the north has the aspect 180: it faces south.
 *
 * @param plane - The gradient of the plane
 * @param options - The slope of a flat plane
 * @throws GeoError - The code is `not-finite` for a gradient that is not finite. The code is `tolerance` for a
 *   `flatPercent` that is not a finite number from 0.
 */
export function slopeAspect(plane: PlaneGradient, options: SlopeAspectOptions = {}): SlopeAspect {
  checkGradient(plane);
  const flatPercent = options.flatPercent ?? 0;
  if (!(Number.isFinite(flatPercent) && flatPercent >= 0))
    throw new GeoError("tolerance", `The flat percent ${flatPercent} is not a finite number from 0`);
  const gradient = Math.hypot(plane.east, plane.north);
  const slopePercent = gradient * 100;
  const slopeDegrees = Math.atan(gradient) / RAD;
  if (gradient === 0 || slopePercent < flatPercent) return { slopePercent, slopeDegrees, aspectDegrees: null };
  const aspect = (Math.atan2(-plane.east, -plane.north) / RAD + 360) % 360;
  return { slopePercent, slopeDegrees, aspectDegrees: aspect + 0 };
}

/**
 * This function gives the nearest point of the compass to an azimuth. A value at the middle between two points goes
 * to the next point in the clockwise direction.
 *
 * @param azimuthDeg - The azimuth, in degrees from the north in the clockwise direction. Each finite value is correct.
 * @throws GeoError - The code is `not-finite` for an azimuth that is not finite.
 */
export function compassPoint(azimuthDeg: number): CompassPoint {
  checkFinite(azimuthDeg, "azimuth");
  const turned = ((azimuthDeg % 360) + 360) % 360;
  return COMPASS_POINTS[Math.round(turned / 45) % 8] as CompassPoint;
}

/**
 * This function gives the beam ratio of a plane for the steps of a day. The ratio is the direct sun on the plane
 * divided by the direct sun on a horizontal plane.
 *
 * The numerator is the sum of the cosine of the angle between the sun and the normal of the plane. A sun behind the
 * plane gives 0. The denominator is the sum of the sine of the altitude. A horizontal plane gives 1. The ratio has no
 * shade, no diffuse light and no loss in the air. It is `null` when no step has the sun above the horizon.
 *
 * @param plane - The gradient of the plane
 * @param steps - The places of the sun, for example from `sunPath`
 * @throws GeoError - The code is `not-finite` for a gradient or a step that is not finite.
 */
export function beamRatio(plane: PlaneGradient, steps: readonly SunStep[]): number | null {
  checkGradient(plane);
  const norm = Math.hypot(plane.east, plane.north, 1);
  const normal = { east: -plane.east / norm, north: -plane.north / norm, up: 1 / norm };
  let onPlane = 0;
  let onFlat = 0;
  steps.forEach((s, k) => {
    checkFinite(s.altitudeDeg, "altitude", `[${k}]`);
    checkFinite(s.azimuthDeg, "azimuth", `[${k}]`);
    const up = Math.sin(s.altitudeDeg * RAD);
    if (up <= 0) return;
    const across = Math.cos(s.altitudeDeg * RAD);
    const east = across * Math.sin(s.azimuthDeg * RAD);
    const north = across * Math.cos(s.azimuthDeg * RAD);
    onPlane += Math.max(0, east * normal.east + north * normal.north + up * normal.up);
    onFlat += up;
  });
  return onFlat > 0 ? onPlane / onFlat : null;
}

/**
 * This function gives the horizon of one ray: the highest angle from the eye to a point of the ray, in degrees.
 *
 * An angle less than 0 is below the level of the eye. A point with no height does not count. The result is `null`
 * when no point has a height. The function uses a flat Earth.
 *
 * @param eyeHeightMeters - The height of the eye, in metres above the datum of the points
 * @param samples - The points of the ray
 * @throws GeoError - The code is `not-finite` for a height or a distance that is not finite. The code is `horizon` for
 *   a distance that is not more than 0.
 */
export function horizonAngle(eyeHeightMeters: number, samples: readonly RaySample[]): number | null {
  checkFinite(eyeHeightMeters, "height of the eye");
  let highest: number | null = null;
  samples.forEach((s, k) => {
    checkFinite(s.distanceMeters, "distance", `[${k}]`);
    if (s.distanceMeters <= 0) throw new GeoError("horizon", `The distance ${s.distanceMeters} is not more than 0`, `[${k}]`);
    if (s.heightMeters === null) return;
    checkFinite(s.heightMeters, "height", `[${k}]`);
    const angle = Math.atan2(s.heightMeters - eyeHeightMeters, s.distanceMeters) / RAD;
    if (highest === null || angle > highest) highest = angle;
  });
  return highest;
}

/** This function refuses a horizon with no angle or with an angle that is not finite. */
function checkHorizon(angles: readonly number[], name: string): void {
  if (angles.length === 0) throw new GeoError("horizon", `The ${name} has no angle`);
  angles.forEach((a, k) => checkFinite(a, `angle of the ${name}`, `[${k}]`));
}

/** This function gives the angle of a horizon at an azimuth, after the checks. */
function readHorizon(angles: readonly number[], azimuthDeg: number): number {
  const step = 360 / angles.length;
  const position = (((azimuthDeg % 360) + 360) % 360) / step;
  const r = Math.floor(position) % angles.length;
  const t = position - Math.floor(position);
  return (angles[r] as number) * (1 - t) + (angles[(r + 1) % angles.length] as number) * t;
}

/**
 * This function gives the angle of a horizon at an azimuth, with a linear step between the two nearest rays.
 *
 * The horizon has one angle for each ray. The rays are at equal steps round the full circle, from the north in the
 * clockwise direction. Thus 18 angles are rays at each 20 degrees.
 *
 * @param angles - The angle of each ray, in degrees
 * @param azimuthDeg - The azimuth, in degrees from the north. Each finite value is correct.
 * @throws GeoError - The code is `horizon` for a horizon with no angle. The code is `not-finite` for an angle or an
 *   azimuth that is not finite.
 */
export function horizonAt(angles: readonly number[], azimuthDeg: number): number {
  checkHorizon(angles, "horizon");
  checkFinite(azimuthDeg, "azimuth");
  return readHorizon(angles, azimuthDeg);
}

/**
 * This function gives the share of the direct sun of the steps that a horizon blocks, from 0 to 1.
 *
 * The weight of a step is the sine of the altitude: the direct sun on a horizontal plane. A step at or below the
 * horizon is blocked. A step at or below the option `base` does not count. The result is `null` when no step counts.
 *
 * @param steps - The places of the sun, for example from `sunPath`
 * @param horizon - The angle of each ray, as `horizonAt` reads them
 * @param options - A second horizon below which a step does not count
 * @throws GeoError - The code is `horizon` for a horizon with no angle. The code is `not-finite` for an angle or a step
 *   that is not finite.
 */
export function horizonShade(steps: readonly SunStep[], horizon: readonly number[], options: HorizonShadeOptions = {}): number | null {
  checkHorizon(horizon, "horizon");
  const base = options.base;
  if (base !== undefined) checkHorizon(base, "base");
  let open = 0;
  let blocked = 0;
  steps.forEach((s, k) => {
    checkFinite(s.altitudeDeg, "altitude", `[${k}]`);
    checkFinite(s.azimuthDeg, "azimuth", `[${k}]`);
    if (s.altitudeDeg <= 0) return;
    if (base !== undefined && s.altitudeDeg <= readHorizon(base, s.azimuthDeg)) return;
    const weight = Math.sin(s.altitudeDeg * RAD);
    open += weight;
    if (s.altitudeDeg <= readHorizon(horizon, s.azimuthDeg)) blocked += weight;
  });
  return open > 0 ? blocked / open : null;
}
