import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModalHistory } from '../src/modal-history.js';

function setup() {
  const entries = [{ url: 'https://test/previous', state: null }, { url: 'https://test/current#deep', state: { saved: 1 } }];
  let index = 1, pending = 0, routeEvents = 0;
  const listeners = [];
  const win = {
    location: { get href() { return entries[index].url; } },
    history: {
      get state() { return entries[index].state; },
      pushState(state, _, url = entries[index].url) { entries.splice(++index, Infinity, { state, url }); },
      replaceState(state, _, url = entries[index].url) { entries[index] = { state, url }; },
      back() { pending--; },
      forward() { pending++; },
    },
    addEventListener(name, listener, capture) { assert.equal(name, 'popstate'); assert.equal(capture, true); listeners.push(listener); },
  };
  const h = createModalHistory(win);
  function flush() {
    for (let n = 0; pending && n < 10; n++) {
      const direction = Math.sign(pending); pending -= direction;
      if (!entries[index + direction]) continue;
      index += direction;
      let stopped = false;
      const event = { state: entries[index].state, stopImmediatePropagation() { stopped = true; } };
      listeners.forEach(listener => listener(event));
      if (!stopped) routeEvents++;
    }
  }
  function open({ blocked = false } = {}) {
    const modal = { open: true, blocked, calls: 0 };
    modal.close = () => { modal.open = false; release(); };
    const release = h.register(() => { modal.calls++; if (!modal.blocked) modal.close(); }, () => modal.open);
    return modal;
  }
  return { h, win, open, flush, get index() { return index; }, get routeEvents() { return routeEvents; }, back() { win.history.back(); flush(); }, forward() { win.history.forward(); flush(); } };
}

test('Back dismisses modal without changing URL, preserves history state, then navigates normally', () => {
  const r = setup(); const modal = r.open();
  assert.equal(r.win.location.href, 'https://test/current#deep');
  r.back(); assert.equal(modal.open, false); assert.equal(r.index, 1); assert.equal(r.routeEvents, 0);
  assert.deepEqual(r.win.history.state, { saved: 1 });
  r.back(); assert.equal(r.win.location.href, 'https://test/previous'); assert.equal(r.routeEvents, 1);
});

test('one Back per nested modal; cancellation guard re-arms while busy', () => {
  const r = setup(); const parent = r.open(); const child = r.open({ blocked: true });
  r.back(); assert.equal(child.calls, 1); assert.equal(child.open, true); assert.equal(parent.calls, 0);
  child.blocked = false; r.back(); assert.equal(child.open, false); assert.equal(parent.open, true);
  r.back(); assert.equal(parent.open, false); assert.equal(r.index, 1); assert.equal(r.routeEvents, 0);
});

test('ordinary dismissal consumes the guard; reopening during cleanup remains guarded', () => {
  const r = setup(); const a = r.open(); a.close(); const b = r.open(); r.flush();
  assert.equal(b.open, true); r.back(); assert.equal(b.open, false); assert.equal(r.index, 1);
  r.back(); assert.equal(r.index, 0);
});

test('route replacements within modal survive Back and ordinary dismissal', () => {
  for (const back of [true, false]) {
    const r = setup(); const modal = r.open();
    r.h.replaceState({ saved: 2 }, '', 'https://test/current?filter=active');
    if (back) r.back(); else { modal.close(); r.flush(); }
    assert.equal(modal.open, false); assert.equal(r.index, 1); assert.equal(r.routeEvents, 0);
    assert.equal(r.win.location.href, 'https://test/current?filter=active');
    assert.deepEqual(r.win.history.state, { saved: 2 });
    r.back(); assert.equal(r.index, 0);
  }
});

test('retired Forward guard never reopens a dialog or adds another Back stop', () => {
  const r = setup(); const modal = r.open(); r.back(); r.forward();
  assert.equal(modal.open, false); assert.equal(r.index, 1); assert.equal(r.routeEvents, 0);
  r.back(); assert.equal(r.index, 0);
});
