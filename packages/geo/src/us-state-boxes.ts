/**
 * The box of each state of the United States, the District of Columbia and each territory. The boxes let a program find
 * the states near a point with no outline. For example, a program chooses the outlines to get for a new place.
 *
 * Source: the extreme points of the states and territories (latitude and longitude, to 0.01 degree), from the U.S.
 * Geological Survey and the Census Bureau, as the Wikipedia list "List of extreme points of U.S. states and territories"
 * gives them. A coordinate is a fact. The module adds a margin of 10 km at each side.
 *
 * @packageDocumentation
 */
import { bboxContains, bboxGrowKm, type BBox } from "./bbox.ts";
import type { LatLon } from "./point.ts";
import { US_STATES, usState, type UsState } from "./us-states.ts";

/** The margin around the extreme points of each state, in kilometres. It covers the rounding of the table and the water. */
export const US_STATE_BOX_MARGIN_KM = 10;

// The extreme points of each state: north, south, east, west, in degrees. The west of Alaska is more than its east, because
// the box crosses the antimeridian.
const EXTREMES: Readonly<Record<string, readonly [number, number, number, number]>> = {
  AL: [35.01, 30.19, -84.89, -88.47],
  AK: [71.39, 51.21, -129.99, 172.44],
  AZ: [37.0, 31.33, -109.05, -114.82],
  AR: [36.5, 33.0, -89.64, -94.62],
  CA: [42.01, 32.53, -114.13, -124.42],
  CO: [41.0, 36.99, -102.04, -109.06],
  CT: [42.05, 40.95, -71.79, -73.73],
  DE: [39.84, 38.45, -75.05, -75.79],
  DC: [39.0, 38.79, -76.91, -77.12],
  FL: [31.0, 24.52, -80.03, -87.64],
  GA: [35.0, 30.36, -80.84, -85.61],
  HI: [28.46, 18.91, -154.81, -178.37],
  ID: [49.0, 41.99, -111.04, -117.24],
  IL: [42.51, 36.97, -87.02, -91.51],
  IN: [41.76, 37.77, -84.78, -88.1],
  IA: [43.5, 40.38, -90.14, -96.64],
  KS: [40.0, 36.99, -94.59, -102.05],
  KY: [39.15, 36.5, -81.97, -89.57],
  LA: [33.02, 28.93, -88.82, -94.04],
  ME: [47.46, 42.97, -66.95, -71.08],
  MD: [39.72, 37.89, -75.05, -79.49],
  MA: [42.89, 41.24, -69.93, -73.51],
  MI: [48.31, 41.7, -82.12, -90.42],
  MN: [49.38, 43.5, -89.48, -97.24],
  MS: [35.0, 30.17, -88.1, -91.66],
  MO: [40.61, 36.0, -89.1, -95.77],
  MT: [49.0, 44.36, -104.04, -116.05],
  NE: [43.0, 40.0, -95.31, -104.05],
  NV: [42.0, 35.0, -114.04, -120.01],
  NH: [45.31, 42.7, -70.6, -72.56],
  NJ: [41.36, 38.93, -73.89, -75.56],
  NM: [37.0, 31.33, -103.0, -109.05],
  NY: [45.02, 40.5, -71.86, -79.76],
  NC: [36.59, 33.84, -75.46, -84.32],
  ND: [49.0, 45.94, -96.55, -104.05],
  OH: [42.32, 38.4, -80.52, -84.82],
  OK: [37.0, 33.62, -94.43, -103.0],
  OR: [46.3, 41.99, -116.46, -124.61],
  PA: [42.51, 39.72, -74.69, -80.52],
  RI: [42.02, 41.15, -71.12, -71.91],
  SC: [35.22, 32.04, -78.54, -83.35],
  SD: [45.95, 42.48, -96.44, -104.06],
  TN: [36.68, 34.98, -81.65, -90.31],
  TX: [36.5, 25.84, -93.51, -106.65],
  UT: [42.0, 37.0, -109.04, -114.05],
  VT: [45.02, 42.73, -71.47, -73.44],
  VA: [39.47, 36.54, -75.24, -83.68],
  WA: [49.0, 45.54, -116.92, -124.77],
  WV: [40.64, 37.2, -77.72, -82.64],
  WI: [47.31, 42.49, -86.25, -92.89],
  WY: [45.01, 40.99, -104.05, -111.05],
  AS: [-11.05, -14.56, -168.14, -171.09],
  GU: [13.65, 13.23, 144.96, 144.62],
  MP: [20.55, 14.11, 146.06, 144.89],
  PR: [18.52, 17.88, -65.22, -67.95],
  VI: [18.42, 17.67, -64.57, -65.09],
};

const BOXES: ReadonlyMap<string, BBox> = new Map(
  Object.entries(EXTREMES).map(([usps, [north, south, east, west]]) => [usps, Object.freeze(bboxGrowKm({ west, south, east, north }, US_STATE_BOX_MARGIN_KM))] as const),
);

/**
 * This function gives the box of a state, the district or a territory, by its FIPS code or its postal code. The box holds
 * the extreme points of the state and a margin of `US_STATE_BOX_MARGIN_KM`. The box of Alaska crosses the antimeridian, thus
 * its west is more than its east.
 *
 * @param code - The FIPS code or the postal code.
 * @returns The box, or `undefined` for an unknown code and for the U.S. Minor Outlying Islands, which are far apart.
 */
export function usStateBox(code: string): BBox | undefined {
  const state = usState(code);
  return state === undefined ? undefined : BOXES.get(state.usps);
}

/**
 * This function gives the states, the district and the territories whose box is at `km` or less from a point. The order is
 * the order of the FIPS codes. A state that contains the point is always in the result. The result can also have a state that is farther
 * than `km`, because a box is larger than its state.
 *
 * @param point - The point.
 * @param km - The distance in kilometres, 0 or more.
 * @throws GeoError - The code is `not-finite`, `longitude-range` or `latitude-range`.
 */
export function usStatesNear(point: LatLon, km: number): readonly UsState[] {
  return US_STATES.filter((state) => {
    const box = BOXES.get(state.usps);
    return box !== undefined && bboxContains(bboxGrowKm(box, km), point);
  });
}
