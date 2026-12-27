import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DEFAULT_ASSUMPTIONS as BASE } from "../lib/assumptions";
import { PARENTS } from "../lib/data";
import { INITIAL_STATE, demoReducer, fullMonth, type DemoAction, type DemoState } from "../lib/demo-state";
import { buildPlan, weekStart } from "../lib/plan";
import { CHART_SEED, SEED } from "../lib/random";
import { describeLead, findTypicalSeed, summariseRuns } from "../lib/runs";
import { compareWithForecast } from "../components/CashForecast";
import { DEFAULT_SETTINGS } from "../lib/settings";
import { simulate, type RunResult, type WeekPolicy } from "../lib/simulate";
import { learningLine } from "../lib/story";
import type { ParentType } from "../lib/types";

const OPEN: WeekPolicy = { settings: DEFAULT_SETTINGS, edits: {}, paidInCash: [], notApproved: [] };
const month = (changes: Partial<WeekPolicy> = {}) => Array<WeekPolicy>(4).fill({ ...OPEN, ...changes });
const ids = (type: ParentType) => PARENTS.filter((p) => p.type === type).map((p) => p.id);
const ALL = PARENTS.map((p) => p.id);
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Totals over many seeds. */
function overRuns<T>(count: number, policies: WeekPolicy[], read: (run: RunResult) => T, assumptions = BASE): T[] {
  return Array.from({ length: count }, (_, i) => read(simulate(PARENTS, policies, assumptions, 9000 + i)));
}
const firstPaid = (run: RunResult, id: string, week: number) =>
  run.weeks[week - 1].payments.some((p) => p.id === id);
/** Share of parent-weeks with a payment, among parents who still owed that week. */
function payRate(runs: RunResult[], who: string[], week: number): number {
  let paid = 0, owed = 0;
  for (const run of runs) {
    for (const id of who) {
      if (!run.weeks[week - 1].rows.some((r) => r.parent.id === id)) continue;
      owed++;
      if (firstPaid(run, id, week)) paid++;
    }
  }
  return paid / owed;
}
const near = (actual: number, expected: number, label: string) =>
  assert.ok(Math.abs(actual - expected) < 0.03, `${label}: ${actual.toFixed(3)}, expected ${expected}`);

const play = (state: DemoState, ...actions: DemoAction[]) => actions.reduce(demoReducer, state);
const approveAll: DemoAction = { type: "approve", ids: ALL };
const runWeek: DemoAction = { type: "run_week" };

test("the same seed gives the same result", () => {
  assert.deepEqual(simulate(PARENTS, month(), BASE, SEED), simulate(PARENTS, month(), BASE, SEED));
});

test("nobody pays more than they owe, and recovery never falls", () => {
  for (const run of overRuns(200, month(), (r) => r)) {
    for (const p of PARENTS) {
      const paid = total(run.weeks.flatMap((w) => w.payments).filter((x) => x.id === p.id).map((x) => x.amount));
      assert.ok(paid <= p.amountDue, p.id);
    }
    for (const line of [run.agentPercent, run.standardPercent]) {
      line.forEach((v, i) => assert.ok(v <= 100 && v >= (line[i - 1] ?? 0)));
    }
  }
});

test("payment rates match the chance table", () => {
  const runs = overRuns(1500, month(), (r) => r);
  near(payRate(runs, ids("short_of_cash"), 1), 0.4, "short of cash, split offer");
  near(payRate(runs, ids("long_overdue"), 1), 0.2, "long overdue, first call");
  near(payRate(runs, ids("long_overdue"), 2), 0.05, "long overdue, repeat call");
  near(payRate(runs, ids("do_not_contact"), 1), 0.03, "do not contact");
  near(payRate(runs, ids("forgetful"), 1), 0.4, "forgetful, week 1");
  const learners = PARENTS.filter((p) => p.type === "forgetful" && p.history.length === 6).map((p) => p.id);
  near(payRate(runs, learners, 2), 0.5, "forgetful, usual hour");
  const paydays = ids("salary_day").map((id) => total(runs.map((r) => Number(firstPaid(r, id, 1) || firstPaid(r, id, 2)))) / runs.length);
  near(total(paydays) / paydays.length, 0.85, "salary day");
});

test("a forgetful parent pays at the reminder rate after a split offer, not the split rate", () => {
  // Split acceptance is set to an extreme to show it has no effect on them.
  const runs = overRuns(3000, month(), (r) => r, { splitAcceptance: 0.6, reminderResponse: 0.2 });
  const offered = runs.flatMap((run) =>
    run.weeks[3].rows
      .filter((r) => r.planned.move === "split" && ids("forgetful").includes(r.parent.id))
      .map((r) => ({ paid: firstPaid(run, r.parent.id, 4), learned: r.usesLearnedHour })),
  );
  assert.ok(offered.length > 1000, `${offered.length} offers`);
  assert.ok(offered.every((o) => o.learned));
  near(offered.filter((o) => o.paid).length / offered.length, 0.3, "20% + 10 points for the usual hour");
});

test("the rest of a split comes within two weeks about 30% of the time", () => {
  let started = 0, finished = 0;
  for (const run of overRuns(2000, month(), (r) => r)) {
    for (const first of run.weeks[0].payments.filter((p) => p.kind === "split_first")) {
      started++;
      if ([1, 2].some((w) => run.weeks[w].payments.some((p) => p.id === first.id))) finished++;
    }
  }
  near(finished / started, 0.3, "rest");
});

test("skipped rows send nothing", () => {
  const run = simulate(PARENTS, month({ notApproved: ALL }), BASE, SEED);
  assert.ok(run.weeks.every((w) => w.acted.length === 0));
  assert.deepEqual(run.agentOptOuts, [0, 0, 0, 0]);
  const runs = overRuns(1000, month({ notApproved: ALL }), (r) => r);
  near(payRate(runs, ids("forgetful"), 1), 0.05, "forgetful, unprompted");
  near(payRate(runs, ids("short_of_cash"), 1), 0.03, "short of cash, unprompted");
});

test("stop parents are never messaged, even if an edit says so", () => {
  const edits = Object.fromEntries(
    ids("do_not_contact").map((id) => [id, { week: 1, move: "remind" as const, date: "2026-12-28", firstAmount: null }]),
  );
  for (const run of overRuns(50, month({ edits }), (r) => r)) {
    for (const row of run.weeks.flatMap((w) => w.rows)) {
      if (row.parent.flags.length > 0) assert.equal(row.planned.message, null, row.parent.id);
    }
  }
});

test("waiting avoids the opt-outs that early reminders cause", () => {
  const optOuts = (policies: WeekPolicy[], side: "agentOptOuts" | "standardOptOuts") =>
    total(overRuns(500, policies, (r) => total(r[side])));
  assert.equal(optOuts(month(), "agentOptOuts"), 0);
  assert.ok(optOuts(month(), "standardOptOuts") > 0);
  const edits = Object.fromEntries(
    ids("salary_day").map((id) => [id, { week: 1, move: "remind" as const, date: "2026-12-28", firstAmount: null }]),
  );
  assert.ok(optOuts(month({ edits }), "agentOptOuts") > 0, "reminding them early does cause opt-outs");
});

test("with nobody contacted, the agent has no built-in lead", () => {
  const { averageGap } = summariseRuns(PARENTS, month({ notApproved: ALL }), BASE);
  assert.ok(averageGap < 0, `${averageGap}`);
});

test("cash is counted as collected but moves neither recovery line", () => {
  const paid = simulate(PARENTS, month({ paidInCash: ["p13"] }), BASE, SEED);
  const others = PARENTS.filter((p) => p.id !== "p13");
  const agentRupees = total(paid.weeks.flatMap((w) => w.payments).map((p) => p.amount));
  assert.equal(paid.collected[3], agentRupees + 22000);
  assert.ok(Math.abs(paid.agentPercent[3] - (100 * agentRupees) / total(others.map((p) => p.amountDue))) < 1e-9);
});

test("the forecast range holds in about 8 runs out of 10", () => {
  const { low, high } = summariseRuns(PARENTS, month(), BASE);
  const inside = overRuns(2000, month(), (r) => r.collected[3] >= low && r.collected[3] <= high);
  const share = inside.filter(Boolean).length / inside.length;
  assert.ok(share > 0.75 && share < 0.86, `${share}`);
});

test("playing the demo week by week matches replaying it in one go", () => {
  let state = play(INITIAL_STATE, {
    type: "edit", id: "p07", edit: { week: 1, move: "split", date: "2026-12-28", firstAmount: 8000 },
  }, { type: "skip", id: "p01" });
  for (let i = 0; i < 4; i++) state = play(state, approveAll, runWeek);
  assert.equal(state.week, 5);
  assert.deepEqual(simulate(PARENTS, fullMonth(state), BASE, CHART_SEED), state.run);
  assert.equal(play(state, runWeek), state);
  assert.ok(state.log.some((e) => e.week === 1 && e.text === "Owner approved 29 moves, skipped 1."));
});

test("each week's plan covers only parents who still owe, for what they still owe", () => {
  const state = play(INITIAL_STATE, approveAll, runWeek);
  const paid = state.run!.weeks[0].payments;
  for (const p of paid.filter((x) => x.kind === "full")) {
    assert.ok(!state.parents.some((q) => q.id === p.id), p.id);
  }
  for (const p of paid.filter((x) => x.kind === "split_first")) {
    const row = buildPlan(state.parents, state).find((r) => r.parent.id === p.id)!;
    assert.equal(row.parent.amountDue, 7000);
    assert.equal(row.planned.move, "wait");
    assert.match(row.reason, /Paid ₹7,000 of the split; the rest is due by 15 Jan/);
  }
  assert.equal(total(state.parents.map((p) => p.amountDue)), 380000 - state.run!.collected[0]);
});

test("a paused agent can't run a week", () => {
  const paused = play(INITIAL_STATE, approveAll, { type: "set_paused", isPaused: true });
  assert.equal(play(paused, runWeek), paused);
});

test("the owner's edit is kept in later weeks, and the learning line says so", () => {
  let state = play(INITIAL_STATE, {
    type: "edit", id: "p23", edit: { week: 1, move: "remind", date: "2026-12-28", firstAmount: null },
  }, approveAll, runWeek);
  assert.ok(state.parents.some((p) => p.id === "p23"), "p23 should still owe for this test");
  state = play(state, approveAll, runWeek);
  assert.match(learningLine(state.run!, 2, state.edits), /Kept your choice for Ashok Nair/);
});

test("from week 2, messages move to each parent's usual hour, outside quiet hours", () => {
  const state = play(INITIAL_STATE, approveAll, runWeek, approveAll, runWeek);
  const [first, second] = state.run!.weeks;
  assert.ok(first.rows.every((r) => !r.planned.message || r.planned.message.hour === 11));
  const hours = second.rows.filter((r) => r.usesLearnedHour).map((r) => r.planned.message!.hour);
  assert.ok(hours.length > 0 && hours.every((h) => h >= 9 && h < 21));
  assert.match(learningLine(state.run!, 2, {}), /^Moved \d+ messages? to .*opened past messages/);
});

test("the sliders never touch the plan, the forecast or the weeks already run", () => {
  const before = play(INITIAL_STATE, approveAll, runWeek);
  const after = play(before, { type: "move_slider", slider: "splitAcceptance", value: 0.1 });
  assert.deepEqual({ ...after, assumptions: before.assumptions }, before);
});

test("the lead message covers every case", () => {
  const points = (...gaps: number[]) => gaps.map((averageGap, i) => ({ value: (10 + 5 * i) / 100, averageGap }));
  assert.equal(describeLead(points(1, 2, 3), "split acceptance"), "The agent stays ahead across the whole range");
  assert.equal(describeLead(points(-2, 0, 3), "split acceptance"), "The agent's lead disappears below 20% split acceptance");
  assert.equal(describeLead(points(3, 2, -1), "reminder response"), "The agent is not ahead at 20% reminder response");
  assert.equal(describeLead(points(-1, 0), "split acceptance"), "The agent is not ahead anywhere in this range");
});

test("the agent's own code never mentions the hidden type", () => {
  for (const file of ["lib/plan.ts", "lib/history.ts"]) {
    assert.ok(!/salary_day|short_of_cash|long_overdue|do_not_contact/.test(readFileSync(file, "utf8")), file);
  }
});

test("the chart shows the run closest to the 500-run average, not a hand-picked one", () => {
  assert.equal(CHART_SEED, findTypicalSeed(PARENTS, month(), BASE));
  const run = simulate(PARENTS, month(), BASE, CHART_SEED);
  const { averageGap } = summariseRuns(PARENTS, month(), BASE);
  assert.ok(Math.abs(run.agentPercent[3] - run.standardPercent[3] - averageGap) < 1);
});

test("the forecast verdict uses the same rounded range the page shows", () => {
  const { low, high } = summariseRuns(PARENTS, month(), BASE);
  assert.deepEqual([low % 10000, high % 10000], [0, 0]);
  assert.match(compareWithForecast(252000, 180000, 250000), /₹2,000 above the forecast range/);
  assert.match(compareWithForecast(250000, 180000, 250000), /inside the forecast range/);
  assert.match(compareWithForecast(179000, 180000, 250000), /₹1,000 below the forecast range/);
});

test("a Wait never shows a date before the week it is in", () => {
  let waits = 0;
  for (const run of overRuns(100, month(), (r) => r)) {
    run.weeks.forEach(({ rows }, i) => {
      for (const { parent, planned } of rows.filter((r) => r.planned.move === "wait")) {
        waits++;
        assert.ok(planned.date! >= weekStart(i + 1), `${parent.id}, week ${i + 1}: ${planned.date}`);
      }
    });
  }
  assert.ok(waits > 0);
});

test("the demo path still ends at 57% against 43%, with ₹2.16 lakh collected", () => {
  let state = play(INITIAL_STATE, {
    type: "edit", id: "p07", edit: { week: 1, move: "split", date: "2026-12-28", firstAmount: 8000 },
  }, { type: "skip", id: "p01" });
  for (let i = 0; i < 4; i++) state = play(state, approveAll, runWeek);
  const { agentPercent, standardPercent, collected } = state.run!;
  assert.deepEqual([Math.round(agentPercent[3]), Math.round(standardPercent[3]), collected[3]], [57, 43, 216000]);
});
