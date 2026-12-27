/** What the screens ask about a game. Nothing here needs what `viewFor` hides, and nothing changes the state. */
import type { Action, BuildingId, GameState, PlayerId, Side, SpaceKind, Zone } from './types';
import type { RentBreakdown } from './rent';
import { BUILDINGS } from './buildings';
import { EVENTS } from './events';
import { turnStarted } from './log';
import { TUNING } from './tuning';
import { walk } from './board';
import { buildingCost, lotRent, passingFee, rentFor, spaceFee, spaceIncome, stationRentFor } from './rent';
import { liquidationValue, mortgageValue, sellBackPerLevel, unmortgageCost } from './worth';
import { refusal } from './refusals';

export interface SpaceInfo {
  id: number; name: string; kind: SpaceKind; zone: Zone | 'mixed' | null;
  district: { name: string; lotIds: number[] } | null;
  price: number; owner: PlayerId | null; mortgaged: boolean;
  building: { id: BuildingId; name: string; description: string; level: 1 | 2 | 3 } | null;
  charge: number;                 // what landing costs a rival now; for an unowned lot, what it would charge as it stands; 0 for an unowned station
  rent: RentBreakdown | null;     // lots only
  stationRents: number[] | null;  // stations only: for 1 to 4 owned, with the city event applied
  income: number; fee: number;    // per turn; per rival passing by
}

export function spaceInfo(s: GameState, spaceId: number): SpaceInfo {
  const { id, name, kind, zone, districtId, price } = s.board.spaces[spaceId]!;
  const { owner, mortgaged, building, level } = s.holdings[spaceId]!;
  const district = districtId === null ? null : s.board.districts[districtId]!;
  const def = building === null ? null : BUILDINGS[building];
  const rent = kind === 'lot' ? lotRent(s, spaceId) : null;
  return {
    id, name, kind, zone,
    district: district && { name: district.name, lotIds: [...district.lotIds] },
    price, owner, mortgaged,
    building: def && { id: def.id, name: def.name, description: def.description, level: level as 1 | 2 | 3 },
    charge: owner === null && rent ? rent.total : rentFor(s, spaceId),
    rent,
    stationRents: kind === 'station' ? TUNING.stationRent.map((_, i) => stationRentFor(s, i + 1)) : null,
    income: spaceIncome(s, spaceId),
    fee: owner === null ? 0 : spaceFee(s, spaceId),
  };
}

export interface SideOption {
  side: Side; zone: Zone; path: number[]; landing: number; passesGo: boolean;
  fees: number; rent: number; owner: PlayerId | null;
  price: number | null;           // set when the landing space can be bought
}

/** What each side of the split holds for the current player's roll. */
export function sideOptions(s: GameState): [SideOption, SideOption] {
  const { phase, current } = s;
  if (phase.kind !== 'chooseSide') throw new Error(`sides are only chosen in the chooseSide phase, not ${phase.kind}`);
  const option = (side: Side): SideOption => {
    const path = walk(s.players[current]!.position, phase.dice[0] + phase.dice[1], side);
    const landing = path.at(-1)!;
    const { kind, price } = s.board.spaces[landing]!;
    const { owner } = s.holdings[landing]!;
    return {
      side, zone: s.board.splitZones[phase.split][side], path, landing, passesGo: path.includes(0),
      fees: path.slice(0, -1).reduce((sum, id) => sum + passingFee(s, current, id), 0),
      rent: owner === current ? 0 : rentFor(s, landing),
      owner,
      price: owner === null && (kind === 'lot' || kind === 'station') ? price : null,
    };
  };
  return [option('A'), option('B')];
}

export interface MoneyOption { action: Extract<Action, { type: 'sell' | 'mortgage' | 'unmortgage' }>; amount: number; refusal: string | null }

/** The ways the player can raise or spend cash on a space; `amount` is the change in cash. */
export function moneyOptions(s: GameState, p: PlayerId, spaceId: number): MoneyOption[] {
  const holding = s.holdings[spaceId]!;
  if (holding.owner !== p) return [];
  const { price } = s.board.spaces[spaceId]!;
  const option = (type: MoneyOption['action']['type'], amount: number): MoneyOption => {
    const action = { type, spaceId };
    return { action, amount, refusal: refusal(s, p, action) };
  };
  if (holding.mortgaged) return [option('unmortgage', -unmortgageCost(price))];
  if (holding.building !== null) return [option('sell', sellBackPerLevel(s.board, spaceId, holding.building))];
  return [option('mortgage', mortgageValue(price))];
}

export interface Debt { amount: number; reason: string; to: PlayerId | null; cash: number; short: number; canRaise: number }

/** The first queued payment, or null outside the pay phase. */
export function debtOf(s: GameState): Debt | null {
  if (s.phase.kind !== 'pay') return null;
  const { from, to, amount, reason } = s.payments[0]!;
  const { cash } = s.players[from]!;
  return { amount, reason, to, cash, short: Math.max(0, amount - cash), canRaise: liquidationValue(s, from) };
}

export interface BuildOption {
  building: BuildingId; name: string; description: string; level: 1 | 2 | 3; cost: number; refusal: string | null;
}

/** What the player could build on their lot: any building its zone allows, or the next level of the one there. */
export function buildOptions(s: GameState, p: PlayerId, spaceId: number): BuildOption[] {
  const { kind, zone } = s.board.spaces[spaceId]!;
  const { owner, building: present, level } = s.holdings[spaceId]!;
  if (kind !== 'lot' || owner !== p || level === 3) return [];
  const choices = present !== null ? [present] : s.board.available.filter(id => zone === 'mixed' || BUILDINGS[id].zone === zone);
  return choices.map(building => ({
    building, name: BUILDINGS[building].name, description: BUILDINGS[building].description,
    level: (level + 1) as 1 | 2 | 3,
    cost: buildingCost(s, spaceId, building),
    refusal: refusal(s, p, { type: 'build', spaceId, building }),
  }));
}

export interface EventInfo { name: string; text: string; roundsLeft: number }   // 0 in its last round

export function eventInfo(s: GameState): EventInfo | null {
  if (s.event === null) return null;
  const { id, endsAfterRound } = s.event;
  const { name, text } = EVENTS.find(event => event.id === id)!;
  return { name, text, roundsLeft: endsAfterRound - s.round };
}

/** The index of the first log entry since the player last finished a turn, or 0 when the log holds no such turn. */
export function newSince(s: GameState, p: PlayerId): number {
  let since = 0;
  let playing: PlayerId | null = s.startingPlayer; // the first turn of a game has no opening entry
  s.log.forEach(({ player, text }, i) => {
    if (player === null || text !== turnStarted(s.players[player]!.name)) return;
    if (playing === p) since = i;
    playing = player;
  });
  return since;
}
