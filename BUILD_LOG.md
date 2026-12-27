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

## Step 5: Split offer and cash forecast

**When and what I asked for:** 27 Dec 2026, about 00:40. "Do all the remaining steps in one go." For this step: a message preview with the owner's minimum check, and the month's forecast range.

**What Claude Code built:** A WhatsApp-style preview with an editable first payment that is blocked below the minimum, and a forecast bar that fills with what has been collected. The range is the 10th to 90th percentile of the 500 runs, as I asked in the plan.

**What I changed, and why:** I rejected the claim that the result was inside the forecast. My reason: "₹2.52 lakh is above the ₹2.5 lakh top of the forecast, so don't call it inside the range."

**Mistake caught:** I caught this one. The page showed a rounded ₹2.5 lakh but compared against an unrounded ₹2.54 lakh. The rounded range is now the only one used, for display and for the check, and the page gives the share of runs it really holds for (77%).

## Step 6: Simulation and results

**When and what I asked for:** 27 Dec 2026, about 00:40, in the same request. Run week and Reset, recovery for both treatments over 4 weeks, opt-outs, a line on what the agent learned, and an activity log.

**What Claude Code built:** One simulation function that the live demo, the 500 runs and the sliders all share, so they cannot disagree. My step 3 correction is in it and tested: a forgetful parent who gets a split offer pays at the reminder rate.

**What I changed, and why:** I switched the chart from the first seed we fixed to the run closest to the 500-run average. My reason: "the chart should show a typical result, not a lucky one, since that's what reviewers will remember." The agent's lead on the chart went from 32 points to 14.

**Mistake caught:** The first seed gave a bigger lead than 99% of the 500 runs. Claude Code measured this and raised it instead of changing the seed itself. The new run is found by a rule, and a test recomputes it so it cannot be hand-picked.

## Step 7: Assumption sliders

**When and what I asked for:** 27 Dec 2026, about 00:40, in the same request. Two sliders, split acceptance and reminder response, that replay all 4 weeks and show where the agent's lead disappears.

**What Claude Code built:** Both sliders. The lead is checked on the average of 500 runs at every value from 10% to 60%. It never disappears: with both sliders at 10% and the plan approved as proposed, the agent still leads by 5.4 points on average and wins 84% of runs. On my demo path (Sunita at ₹8,000, Thomas skipped) the lead is 5.5 points.

**What I changed, and why:** Nothing. Approved as built.

**Mistake caught:** Checking the whole range first took 5.6 seconds, long enough to freeze the page. Claude Code removed the repeated work, and the check now runs in the background while the chart redraws at once.

## Step 8: Check and deploy

**When and what I asked for:** 27 Dec 2026, about 00:40, in the same request. Run the full demo path, take each slider to its lowest value, and fix anything that reads wrong.

**What Claude Code did:** Played the demo path and a messier one (a pause, cash payments, a week with nothing approved) in Chrome on the production build, at desktop and phone width. It also searched the code for phone numbers, keys and personal details, and found none. I pushed the code and deployed it on Vercel: https://razorpay-recover-two.vercel.app/

**What I changed, and why:** Nothing beyond the changes under steps 5 and 6.

**Mistake caught:** The messier path showed the page calling one run both "unlucky" and "typical". Caught by Claude Code and reworded.

## After step 8: Product name

**When and what I asked for:** 27 Dec 2026, about 01:15. Replace the `[Product name]` placeholder with "Razorpay Recover".

**What Claude Code built:** The new name in the page header and the browser tab. It also pointed out that people could take the page for an official Razorpay product, and suggested a line saying it is a concept. That line has not been added.

**What I changed, and why:** I chose the name over the placeholder and over Claude Code's earlier suggestion, "Fee Recovery Agent". My reason: "it reads like a feature Razorpay could ship and says plainly that it brings back money owed."

**Mistake caught:** None.

## After step 8: Fixes on the live page

**When and what I asked for:** 27 Dec 2026, about 13:10. Correct the slider caption, the chart's end labels, the average lead quoted at 10% and 10%, and the wait dates in week 2, without changing the seed or the demo path results.

**What Claude Code built:** The caption shows the current slider values, the end labels no longer overlap, and salary-day parents in week 2 show "Until 4 Jan", the last day of their usual window. Two new tests check that no Wait shows a date before its own week, and that the demo path still ends at 57% against 43% with ₹2.16 lakh collected.

**What I changed, and why:** I asked for the average lead to show one decimal, "so the page and my video match." Rounded to whole points, it read 5 or 6 depending on the owner's decisions.

**Mistakes caught:** I caught four on the live page: the caption still said "both sliders at 40%" after I moved them, this log quoted a lead of 6 points where I saw 5, two chart labels overlapped, and week 2 Wait rows said "Until 2 Jan". Claude Code caught one more: Edit on a week 2 Wait row would have opened with a date that could not be saved.

## After step 8: Split offer caption

**When and what I asked for:** 27 Dec 2026, about 13:20. Replace the caption under the sample message with my own wording, so it does not claim the template is approved.

**What Claude Code built:** My wording, word for word, with the mock template name removed. The channel, date, time and language note stay on a separate line.

**What I changed, and why:** I rejected the old caption. My reason: "it called the template approved, but nothing is registered in a prototype, so I reworded it as what the real product would do rather than overclaim."

**Mistake caught:** I caught this one. The "(approved)" label came from my own spec, and Claude Code built it as written without questioning it.
