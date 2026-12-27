import { describe, it, expect } from 'vitest';
import type { GameState, Phase, PlayerId } from '../../src/engine/types';
import { actorOf, applyAction, checkWin, declareBankruptcy, isLegal } from '../../src/engine/game';
import { forceDice, give, place, testState } from '../../src/engine/testing';

const managing = () => { const s = testState(); s.phase = { kind: 'manage' }; return s; };
const texts = (s: GameState) => s.log.map(e => e.text);
/** Seat 0 owes each [creditor, amount] in turn and holds `cash`. */
const owing = (cash: number, debts: [PlayerId, number][], then: Phase = { kind: 'manage' }) => {
  const s = testState();
  s.players[0]!.cash = cash;
  s.payments = debts.map(([to, amount]) => ({ from: 0, to, amount, reason: 'rent' }));
  s.phase = { kind: 'pay', then };
  return s;
};

describe('debt', () => {
  it('waits in pay until the debtor raises the cash', () => {
    const s = testState(); s.players[0]!.cash = 30; give(s, 0, 9, 'townhouses', 1); give(s, 1, 13, 'townhouses', 1); place(s, 0, 10); forceDice(s, [1, 2]);
    let t = applyAction(s, 0, { type: 'roll' });
    expect(t.phase).toMatchObject({ kind: 'pay', then: { kind: 'manage' } });
    expect(() => applyAction(t, 0, { type: 'pay' })).toThrow('cash');
    expect(() => applyAction(t, 0, { type: 'bankrupt' })).toThrow('can still pay');
    t = applyAction(applyAction(t, 0, { type: 'sell', spaceId: 9 }), 0, { type: 'pay' });
    expect(t.players[0]!.cash).toBe(15); expect(t.players[1]!.cash).toBe(1540); expect(t.phase).toEqual({ kind: 'manage' });
  });
  it('allows bankruptcy only when cash plus liquidation falls short of the first payment', () => {
    const exact = owing(10, [[1, 60]]); give(exact, 0, 1);
    expect(isLegal(exact, 0, { type: 'bankrupt' })).toBe('can still pay');
    const short = owing(10, [[1, 61], [2, 500]]); give(short, 0, 1);
    expect(isLegal(short, 0, { type: 'bankrupt' })).toBeNull();
    const laterOnly = owing(10, [[1, 10], [2, 500]]);
    expect(isLegal(laterOnly, 0, { type: 'bankrupt' })).toBe('can still pay');
  });
  it('pays what it can and stays in pay with the same follow-up', () => {
    const s = owing(50, [[1, 40], [2, 30]], { kind: 'roll' });
    const t = applyAction(s, 0, { type: 'pay' });
    expect(t.players[0]!.cash).toBe(10); expect(t.players[1]!.cash).toBe(1540);
    expect(t.payments).toEqual([{ from: 0, to: 2, amount: 30, reason: 'rent' }]);
    expect(t.phase).toEqual({ kind: 'pay', then: { kind: 'roll' } });
  });
  it('settles every affordable payment at once', () => {
    const t = applyAction(owing(70, [[1, 40], [2, 30]]), 0, { type: 'pay' });
    expect(t.players[0]!.cash).toBe(0); expect(t.players[2]!.cash).toBe(1530); expect(t.phase).toEqual({ kind: 'manage' });
  });
  it('resumes a purchase or an extra roll after paying', () => {
    const buy = applyAction(owing(40, [[1, 40]], { kind: 'buy', spaceId: 9 }), 0, { type: 'pay' });
    expect(buy.phase).toEqual({ kind: 'buy', spaceId: 9 });
    const roll = applyAction(owing(40, [[1, 40]], { kind: 'roll' }), 0, { type: 'pay' });
    expect(roll.phase).toEqual({ kind: 'roll' }); expect(roll.current).toBe(0);
  });
  it('rejects pay and bankrupt outside the pay phase', () => {
    expect(isLegal(managing(), 0, { type: 'pay' })).toBe('pay is not allowed in the manage phase');
    expect(isLegal(testState(), 0, { type: 'bankrupt' })).toBe('bankrupt is not allowed in the roll phase');
  });
  it('does not mutate its input and stays JSON', () => {
    for (const [s, type] of [[owing(50, [[1, 40]]), 'pay'], [owing(5, [[1, 40]]), 'bankrupt']] as const) {
      const before = structuredClone(s);
      const t = applyAction(s, 0, { type });
      expect(s).toEqual(before); expect(JSON.parse(JSON.stringify(t))).toEqual(t);
    }
  });
});

describe('bankruptcy', () => {
  it('Review Focus 2: bankruptcy goes to the creditor of the failed payment and drops the rest', () => {
    const s = testState(); s.humanSeat = null; s.players[0]!.style = 'builder';
    s.players[0]!.cash = 15; give(s, 1, 17, 'foodCourt', 2); give(s, 2, 19, 'condo', 1); place(s, 0, 5); forceDice(s, [3, 3]);
    let t = applyAction(s, 0, { type: 'roll' }); t = applyAction(t, 0, { type: 'chooseSide', side: 'B' });
    expect(t.phase.kind).toBe('pay');
    t = applyAction(t, 0, { type: 'bankrupt' });
    expect(t.players[0]!.bankrupt).toBe(true); expect(t.players[1]!.cash).toBe(1515); expect(t.players[2]!.cash).toBe(1500);
    expect(t.players[0]!.cash).toBe(0);
    expect(t.current).toBe(1); expect(t.payments).toEqual([]); expect(t.phase).toEqual({ kind: 'roll' });
    expect(texts(t)).toContain('You went bankrupt to The Hoarder and handed over $15.');
  });
  it('bankruptcy hands holdings over intact', () => {
    const s = testState(); give(s, 0, 9, 'townhouses', 2); give(s, 0, 2); s.holdings[2]!.mortgaged = true;
    declareBankruptcy(s, 0, 3);
    expect(s.holdings[9]).toMatchObject({ owner: 3, building: 'townhouses', level: 2 }); expect(s.holdings[2]).toMatchObject({ owner: 3, mortgaged: true });
  });
  it('bankruptcy to the bank returns property unowned', () => {
    const s = testState(); give(s, 1, 9, 'townhouses', 2); declareBankruptcy(s, 1, null);
    expect(s.holdings[9]).toEqual({ owner: null, mortgaged: false, building: null, level: 0 });
    expect(s.players[1]!.cash).toBe(0);
    expect(texts(s)).toContain('The Hoarder went bankrupt to the bank and handed over $1,500.');
  });
});

describe('winning', () => {
  it('the human going bankrupt ends the game as a loss', () => {
    const s = testState(); declareBankruptcy(s, 0, 1); expect(s.phase).toEqual({ kind: 'over', winner: null, reason: 'humanBankrupt' });
    expect(texts(s).at(-1)).toBe('You went bankrupt, so the game is over with no winner.');
  });
  it('the human going bankrupt outranks the last player standing', () => {
    const s = testState(2); declareBankruptcy(s, 0, 1);
    expect(s.phase).toEqual({ kind: 'over', winner: null, reason: 'humanBankrupt' });
  });
  it('the last player standing wins', () => {
    const s = testState(2); s.humanSeat = null; s.players[0]!.style = 'builder'; declareBankruptcy(s, 0, 1);
    expect(s.phase).toEqual({ kind: 'over', winner: 1, reason: 'lastStanding' }); expect(actorOf(s)).toBeNull();
    expect(texts(s).at(-1)).toBe('The Hoarder won the game as the last player standing.');
    expect(texts(s).join()).not.toContain('started a turn');
  });
  it('lets a creditor win by passing the target through a bankruptcy', () => {
    const s = owing(100, [[2, 500]]); s.players[2]!.cash = 9900;
    const t = applyAction(s, 0, { type: 'bankrupt' });
    expect(t.phase).toEqual({ kind: 'over', winner: null, reason: 'humanBankrupt' });
    s.humanSeat = null;
    const u = applyAction(s, 0, { type: 'bankrupt' });
    expect(u.phase).toEqual({ kind: 'over', winner: 2, reason: 'target' }); expect(u.current).toBe(0); expect(u.payments).toEqual([]);
  });
  it('reaching the target at the end of a turn wins; highest net worth breaks ties', () => {
    const s = managing(); s.players[2]!.cash = 10500; s.players[3]!.cash = 11000;
    const t = applyAction(s, 0, { type: 'endTurn' });
    expect(t.phase).toEqual({ kind: 'over', winner: 3, reason: 'target' });
    expect(() => applyAction(t, 0, { type: 'roll' })).toThrow('game over');
    expect(t.current).toBe(0); expect(texts(t)).toEqual(['The Trader won the game by reaching the net worth target.']);
  });
  it('counts a net worth exactly on the target, property included', () => {
    const s = managing(); s.players[1]!.cash = 9899; give(s, 1, 9);
    expect(applyAction(s, 0, { type: 'endTurn' }).phase).toEqual({ kind: 'roll' });
    s.players[1]!.cash = 9900;
    expect(applyAction(s, 0, { type: 'endTurn' }).phase).toEqual({ kind: 'over', winner: 1, reason: 'target' });
  });
  it('breaks a target tie by the current player, then seat order from the current player', () => {
    const s = managing(); s.current = 2;
    for (const id of [0, 2, 3]) s.players[id]!.cash = 10000;
    expect(applyAction(s, 2, { type: 'endTurn' }).phase).toMatchObject({ winner: 2 });
    s.players[2]!.cash = 1500;
    expect(applyAction(s, 2, { type: 'endTurn' }).phase).toMatchObject({ winner: 3 });
    s.players[3]!.cash = 1500;
    expect(applyAction(s, 2, { type: 'endTurn' }).phase).toMatchObject({ winner: 0 });
  });
  it('ignores bankrupt players for the target', () => {
    const s = managing(); s.players[1]!.bankrupt = true; s.players[1]!.cash = 20000;
    checkWin(s);
    expect(s.phase).toEqual({ kind: 'manage' });
  });
  it('rounds still advance when the starting player is bankrupt', () => {
    let s = testState(); s.players[0]!.bankrupt = true; s.humanSeat = null; s.current = 1; s.phase = { kind: 'manage' };
    for (let i = 0; i < 3; i++) { s = applyAction(s, s.current, { type: 'endTurn' }); s.phase = { kind: 'manage' }; }
    expect(s.round).toBe(2); expect(s.current).toBe(1);
  });
});
