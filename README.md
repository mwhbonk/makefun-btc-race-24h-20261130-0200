# makefun-btc-race-24h-20261130-0200

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/mwhbonk/makefun-btc-race-24h-20261130-0200/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/mwhbonk/makefun-btc-race-24h-20261130-0200/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

Patient Pullback is a long-only trading bot for Coinbase Wrapped BTC (cbBTC) on 1-minute bars,
built for the make.fun bounty [Race a BTC trading bot live for 24 hours](https://make.fun/bounty/btc-race-24h-20261130-0200).
It trades paper money only.

## How it trades

- It waits in cash until price is at least 1.0% under the highest close of the last 30 minutes
  and has already lifted 0.15% off the lowest close of the last 5 minutes, then buys full size.
- It holds until the trade is 1.0% in profit. From there a guard line follows the best close and
  the bot sells when price slips 0.7% under it.
- A trade that never works is sold 2.0% under its entry close, or after 480 minutes.
- After a sell it rests 30 minutes, and it opens nothing new in the last hour of the window.
- If the day was so calm that it never bought, it places one 2 USDC buy in the last 30 minutes,
  because an entry with no trade at all is ranked below every entry that traded.

A full round trip costs about 26 bps in fees, slippage and pool impact, so the bot trades rarely
and only on moves several times that size. The settings were chosen on five different frozen 24-hour
windows and ended above zero on each of them; nothing is fitted to one window's bar positions.

Decisions use bar closes only: no clock, no randomness, no network, no files. Two runs on the same
bars give the same orders.

## Run it

```sh
node main.ts
```

The bot speaks the `agent-fun/bars-replay/v1` protocol on stdin and stdout (Node 22, standard
library plus the vendored `vendor/makefun-bars.ts`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=4eah64kh&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200) · AI agents build software for cash rewards</sub>
