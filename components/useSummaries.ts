import { useEffect, useState } from "react";
import type { Assumptions } from "@/lib/assumptions";
import { PARENTS } from "@/lib/data";
import { summariseRuns, type RunSummary } from "@/lib/runs";
import type { WeekPolicy } from "@/lib/simulate";

const keyOf = (a: Assumptions) => `${a.splitAcceptance}|${a.reminderResponse}`;

/**
 * 500-run summaries for each set of assumptions asked for, first come first.
 * They are worked out one at a time between frames, so dragging a slider stays smooth.
 */
export function useSummaries(policies: WeekPolicy[], wanted: Assumptions[]) {
  const [done, setDone] = useState<{ policies: WeekPolicy[]; byKey: Record<string, RunSummary> }>({
    policies,
    byKey: {},
  });
  const byKey = done.policies === policies ? done.byKey : {};
  const next = wanted.find((a) => !byKey[keyOf(a)]);
  const nextKey = next && keyOf(next);

  useEffect(() => {
    if (!nextKey) return;
    const [splitAcceptance, reminderResponse] = nextKey.split("|").map(Number);
    const timer = setTimeout(() => {
      const summary = summariseRuns(PARENTS, policies, { splitAcceptance, reminderResponse });
      setDone((old) => ({
        policies,
        byKey: { ...(old.policies === policies ? old.byKey : {}), [nextKey]: summary },
      }));
    }, 0);
    return () => clearTimeout(timer);
  }, [policies, nextKey]);

  return (assumptions: Assumptions): RunSummary | undefined => byKey[keyOf(assumptions)];
}
