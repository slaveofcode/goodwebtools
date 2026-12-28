import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';
import AstroPWA from '@vite-pwa/astro';
import sitemap from '@astrojs/sitemap';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { loadLastmod } from './scripts/sitemap-lastmod.mjs';

// --- Build SHA ----------------------------------------------------------------
// Short commit SHA identifying the deployed build, surfaced in tool error
// reports so "works on my machine" issues can be tied to a specific build.
// Prefers an explicitly-set env var, then Cloudflare's own commit env, then
// falls back to `git rev-parse` — guarded so a missing git (or shallow clone
// without .git) never breaks the build.
const BUILD_SHA = (() => {
  if (process.env.PUBLIC_BUILD_SHA) return process.env.PUBLIC_BUILD_SHA;
  if (process.env.CF_PAGES_COMMIT_SHA) return process.env.CF_PAGES_COMMIT_SHA.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'dev'; }
})();
process.env.PUBLIC_BUILD_SHA = BUILD_SHA;
// The moment of the build, for pages that render a year on the server (imsakiyah):
// the browser starts from the same value, then switches to its own clock.
process.env.PUBLIC_BUILD_TIME ||= String(Date.now());

// --- Deploy-context gating ---------------------------------------------------
// Production and staging share one Cloudflare Worker, so we can't tell them apart
// by build mode (both run `astro build`). Instead, use the branch that Cloudflare
// Workers Builds injects (WORKERS_CI_BRANCH) to decide: only the production branch
// (`main`) loads Google Analytics and is indexable; every other branch (develop /
// preview builds) runs analytics-free and emits robots `noindex`.
//
// Only applied on Workers Builds (WORKERS_CI=1) so local/manual builds keep their
// existing behavior. An explicitly-set PUBLIC_* env var always wins (overrides).
// The production Google Analytics ID is provided by the deploy environment
// (SITE_GA_ID build var), not hard-coded — so forks never report to the
// upstream Analytics property. Owner sets SITE_GA_ID on the production build.
const PROD_GA_ID = process.env.SITE_GA_ID || '';
if (process.env.WORKERS_CI === '1') {
  const isProductionBranch = (process.env.WORKERS_CI_BRANCH || '') === 'main';
  if (process.env.PUBLIC_GA_ID === undefined) {
    process.env.PUBLIC_GA_ID = isProductionBranch ? PROD_GA_ID : '';
  }
  // Indexing is OPT-OUT, not auto-gated by branch: the WORKERS_CI_BRANCH check
  // proved unreliable in the production build (it silently noindex'd the whole
  // live site — the same failure that once blanked Google Analytics, which we
  // fixed by not trusting the branch env). So pages are index,follow by default
  // and only noindex when PUBLIC_NOINDEX is explicitly set to "1"/"true".
  // Non-production Workers (e.g. goodwebtools-staging) set PUBLIC_NOINDEX=1 as a
  // build var so preview deploys stay out of the index.
}

const lastmodOf = loadLastmod();

export default defineConfig({
  output: 'static',
  // Canonical origin — powers <link rel="canonical">, OG URLs, and the sitemap.
  site: 'https://goodwebtools.com',
  trailingSlash: 'ignore',
  vite: {
    // Names this build, so an open page can notice that a newer one is live (SelfHeal.astro).
    define: { 'import.meta.env.BUILD_ID': JSON.stringify(process.env.WORKERS_CI_COMMIT_SHA || String(Date.now())) },
    plugins: [
      // Dev-only: COOP/COEP for tools that run a Linux engine (SharedArrayBuffer),
      // mirroring the _headers file emitted for deploys. Routes come from src/generated/isolated-routes.json
      // (written by scripts/stage-isolated-routes.mjs); re-read per request so a
      // missing/changed file never crashes the dev server.
      {
        name: 'gwt-isolation-dev',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            try {
              const list = JSON.parse(readFileSync(new URL('./src/generated/isolated-routes.json', import.meta.url), 'utf8'));
              const p = (req.url || '').split('?')[0];
              const page = p.endsWith('/') ? p : p + '/';
              if (list.includes(page)) {
                res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
                res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
              }
            } catch { /* no list yet: no isolation */ }
            next();
          });
        },
      },
      // Dev-only shim for the worker's /api/llm-proxy route (see worker/index.js).
      // Astro dev serves via Vite, not the Cloudflare Worker, so the CORS-blocked
      // cloud LLM providers (OpenCode Go/Zen) would 404 in `npm run dev` without
      // this. Mirrors the worker's host-allowlist + header-forward behavior.
      {
        name: 'gwt-llm-proxy-dev',
        configureServer(server) {
          const ALLOWED = new Set([
            'api.openai.com', 'api.deepseek.com', 'openrouter.ai', 'opencode.ai',
            'generativelanguage.googleapis.com', 'api.groq.com', 'api.anthropic.com',
          ]);
          server.middlewares.use('/api/llm-proxy', async (req, res) => {
            const sendJson = (status, obj) => {
              res.statusCode = status;
              res.setHeader('content-type', 'application/json');
              res.end(JSON.stringify(obj));
            };
            if (req.method !== 'POST') return sendJson(405, { error: { message: 'Method not allowed' } });
            const target = req.headers['x-llm-target'];
            let host;
            try {
              const u = new URL(target);
              if (u.protocol !== 'https:') return sendJson(400, { error: { message: 'Target must be https' } });
              host = u.hostname;
            } catch {
              return sendJson(400, { error: { message: 'Bad x-llm-target URL' } });
            }
            if (!ALLOWED.has(host)) return sendJson(403, { error: { message: 'Provider host not allowed: ' + host } });
            const chunks = [];
            for await (const c of req) chunks.push(c);
            const fwd = {};
            for (const h of ['content-type', 'authorization', 'x-api-key', 'anthropic-version', 'anthropic-dangerous-direct-browser-access']) {
              if (req.headers[h]) fwd[h] = req.headers[h];
            }
            try {
              const upstream = await fetch(target, { method: 'POST', headers: fwd, body: Buffer.concat(chunks) });
              const text = await upstream.text();
              res.statusCode = upstream.status;
              res.setHeader('content-type', upstream.headers.get('content-type') || 'application/json');
              res.end(text);
            } catch (e) {
              sendJson(502, { error: { message: 'Proxy fetch failed: ' + ((e && e.message) || e) } });
            }
          });
        },
      },
    ],
    resolve: {
      alias: {
        // @tensorflow/tfjs-core pulls in node-fetch (+ its CJS whatwg-url) for its
        // Node platform; the browser build never uses it, but Vite still resolves
        // the import and fails ESM interop. Map it to a browser-fetch stub.
        'node-fetch': new URL('./src/stubs/node-fetch.js', import.meta.url).pathname,
      },
    },
    build: {
      rollupOptions: {
        // Tauri API imports are only available in Tauri context, externalize for web build
        external: [/^@tauri-apps\//],
        output: {
          // epub.js bundles from source (its `module` field is src/index.js) into a
          // ~2 MB chunk that Rollup would otherwise name `index.*` — undetectable by
          // the workbox globIgnore. Force stable names so the EPUB reader's heavy,
          // lazily-imported deps stay out of the PWA precache (see globIgnores below).
          // jszip is shared with docx-preview, so it gets its own chunk rather than
          // being merged into epubjs.
          manualChunks(id) {
            // Vite's tiny dynamic-import helper is shared by every lazy import.
            // Give it its own chunk: otherwise Rollup folds it into whichever
            // manual chunk reaches it first (it ended up inside the 1.1 MB
            // mediabunny-aac chunk, which every page then downloaded).
            if (id.includes('vite/preload-helper') || id.includes('vite/modulepreload-polyfill')) return 'preload-helper';
            // Same for the small shared stubs (Node built-ins, CommonJS interop).
            if (id.includes('__vite-browser-external') || id.includes('commonjsHelpers')) return 'vite-helpers';
            // Mediabunny (media engine) and its WASM audio-encoder add-ons load
            // only when a media tool runs — stable names keep them out of the
            // PWA precache via globIgnores.
            if (id.includes('node_modules/@mediabunny/aac-encoder')) return 'mediabunny-aac';
            if (id.includes('node_modules/@mediabunny/mp3-encoder')) return 'mediabunny-mp3';
            if (id.includes('node_modules/mediabunny/')) return 'mediabunny';
            if (id.includes('node_modules/epubjs')) return 'epubjs';
            if (id.includes('node_modules/jszip')) return 'jszip';
            // Prettier (Code Beautifier) is large and lazily-imported per language.
            // Give every prettier chunk a stable `prettier-` prefix so it can be
            // kept out of the PWA precache via globIgnores while still code-split
            // per language plugin (loaded on demand, not in the island chunk).
            if (id.includes('node_modules/prettier/plugins/')) {
              const m = id.match(/plugins\/([a-z0-9]+)/i);
              return m ? `prettier-${m[1]}` : 'prettier-plugin';
            }
            if (id.includes('node_modules/prettier/')) return 'prettier-standalone';
            // WebLLM (on-device model runtime, Sub-project B) is ~6 MB and only
            // loaded on demand in the agent chat — keep it in a stable-named
            // chunk so it stays out of the PWA precache via globIgnores.
            if (id.includes('node_modules/@mlc-ai/web-llm')) return 'web-llm';
            // 3D Model Viewer: three.js (+ its loaders) and the .blend parser are
            // only loaded when a model is opened — stable names keep them out of
            // the PWA precache via globIgnores.
            if (id.includes('node_modules/three/')) return 'three';
            // unkernel: Linux-in-wasm engine, loaded on demand by the Linux-powered tools.
            if (id.includes('node_modules/unkernel/')) return 'unkernel';
            if (id.includes('node_modules/jsblender/') || id.includes('node_modules/fzstd/')) return 'jsblender';
          },
        },
      },
    },
    // mupdf/pdf.js workers use dynamic import() (code-splitting), which requires
    // ES-module workers rather than Vite's default IIFE format.
    worker: {
      format: 'es',
    },
    optimizeDeps: {
      // Pre-bundle heavy deps used only by lazily-imported tool islands, so
      // Vite doesn't discover them mid-request and force a reload that makes
      // in-flight dynamic imports fail ("Failed to fetch dynamically imported
      // module"). pdfjs worker is excluded — it's loaded via ?url.
      include: ['mediabunny', '@cloudflare/speedtest', '@xterm/xterm', '@xterm/addon-fit', '@mediabunny/aac-encoder', '@mediabunny/mp3-encoder', 'pdf-lib', 'pdfjs-dist/legacy/build/pdf.mjs', 'marked', 'dompurify', 'qrcode', 'jsqr', 'comlink', 'fflate', 'gifenc', 'yaml', 'fast-xml-parser', 'smol-toml', 'hash-wasm', 'xlsx', 'turndown', 'highlight.js/lib/core', 'highlight.js/lib/languages/json', 'highlight.js/lib/languages/yaml', 'highlight.js/lib/languages/xml', 'highlight.js/lib/languages/ini', '@imgly/background-removal', '@mediapipe/tasks-vision', 'upscaler', '@tensorflow/tfjs',
        // Pure-JS deps only reached via dynamic import (Code Beautifier / CSS tools) —
        // pre-bundle so they don't 404 on first use in dev. No effect on prod bundling.
        'three', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/loaders/DRACOLoader.js', 'three/examples/jsm/loaders/OBJLoader.js', 'three/examples/jsm/loaders/MTLLoader.js', 'three/examples/jsm/loaders/STLLoader.js', 'three/examples/jsm/loaders/FBXLoader.js', 'three/examples/jsm/loaders/PLYLoader.js', 'three/examples/jsm/libs/meshopt_decoder.module.js', 'three/examples/jsm/controls/OrbitControls.js', 'three/examples/jsm/environments/RoomEnvironment.js', 'jsblender', 'fzstd', 'csso', 'terser', 'prettier/standalone', 'prettier/plugins/babel', 'prettier/plugins/estree', 'prettier/plugins/html', 'prettier/plugins/markdown', 'prettier/plugins/postcss', 'prettier/plugins/typescript', 'prettier/plugins/yaml'],
      // mupdf is a large wasm module used only inside a worker — don't pre-bundle it.
      // @tauri-apps/api must be excluded - it's only available in Tauri runtime
      // unkernel finds its wasm and worker via new URL(..., import.meta.url), which
      // pre-bundling into .vite/deps breaks (404 on unkernel.wasm in dev).
      exclude: ['pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'mupdf', 'libarchive.js', 'onnxruntime-web', '@ffmpeg/ffmpeg', '@ffmpeg/util', '@sqlite.org/sqlite-wasm', '@tauri-apps/api', 'unkernel'],
    },
  },
  integrations: [
    react(),
    tailwind(),
    sitemap({
      // Emit hreflang alternates linking each page to its /id/ counterpart.
      i18n: { defaultLocale: 'en', locales: { en: 'en', id: 'id' } },
      // Desktop-app screens (noindex) aren't web pages; keep them out of the sitemap.
      filter: (page) => !/^\/(first-run|overlay|countdown|screen-selector|settings)\/$/.test(new URL(page).pathname),
      // When each tool or guide last really changed (never just the build time).
      serialize: (item) => { const lastmod = lastmodOf(item.url); return lastmod ? { ...item, lastmod } : item; },
    }),
    AstroPWA({
      mode: 'production',
      base: '/',
      scope: '/',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      registerType: 'autoUpdate',
      // The web manifest is owned by the app, not the plugin, so tool pages can
      // link their own per-tool manifest (see public/manifest.webmanifest and
      // src/pages/manifests/[tool].webmanifest.ts). The plugin still builds the
      // service worker for offline support.
      manifest: false,
      workbox: {
        navigateFallback: '/404',
        globPatterns: ['**/*.{css,js,html,svg,png,ico,txt,woff2}'],
        // Monaco's language workers (ts.worker is ~12 MB) and its main chunk are
        // route-level and far exceed the precache size limit — load them on demand
        // instead of precaching them into the service worker. The DB Diagram tool's
        // chunk (~16 MB, bundles @dbml/core + react-flow) is the same case.
        globIgnores: [
          // Files for AI agents (llms.txt, llms-full.txt) — fetched by crawlers, not needed offline.
          '**/llms*.txt',
          '**/mediabunny*.js',
          '**/ts.worker-*.js',
          '**/editor.worker-*.js',
          '**/json.worker-*.js',
          '**/css.worker-*.js',
          '**/html.worker-*.js',
          '**/monaco-setup*.js',
          '**/DbDiagram*.js',
          '**/ppu-paddle-ocr*.js',
          '**/ort-*.wasm',
          '**/transformers*.js',
          '**/*huggingface*.js',
          '**/maplibre-gl*.js',
          '**/xlsx*.js',
          '**/epubjs*.js',
          '**/jszip*.js',
          '**/html2canvas*.js',
          '**/heic-to*.js',
          '**/libheif*.js',
          '**/terser*.js',
          '**/csso*.js',
          '**/zxing*.js',
          '**/prettier-*.js',
          '**/web-llm*.js',
          '**/webllm*.js',
          '**/three*.js',
          '**/jsblender*.js',
          // unkernel (Linux-in-wasm engine): the SDK chunk and its wasm payloads load
          // only when a Linux-powered tool runs. Astro names the chunk `unkernel.HASH.js`.
          '**/unkernel*.js',
          // xterm.js (Linux Terminal's terminal emulator, ~330 KB): imported only when the terminal starts.
          '**/xterm*.js',
          '**/addon-fit*.js',
          '**/unkernel*.wasm',
          '**/kwvk-naga*.wasm',
          '**/virgl*',
          'draco/**',
          'og/*.png',
          // Licence notices for the Linux engine: reference pages, not needed offline.
          'licenses/**',
          'id/licenses/**',
        ],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365 // 365 days
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // On-device ML model weights + runtime (Whisper from Hugging Face, ORT
            // wasm from jsDelivr, PaddleOCR models from GitHub raw/LFS). CacheFirst so
            // they load from our cache on refresh instead of re-downloading. Immutable,
            // versioned by URL.
            urlPattern: /^https:\/\/([^/]*\.)?(huggingface\.co|hf\.co)\/.*|^https:\/\/cdn\.jsdelivr\.net\/.*|^https:\/\/(raw|media)\.githubusercontent\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ml-models-cache',
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 90 // 90 days
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      },
      devOptions: {
        enabled: false,
        navigateFallbackAllowlist: [/^\//]
      },
      experimental: {
        directoryAndTrailingSlashHandler: true
      }
    })
  ]
});
