import assert from 'node:assert/strict';
import { visualAudit, controlBox } from './visual-runner.mjs';

await visualAudit(async ({ page, origin, capture }) => {
  await page.goto(origin);
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  await settings.click();
  const appearance = page.getByRole('combobox', { name: 'Appearance' });
  // The native control has a 40px project target; its OS arrow is not DOM geometry.
  await controlBox(appearance, 40);
  assert.equal(await appearance.inputValue(), 'system');
  await appearance.focus();
  await appearance.press('End');
  assert.equal(await appearance.inputValue(), 'dark');
  await appearance.press('Home');
  assert.equal(await appearance.inputValue(), 'system');
  await capture('settings', [page.locator('.page-footer')]);
  await page.keyboard.press('Escape');
  assert.ok(await settings.evaluate(el => el === document.activeElement));
  const captureBox = page.getByRole('textbox', { name: 'Quick capture' });
  await captureBox.fill('Prepare the agenda');
  await captureBox.press('Enter');
  await page.getByRole('button', { name: 'Clarify Prepare the agenda' }).click();
  const editor = page.getByRole('dialog', { name: 'Clarify item' });
  await editor.getByRole('radio', { name: /Next Actions/ }).check();
  await capture('clarify', [page.locator('.page-footer')]);
  await page.keyboard.press('Escape');
  assert.ok(await page.getByRole('button', { name: 'Clarify Prepare the agenda' }).evaluate(el => el === document.activeElement));
  const navigation = page.getByRole('button', { name: 'Open navigation' });
  if (await navigation.isVisible()) await navigation.click();
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: /Next Actions/ }).click();
  for (const name of ['Context', 'Time available', 'Energy']) {
    await controlBox(page.getByRole('combobox', { name }), 40);
  }
  await page.getByRole('combobox', { name: 'Energy' }).focus();
  await page.getByRole('combobox', { name: 'Energy' }).press('End');
  assert.equal(await page.getByRole('combobox', { name: 'Energy' }).inputValue(), 'High');
  await capture('filters', [page.locator('.page-footer')]);
});
