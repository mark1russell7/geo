/**
 * This module counts the work of a function without a clock: the calls of the functions of `Math`. The count of one input
 * is the same on each computer, so a gate on it has no noise. A test on it can run in each check of a request.
 *
 * The distance functions of geo use `Math` for each position and each edge that they examine. A haversine value uses
 * `Math.sin`, and a test of two boxes uses `Math.min`. Thus the count grows as the pairs of a position and an edge
 * that the function examines.
 *
 * @packageDocumentation
 */

type MathFunction = (...values: number[]) => number;

/**
 * This function calls `run` and gives its result, with the count of the calls of the functions of `Math` in it. It puts
 * the functions of `Math` back at the end, also after an error. The run must be synchronous.
 */
export function countMath<T>(run: () => T): { readonly calls: number; readonly result: T } {
  const math = Math as unknown as Record<string, MathFunction>;
  const own = Object.getOwnPropertyNames(Math).flatMap((name): [string, MathFunction][] => (typeof math[name] === "function" ? [[name, math[name]]] : []));
  let calls = 0;
  try {
    for (const [name, original] of own) {
      math[name] = (...values) => {
        calls += 1;
        return original(...values);
      };
    }
    return { result: run(), calls };
  } finally {
    for (const [name, original] of own) math[name] = original;
  }
}
