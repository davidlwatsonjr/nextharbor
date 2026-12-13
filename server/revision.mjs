import { isDeepStrictEqual } from 'node:util';
import { blank } from '../src/gtd.ts';

export function compareWorkspace(current, revision, workspace) {
  current ??= { revision: 0, workspace: blank() };
  // A retry after a lost response is safe when its exact result is already stored.
  if (isDeepStrictEqual(current.workspace, workspace)) return { saved: true, current };
  if (revision !== current.revision) return { saved: false, current };
  return { saved: true, current: { revision: revision + 1, workspace } };
}
