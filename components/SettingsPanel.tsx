import { useState, type Dispatch } from "react";
import { AGENT_PARENTS } from "@/lib/data";
import type { DemoAction, DemoState } from "@/lib/demo-state";
import { hourLabel } from "@/lib/format";
import { button, field } from "./ui";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export function SettingsPanel({ state, dispatch }: { state: DemoState; dispatch: Dispatch<DemoAction> }) {
  const { settings, parents } = state;
  const [minimum, setMinimum] = useState(String(settings.minFirstPayment));
  const minimumIsValid = /^\d+$/.test(minimum) && Number(minimum) > 0;
  const listed = AGENT_PARENTS.filter((p) => settings.doNotContact.includes(p.id));
  const change = (changes: Partial<typeof settings>) => dispatch({ type: "change_settings", changes });

  return (
    <details className="mt-4 rounded-md border border-slate-200">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Settings</summary>
      <div className="grid gap-6 border-t border-slate-200 p-4 md:grid-cols-3">
        <div>
          <label className="grid gap-1 text-sm font-medium">
            Minimum first payment (₹)
            <input
              inputMode="numeric"
              className={`${field} w-32`}
              value={minimum}
              aria-invalid={!minimumIsValid}
              onChange={(e) => {
                const value = e.target.value.trim();
                setMinimum(value);
                if (/^\d+$/.test(value) && Number(value) > 0) change({ minFirstPayment: Number(value) });
              }}
            />
          </label>
          <p role={minimumIsValid ? undefined : "alert"} className={`mt-1 text-sm ${minimumIsValid ? "text-slate-600" : "font-medium text-red-700"}`}>
            {minimumIsValid
              ? "The agent never offers a split below this."
              : `Enter whole rupees. Still using ₹${settings.minFirstPayment.toLocaleString("en-IN")}.`}
          </p>
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Quiet hours</legend>
          <div className="mt-1 flex items-center gap-2 text-sm">
            <select aria-label="Quiet hours start" className={field} value={settings.quietStart} onChange={(e) => change({ quietStart: Number(e.target.value) })}>
              {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
            to
            <select aria-label="Quiet hours end" className={field} value={settings.quietEnd} onChange={(e) => change({ quietEnd: Number(e.target.value) })}>
              {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {settings.quietStart === settings.quietEnd ? "Quiet hours are off." : "No messages between these times."}
          </p>
        </fieldset>

        <div>
          <label className="grid gap-1 text-sm font-medium">
            Do-not-contact list
            <select
              className={field}
              value=""
              onChange={(e) => change({ doNotContact: [...settings.doNotContact, e.target.value] })}
            >
              <option value="" disabled>Add a parent</option>
              {parents.filter((p) => !settings.doNotContact.includes(p.id)).map((p) => (
                <option key={p.id} value={p.id}>{p.parent}</option>
              ))}
            </select>
          </label>
          {listed.length === 0 ? (
            <p className="mt-1 text-sm text-slate-600">Nobody added yet.</p>
          ) : (
            <ul className="mt-1 text-sm">
              {listed.map((p) => (
                <li key={p.id} className="flex items-center justify-between">
                  {p.parent}
                  <button
                    type="button"
                    className={button.quiet}
                    aria-label={`Remove ${p.parent} from the do-not-contact list`}
                    onClick={() => change({ doNotContact: settings.doNotContact.filter((id) => id !== p.id) })}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </details>
  );
}
