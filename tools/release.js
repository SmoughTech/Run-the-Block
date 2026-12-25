// Packs the game for the launcher:  npm run release -- 0.3.0 [http://server-address]
// The address is remembered in release/settings.json, so give it only when it changes.
// Writes release/game-<version>.zip, release/latest.json and a copy of it named after the version, which the launcher
// asks for when GitHub's latest.json is behind the server. The release before stays, for the minute until the server updates.
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), at = (p) => join(ROOT, p), read = (p) => readFileSync(at(p), 'utf8'), pkg = JSON.parse(read('package.json'));
const version = process.argv[2] || pkg.version; if (!/^\d+\.\d+\.\d+$/.test(version)) { console.error('Give a version like 0.3.0'); process.exit(1); }
writeFileSync(at('package.json'), read('package.json').replace(/"version": "[^"]*"/, `"version": "${version}"`));
writeFileSync(at('shared/config.js'), read('shared/config.js').replace(/VERSION = '[^']*'/, `VERSION = '${version}'`));

// follow the imports from the page's script, so only the parts of three.js in use are shipped
const MAP = (p) => (p.startsWith('/three/addons/') ? 'node_modules/three/examples/jsm/' + p.slice(14) : p.startsWith('/three/') ? 'node_modules/three/build/' + p.slice(7) : p.startsWith('/shared/') ? p.slice(1) : 'client' + p);
const PACK = (p) => (p.startsWith('/three/') || p.startsWith('/shared/') ? p.slice(1) : 'client' + p), text = /\.(js|cjs|json|html|css|svg)$/;
const files = new Map(), add = (name, path) => files.set(name, text.test(name) ? Buffer.from(readFileSync(at(path), 'utf8').replace(/\r\n/g, '\n')) : readFileSync(at(path)));
const seen = new Set(), queue = ['/boot.js'];
while (queue.length) {
  const p = queue.pop(); if (seen.has(p)) continue; seen.add(p); add(PACK(p), MAP(p));
  for (const [, s] of files.get(PACK(p)).toString().matchAll(/\bimport\(\s*'(\.[^']+)'\s*\)/g)) queue.push(posix.join(posix.dirname(p), s)); // loaded only for the game being played
  for (const [, , s] of files.get(PACK(p)).toString().matchAll(/^\s*(import|export|\})[^'"\n;]*?(?:from\s*)?['"]([^'"\n]+)['"]\s*;/gm)) { if (s === 'three') queue.push('/three/three.module.js'); else if (s.startsWith('three/addons/')) queue.push('/' + s); else if (s.startsWith('.')) queue.push(posix.join(posix.dirname(p), s)); }
}
for (const f of readdirSync(at('client'), { withFileTypes: true })) if (f.isFile() && !f.name.endsWith('.js')) add('client/' + f.name, 'client/' + f.name);
for (const f of readdirSync(at('client/sounds'))) add('client/sounds/' + f, 'client/sounds/' + f);
for (const f of readdirSync(at('desktop'))) add('desktop/' + f, 'desktop/' + f);
add('three/LICENSE', 'node_modules/three/LICENSE');

const data = zip([...files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, d]) => ({ name, data: d }))), name = `game-${version}.zip`, S = JSON.parse(read('release/settings.json'));
if (process.argv[3]) { S.server = new URL(process.argv[3]).origin; writeFileSync(at('release/settings.json'), JSON.stringify(S, null, 2) + '\n'); }
const num = (v) => v.split('.').reduce((s, n) => s * 10000 + +n, 0), of = (f) => f.match(/^(?:game-)?(\d+\.\d+\.\d+)\.(?:zip|json)$/)?.[1], had = readdirSync(at('release')), before = had.map(of).filter((v) => v && num(v) < num(version)).sort((a, b) => num(b) - num(a))[0];
for (const f of had) if (of(f) && of(f) !== version && of(f) !== before) rmSync(at('release/' + f));
writeFileSync(at('release/' + name), data);
const info = JSON.stringify({ version, server: S.server, game: { url: S.files + name, sha256: createHash('sha256').update(data).digest('hex'), size: data.length }, runtime: S.runtime }, null, 2) + '\n'; for (const f of ['latest', version]) writeFileSync(at(`release/${f}.json`), info);
console.log(`Version ${version}: ${files.size} files, ${(data.length / 1024).toFixed(0)} KB. Server: ${S.server}`);
