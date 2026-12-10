const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ATTACHMENTS_DIR = path.join(process.cwd(), 'confluence-attachments');
const ORIGIN = 'https://rightmove.co.uk';
const RESULTS_PATH = '/property-for-sale/find.html';
const MIN_PRICE = 250000;
const MAX_PRICE = 450000;
const MIN_BEDS = 2;

const RESULTS_URL =
  ORIGIN +
  RESULTS_PATH +
  `?locationIdentifier=REGION%5E105&minPrice=${MIN_PRICE}&maxPrice=${MAX_PRICE}` +
  `&minBedrooms=${MIN_BEDS}&includeSSTC=false`;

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

  await page.goto(RESULTS_URL, { waitUntil: 'domcontentloaded' });
  await dismissCookies(page);

  await expect(
    page.locator('a[href*="/properties/"]').first(),
    `No listings on ${page.url()} (title: "${await page.title()}")`
  ).toBeVisible({ timeout: 15000 });

  const cardPrices = await page.evaluate(() => {
    const priceNodes = Array.from(
      document.querySelectorAll('[data-test="propertyCard-price"], .propertyCard-priceValue')
    );

    const fromNodes = priceNodes
      .map((el) => (el.innerText || '').replace(/,/g, '').match(/£\s*(\d{5,7})/))
      .filter(Boolean)
      .map((m) => Number(m[1]));

    if (fromNodes.length >= 3) return fromNodes.slice(0, 10);

    const seen = new Set();
    const fallback = [];
    for (const link of document.querySelectorAll('a[href*="/properties/"]')) {
      const href = link.getAttribute('href');
      if (!href || seen.has(href)) continue;
      const card = link.closest('article, li, [data-test*="propertyCard" i]') || link.parentElement;
      const match = (card?.innerText || '').replace(/,/g, '').match(/£\s*(\d{5,7})/);
      if (!match) continue;
      seen.add(href);
      fallback.push(Number(match[1]));
      if (fallback.length >= 10) break;
    }
    return fallback;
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
