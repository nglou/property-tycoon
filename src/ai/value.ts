import type { Action, GameState, PlayerId } from '../engine/types';
import type { Weights } from './styles';
import { segmentOf } from '../engine/board';
import { applyAction, isLegal } from '../engine/game';
import { rentFor, turnIncome } from '../engine/rent';
import { netWorth } from '../engine/worth';

/** Score differences smaller than this are rounding noise, and count as ties. */
export const NOISE = 1e-6;

/** Whether the weights' zone focus lets the player go after the space: its zone's lots, stations and mixed lots. */
export const allowsSpace = (v: GameState, w: Weights, spaceId: number): boolean => {
  const { kind, zone } = v.board.spaces[spaceId]!;
  return w.onlyZone === undefined || kind === 'station' || zone === 'mixed' || zone === w.onlyZone;
};

/** What each space charges, by space id: now, and with no event running. */
export interface Rents { now: number[]; calm: number[] }

/** Events pass, so long-term income ignores them. */
const withoutEvent = (v: GameState): GameState => ({ ...v, event: null });

export function rentsOf(v: GameState): Rents {
  const charges = (s: GameState): number[] => s.holdings.map((_, spaceId) => rentFor(s, spaceId));
  const now = charges(v);
  return { now, calm: v.event === null ? now : charges(withoutEvent(v)) };
}

/** `rentsOf(after)`, given the rents before unbuilt spaces changed hands: only their districts, or the stations, charge anew. */
export function rentsAfterMoving(after: GameState, before: Rents, moved: number[]): Rents {
  const { spaces } = after.board;
  const affected = spaces.filter(({ kind, districtId }) =>
    moved.some(id => spaces[id]!.kind === kind && spaces[id]!.districtId === districtId));
  const recharge = (s: GameState, rents: number[]): number[] => {
    const out = [...rents];
    for (const { id } of affected) out[id] = rentFor(s, id);
    return out;
  };
  const now = recharge(after, before.now);
  return { now, calm: after.event === null ? now : recharge(withoutEvent(after), before.calm) };
}

/** Chance that one opponent lands on the space in one turn: half as likely on a split side, as they take only one. */
export function landingChance(spaceId: number): number {
  return segmentOf(spaceId).segment.startsWith('road') ? 1 / 28 : 1 / 56;
}

const activePlayers = (v: GameState): PlayerId[] => v.players.filter(player => !player.bankrupt).map(player => player.id);

export function expectedIncomePerRound(v: GameState, p: PlayerId, rents: Rents = rentsOf(v)): number {
  const opponents = activePlayers(v).filter(id => id !== p).length;
  let total = turnIncome(withoutEvent(v), p);
  v.holdings.forEach((holding, spaceId) => {
    if (holding.owner === p) total += rents.calm[spaceId]! * landingChance(spaceId) * opponents;
  });
  return total;
}

/** Rounds of income that still matter: fewer as the leader nears the target. */
function horizonFor(v: GameState, w: Weights): number {
  const leader = Math.max(...activePlayers(v).map(id => netWorth(v, id)));
  return w.horizon * Math.min(1, Math.max(0.25, 2 * (v.target - leader) / v.target));
}

function districtBonus(v: GameState, p: PlayerId, w: Weights): number {
  let total = 0;
  for (const { lotIds } of v.board.districts) {
    const missing = lotIds.filter(lot => v.holdings[lot]!.owner !== p);
    if (missing.length === 0) total += w.setBonus;
    else if (missing.length === 1 && v.holdings[missing[0]!]!.owner === null) total += w.nearSetBonus;
  }
  return total;
}

/** Positions held on both sides of a split: side A starts at 8 and 32, and side B is 8 spaces later. */
export function splitPairs(v: GameState, p: PlayerId): number {
  let pairs = 0;
  for (const start of [8, 32]) {
    for (let id = start; id < start + 8; id++) {
      if (v.holdings[id]!.owner === p && v.holdings[id + 8]!.owner === p) pairs += 1;
    }
  }
  return pairs;
}

/** Cash to keep in hand: what the dearest opponent space would charge, scaled by the style's caution. */
export function reserveFor(v: GameState, p: PlayerId, w: Weights, rents: Rents = rentsOf(v)): number {
  let dearest = 0;
  v.holdings.forEach(({ owner }, spaceId) => {
    if (owner !== null && owner !== p) dearest = Math.max(dearest, rents.now[spaceId]!);
  });
  return w.reserveMult * dearest;
}

/** How good the position is for the player, in dollars. Pass `rents` to save working them out again. */
export function score(v: GameState, p: PlayerId, w: Weights, rents: Rents = rentsOf(v)): number {
  const shortfall = Math.max(0, reserveFor(v, p, w, rents) - v.players[p]!.cash);
  return netWorth(v, p)
    + horizonFor(v, w) * expectedIncomePerRound(v, p, rents)
    + districtBonus(v, p, w)
    + w.splitBonus * splitPairs(v, p)
    - w.riskPenalty * shortfall;
}

/** The state after the action, or null when it isn't legal. */
export function tryAction(v: GameState, actor: PlayerId, a: Action): GameState | null {
  return isLegal(v, actor, a) === null ? applyAction(v, actor, a) : null;
}
