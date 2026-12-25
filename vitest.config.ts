import { defineConfig } from 'vitest/config';
import { soundPacks } from './tools/sound-packs';

export default defineConfig({ plugins: [soundPacks()], test: { testTimeout: 120000 } });
