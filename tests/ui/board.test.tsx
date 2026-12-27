import { render } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { give, place, testState } from '../../src/engine/testing';
import type { GameState } from '../../src/engine/types';
import { Board } from '../../src/ui/board/board';

const draw = (view: GameState, selected: number | null = null, highlights: number[] = []): string =>
  render(<Board view={view} selected={selected} highlights={highlights} onSelect={() => {}} onPoint={() => {}} />);
const count = (html: string, text: string): number => html.split(text).length - 1;

describe('Board', () => {
  it('names every space for screen readers, with owner and building', () => {
    const s = testState();
    give(s, 1, 9, 'condo', 2);
    give(s, 0, 2);
    const html = draw(s);
    expect(html).toContain('aria-label="North Station, owned by you"');
    expect(count(html, 'role="button"')).toBe(48);
    expect(html).toContain('aria-label="Willow Close 2, Residential, owned by The Hoarder, Condo tower level 2"');
    expect(html).toContain('aria-label="Willow Close 3, Residential, for sale at $100"');
    expect(html).toContain('aria-label="GO"');
  });

  it('says when a space is mortgaged, and hatches it', () => {
    const s = testState();
    give(s, 2, 2);
    s.holdings[2]!.mortgaged = true;
    const html = draw(s);
    expect(html).toContain(`aria-label="${s.board.spaces[2]!.name}, owned by The Builder, mortgaged"`);
    expect(count(html, 'class="hatch"')).toBe(1);
  });

  it('strips owned tiles in the colour of the owner', () => {
    const s = testState();
    give(s, 0, 9);
    give(s, 3, 10);
    const html = draw(s);
    expect(count(html, 'class="owner"')).toBe(2);
    expect(html).toMatch(/class="owner"[^>]*fill="#d62839"/);
    expect(html).toMatch(/class="owner"[^>]*fill="#c65d00"/);
  });

  it('marks GO, stations and City Hall', () => {
    const html = draw(testState());
    expect(count(html, '>GO</text>')).toBe(1);
    expect(count(html, '>T</text>')).toBe(4);
    expect(count(html, '>?</text>')).toBe(2);
  });

  it('draws a block in the zone of the building type, taller with each level', () => {
    const s = testState();
    // Space 1 is a mixed lot, so only the building can say which colour to use.
    give(s, 1, 1, 'skyscraper', 1);
    expect(draw(s)).toContain('data-height="13" data-colour="#346ba8"');
    give(s, 1, 1, 'skyscraper', 2);
    expect(draw(s)).toContain('data-height="27"');
    give(s, 1, 1, 'skyscraper', 3);
    expect(draw(s)).toContain('data-height="48"');
  });

  it('outlines the selected tile and the highlighted tiles differently', () => {
    const html = draw(testState(), 9, [10, 18]);
    expect(count(html, 'class="outline selected"')).toBe(1);
    expect(count(html, 'class="outline highlight"')).toBe(2);
  });

  it('shows no pawn for a bankrupt player', () => {
    const s = testState();
    place(s, 1, 9);
    expect(count(draw(s), 'class="pawn"')).toBe(4);
    s.players[1]!.bankrupt = true;
    const html = draw(s);
    expect(count(html, 'class="pawn"')).toBe(3);
    expect(html).not.toContain('#5b3fa0');
  });
});
