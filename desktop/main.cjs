// The game's own window. The launcher starts it with --server=<address>.
// The game files are on the player's disk; only the live connection goes to the server.
const { app, BrowserWindow, protocol, shell } = require('electron');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const ROOT = path.join(__dirname, '..'), arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const SERVER = arg('server') || 'http://localhost:8080', DATA = arg('data');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.ogg': 'audio/ogg', '.svg': 'image/svg+xml' };
app.setName('Run the Block'); app.setAppUserModelId('RunTheBlock.Game'); if (DATA) app.setPath('userData', path.resolve(DATA));
app.commandLine.appendSwitch('force_high_performance_gpu');
protocol.registerSchemesAsPrivileged([{ scheme: 'rtb', privileges: { standard: true, supportFetchAPI: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

let win;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  const open = ['client', 'shared', 'three'].map((d) => path.join(ROOT, d) + path.sep);
  protocol.handle('rtb', async (req) => {
    const u = decodeURIComponent(new URL(req.url).pathname), p = u === '/' ? '/index.html' : u, f = path.normalize(path.join(ROOT, /^\/(shared|three)\//.test(p) ? p : '/client' + p));
    if (!open.some((d) => f.startsWith(d))) return new Response('', { status: 403 });
    try { return new Response(await readFile(f), { headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' } }); } catch { return new Response('', { status: 404 }); }
  });
  win = new BrowserWindow({ width: 1440, height: 860, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#0b0e15', title: 'Turf Wars', icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), additionalArguments: [`--rtb-server=${SERVER}`], contextIsolation: true, nodeIntegration: false, sandbox: true, autoplayPolicy: 'no-user-gesture-required' } });
  win.removeMenu(); win.once('ready-to-show', () => { win.maximize(); win.show(); });
  const wc = win.webContents; wc.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (url !== 'rtb://game/') e.preventDefault(); }); /* the game may load itself again, and nothing else */ wc.session.setPermissionRequestHandler((_, what, done) => done(what === 'pointerLock' || what === 'fullscreen'));
  wc.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && (k.key === 'F11' || (k.key === 'Enter' && k.alt))) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } else if (k.type === 'keyDown' && !k.isAutoRepeat && /^[bimBIM`~]$/.test(k.key)) wc.executeJavaScript('window.rtb?.grab?.()', true).catch(() => {}); /* counts as the player asking, so that closing a menu from the keyboard gives the mouse back */ else if (k.type === 'keyUp' && k.key === 'Escape') wc.executeJavaScript('window.rtb?.grab?.(60)', true).catch(() => {}); /* only once Esc is up: letting go of it frees the mouse again */ });
  win.loadURL('rtb://game/');
});
app.on('window-all-closed', () => app.quit());
