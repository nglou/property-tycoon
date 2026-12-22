import type { Style, Zone } from './types';

export const DISTRICT_NAMES: Record<Zone | 'mixed', string[]> = {
  res: ['Willow Close', 'Maple Row', 'Birch Lane', 'Rowan Gardens', 'Hazel Court', 'Linden Walk'],
  mall: ['Market Square', 'Arcade Row', 'Bazaar Street', 'Galleria Way', 'The Promenade', 'Exchange Place'],
  ind: ['Foundry Road', 'Dockside', 'Mill Lane', 'Ironworks Way', 'Canal Yard', 'Kiln Street'],
  off: ['Tower Plaza', 'Commerce Street', 'Capitol Avenue', 'Meridian Square', 'Summit Row', 'Charter Lane'],
  mixed: ['Old Town', 'Riverside', 'Station Quarter', 'High Street', 'Harbour Front', 'Clock Lane'],
};

export const STATION_NAMES = ['North Station', 'East Station', 'South Station', 'West Station'];
export const EVENT_SPACE_NAME = 'City Hall';

export const HUMAN_NAME = 'You';
export const RIVAL_NAMES: Record<Style, string> = { hoarder: 'The Hoarder', builder: 'The Builder', trader: 'The Trader' };
