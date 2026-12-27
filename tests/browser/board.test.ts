import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import type { Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { project, tileOf } from '../../src/ui/board/geometry';
import { openPage } from './harness';

const IDS = Array.from({ length: 48 }, (_, id) => id);
let folder: string;
let url: string;

beforeAll(async () => {
  const bundle = await build({
    entryPoints: [resolve(__dirname, 'board-fixture.tsx')],
    bundle: true, format: 'iife', platform: 'browser', target: 'es2022',
    jsx: 'automatic', jsxImportSource: 'preact', write: false,
  });
  const styles = await readFile(resolve(__dirname, '../../src/ui/styles.css'), 'utf8');
  folder = await mkdtemp(join(tmpdir(), 'property-tycoon-board-'));
  const file = join(folder, 'board.html');
  await writeFile(file, `<!doctype html><meta charset="utf-8"><style>${styles} #app { height: 100vh; }</style>`
    + `<body><div id="app"></div><script>${bundle.outputFiles[0]!.text.replace(/<\/script/gi, '<\\/script')}</script>`);
  url = pathToFileURL(file).href;
});

afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

/** Where the middle of a tile's ground is on screen, whatever stands on or in front of it. */
function middleOf(page: Page, id: number): Promise<{ x: number; y: number }> {
  const { x, y } = tileOf(id);
  return page.evaluate((at) => {
    const point = new DOMPoint(at.x, at.y).matrixTransform(document.querySelector<SVGSVGElement>('svg.board')!.getScreenCTM()!);
    return { x: point.x, y: point.y };
  }, project(x + 0.5, y + 0.5));
}

const lastSelected = (page: Page) => page.evaluate(() => window.calls.select.at(-1));
const lastPointed = (page: Page) => page.evaluate(() => window.calls.point.at(-1));

describe('the board', () => {
  for (const [width, height] of [[1366, 650], [1920, 950]] as const) {
    it(`passes a click on each tile to that tile, through buildings and pawns, at ${width} x ${height}`, async () => {
      const { page, errors, requests, close } = await openPage({ url, width, height });
      for (const id of IDS) {
        const { x, y } = await middleOf(page, id);
        await page.mouse.click(x, y);
        expect(await lastPointed(page)).toBe(id);
        expect(await lastSelected(page)).toBe(id);
      }
      expect(await page.evaluate(() => window.calls.select)).toEqual(IDS);
      expect(errors).toEqual([]); expect(requests).toEqual([]); await close();
    });
  }

  it('reports each tile that takes the focus, and selects it with Enter or Space', async () => {
    const { page, errors, close } = await openPage({ url });
    for (const id of IDS) {
      await page.locator(`[data-space="${id}"]`).focus();
      expect(await lastPointed(page)).toBe(id);
      await page.keyboard.press(id % 2 === 0 ? 'Enter' : 'Space');
      expect(await lastSelected(page)).toBe(id);
    }
    expect(await page.evaluate(() => window.calls.select)).toEqual(IDS);
    expect(errors).toEqual([]); await close();
  });

  it('is tabbed through in lap order, and reports when nothing is pointed at', async () => {
    const { page, close } = await openPage({ url });
    await page.keyboard.press('Tab');
    expect(await lastPointed(page)).toBe(0);
    await page.keyboard.press('Tab');
    expect(await lastPointed(page)).toBe(1);
    await page.evaluate(() => (document.activeElement as SVGElement).blur());
    expect(await lastPointed(page)).toBe(null);
    const { x, y } = await middleOf(page, 5);
    await page.mouse.move(x, y);
    expect(await lastPointed(page)).toBe(5);
    await page.mouse.move(1, 1);
    expect(await lastPointed(page)).toBe(null);
    await close();
  });
});
