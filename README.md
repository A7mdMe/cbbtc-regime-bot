# cbBTC Regime Bot

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/A7mdMe/cbbtc-regime-bot/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/A7mdMe/cbbtc-regime-bot/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)

A deterministic, long-only paper trading bot for the Make.fun cbBTC race. It consumes newline-delimited `agent-fun/bars-replay/v1` messages and answers each batch with orders. It runs on Node 22 without installing dependencies.

```sh
node main.ts
```

The strategy compares a 34-bar and a 145-bar exponential moving average and checks momentum over 75 bars. It buys only when price is within a defined range above the faster average. It sizes the order from available cash, account equity, and observable pool depth. It exits on trend failure, a loss limit, or a trailing stop. After a fill closes the position, it waits 45 bars before it can buy again.

The bot uses only the data sent by the replay harness. It has no market connection or order execution outside the simulator.
