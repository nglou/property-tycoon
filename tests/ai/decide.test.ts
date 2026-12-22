import { describe, expect, it } from 'vitest';
import type { Action, GameState, PlayerId, Style } from '../../src/engine/types';
import type { Weights } from '../../src/ai/styles';
import { decide } from '../../src/ai/decide';
import { NEUTRAL_WEIGHTS, STYLE_WEIGHTS, weightsFor } from '../../src/ai/styles';
import { score } from '../../src/ai/value';
import { viewFor } from '../../src/ai/view';
import { actorOf, applyAction, isLegal, newGame } from '../../src/engine/game';
import { give, place, testState } from '../../src/engine/testing';

/** Only net worth counts, so that gains are easy to work out by hand. */
const BARE: Weights = { ...NEUTRAL_WEIGHTS, horizon: 0, setBonus: 0, nearSetBonus: 0, splitBonus: 0, reserveMult: 0, riskPenalty: 0 };

const d = (s: GameState, p: PlayerId, style: Style) => decide(viewFor(s, p), p, STYLE_WEIGHTS[style]);
const withWeights = (s: GameState, w: Weights) => decide(viewFor(s, 1), 1, w);

/** Seat 1 on its own turn. */
const turnOf1 = (phase: GameState['phase']): GameState => {
  const s = testState(); s.current = 1; s.phase = phase;
  return s;
};

it('rolls', () => {
  expect(d(turnOf1({ kind: 'roll' }), 1, 'trader')).toEqual({ type: 'roll' });
});

it('has nothing to decide once the game is over', () => {
  const s = turnOf1({ kind: 'over', winner: 1, reason: 'target' });
  expect(() => d(s, 1, 'trader')).toThrow('game is over');
});

it('answers a trade', () => {
  const offer = { from: 0, to: 1, giveCash: 500, giveSpaces: [], getCash: 0, getSpaces: [] };
  const s = testState(); s.phase = { kind: 'trade', offer, resume: { kind: 'manage' } };
  expect(d(s, 1, 'trader')).toEqual({ type: 'respondTrade', accept: true, reason: 'Deal.' });
});

it('always returns a legal action', () => {
  const s = testState(); s.current = 1; s.phase = { kind: 'manage' }; give(s, 1, 9); give(s, 1, 2);
  for (const style of ['hoarder', 'builder', 'trader'] as const) expect(isLegal(s, 1, d(s, 1, style))).toBeNull();
});

describe('choosing a side', () => {
  /** From 5: a 3 lands on 8 or 16, and a 4 passes those and lands on 9 or 17. */
  const atSplit = (steps: 3 | 4): GameState => {
    const s = turnOf1({ kind: 'chooseSide', dice: [1, steps - 1 as 2 | 3], split: 1, landing: steps === 3 ? { A: 8, B: 16 } : { A: 9, B: 17 } });
    place(s, 1, 5);
    return s;
  };
  const side = (chosen: 'A' | 'B') => ({ type: 'chooseSide', side: chosen });

  it('takes the cheaper side', () => {
    const s = testState(); s.current = 1; place(s, 1, 5); give(s, 2, 8, 'condo', 3);
    s.phase = { kind: 'chooseSide', dice: [1, 2], split: 1, landing: { A: 8, B: 16 } };
    expect(d(s, 1, 'builder')).toEqual({ type: 'chooseSide', side: 'B' });
  });

  it('takes A on a tie', () => {
    const s = atSplit(3);
    expect(d(s, 1, 'hoarder')).toEqual(side('A')); // equal opportunities
    give(s, 1, 8); give(s, 1, 16);
    expect(d(s, 1, 'hoarder')).toEqual(side('A')); // nothing at stake
  });

  it('avoids passing fees', () => {
    const s = atSplit(4); give(s, 1, 9); give(s, 1, 17); give(s, 2, 8, 'foodCourt', 1);
    expect(d(s, 1, 'hoarder')).toEqual(side('B'));
  });

  it('owes no passing fee on its own food court', () => {
    const s = atSplit(4); give(s, 1, 9); give(s, 1, 17); give(s, 1, 8, 'foodCourt', 3);
    expect(d(s, 1, 'hoarder')).toEqual(side('A'));
  });

  it('counts only rent, not the fee, where it lands', () => {
    // A: $20 rent on a level 1 food court. B: a $20 fee for passing a level 2 one.
    const s = atSplit(4); give(s, 2, 9, 'foodCourt', 1); give(s, 2, 16, 'foodCourt', 2); give(s, 1, 17);
    expect(d(s, 1, 'hoarder')).toEqual(side('A'));
  });

  it('is drawn to a space worth buying, if it could take it', () => {
    const s = atSplit(3); give(s, 1, 8);
    expect(d(s, 1, 'hoarder')).toEqual(side('B'));
    expect(withWeights(s, { ...STYLE_WEIGHTS.hoarder, onlyZone: 'mall' })).toEqual(side('B'));
    expect(withWeights(s, { ...STYLE_WEIGHTS.hoarder, onlyZone: 'res' })).toEqual(side('A'));
    s.players[1]!.cash = 99;
    expect(d(s, 1, 'hoarder')).toEqual(side('A'));
  });
});

describe('buying', () => {
  it('the Hoarder buys an affordable lot', () => {
    const s = testState(); s.current = 1; s.phase = { kind: 'buy', spaceId: 9 };
    expect(d(s, 1, 'hoarder')).toEqual({ type: 'buy' });
    s.players[1]!.cash = 99;
    expect(d(s, 1, 'hoarder')).toEqual({ type: 'decline' });
  });

  it('the Builder will not buy into a cash squeeze', () => {
    // Lot 9 would leave the Builder one lot short of a district, and an opponent's space 13 charges $300.
    const s = testState(); s.current = 2; give(s, 2, 8); give(s, 3, 13, 'condo', 3);
    s.phase = { kind: 'buy', spaceId: 9 };
    expect(d(s, 2, 'builder')).toEqual({ type: 'buy' });
    s.players[2]!.cash = 120;
    expect(d(s, 2, 'builder')).toEqual({ type: 'decline' });
  });

  it('needs the gain to exceed the margin', () => {
    const s = turnOf1({ kind: 'buy', spaceId: 9 }); // worth exactly its price
    expect(withWeights(s, { ...BARE, buyMargin: 0 })).toEqual({ type: 'decline' });
    expect(withWeights(s, { ...BARE, buyMargin: -1 })).toEqual({ type: 'buy' });
  });

  it('the zone-focus bot passes on a lot of another zone', () => {
    const s = testState(); s.current = 1; s.phase = { kind: 'buy', spaceId: 9 };
    expect(decide(viewFor(s, 1), 1, { ...STYLE_WEIGHTS.builder, onlyZone: 'off' })).toEqual({ type: 'decline' });
  });

  it.each([[9, 'buy'], [5, 'buy'], [1, 'buy'], [16, 'decline'], [32, 'decline'], [40, 'decline']])('a residential bot at space %i will %s', (spaceId, type) => {
    const s = turnOf1({ kind: 'buy', spaceId });
    expect(d(s, 1, 'hoarder')).toEqual({ type: 'buy' });
    expect(withWeights(s, { ...STYLE_WEIGHTS.hoarder, onlyZone: 'res' })).toEqual({ type });
  });
});

describe('bidding', () => {
  const auction = (spaceId = 9) => turnOf1({ kind: 'auction', spaceId, bidders: [1, 2, 3, 0], bids: {} });
  const bid = (amount: number) => ({ type: 'bid', amount });

  it('bids within cash, and the Trader shades harder than the Hoarder', () => {
    const s = testState(); give(s, 1, 8); give(s, 1, 9); give(s, 3, 1); give(s, 3, 3);
    s.phase = { kind: 'auction', spaceId: 10, bidders: [0, 1, 2, 3], bids: {} };
    const hoarder = d(s, 1, 'hoarder') as { amount: number }; const trader = d(s, 3, 'trader') as { amount: number };
    expect(hoarder.amount).toBeLessThanOrEqual(1500); expect(trader.amount).toBeLessThan(hoarder.amount);
  });

  it('rounds the shaded value down to $10, and passes under $10', () => {
    const s = auction(); // worth $100 on net worth alone
    expect(withWeights(s, { ...BARE, bidShade: 0.37 })).toEqual(bid(30));
    expect(withWeights(s, { ...BARE, bidShade: 0.1 })).toEqual(bid(10));
    expect(withWeights(s, { ...BARE, bidShade: 0.09 })).toEqual(bid(0));
  });

  it('is capped by cash', () => {
    const s = auction();
    s.players[1]!.cash = 87; expect(withWeights(s, { ...BARE, bidShade: 1 })).toEqual(bid(80));
    s.players[1]!.cash = 9; expect(withWeights(s, { ...BARE, bidShade: 1 })).toEqual(bid(0));
  });

  it('with onlyZone, bids on its zone, stations and mixed lots, but not other zones', () => {
    const res: Weights = { ...STYLE_WEIGHTS.hoarder, onlyZone: 'res' };
    for (const spaceId of [9, 5, 1]) expect((withWeights(auction(spaceId), res) as { amount: number }).amount).toBeGreaterThan(0);
    for (const spaceId of [16, 32, 40]) expect(withWeights(auction(spaceId), res)).toEqual(bid(0));
  });

  it('a later bidder bids legally, unmoved by the earlier bids', () => {
    const s = auction(); s.phase = { kind: 'auction', spaceId: 9, bidders: [2, 3, 1, 0], bids: { 2: 70, 3: 400 } };
    const action = d(s, 1, 'hoarder');
    expect(action).toEqual(d(auction(), 1, 'hoarder'));
    expect((action as { amount: number }).amount).toBeGreaterThan(0);
    expect(isLegal(viewFor(s, 1), 1, action)).toBeNull();
    expect(isLegal(s, 1, action)).toBeNull();
  });
});

describe('bidding with the reserve in mind', () => {
  const STYLES = ['hoarder', 'builder', 'trader'] as const;
  const CEILING = { hoarder: 100, builder: 70, trader: 80 }; // the highest bid for lot 9 with cash to spare: its shaded value, or for the builder what clears its buyMargin

  /** Lot 9 is on offer at $100, and an opponent's space 13 charges $300. */
  const squeeze = (cash: number): GameState => {
    const s = turnOf1({ kind: 'buy', spaceId: 9 }); give(s, 3, 13, 'condo', 3); s.players[1]!.cash = cash;
    return s;
  };
  const bidAfterDeclining = (s: GameState, style: Style): number =>
    (d(applyAction(s, 1, { type: 'decline' }), 1, style) as { amount: number }).amount;
  const gainAt = (s: GameState, style: Style, price: number): number => {
    const after = structuredClone(s); give(after, 1, 9); after.players[1]!.cash -= price;
    return score(after, 1, STYLE_WEIGHTS[style]) - score(s, 1, STYLE_WEIGHTS[style]);
  };

  it.each(STYLES.flatMap(style => [105, 120, 150].map(cash => [style, cash] as const)))('the %s with $%i bids only what it can spare', (style, cash) => {
    const s = squeeze(cash);
    expect(d(s, 1, style)).toEqual({ type: 'decline' });
    const amount = bidAfterDeclining(s, style);
    expect(amount).toBeLessThan(CEILING[style]);
    if (amount > 0) expect(gainAt(s, style, amount)).toBeGreaterThan(STYLE_WEIGHTS[style].buyMargin);
    // The next step up is not worth it, so this is the highest such bid.
    expect(gainAt(s, style, amount + 10)).toBeLessThanOrEqual(STYLE_WEIGHTS[style].buyMargin);
  });

  it.each(STYLES)('the %s with plenty of cash bids up to its ceiling', style => {
    expect(bidAfterDeclining(squeeze(1500), style)).toBe(CEILING[style]);
  });

  it.each(STYLES)('the %s never bids list price for a lot it declined', style => {
    let declined = 0;
    for (let cash = 0; cash <= 600; cash += 5) {
      const s = squeeze(cash);
      if (d(s, 1, style).type !== 'decline') continue;
      declined += 1;
      expect(bidAfterDeclining(s, style)).toBeLessThan(100);
    }
    expect(declined).toBeGreaterThan(0);
  });
});

describe('paying a debt', () => {
  const owing = (cash: number, ...amounts: number[]): GameState => {
    const s = turnOf1({ kind: 'pay', then: { kind: 'manage' } });
    s.players[1]!.cash = cash;
    s.payments = amounts.map(amount => ({ from: 1, to: 2, amount, reason: 'rent' }));
    return s;
  };

  it('raises cash instead of going bankrupt, and goes bankrupt when hopeless', () => {
    const s = testState(); s.current = 1; s.players[1]!.cash = 50; give(s, 1, 9);
    s.payments = [{ from: 1, to: 2, amount: 80, reason: 'rent' }]; s.phase = { kind: 'pay', then: { kind: 'manage' } };
    expect(d(s, 1, 'trader')).toEqual({ type: 'mortgage', spaceId: 9 });
    s.payments[0]!.amount = 500; expect(d(s, 1, 'trader')).toEqual({ type: 'bankrupt' });
  });

  it('pays the first payment when it can, whatever follows', () => {
    expect(d(owing(80, 80, 900), 1, 'trader')).toEqual({ type: 'pay' });
  });

  it('mortgages an idle lot before selling a building', () => {
    const s = owing(0, 20); give(s, 1, 9, 'townhouses', 1); give(s, 1, 12);
    expect(d(s, 1, 'hoarder')).toEqual({ type: 'mortgage', spaceId: 12 });
  });

  it('sells a weak building before mortgaging strong stations', () => {
    const s = owing(0, 20); give(s, 1, 38, 'park', 1);
    for (const id of [2, 5, 25, 29]) give(s, 1, id);
    expect(d(s, 1, 'hoarder')).toEqual({ type: 'sell', spaceId: 38 });
  });

  it('takes the lowest space on a tie', () => {
    const s = owing(0, 20); for (const id of [36, 20, 12]) give(s, 1, id);
    expect(d(s, 1, 'hoarder')).toEqual({ type: 'mortgage', spaceId: 12 });
  });

  it.each([[695, 'pay'], [696, 'bankrupt']])('a debt of $%i ends in %s', (amount, end) => {
    let s = owing(10, amount); // $695 at most: $10 in cash and $685 to raise
    give(s, 1, 8, 'condo', 3); give(s, 1, 9, 'park', 2); give(s, 1, 10, 'townhouses', 1);
    for (const id of [2, 5, 1, 20, 36]) give(s, 1, id);
    let action: Action = d(s, 1, 'trader');
    for (let i = 0; i < 30 && (action.type === 'sell' || action.type === 'mortgage'); i++) {
      s = applyAction(s, 1, action);
      action = d(s, 1, 'trader');
    }
    expect(action).toEqual({ type: end });
    expect(isLegal(s, 1, action)).toBeNull();
  });
});

describe('managing', () => {
  const manage = () => turnOf1({ kind: 'manage' });

  it('the Builder builds when it can', () => {
    const s = testState(); s.current = 2; give(s, 2, 9); s.phase = { kind: 'manage' };
    expect(d(s, 2, 'builder')).toMatchObject({ type: 'build', spaceId: 9 });
  });

  it('takes the lowest space, then the first available building, on a tie', () => {
    const s = manage(); give(s, 1, 12); give(s, 1, 9);
    expect(d(s, 1, 'builder')).toEqual({ type: 'build', spaceId: 9, building: 'condo' });
    const mixed = manage(); give(mixed, 1, 6);
    mixed.board.available = ['smallOffice', 'townhouses'];
    expect(d(mixed, 1, 'builder')).toEqual({ type: 'build', spaceId: 6, building: 'smallOffice' });
  });

  it('unmortgages when that pays off, but only after building', () => {
    const s = manage(); for (const id of [2, 5, 25, 29]) give(s, 1, id);
    s.holdings[25]!.mortgaged = true;
    expect(d(s, 1, 'hoarder')).toEqual({ type: 'unmortgage', spaceId: 25 });
    give(s, 1, 9);
    expect(d(s, 1, 'hoarder')).toMatchObject({ type: 'build', spaceId: 9 });
    s.turn.buildsUsed = 1;
    expect(d(s, 1, 'hoarder')).toEqual({ type: 'unmortgage', spaceId: 25 });
  });

  it('ends the turn when nothing gains', () => {
    const s = manage(); give(s, 1, 9); give(s, 1, 25); s.holdings[25]!.mortgaged = true;
    expect(withWeights(s, BARE)).toEqual({ type: 'endTurn' }); // a building is worth its cost, and unmortgaging loses the interest
  });
});

describe('every decision', () => {
  const phases: GameState['phase'][] = [
    { kind: 'roll' }, { kind: 'chooseSide', dice: [1, 2], split: 1, landing: { A: 8, B: 16 } }, { kind: 'buy', spaceId: 16 },
    { kind: 'auction', spaceId: 16, bidders: [1, 2, 3, 0], bids: {} }, { kind: 'pay', then: { kind: 'manage' } }, { kind: 'manage' },
  ];

  it.each(phases.map(phase => [phase.kind, phase] as const))('is repeatable and leaves the view alone: %s', (_, phase) => {
    const s = turnOf1(phase); place(s, 1, 5); give(s, 1, 8, 'condo', 1); give(s, 1, 9); give(s, 2, 24, 'cinema', 2);
    s.payments = phase.kind === 'pay' ? [{ from: 1, to: 2, amount: 1520, reason: 'rent' }] : [];
    const v = viewFor(s, 1); const before = structuredClone(v);
    const first = decide(v, 1, STYLE_WEIGHTS.builder);
    expect(v).toEqual(before);
    expect(decide(v, 1, STYLE_WEIGHTS.builder)).toEqual(first);
    expect(isLegal(s, 1, first)).toBeNull();
  });

  it('plays several rounds of an all-rival game legally', () => {
    let s = newGame({ seed: 7, rivals: 3, length: 'medium' }, { seats: ['hoarder', 'builder', 'trader', 'hoarder'] });
    for (let i = 0; i < 1000 && s.round <= 12; i++) {
      const p = actorOf(s)!;
      s = applyAction(s, p, decide(viewFor(s, p), p, weightsFor(s, p))); // throws on an illegal action
    }
    expect(s.round).toBe(13);
    expect(s.holdings.some(h => h.building !== null)).toBe(true);
  });
});
