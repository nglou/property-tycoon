import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll } from 'vitest';

const PAGE_URL = pathToFileURL(resolve(__dirname, '../../dist/property-tycoon.html')).href;

// One browser per test file, since starting it is slow.
let browser: Promise<Browser> | undefined;

async function launch(): Promise<Browser> {
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await chromium.launch({ channel });
    } catch {
      // Not installed; try the next one.
    }
  }
  throw new Error('Browser tests need Edge or Chrome installed');
}

afterAll(async () => {
  await (await browser)?.close();
});

export async function openPage(
  opts: { width?: number; height?: number; storage?: Record<string, string>; url?: string } = {},
): Promise<{ page: Page; errors: string[]; requests: string[]; close(): Promise<void> }> {
  browser ??= launch();
  const context = await (await browser).newContext({
    viewport: { width: opts.width ?? 1366, height: opts.height ?? 650 },
  });
  const page = await context.newPage();
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (!/^(file|data):/.test(request.url())) requests.push(request.url());
  });
  if (opts.storage) {
    // Init scripts run on every load, so mark the tab to keep a reload from overwriting what the game saved.
    await page.addInitScript((entries) => {
      if (location.protocol !== 'file:' || sessionStorage.getItem('harness-seeded')) return;
      for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
      sessionStorage.setItem('harness-seeded', 'yes');
    }, opts.storage);
  }
  await page.goto(opts.url ?? PAGE_URL);
  return { page, errors, requests, close: () => context.close() };
}
