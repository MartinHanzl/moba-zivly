// Herní kurzor a jeho uzamčení na celé obrazovce.
// Mimo celou obrazovku kreslí kurzor systém (CSS). Na celé obrazovce se myš uzamkne (Pointer Lock), kurzor kreslíme sami
// a události myši posíláme prvku pod ním, takže zbytek hry nepozná rozdíl.
const ARROW = 'M3 2 3 25 8.8 19.8 12.6 28.6 17 26.7 13.2 18.1 21 17.6Z', O = '#0b1512';
const arrow = (a, b) => `<path d="${ARROW}" fill="${a}" stroke="${O}" stroke-width="2.4" stroke-linejoin="round"/><path d="M5.2 6.6 5.2 20.4 9.3 16.8Z" fill="${b}"/>`;
const cross = (c, r) => ['#0b1512', c].map((s, i) => `<g fill="none" stroke="${s}" stroke-width="${i ? 2 : 5}" stroke-linecap="round"><circle cx="16" cy="16" r="${r}"/><path d="M16 2.5v6M16 23.5v6M2.5 16h6M23.5 16h6"/></g>`).join('') + `<circle cx="16" cy="16" r="2" fill="${c}" stroke="${O}"/>`;
const SHAPES = {
  arrow: [3, 2, arrow('#efe7d2', '#f0b445')],
  point: [3, 2, arrow('#f0b445', '#fff2c4')],
  atk: [2, 2, `<g fill="none" stroke="#fff" stroke-width="5.5" stroke-linejoin="round"><path d="M2 2 9.5 4 23 17.5 17.5 23 4 9.5Z"/><path d="M25.5 14 14 25.5 16.5 28 28 16.5Z"/><path d="M22.5 25.5 25.5 22.5 30 27 27 30Z"/></g><g stroke="${O}" stroke-width="2" stroke-linejoin="round"><path d="M2 2 9.5 4 23 17.5 17.5 23 4 9.5Z" fill="#ff5a48"/><path d="M25.5 14 14 25.5 16.5 28 28 16.5Z" fill="#f0b445"/><path d="M22.5 25.5 25.5 22.5 30 27 27 30Z" fill="#efe7d2"/></g><path d="M4.5 4.5 19.5 19.5" stroke="#ffd0c8" stroke-width="1.6"/>`],
  aim: [16, 16, cross('#fff2c4', 8)],
  amove: [16, 16, cross('#ff5a48', 8)],
};
const SIZE = { atk: 46 }, size = k => SIZE[k] || 32, hot = (k, i) => Math.round(SHAPES[k][i] * size(k) / 32); // meč je větší, ať ho v boji nepřehlédneš
const src = k => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size(k)}" height="${size(k)}" viewBox="0 0 32 32">${SHAPES[k][2]}</svg>`)}`;
const root = document.documentElement, URLS = {};
for (const k in SHAPES) { URLS[k] = src(k); root.style.setProperty(`--cur-${k}`, `url("${URLS[k]}") ${hot(k, 0)} ${hot(k, 1)}, ${k === 'point' ? 'pointer' : k === 'arrow' ? 'default' : 'crosshair'}`); }

let kind = 'arrow', shown = '', locked = false, fresh = false, confine = true, wanted = false, byUs = false, x = 0, y = 0, el, active = () => false, onLost = () => {}, over = null, tip = null, downAt = null, held = null;
const img = document.createElement('img'); img.id = 'cur'; img.alt = ''; img.hidden = true; img.draggable = false; document.body.append(img);
export const setCursor = k => { if (k === kind) return; kind = k; root.style.setProperty('--cur', `var(--cur-${k})`); if (locked) draw(); };
root.style.setProperty('--cur', 'var(--cur-arrow)');

function draw() { const k = over ? 'point' : kind; if (k !== shown) { shown = k; img.src = URLS[k]; img.style.width = img.style.height = size(k) + 'px'; } img.style.transform = `translate(${x - hot(k, 0)}px,${y - hot(k, 1)}px)`; }
const full = () => !!document.fullscreenElement || matchMedia('(display-mode: fullscreen)').matches || (innerWidth >= screen.width && innerHeight >= screen.height);
const want = () => confine && full() && active();
export const setConfine = v => { confine = v; };
function lock(again = true) {
  if (locked || !want() || !el.requestPointerLock) return;
  // těsně po Esc prohlížeč zámek na chvíli odmítá, proto jeden pozdější pokus; další přijde s kliknutím
  const no = () => { if (again) setTimeout(() => lock(false), 1500); }; try { el.requestPointerLock()?.catch?.(no); } catch { no(); }
}
// volá se každý snímek: zamyká a odemyká podle toho, jestli se hraje na celé obrazovce
export function tickCursor() { const w = want(); if (w === wanted) return; wanted = w; if (w) lock(); else if (locked) { byUs = true; document.exitPointerLock(); } }

function hover(t) {
  const b = t?.closest?.('button:not(:disabled),#mm') || null; if (b !== over) { over?.removeAttribute('data-hov'); over = b; b?.setAttribute('data-hov', ''); }
  const n = t?.closest?.('[data-tip]') || null; if (n !== tip) { tip?.dispatchEvent(new MouseEvent('mouseleave')); tip = n; n?.dispatchEvent(new MouseEvent('mouseenter')); }
}
// Firefox při zamčené myši vrací u každé události, i u té naší, souřadnice z okamžiku zamčení. Proto je přepisujeme.
const at = e => Object.defineProperties(e, { clientX: { value: x }, clientY: { value: y } });
// Druhé tlačítko stisknuté při drženém prvním hlásí prohlížeč jen jako pointermove, takže by se klik ztratil. Uděláme z něj stisk.
const BIT = [1, 4, 2];
function chord(e) {
  if (e.type !== 'pointermove' || !(e.button >= 0 && e.button < 3) || !active()) return; const X = locked ? x : e.clientX, Y = locked ? y : e.clientY; if ((held || document.elementFromPoint(X, Y)) !== el) return;
  el.dispatchEvent(Object.defineProperties(new PointerEvent(e.buttons & BIT[e.button] ? 'pointerdown' : 'pointerup', { bubbles: true, cancelable: true, view: window, clientX: X, clientY: Y, button: e.button, buttons: e.buttons, ctrlKey: e.ctrlKey, pointerId: e.pointerId, pointerType: 'mouse', isPrimary: true }), { clientX: { value: X }, clientY: { value: Y } }));
}
function relay(e) {
  if (!e.isTrusted) return; chord(e);
  if (!locked) { if (e.type === 'pointermove' || e.type === 'pointerdown') { x = e.clientX; y = e.clientY; } if (e.type === 'pointerdown') lock(false); return; }
  // Pohyb čteme jen z mousemove: Firefox při zamčené myši vrací ukazatel do středu okna a v pointermove je ten návrat vidět jako pohyb zpět.
  // pointerdown se nesmí rušit (preventDefault), jinak by prohlížeč při drženém tlačítku mousemove neposílal.
  e.stopImmediatePropagation(); const move = e.type === 'mousemove'; if (!move && !e.type.startsWith('pointer')) { e.preventDefault(); return; } if (e.type === 'pointermove') return;
  if (move) { if (fresh) { fresh = false; return; } // první pohyb po zamčení měří Firefox od středu okna, ne od kurzoru
     x = Math.max(0, Math.min(innerWidth - 1, x + e.movementX)); y = Math.max(0, Math.min(innerHeight - 1, y + e.movementY)); }
  const under = document.elementFromPoint(x, y) || el, t = held || under; hover(under); draw();
  const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: e.button, buttons: e.buttons, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, pointerId: e.pointerId ?? 1, pointerType: e.pointerType || 'mouse', isPrimary: true };
  if (e.type === 'pointerdown') { downAt = under; if (under.id === 'mm') held = under; } // tažení po minimapě pokračuje i mimo ni
  t.dispatchEvent(at(new PointerEvent(move ? 'pointermove' : e.type, o)));
  if (e.type === 'pointerup' || e.type === 'pointercancel') { const d = downAt; downAt = held = null; if (e.type === 'pointerup' && e.button === 0 && d) { const b = d.closest('button'); if (d === under || (b && b === under.closest('button'))) under.dispatchEvent(at(new MouseEvent('click', o))); } }
}
export function initCursor(o) {
  ({ el, active, onLost } = o);
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'mousemove', 'click', 'auxclick', 'dblclick', 'mouseleave', 'mouseenter']) addEventListener(t, relay, { capture: true });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === el; img.hidden = !locked; if (locked) { byUs = false; fresh = true; shown = ''; draw(); return; }
    hover(null); downAt = held = null; const mine = byUs; byUs = false;
    if (!mine) setTimeout(() => { if (!locked && want() && document.hasFocus()) onLost(); }, 150); // hráč zámek zrušil klávesou Esc
  });
  // ať Esc na celé obrazovce ruší kouzlo a otevírá menu (umí Chrome a Edge na https a localhostu, celou obrazovku pak ukončí podržení Esc)
  document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) navigator.keyboard?.lock?.(['Escape']).catch(() => {}); else navigator.keyboard?.unlock?.(); });
}
