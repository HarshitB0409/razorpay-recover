import { dayOfMonth, daysBetween } from "./dates";
import type { Payment } from "./types";

export interface PaymentWindow {
  startDay: number;
  endDay: number;
  matches: number;
}

/** The 3-day window of the month holding at least 3 of the last 4 payments, if there is one. */
export function findPaymentWindow(history: Payment[]): PaymentWindow | null {
  const days = [...history]
    .sort((a, b) => a.paidDate.localeCompare(b.paidDate))
    .slice(-4)
    .map((p) => dayOfMonth(p.paidDate));
  let best: PaymentWindow | null = null;
  for (const startDay of [...new Set(days)].sort((a, b) => a - b)) {
    const matches = days.filter((d) => d >= startDay && d <= startDay + 2).length;
    if (matches >= 3 && matches > (best?.matches ?? 0)) {
      best = { startDay, endDay: startDay + 2, matches };
    }
  }
  return best;
}

/** The centre's standard rule: reminders this many days after the due date. */
export const REMINDER_DAYS = [3, 7, 10];

export function monthsOfHistory(history: Payment[]): number {
  return new Set(history.map((p) => p.month)).size;
}

export function monthsPaidInParts(history: Payment[], monthlyFee: number): number {
  return new Set(history.filter((p) => p.amountPaid < monthlyFee).map((p) => p.month)).size;
}

/** Months where the payment came within 3 days of the last reminder, out of months with one. */
export function promptPayments(history: Payment[]): { prompt: number; reminded: number } {
  const reminded = history.filter((p) => p.remindersSent > 0);
  const prompt = reminded.filter((p) => {
    const lastReminder = REMINDER_DAYS[Math.min(p.remindersSent, REMINDER_DAYS.length) - 1];
    return daysBetween(p.dueDate, p.paidDate) - lastReminder <= 3;
  });
  return { prompt: prompt.length, reminded: reminded.length };
}

/** The hour this parent opened messages most often. The earlier hour wins a tie. */
export function usualOpenHour(history: Payment[]): number | null {
  const counts = new Map<number, number>();
  for (const { hourOpened } of history) {
    if (hourOpened !== null) counts.set(hourOpened, (counts.get(hourOpened) ?? 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return ranked[0]?.[0] ?? null;
}

/** The day of the month this parent paid on most often. */
export function usualPayday(history: Payment[]): number {
  const counts = new Map<number, number>();
  for (const { paidDate } of history) {
    const day = dayOfMonth(paidDate);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}
