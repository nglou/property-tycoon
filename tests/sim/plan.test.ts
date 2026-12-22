import { describe, expect, it } from 'vitest';
import { generateBoard } from '../../src/engine/board';
import { createRng } from '../../src/engine/rng';
import { parseArgs, planGames } from '../../src/sim/plan';

const count = <T>(items: T[], item: T): number => items.filter(i => i === item).length;

describe('parseArgs', () => {
  it('has the full run as its defaults', () => {
    expect(parseArgs([])).toEqual({ games: 2000, zoneGames: 500, length: 'medium', seedStart: 1 });
  });

  it('reads every flag', () => {
    expect(parseArgs(['--games', '40', '--zone-games', '0', '--length', 'short', '--seed-start', '9', '--json', 'a.json', '--workers', '3']))
      .toEqual({ games: 40, zoneGames: 0, length: 'short', seedStart: 9, json: 'a.json', workers: 3 });
  });

  it.each([
    ['--nope', '1'], ['games', '1'], ['--games'], ['--games', '0'], ['--games', '1.5'], ['--games', '-1'], ['--games', 'ten'],
    ['--games', ''], ['--zone-games', '-1'], ['--seed-start', 'x'], ['--workers', '0'], ['--length', 'huge'],
    ['--json'], ['--json', '--games'], ['--seed-start', '2176782336'], ['--seed-start', '2176700000'],
  ])('rejects %j %j', (...argv) => {
    expect(() => parseArgs(argv.filter(a => a !== undefined))).toThrow();
  });
});

describe('parseArgs worker limit', () => {
  it('allows as many workers as there are logical processors, and no more', () => {
    expect(parseArgs(['--workers', '16'], 16).workers).toBe(16);
    expect(() => parseArgs(['--workers', '17'], 16)).toThrow(/at most 16/);
  });
});

describe('planGames', () => {
  const options = { games: 60, zoneGames: 3, length: 'short' as const, seedStart: 10 };
  const jobs = planGames(options);
  const main = jobs.filter(j => j.group === 'main');

  it('seeds main games from seed-start and zone games 100000 above it', () => {
    expect(jobs).toHaveLength(60 + 4 * 3);
    expect(main.map(j => j.setup.seed)).toEqual(Array.from({ length: 60 }, (_, i) => 10 + i));
    for (const zone of ['res', 'mall', 'ind', 'off'] as const) {
      expect(jobs.filter(j => j.group === zone).map(j => j.setup.seed)).toEqual([100010, 100011, 100012]);
    }
    expect(jobs.every(j => j.setup.rivals === 3 && j.setup.length === 'short')).toBe(true);
  });

  it('seats the three styles plus one more in each main game', () => {
    for (const { seats } of main) {
      const styles = seats.map(seat => seat.style);
      expect(styles).toHaveLength(4);
      expect(new Set(styles).size).toBe(3);
      expect(seats.every(seat => seat.onlyZone === undefined)).toBe(true);
    }
  });

  it('varies the extra style and the seat order', () => {
    const extras = new Set(main.map(j => j.seats.map(s => s.style).find((style, _, all) => count(all, style) === 2)));
    expect(extras.size).toBe(3);
    expect(new Set(main.map(j => j.seats[0]!.style)).size).toBe(3);
  });

  it('keeps seat 0 independent of the board its seed generates', () => {
    const byLayout: Record<string, string[]> = {};
    for (const { setup, seats } of planGames({ games: 2000, zoneGames: 0, length: 'medium', seedStart: 1 })) {
      const { A, B } = generateBoard(createRng(setup.seed)).splitZones[1];
      (byLayout[`${A}/${B}`] ??= []).push(seats[0]!.style);
    }
    expect(Object.keys(byLayout)).toHaveLength(8);
    // About 250 seeds a layout: a fair third has a standard deviation of 0.03.
    for (const styles of Object.values(byLayout)) {
      for (const style of ['hoarder', 'builder', 'trader']) {
        expect(Math.abs(count(styles, style) / styles.length - 1 / 3)).toBeLessThan(0.12);
      }
    }
  });

  it('gives the same seed the same seats', () => {
    expect(planGames(options)).toEqual(jobs);
    const later = planGames({ ...options, seedStart: 15, zoneGames: 0 });
    expect(later[0]!.seats).toEqual(main[5]!.seats);
    expect(later).toHaveLength(60);
  });

  it('seats the zone-focused builder first, then one of each style', () => {
    expect(jobs.find(j => j.group === 'ind')!.seats).toEqual(
      [{ style: 'builder', onlyZone: 'ind' }, { style: 'hoarder' }, { style: 'builder' }, { style: 'trader' }]);
  });
});
