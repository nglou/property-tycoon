import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshSeed } from '../../src/ui/seed';

describe('freshSeed', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the random number within what a setup code can hold', () => {
    // Node 18 has no global crypto, so stand one in.
    vi.stubGlobal('crypto', { getRandomValues: (values: Uint32Array) => values.fill(36 ** 6 + 5) });
    expect(freshSeed()).toBe(5);
  });
});
