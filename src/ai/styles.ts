import type { GameState, PlayerId, Style, Zone } from '../engine/types';

export interface Weights {
  horizon: number;      // rounds of future income counted
  setBonus: number;     // $ per whole district held
  nearSetBonus: number; // $ per district missing exactly one lot, that lot not held by anyone else
  splitBonus: number;   // $ per split position where both sides (8+p and 16+p, or 32+p and 40+p) are held
  reserveMult: number;  // reserve = reserveMult × highest rentFor among opponents' spaces
  riskPenalty: number;  // score lost per $ of cash below the reserve
  buyMargin: number;    // buy only if the score gain exceeds this
  bidShade: number;     // max bid = value × bidShade
  envy: number;         // weight on a trade partner's gain
  proposeEvery: 'lap' | 'setOnly';
  tradeMargin: number;  // minimum own gain to propose or accept
  onlyZone?: Zone;      // zone-focus test bot: buys and bids only on lots of this zone
}

export const STYLE_WEIGHTS: Record<Style, Weights> = {
  hoarder: { horizon: 16, setBonus: 400, nearSetBonus: 100, splitBonus: 120, reserveMult: 0.5, riskPenalty: 0.5, buyMargin: -40, bidShade: 1.0, envy: 0.5, proposeEvery: 'setOnly', tradeMargin: 50 },
  builder: { horizon: 20, setBonus: 300, nearSetBonus: 60, splitBonus: 60, reserveMult: 1.0, riskPenalty: 1.0, buyMargin: 20, bidShade: 0.9, envy: 0.5, proposeEvery: 'setOnly', tradeMargin: 50 },
  trader: { horizon: 12, setBonus: 300, nearSetBonus: 80, splitBonus: 60, reserveMult: 1.5, riskPenalty: 1.2, buyMargin: 0, bidShade: 0.8, envy: 0.7, proposeEvery: 'lap', tradeMargin: 30 },
};

export const NEUTRAL_WEIGHTS: Weights = {
  horizon: 15, setBonus: 300, nearSetBonus: 80, splitBonus: 80, reserveMult: 1.0, riskPenalty: 1.0, buyMargin: 0, bidShade: 0.9, envy: 0.5, proposeEvery: 'setOnly', tradeMargin: 40,
};

/** The player's style weights; the human, who has no style, is judged neutrally. */
export function weightsFor(s: GameState, p: PlayerId): Weights {
  const { style } = s.players[p]!;
  return style === null ? NEUTRAL_WEIGHTS : STYLE_WEIGHTS[style];
}
