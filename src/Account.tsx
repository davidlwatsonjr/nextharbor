import { replaceModalRoute } from './modal-history.js';
import { useEffect, useRef, useState } from 'react';
import { initializeApp } from 'firebase/app';
import {
  EmailAuthProvider, getAuth, GoogleAuthProvider, isSignInWithEmailLink, linkWithCredential, linkWithPopup, onAuthStateChanged,
  sendSignInLinkToEmail, signInWithEmailLink, signInWithPopup, signOut, type User,
} from 'firebase/auth';
import { App } from './App';
import { syncWorkspace } from './cloud';
import { localChanges } from './storage';

const config = {
  apiKey: 'AIzaSyAu-nA9ma9MpiXriwGr_LGwSZuyiPcx0q8',
  authDomain: 'davidlwatsonjr-nextharbor.firebaseapp.com',
  projectId: 'davidlwatsonjr-nextharbor',
  appId: '1:583546827283:web:be1e9aca99946fde1e45e6',
};
const emailKey = 'nextharbor.sign-in-email';

export function AccountApp() {
  const [auth] = useState(() => getAuth(initializeApp(config)));
  const [user, setUser] = useState<User | null>();
  const [email, setEmail] = useState('');
  const [emailLink, setEmailLink] = useState(() => isSignInWithEmailLink(auth, location.href));
  const linking = emailLink && new URLSearchParams(location.search).get('linkAccount') === '1';
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => onAuthStateChanged(auth, setUser, () => setUser(null)), [auth]);

  async function submit(action: () => Promise<unknown>) {
    setBusy(true);
    setMessage('');
    try { await action(); }
    catch { setMessage('Sign-in request failed. Check your connection or request a fresh link and try again.'); }
    finally { setBusy(false); }
  }

  const emailForm = <form className="account-form" onSubmit={event => {
    event.preventDefault();
    void submit(async () => {
      if (emailLink) {
        if (linking) {
          await auth.authStateReady();
          const account = auth.currentUser;
          if (!account || account.email?.toLowerCase() !== email.trim().toLowerCase()) {
            setMessage('Open this link in the browser where you are signed in to that account.');
            return;
          }
          await linkWithCredential(account, EmailAuthProvider.credentialWithLink(email.trim(), location.href));
        } else {
          await signInWithEmailLink(auth, email.trim(), location.href);
        }
        try { localStorage.removeItem(emailKey); } catch { /* Storage can be blocked. */ }
        replaceModalRoute(null, '', location.pathname);
        setEmailLink(false);
      } else {
        await sendSignInLinkToEmail(auth, email.trim(), { url: location.origin + location.pathname, handleCodeInApp: true });
        try { localStorage.setItem(emailKey, email.trim()); } catch { /* The recipient can enter the address. */ }
        setMessage('Check your email for the sign-in link.');
      }
    });
  }}>
    <label>Email address<input type="email" autoComplete="email" required value={email}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        if (!busy) event.currentTarget.form?.requestSubmit();
      }}
      onChange={event => setEmail(event.target.value)} /></label>
    <button type="submit" disabled={busy}>{linking ? 'Link email sign-in' : emailLink ? 'Finish signing in' : 'Email me a sign-in link'}</button>
  </form>;

  useEffect(() => {
    if (!emailLink) return;
    try { setEmail(localStorage.getItem(emailKey) ?? ''); } catch { /* Prompt for the address. */ }
  }, [emailLink]);

  if (emailLink) return <main className="account-landing">
    <h1>{linking ? 'Link email sign-in' : 'Sign in to NextHarbor'}</h1>
    <p>Confirm the email address you used to request this link.</p>
    {emailForm}<p role="status">{message}</p>
    <a href={location.pathname}>Return to NextHarbor</a>
  </main>;

  const photoUrl = user?.providerData.find(provider => provider.providerId === 'google.com')?.photoURL || user?.photoURL;
  return <App key={user?.uid ?? 'guest'} uid={user?.uid} photoUrl={photoUrl} accountPanel={<section className="account-panel">
    {user === undefined ? <p>Checking sign-in…</p> : user ? <>
      <p>{user.email}</p>
      <SyncPanel key={user.uid} user={user} />
      {!user.providerData.some(provider => provider.providerId === 'google.com') &&
        <button className="secondary" type="button" disabled={busy} onClick={() => void submit(async () => {
          await linkWithPopup(user, new GoogleAuthProvider());
          setMessage('Google sign-in linked.');
        })}>Link Google sign-in</button>}
      {user.email && !user.providerData.some(provider => provider.providerId === 'password') &&
        <button className="secondary" type="button" disabled={busy} onClick={() => void submit(async () => {
          const address = user.email!;
          const url = new URL(location.pathname, location.origin);
          url.searchParams.set('linkAccount', '1');
          await sendSignInLinkToEmail(auth, address, { url: url.href, handleCodeInApp: true });
          try { localStorage.setItem(emailKey, address); } catch { /* Prompt for the address. */ }
          setMessage('Open the email link in this browser to link email sign-in.');
        })}>Link email sign-in</button>}
      <button type="button" disabled={busy} onClick={() => void submit(() => signOut(auth))}>Sign out</button>
    </> : <>
      <p>Sign in to sync your workspace across devices.</p>
      <button type="button" disabled={busy} onClick={() => void submit(() => signInWithPopup(auth, new GoogleAuthProvider()))}>
        Sign in with Google
      </button>
      {emailForm}
    </>}
    {message && <p role="status">{message}</p>}
    <a className="privacy-link" href="./privacy/">Privacy Policy</a>
  </section>} />;
}

function SyncPanel({ user }: { user: User }) {
  const [result, setResult] = useState<{ conflict?: number; canImport: boolean }>({ canImport: false });
  const [status, setStatus] = useState('Connecting…');
  const [busy, setBusy] = useState(false);
  const request = useRef<(choice?: Parameters<typeof syncWorkspace>[2]) => void>(() => {});

  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    let pendingSave = false;
    const run = async (choice?: Parameters<typeof syncWorkspace>[2]) => {
      if (running || controller.signal.aborted) return;
      running = true;
      if (choice) setBusy(true);
      try {
        const next = await syncWorkspace(user, controller.signal, choice);
        if (controller.signal.aborted) return;
        setResult(next);
        setStatus(next.conflict === undefined ? 'Workspace synced.' : 'Both copies changed. Choose which workspace to keep.');
      } catch (error) {
        if (!controller.signal.aborted) setStatus(navigator.onLine
          ? (error instanceof Error ? error.message : 'Cloud sync unavailable.')
          : 'Offline. Changes are saved on this device.');
      } finally {
        running = false;
        if (!controller.signal.aborted) {
          setBusy(false);
          if (pendingSave) {
            pendingSave = false;
            void run();
          }
        }
      }
    };
    request.current = choice => void run(choice);
    const refresh = () => void run();
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const syncAfterSave: EventListener = event => {
      if ((event as MessageEvent).data !== user.uid) return;
      if (running) pendingSave = true;
      else refresh();
    };
    refreshVisible();
    const timer = window.setInterval(refreshVisible, 2000);
    document.addEventListener('visibilitychange', refreshVisible);
    localChanges.addEventListener('saved', syncAfterSave);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
      localChanges.removeEventListener('saved', syncAfterSave);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [user]);

  const revision = result.conflict;
  return <>
    <p role="status">{status}</p>
    {revision !== undefined && <div className="account-form">
      <button type="button" disabled={busy} onClick={() => {
        if (confirm('Replace the cloud workspace with this device’s copy?')) request.current({ mode: 'device', revision });
      }}>Keep this device</button>
      <button type="button" disabled={busy} onClick={() => {
        if (confirm('Replace this device’s workspace with the cloud copy?')) request.current({ mode: 'cloud', revision });
      }}>Keep cloud copy</button>
    </div>}
    {result.canImport && <button type="button" disabled={busy}
      onClick={() => request.current({ mode: 'import', revision: 0 })}>Copy guest workspace</button>}
  </>;
}
