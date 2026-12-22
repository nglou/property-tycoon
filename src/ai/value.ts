import type { Action, GameState, PlayerId } from '../engine/types';
import type { Weights } from './styles';
import { segmentOf } from '../engine/board';
import { applyAction, isLegal } from '../engine/game';
import { districtOwner, rentFor, turnIncome } from '../engine/rent';
import { netWorth } from '../engine/worth';

/** Chance that one opponent lands on the space in one turn: half as likely on a split side, as they take only one. */
export function landingChance(spaceId: number): number {
  return segmentOf(spaceId).segment.startsWith('road') ? 1 / 28 : 1 / 56;
}

const activePlayers = (v: GameState): PlayerId[] => v.players.filter(player => !player.bankrupt).map(player => player.id);

export function expectedIncomePerRound(v: GameState, p: PlayerId): number {
  const calm: GameState = { ...v, event: null }; // events pass, so long-term income ignores them
  const opponents = activePlayers(v).filter(id => id !== p).length;
  let total = turnIncome(calm, p);
  calm.holdings.forEach((holding, spaceId) => {
    if (holding.owner === p) total += rentFor(calm, spaceId) * landingChance(spaceId) * opponents;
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
  for (const { id, lotIds } of v.board.districts) {
    const missing = lotIds.filter(lot => v.holdings[lot]!.owner !== p);
    if (districtOwner(v, id) === p) total += w.setBonus;
    else if (missing.length === 1 && v.holdings[missing[0]!]!.owner === null) total += w.nearSetBonus;
  }
  return total;
}

/** Positions held on both sides of a split: side A starts at 8 and 32, and side B is 8 spaces later. */
function splitPairs(v: GameState, p: PlayerId): number {
  let pairs = 0;
  for (const start of [8, 32]) {
    for (let id = start; id < start + 8; id++) {
      if (v.holdings[id]!.owner === p && v.holdings[id + 8]!.owner === p) pairs += 1;
    }
  }
  return pairs;
}

/** Cash short of what the dearest opponent space would charge, scaled by the style's caution. */
function shortfall(v: GameState, p: PlayerId, w: Weights): number {
  let dearest = 0;
  v.holdings.forEach(({ owner }, spaceId) => {
    if (owner !== null && owner !== p) dearest = Math.max(dearest, rentFor(v, spaceId));
  });
  return Math.max(0, w.reserveMult * dearest - v.players[p]!.cash);
}

/** How good the position is for the player, in dollars. */
export function score(v: GameState, p: PlayerId, w: Weights): number {
  return netWorth(v, p)
    + horizonFor(v, w) * expectedIncomePerRound(v, p)
    + districtBonus(v, p, w)
    + w.splitBonus * splitPairs(v, p)
    - w.riskPenalty * shortfall(v, p, w);
}

/** The state after the action, or null when it isn't legal. */
export function tryAction(v: GameState, actor: PlayerId, a: Action): GameState | null {
  return isLegal(v, actor, a) === null ? applyAction(v, actor, a) : null;
}
