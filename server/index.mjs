import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { workspaceHandler } from './api.mjs';
import { compareWorkspace } from './revision.mjs';

const { FIREBASE_PROJECT_ID: projectId, WEB_ORIGIN: origin } = process.env;
if (!projectId || !origin || new URL(origin).origin !== origin) {
  throw new Error('Set FIREBASE_PROJECT_ID and WEB_ORIGIN.');
}
const app = initializeApp({ projectId, credential: applicationDefault() });
const db = getFirestore(app);
const document = (uid) => db.collection('nextharborWorkspaces').doc(Buffer.from(uid).toString('base64url'));
function decode(snapshot) {
  const data = snapshot.data();
  return data && { revision: data.revision, workspace: JSON.parse(data.workspaceJson) };
}
const handle = workspaceHandler({
  origin,
  verifyToken: async (token) => (await getAuth(app).verifyIdToken(token, true)).uid,
  store: {
    async read(uid) {
      return decode(await document(uid).get());
    },
    write(uid, revision, workspace) {
      const ref = document(uid);
      return db.runTransaction(async (transaction) => {
        const previous = decode(await transaction.get(ref));
        const result = compareWorkspace(previous, revision, workspace);
        if (result.saved && result.current.revision !== (previous?.revision ?? 0)) {
          transaction.set(ref, {
            revision: result.current.revision,
            workspaceJson: JSON.stringify(result.current.workspace),
          });
        }
        return result;
      });
    },
  },
});

createServer(async (incoming, outgoing) => {
  try {
    const { method, headers, url } = incoming;
    const body = ['GET', 'HEAD'].includes(method) ? undefined : Readable.toWeb(incoming);
    const response = await handle(new Request(new URL(url, 'http://localhost'), {
      method, headers, body, duplex: 'half',
    }));
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch {
    outgoing.writeHead(400, { 'Cache-Control': 'no-store' }).end();
  }
}).listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
