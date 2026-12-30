// Ranks and the state of the war, kept in two small files. A player is known
// by a random key their browser holds; only its hash is stored.
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { WAR, SANDBOX, BLADE } from '../shared/mode.js';
const WARFILE = BLADE ? 'war-blade.json' : SANDBOX ? 'war-lab.json' : WAR ? 'war-front.json' : 'war.json', PEOPLE = BLADE ? 'profiles-blade.json' : SANDBOX ? 'profiles-lab.json' : WAR ? 'profiles-front.json' : 'profiles.json'; // each game keeps its own war
export class Store {
  constructor(dir) { this.dir = dir; mkdirSync(dir, { recursive: true }); this.profiles = this.read(PEOPLE) || {}; this.war = this.read(WARFILE); this.settings = this.read('settings.json') || {}; this.dirty = false; }
  read(f) { try { return JSON.parse(readFileSync(join(this.dir, f), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.warn(`Could not read ${f}: ${e.message}`); return null; } }
  write(f, v) { const p = join(this.dir, f); writeFileSync(p + '.tmp', JSON.stringify(v)); renameSync(p + '.tmp', p); }
  profile(token) { const k = createHash('sha256').update(token).digest('hex').slice(0, 32); const p = Object.hasOwn(this.profiles, k) ? this.profiles[k] : (this.profiles[k] = { xp: 0, seed: (Math.random() * 1e6) | 0 }); p.seen = Date.now(); return { key: k, profile: p }; }
  backup() { const f = `profiles-before-wipe-${new Date().toISOString().replace(/[:.]/g, '-')}.json`; this.write(f, this.profiles); return f; }
  touch() { this.dirty = true; }
  flush(game) { if (!this.dirty) return; this.dirty = false; try { const w = game.save(); /* first: it writes down what everybody is carrying */ this.write(PEOPLE, this.profiles); this.write(WARFILE, w); } catch (e) { this.dirty = true; console.error('Could not save:', e.message); } }
}
