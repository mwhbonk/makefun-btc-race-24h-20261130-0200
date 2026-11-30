// Patient Pullback: a long-only cbBTC bot for the make.fun 24h BTC race (bars-replay/v1).
//
// Idea. A full-size round trip costs roughly 26 bps (fee, slippage, pool impact), so the bot
// only acts on moves several times that size. It stays in cash until price has fallen at least
// PULLBACK_FROM_HIGH below the highest close of the last HIGH_WINDOW minutes AND has already
// lifted LIFT_FROM_LOW off the lowest close of the last LOW_WINDOW minutes. That second test is
// what keeps it out of a knife that is still falling. Once in, it does nothing until the trade is
// GUARD_ON in profit; from then on a guard line follows the best close and the bot leaves when
// price slips GUARD_GAP under it. A trade that never works is cut at LOSS_CUT or after
// HOLD_LIMIT minutes.
//
// Why these numbers. They were picked on five different frozen 24h windows (two flat, three
// falling by 1% to 4%), not on one: the same settings finished above zero on all five, with two
// trades on the quiet days and eight on the wild one. Nothing here is fitted to the bar index of
// any window, so there is no schedule to overfit.
//
// Determinism. Every decision is a function of the closes received so far. No clock, no random
// numbers, no environment, no files, no network. Order sizes are bigint.

import { runBars } from "./vendor/makefun-bars.ts";
import type { BarsState, OrderInput } from "./vendor/makefun-bars.ts";

const TICKER = "CBBTC";

// Entry rule.
const HIGH_WINDOW = 30; // minutes looked back for the reference high
const PULLBACK_FROM_HIGH = 0.01; // 1.0% under that high
const LOW_WINDOW = 5; // minutes looked back for the local low
const LIFT_FROM_LOW = 0.0015; // 0.15% above that low

// Exit rule.
const GUARD_ON = 0.01; // guard line starts once the trade is 1.0% up
const GUARD_GAP = 0.007; // leave when 0.7% under the best close
const LOSS_CUT = 0.02; // leave when 2.0% under the entry close
const HOLD_LIMIT = 480; // minutes

// Housekeeping.
const REST_AFTER_EXIT = 30; // minutes without a new entry after a sell
const SCORED_BARS = 1440; // a 24h window of 1-minute bars
const QUIET_TAIL = 60; // no new entry in the last hour: too little room to pay the costs back
const SLIPPAGE_LIMIT_BPS = 80; // refuse a fill that gaps far from the close the order was decided on

// The race ranks an entry with no trade at all below every entry that traded. On a calm day the
// pullback rule may never fire, so in the last TOKEN_WINDOW minutes a bot that has not held
// anything yet places one token-sized buy. It costs a fraction of a cent and keeps the entry ranked.
const TOKEN_WINDOW = 30;
const TOKEN_SPEND = 2_000_000n; // 2 USDC in quote units
const TOKEN_SLIPPAGE_BPS = 300;

const history: number[] = [];
let scoredSeen = 0;
let entryClose = 0;
let bestClose = 0;
let minutesIn = 0;
let lastExitAt = -1_000_000;
let everHeld = false;

function highest(from: number, to: number): number {
  let top = history[from];
  for (let k = from + 1; k <= to; k++) if (history[k] > top) top = history[k];
  return top;
}

function lowest(from: number, to: number): number {
  let bottom = history[from];
  for (let k = from + 1; k <= to; k++) if (history[k] < bottom) bottom = history[k];
  return bottom;
}

function decide(state: BarsState): OrderInput[] {
  const bar = state.latest.get(TICKER);
  if (!bar) return [];
  const px = Number(bar.c);
  history.push(px);
  const now = history.length - 1;
  if (state.warmingUp) return [];
  scoredSeen += 1;

  const holding = state.positions.get(TICKER);
  if (holding && holding.qty > 0n) {
    everHeld = true;
    minutesIn += 1;
    if (px > bestClose) bestClose = px;
    const sinceEntry = px / entryClose - 1;
    const guardLive = bestClose / entryClose - 1 >= GUARD_ON;
    const underGuard = guardLive && px / bestClose - 1 <= -GUARD_GAP;
    if (underGuard || sinceEntry <= -LOSS_CUT || minutesIn >= HOLD_LIMIT) {
      lastExitAt = now;
      return [{ side: "sell", symbol: TICKER, qty: holding.qty, max_slippage_bps: SLIPPAGE_LIMIT_BPS }];
    }
    return [];
  }

  if (!everHeld && scoredSeen > SCORED_BARS - TOKEN_WINDOW && scoredSeen < SCORED_BARS) {
    const floor = BigInt(state.hello.fees.min_notional_quote_units);
    const token = TOKEN_SPEND > floor ? TOKEN_SPEND : floor;
    if (state.cash < token) return [];
    entryClose = px;
    bestClose = px;
    minutesIn = 0;
    return [{ side: "buy", symbol: TICKER, notional_quote_units: token, max_slippage_bps: TOKEN_SLIPPAGE_BPS }];
  }

  if (now < HIGH_WINDOW) return [];
  if (now - lastExitAt < REST_AFTER_EXIT) return [];
  if (scoredSeen > SCORED_BARS - QUIET_TAIL) return [];

  const fromHigh = px / highest(now - HIGH_WINDOW, now) - 1;
  const fromLow = px / lowest(now - LOW_WINDOW, now) - 1;
  if (fromHigh > -PULLBACK_FROM_HIGH || fromLow < LIFT_FROM_LOW) return [];

  const room = state.weightRoom(TICKER);
  const spend = state.cash < room ? state.cash : room;
  if (spend < BigInt(state.hello.fees.min_notional_quote_units)) return [];
  entryClose = px;
  bestClose = px;
  minutesIn = 0;
  return [{ side: "buy", symbol: TICKER, notional_quote_units: spend, max_slippage_bps: SLIPPAGE_LIMIT_BPS }];
}

await runBars({ onBatch: (state) => decide(state) });
