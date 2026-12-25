// Which game is on? The map is built while the code loads, so the server is asked first.
const at = new URL(window.rtbDesktop?.server || location.href).origin, was = localStorage.getItem('rtb.mode');
try { globalThis.RTB_MODE = (await (await fetch(at + '/health', { signal: AbortSignal.timeout(4000), cache: 'no-store' })).json()).mode; } catch { globalThis.RTB_MODE = was; }
globalThis.RTB_MODE ||= 'front'; localStorage.setItem('rtb.mode', globalThis.RTB_MODE); document.documentElement.dataset.mode = globalThis.RTB_MODE;
await import('./main.js');
