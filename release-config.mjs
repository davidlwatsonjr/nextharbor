import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const sha = process.env.GITHUB_SHA;
if (sha && !/^[a-f0-9]{40}$/i.test(sha)) throw new Error('Invalid GITHUB_SHA');
if (process.env.GITHUB_ACTIONS === 'true' && !sha) throw new Error('CI release requires GITHUB_SHA');
const release = { version, build: sha?.toLowerCase() ?? 'local-' + randomBytes(8).toString('hex') };

// The same immutable identity is embedded in the JS bundle and served as a
// network-only release manifest. Never display the fetched manifest as the running version.
export const releaseConfig = {
  define: { __APP_RELEASE__: JSON.stringify(release) },
  plugins: [{
    name: 'app-release-manifest',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(release) + '\n' });
    },
  }],
};
