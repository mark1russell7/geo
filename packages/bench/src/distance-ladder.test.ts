/**
 * This gate holds the ladder of geo, `ladders/geo.json`: the work of `distanceBetweenGeometriesKm` for each vertex on two
 * polygons of 100, 1,000 and 10,000 vertices, and the power of its growth. The work is the count of the calls of `Math`,
 * so a slow runner does not change a value. The times come from the suite `distance`, which starts in CI.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { distanceBetweenGeometriesKm } from "@mark1russell7/geo";
import { checkLadder, growthVerdict, type Ladder, ladderVerdict, type RungRecord } from "@mark1russell7/rigor-bench";
import { distanceBetweenGeometriesKm as distanceBase } from "geo-buffer-base";
import { describe, expect, it } from "vitest";
import { countMath, PAIR_CASES, pairCaseOf, pairOf, type PairShape } from "./index.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..", "..");
const ladder = JSON.parse(fs.readFileSync(path.join(root, "ladders", "geo.json"), "utf8")) as Ladder;

type Distance = typeof distanceBetweenGeometriesKm;

/** Each drill has its own seeded polygons. The growth verdict needs 6 drills for an interval of 95 %. */
const DRILLS = [0, 1, 2, 3, 4, 5];
const SHAPES: Readonly<Record<PairShape, { readonly text: string; readonly maxPower: number }>> = {
  apart: { text: "two coasts side by side", maxPower: 1.2 },
  // Each position of the disk is almost as near as each other one, so the search opens more boxes.
  nested: { text: "a disk in a round hole", maxPower: 1.5 },
};
const shapes = Object.keys(SHAPES) as PairShape[];
const measureOf = (shape: PairShape): string => `calls of Math for each vertex, ${SHAPES[shape].text}`;

const cache = new Map<string, number>();
/** The calls of `Math` of one distance between the two polygons of a drill. The count of one input is always the same. */
const workOf = (distance: Distance, shape: PairShape, vertices: number, drill: number): number => {
  const key = `${distance === distanceBase ? "base" : "head"}:${shape}:${vertices}:${drill}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  const [a, b] = pairOf({ shape, vertices }, drill);
  const { calls, result } = countMath(() => distance(a, b));
  expect(result).toBeGreaterThan(0);
  expect(result).toBeLessThan(Number.POSITIVE_INFINITY);
  cache.set(key, calls);
  return calls;
};

/** The growth verdict of the total work over the sizes, with one job for each drill. */
const growthOf = (distance: Distance, shape: PairShape, sizes: readonly number[]) =>
  growthVerdict(
    DRILLS.flatMap((drill) => sizes.map((size) => ({ job: `drill-${drill}`, size, value: workOf(distance, shape, size, drill) }))),
    { maxGrowth: 10 ** SHAPES[shape].maxPower },
  );

const now = "2026-12-29T00:00:00Z";
/** The records of the rungs for one form of the distance. */
const recordsOf = (distance: Distance, rungs: Ladder["rungs"]): RungRecord[] =>
  rungs.map((rung) => {
    const vertices = rung.at["vertices"] as number;
    return {
      rung: rung.name,
      commit: "this source",
      at: now,
      real: ["the function of the package"],
      synthetic: ["seeded polygons"],
      evidence: shapes.map((shape) => ({ kind: "worst", measure: measureOf(shape), values: DRILLS.map((drill) => workOf(distance, shape, vertices, drill) / vertices) })),
    };
  });

describe("the pairs of polygons", () => {
  it("have the target count of vertices, and a different drill gives other polygons", () => {
    for (const spec of PAIR_CASES) {
      for (const polygon of pairOf(spec)) {
        const count = Math.max(...polygon.coordinates.map((ring) => ring.length));
        expect(Math.abs(count - spec.vertices) / spec.vertices).toBeLessThan(0.05);
      }
    }
    const spec = pairCaseOf("apart-1e2");
    expect(pairOf(spec)).toEqual(pairOf(spec));
    expect(pairOf(spec, 1)).not.toEqual(pairOf(spec));
    expect(() => pairCaseOf("no-case")).toThrow(RangeError);
  });

  it("have a gap between the two polygons, with the same double from geo 0.4.4", () => {
    for (const shape of shapes) {
      for (const drill of DRILLS) {
        const [a, b] = pairOf({ shape, vertices: 100 }, drill);
        const km = distanceBetweenGeometriesKm(a, b);
        expect(km).toBeGreaterThan(50);
        expect(km).toBe(distanceBase(a, b));
      }
    }
  });
});

describe("the count of the work", () => {
  it("counts the calls of Math and puts the functions back, also after an error", () => {
    const { min } = Math;
    expect(countMath(() => Math.min(3, Math.abs(-2)))).toEqual({ calls: 2, result: 2 });
    const fails = (): number => {
      throw new Error("stop");
    };
    expect(() => countMath(fails)).toThrow("stop");
    expect(Math.min).toBe(min);
  });
});

describe("the ladder of geo", () => {
  it("is a valid rigor-ladder/1 with the rungs of 100, 1,000 and 10,000 vertices, and this test holds each rung", () => {
    expect(checkLadder(ladder)).toEqual([]);
    expect(ladder.dimensions.map((dimension) => dimension.name)).toEqual(["vertices"]);
    expect(ladder.rungs.map((rung) => rung.at["vertices"])).toEqual([100, 1_000, 10_000]);
    for (const rung of ladder.rungs) {
      expect(rung.locked).toBe(true);
      expect(path.resolve(root, rung.test)).toBe(fileURLToPath(import.meta.url));
    }
  });

  it("holds the work of each rung", () => {
    const records = recordsOf(distanceBetweenGeometriesKm, ladder.rungs);
    const verdict = ladderVerdict(ladder, records, { now });
    expect(verdict.failed, `${verdict.reason} ${JSON.stringify(records.map((record) => [record.rung, record.evidence]))}`).toBe(false);
    expect(verdict.next).toBeUndefined();
  }, 60_000);

  it("is red for the form with no index of geo 0.4.4", () => {
    const verdict = ladderVerdict(ladder, recordsOf(distanceBase, ladder.rungs.slice(0, 2)), { now });
    expect(verdict.failed).toBe(true);
    expect(verdict.held).toBeUndefined();
    expect(verdict.rungs.map((rung) => rung.outcome)).toEqual(["beyond", "beyond", "cannot decide"]);
  }, 120_000);
});

describe("the growth of the work", () => {
  it.each(shapes)("stays within its power for the shape %s", (shape) => {
    const verdict = growthOf(distanceBetweenGeometriesKm, shape, [100, 1_000, 10_000]);
    expect(verdict.steps).toHaveLength(2);
    expect(verdict.outcome, JSON.stringify(verdict)).toBe("within");
  }, 60_000);

  it.each(shapes)("is red for the form with no index of geo 0.4.4 and the shape %s", (shape) => {
    const verdict = growthOf(distanceBase, shape, [100, 1_000]);
    expect(verdict.outcome).toBe("beyond");
    // The form with no index examines each pair, so its power is approximately 2.
    expect(verdict.steps[0]?.exponent).toBeGreaterThan(1.8);
  }, 120_000);
});

/** This function starts one arm of the suite `distance` in a fresh process. */
async function armOf(geo: "base" | "head", id: string): Promise<{ readonly ms: number; readonly hash: string }> {
  const { stdout } = await promisify(execFile)(process.execPath, [path.join(here, "arm.ts"), "--suite", "distance", "--geo", geo, "--case", id]);
  return JSON.parse(stdout) as { ms: number; hash: string };
}

describe("the arms of the suite distance", () => {
  // The base examines 2e8 pairs on the case of 10,000 vertices. One such case starts in CI only: it gives the time of the form with no index.
  const cases = PAIR_CASES.map((spec) => spec.id).filter((id) => !id.endsWith("1e4") || (id === "apart-1e4" && process.env["CI"] !== undefined));
  it.each(cases)("give the same distance in head and in geo 0.4.4 on %s", async (id) => {
    const base = await armOf("base", id);
    const head = await armOf("head", id);
    expect(head.hash).toBe(base.hash);
    console.log(`distance ${id}: geo 0.4.4 ${base.ms.toFixed(1)} ms, head ${head.ms.toFixed(1)} ms (one run in a cold process)`);
  }, 240_000);
});
