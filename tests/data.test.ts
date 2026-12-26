import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TODAY, dayOfMonth, daysBetween } from "../lib/dates";
import { findPaymentWindow } from "../lib/history";
import type { Dataset, ParentType } from "../lib/types";
import { buildDataset, checkDataset } from "../scripts/generate-data";

const raw = readFileSync("data/parents.json", "utf8");
const data: Dataset = JSON.parse(raw);
const ofType = (type: ParentType) => data.parents.filter((p) => p.type === type);
const months = (type: ParentType) =>
  ofType(type).map((p) => new Set(p.history.map((h) => h.month)).size);

test("the saved file is exactly what the seed produces", () => {
  assert.deepEqual(data, buildDataset());
});

test("30 parents owe exactly Rs 3,80,000, in the spec's five groups", () => {
  checkDataset(data);
  const groups = (
    ["salary_day", "forgetful", "short_of_cash", "long_overdue", "do_not_contact"] as const
  ).map((t) => [ofType(t).length, ...new Set(ofType(t).map((p) => p.amountDue))]);
  assert.deepEqual(groups, [[8, 10000], [7, 10000], [6, 14000], [5, 22000], [4, 9000]]);
});

test("ids and names are unique", () => {
  for (const key of ["id", "parent", "student"] as const) {
    assert.equal(new Set(data.parents.map((p) => p[key])).size, 30, key);
  }
});

test("dates and reminder counts are consistent", () => {
  for (const p of data.parents) {
    assert.equal(p.daysOverdue, daysBetween(p.dueDate, TODAY), p.id);
    for (const h of p.history) {
      assert.ok(h.paidDate >= h.dueDate && h.paidDate < TODAY, `${p.id} ${h.month}`);
      assert.ok(h.remindersOpened <= h.remindersSent, `${p.id} ${h.month}`);
      assert.equal(h.hourOpened === null, h.remindersOpened === 0, `${p.id} ${h.month}`);
    }
    for (const month of new Set(p.history.map((h) => h.month))) {
      const paid = p.history.filter((h) => h.month === month).reduce((s, h) => s + h.amountPaid, 0);
      assert.equal(paid, p.monthlyFee, `${p.id} ${month}: past months are fully paid`);
    }
  }
});

test("only salary-day payers show a payday window, and it is the 2nd to 4th", () => {
  for (const p of data.parents) {
    const window = findPaymentWindow(p.history);
    if (p.type === "salary_day") {
      assert.deepEqual(window, { startDay: 2, endDay: 4, matches: 4 }, p.id);
      assert.ok(p.history.every((h) => [2, 3, 4].includes(dayOfMonth(h.paidDate))), p.id);
    } else {
      assert.equal(window, null, p.id);
    }
  }
});

test("forgetful parents pay 1 to 3 days after a reminder; two have only 2 months", () => {
  assert.deepEqual(months("forgetful").sort(), [2, 2, 6, 6, 6, 6, 6]);
  for (const p of ofType("forgetful")) {
    for (const h of p.history) {
      const lastReminder = [3, 7, 10][h.remindersSent - 1];
      const gap = daysBetween(h.dueDate, h.paidDate) - lastReminder;
      assert.ok(gap >= 1 && gap <= 3, `${p.id} ${h.month}: ${gap}`);
    }
  }
});

test("short-of-cash parents have paid in parts and ignored 3 reminders", () => {
  for (const p of ofType("short_of_cash")) {
    assert.ok(p.history.some((h) => h.amountPaid < p.monthlyFee), p.id);
    assert.equal(p.currentReminders.sent, 3, p.id);
  }
});

test("long-overdue parents are 45+ days late with 3 unopened reminders", () => {
  for (const p of ofType("long_overdue")) {
    assert.ok(p.daysOverdue >= 45, p.id);
    assert.deepEqual(p.currentReminders, { sent: 3, opened: 0 }, p.id);
  }
});

test("only the do-not-contact group is flagged", () => {
  for (const p of data.parents) {
    assert.equal(p.flags.length, p.type === "do_not_contact" ? 1 : 0, p.id);
  }
});

test("p07 matches the example in the spec", () => {
  const p = data.parents[6];
  assert.deepEqual(
    [p.id, p.parent, p.student, p.batch, p.language, p.whatsappOptIn, p.amountDue, p.dueDate, p.daysOverdue],
    ["p07", "Sunita Verma", "Aarav Verma", "JEE 2027", "Hindi", true, 14000, "2026-12-01", 27],
  );
  assert.deepEqual(p.history.find((h) => h.month === "2026-11"), {
    month: "2026-11", dueDate: "2026-11-01", paidDate: "2026-11-19", amountPaid: 7000,
    remindersSent: 3, remindersOpened: 2, hourOpened: 20,
  });
});

test("the file holds no holdout field and nothing like a phone number", () => {
  assert.ok(!raw.includes("holdout"));
  assert.ok(!/\d{9,}/.test(raw));
});
