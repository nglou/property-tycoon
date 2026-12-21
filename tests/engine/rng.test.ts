import { describe, it, expect } from 'vitest';
import { createRng, random, randInt, shuffle } from '../../src/engine/rng';

describe('rng', () => {
  it('same seed gives the same sequence', () => {
    const a = createRng(42), b = createRng(42);
    const xs = Array.from({ length: 5 }, () => random(a));
    expect(Array.from({ length: 5 }, () => random(b))).toEqual(xs);
  });
  it('different seeds differ', () => {
    expect(random(createRng(1))).not.toEqual(random(createRng(2)));
  });
  it('randInt stays in range and hits every value', () => {
    const r = createRng(7); const seen = new Set<number>();
    for (let i = 0; i < 10000; i++) { const v = randInt(r, 1, 6); expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(6); seen.add(v); }
    expect(seen.size).toBe(6);
  });
  it('shuffle returns a permutation and leaves its input alone', () => {
    const input = [1, 2, 3, 4, 5]; const out = shuffle(createRng(3), input);
    expect([...out].sort()).toEqual(input); expect(input).toEqual([1, 2, 3, 4, 5]);
  });
  it('state survives JSON', () => {
    const r = createRng(9); random(r);
    const copy = JSON.parse(JSON.stringify(r));
    expect(random(copy)).toEqual(random(r));
  });
});
