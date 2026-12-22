import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { decide } from '../../src/ai/decide';
import { weightsFor } from '../../src/ai/styles';
import { viewFor } from '../../src/ai/view';
import { actorOf, applyAction, isLegal, newGame } from '../../src/engine/game';
import { createRng, pick, randInt, random, type RngState } from '../../src/engine/rng';
import type { GameSetup } from '../../src/engine/setup';
import type { Action, GameState, PlayerId, TradeOffer } from '../../src/engine/types';

const HUMAN = 0;
const POOR_HUMAN = { human: 0, rivals: 2500 };
const POOR_RIVALS = { human: 4000, rivals: 0 };
/** Each game's opening cash; null leaves the real one. Debts and bankruptcies are rare from an equal start. */
const STARTS = [null, null, null, null, POOR_HUMAN, POOR_HUMAN, POOR_RIVALS, POOR_RIVALS, POOR_RIVALS];
const MAX_ROUNDS = 80;

const reload = (s: GameState): GameState => JSON.parse(JSON.stringify(s));
const spacesOf = (s: GameState, p: PlayerId): number[] => s.holdings.flatMap(({ owner }, id) => (owner === p ? [id] : []));

/** Up to one space and some cash from each side; often not legal. */
function randomOffer(s: GameState, r: RngState): TradeOffer {
  const to = randInt(r, 1, s.players.length - 1);
  const someSpace = (p: PlayerId): number[] => {
    const ids = spacesOf(s, p);
    return ids.length > 0 && random(r) < 0.6 ? [pick(r, ids)] : [];
  };
  const someCash = (): number => (random(r) < 0.5 ? randInt(r, 1, 400) : 0);
  return { from: HUMAN, to, giveCash: someCash(), giveSpaces: someSpace(HUMAN), getCash: someCash(), getSpaces: someSpace(to) };
}

/** What the human could legally do now, with a few random bids and offers among it. */
function legalActions(s: GameState, r: RngState): Action[] {
  const actions: Action[] = [
    { type: 'roll' }, { type: 'chooseSide', side: 'A' }, { type: 'chooseSide', side: 'B' },
    { type: 'buy' }, { type: 'decline' }, { type: 'bid', amount: 0 }, { type: 'bid', amount: randInt(r, 10, 300) },
    { type: 'respondTrade', accept: true, reason: 'Yes.' }, { type: 'respondTrade', accept: false, reason: 'No.' },
    { type: 'pay' }, { type: 'bankrupt' }, { type: 'endTurn' },
    ...spacesOf(s, HUMAN).flatMap((spaceId): Action[] => [
      { type: 'sell', spaceId }, { type: 'mortgage', spaceId }, { type: 'unmortgage', spaceId },
      ...s.board.available.map((building): Action => ({ type: 'build', spaceId, building })),
    ]),
    ...Array.from({ length: 4 }, (): Action => ({ type: 'proposeTrade', offer: randomOffer(s, r) })),
  ];
  return actions.filter(action => isLegal(s, HUMAN, action) === null);
}

/** Half the time the human gets on with the game; otherwise it does any legal kind of thing. */
function humanAction(s: GameState, r: RngState): Action {
  const legal = legalActions(s, r);
  const sensible = legal.filter(({ type }) => ['roll', 'buy', 'endTurn'].includes(type));
  if (sensible.length > 0 && random(r) < 0.5) return sensible[0]!;
  const type = pick(r, [...new Set(legal.map(action => action.type))]);
  return pick(r, legal.filter(action => action.type === type));
}

/** Every rule the state breaks; empty when it is sound. */
function faults(s: GameState): string[] {
  const out: string[] = [];
  for (const { name, cash } of s.players) {
    if (!Number.isInteger(cash) || cash < 0) out.push(`${name} has $${cash}`);
  }
  s.holdings.forEach(({ owner, mortgaged, building }, id) => {
    if (owner !== null && s.players[owner]!.bankrupt) out.push(`space ${id} belongs to a bankrupt player`);
    if (mortgaged && building !== null) out.push(`space ${id} is mortgaged and built on`);
  });
  if (s.payments.length > 0 && !['pay', 'trade'].includes(s.phase.kind)) out.push(`payments queued in the ${s.phase.kind} phase`);
  return out;
}

/** Plays one game, checking every state, and adds the paths it takes to `reached`. */
function play(start: GameState, reached: Set<string>): void {
  const { setup } = start;
  const r = createRng(setup.seed + 1_000); // the human's choices, apart from the game's own stream
  let s = start;
  let actions = 0;
  while (s.phase.kind !== 'over' && s.round <= MAX_ROUNDS) {
    const actor = actorOf(s)!;
    const action = actor === HUMAN ? humanAction(s, r) : decide(viewFor(s, actor), actor, weightsFor(s, actor));
    const where = `seed ${setup.seed}, action ${actions}: seat ${actor} ${JSON.stringify(action)}`;
    const reloaded = reload(s);
    const next = applyAction(s, actor, action);

    expect(faults(next), where).toEqual([]);
    // Not toStrictEqual, which is too slow to run on every state.
    expect(isDeepStrictEqual(reload(next), next), `${where}: survives saving`).toBe(true);
    expect(isDeepStrictEqual(applyAction(reloaded, actor, action), next), `${where}: replays the same`).toBe(true);

    if (actor === HUMAN) reached.add(`${action.type} in ${s.phase.kind}`);
    if (action.type === 'respondTrade') reached.add(`${actor === HUMAN ? 'human' : 'rival'} ${action.accept ? 'accepts' : 'refuses'}`);
    if (actor !== HUMAN && action.type === 'bankrupt') reached.add('rival bankrupt');
    s = next;
    actions += 1;
  }
  reached.add(s.phase.kind === 'over' ? `over: ${s.phase.reason}` : 'stopped');
}

describe('games with a human seat', () => {
  it('stay sound and replayable whatever the human does', () => {
    const reached = new Set<string>();
    for (const rivals of [1, 2, 3] as const) {
      STARTS.forEach((cash, i) => {
        const start = newGame({ seed: rivals * 100 + 400 + i, rivals, length: 'short' });
        if (cash) for (const player of start.players) player.cash = player.id === HUMAN ? cash.human : cash.rivals;
        play(start, reached);
      });
    }

    const expected = [
      'proposeTrade in roll', 'proposeTrade in manage', 'proposeTrade in pay', 'rival accepts', 'rival refuses',
      'human accepts', 'human refuses', 'sell in roll', 'sell in manage', 'sell in pay',
      'mortgage in roll', 'mortgage in manage', 'mortgage in pay', 'unmortgage in manage', 'build in manage',
      'bid in auction', 'chooseSide in chooseSide', 'pay in pay', 'bankrupt in pay', 'rival bankrupt',
      'over: humanBankrupt', 'over: target',
    ];
    expect(expected.filter(path => !reached.has(path)), 'paths no game took').toEqual([]);
  }, 60_000);
});
