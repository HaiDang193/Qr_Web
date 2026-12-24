import { expect, test, type Page } from '@playwright/test';
import { E2E } from '../support/config.js';
import {
  anonymousContext,
  createCustomerViaApi,
  field,
  signIn,
  type CreatedCustomer,
} from '../support/helpers.js';

let customer: CreatedCustomer;

test.beforeAll(async ({ browser }) => {
  const admin = await browser.newContext({ storageState: E2E.adminStorageState });
  customer = await createCustomerViaApi(await admin.newPage(), {}, { withPhoto: true });
  await admin.close();
});

/** Taps a tel: link without leaving the page (a test browser cannot place calls). */
async function tapWithoutDialing(page: Page, name: RegExp) {
  const link = page.getByRole('link', { name }).first();
  await link.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await link.click();
}

test('the owner sees scans and calls, and can hide the public page (lost shirt)', async ({
  page,
}) => {
  // A stranger scans the shirt and taps "call family".
  const stranger = await anonymousContext(page.context().browser()!);
  const publicPage = await stranger.newPage();
  await publicPage.goto(customer.qrUrl);
  await expect(publicPage.getByRole('heading', { name: customer.fullName })).toBeVisible();
  const event = publicPage.waitForResponse((r) => r.url().endsWith('/events'));
  await tapWithoutDialing(publicPage, /Gọi người nhà/);
  expect((await event).status()).toBe(204);

  // The owner signs in and sees it in the scan history.
  await signIn(page, customer.email, customer.password);
  await field(page, 'Mật khẩu mặc định').fill(customer.password);
  await field(page, 'Mật khẩu mới').fill('Khach-Moi-2026');
  await field(page, 'Nhập lại mật khẩu mới').fill('Khach-Moi-2026');
  await page.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByText('lần quét trong 7 ngày qua')).toBeVisible();
  await expect(page.getByText('Người quét đã bấm gọi người nhà')).toBeVisible();

  // Hiding one field removes just that field, from the page and from the data behind it.
  const address = page.getByRole('switch', { name: 'Địa chỉ' });
  await expect(publicPage.getByText('12 Lê Lợi, Quận 1', { exact: false })).toBeVisible();
  await address.click();
  await expect(address).toHaveAttribute('aria-checked', 'false');
  const scanned = publicPage.waitForResponse((r) => /\/api\/qr\/[^/]+$/.test(r.url()));
  await publicPage.reload();
  expect(await (await scanned).text()).not.toContain('Lê Lợi');
  await expect(publicPage.getByRole('heading', { name: customer.fullName })).toBeVisible();
  await expect(publicPage.getByText('Lê Lợi', { exact: false })).toHaveCount(0);

  // Hiding the profile: the stranger now sees only emergency numbers, in either language.
  const toggle = page.getByRole('switch', { name: 'Chia sẻ thông tin qua mã QR' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('Đang tạm ẩn', { exact: true })).toBeVisible();

  await publicPage.reload();
  await expect(publicPage.getByRole('heading', { name: 'Thông tin đang tạm ẩn' })).toBeVisible();
  await expect(publicPage.getByText(customer.fullName)).toHaveCount(0);
  await publicPage.getByRole('button', { name: 'English' }).click();
  await expect(
    publicPage.getByRole('heading', { name: 'Information temporarily hidden' }),
  ).toBeVisible();
  await expect(publicPage.locator('html')).toHaveAttribute('lang', 'en');

  // Turning sharing back on restores the page.
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await publicPage.reload();
  await expect(publicPage.getByRole('heading', { name: customer.fullName })).toBeVisible();
  await expect(publicPage.getByText('Hi, my name is')).toBeVisible();
  await stranger.close();
});
