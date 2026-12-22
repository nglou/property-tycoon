/** Seeded mulberry32 RNG. State is plain JSON. */
export interface RngState { s: number }

export function createRng(seed: number): RngState {
  return { s: seed >>> 0 };
}

export function random(r: RngState): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}

/** Integer in [lo, hi], both inclusive. */
export function randInt(r: RngState, lo: number, hi: number): number {
  return lo + Math.floor(random(r) * (hi - lo + 1));
}

export function pick<T>(r: RngState, arr: readonly T[]): T {
  return arr[randInt(r, 0, arr.length - 1)] as T;
}

/** Fisher-Yates on a copy. */
export function shuffle<T>(r: RngState, arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(r, 0, i);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}
