import * as fc from "fast-check";
import { uniformDouble } from "@mark1russell7/rigor-testkit/arbitrary";
import { describe, expect, it } from "vitest";
import {
  beamRatio,
  COMPASS_POINTS,
  compassPoint,
  GeoError,
  horizonAngle,
  horizonAt,
  horizonShade,
  planeFit,
  slopeAspect,
  sunPath,
  sunPosition,
  type GeoErrorCode,
  type HeightPoint,
  type SunStep,
} from "./index.ts";
import { azimuthalEquidistant } from "./projection.ts";

const RAD = Math.PI / 180;
/** A point in Kansas. */
const KANSAS = { lat: 38.5, lon: -98 };
const declinationOn = (date: string): number => sunPosition(Date.parse(`${date}T12:00:00Z`)).declinationDeg;
const DECEMBER = sunPath(KANSAS.lat, declinationOn("2026-12-21"));
const JUNE = sunPath(KANSAS.lat, declinationOn("2026-06-21"));

const codeOf = (run: () => unknown): GeoErrorCode | undefined => {
  try {
    run();
  } catch (error) {
    return error instanceof GeoError ? error.code : undefined;
  }
  return undefined;
};

/** The points of a 3 by 3 grid on the plane `z = 100 + east * x + north * y`. */
const gridOn = (east: number, north: number): HeightPoint[] =>
  [0, 10, 20].flatMap((x) => [0, 15, 30].map((y) => ({ x, y, z: 100 + east * x + north * y })));

describe("planeFit", () => {
  it("gives the plane of points on a plane, with a residual of 0", () => {
    const fit = planeFit(gridOn(0.1, -0.05));
    expect(fit?.east).toBeCloseTo(0.1, 12);
    expect(fit?.north).toBeCloseTo(-0.05, 12);
    expect(fit?.rmsMeters).toBeCloseTo(0, 12);
  });

  it("gives the root mean square of the residuals", () => {
    // Two heights of a flat square go up 1 m and two go down 1 m. The plane stays flat, and each residual is 1 m.
    const points = [
      { x: 0, y: 0, z: 1 },
      { x: 10, y: 10, z: 1 },
      { x: 10, y: 0, z: -1 },
      { x: 0, y: 10, z: -1 },
    ];
    expect(planeFit(points)).toEqual({ east: 0, north: 0, rmsMeters: 1 });
  });

  it("gives no plane for fewer than 3 points or for points on one line", () => {
    expect(planeFit([])).toBeNull();
    expect(planeFit([{ x: 0, y: 0, z: 1 }, { x: 1, y: 0, z: 2 }])).toBeNull();
    expect(planeFit([0, 1, 2, 3].map((t) => ({ x: t, y: 2 * t, z: t })))).toBeNull();
  });

  it("does not change with the origin of the plane", async () => {
    const gradient = uniformDouble({ min: -1, max: 1 });
    const shift = uniformDouble({ min: -1e4, max: 1e4 });
    await fc.assert(
      fc.property(gradient, gradient, shift, shift, shift, (east, north, dx, dy, dz) => {
        const points = gridOn(east, north).map((p, k) => ({ x: p.x + dx, y: p.y + dy, z: p.z + dz + (k % 2 === 0 ? 0.3 : -0.3) }));
        const base = planeFit(gridOn(east, north).map((p, k) => ({ ...p, z: p.z + (k % 2 === 0 ? 0.3 : -0.3) })));
        const moved = planeFit(points);
        expect(moved?.east).toBeCloseTo(base?.east ?? Number.NaN, 6);
        expect(moved?.north).toBeCloseTo(base?.north ?? Number.NaN, 6);
        expect(moved?.rmsMeters).toBeCloseTo(base?.rmsMeters ?? Number.NaN, 6);
      }),
    );
  });

  it("gives the slope of points in latitude and longitude on the plane of azimuthalEquidistant", () => {
    const plane = azimuthalEquidistant(KANSAS);
    const points = [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => plane.toPlane({ lat: KANSAS.lat + j * 0.0002, lon: KANSAS.lon + i * 0.0003 })));
    // The ground rises 1 m for each 10 m to the north.
    const fit = planeFit(points.map((p) => ({ ...p, z: 300 + p.y / 10 })));
    expect(fit?.east).toBeCloseTo(0, 6);
    expect(fit?.north).toBeCloseTo(0.1, 6);
  });

  it("refuses a value that is not finite, with the index of the point", () => {
    const run = (): unknown => planeFit([{ x: 0, y: 0, z: 0 }, { x: 1, y: Number.NaN, z: 0 }]);
    expect(codeOf(run)).toBe("not-finite");
    expect(run).toThrow("[1]: The y NaN is not a finite number");
    expect(codeOf(() => planeFit([{ x: Number.POSITIVE_INFINITY, y: 0, z: 0 }]))).toBe("not-finite");
    expect(codeOf(() => planeFit([{ x: 0, y: 0, z: Number.NaN }]))).toBe("not-finite");
  });
});

describe("slopeAspect and compassPoint", () => {
  it("gives the slope and the direction down the slope", () => {
    const southWest = slopeAspect({ east: 0.1, north: 0.1 });
    expect(southWest.slopePercent).toBeCloseTo(14.142, 3);
    expect(southWest.slopeDegrees).toBeCloseTo(Math.atan(Math.SQRT2 / 10) / RAD, 12);
    expect(southWest.aspectDegrees).toBeCloseTo(225, 12);
    expect(slopeAspect({ east: 0, north: 0.2 }).aspectDegrees).toBeCloseTo(180, 12);
    expect(slopeAspect({ east: -0.05, north: 0 }).aspectDegrees).toBeCloseTo(90, 12);
    expect(slopeAspect({ east: 0, north: -0.05 }).aspectDegrees).toBe(0);
    const west = slopeAspect({ east: 1, north: 0 });
    expect(west.slopePercent).toBe(100);
    expect(west.slopeDegrees).toBeCloseTo(45, 12);
    expect(west.aspectDegrees).toBeCloseTo(270, 12);
  });

  it("gives no aspect for a flat plane, and for a slope less than the option flatPercent", () => {
    expect(slopeAspect({ east: 0, north: 0 })).toEqual({ slopePercent: 0, slopeDegrees: 0, aspectDegrees: null });
    expect(slopeAspect({ east: 0.004, north: 0.004 }, { flatPercent: 1 }).aspectDegrees).toBeNull();
    expect(slopeAspect({ east: 0.004, north: 0.004 }).aspectDegrees).toBeCloseTo(225, 12);
    expect(slopeAspect({ east: 0.01, north: 0 }, { flatPercent: 1 }).aspectDegrees).toBeCloseTo(270, 12);
  });

  it("refuses an incorrect gradient or flatPercent", () => {
    expect(codeOf(() => slopeAspect({ east: Number.NaN, north: 0 }))).toBe("not-finite");
    expect(codeOf(() => slopeAspect({ east: 0, north: Number.POSITIVE_INFINITY }))).toBe("not-finite");
    expect(codeOf(() => slopeAspect({ east: 0, north: 0 }, { flatPercent: -1 }))).toBe("tolerance");
    expect(codeOf(() => slopeAspect({ east: 0, north: 0 }, { flatPercent: Number.NaN }))).toBe("tolerance");
  });

  it("gives the nearest point of the compass", () => {
    expect(COMPASS_POINTS).toHaveLength(8);
    expect(compassPoint(0)).toBe("N");
    expect(compassPoint(22.4)).toBe("N");
    expect(compassPoint(22.5)).toBe("NE");
    expect(compassPoint(180)).toBe("S");
    expect(compassPoint(337.4)).toBe("NW");
    expect(compassPoint(337.5)).toBe("N");
    expect(compassPoint(-45)).toBe("NW");
    expect(compassPoint(810)).toBe("E");
    expect(codeOf(() => compassPoint(Number.NaN))).toBe("not-finite");
  });
});

describe("beamRatio", () => {
  it("gives 1 for a horizontal plane, more for a plane to the south in December, and less for a plane to the north", () => {
    expect(beamRatio({ east: 0, north: 0 }, DECEMBER)).toBeCloseTo(1, 12);
    const south = { east: 0, north: 0.225 };
    expect(beamRatio(south, DECEMBER)).toBeGreaterThan(1.25);
    expect(beamRatio(south, DECEMBER)).toBeGreaterThan(beamRatio(south, JUNE) ?? Number.POSITIVE_INFINITY);
    expect(beamRatio({ east: 0, north: -0.2 }, DECEMBER)).toBeLessThan(1);
  });

  it("gives the same value for a plane to the east and its mirror to the west", () => {
    expect(beamRatio({ east: -0.3, north: 0 }, JUNE)).toBeCloseTo(beamRatio({ east: 0.3, north: 0 }, JUNE) ?? Number.NaN, 9);
  });

  it("agrees with the angle of incidence from the slope and the aspect", async () => {
    const gradient = uniformDouble({ min: -2, max: 2 });
    const declination = uniformDouble({ min: -23.4, max: 23.4 });
    const latitude = uniformDouble({ min: -66, max: 66 });
    await fc.assert(
      fc.property(gradient, gradient, latitude, declination, (east, north, phi, delta) => {
        const steps = sunPath(phi, delta, { stepMinutes: 20 });
        const slope = Math.atan(Math.hypot(east, north));
        const aspect = Math.atan2(-east, -north);
        let onPlane = 0;
        let onFlat = 0;
        for (const s of steps) {
          const a = s.altitudeDeg * RAD;
          const cosine = Math.cos(slope) * Math.sin(a) + Math.sin(slope) * Math.cos(a) * Math.cos(s.azimuthDeg * RAD - aspect);
          onPlane += Math.max(0, cosine);
          onFlat += Math.sin(a);
        }
        expect(beamRatio({ east, north }, steps)).toBeCloseTo(onPlane / onFlat, 9);
      }),
    );
  });

  it("gives null with no step above the horizon, and does not count a step below it", () => {
    expect(beamRatio({ east: 0, north: 0 }, [])).toBeNull();
    const below: SunStep = { minutes: 0, altitudeDeg: -5, azimuthDeg: 180 };
    expect(beamRatio({ east: 0, north: 0 }, [below])).toBeNull();
    expect(beamRatio({ east: 0, north: 0.1 }, [...DECEMBER, below])).toBe(beamRatio({ east: 0, north: 0.1 }, DECEMBER));
  });

  it("refuses a gradient or a step that is not finite", () => {
    expect(codeOf(() => beamRatio({ east: Number.NaN, north: 0 }, DECEMBER))).toBe("not-finite");
    expect(codeOf(() => beamRatio({ east: 0, north: 0 }, [{ minutes: 0, altitudeDeg: Number.NaN, azimuthDeg: 0 }]))).toBe("not-finite");
    expect(codeOf(() => beamRatio({ east: 0, north: 0 }, [{ minutes: 0, altitudeDeg: 10, azimuthDeg: Number.NaN }]))).toBe("not-finite");
  });
});

describe("horizonAngle", () => {
  it("gives the highest angle from the eye to a point of the ray", () => {
    // A tree of 20 m at 30 m from an eye of 1 m, and a lower ground behind it.
    const ray = [
      { distanceMeters: 30, heightMeters: 20 },
      { distanceMeters: 60, heightMeters: 0 },
      { distanceMeters: 90, heightMeters: 10 },
    ];
    expect(horizonAngle(1, ray)).toBeCloseTo(Math.atan2(19, 30) / RAD, 12);
  });

  it("gives an angle below the level of the eye on flat ground, nearest to 0 at the far point", () => {
    const ray = [30, 60, 90].map((d) => ({ distanceMeters: d, heightMeters: 0 }));
    expect(horizonAngle(1, ray)).toBeCloseTo(-Math.atan2(1, 90) / RAD, 12);
  });

  it("skips a point with no height, and gives null when no point has a height", () => {
    expect(horizonAngle(0, [{ distanceMeters: 10, heightMeters: null }, { distanceMeters: 20, heightMeters: 20 }])).toBeCloseTo(45, 12);
    expect(horizonAngle(0, [{ distanceMeters: 10, heightMeters: null }])).toBeNull();
    expect(horizonAngle(0, [])).toBeNull();
  });

  it("refuses an incorrect eye, distance or height", () => {
    expect(codeOf(() => horizonAngle(Number.NaN, []))).toBe("not-finite");
    expect(codeOf(() => horizonAngle(0, [{ distanceMeters: Number.NaN, heightMeters: 0 }]))).toBe("not-finite");
    expect(codeOf(() => horizonAngle(0, [{ distanceMeters: 0, heightMeters: 0 }]))).toBe("horizon");
    expect(codeOf(() => horizonAngle(0, [{ distanceMeters: -1, heightMeters: null }]))).toBe("horizon");
    expect(codeOf(() => horizonAngle(0, [{ distanceMeters: 1, heightMeters: Number.NaN }]))).toBe("not-finite");
  });
});

describe("horizonAt", () => {
  const angles = [0, 10, 20, 30];

  it("gives the angle of a ray, and a linear step between two rays", () => {
    expect(horizonAt(angles, 90)).toBe(10);
    expect(horizonAt(angles, 45)).toBe(5);
    expect(horizonAt(angles, 315)).toBe(15);
    expect(horizonAt(angles, -45)).toBe(15);
    expect(horizonAt(angles, 360)).toBe(0);
    expect(horizonAt([7], 123)).toBe(7);
  });

  it("refuses a horizon with no angle, an angle that is not finite, or an azimuth that is not finite", () => {
    expect(codeOf(() => horizonAt([], 0))).toBe("horizon");
    expect(codeOf(() => horizonAt([0, Number.NaN], 0))).toBe("not-finite");
    expect(codeOf(() => horizonAt(angles, Number.NaN))).toBe("not-finite");
  });
});

describe("horizonShade", () => {
  const flat = (angle: number): number[] => Array.from({ length: 18 }, () => angle);

  it("gives 0 for a horizon below the sun, and 1 for a horizon above it", () => {
    expect(horizonShade(DECEMBER, flat(-1))).toBe(0);
    // The highest sun of December in Kansas is at 28.1 degrees.
    expect(horizonShade(DECEMBER, flat(30))).toBe(1);
    const some = horizonShade(DECEMBER, flat(10)) ?? Number.NaN;
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(1);
  });

  it("gives more shade for a higher horizon", async () => {
    const angle = uniformDouble({ min: -5, max: 60 });
    await fc.assert(
      fc.property(angle, angle, (a, b) => {
        const low = horizonShade(JUNE, flat(Math.min(a, b))) ?? Number.NaN;
        const high = horizonShade(JUNE, flat(Math.max(a, b))) ?? Number.NaN;
        expect(high).toBeGreaterThanOrEqual(low);
      }),
    );
  });

  it("gives the shade of the south only for a wall to the south", () => {
    // A horizon of 40 degrees from the azimuth 140 to 220, and 0 in the other directions.
    const wall = Array.from({ length: 36 }, (_, k) => (k * 10 >= 140 && k * 10 <= 220 ? 40 : 0));
    const share = horizonShade(DECEMBER, wall) ?? Number.NaN;
    let open = 0;
    let blocked = 0;
    for (const s of DECEMBER) {
      const weight = Math.sin(s.altitudeDeg * RAD);
      open += weight;
      if (s.altitudeDeg <= horizonAt(wall, s.azimuthDeg)) blocked += weight;
    }
    expect(share).toBeCloseTo(blocked / open, 12);
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(1);
  });

  it("does not count a step at or below the base", () => {
    // Each step that counts is above the base, so a horizon equal to the base blocks no step.
    expect(horizonShade(DECEMBER, flat(20), { base: flat(20) })).toBe(0);
    expect(horizonShade(DECEMBER, flat(20), { base: flat(30) })).toBeNull();
    const withBase = horizonShade(DECEMBER, flat(20), { base: flat(10) }) ?? Number.NaN;
    expect(withBase).toBeLessThan(horizonShade(DECEMBER, flat(20)) ?? Number.NaN);
    expect(withBase).toBeGreaterThan(0);
  });

  it("gives null with no step above the horizon, and refuses incorrect inputs", () => {
    expect(horizonShade([], flat(0))).toBeNull();
    expect(horizonShade([{ minutes: 0, altitudeDeg: 0, azimuthDeg: 0 }], flat(-5))).toBeNull();
    expect(codeOf(() => horizonShade(DECEMBER, []))).toBe("horizon");
    expect(codeOf(() => horizonShade(DECEMBER, flat(0), { base: [] }))).toBe("horizon");
    expect(codeOf(() => horizonShade([{ minutes: 0, altitudeDeg: Number.NaN, azimuthDeg: 0 }], flat(0)))).toBe("not-finite");
    expect(codeOf(() => horizonShade([{ minutes: 0, altitudeDeg: 1, azimuthDeg: Number.NaN }], flat(0)))).toBe("not-finite");
  });
});
