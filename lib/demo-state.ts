import type { AgentParent } from "./agent";
import { DEFAULT_ASSUMPTIONS, type Assumptions } from "./assumptions";
import { AGENT_PARENTS, PARENTS } from "./data";
import { hourLabel, rupees } from "./format";
import {
  MOVE_LABELS,
  WEEKS,
  buildPlan,
  editError,
  termsOf,
  type OwnerEdit,
  type PlanInputs,
} from "./plan";
import { CHART_SEED } from "./random";
import { DEFAULT_SETTINGS, type Settings } from "./settings";
import { simulate, type RunResult, type WeekPolicy } from "./simulate";
import { activityLine, paymentLine, plural } from "./story";

export interface LogEntry {
  week: number;
  text: string;
  /** Typing in a settings box replaces the last entry instead of adding one per keystroke. */
  setting?: keyof Settings;
}

export interface DemoState extends PlanInputs {
  /** Parents who still owe at the start of `week`. After the last week, `week` is 5. */
  parents: AgentParent[];
  isPaused: boolean;
  /** What the owner had in place in each week that has run. */
  history: WeekPolicy[];
  run: RunResult | null;
  /** The plan the month's forecast was made from. Set when week 1 runs, then never changed. */
  forecastPolicies: WeekPolicy[] | null;
  log: LogEntry[];
  /** The sliders. They only feed the what-if on the Results screen. */
  assumptions: Assumptions;
  movedSlider: keyof Assumptions;
}

export type DemoAction =
  | { type: "approve"; ids: string[] }
  | { type: "skip"; id: string }
  | { type: "undo_decision"; id: string }
  | { type: "edit"; id: string; edit: OwnerEdit }
  | { type: "undo_edit"; id: string }
  | { type: "mark_paid_in_cash"; id: string }
  | { type: "undo_paid_in_cash"; id: string }
  | { type: "change_settings"; changes: Partial<Settings> }
  | { type: "set_paused"; isPaused: boolean }
  | { type: "run_week" }
  | { type: "move_slider"; slider: keyof Assumptions; value: number }
  | { type: "reset_sliders" }
  | { type: "reset" };

export const INITIAL_STATE: DemoState = {
  parents: AGENT_PARENTS,
  week: 1,
  settings: DEFAULT_SETTINGS,
  isPaused: false,
  paidInCash: [],
  edits: {},
  decisions: {},
  history: [],
  run: null,
  forecastPolicies: null,
  log: [],
  assumptions: DEFAULT_ASSUMPTIONS,
  movedSlider: "splitAcceptance",
};

/** The parts of the state that decide how a month plays out. */
type OwnerChoices = PlanInputs & Pick<DemoState, "history">;

export function isFinished(state: Pick<DemoState, "week">): boolean {
  return state.week > WEEKS;
}

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  switch (action.type) {
    case "reset":
      return INITIAL_STATE;
    case "move_slider":
      return {
        ...state,
        assumptions: { ...state.assumptions, [action.slider]: action.value },
        movedSlider: action.slider,
      };
    case "reset_sliders":
      return { ...state, assumptions: DEFAULT_ASSUMPTIONS };
  }
  // Once week 4 has run, the plan is closed.
  if (isFinished(state)) return state;

  switch (action.type) {
    case "approve":
      return approve(state, action.ids);
    case "skip":
      return { ...state, decisions: { ...state.decisions, [action.id]: { status: "skipped" } } };
    case "undo_decision":
      return { ...state, decisions: without(state.decisions, action.id) };
    case "edit": {
      const parent = state.parents.find((p) => p.id === action.id);
      const before = buildPlan(state.parents, state).find((r) => r.parent.id === action.id);
      if (!parent || !before?.canEdit || editError(action.edit, parent, state.settings)) return state;
      // The owner just chose this, so it doesn't need a second approval.
      const edited = {
        ...state,
        edits: { ...state.edits, [action.id]: action.edit },
        decisions: without(state.decisions, action.id),
      };
      const { move, firstAmount } = action.edit;
      const terms = firstAmount ? ` with ${rupees(firstAmount)} first` : "";
      const text =
        move === before.planned.move
          ? `Owner changed the details for ${parent.parent}: ${MOVE_LABELS[move]}${terms}.`
          : `Owner changed ${parent.parent} from ${MOVE_LABELS[before.planned.move]} to ${MOVE_LABELS[move]}${terms}.`;
      return addLog(approve(edited, [action.id]), text);
    }
    case "undo_edit":
      return addLog(
        {
          ...state,
          edits: without(state.edits, action.id),
          decisions: without(state.decisions, action.id),
        },
        `Owner went back to the agent's move for ${nameOf(action.id)}.`,
      );
    case "mark_paid_in_cash":
      return state.paidInCash.includes(action.id)
        ? state
        : addLog(
            {
              ...state,
              paidInCash: [...state.paidInCash, action.id],
              decisions: without(state.decisions, action.id),
            },
            `Owner marked ${nameOf(action.id)} paid in cash.`,
          );
    case "undo_paid_in_cash":
      return addLog(
        { ...state, paidInCash: state.paidInCash.filter((id) => id !== action.id) },
        `Owner undid the cash payment for ${nameOf(action.id)}.`,
      );
    case "change_settings":
      return changeSettings(state, action.changes);
    case "set_paused":
      return addLog(
        { ...state, isPaused: action.isPaused },
        action.isPaused ? "Owner paused the agent." : "Owner switched the agent back on.",
      );
    case "run_week":
      return state.isPaused ? state : runWeek(state);
  }
}

function runWeek(state: DemoState): DemoState {
  const { week } = state;
  const rows = buildPlan(state.parents, state);
  const count = (status: string) => rows.filter((r) => r.status === status).length;
  const policy: WeekPolicy = {
    ...ownerInputs(state),
    notApproved: rows
      .filter((r) => r.status === "skipped" || r.status === "waiting")
      .map((r) => r.parent.id),
  };
  const history = [...state.history, policy];
  const run = simulate(PARENTS, history, DEFAULT_ASSUMPTIONS, CHART_SEED);
  const undecided = count("waiting");

  let next: DemoState = {
    ...state,
    history,
    run,
    parents: run.stillOwing,
    decisions: {},
    forecastPolicies: state.forecastPolicies ?? fillWeeks([policy], policy),
  };
  next = addLog(
    next,
    `Owner approved ${plural(count("approved"), "move")}, skipped ${count("skipped")}${undecided > 0 ? `, left ${undecided} undecided` : ""}.`,
  );
  next = addLog(next, activityLine(run, week));
  next = addLog(next, paymentLine(run, week));
  return { ...next, week: week + 1 };
}

function ownerInputs({ settings, edits, paidInCash }: OwnerChoices) {
  return { settings, edits, paidInCash };
}

/** Weeks still to come, assuming the owner approves whatever the agent proposes. */
function fillWeeks(policies: WeekPolicy[], latest: Omit<WeekPolicy, "notApproved">): WeekPolicy[] {
  const later: WeekPolicy = { ...latest, notApproved: [] };
  return [...policies, ...Array<WeekPolicy>(WEEKS - policies.length).fill(later)];
}

/** All 4 weeks: what the owner really did, then what is on screen now, then approve everything. */
export function fullMonth(state: OwnerChoices): WeekPolicy[] {
  if (isFinished(state)) return state.history;
  const skipped = Object.keys(state.decisions).filter((id) => state.decisions[id].status === "skipped");
  const current = { ...ownerInputs(state), notApproved: skipped };
  return fillWeeks([...state.history, current], current);
}

function changeSettings(state: DemoState, changes: Partial<Settings>): DemoState {
  let next: DemoState = { ...state, settings: { ...state.settings, ...changes } };
  for (const setting of Object.keys(changes) as (keyof Settings)[]) {
    next = addLog(next, describeSetting(setting, state.settings, next.settings), setting);
  }
  return next;
}

function describeSetting(setting: keyof Settings, before: Settings, after: Settings): string {
  if (setting === "minFirstPayment") {
    return `Owner set the minimum first payment to ${rupees(after.minFirstPayment)}.`;
  }
  if (setting === "doNotContact") {
    const added = after.doNotContact.find((id) => !before.doNotContact.includes(id));
    const removed = before.doNotContact.find((id) => !after.doNotContact.includes(id));
    return added
      ? `Owner added ${nameOf(added)} to the do-not-contact list.`
      : `Owner removed ${removed ? nameOf(removed) : "a parent"} from the do-not-contact list.`;
  }
  return after.quietStart === after.quietEnd
    ? "Owner turned quiet hours off."
    : `Owner set quiet hours to ${hourLabel(after.quietStart)} to ${hourLabel(after.quietEnd)}.`;
}

function addLog(state: DemoState, text: string, setting?: keyof Settings): DemoState {
  const last = state.log.at(-1);
  const replacesLast =
    setting === "minFirstPayment" && last?.setting === setting && last.week === state.week;
  const log = replacesLast ? state.log.slice(0, -1) : state.log;
  return { ...state, log: [...log, { week: state.week, text, setting }] };
}

function nameOf(id: string): string {
  return AGENT_PARENTS.find((p) => p.id === id)!.parent;
}

/** Skipped rows, rows with an error and rows paid in cash are left alone. */
function approve(state: DemoState, ids: string[]): DemoState {
  const decisions = { ...state.decisions };
  for (const row of buildPlan(state.parents, state)) {
    if (ids.includes(row.parent.id) && row.status === "waiting" && !row.error) {
      decisions[row.parent.id] = { status: "approved", terms: termsOf(row.planned) };
    }
  }
  return { ...state, decisions };
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const copy = { ...record };
  delete copy[key];
  return copy;
}
