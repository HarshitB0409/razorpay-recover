import {
  STANDARD_HOUR,
  MIN_HISTORY_MONTHS,
  proposeMove,
  splitWith,
  type AgentParent,
  type Message,
  type Move,
  type Proposal,
  type SplitTerms,
} from "./agent";
import { TODAY, addDays } from "./dates";
import { rupees, shortDate } from "./format";
import { monthsOfHistory, usualOpenHour } from "./history";
import { nearestAllowedHour, type Settings } from "./settings";

export const WEEKS = 4;

export const MOVE_LABELS: Record<Move, string> = {
  remind: "Remind now",
  wait: "Wait",
  split: "Offer a split",
  owner_calls: "Owner calls",
  stop: "Stop",
};

export const MOVES = Object.keys(MOVE_LABELS) as Move[];

export function weekStart(week: number): string {
  return addDays(TODAY, 7 * (week - 1));
}

export function weekEnd(week: number): string {
  return addDays(weekStart(week), 6);
}

/** The owner's own choice for a parent. It stays in place in later weeks. */
export interface OwnerEdit {
  week: number;
  move: Move;
  /** Wait: the day waiting ends. Other moves: the day to act, in the week of the edit. */
  date: string | null;
  firstAmount: number | null;
}

/** `terms` records what was approved, so a later change needs a fresh approval. */
export type Decision = { status: "approved"; terms: string } | { status: "skipped" };

export interface PlanInputs {
  week: number;
  settings: Settings;
  paidInCash: string[];
  edits: Record<string, OwnerEdit>;
  decisions: Record<string, Decision>;
}

export interface PlannedMove {
  move: Move;
  /** Wait: the day waiting ends. Stop: null. Other moves: the day to act. */
  date: string | null;
  message: Message | null;
  split: SplitTerms | null;
}

export interface PlanRow {
  parent: AgentParent;
  planned: PlannedMove;
  reason: string;
  agentMove: Move;
  isStandardReminder: boolean;
  isEdited: boolean;
  /** False for parents nobody may message. */
  canEdit: boolean;
  /** Set when the row can't be approved. */
  error: string | null;
  status: "waiting" | "approved" | "skipped" | "paid_in_cash";
  /** True when the message goes at the hour this parent usually opens them. */
  usesLearnedHour: boolean;
}

export function buildPlan(parents: AgentParent[], inputs: PlanInputs): PlanRow[] {
  return parents.map((parent) => buildRow(parent, inputs));
}

export function buildRow(parent: AgentParent, inputs: PlanInputs): PlanRow {
  const { week, settings, paidInCash } = inputs;
  const today = weekStart(week);
  const proposal = proposeMove(parent, {
    today,
    minFirstPayment: settings.minFirstPayment,
    doNotContact: settings.doNotContact,
    paidInCash,
  });

  // Rule 1 beats the owner's edit, so an edit can never message an opted-out parent.
  const canEdit = proposal.rule !== 1;
  const edit = canEdit ? activeEdit(inputs.edits[parent.id], parent, week) : undefined;
  const planned = edit ? applyEdit(edit, parent, week) : fromProposal(proposal, today);
  // Week 1 uses the standard hour. After that, the hour this parent opens messages most.
  const learnedHour =
    week > 1 && monthsOfHistory(parent.history) >= MIN_HISTORY_MONTHS
      ? usualOpenHour(parent.history)
      : null;
  if (planned.message) {
    planned.message = {
      ...planned.message,
      hour: nearestAllowedHour(learnedHour ?? planned.message.hour, settings),
    };
  }
  const error = planned.split
    ? splitError(planned.split.firstAmount, parent.amountDue, settings.minFirstPayment)
    : null;

  return {
    parent,
    planned,
    reason: edit ? editReason(edit, proposal) : proposal.reason,
    agentMove: proposal.move,
    isStandardReminder: !edit && proposal.rule === 2,
    isEdited: edit !== undefined,
    canEdit,
    error,
    status: paidInCash.includes(parent.id)
      ? "paid_in_cash"
      : statusOf(inputs.decisions[parent.id], planned, error),
    usesLearnedHour: planned.message !== null && learnedHour !== null,
  };
}

function statusOf(decision: Decision | undefined, planned: PlannedMove, error: string | null) {
  if (decision?.status === "skipped") return "skipped";
  if (decision?.status === "approved" && !error && decision.terms === termsOf(planned)) {
    return "approved";
  }
  return "waiting";
}

export function termsOf(planned: PlannedMove): string {
  return JSON.stringify(planned);
}

/** A wait the owner set ends on its date, and a started split replaces what came before it. */
function activeEdit(
  edit: OwnerEdit | undefined,
  parent: AgentParent,
  week: number,
): OwnerEdit | undefined {
  if (!edit) return undefined;
  if (edit.move === "wait" && edit.week < week && edit.date! <= weekStart(week)) return undefined;
  if (parent.agreedSplit && edit.week <= parent.agreedSplit.week) return undefined;
  return edit;
}

function fromProposal(proposal: Proposal, today: string): PlannedMove {
  return {
    move: proposal.move,
    date: proposal.move === "stop" ? null : proposal.move === "wait" ? proposal.until : today,
    message: "message" in proposal ? proposal.message : null,
    split: proposal.move === "split" ? proposal.split : null,
  };
}

function applyEdit(edit: OwnerEdit, parent: AgentParent, week: number): PlannedMove {
  const today = weekStart(week);
  const sendsMessage = edit.move === "remind" || edit.move === "split";
  return {
    move: edit.move,
    date:
      edit.move === "stop" ? null : edit.move === "wait" || edit.week === week ? edit.date : today,
    message: sendsMessage
      ? {
          channel: parent.whatsappOptIn ? "WhatsApp" : "SMS",
          language: parent.language,
          hour: STANDARD_HOUR,
        }
      : null,
    split: edit.move === "split" ? splitWith(edit.firstAmount!, parent.amountDue, today) : null,
  };
}

function editReason(edit: OwnerEdit, proposal: Proposal): string {
  const agentView = `${MOVE_LABELS[proposal.move]}: ${proposal.reason}`;
  return edit.move === proposal.move
    ? `You changed the details. Agent's reason: ${proposal.reason}`
    : `Your choice. The agent suggested ${agentView}`;
}

export function splitError(first: number, amountDue: number, minimum: number): string | null {
  if (!Number.isInteger(first) || first <= 0) return "Enter the first payment in whole rupees.";
  if (first < minimum) {
    return `${rupees(first)} is below your minimum first payment of ${rupees(minimum)}.`;
  }
  if (first >= amountDue) {
    return `The first payment must be less than the ${rupees(amountDue)} due.`;
  }
  return null;
}

export function editError(edit: OwnerEdit, parent: AgentParent, settings: Settings): string | null {
  const start = weekStart(edit.week);
  const end = edit.move === "wait" ? weekEnd(WEEKS) : weekEnd(edit.week);
  const earliest = edit.move === "wait" ? addDays(start, 1) : start;
  if (edit.move !== "stop" && (!edit.date || edit.date < earliest || edit.date > end)) {
    return `Choose a date from ${shortDate(earliest)} to ${shortDate(end)}.`;
  }
  return edit.move === "split"
    ? splitError(edit.firstAmount ?? 0, parent.amountDue, settings.minFirstPayment)
    : null;
}
