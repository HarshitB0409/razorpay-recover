import { dayOfMonth } from "./dates";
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
