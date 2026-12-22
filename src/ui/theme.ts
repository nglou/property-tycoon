import type { PlayerState, Style, Zone } from '../engine/types';

// Colours come from the board mockup in docs/superpowers/specs.
type ZoneKey = Zone | 'mixed';

export const ZONE_NAMES: Record<ZoneKey, string> = {
  res: 'Residential', mall: 'Malls', ind: 'Industrial', off: 'Offices', mixed: 'Mixed use',
};

export const ZONE_COLOURS: Record<ZoneKey, { fill: string; edge: string; bld: string }> = {
  res: { fill: '#cfe8c9', edge: '#6aa35f', bld: '#4f8f45' },
  mall: { fill: '#f8cfdc', edge: '#cc6a8c', bld: '#b84871' },
  ind: { fill: '#f6dda6', edge: '#c08f2c', bld: '#a87413' },
  off: { fill: '#c6dcf5', edge: '#5a8cc4', bld: '#346ba8' },
  mixed: { fill: '#efe6d2', edge: '#b9a67c', bld: '#a58b54' },
};

const HUMAN_COLOUR = '#d62839';
const STYLE_COLOURS: Record<Style, string> = { hoarder: '#5b3fa0', builder: '#0b7a75', trader: '#c65d00' };

export function playerColour(player: PlayerState): string {
  return player.style === null ? HUMAN_COLOUR : STYLE_COLOURS[player.style];
}

export function money(n: number): string {
  return `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US')}`;
}
