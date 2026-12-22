/** The sim command's options, and which seed and seats each of its games gets. */
import { BUILDINGS_BY_ZONE } from '../engine/buildings';
import { createRng, pick, shuffle } from '../engine/rng';
import { encodeSetup, type GameLength, type GameSetup } from '../engine/setup';
import type { Style, Zone } from '../engine/types';
import { STYLE_WEIGHTS } from '../ai/styles';
import type { SeatSpec } from './play';

export interface SimOptions {
  games: number; zoneGames: number; length: GameLength; seedStart: number;
  json?: string; workers?: number;
}
export interface Job { group: 'main' | Zone; setup: GameSetup; seats: SeatSpec[] }

export const ZONES = Object.keys(BUILDINGS_BY_ZONE) as Zone[];
const STYLES = Object.keys(STYLE_WEIGHTS) as Style[];
const LENGTHS: readonly string[] = ['short', 'medium', 'long'];
/** Zone games are seeded this far above the main games. */
const ZONE_SEED_OFFSET = 100_000;

function wholeNumber(flag: string, text: string, min: number): number {
  const n = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(n) || n < min) {
    throw new Error(`${flag} needs a whole number of at least ${min}, not "${text}"`);
  }
  return n;
}

export function parseArgs(argv: string[], maxWorkers = Infinity): SimOptions {
  const options: SimOptions = { games: 2000, zoneGames: 500, length: 'medium', seedStart: 1 };
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i]!;
    const value = argv[i + 1];
    const text = (): string => {
      if (value === undefined || value === '' || value.startsWith('--')) throw new Error(`${flag} needs a value`);
      return value;
    };
    switch (flag) {
      case '--games': options.games = wholeNumber(flag, text(), 1); break;
      case '--zone-games': options.zoneGames = wholeNumber(flag, text(), 0); break;
      case '--seed-start': options.seedStart = wholeNumber(flag, text(), 0); break;
      case '--workers':
        options.workers = wholeNumber(flag, text(), 1);
        if (options.workers > maxWorkers) throw new Error(`--workers can be at most ${maxWorkers}, the number of logical processors`);
        break;
      case '--json': options.json = text(); break;
      case '--length':
        if (!LENGTHS.includes(text())) throw new Error(`--length needs one of ${LENGTHS.join(', ')}, not "${value}"`);
        options.length = value as GameLength;
        break;
      default: throw new Error(`unknown argument "${flag}"`);
    }
  }
  // Throws if the last seed of the run is too large for a setup code.
  const lastOffset = Math.max(options.games - 1, options.zoneGames > 0 ? ZONE_SEED_OFFSET + options.zoneGames - 1 : 0);
  encodeSetup({ seed: options.seedStart + lastOffset, rivals: 3, length: options.length });
  return options;
}

/** The three styles and one more, in an order that depends only on the seed. */
function mainSeats(seed: number): SeatSpec[] {
  // Not createRng(seed): that is the game's own stream, so the seats would follow the board's zone layout.
  const rng = createRng((seed ^ 0x9e3779b9) >>> 0);
  const extra = pick(rng, STYLES);
  return shuffle(rng, [...STYLES, extra]).map(style => ({ style }));
}

/** Every game of a run: the main games, then each zone's games. */
export function planGames({ games, zoneGames, length, seedStart }: SimOptions): Job[] {
  const job = (group: Job['group'], seed: number, seats: SeatSpec[]): Job =>
    ({ group, setup: { seed, rivals: 3, length }, seats });
  return [
    ...Array.from({ length: games }, (_, i) => job('main', seedStart + i, mainSeats(seedStart + i))),
    ...ZONES.flatMap(zone => Array.from({ length: zoneGames }, (_, i) =>
      job(zone, seedStart + ZONE_SEED_OFFSET + i, [{ style: 'builder', onlyZone: zone }, ...STYLES.map(style => ({ style }))]))),
  ];
}
