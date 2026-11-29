/**
 * Groups of points by a great-circle distance. Two points are in one group when a chain of points joins them, and each
 * step of the chain is `km` or less. This rule is single linkage: a group can be wider than `km`.
 *
 * A use: the places of the regions of many providers. Two regions in one group share a metro area, thus its power grid
 * and its weather.
 *
 * @packageDocumentation
 */

import { stronglyConnectedComponents } from "@mark1russell7/collections/graph";
import { GeoError } from "./errors.ts";
import { checkPoint, type LatLon } from "./point.ts";
import { checkRadius, distanceKm, EARTH_MEAN_RADIUS_KM } from "./sphere.ts";

/**
 * This function puts the points in groups by a great-circle distance on a sphere. Two points are in one group when a
 * chain of points joins them with a distance of `km` or less at each step.
 *
 * - Each group is a list of indexes into `points`, in increasing order. A point with no near point is a group of one.
 * - The groups are in the order of their first index. Thus the result does not depend on the order of the search.
 * - Two equal points are always in one group.
 *
 * The cost is in proportion to the square of the count of points. The function is for hundreds of points, not millions.
 *
 * @param points - The points.
 * @param km - The longest step of a chain in kilometres, 0 or more.
 * @param radiusKm - The radius of the sphere, more than 0. The default is `EARTH_MEAN_RADIUS_KM`.
 * @returns The groups of indexes.
 * @throws GeoError - The code is `not-finite`, `latitude-range`, `radius` or `tolerance`.
 */
export function groupsWithinKm(points: readonly LatLon[], km: number, radiusKm: number = EARTH_MEAN_RADIUS_KM): number[][] {
  if (!Number.isFinite(km)) throw new GeoError("not-finite", `The distance ${km} is not a finite number`);
  if (km < 0) throw new GeoError("tolerance", `The distance ${km} must be 0 or more`);
  checkRadius(radiusKm);
  for (const point of points) checkPoint(point);
  const indexes = points.map((_, index) => index);
  const near = (index: number): number[] => indexes.filter((other) => other !== index && distanceKm(points[index]!, points[other]!, radiusKm) <= km);
  // Each edge goes in the two directions, thus each strongly connected component is a connected component.
  const groups = stronglyConnectedComponents(indexes, near).map((group) => [...group].sort((a, b) => a - b));
  return groups.sort((a, b) => a[0]! - b[0]!);
}
