/** The saved game in the browser's storage. It holds the real state, dice included, so reloading can't change a roll. */
import type { GameState, Phase } from '../engine/types';

export interface SaveFile { format: 1; state: GameState; playedMs: number }
export type Loaded = { kind: 'none' } | { kind: 'ok'; file: SaveFile } | { kind: 'unreadable' };
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const SAVE_KEY = 'property-tycoon:save';

// A record, so that the type check asks for any phase added later.
const PHASE_KINDS: Record<Phase['kind'], true> = {
  roll: true, chooseSide: true, buy: true, auction: true, pay: true, trade: true, manage: true, over: true,
};

/** Enough of a check to turn away damaged saves and those of other versions. */
function isSaveFile(file: SaveFile): boolean {
  const { format, state, playedMs } = file;
  return format === 1
    && state.version === 1
    && state.board.spaces.length === 48
    && state.holdings.length === 48
    && state.players.length >= 2 && state.players.length <= 4
    && state.humanSeat === 0
    && typeof playedMs === 'number'
    && Object.hasOwn(PHASE_KINDS, state.phase.kind);
}

/** Never throws, and never deletes a save it can't read. */
export function loadGame(store: Store): Loaded {
  let text: string | null;
  try {
    text = store.getItem(SAVE_KEY);
  } catch {
    return { kind: 'none' };
  }
  if (text === null) return { kind: 'none' };
  try {
    const file = JSON.parse(text) as SaveFile;
    return isSaveFile(file) ? { kind: 'ok', file } : { kind: 'unreadable' };
  } catch {
    return { kind: 'unreadable' }; // not JSON, or a part is missing
  }
}

/** False when the browser refuses to store it. */
export function saveGame(store: Store, file: SaveFile): boolean {
  try {
    store.setItem(SAVE_KEY, JSON.stringify(file));
    return true;
  } catch {
    return false;
  }
}
