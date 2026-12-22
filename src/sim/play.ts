/** Plays one rival-only game from start to finish and records what happened. */
import type { BuildingId, GameState, PlayerId, Style, Zone } from '../engine/types';
import type { GameSetup } from '../engine/setup';
import { decide } from '../ai/decide';
import { STYLE_WEIGHTS } from '../ai/styles';
import { viewFor } from '../ai/view';
import { actorOf, applyAction, newGame } from '../engine/game';
import { encodeSetup } from '../engine/setup';
import { netWorth } from '../engine/worth';

/** More actions than this inside one turn means a rival is going round in circles. */
const TURN_ACTION_LIMIT = 500;

export interface SeatSpec { style: Style; onlyZone?: Zone }
export interface GameRecord {
  setupCode: string; seats: SeatSpec[];
  winner: number | null; reason: 'target' | 'lastStanding' | 'timeout';
  rounds: number; leaderAtHalf: number | null;        // seat with the highest net worth at the end of round floor(rounds/2)
  builds: Partial<Record<BuildingId, number>>;         // level-1 placements during the game
  available: BuildingId[];
}

/** The richest player still in the game, the lowest seat winning a tie. */
function leaderOf(s: GameState): PlayerId {
  return s.players
    .filter(player => !player.bankrupt)
    .map(player => player.id)
    .reduce((best, id) => (netWorth(s, id) > netWorth(s, best) ? id : best));
}

export function playGame(setup: GameSetup, seats: SeatSpec[], opts?: { maxRounds?: number }): GameRecord {
  // The setup code records only the rival count, so it must match the seats.
  if (seats.length !== setup.rivals + 1) throw new Error(`${seats.length} seats for ${setup.rivals} rivals`);
  const maxRounds = opts?.maxRounds ?? 200;
  const setupCode = encodeSetup(setup);
  const weights = seats.map(({ style, onlyZone }) =>
    (onlyZone === undefined ? STYLE_WEIGHTS[style] : { ...STYLE_WEIGHTS[style], onlyZone }));
  const builds: GameRecord['builds'] = {};
  const leaders: PlayerId[] = []; // by the round they ended
  let turnActions = 0;
  let s = newGame(setup, { seats: seats.map(seat => seat.style) });

  while (s.phase.kind !== 'over' && s.round <= maxRounds) {
    const actor = actorOf(s)!;
    const action = decide(viewFor(s, actor), actor, weights[actor]!);
    if (action.type === 'build' && s.holdings[action.spaceId]!.building === null) {
      builds[action.building] = (builds[action.building] ?? 0) + 1;
    }
    const next = applyAction(s, actor, action);
    if (++turnActions > TURN_ACTION_LIMIT) throw new Error('stuck: ' + setupCode);
    if (next.current !== s.current) turnActions = 0;
    if (next.round > s.round) leaders[s.round] = leaderOf(next);
    s = next;
  }

  const { phase } = s;
  const rounds = Math.min(s.round, maxRounds);
  return {
    setupCode,
    seats: seats.map(seat => ({ ...seat })),
    winner: phase.kind === 'over' ? phase.winner : null,
    // A game with no human can't end in `humanBankrupt`.
    reason: phase.kind === 'over' ? phase.reason as 'target' | 'lastStanding' : 'timeout',
    rounds,
    leaderAtHalf: leaders[Math.floor(rounds / 2)] ?? null,
    builds,
    available: [...s.board.available],
  };
}
