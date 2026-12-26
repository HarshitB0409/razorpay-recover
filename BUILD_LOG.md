# Build log

In this demo, simple rules stand in for the model that would pick each parent's move. All data is synthetic.

## Plan

**When and what I asked for:** 26 Dec 2026, approved about 20:30. A short plan before any code: the pages, the data files, and how the 4-week simulation will run.

**What Claude Code proposed:** One page with four tabs, a seeded data file, and a simulation written as a pure function. It tested the spec's numbers first and raised two problems: a 4-parent holdout tied or won in about 1 run in 5, and the spec's chances did not produce the spec's forecast once all 30 parents were counted.

**What I changed, and why:**

- **Holdout.** I replaced the 4-parent holdout with all 30 parents run under both treatments, using the same random draws. The page shows one fixed run, with the average gap and win rate over 500 runs below it. My reason: "with only 4 parents in a holdout, one lucky or unlucky parent could swing the result, but running all 30 under both treatments with the same random draws means any gap comes only from the treatment. The 85/15 split is for the real pilot, where each parent can only get one treatment."
- **Forecast range.** I changed it from ±10% to the 10th to 90th percentile of the 500 runs, "so it holds about 8 times in 10."
- **Two chances lowered.** I accepted the proposal to cut owner-call success from 40% to 20%, and paying the rest of a split from 50% to 30%. My reason: "I chose the more cautious figures where I had the least evidence."

**Mistake caught:** The spec compared a forecast for 26 parents with the ₹3.8 lakh owed by all 30. Caught by Claude Code while planning; my holdout change removes the mismatch.

## Step 1: Scaffold

**When and what I asked for:** 26 Dec 2026, 20:30. "Start step 1": a Next.js app with TypeScript, Tailwind and Recharts, one page, no backend, and the simulation label on every view.

**What Claude Code built:** The app with four empty tabs, exported as static files, in its own git repo. The label also says that both treatments run on the same 30 parents and that the 85/15 split is only for the real pilot.

**What I changed, and why:** Nothing. Approved as built.

**Mistake caught:** The label was first added only to the main page, so the 404 page did not show it. Caught by Claude Code, which moved it into the shared layout.

## Step 2: Data

**When and what I asked for:** 27 Dec 2026, 00:09. "Start next step": a script that writes `data/parents.json` from a fixed seed, checks that the 30 overdue parents owe exactly ₹3,80,000, and prints a summary by type.

**What Claude Code built:** The generator, the data file and 11 tests. It departed from the spec in five ways: no `holdout` field, a count of reminders sent for the unpaid amount, a monthly fee field, two entries for a month paid in parts, and long overdue parents owing two months of ₹11,000. No new fees fall due during the 4 weeks.

**What I changed, and why:** Nothing. Approved as built.

**Mistake caught:** The first test run passed with 0 tests run, because Node 20 did not find the TypeScript test files. Caught by Claude Code. The test command now lists the files itself and fails if there are none.

## Step 3: Agent rules

**When and what I asked for:** 27 Dec 2026, about 00:15. "Next step": the six rules that pick one move per parent, in order, each with a one-line reason and a test, without reading the hidden type.

**What Claude Code built:** `lib/agent.ts` and 15 tests. The hidden type is removed before the agent runs. Where the spec was unclear, it chose three limits: Wait looks at most 14 days ahead, the rest of a split is due on the next 15th at least 7 days away, and the minimum first payment starts at ₹5,000.

**What I changed, and why:** I kept rule 5 as written, so a forgetful parent who ignores 3 reminders is offered a split. I corrected how the simulation will treat that in step 6: they pay at the same rate as after a reminder, not at the cash-strapped split rate, "so the switch doesn't inflate the agent's lead."

**Mistake caught:** No code mistake in this step. One claim to avoid: the agent picks the best move for all 30 parents, but that is not accuracy, because the data and the rules were written together.

## Step 4: Weekly plan and owner controls

**When and what I asked for:** 27 Dec 2026, about 00:30. The plan and controls screens: 30 rows with a move and a reason, Approve, Edit, Skip, Mark paid in cash, Approve all, a settings panel, and a Pause switch that disables Run week.

**What Claude Code built:** The screens, the logic behind them and 12 tests. It made three choices the spec did not cover: Edit is off for Stop parents so an edit can never message someone who opted out, saving an edit also approves that row, and an approval lapses if a settings change alters what was approved.

**What I changed, and why:** Nothing. Approved as built.

**Mistake caught:** None in the app. One automated browser check read the settings list instead of the parent's row, so Claude Code confirmed that result from a screenshot.
