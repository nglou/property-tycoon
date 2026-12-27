import { describe, expect, it } from 'vitest';
import { debtOf, moneyOptions, sideOptions, spaceInfo } from '../../src/engine/query';
import { spaceIncome, turnIncome } from '../../src/engine/rent';
import { applyAction } from '../../src/engine/game';
import { forceDice, give, place, setEvent, testState } from '../../src/engine/testing';

describe('spaceInfo', () => {
  it('names the neighbours behind a rent', () => {
    const s = testState(); give(s, 1, 9, 'apartments', 2); give(s, 1, 8, 'townhouses', 1);
    const info = spaceInfo(s, 9);
    expect(info).toMatchObject({ zone: 'res', owner: 1, charge: 96, building: { id: 'apartments', level: 2 } });
    expect(info.rent!.modifiers).toEqual([{ source: 'Apartments', pct: 0.2, from: [8] }]);
  });
  it('names no spaces for a city-wide effect, and one for each neighbouring cause', () => {
    const s = testState(); give(s, 1, 6, 'cinema', 1); give(s, 2, 7, 'park', 1); give(s, 2, 9, 'townhouses', 1);
    expect(spaceInfo(s, 6).rent!.modifiers).toEqual([
      { source: 'Cinema', pct: 0.02, from: [] },
      { source: 'East Station', pct: 0.2, from: [5] },
      { source: 'Park', pct: 0.15, from: [7] },
    ]);
  });
  it('shows what an unowned lot and station would charge', () => {
    const s = testState(); setEvent(s, 'transitFestival');
    expect(spaceInfo(s, 9).charge).toBe(10);
    expect(spaceInfo(s, 2)).toMatchObject({ charge: 0, rent: null, stationRents: [30, 60, 120, 240] });
  });
  it('a mortgaged lot charges nothing', () => {
    const s = testState(); give(s, 1, 9); s.holdings[9]!.mortgaged = true;
    const info = spaceInfo(s, 9);
    expect(info).toMatchObject({ charge: 0, mortgaged: true });
    expect(info.rent!.total).toBe(10);
  });
  it('describes a built lot with its district, income and passing fee', () => {
    const s = testState(); give(s, 1, 18, 'foodCourt', 2); give(s, 1, 33, 'workshop', 3);
    expect(spaceInfo(s, 18)).toMatchObject({
      id: 18, name: s.board.spaces[18]!.name, kind: 'lot', price: 100, income: 0, fee: 20, stationRents: null,
      district: { name: s.board.districts[s.board.spaces[18]!.districtId!]!.name, lotIds: [16, 17, 18] },
      building: { id: 'foodCourt', name: 'Food court', level: 2 },
    });
    expect(spaceInfo(s, 33)).toMatchObject({ income: 15, fee: 0 });
  });
  it('gives a space that cannot be owned nothing to show', () => {
    expect(spaceInfo(testState(), 0)).toMatchObject({
      zone: null, district: null, owner: null, building: null, charge: 0, rent: null, stationRents: null, income: 0, fee: 0,
    });
  });
});

it('adds up to the same income as before', () => {
  const s = testState();
  give(s, 1, 32, 'workshop'); give(s, 1, 33, 'factory'); give(s, 1, 34, 'warehouse'); give(s, 1, 35, 'recycling');
  give(s, 2, 16, 'cornerShops'); give(s, 2, 17, 'shoppingMall');
  const owned = s.board.spaces.filter(x => s.holdings[x.id]!.owner === 1);
  expect(owned.reduce((n, x) => n + spaceIncome(s, x.id), 0)).toBe(turnIncome(s, 1));
  expect(turnIncome(s, 1)).toBe(5 + 7 + 5 + 3);
});

describe('sideOptions', () => {
  it('Review Focus 4: tells the sides apart when a roll crosses the whole split', () => {
    const s = testState(); place(s, 0, 5); give(s, 1, 18, 'foodCourt', 2);
    s.turn.dice = [6, 6]; s.phase = { kind: 'chooseSide', dice: [6, 6], split: 1, landing: { A: 25, B: 25 } };
    const [a, b] = sideOptions(s);
    expect(a).toMatchObject({ side: 'A', zone: 'res', landing: 25, fees: 0, price: 200, passesGo: false });
    expect(b).toMatchObject({ side: 'B', zone: 'mall', landing: 25, fees: 20, price: 200 }); expect(b.path).toHaveLength(12);
  });
  it('shows the rent and owner where each side lands', () => {
    const s = testState(); place(s, 0, 6); give(s, 1, 9); give(s, 0, 17); forceDice(s, [1, 3]);
    const [a, b] = sideOptions(applyAction(s, 0, { type: 'roll' }));
    expect(a).toMatchObject({ landing: 10, owner: null, rent: 0, price: 100 });
    expect(b).toMatchObject({ landing: 18, owner: null, rent: 0, price: 100 });
    const [c, d] = sideOptions({ ...s, phase: { kind: 'chooseSide', dice: [1, 2], split: 1, landing: { A: 9, B: 17 } } });
    expect(c).toMatchObject({ landing: 9, owner: 1, rent: 10, price: null });
    expect(d).toMatchObject({ landing: 17, owner: 0, rent: 0, price: null });
  });
  it('says when a side passes GO', () => {
    const s = testState(); place(s, 0, 30); s.phase = { kind: 'chooseSide', dice: [6, 5], split: 2, landing: { A: 1, B: 1 } };
    expect(sideOptions(s).map(o => o.passesGo)).toEqual([true, true]);
  });
  it('throws outside the chooseSide phase', () => {
    expect(() => sideOptions(testState())).toThrow('chooseSide');
  });
});

describe('moneyOptions', () => {
  it('prices every way to raise or spend cash on a space', () => {
    const s = testState(); s.phase = { kind: 'manage' }; give(s, 0, 2); give(s, 0, 9, 'townhouses', 1);
    expect(moneyOptions(s, 0, 2)).toEqual([{ action: { type: 'mortgage', spaceId: 2 }, amount: 100, refusal: null }]);
    expect(moneyOptions(s, 0, 9)).toEqual([{ action: { type: 'sell', spaceId: 9 }, amount: 25, refusal: null }]);
    s.holdings[2]!.mortgaged = true; s.players[0]!.cash = 50;
    expect(moneyOptions(s, 0, 2)).toEqual([{ action: { type: 'unmortgage', spaceId: 2 }, amount: -110, refusal: "You don't have enough cash." }]);
    expect(moneyOptions(s, 1, 2)).toEqual([]);
  });
});

describe('debtOf', () => {
  it('describes a debt', () => {
    const s = testState(); s.players[0]!.cash = 120; give(s, 0, 2);
    s.payments = [{ from: 0, to: 1, amount: 300, reason: 'rent' }]; s.phase = { kind: 'pay', then: { kind: 'manage' } };
    expect(debtOf(s)).toEqual({ amount: 300, reason: 'rent', to: 1, cash: 120, short: 180, canRaise: 100 });
  });
  it('is short of nothing once enough cash is raised', () => {
    const s = testState(); s.payments = [{ from: 0, to: null, amount: 300, reason: 'rent' }]; s.phase = { kind: 'pay', then: { kind: 'manage' } };
    expect(debtOf(s)).toMatchObject({ to: null, short: 0 });
  });
  it('is null outside the pay phase', () => {
    expect(debtOf(testState())).toBeNull();
  });
});
