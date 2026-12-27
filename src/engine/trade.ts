/** Trade offers: validation, the swap, and the propose/respond handlers. */
import type { Action, GameState, Phase, PlayerId, TradeOffer } from './types';
import { money } from './money';
import { addLog } from './log';
import { settlePayments } from './payments';

export type TradeAction = Extract<Action, { type: 'proposeTrade' | 'respondTrade' }>;

const PHASES: Record<TradeAction['type'], Phase['kind'][]> = {
  proposeTrade: ['roll', 'manage', 'pay'],
  respondTrade: ['trade'],
};

/** Every rule except the offer limit, which the offer being answered has already used up. */
function termsReason(s: GameState, o: TradeOffer): string | null {
  const from = s.players[o.from];
  const to = s.players[o.to];
  if (!from || !to) return 'no such player';
  if (o.from === o.to) return 'same player';
  if (from.bankrupt || to.bankrupt) return 'bankrupt';

  const spaces = [...o.giveSpaces, ...o.getSpaces];
  if (new Set(spaces).size < spaces.length) return 'space listed twice';
  const holds = (owner: PlayerId, ids: number[]): boolean => ids.every(id => s.holdings[id]?.owner === owner);
  if (!holds(o.from, o.giveSpaces) || !holds(o.to, o.getSpaces)) return 'not owner';
  if (spaces.some(id => s.holdings[id]!.building !== null)) return 'has a building';

  const affordable = (amount: number, cash: number): boolean => Number.isInteger(amount) && amount >= 0 && amount <= cash;
  if (!affordable(o.giveCash, from.cash) || !affordable(o.getCash, to.cash)) return 'cash';
  return spaces.length === 0 && o.giveCash === 0 && o.getCash === 0 ? 'empty' : null;
}

/** A rival may make each other player one offer per lap. */
export function offerLimitReached(s: GameState, from: PlayerId, to: PlayerId): boolean {
  const { style, lap, lastOfferLap } = s.players[from]!;
  return style !== null && lastOfferLap[to] === lap;
}

/** Null when the offer may be proposed, otherwise the reason. */
export function validateOffer(s: GameState, o: TradeOffer): string | null {
  const reason = termsReason(s, o);
  if (reason !== null) return reason;
  return offerLimitReached(s, o.from, o.to) ? 'limit' : null;
}

/** Null when legal, otherwise the reason. The caller has already checked that it is the actor's turn. */
export function tradeReason(s: GameState, actor: PlayerId, a: TradeAction): string | null {
  if (!PHASES[a.type].includes(s.phase.kind)) return `${a.type} is not allowed in the ${s.phase.kind} phase`;
  if (a.type === 'respondTrade') return null;
  if (a.offer.from !== actor) return 'you can only offer on your own behalf';
  return validateOffer(s, a.offer);
}

/** Swaps the spaces, mortgages and all, and the cash. The offer must be valid. */
export function applyTrade(d: GameState, o: TradeOffer): void {
  for (const id of o.giveSpaces) d.holdings[id]!.owner = o.to;
  for (const id of o.getSpaces) d.holdings[id]!.owner = o.from;
  d.players[o.from]!.cash += o.getCash - o.giveCash;
  d.players[o.to]!.cash += o.giveCash - o.getCash;
}

function describeSide(d: GameState, spaceIds: number[], cash: number): string {
  const items = spaceIds.map(id => d.board.spaces[id]!.name);
  if (cash > 0) items.push(money(cash));
  if (items.length < 2) return items[0] ?? 'nothing';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

export function proposeTrade(d: GameState, offer: TradeOffer): void {
  const from = d.players[offer.from]!;
  if (from.style !== null) from.lastOfferLap[offer.to] = from.lap;
  const given = describeSide(d, offer.giveSpaces, offer.giveCash);
  const wanted = describeSide(d, offer.getSpaces, offer.getCash);
  addLog(d, from.id, `${from.name} offered ${d.players[offer.to]!.name} ${given} for ${wanted}.`);
  d.phase = { kind: 'trade', offer: structuredClone(offer), resume: d.phase };
}

/** Trades if accepted and still valid, then returns to the interrupted phase, settling any debt now affordable. */
export function respondTrade(d: GameState, accept: boolean, reason: string): void {
  const { offer, resume } = d.phase as Extract<Phase, { kind: 'trade' }>;
  const responder = d.players[offer.to]!;
  if (accept) {
    const invalid = termsReason(d, offer);
    if (invalid === null) applyTrade(d, offer);
    else addLog(d, null, `The offer was no longer valid (${invalid}), so nothing changed hands.`);
  }
  addLog(d, responder.id, `${responder.name} ${accept ? 'accepted' : 'rejected'}: ${reason}`);
  d.phase = resume;
  if (resume.kind === 'pay') settlePayments(d, resume.then);
}
