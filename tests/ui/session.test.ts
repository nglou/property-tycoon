import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decide } from '../../src/ai/decide';
import { actorOf, applyAction } from '../../src/engine/game';
import { forceDice, give, place, testState } from '../../src/engine/testing';
import type { Action, GameState } from '../../src/engine/types';
import { createSession, type Clock, type Session } from '../../src/ui/session';
import type { SaveFile } from '../../src/ui/storage';

vi.mock('../../src/ai/decide', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/ai/decide')>();
  return { decide: vi.fn(actual.decide) };
});

beforeEach(() => { vi.mocked(decide).mockClear(); });

/** Time moves only when a test says so. */
function fakeClock() {
  let time = 0;
  let pending: { at: number; run: () => void }[] = [];
  const delays: number[] = [];
  const clock: Clock = {
    now: () => time,
    after(ms, run) {
      const call = { at: time + ms, run };
      pending.push(call);
      delays.push(ms);
      return () => { pending = pending.filter(other => other !== call); };
    },
  };
  /** Fires the earliest scheduled call. */
  const step = (): void => {
    const call = [...pending].sort((a, b) => a.at - b.at)[0];
    if (!call) return;
    pending = pending.filter(other => other !== call);
    time = Math.max(time, call.at);
    call.run();
  };
  const run = (): void => {
    for (let i = 0; pending.length > 0; i++) {
      if (i === 1000) throw new Error('the clock never ran out of calls');
      step();
    }
  };
  return { ...clock, step, run, delays, tick: (ms: number) => { time += ms; }, pending: () => pending.length };
}

function start(state: GameState, opts: { playedMs?: number; saves?: boolean } = {}) {
  const clock = fakeClock();
  const saved: SaveFile[] = [];
  const session = createSession(
    { format: 1, state, playedMs: opts.playedMs ?? 0 },
    { clock, save: file => { saved.push(file); return opts.saves ?? true; } },
  );
  return { session, clock, saved, last: () => saved.at(-1)! };
}

/** Seat 0 to roll, landing on the empty lot 3. */
function humanToRoll(): GameState {
  const s = testState();
  forceDice(s, [1, 2]);
  return s;
}

function rivalToRoll(): GameState {
  const s = testState();
  s.current = 1;
  return s;
}

describe('createSession', () => {
  it('applies a legal action, saves it and tells its subscribers', () => {
    const state = humanToRoll();
    const { session, saved, last } = start(state);
    const listener = vi.fn();
    session.subscribe(listener);
    const before = session.snapshot();
    expect(session.snapshot()).toBe(before);

    expect(session.act({ type: 'roll' })).toBeNull();

    expect(saved).toHaveLength(1);
    expect(last()).toEqual({ format: 1, state: applyAction(state, 0, { type: 'roll' }), playedMs: 0 });
    expect(listener).toHaveBeenCalledTimes(1);
    const after = session.snapshot();
    expect(after).not.toBe(before);
    expect(session.snapshot()).toBe(after);
    expect(after.view.phase).toEqual({ kind: 'buy', spaceId: 3 });
    expect(after).toMatchObject({ yourMove: true, saving: true, error: null, reply: null });
  });

  it('stops telling a subscriber that has left', () => {
    const { session } = start(humanToRoll());
    const listener = vi.fn();
    const leave = session.subscribe(listener);
    leave();
    session.act({ type: 'roll' });
    expect(listener).not.toHaveBeenCalled();
  });

  it('returns the refusal and changes nothing for an illegal action', () => {
    const { session, saved } = start(testState());
    const listener = vi.fn();
    session.subscribe(listener);
    const before = session.snapshot();

    expect(session.act({ type: 'buy' })).toBe("You can't do that right now.");

    expect(session.snapshot()).toBe(before);
    expect(saved).toHaveLength(0);
    expect(listener).not.toHaveBeenCalled();
  });

  it('plays the rivals until the human must decide', () => {
    const { session, clock, saved, last } = start(rivalToRoll());
    expect(session.snapshot().yourMove).toBe(false);
    expect(saved).toHaveLength(0);

    clock.run();

    expect(session.snapshot().yourMove).toBe(true);
    expect(actorOf(last().state)).toBe(0);
    expect(saved.length).toBeGreaterThan(1);
    expect(clock.delays).toEqual(saved.map(() => 400));
    // Rivals' actions count as play too: every gap after the first action.
    expect(last().playedMs).toBe((saved.length - 1) * 400);
  });

  it('lets a rival decide on its own view only', () => {
    const { clock } = start(rivalToRoll());
    clock.run();
    expect(vi.mocked(decide).mock.calls.length).toBeGreaterThan(0);
    for (const [view, seat] of vi.mocked(decide).mock.calls) {
      expect(seat).not.toBe(0);
      expect(view.rng).toEqual({ s: 0 });
      expect(view.setup.seed).toBe(0);
    }
  });

  it('refuses the human while a rival is acting', () => {
    const { session, saved } = start(rivalToRoll());
    const before = session.snapshot();
    expect(session.act({ type: 'roll' })).toBe("It isn't your turn.");
    expect(session.snapshot()).toBe(before);
    expect(saved).toHaveLength(0);
  });

  it('hides sealed bids and the dice state', () => {
    const s = testState();
    s.phase = { kind: 'auction', spaceId: 1, bidders: [0, 1, 2, 3], bids: { 1: 60 } };
    forceDice(s, [6, 6]);
    const { view } = start(s).session.snapshot();
    expect(view.phase.kind).toBe('auction');
    expect(view.phase.kind === 'auction' && view.phase.bids).toEqual({});
    expect(view.rng.s).toBe(0);
    expect(view.setup.seed).toBe(0);
    expect(view.forcedDice).toBeUndefined();
  });

  it('reports a rival answer to your offer', () => {
    const s = testState();
    give(s, 1, 3);
    forceDice(s, [1, 2]);
    const { session, clock } = start(s);
    const offer = { from: 0, to: 1, giveCash: 1, giveSpaces: [], getCash: 0, getSpaces: [3] };

    expect(session.act({ type: 'proposeTrade', offer })).toBeNull();
    expect(session.snapshot().reply).toBeNull();
    clock.run();
    const reply = { from: 1, accepted: false, text: "That isn't worth it to me." };
    expect(session.snapshot().reply).toEqual(reply);

    session.act({ type: 'buy' }); // refused, so the answer stays
    expect(session.snapshot().reply).toEqual(reply);
    expect(session.act({ type: 'roll' })).toBeNull();
    expect(session.snapshot().reply).toBeNull();
  });

  it('counts at most two minutes between actions as play', () => {
    const { session, clock, last } = start(humanToRoll());
    clock.tick(5_000); // before the first action, which counts nothing
    session.act({ type: 'roll' });
    clock.tick(30_000);
    session.act({ type: 'buy' });
    clock.tick(600_000);
    session.act({ type: 'endTurn' });
    expect(session.snapshot().playedMs).toBe(150_000);
    expect(last().playedMs).toBe(150_000);
  });

  it('does not count the time the page was closed', () => {
    const { session, clock } = start(humanToRoll(), { playedMs: 150_000 });
    clock.tick(3_600_000);
    session.act({ type: 'roll' });
    expect(session.snapshot().playedMs).toBe(150_000);
  });

  it('keeps going when saving fails', () => {
    const { session, clock } = start(humanToRoll(), { saves: false });
    expect(session.act({ type: 'roll' })).toBeNull();
    expect(session.snapshot().saving).toBe(false);
    expect(session.act({ type: 'buy' })).toBeNull();
    expect(session.act({ type: 'endTurn' })).toBeNull();
    clock.run();
    expect(session.snapshot().yourMove).toBe(true);
  });

  it('stops cleanly when a rival fails', () => {
    vi.mocked(decide).mockImplementationOnce(() => { throw new Error('boom'); });
    const { session, clock, saved } = start(rivalToRoll());
    const listener = vi.fn();
    session.subscribe(listener);
    const { view } = session.snapshot();

    clock.run();

    expect(session.snapshot().error).toBe("A rival got stuck, so this game can't go on. Setup code: M3-000001.");
    expect(session.snapshot().view).toEqual(view);
    expect(session.snapshot().yourMove).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(clock.pending()).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it('stop() cancels the next rival action', () => {
    const { session, clock, saved } = start(rivalToRoll());
    expect(clock.pending()).toBe(1);
    session.stop();
    expect(clock.pending()).toBe(0);
    clock.run();
    expect(saved).toHaveLength(0);
  });
});

/** A simple, repeatable way to answer whatever the human is asked. */
function humanMove(v: GameState): Action {
  const { phase } = v;
  switch (phase.kind) {
    case 'roll': return { type: 'roll' };
    case 'chooseSide': return { type: 'chooseSide', side: 'A' };
    case 'buy': return v.players[0]!.cash >= v.board.spaces[phase.spaceId]!.price ? { type: 'buy' } : { type: 'decline' };
    case 'auction': return { type: 'bid', amount: 0 };
    case 'trade': return { type: 'respondTrade', accept: false, reason: 'No.' };
    case 'manage': return { type: 'endTurn' };
    case 'pay': {
      if (v.players[0]!.cash >= v.payments[0]!.amount) return { type: 'pay' };
      const spaceId = v.holdings.findIndex(h => h.owner === 0 && !h.mortgaged);
      return spaceId >= 0 ? { type: 'mortgage', spaceId } : { type: 'bankrupt' };
    }
    case 'over': throw new Error('the game ended early');
  }
}

/** Plays the human's next few decisions, letting the rivals answer in between. */
function playOn(session: Session, clock: ReturnType<typeof fakeClock>, moves: number): void {
  for (let i = 0; i < moves; i++) {
    clock.run();
    const { view } = session.snapshot();
    if (view.phase.kind === 'over') return;
    expect(session.act(humanMove(view))).toBeNull();
  }
  clock.run();
}

describe('Review Focus 3: reopening part-way through', () => {
  const cases: { name: string; state: () => GameState; before: Action[]; at: [string, number] }[] = [
    {
      name: 'roll',
      state: () => { const s = testState(); forceDice(s, [1, 1]); return s; },
      before: [{ type: 'roll' }, { type: 'buy' }],
      at: ['roll', 0],
    },
    {
      name: 'auction',
      state: humanToRoll,
      before: [{ type: 'roll' }, { type: 'decline' }, { type: 'bid', amount: 60 }],
      at: ['auction', 1],
    },
    {
      name: 'pay',
      state: () => {
        const s = humanToRoll();
        give(s, 0, 1);
        give(s, 1, 3);
        place(s, 0, 0);
        s.players[0]!.cash = 1;
        return s;
      },
      before: [{ type: 'roll' }],
      at: ['pay', 0],
    },
    {
      name: 'a rival turn',
      state: humanToRoll,
      before: [{ type: 'roll' }, { type: 'buy' }, { type: 'endTurn' }],
      at: ['roll', 1],
    },
  ];

  it.each(cases)('continues the same game from: $name', ({ state, before, at }) => {
    const whole = start(state());
    for (const action of before) expect(whole.session.act(action)).toBeNull();
    const saved = JSON.parse(JSON.stringify(whole.last())) as SaveFile;
    expect([saved.state.phase.kind, actorOf(saved.state)]).toEqual(at);

    const resumed = start(saved.state, { playedMs: saved.playedMs });
    playOn(whole.session, whole.clock, 12);
    playOn(resumed.session, resumed.clock, 12);

    expect(resumed.last().state).toEqual(whole.last().state);
    expect(resumed.last().state.rng).not.toEqual(saved.state.rng); // dice were rolled after reopening
  });
});
