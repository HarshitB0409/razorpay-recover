import { useMemo } from "react";
import { Bar, BarChart, ReferenceArea, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { DEFAULT_ASSUMPTIONS } from "@/lib/assumptions";
import { PARENTS } from "@/lib/data";
import { fullMonth, isFinished, type DemoState } from "@/lib/demo-state";
import { lakh, rupees } from "@/lib/format";
import { CHART } from "./chart";
import { useSummaries } from "./useSummaries";

const TOTAL = PARENTS.reduce((sum, p) => sum + p.amountDue, 0);
const WANTED = [DEFAULT_ASSUMPTIONS];

export function CashForecast({ state }: { state: DemoState }) {
  const { forecastPolicies } = state;
  const policies = useMemo(() => forecastPolicies ?? fullMonth(state), [forecastPolicies, state]);
  const forecast = useSummaries(policies, WANTED)(DEFAULT_ASSUMPTIONS);
  const collected = state.run?.collected.at(-1) ?? 0;
  const weeksRun = state.history.length;

  if (!forecast) return <p className="text-slate-600">Working out the forecast…</p>;
  const { low, high, insideShare } = forecast;

  return (
    <div className="max-w-3xl">
      <h2 className="text-xl font-semibold">
        {lakh(low).replace(" lakh", "")} to {lakh(high).replace("₹", "")} of the {lakh(TOTAL)} is likely this month
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        In 500 simulated months, the amount collected fell in this range {Math.round(insideShare * 100)}% of the time.
        {weeksRun === 0
          ? " It moves with your edits and skips until you run week 1."
          : " This is the forecast from the start of week 1, kept fixed so you can check it."}
      </p>

      <div className="mt-6" role="img" aria-label={`Forecast ${rupees(low)} to ${rupees(high)}. Collected so far ${rupees(collected)} of ${rupees(TOTAL)}.`}>
        <ResponsiveContainer width="100%" height={110} initialDimension={{ width: 640, height: 110 }}>
          <BarChart layout="vertical" data={[{ name: "Collected", collected }]} margin={{ left: 12, right: 28, top: 8, bottom: 0 }} accessibilityLayer={false}>
            <XAxis
              type="number"
              domain={[0, TOTAL]}
              ticks={[0, 100_000, 200_000, 300_000, TOTAL]}
              tickFormatter={(v: number) => (v === 0 ? "₹0" : lakh(v))}
              tick={{ fill: CHART.muted, fontSize: 12 }}
              axisLine={{ stroke: CHART.grid }}
              tickLine={false}
            />
            <YAxis type="category" dataKey="name" hide />
            <ReferenceArea x1={low} x2={high} fill={CHART.range} fillOpacity={1} />
            <Bar dataKey="collected" fill={CHART.agent} barSize={22} radius={[0, 4, 4, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <dl className="mt-3 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        <div className="flex items-baseline gap-2">
          <span aria-hidden className="h-3 w-3 shrink-0 self-center rounded-sm" style={{ background: CHART.agent }} />
          <dt>Collected {weeksRun === 0 ? "so far" : `after week ${weeksRun}`}</dt>
          <dd className="font-semibold tabular-nums">{rupees(collected)}</dd>
        </div>
        <div className="flex items-baseline gap-2">
          <span aria-hidden className="h-3 w-3 shrink-0 self-center rounded-sm" style={{ background: CHART.range }} />
          <dt>Forecast range</dt>
          <dd className="font-semibold tabular-nums">
            {rupees(low)} to {rupees(high)}
          </dd>
        </div>
      </dl>

      {isFinished(state) && (
        <p className="mt-5 font-medium">{compareWithForecast(collected, low, high)}</p>
      )}
      <p className="mt-6 text-sm text-slate-600">
        The forecast uses the same assumed chances as the simulation, so this only shows that the range is
        worked out correctly. A real forecast would have to learn those chances first.
      </p>
    </div>
  );
}

/** `low` and `high` are the rounded figures on screen, so the verdict always matches them. */
export function compareWithForecast(collected: number, low: number, high: number): string {
  const actual = `Collected ${rupees(collected)}`;
  if (collected < low) return `${actual}, which is ${rupees(low - collected)} below the forecast range.`;
  if (collected > high) return `${actual}, which is ${rupees(collected - high)} above the forecast range.`;
  return `${actual}, which is inside the forecast range.`;
}
