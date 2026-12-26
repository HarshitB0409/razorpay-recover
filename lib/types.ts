export type ParentType =
  | "salary_day"
  | "forgetful"
  | "short_of_cash"
  | "long_overdue"
  | "do_not_contact";

export type Flag = "dispute" | "wrong_number" | "opted_out";

/** One payment. A month paid in two parts has two entries with the same `month`. */
export interface Payment {
  month: string;
  dueDate: string;
  paidDate: string;
  amountPaid: number;
  remindersSent: number;
  remindersOpened: number;
  /** Null when no message was opened, or when opens can't be seen (SMS). */
  hourOpened: number | null;
}

export interface Parent {
  id: string;
  parent: string;
  student: string;
  batch: string;
  language: "Hindi" | "English";
  whatsappOptIn: boolean;
  monthlyFee: number;
  amountDue: number;
  /** Due date of the oldest unpaid instalment. */
  dueDate: string;
  daysOverdue: number;
  /** Reminders already sent for the unpaid amount. */
  currentReminders: { sent: number; opened: number };
  history: Payment[];
  flags: Flag[];
  /** Hidden from the agent. Only the simulation may read this. */
  type: ParentType;
}

export interface Dataset {
  note: string;
  seed: number;
  today: string;
  totalStudents: number;
  paidUpStudents: number;
  parents: Parent[];
}
