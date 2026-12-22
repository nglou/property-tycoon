import { it, expect } from 'vitest';
import { BUILDINGS, BUILDINGS_BY_ZONE } from '../../src/engine/buildings';
import { EVENTS } from '../../src/engine/events';
import { DISTRICT_NAMES } from '../../src/engine/names';

it('has 16 buildings, four per zone', () => {
  expect(Object.keys(BUILDINGS)).toHaveLength(16);
  for (const z of ['res', 'mall', 'ind', 'off'] as const) {
    expect(BUILDINGS_BY_ZONE[z]).toHaveLength(4);
    for (const id of BUILDINGS_BY_ZONE[z]) expect(BUILDINGS[id].zone).toBe(z);
  }
});
it('only the park does not count as its zone', () => {
  expect(Object.values(BUILDINGS).filter(b => !b.countsAsZone).map(b => b.id)).toEqual(['park']);
});
it('has 10 events and each zone has one that helps and one that hurts', () => {
  expect(EVENTS).toHaveLength(10);
  for (const z of ['res', 'mall', 'ind', 'off'] as const) {
    const effect = (e: (typeof EVENTS)[number]) => (e.rentMult?.[z] ?? 1) * (z === 'ind' ? e.incomeMult ?? 1 : 1);
    expect(EVENTS.filter(e => effect(e) > 1)).toHaveLength(1);
    expect(EVENTS.filter(e => effect(e) < 1)).toHaveLength(1);
  }
});
it('has enough distinct district names', () => {
  for (const names of Object.values(DISTRICT_NAMES)) expect(new Set(names).size).toBe(6);
});
