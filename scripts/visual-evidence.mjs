import { expect } from '@playwright/test';
import { visualAudit, controlBox } from './visual-runner.mjs';

await visualAudit(async ({ page, origin, capture }) => {
  await page.goto(origin);
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  await settings.click();
  const appearance = page.getByRole('combobox', { name: 'Appearance' });
  // The native control has a 40px project target; its OS arrow is not DOM geometry.
  await controlBox(appearance, 40);
  await expect(appearance).toHaveValue('system');
  await appearance.focus();
  await appearance.press('End');
  await expect(appearance).toHaveValue('dark');
  await appearance.press('Home');
  await expect(appearance).toHaveValue('system');
  await capture('settings', [page.locator('.page-footer')]);
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
  const captureBox = page.getByRole('textbox', { name: 'Quick capture' });
  await captureBox.fill('Prepare the agenda');
  await captureBox.press('Enter');
  await page.getByRole('button', { name: 'Clarify Prepare the agenda' }).click();
  const editor = page.getByRole('dialog', { name: 'Clarify item' });
  await editor.getByRole('radio', { name: /Next Actions/ }).check();
  await capture('clarify', [page.locator('.page-footer')]);
  await page.keyboard.press('Escape');
  const discard=page.getByRole('dialog',{name:'Discard unsaved changes?'});
  const clarifyTrigger=page.getByRole('button',{name:'Clarify Prepare the agenda'});
  if(process.env.VISUAL_BASELINE==='1'){
    // Older baselines predate draft protection; later baselines already have it.
    await expect.poll(async()=>await discard.isVisible() || await clarifyTrigger.evaluate(el=>el===document.activeElement)).toBe(true);
  }
  if(process.env.VISUAL_BASELINE!=='1'||await discard.isVisible()){
    await discard.getByRole('button',{name:'Discard changes'}).click();
  }
  await expect(page.getByRole('button', { name: 'Clarify Prepare the agenda' })).toBeFocused();
  const navigation = page.getByRole('button', { name: 'Open navigation' });
  if (await navigation.isVisible()) await navigation.click();
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: /Next Actions/ }).click();
  for (const name of ['Context', 'Time available', 'Energy']) {
    await controlBox(page.getByRole('combobox', { name }), 40);
  }
  await page.getByRole('combobox', { name: 'Energy' }).focus();
  await page.getByRole('combobox', { name: 'Energy' }).press('End');
  await expect(page.getByRole('combobox', { name: 'Energy' })).toHaveValue('High');
  await capture('filters', [page.locator('.page-footer')]);
});
