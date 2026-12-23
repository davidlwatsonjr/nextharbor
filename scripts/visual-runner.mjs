import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

export const viewports = [
  { name: 'phone', width: 320, height: 640 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 800 },
];

// Capture only local, synthetic state; no production traffic or persisted user data.
export async function visualAudit(scenario, { themes = ['light', 'dark'], dist = 'dist' } = {}) {
  const output = resolve(process.env.VISUAL_DIR || 'visual-report');
  const port = process.env.VISUAL_PORT || '4180';
  const origin = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', port,
    '--strictPort', '--outDir', resolve(process.env.VISUAL_DIST || dist)], { stdio: 'inherit' });
  let browser;
  try {
    for (let i = 0; ; i++) {
      assert.equal(server.exitCode, null, 'Preview exited');
      try { if ((await fetch(origin)).ok) break; } catch {}
      if (i === 120) throw Error('Preview not ready');
      await new Promise(r => setTimeout(r, 250));
    }
    const path = process.env.VISUAL_CHROMIUM_PATH;
    browser = await chromium.launch(path ? { executablePath: path, args: ['--no-sandbox'] } : {});
    await mkdir(output, { recursive: true });
    for (const { name, width, height } of viewports) {
      for (const colorScheme of themes) {
        const context = await browser.newContext({ viewport: { width, height }, colorScheme,
          reducedMotion: 'reduce', locale: 'en-US', timezoneId: 'UTC', serviceWorkers: 'block', deviceScaleFactor: 1 });
        try {
          await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
          const page = await context.newPage();
          page.setDefaultTimeout(10000);
          await page.clock.setFixedTime(new Date('2026-01-15T12:00:00Z'));
          await page.addInitScript(() => {
            let seed = 12345;
            Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
          });
          const capture = async (scene, mask = []) => {
            await page.evaluate(() => document.fonts.ready.then(() => undefined));
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
            // Historical overflow must be visible in the baseline evidence; only the candidate gates.
            if (process.env.VISUAL_BASELINE === '1' && overflow > 1) console.warn('Baseline overflow:', scene, overflow + 'px');
            else assert.ok(overflow <= 1, 'page must not overflow horizontally: ' + overflow + 'px');
            await page.screenshot({ path: join(output, name + '-' + colorScheme + '-' + scene + '.png'), animations: 'disabled',
              caret: 'hide', scale: 'css', mask });
          };
          await scenario({ page, origin, capture, width, colorScheme });
          console.log('Visual checks passed:', name, colorScheme);
        } finally { await context.close(); }
      }
    }
  } finally {
    await browser?.close();
    server.kill();
  }
}

export async function controlBox(control, minHeight = 44) {
  await control.waitFor({ state: 'visible' });
  const box = await control.boundingBox();
  assert.ok(box && box.height >= minHeight && box.width >= 44, 'control has adequate target size');
  return box;
}

export async function chevronGeometry(control, icon, text) {
  const box = await controlBox(control);
  assert.equal(await icon.count(), 1);
  assert.equal(await icon.getAttribute('aria-hidden'), 'true');
  const arrow = await icon.boundingBox();
  assert.ok(arrow, 'decorative arrow is visible');
  const inset = box.x + box.width - arrow.x - arrow.width;
  assert.ok(inset >= 4 && inset <= 24, 'trailing arrow inset: ' + inset);
  assert.ok(Math.abs(arrow.y + arrow.height / 2 - box.y - box.height / 2) <= 2, 'arrow is centered');
  if (text) {
    const label = await text.boundingBox();
    assert.ok(label && label.x + label.width <= arrow.x, 'text must not overlap arrow');
  } else {
    const padding = await control.evaluate(el => parseFloat(getComputedStyle(el).paddingInlineEnd));
    assert.ok(padding >= inset + arrow.width + 4, 'native select reserves text space for arrow');
    assert.equal(await icon.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
  }
}
