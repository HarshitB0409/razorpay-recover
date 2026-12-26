"use client";

import { useState, type KeyboardEvent } from "react";
import { CENTRE_NAME, PRODUCT_NAME } from "@/lib/copy";

const TABS = [
  { id: "plan", label: "Weekly plan" },
  { id: "split", label: "Split offer" },
  { id: "forecast", label: "Cash forecast" },
  { id: "results", label: "Results" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function Demo() {
  const [tab, setTab] = useState<TabId>("plan");
  const active = TABS.find((t) => t.id === tab)!;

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
        <h2 className="text-lg font-semibold">{active.label}</h2>
        <p className="mt-2 text-slate-600">Not built yet.</p>
      </section>
    </main>
  );
}
