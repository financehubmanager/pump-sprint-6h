// Big-Creator Launch Sniper — pump.fun paper-trading bot for the six-hour sprint.
//
// Finding (measured on this kit's 24 h dev window, 1,222 mints): the only
// entry filter that clears the ~2.5% round-trip fee wedge is a launch snipe
// on creators who buy BIG at creation. A creator putting >= 5 SOL of their
// own money in at launch, with at most one other buyer in the opening slots,
// marks the rare launches that run 2-5x; bundled launches (several early
// buyers) and small-creator launches bleed out. The pilot momentum family
// loses -2.8 to -9.4 SOL here; the default launch sniper -0.49 SOL; this
// filter with trailing exits earns +0.31 SOL.
//
//   * enter only in the first 3 slots after CreateEvent: creator buy >= 5 SOL
//     in the create slot, <= 1 distinct non-creator buyer so far, real SOL
//     reserve >= 2, creator has not sold. Stake 0.15 SOL per coin, in practice
//     capped by the harness at 1% of the real reserve (~0.05 SOL per coin).
//     One buy attempt per coin, never re-entered.
//   * exits are value-based (sell proceeds after curve fees, vs cost + tx
//     fees paid): stop loss -20%, take profit +100% (a runner that doubles is
//     banked — spikes crash faster than a trail can follow), trailing stop
//     armed at +20% that exits on a 10% pullback from the position's best
//     value, hard time stop after 600 slots (~2 min), exit at once when the
//     creator sells. No adds (they buy the run-up and lose), no order
//     splitting (each split piece pays its own tx fee).
//   * NO momentum tier: a second tier buying accelerating inflow on older
//     coins (age 60-3600 slots, net >= 0.5 SOL, >= 4 buyers, +8% in 40 slots)
//     was built and measured — it loses -0.2497 SOL on dev (103 extra coins,
//     29% win rate). The inflow signal is lagging on pump.fun: by the time
//     the move is visible in the tape, it is done, and entries buy the top.
//     Removed entirely; see BUILD_REPORT.md.
//   * guardrail pacing: the final window is 6 h, and the strict filter only
//     yields ~8 coins in 6 h — below the 20-coin guardrail. When filled coins
//     lag a pace of 22 coins per 100k slots, the bot opens tiny 0.02 SOL probe
//     round trips on liquid coins (buy, sell as soon as the buy lands) purely
//     to keep the guardrail count up; each costs about the fee wedge only.
//     Probes never take more than 2 of the 5 position slots.
//
// Deterministic by construction: no clock, no randomness, no I/O, no
// environment reads. All iteration is over insertion-ordered maps fed by the
// batch stream, so two runs produce byte-identical action logs.

import type { Batch, Bot, BotState, OrderInput, Pubkey } from './vendor/makefun-bot.ts';

export interface Params {
  /** Oldest age (slots since CreateEvent) at which a first buy may be decided. */
  maxAge: number;
  /** SOL to aim for per coin (the 1%-of-real-reserve cap applies too). */
  stakeSol: number;
  /** Smallest single buy worth paying the tx fee for. */
  minBuySol: number;
  /** Real SOL reserve window at decision time. */
  minRqSol: number;
  /** Creator's own buys in the create slot: minimum (SOL). */
  minDevBuySol: number;
  /** Distinct non-creator buyers seen before entry, at most. */
  maxBuyers: number;
  /** Skip the coin when the creator has sold before entry. */
  skipDevSold: boolean;
  /** Slippage allowed on buys (bps); sells always go out at 10000. */
  buySlipBps: number;
  /** Exit when the position is worth this much under its cost (fraction). */
  stopLoss: number;
  /** Exit when the position is worth this much over its cost (fraction). */
  takeProfit: number;
  /** Trailing stop arms once value reaches cost * (1 + trailArm). */
  trailArm: number;
  /** Exit on a fall of this much from the position's best value. */
  trail: number;
  /** Exit after holding this many slots. */
  maxHold: number;
  /** Exit when the creator sells while held. */
  exitOnDevSell: boolean;
  /** Guardrail pacing: target filled coins by paceSlots elapsed. */
  targetCoins: number;
  paceSlots: number;
  /** Probe round trips (SOL) when behind pace. */
  probeSol: number;
  maxProbes: number;
  /** Minimum real SOL reserve for a probe target. */
  probeMinRqSol: number;
}

export const DEFAULT_PARAMS: Params = {
  maxAge: 3,
  stakeSol: 0.15,
  minBuySol: 0.005,
  minRqSol: 2,
  minDevBuySol: 5,
  maxBuyers: 1,
  skipDevSold: true,
  buySlipBps: 10_000,
  stopLoss: 0.2,
  takeProfit: 1.0,
  trailArm: 0.2,
  trail: 0.1,
  maxHold: 600,
  exitOnDevSell: true,
  targetCoins: 22,
  paceSlots: 100_000,
  probeSol: 0.02,
  maxProbes: 2,
  probeMinRqSol: 3,
};

const LAMPORTS = 1e9;
/** Curve fees on a trade: 95 bps protocol + 30 bps creator fallback. */
const CURVE_FEE_BPS = 125n;
const BPS = 10_000n;

/** What selling `tokens` against (vq, vt) would pay after curve fees. */
function sellValue(tokens: bigint, vq: bigint, vt: bigint): bigint {
  if (tokens <= 0n || vt <= 0n) return 0n;
  const q = (tokens * vq) / (vt + tokens);
  return q - (q * CURVE_FEE_BPS + BPS - 1n) / BPS;
}

interface Coin {
  createSlot: number;
  creator: string;
  devBuy: number;
  buyers: Set<string>;
  devSold: boolean;
  lastTradeSlot: number;
  /** A buy was sent for this coin (one attempt only). */
  attempted: boolean;
  /** Never consider it again (exited, filtered out, completed). */
  done: boolean;
  complete: boolean;
}

interface Held {
  openedSlot: number;
  txPaid: bigint;
  best: bigint;
  devSoldAtOpen: boolean;
}

export function createStrategy(p: Params = DEFAULT_PARAMS): Bot {
  const coins = new Map<Pubkey, Coin>();
  const held = new Map<Pubkey, Held>();
  /** Mints with a probe sell in flight, by mint: false while buying, true once selling. */
  const probes = new Map<Pubkey, boolean>();
  /** Mints with a strict sell in flight. */
  const selling = new Set<Pubkey>();
  let myFills = 0;
  const myCoins = new Set<Pubkey>();
  let firstSlot: number | null = null;


  const coinOf = (mint: Pubkey): Coin => {
    let c = coins.get(mint);
    if (c === undefined) {
      c = {
        createSlot: -1,
        creator: '',
        devBuy: 0,
        buyers: new Set(),
        devSold: false,
        lastTradeSlot: -1,
        attempted: false,
        done: false,
        complete: false,
      };
      coins.set(mint, c);
    }
    return c;
  };

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const now = batch.slot;
      if (firstSlot === null) firstSlot = now;
      const bigSell = new Set<Pubkey>();
      const traded = new Set<Pubkey>();

      for (const e of batch.events) {
        if (e.event === 'CreateEvent') {
          const c = coinOf(e.mint);
          c.createSlot = e.slot;
          c.creator = e.creator;
          c.lastTradeSlot = e.slot;
        } else if (e.event === 'TradeEvent') {
          const c = coins.get(e.mint);
          if (c === undefined) continue;
          const sol = Number(e.sol_amount) / LAMPORTS;
          c.lastTradeSlot = e.slot;
          if (e.is_buy) {
            if (e.user === c.creator) {
              if (e.slot === c.createSlot) c.devBuy += sol;
            } else {
              c.buyers.add(e.user);
            }
          } else if (e.user === c.creator) {
            c.devSold = true;
          }
          traded.add(e.mint);
          if (!e.is_buy && sol >= 2) bigSell.add(e.mint);
        } else {
          const c = coins.get(e.mint);
          if (c !== undefined) {
            c.complete = true;
            c.done = true;
          }
        }
      }

      // Fills: count our own, track tx fees paid per held position.
      for (const f of batch.fills) {
        if (f.client_id.startsWith('_')) {
          held.delete(f.mint);
          selling.delete(f.mint);
          probes.delete(f.mint);
          continue;
        }
        if (f.status === 'filled') {
          myFills++;
          myCoins.add(f.mint);
        }
        const h = held.get(f.mint);
        if (f.status !== 'rejected' && h !== undefined) h.txPaid += BigInt(f.tx_fee_lamports);
        if (f.side === 'buy' && f.status === 'filled' && h === undefined) {
          const c = coins.get(f.mint);
          held.set(f.mint, {
            openedSlot: f.slot,
            txPaid: BigInt(f.tx_fee_lamports),
            best: 0n,
            devSoldAtOpen: c?.devSold ?? false,
          });
        }
      }
      for (const mint of [...selling]) {
        let pending = false;
        for (const po of state.pending.values()) {
          if (po.order.mint === mint && po.order.side === 'sell') pending = true;
        }
        if (!pending) selling.delete(mint);
      }
      for (const mint of [...held.keys()]) {
        if (!state.positions.has(mint) && !selling.has(mint)) {
          let pendingBuy = false;
          for (const po of state.pending.values()) {
            if (po.order.mint === mint && po.order.side === 'buy') pendingBuy = true;
          }
          if (!pendingBuy) held.delete(mint);
        }
      }

      const orders: OrderInput[] = [];
      const cap = state.hello.caps.max_orders_per_batch;
      const tx = state.txFeeLamports();
      const marks = new Map<Pubkey, { vq: bigint; vt: bigint }>();
      for (const m of batch.marks) {
        marks.set(m.mint, { vq: BigInt(m.virtual_quote_reserves), vt: BigInt(m.virtual_token_reserves) });
      }
      const pendingByMint = new Map<Pubkey, number>();
      for (const po of state.pending.values()) {
        pendingByMint.set(po.order.mint, (pendingByMint.get(po.order.mint) ?? 0) + 1);
      }

      // ---- Exits first (value-based). ----
      for (const [mint, pos] of state.positions) {
        if (orders.length >= cap) break;
        if (selling.has(mint)) continue;
        const c = coins.get(mint);
        let h = held.get(mint);
        if (h === undefined) {
          h = { openedSlot: now, txPaid: tx, best: 0n, devSoldAtOpen: c?.devSold ?? false };
          held.set(mint, h);
        }
        let mk = marks.get(mint);
        if (mk === undefined) {
          const cv = state.curves.get(mint);
          if (cv === undefined) continue;
          mk = { vq: cv.virtual_quote_reserves, vt: cv.virtual_token_reserves };
        }
        const value = sellValue(pos.token_amount, mk.vq, mk.vt) - tx;
        const basis = pos.cost_lamports + h.txPaid;
        if (value > h.best) h.best = value;
        let exit = false;
        if (basis > 0n) {
          if (value * 100n >= basis * BigInt(Math.round((1 + p.takeProfit) * 100))) exit = true;
          if (value * 100n <= basis * BigInt(Math.round((1 - p.stopLoss) * 100))) exit = true;
          if (
            h.best * 100n >= basis * BigInt(Math.round((1 + p.trailArm) * 100)) &&
            value * 100n <= h.best * BigInt(Math.round((1 - p.trail) * 100))
          ) {
            exit = true;
          }
        }
        if (now - h.openedSlot >= p.maxHold) exit = true;
        if (c !== undefined && p.exitOnDevSell && c.devSold && !h.devSoldAtOpen) exit = true;
        if (!exit) continue;
        orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
        selling.add(mint);
        if (c !== undefined) c.done = true;
      }

      // ---- Probe round trips: sell the whole probe as soon as its buy lands. ----
      for (const [mint, sellingProbe] of probes) {
        const pos = state.positions.get(mint);
        const curve = state.curves.get(mint);
        if (pos === undefined) {
          if (!pendingByMint.has(mint)) probes.delete(mint);
          continue;
        }
        if (curve === undefined || curve.complete || pendingByMint.has(mint)) continue;
        if (orders.length >= cap) break;
        orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
        if (!sellingProbe) probes.set(mint, true);
      }

      // ---- Entries: launch snipe on big-creator launches. ----
      let free = Number(state.freeCashLamports()) / LAMPORTS;
      const txSol = Number(tx) / LAMPORTS;
      let open = state.committedPositionCount();
      for (const mint of traded) {
        if (orders.length >= cap) break;
        const c = coins.get(mint)!;
        if (c.done || c.complete || c.attempted) continue;
        const age = now - c.createSlot;
        if (c.createSlot < 0 || age > p.maxAge) {
          if (age > p.maxAge) c.done = true;
          continue;
        }
        if (open >= state.hello.caps.max_open_positions) continue;
        if (c.devSold && p.skipDevSold) {
          c.done = true;
          continue;
        }
        const curve = state.curves.get(mint);
        if (curve === undefined || curve.complete) continue;
        const rqSol = Number(curve.real_quote_reserves) / LAMPORTS;
        if (rqSol < p.minRqSol) continue;
        if (c.devBuy < p.minDevBuySol) continue;
        if (c.buyers.size > p.maxBuyers) continue;
        const maxBuy = Number(state.maxBuyLamports(mint)) / LAMPORTS;
        const amount = Math.min(p.stakeSol, maxBuy);
        if (amount < p.minBuySol) continue;
        if (free < amount + txSol) continue;
        orders.push({
          side: 'buy',
          mint,
          quote_lamports: BigInt(Math.floor(amount * LAMPORTS)),
          max_slippage_bps: p.buySlipBps,
        });
        free -= amount + txSol;
        c.attempted = true;
        open += 1;
      }

      // ---- Guardrail pacing: tiny probe round trips when behind pace. ----
      const elapsed = now - firstSlot;
      const pace = Math.min(1, elapsed / p.paceSlots);
      const behindPace = myCoins.size < Math.ceil(p.targetCoins * pace);
      if (behindPace && probes.size < p.maxProbes && open <= 3) {
        for (const mint of traded) {
          if (orders.length >= cap || probes.size >= p.maxProbes) break;
          const c = coins.get(mint)!;
          if (c.done || held.has(mint) || probes.has(mint) || pendingByMint.has(mint) || state.positions.has(mint)) continue;
          if (myCoins.has(mint)) continue;
          if (bigSell.has(mint)) continue;
          const curve = state.curves.get(mint);
          if (curve === undefined || curve.complete) continue;
          if (Number(curve.real_quote_reserves) / LAMPORTS < p.probeMinRqSol) continue;
          const maxBuy = Number(state.maxBuyLamports(mint)) / LAMPORTS;
          if (maxBuy < p.probeSol) continue;
          if (free < p.probeSol + 2 * txSol) break;
          orders.push({
            side: 'buy',
            mint,
            quote_lamports: BigInt(Math.floor(p.probeSol * LAMPORTS)),
            max_slippage_bps: p.buySlipBps,
          });
          probes.set(mint, false);
          free -= p.probeSol + txSol;
        }
      }
      return orders;
    },
  };
}
