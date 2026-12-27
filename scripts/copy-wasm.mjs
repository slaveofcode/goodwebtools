// Copies WASM/worker/font assets into public/ so they're served same-origin
// (no CDN). Run automatically by predev/prebuild; outputs are gitignored.
import { copyFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';

mkdirSync('public/libarchive', { recursive: true });
copyFileSync('node_modules/mupdf/dist/mupdf-wasm.wasm', 'public/mupdf-wasm.wasm');
copyFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', 'public/zxing_reader.wasm');
copyFileSync('node_modules/libarchive.js/dist/worker-bundle.js', 'public/libarchive/worker-bundle.js');
copyFileSync('node_modules/libarchive.js/dist/libarchive.wasm', 'public/libarchive/libarchive.wasm');

// Excalidraw fonts (self-hosted via window.EXCALIDRAW_ASSET_PATH = '/excalidraw/').
const excaliFonts = 'node_modules/@excalidraw/excalidraw/dist/prod/fonts';
if (existsSync(excaliFonts)) {
  mkdirSync('public/excalidraw/fonts', { recursive: true });
  cpSync(excaliFonts, 'public/excalidraw/fonts', { recursive: true });
}

// SQLite WASM (served same-origin at /sqlite/; loaded by the sqlite.worker).
const sqliteSrc = 'node_modules/@sqlite.org/sqlite-wasm/sqlite-wasm/jswasm';
if (existsSync(sqliteSrc)) {
  mkdirSync('public/sqlite', { recursive: true });
  for (const f of ['sqlite3.wasm', 'sqlite3.mjs']) {
    if (existsSync(`${sqliteSrc}/${f}`)) copyFileSync(`${sqliteSrc}/${f}`, `public/sqlite/${f}`);
  }
}

// Draco mesh decoder for the 3D Model Viewer (DRACOLoader.setDecoderPath('/draco/')).
const dracoSrc = 'node_modules/three/examples/jsm/libs/draco/gltf';
if (existsSync(dracoSrc)) {
  mkdirSync('public/draco', { recursive: true });
  cpSync(dracoSrc, 'public/draco', { recursive: true });
}

// pdf.js decoders (JBIG2 and JPEG 2000 pictures, as in many scans) and character maps
// for Chinese, Japanese and Korean text. Loaded only by the PDFs that need them.
const pdfjsSrc = 'node_modules/pdfjs-dist';
if (existsSync(`${pdfjsSrc}/wasm`)) {
  mkdirSync('public/pdfjs/wasm', { recursive: true });
  for (const f of ['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm']) {
    if (existsSync(`${pdfjsSrc}/wasm/${f}`)) copyFileSync(`${pdfjsSrc}/wasm/${f}`, `public/pdfjs/wasm/${f}`);
  }
  cpSync(`${pdfjsSrc}/cmaps`, 'public/pdfjs/cmaps', { recursive: true });
}

console.log('Copied WASM/worker/font assets into public/.');
