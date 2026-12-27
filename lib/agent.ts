import { addDays, addMonths, dayOfMonth, daysBetween } from "./dates";
import { ordinal, rupees, shortDate } from "./format";
import {
  findPaymentWindow,
  monthsOfHistory,
  monthsPaidInParts,
  promptPayments,
  type PaymentWindow,
} from "./history";
import type { Flag, Parent } from "./types";

// Simple rules stand in for the model in this demo.

/** A split the parent has started paying. `amountDue` is then the part still owed. */
export interface AgreedSplit {
  week: number;
  paid: number;
  restBy: string;
}

/** What the agent is allowed to see. The behaviour type is left out. */
export type AgentParent = Omit<Parent, "type"> & { agreedSplit?: AgreedSplit };

export function toAgentParent(parent: Parent): AgentParent {
  const visible: Partial<Parent> = { ...parent };
  delete visible.type;
  return visible as AgentParent;
}

export interface AgentContext {
  /** The Monday the plan is made. */
  today: string;
  minFirstPayment: number;
  /** Parent ids. */
  doNotContact: readonly string[];
  paidInCash: readonly string[];
}

export interface Message {
  channel: "WhatsApp" | "SMS";
  language: Parent["language"];
  hour: number;
}

export interface SplitTerms {
  firstAmount: number;
  restAmount: number;
  restBy: string;
}

export type Proposal = { rule: 1 | 2 | 3 | 4 | 5 | 6 | "agreed_split"; reason: string } & (
  | { move: "stop" }
  | { move: "wait"; until: string }
  | { move: "owner_calls" }
  | { move: "split"; message: Message; split: SplitTerms }
  | { move: "remind"; message: Message }
);

export type Move = Proposal["move"];

export const STANDARD_HOUR = 11;
export const MIN_HISTORY_MONTHS = 3;
/** A payment window further off than this counts as next month's, not one to wait for. */
const MAX_WAIT_DAYS = 14;
/** The rest of a split is due on the 15th, unless that is closer than this. */
const MIN_DAYS_FOR_REST = 7;

const FLAG_REASONS: Record<Flag, string> = {
  dispute: "Fee is in dispute",
  wrong_number: "Wrong number on file",
  opted_out: "Opted out of messages",
};

/** Checks the rules in order and stops at the first match. */
export function proposeMove(parent: AgentParent, context: AgentContext): Proposal {
  const { today } = context;
  const { history, amountDue, currentReminders } = parent;
  const message: Message = {
    channel: parent.whatsappOptIn ? "WhatsApp" : "SMS",
    language: parent.language,
    hour: STANDARD_HOUR,
  };

  // 1. Never contact these parents.
  const stopReason = findStopReason(parent, context);
  if (stopReason) return { rule: 1, move: "stop", reason: stopReason };

  // Not one of the spec's rules: a parent who has paid the first part gets until the agreed date.
  if (parent.agreedSplit) {
    const { paid, restBy } = parent.agreedSplit;
    const soFar = `Paid ${rupees(paid)} of the split`;
    return today <= restBy
      ? { rule: "agreed_split", move: "wait", until: restBy, reason: `${soFar}; the rest is due by ${shortDate(restBy)}` }
      : { rule: "agreed_split", move: "remind", reason: `${soFar}, but the rest was due by ${shortDate(restBy)}`, message };
  }

  // 2. Too little history to judge.
  if (monthsOfHistory(history) < MIN_HISTORY_MONTHS) {
    return { rule: 2, move: "remind", reason: "Not enough history", message };
  }

  // 3. A payday habit whose days are still to come.
  const window = findPaymentWindow(history);
  const windowStart = window && nextWindowStart(window, today);
  if (window && windowStart && daysBetween(today, windowStart) <= MAX_WAIT_DAYS) {
    // Once the window has opened, wait for its last day instead of a start that has passed.
    const isOpen = windowStart <= today;
    const day = ordinal(isOpen ? window.endDay : window.startDay);
    return {
      rule: 3,
      move: "wait",
      until: isOpen ? addDays(windowStart, window.endDay - window.startDay) : windowStart,
      reason: `Paid on the ${windowLabel(window)} for ${window.matches} months, so wait until ${isOpen ? `those days end on the ${day}` : `the ${day}`}`,
    };
  }

  // 4. Large, old and unanswered: a person should call.
  const daysOverdue = daysBetween(parent.dueDate, today);
  if (daysOverdue >= 45 && amountDue >= 20_000 && currentReminders.sent >= 3) {
    return {
      rule: 4,
      move: "owner_calls",
      reason: `${daysOverdue} days overdue, ${rupees(amountDue)} owed, ${currentReminders.sent} reminders ignored`,
    };
  }

  // 5. The full amount looks like the problem.
  const partMonths = monthsPaidInParts(history, parent.monthlyFee);
  if (partMonths > 0 || currentReminders.sent >= 3) {
    const split = splitTerms(amountDue, context);
    if (split) {
      return {
        rule: 5,
        move: "split",
        reason:
          partMonths > 0
            ? `Paid in parts in ${partMonths} of the last ${monthsOfHistory(history)} months`
            : `Ignored ${currentReminders.sent} reminders for the full amount`,
        message,
        split,
      };
    }
  }

  // 6. Everyone else.
  return { rule: 6, move: "remind", reason: reminderReason(parent, window), message };
}

function findStopReason(parent: AgentParent, context: AgentContext): string | null {
  if (parent.flags.length > 0) return FLAG_REASONS[parent.flags[0]];
  if (context.paidInCash.includes(parent.id)) return "Paid in cash";
  if (context.doNotContact.includes(parent.id)) return "On your do-not-contact list";
  return null;
}

/** Start of this month's window if it isn't over yet, otherwise next month's. */
function nextWindowStart(window: PaymentWindow, today: string): string {
  const firstOfMonth = `${today.slice(0, 8)}01`;
  const month = dayOfMonth(today) <= window.endDay ? firstOfMonth : addMonths(firstOfMonth, 1);
  return addDays(month, window.startDay - 1);
}

/** Half now, never below the owner's minimum. Null if the minimum leaves nothing to split. */
function splitTerms(amountDue: number, context: AgentContext): SplitTerms | null {
  const firstAmount = Math.max(Math.ceil(amountDue / 2), context.minFirstPayment);
  if (firstAmount >= amountDue) return null;
  return splitWith(firstAmount, amountDue, context.today);
}

export function splitWith(firstAmount: number, amountDue: number, today: string): SplitTerms {
  let restBy = `${today.slice(0, 8)}15`;
  while (daysBetween(today, restBy) < MIN_DAYS_FOR_REST) restBy = addMonths(restBy, 1);
  return { firstAmount, restAmount: amountDue - firstAmount, restBy };
}

function reminderReason(parent: AgentParent, window: PaymentWindow | null): string {
  if (window) return `Usually pays on the ${windowLabel(window)}, but hasn't this time`;
  const { prompt, reminded } = promptPayments(parent.history);
  if (reminded > 0 && prompt / reminded > 0.5) {
    return `Paid within 3 days of a reminder in ${prompt} of ${reminded} months`;
  }
  return "No clear pattern, so a reminder is the simplest next step";
}

function windowLabel({ startDay, endDay }: PaymentWindow): string {
  return `${ordinal(startDay)} to ${ordinal(endDay)}`;
}
