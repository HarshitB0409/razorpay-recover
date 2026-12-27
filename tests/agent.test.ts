import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  proposeMove,
  toAgentParent,
  type AgentContext,
  type AgentParent,
  type Move,
} from "../lib/agent";
import { addDays, addMonths } from "../lib/dates";
import type { Dataset, ParentType, Payment } from "../lib/types";

const context: AgentContext = {
  today: "2026-12-28",
  minFirstPayment: 5000,
  doNotContact: [],
  paidInCash: [],
};
const { parents }: Dataset = JSON.parse(readFileSync("data/parents.json", "utf8"));

/** Six months due on the 25th, each paid `daysLate[i]` days later. */
function paidLate(daysLate: number[], amountPaid = 10000): Payment[] {
  return daysLate.map((late, i) => {
    const dueDate = addMonths("2026-12-25", i - daysLate.length);
    return {
      month: dueDate.slice(0, 7),
      dueDate,
      paidDate: addDays(dueDate, late),
      amountPaid,
      remindersSent: [3, 7, 10].filter((d) => d < late).length,
      remindersOpened: 1,
      hourOpened: 20,
    };
  });
}

/** Pays soon after whichever reminder worked: no habit, no parts, nothing ignored. */
function makeParent(changes: Partial<AgentParent> = {}): AgentParent {
  return {
    id: "t01", parent: "Test Parent", student: "Test Student", batch: "JEE 2027",
    language: "Hindi", whatsappOptIn: true, monthlyFee: 10000, amountDue: 10000,
    dueDate: "2026-12-25", daysOverdue: 3, currentReminders: { sent: 0, opened: 0 },
    history: paidLate([4, 9, 12, 5, 9, 13]), flags: [],
    ...changes,
  };
}

const paydayHistory = ["06", "07", "08", "09", "10", "11"].map((month, i) => ({
  ...paidLate([8])[0],
  month: `2026-${month}`,
  dueDate: `2026-${month}-25`,
  paidDate: `2026-${String(Number(month) + 1).padStart(2, "0")}-0${[3, 3, 2, 3, 4, 3][i]}`,
}));
const longOverdue = {
  dueDate: "2026-11-05", daysOverdue: 53, amountDue: 22000, monthlyFee: 11000,
  history: paidLate([4, 9, 12, 5, 9, 13], 11000), currentReminders: { sent: 3, opened: 0 },
};
const inParts = paidLate([4, 9, 12, 5, 9, 13]).flatMap((p, i) =>
  i % 2 ? [p] : [{ ...p, amountPaid: 5000 }, { ...p, amountPaid: 5000, paidDate: addDays(p.paidDate, 8) }],
);

test("rule 1: flagged, paid in cash or on the do-not-contact list: Stop, with the reason", () => {
  const stop = (p: AgentParent, c = context) => {
    const { rule, move, reason } = proposeMove(p, c);
    assert.deepEqual([rule, move], [1, "stop"]);
    return reason;
  };
  assert.equal(stop(makeParent({ flags: ["dispute"] })), "Fee is in dispute");
  assert.equal(stop(makeParent({ flags: ["wrong_number"] })), "Wrong number on file");
  assert.equal(stop(makeParent({ flags: ["opted_out"] })), "Opted out of messages");
  assert.equal(stop(makeParent(), { ...context, paidInCash: ["t01"] }), "Paid in cash");
  assert.equal(
    stop(makeParent(), { ...context, doNotContact: ["t01"] }),
    "On your do-not-contact list",
  );
});

test("rule 2: fewer than 3 months of history: standard reminder at 11 AM", () => {
  const p = proposeMove(makeParent({ history: paidLate([4, 12]) }), context);
  assert.deepEqual(p, {
    rule: 2, move: "remind", reason: "Not enough history",
    message: { channel: "WhatsApp", language: "Hindi", hour: 11 },
  });
  assert.notEqual(proposeMove(makeParent({ history: paidLate([4, 9, 12]) }), context).rule, 2);
});

test("rule 2 counts months, not payments", () => {
  const twoMonthsInParts = inParts.filter((p) => p.month <= "2026-07");
  assert.equal(twoMonthsInParts.length, 3);
  assert.equal(proposeMove(makeParent({ history: twoMonthsInParts }), context).rule, 2);
});

test("rule 3: a payday window still ahead: Wait until it starts", () => {
  assert.deepEqual(proposeMove(makeParent({ history: paydayHistory }), context), {
    rule: 3, move: "wait", until: "2027-01-02",
    reason: "Paid on the 2nd to 4th for 4 months, so wait until the 2nd",
  });
});

test("rule 3 over the 4 weeks: wait while the window is open, then remind", () => {
  const plan = (today: string) =>
    proposeMove(makeParent({ history: paydayHistory }), { ...context, today });
  assert.equal(plan("2027-01-04").move, "wait");
  assert.deepEqual(plan("2027-01-04"), {
    rule: 3, move: "wait", until: "2027-01-04",
    reason: "Paid on the 2nd to 4th for 4 months, so wait until those days end on the 4th",
  });
  for (const today of ["2027-01-05", "2027-01-11", "2027-01-18"]) {
    assert.equal(plan(today).move, "remind", today);
    assert.match(plan(today).reason, /hasn't this time/);
  }
});

test("rule 4: 45+ days, Rs 20,000 or more and 3 reminders ignored: Owner calls", () => {
  assert.deepEqual(proposeMove(makeParent(longOverdue), context), {
    rule: 4, move: "owner_calls", reason: "53 days overdue, ₹22,000 owed, 3 reminders ignored",
  });
});

test("rule 4 needs all three conditions, exactly at the limits", () => {
  const move = (changes: Partial<AgentParent>) =>
    proposeMove(makeParent({ ...longOverdue, ...changes }), context).move;
  assert.equal(move({ dueDate: "2026-11-13", amountDue: 20000 }), "owner_calls"); // 45 days
  assert.notEqual(move({ dueDate: "2026-11-14" }), "owner_calls"); // 44 days
  assert.notEqual(move({ amountDue: 19999 }), "owner_calls");
  assert.notEqual(move({ currentReminders: { sent: 2, opened: 0 } }), "owner_calls");
});

test("rule 5: paid in parts before: Offer a split, half now and the rest by the 15th", () => {
  const p = proposeMove(makeParent({ history: inParts }), context);
  assert.deepEqual(p, {
    rule: 5, move: "split", reason: "Paid in parts in 3 of the last 6 months",
    message: { channel: "WhatsApp", language: "Hindi", hour: 11 },
    split: { firstAmount: 5000, restAmount: 5000, restBy: "2027-01-15" },
  });
});

test("rule 5: ignoring full-amount reminders is enough on its own", () => {
  const p = proposeMove(makeParent({ currentReminders: { sent: 3, opened: 1 } }), context);
  assert.equal(p.move, "split");
  assert.equal(p.reason, "Ignored 3 reminders for the full amount");
});

test("rule 5 never goes below the owner's minimum, or offers a split of nothing", () => {
  const plan = (minFirstPayment: number) =>
    proposeMove(makeParent({ history: inParts }), { ...context, minFirstPayment });
  const raised = plan(8000);
  assert.ok(raised.move === "split");
  assert.deepEqual([raised.split.firstAmount, raised.split.restAmount], [8000, 2000]);
  assert.equal(plan(10000).move, "remind");
});

test("rule 5: the rest is due on the first 15th that is at least a week away", () => {
  const restBy = (today: string) => {
    const p = proposeMove(makeParent({ history: inParts }), { ...context, today });
    assert.ok(p.move === "split");
    return p.split.restBy;
  };
  assert.equal(restBy("2027-01-04"), "2027-01-15");
  assert.equal(restBy("2027-01-11"), "2027-02-15");
  assert.equal(restBy("2027-01-18"), "2027-02-15");
});

test("rule 6: everyone else: Remind now on WhatsApp, or SMS, in their language", () => {
  assert.deepEqual(proposeMove(makeParent(), context), {
    rule: 6, move: "remind", reason: "Paid within 3 days of a reminder in 6 of 6 months",
    message: { channel: "WhatsApp", language: "Hindi", hour: 11 },
  });
  const sms = proposeMove(makeParent({ whatsappOptIn: false, language: "English" }), context);
  assert.ok(sms.move === "remind");
  assert.deepEqual([sms.message.channel, sms.message.language], ["SMS", "English"]);
});

test("the first matching rule wins", () => {
  const everything = { ...longOverdue, history: paydayHistory };
  assert.equal(proposeMove(makeParent({ ...everything, flags: ["dispute"] }), context).rule, 1);
  assert.equal(proposeMove(makeParent(everything), context).rule, 3);
  assert.equal(
    proposeMove(makeParent({ ...longOverdue, history: inParts }), context).rule, 4,
  );
});

test("the agent never reads the type", () => {
  for (const parent of parents) {
    assert.ok(!("type" in toAgentParent(parent)), parent.id);
    const trapped = Object.defineProperty({ ...parent }, "type", {
      get() { throw new Error("the agent read the type"); },
    });
    assert.deepEqual(proposeMove(trapped, context), proposeMove(toAgentParent(parent), context));
  }
});

test("on the demo data, the history alone leads to the spec's best move for all 30", () => {
  const best: Record<ParentType, Move> = {
    salary_day: "wait", forgetful: "remind", short_of_cash: "split",
    long_overdue: "owner_calls", do_not_contact: "stop",
  };
  for (const parent of parents) {
    assert.equal(proposeMove(toAgentParent(parent), context).move, best[parent.type], parent.id);
  }
  const thin = parents.filter((p) => proposeMove(toAgentParent(p), context).rule === 2);
  assert.equal(thin.length, 2);
});
