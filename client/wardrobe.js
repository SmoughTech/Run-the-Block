// Who wears what. Everybody is put together from the pieces in people.bin; this file picks the pieces and the colours.
import { SKIN, HAIR } from '../shared/classes.js';
import { WAR } from '../shared/mode.js';
// what each unlock wears. g: the garment, hat and mask replace the player's own, add: what shows his job
export const FITS = {
  runner: { g: 'track', add: ['headband'] },
  scout: { g: 'hoodie', hat: 'hood', add: ['binos'] },
  ghost: { g: 'hoodie', top: 0x2e3036, pants: 0x282a30, hat: 'hood', mask: 'bandana', add: ['binos', 'gloves', 'knee', 'boots'] },
  bagman: { g: 'bomber', add: ['strap', 'gloves'] },
  courier: { g: 'suit', top: 0x34363e, pants: 0x2a2c33, hat: 'fedora', add: ['strap', 'gloves', 'boots'] },
  medic: { g: 'tee', add: ['cross', 'satchel'] },
  doctor: { g: 'suit', top: 0xd2cfc6, add: ['coat', 'band', 'steth', 'backcross', 'boots'] },
  surgeon: { g: 'tee', top: 0x3f8f8a, pants: 0x34756f, hat: 'scrub', add: ['cross', 'smask', 'gloves'] },
  combat: { g: 'shirt', add: ['vest', 'cross', 'satchel', 'knee', 'holster', 'gloves', 'boots'] },
  guardian: { g: 'hoodie', hat: 'helmet', add: ['vest', 'cross', 'spads', 'satchel', 'knee', 'gloves', 'boots'] },
  driver: { g: 'jacket', top: 0x6b4426, add: ['gloves', 'boots'] },
  wheelman: { g: 'track', add: ['gloves', 'shades'] },
  getaway: { g: 'suit', top: 0x32353d, pants: 0x2a2c33, add: ['gloves', 'shades', 'boots'] },
  warrior: { g: 'jacket', top: 0x36363c, add: ['spads', 'knee', 'gloves', 'boots'] },
  jugger: { g: 'jacket', top: 0x3a3d42, pants: 0x2f3237, hat: 'helmet', mask: 'bandana', add: ['vest', 'spads', 'knee', 'holster', 'gloves', 'boots'] },
  chemist: { g: 'tee', add: ['apron', 'gloves', 'glasses'] },
  cook: { g: 'tee', add: ['apron', 'gloves', 'respirator'] },
  mastermind: { g: 'parka', top: 0xc2a634, pants: 0xb09530, hat: 'hood', add: ['respirator', 'gloves', 'boots'] },
  bomber: { g: 'bomber', add: ['sticks', 'gloves', 'boots'] },
  demo: { g: 'parka', top: 0x59603f, pants: 0x3c4030, hat: 'helmet', add: ['vest', 'spads', 'knee', 'sticks', 'gloves', 'boots'] },
  enforcer: { g: 'tee', add: ['gloves', 'knee', 'boots'] },
  fighter: { g: 'track', top: 0x2c2e34, add: ['gloves', 'headband'] },
  master: { g: 'track', top: 0x1f2024, pants: 0x1f2024, add: ['headband', 'gloves', 'knee'] },
  heavy: { g: 'jacket', add: ['vest', 'gloves', 'boots'] },
  bulldozer: { g: 'parka', hat: 'helmet', add: ['vest', 'spads', 'knee', 'gloves', 'boots'] },
  marksman: { g: 'hoodie', hat: 'cap', add: ['holster', 'binos'] },
  sharp: { g: 'jacket', hat: 'beanie', add: ['shades', 'gloves', 'holster'] },
  sniper: { g: 'parka', top: 0x4c5238, pants: 0x3c4030, hat: 'hood', mask: 'bandana', add: ['gloves', 'knee', 'boots'] },
  gunner: { g: 'bomber', add: ['holster', 'gloves', 'boots'] },
  onearmy: { g: 'shirt', add: ['vest', 'holster', 'gloves', 'boots', 'shades', 'knee', 'headband'] },
  thief: { g: 'hoodie', hat: 'beanie', add: ['gloves'] },
  carthief: { g: 'bomber', hat: 'cap', add: ['gloves', 'strap'] },
  boost: { g: 'suit', top: 0x26282d, pants: 0x222429, add: ['gloves', 'shades', 'boots'] },
  burglar: { g: 'hoodie', top: 0x2e3036, hat: 'beanie', mask: 'bandana', add: ['gloves', 'boots'] },
  phantom: { g: 'track', top: 0x1c1d21, pants: 0x1c1d21, hat: 'hood', mask: 'bandana', add: ['gloves', 'knee', 'boots'] },
  boss: { g: 'bomber', add: ['shades'] },
  captain: { g: 'jacket', add: ['vest', 'holster', 'gloves'] },
  warlord: { g: 'parka', top: 0x4a1f1c, add: ['vest', 'holster', 'gloves', 'boots'] },
  tycoon: { g: 'suit', add: ['shades'] },
  kingpin: { g: 'suit', top: 0xd2cfc6, pants: 0xc4c1b8, hat: 'fedora', add: ['shades', 'gloves'] },
};
export const JACKETS = ['hoodie', 'bomber', 'track', 'tee', 'parka', 'jacket', 'shirt'], HATS = ['', 'cap', 'beanie', 'scarf', 'hood'], CUTS = ['short', 'long', 'swept', '', 'curls', ''], BEARDS = ['', 'full', '', 'goatee', 'tache'];
const TRIM = { A: 0xc7321f, B: 0x2fae5e, P: 0x4d8dff }, PATCH = [0, 0x9a6a3c, 0xb9bcc2, 0xd9b04a, 0x7fd0e8, 0xf4f0ff], FAT = ['hoodie', 'bomber', 'parka', 'jacket', 'suit'];
const dim = (c, k) => (((c >> 16) * k) << 16) | ((((c >> 8) & 255) * k) << 8) | ((c & 255) * k);
const dice = (n) => { let a = (n * 2654435761) >>> 0; return (L) => { a = Math.imul(a ^ (a >>> 15), 2246822519) >>> 0; a = (a ^ (a >>> 13)) >>> 0; return L[a % L.length]; }; };
export const fat = (g) => FAT.includes(g);
// d: { f: side, s: seed, h: hangs round a gang's base }, K: a player's { o: outfit, l: looks, w: winner's tier, m: won the last war }
export function wearing(f, v, h = 0, K = null, u = '') { // u: a uniform that goes over whatever else he would wear: e an EMT, g a prison guard, j an inmate
  const R = dice(v * 97 + 'ABPC'.indexOf(h || f) * 1013 + (h ? 7 : 0) + 11); let face = v % 6, skin = R(SKIN), hair = R(HAIR), cut = R([0, 0, 2, 3, 4, 5, 1, 0]), beard = R([0, 1, 2, 3, 4, 2, 0]), hat = '', mask = '', g, top, pants, shoe, add = [], trim = TRIM[h || f];
  if (K) {
    const [sk, hr, ct, bd, ht, jk, sh, wr, fc] = K.l, U = FITS[K.o] || {}; face = fc; skin = SKIN[sk]; hair = HAIR[hr]; cut = ct; beard = bd; add = [...(U.add || [])]; hat = U.hat || HATS[ht]; mask = U.mask || ['', 'bandana', ''][wr]; if (wr === 2 && !add.includes('shades') && !add.includes('glasses')) add.push('glasses');
    if (f === 'P') { g = 'shirt'; top = 0x2c4684; pants = 0x1a2238; if (U.top && K.o !== 'driver') { g = U.g; top = U.top; pants = U.pants || pants; } else { add = add.filter((x) => x !== 'headband'); add.push('uniform', 'boots'); if (!add.includes('vest') && !add.includes('apron')) add.push('vest'); hat = U.hat && U.hat !== 'hood' ? U.hat : ht ? 'peaked' : ''; } }
    else { g = U.g || JACKETS[jk]; top = U.top || [trim, dim(trim, 0.66), dim(trim, 0.4), 0x303239][sh]; pants = U.pants || 0x2a2d36; }
    if (add.includes('smask') || add.includes('respirator')) mask = ''; if (!add.includes('cross') && !add.includes('band')) add.push('band'); if (K.w && !add.includes('cross') && !add.includes('backcross')) add.push('patch'); if (K.m) add.push('gold'); shoe = 0x24262b;
  } else if (f === 'P') { g = 'shirt'; top = 0x2c4684; pants = 0x1a2238; hat = R(['peaked', 'peaked', 'helmet', '']); add = ['uniform', 'vest', 'holster', 'boots', ...(hat === 'helmet' ? ['knee', 'gloves'] : [])]; if (beard === 1) beard = 2; }
  else if (h || f !== 'C') { // the gangs: their colour somewhere on everybody
    g = R(f === 'A' || h === 'A' ? ['hoodie', 'bomber', 'tee', 'hoodie', 'jacket', 'shirt'] : ['track', 'parka', 'track', 'tee', 'hoodie', 'jacket']); top = R([trim, dim(trim, 0.8), dim(trim, 0.6), h ? 0xb9b4a6 : dim(trim, 0.45)]); pants = R([0x22242a, 0x2b3550, 0x3a332c, 0x3b4152]); shoe = R([0xc9c5bc, dim(trim, 0.8), 0x1d1e22]);
    hat = R((h || f) === 'A' ? ['scarf', 'cap', 'hood', '', ''] : ['beanie', 'cap', '', 'beanie', '']); if (!h) mask = R(['', '', 'bandana']); if (hat === 'hood' && g !== 'hoodie' && g !== 'parka') hat = 'cap'; if (R([0, 0, 1])) add.push('shades');
  } else { g = R(['suit', 'coat', 'jacket', 'tee', 'shirt', 'hoodie', 'bomber', 'parka']); top = R([0xb9a98a, 0x6d7f99, 0x8c5a4a, 0x4f6b5c, 0xa7a3b8, 0x4a4e58, 0xa89a4a]); trim = dim(top, 0.62); pants = R([0x3c4658, 0x5a5044, 0x2c2e35, 0x6d6a66]); shoe = R([0x3a2d23, 0xc9c5bc, 0x1d1e22]); hat = R(['', '', '', 'cap', 'beanie']); if (R([0, 0, 0, 1])) add.push('glasses'); if (g === 'coat') { g = 'suit'; add.push('coat'); } }
  if (u === 'e') { g = 'shirt'; top = 0xc4d82e; pants = 0x1a2238; hat = ''; mask = ''; add = ['boots', 'cross', 'steth', 'gloves']; shoe = 0x24262b; }
  else if (u === 'g') { g = 'shirt'; top = 0xb09a6c; pants = 0x39452f; hat = 'peaked'; mask = ''; add = ['uniform', 'boots', 'holster']; shoe = 0x24262b; }
  else if (u === 'j') { g = 'tee'; top = 0xe2681c; pants = 0xd9611a; hat = ''; mask = ''; add = []; shoe = 0xc9c5bc; }
  if (WAR) { // two armies: field grey with a red armband, and olive over khaki. Only what shows his job is his own
    const job = add.filter((x) => ['cross', 'satchel', 'glasses', 'binos', 'gloves'].includes(x)), A = f === 'A'; hat = mask = ''; if (cut === 1 || cut === 4) cut = 0; trim = A ? 0xb01e1e : 0xd8cfae; g = A ? 'jacket' : 'shirt'; top = A ? R([0x6b7571, 0x666f6c, 0x717a75]) : R([0x74703f, 0x6d6b3c, 0x7a7444]); pants = A ? 0x505753 : R([0x95855a, 0x8c7d54]); shoe = A ? 0x1b1c1e : 0xa8713f;
    add = ['boots', 'holster', ...job]; if (K && K.w) add.push('patch');
  }
  // ---- colours turned into pieces: the head's own first, then the body's
  const has = (x) => add.includes(x), H = ['head'], B = ['hands', has('boots') ? 'boots' : 'kicks', g === 'suit' ? 'slacks' : 'jeans', g], v_ = has('vest') ? 'v' + g : g;
  if (!hat || hat === 'headband') { if (CUTS[cut]) H.push(CUTS[cut]); } else H.push(hat); if (has('headband') && !hat) H.push('headband');
  if (mask) H.push(mask); else if (BEARDS[beard] && !has('smask') && !has('respirator')) H.push(BEARDS[beard]); for (const x of ['smask', 'respirator', 'shades', 'glasses']) if (has(x)) H.push(x);
  if (g === 'tee') B.push('arms'); if (g === 'shirt') B.push('belt'); if (g === 'track') B.push('trackstripe'); if ((g === 'hoodie' || g === 'parka') && hat !== 'hood') B.push(g + '_down'); if (has('coat')) B.push('coat');
  if (has('vest')) { B.push(fat(g) ? 'vestfat' : 'vest'); if (!has('sticks')) B.push(fat(g) ? 'pouchesfat' : 'pouches'); } if (has('uniform')) B.push('chevron', ...(has('cross') ? [] : [has('vest') ? 'badgev' : 'badge'])); if (has('cross')) B.push('xband@' + g, 'xfront@' + v_, 'xback@' + v_); if (has('backcross')) B.push('xback@' + v_); if (has('band')) B.push('band@' + g);
  for (const x of ['strap', 'binos', 'sticks', 'steth', 'apron', 'patch']) if (has(x)) B.push(`${x}@${v_}`); if (has('spads')) B.push('spads@' + g); for (const x of ['knee', 'holster', 'satchel']) if (has(x)) B.push(x); if (has('gold')) B.push('gold@' + g, 'goldleg');
  return { collar: WAR && [0.028, 0.029, 0.032], helm: WAR && (f === 'A' ? [0.06, 0.07, 0.066] : [0.085, 0.095, 0.03]), face, head: H, body: B, skin, hair, top, pants, trim, shoe: shoe ?? 0x24262b, mark: K ? PATCH[K.w] || 0 : 0, gloves: has('gloves') || (f === 'P' && !K), bald: cut === 5, buzz: cut === 3 || (!!hat && cut !== 5), stubble: beard === 2, vested: has('vest'), fat: fat(g), tag: f === 'P' && !u && !has('patch') && !has('cross') && !has('backcross'), longHat: hat && hat !== 'hood' && hat !== 'helmet' && cut === 1 };
}
