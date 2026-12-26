import type { AgentParent } from "./agent";
import { AGENT_PARENTS } from "./data";
import { buildPlan, editError, termsOf, type OwnerEdit, type PlanInputs } from "./plan";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

export interface DemoState extends PlanInputs {
  parents: AgentParent[];
  isPaused: boolean;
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
  | { type: "reset" };

export const INITIAL_STATE: DemoState = {
  parents: AGENT_PARENTS,
  week: 1,
  settings: DEFAULT_SETTINGS,
  isPaused: false,
  paidInCash: [],
  edits: {},
  decisions: {},
};

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  switch (action.type) {
    case "approve":
      return approve(state, action.ids);
    case "skip":
      return { ...state, decisions: { ...state.decisions, [action.id]: { status: "skipped" } } };
    case "undo_decision":
      return { ...state, decisions: without(state.decisions, action.id) };
    case "edit": {
      const parent = state.parents.find((p) => p.id === action.id);
      if (!parent || editError(action.edit, parent, state.settings)) return state;
      // The owner just chose this, so it doesn't need a second approval.
      const edited = {
        ...state,
        edits: { ...state.edits, [action.id]: action.edit },
        decisions: without(state.decisions, action.id),
      };
      return approve(edited, [action.id]);
    }
    case "undo_edit":
      return {
        ...state,
        edits: without(state.edits, action.id),
        decisions: without(state.decisions, action.id),
      };
    case "mark_paid_in_cash":
      return state.paidInCash.includes(action.id)
        ? state
        : {
            ...state,
            paidInCash: [...state.paidInCash, action.id],
            decisions: without(state.decisions, action.id),
          };
    case "undo_paid_in_cash":
      return { ...state, paidInCash: state.paidInCash.filter((id) => id !== action.id) };
    case "change_settings":
      return { ...state, settings: { ...state.settings, ...action.changes } };
    case "set_paused":
      return { ...state, isPaused: action.isPaused };
    case "reset":
      return INITIAL_STATE;
  }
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
