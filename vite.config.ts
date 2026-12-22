import fs from 'node:fs';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Elenco dei file della build, texture comprese: serve al service worker per l'uso offline. */
const precacheList = (): Plugin => ({
  name: 'precache-list',
  generateBundle(_, bundle) {
    const files = [...Object.keys(bundle).filter((f) => f.startsWith('assets/')), ...fs.readdirSync('public/textures', { recursive: true }).map((f) => `textures/${String(f).replaceAll('\\', '/')}`).filter((f) => f.includes('.'))];
    this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(files) });
  }
});

// Modalita' "pages": build statica per GitHub Pages (base /sistema-solare/).
// Se il repository avra' un altro nome, cambiare qui il percorso.
export default defineConfig(({ mode }) => ({
  plugins: [react(), precacheList()],
  base: mode === 'pages' ? '/sistema-solare/' : './',
  build: { chunkSizeWarningLimit: 1500 },
  server: { port: 5176 },
  preview: { port: 4176 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] }
}));
