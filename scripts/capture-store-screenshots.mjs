import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const OUT_DIR = path.resolve('store-assets', 'screenshots');
const BASE_URL = process.env.POORFOLIO_URL || 'http://localhost:19007';

async function addHolding(page, { coinSearch, amount, buyPrice, buyDate }) {
  // Search coin and pick first matching suggestion when provided.
  if (coinSearch) {
    const searchInput = page.getByPlaceholder('Search coin (e.g. pepe, sui, doge)');
    await searchInput.fill(coinSearch);
    const option = page.getByText(new RegExp(coinSearch, 'i')).first();
    await option.click({ timeout: 5000 }).catch(() => {});
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByPlaceholder('Amount').fill(String(amount));
  await page.getByPlaceholder('Buy price (USD)').fill(String(buyPrice));
  await page.getByPlaceholder('Buy date YYYY-MM-DD').fill(buyDate);
  await page.locator('text=Add position').first().click();
  await page.waitForTimeout(900);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1290, height: 2796 } });
  const page = await context.newPage();

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // Add sample holdings so chart and cards look meaningful.
  await addHolding(page, {
    coinSearch: 'Bitcoin',
    amount: 0.25,
    buyPrice: 89000,
    buyDate: '2025-12-01',
  });
  await addHolding(page, {
    coinSearch: 'Ethereum',
    amount: 1.6,
    buyPrice: 2800,
    buyDate: '2026-01-10',
  });

  // Screenshot 1: Portfolio (default tab)
  await page.screenshot({ path: path.join(OUT_DIR, 'ios-01-portfolio.png'), fullPage: true });

  // Screenshot 2: Watchlist tab
  await page.locator('text=WATCHLIST').first().click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT_DIR, 'ios-02-watchlist.png'), fullPage: true });

  // Screenshot 3: Alerts tab
  await page.locator('text=ALERTS').first().click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT_DIR, 'ios-03-alerts.png'), fullPage: true });

  // Screenshot 4: Back to portfolio scrolled lower
  await page.locator('text=PORTFOLIO').first().click();
  await page.waitForTimeout(600);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, 'ios-04-holdings.png'), fullPage: true });

  await browser.close();
  console.log(`Saved screenshots to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
