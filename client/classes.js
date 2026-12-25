// The class screen: every class and its level, the ladder of the one you are looking at, and everything else that unlocks.
import { WAR } from '../shared/mode.js';
import { esc } from './hud.js';
import { WEAPONS } from '../shared/config.js';
import { ITEMS, LABS } from '../shared/items.js';
import { MOVES, howTo } from '../shared/fight.js';
import { CLASSES, PERKS, PATHS, LEVELS, SPLIT, NODE, NODES, classOf, linesAt, outfitOf, cxFor, fitName, levelOf } from '../shared/classes.js';
let view = 'classes', sel = null; const kid = (id) => NODES.find((n) => n.need === id).id, meter = (k) => `<div class="meter"><i style="width:${Math.round(k * 100)}%"></i></div>`;
export const chosen = (P) => (sel ||= P?.o || 'runner'), lookAt = (P) => { const c = chosen(P), q = classOf(P, c); return outfitOf(c, q.l, q.p); };
// what a click asks for: a message for the server, or null
export function click(b, P) {
  if (b.dataset.v) { view = b.dataset.v; return null; } if (b.dataset.c) { sel = b.dataset.c; return null; }
  if (b.dataset.wear !== undefined) return { t: 'wr', i: b.dataset.wear }; if (b.dataset.path) return { t: 'cp', i: chosen(P), p: +b.dataset.path }; return null;
}
const share = (q) => (q.l >= LEVELS ? 1 : (q.x - cxFor(q.l)) / (cxFor(q.l + 1) - cxFor(q.l)));
export function html(P, fac, inCity) {
  const nm = (id) => esc(fitName(id, fac)), tab = (v, t) => `<button data-v="${v}" aria-pressed="${view === v}">${t}</button>`, head = `<div class="cvs">${tab('classes', 'Classes')}${tab('gear', 'Guns and items')}${WAR ? '' : tab('fight', 'Fighting')}</div>`;
  if (view === 'gear') return head + gear(P); if (view === 'fight') return head + moves(P);
  const c = chosen(P), q = classOf(P, c), on = P.o === c, fit = outfitOf(c, q.l, q.p);
  const list = CLASSES.map((k) => { const o = classOf(P, k); return `<button data-c="${k}" aria-pressed="${k === c}" class="${P.o === k ? 'on' : ''}"><b>${nm(outfitOf(k, o.l, o.p))}</b><span>${o.l}</span>${meter(share(o))}</button>`; }).join('');
  const rung = (l) => { const got = q.l >= l, L = l === SPLIT || l === 15 || l === LEVELS; let t;
    if (!L) t = linesAt(c, l, q.p).map((x) => esc(x.about)).join('. ');
    else { const both = PERKS[c].both?.[l]; t = (both ? `<p>${esc(both.about)}</p>` : '') + `<div class="ways">${[0, 1].map((i) => { const id = l === LEVELS ? kid(PATHS[c][i]) : PATHS[c][i], x = PERKS[c].paths[i][l]; return `<div class="${q.p === i ? 'mine' : q.p >= 0 ? 'other' : ''}">${l !== 15 ? `<b>${nm(id)}</b>` : ''}${esc(x.about)}</div>`; }).join('')}</div>`; }
    return `<li class="${got ? 'got' : ''}${l === q.l + 1 ? ' next' : ''}${L || l === 5 ? ' big' : ''}"><i>${l}</i><div>${t}</div></li>`; };
  const pick = q.l >= SPLIT ? `<div class="pick"><h3>${q.p < 0 ? 'Choose your path' : 'Your path'}</h3><div>${[0, 1].map((i) => `<button data-path="${i}" aria-pressed="${q.p === i}"><b>${nm(PATHS[c][i])}</b><span>${esc(PERKS[c].paths[i][SPLIT].about)}</span></button>`).join('')}</div>${q.p < 0 ? '' : '<p class="hint">You can switch paths whenever you like.</p>'}</div>` : '';
  return `${head}<div class="cls"><nav>${list}<button data-wear="" class="plain" ${P.o ? '' : 'disabled'}>${P.o ? 'Wear ' + nm('').toLowerCase() : 'You wear ' + nm('').toLowerCase()}</button></nav><div class="one"><header><div><h2>${nm(fit)}</h2><p>${esc(PERKS[c].earn)}. That earns double here.</p></div><button data-wear="${c}" ${on ? 'disabled' : ''}>${on ? 'Wearing' : 'Wear this'}</button></header>
    <div class="lv"><b>Level ${q.l}</b><span>${q.l >= LEVELS ? 'As far as it goes' : `${q.x - cxFor(q.l)} of ${cxFor(q.l + 1) - cxFor(q.l)} XP to level ${q.l + 1}`}</span></div>${meter(share(q))}${inCity && !on ? `<p class="hint">You change clothes when you are next at your ${WAR ? 'headquarters' : 'base'}.</p>` : ''}${pick}<ol>${Array.from({ length: LEVELS }, (_, i) => rung(LEVELS - i)).join('')}</ol></div></div>`;
}
function gear(P) {
  const L = levelOf(P.xp), row = (n, l, a) => [l, `<li class="${L >= l ? 'got' : ''}"><i>${l}</i><div><b>${esc(n)}</b> ${esc(a || '')}</div></li>`], S = (t, R) => `<div><h3>${t}</h3><ol class="tight">${R.sort((a, b) => a[0] - b[0]).map((r) => r[1]).join('')}</ol></div>`, I = Object.values(ITEMS);
  return `<p class="hint">These open with your ${WAR ? 'rank' : 'overall level'}, which is ${L}. The class you wear makes no difference to them.</p><div class="gear">${S('Weapons', Object.values(WEAPONS).filter((w) => !w.no).map((w) => row(w.name, w.lvl || 1, w.about)))}${S('Items', I.filter((x) => x.price && x.group !== 'Ammo').map((x) => row(x.name, x.lvl || 1, x.about)))}${WAR ? '' : S('Facilities', Object.values(LABS).map((x) => row(x.name, x.lvl, x.about)))}</div>`;
}
function moves(P) {
  const L = levelOf(P.xp); return `<p class="hint">Moves are taught at a dojo and are yours for good.</p><div class="gear"><div><ol class="tight">${Object.entries(MOVES).map(([k, M]) => { const got = !M.price || (P.mv || []).includes(k); return `<li class="${got ? 'got' : ''}"><i>${M.lvl}</i><div><b>${esc(M.name)}</b> ${M.grab || k === 'sweep' || k === 'flying' ? '' : esc(howTo(k)) + '. '}${esc(M.about)}<em>${got ? 'You know it' : L < M.lvl ? `Level ${M.lvl}` : `$${M.price} at a dojo`}</em></div></li>`; }).join('')}</ol></div></div>`;
}
export { NODE };
