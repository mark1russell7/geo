/**
 * This module tells the four suites of the bench as data: the base of each suite, its cases and the claims of its
 * report.
 *
 * - The suite `simplify` (roadmap item R14) times `simplifyRegions` on the maps of `map.ts`. Its speed gate holds a
 *   budget and a growth.
 * - The suite `locate` (roadmap item R10) times the location of each place of a case of `shapes.ts`. The head uses
 *   `pointLocator`, and the base uses `locatePoint`. Its speed gate holds a budget and a growth.
 * - The suite `buffer` (roadmap item R16) times `bufferKm` on the cases of `buffers.ts`. Its speed gate holds a budget and
 *   a growth.
 * - The suite `distance` (roadmap item R22) times `distanceBetweenGeometriesKm` on the pairs of polygons of `pairs.ts`. Its
 *   speed gate holds a growth. The ladder `ladders/geo.json` holds the growth of the work.
 *
 * In each suite, a case with a different result in `head` and `base`, or with no result, fails the run.
 *
 * @packageDocumentation
 */

import { BUFFER_CASES } from "./buffers.ts";
import { CASES } from "./map.ts";
import { PAIR_CASES } from "./pairs.ts";
import { LOCATE_CASES } from "./shapes.ts";

/** The id of a suite. */
export type SuiteId = "simplify" | "locate" | "buffer" | "distance";

/** A claim of a budget: the median of the arm `head` on one case is at most the limit. */
export interface BudgetClaim {
  readonly case: string;
  /** The limit on the high end of the interval of the median of `head`, in milliseconds. */
  readonly limitMs: number;
  /** The largest difference of the medians of `head` and `head-copy`, in milliseconds. A larger one is too noisy. */
  readonly maxDifferenceMs: number;
}

/** A claim on the growth of the time of `head` for each 10 times more of a size. */
export interface GrowthClaim {
  /** The size of a case, or `undefined` for a case out of the claim. */
  readonly sizeOf: (id: string) => number | undefined;
  readonly maxGrowth: number;
  /** The sentence that tells the cases of the claim. */
  readonly describe: string;
}

/** The arm `base` of a suite: a version of `@mark1russell7/geo` from npm, by its alias in `package.json`. */
export interface SuiteBase {
  readonly module: "geo-base" | "geo-buffer-base";
  readonly version: string;
}

/** A suite of the bench. */
export interface Suite {
  readonly id: SuiteId;
  /** The title of the report. */
  readonly title: string;
  readonly base: SuiteBase;
  readonly cases: readonly string[];
  readonly budget?: BudgetClaim;
  readonly growth: GrowthClaim;
  /** `true` when a speed claim that is not `within` fails the run. With `false`, the report only reads the claims. */
  readonly enforced: boolean;
  /** The case of the CPU profile of `head`. */
  readonly profileCase: string;
}

/**
 * The suite of R14. The limits are the worst high ends of 5 CI runs plus their spread, from run 43779851312:
 *
 * - The budget: 287.5 ms plus 71.8 ms gives 360 ms. The target of the alerts project for one state is 500 ms.
 * - The difference of the two arms of `head`: 6.7 ms plus 4.9 ms, rounded up to 12 ms.
 * - The growth: 10.19 plus 1.81 gives 12. A cost that grows as n log n gives approximately 12.
 */
export const SIMPLIFY: Suite = {
  id: "simplify",
  title: "The bench of simplifyRegions (R14)",
  base: { module: "geo-base", version: "0.3.1" },
  cases: CASES.map((spec) => spec.id),
  budget: { case: "tx-552-325k", limitMs: 360, maxDifferenceMs: 12 },
  growth: {
    sizeOf: (id) => {
      const spec = CASES.find((entry) => entry.id === id);
      return spec !== undefined && spec.columns * spec.rows === 552 ? spec.positions : undefined;
    },
    maxGrowth: 12,
    describe: "the positions of the 552 regions",
  },
  enforced: true,
  profileCase: "tx-552-325k",
};

/**
 * The suite of R10. The limits are the worst high ends of 5 CI runs plus their spread. The runs are 43830188869,
 * 43843439775, 43849286887, 43862267058 and 43877513514, on the same code of `pointLocator`:
 *
 * - The budget: 58.7 ms plus 26.8 ms gives 86 ms. `locatePoint` of geo 0.3.1 takes 30 s to 60 s on this case.
 * - The difference of the two arms of `head`: 1.55 ms plus 1.07 ms, rounded up to 3 ms.
 * - The growth for each 10 times more vertices of the coasts with 10,000 places: 2.38 plus 0.71 gives 3.1. A cost that
 *   grows as the vertices gives 10.
 */
export const LOCATE: Suite = {
  id: "locate",
  title: "The bench of pointLocator (R10)",
  base: { module: "geo-base", version: "0.3.1" },
  cases: LOCATE_CASES.map((spec) => spec.id),
  budget: { case: "coast-1e5-1e4", limitMs: 86, maxDifferenceMs: 3 },
  growth: {
    sizeOf: (id) => {
      const spec = LOCATE_CASES.find((entry) => entry.id === id);
      return spec !== undefined && spec.shape === "coast" && spec.places === 10_000 ? spec.vertices : undefined;
    },
    maxGrowth: 3.1,
    describe: "the vertices of the coasts with 10,000 places",
  },
  enforced: true,
  profileCase: "coast-1e5-1e4",
};

/**
 * The suite of R16. Its base is geo 0.4.4, the last version before the faster buffer. The limits are the worst high ends
 * of 13 CI runs on the same code plus their spread. The runs are from 2026-12-13 to 2026-12-21, on 4 models of CPU: the
 * medians of the budget case are from 465 ms to 921 ms.
 *
 * - The budget: the worst high end is 964.8 ms, from an AMD EPYC 7763. Its spread over the 6 runs of that model is
 *   113.7 ms. The sum is 1078.5 ms, rounded up to 1080 ms. The same case takes 1034 ms in geo 0.4.4 on an Intel Xeon 6975P.
 * - The difference of the two arms of `head`: the worst is 12.1 ms, and the spread of the 13 runs is 11.5 ms. The sum is
 *   rounded up to 24 ms.
 * - The growth: the worst high end of a step is 7.66, and the worst median is 5.72. A cost in proportion to the count of
 *   the cells gives 10, so the limit stays 10.
 *
 * The time of one case changes with the CPU model. The ratio of `head` to `base` does not change: it is from 0.35 to
 * 0.62 on each model. The budget is a limit for the slowest model of the runners.
 */
export const BUFFER: Suite = {
  id: "buffer",
  title: "The bench of bufferKm (R16)",
  base: { module: "geo-buffer-base", version: "0.4.4" },
  cases: BUFFER_CASES.map((spec) => spec.id),
  budget: { case: "coast-1e3-t0.3", limitMs: 1080, maxDifferenceMs: 24 },
  growth: {
    sizeOf: (id) => {
      const spec = BUFFER_CASES.find((entry) => entry.id === id);
      return spec !== undefined && spec.shape === "coast" && spec.vertices === 1_000 ? 1 / spec.toleranceKm : undefined;
    },
    maxGrowth: 10,
    describe: "one coast over 3 tolerances, as the length of the boundary over the tolerance",
  },
  enforced: true,
  profileCase: "coast-1e3-t0.3",
};

/**
 * The suite of R22. Its base is geo 0.4.4, which has the form with no index: it examines each pair of a position and an
 * edge. Its growth is approximately 100 for each 10 times more vertices of the two polygons.
 *
 * - The growth: 15.8 is 10 to the power 1.2. This limit is a claim on the power and not on a time. A cost that grows as
 *   n log n gives less. A cost that grows as n x n gives approximately 100.
 * - The reads of the first 4 CI runs, on 3 models of CPU: the worst high end of a step of `head` is 4.76. The steps of
 *   `base` are the arm that is slower on purpose: 20 for the first step and 90 for the second. The runs are 52508036076,
 *   52515367065, 52543292356 and 52548715396.
 * - The suite has no budget at this time. A limit of a time needs 5 CI runs or more. The test of the ladder holds the
 *   growth of the count of the work, which has no noise.
 */
export const DISTANCE: Suite = {
  id: "distance",
  title: "The bench of distanceBetweenGeometriesKm (R22)",
  base: { module: "geo-buffer-base", version: "0.4.4" },
  cases: PAIR_CASES.map((spec) => spec.id),
  growth: {
    sizeOf: (id) => {
      const spec = PAIR_CASES.find((entry) => entry.id === id);
      return spec?.shape === "apart" ? spec.vertices : undefined;
    },
    maxGrowth: 15.8,
    describe: "the vertices of each of two coasts side by side",
  },
  enforced: true,
  profileCase: "apart-1e4",
};

/** The suites, by id. */
export const SUITES: Readonly<Record<SuiteId, Suite>> = { simplify: SIMPLIFY, locate: LOCATE, buffer: BUFFER, distance: DISTANCE };

/** This function gives the suite with the id, or a `RangeError`. */
export function suiteOf(id: string): Suite {
  if (Object.hasOwn(SUITES, id)) return SUITES[id as SuiteId];
  throw new RangeError(`There is no suite ${id}. The suites: ${Object.keys(SUITES).join(", ")}`);
}
