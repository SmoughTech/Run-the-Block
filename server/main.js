import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { DT, VERSION } from '../shared/config.js';
import { MODE } from '../shared/mode.js';
import { Game } from './game.js';
import { Store } from './store.js';
import { attach } from './net.js';
import { Admin } from './admin.js';
import { spawn } from 'node:child_process';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = +(process.env.PORT || 8080), DATA = process.env.DATA_DIR || join(ROOT, 'data');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ogg': 'audio/ogg' };
// only these folders are ever served
const OPEN = [['/shared/', join(ROOT, 'shared')], ['/three/addons/', join(ROOT, 'node_modules/three/examples/jsm')], ['/three/', join(ROOT, 'node_modules/three/build')], ['/', join(ROOT, 'client')]];

const store = new Store(DATA), game = new Game(store); game.cars.stock(true);
// tick times over the last finished ten seconds, so any number of monitors can read them
const perf = { ticks: 0, sum: 0, max: 0, over: 0 }; let shown = { ...perf };
setInterval(() => { shown = { ...perf }; Object.assign(perf, { ticks: 0, sum: 0, max: 0, over: 0 }); }, 10000).unref();
const server = createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    if (url === '/health') { const p = { version: VERSION, mode: MODE, players: game.humans.size, people: game.actors.length, tickAvgMs: +(shown.sum / (shown.ticks || 1)).toFixed(2), tickMaxMs: +shown.max.toFixed(2), lateTicks: shown.over, sentBytes: net.stats.bytes }; res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }).end(JSON.stringify(p)); return; }
    const [pre, dir] = OPEN.find(([p]) => url.startsWith(p)), file = normalize(join(dir, url === '/' ? 'index.html' : url.slice(pre.length))); if (!file.startsWith(dir + sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(file); res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': pre.startsWith('/three') ? 'max-age=86400' : 'no-cache', 'x-content-type-options': 'nosniff' }).end(req.method === 'HEAD' ? undefined : body);
  } catch (e) { res.writeHead(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 400).end(); }
});
// Asked for from the dev tool. On the VPS systemd starts it again; anywhere else this process hands over to a new one and waits for it.
let over = false; const save = () => { store.touch(); store.flush(game); return !store.dirty; };
function restart() {
  if (!save()) return false; setTimeout(() => { save(); for (const ws of net.wss.clients) { ws.send(JSON.stringify({ t: 'no', why: 'The server is restarting. Join again in a few seconds.' })); ws.close(); } setTimeout(() => { if (process.env.INVOCATION_ID) process.exit(0); for (const ws of net.wss.clients) ws.terminate(); server.closeAllConnections(); over = true; clearInterval(saver); server.close(() => { spawn(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, ...(store.settings.mode ? { RTB_MODE: store.settings.mode } : null) } }).on('exit', (c) => process.exit(c ?? 1)); }); }, 400); }, 5000); return true;
}
const net = attach(server, game, store, new Admin(game, store, { restart, perf: () => ({ avg: +(shown.sum / (shown.ticks || 1)).toFixed(1), max: +shown.max.toFixed(1), late: shown.over }) }));
let next = performance.now();
function loop() {
  if (over) return; let n = 0; const now = performance.now(); if (now - next > 500) next = now; // after a stall, carry on rather than race to catch up
  while (now >= next && n++ < 4) { next += DT * 1000; if (!game.humans.size) continue; const t = performance.now(); try { game.step(); net.broadcast(); } catch (e) { console.error(e); } const d = performance.now() - t; perf.ticks++; perf.sum += d; perf.max = Math.max(perf.max, d); if (d > DT * 1000) perf.over++; }
  setTimeout(loop, Math.max(1, next - performance.now()));
}
const saver = setInterval(() => store.flush(game), 10000).unref();
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { if (over) return; /* the new one saves */ store.touch(); store.flush(game); process.exit(0); });
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Set PORT to another number.` : e.message); process.exit(1); });
server.listen(PORT, () => { console.log(`Run the Block is up.\n  You:          http://localhost:${PORT}`); for (const l of Object.values(networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal) console.log(`  Same network: http://${i.address}:${PORT}`); loop(); });
