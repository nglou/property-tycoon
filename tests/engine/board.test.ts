import { describe, it, expect } from 'vitest';
import { neighbours, walk, splitEntered, generateBoard } from '../../src/engine/board';
import { createRng } from '../../src/engine/rng';

describe('topology', () => {
  it.each([
    [9, [8, 10, 17]], [8, [7, 9, 16]], [7, [6, 8, 16]], [16, [7, 8, 17]], [15, [14, 23, 24]],
    [24, [15, 23, 25]], [31, [30, 32, 40]], [39, [0, 38, 47]], [0, [1, 39, 47]],
  ])('neighbours(%i)', (id, expected) => expect(neighbours(id)).toEqual(expected));
  it('neighbours are symmetric', () => {
    for (let a = 0; a < 48; a++) for (const b of neighbours(a)) expect(neighbours(b)).toContain(a);
  });
  it('a lap is 32 steps on either side', () => {
    expect(walk(0, 32, 'A')).toHaveLength(32); expect(walk(0, 32, 'A').at(-1)).toBe(0);
    expect(walk(0, 32, 'B')).toEqual([1,2,3,4,5,6,7,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,40,41,42,43,44,45,46,47,0]);
  });
  it('detects entering a split only when the roll reaches it', () => {
    expect(splitEntered(5, 2)).toBeNull(); expect(splitEntered(5, 3)).toBe(1);
    expect(splitEntered(9, 4)).toBeNull(); expect(splitEntered(29, 3)).toBe(2);
    expect(splitEntered(15, 9)).toBe(2);
  });
  it('walks through a whole split and out the other end', () => {
    expect(walk(5, 12, 'B')).toEqual([6, 7, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
  });
  it('continues on its own side and rejoins', () => {
    expect(walk(12, 5, null)).toEqual([13, 14, 15, 24, 25]);
    expect(walk(20, 5, null)).toEqual([21, 22, 23, 24, 25]);
    expect(walk(44, 5, null)).toEqual([45, 46, 47, 0, 1]);
  });
  it('requires a side when entering a split', () => expect(() => walk(5, 3, null)).toThrow('side required'));
});

describe('generateBoard', () => {
  const b = generateBoard(createRng(42));
  it('has the right counts', () => {
    expect(b.spaces).toHaveLength(48); b.spaces.forEach((s, i) => expect(s.id).toBe(i));
    const count = (k: string) => b.spaces.filter(s => s.kind === k).length;
    expect([count('go'), count('lot'), count('station'), count('event')]).toEqual([1, 41, 4, 2]);
    expect(b.spaces[0]!.kind).toBe('go');
    expect(b.spaces.slice(1, 8).filter(s => s.kind === 'station')).toHaveLength(2);
    expect(b.spaces.slice(24, 32).filter(s => s.kind === 'event')).toHaveLength(1);
  });
  it('pairs a cheap and an expensive zone on each split, using all four zones', () => {
    for (const k of [1, 2] as const) {
      const zs = Object.values(b.splitZones[k]);
      expect(zs.filter(z => z === 'res' || z === 'ind')).toHaveLength(1);
    }
    expect(new Set([...Object.values(b.splitZones[1]), ...Object.values(b.splitZones[2])]).size).toBe(4);
    for (let p = 0; p < 8; p++) {
      expect(b.spaces[8 + p]!.zone).toBe(b.splitZones[1].A); expect(b.spaces[40 + p]!.zone).toBe(b.splitZones[2].B);
    }
    expect(b.spaces.slice(1, 8).filter(s => s.kind === 'lot').every(s => s.zone === 'mixed')).toBe(true);
  });
  it('makes 16 districts with the agreed sizes, consecutive in lap order', () => {
    expect(b.districts).toHaveLength(16);
    const sizesIn = (lo: number, hi: number) => b.districts.filter(d => d.lotIds[0]! >= lo && d.lotIds[0]! <= hi).map(d => d.lotIds.length).sort();
    expect(sizesIn(1, 7)).toEqual([2, 2]); expect(sizesIn(24, 31)).toEqual([2, 3]);
    for (const [lo, hi] of [[8, 15], [16, 23], [32, 39], [40, 47]]) expect(sizesIn(lo!, hi!)).toEqual([2, 3, 3]);
    const lotOrder = b.spaces.filter(s => s.kind === 'lot').map(s => s.id);
    for (const d of b.districts) {
      const i = lotOrder.indexOf(d.lotIds[0]!); expect(lotOrder.slice(i, i + d.lotIds.length)).toEqual(d.lotIds);
    }
  });
  it('prices lots from their tiers', () => {
    for (const s of b.spaces.filter(s => s.kind === 'lot')) expect(s.baseRent).toBe(Math.round(s.price * 0.1));
    for (const id of [8, 16, 32, 40]) { const s = b.spaces[id]!; expect(s.price).toBeGreaterThanOrEqual(60); expect(s.price).toBeLessThanOrEqual(360); }
    expect(b.spaces.filter(s => s.kind === 'station').every(s => s.price === 200)).toBe(true);
  });
  it('offers three buildings per zone', () => {
    expect(b.available).toHaveLength(12);
  });
  it('is deterministic and varies by seed', () => {
    expect(generateBoard(createRng(42))).toEqual(b);
    const pairings = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(generateBoard(createRng(i)).splitZones)));
    expect(pairings.size).toBeGreaterThan(4);
  });
});
