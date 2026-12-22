// Craps: every bet the machine takes, when it can be made, and what each roll does to it. No dice and no players in here.
export const PTS = [4, 5, 6, 8, 9, 10], JACK_COST = 5, JACK_SEED = 5000, JACK_SHARE = { 4: 0.02, 5: 0.1, 6: 1 };
const TRUE = { 4: 2, 5: 1.5, 6: 1.2, 8: 1.2, 9: 1.5, 10: 2 }, PLACE = { 4: 9 / 5, 5: 7 / 5, 6: 7 / 6, 8: 7 / 6, 9: 7 / 5, 10: 9 / 5 };
export const REPEAT = { 2: [2, 40], 3: [3, 50], 4: [4, 65], 5: [5, 80], 6: [6, 90], 8: [6, 90], 9: [5, 80], 10: [4, 65], 11: [3, 50], 12: [2, 40] };
const FIRE = { 4: 24, 5: 249, 6: 999 }, DOUBLES = { 3: 4, 4: 8, 5: 15, 6: 100 };
// key: [name, what it pays, most you can have on it]
export const BETS = {
  pass: ['Pass line', '1 to 1', 1000], dpass: ["Don't pass", '1 to 1, 12 pushes', 1000], passo: ['Pass odds', 'True odds', 5000], dpasso: ["Don't pass odds", 'True odds', 6000], come: ['Come', '1 to 1', 1000], dcome: ["Don't come", '1 to 1, 12 pushes', 1000],
  field: ['Field', '1 to 1, 2 pays 2, 12 pays 3', 1000], big6: ['Big 6', '1 to 1', 1000], big8: ['Big 8', '1 to 1', 1000],
  any7: ['Any seven', '4 to 1', 200], anyc: ['Any craps', '7 to 1', 200], yo: ['Yo eleven', '15 to 1', 200], acedeuce: ['Ace deuce', '15 to 1', 200], aces: ['Aces', '30 to 1', 200], boxcars: ['Boxcars', '30 to 1', 200], ce: ['C & E', '3 or 7 to 1', 200], horn: ['Horn', '2, 3, 11, 12', 200], world: ['World', 'Horn, 7 pushes', 200],
  h4: ['Hard 4', '7 to 1', 200], h6: ['Hard 6', '9 to 1', 200], h8: ['Hard 8', '9 to 1', 200], h10: ['Hard 10', '7 to 1', 200],
  small: ['All small', '34 to 1', 25], tall: ['All tall', '34 to 1', 25], all: ["Make 'em all", '175 to 1', 25], fire: ['Fire bet', '4, 5 or 6 points: 24, 249, 999', 25], dd: ['Different doubles', '3 to 6 pairs: 4, 8, 15, 100', 25], jack: ['Jackpot', 'Six different points takes it', JACK_COST],
};
for (const n of PTS) { BETS['p' + n] = [`Place ${n}`, n === 4 || n === 10 ? '9 to 5' : n === 5 || n === 9 ? '7 to 5' : '7 to 6', 1000]; BETS['b' + n] = [`Buy ${n}`, 'True odds less 5%', 1000]; BETS['l' + n] = [`Lay ${n}`, 'Against, true odds less 5%', 2000]; BETS['c' + n] = [`Come ${n}`, '1 to 1', 0]; BETS['d' + n] = [`Don't come ${n}`, '1 to 1', 0]; BETS['co' + n] = [`Come ${n} odds`, 'True odds', 5000]; BETS['do' + n] = [`Don't come ${n} odds`, 'True odds', 6000]; }
for (const n in REPEAT) BETS['r' + n] = [`${n} rolled ${REPEAT[n][0]} times`, `${REPEAT[n][1]} to 1`, 25];
for (let a = 1; a < 7; a++) for (let b = a; b < 7; b++) BETS[`hop${a}${b}`] = [`Hop ${a}-${b}`, a === b ? '30 to 1' : '15 to 1', 200];
const ONE = { any7: 1, anyc: 1, yo: 1, acedeuce: 1, aces: 1, boxcars: 1, ce: 1, horn: 1, world: 1, field: 1 };
const HAND = new Set(['small', 'tall', 'all', 'dd', ...Object.keys(REPEAT).map((n) => 'r' + n)]);
export const newTable = () => ({ point: 0, seen: [], made: [], pairs: [], count: {}, rolls: 0, last: null, hist: [] });
const oddsMax = (n) => (n === 4 || n === 10 ? 3 : n === 5 || n === 9 ? 4 : 5);

// how much more could go on this bet right now, or why it cannot
export function room(T, B, k) {
  const D = Object.hasOwn(BETS, k) ? BETS[k] : null; if (!D || !D[2]) return 'That bet cannot be made directly'; const have = B[k] || 0; let max = D[2];
  if ((k === 'pass' || k === 'dpass') && T.point) return 'Line bets go on before the come-out roll'; if ((k === 'come' || k === 'dcome') && !T.point) return 'Come bets need a point first';
  if (k === 'passo') { if (!T.point || !B.pass) return 'Odds go behind a pass line bet once there is a point'; max = B.pass * oddsMax(T.point); } else if (k === 'dpasso') { if (!T.point || !B.dpass) return "Odds go behind a don't pass bet once there is a point"; max = B.dpass * 6; }
  else if (/^co\d/.test(k)) { const n = +k.slice(2); if (!B['c' + n]) return 'You have no come bet on that number'; max = B['c' + n] * oddsMax(n); } else if (/^do\d/.test(k)) { const n = +k.slice(2); if (!B['d' + n]) return "You have no don't come bet on that number"; max = B['d' + n] * 6; }
  else if (HAND.has(k) && T.rolls) return 'That one opens again after the next seven'; else if ((k === 'fire' || k === 'jack') && (T.point || T.made.length)) return 'That one opens again when the next shooter starts';
  return Math.max(0, max - have) || 'That is the most this bet takes';
}
// a bet that is in play for good until the dice settle it
export const stuck = (T, k) => (k === 'pass' && !!T.point) || /^c\d/.test(k) || (HAND.has(k) && !!T.rolls) || ((k === 'fire' || k === 'jack') && (!!T.point || !!T.made.length));
export const isOff = (T, k) => !T.point && /^(p\d|b\d|h\d|co\d)/.test(k); // place, buy, hardways and come odds rest on the come-out

function oneRoll(k, amt, a, b, s) { // everything that comes back, stake included
  const p = (o, share = 1) => amt * share * (o + 1);
  switch (k) {
    case 'field': return s === 2 ? p(2) : s === 12 ? p(3) : [3, 4, 9, 10, 11].includes(s) ? p(1) : 0; case 'any7': return s === 7 ? p(4) : 0; case 'anyc': return s < 4 || s === 12 ? p(7) : 0; case 'yo': return s === 11 ? p(15) : 0; case 'acedeuce': return s === 3 ? p(15) : 0; case 'aces': return s === 2 ? p(30) : 0; case 'boxcars': return s === 12 ? p(30) : 0;
    case 'ce': return s === 11 ? p(15, 0.5) : s < 4 || s === 12 ? p(7, 0.5) : 0; case 'horn': return s === 2 || s === 12 ? p(30, 0.25) : s === 3 || s === 11 ? p(15, 0.25) : 0; case 'world': return s === 2 || s === 12 ? p(30, 0.2) : s === 3 || s === 11 ? p(15, 0.2) : s === 7 ? p(4, 0.2) : 0;
  }
  return +k[3] === Math.min(a, b) && +k[4] === Math.max(a, b) ? p(a === b ? 30 : 15) : 0;
}
// Settle one player's bets against a roll. T is the table BEFORE the roll. Changes B; returns what to pay and what happened.
export function settle(T, B, a, b) {
  const s = a + b, P = T.point, out = { pay: 0, lost: 0, won: [], fell: [], jack: 0 }, next = {}, seen = new Set([...T.seen, s]), hard = a === b;
  const win = (k, ret, stay) => { ret = Math.floor(ret + 1e-6); out.pay += ret; out.won.push([k, stay ? ret : ret - B[k]]); if (stay) next[k] = B[k]; }, lose = (k) => { out.lost += B[k]; out.fell.push(k); }, keep = (k) => { next[k] = (next[k] || 0) + B[k]; }, push = (k) => { out.pay += B[k]; };
  const made = P && s === P ? [...new Set([...T.made, P])] : T.made, pairs = hard ? [...new Set([...T.pairs, a])] : T.pairs, sevenOut = !!P && s === 7;
  for (const k of Object.keys(B)) {
    const v = B[k], n = +k.replace(/^\D+/, '') || 0; if (!v) continue;
    if (ONE[k] || k.startsWith('hop')) { const r = oneRoll(k, v, a, b, s); r ? win(k, r) : lose(k); }
    else if (k === 'pass') { if (!P) s === 7 || s === 11 ? win(k, v * 2) : s < 4 || s === 12 ? lose(k) : keep(k); else s === P ? win(k, v * 2) : s === 7 ? lose(k) : keep(k); }
    else if (k === 'dpass') { if (!P) s < 4 ? win(k, v * 2) : s === 12 ? push(k) : s === 7 || s === 11 ? lose(k) : keep(k); else s === 7 ? win(k, v * 2) : s === P ? lose(k) : keep(k); }
    else if (k === 'passo') s === P ? win(k, v + v * TRUE[P]) : s === 7 ? lose(k) : keep(k);
    else if (k === 'dpasso') s === 7 ? win(k, v + v / TRUE[P]) : s === P ? lose(k) : keep(k);
    else if (k === 'come') s === 7 || s === 11 ? win(k, v * 2) : s < 4 || s === 12 ? lose(k) : (next['c' + s] = (next['c' + s] || 0) + v);
    else if (k === 'dcome') s < 4 ? win(k, v * 2) : s === 12 ? push(k) : s === 7 || s === 11 ? lose(k) : (next['d' + s] = (next['d' + s] || 0) + v);
    else if (/^co/.test(k)) s === n ? (P ? win(k, v + v * TRUE[n]) : push(k)) : s === 7 ? (P ? lose(k) : push(k)) : keep(k);
    else if (/^do/.test(k)) s === 7 ? win(k, v + v / TRUE[n]) : s === n ? lose(k) : keep(k);
    else if (/^c\d/.test(k)) s === n ? win(k, v * 2) : s === 7 ? lose(k) : keep(k);
    else if (/^d\d/.test(k)) s === 7 ? win(k, v * 2) : s === n ? lose(k) : keep(k);
    else if (isOff(T, k)) keep(k);
    else if (/^p\d/.test(k)) s === n ? win(k, v * PLACE[n], true) : s === 7 ? lose(k) : keep(k);
    else if (/^b\d/.test(k)) s === n ? win(k, v * TRUE[n] - v * 0.05, true) : s === 7 ? lose(k) : keep(k);
    else if (/^l\d/.test(k)) s === 7 ? win(k, v / TRUE[n] * 0.95, true) : s === n ? lose(k) : keep(k);
    else if (/^h\d/.test(k)) s === n ? (hard ? win(k, v * (n === 4 || n === 10 ? 7 : 9), true) : lose(k)) : s === 7 ? lose(k) : keep(k);
    else if (/^big/.test(k)) s === n ? win(k, v, true) : s === 7 ? lose(k) : keep(k);
    else if (/^r\d/.test(k)) s === 7 ? lose(k) : s === n && (T.count[n] || 0) + 1 >= REPEAT[n][0] ? win(k, v * (REPEAT[n][1] + 1)) : keep(k);
    else if (k === 'small' || k === 'tall' || k === 'all') { const need = k === 'small' ? [2, 3, 4, 5, 6] : k === 'tall' ? [8, 9, 10, 11, 12] : [2, 3, 4, 5, 6, 8, 9, 10, 11, 12]; s === 7 ? lose(k) : need.every((q) => seen.has(q)) ? win(k, v * (k === 'all' ? 176 : 35)) : keep(k); }
    else if (k === 'dd') { const c = pairs.length; c === 6 ? win(k, v * (DOUBLES[6] + 1)) : s !== 7 ? keep(k) : DOUBLES[c] ? win(k, v * (DOUBLES[c] + 1)) : lose(k); }
    else if (k === 'fire') { const c = made.length; c === 6 ? win(k, v * (FIRE[6] + 1)) : !sevenOut ? keep(k) : FIRE[c] ? win(k, v * (FIRE[c] + 1)) : lose(k); }
    else if (k === 'jack') { const c = made.length; if (c === 6 || (sevenOut && JACK_SHARE[c])) out.jack = JACK_SHARE[c]; else sevenOut ? lose(k) : keep(k); }
  }
  for (const k in B) delete B[k]; Object.assign(B, next); return out;
}
// move the table on, once everyone has been settled
export function advance(T, a, b) {
  const s = a + b, P = T.point; T.last = [a, b]; T.hist = [[a, b], ...T.hist].slice(0, 14); let said = '';
  if (s === 7) { T.seen = []; T.pairs = []; T.count = {}; T.rolls = 0; if (P) { T.point = 0; T.made = []; said = 'Seven out'; } else said = 'Seven, winner'; return said; }
  T.rolls++; if (!T.seen.includes(s)) T.seen.push(s); T.count[s] = (T.count[s] || 0) + 1; if (a === b && !T.pairs.includes(a)) T.pairs.push(a);
  if (P && s === P) { T.point = 0; if (!T.made.includes(P)) T.made.push(P); said = T.made.length === 6 ? 'Six different points' : 'Point made'; if (T.made.length === 6) T.made = []; } else if (!P && PTS.includes(s)) { T.point = s; said = `The point is ${s}`; } else said = s === 11 ? 'Yo eleven' : s < 4 || s === 12 ? `Craps ${s}` : `${s}${a === b ? ' the hard way' : ''}`;
  return said;
}
export const total = (B) => Object.values(B).reduce((x, v) => x + v, 0);
