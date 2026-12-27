import type { GameState, PlayerId } from './types';
import { TUNING } from './tuning';

/** Opens every turn but the game's first; `newSince` finds the turns by it. */
export const turnStarted = (name: string): string => `${name} started a turn.`;

/** Appends an entry and drops the oldest beyond the limit. */
export function addLog(d: GameState, player: PlayerId | null, text: string): void {
  d.log.push({ round: d.round, player, text });
  d.log = d.log.slice(-TUNING.logLimit);
}
