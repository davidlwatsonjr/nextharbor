import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(node => node.failureSummary) }))).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`key screens meet automated accessibility checks in system ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    const settingsButton = page.getByRole('button', { name: 'Settings', exact: true });
    await expect(page.getByRole('combobox', { name: 'Appearance' })).toHaveCount(0);
    await settingsButton.click();
    const settings = page.getByRole('dialog', { name: 'Settings' });
    await expect(settings.getByRole('combobox', { name: 'Appearance' })).toHaveValue('system');
    await audit(page);
    await page.keyboard.press('Escape');
    await expect(settingsButton).toBeFocused();
    await expect(page.locator('html')).toHaveCSS('background-color',
      colorScheme === 'dark' ? 'rgb(17, 25, 39)' : 'rgb(247, 248, 252)');
    await expect(page.getByRole('button', { name: 'Capture', exact: true })).toHaveCSS('background-color',
      colorScheme === 'dark' ? 'rgb(176, 200, 243)' : 'rgb(0, 51, 160)');
    const quickCapture = page.getByRole('textbox', { name: 'Quick capture' });
    await expect(quickCapture).toBeVisible();
    await audit(page);

    await quickCapture.fill('Send the agenda');
    await quickCapture.press('Enter');
    await page.getByRole('button', { name: 'Clarify Send the agenda' }).click();
    const editor = page.getByRole('dialog', { name: 'Clarify item' });
    await expect(editor.getByRole('radio').first()).toBeFocused();
    await editor.getByRole('radio', { name: /Next Actions/ }).check();
    await audit(page);
    const dirtyUrl=page.url();
    await page.goBack();
    await expect(page).toHaveURL(dirtyUrl);
    const discard=page.getByRole('dialog',{name:'Discard unsaved changes?'});
    await expect(discard.getByRole('button',{name:'Cancel',exact:true})).toBeFocused();
    await audit(page);
    const editorUrl=page.url();
    await page.goBack();
    await expect(discard).toBeHidden();
    await expect(page).toHaveURL(editorUrl);
    await expect(editor.getByRole('radio',{name:/Next Actions/})).toBeChecked();
    await editor.getByRole('button',{name:'Close editor'}).click();
    await discard.getByRole('button',{name:'Discard changes'}).click();
    await expect(page.getByRole('button', { name: 'Clarify Send the agenda' })).toBeFocused();

    const navigation = page.getByRole('navigation', { name: 'Workspace' });
    await navigation.getByRole('button', { name: 'Weekly Review' }).click();
    await expect(page.getByRole('heading', { name: 'Weekly Review', level: 1 })).toBeFocused();
    await audit(page);
    await page.getByRole('button', { name: 'Capture', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Capture to Inbox' })).toBeVisible();
    await audit(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Capture', exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Data & backups' }).click();
    await expect(page.getByLabel('Choose backup')).toBeVisible();
    await audit(page);
  });
}

test('keyboard navigation and reflow at 320 CSS pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  const inbox = page.getByRole('heading', { name: 'Inbox', level: 1 });
  await expect(inbox).toBeFocused();
  await expect(inbox).toHaveCSS('outline-style', 'none');

  const open = page.getByRole('button', { name: 'Open navigation' });
  await open.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Workspace navigation' });
  await expect(drawer.getByRole('button', { name: 'Close navigation' })).toBeFocused();
  for (let index = 0; index < 16; index++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => {
      const active = document.activeElement;
      return active === document.body || Boolean(active?.closest('#mobile-navigation'));
    })).toBe(true);
  }
  await audit(page);
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await page.keyboard.press('Enter');
  await drawer.getByRole('button', { name: 'Data & backups' }).click();
  await expect(page.getByRole('heading', { name: 'Data & backups', level: 1 })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await audit(page);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`privacy policy meets automated accessibility checks in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/privacy/');
    await expect(page.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeVisible();
    await audit(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
}

test('privacy policy follows the same system and saved appearance as NextHarbor', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/privacy/');
  const themeColor = page.locator('meta[name="theme-color"]');
  await expect(themeColor).toHaveAttribute('content', '#fcfdff');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(themeColor).toHaveAttribute('content', '#162136');
  await page.evaluate(() => localStorage.setItem('nextharbor.theme', 'light'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(themeColor).toHaveAttribute('content', '#fcfdff');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(themeColor).toHaveAttribute('content', '#fcfdff');
});

test('settings five dismissal routes and capture retains an unsaved title',async({page})=>{
  await page.goto('/');
  const settingsButton=page.getByRole('button',{name:'Settings',exact:true});
  const settings=page.getByRole('dialog',{name:'Settings',exact:true});
  for(const method of ['icon','footer','escape','backdrop','back']){
    await settingsButton.click();
    await expect(settings).toBeVisible();
    if(method==='icon')await settings.getByRole('button',{name:'Close settings'}).click();
    else if(method==='footer')await settings.getByRole('button',{name:'Done',exact:true}).click();
    else if(method==='escape')await page.keyboard.press('Escape');
    else if(method==='back'){const url=page.url();await page.goBack();await expect(page).toHaveURL(url);}
    else await page.mouse.click(2,2);
    await expect(settings).toBeHidden();
    await expect(settingsButton).toBeFocused();
    await page.waitForFunction(()=>!history.state?.__dwatsonModalHistory);
  }
  await page.getByRole('button',{name:'Weekly Review',exact:true}).click();
  const openCapture=page.getByRole('button',{name:'Capture',exact:true});
  await openCapture.click();
  const capture=page.getByRole('dialog',{name:'Capture to Inbox'});
  await capture.getByRole('textbox',{name:'Quick capture'}).fill('Unsent draft');
  await page.mouse.click(2,2);
  await expect(capture).toBeHidden();
  await openCapture.click();
  await expect(capture.getByRole('textbox',{name:'Quick capture'})).toHaveValue('Unsent draft');
  await capture.getByRole('button',{name:'Done',exact:true}).click();
  await expect(openCapture).toBeFocused();
});
