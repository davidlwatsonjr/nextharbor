import { releaseConfig } from './release-config.mjs';
import { defineConfig } from 'vite';

export default defineConfig({ ...releaseConfig, base: './' });
