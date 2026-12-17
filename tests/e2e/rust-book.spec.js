const { test, expect } = require('@playwright/test');
const { listPages } = require('./helpers');
const navigation = require('../../navigation.json');

const chapters = navigation.sessions.rust.pages;

test('the Rust book lists every chapter in reading order and is searchable', async ({ page }) => {
  await page.goto('/rust/');
  const pages = listPages().filter((url) => url.startsWith('/rust/') && url !== '/rust/index.html');
  expect(chapters.map((path) => '/' + path).sort()).toEqual(pages.sort());
  const links = page.locator('#chapters li a');
  await expect(links).toHaveCount(chapters.length);
  for (const [index, path] of chapters.entries()) {
    const link = links.nth(index);
    await expect(link).toHaveAttribute('href', path.slice('rust/'.length));
    expect(navigation.pages[path].title).toBe(`${index + 1}. ${await link.innerText()}`);
  }
  await page.getByRole('searchbox').fill('rust владение');
  await expect(page.locator('.site-search-results a').first()).toHaveAttribute('href', /\/rust\/ownership\.html$/);
});

test('chapters fit a narrow screen and Playground links preserve the exact Rust code', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  for (const chapter of chapters) {
    await page.goto('/' + chapter);
    await page.locator('.site-trail').waitFor();
    expect(await page.locator('.solution').count(), chapter).toBeGreaterThanOrEqual(2);
    await page.locator('.solution').evaluateAll((solutions) => solutions.forEach((s) => { s.open = true; }));
    const errors = await page.evaluate(() => {
      const issues = [];
      if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal page scroll');
      for (const code of document.querySelectorAll('pre code.language-rust')) {
        const link = code.closest('.code-block').querySelector('.playground');
        if (code.hasAttribute('data-file')) {
          if (link) issues.push('local file linked as a standalone program');
          continue;
        }
        const url = new URL(link.href);
        if (url.origin !== 'https://play.rust-lang.org' || url.searchParams.get('edition') !== '2024'
          || url.searchParams.get('code') !== code.textContent) issues.push(link.href);
        const copy = code.closest('.code-block').querySelector('.copy-code');
        if (link.getBoundingClientRect().right > copy.getBoundingClientRect().left) issues.push('overlapping buttons');
      }
      return issues;
    });
    expect(errors, chapter).toEqual([]);
  }
});

test('the final project downloads as a ZIP from the book', async ({ page }) => {
  await page.goto('/rust/project.html');
  const downloading = page.waitForEvent('download');
  await page.locator('a[download]').click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe('tablo.zip');
  expect(await file.failure()).toBeNull();
});
