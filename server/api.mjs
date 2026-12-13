import { blank, parseBackup } from '../src/gtd.ts';

export const maxBodyBytes = 768 * 1024;

export function workspaceHandler({ origin, verifyToken, store }) {
  return async (request) => {
    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    const requestOrigin = request.headers.get('Origin');
    if (requestOrigin === origin) headers['Access-Control-Allow-Origin'] = origin;
    const json = (body, status = 200) => Response.json(body, { status, headers });
    if (requestOrigin && requestOrigin !== origin) return json({ error: 'Origin denied' }, 403);
    if (new URL(request.url).pathname !== '/v1/workspace') return json({ error: 'Not found' }, 404);
    if (request.method === 'OPTIONS') {
      headers['Access-Control-Allow-Methods'] = 'GET, PUT, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
      return new Response(null, { status: 204, headers });
    }
    if (!['GET', 'PUT'].includes(request.method)) return json({ error: 'Method not allowed' }, 405);
    const token = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
    if (!token) return json({ error: 'Sign-in required' }, 401);
    let uid;
    try {
      uid = await verifyToken(token);
    } catch {
      return json({ error: 'Invalid session' }, 401);
    }
    try {
      if (request.method === 'GET') {
        return json(await store.read(uid) ?? { revision: 0, workspace: blank() });
      }
      const body = await readBody(request);
      if (body === null) return json({ error: 'Workspace too large' }, 413);
      let revision, workspace;
      try {
        const payload = JSON.parse(body);
        revision = payload.revision;
        if (!Number.isSafeInteger(revision) || revision < 0) throw new Error();
        workspace = parseBackup(payload.workspace);
      } catch {
        return json({ error: 'Invalid workspace or revision' }, 400);
      }
      const result = await store.write(uid, revision, workspace);
      return json(result.current, result.saved ? 200 : 409);
    } catch {
      return json({ error: 'Workspace service unavailable' }, 503);
    }
  };
}

async function readBody(request) {
  if (Number(request.headers.get('Content-Length')) > maxBodyBytes) return null;
  if (!request.body) return '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const reader = request.body.getReader();
  let size = 0;
  let body = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) return body + decoder.decode();
    size += value.byteLength;
    if (size > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
}
