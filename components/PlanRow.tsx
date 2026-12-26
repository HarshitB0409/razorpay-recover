import { useState, type Dispatch } from "react";
import type { Move } from "@/lib/agent";
import { daysBetween } from "@/lib/dates";
import type { DemoAction } from "@/lib/demo-state";
import { hourLabel, rupees, shortDate } from "@/lib/format";
import { MOVE_LABELS, weekStart, type PlanRow as Row } from "@/lib/plan";
import type { Settings } from "@/lib/settings";
import { MoveEditor } from "./MoveEditor";
import { button } from "./ui";

const MOVE_COLOURS: Record<Move, string> = {
  remind: "bg-blue-100 text-blue-900",
  wait: "bg-slate-200 text-slate-800",
  split: "bg-violet-100 text-violet-900",
  owner_calls: "bg-amber-100 text-amber-950",
  stop: "bg-red-100 text-red-900",
};

export function PlanRow({
  row,
  week,
  settings,
  dispatch,
}: {
  row: Row;
  week: number;
  settings: Settings;
  dispatch: Dispatch<DemoAction>;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const { parent, planned, status } = row;
  const id = parent.id;

  return (
    <li className="border-b border-slate-200 py-4">
      <div className="grid gap-x-6 gap-y-3 lg:grid-cols-[11rem_7rem_1fr_auto] lg:items-start">
        <div>
          <p className="font-medium">{parent.parent}</p>
          <p className="text-sm text-slate-600">
            {parent.student}, {parent.batch}
          </p>
        </div>
        <div className="flex items-baseline gap-2 lg:block">
          <p className="font-medium tabular-nums">{rupees(parent.amountDue)}</p>
          <p className="text-sm text-slate-600">{daysBetween(parent.dueDate, weekStart(week))} days overdue</p>
        </div>
        <div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={`rounded px-2 py-0.5 text-sm font-medium ${MOVE_COLOURS[planned.move]}`}>
              {MOVE_LABELS[planned.move]}
            </span>
            <span className="text-sm text-slate-700">{describe(row)}</span>
          </p>
          <p className="mt-1.5 text-sm text-slate-600">{row.reason}</p>
          {row.error && (
            <p role="alert" className="mt-1.5 text-sm font-medium text-red-700">
              {row.error} Edit this row before approving it.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:w-[22.5rem] lg:justify-end">
          {status === "paid_in_cash" ? (
            <>
              <span className="text-sm font-medium text-green-800">Paid in cash</span>
              <button type="button" className={button.quiet} onClick={() => dispatch({ type: "undo_paid_in_cash", id })}>
                Undo
              </button>
            </>
          ) : (
            <>
              {status === "waiting" ? (
                <>
                  <button
                    type="button"
                    className={button.primary}
                    disabled={row.error !== null}
                    onClick={() => dispatch({ type: "approve", ids: [id] })}
                  >
                    Approve
                  </button>
                  <button type="button" className={button.secondary} onClick={() => dispatch({ type: "skip", id })}>
                    Skip
                  </button>
                </>
              ) : (
                <>
                  <span className={`text-sm font-medium ${status === "approved" ? "text-green-800" : "text-slate-600"}`}>
                    {status === "approved" ? "Approved" : "Skipped"}
                  </span>
                  <button type="button" className={button.quiet} onClick={() => dispatch({ type: "undo_decision", id })}>
                    Undo
                  </button>
                </>
              )}
              <button
                type="button"
                className={button.secondary}
                disabled={!row.canEdit}
                title={row.canEdit ? undefined : "This parent can't be contacted, so the move stays on Stop"}
                aria-expanded={isEditing && row.canEdit}
                onClick={() => setIsEditing(!isEditing)}
              >
                Edit
              </button>
              <button
                type="button"
                className={button.secondary}
                onClick={() => {
                  setIsEditing(false);
                  dispatch({ type: "mark_paid_in_cash", id });
                }}
              >
                Mark paid in cash
              </button>
            </>
          )}
          {row.isEdited && (
            <button type="button" className={button.quiet} onClick={() => dispatch({ type: "undo_edit", id })}>
              Use the agent&apos;s move
            </button>
          )}
        </div>
      </div>
      {isEditing && row.canEdit && (
        <MoveEditor
          row={row}
          week={week}
          settings={settings}
          onCancel={() => setIsEditing(false)}
          onSave={(edit) => {
            dispatch({ type: "edit", id, edit });
            setIsEditing(false);
          }}
        />
      )}
    </li>
  );
}

function describe({ planned, isStandardReminder }: Row): string {
  const { move, date, message, split } = planned;
  if (move === "stop") return "No messages";
  if (move === "wait") return `Until ${shortDate(date!)}`;
  if (move === "owner_calls") return `Call on ${shortDate(date!)}`;
  const sending = `${message!.channel} in ${message!.language}, ${shortDate(date!)} at ${hourLabel(message!.hour)}`;
  if (split) {
    return `${rupees(split.firstAmount)} now, ${rupees(split.restAmount)} by ${shortDate(split.restBy)}. ${sending}`;
  }
  return isStandardReminder ? `Standard reminder. ${sending}` : sending;
}
