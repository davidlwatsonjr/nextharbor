import { readFileSync } from 'node:fs';
import { createReleaseStamp } from './scripts/release-stamp.mjs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const release = createReleaseStamp(version);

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
