import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const fixture = 'http://127.0.0.1:4174/tests/account.html';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

function workspace(title: string) {
  return { version: 1, lastReview: '', review: [], items: [{
    id: title, title, notes: '', list: 'inbox', project: '', context: '', minutes: 0, energy: '', person: '', date: '',
  }] };
}

// A cloud copy that differs from local work with no shared baseline is a conflict.
async function openConflict(page: Page) {
  const cloud = { revision: 3, title: 'From the cloud', writes: [] as { revision: number; workspace: { items: { title: string }[] } }[], hold: undefined as Promise<void> | undefined };
  await page.route('**/v1/workspace', async route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (request.method() === 'GET') {
      const body = { revision: cloud.revision, workspace: workspace(cloud.title) };
      await cloud.hold;
      return route.fulfill({ headers: cors, json: body });
    }
    const body = request.postDataJSON();
    cloud.writes.push(body);
    return route.fulfill({ headers: cors, json: { revision: ++cloud.revision, workspace: body.workspace } });
  });
  // Hold the first sync so a local item exists before the cloud copy is compared.
  let release = () => {};
  cloud.hold = new Promise<void>(resolve => { release = resolve; });
  await page.goto(fixture);
  const capture = page.getByRole('textbox', { name: 'Quick capture' });
  await capture.fill('From this device');
  await capture.press('Enter');
  await expect(page.getByRole('button', { name: 'Clarify From this device' })).toBeVisible();
  release();
  cloud.hold = undefined;
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  const profile = page.getByRole('dialog', { name: 'Profile' });
  await expect(profile.getByRole('button', { name: 'Keep this device' })).toBeVisible();
  return { cloud, profile };
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`dismissing a workspace replacement changes nothing in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 480 });
    page.on('dialog', () => { throw new Error('Native browser dialogs must not be used.'); });
    const { cloud, profile } = await openConflict(page);
    for (const [name, title] of [['Keep this device', 'Replace the cloud workspace?'], ['Keep cloud copy', 'Replace this device’s workspace?']]) {
      const trigger = profile.getByRole('button', { name });
      const question = page.getByRole('dialog', { name: title });
      for (const dismiss of [
        () => question.getByRole('button', { name: 'Cancel', exact: true }).click(),
        () => question.getByRole('button', { name: 'Close confirmation' }).click(),
        () => page.keyboard.press('Escape'),
        () => page.mouse.click(2, 2),
        () => page.goBack(),
      ]) {
        await trigger.click();
        await expect(question.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
        await dismiss();
        await expect(question).toBeHidden();
        await expect(profile).toBeVisible();
        await expect(trigger).toBeFocused();
      }
    }
    await profile.getByRole('button', { name: 'Keep this device' }).click();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    expect(cloud.writes).toEqual([]);
  });
}

test('keeping this device replaces only the reviewed cloud revision', async ({ page }) => {
  const { cloud, profile } = await openConflict(page);
  await profile.getByRole('button', { name: 'Keep this device' }).click();
  // Confirming during a background check must not drop the choice.
  let release = () => {};
  const checking = page.waitForRequest(request => request.url().endsWith('/v1/workspace') && request.method() === 'GET');
  cloud.hold = new Promise<void>(resolve => { release = resolve; });
  await checking;
  await page.getByRole('button', { name: 'Replace cloud copy' }).click();
  release();
  cloud.hold = undefined;
  await expect(profile.getByText('Workspace synced.')).toBeVisible();
  expect(cloud.writes.map(write => [write.revision, write.workspace.items.map(item => item.title)])).toEqual([[3, ['From this device']]]);
});

test('keeping the cloud copy replaces the device without writing to the cloud', async ({ page }) => {
  const { cloud, profile } = await openConflict(page);
  await profile.getByRole('button', { name: 'Keep cloud copy' }).click();
  await page.getByRole('button', { name: 'Replace this device' }).click();
  await expect(profile.getByText('Workspace synced.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Clarify From the cloud' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clarify From this device' })).toHaveCount(0);
  expect(cloud.writes).toEqual([]);
});

test('a newer cloud revision withdraws the open question', async ({ page }) => {
  const { cloud, profile } = await openConflict(page);
  await profile.getByRole('button', { name: 'Keep this device' }).click();
  const question = page.getByRole('dialog', { name: 'Replace the cloud workspace?' });
  await expect(question).toBeVisible();
  cloud.revision = 4;
  cloud.title = 'Newer cloud item';
  await expect(question).toBeHidden();
  await expect(profile.getByRole('button', { name: 'Keep this device' })).toBeVisible();
  expect(cloud.writes).toEqual([]);
});
