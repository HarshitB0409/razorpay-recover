"use client";

import { useReducer, useState, type KeyboardEvent } from "react";
import { CENTRE_NAME, PRODUCT_NAME } from "@/lib/copy";
import { INITIAL_STATE, demoReducer, type DemoAction } from "@/lib/demo-state";
import { ControlBar } from "./ControlBar";
import { WeeklyPlan } from "./WeeklyPlan";

const TABS = [
  { id: "plan", label: "Weekly plan" },
  { id: "split", label: "Split offer" },
  { id: "forecast", label: "Cash forecast" },
  { id: "results", label: "Results" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function Demo() {
  const [tab, setTab] = useState<TabId>("plan");
  const [state, dispatch] = useReducer(demoReducer, INITIAL_STATE);
  // Changing the key on reset also clears what the screens keep to themselves, like open editors.
  const [resets, setResets] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const active = TABS.find((t) => t.id === tab)!;

  function act(action: DemoAction) {
    setNotice(null);
    if (action.type === "reset") setResets(resets + 1);
    dispatch(action);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = TABS.findIndex((t) => t.id === tab);
    const next = TABS[(index + step + TABS.length) % TABS.length];
    setTab(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{PRODUCT_NAME}</h1>
        <p className="mt-1 text-slate-600">{CENTRE_NAME}</p>
      </header>

      <ControlBar
        state={state}
        dispatch={act}
        onRunWeek={() => setNotice("Nothing was run: the simulation isn't built yet.")}
      />
      {notice && (
        <p role="status" className="mt-3 rounded-md bg-slate-100 px-4 py-2 text-sm text-slate-800">
          {notice}
        </p>
      )}

      <div
        role="tablist"
        aria-label="Screens"
        onKeyDown={onTabKeyDown}
        className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-200"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={t.id === tab}
            aria-controls="screen"
            tabIndex={t.id === tab ? 0 : -1}
            onClick={() => setTab(t.id)}
            className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium ${
              t.id === tab
                ? "border-blue-700 text-blue-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section id="screen" role="tabpanel" aria-labelledby={`tab-${tab}`} className="py-6">
        {tab === "plan" ? (
          <WeeklyPlan key={resets} state={state} dispatch={act} />
        ) : (
          <>
            <h2 className="text-xl font-semibold">{active.label}</h2>
            <p className="mt-2 text-slate-600">Not built yet.</p>
          </>
        )}
      </section>
    </main>
  );
}
