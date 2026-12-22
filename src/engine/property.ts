/** Buying, auctions, building, selling and mortgages. Handlers mutate the draft; game.ts moves the turn on. */
import type { Action, BuildingId, GameState, Phase, PlayerId } from './types';
import { BUILDINGS } from './buildings';
import { TUNING } from './tuning';
import { buildingCost, districtOwner } from './rent';
import { mortgageValue, sellBackPerLevel } from './worth';
import { addLog } from './log';

export type PropertyAction = Extract<Action, { type: 'buy' | 'decline' | 'bid' | 'build' | 'sell' | 'mortgage' | 'unmortgage' }>;

const PHASES: Record<PropertyAction['type'], Phase['kind'][]> = {
  buy: ['buy'],
  decline: ['buy'],
  bid: ['auction'],
  build: ['roll', 'manage'],
  sell: ['roll', 'manage', 'pay'],
  mortgage: ['roll', 'manage', 'pay'],
  unmortgage: ['roll', 'manage'],
};

function unmortgageCost(price: number): number {
  const value = mortgageValue(price);
  return value + Math.ceil(value * TUNING.unmortgageInterestPct / 100);
}

/** Null when legal, otherwise the reason. The caller has already checked that it is the actor's turn. */
export function propertyReason(s: GameState, actor: PlayerId, a: PropertyAction): string | null {
  if (!PHASES[a.type].includes(s.phase.kind)) return `${a.type} is not allowed in the ${s.phase.kind} phase`;
  const { cash } = s.players[actor]!;
  switch (a.type) {
    case 'buy': {
      const { spaceId } = s.phase as Extract<Phase, { kind: 'buy' }>;
      return cash < s.board.spaces[spaceId]!.price ? 'not enough cash' : null;
    }
    case 'decline': return null;
    case 'bid': {
      if (a.amount === 0) return null;
      if (!Number.isInteger(a.amount) || a.amount < TUNING.auctionMinBid) return `the minimum bid is $${TUNING.auctionMinBid}`;
      return a.amount > cash ? 'not enough cash' : null;
    }
    case 'build': return buildReason(s, actor, a.spaceId, a.building);
    case 'sell': {
      const holding = s.holdings[a.spaceId];
      if (holding?.owner !== actor) return 'not owner';
      return holding.building === null ? 'there is no building to sell' : null;
    }
    case 'mortgage': {
      const kind = s.board.spaces[a.spaceId]?.kind;
      if (kind === 'go' || kind === 'event') return 'not owner: that space cannot be mortgaged';
      const holding = s.holdings[a.spaceId];
      if (holding?.owner !== actor) return 'not owner';
      if (holding.mortgaged) return 'already mortgaged';
      return holding.building !== null ? 'the lot has a building' : null;
    }
    case 'unmortgage': {
      const holding = s.holdings[a.spaceId];
      if (holding?.owner !== actor) return 'not owner';
      if (!holding.mortgaged) return 'not mortgaged';
      return cash < unmortgageCost(s.board.spaces[a.spaceId]!.price) ? 'not enough cash' : null;
    }
  }
}

function buildReason(s: GameState, actor: PlayerId, spaceId: number, building: BuildingId): string | null {
  const holding = s.holdings[spaceId];
  if (holding?.owner !== actor) return 'not owner';
  if (holding.mortgaged) return 'mortgaged';
  const space = s.board.spaces[spaceId]!;
  if (space.kind !== 'lot') return 'a station cannot be built on';
  if (space.zone !== 'mixed' && space.zone !== BUILDINGS[building].zone) return 'wrong zone for this lot';
  if (!s.board.available.includes(building)) return 'that building is not available in this city';
  if (holding.building !== null && holding.building !== building) return 'sell first: a different building is there';
  if (holding.level >= 3) return 'already at max level';
  if (holding.level === 2 && districtOwner(s, space.districtId!) !== actor) return 'level 3 needs the whole district';
  if (s.turn.buildsUsed >= TUNING.buildsPerTurn) return 'one build per turn';
  return s.players[actor]!.cash < buildingCost(s, spaceId, building) ? 'not enough cash' : null;
}

export function buy(d: GameState, actor: PlayerId): void {
  const { spaceId } = d.phase as Extract<Phase, { kind: 'buy' }>;
  const player = d.players[actor]!;
  const { name, price } = d.board.spaces[spaceId]!;
  player.cash -= price;
  d.holdings[spaceId]!.owner = actor;
  addLog(d, actor, `${player.name} bought ${name} for $${price}.`);
}

/** Opens a sealed auction: every player still in the game, in turn order from the current one. */
export function decline(d: GameState): void {
  const { spaceId } = d.phase as Extract<Phase, { kind: 'buy' }>;
  const bidders = d.players
    .map((_, i) => (d.current + i) % d.players.length)
    .filter(id => !d.players[id]!.bankrupt);
  addLog(d, d.current, `${d.players[d.current]!.name} declined ${d.board.spaces[spaceId]!.name}, which goes to auction.`);
  d.phase = { kind: 'auction', spaceId, bidders, bids: {} };
}

/** Records a sealed bid; true once everyone has bid and the auction is settled. */
export function bid(d: GameState, actor: PlayerId, amount: number): boolean {
  const { spaceId, bidders, bids } = d.phase as Extract<Phase, { kind: 'auction' }>;
  bids[actor] = amount;
  if (bidders.some(id => bids[id] === undefined)) return false;

  const { name } = d.board.spaces[spaceId]!;
  const best = Math.max(...bidders.map(id => bids[id]!));
  if (best === 0) {
    addLog(d, null, `Nobody bid for ${name}.`);
    return true;
  }
  const winner = d.players[bidders.find(id => bids[id] === best)!]!; // ties go to the earlier bidder
  winner.cash -= best;
  d.holdings[spaceId]!.owner = winner.id;
  addLog(d, winner.id, `${winner.name} won the auction for ${name} at $${best}.`);
  return true;
}

export function build(d: GameState, actor: PlayerId, spaceId: number, building: BuildingId): void {
  const player = d.players[actor]!;
  const holding = d.holdings[spaceId]!;
  const cost = buildingCost(d, spaceId, building);
  player.cash -= cost;
  holding.building = building;
  holding.level = (holding.level + 1) as 1 | 2 | 3;
  d.turn.buildsUsed += 1;
  addLog(d, actor, `${player.name} built ${BUILDINGS[building].name} (level ${holding.level}) on ${d.board.spaces[spaceId]!.name} for $${cost}.`);
}

export function sell(d: GameState, actor: PlayerId, spaceId: number): void {
  const player = d.players[actor]!;
  const holding = d.holdings[spaceId]!;
  const building = holding.building!;
  const refund = sellBackPerLevel(d.board, spaceId, building);
  player.cash += refund;
  holding.level = (holding.level - 1) as 0 | 1 | 2;
  if (holding.level === 0) holding.building = null;
  addLog(d, actor, `${player.name} sold a level of ${BUILDINGS[building].name} on ${d.board.spaces[spaceId]!.name} for $${refund}.`);
}

export function mortgage(d: GameState, actor: PlayerId, spaceId: number): void {
  const player = d.players[actor]!;
  const { name, price } = d.board.spaces[spaceId]!;
  const value = mortgageValue(price);
  player.cash += value;
  d.holdings[spaceId]!.mortgaged = true;
  addLog(d, actor, `${player.name} mortgaged ${name} for $${value}.`);
}

export function unmortgage(d: GameState, actor: PlayerId, spaceId: number): void {
  const player = d.players[actor]!;
  const { name, price } = d.board.spaces[spaceId]!;
  const cost = unmortgageCost(price);
  player.cash -= cost;
  d.holdings[spaceId]!.mortgaged = false;
  addLog(d, actor, `${player.name} paid $${cost} to unmortgage ${name}.`);
}
