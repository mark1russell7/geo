/**
 * The bench of `@mark1russell7/geo`. Its suites:
 *
 * - `simplify` times `simplifyRegions` (roadmap item R14).
 * - `locate` times `pointLocator` (roadmap item R10).
 * - `buffer` times `bufferKm` (roadmap item R16).
 * - `distance` times `distanceBetweenGeometriesKm` (roadmap item R22).
 *
 * This entry gives the seeded inputs of the cases, the suites and the
 * report of a run, so the tests can hold them. The scripts `src/bench.ts` and `src/arm.ts` start the run.
 *
 * @packageDocumentation
 */

export { CASES, caseOf, type MapSpec, mapOf, positionCount, TOLERANCE_KM } from "./map.ts";
export { LOCATE_CASES, locateCaseOf, type LocateSpec, placesOf, polygonOf, positionsOf, type Shape } from "./shapes.ts";
export {
  BUFFER_CASES,
  type BufferShape,
  type BufferSpec,
  bufferCaseOf,
  bufferGeometryOf,
  classesOf,
  expectedClasses,
  type SampleClasses,
  samplesOf,
} from "./buffers.ts";
export { PAIR_CASES, pairCaseOf, pairOf, type PairShape, type PairSpec } from "./pairs.ts";
export { countMath } from "./work.ts";
export { BUFFER, type BudgetClaim, DISTANCE, type GrowthClaim, LOCATE, SIMPLIFY, type Suite, type SuiteBase, type SuiteId, SUITES, suiteOf } from "./suites.ts";
export {
  addBudgetRounds,
  type AddedRounds,
  addRounds,
  type BudgetRead,
  budgetRead,
  type BudgetRounds,
  budgetRounds,
  type CaseRow,
  type HashLine,
  markdown,
  type MeasureRounds,
  NO_ROUNDS,
  type Pairs,
  type Read,
  type Report,
  report,
  speedFaults,
  speedReads,
} from "./report.ts";
