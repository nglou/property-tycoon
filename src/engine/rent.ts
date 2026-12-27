import type { Board, BuildingId, GameState, PlayerId, Zone } from './types';
import type { NeighbourMatch } from './buildings';
import type { EventDef } from './events';
import { BUILDINGS } from './buildings';
import { EVENTS } from './events';
import { TUNING } from './tuning';
import { neighbours } from './board';

export interface RentBreakdown { total: number; base: number; factor: number; modifiers: RentModifier[]; eventMult: number }
/** `from` holds the ids of the spaces causing the modifier; it is empty for a city-wide effect. */
export interface RentModifier { source: string; pct: number; from: number[] }

const activeEvent = (s: GameState): EventDef | undefined => EVENTS.find(e => e.id === s.event?.id);

const buildingAt = (s: GameState, spaceId: number) => {
  const id = s.holdings[spaceId]!.building;
  return id === null ? null : BUILDINGS[id];
};

/** The building's zone, or the space's own zone when empty. Mixed lots have none. */
function zoneOf(s: GameState, spaceId: number): Zone | null {
  const building = buildingAt(s, spaceId);
  if (building) return building.zone;
  const zone = s.board.spaces[spaceId]!.zone;
  return zone === 'mixed' ? null : zone;
}

function matches(s: GameState, spaceId: number, match: NeighbourMatch): boolean {
  const building = buildingAt(s, spaceId);
  if (match === 'anyBuilding') return building !== null;
  if (match === 'stationOrMall') return s.board.spaces[spaceId]!.kind === 'station' || building?.zone === 'mall';
  return building !== null && building.countsAsZone && building.zone === match.zone;
}

export function cityBuildingCount(s: GameState, zone: Zone): number {
  return s.board.spaces.filter(space => {
    const building = buildingAt(s, space.id);
    return building !== null && building.countsAsZone && building.zone === zone;
  }).length;
}

export function districtOwner(s: GameState, districtId: number): PlayerId | null {
  const owners = s.board.districts[districtId]!.lotIds.map(id => s.holdings[id]!.owner);
  return owners.every(o => o === owners[0]) ? owners[0]! : null;
}

function rentModifiers(s: GameState, spaceId: number): RentBreakdown['modifiers'] {
  const out: RentBreakdown['modifiers'] = [];
  const add = (source: string, pct: number, from: number[]): void => { if (pct !== 0) out.push({ source, pct, from }); };
  const around = neighbours(spaceId);
  const own = buildingAt(s, spaceId);
  const level = s.holdings[spaceId]!.level;

  for (const effect of own?.effects ?? []) {
    if (effect.kind === 'selfPerNeighbour') {
      const causes = around.filter(n => matches(s, n, effect.match));
      add(own!.name, effect.pct * level * causes.length, causes);
    }
    if (effect.kind === 'selfPerCity') add(own!.name, effect.pct * level * cityBuildingCount(s, effect.zone), []);
  }

  const ignoresBonuses = own?.effects.some(e => e.kind === 'ignoreBuildingBonuses') ?? false;
  const shielded = zoneOf(s, spaceId) === 'ind'
    || around.some(n => buildingAt(s, n)?.effects.some(e => e.kind === 'cancelFactoryPenalty'));

  for (const n of around) {
    const space = s.board.spaces[n]!;
    if (space.kind === 'station') add(space.name, TUNING.stationNeighbourPct, [n]);
    const building = buildingAt(s, n);
    for (const effect of building?.effects ?? []) {
      if (effect.kind !== 'neighbourRent') continue;
      if (effect.pct > 0 && ignoresBonuses) continue;
      if (effect.pct < 0 && effect.target === 'nonIndustrial' && shielded) continue;
      add(building!.name, effect.pct * s.holdings[n]!.level, [n]);
    }
  }
  return out;
}

/**
 * What a lot charges by its surroundings; the screens show this even when unowned or mortgaged.
 * For lots only: use `stationRent` for a station, and `rentFor` for what landing on any space costs.
 */
export function lotRent(s: GameState, spaceId: number): RentBreakdown {
  const space = s.board.spaces[spaceId]!;
  const building = buildingAt(s, spaceId);
  const base = space.baseRent;
  const factor = building
    ? building.rentFactor[s.holdings[spaceId]!.level - 1]!
    : districtOwner(s, space.districtId!) !== null ? TUNING.districtRentFactor : 1;
  const modifiers = rentModifiers(s, spaceId);
  const zone = zoneOf(s, spaceId);
  const eventMult = (zone && activeEvent(s)?.rentMult?.[zone]) ?? 1;
  const sum = modifiers.reduce((total, m) => total + m.pct, 0);
  const pct = Math.round(sum * 100); // whole percent, so half dollars are exact
  const total = Math.round(base * factor * Math.max(0, 100 + pct) * eventMult / 100);
  return { total, base, factor, modifiers, eventMult };
}

export function stationRent(s: GameState, spaceId: number): number {
  const owner = s.holdings[spaceId]!.owner;
  if (owner === null) return 0;
  const count = s.board.spaces.filter(space => space.kind === 'station' && s.holdings[space.id]!.owner === owner).length;
  return stationRentFor(s, count);
}

/** What each station charges when its owner has `count` of them. */
export function stationRentFor(s: GameState, count: number): number {
  return Math.round(TUNING.stationRent[count - 1]! * (activeEvent(s)?.rentMult?.station ?? 1));
}

export function rentFor(s: GameState, spaceId: number): number {
  const holding = s.holdings[spaceId]!;
  if (holding.owner === null || holding.mortgaged) return 0;
  return s.board.spaces[spaceId]!.kind === 'station' ? stationRent(s, spaceId) : lotRent(s, spaceId).total;
}

/** What the player owes for passing the space without stopping. */
export function passingFee(s: GameState, p: PlayerId, spaceId: number): number {
  const { owner } = s.holdings[spaceId]!;
  if (owner === null || owner === p || s.players[owner]!.bankrupt) return 0;
  return spaceFee(s, spaceId);
}

/** What the space's building takes from each rival passing by. */
export function spaceFee(s: GameState, spaceId: number): number {
  const { level } = s.holdings[spaceId]!;
  let total = 0;
  for (const effect of buildingAt(s, spaceId)?.effects ?? []) {
    if (effect.kind === 'passingFee') total += effect.amount * level;
  }
  return total;
}

/** What the space's building earns its owner each turn. */
export function spaceIncome(s: GameState, spaceId: number): number {
  const building = buildingAt(s, spaceId);
  if (!building) return 0;
  let perLevel = building.income;
  for (const effect of building.effects) {
    if (effect.kind === 'incomePerCity') perLevel += effect.amount * cityBuildingCount(s, effect.zone);
  }
  return Math.round(perLevel * s.holdings[spaceId]!.level * (activeEvent(s)?.incomeMult ?? 1));
}

export function turnIncome(s: GameState, p: PlayerId): number {
  return s.holdings.reduce((total, holding, spaceId) => (holding.owner === p ? total + spaceIncome(s, spaceId) : total), 0);
}

export function baseBuildingCost(board: Board, spaceId: number, b: BuildingId): number {
  return Math.round(board.spaces[spaceId]!.price * BUILDINGS[b].costMult);
}

export function buildingCost(s: GameState, spaceId: number, b: BuildingId): number {
  return Math.round(baseBuildingCost(s.board, spaceId, b) * (activeEvent(s)?.buildCostMult ?? 1));
}
