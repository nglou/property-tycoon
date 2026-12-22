export type GameLength = 'short' | 'medium' | 'long';
export interface GameSetup { seed: number; rivals: 1 | 2 | 3; length: GameLength }

const LETTER: Record<GameLength, string> = { short: 'S', medium: 'M', long: 'L' };
const FROM_LETTER: Record<string, GameLength> = { S: 'short', M: 'medium', L: 'long' };
const SEED_LIMIT = 36 ** 6;

export function encodeSetup(s: GameSetup): string {
  if (!Number.isInteger(s.seed) || s.seed < 0 || s.seed >= SEED_LIMIT) throw new RangeError(`seed out of range: ${s.seed}`);
  return `${LETTER[s.length]}${s.rivals}-${s.seed.toString(36).toUpperCase().padStart(6, '0')}`;
}

export function decodeSetup(code: string): GameSetup | null {
  const m = /^([SML])([123])-([0-9A-Z]{6})$/.exec(code.trim().toUpperCase());
  if (!m) return null;
  const seed = parseInt(m[3] as string, 36);
  if (seed >= SEED_LIMIT) return null;
  return { seed, rivals: Number(m[2]) as 1 | 2 | 3, length: FROM_LETTER[m[1] as string] as GameLength };
}
