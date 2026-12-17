const { test, expect } = require('@playwright/test');

const LOWER_BOUND = '.viz[data-viz="lower-bound"]';

test.beforeEach(async ({ page }) => {
  await page.goto('/rust/search.html', { waitUntil: 'domcontentloaded' });
});

test('lower bound keeps searching left after finding an equal score', async ({ page }) => {
  const viz = page.locator(LOWER_BOUND);
  const next = viz.getByRole('button', { name: 'вперёд' });
  const caption = viz.locator('.viz-caption');
  await expect(viz.locator('.viz-search-range')).toHaveCount(6);
  await expect(viz.locator('.viz-search-column').last()).toContainText('hi');
  for (const [lo, hi, mid] of [[0, 6, 3], [0, 3, 1], [2, 3, 2]]) {
    await next.click();
    await expect(caption).toContainText(`[${lo}, ${hi})`);
    await expect(viz.locator('.viz-search-range')).toHaveCount(hi - lo);
    await expect(viz.locator('.viz-search-column').nth(mid).locator('.viz-search-mid')).toBeVisible();
  }
  await next.click();
  await expect(next).toBeDisabled();
  await expect(caption).toContainText('lo = hi = 2');
  await expect(caption).toContainText('6 − 2 = 4');
  await expect(viz.locator('.viz-search-found')).toHaveText(['80', '80', '95', '100']);
  await viz.getByRole('button', { name: 'назад' }).click();
  await expect(caption).toContainText('mid = 2');
  await viz.getByRole('button', { name: 'сначала' }).click();
  await expect(viz.locator('.viz-search-range')).toHaveCount(6);
});

test('the boundary may be at either end, including for an empty list', async ({ page }) => {
  const viz = page.locator(LOWER_BOUND);
  const next = viz.getByRole('button', { name: 'вперёд' });
  for (const scores of [[0, 60, 80, 80, 95, 100], [80, 80], [100], []]) {
    await viz.getByLabel('Баллы по возрастанию').fill(scores.join(' '));
    for (const threshold of [0, 81, 101]) {
      await viz.getByLabel('Проходной балл').fill(String(threshold));
      while (await next.isEnabled()) await next.click();
      const count = scores.filter((score) => score >= threshold).length;
      const boundary = scores.length - count;
      await expect(viz.locator('.viz-caption')).toContainText(`lo = hi = ${boundary}`);
      await expect(viz.locator('.viz-caption')).toContainText(`${scores.length} − ${boundary} = ${count}`);
      await expect(viz.locator('.viz-search-found')).toHaveCount(count);
    }
  }
});

test('invalid scores or thresholds replace the animation with feedback', async ({ page }) => {
  const viz = page.locator(LOWER_BOUND);
  const list = viz.getByLabel('Баллы по возрастанию');
  const target = viz.getByLabel('Проходной балл');
  await list.fill('100 50');
  await expect(viz.locator('.viz-error')).toContainText('от меньшего к большему');
  for (const input of ['-1', '101', '1.5', 'x']) {
    await list.fill(input);
    await expect(viz.locator('.viz-error')).toContainText('от 0 до 100');
  }
  await list.fill('0 100');
  for (const input of ['', '-1', '102', '80.5']) {
    await target.fill(input);
    await expect(viz.locator('.viz-error')).toContainText('от 0 до 101');
  }
  await target.fill('80');
  await expect(viz.locator('.viz-search-range')).toHaveCount(2);
});
