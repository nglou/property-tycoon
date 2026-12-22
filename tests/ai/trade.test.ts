import { describe, expect, it } from 'vitest';
import type { GameState, PlayerId, TradeOffer } from '../../src/engine/types';
import type { Weights } from '../../src/ai/styles';
import { decide } from '../../src/ai/decide';
import { NEUTRAL_WEIGHTS, STYLE_WEIGHTS, weightsFor } from '../../src/ai/styles';
import { evaluateOffer, findOffer } from '../../src/ai/trade';
import { score } from '../../src/ai/value';
import { viewFor } from '../../src/ai/view';
import { actorOf, applyAction, isLegal, newGame } from '../../src/engine/game';
import { give, testState } from '../../src/engine/testing';
import { rentFor } from '../../src/engine/rent';
import { applyTrade, validateOffer } from '../../src/engine/trade';
import { netWorth } from '../../src/engine/worth';

const o = (x: Partial<TradeOffer>): TradeOffer => ({ from: 0, to: 2, giveCash: 0, giveSpaces: [], getCash: 0, getSpaces: [], ...x });

/** Seat 2 answers as the Builder. */
const answer = (s: GameState, x: Partial<TradeOffer>, w: Weights = STYLE_WEIGHTS.builder) => evaluateOffer(viewFor(s, 2), 2, o(x), w);
const find = (s: GameState, p: PlayerId, w: Weights = weightsFor(s, p)) => findOffer(viewFor(s, p), p, w);
const districtName = (s: GameState, lot: number): string => s.board.districts.find(d => d.lotIds.includes(lot))!.name;
const NOT_WORTH_IT = { accept: false, reason: "That isn't worth it to me." };
const DEAL = { accept: true, reason: 'Deal.' };

describe('answering an offer', () => {
  it('refuses to complete the proposer’s district, and says so', () => {
    const s = testState(); give(s, 0, 8); give(s, 0, 9); give(s, 2, 10);
    const r = evaluateOffer(viewFor(s, 2), 2, o({ giveCash: 110, getSpaces: [10] }), STYLE_WEIGHTS.builder);
    expect(r.accept).toBe(false); expect(r.reason).toBe(`That would complete your ${s.board.districts.find(d => d.lotIds.includes(10))!.name}.`);
  });

  it('accepts a generous price for a lone lot', () => {
    const s = testState(); give(s, 2, 1);
    expect(evaluateOffer(viewFor(s, 2), 2, o({ giveCash: 500, getSpaces: [1] }), STYLE_WEIGHTS.builder)).toEqual({ accept: true, reason: 'Deal.' });
  });

  it('refuses to help a player near the target', () => {
    const s = testState(); s.players[0]!.cash = 8500; give(s, 0, 8); give(s, 0, 9); give(s, 2, 10);
    const r = evaluateOffer(viewFor(s, 2), 2, o({ giveCash: 110, getSpaces: [10] }), STYLE_WEIGHTS.trader);
    expect(r).toEqual({ accept: false, reason: 'You are too close to winning.' });
  });

  it('names a rival in the reason', () => {
    const s = testState(); give(s, 3, 8); give(s, 3, 9); give(s, 2, 10);
    const offer = { from: 3, giveCash: 110, getSpaces: [10] };
    expect(answer(s, offer)).toEqual({ accept: false, reason: `That would complete The Trader's ${districtName(s, 10)}.` });
    s.players[3]!.cash = 8500;
    expect(answer(s, offer)).toEqual({ accept: false, reason: 'The Trader is too close to winning.' });
  });

  it('counts 80% of the target as near', () => {
    const s = testState(); give(s, 0, 8); give(s, 0, 9); give(s, 2, 10);
    const offer = { giveCash: 110, getSpaces: [10] };
    s.players[0]!.cash = 7799; expect(answer(s, offer).reason).toMatch(/^That would complete your/);
    s.players[0]!.cash = 7800; expect(answer(s, offer).reason).toBe('You are too close to winning.');
  });

  it('still takes a deal that costs the player near the target', () => {
    const s = testState(); s.players[0]!.cash = 8500; give(s, 2, 1);
    expect(answer(s, { giveCash: 500, getSpaces: [1] })).toEqual(DEAL);
  });

  // The seller owns both sides of one split position, so giving one up costs it more score than the cash above list price adds.
  it.each([
    ['the Hoarder', 'the human', 1, 0, 160, 'You are'], ['the Builder', 'the human', 2, 0, 130, 'You are'], ['the Trader', 'the human', 3, 0, 160, 'You are'],
    ['the Hoarder', 'a rival', 1, 2, 150, 'The Builder is'], ['the Builder', 'a rival', 2, 1, 140, 'The Hoarder is'], ['the Trader', 'a rival', 3, 1, 160, 'The Hoarder is'],
  ] as const)('%s refuses a sale that takes %s nearer the target, even one that lowers their score', (_, _seller, buyer, seller, price, who) => {
    const s = testState(); s.current = seller; s.phase = { kind: 'manage' };
    give(s, seller, 9); give(s, seller, 17); give(s, buyer, 16);
    const offer: TradeOffer = { from: seller, to: buyer, giveCash: 0, giveSpaces: [17], getCash: price, getSpaces: [] };
    const reply = () => evaluateOffer(viewFor(s, buyer), buyer, offer, weightsFor(s, buyer));
    s.players[seller]!.cash = 7799; expect(reply()).toEqual(DEAL); // just under 80% of the target
    s.players[seller]!.cash = 7800; expect(reply()).toEqual({ accept: false, reason: `${who} too close to winning.` });

    s.players[seller]!.cash = s.target - 200 - (price - 100); // the sale alone would reach the target
    const proposed = applyAction(s, seller, { type: 'proposeTrade', offer });
    const answered = applyAction(proposed, buyer, decide(viewFor(proposed, buyer), buyer, weightsFor(s, buyer)));
    expect(applyAction(answered, seller, { type: 'endTurn' }).phase.kind).toBe('roll'); // not over
  });

  it('turns down a poor deal', () => {
    const s = testState(); give(s, 2, 1);
    expect(answer(s, { giveCash: 100, getSpaces: [1] })).toEqual(NOT_WORTH_IT);
    expect(answer(s, { getCash: 100 })).toEqual(NOT_WORTH_IT);
  });

  it('gives up a whole district only at a price that beats the other side’s gain', () => {
    const s = testState(); give(s, 0, 8); give(s, 0, 9); give(s, 2, 10);
    expect(answer(s, { giveCash: 1000, getSpaces: [10] })).toEqual(DEAL);
  });

  it('does not blame a district the other side already holds', () => {
    const s = testState(); for (const id of [8, 9, 10]) give(s, 0, id); give(s, 2, 1);
    expect(answer(s, { giveCash: 100, getSpaces: [1] })).toEqual(NOT_WORTH_IT);
  });

  it('judges a swap by what each side gains', () => {
    const s = testState(); give(s, 2, 8); give(s, 2, 9); give(s, 0, 10); give(s, 2, 20); give(s, 0, 1); give(s, 3, 3);
    expect(answer(s, { giveSpaces: [10], getSpaces: [20] })).toEqual(DEAL); // completes the Builder's own district
    expect(answer(s, { giveSpaces: [1], getSpaces: [20] })).toEqual(NOT_WORTH_IT); // nothing in it for either
  });

  it('weighs the margin exactly', () => {
    const bare: Weights = { ...NEUTRAL_WEIGHTS, horizon: 0, setBonus: 0, nearSetBonus: 0, splitBonus: 0, reserveMult: 0, riskPenalty: 0, envy: 0, tradeMargin: 50 };
    const s = testState();
    expect(answer(s, { giveCash: 50 }, bare)).toEqual(DEAL);
    expect(answer(s, { giveCash: 49 }, bare)).toEqual(NOT_WORTH_IT);
  });

  it('values a mortgaged space at its mortgage', () => {
    const s = testState(); give(s, 2, 1);
    expect(answer(s, { giveCash: 160, getSpaces: [1] })).toEqual(NOT_WORTH_IT);
    s.holdings[1]!.mortgaged = true;
    expect(answer(s, { giveCash: 160, getSpaces: [1] })).toEqual(DEAL);
  });

  it('ignores the zone focus', () => {
    const s = testState(); give(s, 2, 1);
    expect(answer(s, { giveCash: 500, getSpaces: [1] }, { ...STYLE_WEIGHTS.builder, onlyZone: 'off' })).toEqual(DEAL);
  });
});

/** The Trader, on its own turn, needs lot 10 from the Hoarder to complete a district. */
function nearSet(): GameState {
  const s = testState(); s.current = 3; s.phase = { kind: 'manage' };
  give(s, 3, 8); give(s, 3, 9); give(s, 1, 10);
  return s;
}

/** The same, but with a lot 12 to swap and too little cash to buy lot 10. */
function poorWithSpare(): GameState {
  const s = nearSet(); s.players[3]!.cash = 40; give(s, 3, 12);
  return s;
}

describe('finding an offer', () => {
  it('the Trader offers to complete its district; the per-lap limit stops repeats', () => {
    const s = testState(); s.current = 3; s.phase = { kind: 'manage' }; give(s, 3, 8); give(s, 3, 9); give(s, 1, 10);
    const offer = findOffer(viewFor(s, 3), 3, STYLE_WEIGHTS.trader);
    expect(offer).toMatchObject({ from: 3, to: 1, getSpaces: [10] });
    expect(decide(viewFor(s, 3), 3, STYLE_WEIGHTS.trader)).toMatchObject({ type: 'proposeTrade' });
    s.players[3]!.lastOfferLap[1] = s.players[3]!.lap;
    expect(findOffer(viewFor(s, 3), 3, STYLE_WEIGHTS.trader)?.to ?? null).not.toBe(1);
  });

  it('the Builder does not chase a lone lot', () => {
    const s = testState(); give(s, 1, 1);
    expect(findOffer(viewFor(s, 2), 2, STYLE_WEIGHTS.builder)).toBeNull();
  });

  it('pays the lowest price the other side accepts', () => {
    expect(find(nearSet(), 3)).toEqual({ from: 3, to: 1, giveCash: 250, giveSpaces: [], getCash: 0, getSpaces: [10] });
  });

  it('may offer again on the next lap', () => {
    const s = nearSet(); s.players[3]!.lap = 4; s.players[3]!.lastOfferLap[1] = 3;
    expect(find(s, 3)).toMatchObject({ to: 1 });
    s.players[3]!.lastOfferLap[1] = 4;
    expect(find(s, 3)).toBeNull();
  });

  it('leaves out bankrupt players and spaces with a building', () => {
    const built = nearSet(); give(built, 1, 10, 'townhouses', 1);
    expect(find(built, 3)).toBeNull();
    const gone = nearSet(); gone.players[1]!.bankrupt = true;
    expect(find(gone, 3)).toBeNull();
  });

  it('keeps the reserve', () => {
    const s = nearSet(); give(s, 2, 13, 'condo', 3); // $300 rent, so the Trader keeps $450 back
    s.players[3]!.cash = 700; expect(find(s, 3)).toMatchObject({ giveCash: 250 });
    s.players[3]!.cash = 699; expect(find(s, 3)).toBeNull();
  });

  it('adds cash to a swap only from above the reserve', () => {
    const s = nearSet(); give(s, 3, 12); give(s, 1, 20); give(s, 2, 14, 'condo', 3); // the Trader keeps $450 back
    s.board.spaces[12]!.price = 120;
    const swap = { to: 1, giveSpaces: [12], getSpaces: [10] };
    s.players[3]!.cash = 500; expect(find(s, 3)).toMatchObject({ ...swap, giveCash: 50 });
    s.players[3]!.cash = 499; expect(find(s, 3)).toBeNull(); // the Hoarder wants the $50
    give(s, 1, 11); s.players[1]!.cash = 0; // now lot 12 alone will do, and there is no cash to ask for
    expect(find(s, 3)).toMatchObject({ ...swap, giveCash: 0, getCash: 0 });
    s.players[3]!.cash = 449; expect(find(s, 3)).toMatchObject({ ...swap, giveCash: 0, getCash: 0 }); // even from below the reserve
  });

  it.each([['the human', 0], ['a rival', 1]] as const)('makes no offer that helps %s near the target', (_, holder) => {
    const s = nearSet(); give(s, holder, 10);
    s.players[holder]!.cash = 7899; expect(find(s, 3)).toMatchObject({ to: holder, getSpaces: [10] });
    s.players[holder]!.cash = 7900; expect(find(s, 3)).toBeNull(); // with the lot, 80% of the target
  });

  it('swaps when it can’t afford to buy', () => {
    const s = poorWithSpare(); give(s, 1, 11); give(s, 1, 13); // lot 12 completes a district for the Hoarder too
    const offer = find(s, 3)!;
    expect(offer).toMatchObject({ to: 1, giveSpaces: [12], getSpaces: [10], giveCash: 0 });
    expect(validateOffer(s, offer)).toBeNull();
  });

  it('asks for no cash the other side lacks', () => {
    const s = poorWithSpare(); give(s, 1, 11); give(s, 1, 13);
    s.players[1]!.cash = 1500; const asked = find(s, 3)!.getCash;
    expect(asked).toBeGreaterThan(0);
    s.players[1]!.cash = asked - 1;
    expect(find(s, 3)?.getCash ?? 0).toBeLessThan(asked);
  });

  it('never gives away a space with a building', () => {
    const s = poorWithSpare(); give(s, 1, 11); give(s, 1, 13); give(s, 3, 12, 'park', 1);
    expect(find(s, 3)?.giveSpaces ?? []).not.toContain(12);
  });

  it('with setOnly, goes for a new split pair but not for a lone lot', () => {
    const w: Weights = { ...STYLE_WEIGHTS.builder, splitBonus: 1000 };
    const s = testState(); give(s, 2, 9); give(s, 1, 17);
    expect(find(s, 2, w)).toMatchObject({ to: 1, getSpaces: [17] });
    const lone = testState(); give(lone, 2, 9); give(lone, 1, 18);
    const keen: Weights = { ...w, tradeMargin: -1000 };
    expect(find(lone, 2, keen)).toBeNull();
    expect(find(lone, 2, { ...keen, proposeEvery: 'lap' })).toMatchObject({ to: 1, getSpaces: [18] });
  });

  it('asks for no lot of another zone', () => {
    const s = nearSet();
    expect(find(s, 3, { ...STYLE_WEIGHTS.trader, onlyZone: 'res' })).toMatchObject({ getSpaces: [10] });
    expect(find(s, 3, { ...STYLE_WEIGHTS.trader, onlyZone: 'mall' })).toBeNull();
  });

  it.each([['a station', [2, 25, 29], 5], ['a mixed lot', [1], 3]] as const)('asks for %s whatever its zone focus', (_, held, wanted) => {
    const s = testState(); s.current = 3; s.phase = { kind: 'manage' };
    for (const id of held) give(s, 3, id);
    give(s, 1, wanted);
    expect(find(s, 3, { ...STYLE_WEIGHTS.trader, onlyZone: 'off' })).toMatchObject({ to: 1, getSpaces: [wanted] });
  });

  it('can ask for a mortgaged space', () => {
    const s = nearSet(); s.holdings[10]!.mortgaged = true;
    const offer = find(s, 3)!;
    expect(offer).toMatchObject({ to: 1, getSpaces: [10] });
    expect(applyAction(s, 3, { type: 'proposeTrade', offer }).phase.kind).toBe('trade');
  });

  it('changes nothing it is given', () => {
    const s = poorWithSpare(); give(s, 1, 11); give(s, 1, 13);
    const v = viewFor(s, 3); const before = structuredClone(v);
    const offer = findOffer(v, 3, STYLE_WEIGHTS.trader)!;
    expect(v).toEqual(before);
    const copy = structuredClone(offer);
    evaluateOffer(v, 1, offer, STYLE_WEIGHTS.hoarder);
    expect(v).toEqual(before);
    expect(offer).toEqual(copy);
  });
});

describe('deciding', () => {
  it('a rival answering a trade returns respondTrade with the reason', () => {
    const s = testState(); give(s, 2, 1); s.phase = { kind: 'trade', offer: o({ giveCash: 500, getSpaces: [1] }), resume: { kind: 'manage' } };
    expect(decide(viewFor(s, 2), 2, STYLE_WEIGHTS.builder)).toEqual({ type: 'respondTrade', accept: true, reason: 'Deal.' });
  });

  it('offers a trade before building, and builds once it has', () => {
    const s = nearSet(); give(s, 3, 33);
    expect(decide(viewFor(s, 3), 3, STYLE_WEIGHTS.trader).type).toBe('proposeTrade');
    s.players[3]!.lastOfferLap[1] = 0;
    expect(decide(viewFor(s, 3), 3, STYLE_WEIGHTS.trader).type).toBe('build');
  });

  it('never offers a trade while in debt', () => {
    const s = nearSet(); s.payments = [{ from: 3, to: 1, amount: 1520, reason: 'rent' }]; s.phase = { kind: 'pay', then: { kind: 'manage' } };
    expect(decide(viewFor(s, 3), 3, STYLE_WEIGHTS.trader).type).toBe('mortgage');
  });
});

/** The rules for finding an offer, spelled out the slow way on full copies. */
function slowFindOffer(v: GameState, me: PlayerId, w: Weights): TradeOffer | null {
  const plain = (p: PlayerId): number[] => v.holdings.flatMap((h, id) => (h.owner === p && h.building === null ? [id] : []));
  const sets = (s: GameState): number[] => s.board.districts.filter(d => d.lotIds.every(id => s.holdings[id]!.owner === me)).map(d => d.id);
  const pairs = (s: GameState): number => [8, 9, 10, 11, 12, 13, 14, 15, 32, 33, 34, 35, 36, 37, 38, 39]
    .filter(id => s.holdings[id]!.owner === me && s.holdings[id + 8]!.owner === me).length;
  const reserve = w.reserveMult * Math.max(...v.holdings.map((h, id) => (h.owner === me ? 0 : rentFor(v, id))));

  const offers: TradeOffer[] = [];
  for (const { id: to } of v.players.filter(p => p.id !== me && !p.bankrupt)) {
    for (const space of plain(to)) {
      const base = { from: me, to, getSpaces: [space], getCash: 0 };
      for (const m of [1, 1.25, 1.5, 2, 2.5, 3]) offers.push({ ...base, giveSpaces: [], giveCash: Math.round(v.board.spaces[space]!.price * m / 10) * 10 });
      for (const mine of plain(me)) {
        for (const cash of [0, 50, -50, 100, -100]) offers.push({ ...base, giveSpaces: [mine], giveCash: Math.max(0, cash), getCash: Math.max(0, -cash) });
      }
    }
  }

  let best: { offer: TradeOffer; gain: number; paid: number } | null = null;
  for (const offer of offers) {
    if (validateOffer(v, offer) !== null) continue;
    if (offer.giveCash > 0 && v.players[me]!.cash - offer.giveCash < reserve) continue;
    const after = structuredClone(v); applyTrade(after, offer);
    if (w.proposeEvery === 'setOnly' && !sets(after).some(id => !sets(v).includes(id)) && pairs(after) <= pairs(v)) continue;
    const theirW = weightsFor(v, offer.to);
    const helped = score(after, offer.to, theirW) > score(v, offer.to, theirW) || netWorth(after, offer.to) > netWorth(v, offer.to);
    if (netWorth(v, offer.to) >= 0.8 * v.target && helped) continue;
    const gain = score(after, me, w) - score(v, me, w);
    if (gain <= w.tradeMargin || !evaluateOffer(v, offer.to, offer, theirW).accept) continue;
    const paid = offer.giveCash - offer.getCash;
    if (best === null || gain > best.gain + 1e-6 || (gain > best.gain - 1e-6 && paid < best.paid)) best = { offer, gain, paid };
  }
  return best && best.offer;
}

describe('whole games', () => {
  it.each([3, 5])('rivals trade and finish legally, always picking the best offer: seed %i', seed => {
    let s = newGame({ seed, rivals: 3, length: 'medium' }, { seats: ['trader', 'builder', 'hoarder', 'trader'] });
    let offers = 0; let compared = 0;
    for (let i = 0; i < 5000 && s.phase.kind !== 'over'; i++) {
      const p = actorOf(s)!; const v = viewFor(s, p);
      const action = decide(v, p, weightsFor(s, p));
      expect(isLegal(s, p, action)).toBeNull();
      if (action.type === 'proposeTrade') offers += 1;
      if (s.phase.kind === 'manage' && s.round % 8 === 0) {
        expect(findOffer(v, p, weightsFor(s, p))).toEqual(slowFindOffer(v, p, weightsFor(s, p)));
        compared += 1;
      }
      s = applyAction(s, p, action);
    }
    expect(s.phase.kind).toBe('over');
    expect(offers).toBeGreaterThan(0);
    expect(compared).toBeGreaterThan(0);
  }, 60_000);
});
