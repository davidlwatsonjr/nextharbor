import { expect, test } from '@playwright/test';

test('Chromium accepts the production app for installation and can reopen it offline', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  const devTools = await context.newCDPSession(page);
  const { installabilityErrors } = await devTools.send('Page.getInstallabilityErrors');
  expect(installabilityErrors).toEqual([]);

  const quickCapture = page.getByRole('textbox', { name: 'Quick capture' });
  await quickCapture.fill('Check the offline workspace');
  await quickCapture.press('Enter');
  const saved = page.getByRole('button', { name: 'Clarify Check the offline workspace' });
  await expect(saved).toBeVisible();

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(saved).toBeVisible();
    await quickCapture.fill('Capture while offline');
    await quickCapture.press('Enter');
    await expect(page.getByRole('button', { name: 'Clarify Capture while offline' })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test('browser chrome matches the header across appearance settings', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const chromeColor = page.locator('meta[name="theme-color"]');
  const header = page.locator('.topbar');
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  const appearance = page.getByRole('dialog', { name: 'Settings' }).getByRole('combobox', { name: 'Appearance' });

  await expect(chromeColor).toHaveAttribute('content', '#162136');
  await expect(header).toHaveCSS('background-color', 'rgb(22, 33, 54)');

  await settings.click();
  await appearance.selectOption('light');
  await expect(chromeColor).toHaveAttribute('content', '#fcfdff');
  await expect(header).toHaveCSS('background-color', 'rgb(252, 253, 255)');
  await page.reload();
  await expect(chromeColor).toHaveAttribute('content', '#fcfdff');

  await settings.click();
  await expect(appearance).toHaveValue('light');
  await appearance.selectOption('system');
  await expect(chromeColor).toHaveAttribute('content', '#162136');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(chromeColor).toHaveAttribute('content', '#fcfdff');
});

test('the mobile header stays visible and Capture returns focus to the inbox field', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  const capture = page.getByRole('button', { name: 'Capture', exact: true });
  const quickCapture = page.getByRole('textbox', { name: 'Quick capture' });
  for (let index = 1; index <= 8; index++) {
    await quickCapture.fill('Inbox item ' + index);
    await quickCapture.press('Enter');
    await expect(page.getByRole('button', { name: 'Clarify Inbox item ' + index, exact: true })).toBeVisible();
  }

  await page.locator('.page-footer').scrollIntoViewIfNeeded();
  await expect(quickCapture).not.toBeInViewport();
  await expect(capture).toBeInViewport();
  expect((await page.locator('.topbar').boundingBox())?.y).toBe(0);

  await capture.click();
  await expect(quickCapture).toBeFocused();
  await expect(quickCapture).toBeInViewport();
  const header = await page.locator('.topbar').boundingBox();
  const field = await quickCapture.boundingBox();
  expect(field!.y).toBeGreaterThanOrEqual(header!.height);
});
