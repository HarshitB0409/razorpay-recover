import { useState, type Dispatch } from "react";
import { splitWith, type AgentParent } from "@/lib/agent";
import { AGENT_PARENTS } from "@/lib/data";
import { isFinished, type DemoAction, type DemoState } from "@/lib/demo-state";
import { hourLabel, rupees, shortDate } from "@/lib/format";
import { buildPlan, splitError, weekStart, type PlanRow } from "@/lib/plan";
import { button, field } from "./ui";

const firstName = (name: string) => name.split(" ")[0];

export function SplitOffer({ state, dispatch }: { state: DemoState; dispatch: Dispatch<DemoAction> }) {
  const [chosenId, setChosenId] = useState("p07");
  const rows = isFinished(state)
    ? []
    : buildPlan(state.parents, state).filter((r) => r.planned.move === "split");
  const row = rows.find((r) => r.parent.id === chosenId) ?? rows[0];
  const payments = state.run?.weeks.flatMap((w) => w.payments) ?? [];
  const accepted = payments.filter((p) => p.kind === "split_first");

  return (
    <>
      <h2 className="text-xl font-semibold">Split offer</h2>
      {row ? (
        <>
          <label className="mt-4 grid w-fit gap-1 text-sm font-medium">
            Parent
            <select className={field} value={row.parent.id} onChange={(e) => setChosenId(e.target.value)}>
              {rows.map((r) => (
                <option key={r.parent.id} value={r.parent.id}>
                  {r.parent.parent}, {rupees(r.parent.amountDue)} due
                </option>
              ))}
            </select>
          </label>
          <Offer key={`${row.parent.id}-${row.planned.split!.firstAmount}`} row={row} state={state} dispatch={dispatch} />
        </>
      ) : (
        <p className="mt-2 text-slate-600">
          {isFinished(state) ? "All 4 weeks have run, so there are no open offers." : "No split offers in this week's plan."}
        </p>
      )}

      {accepted.length > 0 && (
        <section className="mt-8 max-w-3xl">
          <h3 className="font-semibold">Parents who took the offer</h3>
          <ul className="mt-2 divide-y divide-slate-200 text-sm">
            {accepted.map((first) => {
              const parent = AGENT_PARENTS.find((p) => p.id === first.id)!;
              const rest = payments.find((p) => p.id === first.id && p.kind === "split_rest");
              const owing = state.parents.find((p) => p.id === first.id);
              return (
                <li key={first.id} className="py-2.5">
                  <span className="font-medium">{parent.parent}</span> paid {rupees(first.amount)} in week {first.week}.{" "}
                  {rest
                    ? `The other ${rupees(rest.amount)} came in week ${rest.week}.`
                    : owing?.agreedSplit
                      ? `${rupees(owing.amountDue)} is left, due by ${shortDate(owing.agreedSplit.restBy)}.`
                      : "The rest was marked paid in cash."}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

function Offer({ row, state, dispatch }: { row: PlanRow; state: DemoState; dispatch: Dispatch<DemoAction> }) {
  const { parent, planned } = row;
  const split = planned.split!;
  const message = planned.message!;
  const [amount, setAmount] = useState(String(split.firstAmount));
  const first = Number(amount);
  const error = splitError(first, parent.amountDue, state.settings.minFirstPayment);
  const isChanged = first !== split.firstAmount;
  const shown = error ? split : splitWith(first, parent.amountDue, weekStart(state.week));

  return (
    <div className="mt-5 grid gap-8 md:grid-cols-2">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (error) return;
          dispatch(
            isChanged
              ? { type: "edit", id: parent.id, edit: { week: state.week, move: "split", date: planned.date, firstAmount: first } }
              : { type: "approve", ids: [parent.id] },
          );
        }}
      >
        <label className="grid w-fit gap-1 text-sm font-medium">
          First payment (₹)
          <input
            inputMode="numeric"
            className={`${field} w-36`}
            value={amount}
            aria-invalid={error !== null}
            aria-describedby="split-help"
            onChange={(e) => setAmount(e.target.value.trim())}
          />
        </label>
        <p id="split-help" role={error ? "alert" : undefined} className={`mt-1.5 text-sm ${error ? "font-medium text-red-700" : "text-slate-600"}`}>
          {error ?? `Your minimum is ${rupees(state.settings.minFirstPayment)}. You can change it in the Weekly plan settings.`}
        </p>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="submit"
            className={button.primary}
            disabled={error !== null || (!isChanged && row.status === "approved")}
          >
            {isChanged ? "Save and approve" : "Approve offer"}
          </button>
          <span role="status" className="text-sm font-medium text-slate-700">
            {row.status === "approved" && !isChanged && "Approved"}
            {row.status === "skipped" && !isChanged && "Skipped in the plan"}
          </span>
        </div>
        <p className="mt-5 text-sm text-slate-600">Why a split: {row.reason}</p>
      </form>

      <figure>
        <div className="rounded-lg bg-[#efeae2] p-4">
          <p className="max-w-sm rounded-lg rounded-tl-none bg-white p-3 text-[0.95rem] leading-relaxed shadow-sm">
            {offerText(parent, shown.firstAmount, shown.restBy)}
          </p>
        </div>
        <figcaption className="mt-2 space-y-2 text-sm text-slate-600">
          <p>
            {message.channel}, {shortDate(planned.date!)} at {hourLabel(message.hour)}.
            {message.language === "Hindi" && " Shown in English here; this parent's language is Hindi."}
          </p>
          <p>
            Sample text. In the real product, every message would use a pre-approved template: DLT-registered for
            SMS, utility template for WhatsApp. The agent picks the template and timing, never free text.
          </p>
        </figcaption>
      </figure>
    </div>
  );
}

function offerText(parent: AgentParent, firstAmount: number, restBy: string): string {
  return `Hi ${firstName(parent.parent)}, ${firstName(parent.student)}’s fee of ${rupees(parent.amountDue)} is pending. You can pay ${rupees(firstAmount)} now and the rest by ${shortDate(restBy)} on this link.`;
}
