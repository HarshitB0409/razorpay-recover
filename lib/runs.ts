import type { Assumptions } from "./assumptions";
import { WEEKS } from "./plan";
import { SEED } from "./random";
import { simulate, type RowCache, type WeekPolicy } from "./simulate";
import type { Parent } from "./types";

export const RUN_COUNT = 500;

export const SLIDER_VALUES = Array.from({ length: 11 }, (_, i) => (10 + 5 * i) / 100);

export interface RunSummary {
  /** Agent minus standard at week 4, in points of recovery. */
  averageGap: number;
  /** Share of runs where the agent recovered more. A tie is not a win. */
  winRate: number;
  /** 10th and 90th percentile of the rupees collected by week 4. */
  low: number;
  high: number;
  /** Average opt-outs over the 4 weeks. */
  agentOptOuts: number;
  standardOptOuts: number;
  /** The gap in every run, smallest first. */
  gaps: number[];
}

/** The 500 runs use other seeds than the one on the chart. */
export function summariseRuns(
  parents: Parent[],
  policies: WeekPolicy[],
  assumptions: Assumptions,
  cache: RowCache = new Map(),
): RunSummary {
  const collected: number[] = [];
  const gaps: number[] = [];
  let wins = 0;
  let agentOptOuts = 0;
  let standardOptOuts = 0;
  const add = (total: number, n: number) => total + n;
  for (let i = 1; i <= RUN_COUNT; i++) {
    const run = simulate(parents, policies, assumptions, SEED + i, cache);
    const gap = run.agentPercent[WEEKS - 1] - run.standardPercent[WEEKS - 1];
    gaps.push(gap);
    if (gap > 1e-9) wins++;
    collected.push(run.collected[WEEKS - 1]);
    agentOptOuts += run.agentOptOuts.reduce(add, 0);
    standardOptOuts += run.standardOptOuts.reduce(add, 0);
  }
  collected.sort((a, b) => a - b);
  gaps.sort((a, b) => a - b);
  return {
    averageGap: gaps.reduce(add, 0) / RUN_COUNT,
    winRate: wins / RUN_COUNT,
    low: percentile(collected, 0.1),
    high: percentile(collected, 0.9),
    agentOptOuts: agentOptOuts / RUN_COUNT,
    standardOptOuts: standardOptOuts / RUN_COUNT,
    gaps,
  };
}

function percentile(sorted: number[], share: number): number {
  const position = share * (sorted.length - 1);
  const below = Math.floor(position);
  const above = Math.ceil(position);
  return Math.round(sorted[below] + (sorted[above] - sorted[below]) * (position - below));
}

/** The average gap at every slider value, with the other slider left where it is. */
export function sweep(
  parents: Parent[],
  policies: WeekPolicy[],
  assumptions: Assumptions,
  moved: keyof Assumptions,
): { value: number; averageGap: number }[] {
  const cache: RowCache = new Map();
  return SLIDER_VALUES.map((value) => ({
    value,
    averageGap: summariseRuns(parents, policies, { ...assumptions, [moved]: value }, cache).averageGap,
  }));
}

/** Says where the average lead disappears across the slider's whole range. */
export function describeLead(points: { value: number; averageGap: number }[], name: string): string {
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  const ahead = points.filter((p) => p.averageGap > 0);
  if (ahead.length === points.length) return "The agent stays ahead across the whole range";
  if (ahead.length === 0) return "The agent is not ahead anywhere in this range";
  const lowest = ahead[0].value;
  if (points.every((p) => p.averageGap > 0 === p.value >= lowest)) {
    return `The agent's lead disappears below ${percent(lowest)} ${name}`;
  }
  const behind = points.filter((p) => p.averageGap <= 0).map((p) => percent(p.value));
  return `The agent is not ahead at ${behind.join(", ")} ${name}`;
}
