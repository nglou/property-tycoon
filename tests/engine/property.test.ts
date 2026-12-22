import { describe, it, expect } from 'vitest';
import type { Action, BuildingId, GameState, PlayerId } from '../../src/engine/types';
import { actorOf, applyAction, isLegal } from '../../src/engine/game';
import { give, setEvent, testState } from '../../src/engine/testing';
import { liquidationValue, mortgageValue } from '../../src/engine/worth';

const atBuy = (spaceId: number) => { const s = testState(); s.phase = { kind: 'buy', spaceId }; return s; };
const managing = () => { const s = testState(); s.phase = { kind: 'manage' }; return s; };
const owned = (id: number) => { const s = managing(); give(s, 0, id); return s; };
const bidAll = (s: GameState, bids: [PlayerId, number][]) =>
  bids.reduce((state, [p, amount]) => applyAction(state, p, { type: 'bid', amount }), s);
const texts = (s: GameState) => s.log.map(e => e.text);

describe('buying', () => {
  it('buys at list price', () => {
    const t = applyAction(atBuy(9), 0, { type: 'buy' });
    expect(t.holdings[9]!.owner).toBe(0); expect(t.players[0]!.cash).toBe(1400); expect(t.phase).toEqual({ kind: 'manage' });
    expect(texts(t).at(-1)).toMatch(/You bought .* for \$100\./);
  });
  it('cannot buy without the cash', () => {
    const s = atBuy(9); s.players[0]!.cash = 99;
    expect(() => applyAction(s, 0, { type: 'buy' })).toThrow('cash');
  });
  it('can mortgage another space to afford it', () => {
    const s = atBuy(9); give(s, 0, 2); s.players[0]!.cash = 80; s.turn.pendingExtraRoll = true;
    const raised = applyAction(s, 0, { type: 'mortgage', spaceId: 2 });
    expect(raised.phase).toEqual({ kind: 'buy', spaceId: 9 }); expect(raised.turn).toEqual(s.turn);
    const t = applyAction(raised, 0, { type: 'buy' });
    expect(t.holdings[9]!.owner).toBe(0); expect(t.holdings[2]!.mortgaged).toBe(true);
    expect(t.players[0]!.cash).toBe(80 + mortgageValue(s.board.spaces[2]!.price) - 100);
  });
  it('cannot mortgage the space on offer', () => {
    expect(isLegal(atBuy(9), 0, { type: 'mortgage', spaceId: 9 })).toBe('not owner');
  });
  it('keeps a pending extra roll', () => {
    const s = atBuy(9); s.turn.pendingExtraRoll = true;
    const t = applyAction(s, 0, { type: 'buy' });
    expect(t.phase).toEqual({ kind: 'roll' }); expect(t.turn).toMatchObject({ pendingExtraRoll: false, extraRollUsed: true });
  });
  it('does not mutate its input', () => {
    const s = atBuy(9); const before = structuredClone(s);
    applyAction(s, 0, { type: 'buy' });
    applyAction(s, 0, { type: 'decline' });
    expect(s).toEqual(before);
  });
});

describe('Review Focus 4: sealed auctions', () => {
  const declined = () => { const s = atBuy(9); s.current = 2; return applyAction(s, 2, { type: 'decline' }); };
  it('bids in turn order from the decliner', () => {
    const s = declined(); expect(s.phase).toMatchObject({ kind: 'auction', bidders: [2, 3, 0, 1] }); expect(actorOf(s)).toBe(2);
    expect(texts(s).at(-1)).toContain('The Builder declined');
  });
  it('highest bid wins, ties go to the earlier bidder', () => {
    const s = bidAll(declined(), [[2, 60], [3, 80], [0, 80], [1, 0]]);
    expect(s.holdings[9]!.owner).toBe(3); expect(s.players[3]!.cash).toBe(1420); expect(s.players[0]!.cash).toBe(1500);
    expect(texts(s).at(-1)).toMatch(/The Trader won the auction for .* at \$80\./);
  });
  it('everyone passing leaves it unowned', () => {
    const s = bidAll(declined(), [[2, 0], [3, 0], [0, 0], [1, 0]]);
    expect(s.holdings[9]!.owner).toBeNull(); expect(s.phase).toEqual({ kind: 'manage' });
    expect(texts(s).at(-1)).toContain('Nobody bid');
  });
  it('rejects bids above cash or below the minimum', () => {
    const s = declined();
    expect(() => applyAction(s, 2, { type: 'bid', amount: 1501 })).toThrow('cash');
    for (const amount of [5, 9, -10, 10.5, NaN]) expect(isLegal(s, 2, { type: 'bid', amount })).toContain('minimum bid');
    for (const amount of [0, 10, 1500]) expect(isLegal(s, 2, { type: 'bid', amount })).toBeNull();
  });
  it('a bidder with no cash may still pass', () => {
    const s = declined(); s.players[2]!.cash = 0;
    expect(isLegal(s, 2, { type: 'bid', amount: 0 })).toBeNull();
  });
  it('logs nothing while bids are sealed', () => {
    const start = declined();
    const s = bidAll(start, [[2, 60], [3, 0], [0, 70]]);
    expect(s.log).toEqual(start.log);
  });
  it('leaves bankrupt players out', () => {
    const s = atBuy(9); s.current = 2; s.players[3]!.bankrupt = true;
    expect(applyAction(s, 2, { type: 'decline' }).phase).toMatchObject({ bidders: [2, 0, 1] });
  });
  it('keeps a pending extra roll', () => {
    const s = atBuy(9); s.turn.pendingExtraRoll = true;
    const t = bidAll(applyAction(s, 0, { type: 'decline' }), [[0, 0], [1, 10], [2, 0], [3, 0]]);
    expect(t.phase).toEqual({ kind: 'roll' }); expect(t.turn.extraRollUsed).toBe(true); expect(t.holdings[9]!.owner).toBe(1);
  });
});

describe('phase legality', () => {
  const allowed: [Action, GameState['phase']['kind'][]][] = [
    [{ type: 'buy' }, ['buy']],
    [{ type: 'decline' }, ['buy']],
    [{ type: 'bid', amount: 0 }, []],
    [{ type: 'build', spaceId: 9, building: 'townhouses' }, ['roll', 'manage']],
    [{ type: 'sell', spaceId: 9 }, ['roll', 'manage', 'pay']],
    [{ type: 'mortgage', spaceId: 9 }, ['roll', 'buy', 'manage', 'pay']],
    [{ type: 'unmortgage', spaceId: 9 }, ['roll', 'manage']],
  ];
  const phases: GameState['phase'][] = [{ kind: 'roll' }, { kind: 'manage' }, { kind: 'pay', then: { kind: 'manage' } }, { kind: 'buy', spaceId: 8 }];
  it.each(allowed)('%o', (action, kinds) => {
    for (const phase of phases) {
      const s = testState(); s.phase = phase;
      const reason = isLegal(s, 0, action);
      if (kinds.includes(phase.kind)) expect(reason ?? '').not.toContain('phase');
      else expect(reason).toBe(`${action.type} is not allowed in the ${phase.kind} phase`);
    }
  });
  it('selling and mortgaging in the pay phase only raise cash', () => {
    const s = testState(); s.phase = { kind: 'pay', then: { kind: 'manage' } };
    s.payments = [{ from: 0, to: 1, amount: 10, reason: 'rent' }];
    give(s, 0, 9, 'townhouses', 1); give(s, 0, 2);
    const t = applyAction(applyAction(s, 0, { type: 'sell', spaceId: 9 }), 0, { type: 'mortgage', spaceId: 2 });
    expect(t.players[0]!.cash).toBe(1625); expect(t.phase).toEqual(s.phase); expect(t.payments).toEqual(s.payments);
  });
});

describe('building', () => {
  const build = (s: GameState, spaceId: number, building: BuildingId) => applyAction(s, 0, { type: 'build', spaceId, building });
  it('builds and upgrades', () => {
    const s = build(owned(9), 9, 'townhouses');
    expect(s.holdings[9]).toMatchObject({ building: 'townhouses', level: 1 }); expect(s.players[0]!.cash).toBe(1450);
    expect(texts(s).at(-1)).toMatch(/You built Townhouses .*\$50\./);
  });
  it('an upgrade costs the same again', () => {
    const s = owned(9); give(s, 0, 9, 'townhouses', 1);
    const t = build(s, 9, 'townhouses');
    expect(t.holdings[9]!.level).toBe(2); expect(t.players[0]!.cash).toBe(1450); expect(t.turn.buildsUsed).toBe(1);
  });
  it.each([
    ['zone', 17, 'townhouses'], ['not available', 9, 'park'],
  ])('rejects %s', (reason, id, b) => {
    const s = owned(id as number); s.board.available = s.board.available.filter(x => x !== 'park');
    expect(() => build(s, id as number, b as BuildingId)).toThrow(reason as string);
  });
  it('mixed lots take any zone', () => expect(build(owned(1), 1, 'skyscraper').holdings[1]!.level).toBe(1));
  it('one build per turn', () => {
    const s = build(owned(9), 9, 'townhouses');
    expect(() => build(s, 9, 'townhouses')).toThrow('one build per turn');
  });
  it('level 3 needs the whole district', () => {
    const s = owned(9); give(s, 0, 9, 'townhouses', 2);
    expect(() => build(s, 9, 'townhouses')).toThrow('whole district');
    give(s, 0, 8); give(s, 0, 10); expect(build(s, 9, 'townhouses').holdings[9]!.level).toBe(3);
  });
  it('stops at level 3', () => {
    const s = owned(9); give(s, 0, 9, 'townhouses', 3);
    expect(() => build(s, 9, 'townhouses')).toThrow('max level');
  });
  it('needs ownership and cash', () => {
    const s = owned(9); give(s, 1, 10);
    for (const id of [8, 10, 0, -1, 48]) expect(() => build(s, id, 'townhouses')).toThrow('not owner');
    s.players[0]!.cash = 49;
    expect(() => build(s, 9, 'townhouses')).toThrow('cash');
  });
  it('must sell before changing type; cannot build on mortgaged', () => {
    const s = owned(9); give(s, 0, 9, 'townhouses', 1);
    expect(() => build(s, 9, 'condo')).toThrow('sell first');
    const m = owned(10); m.holdings[10]!.mortgaged = true;
    expect(() => build(m, 10, 'townhouses')).toThrow('mortgaged');
  });
  it('stations cannot be built on', () => {
    expect(() => build(owned(2), 2, 'hotel')).toThrow('station');
  });
  it('Review Focus 5: subsidy discounts building but not the sell-back', () => {
    const s = owned(9); setEvent(s, 'buildingSubsidy');
    const b = build(s, 9, 'townhouses'); expect(b.players[0]!.cash).toBe(1462);
    const sold = applyAction(b, 0, { type: 'sell', spaceId: 9 });
    expect(sold.players[0]!.cash).toBe(1487); expect(sold.holdings[9]).toMatchObject({ building: null, level: 0 });
  });
});

describe('selling', () => {
  it('removes one level at a time', () => {
    const s = owned(9); give(s, 0, 9, 'townhouses', 2);
    const t = applyAction(s, 0, { type: 'sell', spaceId: 9 });
    expect(t.holdings[9]).toMatchObject({ building: 'townhouses', level: 1 }); expect(t.players[0]!.cash).toBe(1525);
    expect(texts(t).at(-1)).toMatch(/You sold .* Townhouses .*\$25\./);
  });
  it('needs ownership and a building', () => {
    const s = owned(9); give(s, 1, 10, 'townhouses', 1);
    for (const spaceId of [8, 10, 99]) expect(isLegal(s, 0, { type: 'sell', spaceId })).toContain('not owner');
    expect(isLegal(s, 0, { type: 'sell', spaceId: 9 })).toContain('no building');
  });
});

describe('mortgages', () => {
  it('mortgages and lifts with 10% interest', () => {
    const s = managing(); give(s, 0, 9); give(s, 0, 2);
    const m = applyAction(applyAction(s, 0, { type: 'mortgage', spaceId: 9 }), 0, { type: 'mortgage', spaceId: 2 });
    expect(m.players[0]!.cash).toBe(1650);
    const u = applyAction(m, 0, { type: 'unmortgage', spaceId: 9 });
    expect(u.players[0]!.cash).toBe(1595); expect(u.holdings[9]!.mortgaged).toBe(false);
    expect(texts(m).at(-1)).toMatch(/You mortgaged .*\$100\./);
    expect(texts(u).at(-1)).toMatch(/You paid \$55 to unmortgage/);
  });
  it('rounds an odd mortgage value down, then the unmortgage cost up', () => {
    const s = owned(9); s.board.spaces[9]!.price = 111;
    const m = applyAction(s, 0, { type: 'mortgage', spaceId: 9 });
    expect(m.players[0]!.cash).toBe(1555);
    expect(applyAction(m, 0, { type: 'unmortgage', spaceId: 9 }).players[0]!.cash).toBe(1494); // 55 + 6
  });
  it('rejects what cannot be mortgaged', () => {
    const s = owned(9); give(s, 1, 10);
    for (const spaceId of [8, 10, -1]) expect(isLegal(s, 0, { type: 'mortgage', spaceId })).toContain('not owner');
    for (const spaceId of [0, 4]) expect(isLegal(s, 0, { type: 'mortgage', spaceId })).toContain('cannot be mortgaged');
    give(s, 0, 9, 'townhouses', 1);
    expect(isLegal(s, 0, { type: 'mortgage', spaceId: 9 })).toContain('has a building');
    give(s, 0, 9); s.holdings[9]!.mortgaged = true;
    expect(isLegal(s, 0, { type: 'mortgage', spaceId: 9 })).toContain('already mortgaged');
  });
  it('rejects what cannot be unmortgaged', () => {
    const s = owned(9); give(s, 1, 10);
    for (const spaceId of [8, 10, 0, 48]) expect(isLegal(s, 0, { type: 'unmortgage', spaceId })).toContain('not owner');
    expect(isLegal(s, 0, { type: 'unmortgage', spaceId: 9 })).toContain('not mortgaged');
    s.holdings[9]!.mortgaged = true; s.players[0]!.cash = 54;
    expect(isLegal(s, 0, { type: 'unmortgage', spaceId: 9 })).toContain('cash');
    s.players[0]!.cash = 55;
    expect(isLegal(s, 0, { type: 'unmortgage', spaceId: 9 })).toBeNull();
  });
  it('liquidation value matches what selling and mortgaging pay', () => {
    const s = managing(); give(s, 0, 9, 'townhouses', 2); s.board.spaces[9]!.price = 111;
    let t = s;
    for (const type of ['sell', 'sell', 'mortgage'] as const) t = applyAction(t, 0, { type, spaceId: 9 });
    expect(t.players[0]!.cash - s.players[0]!.cash).toBe(liquidationValue(s, 0));
  });
});
