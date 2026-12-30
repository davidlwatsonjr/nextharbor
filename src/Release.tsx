import { useEffect, useRef, useState } from 'react';
import { Download, TriangleAlert } from 'lucide-react';
import { ReleaseHistory } from './ReleaseHistory';
import './release.css';

type Release = { version: string; build: string };
declare const __APP_RELEASE__: Release;
const current = __APP_RELEASE__;
const short = (build: string) => build.startsWith('local-') ? build.slice(0, 13) : build.slice(0, 7);
const same = (a: Release, b: Release) => a.version === b.version && a.build === b.build;
const valid = (v: unknown): v is Release => {
  if (!v || typeof v !== 'object') return false;
  const r = v as Release;
  return typeof r.version === 'string' && /^\d+\.\d+\.\d+$/.test(r.version) &&
    typeof r.build === 'string' && /^(?:[a-f0-9]{40}|local-[a-f0-9]{16})$/.test(r.build);
};

export function ReleaseVersion() {
  return <span className="release-version" data-release={current.version} data-build={current.build}
    title={'Build '+current.build}>v{current.version} · {short(current.build)} · <ReleaseHistory release={current} /></span>;
}

function workerRelease(worker: ServiceWorker): Promise<Release | undefined> {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const end = (release?: Release) => { clearTimeout(timer); channel.port1.close(); resolve(release); };
    const timer = window.setTimeout(() => end(), 500);
    channel.port1.onmessage = event => end(valid(event.data) ? event.data : undefined);
    try { worker.postMessage({ type: 'APP_RELEASE' }, [channel.port2]); }
    catch { end(); }
  });
}

export function UpdateNotice() {
  const [latest, setLatest] = useState<Release>();
  const [dismissed, setDismissed] = useState('');
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    if (!import.meta.env.PROD || !/^https?:$/.test(location.protocol)) return;
    let alive = true, checking = false;
    const check = async () => {
      if (checking || !navigator.onLine || document.hidden) return;
      checking = true;
      try {
        const url = new URL(import.meta.env.BASE_URL + 'version.json', document.baseURI);
        url.searchParams.set('check', String(Date.now()));
        const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
        if (!response.ok) return;
        const release: unknown = await response.json();
        if (!alive || !valid(release)) return;
        setLatest(same(current, release) ? undefined : release);
        if (!same(current, release)) {
          // Start downloading the coherent new app cache now. Never reload here.
          const registration = await navigator.serviceWorker?.getRegistration();
          await registration?.update();
        }
      } catch { /* Offline or transient deployment propagation: retry on next check. */ }
      finally { checking = false; }
    };
    void check();
    const timer = window.setInterval(check, 60_000);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  async function update() {
    if (!latest || busy.current) return;
    busy.current = true; setUpdating(true); setError(false);
    try {
      if (!navigator.onLine) throw new Error('Offline');
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration && navigator.serviceWorker.controller) {
        // The old app stays running until the active worker confirms the exact
        // published identity, so a refresh cannot race the cache installation.
        const deadline = Date.now() + 20_000;
        void registration.update().catch(() => {});
        let ready = false;
        while (Date.now() < deadline) {
          const controller = navigator.serviceWorker.controller;
          const release = controller ? await workerRelease(controller) : undefined;
          if (release && same(release, latest)) { ready = true; break; }
          await new Promise(resolve => setTimeout(resolve, 250));
        }
        if (!ready) throw new Error('Update not ready');
      }
      window.location.reload();
    } catch {
      setError(true); setUpdating(false); busy.current = false;
    }
  }

  if (!latest || dismissed === latest.build) return null;
  return <aside className={'release-notice'+(error?' has-error':'')} aria-label="App update" aria-busy={updating}>
    <span className="release-notice-icon" aria-hidden="true">{error?<TriangleAlert size={20}/>:<Download size={20}/>}</span>
    <div className="release-notice-copy">
      <div role="status"><strong>Update available</strong>
        <p>{error ? 'Could not prepare the update. Reconnect or try again.' : updating ? 'Preparing the update…' : 'Refresh when you’re ready.'}</p></div>
      <p className="release-notice-version">v{latest.version} · <ReleaseHistory release={latest} pending disabled={updating} /></p>
    </div>
    <div className="release-actions">
      <button type="button" className="secondary" disabled={updating} onClick={() => setDismissed(latest.build)}>Later</button>
      <button type="button" className="primary" disabled={updating} onClick={() => void update()}>{updating ? 'Updating…' : 'Update now'}</button>
    </div>
  </aside>;
}
