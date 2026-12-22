import { describe, it, expect } from 'vitest';
import { baseBuildingCost, buildingCost, lotRent, rentFor, turnIncome } from '../../src/engine/rent';
import { give, setEvent, testState } from '../../src/engine/testing';

describe('lot rent', () => {
  it('charges base rent on an unbuilt lot', () => {
    const s = testState(); give(s, 1, 9);
    expect(rentFor(s, 9)).toBe(10);
  });
  it('doubles unbuilt rent for a whole district', () => {
    const s = testState(); give(s, 1, 8); give(s, 1, 9); give(s, 1, 10);
    expect(rentFor(s, 9)).toBe(20);
  });
  it('applies the building rent factor', () => {
    const s = testState(); give(s, 1, 9, 'townhouses', 1);
    expect(rentFor(s, 9)).toBe(40);
  });
  it('adds a bonus per residential neighbour', () => {
    const s = testState(); give(s, 1, 9, 'apartments', 2); give(s, 2, 8, 'townhouses', 1); give(s, 2, 10, 'condo', 1); give(s, 2, 17, 'cornerShops', 1);
    expect(rentFor(s, 9)).toBe(112);
  });
  it('adds a neighbouring park bonus', () => {
    const s = testState(); give(s, 1, 9, 'townhouses', 1); give(s, 2, 10, 'park', 1);
    expect(rentFor(s, 9)).toBe(46);
  });
  it('adds station and park percentages rather than compounding them', () => {
    const s = testState(); give(s, 1, 6, 'townhouses', 1); give(s, 2, 7, 'park', 1);
    expect(rentFor(s, 6)).toBe(54);
  });
  it('takes a factory penalty, which a recycling plant cancels', () => {
    const s = testState(); give(s, 1, 40, 'smallOffice', 1); give(s, 2, 31, 'factory', 1);
    expect(rentFor(s, 40)).toBe(34);
    give(s, 2, 32, 'recycling', 1);
    expect(rentFor(s, 40)).toBe(40);
  });
  it('ignores park bonuses on a skyscraper', () => {
    const s = testState(); give(s, 1, 40, 'skyscraper', 1); give(s, 2, 31, 'park', 1);
    expect(rentFor(s, 40)).toBe(70);
  });
  it('gives a small office the park bonus', () => {
    const s = testState(); give(s, 1, 40, 'smallOffice', 1); give(s, 2, 31, 'park', 1);
    expect(rentFor(s, 40)).toBe(46);
  });
  it('still applies the factory penalty to a skyscraper', () => {
    const s = testState(); give(s, 1, 40, 'skyscraper', 2); give(s, 2, 31, 'factory', 1);
    expect(rentFor(s, 40)).toBe(153);
  });
  it('adds station bonuses to a hotel', () => {
    const s = testState(); give(s, 1, 3, 'hotel', 1);
    expect(rentFor(s, 3)).toBe(54);
  });
  it('gives corner shops a residential neighbour bonus', () => {
    const s = testState(); give(s, 1, 17, 'cornerShops', 1); give(s, 2, 9, 'apartments', 1);
    expect(rentFor(s, 17)).toBe(44);
  });
  it('does not count a park as residential', () => {
    const s = testState(); give(s, 1, 17, 'cornerShops', 1); give(s, 2, 9, 'park', 1);
    expect(rentFor(s, 17)).toBe(46);
  });
  it('counts any building for a shopping mall', () => {
    const s = testState(); give(s, 1, 17, 'shoppingMall', 1); give(s, 2, 16, 'cinema', 1); give(s, 2, 9, 'apartments', 1);
    expect(rentFor(s, 17)).toBe(60);
  });
  it('counts residential buildings city-wide for a cinema', () => {
    const s = testState(); give(s, 1, 16, 'cinema', 1); give(s, 2, 8, 'townhouses', 1); give(s, 2, 9, 'apartments', 1); give(s, 2, 11, 'townhouses', 1); give(s, 2, 10, 'park', 1);
    expect(rentFor(s, 16)).toBe(42);
  });
  it('charges nothing on a mortgaged lot or an unowned one', () => {
    const s = testState(); give(s, 1, 9); s.holdings[9]!.mortgaged = true;
    expect(rentFor(s, 9)).toBe(0);
    expect(rentFor(s, 13)).toBe(0);
  });
  it('rounds an exact half dollar up despite fractional percentages', () => {
    const s = testState(); s.board.spaces[9]!.baseRent = 6; give(s, 1, 9, 'condo', 2); give(s, 2, 10, 'park', 1);
    expect(rentFor(s, 9)).toBe(104);
  });
  it('rounds an exact half dollar up under an event multiplier', () => {
    const s = testState(); setEvent(s, 'housingBoom'); s.board.spaces[9]!.baseRent = 7; give(s, 1, 9, 'condo', 2); give(s, 2, 10, 'park', 1);
    expect(rentFor(s, 9)).toBe(242);
  });
  it('explains its sum', () => {
    const s = testState(); give(s, 1, 6, 'townhouses', 1); give(s, 2, 7, 'park', 1);
    const r = lotRent(s, 6);
    expect(r).toMatchObject({ total: 54, base: 10, factor: 4, eventMult: 1 });
    expect(r.modifiers.map(m => m.pct).sort()).toEqual([0.15, 0.2]);
  });
});

describe('station rent and events', () => {
  it('counts every station held, mortgaged ones included', () => {
    const s = testState(); give(s, 1, 2); give(s, 1, 5);
    expect(rentFor(s, 2)).toBe(50);
    s.holdings[5]!.mortgaged = true;
    expect(rentFor(s, 5)).toBe(0);
    expect(rentFor(s, 2)).toBe(50);
  });
  it('doubles residential rent in a housing boom', () => {
    const s = testState(); setEvent(s, 'housingBoom'); give(s, 1, 9, 'townhouses', 1);
    expect(rentFor(s, 9)).toBe(80);
  });
  it('halves office rent under remote work', () => {
    const s = testState(); setEvent(s, 'remoteWork'); give(s, 1, 40, 'smallOffice', 1);
    expect(rentFor(s, 40)).toBe(20);
  });
  it('doubles station rent in a transit festival', () => {
    const s = testState(); setEvent(s, 'transitFestival'); give(s, 1, 2); give(s, 1, 5);
    expect(rentFor(s, 2)).toBe(100);
  });
  it('stops industrial rent and income in a factory strike', () => {
    const s = testState(); setEvent(s, 'factoryStrike'); give(s, 1, 33, 'workshop', 1);
    expect(rentFor(s, 33)).toBe(0);
    expect(turnIncome(s, 1)).toBe(0);
  });
});

describe('income and building cost', () => {
  it('sums industrial income', () => {
    const s = testState();
    give(s, 1, 33, 'workshop', 1); give(s, 1, 34, 'factory', 2); give(s, 1, 35, 'warehouse', 2); give(s, 1, 36, 'recycling', 1);
    give(s, 2, 16, 'cornerShops', 1); give(s, 2, 17, 'cornerShops', 1); give(s, 2, 18, 'cornerShops', 1);
    expect(turnIncome(s, 1)).toBe(5 + 24 + 12 + 3);
    setEvent(s, 'industrialBoom'); expect(turnIncome(s, 1)).toBe(88);
  });
  it('prices buildings from the lot price, with event discounts', () => {
    const s = testState();
    expect(buildingCost(s, 9, 'townhouses')).toBe(50); expect(buildingCost(s, 40, 'skyscraper')).toBe(100);
    setEvent(s, 'buildingSubsidy'); expect(buildingCost(s, 33, 'factory')).toBe(60);
    expect(baseBuildingCost(s.board, 33, 'factory')).toBe(80);
  });
});
