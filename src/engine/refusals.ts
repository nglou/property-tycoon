/** The engine's reasons for refusing an action, in words for the player. */
import type { Action, GameState, PlayerId } from './types';
import { isLegal } from './game';
import { TUNING } from './tuning';

const NO_CASH = "You don't have enough cash.";
const NOT_YOURS = "That space isn't yours.";
const CHOOSE = 'Choose someone to trade with.';

const TEXT: Record<string, string> = {
  'game over': 'The game is over.',
  'not your turn': "It isn't your turn.",
  'not enough cash': NO_CASH,
  'cash': NO_CASH,
  'can still pay': 'You can still raise enough to pay.',
  [`the minimum bid is $${TUNING.auctionMinBid}`]: `The lowest bid is $${TUNING.auctionMinBid}.`,
  'not owner': NOT_YOURS,
  'not owner: that space cannot be mortgaged': NOT_YOURS,
  'there is no building to sell': "There's no building to sell.",
  'already mortgaged': "It's already mortgaged.",
  'the lot has a building': 'Sell the building first.',
  'not mortgaged': "It isn't mortgaged.",
  'mortgaged': 'Lift the mortgage first.',
  'a station cannot be built on': "You can't build on a station.",
  'wrong zone for this lot': 'That building belongs in another zone.',
  'that building is not available in this city': "That building isn't available in this game.",
  'sell first: a different building is there': 'Sell the current building first.',
  'already at max level': "It's already at the top level.",
  'level 3 needs the whole district': 'Level 3 needs the whole district.',
  'one build per turn': "You've already built this turn.",
  'no such player': CHOOSE,
  'same player': CHOOSE,
  'you can only offer on your own behalf': CHOOSE,
  'bankrupt': 'That player is out of the game.',
  'space listed twice': 'A space can only be traded once.',
  'has a building': 'Sell the building before trading the lot.',
  'empty': 'Add something to the trade first.',
  'limit': 'Only one offer is allowed each lap.',
};

/** Reasons that mean something else when the action is an offer. */
const TRADE_TEXT: Record<string, string> = {
  'cash': "Someone in this trade doesn't have that much cash.",
  'not owner': 'One of those spaces has changed hands.',
};

/** `isLegal`, in words for the player: null when legal. An unknown reason throws, so none reaches the player unnoticed. */
export function refusal(s: GameState, actor: PlayerId, a: Action): string | null {
  const reason = isLegal(s, actor, a);
  if (reason === null) return null;
  if (/ is not allowed in the \w+ phase$/.test(reason)) return "You can't do that right now.";
  const text = (a.type === 'proposeTrade' ? TRADE_TEXT[reason] : undefined) ?? TEXT[reason];
  if (text === undefined) throw new Error(`no words for the refusal: ${reason}`);
  return text;
}
