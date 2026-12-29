import * as fc from "fast-check";
import { uniformDouble } from "@mark1russell7/rigor-testkit/arbitrary";
import { describe, expect, it } from "vitest";
import { DEFAULT_REFRACTION, GeoError, lineOfSight, viewshed, type LatLon, type ValueGrid } from "./index.ts";

/** The step of the test grids in degrees: approximately 111 m at the equator. */
const STEP = 0.001;

/** This function makes a grid from rows of heights, the south row first, with `STEP` degrees between two points. */
function gridOf(rows: readonly (readonly (number | null)[])[]): ValueGrid {
  const columns = (rows[0] as readonly unknown[]).length;
  return {
    x: { start: 0, stop: (columns - 1) * STEP, num: columns },
    y: { start: 0, stop: (rows.length - 1) * STEP, num: rows.length },
    values: rows.flat(),
  };
}

/** This function makes a grid with one profile of heights from west to east, in two equal rows. */
const profile = (heights: readonly (number | null)[]): ValueGrid => gridOf([heights, heights]);

/** The point at the column `i` of the south row. */
const at = (i: number): LatLon => ({ lat: 0, lon: i * STEP });

const PERSON = { eyeHeightMeters: 1.7 };

describe("lineOfSight", () => {
  it("sees each point of a flat grid within the horizon", () => {
    const flat = gridOf(Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]));
    const targets = flat.x.num * flat.y.num;
    const points = Array.from({ length: targets }, (_, k) => ({ lat: Math.floor(k / 5) * STEP, lon: (k % 5) * STEP }));
    for (const target of points) {
      expect(lineOfSight(flat, { lat: 0, lon: 0 }, target, PERSON)).toBe("visible");
      expect(lineOfSight(flat, { lat: 0.004, lon: 0.002 }, target, { ...PERSON, curvature: false })).toBe("visible");
    }
  });

  it("gives visible for a target at the eye", () => {
    expect(lineOfSight(profile([0, 0]), at(1), at(1))).toBe("visible");
  });

  it("hides a target behind a ridge", () => {
    expect(lineOfSight(profile([0, 0, 50, 0, 0]), at(0), at(4), PERSON)).toBe("hidden");
    // The line from the eye (1.7 m) to the target (0 m) is at 0.85 m above the ridge point.
    expect(lineOfSight(profile([0, 0, 1, 0, 0]), at(0), at(4), PERSON)).toBe("hidden");
    expect(lineOfSight(profile([0, 0, 0.5, 0, 0]), at(0), at(4), PERSON)).toBe("visible");
    // A target of 2 m lifts the line to 1.85 m above the ridge point.
    expect(lineOfSight(profile([0, 0, 1, 0, 0]), at(0), at(4), { ...PERSON, targetHeightMeters: 2 })).toBe("visible");
  });

  it("sees across a valley and down to its floor", () => {
    const valley = profile([100, 60, 20, 0, 20, 60, 100]);
    expect(lineOfSight(valley, at(0), at(6), PERSON)).toBe("visible");
    expect(lineOfSight(valley, at(0), at(3), PERSON)).toBe("visible");
    expect(lineOfSight(valley, at(3), at(5), PERSON)).toBe("visible");
  });

  it("hides the far side of a hill", () => {
    const hill = profile([0, 20, 30, 20, 0]);
    expect(lineOfSight(hill, at(0), at(4), PERSON)).toBe("hidden");
    expect(lineOfSight(hill, at(0), at(1), PERSON)).toBe("visible");
    // The hill is convex, so its top hides itself from its base.
    expect(lineOfSight(hill, at(0), at(2), PERSON)).toBe("hidden");
  });

  it("gives the same result for axes that go from east to west and from north to south", () => {
    const reversed: ValueGrid = { x: { start: 4 * STEP, stop: 0, num: 5 }, y: { start: STEP, stop: 0, num: 2 }, values: [0, 0, 50, 0, 0, 0, 0, 50, 0, 0] };
    expect(lineOfSight(reversed, at(0), at(4), PERSON)).toBe("hidden");
    expect(lineOfSight(reversed, at(0), at(1), PERSON)).toBe("visible");
  });

  it("gives unknown for a missing height on the path", () => {
    expect(lineOfSight(profile([0, 0, null, 0, 0]), at(0), at(4), PERSON)).toBe("unknown");
    expect(lineOfSight(profile([0, 0, Number.NaN, 0, 0]), at(0), at(4), PERSON)).toBe("unknown");
    expect(lineOfSight(profile([0, 0, -9999, 0, 0]), at(0), at(4), { ...PERSON, noData: -9999 })).toBe("unknown");
    // With no value of `noData`, -9999 is a height, and the deep hole does not hide the target.
    expect(lineOfSight(profile([0, 0, -9999, 0, 0]), at(0), at(4), PERSON)).toBe("visible");
  });

  it("gives hidden when a known ridge hides the target before a missing height", () => {
    expect(lineOfSight(profile([0, 50, 0, null, 0, 0]), at(0), at(5), PERSON)).toBe("hidden");
  });

  it("ignores a missing height at a corner with the weight 0", () => {
    // The path goes along the south row. The north row has the weight 0, so its missing height has no effect.
    const grid = gridOf([[0, 0, 0, 0, 0], [0, null, null, null, 0]]);
    expect(lineOfSight(grid, at(0), at(4), PERSON)).toBe("visible");
    expect(lineOfSight(grid, at(0), { lat: STEP / 2, lon: 4 * STEP }, PERSON)).toBe("unknown");
  });

  it("gives unknown for an eye or a target off the grid or with no height", () => {
    const grid = profile([null, 0, 0, 0, 0]);
    expect(lineOfSight(grid, at(0), at(4), PERSON)).toBe("unknown");
    expect(lineOfSight(grid, at(4), at(0), PERSON)).toBe("unknown");
    expect(lineOfSight(grid, at(1), at(5), PERSON)).toBe("unknown");
    expect(lineOfSight(grid, { lat: -STEP, lon: STEP }, at(4), PERSON)).toBe("unknown");
  });

  it("keeps a point on the edge of the grid on the grid", () => {
    const grid: ValueGrid = { x: { start: -0.3, stop: 0.3, num: 7 }, y: { start: -0.3, stop: 0.3, num: 7 }, values: Array.from({ length: 49 }, () => 0) };
    // By rounding, 0.1 * 3 is a little more than 0.3, the stop of the axes. And -0.1 * 3 is a little less than the start.
    const options = { ...PERSON, curvature: false };
    expect(lineOfSight(grid, { lat: 0.1 * 3, lon: 0.1 * 3 }, { lat: -0.1 * 3, lon: -0.1 * 3 }, options)).toBe("visible");
    expect(lineOfSight(grid, { lat: 0, lon: 0.31 }, { lat: 0, lon: 0 }, options)).toBe("unknown");
  });

  describe("the curve of the Earth at long range", () => {
    // A flat grid at the equator, 10 km from west to east, with 0.001 degrees (approximately 111 m) between two points.
    const plain = gridOf([Array.from({ length: 101 }, () => 0), Array.from({ length: 101 }, () => 0)]);

    it("hides a target on the ground past the horizon of the eye", () => {
      // With the default refraction, the horizon of an eye at 1.7 m is approximately 4,990 m.
      expect(lineOfSight(plain, at(0), at(40), PERSON)).toBe("visible");
      expect(lineOfSight(plain, at(0), at(60), PERSON)).toBe("hidden");
      expect(lineOfSight(plain, at(0), at(60), { ...PERSON, curvature: false })).toBe("visible");
    });

    it("moves the horizon nearer with no refraction", () => {
      // With no refraction, the horizon is approximately 4,654 m. The target is at approximately 4,781 m.
      expect(lineOfSight(plain, at(0), at(43), PERSON)).toBe("visible");
      expect(lineOfSight(plain, at(0), at(43), { ...PERSON, refraction: 0 })).toBe("hidden");
      expect(DEFAULT_REFRACTION).toBe(0.13);
    });

    it("sees a tall target past the horizon of the eye", () => {
      expect(lineOfSight(plain, at(0), at(60), { ...PERSON, targetHeightMeters: 5 })).toBe("visible");
    });

    it("hides each target from an eye on the ground", () => {
      expect(lineOfSight(plain, at(0), at(2))).toBe("hidden");
    });
  });

  it("refuses an incorrect input", () => {
    const grid = profile([0, 0, 0]);
    const code = (run: () => unknown): string | undefined => {
      try {
        run();
      } catch (error) {
        return error instanceof GeoError ? error.code : "other";
      }
      return undefined;
    };
    expect(code(() => lineOfSight({ ...grid, values: [0, 0] }, at(0), at(1)))).toBe("geojson-member");
    expect(code(() => lineOfSight({ ...grid, x: { start: 0, stop: 1, num: 1 } }, at(0), at(1)))).toBe("geojson-member");
    expect(code(() => lineOfSight(grid, at(0), at(1), { eyeHeightMeters: Number.NaN }))).toBe("not-finite");
    expect(code(() => lineOfSight(grid, at(0), at(1), { targetHeightMeters: Number.POSITIVE_INFINITY }))).toBe("not-finite");
    expect(code(() => lineOfSight(grid, at(0), at(1), { refraction: Number.NaN }))).toBe("not-finite");
    expect(code(() => lineOfSight(grid, at(0), at(1), { radiusMeters: 0 }))).toBe("radius");
    expect(code(() => lineOfSight(grid, { lat: 95, lon: 0 }, at(1)))).toBe("latitude-range");
    expect(code(() => viewshed(grid, [at(0)], [{ lat: 0, lon: Number.NaN }]))).toBe("not-finite");
  });
});

describe("viewshed", () => {
  const ridge = profile([0, 0, 50, 0, 0]);

  it("counts the targets that one or more eyes see", () => {
    expect(viewshed(ridge, [at(0)], [at(1), at(4)], PERSON)).toEqual({ sights: ["visible", "hidden"], visible: 1, hidden: 1, unknown: 0, share: 0.5 });
    expect(viewshed(ridge, [at(0), at(4)], [at(1), at(4)], PERSON)).toEqual({ sights: ["visible", "visible"], visible: 2, hidden: 0, unknown: 0, share: 1 });
  });

  it("gives unknown when no eye sees the target and a height is missing", () => {
    const gap = profile([0, 0, null, 0, 0]);
    expect(viewshed(gap, [at(0)], [at(1), at(4)], PERSON)).toEqual({ sights: ["visible", "unknown"], visible: 1, hidden: 0, unknown: 1, share: 0.5 });
    // A second eye that sees the target makes it visible.
    expect(viewshed(gap, [at(0), at(3)], [at(4)], PERSON).sights).toEqual(["visible"]);
  });

  it("gives hidden with no eye and a null share with no target", () => {
    expect(viewshed(ridge, [], [at(1)])).toEqual({ sights: ["hidden"], visible: 0, hidden: 1, unknown: 0, share: 0 });
    expect(viewshed(ridge, [at(0)], [])).toEqual({ sights: [], visible: 0, hidden: 0, unknown: 0, share: null });
  });
});

describe("the properties of the line of sight", () => {
  const SIZE = 5;
  const heights = fc.array(fc.integer({ min: 0, max: 50 }), { minLength: SIZE * SIZE, maxLength: SIZE * SIZE });
  const coordinate = uniformDouble({ min: 0, max: (SIZE - 1) * STEP });
  const point: fc.Arbitrary<LatLon> = fc.record({ lat: coordinate, lon: coordinate });
  const height = uniformDouble({ min: 0, max: 20 });
  const lift = uniformDouble({ min: 1, max: 20 });
  const gridFrom = (values: readonly number[]): ValueGrid => ({
    x: { start: 0, stop: (SIZE - 1) * STEP, num: SIZE },
    y: { start: 0, stop: (SIZE - 1) * STEP, num: SIZE },
    values,
  });

  it("is never unknown on a grid with each height", async () => {
    await fc.assert(fc.property(heights, point, point, (values, eye, target) => lineOfSight(gridFrom(values), eye, target) !== "unknown"));
  });

  it("does not hide a visible target when the eye goes up", async () => {
    await fc.assert(
      fc.property(heights, point, point, height, lift, (values, eye, target, h, up) => {
        const grid = gridFrom(values);
        const low = lineOfSight(grid, eye, target, { eyeHeightMeters: h });
        return low !== "visible" || lineOfSight(grid, eye, target, { eyeHeightMeters: h + up }) === "visible";
      }),
    );
  });

  it("does not hide a visible target when the target goes up", async () => {
    await fc.assert(
      fc.property(heights, point, point, height, lift, (values, eye, target, h, up) => {
        const grid = gridFrom(values);
        const low = lineOfSight(grid, eye, target, { eyeHeightMeters: 1, targetHeightMeters: h });
        return low !== "visible" || lineOfSight(grid, eye, target, { eyeHeightMeters: 1, targetHeightMeters: h + up }) === "visible";
      }),
    );
  });

  it("sees each target on a flat grid with no curve", async () => {
    const flat = gridFrom(Array.from({ length: SIZE * SIZE }, () => 7));
    await fc.assert(fc.property(point, point, (eye, target) => lineOfSight(flat, eye, target, { curvature: false }) === "visible"));
  });
});

describe("the cover", () => {
  const flat = profile([0, 0, 0, 0, 0]);
  /** This function makes a cover grid on the axes of `flat` from one profile of cover heights. */
  const cover = (heights: readonly (number | null)[]): ValueGrid => profile(heights);

  it("hides a target behind a band of trees, and changes nothing with no cover or a cover of 0", () => {
    expect(lineOfSight(flat, at(0), at(4), PERSON)).toBe("visible");
    expect(lineOfSight(flat, at(0), at(4), { ...PERSON, cover: cover([0, 0, 20, 0, 0]) })).toBe("hidden");
    expect(lineOfSight(flat, at(0), at(4), { ...PERSON, cover: cover([0, 0, 0, 0, 0]) })).toBe("visible");
  });

  it("does not lift the eye or the target, so the cover near a target hides the ground under it", () => {
    // Under a cover of 30 m at the target, the ground of the target is hidden. The same heights in the grid lift the target.
    expect(lineOfSight(profile([0, 0]), at(0), at(1), { ...PERSON, cover: cover([0, 30]) })).toBe("hidden");
    expect(lineOfSight(profile([0, 30]), at(0), at(1), PERSON)).toBe("visible");
    // A target above the cover is visible again.
    expect(lineOfSight(profile([0, 0]), at(0), at(1), { ...PERSON, targetHeightMeters: 31, cover: cover([0, 30]) })).toBe("visible");
  });

  it("has no effect beyond the target", () => {
    expect(lineOfSight(flat, at(0), at(2), { ...PERSON, cover: cover([0, 0, 0, 0, 25]) })).toBe("visible");
  });

  it("gives unknown for a sample with no cover value, also with the value noData", () => {
    expect(lineOfSight(flat, at(0), at(4), { ...PERSON, cover: cover([0, 0, null, 0, 0]) })).toBe("unknown");
    expect(lineOfSight(flat, at(0), at(4), { ...PERSON, noData: -9999, cover: cover([0, 0, -9999, 0, 0]) })).toBe("unknown");
  });

  it("goes into viewshed", () => {
    expect(viewshed(flat, [at(0)], [at(1), at(4)], { ...PERSON, cover: cover([0, 0, 0, 20, 0]) })).toEqual({ sights: ["visible", "hidden"], visible: 1, hidden: 1, unknown: 0, share: 0.5 });
  });

  it("refuses a cover grid with other axes or another count of values", () => {
    const code = (f: () => unknown): string | undefined => {
      try {
        f();
      } catch (error) {
        return error instanceof GeoError ? error.code : "not a GeoError";
      }
      return undefined;
    };
    expect(code(() => lineOfSight(flat, at(0), at(4), { cover: profile([0, 0, 0, 0]) }))).toBe("geojson-member");
    expect(code(() => lineOfSight(flat, at(0), at(4), { cover: { ...flat, values: [0, 0, 0] } }))).toBe("geojson-member");
  });

  describe("the properties of the cover", () => {
    const SIZE = 5;
    const values = fc.array(fc.integer({ min: 0, max: 50 }), { minLength: SIZE * SIZE, maxLength: SIZE * SIZE });
    const coordinate = uniformDouble({ min: 0, max: (SIZE - 1) * STEP });
    const point: fc.Arbitrary<LatLon> = fc.record({ lat: coordinate, lon: coordinate });
    const gridFrom = (heights: readonly number[]): ValueGrid => ({
      x: { start: 0, stop: (SIZE - 1) * STEP, num: SIZE },
      y: { start: 0, stop: (SIZE - 1) * STEP, num: SIZE },
      values: heights,
    });

    it("gives the result of no cover for a cover of 0", async () => {
      const zero = gridFrom(Array.from({ length: SIZE * SIZE }, () => 0));
      await fc.assert(fc.property(values, point, point, (ground, eye, target) => lineOfSight(gridFrom(ground), eye, target, { ...PERSON, cover: zero }) === lineOfSight(gridFrom(ground), eye, target, PERSON)));
    });

    it("does not make a hidden target visible when the cover goes up", async () => {
      await fc.assert(
        fc.property(values, values, values, point, point, (ground, low, extra, eye, target) => {
          const grid = gridFrom(ground);
          const before = lineOfSight(grid, eye, target, { ...PERSON, cover: gridFrom(low) });
          const after = lineOfSight(grid, eye, target, { ...PERSON, cover: gridFrom(low.map((c, k) => c + extra[k]!)) });
          return before !== "hidden" || after === "hidden";
        }),
      );
    });
  });
});
