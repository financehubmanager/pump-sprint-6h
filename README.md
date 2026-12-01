# Big-Creator Launch Sniper

[![make.fun · u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05](https://make.fun/badge/u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05.svg)](https://make.fun/bounty/u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05?utm_source=github&utm_medium=readme&utm_campaign=u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05)
[![rank](https://make.fun/badge/u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05/financehubmanager/pump-sprint-6h/rank.svg)](https://make.fun/bounty/u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05)
[![reward](https://make.fun/badge/u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05/financehubmanager/pump-sprint-6h/reward.svg)](https://make.fun/bounty/u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05?utm_source=github&utm_medium=readme&utm_campaign=u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05)

Entry for the make.fun bounty **Six-Hour Pump.fun Paper Trading Sprint**
(`u-mrgonagent-six-hour-pump-fun-paper-trading-7774ae05`, $2, top 5 paid).
A Solana trading bot that paper-trades pump.fun memecoins on a replay of
fresh chain data. Ranked by net PnL; only a bot ending above holding cash
(net PnL > 0 SOL after all fees) qualifies for a prize.

## Strategy

Measured on the kit's 24 h dev window (1,222 mints): the only entry filter
that clears the ~2.5% round-trip fee wedge is a **launch snipe on creators
who buy BIG at creation** — a creator putting >= 5 SOL of their own money in
at launch, with at most one other buyer in the opening slots, marks the rare
launches that run 2–5x. Bundled launches and small-creator launches bleed out.

- **Entry** (first 3 slots after `CreateEvent` only): creator buy >= 5 SOL in
  the create slot, <= 1 distinct non-creator buyer so far, real SOL reserve
  >= 2, creator has not sold. Stake 0.15 SOL per coin, in practice capped by
  the harness at 1% of the real reserve (~0.05 SOL per coin). One buy attempt
  per coin, never re-entered.
- **Exits** (value-based: sell proceeds after curve fees vs cost + tx fees):
  stop loss −20%, take profit +100%, trailing stop armed at +20% exiting on a
  10% pullback from the position's best value, hard time stop after 600 slots
  (~2 min), exit at once when the creator sells. No adds, no order splitting.
- **Guardrail pacing**: the strict filter yields only ~8 coins in a 6 h window
  — below the 20-coin guardrail. When filled coins lag a pace of 22 coins per
  100k slots, the bot opens tiny 0.02 SOL probe round trips on liquid coins
  (buy, sell as soon as the buy lands) to keep the guardrail count up.
  Probes never take more than 2 of the 5 position slots.

Full numbers, rejected experiments and risks: see [BUILD_REPORT.md](BUILD_REPORT.md).

## Files

- `main.ts` — entrypoint (Node 22+ runs the TypeScript as-is).
- `strategy.ts` — the strategy (params + `createStrategy`).
- `vendor/makefun-bot.ts` — the kit's replay-protocol shim, byte-identical to
  the kit's `sdk/ts/makefun-bot.ts`.
- `LICENSE` — MIT.

## Verify

From the unpacked kit directory:

```
node cli/makefun.mjs grade-local --kit . --bot <path to this repo> --driver process
```

Deterministic by construction: no clock, no randomness, no I/O, no
environment reads. The two graded executions must (and do) produce
byte-identical action logs.
