import { expect, it, vi } from 'vitest';
import * as game from '../../src/engine/game';
import { refusal } from '../../src/engine/refusals';
import { give, testState } from '../../src/engine/testing';
import type { Action, BuildingId, GameState, Phase, PlayerId, TradeOffer } from '../../src/engine/types';

// Passes everything through, so that one test can make the engine return a reason it doesn't have.
vi.mock('../../src/engine/game', async importOriginal => {
  const actual = await importOriginal<typeof game>();
  return { ...actual, isLegal: vi.fn(actual.isLegal) };
});

type Case = [state: GameState, actor: PlayerId, action: Action];

const inPhase = (phase: Phase, prep: (s: GameState) => void = () => {}): GameState => {
  const s = testState();
  s.phase = phase;
  prep(s);
  return s;
};
const managing = (prep?: (s: GameState) => void) => inPhase({ kind: 'manage' }, prep);
const paying = (cash: number) => inPhase({ kind: 'pay', then: { kind: 'manage' } }, s => {
  s.players[0]!.cash = cash;
  s.payments = [{ from: 0, to: 1, amount: 300, reason: 'rent' }];
});

const build = (spaceId: number, building: BuildingId): Action => ({ type: 'build', spaceId, building });
const building = (id: BuildingId, spaceId: number, prep: (s: GameState) => void): Case =>
  [managing(prep), 0, build(spaceId, id)];
const trading = (o: Partial<TradeOffer>, prep?: (s: GameState) => void): Case =>
  [managing(prep), 0, { type: 'proposeTrade', offer: { from: 0, to: 1, giveCash: 10, giveSpaces: [], getCash: 0, getSpaces: [], ...o } }];

const NO_CASH = "You don't have enough cash.";
const NOT_YOURS = "That space isn't yours.";
const CHOOSE = 'Choose someone to trade with.';

it.each<[reason: string, text: string, make: () => Case]>([
  ['game over', 'The game is over.', () => [inPhase({ kind: 'over', winner: 0, reason: 'target' }), 0, { type: 'roll' }]],
  ['not your turn', "It isn't your turn.", () => [testState(), 1, { type: 'roll' }]],
  ['endTurn is not allowed in the roll phase', "You can't do that right now.", () => [testState(), 0, { type: 'endTurn' }]],
  ['buy is not allowed in the manage phase', "You can't do that right now.", () => [managing(), 0, { type: 'buy' }]],
  ['respondTrade is not allowed in the manage phase', "You can't do that right now.", () => [managing(), 0, { type: 'respondTrade', accept: true, reason: 'Ok.' }]],
  ['not enough cash', NO_CASH, () => [inPhase({ kind: 'buy', spaceId: 9 }, s => { s.players[0]!.cash = 99; }), 0, { type: 'buy' }]],
  ['cash', NO_CASH, () => [paying(299), 0, { type: 'pay' }]],
  ['cash', "Someone in this trade doesn't have that much cash.", () => trading({ getCash: 1501 })],
  ['can still pay', 'You can still raise enough to pay.', () => [paying(300), 0, { type: 'bankrupt' }]],
  ['the minimum bid is $10', 'The lowest bid is $10.', () => [inPhase({ kind: 'auction', spaceId: 9, bidders: [0], bids: {} }), 0, { type: 'bid', amount: 5 }]],
  ['not owner', NOT_YOURS, () => [managing(), 0, { type: 'sell', spaceId: 9 }]],
  ['not owner: that space cannot be mortgaged', NOT_YOURS, () => [managing(), 0, { type: 'mortgage', spaceId: 0 }]],
  ['not owner', 'One of those spaces has changed hands.', () => trading({ giveSpaces: [9] })],
  ['there is no building to sell', "There's no building to sell.", () => [managing(s => give(s, 0, 9)), 0, { type: 'sell', spaceId: 9 }]],
  ['already mortgaged', "It's already mortgaged.", () => [managing(s => { give(s, 0, 9); s.holdings[9]!.mortgaged = true; }), 0, { type: 'mortgage', spaceId: 9 }]],
  ['the lot has a building', 'Sell the building first.', () => [managing(s => give(s, 0, 9, 'townhouses')), 0, { type: 'mortgage', spaceId: 9 }]],
  ['not mortgaged', "It isn't mortgaged.", () => [managing(s => give(s, 0, 9)), 0, { type: 'unmortgage', spaceId: 9 }]],
  ['mortgaged', 'Lift the mortgage first.', () => building('townhouses', 9, s => { give(s, 0, 9); s.holdings[9]!.mortgaged = true; })],
  ['a station cannot be built on', "You can't build on a station.", () => building('townhouses', 2, s => give(s, 0, 2))],
  ['wrong zone for this lot', 'That building belongs in another zone.', () => building('factory', 9, s => give(s, 0, 9))],
  ['that building is not available in this city', "That building isn't available in this game.", () => building('townhouses', 9, s => {
    give(s, 0, 9); s.board.available = s.board.available.filter(id => id !== 'townhouses');
  })],
  ['sell first: a different building is there', 'Sell the current building first.', () => building('condo', 9, s => give(s, 0, 9, 'townhouses'))],
  ['already at max level', "It's already at the top level.", () => building('townhouses', 9, s => give(s, 0, 9, 'townhouses', 3))],
  ['level 3 needs the whole district', 'Level 3 needs the whole district.', () => building('townhouses', 9, s => give(s, 0, 9, 'townhouses', 2))],
  ['one build per turn', "You've already built this turn.", () => building('townhouses', 9, s => { give(s, 0, 9); s.turn.buildsUsed = 1; })],
  ['no such player', CHOOSE, () => trading({ to: 7 })],
  ['same player', CHOOSE, () => trading({ to: 0 })],
  ['you can only offer on your own behalf', CHOOSE, () => trading({ from: 1, to: 2 })],
  ['bankrupt', 'That player is out of the game.', () => trading({}, s => { s.players[1]!.bankrupt = true; })],
  ['space listed twice', 'A space can only be traded once.', () => trading({ giveSpaces: [9, 9] })],
  ['has a building', 'Sell the building before trading the lot.', () => trading({ giveSpaces: [9] }, s => give(s, 0, 9, 'townhouses'))],
  ['empty', 'Add something to the trade first.', () => trading({ giveCash: 0 })],
  ['limit', 'Only one offer is allowed each lap.', () => {
    const s = managing(t => { t.current = 1; t.players[1]!.lastOfferLap[2] = t.players[1]!.lap; });
    return [s, 1, { type: 'proposeTrade', offer: { from: 1, to: 2, giveCash: 10, giveSpaces: [], getCash: 0, getSpaces: [] } }];
  }],
])('puts "%s" as "%s"', (reason, text, make) => {
  const [s, actor, action] = make();
  expect(game.isLegal(s, actor, action)).toBe(reason);
  expect(refusal(s, actor, action)).toBe(text);
});

it('is null for a legal action', () => {
  expect(refusal(testState(), 0, { type: 'roll' })).toBeNull();
});

it('an unlisted reason throws', () => {
  vi.mocked(game.isLegal).mockReturnValueOnce('the bank is closed');
  expect(() => refusal(testState(), 0, { type: 'roll' })).toThrow('the bank is closed');
});
