import type { GameState, PlayerId } from '../engine/types';

/** A copy of the state holding only what the player may know: no dice state and no other sealed bid. */
export function viewFor(s: GameState, p: PlayerId): GameState {
  const v = structuredClone(s);
  v.rng = { s: 0 };
  v.setup.seed = 0; // the seed would replay every roll
  delete v.forcedDice;
  if (v.phase.kind === 'auction') {
    const own = v.phase.bids[p];
    v.phase.bids = own === undefined ? {} : { [p]: own };
  }
  return v;
}
