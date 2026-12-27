import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

// Only production builds receive a plan. A missing/mismatched plan fails closed.
export function createReleaseStamp(baseline, env = process.env) {
  const sha = env.GITHUB_SHA;
  if (sha && !/^[a-f0-9]{40}$/i.test(sha)) throw new Error('Invalid GITHUB_SHA');
  if (env.GITHUB_ACTIONS === 'true' && !sha) throw new Error('CI release requires GITHUB_SHA');
  if (env.APP_RELEASE_PLAN_FILE) {
    const manifest = JSON.parse(readFileSync(env.APP_RELEASE_PLAN_FILE, 'utf8'))?.manifest;
    if (!sha || !manifest || manifest.build !== sha?.toLowerCase() || !/^[0-9]+[.][0-9]+[.][0-9]+$/.test(manifest.version) ||
        !Array.isArray(manifest.history) || !Array.isArray(manifest.roadmap)) {
      throw new Error('Release plan does not match this build');
    }
    return manifest;
  }
  return {version:baseline,build:sha?.toLowerCase() ?? 'local-' + randomBytes(8).toString('hex')};
}
