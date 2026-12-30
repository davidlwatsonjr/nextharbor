import { defineConfig, mergeConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import app from '../vite.config.ts';

// Test-only build: the identity is synthetic and Firebase is never contacted.
export default mergeConfig(app, defineConfig({
  resolve: { alias: [{
    find: /^firebase\/(app|auth)$/,
    replacement: fileURLToPath(new URL('./account-identity.mjs', import.meta.url)),
  }] },
  build: { outDir: 'account-fixture', rollupOptions: { input: 'tests/account.html' } },
}));
