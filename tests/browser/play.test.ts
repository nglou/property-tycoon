import type { Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { forceDice, give, place, setEvent, testState } from '../../src/engine/testing';
import type { GameState, Phase } from '../../src/engine/types';
import { SAVE_KEY, type SaveFile } from '../../src/ui/storage';
import { openPage } from './harness';

const storageOf = (state: GameState) => {
  const file: SaveFile = { format: 1, state, playedMs: 0 };
  return { [SAVE_KEY]: JSON.stringify(file) };
};
const savedState = async (page: Page): Promise<GameState> =>
  (JSON.parse((await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY))!) as SaveFile).state;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const turn = (page: Page) => page.getByRole('region', { name: 'Turn' });

/** Longer than the time a new button ignores clicks for. */
const settle = (page: Page) => page.waitForTimeout(350);

async function continueGame(state: GameState, size: { width?: number; height?: number } = {}) {
  const opened = await openPage({ storage: storageOf(state), ...size });
  await button(opened.page, 'Continue').click();
  await settle(opened.page);
  return opened;
}

/** A small seeded generator (mulberry32), so that a failing run can be repeated. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

describe('playing in the browser', () => {
  it('plays a whole short game by clicking', async () => {
    const { page, errors, requests, close } = await openPage();
    await page.clock.install();
    await page.getByLabel('Setup code (optional)').fill('S1-000005');
    await button(page, 'Start game').click();

    const random = seeded(5);
    const clicked = new Set<string>();
    const over = page.getByRole('heading', { name: 'Game over' });
    for (let step = 0; !(await over.isVisible()); step++) {
      if (step === 5000) throw new Error(`still playing after 5000 steps:\n${await page.locator('body').innerText()}`);
      await page.clock.fastForward(400); // a rival's move, or the time a new button ignores clicks for
      if (await turn(page).getByText("'s move.").isVisible()) continue;
      const buttons = await page.locator('.right button:enabled').all();
      const names = await Promise.all(buttons.map((one) => one.innerText()));
      if (names.length === 0) continue;
      const preferred = names.findIndex((name) => /^(Roll|Buy|End turn)/.test(name));
      const chosen = preferred >= 0 && random() < 0.7 ? preferred : Math.floor(random() * names.length);
      await buttons[chosen]!.click();
      clicked.add(names[chosen]!.split(/[\s$]/)[0]!);
    }

    expect(await page.getByText(/ won by reaching \$7,000\.| went bankrupt, so nobody won\.| won as the last player standing\./).isVisible()).toBe(true);
    expect([...clicked]).toEqual(expect.arrayContaining(['Roll', 'Buy', 'End', 'Send', 'Bid']));
    expect(errors).toEqual([]); expect(requests).toEqual([]); await close();
  }, 120_000);

  it('Review Focus 1: a double-click on Roll takes no second decision', async () => {
    const s = testState();
    forceDice(s, [1, 2]);
    const { page, errors, close } = await continueGame(s);
    await button(page, 'Roll dice').dblclick();
    expect(await turn(page).getByRole('heading', { name: 'Old Town 2' }).isVisible()).toBe(true);
    const saved = await savedState(page);
    expect(saved.phase).toEqual({ kind: 'buy', spaceId: 3 });
    expect(saved.holdings[3]!.owner).toBeNull();
    await settle(page);
    await button(page, 'Buy for $100').click();
    expect((await savedState(page)).holdings[3]!.owner).toBe(0);
    expect(errors).toEqual([]); await close();
  });

  it('Review Focus 1: a button ignores clicks just after it appears, wherever it is', async () => {
    const s = testState();
    forceDice(s, [1, 2]);
    const { page, close } = await continueGame(s);
    const ownerAfter = (wait: number) => page.evaluate(async ([ms, key]) => {
      await new Promise((done) => setTimeout(done, ms));
      [...document.querySelectorAll('button')].find((one) => one.innerText === 'Buy for $100')!.click();
      return JSON.parse(localStorage.getItem(key)!).state.holdings[3].owner as number | null;
    }, [wait, SAVE_KEY] as const);
    // Within the page, so that the time between the clicks doesn't depend on the test's own speed.
    await page.evaluate(() => {
      [...document.querySelectorAll('button')].find((one) => one.innerText === 'Roll dice')!.click();
    });
    expect(await ownerAfter(0)).toBeNull();
    expect(await ownerAfter(350)).toBe(0);
    await close();
  });

  it('Review Focus 1: a double-click does not roll twice, sell twice or undo a mortgage', async () => {
    const s = testState();
    give(s, 0, 2); give(s, 0, 9, 'condo', 3);
    forceDice(s, [1, 1], [1, 2]);
    const { page, close } = await continueGame(s);
    await button(page, 'Roll dice').dblclick(); // doubles, onto the player's own station
    expect((await savedState(page)).phase.kind).toBe('roll');
    expect((await savedState(page)).players[0]!.position).toBe(2);
    await button(page, 'Willow Close 2').click();
    await settle(page);
    await button(page, 'Sell a level for $40').dblclick();
    expect((await savedState(page)).holdings[9]!.level).toBe(2);
    await button(page, 'North Station').click();
    await settle(page);
    await button(page, 'Mortgage for $100').dblclick();
    expect((await savedState(page)).holdings[2]!.mortgaged).toBe(true);
    await close();
  });

  it('Review Focus 1: a double-click on the sale that covers a debt leaves the next space alone', async () => {
    const s = testState();
    s.phase = { kind: 'pay', then: { kind: 'manage' } };
    s.payments = [{ from: 0, to: 3, amount: 300, reason: 'rent' }];
    s.players[0]!.cash = 260;
    give(s, 0, 8, 'condo', 2); give(s, 0, 9, 'townhouses', 1);
    const { page, close } = await continueGame(s);
    const sale = button(page, 'Sell a level for $40');
    // Low on the button, where the next row's button arrives once the "short" lines above are gone.
    const { height } = (await sale.boundingBox())!;
    await sale.dblclick({ position: { x: 100, y: height - 6 } });
    const saved = await savedState(page);
    expect(saved.holdings[8]).toMatchObject({ building: 'condo', level: 1 });
    expect(saved.holdings[9]).toMatchObject({ building: 'townhouses', level: 1 });
    expect(saved.players[0]!.cash).toBe(300);
    await close();
  });

  it('takes separate clicks on the same button one after another', async () => {
    const s = testState();
    s.phase = { kind: 'manage' };
    give(s, 0, 9, 'condo', 3);
    const { page, close } = await continueGame(s);
    await button(page, 'Willow Close 2').click();
    const { x, y } = (await button(page, 'Sell a level for $40').boundingBox())!;
    for (const level of [2, 1, 0]) {
      await page.waitForTimeout(600); // slower than a double-click, so the browser counts each as a first click
      await page.mouse.click(x + 20, y + 10);
      expect((await savedState(page)).holdings[9]!.level).toBe(level);
    }
    await close();
  });

  for (const [what, spaceId, name] of [['built', 9, /^Condo tower level 3/], ['empty', 1, /^Apartments/]] as const) {
    // On the empty lot this is the second choice, so the first is in view too.
    it(`shows a build button on a selected ${what} lot without scrolling at 1366 x 650`, async () => {
      const s = testState();
      s.phase = { kind: 'manage' };
      for (const id of [1, 2, 3, 6, 7, 8, 9, 10, 24, 25]) give(s, 0, id);
      give(s, 0, 9, 'condo', 2); give(s, 1, 17, 'factory', 1);
      setEvent(s, 'housingBoom');
      const { page, close } = await continueGame(s);
      await page.locator(`[data-space="${spaceId}"]`).press('Enter');
      const card = (await page.getByRole('region', { name: 'Space details' }).boundingBox())!;
      const build = (await page.getByRole('button', { name }).boundingBox())!;
      expect(build.y + build.height).toBeLessThanOrEqual(card.y + card.height);
      const list = (await page.getByRole('region', { name: 'Your spaces' }).boundingBox())!;
      expect(list.height).toBeGreaterThanOrEqual(80);
      expect(list.y + list.height).toBeLessThanOrEqual(650);
      await close();
    });
  }

  describe('Review Focus 5: every button is reachable in a small window', () => {
    const phases: Phase[] = [
      { kind: 'roll' },
      { kind: 'chooseSide', dice: [6, 5], split: 2, landing: { A: 2, B: 2 } },
      { kind: 'buy', spaceId: 47 },
      { kind: 'auction', spaceId: 47, bidders: [0, 1, 2, 3], bids: {} },
      { kind: 'pay', then: { kind: 'manage' } },
      { kind: 'trade', offer: { from: 3, to: 0, giveSpaces: [43, 44, 45], giveCash: 250, getSpaces: [2, 5, 25], getCash: 0 }, resume: { kind: 'manage' } },
      { kind: 'manage' },
    ];
    for (const [width, height] of [[1366, 650], [1920, 950]] as const) {
      for (const phase of phases) {
        it(`${phase.kind} at ${width} x ${height}`, async () => {
          const s = testState();
          for (const id of [1, 2, 5, 6, 7, 8, 9, 10, 16, 17, 18, 24, 25, 26, 27, 32, 33, 34, 40, 41]) give(s, 0, id);
          give(s, 0, 9, 'condo', 2); give(s, 0, 26, 'hotel', 1);
          give(s, 1, 35, 'factory', 1); give(s, 2, 21, 'foodCourt', 3);
          for (const id of [43, 44, 45]) give(s, 3, id);
          place(s, 0, 31);
          setEvent(s, 'factoryStrike');
          for (let i = 0; i < 8; i++) s.log.push({ round: 1, player: 1, text: 'The Hoarder built Recycling plant (level 1) on Rowan Gardens 1 for $32.' });
          s.phase = phase;
          if (phase.kind === 'pay') {
            s.payments = [{ from: 0, to: 3, amount: 9000, reason: 'rent' }]; // more than can be raised
          }
          const { page, close } = await continueGame(s, { width, height });
          await page.locator('[data-space="1"]').press('Enter'); // a mixed lot, which has the longest list of buildings

          // Runs in the page, and scrolls only what a player could scroll.
          const problems = await page.evaluate(() => {
            const found: string[] = [];
            const inside = (a: DOMRect, b: { left: number; top: number; right: number; bottom: number }) =>
              a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
            const screen = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
            const page = document.scrollingElement!;
            if (page.scrollHeight > innerHeight || page.scrollWidth > innerWidth) found.push('the page itself scrolls');

            const buttons = [...document.querySelectorAll<HTMLElement>('button:enabled')];
            if (buttons.length < 10) found.push(`only ${buttons.length} buttons`);
            for (const one of buttons) {
              const name = one.innerText;
              const panel = one.closest<HTMLElement>('.panel');
              if (panel && /auto|scroll/.test(getComputedStyle(panel).overflowY)) {
                panel.scrollTop += one.getBoundingClientRect().top - panel.getBoundingClientRect().top - (panel.clientHeight - one.offsetHeight) / 2;
              }
              const box = one.getBoundingClientRect();
              if (!inside(box, screen) || (panel && !inside(box, panel.getBoundingClientRect()))) found.push(`${name} is out of reach`);
              const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
              if (!hit || !one.contains(hit)) found.push(`${name} is covered`);
            }

            for (const tile of document.querySelectorAll('.tile .face')) {
              const box = tile.getBoundingClientRect();
              const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
              if (!hit?.closest('.tile')) found.push(`space ${tile.parentElement!.dataset['space']} is covered`);
            }

            const boxes = [...document.querySelectorAll('.panel, .menu, .caption, .notice')];
            boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
              const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
              if (p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom) found.push(`${a.className} overlaps ${b.className}`);
              if (!inside(p, screen)) found.push(`${a.className} is partly off screen`);
            }));
            return found;
          });
          expect(problems).toEqual([]);
          await close();
        });
      }
    }
  });

  it('refuses bids that are too low, off the step or more than the cash', async () => {
    const s = testState();
    s.phase = { kind: 'auction', spaceId: 9, bidders: [0, 1, 2, 3], bids: {} };
    s.players[0]!.cash = 200;
    const { page, close } = await continueGame(s);
    const field = page.getByLabel('Your bid, in dollars');
    for (const [typed, reason] of [
      ['', 'The lowest bid is $10.'], ['5', 'The lowest bid is $10.'], ['15', 'Bids go up in steps of $10.'], ['210', "You don't have enough cash."],
    ] as const) {
      await field.fill(typed);
      expect(await button(page, 'Bid').isDisabled()).toBe(true);
      expect(await turn(page).getByText(reason).isVisible()).toBe(true);
    }
    await field.fill('200');
    await button(page, 'Bid').click();
    expect((await savedState(page)).phase).toMatchObject({ kind: 'auction', bids: { 0: 200 } });
    await close();
  });

  it('continues a saved game after closing the page', async () => {
    const s = testState();
    s.round = 12;
    give(s, 0, 9);
    forceDice(s, [1, 2]);
    const { page, errors, close } = await continueGame(s);
    await button(page, 'Roll dice').click();
    const before = [await turn(page).innerText(), await page.getByRole('region', { name: 'Race' }).innerText()];
    expect(before[0]).toContain('Buy for $100');
    expect(before[1]).toContain('Round 12');
    expect(before[1]).toContain('$1,500');

    const context = page.context();
    await page.close();
    const again = await context.newPage();
    await again.goto(page.url());
    expect(await again.getByText('Round 12, your net worth $1,600').isVisible()).toBe(true);
    await button(again, 'Continue').click();
    expect([await turn(again).innerText(), await again.getByRole('region', { name: 'Race' }).innerText()]).toEqual(before);
    expect(errors).toEqual([]); await close();
  });

  it('saves a new game at once, so that a reload does not bring back the older one', async () => {
    const s = testState();
    s.round = 12;
    const { page, close } = await openPage({ storage: storageOf(s) });
    await button(page, 'Start game').click();
    await settle(page);
    await button(page, 'Replace it').click();
    await page.reload();
    expect(await page.getByText('Round 1, your net worth $1,500').isVisible()).toBe(true);
    await close();
  });

  it('asks before replacing a game in progress', async () => {
    const s = testState();
    s.round = 12;
    const { page, close } = await openPage({ storage: storageOf(s) });
    const question = page.getByText('Start a new game? This replaces your game in round 12.');
    await button(page, 'Start game').dblclick();
    expect(await question.isVisible()).toBe(true);
    expect((await savedState(page)).round).toBe(12);
    await button(page, 'Keep it').click();
    expect(await question.isVisible()).toBe(false);
    expect((await savedState(page)).round).toBe(12);
    await close();
  });

  it('replaces a finished game without asking', async () => {
    const s = testState();
    s.phase = { kind: 'over', winner: 1, reason: 'target' };
    const { page, close } = await openPage({ storage: storageOf(s) });
    await button(page, 'See the result').click();
    expect(await page.getByText('The Hoarder won by reaching $10,000.').isVisible()).toBe(true);
    await button(page, 'New game').click();
    await button(page, 'Start game').click();
    expect(await page.getByRole('heading', { name: 'Race to $10,000' }).isVisible()).toBe(true);
    await close();
  });

  it('says when a save cannot be opened', async () => {
    const message = "Your saved game couldn't be opened. You can start a new one.";
    const { page, errors, close } = await openPage({ storage: { [SAVE_KEY]: 'nonsense' } });
    expect(await page.getByText(message).isVisible()).toBe(true);
    expect(await button(page, 'Continue').count()).toBe(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe('nonsense');
    expect(errors).toEqual([]); await close();
  });

  it('says so too when a save looks sound but its game cannot be shown', async () => {
    const s = testState();
    delete (s as Partial<GameState>).log;
    const storage = storageOf(s);
    const { page, errors, close } = await openPage({ storage });
    await button(page, 'Continue').click();
    expect(await page.getByText("Your saved game couldn't be opened. You can start a new one.").isVisible()).toBe(true);
    expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe(storage[SAVE_KEY]);
    expect(await button(page, 'Continue').count()).toBe(0);
    await button(page, 'Start game').click(); // the save may be good all the same, so it isn't replaced unasked
    expect(await page.getByText('Start a new game? This replaces your game in round 1.').isVisible()).toBe(true);
    expect(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)).toBe(storage[SAVE_KEY]);
    await settle(page);
    await button(page, 'Replace it').click();
    expect(await turn(page).isVisible()).toBe(true);
    expect(errors).toEqual([]); await close();
  });

  it('keeps the game when a screen fails in the middle of it', async () => {
    const s = testState();
    s.round = 12;
    forceDice(s, [1, 2]);
    const { page, errors, close } = await continueGame(s);
    await page.evaluate(() => {
      // Fails once, while the recent moves are drawn.
      const { reverse } = Array.prototype;
      Array.prototype.reverse = () => { Array.prototype.reverse = reverse; throw new Error('broken on purpose'); };
    });
    await button(page, 'Roll dice').click();
    expect(await page.getByText('Something went wrong and your game was closed. You can continue it from the last move.').isVisible()).toBe(true);
    expect(await page.getByText("couldn't be opened").count()).toBe(0);
    await button(page, 'Start game').click();
    expect(await page.getByText('Start a new game? This replaces your game in round 12.').isVisible()).toBe(true);
    await button(page, 'Continue').click();
    expect(await button(page, 'Buy for $100').isVisible()).toBe(true);
    expect((await savedState(page)).round).toBe(12);
    expect(errors).toEqual([]); await close();
  });

  it('says when the browser is not saving, and keeps the game while the page is open', async () => {
    const { page, errors, close } = await openPage();
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
    await button(page, 'Start game').click();
    const warning = page.getByText("This browser isn't saving your game. Keep this page open.");
    expect(await warning.isVisible()).toBe(true);
    await button(page, 'Menu').click();
    await button(page, 'Continue').click();
    expect(await warning.isVisible()).toBe(true);
    expect(errors).toEqual([]); await close();
  });

  it('names the space under the pointer or with the focus', async () => {
    const s = testState();
    give(s, 1, 9, 'condo', 2);
    const { page, close } = await continueGame(s);
    const caption = page.getByText('Willow Close 2, Residential, owned by The Hoarder, Condo tower level 2');
    await page.locator('[data-space="9"]').hover({ force: true });
    expect(await caption.isVisible()).toBe(true);
    await page.mouse.move(1, 1);
    expect(await caption.isVisible()).toBe(false);
    await page.locator('[data-space="9"]').focus();
    expect(await caption.isVisible()).toBe(true);
    await close();
  });
});
