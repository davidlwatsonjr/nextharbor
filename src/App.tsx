import { showBackDialog } from './modal-history.js';
import { ReleaseVersion, UpdateNotice } from './Release';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Anchor, Archive, CalendarDays, Check, ChevronRight, CircleCheck, Clock3, Download, Ellipsis,
  Folder, Inbox, Layers3, ListChecks, Menu, Plus, RotateCcw, Settings, Settings2, Sparkles, Trash2, Upload, UserRound, X, Zap,
} from 'lucide-react';
import { Editor } from './Editor';
import { useBackdropDismiss } from './dialog-dismiss';
import {
  archiveItem, blank, capture, finishReview, lists, parseBackup, putItem, requireCurrentItem, restoreItem, reviewSteps, stalled,
  type Item, type List, type Workspace,
} from './gtd';
import { changes, load, localChanges, update } from './storage';

type View = List | 'review' | 'settings';
const labels = { ...lists, review: 'Weekly Review', settings: 'Data & backups' };
const icons = {
  inbox: Inbox, next: Zap, projects: Folder, waiting: Clock3, calendar: CalendarDays,
  someday: Sparkles, reference: Archive, completed: CircleCheck, trash: Trash2, review: ListChecks, settings: Settings2,
};
const descriptions: Record<View, string> = {
  inbox: 'Capture whatever has your attention. Decide what it means when you clarify.',
  next: 'Choose a concrete action based on where you are, the time you have, and your energy.',
  projects: 'Track outcomes that need more than one action to complete.',
  waiting: 'Keep track of work you’ve delegated and replies you’re waiting for.',
  calendar: 'Reserve this list for actions and commitments that belong on a specific date.',
  someday: 'Keep ideas you may want to act on when the time is right.',
  reference: 'Keep useful information with no action attached.',
  completed: 'Look back at work you’ve finished.',
  trash: 'Restore anything you discarded by mistake.',
  review: 'Go through your lists, follow up on open commitments, and make sure every project can move forward.',
  settings: 'Move your workspace between browsers or keep a copy of your work.',
};
const groups: { title: string; views: View[] }[] = [
  { title: 'Workflow', views: ['inbox', 'next', 'projects', 'waiting', 'calendar'] },
  { title: 'Lists', views: ['someday', 'reference', 'completed', 'trash'] },
  { title: 'Review', views: ['review'] },
];
const localDate = (date: string) => new Date(date + 'T00:00:00').toLocaleDateString(undefined, {
  weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
});

export function App({ uid, accountPanel, photoUrl }: { uid?: string; accountPanel?: ReactNode; photoUrl?: string | null }) {
  const [workspace, setWorkspace] = useState(blank);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>('inbox');
  const [entry, setEntry] = useState('');
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureFeedback, setCaptureFeedback] = useState('');
  const [undoItem, setUndoItem] = useState<Item>();
  const [editor, setEditor] = useState<{ item: Item; existing: boolean; processing: boolean }>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [menu, setMenu] = useState(false);
  const [context, setContext] = useState('');
  const [time, setTime] = useState('');
  const [energy, setEnergy] = useState('');
  const [pendingBackup, setPendingBackup] = useState<Workspace>();
  const heading = useRef<HTMLHeadingElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const mobileNavigation = useRef<HTMLDialogElement>(null);
  const accountDialog = useRef<HTMLDialogElement>(null);
  const accountTitle = uid ? 'Profile' : 'Sign In';
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string>();
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const editorTrigger = useRef<HTMLElement | null>(null);
  const captureDialog = useRef<HTMLDialogElement>(null);
  const settingsBackdrop = useBackdropDismiss(()=>settingsDialog.current?.close());
  const accountBackdrop = useBackdropDismiss(()=>accountDialog.current?.close());
  const captureBackdrop = useBackdropDismiss(()=>captureDialog.current?.close());
  const navigationBackdrop = useBackdropDismiss(closeMenu);
  const capturePending = useRef(false);
  const captureInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function refresh() {
      try {
        setWorkspace(await load(uid));
        setReady(true);
      } catch {
        setError('This browser could not open local storage. Check your browser settings and reload.');
      }
    }
    void refresh();
    function onChange(event: MessageEvent) {
      if (event.data === (uid ?? null) || (!uid && event.data === 'updated')) void refresh();
    }
    changes.addEventListener('message', onChange);
    localChanges.addEventListener('message', onChange as EventListener);
    return () => {
      changes.removeEventListener('message', onChange);
      localChanges.removeEventListener('message', onChange as EventListener);
    };
  }, [uid]);

  function closeMenu() {
    mobileNavigation.current?.close();
    menuButton.current?.focus();
  }

  function openEditor(item: Item, { existing = true, processing = false } = {}) {
    editorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError('');
    setEditor({ item, existing, processing });
  }

  function closeEditor() {
    setEditor(undefined);
    setError('');
    requestAnimationFrame(() => {
      const trigger = editorTrigger.current;
      if (trigger?.isConnected) trigger.focus();
      else heading.current?.focus();
    });
  }

  function recoverRowFocus(trigger: HTMLButtonElement, saved: boolean) {
    if (saved) requestAnimationFrame(() => {
      if (!trigger.isConnected && document.activeElement === document.body) heading.current?.focus();
    });
  }

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 811px)');
    function handleResize() {
      if (!desktop.matches || !mobileNavigation.current?.open) return;
      mobileNavigation.current.close();
      heading.current?.focus();
    }
    desktop.addEventListener('change', handleResize);
    return () => desktop.removeEventListener('change', handleResize);
  }, []);

  function navigate(next: View) {
    setView(next);
    mobileNavigation.current?.close();
    requestAnimationFrame(() => heading.current?.focus());
    setStatus('');
    window.scrollTo(0, 0);
  }

  async function apply(change: (previous: Workspace) => Workspace, message: string) {
    setError('');
    try {
      const updated = await update(change, uid);
      setWorkspace(updated);
      setStatus(message);
      return updated;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Your change could not be saved.');
      return undefined;
    }
  }

  async function complete(item: Item) {
    const updated = await apply(previous => {
      requireCurrentItem(previous, item);
      return archiveItem(previous, item.id, 'completed');
    }, 'Marked complete. Undo is available.');
    if (updated) setUndoItem(updated.items.find(candidate => candidate.id === item.id));
    return updated;
  }

  async function undoCompletion() {
    if (!undoItem) return;
    const updated = await apply(previous => {
      requireCurrentItem(previous, undoItem);
      return restoreItem(previous, undoItem.id);
    }, 'Completion undone.');
    setUndoItem(current => current === undoItem ? undefined : current);
    if (updated) heading.current?.focus();
  }

  async function saveEditor(change: (previous: Workspace) => Workspace, message: string, completed = false) {
    if (!editor) return;
    const updated = await apply(previous => {
      if (editor.existing) requireCurrentItem(previous, editor.item);
      return change(previous);
    }, message);
    if (!updated) return;
    if (completed) setUndoItem(updated.items.find(item => item.id === editor.item.id));

    const next = editor.processing ? updated.items.find(item => item.list === 'inbox') : undefined;
    if (next) setEditor({ ...editor, item: next });
    else {
      closeEditor();
      if (editor.processing) setStatus('Inbox is clear.');
    }
  }

  function openCapture() {
    setError('');
    setCaptureFeedback('');
    if (view === 'inbox') {
      captureInput.current?.focus();
      return;
    }

    showBackDialog(captureDialog.current);
    setCaptureOpen(true);
    captureInput.current?.focus();
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!entry.trim() || capturePending.current) return;
    const value = entry;
    const form = event.currentTarget;
    capturePending.current = true;
    setCaptureFeedback('');
    try {
      if (await apply(previous => putItem(previous, capture(value)), 'Captured in Inbox.')) {
        setEntry(current => current === value ? '' : current);
        if (captureDialog.current?.open) setCaptureFeedback('Captured in Inbox.');
        if (form.contains(document.activeElement)) captureInput.current?.focus();
      }
    } finally {
      capturePending.current = false;
    }
  }

  const captureForm = (
    <form className="capture-panel" onSubmit={add}>
      <label htmlFor="capture-input"><Plus size={18}/> Quick capture</label>
      <div className="capture-fields">
        <input id="capture-input" ref={captureInput} required maxLength={200} value={entry}
          onChange={event => setEntry(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault();
          }}
          placeholder="What’s on your mind?" />
        <button className="primary" type="submit">Add to inbox</button>
      </div>
    </form>
  );

  const tally = (list: List) => workspace.items.filter(item => item.list === list).length;
  const projects = workspace.items.filter(item => item.list === 'projects' || item.previous === 'projects');
  const stalledIds = new Set(stalled(workspace).map(project => project.id));
  const contexts = [...new Set(workspace.items.filter(item => item.list === 'next' && item.context).map(item => item.context))].sort();
  const visible = workspace.items.filter(item => item.list === view && (view !== 'next' ||
    ((!context || item.context === context) && (!time || (item.minutes > 0 && item.minutes <= Number(time))) &&
    (!energy || item.energy === energy))));
  if (view === 'calendar') visible.sort((a, b) => a.date.localeCompare(b.date));
  const active = icons[view];
  const ActiveIcon = active;
  const lastReview = workspace.lastReview ? new Date(workspace.lastReview).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  }) : '';

  function exportBackup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nextharbor-backup.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const navigation = (
    <>
        <button className="brand" onClick={() => navigate('inbox')}>
          <span className="brand-icon"><Anchor size={23}/></span>
          <span><strong>NextHarbor</strong><small>Personal workspace</small></span>
        </button>
        <nav aria-label="Workspace">
          {groups.map(group => <section key={group.title}><h2>{group.title}</h2>
            {group.views.map(key => {
              const Icon = icons[key];
              const count = key === 'inbox' || key === 'next' || key === 'projects' || key === 'waiting' ? tally(key) : 0;
              return <button key={key} className={view === key ? 'selected' : ''} aria-current={view === key ? 'page' : undefined}
                onClick={() => navigate(key)}><Icon size={17}/><span>{labels[key]}</span>{count > 0 && <small>{count}</small>}</button>;
            })}
          </section>)}
        </nav>
        <div className="sidebar-footer">
          <button className={'backup-nav ' + (view === 'settings' ? 'selected' : '')} onClick={() => navigate('settings')}
            aria-current={view === 'settings' ? 'page' : undefined}><Settings2 size={17}/> Data &amp; backups</button>
        </div>
    </>
  );

  return (
    <div className="layout">
      <a className="skip-link" href="#main-heading" onClick={event => {
        event.preventDefault();
        heading.current?.focus();
      }}>Skip to main content</a>
      <aside className="sidebar">{navigation}</aside>
      <dialog className="mobile-navigation sidebar" id="mobile-navigation" ref={mobileNavigation}
        aria-label="Workspace navigation" onClose={() => setMenu(false)}
        onCancel={event => { event.preventDefault(); closeMenu(); }}
        {...navigationBackdrop}>
        <div className="mobile-navigation-content">
          <button className="icon-button" type="button" aria-label="Close navigation" onClick={closeMenu}><X size={21}/></button>
          {navigation}
        </div>
      </dialog>
      <div className="workspace-column">
        <main>
        <header className="topbar">
          <button className="secondary menu-button" aria-label="Open navigation" ref={menuButton} aria-controls="mobile-navigation" aria-expanded={menu} onClick={() => { showBackDialog(mobileNavigation.current); setMenu(true); }}><Menu size={24}/></button>
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={13}/><strong>{labels[view]}</strong></div>
          <span className="local"><i/> Stored on this device</span>
          <button className="secondary header-action settings-button" type="button" aria-label="Settings" title="Settings"
            aria-haspopup="dialog" aria-controls="workspace-settings"
            onClick={() => showBackDialog(settingsDialog.current)}><Settings size={20} aria-hidden="true"/><span className="header-action-label">Settings</span></button>
          {accountPanel && <button className="secondary header-action" type="button" aria-label={accountTitle} title={accountTitle}
            aria-haspopup="dialog" aria-controls="workspace-account"
            onClick={() => showBackDialog(accountDialog.current)}>{uid && photoUrl && photoUrl !== failedPhotoUrl
              ? <img className="profile-photo" src={photoUrl} alt="" width={22} height={22}
                  referrerPolicy="no-referrer" onError={() => setFailedPhotoUrl(photoUrl)}/>
              : uid ? <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="10" cy="7" r="5" fill="currentColor"/>
                  <path d="M2 22v-2a8 8 0 0 1 13-6.2l-2.5 2.5 4 4-.8.7H2Z" fill="currentColor"/>
                  <path d="m16 18 2 2 4-4" fill="none" stroke="currentColor" strokeWidth="2"
                    strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              : <UserRound size={20} aria-hidden="true"/>}<span className="header-action-label">{accountTitle}</span></button>}
          <button className="primary capture-button" disabled={!ready} onClick={openCapture}><Plus size={18}/> Capture</button>
        </header>

        <div className="content">
          <header className="page-heading">
            <div><p className="eyebrow"><ActiveIcon size={15}/> {groups.find(group => group.views.includes(view))?.title ?? 'Workspace'}</p>
              <h1 id="main-heading" ref={heading} tabIndex={-1}>{labels[view]}</h1><p>{descriptions[view]}</p></div>
            {ready && !['inbox', 'review', 'settings', 'trash', 'completed'].includes(view) &&
              <button className="primary" onClick={() => openEditor({ ...capture(''), list: view as List }, { existing: false })}><Plus size={18}/> Add {view === 'projects' ? 'project' : 'item'}</button>}
          </header>

          {error && !editor && !captureOpen && <div className="notice error" role="alert">{error}<button type="button" className="icon-button" onClick={() => setError('')} aria-label="Dismiss error"><X size={16}/></button></div>}
          <div className="sr-only" role="status">{status}</div>
          {!ready && <p>{error ? 'Workspace unavailable.' : 'Opening your workspace…'}</p>}

          {undoItem && <div className="notice undo-notice">
            <span>Completed {undoItem.title}</span>
            <button type="button" className="secondary" onClick={undoCompletion}>Undo</button>
            <button type="button" className="icon-button" aria-label="Dismiss undo" onClick={() => {
              setUndoItem(undefined);
              heading.current?.focus();
            }}><X size={17}/></button>
          </div>}
          {ready && view === 'inbox' && captureForm}

          {ready && view === 'next' && <div className="filters">
            <label>Context<select value={context} onChange={event => setContext(event.target.value)}><option value="">All contexts</option>
              {context && !contexts.includes(context) && <option>{context}</option>}{contexts.map(value => <option key={value}>{value}</option>)}
            </select></label>
            <label>Time available<select value={time} onChange={event => setTime(event.target.value)}><option value="">Any time</option>
              {[5, 15, 30, 60, 120].map(value => <option key={value} value={value}>{value} min or less</option>)}</select></label>
            <label>Energy<select value={energy} onChange={event => setEnergy(event.target.value)}><option value="">Any energy</option><option>Low</option><option>Medium</option><option>High</option></select></label>
          </div>}

          {ready && view !== 'review' && view !== 'settings' && <div className={view === 'inbox' ? 'board' : ''}>
            <section className="panel" aria-label={labels[view]}>
              <div className="panel-header"><h2>{view === 'inbox' ? 'Unprocessed items' : labels[view]}</h2>
                <div className="panel-actions">
                  <span className="count" role={view === 'next' ? 'status' : undefined}>{visible.length} {visible.length === 1 ? 'item' : 'items'}</span>
                  {view === 'inbox' && visible.length > 0 && <button type="button" className="secondary"
                    onClick={() => openEditor(visible[0], { processing: true })}>Process Inbox</button>}
                </div>
              </div>
              {visible.length === 0 ? <div className="empty">
                <span className="empty-icon"><ActiveIcon size={29}/></span>
                <h3>{view === 'inbox' ? 'Your inbox is clear' : 'No items to show'}</h3>
                <p>{view === 'inbox' ? 'Add a thought, idea, or commitment above to get started.' :
                  view === 'next' && (context || time || energy) ? 'Try changing your filters.' : descriptions[view]}</p>
              </div> : <ul className="items">
                {visible.map(item => {
                  const archived = view === 'trash' || view === 'completed';
                  const canFinish = ['next', 'projects', 'waiting', 'calendar'].includes(view);
                  const project = projects.find(candidate => candidate.id === item.project);
                  return <li key={item.id}>
                    {canFinish && <button className="check-button" aria-label={'Complete ' + item.title}
                      onClick={async event => {
                        const trigger = event.currentTarget;
                        recoverRowFocus(trigger, Boolean(await complete(item)));
                      }}><Check size={15}/></button>}
                    <div className="item-body">
                      {archived ? <strong>{item.title}</strong> : <button className="item-title" onClick={() => openEditor(item)}>{item.title}</button>}
                      {item.notes && view !== 'inbox' && view !== 'next' && <p>{item.notes}</p>}
                      <div className="item-meta">
                        {project && (view !== 'next' || (!item.context && !item.minutes && !item.energy)) && <span><Folder size={13}/>{project.title}</span>}
                        {view === 'next' && item.context && <span>{item.context}</span>}
                        {view === 'next' && !item.context && item.minutes > 0 && <span>{item.minutes} min</span>}
                        {view === 'next' && !item.context && !item.minutes && item.energy && <span>{item.energy} energy</span>}
                        {view === 'waiting' && <span>{item.person}</span>}
                        {view === 'calendar' && <span>{localDate(item.date)}</span>}
                        {view === 'projects' && (stalledIds.has(item.id) ? <span className="attention">Needs a next action</span> :
                          <span>{workspace.items.filter(other => other.project === item.id && ['next', 'waiting', 'calendar'].includes(other.list)).length} open</span>)}
                        {archived && item.previous && <span>{lists[item.previous]}</span>}
                      </div>
                    </div>
                    {archived ? <button className="secondary" aria-label={'Restore ' + item.title} onClick={async event => {
                      const trigger = event.currentTarget;
                      recoverRowFocus(trigger, Boolean(await apply(previous => restoreItem(previous, item.id), 'Item restored.')));
                    }}>
                      <RotateCcw size={15}/> Restore</button> : <button className={view === 'inbox' ? 'secondary' : 'icon-button'}
                      aria-label={(view === 'inbox' ? 'Clarify ' : 'Edit ') + item.title} onClick={() => openEditor(item)}>
                      {view === 'inbox' ? 'Clarify' : <Ellipsis size={20}/>}
                    </button>}
                  </li>;
                })}
              </ul>}
            </section>
            {view === 'inbox' && <aside className="side-cards">
              <section className="review-card">
                <div className="review-icon"><ListChecks size={21}/></div>
                <h2>Weekly Review</h2>
                <p>{lastReview ? 'Last completed ' + lastReview : 'Set aside time to clear your inbox, check your lists, and get projects moving.'}</p>
                <button onClick={() => navigate('review')}>{workspace.review.length ? 'Continue review' : 'Open review'}</button>
              </section>
              <section className="panel overview">
                <h2><Layers3 size={17}/> Workspace at a glance</h2>
                {(['next', 'projects', 'waiting'] as const).map(key => <button key={key} onClick={() => navigate(key)}>
                  <span>{lists[key]}</span><strong>{tally(key)}</strong><ChevronRight size={14}/>
                </button>)}
              </section>
            </aside>}
          </div>}

          {ready && view === 'review' && <section className="panel review-panel">
            <div className="panel-header"><h2>Your review checklist</h2><span className="count">{new Set(workspace.review).size} of {reviewSteps.length} done</span></div>
            {lastReview && <p className="review-last">Last completed {lastReview}</p>}
            <ul className="items review-list">
              {reviewSteps.map(step => <li key={step.id}>
                <input type="checkbox" aria-describedby={'review-detail-' + step.id} id={'review-' + step.id} checked={workspace.review.includes(step.id)}
                  onChange={event => {
                    const checked = event.target.checked;
                    void apply(previous => ({
                      ...previous,
                      review: checked ? [...new Set([...previous.review, step.id])] : previous.review.filter(id => id !== step.id),
                    }), 'Review progress saved.');
                  }}/>
                <div className="item-body">
                  <label htmlFor={'review-' + step.id}><strong>{step.title}</strong></label>
                  <p id={'review-detail-' + step.id}>{step.detail}</p>
                </div>
                <button className="secondary" aria-label={'Open ' + lists[step.list] + ' for ' + step.title} onClick={() => navigate(step.list)}>Open {lists[step.list]}</button>
              </li>)}
            </ul>
            <div className="review-footer"><button className="primary" disabled={!reviewSteps.every(step => workspace.review.includes(step.id))}
              onClick={() => void apply(previous => finishReview(previous), 'Weekly review completed.')}>Finish review</button></div>
          </section>}

          {ready && view === 'settings' && <section className="panel settings">
            <h2>JSON backup</h2>
            <p>Your data lives in this browser. Export a backup before clearing site data or switching browsers. An import replaces the current workspace.</p>
            <div className="settings-actions">
              <button className="primary" onClick={exportBackup}><Download size={17}/> Export backup</button>
              <label className="backup-picker"><Upload size={17}/> Choose backup
                <input type="file" accept=".json,application/json" onChange={async event => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (!file) return;
                  setError('');
                  setPendingBackup(undefined);
                  try {
                    setPendingBackup(parseBackup(JSON.parse(await file.text())));
                  } catch (failure) {
                    setError(failure instanceof Error ? failure.message : 'The backup could not be read.');
                  }
                }}/>
              </label>
            </div>
            {pendingBackup && <div className="notice"><p>Replace this workspace with the backup containing {pendingBackup.items.length} items?</p>
              <button className="secondary" onClick={() => setPendingBackup(undefined)}>Cancel</button>
              <button className="primary" onClick={async () => {
                if (await apply(() => pendingBackup, 'Backup imported.')) {
                  setPendingBackup(undefined);
                  setUndoItem(undefined);
                }
              }}>Replace workspace</button></div>}
            {status === 'Backup imported.' && <p>{status}</p>}
          </section>}
        </div>
        </main>
        <footer className="page-footer portfolio-footer">
          <span className="footer-identity">NextHarbor · <ReleaseVersion /></span>
          <a href="./privacy/">Privacy Policy</a>
          <a href="https://davidlwatsonjr.com/" rel="noopener noreferrer">David Watson</a>
        </footer>
      </div>
      <UpdateNotice />
      <dialog className="settings-dialog" id="workspace-settings" ref={settingsDialog}
        aria-labelledby="workspace-settings-title" {...settingsBackdrop}>
        <header className="settings-dialog-header">
          <h2 id="workspace-settings-title">Settings</h2>
          <button className="icon-button" type="button" aria-label="Close settings"
            onClick={() => settingsDialog.current?.close()}><X size={21}/></button>
        </header>
        <label className="theme-select"><span>Appearance</span>
          <select defaultValue={document.documentElement.dataset.theme ?? 'system'} onChange={event => {
            const theme = event.target.value;
            const { dataset } = document.documentElement;
            if (theme === 'system') delete dataset.theme;
            else dataset.theme = theme;

            try {
              if (theme === 'system') localStorage.removeItem('nextharbor.theme');
              else localStorage.setItem('nextharbor.theme', theme);
            } catch {
              // The current selection still applies for this session.
            }
          }}>
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <div className="dialog-actions"><button type="button" className="primary" onClick={()=>settingsDialog.current?.close()}>Done</button></div>
      </dialog>
      {accountPanel && <dialog className="settings-dialog" id="workspace-account" ref={accountDialog}
        aria-labelledby="workspace-account-title" {...accountBackdrop}>
        <header className="settings-dialog-header">
          <h2 id="workspace-account-title">{accountTitle}</h2>
          <button className="icon-button" type="button" aria-label={uid ? 'Close profile' : 'Close sign in'}
            onClick={() => accountDialog.current?.close()}><X size={21}/></button>
        </header>
        {accountPanel}
        <div className="dialog-actions"><button type="button" className="primary" onClick={()=>accountDialog.current?.close()}>Close</button></div>
      </dialog>}
      {view !== 'inbox' && <dialog className="capture-dialog" ref={captureDialog} aria-labelledby="capture-title"
        onClose={() => { setCaptureOpen(false); setError(''); }} {...captureBackdrop}>
        <header className="editor-head">
          <h2 id="capture-title">Capture to Inbox</h2>
          <button type="button" className="icon-button" aria-label="Close capture"
            onClick={() => captureDialog.current?.close()}><X size={21}/></button>
        </header>
        {captureForm}
        {captureFeedback && <p role="status">{captureFeedback}</p>}
        {error && captureOpen && <p className="notice error" role="alert">{error}</p>}
        <div className="dialog-actions"><button type="button" className="primary" onClick={()=>captureDialog.current?.close()}>Done</button></div>
      </dialog>}
      {editor && <Editor key={editor.item.id} item={editor.item}
        projects={projects.filter(item => item.list === 'projects' || item.id === editor.item.project)}
        remaining={editor.processing ? tally('inbox') : undefined}
        error={error} onClose={closeEditor}
        onSave={(item, action) => saveEditor(previous => putItem(previous, item, action), 'Item saved.')}
        onArchive={editor.existing ? (destination, edits) =>
          saveEditor(previous => archiveItem(edits ? putItem(previous, edits) : previous, editor.item.id, destination),
            destination === 'trash' ? 'Moved to Trash.' : 'Marked complete. Undo is available.', destination === 'completed') : undefined}/>}
    </div>
  );
}
