// Portfolio modal history controller. Keep the URL unchanged when opening a modal.
const marker = '__dwatsonModalHistory';

export function createModalHistory(win) {
  const { history, location } = win;
  const entries = [];
  let guard;
  let handling = false;
  let returningFromForward;
  let serial = 0;
  const session = Math.random().toString(36).slice(2);

  function marked(state, id) {
    return { ...(state && typeof state === 'object' ? state : {}), [marker]: id };
  }

  function arm() {
    if (handling || returningFromForward || guard || !entries.length) return;
    const id = `${session}:${++serial}`;
    const url = location.href;
    const baseState = history.state;
    try {
      history.pushState(marked(baseState, id), '');
      guard = { id, url, baseState, retiring: false, replacement: null };
    } catch { /* History may be unavailable; existing dismissal still works. */ }
  }

  function retire() {
    if (handling || entries.length || !guard || guard.retiring) return;
    if (history.state?.[marker] !== guard.id) { guard = undefined; return; }
    guard.retiring = true;
    history.back();
  }

  function remove(entry) {
    const index = entries.indexOf(entry);
    if (index >= 0) entries.splice(index, 1);
    retire();
  }

  function register(dismiss, isOpen = () => true) {
    const entry = { dismiss, isOpen };
    entries.push(entry);
    arm();
    return () => remove(entry);
  }

  // Preserve an intentional route/filter replace while a modal is open. The
  // underlying entry is updated when we traverse back off the temporary guard.
  function replaceState(state, title, url) {
    if (guard && history.state?.[marker] === guard.id) {
      if (state?.[marker] === guard.id) state = guard.replacement ? guard.replacement.state : guard.baseState;
      history.replaceState(marked(state, guard.id), title, url);
      guard.replacement = { state, title, url: location.href };
    } else history.replaceState(state, title, url);
  }

  function onPop(event) {
    if (returningFromForward) {
      const expected = returningFromForward;
      returningFromForward = undefined;
      if (location.href === expected) {
        event.stopImmediatePropagation();
        arm();
        return;
      }
    }
    if (guard && event.state?.[marker] !== guard.id) {
      const previous = guard;
      guard = undefined;
      // Real route traversal (e.g. an explicit multi-entry jump) is not ours.
      if (location.href !== previous.url) return;
      event.stopImmediatePropagation();
      handling = true;
      try {
        if (previous.replacement) {
          const { state, title, url } = previous.replacement;
          history.replaceState(state, title, url);
        }
        for (const entry of [...entries]) if (!entry.isOpen()) remove(entry);
        if (!previous.retiring) entries.at(-1)?.dismiss();
        // Native dialogs can close synchronously; React calls may commit later.
        for (const entry of [...entries]) if (!entry.isOpen()) remove(entry);
      } finally {
        handling = false;
        arm();
      }
    } else if (!guard && typeof event.state?.[marker] === 'string' && event.state[marker].startsWith(session + ':')) {
      // Forward into a retired guard must not resurrect an old modal or leave
      // the user on a duplicate current-page entry.
      event.stopImmediatePropagation();
      returningFromForward = location.href;
      history.back();
    }
  }
  win.addEventListener('popstate', onPop, true);
  return { register, replaceState };
}

let controller;
function modalHistory() { return controller ??= createModalHistory(window); }
export function registerModalBack(dismiss, isOpen) { return modalHistory().register(dismiss, isOpen); }
export function replaceModalRoute(state, title, url) { return modalHistory().replaceState(state, title, url); }

const nativeDialogs = new WeakMap();
// Opt in actual native modals only; screensavers and nonmodal popovers are excluded.
export function showBackDialog(dialog) {
  if (!dialog || dialog.open) return;
  dialog.showModal();
  const isOpen = () => dialog.open && dialog.isConnected;
  if (nativeDialogs.has(dialog)) return;
  const release = registerModalBack(() => {
    if (!isOpen()) return;
    // Dispatch the same cancel contract as Escape (including dirty/busy guards).
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true })) && isOpen()) dialog.close();
  }, isOpen);
  const observer = new MutationObserver(check);
  function check() {
    if (isOpen()) return;
    observer.disconnect();
    dialog.removeEventListener('close', check);
    nativeDialogs.delete(dialog);
    release();
  }
  nativeDialogs.set(dialog, release);
  observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  observer.observe(dialog.ownerDocument.documentElement, { childList: true, subtree: true });
  dialog.addEventListener('close', check);
}
