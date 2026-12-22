import { describe, expect, it } from 'vitest';
import { decide } from '../../src/ai/decide';
import { STYLE_WEIGHTS } from '../../src/ai/styles';
import { viewFor } from '../../src/ai/view';
import { actorOf, applyAction, newGame } from '../../src/engine/game';
import { encodeSetup, type GameSetup } from '../../src/engine/setup';
import type { BuildingId, GameState } from '../../src/engine/types';
import { netWorth } from '../../src/engine/worth';
import { playGame, type SeatSpec } from '../../src/sim/play';

const seats: SeatSpec[] = [{ style: 'hoarder' }, { style: 'builder' }, { style: 'trader' }, { style: 'builder' }];
const builtIds = (builds: Partial<Record<BuildingId, number>>): BuildingId[] => Object.keys(builds) as BuildingId[];

/** Plays the game out by hand, reading builds, holdings and leaders off the states rather than the actions. */
function replay(setup: GameSetup, maxRounds: number, specs: SeatSpec[] = seats) {
  let s = newGame(setup, { seats: specs.map(seat => seat.style) });
  const held = new Set<string>(); // every zone ever owned, with stations as 'station'
  const builds: Partial<Record<BuildingId, number>> = {};
  const endOfRound: GameState[] = [];
  while (s.phase.kind !== 'over' && s.round <= maxRounds) {
    const actor = actorOf(s)!;
    const { style, onlyZone } = specs[actor]!;
    const weights = onlyZone === undefined ? STYLE_WEIGHTS[style] : { ...STYLE_WEIGHTS[style], onlyZone };
    const next = applyAction(s, actor, decide(viewFor(s, actor), actor, weights));
    next.holdings.forEach(({ owner }, id) => {
      if (owner !== null) held.add(next.board.spaces[id]!.zone ?? next.board.spaces[id]!.kind);
    });
    next.holdings.forEach(({ building, level }, id) => {
      if (level === 1 && s.holdings[id]!.level === 0) builds[building!] = (builds[building!] ?? 0) + 1;
    });
    if (next.round > s.round) endOfRound[s.round] = next;
    s = next;
  }
  const rounds = Math.min(s.round, maxRounds);
  const half = endOfRound[Math.floor(rounds / 2)];
  let leader: number | null = null;
  for (const { id, bankrupt } of half?.players ?? []) {
    if (!bankrupt && (leader === null || netWorth(half!, id) > netWorth(half!, leader))) leader = id;
  }
  return { result: { rounds, leaderAtHalf: leader, builds }, held };
}

describe('playGame', () => {
  it('plays 20 seeded games to an end without illegal actions', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = playGame({ seed, rivals: 3, length: 'medium' }, seats);
      expect(r.rounds).toBeGreaterThan(5);
      expect(r.reason === 'timeout' ? r.winner === null : r.winner !== null).toBe(true);
    }
  }, 120_000);

  it('is reproducible', () => {
    expect(playGame({ seed: 7, rivals: 3, length: 'short' }, seats)).toEqual(playGame({ seed: 7, rivals: 3, length: 'short' }, seats));
  }, 60_000);

  it('records builds and the halfway leader', () => {
    const r = playGame({ seed: 3, rivals: 3, length: 'medium' }, seats);
    expect(Object.values(r.builds).reduce((a, b) => a + b!, 0)).toBeGreaterThan(0);
    if (r.reason !== 'timeout') expect(r.leaderAtHalf).not.toBeNull();
  }, 60_000);

  it('records the setup code, the seats and the available buildings', () => {
    const setup: GameSetup = { seed: 5, rivals: 3, length: 'short' };
    const r = playGame(setup, seats, { maxRounds: 2 });
    expect(r.setupCode).toBe(encodeSetup(setup));
    expect(r.seats).toEqual(seats);
    expect(r.available).toEqual(newGame(setup, { seats: seats.map(seat => seat.style) }).board.available);
  });

  it('stops after maxRounds with no winner', () => {
    const r = playGame({ seed: 1, rivals: 3, length: 'long' }, seats, { maxRounds: 4 });
    expect(r).toMatchObject({ reason: 'timeout', winner: null, rounds: 4 });
    expect(r.leaderAtHalf).not.toBeNull();
  });

  it('has no halfway leader when only one round is played', () => {
    expect(playGame({ seed: 1, rivals: 3, length: 'long' }, seats, { maxRounds: 1 }).leaderAtHalf).toBeNull();
  });

  it('does not mutate its inputs', () => {
    const setup = Object.freeze<GameSetup>({ seed: 2, rivals: 3, length: 'short' });
    const frozen = Object.freeze(seats.map(seat => Object.freeze({ ...seat }))) as SeatSpec[];
    const r = playGame(setup, frozen, { maxRounds: 10 });
    expect(frozen).toEqual(seats);
    expect(r.seats[0]).not.toBe(frozen[0]);
  });

  it('keeps a zone-focused seat off the other three zones', () => {
    const setup: GameSetup = { seed: 3, rivals: 3, length: 'medium' };
    const focused: SeatSpec[] = seats.map(seat => ({ ...seat, onlyZone: 'res' }));
    const { result, held } = replay(setup, 40, focused);
    expect(playGame(setup, focused, { maxRounds: 40 })).toMatchObject(result);
    expect([...held].sort()).toEqual(['mixed', 'res', 'station']);
    expect(replay(setup, 40).held.size).toBeGreaterThan(3);
  }, 60_000);

  it('records the same builds and halfway leader as a replay of the game', () => {
    const setup: GameSetup = { seed: 3, rivals: 3, length: 'short' };
    const expected = replay(setup, 40).result;
    expect(builtIds(expected.builds).length).toBeGreaterThan(0);
    expect(playGame(setup, seats, { maxRounds: 40 })).toMatchObject(expected);
  }, 60_000);
});

describe('playGame seat count', () => {
  it('refuses seats that do not match the setup', () => {
    expect(() => playGame({ seed: 1, rivals: 2, length: 'short' }, seats)).toThrow(/seats/);
  });
});
