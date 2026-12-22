import { describe, it, expect } from 'vitest';
import type { Action, GameState } from '../../src/engine/types';
import { TUNING } from '../../src/engine/tuning';
import { IllegalAction, actorOf, afterLanding, applyAction, isLegal, newGame } from '../../src/engine/game';
import { forceDice, give, place, setEvent, testState } from '../../src/engine/testing';

const act = (s: GameState, a: Action) => applyAction(s, actorOf(s)!, a);
const texts = (s: GameState) => s.log.map(e => e.text);

describe('turn flow', () => {
  it('newGame is deterministic and seats the human first', () => {
    const g = newGame({ seed: 5, rivals: 2, length: 'medium' });
    expect(newGame({ seed: 5, rivals: 2, length: 'medium' })).toEqual(g);
    expect(g.players).toHaveLength(3); expect(g.players[0]).toMatchObject({ name: 'You', style: null, cash: 1500 });
    expect(new Set(g.players.slice(1).map(p => p.style)).size).toBe(2); expect(g.target).toBe(10000);
  });
  it('seats override gives an all-rival game with suffixed duplicates', () => {
    const g = newGame({ seed: 5, rivals: 3, length: 'short' }, { seats: ['hoarder', 'hoarder', 'builder', 'trader'] });
    expect(g.humanSeat).toBeNull(); expect(g.players.map(p => p.name)).toEqual(['The Hoarder', 'The Hoarder 2', 'The Builder', 'The Trader']);
  });
  it('passing GO pays $200 and counts a lap', () => {
    const s = testState(); place(s, 0, 44); forceDice(s, [2, 3]);
    const t = act(s, { type: 'roll' });
    expect(t.players[0]).toMatchObject({ position: 1, cash: 1700, lap: 1 }); expect(t.phase).toEqual({ kind: 'buy', spaceId: 1 });
  });
  it('offers a side when the roll enters a split', () => {
    const s = testState(); place(s, 0, 5); forceDice(s, [1, 2]);
    const t = act(s, { type: 'roll' });
    expect(t.phase).toMatchObject({ kind: 'chooseSide', split: 1, landing: { A: 8, B: 16 } });
    expect(act(t, { type: 'chooseSide', side: 'B' }).players[0]!.position).toBe(16);
  });
  it('Review Focus 1: crossing a whole split still offers a side and charges food courts on it', () => {
    const s = testState(); place(s, 0, 5); give(s, 1, 18, 'foodCourt', 1); forceDice(s, [6, 6]);
    const t = act(s, { type: 'roll' });
    expect(t.phase).toMatchObject({ kind: 'chooseSide', landing: { A: 25, B: 25 } });
    expect(act(t, { type: 'chooseSide', side: 'B' }).players[0]!.cash).toBe(1490);
    expect(act(t, { type: 'chooseSide', side: 'A' }).players[0]!.cash).toBe(1500);
  });
  it('no side choice inside a split', () => {
    const s = testState(); place(s, 0, 9); forceDice(s, [1, 3]);
    expect(act(s, { type: 'roll' }).players[0]!.position).toBe(13);
  });
  it('doubles give one extra roll only', () => {
    const s = testState(); place(s, 0, 10); give(s, 1, 12); give(s, 1, 14); forceDice(s, [1, 1], [1, 1]);
    const t = act(s, { type: 'roll' }); expect(t.phase).toEqual({ kind: 'roll' }); expect(t.turn.extraRollUsed).toBe(true);
    expect(act(t, { type: 'roll' }).phase).toEqual({ kind: 'manage' });
  });
  it('pays rent automatically when affordable', () => {
    const s = testState(); place(s, 0, 10); give(s, 1, 13, 'townhouses', 1); forceDice(s, [1, 2]);
    const t = act(s, { type: 'roll' });
    expect(t.players[0]!.cash).toBe(1460); expect(t.players[1]!.cash).toBe(1540); expect(t.phase).toEqual({ kind: 'manage' });
  });
  it('draws a city event for five rounds', () => {
    const s = testState(); place(s, 0, 1); forceDice(s, [1, 2]);
    const t = act(s, { type: 'roll' }); expect(t.event?.endsAfterRound).toBe(6);
  });
  it('expires events and counts rounds', () => {
    let s = testState(); setEvent(s, 'housingBoom'); s.event!.endsAfterRound = 1; s.phase = { kind: 'manage' };
    for (let i = 0; i < 4; i++) { s = act(s, { type: 'endTurn' }); s.phase = { kind: 'manage' }; }
    expect(s.round).toBe(2); expect(s.event).toBeNull(); expect(s.current).toBe(0);
  });
  it('pays industrial income at the start of the owner’s turn', () => {
    const s = testState(); give(s, 1, 33, 'workshop', 1); s.phase = { kind: 'manage' };
    expect(act(s, { type: 'endTurn' }).players[1]!.cash).toBe(1505);
  });
  it('rejects the wrong actor and the wrong phase', () => {
    const s = testState();
    expect(() => applyAction(s, 1, { type: 'roll' })).toThrow('not your turn');
    expect(() => applyAction(s, 0, { type: 'endTurn' })).toThrow(/phase/);
  });
  it('never mutates its input and stays JSON', () => {
    const s = testState(); place(s, 0, 10); forceDice(s, [1, 2]); const before = structuredClone(s);
    const t = act(s, { type: 'roll' }); expect(s).toEqual(before);
    expect(JSON.parse(JSON.stringify(t))).toEqual(t);
  });
});

describe('new game', () => {
  it('starts everyone on GO with the starting player to roll', () => {
    const g = newGame({ seed: 9, rivals: 3, length: 'long' });
    expect(new Set(g.players.map(p => p.style))).toEqual(new Set([null, 'hoarder', 'builder', 'trader']));
    expect(g.players.every(p => p.position === 0 && p.lap === 0 && !p.bankrupt)).toBe(true);
    expect(g).toMatchObject({ humanSeat: 0, round: 1, target: 14000, phase: { kind: 'roll' }, event: null });
    expect(g.current).toBe(g.startingPlayer);
    expect(JSON.parse(JSON.stringify(g))).toEqual(g);
  });
  it('rolls real dice from the seeded rng', () => {
    const g = newGame({ seed: 9, rivals: 1, length: 'short' });
    const t = act(g, { type: 'roll' });
    expect(t.turn.dice!.every(d => Number.isInteger(d) && d >= 1 && d <= 6)).toBe(true);
    expect(t.rng).not.toEqual(g.rng);
    expect(act(g, { type: 'roll' })).toEqual(t);
  });
});

describe('landing', () => {
  it('pays $200 for stopping on GO', () => {
    const s = testState(); place(s, 0, 45); forceDice(s, [1, 2]);
    const t = act(s, { type: 'roll' });
    expect(t.players[0]).toMatchObject({ position: 0, cash: 1700, lap: 1 }); expect(t.phase).toEqual({ kind: 'manage' });
  });
  it('credits GO before settling rent from the same move', () => {
    const s = testState(); place(s, 0, 47); s.players[0]!.cash = 0; give(s, 1, 3, 'townhouses', 1); forceDice(s, [1, 3]);
    const t = act(s, { type: 'roll' });
    expect(t.players[0]!.position).toBe(3); expect(t.players[0]!.cash).toBe(152); expect(t.phase).toEqual({ kind: 'manage' });
  });
  it('charges rent but no passing fee when landing on a food court', () => {
    const s = testState(); place(s, 0, 17); give(s, 1, 20, 'foodCourt', 1); forceDice(s, [1, 2]);
    expect(act(s, { type: 'roll' }).players[0]!.cash).toBe(1480);
  });
  it('takes no passing fee for your own food court or a bankrupt owner', () => {
    const s = testState(); place(s, 0, 17); give(s, 0, 18, 'foodCourt', 1); give(s, 1, 19, 'foodCourt', 1); s.players[1]!.bankrupt = true; forceDice(s, [1, 2]);
    expect(act(s, { type: 'roll' }).players[0]!.cash).toBe(1500);
  });
  it('charges passing fees by level in path order, then rent', () => {
    const s = testState(); place(s, 0, 17); give(s, 1, 18, 'foodCourt', 2); give(s, 2, 19, 'foodCourt', 1); give(s, 3, 20, 'townhouses', 1); forceDice(s, [1, 2]);
    const t = act(s, { type: 'roll' });
    expect(t.players.map(p => p.cash)).toEqual([1430, 1520, 1510, 1540]);
    expect(texts(t).slice(-3)).toEqual([
      'You paid $20 food court fee to The Hoarder.', 'You paid $10 food court fee to The Builder.', 'You paid $40 rent to The Trader.',
    ]);
  });
  it('pays what it can in order, then waits in the pay phase', () => {
    const s = testState(); place(s, 0, 17); s.players[0]!.cash = 45;
    give(s, 1, 18, 'foodCourt', 2); give(s, 2, 19, 'foodCourt', 1); give(s, 3, 20, 'townhouses', 1); forceDice(s, [1, 2]);
    const t = act(s, { type: 'roll' });
    expect(t.players.map(p => p.cash)).toEqual([15, 1520, 1510, 1500]);
    expect(t.payments).toEqual([{ from: 0, to: 3, amount: 40, reason: 'rent' }]);
    expect(t.phase).toEqual({ kind: 'pay', then: { kind: 'manage' } }); expect(actorOf(t)).toBe(0);
  });
  it('keeps the extra roll as the follow-up of an unaffordable rent', () => {
    const s = testState(); place(s, 0, 11); s.players[0]!.cash = 0; give(s, 1, 13, 'townhouses', 1); forceDice(s, [1, 1]);
    const t = act(s, { type: 'roll' });
    expect(t.phase).toEqual({ kind: 'pay', then: { kind: 'roll' } });
    expect(t.turn).toMatchObject({ pendingExtraRoll: false, extraRollUsed: true });
  });
  it('keeps the extra roll pending through an unaffordable fee and a purchase', () => {
    const s = testState(); place(s, 0, 17); s.players[0]!.cash = 5; give(s, 1, 18, 'foodCourt', 1); forceDice(s, [1, 1]);
    const t = act(s, { type: 'roll' });
    expect(t.phase).toEqual({ kind: 'pay', then: { kind: 'buy', spaceId: 19 } });
    expect(t.turn).toMatchObject({ pendingExtraRoll: true, extraRollUsed: false });
    afterLanding(t);
    expect(t.phase).toEqual({ kind: 'roll' }); expect(t.turn).toMatchObject({ pendingExtraRoll: false, extraRollUsed: true });
  });
  it('remembers doubles through a side choice', () => {
    const s = testState(); place(s, 0, 6); give(s, 1, 16); forceDice(s, [1, 1]);
    const t = act(act(s, { type: 'roll' }), { type: 'chooseSide', side: 'B' });
    expect(t.phase).toEqual({ kind: 'roll' }); expect(t.turn.extraRollUsed).toBe(true);
  });
  it('neither queues nor logs a zero rent', () => {
    const s = testState(); place(s, 0, 32); give(s, 1, 35, 'workshop', 1); setEvent(s, 'factoryStrike'); s.players[0]!.cash = 0; forceDice(s, [1, 2]);
    const t = act(s, { type: 'roll' });
    expect(t.phase).toEqual({ kind: 'manage' }); expect(t.payments).toEqual([]); expect(texts(t).join()).not.toContain('paid');
  });
  it('charges nothing on a mortgaged space or your own', () => {
    const s = testState(); place(s, 0, 10); give(s, 1, 13); s.holdings[13]!.mortgaged = true; forceDice(s, [1, 2]);
    expect(act(s, { type: 'roll' })).toMatchObject({ phase: { kind: 'manage' }, players: [{ cash: 1500 }, {}, {}, {}] });
    give(s, 0, 13);
    expect(act(s, { type: 'roll' })).toMatchObject({ phase: { kind: 'manage' }, players: [{ cash: 1500 }, {}, {}, {}] });
  });
  it('replaces the active event with the new draw', () => {
    const s = testState(); s.round = 3; s.event = { id: 'housingBoom', endsAfterRound: 4 }; place(s, 0, 1); forceDice(s, [1, 2]);
    expect(act(s, { type: 'roll' }).event!.endsAfterRound).toBe(8);
  });
});

describe('next turn', () => {
  const managing = () => { const s = testState(); s.phase = { kind: 'manage' }; return s; };
  it('resets the turn state', () => {
    const s = managing(); s.turn = { dice: [2, 2], extraRollUsed: true, pendingExtraRoll: false, buildsUsed: 1 };
    const t = act(s, { type: 'endTurn' });
    expect(t.turn).toEqual({ dice: null, extraRollUsed: false, pendingExtraRoll: false, buildsUsed: 0 }); expect(t.phase).toEqual({ kind: 'roll' });
  });
  it('still advances the round when the starting player is bankrupt', () => {
    const s = managing(); s.startingPlayer = 1; s.players[1]!.bankrupt = true;
    const t = act(s, { type: 'endTurn' });
    expect(t.current).toBe(2); expect(t.round).toBe(2);
    t.phase = { kind: 'manage' };
    expect(act(t, { type: 'endTurn' }).round).toBe(2);
  });
  it('expires an event before paying income', () => {
    const s = managing(); s.current = 3; give(s, 0, 33, 'workshop', 1); s.event = { id: 'industrialBoom', endsAfterRound: 1 };
    expect(act(s, { type: 'endTurn' }).players[0]!.cash).toBe(1505);
    s.event.endsAfterRound = 2;
    expect(act(s, { type: 'endTurn' }).players[0]!.cash).toBe(1510);
  });
});

describe('actors and legality', () => {
  it('names the actor in auctions and trades', () => {
    const s = testState(); s.phase = { kind: 'auction', spaceId: 9, bidders: [2, 3, 0], bids: { 2: 0 } };
    expect(actorOf(s)).toBe(3);
    s.phase = { kind: 'trade', offer: { from: 0, to: 2, giveCash: 1, giveSpaces: [], getCash: 0, getSpaces: [] }, resume: { kind: 'manage' } };
    expect(actorOf(s)).toBe(2);
  });
  it('allows nothing once the game is over', () => {
    const s = testState(); s.phase = { kind: 'over', winner: 0, reason: 'target' };
    expect(actorOf(s)).toBeNull(); expect(isLegal(s, 0, { type: 'roll' })).toBe('game over');
  });
  it('throws IllegalAction with the reason', () => {
    const s = testState();
    expect(isLegal(s, 0, { type: 'roll' })).toBeNull(); expect(isLegal(s, 0, { type: 'chooseSide', side: 'A' })).toMatch(/phase/);
    expect(() => applyAction(s, 2, { type: 'roll' })).toThrow(IllegalAction);
  });
});

describe('log', () => {
  it('keeps only the latest entries', () => {
    const s = testState(); s.log = Array.from({ length: TUNING.logLimit }, (_, i) => ({ round: 1, player: null, text: `old ${i}` }));
    place(s, 0, 10); give(s, 1, 13, 'townhouses', 1); forceDice(s, [1, 2]);
    const t = act(s, { type: 'roll' });
    expect(t.log).toHaveLength(TUNING.logLimit); expect(texts(t)).not.toContain('old 0');
    expect(t.log.at(-1)).toEqual({ round: 1, player: 0, text: 'You paid $40 rent to The Hoarder.' });
  });
});
