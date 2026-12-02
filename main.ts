import { runBars } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const BPS = 10_000;
const MINUTE = 60_000;
const FAST_PERIOD = 34;
const SLOW_PERIOD = 145;
const MOMENTUM_PERIOD = 75;
const COOLDOWN_BARS = 45;
const MAX_WEIGHT_BPS = 8_000n;
const TARGET_IMPACT_BPS = 6n;
const BUY_SLIPPAGE_BPS = 42;
const SELL_SLIPPAGE_BPS = 110;

function basisPoints(price: number, reference: number): number {
  return BPS * (price / reference - 1);
}

function updateEma(previous: number, value: number, period: number): number {
  return previous + (2 / (period + 1)) * (value - previous);
}

let previousClose = 0;
let previousTime = 0;
let fast = 0;
let slow = 0;
let typicalMove = 0;
const closes: number[] = [];
let holding = false;
let peak = 0;
let restUntil = 0;

await runBars({
  onBatch(state, batch) {
    const bar = batch.bars.find((candidate) => candidate.symbol === SYMBOL);
    if (!bar) return [];

    const close = Number(bar.c);
    if (!Number.isFinite(close) || close <= 0) return [];

    if (previousClose === 0) {
      fast = slow = close;
    } else {
      const elapsed = Math.max(1, (bar.t - previousTime) / MINUTE);
      typicalMove = updateEma(typicalMove, Math.abs(basisPoints(close, previousClose)) / elapsed, 40);
      fast = updateEma(fast, close, FAST_PERIOD);
      slow = updateEma(slow, close, SLOW_PERIOD);
    }
    previousClose = close;
    previousTime = bar.t;

    const warmedUp = closes.length === MOMENTUM_PERIOD;
    const pastClose = warmedUp ? closes[0] : close;
    closes.push(close);
    if (closes.length > MOMENTUM_PERIOD) closes.shift();

    const position = state.positions.get(SYMBOL);
    const trend = basisPoints(fast, slow);
    const momentum = basisPoints(close, pastClose);
    const volatilityBuffer = Math.max(32, typicalMove * 8);
    const distanceFromFast = basisPoints(close, fast);

    if (position) {
      if (!holding) {
        holding = true;
        peak = close;
      }
      peak = Math.max(peak, close);
      const entryValue = state.value(SYMBOL, position.qty, BigInt(bar.c));
      const lossFromCost = BPS * (Number(entryValue) / Number(position.cost) - 1);
      const trailLimit = Math.max(115, typicalMove * 16);
      const stopped = lossFromCost <= -105;
      const trailed = basisPoints(close, peak) <= -trailLimit;
      const trendFailed = trend < 2 && distanceFromFast < -14;
      if (stopped || trailed || trendFailed) {
        return [{ side: 'sell', symbol: SYMBOL, qty: position.qty, max_slippage_bps: SELL_SLIPPAGE_BPS }];
      }
      return [];
    }

    if (holding) {
      holding = false;
      restUntil = batch.seq + COOLDOWN_BARS;
    }
    if (state.warmingUp || !warmedUp || batch.seq < restUntil) return [];
    if (trend < 15 || momentum < volatilityBuffer || distanceFromFast < 6 || distanceFromFast > 62) return [];

    const depth = BigInt(bar.c_depth[0] ?? '0');
    const impactBudget = depth * TARGET_IMPACT_BPS / 10_000n;
    const positionBudget = state.equity * MAX_WEIGHT_BPS / 10_000n;
    const spend = [impactBudget, positionBudget, state.weightRoom(SYMBOL), state.cash]
      .reduce((smallest, amount) => amount < smallest ? amount : smallest);
    if (spend < BigInt(state.hello.fees.min_notional_quote_units)) return [];

    return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: spend, max_slippage_bps: BUY_SLIPPAGE_BPS }];
  },
});
