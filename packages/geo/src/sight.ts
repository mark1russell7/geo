/**
 * This module gives the line of sight between two points over a grid of heights, and the viewshed of eye points over
 * target points.
 *
 * The rules:
 *
 * - The grid is a `ValueGrid`: a regular grid in longitude and latitude. Each value is a height in metres above one
 *   datum. `NaN`, `null` and the value `noData` are no value.
 * - Between the points of the grid, the height changes bilinearly in each cell. A sample with no value at a corner of
 *   its cell has no height. A corner with the weight 0 has no effect.
 * - The path goes straight in longitude and latitude from the eye to the target. The function samples it two times in
 *   each cell. The distance of a sample is its fraction of the great-circle distance.
 * - The eye is at the height of the ground plus `eyeHeightMeters`. The target is at the height of the ground plus
 *   `targetHeightMeters`.
 * - The option `cover` is a second grid on the same axes: the height of a cover above the ground, for example trees or
 *   buildings. The cover adds to the ground at each sample between the eye and the target. It does not lift the eye or
 *   the target. A sample with no cover value has no height.
 * - The curve of the Earth lifts each sample by `(1 - refraction) * d * (D - d) / (2 * R)`. `d` is its distance from
 *   the eye, `D` is the distance of the target and `R` is the radius.
 * - A sample above the line from the eye to the target hides the target. A sample on the line does not hide it.
 * - A sample that hides the target gives `hidden`. Else, a sample with no height gives `unknown`. Else, the result is
 *   `visible`. An eye or a target off the grid, or with no height, gives `unknown`.
 *
 * @packageDocumentation
 */

import { GeoError } from "./errors.ts";
import { checkAxis, type ValueGrid } from "./grid.ts";
import { checkPoint, type LatLon } from "./point.ts";
import { centralAngleRadians, checkRadius, EARTH_MEAN_RADIUS_METERS } from "./sphere.ts";

/**
 * The default coefficient of refraction, 0.13. Many survey texts use this value for the standard atmosphere. The air
 * bends a line of sight down, so the curve of the Earth has less effect.
 */
export const DEFAULT_REFRACTION = 0.13;

/** The largest part of a cell by which the index of a point can go out of the grid by rounding. */
const EDGE_GAP = 1e-9;

/** The result of a line of sight: the target is `visible`, `hidden`, or `unknown` because a height is missing. */
export type Sight = "visible" | "hidden" | "unknown";

/** The options of `lineOfSight` and `viewshed`. */
export interface SightOptions {
  /** The height of the eye above the ground, in metres. The default is 0. */
  readonly eyeHeightMeters?: number;
  /** The height of the target above the ground, in metres. The default is 0. */
  readonly targetHeightMeters?: number;
  /** When `true`, the curve of the Earth lifts the ground between the eye and the target. The default is `true`. */
  readonly curvature?: boolean;
  /** The coefficient of refraction of the air, a finite number. The default is `DEFAULT_REFRACTION`. 0 is no refraction. */
  readonly refraction?: number;
  /** A value of the grid that is no value, in addition to `NaN` and `null`. The default is no such value. */
  readonly noData?: number;
  /** The radius of the sphere in metres, more than 0. The default is `EARTH_MEAN_RADIUS_METERS`. */
  readonly radiusMeters?: number;
  /**
   * The height of a cover above the ground in metres, on the axes of the grid, for example trees or buildings. The cover
   * adds to the ground between the eye and the target. The eye and the target stay at their heights above the ground.
   * The value `noData` is no value in this grid too. The default is no cover.
   */
  readonly cover?: ValueGrid;
}

/** The result of `viewshed`. */
export interface Viewshed {
  /** The sight of each target, in the order of the targets. A target is `visible` when one or more eyes see it. */
  readonly sights: readonly Sight[];
  /** The count of the targets that one or more eyes see. */
  readonly visible: number;
  /** The count of the targets that no eye sees, with a known height at each sample. */
  readonly hidden: number;
  /** The count of the targets that no eye sees, with a missing height for one or more eyes. */
  readonly unknown: number;
  /** The visible count divided by the count of the targets. It is `null` when there is no target. */
  readonly share: number | null;
}

/** A grid and options after the checks, ready for many lines of sight. */
interface Terrain {
  /** The column and the row of a point, as fractions. */
  readonly indexOf: (point: LatLon) => readonly [number, number];
  /** The height at a column and a row, as fractions. It is `NaN` off the grid or with no value. */
  readonly heightAt: (column: number, row: number) => number;
  /** The height of the cover at a column and a row, as fractions. It is 0 with no cover, and `NaN` with no value. */
  readonly coverAt: (column: number, row: number) => number;
  readonly eyeHeight: number;
  readonly targetHeight: number;
  /** The factor of the lift of the curve of the Earth: `(1 - refraction) / (2 * R)`, or 0. */
  readonly lift: number;
  readonly radius: number;
}

/** This function refuses a number that is not finite. */
function checkFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new GeoError("not-finite", `The ${name} ${value} is not a finite number`);
}

/**
 * This function gives the bilinear sampler of the values of a grid. A point off the grid, or a corner with no value and a
 * weight more than 0, gives `NaN`.
 */
function samplerOf(values: ValueGrid["values"], columns: number, rows: number, noData: number | undefined): (column: number, row: number) => number {
  const value = (column: number, row: number): number => {
    const height = values[row * columns + column];
    if (height === null || height === undefined || height === noData) return Number.NaN;
    return height;
  };
  return (column: number, row: number): number => {
    if (!(column >= 0 && column <= columns - 1 && row >= 0 && row <= rows - 1)) return Number.NaN;
    const i = Math.min(Math.floor(column), columns - 2);
    const j = Math.min(Math.floor(row), rows - 2);
    const u = column - i;
    const v = row - j;
    // The form `a + (b - a) * u` gives `a` exactly when `a` and `b` are equal, so a flat grid stays flat. A corner with
    // the weight 0 is not read, and a corner with no value gives NaN.
    const along = (r: number): number => {
      if (u === 0) return value(i, r);
      if (u === 1) return value(i + 1, r);
      const a = value(i, r);
      return a + (value(i + 1, r) - a) * u;
    };
    if (v === 0) return along(j);
    if (v === 1) return along(j + 1);
    const south = along(j);
    return south + (along(j + 1) - south) * v;
  };
}

/** This function refuses a cover grid with axes that are not the axes of the grid, or with a wrong count of values. */
function checkCover(grid: ValueGrid, cover: ValueGrid): void {
  const same = (a: ValueGrid["x"], b: ValueGrid["x"]): boolean => a.start === b.start && a.stop === b.stop && a.num === b.num;
  if (!same(grid.x, cover.x) || !same(grid.y, cover.y)) throw new GeoError("geojson-member", "The cover grid does not have the axes of the grid");
  if (cover.values.length !== grid.values.length) {
    throw new GeoError("geojson-member", `The cover grid has ${cover.values.length} values. Its axes need ${grid.values.length}`);
  }
}

/** This function examines the grid and the options, and gives the terrain. */
function terrainOf(grid: ValueGrid, options: SightOptions): Terrain {
  checkAxis(grid.x, "x", 180);
  checkAxis(grid.y, "y", 90);
  const columns = grid.x.num;
  const rows = grid.y.num;
  if (grid.values.length !== columns * rows) {
    throw new GeoError("geojson-member", `The grid has ${grid.values.length} values. Its axes need ${columns * rows}`);
  }
  const eyeHeight = options.eyeHeightMeters ?? 0;
  checkFinite(eyeHeight, "eye height");
  const targetHeight = options.targetHeightMeters ?? 0;
  checkFinite(targetHeight, "target height");
  const refraction = options.refraction ?? DEFAULT_REFRACTION;
  checkFinite(refraction, "refraction");
  const radius = options.radiusMeters ?? EARTH_MEAN_RADIUS_METERS;
  checkRadius(radius);
  const lift = (options.curvature ?? true) ? (1 - refraction) / (2 * radius) : 0;
  const noData = options.noData;

  const heightAt = samplerOf(grid.values, columns, rows, noData);
  const cover = options.cover;
  if (cover !== undefined) checkCover(grid, cover);
  const coverAt = cover === undefined ? () => 0 : samplerOf(cover.values, columns, rows, noData);
  // A point on the edge of the grid can get an index a little out of the range by rounding. The clamp keeps it on the grid.
  const clamp = (index: number, count: number): number => (index < 0 && index > -EDGE_GAP ? 0 : index > count - 1 && index < count - 1 + EDGE_GAP ? count - 1 : index);
  const indexOf = (point: LatLon): readonly [number, number] => [
    clamp(((point.lon - grid.x.start) / (grid.x.stop - grid.x.start)) * (columns - 1), columns),
    clamp(((point.lat - grid.y.start) / (grid.y.stop - grid.y.start)) * (rows - 1), rows),
  ];
  return { indexOf, heightAt, coverAt, eyeHeight, targetHeight, lift, radius };
}

/** This function gives the line of sight over a terrain after the checks. */
function sightOver(terrain: Terrain, eye: LatLon, target: LatLon): Sight {
  const [eyeColumn, eyeRow] = terrain.indexOf(eye);
  const [targetColumn, targetRow] = terrain.indexOf(target);
  const eyeZ = terrain.heightAt(eyeColumn, eyeRow) + terrain.eyeHeight;
  const targetZ = terrain.heightAt(targetColumn, targetRow) + terrain.targetHeight;
  if (Number.isNaN(eyeZ) || Number.isNaN(targetZ)) return "unknown";
  const distance = centralAngleRadians(eye, target) * terrain.radius;
  const dColumn = targetColumn - eyeColumn;
  const dRow = targetRow - eyeRow;
  const samples = Math.ceil(2 * Math.max(Math.abs(dColumn), Math.abs(dRow)));
  let missing = false;
  for (let k = 1; k < samples; k += 1) {
    const t = k / samples;
    const column = eyeColumn + t * dColumn;
    const row = eyeRow + t * dRow;
    const ground = terrain.heightAt(column, row) + terrain.coverAt(column, row);
    if (Number.isNaN(ground)) {
      missing = true;
      continue;
    }
    const d = t * distance;
    const line = eyeZ + (targetZ - eyeZ) * t;
    if (ground + terrain.lift * d * (distance - d) > line) return "hidden";
  }
  return missing ? "unknown" : "visible";
}

/**
 * This function gives the line of sight from an eye to a target over a grid of heights. The module documentation gives
 * the rules.
 *
 * @param grid - The heights in metres, on a regular grid in longitude and latitude.
 * @param eye - The point of the eye.
 * @param target - The point of the target.
 * @param options - The heights above the ground, the curve of the Earth and the value of no data.
 * @throws GeoError - `not-finite`, `latitude-range`, `longitude-range`, `geojson-member` for an incorrect grid, and
 *   `radius`.
 */
export function lineOfSight(grid: ValueGrid, eye: LatLon, target: LatLon, options: SightOptions = {}): Sight {
  checkPoint(eye, "eye");
  checkPoint(target, "target");
  return sightOver(terrainOf(grid, options), eye, target);
}

/**
 * This function gives the sight of each target from a set of eyes over a grid of heights. A target is `visible` when
 * one or more eyes see it. With no eye, each target is `hidden`. The module documentation gives the rules.
 *
 * @param grid - The heights in metres, on a regular grid in longitude and latitude.
 * @param eyes - The points of the eyes.
 * @param targets - The points of the targets, for example the centers of the cells of an area.
 * @param options - The heights above the ground, the curve of the Earth and the value of no data.
 * @throws GeoError - `not-finite`, `latitude-range`, `longitude-range`, `geojson-member` for an incorrect grid, and
 *   `radius`.
 */
export function viewshed(grid: ValueGrid, eyes: readonly LatLon[], targets: readonly LatLon[], options: SightOptions = {}): Viewshed {
  eyes.forEach((eye, index) => checkPoint(eye, `eyes[${index}]`));
  targets.forEach((target, index) => checkPoint(target, `targets[${index}]`));
  const terrain = terrainOf(grid, options);
  const counts = { visible: 0, hidden: 0, unknown: 0 };
  const sights = targets.map((target): Sight => {
    let sight: Sight = "hidden";
    for (const eye of eyes) {
      const one = sightOver(terrain, eye, target);
      if (one === "visible") {
        sight = "visible";
        break;
      }
      if (one === "unknown") sight = "unknown";
    }
    counts[sight] += 1;
    return sight;
  });
  return { sights, ...counts, share: targets.length === 0 ? null : counts.visible / targets.length };
}
