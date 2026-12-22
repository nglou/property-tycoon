/** Balance metrics over game records, and the checks they must pass. A rate with no data is NaN. */
import { BUILDINGS } from '../engine/buildings';
import type { BuildingId, Style, Zone } from '../engine/types';
import { STYLE_WEIGHTS } from '../ai/styles';
import type { GameRecord } from './play';

export interface Summary {
  games: number; timeouts: number; avgRounds: number;
  styleShare: Record<Style, number>;
  buildingUsage: Partial<Record<BuildingId, number>>;  // only buildings that were available in a finished game
  buildingShare: Partial<Record<BuildingId, number>>;
  halfLeaderWins: number;
}
export interface Check { name: string; value: number; limit: string; pass: boolean }
export interface ZoneResult { games: number; timeouts: number; winRate: number }

const STYLES = Object.keys(STYLE_WEIGHTS) as Style[];
const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
const finishedOf = (records: GameRecord[]): GameRecord[] => records.filter(r => r.reason !== 'timeout');

export function summarize(records: GameRecord[]): Summary {
  const finished = finishedOf(records);

  // Wins per seat of each style, leaving out the zone-focus test bots.
  const rates = STYLES.map(style => {
    let seats = 0;
    let wins = 0;
    for (const r of finished) {
      r.seats.forEach((seat, i) => {
        if (seat.style !== style || seat.onlyZone !== undefined) return;
        seats++;
        if (r.winner === i) wins++;
      });
    }
    return wins / seats;
  });
  const totalRate = sum(rates);

  const placements = sum(finished.map(r => sum(Object.values(r.builds))));
  const buildingUsage: Summary['buildingUsage'] = {};
  const buildingShare: Summary['buildingShare'] = {};
  for (const id of BUILDING_IDS) {
    const offered = finished.filter(r => r.available.includes(id));
    if (offered.length > 0) buildingUsage[id] = offered.filter(r => (r.builds[id] ?? 0) > 0).length / offered.length;
    buildingShare[id] = sum(finished.map(r => r.builds[id] ?? 0)) / placements;
  }

  return {
    games: records.length,
    timeouts: records.length - finished.length,
    avgRounds: sum(finished.map(r => r.rounds)) / finished.length,
    styleShare: Object.fromEntries(STYLES.map((style, i) => [style, rates[i]! / totalRate])) as Summary['styleShare'],
    buildingUsage,
    buildingShare,
    halfLeaderWins: finished.filter(r => r.leaderAtHalf === r.winner).length / finished.length,
  };
}

/** How often the zone-focused seat won the games of one zone. */
export function zoneResult(records: GameRecord[]): ZoneResult {
  const finished = finishedOf(records);
  const wins = finished.filter(r => r.winner !== null && r.seats[r.winner]!.onlyZone !== undefined).length;
  return { games: records.length, timeouts: records.length - finished.length, winRate: wins / finished.length };
}

/** `zoneFocusWinRate` is null when no zone games were played. */
export function checkBalance(main: Summary, zoneFocusWinRate: Record<Zone, number> | null): Check[] {
  // NaN fails every comparison, so a check with no data fails.
  const check = (name: string, value: number, limit: string, pass: boolean): Check => ({ name, value, limit, pass });
  const timeoutRate = main.timeouts / main.games;
  return [
    ...STYLES.map(style => {
      const v = main.styleShare[style];
      return check(`style share: ${style}`, v, '0.25 to 0.42', v >= 0.25 && v <= 0.42);
    }),
    ...BUILDING_IDS.map(id => {
      const v = main.buildingUsage[id] ?? NaN;
      return check(`building usage: ${id}`, v, '>= 0.10', v >= 0.10);
    }),
    ...BUILDING_IDS.map(id => {
      const v = main.buildingShare[id] ?? 0;
      return check(`building share: ${id}`, v, '<= 0.20', v <= 0.20);
    }),
    ...(Object.entries(zoneFocusWinRate ?? {}).map(([zone, v]) => check(`zone focus: ${zone}`, v, '<= 0.40', v <= 0.40))),
    check('halfway leader wins', main.halfLeaderWins, '<= 0.70', main.halfLeaderWins <= 0.70),
    check('timeouts', timeoutRate, '< 0.02', timeoutRate < 0.02),
  ];
}
