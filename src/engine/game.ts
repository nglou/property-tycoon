import type { Action, GameState, Phase, PlayerId, PlayerState, Side, Style } from './types';
import type { GameSetup } from './setup';
import { BUILDINGS } from './buildings';
import { EVENTS } from './events';
import { TUNING } from './tuning';
import { HUMAN_NAME, RIVAL_NAMES } from './names';
import { createRng, pick, randInt, shuffle } from './rng';
import { generateBoard, splitEntered, walk } from './board';
import { rentFor, turnIncome } from './rent';
import { liquidationValue, netWorth } from './worth';
import { addLog } from './log';
import { queuePayment, settlePayments } from './payments';
import { bid, build, buy, decline, mortgage, propertyReason, sell, unmortgage } from './property';
import { proposeTrade, respondTrade, tradeReason } from './trade';

export class IllegalAction extends Error {
  override name = 'IllegalAction';
}

const STYLES: Style[] = ['hoarder', 'builder', 'trader'];

const freshTurn = (): GameState['turn'] => ({ dice: null, extraRollUsed: false, pendingExtraRoll: false, buildsUsed: 0 });

function seatPlayers(styles: (Style | null)[]): PlayerState[] {
  return styles.map((style, id) => {
    const earlier = styles.slice(0, id).filter(other => other === style).length;
    const name = style === null ? HUMAN_NAME : RIVAL_NAMES[style];
    return {
      id, name: earlier > 0 ? `${name} ${earlier + 1}` : name, style,
      cash: TUNING.startCash, position: 0, lap: 0, bankrupt: false, lastOfferLap: {},
    };
  });
}

/** `seats` makes every seat a rival with the given style; otherwise seat 0 is the human. */
export function newGame(setup: GameSetup, opts?: { seats?: Style[] }): GameState {
  const rng = createRng(setup.seed);
  const board = generateBoard(rng);
  const players = seatPlayers(opts?.seats ?? [null, ...shuffle(rng, STYLES).slice(0, setup.rivals)]);
  const startingPlayer = randInt(rng, 0, players.length - 1);
  return {
    version: 1, setup: { ...setup }, board,
    holdings: board.spaces.map(() => ({ owner: null, mortgaged: false, building: null, level: 0 })),
    players, humanSeat: opts?.seats ? null : 0,
    startingPlayer, current: startingPlayer, round: 1,
    turn: freshTurn(), phase: { kind: 'roll' }, payments: [], event: null,
    target: TUNING.targets[setup.length], rng, log: [],
  };
}

/** Whose decision the game is waiting for, or null when it is over. */
export function actorOf(s: GameState): PlayerId | null {
  const { phase } = s;
  switch (phase.kind) {
    case 'over': return null;
    case 'auction': return phase.bidders.find(b => phase.bids[b] === undefined) ?? null;
    case 'trade': return phase.offer.to;
    default: return s.current;
  }
}

/** Null when legal, otherwise the reason. */
export function isLegal(s: GameState, actor: PlayerId, a: Action): string | null {
  if (s.phase.kind === 'over') return 'game over';
  if (actor !== actorOf(s)) return 'not your turn';
  const wrongPhase = `${a.type} is not allowed in the ${s.phase.kind} phase`;
  switch (a.type) {
    case 'roll': return s.phase.kind === 'roll' ? null : wrongPhase;
    case 'chooseSide': return s.phase.kind === 'chooseSide' ? null : wrongPhase;
    case 'endTurn': return s.phase.kind === 'manage' ? null : wrongPhase;
    case 'buy':
    case 'decline':
    case 'bid':
    case 'build':
    case 'sell':
    case 'mortgage':
    case 'unmortgage': return propertyReason(s, actor, a);
    case 'proposeTrade':
    case 'respondTrade': return tradeReason(s, actor, a);
    case 'pay':
    case 'bankrupt': return s.phase.kind === 'pay' ? debtReason(s, actor, a.type) : wrongPhase;
    default: return wrongPhase;
  }
}

/** Both are judged on the first queued payment alone. */
function debtReason(s: GameState, actor: PlayerId, type: 'pay' | 'bankrupt'): string | null {
  const { amount } = s.payments[0]!;
  const { cash } = s.players[actor]!;
  if (type === 'pay') return cash >= amount ? null : 'cash';
  return cash + liquidationValue(s, actor) < amount ? null : 'can still pay';
}

/** Returns the next state; throws IllegalAction when the action is not legal. */
export function applyAction(s: GameState, actor: PlayerId, a: Action): GameState {
  const reason = isLegal(s, actor, a);
  if (reason !== null) throw new IllegalAction(reason);
  const d = structuredClone(s);
  switch (a.type) {
    case 'roll': roll(d); break;
    case 'chooseSide': move(d, a.side); break;
    case 'endTurn': endTurn(d); break;
    case 'buy': buy(d, actor); afterLanding(d); break;
    case 'decline': decline(d); break;
    case 'bid': if (bid(d, actor, a.amount)) afterLanding(d); break;
    case 'build': build(d, actor, a.spaceId, a.building); break;
    case 'sell': sell(d, actor, a.spaceId); break;
    case 'mortgage': mortgage(d, actor, a.spaceId); break;
    case 'unmortgage': unmortgage(d, actor, a.spaceId); break;
    case 'proposeTrade': proposeTrade(d, a.offer); break;
    case 'respondTrade': respondTrade(d, a.accept, a.reason); break;
    case 'pay': settlePayments(d, (d.phase as Extract<Phase, { kind: 'pay' }>).then); break;
    case 'bankrupt': declareBankruptcy(d, actor, d.payments[0]!.to); break;
    default: throw new Error(`no handler for action ${JSON.stringify(a satisfies never)}`);
  }
  return d;
}

function roll(d: GameState): void {
  const player = d.players[d.current]!;
  const dice: [number, number] = d.forcedDice?.shift() ?? [randInt(d.rng, 1, 6), randInt(d.rng, 1, 6)];
  d.turn.dice = dice;
  addLog(d, player.id, `${player.name} rolled ${dice[0]} and ${dice[1]}.`);

  const steps = dice[0] + dice[1];
  const split = splitEntered(player.position, steps);
  if (split === null) {
    move(d, null);
    return;
  }
  const landingOn = (side: Side): number => walk(player.position, steps, side).at(-1)!;
  d.phase = { kind: 'chooseSide', dice, split, landing: { A: landingOn('A'), B: landingOn('B') } };
}

/** Moves the current player by the dice just rolled and resolves the landing space. */
function move(d: GameState, side: Side | null): void {
  const player = d.players[d.current]!;
  const dice = d.turn.dice!;
  const path = walk(player.position, dice[0] + dice[1], side);
  player.position = path.at(-1)!;
  if (dice[0] === dice[1] && !d.turn.extraRollUsed) d.turn.pendingExtraRoll = true;
  addLog(d, player.id, `${player.name} moved to ${d.board.spaces[player.position]!.name}.`);

  if (path.includes(0)) {
    player.cash += TUNING.goReward;
    player.lap += 1;
    addLog(d, player.id, `${player.name} collected $${TUNING.goReward} at GO.`);
  }
  for (const id of path.slice(0, -1)) queuePassingFee(d, id);
  land(d, player.position);
}

function queuePassingFee(d: GameState, spaceId: number): void {
  const { owner, building, level } = d.holdings[spaceId]!;
  if (owner === null || owner === d.current || building === null || d.players[owner]!.bankrupt) return;
  const { name, effects } = BUILDINGS[building];
  for (const effect of effects) {
    if (effect.kind !== 'passingFee') continue;
    queuePayment(d, { from: d.current, to: owner, amount: effect.amount * level, reason: `${name.toLowerCase()} fee` });
  }
}

function land(d: GameState, spaceId: number): void {
  const { kind } = d.board.spaces[spaceId]!;
  const { owner } = d.holdings[spaceId]!;
  if ((kind === 'lot' || kind === 'station') && owner === null) {
    settlePayments(d, { kind: 'buy', spaceId }); // a pending extra roll waits for afterLanding
    return;
  }
  if (kind === 'event') drawEvent(d);
  else if (owner !== null && owner !== d.current) {
    queuePayment(d, { from: d.current, to: owner, amount: rentFor(d, spaceId), reason: 'rent' });
  }
  afterLanding(d);
  settlePayments(d, d.phase);
}

function drawEvent(d: GameState): void {
  const player = d.players[d.current]!;
  const event = pick(d.rng, EVENTS);
  d.event = { id: event.id, endsAfterRound: d.round + TUNING.eventRounds };
  addLog(d, player.id, `${player.name} drew ${event.name}: ${event.text}`);
}

/** Grants a pending extra roll, or lets the player manage. */
export function afterLanding(d: GameState): void {
  if (d.turn.pendingExtraRoll) {
    d.turn.pendingExtraRoll = false;
    d.turn.extraRollUsed = true;
    d.phase = { kind: 'roll' };
  } else {
    d.phase = { kind: 'manage' };
  }
}

function endTurn(d: GameState): void {
  checkWin(d);
  if (d.phase.kind !== 'over') nextTurn(d);
}

/** Hands everything to the creditor (null = the bank), then ends the game or the debtor's turn. */
export function declareBankruptcy(d: GameState, debtor: PlayerId, creditor: PlayerId | null): void {
  const player = d.players[debtor]!;
  const payee = creditor === null ? null : d.players[creditor]!;
  const { cash } = player;
  d.holdings.forEach((holding, spaceId) => {
    if (holding.owner !== debtor) return;
    if (creditor === null) d.holdings[spaceId] = { owner: null, mortgaged: false, building: null, level: 0 };
    else holding.owner = creditor;
  });
  if (payee) payee.cash += cash;
  player.cash = 0;
  player.bankrupt = true;
  d.payments = [];
  addLog(d, debtor, `${player.name} went bankrupt to ${payee ? payee.name : 'the bank'} and handed over $${cash}.`);

  checkWin(d);
  if (d.phase.kind !== 'over') nextTurn(d);
}

/** Sets the phase to `over` if the game has ended; otherwise leaves it alone. */
export function checkWin(d: GameState): void {
  const human = d.humanSeat === null ? null : d.players[d.humanSeat]!;
  if (human?.bankrupt) {
    d.phase = { kind: 'over', winner: null, reason: 'humanBankrupt' };
    addLog(d, null, `${human.name} went bankrupt, so the game is over with no winner.`);
    return;
  }
  // Seat order from the current player, so that the first of equals wins a tie.
  const remaining = d.players
    .map((_, i) => (d.current + i) % d.players.length)
    .filter(id => !d.players[id]!.bankrupt);
  if (remaining.length === 1) {
    win(d, remaining[0]!, 'lastStanding', 'as the last player standing');
    return;
  }
  const richest = remaining.reduce((best, id) => (netWorth(d, id) > netWorth(d, best) ? id : best));
  if (netWorth(d, richest) >= d.target) win(d, richest, 'target', 'by reaching the net worth target');
}

function win(d: GameState, winner: PlayerId, reason: 'target' | 'lastStanding', how: string): void {
  d.phase = { kind: 'over', winner, reason };
  addLog(d, winner, `${d.players[winner]!.name} won the game ${how}.`);
}

/** Passes the turn to the next seat still in the game. */
export function nextTurn(d: GameState): void {
  let newRound = false;
  do {
    d.current = (d.current + 1) % d.players.length;
    if (d.current === d.startingPlayer) newRound = true;
  } while (d.players[d.current]!.bankrupt);

  if (newRound) startRound(d);
  d.turn = freshTurn();
  const player = d.players[d.current]!;
  addLog(d, player.id, `${player.name} started a turn.`);
  const income = turnIncome(d, player.id);
  if (income > 0) {
    player.cash += income;
    addLog(d, player.id, `${player.name} earned $${income} income.`);
  }
  d.phase = { kind: 'roll' };
}

function startRound(d: GameState): void {
  d.round += 1;
  if (d.event === null || d.round <= d.event.endsAfterRound) return;
  const { id } = d.event;
  d.event = null;
  addLog(d, null, `${EVENTS.find(e => e.id === id)!.name} ended.`);
}
