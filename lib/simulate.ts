import { toAgentParent, type AgentParent } from "./agent";
import { CHANCES, SPLIT_REST_PER_WEEK, SPLIT_REST_WEEKS, type Assumptions } from "./assumptions";
import { addDays } from "./dates";
import { REMINDER_DAYS, usualPayday } from "./history";
import { WEEKS, buildRow, weekEnd, weekStart, type OwnerEdit, type PlanRow } from "./plan";
import { createRandom } from "./random";
import type { Settings } from "./settings";
import type { Parent } from "./types";

/** What the owner had in place when a week ran. */
export interface WeekPolicy {
  settings: Settings;
  edits: Record<string, OwnerEdit>;
  paidInCash: string[];
  /** Rows the owner skipped or left undecided. Every other row counts as approved. */
  notApproved: string[];
}

export interface PaymentEvent {
  week: number;
  id: string;
  amount: number;
  kind: "full" | "split_first" | "split_rest";
}

export interface AgentWeek {
  /** The plan at the start of the week, for parents who still owed. */
  rows: PlanRow[];
  /** Ids whose approved move went ahead. */
  acted: string[];
  payments: PaymentEvent[];
  optOuts: string[];
}

export interface RunResult {
  /** Cumulative % of the overdue rupees recovered after each week. Leaves out parents paid in cash. */
  agentPercent: number[];
  standardPercent: number[];
  agentOptOuts: number[];
  standardOptOuts: number[];
  /** Cumulative rupees collected in the agent treatment, including cash. */
  collected: number[];
  weeks: AgentWeek[];
  /** Parents who still owe at the end, as the agent would see them. */
  stillOwing: AgentParent[];
}

/** One parent's luck: the same numbers are used under both treatments. */
interface Luck {
  pays: number[];
  paysRest: number[];
  optsOut: number[][];
}

const luckBySeed = new Map<string, Luck[]>();

function luckFor(parentCount: number, seed: number): Luck[] {
  const key = `${parentCount}|${seed}`;
  let luck = luckBySeed.get(key);
  if (!luck) {
    luck = drawLuck(parentCount, seed);
    luckBySeed.set(key, luck);
  }
  return luck;
}

function drawLuck(parentCount: number, seed: number): Luck[] {
  const random = createRandom(seed);
  const perWeek = <T,>(draw: () => T) => Array.from({ length: WEEKS }, draw);
  return Array.from({ length: parentCount }, () => ({
    pays: perWeek(random),
    paysRest: perWeek(random),
    optsOut: perWeek(() => REMINDER_DAYS.map(random)),
  }));
}

/** Rows depend only on these inputs, so repeated runs can share them. */
export type RowCache = Map<string, PlanRow>;

/**
 * Plays the weeks in `policies` for the same parents under both treatments.
 * The live demo, the 500 runs and the sliders all use this one function.
 */
export function simulate(
  parents: Parent[],
  policies: WeekPolicy[],
  assumptions: Assumptions,
  seed: number,
  cache: RowCache = new Map(),
): RunResult {
  const luck = luckFor(parents.length, seed);
  const weekCount = policies.length;
  const zeros = () => Array<number>(weekCount).fill(0);
  const agentPaid = zeros();
  const standardPaid = zeros();
  const cash = zeros();
  const agentOptOuts = zeros();
  const standardOptOuts = zeros();
  const collected = zeros();
  const weeks: AgentWeek[] = policies.map(() => ({ rows: [], acted: [], payments: [], optOuts: [] }));
  const stillOwing: AgentParent[] = [];
  const allCash = new Set(policies.flatMap((p) => p.paidInCash));
  let comparable = 0;

  parents.forEach((parent, index) => {
    const mine = luck[index];
    const paid = playAgent(parent, mine, policies, assumptions, cache, weeks, agentOptOuts, cash);
    if (paid.view.amountDue > 0 && !allCash.has(parent.id)) stillOwing.push(paid.view);
    paid.amounts.forEach((amount, w) => (collected[w] += amount));

    // A parent who pays in cash would flatter whichever line got the credit, so neither does.
    if (allCash.has(parent.id)) return;
    comparable += parent.amountDue;
    paid.amounts.forEach((amount, w) => (agentPaid[w] += amount));
    playStandard(parent, mine, weekCount, assumptions, standardPaid, standardOptOuts);
  });

  cash.forEach((amount, w) => (collected[w] += amount));
  const percent = (amounts: number[]) =>
    runningTotal(amounts).map((total) => (comparable === 0 ? 0 : (100 * total) / comparable));
  return {
    agentPercent: percent(agentPaid),
    standardPercent: percent(standardPaid),
    agentOptOuts,
    standardOptOuts,
    collected: runningTotal(collected),
    weeks,
    stillOwing,
  };
}

function playAgent(
  parent: Parent,
  luck: Luck,
  policies: WeekPolicy[],
  assumptions: Assumptions,
  cache: RowCache,
  weeks: AgentWeek[],
  optOuts: number[],
  cash: number[],
) {
  const { id, type } = parent;
  const amounts = policies.map(() => 0);
  let view = factsAbout(parent).view;
  let hasCalled = false;

  for (let w = 0; w < policies.length && view.amountDue > 0; w++) {
    const week = w + 1;
    const policy = policies[w];
    const { currentReminders, agreedSplit, amountDue, flags } = view;
    const key = `${id}|${week}|${amountDue}|${currentReminders.sent}|${agreedSplit?.week}|${flags.length}`;
    let row = cache.get(key);
    if (!row) {
      row = buildRow(view, { week, ...policy, decisions: {} });
      cache.set(key, row);
    }
    weeks[w].rows.push(row);
    if (row.status === "paid_in_cash") {
      cash[w] += amountDue;
      break;
    }

    const acts = !row.error && !policy.notApproved.includes(id);
    if (acts) weeks[w].acted.push(id);
    const { move, message, split, date } = row.planned;
    const next: AgentParent = { ...view };

    if (acts && message) {
      next.currentReminders = { ...currentReminders, sent: currentReminders.sent + 1 };
      if (type === "salary_day" && date! < factsAbout(parent).payday && luck.optsOut[w][0] < CHANCES.optOutPerEarlyReminder) {
        next.flags = [...flags, "opted_out"];
        next.whatsappOptIn = false;
        weeks[w].optOuts.push(id);
        optOuts[w]++;
      }
    }

    const pay = (amount: number, kind: PaymentEvent["kind"]) => {
      amounts[w] += amount;
      next.amountDue = amountDue - amount;
      weeks[w].payments.push({ week, id, amount, kind });
    };

    if (agreedSplit && week - agreedSplit.week <= SPLIT_REST_WEEKS) {
      if (luck.paysRest[w] < SPLIT_REST_PER_WEEK) pay(amountDue, "split_rest");
    } else if (luck.pays[w] < agentChance(parent, week, acts ? row : null, hasCalled, assumptions)) {
      // Payday parents pay the whole fee when their salary arrives, whatever they were offered.
      if (acts && split && type !== "salary_day") {
        pay(split.firstAmount, "split_first");
        next.agreedSplit = { week, paid: split.firstAmount, restBy: split.restBy };
      } else {
        pay(amountDue, agreedSplit ? "split_rest" : "full");
      }
    }
    if (acts && move === "owner_calls") hasCalled = true;
    view = next;
  }
  return { amounts, view };
}

/** `row` is null when nothing was approved, so nobody contacted this parent. */
function agentChance(
  parent: Parent,
  week: number,
  row: PlanRow | null,
  hasCalled: boolean,
  { splitAcceptance, reminderResponse }: Assumptions,
): number {
  const move = row?.planned.move;
  const isContacted = move === "remind" || move === "split" || move === "owner_calls";
  switch (parent.type) {
    case "salary_day":
      return factsAbout(parent).paydayWeek === week ? CHANCES.salaryOnPayday : 0;
    case "forgetful":
      // A split offer works as a reminder here, so it gets the reminder rate, not the split rate.
      if (!isContacted) return CHANCES.forgetfulUnprompted;
      return reminderResponse + (row!.usesLearnedHour ? CHANCES.usualHourBonus : 0);
    case "short_of_cash":
      if (move === "split") return splitAcceptance;
      return isContacted ? CHANCES.shortOfCashReminded : CHANCES.unprompted;
    case "long_overdue":
      if (move === "owner_calls" && !hasCalled) return CHANCES.firstOwnerCall;
      return isContacted ? CHANCES.longOverdueReminded : CHANCES.unprompted;
    case "do_not_contact":
      return CHANCES.unprompted;
  }
}

/** Today's rule: reminders on day 3, 7 and 10 after the due date, at 11 AM, for the full amount. */
function playStandard(
  parent: Parent,
  luck: Luck,
  weekCount: number,
  { reminderResponse }: Assumptions,
  paid: number[],
  optOuts: number[],
) {
  const { payday, paydayWeek, standardReminders } = factsAbout(parent);
  let hasOptedOut = false;
  for (let w = 0; w < weekCount; w++) {
    const week = w + 1;
    const reminders = standardReminders[w];
    let chance: number;
    switch (parent.type) {
      case "salary_day":
        reminders.forEach((date, i) => {
          if (!hasOptedOut && date < payday && luck.optsOut[w][i] < CHANCES.optOutPerEarlyReminder) {
            hasOptedOut = true;
            optOuts[w]++;
          }
        });
        chance = paydayWeek === week ? CHANCES.salaryOnPayday : 0;
        break;
      case "forgetful":
        chance = reminders.length > 0 ? reminderResponse : CHANCES.forgetfulUnprompted;
        break;
      case "short_of_cash":
        chance = CHANCES.shortOfCashReminded;
        break;
      case "long_overdue":
        chance = CHANCES.longOverdueReminded;
        break;
      case "do_not_contact":
        chance = CHANCES.unprompted;
        break;
    }
    if (luck.pays[w] < chance) {
      paid[w] += parent.amountDue;
      return;
    }
  }
}

/** Things about a parent that never change, worked out once because the runs repeat thousands of times. */
interface ParentFacts {
  view: AgentParent;
  /** For salary-day parents: the 2nd, 3rd or 4th of January, whichever day they usually pay on. */
  payday: string;
  /** The 2nd and 3rd fall in week 1, the 4th in week 2. */
  paydayWeek: number;
  /** Dates of the standard reminders that fall in each week. */
  standardReminders: string[][];
}

const factsByParent = new WeakMap<Parent, ParentFacts>();

function factsAbout(parent: Parent): ParentFacts {
  let facts = factsByParent.get(parent);
  if (!facts) {
    const payday = `2027-01-${String(usualPayday(parent.history)).padStart(2, "0")}`;
    const reminders = REMINDER_DAYS.map((day) => addDays(parent.dueDate, day));
    facts = {
      view: toAgentParent(parent),
      payday,
      paydayWeek: payday <= weekEnd(1) ? 1 : 2,
      standardReminders: Array.from({ length: WEEKS }, (_, w) =>
        reminders.filter((date) => date >= weekStart(w + 1) && date <= weekEnd(w + 1)),
      ),
    };
    factsByParent.set(parent, facts);
  }
  return facts;
}

function runningTotal(values: number[]): number[] {
  let total = 0;
  return values.map((v) => (total += v));
}
