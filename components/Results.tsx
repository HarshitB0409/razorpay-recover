import { useMemo, type Dispatch } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DEFAULT_ASSUMPTIONS, type Assumptions } from "@/lib/assumptions";
import { SIMULATION_LABEL } from "@/lib/copy";
import { PARENTS } from "@/lib/data";
import { fullMonth, isFinished, type DemoAction, type DemoState } from "@/lib/demo-state";
import { rupees } from "@/lib/format";
import { WEEKS } from "@/lib/plan";
import { CHART_SEED } from "@/lib/random";
import { RUN_COUNT, SLIDER_VALUES, describeLead, type RunSummary } from "@/lib/runs";
import { simulate, type RunResult } from "@/lib/simulate";
import { learningLine } from "@/lib/story";
import { compareWithForecast } from "./CashForecast";
import { CHART } from "./chart";
import { button } from "./ui";
import { useSummaries } from "./useSummaries";

const SLIDERS: Record<keyof Assumptions, { label: string; name: string; help: string }> = {
  splitAcceptance: {
    label: "Split acceptance",
    name: "split acceptance",
    help: "Weekly chance a short-of-cash parent pays the first part when offered a split.",
  },
  reminderResponse: {
    label: "Reminder response",
    name: "reminder response",
    help: "Chance a forgetful parent pays in a week they get a reminder, under both treatments.",
  },
};

const percent = (share: number) => `${Math.round(share * 100)}%`;
const DEFAULTS_ONLY = [DEFAULT_ASSUMPTIONS];

export function Results({ state, dispatch }: { state: DemoState; dispatch: Dispatch<DemoAction> }) {
  const { assumptions, movedSlider, run } = state;
  const isWhatIf =
    assumptions.splitAcceptance !== DEFAULT_ASSUMPTIONS.splitAcceptance ||
    assumptions.reminderResponse !== DEFAULT_ASSUMPTIONS.reminderResponse;
  const isFullMonth = isWhatIf || isFinished(state);

  // Rebuilt only when the owner's choices change, not when a slider moves.
  const { week, history, settings, edits, paidInCash, decisions } = state;
  const policies = useMemo(
    () => fullMonth({ week, history, settings, edits, paidInCash, decisions }),
    [week, history, settings, edits, paidInCash, decisions],
  );
  const shown = useMemo(
    () => (isWhatIf ? simulate(PARENTS, policies, assumptions, CHART_SEED) : run),
    [isWhatIf, policies, assumptions, run],
  );

  const range = SLIDER_VALUES.map((value) => ({ ...assumptions, [movedSlider]: value }));
  const summaryOf = useSummaries(policies, isFullMonth ? [assumptions, ...range] : []);
  const summary = summaryOf(assumptions);
  const points = range.flatMap((a) => {
    const s = summaryOf(a);
    return s ? [{ value: a[movedSlider], averageGap: s.averageGap }] : [];
  });

  return (
    <>
      <h2 className="text-xl font-semibold">
        {isWhatIf
          ? `What if: ${percent(assumptions.splitAcceptance)} split acceptance, ${percent(assumptions.reminderResponse)} reminder response`
          : isFinished(state)
            ? "Results after 4 weeks"
            : `Results, ${history.length} of ${WEEKS} weeks run`}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Rupees recovered as a share of rupees overdue. The same 30 parents, with the same luck, under both treatments.
        {paidInCash.length > 0 && " Parents marked paid in cash are left out of both lines."}
      </p>

      <div className="mt-5 grid gap-x-10 gap-y-8 lg:grid-cols-[3fr_2fr]">
        <div>
          {shown ? (
            <>
              <RecoveryChart run={shown} />
              {isFullMonth && <Gap run={shown} summary={summary} assumptions={assumptions} />}
            </>
          ) : (
            <p className="rounded-md bg-slate-50 px-4 py-10 text-center text-slate-600">
              Approve the plan and run week 1 to see the first results.
            </p>
          )}
        </div>

        <section aria-labelledby="sliders-title">
          <h3 id="sliders-title" className="font-semibold">Test the assumptions</h3>
          <p className="mt-1 text-sm font-medium text-amber-950">{SIMULATION_LABEL}</p>
          {(Object.keys(SLIDERS) as (keyof Assumptions)[]).map((slider) => (
            <label key={slider} className="mt-5 block text-sm">
              <span className="flex justify-between font-medium">
                {SLIDERS[slider].label}
                <span className="tabular-nums">{percent(assumptions[slider])}</span>
              </span>
              <input
                type="range"
                min={10}
                max={60}
                step={5}
                value={Math.round(assumptions[slider] * 100)}
                aria-valuetext={percent(assumptions[slider])}
                onChange={(e) => dispatch({ type: "move_slider", slider, value: Number(e.target.value) / 100 })}
                className="mt-2 w-full accent-blue-700"
              />
              <span className="mt-1 block text-slate-600">{SLIDERS[slider].help}</span>
            </label>
          ))}
          {isFullMonth && (
            <p role="status" className="mt-5 font-medium">
              {points.length === SLIDER_VALUES.length
                ? `${describeLead(points, SLIDERS[movedSlider].name)}.`
                : "Checking the whole range…"}
              <span className="mt-1 block text-sm font-normal text-slate-600">
                Based on the average of {RUN_COUNT} runs at each {SLIDERS[movedSlider].name} value from 10% to 60%.
              </span>
            </p>
          )}
          {isWhatIf && (
            <button type="button" className={`${button.secondary} mt-4`} onClick={() => dispatch({ type: "reset_sliders" })}>
              Back to 40% and 40%
            </button>
          )}
          <p className="mt-4 text-sm text-slate-600">
            Moving a slider replays all 4 weeks with your same decisions. It doesn&apos;t change the plan or the forecast.
          </p>
        </section>
      </div>

      {shown && <WeekTable run={shown} summary={isFullMonth ? summary : undefined} />}
      {isFinished(state) && run && <ForecastCheck state={state} collected={run.collected[WEEKS - 1]} />}

      {run && (
        <section className="mt-10 max-w-3xl">
          <h3 className="font-semibold">What the agent learned</h3>
          <ul className="mt-2 divide-y divide-slate-200 text-sm">
            {run.weeks.map((_, i) => (
              <li key={i} className="py-2.5">
                <span className="font-medium">Week {i + 1}:</span> {learningLine(run, i + 1, edits)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10 max-w-3xl">
        <h3 className="font-semibold">Activity log</h3>
        {state.log.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Your actions and the agent&apos;s will be listed here.</p>
        ) : (
          <ul className="mt-2 text-sm">
            {state.log.map((entry, i) => (
              <li key={i} className="border-b border-slate-100 py-1.5">
                <span className="font-medium">Week {entry.week}:</span> {entry.text}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** The plot is 230px tall for 0% to 100%: 300px less the legend, margins and week labels. */
const PIXELS_PER_POINT = 2.3;
const MIN_LABEL_GAP = 20;

function RecoveryChart({ run }: { run: RunResult }) {
  const data = [
    { week: "Start", agent: 0, standard: 0 },
    ...run.agentPercent.map((agent, i) => ({ week: `Week ${i + 1}`, agent, standard: run.standardPercent[i] })),
  ];
  // Keeps all 4 weeks on the axis while the demo is part-way through.
  const padded = [
    ...data,
    ...Array.from({ length: WEEKS + 1 - data.length }, (_, i) => ({ week: `Week ${data.length + i}` })),
  ];
  const last = data.length - 1;
  const end = data[last];
  // Push the two end labels apart when the lines finish too close together to read both.
  const shift = Math.max(0, (MIN_LABEL_GAP - Math.abs(end.agent - end.standard) * PIXELS_PER_POINT) / 2);
  const agentIsHigher = end.agent >= end.standard;
  const lines = [
    { key: "agent", name: "Agent", colour: CHART.agent, labelShift: agentIsHigher ? -shift : shift },
    { key: "standard", name: "Standard 3 reminders", colour: CHART.standard, labelShift: agentIsHigher ? shift : -shift },
  ];
  return (
    <ResponsiveContainer width="100%" height={300} initialDimension={{ width: 640, height: 300 }}>
      <LineChart data={padded} margin={{ left: 0, right: 44, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="week" tick={{ fill: CHART.muted, fontSize: 12 }} axisLine={{ stroke: CHART.grid }} tickLine={false} />
        <YAxis
          domain={[0, 100]}
          ticks={[0, 25, 50, 75, 100]}
          tickFormatter={(v: number) => `${v}%`}
          tick={{ fill: CHART.muted, fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          width={44}
        />
        <Tooltip formatter={(value) => `${Math.round(Number(value))}%`} itemStyle={{ color: CHART.ink }} cursor={{ stroke: CHART.muted }} />
        <Legend verticalAlign="top" align="left" height={32} itemSorter={null} formatter={(name) => <span style={{ color: CHART.ink }}>{name}</span>} />
        {lines.map(({ key, name, colour, labelShift }) => (
          <Line
            key={key}
            dataKey={key}
            name={name}
            stroke={colour}
            strokeWidth={2}
            isAnimationActive={false}
            dot={{ r: 4, fill: colour, stroke: "#fff", strokeWidth: 2 }}
            activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }}
            label={({ x, y, index, value }) =>
              index === last ? (
                <text x={Number(x) + 10} y={Number(y) + 4 + labelShift} fill={CHART.ink} fontSize={13} fontWeight={600}>
                  {Math.round(Number(value))}%
                </text>
              ) : (
                <g />
              )
            }
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

function Gap({
  run,
  summary,
  assumptions,
}: {
  run: RunResult;
  summary: RunSummary | undefined;
  assumptions: Assumptions;
}) {
  const gap = run.agentPercent[WEEKS - 1] - run.standardPercent[WEEKS - 1];
  return (
    <div className="mt-4">
      <p className="text-lg font-semibold">{describeGap(gap)} in this run</p>
      {summary ? (
        <>
          <p className="mt-1">
            Average of {RUN_COUNT} runs: {describeGap(summary.averageGap, 1).toLowerCase()}. The agent won{" "}
            {Math.round(summary.winRate * 100)}% of them.
          </p>
          <LuckWarning gap={gap} gaps={summary.gaps} />
        </>
      ) : (
        <p className="mt-1 text-slate-600">Working out the average of {RUN_COUNT} runs…</p>
      )}
      <p className="mt-2 text-sm text-slate-600">
        Sliders now: {percent(assumptions.splitAcceptance)} split acceptance,{" "}
        {percent(assumptions.reminderResponse)} reminder response. The chart always replays the same run, the one
        closest to the 500-run average at the default settings. The lead follows from the assumed chances. It isn&apos;t evidence that the agent works; the real pilot would test that.
      </p>
    </div>
  );
}

function describeGap(gap: number, decimals = 0): string {
  const points = Math.abs(gap).toFixed(decimals);
  if (Number(points) === 0) return "Agent and standard reminders level";
  return `Agent ${gap > 0 ? "ahead" : "behind"} by ${points} point${points === "1" ? "" : "s"} of recovery`;
}

/** Edits and sliders can make the chosen run unusual. If they do, say so, in either direction. */
function LuckWarning({ gap, gaps }: { gap: number; gaps: number[] }) {
  const share = (test: (g: number) => boolean) => Math.min(99, Math.floor((100 * gaps.filter(test).length) / gaps.length));
  const below = share((g) => g < gap - 1e-9);
  const above = share((g) => g > gap + 1e-9);
  if (below < 80 && above < 80) return null;
  return (
    <p className="mt-1 font-medium">
      {below >= 80
        ? `With these choices, the run on the chart is a lucky one: its gap beats ${below}% of the ${gaps.length}.`
        : `With these choices, the run on the chart is an unlucky one: ${above}% of the ${gaps.length} have a bigger gap.`}{" "}
      Trust the average instead.
    </p>
  );
}

function WeekTable({ run, summary }: { run: RunResult; summary: RunSummary | undefined }) {
  const rows = [
    { name: "Recovered, agent", values: run.agentPercent.map((v) => `${Math.round(v)}%`) },
    { name: "Recovered, standard", values: run.standardPercent.map((v) => `${Math.round(v)}%`) },
    { name: "Opt-outs that week, agent", values: run.agentOptOuts.map(String) },
    { name: "Opt-outs that week, standard", values: run.standardOptOuts.map(String) },
  ];
  return (
    <section className="mt-10 max-w-3xl">
      <h3 className="font-semibold">Recovery and opt-outs by week</h3>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th scope="col" className="py-2 pr-4 font-medium"><span className="sr-only">Measure</span></th>
              {run.agentPercent.map((_, i) => (
                <th key={i} scope="col" className="px-2 py-2 text-right font-medium">Week {i + 1}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name} className="border-b border-slate-200">
                <th scope="row" className="py-2 pr-4 text-left font-normal">{row.name}</th>
                {row.values.map((value, i) => (
                  <td key={i} className="px-2 py-2 text-right tabular-nums">{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {summary && (
        <p className="mt-2 text-sm text-slate-600">
          Average opt-outs per month over {RUN_COUNT} runs: {summary.agentOptOuts.toFixed(1)} with the agent,{" "}
          {summary.standardOptOuts.toFixed(1)} with standard reminders.
        </p>
      )}
    </section>
  );
}

function ForecastCheck({ state, collected }: { state: DemoState; collected: number }) {
  const forecast = useSummaries(state.forecastPolicies!, DEFAULTS_ONLY)(DEFAULT_ASSUMPTIONS);
  if (!forecast) return null;
  return (
    <section className="mt-10 max-w-3xl">
      <h3 className="font-semibold">Forecast against actual</h3>
      <p className="mt-2 text-sm">
        Forecast at the start: {rupees(forecast.low)} to {rupees(forecast.high)}.{" "}
        {compareWithForecast(collected, forecast.low, forecast.high)}
      </p>
    </section>
  );
}
