import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../src/engine/buildings';
import type { BuildingId, Style } from '../../src/engine/types';
import { checkBalance, summarize, zoneResult, type Check, type Summary } from '../../src/sim/metrics';
import type { GameRecord } from '../../src/sim/play';

const rec = (seats: Style[], winner: number | null, extra: Partial<GameRecord> = {}): GameRecord => ({
  setupCode: 'M3-000001', seats: seats.map(style => ({ style })), winner, reason: winner === null ? 'timeout' : 'target',
  rounds: 40, leaderAtHalf: winner, builds: {}, available: [], ...extra });
const ids = Object.keys(BUILDINGS) as BuildingId[];
const each = (value: number) => Object.fromEntries(ids.map(id => [id, value])) as Record<BuildingId, number>;
const zones = (value: number) => ({ res: value, mall: value, ind: value, off: value });
/** A summary that passes every check. */
const good = (extra: Partial<Summary> = {}): Summary => ({
  games: 100, timeouts: 0, avgRounds: 40, styleShare: { hoarder: 0.33, builder: 0.33, trader: 0.34 },
  buildingUsage: each(0.5), buildingShare: each(0.0625), halfLeaderWins: 0.5, ...extra });
const find = (checks: Check[], name: string): Check => checks.find(c => c.name === name)!;

describe('summarize', () => {
  it('adjusts style wins for how many seats each style had', () => {
    const S = summarize([
      rec(['hoarder', 'hoarder', 'builder', 'trader'], 0), rec(['hoarder', 'hoarder', 'builder', 'trader'], 1),
      rec(['hoarder', 'builder', 'builder', 'trader'], 1), rec(['hoarder', 'builder', 'builder', 'trader'], 0),
    ]);
    // hoarder: 3 wins / 6 seats = .5; builder: 1 win / 6 seats = 1/6; trader: 0
    expect(S.styleShare.hoarder).toBeCloseTo(0.75); expect(S.styleShare.builder).toBeCloseTo(0.25); expect(S.styleShare.trader).toBe(0);
  });

  it('leaves zone-focused seats out of the style shares', () => {
    const focused = rec(['builder', 'hoarder', 'builder', 'trader'], 1);
    focused.seats[0] = { style: 'builder', onlyZone: 'res' };
    const wonByFocus = rec(['builder', 'hoarder', 'builder', 'trader'], 0);
    wonByFocus.seats[0] = { style: 'builder', onlyZone: 'res' };
    const S = summarize([focused, wonByFocus]);
    expect(S.styleShare).toEqual({ hoarder: 1, builder: 0, trader: 0 });
  });

  it('measures building usage and share', () => {
    const S = summarize([
      rec(['hoarder', 'builder', 'trader', 'trader'], 0, { available: ['park', 'condo'], builds: { condo: 3 } }),
      rec(['hoarder', 'builder', 'trader', 'trader'], 0, { available: ['park', 'condo'], builds: { condo: 1, park: 1 } }),
    ]);
    expect(S.buildingUsage.park).toBe(0.5); expect(S.buildingUsage.condo).toBe(1); expect(S.buildingShare.condo).toBe(0.8);
    expect(S.buildingUsage.hotel).toBeUndefined(); expect(S.buildingShare.hotel).toBe(0);
  });

  it('leaves timeouts out of the rates and counts them separately', () => {
    const S = summarize([
      rec(['hoarder', 'builder', 'trader', 'trader'], null, { rounds: 200, available: ['park'], builds: { park: 1 } }),
      rec(['hoarder', 'builder', 'trader', 'trader'], 2, { leaderAtHalf: 1, available: ['condo'], builds: { condo: 1 } }),
    ]);
    expect(S.games).toBe(2); expect(S.timeouts).toBe(1); expect(S.halfLeaderWins).toBe(0); expect(S.avgRounds).toBe(40);
    expect(S.buildingUsage.park).toBeUndefined(); expect(S.buildingShare.condo).toBe(1);
  });

  it('counts the games the halfway leader won', () => {
    const seats: Style[] = ['hoarder', 'builder', 'trader', 'trader'];
    expect(summarize([rec(seats, 0), rec(seats, 1, { leaderAtHalf: 0 }), rec(seats, 2), rec(seats, 3, { leaderAtHalf: null })])
      .halfLeaderWins).toBe(0.5);
  });

  it('gives NaN for every rate when no game finished', () => {
    const S = summarize([rec(['hoarder', 'builder', 'trader', 'trader'], null)]);
    expect(S.avgRounds).toBeNaN(); expect(S.halfLeaderWins).toBeNaN();
    expect(S.styleShare.hoarder).toBeNaN(); expect(S.buildingShare.condo).toBeNaN();
  });
});

describe('zoneResult', () => {
  const focus = (winner: number | null): GameRecord => {
    const r = rec(['builder', 'hoarder', 'builder', 'trader'], winner);
    r.seats[0] = { style: 'builder', onlyZone: 'mall' };
    return r;
  };

  it('rates the focus seat over finished games', () => {
    expect(zoneResult([focus(0), focus(1), focus(2), focus(null)])).toEqual({ games: 4, timeouts: 1, winRate: 1 / 3 });
  });

  it('gives NaN when no game finished', () => {
    expect(zoneResult([focus(null)]).winRate).toBeNaN();
  });
});

describe('checkBalance', () => {
  it('flags each failing check', () => {
    const S = summarize([rec(['hoarder', 'builder', 'trader', 'trader'], 0)]);
    const checks = checkBalance(S, { res: 0.5, mall: 0.2, ind: 0.2, off: 0.2 });
    expect(checks.find(c => c.name === 'zone focus: res')!.pass).toBe(false);
    expect(checks.find(c => c.name === 'style share: hoarder')!.pass).toBe(false);
  });

  it('gives every check, and every building both of its checks', () => {
    const names = checkBalance(good(), zones(0.2)).map(c => c.name);
    expect(names).toEqual([
      'style share: hoarder', 'style share: builder', 'style share: trader',
      ...ids.map(id => `building usage: ${id}`), ...ids.map(id => `building share: ${id}`),
      'zone focus: res', 'zone focus: mall', 'zone focus: ind', 'zone focus: off',
      'halfway leader wins', 'timeouts',
    ]);
    expect(checkBalance(good(), zones(0.2)).every(c => c.pass)).toBe(true);
  });

  it('leaves out the zone checks when there were no zone games', () => {
    const names = checkBalance(good(), null).map(c => c.name);
    expect(names.filter(name => name.startsWith('zone focus'))).toEqual([]);
    expect(names).toContain('timeouts');
  });

  const share = (v: number) => find(checkBalance(good({ styleShare: { hoarder: v, builder: 0.33, trader: 0.33 } }), null), 'style share: hoarder').pass;
  const usage = (v: number) => find(checkBalance(good({ buildingUsage: { ...each(0.5), park: v } }), null), 'building usage: park').pass;
  const built = (v: number) => find(checkBalance(good({ buildingShare: { ...each(0.05), park: v } }), null), 'building share: park').pass;
  const focus = (v: number) => find(checkBalance(good(), { ...zones(0.2), ind: v }), 'zone focus: ind').pass;
  const half = (v: number) => find(checkBalance(good({ halfLeaderWins: v }), null), 'halfway leader wins').pass;
  const timeouts = (n: number) => find(checkBalance(good({ timeouts: n }), null), 'timeouts').pass;

  it('holds each limit at its boundary', () => {
    expect([share(0.2499), share(0.25), share(0.42), share(0.4201)]).toEqual([false, true, true, false]);
    expect([usage(0.0999), usage(0.10)]).toEqual([false, true]);
    expect([built(0.20), built(0.2001)]).toEqual([true, false]);
    expect([focus(0.40), focus(0.4001)]).toEqual([true, false]);
    expect([half(0.70), half(0.7001)]).toEqual([true, false]);
    expect([timeouts(1), timeouts(2)]).toEqual([true, false]);
  });

  it('fails a check with no data', () => {
    expect([share(NaN), usage(NaN), built(NaN), focus(NaN), half(NaN)]).toEqual([false, false, false, false, false]);
    expect(find(checkBalance(good({ games: 0 }), null), 'timeouts').pass).toBe(false);
  });

  it('treats a building missing from the summary as no usage data and no placements', () => {
    const checks = checkBalance(good({ buildingUsage: {}, buildingShare: {} }), null);
    expect(find(checks, 'building usage: hotel')).toMatchObject({ value: NaN, pass: false });
    expect(find(checks, 'building share: hotel')).toMatchObject({ value: 0, pass: true });
  });
});
