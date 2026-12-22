import { describe, it, expect } from 'vitest';
import { liquidationValue, netWorth, unmortgageCost } from '../../src/engine/worth';
import { give, setEvent, testState } from '../../src/engine/testing';

describe('worth', () => {
  it('counts cash, list prices (half if mortgaged) and full building cost', () => {
    const s = testState(); s.players[1]!.cash = 1000;
    give(s, 1, 9, 'townhouses', 2); give(s, 1, 2); s.holdings[2]!.mortgaged = true;
    expect(netWorth(s, 1)).toBe(1000 + 100 + 100 + 100);
  });
  it('liquidation sells every level, then mortgages', () => {
    const s = testState(); give(s, 1, 9, 'townhouses', 2); give(s, 1, 2);
    expect(liquidationValue(s, 1)).toBe(25 * 2 + 50 + 100);
  });
  it('ignores building discounts and adds nothing for mortgaged spaces', () => {
    const s = testState(); setEvent(s, 'buildingSubsidy');
    give(s, 1, 9, 'townhouses', 2); give(s, 1, 2); s.holdings[2]!.mortgaged = true;
    expect(netWorth(s, 1)).toBe(1500 + 100 + 100 + 100);
    expect(liquidationValue(s, 1)).toBe(25 * 2 + 50);
  });
  it('charges the mortgage plus 10% interest to unmortgage, rounded up', () => {
    expect(unmortgageCost(100)).toBe(55); // 50 + 5
    expect(unmortgageCost(130)).toBe(72); // 65 + 6.5
    expect(unmortgageCost(200)).toBe(110); // exact, with no floating point excess
  });
});
