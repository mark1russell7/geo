import { type Polygon, type Position, simplifyRegions } from "@mark1russell7/geo";
import { classifySegments } from "@mark1russell7/predicates";
import { gateRecord, gateRecordMargin } from "@mark1russell7/rigor-bench";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { simplifyRegions as simplifyBase } from "geo-base";
import { describe, expect, it } from "vitest";
import {
  addBudgetRounds,
  addRounds,
  BUFFER,
  budgetRead,
  budgetRounds,
  caseOf,
  DISTANCE,
  type HashLine,
  LOCATE,
  mapOf,
  markdown,
  NO_ROUNDS,
  type Pairs,
  positionCount,
  report,
  SIMPLIFY,
  speedFaults,
  speedReads,
  type Suite,
  suiteOf,
  TOLERANCE_KM,
} from "./index.ts";

const key = (position: Position): string => `${position[0]},${position[1]}`;

/** The edges of all rings, each as its two ends. */
function edgesOf(regions: readonly Polygon[]): [Position, Position][] {
  return regions.flatMap((region) =>
    region.coordinates.flatMap((ring) => ring.slice(1).map((position, index): [Position, Position] => [ring[index] as Position, position])),
  );
}

/** The twice signed area of a ring in the plane of the longitudes. It is more than 0 for a counterclockwise ring. */
function signedArea(ring: readonly Position[]): number {
  let sum = 0;
  for (let index = 0; index + 1 < ring.length; index += 1) {
    const a = ring[index] as Position;
    const b = ring[index + 1] as Position;
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum;
}

describe("the maps of the cases", () => {
  it("are the same for the same case", () => {
    expect(canonicalHash(mapOf(caseOf("grid-30-1e3")))).toBe(canonicalHash(mapOf(caseOf("grid-30-1e3"))));
  });

  it("refuses a case that does not exist", () => {
    expect(() => caseOf("no-case")).toThrow(RangeError);
  });

  it.each(["grid-30-1e3", "grid-100-1e4", "grid-552-1e5"])("%s has one region for each cell and the target count of positions within 2 %%", (id) => {
    const spec = caseOf(id);
    const regions = mapOf(spec);
    expect(regions).toHaveLength(spec.columns * spec.rows);
    expect(Math.abs(positionCount(regions) - spec.positions) / spec.positions).toBeLessThan(0.02);
  });

  it("closes each ring counterclockwise, with values of 6 decimals", () => {
    for (const region of mapOf(caseOf("grid-100-1e4"))) {
      const ring = region.coordinates[0] as readonly Position[];
      expect(key(ring[0] as Position)).toBe(key(ring[ring.length - 1] as Position));
      expect(signedArea(ring)).toBeGreaterThan(0);
      for (const [x, y] of ring) {
        expect(Math.round(x * 1e6) / 1e6).toBe(x);
        expect(Math.round(y * 1e6) / 1e6).toBe(y);
      }
    }
  });

  it("shares each inner border: each edge comes one time in each direction at most, and an inner edge comes in both", () => {
    const counts = new Map<string, number>();
    for (const [a, b] of edgesOf(mapOf(caseOf("grid-100-1e4")))) {
      const directed = `${key(a)} ${key(b)}`;
      counts.set(directed, (counts.get(directed) ?? 0) + 1);
    }
    let both = 0;
    for (const [directed, count] of counts) {
      expect(count).toBe(1);
      const [a, b] = directed.split(" ");
      if (counts.has(`${b} ${a}`)) both += 1;
    }
    // About 2 of each 3 positions are on inner borders, so most edges come in both directions.
    expect(both / counts.size).toBeGreaterThan(0.5);
  });

  it("has no two edges that meet at a point other than a shared end", () => {
    const unique = new Map<string, [Position, Position]>();
    for (const [a, b] of edgesOf(mapOf(caseOf("grid-100-1e4")))) {
      const [low, high] = key(a) < key(b) ? [a, b] : [b, a];
      unique.set(`${key(low)} ${key(high)}`, [low, high]);
    }
    const edges = [...unique.values()].sort((p, q) => Math.min(p[0][0], p[1][0]) - Math.min(q[0][0], q[1][0]));
    let pairs = 0;
    let bad = 0;
    for (let s = 0; s < edges.length; s += 1) {
      const [a, b] = edges[s] as [Position, Position];
      const right = Math.max(a[0], b[0]);
      for (let t = s + 1; t < edges.length; t += 1) {
        const [c, d] = edges[t] as [Position, Position];
        if (Math.min(c[0], d[0]) > right) break;
        if (Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) continue;
        pairs += 1;
        const { relation } = classifySegments(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]);
        const shared = key(a) === key(c) || key(a) === key(d) || key(b) === key(c) || key(b) === key(d);
        if (relation !== "disjoint" && !(relation === "touch" && shared)) bad += 1;
      }
    }
    expect(pairs).toBeGreaterThan(0);
    expect(bad).toBe(0);
  });

  it("gives the same result with geo 0.3.1 and with the head of geo on the small case", () => {
    const regions = mapOf(caseOf("grid-30-1e3"));
    const head = simplifyRegions(regions, TOLERANCE_KM);
    expect(canonicalHash(head)).toBe(canonicalHash(simplifyBase(regions, TOLERANCE_KM)));
    // The simplification removes positions, so the bench measures real work.
    expect(positionCount(head as Polygon[])).toBeLessThan(positionCount(regions));
  });
});

/** The records of a fake run: `rounds` rounds of each case, with the time `ms(case, round)` for each arm. */
function fakePairs(cases: readonly string[], rounds: number, ms: (arm: string, id: string, round: number) => number): Pairs {
  const pair = (b: string) =>
    cases.flatMap((id) =>
      Array.from({ length: rounds }, (_, round) => ({ case: id, round, first: round % 2 === 0 ? ("a" as const) : ("b" as const), a: ms("base", id, round), b: ms(b, id, round) })),
    );
  return { head: pair("head"), "head-copy": pair("head-copy"), "base~aa": pair("base") };
}

describe("the report", () => {
  const sizes: Record<string, number> = { "grid-30-1e3": 1, "grid-100-1e4": 10, "grid-552-1e5": 100, "tx-552-325k": 325, "grid-552-1e6": 1000 };
  const all = Object.keys(sizes);
  const hashes: HashLine[] = all.flatMap((id) => [
    { arm: "base", case: id, hash: "h" },
    { arm: "head", case: id, hash: id === "grid-30-1e3" ? "other" : "h" },
  ]);

  it("reads a head 10 times faster than the base, within the budget, with a linear growth", () => {
    const noise = (round: number): number => 1 + ((round * 7) % 5) / 1000;
    const pairs = fakePairs(all, 7, (arm, id, round) => (sizes[id] as number) * noise(round) * (arm === "base" ? 20 : 1));
    const result = report(pairs, hashes, SIMPLIFY);
    expect(result.cases).toHaveLength(5);
    expect(result.cases.find((row) => row.case === "tx-552-325k")?.ratio).toBeCloseTo(0.05, 2);
    expect(result.time.outcome).toBe("faster");
    expect(result.budget.outcome).toBe("within");
    // A quiet run decides at the first look of 6 rounds, so the bench adds no rounds.
    expect(result.budget.more).toBe(0);
    expect(result.budget.cases[0]?.rounds).toBe(6);
    expect(result.growth.outcome).toBe("within");
    expect(result.growth.steps.map((step) => step.exponent)).toEqual(result.growth.steps.map(() => expect.closeTo(1, 1)));
    expect(result.cases.find((row) => row.case === "grid-30-1e3")?.sameResult).toBe(false);
    expect(result.cases.find((row) => row.case === SIMPLIFY.budget?.case)?.sameResult).toBe(true);
    expect(markdown(result, SIMPLIFY)).toContain("| tx-552-325k | 7 |");
  });

  it("reads the base over the budget", () => {
    const pairs = fakePairs(all, 7, (_, id, round) => (sizes[id] as number) * 25 * (1 + (round % 3) / 1000));
    expect(report(pairs, hashes, SIMPLIFY).budget.outcome).toBe("beyond");
  });

  it("passes the speed gate only when the budget and the growth are within", () => {
    const fast = report(fakePairs(all, 7, (_, id, round) => (sizes[id] as number) * (1 + (round % 3) / 1000)), hashes, SIMPLIFY);
    expect(speedFaults(fast, all, SIMPLIFY)).toEqual([]);
    const slow = report(fakePairs(all, 7, (_, id, round) => (sizes[id] as number) * 25 * (1 + (round % 3) / 1000)), hashes, SIMPLIFY);
    expect(speedFaults(slow, all, SIMPLIFY)).toEqual([expect.stringContaining('The budget of tx-552-325k is "beyond".')]);
    const noisy = { budget: { outcome: "cannot decide" as const, reason: "", cases: [], more: 0 }, growth: { outcome: "cannot decide" as const, reason: "", steps: [] } };
    expect(speedFaults(noisy, all, SIMPLIFY)).toHaveLength(2);
    expect(speedFaults(noisy, ["grid-30-1e3"], SIMPLIFY)).toEqual([]);
  });

  it("gives the budget and the growth as the cases of a gate record, with their values and limits", () => {
    const run = (factor: number) => report(fakePairs(all, 7, (_, id, round) => (sizes[id] as number) * factor * (1 + (round % 3) / 1000)), hashes, SIMPLIFY);
    const record = (cases: ReturnType<typeof speedReads>) => gateRecord({ gate: "bench-simplify", enforced: true, at: "2026-12-22T00:00:00Z", cases });
    const fast = record(speedReads(run(1), all, SIMPLIFY));
    expect(fast).toMatchObject({
      outcome: "pass",
      cases: [
        { case: "budget of tx-552-325k", outcome: "within", value: expect.closeTo(325, 0), limit: SIMPLIFY.budget?.limitMs, unit: "ms" },
        { case: "growth", outcome: "within", value: expect.closeTo(10, 0), limit: SIMPLIFY.growth.maxGrowth, unit: "ratio" },
      ],
    });
    expect(gateRecordMargin(fast)).toBeGreaterThan(0);
    const slow = record(speedReads(run(25), all, SIMPLIFY));
    expect(slow.outcome).toBe("block");
    expect(gateRecordMargin(slow)).toBeLessThan(0);
    // A run with no rounds of the budget has a no-read with no value, and a run of 1 size has no growth.
    const none = { budget: { outcome: "no read" as const, reason: "", cases: [], more: 0 }, growth: { outcome: "no read" as const, reason: "", steps: [] } };
    expect(record(speedReads(none, ["tx-552-325k"], SIMPLIFY))).toMatchObject({ outcome: "no read", cases: [{ case: "budget of tx-552-325k", outcome: "no read" }] });
  });

  it("gives no read for a run with too few cases", () => {
    const result = report(fakePairs(["grid-30-1e3"], 7, () => 5), [], SIMPLIFY);
    expect(result.time.outcome).toBe("no read");
    expect(result.budget.outcome).toBe("no read");
    expect(result.growth.outcome).toBe("no read");
    expect(result.cases[0]?.sameResult).toBeUndefined();
  });
});

/** A suite with no budget: it has the cases of `locate`. */
const { budget: _budget, ...WITHOUT_BUDGET } = LOCATE;
const NO_BUDGET: Suite = WITHOUT_BUDGET;

describe("the suites", () => {
  it("gives each suite by its id, and refuses an id that does not exist", () => {
    expect(suiteOf("simplify")).toBe(SIMPLIFY);
    expect(suiteOf("locate")).toBe(LOCATE);
    expect(suiteOf("buffer")).toBe(BUFFER);
    expect(suiteOf("distance")).toBe(DISTANCE);
    expect(() => suiteOf("toString")).toThrow(RangeError);
    expect(() => suiteOf("no-suite")).toThrow(RangeError);
  });

  it("reads the suite of R16 against geo 0.4.4, with the growth of one coast over 3 tolerances", () => {
    expect(BUFFER.enforced).toBe(true);
    expect(BUFFER.budget).toEqual({ case: "coast-1e3-t0.3", limitMs: 1080, maxDifferenceMs: 24 });
    expect(BUFFER.growth.maxGrowth).toBe(10);
    expect(BUFFER.cases).toContain(BUFFER.budget?.case);
    expect(BUFFER.base).toEqual({ module: "geo-buffer-base", version: "0.4.4" });
    expect(SIMPLIFY.base).toEqual({ module: "geo-base", version: "0.3.1" });
    expect(BUFFER.cases).toContain(BUFFER.profileCase);
    expect(BUFFER.cases.filter((id) => BUFFER.growth.sizeOf(id) !== undefined)).toEqual(["coast-1e3-t3", "coast-1e3-t1", "coast-1e3-t0.3"]);
    // A time in proportion to (1 / tolerance) ** 0.8 gives a growth of approximately 6.3 for each 10 times less tolerance.
    const sizes: Record<string, number> = { "coast-1e3-t3": 1 / 3, "coast-1e3-t1": 1, "coast-1e3-t0.3": 1 / 0.3, "coast-1e5-t1": 5, "line-2e3-t1": 2, "points-100-t1": 0.5 };
    const pairs = fakePairs(BUFFER.cases, 7, (arm, id, round) => 100 * (sizes[id] as number) ** 0.8 * (1 + ((round * 7) % 5) / 1000) * (arm === "base" ? 2 : 1));
    const result = report(pairs, [], BUFFER);
    expect(result.budget.outcome).toBe("within");
    expect(result.growth.steps).toHaveLength(2);
    expect(result.growth.steps.map((step) => step.exponent)).toEqual([expect.closeTo(0.8, 1), expect.closeTo(0.8, 1)]);
    expect(result.growth.outcome).toBe("within");
    expect(result.time.outcome).toBe("faster");
    expect(speedFaults(result, BUFFER.cases, BUFFER)).toEqual([]);
    const text = markdown(result, BUFFER);
    expect(text).toContain("| Case | Rounds | base (geo 0.4.4) ms | head ms |");
    expect(text).toContain("The speed gate holds the budget and the growth.");
    expect(text).toContain("- Budget (coast-1e3-t0.3, median of head at most 1080 ms, looks at 6, 12 and 24 rounds): **within**.");
  });

  it("fails the gate of R16 when the time of head on the budget case is above 1080 ms", () => {
    const sizes: Record<string, number> = { "coast-1e3-t3": 1 / 3, "coast-1e3-t1": 1, "coast-1e3-t0.3": 1 / 0.3, "coast-1e5-t1": 5, "line-2e3-t1": 2, "points-100-t1": 0.5 };
    // The base is 1.8 times slower than head, as in the CI runs. The head of the budget case takes 580 ms, or 1200 ms in the slow run.
    const timeOf = (budgetMs: number) => (arm: string, id: string, round: number) => {
      const head = (budgetMs * (sizes[id] as number) ** 0.8) / (1 / 0.3) ** 0.8;
      return head * (1 + ((round * 7) % 5) / 1000) * (arm === "base" || arm === "base~aa" ? 1.8 : 1);
    };
    const good = report(fakePairs(BUFFER.cases, 7, timeOf(580)), [], BUFFER);
    expect(speedFaults(good, BUFFER.cases, BUFFER)).toEqual([]);
    const slow = report(fakePairs(BUFFER.cases, 7, timeOf(1200)), [], BUFFER);
    expect(slow.budget.outcome).toBe("beyond");
    expect(speedFaults(slow, BUFFER.cases, BUFFER)).toEqual([expect.stringContaining('The budget of coast-1e3-t0.3 is "beyond".')]);
  });

  it("holds the growth of R22: a square growth is beyond, and a growth of n log n is within", () => {
    expect(DISTANCE.enforced).toBe(true);
    expect(DISTANCE.growth.maxGrowth).toBe(15.8);
    expect(DISTANCE.budget).toBeUndefined();
    expect(DISTANCE.base).toEqual({ module: "geo-buffer-base", version: "0.4.4" });
    expect(DISTANCE.cases).toContain(DISTANCE.profileCase);
    expect(DISTANCE.cases.map((id) => DISTANCE.growth.sizeOf(id))).toEqual([100, 1_000, 10_000, undefined, undefined]);
    const sizeOf = (id: string): number => DISTANCE.growth.sizeOf(id) ?? 1_000;
    const run = (cost: (n: number) => number) => report(fakePairs(DISTANCE.cases, 7, (_, id, round) => cost(sizeOf(id)) * (1 + ((round * 7) % 5) / 1000)), [], DISTANCE);
    const good = run((n) => n * Math.log(n));
    expect(good.growth.outcome).toBe("within");
    expect(speedFaults(good, DISTANCE.cases, DISTANCE)).toEqual([]);
    const square = run((n) => n * n);
    expect(square.growth.outcome).toBe("beyond");
    expect(speedFaults(square, DISTANCE.cases, DISTANCE)).toEqual([expect.stringContaining('The growth is "beyond".')]);
    expect(markdown(good, DISTANCE)).toContain("## The bench of distanceBetweenGeometriesKm (R22)");
    expect(markdown(good, DISTANCE)).toContain("The speed gate holds the growth.");
  });

  it("reads the times of a CI run of R22: the index is within, and the form of geo 0.4.4 is beyond", () => {
    // The medians in milliseconds of the CI run 52508036076.
    const index: Record<string, number> = { "apart-1e2": 3, "apart-1e3": 7.3, "apart-1e4": 30.1, "nested-1e3": 17.2, "nested-1e4": 72.5 };
    const plain: Record<string, number> = { "apart-1e2": 8.4, "apart-1e3": 173.1, "apart-1e4": 15_774.1, "nested-1e3": 104.6, "nested-1e4": 8609 };
    const read = (times: Record<string, number>) => speedFaults(report(fakePairs(DISTANCE.cases, 7, (_, id, round) => (times[id] as number) * (1 + ((round * 7) % 5) / 100)), [], DISTANCE), DISTANCE.cases, DISTANCE);
    expect(read(index)).toEqual([]);
    expect(read(plain)).toEqual([expect.stringContaining('The growth is "beyond".')]);
  });

  it("keeps the limits of the gate of R14", () => {
    expect(SIMPLIFY.enforced).toBe(true);
    expect(SIMPLIFY.budget).toEqual({ case: "tx-552-325k", limitMs: 360, maxDifferenceMs: 12 });
    expect(SIMPLIFY.growth.maxGrowth).toBe(12);
    expect(SIMPLIFY.cases.filter((id) => SIMPLIFY.growth.sizeOf(id) !== undefined)).toEqual(["grid-552-1e5", "tx-552-325k", "grid-552-1e6"]);
  });

  it("keeps the limits of the gate of R10, and the growth of the coasts with 10,000 places", () => {
    expect(LOCATE.enforced).toBe(true);
    expect(LOCATE.budget).toEqual({ case: "coast-1e5-1e4", limitMs: 86, maxDifferenceMs: 3 });
    expect(LOCATE.growth.maxGrowth).toBe(3.1);
    expect(LOCATE.cases.map((id) => LOCATE.growth.sizeOf(id))).toEqual([1_000, 10_000, 100_000, undefined, undefined, undefined]);
    // The times are near the CI benches: a growth of approximately 1.8 for each 10 times more vertices.
    const sizes: Record<string, number> = { "coast-1e3-1e4": 10, "coast-1e4-1e4": 18, "coast-1e5-1e4": 33, "coast-1e6-1e2": 125, "star-1e5-1e3": 400, "parts-552-1e5-1e3": 26 };
    const pairs = fakePairs(LOCATE.cases, 7, (_, id, round) => (sizes[id] as number) * (1 + ((round * 7) % 5) / 1000));
    const hashes: HashLine[] = LOCATE.cases.flatMap((id) => [
      { arm: "base", case: id, hash: "h" },
      { arm: "head", case: id, hash: "h" },
    ]);
    const result = report(pairs, hashes, LOCATE);
    expect(result.suite).toBe("locate");
    expect(result.budget.outcome).toBe("within");
    expect(result.growth.outcome).toBe("within");
    expect(result.growth.steps).toHaveLength(2);
    expect(speedFaults(result, LOCATE.cases, LOCATE)).toEqual([]);
    const text = markdown(result, LOCATE);
    expect(text).toContain("## The bench of pointLocator (R10)");
    expect(text).toContain("The speed gate holds the budget and the growth.");
    expect(text).toContain("- Budget (coast-1e5-1e4, median of head at most 86 ms, looks at 6, 12 and 24 rounds): **within**.");
  });

  describe("the looks of the budget", () => {
    const sizes: Record<string, number> = { "coast-1e3-1e4": 10, "coast-1e4-1e4": 18, "coast-1e5-1e4": 33, "coast-1e6-1e2": 125, "star-1e5-1e3": 400, "parts-552-1e5-1e3": 26 };
    // The rounds 2 to 5 of head-copy on the case of the budget are slow, as on a runner with a load. The A/A difference
    // of the first look is 12 ms, above the limit of 3 ms.
    const pairs = fakePairs(LOCATE.cases, 7, (arm, id, round) =>
      id === "coast-1e5-1e4" && arm === "head-copy" && round >= 2 && round <= 5 ? 45 : (sizes[id] as number),
    );
    const quiet = (from: number, count: number, copyMs = 33) =>
      Array.from({ length: count }, (_, index) => ({ case: "coast-1e5-1e4", round: from + index, first: "a" as const, a: 33, b: copyMs }));

    it("asks for 5 more rounds when the first look is noisy", () => {
      const result = report(pairs, [], LOCATE);
      expect(result.budget.outcome).toBe("cannot decide");
      expect(result.budget.reason).toContain("the A/A difference is above 3");
      expect(result.budget.more).toBe(5);
      expect(speedFaults(result, LOCATE.cases, LOCATE)).toEqual([expect.stringContaining('The budget of coast-1e5-1e4 is "cannot decide".')]);
    });

    it("decides at 12 rounds when the added rounds are quiet", () => {
      const result = report(pairs, [], LOCATE, addRounds(NO_ROUNDS, quiet(7, 5)));
      expect(result.budget.outcome).toBe("within");
      expect(result.budget.more).toBe(0);
      expect(result.budget.cases[0]?.rounds).toBe(12);
      expect(speedFaults(result, LOCATE.cases, LOCATE)).toEqual([]);
    });

    it("stops at 24 rounds with no outcome when each look is noisy, and the gate does not pass", () => {
      const twelve = addRounds(NO_ROUNDS, quiet(7, 5, 45));
      const own = budgetRounds(pairs, LOCATE);
      expect(budgetRead({ head: [...own.head, ...twelve.head], copy: [...own.copy, ...twelve.copy] }, LOCATE).more).toBe(12);
      const result = report(pairs, [], LOCATE, addRounds(twelve, quiet(12, 12, 45)));
      expect(result.budget.outcome).toBe("cannot decide");
      expect(result.budget.more).toBe(0);
      expect(result.budget.cases[0]?.rounds).toBe(24);
      expect(speedFaults(result, LOCATE.cases, LOCATE)).toHaveLength(1);
    });

    it("gives no read and asks for no rounds for a suite with no budget", () => {
      expect(budgetRounds(pairs, NO_BUDGET)).toEqual(NO_ROUNDS);
      expect(budgetRead(NO_ROUNDS, NO_BUDGET)).toEqual({ outcome: "no read", reason: "The suite has no budget.", cases: [], more: 0 });
    });

    // The fake measure records each ask, and gives the rounds of `copyMs` for head-copy.
    const measure = (copyMs: number) => {
      const asks: [string, number, number][] = [];
      const run = async (id: string, rounds: number, from: number) => {
        asks.push([id, rounds, from]);
        return quiet(from, rounds, copyMs);
      };
      return { asks, run };
    };

    it("adds 5 rounds from round 7, and the quiet look at 12 rounds decides", async () => {
      const fake = measure(33);
      const { records, added } = await addBudgetRounds(pairs, LOCATE, fake.run);
      expect(fake.asks).toEqual([["coast-1e5-1e4", 5, 7]]);
      expect(records.map((record) => record.round)).toEqual([7, 8, 9, 10, 11]);
      expect(report(pairs, [], LOCATE, added).budget.outcome).toBe("within");
    });

    it("adds rounds up to 24 when each look is noisy, and then stops", async () => {
      const fake = measure(45);
      const { records, added } = await addBudgetRounds(pairs, LOCATE, fake.run);
      expect(fake.asks).toEqual([
        ["coast-1e5-1e4", 5, 7],
        ["coast-1e5-1e4", 12, 12],
      ]);
      expect(records).toHaveLength(17);
      expect(report(pairs, [], LOCATE, added).budget).toMatchObject({ outcome: "cannot decide", more: 0 });
    });

    it("adds nothing when the run is quiet, when the measure skips, or when the suite has no budget", async () => {
      const quietPairs = fakePairs(LOCATE.cases, 7, (_arm, id) => sizes[id] as number);
      const fake = measure(33);
      expect(await addBudgetRounds(quietPairs, LOCATE, fake.run)).toEqual({ records: [], added: NO_ROUNDS });
      expect(await addBudgetRounds(pairs, NO_BUDGET, fake.run)).toEqual({ records: [], added: NO_ROUNDS });
      expect(fake.asks).toEqual([]);
      const skips: number[] = [];
      const none = await addBudgetRounds(pairs, LOCATE, async (_id, rounds) => (skips.push(rounds), []));
      expect(skips).toEqual([5]);
      expect(none).toEqual({ records: [], added: NO_ROUNDS });
    });
  });

  it("gives a fault of the growth of a linear locate, within the budget", () => {
    // The largest case is within the budget, so the growth gives the only fault. A growth of 10 is more than 3.1.
    const sizes: Record<string, number> = { "coast-1e3-1e4": 0.8, "coast-1e4-1e4": 8, "coast-1e5-1e4": 80 };
    const ids = Object.keys(sizes);
    const result = report(fakePairs(ids, 7, (_, id, round) => (sizes[id] as number) * (1 + (round % 3) / 1000)), [], LOCATE);
    expect(result.growth.outcome).toBe("beyond");
    expect(speedFaults(result, ids, LOCATE)).toEqual([expect.stringContaining('The growth is "beyond".')]);
  });
});
