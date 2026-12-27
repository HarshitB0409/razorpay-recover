# Razorpay Recover

A clickable prototype of an agent that helps a coaching centre recover overdue fees. Each week it proposes one move per overdue parent, with a reason. The owner approves, edits or skips each move, and four simulated weeks show how the plan compares with sending everyone the same three reminders.

**Live demo:** https://razorpay-recover-two.vercel.app/

> Simulation on synthetic data and assumed parent behaviour. No real messages or payments.

## Try it in 90 seconds

1. **Weekly plan:** 30 parents owe ₹3.8 lakh. Skip Thomas Mathew.
2. **Split offer:** change Sunita Verma's first payment to ₹8,000 and save. Try ₹4,000 first to see the owner's minimum block it.
3. **Weekly plan:** press Approve all, then Run week 1. Vinod Rathore takes the split offer.
4. **Cash forecast:** ₹1.8 to 2.5 lakh is likely this month.
5. Approve and run weeks 2 to 4, then open **Results**: the agent recovers 57%, standard reminders 43%.
6. Drag the sliders down to see how much of the lead depends on the assumptions.

## How the agent picks a move

Simple rules stand in for a model. They are checked in this order, and the first match wins:

| | If the parent | Move |
|---|---|---|
| 1 | has a dispute, a wrong number, opted out, paid in cash or is on the do-not-contact list | Stop |
| 2 | has less than 3 months of history | Standard reminder |
| 3 | usually pays in the same 3 days of the month, and those days aren't over | Wait |
| 4 | is 45+ days overdue, owes ₹20,000 or more and ignored 3 reminders | Owner calls |
| 5 | has paid in parts before, or ignored 3 reminders | Offer a split |
| 6 | fits none of these | Remind now |

Once a parent pays the first part of a split, the agent waits until the date the rest is due.

Each made-up parent has a hidden behaviour type that drives the simulation. The agent never sees it and works only from payment history.

## How the comparison works

- The same 30 parents go through both treatments with the same random draws, so any gap comes from the treatment and not from luck. A real pilot would split parents 85/15, because each parent can only get one treatment.
- The chart shows one run: the one closest to the average of 500. A test recomputes that choice.
- With the plan approved as proposed, the agent leads by 13.7 points on average. With both sliders at 10%, it leads by 5.4.

## What this doesn't show

**The lead is not evidence that the agent works.** It follows from chances I assumed, such as a 40% weekly chance that a parent short of cash accepts a split. Every chance is listed in [lib/assumptions.ts](lib/assumptions.ts). Only a real pilot could test them.

Other limits:

- The data and the rules were written together, so the agent fits these parents better than it would fit real ones.
- No new fees fall due during the four weeks.
- The split message is sample text, and no template is registered.

## Run it locally

Needs Node 20.9 or later.

```bash
npm install
npm run dev        # http://localhost:3000
npm test
npm run build      # static files in out/
npm run data       # rebuilds data/parents.json from a fixed seed
```

It is a static Next.js app with TypeScript, Tailwind and Recharts. There is no server, database, login or API key, and refreshing the page resets the demo.

## Where things are

| Path | What it holds |
|---|---|
| `lib/agent.ts` | The rules |
| `lib/simulate.ts` | The four-week simulation for both treatments |
| `lib/runs.ts` | The 500 runs, forecast range and slider check |
| `lib/assumptions.ts` | Every assumed chance |
| `scripts/generate-data.ts` | The synthetic data |
| `components/` | The screens |
| `tests/` | The tests |
| [BUILD_LOG.md](BUILD_LOG.md) | What I asked for, changed and rejected at each step |
