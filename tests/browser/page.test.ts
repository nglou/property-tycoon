import { describe, expect, it } from 'vitest';
import { openPage } from './harness';

describe('the built page', () => {
  it('opens from disk without errors or network requests', async () => {
    const { page, errors, requests, close } = await openPage();
    expect(await page.getByRole('heading', { name: 'Property Tycoon' }).isVisible()).toBe(true);
    expect(await page.getByLabel('3 rivals').isChecked()).toBe(true);
    expect(await page.getByLabel('Medium').isChecked()).toBe(true);
    expect(errors).toEqual([]); expect(requests).toEqual([]); await close();
  });

  it('explains an unreadable setup code', async () => {
    const { page, close } = await openPage();
    await page.getByLabel('Setup code (optional)').fill('nonsense');
    await page.getByRole('button', { name: 'Start game' }).click();
    expect(await page.getByText("That setup code isn't valid. It looks like M3-00ABCD.").isVisible()).toBe(true); await close();
  });

  it('starts with the chosen rivals and length and a fresh seed', async () => {
    const { page, errors, close } = await openPage();
    await page.getByLabel('2 rivals').check();
    await page.getByLabel('Short').check();
    await page.getByRole('button', { name: 'Start game' }).click();
    expect(await page.getByText(/S2-[0-9A-Z]{6}/).isVisible()).toBe(true);
    expect(errors).toEqual([]); await close();
  });
});

describe('the test harness', () => {
  it('seeds storage on the first load only, so a reload sees what the page saved', async () => {
    const { page, close } = await openPage({ storage: { saved: 'seeded' } });
    expect(await page.evaluate(() => localStorage.getItem('saved'))).toBe('seeded');
    await page.evaluate(() => localStorage.setItem('saved', 'changed by the page'));
    await page.reload();
    expect(await page.evaluate(() => localStorage.getItem('saved'))).toBe('changed by the page');
    await close();
  });
});
