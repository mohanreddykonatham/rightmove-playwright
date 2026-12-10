const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ATTACHMENTS_DIR = path.join(process.cwd(), 'confluence-attachments');
const MIN_PRICE = 250000;
const MAX_PRICE = 450000;
const MIN_BEDS = 2;

async function dismissCookies(page) {
  for (const pattern of [/accept all|accept/i, /reject all/i]) {
    const btn = page.getByRole('button', { name: pattern }).first();
    if (await btn.isVisible({ timeout: 2500 }).catch(() => false)) {
      await btn.click({ force: true }).catch(() => {});
      break;
    }
  }
}

test('keeps Basingstoke listing prices within configured bounds', async ({ page }) => {
  fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true });

  await page.goto('/property-for-sale.html', { waitUntil: 'domcontentloaded' });
  await dismissCookies(page);

  const searchInput = page.locator('input[type="text"], input[type="search"]').first();
  await expect(searchInput).toBeVisible({ timeout: 15000 });
  await searchInput.fill('Basingstoke');

  const suggestion = page.getByText(/Basingstoke,\s*Hampshire/i).first();
  if (await suggestion.isVisible({ timeout: 4000 }).catch(() => false)) {
    await suggestion.click();
  } else {
    await searchInput.press('Enter');
  }

  const startSearch = page.getByRole('button', { name: /for sale|search|find properties/i }).first();
  if (await startSearch.isVisible({ timeout: 3000 }).catch(() => false)) {
    await startSearch.click().catch(() => {});
  }

  await page.waitForURL(/property-for-sale\/find\.html/i, { timeout: 20000 });

  const url = new URL(page.url());
  url.searchParams.set('minPrice', String(MIN_PRICE));
  url.searchParams.set('maxPrice', String(MAX_PRICE));
  url.searchParams.set('minBedrooms', String(MIN_BEDS));
  url.searchParams.set('includeSSTC', 'false');

  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await dismissCookies(page);

  const cardPrices = await page.evaluate(() => {
    const nodes = Array.from(
      document.querySelectorAll('[data-test="propertyCard-price"], .propertyCard-priceValue')
    );
    return nodes
      .map((el) => (el.innerText || '').replace(/,/g, '').match(/£\s*(\d+)/))
      .filter(Boolean)
      .map((m) => Number(m[1]))
      .slice(0, 10);
  });

  expect(cardPrices.length, `No property prices found on ${page.url()}`).toBeGreaterThanOrEqual(3);
  for (const price of cardPrices) {
    expect(price).toBeGreaterThanOrEqual(MIN_PRICE);
    expect(price).toBeLessThanOrEqual(MAX_PRICE);
  }

  await page.screenshot({
    path: path.join(ATTACHMENTS_DIR, 'rightmove-filter-bounds.png'),
    fullPage: true,
  });
});
