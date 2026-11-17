/// <reference types="vitest/config" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { eachLocalized, textKey } from './src/core/content/textKey.ts';

const CONTENT_DIR = fileURLToPath(new URL('./content', import.meta.url));
/** Languages whose texts load as a separate pack, only for learners who pick them (D-P9-10). */
const PACK_LANGS = ['tr'];

function contentFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? contentFiles(join(dir, e.name))
      : e.name.endsWith('.json')
        ? [join(dir, e.name)]
        : [],
  );
}

/**
 * Translation packs (D-P9-10): content JSON is bundled without its `tr` texts, and
 * `virtual:translations/tr` maps `textKey(en)` to the Turkish text. The app loads the pack
 * only when the learner picks Türkçe, so English learners do not download it.
 */
function translationPacks(): Plugin {
  const PREFIX = 'virtual:translations/';
  return {
    name: 'netdrill-translation-packs',
    enforce: 'pre',
    resolveId(id) {
      return id.startsWith(PREFIX) ? `\0${id}` : undefined;
    },
    load(id) {
      if (!id.startsWith(`\0${PREFIX}`)) return undefined;
      const lang = id.slice(PREFIX.length + 1);
      const pack: Record<string, string> = {};
      for (const file of contentFiles(CONTENT_DIR)) {
        this.addWatchFile(file);
        eachLocalized(JSON.parse(readFileSync(file, 'utf8')), (text) => {
          const t = text[lang];
          if (t) pack[textKey(text.en)] = t;
        });
      }
      return `export default ${JSON.stringify(pack)};`;
    },
    transform(code, id) {
      const path = id.split('?')[0]!;
      if (!path.startsWith(CONTENT_DIR) || !path.endsWith('.json')) return undefined;
      const data: unknown = JSON.parse(code);
      eachLocalized(data, (text) => {
        for (const lang of PACK_LANGS) delete text[lang];
      });
      return { code: JSON.stringify(data), map: null };
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    translationPacks(),
    react(),
    tailwindcss(),
    // Installable, offline after the first load, and asks before updating (spec §8.7, D-P8-01).
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'NetDrill: CCNA command trainer',
        short_name: 'NetDrill',
        description: 'CLI command trainer for CCNA 200-301.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#0B0F14',
        theme_color: '#0B0F14',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/pwa-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Everything the app needs, content packs and keyboard sounds included, so practice
        // works offline. Sign-in and sync go to Supabase and need the network.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mp3,ogg,wav,webm}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
  },
});
