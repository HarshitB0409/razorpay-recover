import { STANDARD_HOUR } from "./agent";
import { hourLabel, rupees } from "./format";
import { usualOpenHour } from "./history";
import type { OwnerEdit } from "./plan";
import type { RunResult } from "./simulate";

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function listNames(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** What went out in a week, for the activity log. */
export function activityLine(run: RunResult, week: number): string {
  const { rows, acted } = run.weeks[week - 1];
  const moves = rows.filter((r) => acted.includes(r.parent.id)).map((r) => r.planned.move);
  const count = (move: string) => moves.filter((m) => m === move).length;
  return `Sent ${plural(count("remind"), "reminder")} and ${plural(count("split"), "split offer")}. The owner made ${plural(count("owner_calls"), "call")}.`;
}

/** Who paid in a week. */
export function paymentLine(run: RunResult, week: number): string {
  const { rows, payments, optOuts } = run.weeks[week - 1];
  const nameOf = (id: string) => rows.find((r) => r.parent.id === id)!.parent.parent;
  const total = payments.reduce((sum, p) => sum + p.amount, 0);
  const took = payments.filter((p) => p.kind === "split_first").map((p) => nameOf(p.id));
  const parts = [
    payments.length === 0
      ? "Nobody paid."
      : `${plural(payments.length, "parent")} paid ${rupees(total)}.`,
  ];
  if (took.length > 0) parts.push(`${listNames(took)} took the split offer.`);
  if (optOuts.length > 0) parts.push(`${listNames(optOuts.map(nameOf))} opted out.`);
  return parts.join(" ");
}

/** One line on what the agent learned or changed in a week. */
export function learningLine(
  run: RunResult,
  week: number,
  edits: Record<string, OwnerEdit>,
): string {
  const { rows, acted } = run.weeks[week - 1];
  const active = rows.filter((r) => acted.includes(r.parent.id));
  const parts: string[] = [];

  if (week === 1) {
    parts.push(
      `Every message went at ${hourLabel(STANDARD_HOUR)}. From week 2, the agent uses the hour each parent opened past messages.`,
    );
  }

  const alreadyMoved = new Set(
    run.weeks.slice(0, week - 1).flatMap((w) =>
      w.rows.filter((r) => r.usesLearnedHour && w.acted.includes(r.parent.id)).map((r) => r.parent.id),
    ),
  );
  const moved = active.filter((r) => r.usesLearnedHour && !alreadyMoved.has(r.parent.id));
  if (moved.length > 0) {
    const hours = [...new Set(moved.map((r) => r.planned.message!.hour))].sort((a, b) => a - b);
    const groups = hours.map(
      (h) => `${moved.filter((r) => r.planned.message!.hour === h).length} at ${hourLabel(h)}`,
    );
    const shifted = moved.filter(
      (r) => usualOpenHour(r.parent.history) !== r.planned.message!.hour,
    ).length;
    const who = moved.length === 1 ? "this parent" : "these parents";
    const allShifted = shifted === moved.length;
    parts.push(
      hours.length === 1 && allShifted
        ? `Moved ${plural(moved.length, "message")} to ${hourLabel(hours[0])}, the closest hour outside your quiet hours to when ${who} opened past messages.`
        : hours.length === 1
        ? `Moved ${plural(moved.length, "message")} to ${hourLabel(hours[0])}, when ${who} opened past messages.`
        : `Moved ${plural(moved.length, "message")} to when ${who} opened past messages: ${listNames(groups)}.`,
    );
    if (shifted > 0 && !(hours.length === 1 && allShifted)) {
      parts.push(
        `For ${shifted} of them, that hour is in your quiet hours, so the agent used the closest allowed one.`,
      );
    }
  }

  const missedPayday = active.filter(
    (r) => r.planned.move === "remind" && r.reason.startsWith("Usually pays on the") && isNew(r.parent.id),
  );
  if (missedPayday.length > 0) {
    parts.push(
      `${plural(missedPayday.length, "parent")} missed their usual payday, so the agent stopped waiting and sent a reminder.`,
    );
  }

  const switched = active.filter((r) => r.planned.move === "split" && r.reason.startsWith("Ignored"));
  if (switched.length > 0) {
    parts.push(`Switched ${listNames(switched.map((r) => r.parent.parent))} to a split after 3 ignored reminders.`);
  }

  const kept = active.filter((r) => r.isEdited && edits[r.parent.id]?.week < week);
  if (kept.length > 0) {
    parts.push(`Kept your choice for ${listNames(kept.map((r) => r.parent.parent))}.`);
  }

  return parts.length > 0 ? parts.join(" ") : "Nothing new this week.";

  function isNew(id: string): boolean {
    const before = run.weeks[week - 2]?.rows.find((r) => r.parent.id === id);
    return before?.planned.move === "wait";
  }
}
