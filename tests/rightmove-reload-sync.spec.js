const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ATTACHMENTS_DIR = path.join(process.cwd(), 'confluence-attachments');

async function dismissCookies(page) {
  for (const pattern of [/accept all|accept/i, /reject all/i]) {
    const btn = page.getByRole('button', { name: pattern }).first();
    if (await btn.isVisible({ timeout: 2500 }).catch(() => false)) {
      await btn.click({ force: true }).catch(() => {});
      break;
    }
  }
}

test('preserves filtered query state and listing cards across reload', async ({ page }) => {
  fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true });

  await page.goto(
    '/property-for-sale/find.html?searchLocation=Basingstoke&minPrice=250000&maxPrice=450000&minBedrooms=2&includeSSTC=false',
    { waitUntil: 'domcontentloaded' }
  );
  await dismissCookies(page);

  const beforeLinks = await page.locator('a[href*="/properties/"]').evaluateAll((els) =>
    Array.from(new Set(els.map((e) => e.getAttribute('href')).filter(Boolean))).slice(0, 5)
  );
  expect(beforeLinks.length).toBeGreaterThanOrEqual(2);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await dismissCookies(page);

  expect(page.url()).toContain('minPrice=250000');
  expect(page.url()).toContain('maxPrice=450000');
  expect(page.url()).toContain('minBedrooms=2');

  const afterLinks = await page.locator('a[href*="/properties/"]').evaluateAll((els) =>
    Array.from(new Set(els.map((e) => e.getAttribute('href')).filter(Boolean))).slice(0, 5)
  );
  expect(afterLinks.length).toBeGreaterThanOrEqual(2);
  expect(afterLinks.some((href) => beforeLinks.includes(href))).toBeTruthy();

  await page.screenshot({
    path: path.join(ATTACHMENTS_DIR, 'rightmove-reload-sync.png'),
    fullPage: true,
  });
});
