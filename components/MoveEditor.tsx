import { useState } from "react";
import type { Move } from "@/lib/agent";
import { addDays } from "@/lib/dates";
import {
  MOVES,
  MOVE_LABELS,
  WEEKS,
  editError,
  weekEnd,
  weekStart,
  type OwnerEdit,
  type PlanRow,
} from "@/lib/plan";
import type { Settings } from "@/lib/settings";
import { button, field } from "./ui";

const DATE_LABELS: Record<Exclude<Move, "stop">, string> = {
  remind: "Send on",
  split: "Send on",
  owner_calls: "Call on",
  wait: "Wait until",
};

export function MoveEditor({
  row,
  week,
  settings,
  onSave,
  onCancel,
}: {
  row: PlanRow;
  week: number;
  settings: Settings;
  onSave: (edit: OwnerEdit) => void;
  onCancel: () => void;
}) {
  const { parent, planned } = row;
  const [move, setMove] = useState<Move>(planned.move);
  // Start from a date that can be saved: the agent's own wait can end today or after the demo.
  const [date, setDate] = useState(() => {
    if (planned.move !== "wait") return planned.date ?? weekStart(week);
    const tomorrow = addDays(weekStart(week), 1);
    const end = weekEnd(WEEKS);
    if (planned.date! < tomorrow) return tomorrow;
    return planned.date! > end ? end : planned.date!;
  });
  const [firstAmount, setFirstAmount] = useState(
    String(planned.split?.firstAmount ?? Math.max(Math.ceil(parent.amountDue / 2), settings.minFirstPayment)),
  );

  const edit: OwnerEdit = {
    week,
    move,
    date: move === "stop" ? null : date,
    firstAmount: move === "split" ? Number(firstAmount) : null,
  };
  const error = editError(edit, parent, settings);
  const errorId = `edit-error-${parent.id}`;

  function changeMove(next: Move) {
    // A wait ends on a later day, while every other move happens this week.
    if ((next === "wait") !== (move === "wait")) {
      setDate(next === "wait" ? addDays(weekStart(week), 7) : weekStart(week));
    }
    setMove(next);
  }

  return (
    <form
      className="mt-3 rounded-md bg-slate-50 p-4"
      aria-label={`Change the move for ${parent.parent}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!error) onSave(edit);
      }}
    >
      <div className="flex flex-wrap items-end gap-4">
        <label className="grid gap-1 text-sm font-medium">
          Move
          <select autoFocus className={field} value={move} onChange={(e) => changeMove(e.target.value as Move)}>
            {MOVES.map((m) => (
              <option key={m} value={m}>
                {MOVE_LABELS[m]}
              </option>
            ))}
          </select>
        </label>
        {move !== "stop" && (
          <label className="grid gap-1 text-sm font-medium">
            {DATE_LABELS[move]}
            <input
              type="date"
              className={field}
              value={date}
              min={move === "wait" ? addDays(weekStart(week), 1) : weekStart(week)}
              max={move === "wait" ? weekEnd(WEEKS) : weekEnd(week)}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        )}
        {move === "split" && (
          <label className="grid gap-1 text-sm font-medium">
            First payment (₹)
            <input
              inputMode="numeric"
              className={`${field} w-32`}
              value={firstAmount}
              aria-invalid={error !== null}
              aria-describedby={error ? errorId : undefined}
              onChange={(e) => setFirstAmount(e.target.value.trim())}
            />
          </label>
        )}
        <div className="flex gap-2">
          <button type="submit" className={button.primary} disabled={error !== null}>
            Save and approve
          </button>
          <button type="button" className={button.secondary} onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
