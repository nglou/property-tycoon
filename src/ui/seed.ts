// The game's only outside randomness: everything after this follows from the seed.
export function freshSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! % 36 ** 6;
}
