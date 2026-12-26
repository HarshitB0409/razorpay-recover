import type { Dispatch } from "react";
import { isFinished, type DemoAction, type DemoState } from "@/lib/demo-state";
import { shortDate } from "@/lib/format";
import { WEEKS, buildPlan, weekEnd, weekStart } from "@/lib/plan";
import { paymentLine } from "@/lib/story";
import { button } from "./ui";

export function ControlBar({
  state,
  dispatch,
}: {
  state: DemoState;
  dispatch: Dispatch<DemoAction>;
}) {
  const { week, isPaused, run } = state;
  const finished = isFinished(state);
  const waiting = finished
    ? 0
    : buildPlan(state.parents, state).filter((r) => r.status === "waiting").length;
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <p className="mr-auto text-sm text-slate-700">
          {finished ? (
            <span className="font-semibold">All {WEEKS} weeks have run</span>
          ) : (
            <>
              <span className="font-semibold">
                Week {week} of {WEEKS}
              </span>
              , {shortDate(weekStart(week))} to {shortDate(weekEnd(week))}
            </>
          )}
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={isPaused}
          disabled={finished}
          onClick={() => dispatch({ type: "set_paused", isPaused: !isPaused })}
          className="flex items-center gap-2 rounded-md text-sm font-medium text-slate-800 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          Pause agent
          <span
            aria-hidden
            className={`flex h-6 w-11 items-center rounded-full p-0.5 ${isPaused ? "justify-end bg-red-700" : "bg-slate-300"}`}
          >
            <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
          </span>
        </button>
        {waiting > 0 && !isPaused && (
          <p className="text-sm text-slate-600">
            {waiting} not approved, so {waiting === 1 ? "it" : "they"} won&apos;t happen
          </p>
        )}
        <button type="button" className={button.secondary} onClick={() => dispatch({ type: "reset" })}>
          Reset demo
        </button>
        <button type="button" className={button.primary} disabled={isPaused || finished} onClick={() => dispatch({ type: "run_week" })}>
          Run week {Math.min(week, WEEKS)}
        </button>
      </div>
      {isPaused && (
        <p role="status" className="mt-3 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-900">
          Agent paused, nothing will be sent
        </p>
      )}
      {run && (
        <p role="status" className="mt-3 rounded-md bg-slate-100 px-4 py-2 text-sm text-slate-900">
          <span className="font-semibold">Week {week - 1} done.</span> {paymentLine(run, week - 1)}
        </p>
      )}
    </>
  );
}
