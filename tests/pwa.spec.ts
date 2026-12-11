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
  const appearance = page.getByRole('combobox', { name: 'Appearance' });

  await expect(chromeColor).toHaveAttribute('content', '#162136');
  await expect(header).toHaveCSS('background-color', 'rgb(22, 33, 54)');

  await appearance.selectOption('light');
  await expect(chromeColor).toHaveAttribute('content', '#fcfdff');
  await expect(header).toHaveCSS('background-color', 'rgb(252, 253, 255)');
  await page.reload();
  await expect(chromeColor).toHaveAttribute('content', '#fcfdff');

  await appearance.selectOption('system');
  await expect(chromeColor).toHaveAttribute('content', '#162136');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(chromeColor).toHaveAttribute('content', '#fcfdff');
});
