import { describe, expect, it } from 'vitest';
import { actorOf, applyAction, isLegal } from '../../src/engine/game';
import { applyTrade, validateOffer } from '../../src/engine/trade';
import { forceDice, give, place, testState } from '../../src/engine/testing';
import type { GameState, TradeOffer } from '../../src/engine/types';

const offer = (o: Partial<TradeOffer>): TradeOffer => ({ from: 0, to: 1, giveCash: 0, giveSpaces: [], getCash: 0, getSpaces: [], ...o });

const managing = (): GameState => {
  const s = testState();
  s.phase = { kind: 'manage' };
  return s;
};

const propose = (s: GameState, o: TradeOffer): GameState => applyAction(s, o.from, { type: 'proposeTrade', offer: o });
const respond = (s: GameState, accept: boolean, reason = 'Ok.'): GameState =>
  applyAction(s, actorOf(s)!, { type: 'respondTrade', accept, reason });

/** Player 0 lands on player 1's built lot with no cash and one lot to sell. */
const inDebt = (): GameState => {
  const s = testState();
  s.players[0]!.cash = 0;
  give(s, 0, 1);
  give(s, 1, 13, 'townhouses', 1);
  place(s, 0, 10);
  forceDice(s, [1, 2]);
  return applyAction(s, 0, { type: 'roll' });
};

it('swaps spaces and cash, keeping mortgages', () => {
  const s = testState(); s.phase = { kind: 'manage' }; give(s, 0, 9); give(s, 1, 2); s.holdings[2]!.mortgaged = true;
  let t = applyAction(s, 0, { type: 'proposeTrade', offer: offer({ giveSpaces: [9], getSpaces: [2], giveCash: 50 }) });
  expect(actorOf(t)).toBe(1);
  t = applyAction(t, 1, { type: 'respondTrade', accept: true, reason: 'Deal.' });
  expect(t.holdings[9]!.owner).toBe(1); expect(t.holdings[2]).toMatchObject({ owner: 0, mortgaged: true });
  expect(t.players[0]!.cash).toBe(1450); expect(t.phase).toEqual({ kind: 'manage' });
  expect(t.log.at(-1)!.text).toContain('Deal.');
});

it.each([
  ['has a building', (s: GameState) => give(s, 0, 9, 'townhouses', 1), offer({ giveSpaces: [9] })],
  ['not owner', () => {}, offer({ giveSpaces: [9] })],
  ['cash', () => {}, offer({ getCash: 1501 })],
  ['empty', () => {}, offer({})],
])('rejects offers: %s', (reason, prep, o) => {
  const s = testState(); s.phase = { kind: 'manage' }; prep(s);
  expect(() => applyAction(s, 0, { type: 'proposeTrade', offer: o })).toThrow(reason);
});

it('a rival makes at most one offer per player per lap; the human has no limit', () => {
  const s = testState(); s.current = 1; s.phase = { kind: 'manage' };
  let t = applyAction(s, 1, { type: 'proposeTrade', offer: offer({ from: 1, to: 2, giveCash: 10 }) });
  t = applyAction(t, 2, { type: 'respondTrade', accept: false, reason: 'No.' });
  expect(() => applyAction(t, 1, { type: 'proposeTrade', offer: offer({ from: 1, to: 2, giveCash: 20 }) })).toThrow('limit');
  expect(() => applyAction(t, 1, { type: 'proposeTrade', offer: offer({ from: 1, to: 3, giveCash: 20 }) })).not.toThrow();
  const h = testState(); h.phase = { kind: 'manage' };
  let u = applyAction(h, 0, { type: 'proposeTrade', offer: offer({ giveCash: 10 }) });
  u = applyAction(u, 1, { type: 'respondTrade', accept: false, reason: 'No.' });
  expect(() => applyAction(u, 0, { type: 'proposeTrade', offer: offer({ giveCash: 20 }) })).not.toThrow();
});

it('Review Focus 3: selling a lot mid-debt settles the debt and resumes the turn', () => {
  const s = testState(); s.players[0]!.cash = 0; give(s, 0, 1); give(s, 1, 13, 'townhouses', 1); place(s, 0, 10); forceDice(s, [1, 2]);
  let t = applyAction(s, 0, { type: 'roll' }); expect(t.phase.kind).toBe('pay');
  t = applyAction(t, 0, { type: 'proposeTrade', offer: offer({ to: 2, giveSpaces: [1], getCash: 120 }) });
  t = applyAction(t, 2, { type: 'respondTrade', accept: true, reason: 'Deal.' });
  expect(t.players[0]!.cash).toBe(80); expect(t.players[1]!.cash).toBe(1540); expect(t.phase).toEqual({ kind: 'manage' });
});

describe('validateOffer', () => {
  it.each([
    ['no such player', () => {}, offer({ to: 4, giveCash: 10 })],
    ['no such player', () => {}, offer({ from: -1, giveCash: 10 })],
    ['same player', () => {}, offer({ to: 0, giveCash: 10 })],
    ['bankrupt', (s: GameState) => { s.players[0]!.bankrupt = true; }, offer({ giveCash: 10 })],
    ['bankrupt', (s: GameState) => { s.players[1]!.bankrupt = true; }, offer({ giveCash: 10 })],
    ['space listed twice', (s: GameState) => give(s, 0, 9), offer({ giveSpaces: [9, 9] })],
    ['space listed twice', (s: GameState) => give(s, 0, 9), offer({ giveSpaces: [9], getSpaces: [9] })],
    ['not owner', () => {}, offer({ giveSpaces: [99] })],
    ['not owner', () => {}, offer({ getSpaces: [-1] })],
    ['not owner', (s: GameState) => give(s, 0, 9), offer({ getSpaces: [9] })],
    ['has a building', (s: GameState) => give(s, 1, 9, 'townhouses'), offer({ getSpaces: [9] })],
    ['cash', () => {}, offer({ giveCash: -1 })],
    ['cash', () => {}, offer({ getCash: -1 })],
    ['cash', () => {}, offer({ giveCash: 1.5 })],
    ['cash', () => {}, offer({ getCash: Number.NaN })],
    ['cash', () => {}, offer({ giveCash: 1501 })],
  ])('gives "%s"', (reason, prep, o) => {
    const s = managing();
    prep(s);
    expect(validateOffer(s, o)).toBe(reason);
  });

  it('allows a giver to hand over all their cash', () => {
    expect(validateOffer(managing(), offer({ giveCash: 1500, getCash: 1500 }))).toBeNull();
  });

  it('lets a rival offer again on their next lap', () => {
    const s = managing();
    s.current = 1;
    const o = offer({ from: 1, to: 2, giveCash: 10 });
    const t = respond(propose(s, o), false);
    expect(validateOffer(t, o)).toBe('limit');
    t.players[1]!.lap += 1;
    expect(validateOffer(t, o)).toBeNull();
  });
});

describe('applyTrade', () => {
  it('only swaps spaces and cash', () => {
    const s = managing();
    give(s, 0, 9);
    const expected = structuredClone(s);
    applyTrade(s, offer({ giveSpaces: [9], getCash: 30 }));
    expected.holdings[9]!.owner = 1;
    expected.players[0]!.cash = 1530;
    expected.players[1]!.cash = 1470;
    expect(s).toEqual(expected);
  });
});

describe('proposing and responding', () => {
  it("completes a rival's offer on accept despite the limit it has just set", () => {
    const s = managing();
    s.current = 1;
    const t = respond(propose(s, offer({ from: 1, to: 2, giveCash: 10 })), true, 'Sure.');
    expect(t.players[1]!.cash).toBe(1490);
    expect(t.players[2]!.cash).toBe(1510);
    expect(t.players[1]!.lastOfferLap).toEqual({ 2: 0 });
    expect(t.log.at(-1)!.text).toBe('The Builder accepted: Sure.');
  });

  it('logs who offered what to whom', () => {
    const s = managing();
    give(s, 0, 9);
    give(s, 1, 2);
    const t = propose(s, offer({ giveSpaces: [9], giveCash: 50, getSpaces: [2] }));
    expect(t.log.at(-1)).toMatchObject({
      player: 0,
      text: `You offered The Hoarder ${s.board.spaces[9]!.name} and $50 for ${s.board.spaces[2]!.name}.`,
    });
    expect(propose(managing(), offer({ giveCash: 5 })).log.at(-1)!.text).toBe('You offered The Hoarder $5 for nothing.');
  });

  it('changes nothing but the log on rejection', () => {
    const s = managing();
    give(s, 0, 9);
    const t = respond(propose(s, offer({ giveSpaces: [9], getCash: 100 })), false, 'No.');
    expect({ ...t, log: [] }).toEqual(s);
    expect(t.log.at(-1)!.text).toBe('The Hoarder rejected: No.');
  });

  it('resumes the roll phase', () => {
    const t = respond(propose(testState(), offer({ giveCash: 10 })), true);
    expect(t.phase).toEqual({ kind: 'roll' });
  });

  it.each([
    ['a rejection', offer({ to: 2, giveSpaces: [1], getCash: 120 }), false],
    ['too little cash', offer({ to: 2, giveSpaces: [1], getCash: 1 }), true],
  ])('stays in pay after %s', (_, o, accept) => {
    const s = inDebt();
    const t = respond(propose(s, o), accept);
    expect(t.phase).toEqual(s.phase);
    expect(t.payments).toEqual(s.payments);
  });

  it('settles an affordable debt after a rejection, logging the payment after the reason', () => {
    const t = propose(inDebt(), offer({ to: 2, giveSpaces: [1], getCash: 120 }));
    t.players[0]!.cash = 500;
    const u = respond(t, false, 'No.');
    expect(u.phase).toEqual({ kind: 'manage' });
    expect(u.payments).toEqual([]);
    expect(u.log.at(-2)!.text).toBe('The Builder rejected: No.');
    expect(u.log.at(-1)!.text).toContain('paid $');
  });

  it('does not trade an offer that has gone stale, and says so before the reason', () => {
    const s = managing();
    give(s, 0, 9);
    const t = propose(s, offer({ giveSpaces: [9], getCash: 100 }));
    t.players[1]!.cash = 50;
    const u = respond(t, true, 'Deal.');
    expect(u.holdings[9]!.owner).toBe(0);
    expect(u.players[0]!.cash).toBe(1500);
    expect(u.players[1]!.cash).toBe(50);
    expect(u.phase).toEqual({ kind: 'manage' });
    expect(u.log.at(-2)!.text).toContain('no longer valid');
    expect(u.log.at(-1)!.text).toBe('The Hoarder accepted: Deal.');
  });

  it('rejects the wrong actor, the wrong phase and an offer from someone else', () => {
    const s = managing();
    const o = offer({ giveCash: 10 });
    expect(isLegal(s, 1, { type: 'proposeTrade', offer: o })).toBe('not your turn');
    expect(isLegal(s, 0, { type: 'proposeTrade', offer: offer({ from: 1, to: 2, giveCash: 10 }) })).toBe('you can only offer on your own behalf');
    expect(isLegal(s, 0, { type: 'respondTrade', accept: true, reason: '' })).toBe('respondTrade is not allowed in the manage phase');
    const t = propose(s, o);
    expect(isLegal(t, 0, { type: 'respondTrade', accept: true, reason: '' })).toBe('not your turn');
    expect(isLegal(t, 1, { type: 'proposeTrade', offer: offer({}) })).toBe('proposeTrade is not allowed in the trade phase');
    s.phase = { kind: 'buy', spaceId: 9 };
    expect(isLegal(s, 0, { type: 'proposeTrade', offer: offer({}) })).toBe('proposeTrade is not allowed in the buy phase');
  });

  it('neither mutates nor shares its inputs, and keeps the state plain JSON', () => {
    const s = managing();
    give(s, 0, 9);
    const o = offer({ giveSpaces: [9] });
    const before = structuredClone(s);
    const t = propose(s, o);
    expect(s).toEqual(before);
    expect(o).toEqual(offer({ giveSpaces: [9] }));
    o.giveSpaces.push(10);
    expect(t.phase).toMatchObject({ offer: { giveSpaces: [9] } });
    expect(JSON.parse(JSON.stringify(t))).toEqual(t);
    const proposed = structuredClone(t);
    const u = respond(t, true);
    expect(t).toEqual(proposed);
    expect(JSON.parse(JSON.stringify(u))).toEqual(u);
  });
});

it('lists three or more things in an offer with commas and a final "and"', () => {
  const s = managing(); give(s, 0, 1); give(s, 0, 2); give(s, 1, 9);
  const t = propose(s, offer({ giveSpaces: [1, 2], giveCash: 50, getSpaces: [9] }));
  expect(t.log.at(-1)!.text).toBe('You offered The Hoarder Old Town 1, North Station and $50 for Willow Close 2.');
});
