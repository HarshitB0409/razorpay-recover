export const SEED = 20261228;

/**
 * The run the demo plays: the one closest to the average of the 500, with the agent's plan approved
 * as proposed. Found by findTypicalSeed in runs.ts; a test fails if it stops being the right one.
 */
export const CHART_SEED = 20261425;

/** Small seeded generator (mulberry32): the same seed always gives the same numbers. */
export function createRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
