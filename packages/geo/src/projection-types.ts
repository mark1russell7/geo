/**
 * The types of the plane of a projection. The modules `projection.ts`, `conformal.ts` and `state-plane.ts` import them from
 * this module. This module imports no module of a projection, so these three modules have no import cycle.
 */

import type { LatLon } from "./point.ts";

/** A point on the plane of a projection, in metres. The x axis points east, and the y axis points north. */
export interface PlanePoint {
  /** The distance to the east, in metres. */
  readonly x: number;
  /** The distance to the north, in metres. */
  readonly y: number;
}

/**
 * The scale factors of a projection at a point. A scale factor is a length on the plane divided by the same length on
 * the ellipsoid, for a very short line from the point. The value 1 is a true scale.
 */
export interface ProjectionScale {
  /** The largest scale factor at the point, for all the directions of a line. */
  readonly max: number;
  /** The smallest scale factor at the point. For a conformal projection, `min` is equal to `max`. */
  readonly min: number;
}

/** A map projection: three functions on the points of the Earth and of the plane. */
export interface Projection {
  /** The name of the projection, for the legend of a map. */
  readonly name: string;
  /**
   * This function gives the point on the plane for a point on the Earth.
   *
   * @throws GeoError - The code is `not-finite` or `latitude-range`.
   */
  readonly toPlane: (point: LatLon) => PlanePoint;
  /**
   * This function gives the point on the Earth for a point on the plane. The longitude of the result is normalized.
   *
   * @throws GeoError - The code is `not-finite`.
   */
  readonly fromPlane: (point: PlanePoint) => LatLon;
  /**
   * This function gives the scale factors of the projection at a point on the Earth.
   *
   * @throws GeoError - The code is `not-finite` or `latitude-range`.
   */
  readonly scale: (point: LatLon) => ProjectionScale;
}
