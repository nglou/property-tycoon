/** Fixed board and state builders for tests. */
import type { Board, BuildingId, District, EventId, GameState, PlayerId, PlayerState, Side, Space, SpaceKind, Style, Zone } from './types';
import { BUILDINGS } from './buildings';
import { TUNING } from './tuning';
import { DISTRICT_NAMES, EVENT_SPACE_NAME, STATION_NAMES } from './names';
import { createRng } from './rng';

const LOT_PRICE = 100;
const STATIONS = [2, 5, 25, 29];
const EVENT_SPACES = [4, 28];

export function testBoard(): Board {
  const spaces: Space[] = Array.from({ length: 48 }, (_, id) => {
    const kind: SpaceKind = id === 0 ? 'go' : STATIONS.includes(id) ? 'station' : EVENT_SPACES.includes(id) ? 'event' : 'lot';
    const name = kind === 'go' ? 'GO' : kind === 'station' ? STATION_NAMES[STATIONS.indexOf(id)]! : kind === 'event' ? EVENT_SPACE_NAME : '';
    return { id, kind, name, zone: null, districtId: null, price: kind === 'station' ? TUNING.stationPrice : 0, baseRent: 0 };
  });

  const splitZones: Board['splitZones'] = { 1: { A: 'res', B: 'mall' }, 2: { A: 'ind', B: 'off' } };
  const districts: District[] = [];
  const namesUsed: Partial<Record<Zone | 'mixed', number>> = {};
  const addDistrict = (zone: Zone | 'mixed', lotIds: number[]): void => {
    const n = namesUsed[zone] ?? 0;
    namesUsed[zone] = n + 1;
    const district = { id: districts.length, name: DISTRICT_NAMES[zone][n]!, lotIds };
    lotIds.forEach((id, i) => {
      Object.assign(spaces[id]!, { name: `${district.name} ${i + 1}`, zone, districtId: district.id, price: LOT_PRICE, baseRent: Math.round(LOT_PRICE * TUNING.baseRentRate) });
    });
    districts.push(district);
  };
  const addSide = (split: 1 | 2, side: Side): void => {
    const lo = (split === 1 ? 8 : 32) + (side === 'A' ? 0 : 8);
    for (const offsets of [[0, 1, 2], [3, 4, 5], [6, 7]]) addDistrict(splitZones[split][side], offsets.map(o => lo + o));
  };

  addDistrict('mixed', [1, 3]); addDistrict('mixed', [6, 7]);
  addSide(1, 'A'); addSide(1, 'B');
  addDistrict('mixed', [24, 26, 27]); addDistrict('mixed', [30, 31]);
  addSide(2, 'A'); addSide(2, 'B');

  return { spaces, districts, splitZones, available: Object.keys(BUILDINGS) as BuildingId[] };
}

const SEATS: { name: string; style: Style | null }[] = [
  { name: 'You', style: null },
  { name: 'The Hoarder', style: 'hoarder' },
  { name: 'The Builder', style: 'builder' },
  { name: 'The Trader', style: 'trader' },
];

export function testState(players: 2 | 3 | 4 = 4): GameState {
  const board = testBoard();
  const seats: PlayerState[] = SEATS.slice(0, players).map((seat, id) => ({
    id, ...seat, cash: TUNING.startCash, position: 0, lap: 0, bankrupt: false, lastOfferLap: {},
  }));
  return {
    version: 1,
    setup: { seed: 1, rivals: (players - 1) as 1 | 2 | 3, length: 'medium' },
    board,
    holdings: board.spaces.map(() => ({ owner: null, mortgaged: false, building: null, level: 0 })),
    players: seats, humanSeat: 0, startingPlayer: 0, current: 0, round: 1,
    turn: { dice: null, extraRollUsed: false, pendingExtraRoll: false, buildsUsed: 0 },
    phase: { kind: 'roll' }, payments: [], event: null,
    target: TUNING.targets.medium, rng: createRng(1), log: [],
  };
}

/** Sets ownership directly, ignoring the build rules. */
export function give(s: GameState, p: PlayerId, spaceId: number, building?: BuildingId, level: 1 | 2 | 3 = 1): void {
  s.holdings[spaceId] = { owner: p, mortgaged: false, building: building ?? null, level: building ? level : 0 };
}

export function setEvent(s: GameState, id: EventId | null): void {
  s.event = id === null ? null : { id, endsAfterRound: s.round + TUNING.eventRounds };
}

/** Queues dice rolls to be used before the rng. */
export function forceDice(s: GameState, ...rolls: [number, number][]): void {
  s.forcedDice = [...(s.forcedDice ?? []), ...rolls];
}

export function place(s: GameState, p: PlayerId, spaceId: number): void {
  s.players[p]!.position = spaceId;
}
