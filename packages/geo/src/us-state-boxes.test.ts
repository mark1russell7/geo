import { describe, expect, it } from "vitest";
import { bboxContains, distanceKm, US_STATE_BOX_MARGIN_KM, US_STATES, usStateBox, usStatesNear } from "./index.ts";

// The capital of each state, the district and each territory with a box, as latitude and longitude.
const CAPITALS: Readonly<Record<string, readonly [number, number]>> = {
  AL: [32.38, -86.3], AK: [58.3, -134.42], AZ: [33.45, -112.07], AR: [34.75, -92.29], CA: [38.58, -121.49],
  CO: [39.74, -104.99], CT: [41.76, -72.68], DE: [39.16, -75.52], DC: [38.9, -77.04], FL: [30.44, -84.28],
  GA: [33.75, -84.39], HI: [21.31, -157.86], ID: [43.62, -116.2], IL: [39.8, -89.65], IN: [39.77, -86.16],
  IA: [41.59, -93.62], KS: [39.05, -95.68], KY: [38.2, -84.87], LA: [30.45, -91.15], ME: [44.31, -69.78],
  MD: [38.98, -76.49], MA: [42.36, -71.06], MI: [42.73, -84.56], MN: [44.95, -93.09], MS: [32.3, -90.18],
  MO: [38.58, -92.17], MT: [46.59, -112.04], NE: [40.81, -96.7], NV: [39.16, -119.77], NH: [43.21, -71.54],
  NJ: [40.22, -74.76], NM: [35.69, -105.94], NY: [42.65, -73.76], NC: [35.78, -78.64], ND: [46.81, -100.78],
  OH: [39.96, -83.0], OK: [35.47, -97.52], OR: [44.94, -123.03], PA: [40.27, -76.88], RI: [41.82, -71.41],
  SC: [34.0, -81.03], SD: [44.37, -100.35], TN: [36.16, -86.78], TX: [30.27, -97.74], UT: [40.76, -111.89],
  VT: [44.26, -72.58], VA: [37.54, -77.44], WA: [47.04, -122.9], WV: [38.35, -81.63], WI: [43.07, -89.4],
  WY: [41.14, -104.82], AS: [-14.28, -170.7], GU: [13.48, 144.75], MP: [15.19, 145.75], PR: [18.47, -66.11],
  VI: [18.34, -64.93],
};

const codesNear = (lat: number, lon: number, km: number): string[] => usStatesNear({ lat, lon }, km).map((state) => state.usps);

describe("the boxes of the states", () => {
  it("has a box for each record but the U.S. Minor Outlying Islands", () => {
    const missing = US_STATES.filter((state) => usStateBox(state.usps) === undefined).map((state) => state.usps);
    expect(missing).toEqual(["UM"]);
    expect(usStateBox("20")).toBe(usStateBox("ks"));
    expect(usStateBox("XX")).toBeUndefined();
  });

  it("holds the capital of each state in its box", () => {
    for (const [usps, [lat, lon]] of Object.entries(CAPITALS)) {
      const box = usStateBox(usps);
      expect(box, usps).toBeDefined();
      expect(bboxContains(box!, { lat, lon }), usps).toBe(true);
      expect(codesNear(lat, lon, 0), usps).toContain(usps);
    }
  });

  it("holds the extreme points of the states with a margin", () => {
    // Key West, Point Roberts, the Northwest Angle, Lubec, Cape Mendocino and Attu.
    expect(codesNear(24.55, -81.8, 0)).toContain("FL");
    expect(codesNear(48.97, -123.06, 0)).toContain("WA");
    expect(codesNear(49.38, -95.15, 0)).toContain("MN");
    expect(codesNear(44.81, -66.95, 0)).toContain("ME");
    expect(codesNear(40.44, -124.41, 0)).toContain("CA");
    expect(codesNear(52.93, 172.9, 0)).toEqual(["AK"]);
    expect(codesNear(51.88, -176.65, 0)).toEqual(["AK"]);
    const kansas = usStateBox("KS")!;
    expect(distanceKm({ lat: 40, lon: -98 }, { lat: kansas.north, lon: -98 })).toBeGreaterThanOrEqual(US_STATE_BOX_MARGIN_KM - 0.01);
  });

  it("gives the states near a point in the order of the FIPS codes", () => {
    // Salina is in the middle of Kansas. Kansas City is on the line of Kansas and Missouri.
    expect(codesNear(38.84, -97.61, 25)).toEqual(["KS"]);
    expect(codesNear(39.1, -94.58, 5)).toEqual(["KS", "MO"]);
    // The middle of the Atlantic Ocean is far from each state.
    expect(codesNear(35, -40, 100)).toEqual([]);
  });

  it("gives more states for a larger distance", () => {
    const near = codesNear(38.84, -97.61, 25);
    const far = codesNear(38.84, -97.61, 400);
    expect(far).toEqual(expect.arrayContaining(near));
    expect(far).toEqual(expect.arrayContaining(["NE", "OK", "MO", "CO"]));
  });

  it("refuses a point that is not finite", () => {
    expect(() => usStatesNear({ lat: Number.NaN, lon: 0 }, 1)).toThrow();
  });
});
