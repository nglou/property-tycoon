/** Rival trading: answering offers with a reason, and finding offers worth making. */
import type { District, GameState, PlayerId, TradeOffer } from '../engine/types';
import type { Weights } from './styles';
import { districtOwner } from '../engine/rent';
import { applyTrade, offerLimitReached, validateOffer } from '../engine/trade';
import { TUNING } from '../engine/tuning';
import { netWorth } from '../engine/worth';
import { weightsFor } from './styles';
import { NOISE, allowsSpace, rentsAfterMoving, rentsOf, reserveFor, score, splitPairs } from './value';

export interface Answer { accept: boolean; reason: string }

/** How much a player's score rises if the trade goes ahead. */
type GainOf = (p: PlayerId, w: Weights) => number;

const movedBy = (o: TradeOffer): number[] => [...o.giveSpaces, ...o.getSpaces];

/** The state after the trade, copying only what `applyTrade` changes. */
function afterTrade(v: GameState, o: TradeOffer): GameState {
  const holdings = [...v.holdings];
  for (const id of movedBy(o)) holdings[id] = { ...holdings[id]! };
  const players = [...v.players];
  for (const id of [o.from, o.to]) players[id] = { ...players[id]! };
  const after = { ...v, holdings, players };
  applyTrade(after, o);
  return after;
}

/** A district the player holds whole only after the trade. */
const completedDistrict = (v: GameState, after: GameState, p: PlayerId): District | undefined =>
  v.board.districts.find(({ id }) => districtOwner(after, id) === p && districtOwner(v, id) !== p);

/** Whether the trade helps a player near the target: by raising their score, or their net worth, which is what wins. */
function helpsNearTarget(v: GameState, after: GameState, p: PlayerId, gain: number): boolean {
  const worth = netWorth(v, p);
  return worth >= TUNING.nearTargetShare * v.target && (gain > 0 || netWorth(after, p) > worth);
}

function answer(v: GameState, me: PlayerId, o: TradeOffer, w: Weights, after: GameState, gainOf: GainOf): Answer {
  const them = me === o.from ? o.to : o.from;
  const { name } = v.players[them]!;
  const isHuman = them === v.humanSeat;
  const theirGain = gainOf(them, weightsFor(v, them));

  if (helpsNearTarget(v, after, them, theirGain)) {
    return { accept: false, reason: `${isHuman ? 'You are' : `${name} is`} too close to winning.` };
  }
  if (gainOf(me, w) - w.envy * theirGain >= w.tradeMargin) return { accept: true, reason: 'Deal.' };

  const completed = completedDistrict(v, after, them);
  if (completed) return { accept: false, reason: `That would complete ${isHuman ? 'your' : `${name}'s`} ${completed.name}.` };
  return { accept: false, reason: "That isn't worth it to me." };
}

/** Whether the player would take the offer, and why. */
export function evaluateOffer(v: GameState, me: PlayerId, o: TradeOffer, w: Weights): Answer {
  const after = afterTrade(v, o);
  const rents = rentsOf(v);
  const rentsAfter = rentsAfterMoving(after, rents, movedBy(o));
  return answer(v, me, o, w, after, (p, weights) => score(after, p, weights, rentsAfter) - score(v, p, weights, rents));
}

/** An exchange of spaces, with the cash amounts to try: positive when the proposer pays. */
interface Exchange { to: PlayerId; giveSpaces: number[]; getSpaces: number[]; cash: number[] }

function exchanges(v: GameState, me: PlayerId, w: Weights): Exchange[] {
  const unbuilt = (p: PlayerId): number[] =>
    v.holdings.flatMap(({ owner, building }, id) => (owner === p && building === null ? [id] : []));
  const { offerPriceMults, offerCashStep: step, swapCash } = TUNING;
  const mine = unbuilt(me);
  const targets = v.players.filter(({ id, bankrupt }) => id !== me && !bankrupt && !offerLimitReached(v, me, id));

  return targets.flatMap(({ id: to }) => unbuilt(to).filter(id => allowsSpace(v, w, id)).flatMap((wanted): Exchange[] => {
    const { price } = v.board.spaces[wanted]!;
    const prices = offerPriceMults.map(mult => Math.round(price * mult / step) * step);
    return [
      { to, giveSpaces: [], getSpaces: [wanted], cash: prices },
      ...mine.map(given => ({ to, giveSpaces: [given], getSpaces: [wanted], cash: [...swapCash] })),
    ];
  }));
}

/** The acceptable offer that gains the player the most, the least cash paid winning a tie; null when there is none. */
export function findOffer(v: GameState, me: PlayerId, w: Weights): TradeOffer | null {
  const candidates = exchanges(v, me, w);
  if (candidates.length === 0) return null;

  const rents = rentsOf(v);
  const mostToPay = v.players[me]!.cash - reserveFor(v, me, w, rents);
  const myScore = score(v, me, w, rents);
  const scores = v.players.map(({ id }) => score(v, id, weightsFor(v, id), rents)); // as the other side sees each player
  const pairs = splitPairs(v, me);
  let best: { offer: TradeOffer; gain: number; paid: number } | null = null;

  for (const { to, giveSpaces, getSpaces, cash } of candidates) {
    const spacesOnly: TradeOffer = { from: me, to, giveCash: 0, giveSpaces, getCash: 0, getSpaces };
    const swapped = afterTrade(v, spacesOnly);
    if (w.proposeEvery === 'setOnly' && !completedDistrict(v, swapped, me) && splitPairs(swapped, me) <= pairs) continue;
    const rentsAfter = rentsAfterMoving(swapped, rents, movedBy(spacesOnly)); // cash changes no rent

    for (const paid of cash) {
      if (paid > 0 && paid > mostToPay) continue;
      const cashOnly = { giveCash: Math.max(0, paid), getCash: Math.max(0, -paid) };
      const after = afterTrade(swapped, { from: me, to, giveSpaces: [], getSpaces: [], ...cashOnly });
      const gain = score(after, me, w, rentsAfter) - myScore;
      const better = best === null || gain > best.gain + NOISE || (gain > best.gain - NOISE && paid < best.paid);
      if (gain <= w.tradeMargin || !better) continue;

      const offer = { ...spacesOnly, ...cashOnly };
      if (validateOffer(v, offer) !== null) continue;
      const gainOf: GainOf = (p, weights) => score(after, p, weights, rentsAfter) - scores[p]!;
      const theirWeights = weightsFor(v, to);
      if (helpsNearTarget(v, after, to, gainOf(to, theirWeights))) continue;
      if (answer(v, to, offer, theirWeights, after, gainOf).accept) best = { offer, gain, paid };
    }
  }
  return best && best.offer;
}
