/** What a rival does in each phase, judged only on its own view and weights. */
import type { Action, GameState, Phase, PlayerId, Side } from '../engine/types';
import type { Weights } from './styles';
import { walk } from '../engine/board';
import { passingFee, rentFor } from '../engine/rent';
import { TUNING } from '../engine/tuning';
import { liquidationValue } from '../engine/worth';
import { score, tryAction } from './value';

type PhaseOf<K extends Phase['kind']> = Extract<Phase, { kind: K }>;

/** Differences smaller than this are rounding noise, and count as ties. */
const NOISE = 1e-6;

/** A legal action for the player the view is waiting for. */
export function decide(v: GameState, p: PlayerId, w: Weights): Action {
  const { phase } = v;
  switch (phase.kind) {
    case 'roll': return { type: 'roll' };
    case 'chooseSide': return chooseSide(v, p, w, phase);
    case 'buy': return wantsToBuy(v, p, w, phase.spaceId) ? { type: 'buy' } : { type: 'decline' };
    case 'auction': return { type: 'bid', amount: bidFor(v, p, w, phase.spaceId) };
    case 'pay': return payOrRaiseCash(v, p, w);
    case 'manage': return manage(v, p, w);
    case 'trade': return { type: 'respondTrade', accept: false, reason: 'Not now.' }; // Task 11 answers offers here
    case 'over': throw new Error('nothing to decide: the game is over');
  }
}

const allowsSpace = (v: GameState, w: Weights, spaceId: number): boolean =>
  w.onlyZone === undefined || v.board.spaces[spaceId]!.zone === w.onlyZone;

/** The gain over the `before` score from owning the space at the given price. Never applied as an action, as a bid could settle the auction. */
function gainFromOwning(v: GameState, p: PlayerId, w: Weights, before: number, spaceId: number, price: number): number {
  const owned: GameState = {
    ...v,
    holdings: v.holdings.map((holding, id) => (id === spaceId ? { ...holding, owner: p } : holding)),
    players: v.players.map(player => (player.id === p ? { ...player, cash: player.cash - price } : player)),
  };
  return score(owned, p, w) - before;
}

/** The gain from buying at list price, or null when the player can't or its zone focus forbids it. */
function purchaseGain(v: GameState, p: PlayerId, w: Weights, before: number, spaceId: number): number | null {
  const { price } = v.board.spaces[spaceId]!;
  if (price > v.players[p]!.cash || !allowsSpace(v, w, spaceId)) return null;
  return gainFromOwning(v, p, w, before, spaceId, price);
}

function chooseSide(v: GameState, p: PlayerId, w: Weights, { dice }: PhaseOf<'chooseSide'>): Action {
  const before = score(v, p, w);
  const total = (side: Side): number => {
    const path = walk(v.players[p]!.position, dice[0] + dice[1], side);
    const landing = path.pop()!;
    const fees = path.reduce((sum, id) => sum + passingFee(v, p, id), 0);
    return landingValue(v, p, w, before, landing) - fees;
  };
  return { type: 'chooseSide', side: total('B') > total('A') + NOISE ? 'B' : 'A' };
}

/** Rent owed there (negative), or the worth of the chance to buy it. */
function landingValue(v: GameState, p: PlayerId, w: Weights, before: number, spaceId: number): number {
  const { kind } = v.board.spaces[spaceId]!;
  if (kind !== 'lot' && kind !== 'station') return 0;
  const { owner } = v.holdings[spaceId]!;
  if (owner === null) return Math.max(0, purchaseGain(v, p, w, before, spaceId) ?? 0);
  return owner === p ? 0 : -rentFor(v, spaceId);
}

function wantsToBuy(v: GameState, p: PlayerId, w: Weights, spaceId: number): boolean {
  const gain = purchaseGain(v, p, w, score(v, p, w), spaceId);
  return gain !== null && gain > w.buyMargin;
}

/** The highest bid, up to the shaded value and the cash in hand, that leaves a gain worth buying for; 0 when none does. */
function bidFor(v: GameState, p: PlayerId, w: Weights, spaceId: number): number {
  if (!allowsSpace(v, w, spaceId)) return 0;
  const { auctionBidStep: step, auctionMinBid } = TUNING;
  const before = score(v, p, w);
  const value = gainFromOwning(v, p, w, before, spaceId, 0);
  const ceiling = Math.floor(Math.min(value * w.bidShade, v.players[p]!.cash) / step) * step;
  for (let amount = ceiling; amount >= auctionMinBid; amount -= step) {
    if (gainFromOwning(v, p, w, before, spaceId, amount) > w.buyMargin) return amount;
  }
  return 0;
}

const ownedSpaces = (v: GameState, p: PlayerId): number[] =>
  v.board.spaces.filter(({ id }) => v.holdings[id]!.owner === p).map(({ id }) => id);

/** The legal action rated highest, the first one winning a tie. A null rating rules an action out. */
function pickBest(v: GameState, p: PlayerId, actions: Action[], rate: (after: GameState) => number | null): { action: Action; rating: number } | null {
  let best: { action: Action; rating: number } | null = null;
  for (const action of actions) {
    const after = tryAction(v, p, action);
    const rating = after && rate(after);
    if (rating !== null && (best === null || rating > best.rating + NOISE)) best = { action, rating };
  }
  return best;
}

/** Judged on the first queued payment alone, as the engine does. */
function payOrRaiseCash(v: GameState, p: PlayerId, w: Weights): Action {
  const { amount } = v.payments[0]!;
  const { cash } = v.players[p]!;
  if (cash >= amount) return { type: 'pay' };
  if (cash + liquidationValue(v, p) < amount) return { type: 'bankrupt' };

  const before = score(v, p, w);
  const options = ownedSpaces(v, p).flatMap((spaceId): Action[] => [{ type: 'sell', spaceId }, { type: 'mortgage', spaceId }]);
  const best = pickBest(v, p, options, after => {
    const raised = after.players[p]!.cash - cash;
    return raised > 0 ? (score(after, p, w) - before) / raised : null;
  });
  return best!.action; // the liquidation value says something can still be raised
}

function manage(v: GameState, p: PlayerId, w: Weights): Action {
  // Task 11's trade step goes here, ahead of building.
  const before = score(v, p, w);
  const gain = (after: GameState): number => score(after, p, w) - before;
  const owned = ownedSpaces(v, p);
  const builds = owned.flatMap(spaceId => v.board.available.map((building): Action => ({ type: 'build', spaceId, building })));
  const unmortgages = owned.map((spaceId): Action => ({ type: 'unmortgage', spaceId }));
  for (const options of [builds, unmortgages]) {
    const best = pickBest(v, p, options, gain);
    if (best !== null && best.rating > NOISE) return best.action;
  }
  return { type: 'endTurn' };
}
