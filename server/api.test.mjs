import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blank, capture } from '../src/gtd.ts';
import { workspaceHandler, maxBodyBytes } from './api.mjs';
import { compareWorkspace } from './revision.mjs';

test('isolates accounts, keeps contested edits, and accepts a safe retry', async () => {
  const data = new Map();
  const handle = workspaceHandler({
    origin: 'https://nextharbor.example',
    verifyToken: async (token) => {
      if (!['alice', 'bob'].includes(token)) throw new Error();
      return token;
    },
    store: {
      read: (uid) => data.get(uid),
      write: (uid, revision, workspace) => {
        const result = compareWorkspace(data.get(uid), revision, workspace);
        if (result.saved) data.set(uid, result.current);
        return result;
      },
    },
  });
  const request = (token, payload) => handle(new Request('https://api.example/v1/workspace', {
    method: payload ? 'PUT' : 'GET',
    headers: { Authorization: 'Bearer ' + token },
    body: payload,
  }));
  const workspace = { ...blank(), items: [capture('First item')] };
  const write = JSON.stringify({ revision: 0, workspace, uid: 'bob' });
  assert.equal((await request('arcade')).status, 401);
  assert.equal((await request('alice', '{}')).status, 400);
  assert.equal((await request('alice', 'x'.repeat(maxBodyBytes + 1))).status, 413);
  assert.equal((await request('alice', write)).status, 200);
  assert.equal((await (await request('alice', write)).json()).revision, 1);
  assert.deepEqual(await (await request('bob')).json(), { revision: 0, workspace: blank() });
  const remove = JSON.stringify({ revision: 1, workspace: blank() });
  assert.equal((await request('alice', remove)).status, 200);
  const stale = await request('alice', write);
  assert.equal(stale.status, 409);
  assert.deepEqual(await stale.json(), { revision: 2, workspace: blank() });
});
