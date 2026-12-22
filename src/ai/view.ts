import type { GameState, PlayerId } from '../engine/types';

/** A copy of the state holding only what the player may know: no dice state and no other sealed bid. */
export function viewFor(s: GameState, p: PlayerId): GameState {
  const v = structuredClone(s);
  v.rng = { s: 0 };
  v.setup.seed = 0; // the seed would replay every roll
  delete v.forcedDice;
  if (v.phase.kind === 'auction') {
    const { bidders, bids } = v.phase;
    const own = bids[p];
    // Those who have bid drop out, so the view names the same actor; turn order is public.
    v.phase.bidders = bidders.filter(id => id === p || bids[id] === undefined);
    v.phase.bids = own === undefined ? {} : { [p]: own };
  }
  return v;
}
