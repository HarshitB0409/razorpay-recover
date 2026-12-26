// Every chance the simulation uses. None of these is measured: they are guesses to be tested in a pilot.

/** The two a reviewer can move with the sliders. */
export interface Assumptions {
  /** Weekly chance a short-of-cash parent pays the first part of a split. Spec: 40%. */
  splitAcceptance: number;
  /** Chance a forgetful parent pays in a week they get a reminder. Spec: 40%. */
  reminderResponse: number;
}

export const DEFAULT_ASSUMPTIONS: Assumptions = { splitAcceptance: 0.4, reminderResponse: 0.4 };

export const CHANCES = {
  /** Spec. One draw, on the parent's usual payday. */
  salaryOnPayday: 0.85,
  /** Spec. Each reminder sent to a salary-day parent before their payday. */
  optOutPerEarlyReminder: 0.05,
  /** Spec. Added to reminder response when the message goes at the parent's usual hour. */
  usualHourBonus: 0.1,
  /** Spec. A forgetful parent in a week with no reminder. */
  forgetfulUnprompted: 0.05,
  /** Lowered from the spec's 50%: the more cautious figure where there is the least evidence. */
  splitRestWithinTwoWeeks: 0.3,
  /** Spec. A week, under the standard reminders or any move that isn't a split. */
  shortOfCashReminded: 0.08,
  /** Lowered from the spec's 40%, for the same reason. The week of the owner's first call. */
  firstOwnerCall: 0.2,
  /** Spec. A week, under the standard reminders, a repeat call or any other contact. */
  longOverdueReminded: 0.05,
  /** Spec for do-not-contact parents. My assumption for others nobody contacts that week. */
  unprompted: 0.03,
} as const;

export const SPLIT_REST_WEEKS = 2;

/** The weekly chance that adds up to the two-week chance. */
export const SPLIT_REST_PER_WEEK =
  1 - (1 - CHANCES.splitRestWithinTwoWeeks) ** (1 / SPLIT_REST_WEEKS);
