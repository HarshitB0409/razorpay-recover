// Dates are "YYYY-MM-DD" strings handled in UTC, so results don't depend on the viewer's timezone.
const DAY_MS = 86_400_000;

export const TODAY = "2026-12-28";

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10));
}

/** Same day of the month, `months` later (or earlier if negative). Use days 1 to 28 only. */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, day)).toISOString().slice(0, 10);
}
