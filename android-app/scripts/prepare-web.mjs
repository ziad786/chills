#!/usr/bin/env node
/**
 * Build www/ — the copy of the app that goes inside the APK.
 *
 * The repo's index.html is the source of truth and is never edited here. This
 * script copies it and makes the three changes Android needs, nothing else:
 *
 *   1. the Google Fonts <link> points at fonts downloaded into www/fonts/
 *      (the app has to work with no network at all)
 *   2. one <script> is added at the end of <body> for the phone glue
 *      (saving an exported backup through Android's own file picker)
 *   3. sw.js is deliberately not copied: a service worker caching the app
 *      inside the APK can serve a stale copy after an update
 *
 * Everything else — markup, CSS, JS, SEED, the storage namespace — is copied
 * byte for byte.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(here, '..');
const repo = path.resolve(project, '..');
const www = path.join(project, 'www');

const FONT_CSS =
  'https://fonts.googleapis.com/css2?' +
  'family=Cormorant+Garamond:wght@500;600&family=Jost:wght@300;400;500' +
  '&family=Cinzel:wght@500;700&family=Playfair+Display:wght@500;700' +
  '&family=Josefin+Sans:wght@300;400&family=Inter:wght@300;400;500&display=swap';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SHIM_TAG = '<script src="puzzle-native.js"></script>';

function fail(msg) {
  console.error('prepare-web: ' + msg);
  process.exit(1);
}

fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });

// ---- the page -------------------------------------------------------------
const srcHtml = path.join(repo, 'index.html');
if (!fs.existsSync(srcHtml)) fail('no index.html at the repo root');
let html = fs.readFileSync(srcHtml, 'utf8');
const originalBytes = Buffer.byteLength(html);

const linkRe =
  /<link rel="stylesheet" media="print" onload="this\.media='all'" href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]*">/;
if (!linkRe.test(html)) fail('the Google Fonts link is not where it was — check index.html');
html = html.replace(linkRe, '<link rel="stylesheet" href="fonts/fonts.css">');

// the app is called Puzzle on the phone; the site keeps its own name
const RENAME = [
  ['<title>Chills</title>', '<title>Puzzle</title>'],
  ['<meta name="description" content="Chills:', '<meta name="description" content="Puzzle:'],
  ['<meta name="apple-mobile-web-app-title" content="Chills">',
   '<meta name="apple-mobile-web-app-title" content="Puzzle">'],
  ['color:#d4af5f">Chills</div>', 'color:#d4af5f">Puzzle</div>'],
  ['<h1><em>Chills</em></h1>', '<h1><em>Puzzle</em></h1>'],
];
for (const [from, to] of RENAME) {
  if (!html.includes(from)) fail('expected to find: ' + from.slice(0, 40));
  html = html.replace(from, to);
}

if (!html.includes('</body>')) fail('no </body> in index.html');
html = html.replace('</body>', SHIM_TAG + '\n</body>');

fs.writeFileSync(path.join(www, 'index.html'), html);

// ---- fonts ---------------------------------------------------------------
const fontDir = path.join(www, 'fonts');
fs.mkdirSync(fontDir, { recursive: true });

const cssRes = await fetch(FONT_CSS, { headers: { 'User-Agent': UA } });
if (!cssRes.ok) fail('could not fetch the font stylesheet: ' + cssRes.status);
const css = await cssRes.text();

const faces = [...css.matchAll(/\/\* ([a-z-]+) \*\/\s*(@font-face \{[^}]*\})/g)]
  .filter((m) => m[1] === 'latin' || m[1] === 'latin-ext')
  .map((m) => m[2]);
if (faces.length === 0) fail('no latin font faces in the stylesheet');

const written = new Set();
const localFaces = [];
for (const face of faces) {
  const url = /url\((https:\/\/[^)]+\.woff2)\)/.exec(face);
  if (!url) fail('a font face has no woff2 url');
  const name = path.basename(url[1]);
  if (!written.has(name)) {
    const r = await fetch(url[1], { headers: { 'User-Agent': UA } });
    if (!r.ok) fail('could not fetch ' + url[1] + ': ' + r.status);
    fs.writeFileSync(path.join(fontDir, name), Buffer.from(await r.arrayBuffer()));
    written.add(name);
  }
  localFaces.push(face.replace(url[1], name));
}
fs.writeFileSync(path.join(fontDir, 'fonts.css'), localFaces.join('\n'));

// ---- everything else the page asks for -----------------------------------
const copies = [
  ['posters.js', 'posters.js'],
  ['manifest.webmanifest', 'manifest.webmanifest'],
  ['icons/favicon.png', 'icons/favicon.png'],
  ['icons/apple-touch-red.png', 'icons/apple-touch-red.png'],
];
for (const [from, to] of copies) {
  const s = path.join(repo, from);
  if (!fs.existsSync(s)) continue;
  fs.mkdirSync(path.dirname(path.join(www, to)), { recursive: true });
  fs.copyFileSync(s, path.join(www, to));
}

// ---- the phone glue ------------------------------------------------------
fs.copyFileSync(path.join(project, 'web', 'puzzle-native.js'), path.join(www, 'puzzle-native.js'));

const seedLine = /const SEED=`([^`]*)`;/.exec(html);
console.log('prepare-web: index.html ' + originalBytes + ' bytes -> www/index.html ' + Buffer.byteLength(html));
console.log('prepare-web: ' + written.size + ' font files, ' + localFaces.length + ' faces');
console.log('prepare-web: shows in the bundled seed: ' + (seedLine ? seedLine[1].split('\n').filter((l) => l.trim()).length : 0));
