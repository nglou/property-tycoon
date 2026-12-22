import { describe, expect, it } from 'vitest';
import type { Weights } from '../../src/ai/styles';
import { NEUTRAL_WEIGHTS, STYLE_WEIGHTS, weightsFor } from '../../src/ai/styles';
import { expectedIncomePerRound, landingChance, rentsAfterMoving, rentsOf, score, tryAction } from '../../src/ai/value';
import { viewFor } from '../../src/ai/view';
import { actorOf, applyAction, isLegal } from '../../src/engine/game';
import { forceDice, give, setEvent, testState } from '../../src/engine/testing';
import { netWorth } from '../../src/engine/worth';

/** Every bonus and penalty off, so that a test can turn on just the term it checks. */
const BARE: Weights = { ...NEUTRAL_WEIGHTS, horizon: 0, setBonus: 0, nearSetBonus: 0, splitBonus: 0, reserveMult: 0, riskPenalty: 0 };
const extra = (s: ReturnType<typeof testState>, w: Partial<Weights>): number => score(s, 1, { ...BARE, ...w }) - netWorth(s, 1);

describe('viewFor', () => {
  it('hides dice and other sealed bids', () => {
    const s = testState(); forceDice(s, [6, 6]); s.phase = { kind: 'auction', spaceId: 9, bidders: [0, 1, 2, 3], bids: { 0: 120, 1: 90 } };
    const v = viewFor(s, 1);
    expect(v.rng).toEqual({ s: 0 }); expect(v.forcedDice).toBeUndefined();
    expect(v.phase).toMatchObject({ bids: { 1: 90 } }); expect((v.phase as any).bids[0]).toBeUndefined();
    expect(s.rng).not.toEqual({ s: 0 });
  });

  it('hides the seed and leaves the original alone', () => {
    const s = testState(); forceDice(s, [6, 6]); s.phase = { kind: 'auction', spaceId: 9, bidders: [0, 1, 2, 3], bids: { 0: 120 } };
    const before = structuredClone(s);
    const v = viewFor(s, 1);
    expect(v.setup.seed).toBe(0);
    expect('forcedDice' in v).toBe(false);
    expect((v.phase as any).bids).toEqual({});
    expect(s).toEqual(before);
  });
});

describe('viewFor in an auction', () => {
  const auction = () => {
    const s = testState(); s.current = 2; s.phase = { kind: 'auction', spaceId: 9, bidders: [2, 3, 0, 1], bids: {} };
    return s;
  };

  it('lets each bidder in turn bid on their own view', () => {
    let s = auction();
    for (const [p, amount] of [[2, 0], [3, 120], [0, 0], [1, 90]] as const) {
      const v = viewFor(s, p);
      expect(actorOf(v)).toBe(p);
      expect(isLegal(v, p, { type: 'bid', amount: 50 })).toBeNull();
      s = applyAction(s, p, { type: 'bid', amount });
    }
  });

  it('shows a viewer who has bid only their own amount, with the same player to act', () => {
    const s = auction(); s.phase = { kind: 'auction', spaceId: 9, bidders: [2, 3, 0, 1], bids: { 2: 70, 3: 120 } };
    const v = viewFor(s, 2);
    expect(v.phase).toMatchObject({ bidders: [2, 0, 1] });
    expect((v.phase as any).bids).toEqual({ 2: 70 });
    expect(actorOf(v)).toBe(actorOf(s));
  });

  it('shows no other amount to a viewer who has yet to bid', () => {
    const s = auction(); s.phase = { kind: 'auction', spaceId: 9, bidders: [2, 3, 0, 1], bids: { 2: 70, 3: 0 } };
    const v = viewFor(s, 0);
    expect(v.phase).toEqual({ kind: 'auction', spaceId: 9, bidders: [0, 1], bids: {} });
  });
});

describe('weights', () => {
  it('holds the agreed numbers', () => {
    const row = (horizon: number, setBonus: number, nearSetBonus: number, splitBonus: number, reserveMult: number,
      riskPenalty: number, buyMargin: number, bidShade: number, envy: number, proposeEvery: 'lap' | 'setOnly', tradeMargin: number): Weights =>
      ({ horizon, setBonus, nearSetBonus, splitBonus, reserveMult, riskPenalty, buyMargin, bidShade, envy, proposeEvery, tradeMargin });
    expect(STYLE_WEIGHTS).toEqual({
      hoarder: row(16, 400, 100, 120, 0.5, 0.5, -10, 1.0, 0.5, 'setOnly', 50),
      builder: row(20, 300, 60, 60, 1.0, 1.0, 40, 0.9, 0.5, 'setOnly', 50),
      trader: row(12, 300, 80, 60, 1.5, 1.2, 0, 0.8, 0.7, 'lap', 30),
    });
    expect(NEUTRAL_WEIGHTS).toEqual(row(15, 300, 80, 80, 1.0, 1.0, 0, 0.9, 0.5, 'setOnly', 40));
  });

  it('gives a rival its style and the human neutral weights', () => {
    const s = testState();
    expect(weightsFor(s, 0)).toEqual(NEUTRAL_WEIGHTS);
    expect(weightsFor(s, 2)).toEqual(STYLE_WEIGHTS.builder);
  });
});

describe('landingChance', () => {
  it('is 1/28 on the roads and 1/56 on a split side', () => {
    for (const id of [0, 7, 24, 31]) expect(landingChance(id)).toBe(1 / 28);
    for (const id of [8, 15, 16, 23, 32, 39, 40, 47]) expect(landingChance(id)).toBe(1 / 56);
  });
});

describe('expectedIncomePerRound', () => {
  it('adds rent from each active opponent to turn income, ignoring the event', () => {
    const s = testState(); give(s, 1, 9); give(s, 1, 27); give(s, 1, 33, 'workshop', 1); setEvent(s, 'factoryStrike');
    expect(expectedIncomePerRound(s, 1)).toBeCloseTo(3 * (10 / 56 + 10 / 28 + 10 / 56) + 5, 10);
    s.players[3]!.bankrupt = true;
    expect(expectedIncomePerRound(s, 1)).toBeCloseTo(2 * (10 / 56 + 10 / 28 + 10 / 56) + 5, 10);
    expect(s.event?.id).toBe('factoryStrike');
  });
});

describe('score', () => {
  it('adds up net worth and future income', () => {
    const s = testState(); give(s, 1, 9);
    // net worth 1500 + 100; 15 rounds of $10 rent from 3 opponents at 1/56
    expect(score(s, 1, NEUTRAL_WEIGHTS)).toBeCloseTo(1600 + 15 * (30 / 56), 10);
  });

  it('shortens the horizon as the leader nears the target, within 0.25 and 1', () => {
    const s = testState(); give(s, 1, 9);
    const rounds = () => extra(s, { horizon: 16 }) / (30 / 56);
    expect(rounds()).toBeCloseTo(16, 8);
    s.target = 2000; expect(rounds()).toBeCloseTo(16 * 0.4, 8);
    s.target = 1000; expect(rounds()).toBeCloseTo(16 * 0.25, 8);
    s.target = 2000; s.players[2]!.cash = 1900; expect(rounds()).toBeCloseTo(16 * 0.25, 8);
    s.players[2]!.bankrupt = true; expect(rounds()).toBeCloseTo(16 * 0.4 * (2 / 3), 8); // back to 0.4, with rent from 2 opponents
  });

  it('counts a near district only when the missing lot is unowned', () => {
    const s = testState(); give(s, 1, 8); give(s, 1, 9);
    expect(extra(s, { nearSetBonus: 100 })).toBe(100);
    give(s, 2, 10);
    expect(extra(s, { nearSetBonus: 100 })).toBe(0);
    give(s, 1, 10);
    expect(extra(s, { nearSetBonus: 100, setBonus: 300 })).toBe(300);
  });

  it('counts each split position held on both sides', () => {
    const s = testState(); give(s, 1, 9); give(s, 1, 17); give(s, 1, 32); give(s, 1, 40); give(s, 1, 10); give(s, 1, 19);
    expect(extra(s, { splitBonus: 60 })).toBe(120);
  });

  it('sets the reserve from opponents rent under the current event', () => {
    const s = testState(); give(s, 2, 9); give(s, 1, 40, 'smallOffice', 3); s.players[1]!.cash = 0;
    expect(extra(s, { reserveMult: 2, riskPenalty: 3 })).toBe(-60);
    setEvent(s, 'housingBoom');
    expect(extra(s, { reserveMult: 2, riskPenalty: 3 })).toBe(-120);
  });

  it('does not change the view', () => {
    const s = testState(); give(s, 1, 9); give(s, 2, 13, 'condo', 3); setEvent(s, 'housingBoom');
    const before = structuredClone(s);
    score(s, 1, STYLE_WEIGHTS.trader);
    expect(s).toEqual(before);
  });

  it('gives more rent a higher score', () => {
    const a = testState(); give(a, 1, 9);
    const b = testState(); give(b, 1, 9, 'townhouses', 1); b.players[1]!.cash -= 50;
    expect(score(b, 1, STYLE_WEIGHTS.builder)).toBeGreaterThan(score(a, 1, STYLE_WEIGHTS.builder));
  });

  it('values a whole district and both sides of a split extra', () => {
    const base = testState(); give(base, 1, 8); give(base, 1, 9); give(base, 2, 10);
    const set = structuredClone(base); set.holdings[10]!.owner = 1; set.players[1]!.cash -= 100; set.players[2]!.cash += 100;
    expect(score(set, 1, STYLE_WEIGHTS.hoarder) - score(base, 1, STYLE_WEIGHTS.hoarder)).toBeGreaterThan(200);
    const pair = testState(); give(pair, 1, 9); give(pair, 1, 17);
    const lone = testState(); give(lone, 1, 9); give(lone, 1, 20);
    expect(score(pair, 1, STYLE_WEIGHTS.hoarder)).toBeGreaterThan(score(lone, 1, STYLE_WEIGHTS.hoarder));
  });

  it('marks down cash below the reserve', () => {
    const s = testState(); give(s, 2, 13, 'condo', 3); s.players[1]!.cash = 100;
    const rich = structuredClone(s); rich.players[1]!.cash = 1000;
    expect(score(rich, 1, STYLE_WEIGHTS.trader) - score(s, 1, STYLE_WEIGHTS.trader)).toBeGreaterThan(900);
  });
});

describe('rentsAfterMoving', () => {
  it.each([
    ['a lot that completes a district', [10], 1], ['a lot that breaks one up', [16], 2],
    ['a station', [25], 1], ['a lot and a station', [10, 25], 1],
  ] as const)('matches working every rent out again: %s', (_, moved, to) => {
    const s = testState(); setEvent(s, 'housingBoom');
    for (const id of [8, 9, 16, 17, 18, 2, 5]) give(s, 1, id);
    give(s, 2, 10); give(s, 2, 25); give(s, 2, 29); give(s, 3, 11, 'park', 2);
    const after = structuredClone(s); for (const id of moved) after.holdings[id]!.owner = to;
    const rents = rentsAfterMoving(after, rentsOf(s), [...moved]);
    expect(rents).toEqual(rentsOf(after));
    expect(rents).not.toEqual(rentsOf(s));
  });
});

describe('tryAction', () => {
  it('returns null for illegal actions', () => {
    expect(tryAction(testState(), 1, { type: 'roll' })).toBeNull();
  });

  it('returns the next state for a legal action without changing the view', () => {
    const s = testState(); s.phase = { kind: 'buy', spaceId: 9 };
    const next = tryAction(s, 0, { type: 'buy' });
    expect(next?.holdings[9]!.owner).toBe(0);
    expect(s.holdings[9]!.owner).toBeNull();
  });
});
