import { blank, type Workspace } from './gtd';

let connection: Promise<IDBDatabase> | undefined;
export const localChanges = new EventTarget();
export const changes = new BroadcastChannel('nextharbor-workspace-v1');

function open() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('nextharbor', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  return connection;
}

export async function load(uid?: string): Promise<Workspace> {
  return await read<Workspace>(workspaceKey(uid)) ?? blank();
}

function workspaceKey(uid?: string) {
  return uid ? 'account:' + uid : 'current';
}

async function read<T>(key: string): Promise<T | undefined> {
  const database = await open();
  return new Promise((resolve, reject) => {
    const request = database.transaction('workspace').objectStore('workspace').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Read and write in one transaction so separate tabs cannot silently clobber unrelated changes.
export async function update(change: (previous: Workspace) => Workspace, uid?: string, base?: CloudWorkspace): Promise<Workspace> {
  const database = await open();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction('workspace', 'readwrite');
    const store = transaction.objectStore('workspace');
    const key = workspaceKey(uid);
    const request = store.get(key);
    let result: Workspace;
    request.onsuccess = () => {
      try {
        result = change(request.result ?? blank());
        store.put(result, key);
        if (uid && base) store.put(base, 'cloud-base:' + uid);
      } catch (error) {
        reject(error);
        transaction.abort();
      }
    };
    transaction.onabort = () => reject(transaction.error ?? new Error('The save was canceled.'));
    transaction.oncomplete = () => {
      localChanges.dispatchEvent(new MessageEvent('message', { data: uid ?? null }));
      changes.postMessage(uid ?? null);
      if (uid && !base) localChanges.dispatchEvent(new MessageEvent('saved', { data: uid }));
      resolve(result);
    };
  });
}

export interface CloudWorkspace {
  revision: number;
  workspace: Workspace;
}

export function loadCloudBase(uid: string) {
  return read<CloudWorkspace>('cloud-base:' + uid);
}

export async function saveCloudBase(uid: string, base: CloudWorkspace) {
  const database = await open();
  return new Promise<void>((resolve, reject) => {
    const transaction = database.transaction('workspace', 'readwrite');
    transaction.objectStore('workspace').put(base, 'cloud-base:' + uid);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('Could not record sync progress.'));
  });
}
