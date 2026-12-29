import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { GeoError, distanceKm, groupsWithinKm, type GeoErrorCode, type LatLon } from "./index.ts";

const codeOf = (run: () => unknown): GeoErrorCode | undefined => {
  try {
    run();
  } catch (error) {
    if (error instanceof GeoError) return error.code;
    throw error;
  }
  return undefined;
};

// Public places: city centers, rounded to 0.01 degree.
const newark: LatLon = { lat: 40.74, lon: -74.17 };
const newYork: LatLon = { lat: 40.71, lon: -74.01 };
const piscataway: LatLon = { lat: 40.55, lon: -74.46 };
const amsterdam: LatLon = { lat: 52.37, lon: 4.9 };
const frankfurt: LatLon = { lat: 50.11, lon: 8.68 };

const point = fc.record({ lat: fc.double({ min: -90, max: 90, noNaN: true }), lon: fc.double({ min: -180, max: 180, noNaN: true }) });

describe("groupsWithinKm", () => {
  it("puts the places of one metro in one group", () => {
    expect(groupsWithinKm([amsterdam, newark, frankfurt, newYork], 100)).toEqual([[0], [1, 3], [2]]);
  });

  it("joins a chain of near points, also when its ends are far apart", () => {
    expect(distanceKm(piscataway, newYork)).toBeGreaterThan(40);
    expect(distanceKm(piscataway, newark)).toBeLessThan(35);
    expect(distanceKm(newark, newYork)).toBeLessThan(15);
    expect(groupsWithinKm([piscataway, newYork, newark], 35)).toEqual([[0, 1, 2]]);
    expect(groupsWithinKm([piscataway, newYork], 35)).toEqual([[0], [1]]);
  });

  it("puts two equal points in one group, also at a distance of 0", () => {
    expect(groupsWithinKm([newark, amsterdam, newark], 0)).toEqual([[0, 2], [1]]);
  });

  it("joins two points across the antimeridian", () => {
    expect(groupsWithinKm([{ lat: 0, lon: 179.9 }, { lat: 0, lon: -179.9 }], 30)).toEqual([[0, 1]]);
  });

  it("gives no group for no point", () => {
    expect(groupsWithinKm([], 100)).toEqual([]);
  });

  it("refuses a bad distance, a bad radius and a bad point", () => {
    expect(codeOf(() => groupsWithinKm([newark], -1))).toBe("tolerance");
    expect(codeOf(() => groupsWithinKm([newark], Number.NaN))).toBe("not-finite");
    expect(codeOf(() => groupsWithinKm([newark], 10, 0))).toBe("radius");
    expect(codeOf(() => groupsWithinKm([{ lat: 91, lon: 0 }], 10))).toBe("latitude-range");
  });

  it("gives a partition, with a near point of each member in its group, and no near pair across two groups", async () => {
    await fc.assert(
      fc.property(fc.array(point, { maxLength: 30 }), fc.double({ min: 0, max: 5000, noNaN: true }), (points, km) => {
        const groups = groupsWithinKm(points, km);
        const all = groups.flat().sort((a, b) => a - b);
        expect(all).toEqual(points.map((_, index) => index));
        const groupOf = new Map(groups.flatMap((group, at) => group.map((index) => [index, at] as const)));
        for (let a = 0; a < points.length; a += 1) {
          for (let b = a + 1; b < points.length; b += 1) {
            if (distanceKm(points[a]!, points[b]!) <= km) expect(groupOf.get(a)).toBe(groupOf.get(b));
          }
        }
        for (const group of groups) {
          expect(group).toEqual([...group].sort((a, b) => a - b));
          if (group.length > 1) for (const index of group) expect(group.some((other) => other !== index && distanceKm(points[index]!, points[other]!) <= km)).toBe(true);
        }
        expect(groups.map((group) => group[0])).toEqual([...groups.map((group) => group[0])].sort((a, b) => a! - b!));
      }),
    );
  });

  it("gives the same groups for each order of the points", async () => {
    await fc.assert(
      fc.property(fc.array(point, { maxLength: 20 }), fc.double({ min: 0, max: 3000, noNaN: true }), fc.integer(), (points, km, seed) => {
        const order = points.map((_, index) => index).sort((a, b) => ((a * 7919 + seed) % 101) - ((b * 7919 + seed) % 101) || a - b);
        const shuffled = order.map((index) => points[index]!);
        const back = groupsWithinKm(shuffled, km).map((group) => group.map((index) => order[index]!).sort((a, b) => a - b));
        expect(back.sort((a, b) => a[0]! - b[0]!)).toEqual(groupsWithinKm(points, km));
      }),
    );
  });
});
