/** A game in progress: the only holder of the real state. It applies the human's actions, plays the rivals and saves. */
import { decide } from '../ai/decide';
import { weightsFor } from '../ai/styles';
import { viewFor } from '../ai/view';
import { actorOf, applyAction } from '../engine/game';
import { refusal } from '../engine/refusals';
import { encodeSetup } from '../engine/setup';
import type { Action, GameState, PlayerId } from '../engine/types';
import type { SaveFile } from './storage';

export interface Clock { now(): number; after(ms: number, run: () => void): () => void }   // `after` returns a cancel
export interface SessionDeps {
  clock: Clock;
  save(file: SaveFile): boolean;
  saving?: boolean;               // false when the browser has already refused to save this game
}
export interface Snapshot {
  view: GameState;                // viewFor(state, humanSeat)
  yourMove: boolean;              // the human is the actor and nothing is still being shown
  playedMs: number; saving: boolean; error: string | null;
  reply: { from: PlayerId; accepted: boolean; text: string } | null;   // the last rival answer to the human's offer; cleared by the human's next action
}
export interface Session {
  snapshot(): Snapshot;           // the same object until something changes
  subscribe(run: () => void): () => void;
  act(a: Action): string | null;  // null when done, otherwise the refusal
  stop(): void;                   // cancels anything scheduled
}

const RIVAL_DELAY_MS = 400;
/** A longer gap between two actions means the player stepped away. */
const MAX_PLAY_GAP_MS = 2 * 60_000;

export function createSession(file: SaveFile, deps: SessionDeps): Session {
  let { state, playedMs } = file;
  const human = state.humanSeat!;
  let saving = deps.saving ?? true;
  let error: string | null = null;
  let reply: Snapshot['reply'] = null;
  let lastActionAt: number | null = null; // null until an action, so time with the page closed doesn't count
  let cached: Snapshot | null = null;
  let cancel: (() => void) | null = null;
  const listeners = new Set<() => void>();

  function changed(): void {
    cached = null;
    for (const run of listeners) run();
  }

  /** Takes on the state an action led to. */
  function commit(next: GameState): void {
    const now = deps.clock.now();
    if (lastActionAt !== null) playedMs += Math.min(now - lastActionAt, MAX_PLAY_GAP_MS);
    lastActionAt = now;
    state = next;
    saving = deps.save({ format: 1, state, playedMs });
    scheduleRival();
    changed();
  }

  function scheduleRival(): void {
    const actor = actorOf(state);
    if (actor !== null && actor !== human) cancel = deps.clock.after(RIVAL_DELAY_MS, playRival);
  }

  function playRival(): void {
    const actor = actorOf(state)!;
    let action: Action;
    let next: GameState;
    try {
      action = decide(viewFor(state, actor), actor, weightsFor(state, actor));
      next = applyAction(state, actor, action);
    } catch {
      error = `A rival got stuck, so this game can't go on. Setup code: ${encodeSetup(state.setup)}.`;
      changed();
      return;
    }
    if (action.type === 'respondTrade' && state.phase.kind === 'trade' && state.phase.offer.from === human) {
      reply = { from: actor, accepted: action.accept, text: action.reason };
    }
    commit(next);
  }

  scheduleRival();

  return {
    snapshot: () => (cached ??= {
      view: viewFor(state, human),
      yourMove: actorOf(state) === human,
      playedMs, saving, error, reply,
    }),
    subscribe(run) {
      listeners.add(run);
      return () => { listeners.delete(run); };
    },
    act(a) {
      const refused = refusal(state, human, a);
      if (refused !== null) return refused;
      reply = null;
      commit(applyAction(state, human, a));
      return null;
    },
    stop: () => cancel?.(),
  };
}
