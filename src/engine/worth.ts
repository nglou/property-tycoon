import type { GameState, PlayerId } from './types';
import { TUNING } from './tuning';
import { baseBuildingCost } from './rent';

const mortgageValue = (price: number): number => Math.floor(price * TUNING.mortgageRate);

export function netWorth(s: GameState, p: PlayerId): number {
  let total = s.players[p]!.cash;
  s.holdings.forEach((h, spaceId) => {
    if (h.owner !== p) return;
    const price = s.board.spaces[spaceId]!.price;
    total += h.mortgaged ? mortgageValue(price) : price;
    if (h.building) total += baseBuildingCost(s.board, spaceId, h.building) * h.level;
  });
  return total;
}

/** Cash raisable by selling every building level and then mortgaging every space. Excludes cash in hand. */
export function liquidationValue(s: GameState, p: PlayerId): number {
  let total = 0;
  s.holdings.forEach((h, spaceId) => {
    if (h.owner !== p) return;
    if (h.building) total += Math.floor(baseBuildingCost(s.board, spaceId, h.building) * TUNING.sellBackRate) * h.level;
    if (!h.mortgaged) total += mortgageValue(s.board.spaces[spaceId]!.price);
  });
  return total;
}
