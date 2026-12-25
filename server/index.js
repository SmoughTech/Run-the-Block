// Picks the game, then starts the server. Which map is loaded depends on it, so it has to be settled before anything else is read.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const data = process.env.DATA_DIR || fileURLToPath(new URL('../data', import.meta.url));
let mode = process.env.RTB_MODE; if (!mode) try { mode = JSON.parse(readFileSync(join(data, 'settings.json'), 'utf8')).mode; } catch { /* nothing chosen yet */ }
globalThis.RTB_MODE = mode || 'front'; // the game a new server starts with
await import('./main.js');
