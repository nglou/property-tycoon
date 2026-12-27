import { describe, expect, it } from 'vitest';
import { testState } from '../../src/engine/testing';
import type { GameState } from '../../src/engine/types';
import { loadGame, SAVE_KEY, saveGame, type SaveFile, type Store } from '../../src/ui/storage';

const goodFile = (): SaveFile => ({ format: 1, state: testState(), playedMs: 1234 });

/** A valid save with one thing changed, as text. */
function damaged(change: (file: { format: number; state: GameState; playedMs: unknown }) => void): string {
  const file = goodFile();
  change(file as Parameters<typeof change>[0]);
  return JSON.stringify(file);
}
const withVersion = (version: number) => damaged(f => { (f.state as { version: number }).version = version; });
const withHoldings = (count: number) => damaged(f => { f.state.holdings.length = count; });
const withPhase = (kind: string) => damaged(f => { (f.state as { phase: unknown }).phase = { kind }; });

function storeWith(text: string | null): Store {
  const items = new Map<string, string>(text === null ? [] : [[SAVE_KEY, text]]);
  return { getItem: key => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value); } };
}

describe('saveGame and loadGame', () => {
  it('reads back what was saved, under the game\'s own key', () => {
    const store = storeWith(null);
    expect(saveGame(store, goodFile())).toBe(true);
    expect(SAVE_KEY).toBe('property-tycoon:save');
    expect(store.getItem(SAVE_KEY)).not.toBeNull();
    expect(loadGame(store)).toEqual({ kind: 'ok', file: goodFile() });
  });
  it('leaves a save it cannot read where it is', () => {
    const store = storeWith('{oops');
    loadGame(store);
    expect(store.getItem(SAVE_KEY)).toBe('{oops');
  });
});

describe('Review Focus 2: bad saves', () => {
  it.each([
    ['nothing saved', null, 'none'],
    ['not JSON', '{oops', 'unreadable'],
    ['another format', '{"format":2}', 'unreadable'],
    ['another state version', withVersion(2), 'unreadable'],
    ['holdings cut short', withHoldings(47), 'unreadable'],
    ['unknown phase', withPhase('nap'), 'unreadable'],
    ['a good file of another format', damaged(f => { f.format = 2; }), 'unreadable'],
    ['not an object', 'null', 'unreadable'],
    ['no state', '{"format":1,"playedMs":0}', 'unreadable'],
    ['spaces cut short', damaged(f => { f.state.board.spaces.length = 47; }), 'unreadable'],
    ['one player', damaged(f => { f.state.players.length = 1; }), 'unreadable'],
    ['five players', damaged(f => { f.state.players.push(f.state.players[0]!); }), 'unreadable'],
    ['no human', damaged(f => { f.state.humanSeat = null; }), 'unreadable'],
    ['time played not a number', damaged(f => { f.playedMs = '5'; }), 'unreadable'],
  ] as const)('%s', (_, text, kind) => expect(loadGame(storeWith(text)).kind).toBe(kind));

  it('a store that throws reads as none, and saving returns false', () => {
    const broken: Store = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('full'); },
    };
    expect(loadGame(broken)).toEqual({ kind: 'none' });
    expect(saveGame(broken, goodFile())).toBe(false);
  });
});
