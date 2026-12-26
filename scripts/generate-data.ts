import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { TODAY, addDays, addMonths, daysBetween } from "../lib/dates";
import { findPaymentWindow } from "../lib/history";
import { SEED, createRandom } from "../lib/random";
import type { Dataset, Flag, Parent, ParentType, Payment } from "../lib/types";

const EXPECTED_TOTAL = 380_000;
const REMINDER_DAYS = [3, 7, 10];
const HISTORY_MONTHS = 6;

const TYPES: Record<ParentType, { count: number; amountDue: number; monthlyFee: number }> = {
  salary_day: { count: 8, amountDue: 10_000, monthlyFee: 10_000 },
  forgetful: { count: 7, amountDue: 10_000, monthlyFee: 10_000 },
  short_of_cash: { count: 6, amountDue: 14_000, monthlyFee: 14_000 },
  // Due in early November, so the December instalment is unpaid too: 2 x 11,000.
  long_overdue: { count: 5, amountDue: 22_000, monthlyFee: 11_000 },
  do_not_contact: { count: 4, amountDue: 9_000, monthlyFee: 9_000 },
};

// Made-up families. The first one is the example in the spec.
const FAMILIES: [parent: string, student: string, surname: string][] = [
  ["Sunita", "Aarav", "Verma"], ["Rajesh", "Ananya", "Sharma"], ["Meena", "Rohan", "Gupta"],
  ["Imran", "Zoya", "Khan"], ["Kavita", "Ishaan", "Meena"], ["Suresh", "Priya", "Yadav"],
  ["Farida", "Ayaan", "Ansari"], ["Manoj", "Diya", "Jain"], ["Gurpreet", "Simran", "Singh"],
  ["Lakshmi", "Karthik", "Iyer"], ["Dinesh", "Neha", "Choudhary"], ["Rekha", "Aditya", "Mishra"],
  ["Anil", "Tanvi", "Agarwal"], ["Pooja", "Vivaan", "Saxena"], ["Mahesh", "Riya", "Patel"],
  ["Shabana", "Arman", "Qureshi"], ["Vinod", "Kriti", "Rathore"], ["Geeta", "Yash", "Tiwari"],
  ["Thomas", "Anna", "Mathew"], ["Sanjay", "Mihir", "Joshi"], ["Nirmala", "Sneha", "Pandey"],
  ["Harish", "Dev", "Soni"], ["Usha", "Nandini", "Rao"], ["Prakash", "Kabir", "Malhotra"],
  ["Savita", "Aditi", "Kulkarni"], ["Ramesh", "Lakshya", "Gurjar"], ["Bhavna", "Harsh", "Mehta"],
  ["Ashok", "Pallavi", "Nair"], ["Kiran", "Om", "Deshmukh"], ["Salma", "Rehan", "Sheikh"],
];

export function buildDataset(seed = SEED): Dataset {
  const random = createRandom(seed);
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const pick = <T,>(items: readonly T[]) => items[int(0, items.length - 1)];
  const shuffle = <T,>(items: readonly T[]) => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = int(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  function payment(
    dueDate: string,
    daysLate: number,
    amountPaid: number,
    usualHour: number | null,
    minOpened: number,
  ): Payment {
    const remindersSent = REMINDER_DAYS.filter((d) => d < daysLate).length;
    const remindersOpened =
      usualHour === null ? 0 : int(Math.min(minOpened, remindersSent), remindersSent);
    return {
      month: dueDate.slice(0, 7),
      dueDate,
      paidDate: addDays(dueDate, daysLate),
      amountPaid,
      remindersSent,
      remindersOpened,
      hourOpened: remindersOpened > 0 ? usualHour : null,
    };
  }

  const pastDueDates = (dueDate: string, months = HISTORY_MONTHS) =>
    Array.from({ length: months }, (_, i) => addMonths(dueDate, i - months));

  /** Redraw until the payments don't look like a payday habit by accident. */
  function withoutPaymentWindow(draw: () => Payment[]): Payment[] {
    for (let attempt = 0; attempt < 1000; attempt++) {
      const history = draw();
      if (!findPaymentWindow(history)) return history;
    }
    throw new Error("Could not draw a history without a payment window");
  }

  type Behaviour = Pick<
    Parent,
    "dueDate" | "history" | "flags" | "whatsappOptIn" | "currentReminders"
  >;

  const behaviours: Record<ParentType, (index: number) => Behaviour> = {
    // Paid on the 2nd to 4th every month, usually on the same day.
    salary_day(index) {
      const dueDate = "2026-12-25";
      const usualDay = [2, 2, 2, 3, 3, 3, 4, 4][index];
      const whatsappOptIn = index !== 0;
      const hour = whatsappOptIn ? pick([13, 19, 20, 21]) : null;
      let days: number[];
      do {
        days = shuffle([usualDay, usualDay, usualDay, usualDay, 2, int(2, 4)]);
      } while (!days.slice(-4).includes(2));
      return {
        dueDate,
        flags: [],
        whatsappOptIn,
        currentReminders: { sent: 0, opened: 0 },
        history: pastDueDates(dueDate).map((due, i) => {
          const paidDate = `${addMonths(due, 1).slice(0, 8)}0${days[i]}`;
          return payment(due, daysBetween(due, paidDate), 10_000, hour, 0);
        }),
      };
    },

    // Paid 1 to 3 days after whichever reminder worked. Two have only 2 months of history.
    forgetful(index) {
      const dueDate = "2026-12-25";
      const months = index < 2 ? 2 : HISTORY_MONTHS;
      const whatsappOptIn = index !== 0;
      const hour = whatsappOptIn ? pick([13, 19, 20, 20, 21]) : null;
      return {
        dueDate,
        flags: [],
        whatsappOptIn,
        currentReminders: { sent: 0, opened: 0 },
        history: withoutPaymentWindow(() =>
          pastDueDates(dueDate, months).map((due) =>
            payment(due, pick([int(4, 6), int(8, 10), int(11, 13)]), 10_000, hour, 1),
          ),
        ),
      };
    },

    // Reminders for the full amount didn't work; often paid in two halves.
    short_of_cash(index) {
      const dueDate = "2026-12-01";
      const isSpecExample = index === 0;
      const hour = isSpecExample ? 20 : pick([13, 19, 20, 21]);
      return {
        dueDate,
        flags: [],
        whatsappOptIn: true,
        currentReminders: { sent: 3, opened: int(1, 2) },
        history: withoutPaymentWindow(() => {
          const inParts = shuffle([true, true, true, false, false]).concat(true);
          return pastDueDates(dueDate).flatMap((due, i) => {
            const isLast = i === HISTORY_MONTHS - 1;
            const daysLate = isSpecExample && isLast ? 18 : int(12, 22);
            const first = payment(due, daysLate, inParts[i] ? 7_000 : 14_000, hour, 1);
            if (isSpecExample && isLast) first.remindersOpened = 2;
            if (!inParts[i]) return [first];
            const rest: Payment = {
              ...first,
              paidDate: addDays(first.paidDate, int(8, 14)),
              remindersSent: 0,
              remindersOpened: 0,
              hourOpened: null,
            };
            return [first, rest];
          });
        }),
      };
    },

    // 45+ days late, and none of the 3 reminders was opened.
    long_overdue(index) {
      const dueDate = ["2026-11-01", "2026-11-03", "2026-11-05", "2026-11-08", "2026-11-10"][index];
      const hour = pick([13, 19, 20, 21]);
      return {
        dueDate,
        flags: [],
        whatsappOptIn: true,
        currentReminders: { sent: 3, opened: 0 },
        history: withoutPaymentWindow(() =>
          pastDueDates(dueDate).map((due) => payment(due, int(5, 25), 11_000, hour, 0)),
        ),
      };
    },

    do_not_contact(index) {
      const dueDate = ["2026-12-05", "2026-12-08", "2026-12-10", "2026-12-12"][index];
      const flag = (["dispute", "dispute", "wrong_number", "opted_out"] as Flag[])[index];
      const hour = pick([13, 19, 20, 21]);
      return {
        dueDate,
        flags: [flag],
        whatsappOptIn: flag !== "opted_out",
        currentReminders: { sent: 1, opened: 0 },
        history: withoutPaymentWindow(() =>
          pastDueDates(dueDate).map((due) => payment(due, int(1, 14), 9_000, hour, 0)),
        ),
      };
    },
  };

  const [example, ...others] = FAMILIES;
  const families = shuffle(others);
  const drafts = (Object.keys(TYPES) as ParentType[]).flatMap((type) =>
    Array.from({ length: TYPES[type].count }, (_, index) => {
      const isSpecExample = type === "short_of_cash" && index === 0;
      const [parent, student, surname] = isSpecExample ? example : families.pop()!;
      const { amountDue, monthlyFee } = TYPES[type];
      const behaviour = behaviours[type](index);
      return {
        parent: `${parent} ${surname}`,
        student: `${student} ${surname}`,
        batch: isSpecExample ? "JEE 2027" : pick(["JEE 2027", "JEE 2028"]),
        language: isSpecExample ? ("Hindi" as const) : pick(["Hindi", "English"] as const),
        whatsappOptIn: behaviour.whatsappOptIn,
        monthlyFee,
        amountDue,
        dueDate: behaviour.dueDate,
        daysOverdue: daysBetween(behaviour.dueDate, TODAY),
        currentReminders: behaviour.currentReminders,
        history: behaviour.history,
        flags: behaviour.flags,
        type,
      };
    }),
  );

  // Mix the types so an id says nothing about behaviour. The spec's example is p07.
  const example07 = drafts.find((d) => d.parent === "Sunita Verma")!;
  const ordered = shuffle(drafts.filter((d) => d !== example07));
  ordered.splice(6, 0, example07);

  return {
    note: "Synthetic data. Every person here is made up.",
    seed,
    today: TODAY,
    totalStudents: 120,
    paidUpStudents: 90,
    parents: ordered.map((draft, i) => ({
      id: `p${String(i + 1).padStart(2, "0")}`,
      ...draft,
    })),
  };
}

export function checkDataset({ parents, totalStudents, paidUpStudents }: Dataset): void {
  const total = parents.reduce((sum, p) => sum + p.amountDue, 0);
  if (total !== EXPECTED_TOTAL) throw new Error(`Total is Rs ${total}, not Rs ${EXPECTED_TOTAL}`);
  if (parents.length !== 30) throw new Error(`${parents.length} parents, not 30`);
  if (paidUpStudents + parents.length !== totalStudents) throw new Error("Student count is off");
}

function main() {
  const dataset = buildDataset();
  checkDataset(dataset);
  const file = resolve("data/parents.json");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(dataset, null, 2) + "\n");

  const rupees = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;
  console.table(
    (Object.keys(TYPES) as ParentType[]).map((type) => {
      const group = dataset.parents.filter((p) => p.type === type);
      return {
        type,
        parents: group.length,
        each: rupees(group[0].amountDue),
        total: rupees(group.reduce((sum, p) => sum + p.amountDue, 0)),
        ids: group.map((p) => p.id).join(" "),
      };
    }),
  );
  const total = dataset.parents.reduce((sum, p) => sum + p.amountDue, 0);
  console.log(`30 overdue parents owe ${rupees(total)}. 90 of 120 students are paid up.`);
}

if (process.argv[1]?.endsWith("generate-data.ts")) main();
