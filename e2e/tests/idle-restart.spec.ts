import { expect, test } from '@playwright/test';
import { anonymousContext, createCustomerViaApi } from '../support/helpers.js';
import { E2E } from '../support/config.js';

test.use({ storageState: E2E.adminStorageState });

// Cloudflare unloads the API after about ten idle seconds and starts it again for the next
// visitor. Most scans arrive like this, so data and photos must come back unharmed.
test('a scan still works after the API was unloaded while idle', async ({ page, browser }) => {
  const customer = await createCustomerViaApi(page, {}, { withPhoto: true });
  await page.goto('about:blank');
  await page.waitForTimeout(15_000);

  const stranger = await anonymousContext(browser);
  const scan = await stranger.newPage();
  await scan.goto(customer.qrUrl);
  await expect(scan.getByText(customer.fullName).first()).toBeVisible();
  const token = new URL(customer.qrUrl).pathname.split('/').pop();
  const photo = await stranger.request.get(`${E2E.webUrl}/api/qr/${token}/avatar`);
  expect(photo.status()).toBe(200);
  expect(photo.headers()['content-type']).toBe('image/webp');
  await stranger.close();
});
