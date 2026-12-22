import type { EventId, Zone } from './types';

export interface EventDef {
  id: EventId; name: string; text: string;
  rentMult?: Partial<Record<Zone | 'station', number>>;
  incomeMult?: number;          // industrial income
  buildCostMult?: number;
}

export const EVENTS: EventDef[] = [
  { id: 'housingBoom', name: 'Housing boom', text: 'Residential rent doubles.', rentMult: { res: 2 } },
  { id: 'housingGlut', name: 'Housing glut', text: 'Residential rent halves.', rentMult: { res: 0.5 } },
  { id: 'shoppingSeason', name: 'Shopping season', text: 'Mall rent rises by half.', rentMult: { mall: 1.5 } },
  { id: 'storeClosures', name: 'Store closures', text: 'Mall rent halves.', rentMult: { mall: 0.5 } },
  { id: 'industrialBoom', name: 'Industrial boom', text: 'Industrial income doubles.', incomeMult: 2 },
  { id: 'factoryStrike', name: 'Factory strike', text: 'Industrial rent and income stop.', rentMult: { ind: 0 }, incomeMult: 0 },
  { id: 'businessExpo', name: 'Business expo', text: 'Office rent rises by half.', rentMult: { off: 1.5 } },
  { id: 'remoteWork', name: 'Remote work', text: 'Office rent halves.', rentMult: { off: 0.5 } },
  { id: 'buildingSubsidy', name: 'Building subsidy', text: 'Buildings cost 25% less.', buildCostMult: 0.75 },
  { id: 'transitFestival', name: 'Transit festival', text: 'Station rent doubles.', rentMult: { station: 2 } },
];
