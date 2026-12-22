import type { BuildingId, Zone } from './types';

export type NeighbourMatch = { zone: Zone } | 'anyBuilding' | 'stationOrMall';
export type Effect =
  | { kind: 'selfPerNeighbour'; pct: number; match: NeighbourMatch } // + pct × own level for each matching neighbour
  | { kind: 'selfPerCity'; pct: number; zone: Zone }                  // + pct × own level for each counting building of zone in the city
  | { kind: 'neighbourRent'; pct: number; target: 'all' | 'nonIndustrial' } // adds pct × own level to each neighbouring lot (negative = penalty)
  | { kind: 'cancelFactoryPenalty' }                                  // neighbours of this building ignore factory penalties
  | { kind: 'ignoreBuildingBonuses' }                                 // this lot ignores positive neighbourRent from buildings
  | { kind: 'incomePerCity'; amount: number; zone: Zone }             // + amount × own level per counting building of zone, per turn
  | { kind: 'passingFee'; amount: number };                           // amount × level from each other player passing without stopping
export interface BuildingDef {
  id: BuildingId; zone: Zone; name: string; description: string;
  costMult: number;                       // cost per level = round(lot price × costMult)
  rentFactor: [number, number, number];   // levels 1..3
  income: number;                         // $ per level per turn
  countsAsZone: boolean;                  // false only for park
  effects: Effect[];
}

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  townhouses: { id: 'townhouses', zone: 'res', name: 'Townhouses', description: 'Steady, modest rent. No conditions.', costMult: 0.5, rentFactor: [4, 10, 20], income: 0, countsAsZone: true, effects: [] },
  apartments: { id: 'apartments', zone: 'res', name: 'Apartments', description: 'Modest rent, +10% for each neighbouring residential building.', costMult: 0.5, rentFactor: [4, 8, 16], income: 0, countsAsZone: true, effects: [{ kind: 'selfPerNeighbour', pct: 0.10, match: { zone: 'res' } }] },
  condo: { id: 'condo', zone: 'res', name: 'Condo tower', description: 'Highest residential rent.', costMult: 0.8, rentFactor: [5, 15, 30], income: 0, countsAsZone: true, effects: [] },
  park: { id: 'park', zone: 'res', name: 'Park', description: 'Charges no rent. Neighbouring lots get +15%.', costMult: 0.4, rentFactor: [0, 0, 0], income: 0, countsAsZone: false, effects: [{ kind: 'neighbourRent', pct: 0.15, target: 'all' }] },
  cornerShops: { id: 'cornerShops', zone: 'mall', name: 'Corner shops', description: 'Good rent, +10% for each neighbouring residential building.', costMult: 0.5, rentFactor: [4, 10, 20], income: 0, countsAsZone: true, effects: [{ kind: 'selfPerNeighbour', pct: 0.10, match: { zone: 'res' } }] },
  shoppingMall: { id: 'shoppingMall', zone: 'mall', name: 'Shopping mall', description: 'High rent, +10% for each neighbour with any building.', costMult: 0.8, rentFactor: [5, 13, 26], income: 0, countsAsZone: true, effects: [{ kind: 'selfPerNeighbour', pct: 0.10, match: 'anyBuilding' }] },
  cinema: { id: 'cinema', zone: 'mall', name: 'Cinema', description: 'Good rent, +2% for each residential building in the whole city.', costMult: 0.8, rentFactor: [4, 10, 20], income: 0, countsAsZone: true, effects: [{ kind: 'selfPerCity', pct: 0.02, zone: 'res' }] },
  foodCourt: { id: 'foodCourt', zone: 'mall', name: 'Food court', description: 'Low rent, plus $10 from every rival who passes without stopping.', costMult: 0.4, rentFactor: [2, 5, 10], income: 0, countsAsZone: true, effects: [{ kind: 'passingFee', amount: 10 }] },
  workshop: { id: 'workshop', zone: 'ind', name: 'Workshop', description: 'Small per-turn income. Low rent.', costMult: 0.5, rentFactor: [1, 3, 6], income: 5, countsAsZone: true, effects: [] },
  factory: { id: 'factory', zone: 'ind', name: 'Factory', description: 'Large per-turn income. Low rent. Neighbouring non-industrial lots get -15%.', costMult: 0.8, rentFactor: [1, 3, 6], income: 7, countsAsZone: true, effects: [{ kind: 'neighbourRent', pct: -0.15, target: 'nonIndustrial' }] },
  warehouse: { id: 'warehouse', zone: 'ind', name: 'Warehouse', description: 'Per-turn income that grows with the number of mall buildings in the city. Low rent.', costMult: 0.7, rentFactor: [1, 3, 6], income: 3, countsAsZone: true, effects: [{ kind: 'incomePerCity', amount: 1, zone: 'mall' }] },
  recycling: { id: 'recycling', zone: 'ind', name: 'Recycling plant', description: 'Small per-turn income. Cancels factory penalties on its neighbours. Low rent.', costMult: 0.4, rentFactor: [1, 3, 6], income: 3, countsAsZone: true, effects: [{ kind: 'cancelFactoryPenalty' }] },
  smallOffice: { id: 'smallOffice', zone: 'off', name: 'Small office', description: 'High rent. No conditions.', costMult: 0.5, rentFactor: [4, 10, 20], income: 0, countsAsZone: true, effects: [] },
  businessPark: { id: 'businessPark', zone: 'off', name: 'Business park', description: 'High rent, +10% for each neighbouring office building.', costMult: 0.7, rentFactor: [4, 10, 20], income: 0, countsAsZone: true, effects: [{ kind: 'selfPerNeighbour', pct: 0.10, match: { zone: 'off' } }] },
  skyscraper: { id: 'skyscraper', zone: 'off', name: 'Skyscraper', description: 'Highest basic rent in the game. No bonuses from neighbouring buildings.', costMult: 1.0, rentFactor: [6, 18, 36], income: 0, countsAsZone: true, effects: [{ kind: 'ignoreBuildingBonuses' }] },
  hotel: { id: 'hotel', zone: 'off', name: 'Hotel', description: 'High rent, +15% for each neighbouring station or mall building.', costMult: 0.8, rentFactor: [5, 12, 24], income: 0, countsAsZone: true, effects: [{ kind: 'selfPerNeighbour', pct: 0.15, match: 'stationOrMall' }] },
};

export const BUILDINGS_BY_ZONE: Record<Zone, BuildingId[]> = {
  res: ['townhouses', 'apartments', 'condo', 'park'],
  mall: ['cornerShops', 'shoppingMall', 'cinema', 'foodCourt'],
  ind: ['workshop', 'factory', 'warehouse', 'recycling'],
  off: ['smallOffice', 'businessPark', 'skyscraper', 'hotel'],
};
