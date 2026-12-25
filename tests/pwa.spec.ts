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


test('capture keeps the current view and filters and accepts successive entries offline', async ({ page, context }) => {
  await page.goto('/');
  const navigation = page.getByRole('navigation', { name: 'Workspace' });
  const inboxInput = page.getByRole('textbox', { name: 'Quick capture' });
  await inboxInput.fill('Review the outline');
  await inboxInput.press('Enter');
  await page.getByRole('button', { name: 'Clarify Review the outline' }).click();
  const editor = page.getByRole('dialog', { name: 'Clarify item' });
  await editor.getByRole('radio', { name: /Next Actions/ }).check();
  await editor.getByRole('textbox', { name: 'Context' }).fill('@computer');
  await editor.getByRole('button', { name: 'File item' }).click();
  await expect(editor).toBeHidden();
  await navigation.getByRole('button', { name: /^Next Actions/ }).click();
  await page.getByRole('combobox', { name: 'Context' }).selectOption('@computer');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  const capture = page.getByRole('button', { name: 'Capture', exact: true });
  await capture.click();
  const dialog = page.getByRole('dialog', { name: 'Capture to Inbox' });
  const input = dialog.getByRole('textbox', { name: 'Quick capture' });
  await expect(input).toBeFocused();

  for (const title of ['Draft agenda', 'Find notes', 'Send invite']) {
    await input.fill(title);
    await dialog.getByRole('button', { name: 'Add to inbox' }).click();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
  }

  await page.keyboard.press('Escape');
  await expect(capture).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Next Actions', level: 1 })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Context' })).toHaveValue('@computer');
  await navigation.getByRole('button', { name: /^Inbox/ }).click();
  await expect(page.getByRole('button', { name: 'Clarify Send invite' })).toBeVisible();
});

test('Process Inbox follows capture order, stops on validation, and can resume', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const input = page.getByRole('textbox', { name: 'Quick capture' });
  for (const title of ['Send report', 'Wait for agenda', 'Call the office']) {
    await input.fill(title);
    await input.press('Enter');
    await expect(input).toHaveValue('');
  }
  const process = page.getByRole('button', { name: 'Process Inbox' });
  const editor = page.getByRole('dialog', { name: 'Clarify item' });
  const title = editor.getByRole('textbox', { name: 'Title' });
  await process.click();
  await expect(title).toHaveValue('Send report');
  await expect(editor.getByText('3 items left in Inbox')).toBeVisible();
  await editor.getByRole('radio', { name: /Next Actions/ }).check();
  await editor.getByRole('textbox', { name: 'Context' }).fill('@computer');
  await editor.getByRole('button', { name: 'File item' }).click();

  await expect(title).toHaveValue('Wait for agenda');
  await editor.getByRole('radio', { name: /Waiting For/ }).check();
  await editor.getByRole('button', { name: 'File item' }).click();
  await expect(title).toHaveValue('Wait for agenda');
  await expect(editor.getByText('2 items left in Inbox')).toBeVisible();
  await editor.getByRole('textbox', { name: 'Who are you waiting for?' }).fill('Taylor');
  await editor.getByRole('button', { name: 'File item' }).click();

  await expect(title).toHaveValue('Call the office');
  await page.keyboard.press('Escape');
  await expect(process).toBeFocused();
  await expect(page.getByRole('button', { name: 'Clarify Call the office' })).toBeVisible();
  await process.click();
  await expect(editor.getByText('1 item left in Inbox')).toBeVisible();
  await editor.getByRole('button', { name: 'Done now' }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByText('Your inbox is clear')).toBeVisible();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Clarify Call the office' })).toBeVisible();
});


test('a conflicting Inbox edit preserves the draft and does not advance the queue', async ({ page, context }) => {
  await page.goto('/');
  const input = page.getByRole('textbox', { name: 'Quick capture' });
  await input.fill('Review a shared item');
  await input.press('Enter');
  await page.getByRole('button', { name: 'Process Inbox' }).click();
  const editor = page.getByRole('dialog', { name: 'Clarify item' });
  await editor.getByRole('radio', { name: /Next Actions/ }).check();
  const title = editor.getByRole('textbox', { name: 'Title' });
  await title.fill('Keep my draft');

  const otherTab = await context.newPage();
  await otherTab.goto('/');
  await otherTab.getByRole('button', { name: 'Clarify Review a shared item' }).click();
  const otherEditor = otherTab.getByRole('dialog', { name: 'Clarify item' });
  await otherEditor.getByRole('radio', { name: /Reference/ }).check();
  await otherEditor.getByRole('button', { name: 'File item' }).click();
  await expect(otherEditor).toBeHidden();
  await otherTab.close();

  await editor.getByRole('button', { name: 'File item' }).click();
  await expect(editor.getByRole('alert')).toContainText('This item changed elsewhere');
  await expect(title).toHaveValue('Keep my draft');
});

test('privacy policy is publicly available from the footer and works offline', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  try {
    await page.getByRole('link', { name: 'Privacy Policy', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'support@davidlwatsonjr.com' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.getByRole('link', { name: '‹ Home' }).click();
    await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  await page.goto('/privacy/');
  await expect(page.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeVisible();
});
