import { render } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { encodeSetup } from '../../src/engine/setup';
import { testState } from '../../src/engine/testing';
import { setupFrom, StartScreen } from '../../src/ui/screens/start';
import { money, playerColour, ZONE_COLOURS, ZONE_NAMES } from '../../src/ui/theme';

describe('setupFrom', () => {
  it('uses the form and the fresh seed when no code is typed', () => {
    expect(setupFrom({ rivals: 2, length: 'short', code: '  ' }, 77)).toEqual({ seed: 77, rivals: 2, length: 'short' });
  });
  it('lets a typed code decide everything', () => {
    const code = encodeSetup({ seed: 5, rivals: 3, length: 'long' });
    expect(setupFrom({ rivals: 1, length: 'short', code: code.toLowerCase() }, 77)).toEqual({ seed: 5, rivals: 3, length: 'long' });
  });
  it('refuses a code it cannot read', () => expect(setupFrom({ rivals: 1, length: 'short', code: 'M3-??' }, 77)).toBeNull());
});

describe('StartScreen', () => {
  it('shows each length with how long it takes', () => {
    const html = render(<StartScreen saved={{ kind: 'none' }} onStart={() => {}} onContinue={() => {}} />);
    for (const minutes of [25, 45, 75]) expect(html).toContain(`about ${minutes} minutes`);
  });
});

describe('theme', () => {
  it('writes money with a dollar sign, commas and a leading minus', () => {
    expect(money(1250)).toBe('$1,250');
    expect(money(-40)).toBe('-$40');
  });
  it('colours the human and each rival style as the mockup does', () => {
    const player = testState().players[0]!;
    const colours = ([null, 'hoarder', 'builder', 'trader'] as const).map((style) => playerColour({ ...player, style }));
    expect(colours).toEqual(['#d62839', '#5b3fa0', '#0b7a75', '#c65d00']);
  });
  it('has a name and colours for every zone', () => {
    expect(ZONE_NAMES).toEqual({ res: 'Residential', mall: 'Malls', ind: 'Industrial', off: 'Offices', mixed: 'Mixed use' });
    expect(ZONE_COLOURS.res).toEqual({ fill: '#cfe8c9', edge: '#6aa35f', bld: '#4f8f45' });
    expect(Object.keys(ZONE_COLOURS).sort()).toEqual(Object.keys(ZONE_NAMES).sort());
  });
});
