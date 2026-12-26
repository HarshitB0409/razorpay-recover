import { useState, type Dispatch } from "react";
import type { Move } from "@/lib/agent";
import { PAID_UP_STUDENTS } from "@/lib/data";
import type { DemoAction, DemoState } from "@/lib/demo-state";
import { lakh } from "@/lib/format";
import { MOVES, MOVE_LABELS, WEEKS, buildPlan } from "@/lib/plan";
import { PlanRow } from "./PlanRow";
import { SettingsPanel } from "./SettingsPanel";
import { button } from "./ui";

export function WeeklyPlan({ state, dispatch }: { state: DemoState; dispatch: Dispatch<DemoAction> }) {
  const [filter, setFilter] = useState<Move | "all">("all");
  const { week, settings } = state;
  const rows = buildPlan(state.parents, state);
  const shown = filter === "all" ? rows : rows.filter((r) => r.planned.move === filter);
  const owing = rows.filter((r) => r.status !== "paid_in_cash");
  const overdue = owing.reduce((sum, r) => sum + r.parent.amountDue, 0);
  const approvable = shown.filter((r) => r.status === "waiting" && !r.error);
  const count = (status: string) => rows.filter((r) => r.status === status).length;
  const inCash = count("paid_in_cash");

  return (
    <>
      <h2 className="text-xl font-semibold">
        {lakh(overdue)} overdue across {owing.length} parents, week {week} of {WEEKS}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        The other {PAID_UP_STUDENTS} students are paid up. Only the moves you approve will happen.
      </p>

      <SettingsPanel state={state} dispatch={dispatch} />

      <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by move">
        {(["all", ...MOVES] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={filter === option}
            onClick={() => setFilter(option)}
            className={`rounded-full border px-3 py-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              filter === option
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {option === "all" ? "All" : MOVE_LABELS[option]}{" "}
            {option === "all" ? rows.length : rows.filter((r) => r.planned.move === option).length}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 pb-4">
        <p role="status" className="text-sm text-slate-700">
          {count("approved")} approved, {count("skipped")} skipped, {count("waiting")} waiting for you
          {inCash > 0 && `, ${inCash} paid in cash`}
        </p>
        <button
          type="button"
          className={button.primary}
          disabled={approvable.length === 0}
          onClick={() => dispatch({ type: "approve", ids: approvable.map((r) => r.parent.id) })}
        >
          {filter === "all" ? `Approve all ${approvable.length}` : `Approve ${approvable.length} shown`}
        </button>
      </div>

      <ul>
        {shown.map((row) => (
          <PlanRow key={row.parent.id} row={row} week={week} settings={settings} dispatch={dispatch} />
        ))}
      </ul>
      {shown.length === 0 && <p className="py-6 text-sm text-slate-600">No parents have this move right now.</p>}
    </>
  );
}
