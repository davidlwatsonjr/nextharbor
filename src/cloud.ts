import type { User } from 'firebase/auth';
import { blank, parseBackup, type Workspace } from './gtd';
import { load, loadCloudBase, saveCloudBase, update, type CloudWorkspace } from './storage';

const api = 'https://nextharbor-api-583546827283.us-east1.run.app/v1/workspace';

async function request(user: User, signal: AbortSignal, payload?: CloudWorkspace) {
  const token = await user.getIdToken();
  const response = await fetch(api, {
    method: payload ? 'PUT' : 'GET',
    headers: { Authorization: 'Bearer ' + token, ...(payload ? { 'Content-Type': 'application/json' } : {}) },
    body: payload && JSON.stringify(payload),
    signal,
  });
  if (response.status === 413) throw new Error('Workspace exceeds the sync limit. Your local copy is still available to export.');
  if (!response.ok && response.status !== 409) throw new Error('Cloud sync unavailable. Your changes are saved on this device.');
  const data = await response.json();
  if (!Number.isSafeInteger(data.revision) || data.revision < 0) throw new Error('Invalid sync response.');
  return { remote: { revision: data.revision as number, workspace: parseBackup(data.workspace) }, conflict: response.status === 409 };
}

function same(a: Workspace, b: Workspace) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function syncWorkspace(user: User, signal: AbortSignal, choice?: {
  mode: 'device' | 'cloud' | 'import';
  revision: number;
}) {
  const uid = user.uid;
  return navigator.locks.request('nextharbor-sync:' + uid, { signal }, async () => {
    const [local, base, { remote }] = await Promise.all([
      load(uid), loadCloudBase(uid), request(user, signal),
    ]);
    signal.throwIfAborted();
    const takeCloud = async () => {
      await update(current => {
        signal.throwIfAborted();
        if (!same(local, current)) throw new Error('The workspace changed while syncing. Trying again shortly.');
        return remote.workspace;
      }, uid, remote);
    };
    const keepDevice = async (workspace: Workspace) => {
      const result = await request(user, signal, { revision: remote.revision, workspace });
      signal.throwIfAborted();
      if (result.conflict) return { conflict: result.remote.revision, canImport: false };
      await saveCloudBase(uid, result.remote);
      return { canImport: false };
    };

    if (choice && choice.revision !== remote.revision) return { conflict: remote.revision, canImport: false };
    if (choice?.mode === 'import') {
      if (remote.revision !== 0 || !same(local, blank())) throw new Error('Guest import requires an empty account.');
      const guest = await load();
      await update(current => {
        signal.throwIfAborted();
        if (!same(current, blank())) throw new Error('The account already has local items.');
        return guest;
      }, uid);
      return keepDevice(guest);
    }
    if (choice?.mode === 'cloud') await takeCloud();
    else if (choice?.mode === 'device') return keepDevice(local);
    else if (same(local, remote.workspace)) await saveCloudBase(uid, remote);
    else if (same(local, base?.workspace ?? blank())) await takeCloud();
    else if (remote.revision === (base?.revision ?? 0)) return keepDevice(local);
    else return { conflict: remote.revision, canImport: false };

    return { canImport: remote.revision === 0 && same(local, blank()) && !same(await load(), blank()) };
  });
}
