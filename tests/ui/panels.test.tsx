import type { ComponentChild } from 'preact';
import { render } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { viewFor } from '../../src/ai/view';
import { applyAction } from '../../src/engine/game';
import { give, place, setEvent, testState } from '../../src/engine/testing';
import type { Action, GameState, Phase } from '../../src/engine/types';
import { bidRefusal } from '../../src/ui/panels/auction';
import { MovesPanel } from '../../src/ui/panels/moves';
import { PropertyList } from '../../src/ui/panels/property-list';
import { RacePanel } from '../../src/ui/panels/race';
import { SpaceCard } from '../../src/ui/panels/space-card';
import { TurnPanel } from '../../src/ui/panels/turn';
import { ResultScreen } from '../../src/ui/screens/result';
import { StartScreen } from '../../src/ui/screens/start';

const nothing = () => {};
const words = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const text = (node: ComponentChild) => words(render(<>{node}</>));
const turnPanel = (s: GameState) => <TurnPanel view={viewFor(s, 0)} act={nothing} onSelect={nothing} />;

/** Whether the button with exactly these words is enabled, or null when there is none. */
function enabled(node: ComponentChild, label: string): boolean | null {
  const buttons = [...render(<>{node}</>).matchAll(/<button([^>]*)>(.*?)<\/button>/gs)];
  const button = buttons.find(([, , inside]) => words(inside!) === label);
  return button ? !/\bdisabled\b/.test(button[1]!) : null;
}

function inPhase(phase: Phase): GameState {
  const s = testState();
  s.phase = phase;
  return s;
}

/** Seat 0 owing The Trader rent. */
function inDebt(cash: number, amount = 300): GameState {
  const s = inPhase({ kind: 'pay', then: { kind: 'manage' } });
  s.payments = [{ from: 0, to: 3, amount, reason: 'rent' }];
  s.players[0]!.cash = cash;
  return s;
}

describe('TurnPanel', () => {
  it('roll: offers the dice', () => {
    const s = testState();
    expect(text(turnPanel(s))).toBe('Your turn. Roll dice');
    expect(enabled(turnPanel(s), 'Roll dice')).toBe(true);
    s.turn.extraRollUsed = true;
    expect(text(turnPanel(s))).toContain('You rolled doubles, so roll again.');
  });

  it('chooseSide: shows what each side costs or offers', () => {
    const s = inPhase({ kind: 'chooseSide', dice: [2, 4], split: 1, landing: { A: 11, B: 19 } });
    place(s, 0, 5);
    give(s, 2, 11, 'townhouses', 1);
    s.board.spaces[19]!.price = 120;
    give(s, 2, 17, 'foodCourt', 2);
    const shown = text(turnPanel(s));
    expect(shown).toContain('You rolled 6. Which way?');
    expect(shown).toContain('Residential Maple Row 1 Pay $40 rent to The Builder');
    expect(shown).toContain('Malls Arcade Row 1 For sale at $120 plus $20 in fees on the way');
  });

  it('chooseSide: names your own space, a city event, GO and a space that charges nothing', () => {
    const s = testState();
    place(s, 0, 31);
    s.phase = { kind: 'chooseSide', dice: [6, 5], split: 2, landing: { A: 2, B: 2 } };
    give(s, 0, 2);
    expect(text(turnPanel(s))).toContain('North Station Your own space Collect $400 at GO');
    s.phase = { ...s.phase, dice: [6, 3], landing: { A: 0, B: 0 } };
    expect(text(turnPanel(s))).toContain('GO Collect $400 at GO');
    place(s, 0, 30);
    s.phase = { ...s.phase, dice: [1, 1], landing: { A: 32, B: 40 } };
    give(s, 1, 32); s.holdings[32]!.mortgaged = true;
    expect(text(turnPanel(s))).toContain('No rent to pay to The Hoarder');
    place(s, 0, 31);
    s.board.spaces[3]!.kind = 'event';
    s.phase = { ...s.phase, dice: [6, 6], landing: { A: 3, B: 3 } };
    expect(text(turnPanel(s))).toContain('City event');
  });

  it('buy: shows the price, the rent and the cash', () => {
    const s = inPhase({ kind: 'buy', spaceId: 9 });
    s.board.spaces[9]!.price = 120;
    const shown = text(turnPanel(s));
    for (const part of ['Willow Close 2', 'Price $120', 'Rent now $10', 'Your cash $1,500']) expect(shown).toContain(part);
    expect(enabled(turnPanel(s), 'Buy for $120')).toBe(true);
    expect(enabled(turnPanel(s), 'Send to auction')).toBe(true);
    expect(shown).not.toContain('mortgage');
  });

  it('buy: when short, says why and points to mortgages if there are any to take', () => {
    const s = inPhase({ kind: 'buy', spaceId: 9 });
    s.players[0]!.cash = 99;
    expect(enabled(turnPanel(s), 'Buy for $100')).toBe(false);
    expect(text(turnPanel(s))).toContain("You don't have enough cash.");
    expect(text(turnPanel(s))).not.toContain('mortgage');
    give(s, 0, 1);
    expect(text(turnPanel(s))).toContain('You can mortgage your other spaces first: choose one on the board.');
  });

  it('auction: explains the rules and takes a bid', () => {
    const s = inPhase({ kind: 'auction', spaceId: 9, bidders: [0, 1], bids: {} });
    const shown = text(turnPanel(s));
    for (const part of ['Willow Close 2', 'List price $100', 'Your cash $1,500', 'Bids are secret. The highest wins and ties go to whoever bid first.']) {
      expect(shown).toContain(part);
    }
    expect(render(turnPanel(s))).toMatch(/<input[^>]*step="10"/);
    expect(enabled(turnPanel(s), 'Bid')).toBe(true);
    expect(enabled(turnPanel(s), 'Pass')).toBe(true);
  });

  it('auction: the bid field refuses other steps and more than the cash', () => {
    const s = inPhase({ kind: 'auction', spaceId: 9, bidders: [0, 1], bids: {} });
    s.players[0]!.cash = 200;
    const view = viewFor(s, 0);
    for (const low of [NaN, 0, 5, -10]) expect(bidRefusal(view, low)).toBe('The lowest bid is $10.');
    expect(bidRefusal(view, 15)).toBe('Bids go up in steps of $10.');
    expect(bidRefusal(view, 210)).toBe("You don't have enough cash.");
    expect(bidRefusal(view, 200)).toBeNull();
    expect(bidRefusal(view, 10)).toBeNull();
  });

  it('pay: shows the debt and what each space would raise', () => {
    const s = inDebt(120);
    give(s, 0, 9, 'condo', 1); give(s, 0, 2); give(s, 0, 1); s.holdings[1]!.mortgaged = true;
    const shown = text(turnPanel(s));
    expect(shown).toContain("You owe The Trader $300 rent. You're $180 short.");
    expect(enabled(turnPanel(s), 'Sell a level for $40')).toBe(true);
    expect(enabled(turnPanel(s), 'Mortgage for $100')).toBe(true);
    expect(shown).not.toContain('Lift the mortgage');
  });

  it('pay: words a fee', () => {
    const s = inDebt(0);
    s.payments[0] = { from: 0, to: 2, amount: 20, reason: 'food court fee' };
    expect(text(turnPanel(s))).toContain("You owe The Builder a $20 food court fee. You're $20 short.");
  });

  it('pay: can be paid from exactly the amount owed', () => {
    expect(enabled(turnPanel(inDebt(299)), 'Pay $300')).toBe(false);
    expect(enabled(turnPanel(inDebt(300)), 'Pay $300')).toBe(true);
    expect(text(turnPanel(inDebt(300)))).not.toContain('short');
  });

  it('pay: offers bankruptcy only when nothing else would cover the debt', () => {
    const s = inDebt(200);
    give(s, 0, 2); // mortgages for $100
    expect(enabled(turnPanel(s), 'Declare bankruptcy')).toBeNull();
    s.players[0]!.cash = 199;
    expect(enabled(turnPanel(s), 'Declare bankruptcy')).toBe(true);
  });

  it('trade: words the offer', () => {
    const s = testState();
    give(s, 3, 2); give(s, 0, 1);
    s.current = 3;
    s.phase = {
      kind: 'trade', resume: { kind: 'manage' },
      offer: { from: 3, to: 0, giveSpaces: [2], giveCash: 50, getSpaces: [1], getCash: 0 },
    };
    expect(text(turnPanel(s))).toContain('The Trader offers you North Station and $50 for Old Town 1.');
    expect(enabled(turnPanel(s), 'Accept')).toBe(true);
    expect(enabled(turnPanel(s), 'Reject')).toBe(true);
  });

  it('manage: ends the turn', () => {
    const s = inPhase({ kind: 'manage' });
    expect(text(turnPanel(s))).toContain('Build, or manage your spaces.');
    expect(enabled(turnPanel(s), 'End turn')).toBe(true);
  });

  it("says whose move it is when it isn't the human's", () => {
    const s = testState();
    s.current = 1;
    expect(text(turnPanel(s))).toBe("The Hoarder's move.");
    s.current = 0;
    s.phase = { kind: 'auction', spaceId: 9, bidders: [0, 1, 2], bids: { 0: 50, 1: 60 } };
    expect(text(turnPanel(s))).toBe("The Builder's move.");
  });
});

describe('RacePanel', () => {
  it('shows the race, the cash, the round and the event', () => {
    const s = testState();
    s.round = 12;
    give(s, 1, 2);
    s.players[2]!.bankrupt = true;
    setEvent(s, 'housingBoom');
    const shown = text(<RacePanel view={viewFor(s, 0)} />);
    for (const part of [
      'Race to $10,000', 'You $1,500', 'The Hoarder $1,700', 'The Builder Bankrupt', 'Your cash $1,500', 'Round 12',
      'Housing boom', 'Residential rent doubles.', '5 rounds left',
    ]) expect(shown).toContain(part);
    s.round = 16;
    expect(text(<RacePanel view={viewFor(s, 0)} />)).toContain('1 round left');
    s.round = 17;
    expect(text(<RacePanel view={viewFor(s, 0)} />)).toContain('Ends after this round');
  });
});

describe('MovesPanel', () => {
  it('shows the last 8 moves, newest first, split at the end of your last turn', () => {
    const s = testState();
    s.current = 1;
    const add = (player: number, line: string) => s.log.push({ round: 1, player, text: line });
    for (let i = 1; i <= 6; i++) add(0, `Mine ${i}.`);
    add(1, 'The Hoarder started a turn.');
    for (let i = 1; i <= 3; i++) add(1, `Theirs ${i}.`);
    expect(text(<MovesPanel view={viewFor(s, 0)} />)).toBe(
      'Recent moves Since your last turn Theirs 3. Theirs 2. Theirs 1. The Hoarder started a turn. Before that Mine 6. Mine 5. Mine 4. Mine 3.');
  });
});

describe('money in the log', () => {
  const latestMove = (s: GameState, action: Action) => {
    s = applyAction(s, s.current, action);
    return text(<MovesPanel view={viewFor(s, 0)} />);
  };
  it('has thousands separators, as in the panels', () => {
    expect(latestMove(inDebt(1500, 1200), { type: 'pay' })).toContain('You paid $1,200 rent to The Trader.');
  });
  it('has them in trade offers too', () => {
    const s = testState();
    give(s, 1, 2);
    const offer = { from: 0, to: 1, giveSpaces: [], giveCash: 1250, getSpaces: [2], getCash: 0 };
    expect(latestMove(s, { type: 'proposeTrade', offer })).toContain('You offered The Hoarder $1,250 for North Station.');
  });
});

describe('SpaceCard', () => {
  const card = (s: GameState, id: number) => <SpaceCard view={viewFor(s, 0)} spaceId={id} act={nothing} />;

  it('gives the rent with each reason', () => {
    const s = testState();
    give(s, 1, 6, 'townhouses', 1);
    setEvent(s, 'housingBoom');
    const shown = text(card(s, 6));
    for (const part of [
      'Riverside 1', 'Mixed use', 'Riverside', 'The Hoarder', 'Townhouses level 1', 'Rent $96',
      'Base rent $10', '×4 Townhouses level 1', '+20% East Station', '×2 Housing boom',
    ]) expect(shown).toContain(part);
    expect(enabled(card(s, 6), 'Sell a level for $25')).toBeNull();
  });

  it('describes stations, GO and City Hall', () => {
    const s = testState();
    expect(text(card(s, 2))).toContain('For sale at $200');
    expect(text(card(s, 2))).toContain('$15, $30, $60 or $120');
    expect(text(card(s, 0))).toContain('Collect $400');
    expect(text(card(s, 4))).toContain('city event');
  });

  it("offers money and buildings on the human's own space", () => {
    const s = inPhase({ kind: 'manage' });
    give(s, 0, 9);
    expect(enabled(card(s, 9), 'Mortgage for $50')).toBe(true);
    expect(enabled(card(s, 9), 'Townhouses $50')).toBe(true);
    s.holdings[9]!.mortgaged = true;
    expect(enabled(card(s, 9), 'Lift the mortgage for $55')).toBe(true);
    expect(enabled(card(s, 9), 'Townhouses $50')).toBe(false);
    expect(text(card(s, 9))).toContain('Lift the mortgage first.');
  });

  it('gives a reason shared by every button once', () => {
    const s = testState();
    s.current = 1;
    give(s, 0, 9);
    expect(text(card(s, 9)).split("It isn't your turn.")).toHaveLength(2);
  });
});

describe('PropertyList', () => {
  it("groups the human's spaces by district", () => {
    const s = testState();
    give(s, 0, 8); give(s, 0, 9, 'condo', 2); give(s, 0, 2); give(s, 1, 10);
    s.holdings[8]!.mortgaged = true;
    const shown = text(<PropertyList view={viewFor(s, 0)} onSelect={nothing} />);
    expect(shown).toContain('Willow Close 2 of 3 Willow Close 1 Mortgaged Willow Close 2 Condo tower level 2');
    expect(shown).toContain('Stations 1 of 4 North Station');
    expect(shown).not.toContain('Willow Close 3');
  });
  it('says when there are none', () => {
    expect(text(<PropertyList view={testState()} onSelect={nothing} />)).toContain("You don't own any spaces yet.");
  });
});

describe('ResultScreen', () => {
  const result = (phase: Phase, playedMs = 43 * 60_000) => {
    const s = inPhase(phase);
    s.round = 39;
    give(s, 1, 2);
    return text(<ResultScreen view={viewFor(s, 0)} playedMs={playedMs} onNewGame={nothing} />);
  };
  it('shows who won and how, the net worths, the rounds and the time', () => {
    const shown = result({ kind: 'over', winner: 1, reason: 'target' });
    for (const part of ['The Hoarder won by reaching $10,000.', 'The Hoarder $1,700', 'You $1,500', '39 rounds, 43 minutes']) {
      expect(shown).toContain(part);
    }
  });
  it('words the other endings', () => {
    expect(result({ kind: 'over', winner: 0, reason: 'lastStanding' })).toContain('You won as the last player standing.');
    expect(result({ kind: 'over', winner: null, reason: 'humanBankrupt' })).toContain('You went bankrupt, so nobody won.');
    expect(result({ kind: 'over', winner: 0, reason: 'target' }, 1000)).toContain('39 rounds, less than a minute');
  });
});

describe('StartScreen with a saved game', () => {
  const start = (state: GameState) =>
    text(<StartScreen saved={{ kind: 'ok', file: { format: 1, state, playedMs: 0 } }} onStart={nothing} onContinue={nothing} />);
  it('offers to continue, with the round and net worth', () => {
    const s = testState();
    s.round = 12;
    expect(start(s)).toContain('Round 12, your net worth $1,500 Continue');
  });
  it('offers the result of a finished game', () => {
    expect(start(inPhase({ kind: 'over', winner: 1, reason: 'target' }))).toContain('See the result');
  });
});
