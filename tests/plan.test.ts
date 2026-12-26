import assert from "node:assert/strict";
import { test } from "node:test";
import { INITIAL_STATE, demoReducer, type DemoAction, type DemoState } from "../lib/demo-state";
import { buildPlan, type OwnerEdit } from "../lib/plan";
import { nearestAllowedHour } from "../lib/settings";

const ALL = INITIAL_STATE.parents.map((p) => p.id);
const after = (...actions: DemoAction[]) => actions.reduce(demoReducer, INITIAL_STATE);
const row = (state: DemoState, id: string) =>
  buildPlan(state.parents, state).find((r) => r.parent.id === id)!;
const count = (state: DemoState, status: string) =>
  buildPlan(state.parents, state).filter((r) => r.status === status).length;
const edit = (id: string, changes: Partial<OwnerEdit>): DemoAction => ({
  type: "edit", id,
  edit: { week: 1, move: "remind", date: "2026-12-28", firstAmount: null, ...changes },
});
const splitEdit = (firstAmount: number) => edit("p07", { move: "split", firstAmount });

test("nothing is approved until the owner says so", () => {
  assert.equal(count(INITIAL_STATE, "waiting"), 30);
});

test("demo path: edit one, skip one, approve the rest", () => {
  const state = after(splitEdit(8000), { type: "skip", id: "p01" }, { type: "approve", ids: ALL });
  assert.equal(count(state, "approved"), 29);
  assert.equal(count(state, "skipped"), 1);
  assert.equal(row(state, "p01").status, "skipped");
  const { planned, isEdited } = row(state, "p07");
  assert.ok(isEdited);
  assert.deepEqual(planned.split, { firstAmount: 8000, restAmount: 6000, restBy: "2027-01-15" });
});

test("a split below the minimum is refused, even if the screen lets it through", () => {
  assert.equal(after(splitEdit(4999)), INITIAL_STATE);
  assert.equal(row(after(splitEdit(5000)), "p07").status, "approved");
  assert.equal(after(splitEdit(14000)), INITIAL_STATE);
  assert.equal(after(splitEdit(6000.5)), INITIAL_STATE);
  assert.equal(after(splitEdit(NaN)), INITIAL_STATE);
});

test("raising the minimum later blocks an edited split that is now too low", () => {
  const state = after(splitEdit(6000), { type: "change_settings", changes: { minFirstPayment: 6500 } });
  assert.match(row(state, "p07").error!, /₹6,000 is below your minimum first payment of ₹6,500/);
  assert.equal(row(demoReducer(state, { type: "approve", ids: ALL }), "p07").status, "waiting");
});

test("if a setting changes an approved row, it needs approving again", () => {
  const approved = after({ type: "approve", ids: ALL });
  const state = demoReducer(approved, { type: "change_settings", changes: { minFirstPayment: 8000 } });
  assert.equal(row(state, "p07").planned.split?.firstAmount, 8000);
  assert.equal(row(state, "p07").status, "waiting");
  assert.equal(row(state, "p04").status, "approved");
});

test("no edit can message a flagged or do-not-contact parent", () => {
  const flagged = after(edit("p02", { move: "remind" }));
  assert.equal(row(flagged, "p02").planned.move, "stop");
  assert.equal(row(flagged, "p02").planned.message, null);
  const listed = after(edit("p01", { move: "split", firstAmount: 5000 }), {
    type: "change_settings", changes: { doNotContact: ["p01"] },
  });
  assert.equal(row(listed, "p01").planned.move, "stop");
  assert.equal(row(listed, "p01").status, "waiting");
});

test("paid in cash stops contact, survives Approve all, and can be undone", () => {
  const paid = after({ type: "mark_paid_in_cash", id: "p07" }, { type: "approve", ids: ALL });
  assert.equal(row(paid, "p07").status, "paid_in_cash");
  assert.equal(row(paid, "p07").planned.message, null);
  const undone = demoReducer(paid, { type: "undo_paid_in_cash", id: "p07" });
  assert.equal(row(undone, "p07").planned.move, "split");
  assert.equal(row(undone, "p07").status, "waiting");
});

test("dates must fall in the week, and a wait must end after today", () => {
  assert.equal(after(edit("p04", { date: "2027-01-04" })), INITIAL_STATE);
  assert.equal(after(edit("p04", { date: null })), INITIAL_STATE);
  assert.equal(after(edit("p01", { move: "wait", date: "2026-12-28" })), INITIAL_STATE);
  assert.equal(row(after(edit("p04", { date: "2026-12-30" })), "p04").planned.date, "2026-12-30");
});

test("the owner's choice carries into later weeks; a wait ends on its date", () => {
  const nextWeek = (state: DemoState, week: number) => ({ ...state, week, decisions: {} });
  const reminded = nextWeek(after(edit("p13", { date: "2026-12-30" })), 2);
  assert.equal(row(reminded, "p13").planned.move, "remind");
  assert.equal(row(reminded, "p13").planned.date, "2027-01-04");
  assert.match(row(reminded, "p13").reason, /Your choice\. The agent suggested Owner calls/);
  const waiting = after(edit("p01", { move: "wait", date: "2027-01-06" }));
  assert.equal(row(nextWeek(waiting, 2), "p01").planned.move, "wait");
  assert.equal(row(nextWeek(waiting, 3), "p01").planned.move, "remind");
});

test("undoing an edit brings back the agent's move", () => {
  const state = demoReducer(after(splitEdit(8000)), { type: "undo_edit", id: "p07" });
  assert.equal(row(state, "p07").planned.split?.firstAmount, 7000);
  assert.equal(row(state, "p07").status, "waiting");
});

test("messages stay out of quiet hours", () => {
  const night = { quietStart: 21, quietEnd: 9 };
  assert.deepEqual([11, 20, 21, 23, 3, 8].map((h) => nearestAllowedHour(h, night)), [11, 20, 20, 20, 9, 9]);
  assert.equal(nearestAllowedHour(22, { quietStart: 9, quietEnd: 9 }), 22);
  const state = after({ type: "change_settings", changes: { quietStart: 21, quietEnd: 13 } });
  assert.equal(row(state, "p01").planned.message?.hour, 13);
});

test("reset brings everything back", () => {
  const state = after({ type: "approve", ids: ALL }, { type: "set_paused", isPaused: true }, { type: "reset" });
  assert.deepEqual(state, INITIAL_STATE);
});
