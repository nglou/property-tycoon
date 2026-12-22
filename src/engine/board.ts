import type { RngState } from './rng';
import { randInt, shuffle } from './rng';
import type { Board, BuildingId, District, Side, Space, Zone } from './types';
import { TUNING } from './tuning';
import { BUILDINGS_BY_ZONE } from './buildings';
import { DISTRICT_NAMES, EVENT_SPACE_NAME, STATION_NAMES } from './names';

export const LAP_STEPS = 32;
const SPACE_COUNT = 48;

export function segmentOf(id: number): { segment: 'road1' | 'split1' | 'road2' | 'split2'; side: Side | null; pos: number } {
  if (id < 8) return { segment: 'road1', side: null, pos: id };
  if (id < 16) return { segment: 'split1', side: 'A', pos: id - 8 };
  if (id < 24) return { segment: 'split1', side: 'B', pos: id - 16 };
  if (id < 32) return { segment: 'road2', side: null, pos: id - 24 };
  if (id < 40) return { segment: 'split2', side: 'A', pos: id - 32 };
  return { segment: 'split2', side: 'B', pos: id - 40 };
}

export function neighbours(id: number): number[] {
  const out = new Set<number>();
  const seg = segmentOf(id);
  if (seg.segment === 'road1') {
    out.add(id === 0 ? 39 : id - 1); out.add(id + 1);
    if (id === 0) out.add(47);
    if (id === 7) out.add(16);
  } else if (seg.segment === 'road2') {
    out.add(id === 24 ? 15 : id - 1); out.add(id === 31 ? 32 : id + 1);
    if (id === 24) out.add(23);
    if (id === 31) out.add(40);
  } else {
    const first = seg.segment === 'split1' ? 7 : 31;
    const rejoin = seg.segment === 'split1' ? 24 : 0;
    out.add(seg.side === 'A' ? id + 8 : id - 8);
    out.add(seg.pos === 0 ? first : id - 1);
    out.add(seg.pos === 7 ? rejoin : id + 1);
  }
  out.delete(id);
  return [...out].sort((a, b) => a - b);
}

function step(id: number, side: Side | null): { next: number; entered: 1 | 2 | null } {
  if (id === 7 || id === 31) {
    if (side === null) throw new Error('side required');
    const base = id === 7 ? 8 : 32;
    return { next: side === 'A' ? base : base + 8, entered: id === 7 ? 1 : 2 };
  }
  if (id === 15 || id === 23) return { next: 24, entered: null };
  if (id === 39 || id === 47) return { next: 0, entered: null };
  return { next: id + 1, entered: null };
}

export function splitEntered(from: number, steps: number): 1 | 2 | null {
  let cur = from;
  for (let i = 0; i < steps; i++) {
    const s = step(cur, 'A');
    if (s.entered !== null) return s.entered;
    cur = s.next;
  }
  return null;
}

export function walk(from: number, steps: number, side: Side | null): number[] {
  const out: number[] = [];
  let cur = from;
  for (let i = 0; i < steps; i++) {
    cur = step(cur, side).next;
    out.push(cur);
  }
  return out;
}

type Slot = 'event' | 'station' | 'lot';

export function generateBoard(rng: RngState): Board {
  // 1. split zones
  const cheap = shuffle(rng, ['res', 'ind'] as Zone[]);
  const exp = shuffle(rng, ['mall', 'off'] as Zone[]);
  const pairs = shuffle(rng, [[cheap[0]!, exp[0]!], [cheap[1]!, exp[1]!]] as Zone[][]).map(p => shuffle(rng, p));
  const splitZones: Board['splitZones'] = {
    1: { A: pairs[0]![0]!, B: pairs[0]![1]! },
    2: { A: pairs[1]![0]!, B: pairs[1]![1]! },
  };

  // 2. road contents
  const kinds: Slot[] = new Array<Slot>(SPACE_COUNT).fill('lot');
  const road1 = shuffle(rng, ['event', 'station', 'station', 'lot', 'lot', 'lot', 'lot'] as Slot[]);
  const road2 = shuffle(rng, ['event', 'station', 'station', 'lot', 'lot', 'lot', 'lot', 'lot'] as Slot[]);
  road1.forEach((k, i) => { kinds[1 + i] = k; });
  road2.forEach((k, i) => { kinds[24 + i] = k; });

  // 3 and 4. districts, prices, names
  const spaces: Space[] = [];
  for (let id = 0; id < SPACE_COUNT; id++) {
    const k = id === 0 ? 'go' : kinds[id]!;
    spaces.push({ id, kind: k, name: '', zone: null, districtId: null, price: 0, baseRent: 0 });
  }
  const districts: District[] = [];
  const usedNames = new Set<string>();
  const nameFor = (zone: Zone | 'mixed'): string => {
    const name = shuffle(rng, DISTRICT_NAMES[zone]).find(n => !usedNames.has(n))!;
    usedNames.add(name);
    return name;
  };
  const makeDistricts = (lo: number, hi: number, sizes: number[], zone: Zone | 'mixed', tiers: readonly number[]): void => {
    const lots: number[] = [];
    for (let id = lo; id <= hi; id++) if (spaces[id]!.kind === 'lot') lots.push(id);
    const shuffled = shuffle(rng, tiers);
    let at = 0;
    sizes.forEach((size, di) => {
      const districtId = districts.length;
      const name = nameFor(zone);
      const lotIds = lots.slice(at, at + size);
      at += size;
      lotIds.forEach((id, n) => {
        const price = shuffled[di]! + randInt(rng, -TUNING.priceJitterSteps, TUNING.priceJitterSteps) * 10;
        const s = spaces[id]!;
        s.name = `${name} ${n + 1}`; s.zone = zone; s.districtId = districtId;
        s.price = price; s.baseRent = Math.round(price * TUNING.baseRentRate);
      });
      districts.push({ id: districtId, name, lotIds });
    });
  };
  makeDistricts(1, 7, [2, 2], 'mixed', TUNING.priceTiers.road1);
  for (const [k, base] of [[1, 8], [2, 32]] as const) {
    for (const side of ['A', 'B'] as const) {
      const zone = splitZones[k][side];
      const lo = side === 'A' ? base : base + 8;
      makeDistricts(lo, lo + 7, [3, 3, 2], zone, TUNING.priceTiers[zone]);
    }
    if (k === 1) makeDistricts(24, 31, [3, 2], 'mixed', TUNING.priceTiers.road2);
  }

  let stationIdx = 0;
  for (const s of spaces) {
    if (s.kind === 'go') s.name = 'GO';
    else if (s.kind === 'event') s.name = EVENT_SPACE_NAME;
    else if (s.kind === 'station') { s.name = STATION_NAMES[stationIdx++]!; s.price = TUNING.stationPrice; }
  }

  // 5. available buildings
  const available: BuildingId[] = [];
  for (const z of ['res', 'mall', 'ind', 'off'] as const) available.push(...shuffle(rng, BUILDINGS_BY_ZONE[z]).slice(0, 3));

  return { spaces, districts, splitZones, available };
}
