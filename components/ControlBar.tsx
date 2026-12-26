import type { Dispatch } from "react";
import type { DemoAction, DemoState } from "@/lib/demo-state";
import { shortDate } from "@/lib/format";
import { WEEKS, weekEnd, weekStart } from "@/lib/plan";
import { button } from "./ui";

export function ControlBar({
  state,
  dispatch,
  onRunWeek,
}: {
  state: DemoState;
  dispatch: Dispatch<DemoAction>;
  onRunWeek: () => void;
}) {
  const { week, isPaused } = state;
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <p className="mr-auto text-sm text-slate-700">
          <span className="font-semibold">
            Week {week} of {WEEKS}
          </span>
          , {shortDate(weekStart(week))} to {shortDate(weekEnd(week))}
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={isPaused}
          onClick={() => dispatch({ type: "set_paused", isPaused: !isPaused })}
          className="flex items-center gap-2 rounded-md text-sm font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          Pause agent
          <span
            aria-hidden
            className={`flex h-6 w-11 items-center rounded-full p-0.5 ${isPaused ? "justify-end bg-red-700" : "bg-slate-300"}`}
          >
            <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
          </span>
        </button>
        <button type="button" className={button.secondary} onClick={() => dispatch({ type: "reset" })}>
          Reset demo
        </button>
        <button type="button" className={button.primary} disabled={isPaused} onClick={onRunWeek}>
          Run week {week}
        </button>
      </div>
      {isPaused && (
        <p role="status" className="mt-3 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-900">
          Agent paused, nothing will be sent
        </p>
      )}
    </>
  );
}
