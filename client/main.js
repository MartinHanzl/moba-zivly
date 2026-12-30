import '@fontsource/grenze-gotisch/latin-600.css'; import '@fontsource/grenze-gotisch/latin-ext-600.css';
import '@fontsource/alegreya-sans/latin-500.css'; import '@fontsource/alegreya-sans/latin-ext-500.css'; import '@fontsource/alegreya-sans/latin-700.css'; import '@fontsource/alegreya-sans/latin-ext-700.css'; import '@fontsource/alegreya-sans/latin-800.css'; import '@fontsource/alegreya-sans/latin-ext-800.css';
import './style.css';
import * as T from 'three';
import * as M from '../shared/map.js';
import { HEROES, HERO_IDS, reachName, ELEMENTS, TEAMS, KEYS, RANKS, XP, MAX_LEVEL, isNight, nightAt, canRank, MODES, COMBOS, MONSTERS, EVENTS, PERKS, TITLES } from '../shared/data.js';
import { renderer, scene, camera, cam, aim, resize, toGround, toScreen, placeStructs, structs, minimapSrc, time, build, render, groundY, adapt, setQuality, setNight, gfx, setVision, setFlood } from './world.js';
import { loadAll, onProgress, A as AS } from './assets.js';
import * as FX from './fx.js'; import { play, unlock, setVol, vol } from './audio.js';
import { heroModel, creepModel, setTime } from './models.js'; import { ICON, UI } from './icons.js'; import { bossModel } from './monsters.js'; import { LINES } from './lines.js'; import { initCursor, setCursor, tickCursor, setConfine } from './cursor.js';

const $ = (s, r = document) => r.querySelector(s), ui = $('#ui'), hud = $('#hud');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const APP = new URLSearchParams(location.search).has('app');
const token = (() => { const mk = () => crypto.getRandomValues(new Uint32Array(4)).join('-'); try { const s = APP ? localStorage : sessionStorage; let t = s.getItem('z-token'); if (!t) s.setItem('z-token', t = mk()); return t; } catch { return mk(); } })();
let name = store.get('z-name', ''), ws, pid, addrs = [], rooms = [], room = null, G = null, server = location.host, focusHero = null, chatLog = [], ended = null, retry = 0;
setVol(+store.get('z-vol', 0.5)); cam.power = +store.get('z-shake', 1); FX.setCalm(store.get('z-calm', '0') === '1'); setConfine(store.get('z-confine', '1') === '1');
document.body.prepend(renderer.domElement); $('#gl').remove(); renderer.domElement.id = 'gl';

const LOADER = document.createElement('div'); LOADER.className = 'loader'; LOADER.innerHTML = '<h1>Živly</h1><p>Načítám krajinu a postavy</p><div><i></i></div>'; document.body.append(LOADER);
gfx.q = store.get('z-gfx', 'auto'); FX.setDetail(gfx.q === 'low'); onProgress(p => { $('i', LOADER).style.width = `${p * 100}%`; });
try { await loadAll([...HERO_IDS.map(h => 'h_' + h), 'c_guard', 'c_mage', 's_tower0', 's_tower1', 's_core0', 's_core1']); } catch (e) { $('p', LOADER).textContent = 'Něco se nepodařilo načíst. Zkontroluj spojení a obnov stránku.'; throw e; }
build(); setNight(0); const mm = minimapSrc(); FX.flash(64, 64, 1, '#000', 0.2, 0); // shader efektů se přeloží už v menu
let toastT; const toast = s => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800); };
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };

// ───────── portréty z herních modelů
const POR = {};
{ // fotky přímo z herních postav
  const N = 320, s = new T.Scene(), c = new T.PerspectiveCamera(22, 1, 0.1, 50), k = document.createElement('canvas'); k.width = k.height = N; const x = k.getContext('2d'); s.environment = AS.sky; s.environmentIntensity = 0.75; const l = new T.DirectionalLight('#ffe2b8', 3.6), l2 = new T.DirectionalLight('#8fb6ff', 1.6); l.position.set(-3, 4, 5); l2.position.set(4, 3, -4); s.add(l, l2); renderer.setPixelRatio(1); renderer.setSize(N, N);
  const F = { krakonos: [2.75, 1.75], hejkal: [2.95, 2.3], ohnivec: [2.75, 2.1], mlok: [2.5, 1.9], permonik: [1.8, 1.6], rarach: [2.42, 1.6], vodnik: [2.5, 1.6], svetlonos: [2.5, 1.6] };
  for (const id of HERO_IDS) { const h = HEROES[id], o = heroModel(id, h.color), [y, w] = F[id] || [2.34, 1.5]; for (let i = 0; i < 12; i++) o.update(0.1, { t: 1, walk: 0, mv: 0, swing: 0, cast: 0, stun: 0, dead: 0 }); o.g.rotation.y = -0.38; s.add(o.g); s.background = new T.Color(h.color).multiplyScalar(0.09); c.position.set(0, y + 0.12, 5.6); c.fov = w * 10.4; c.updateProjectionMatrix(); c.lookAt(0, y - 0.12, 0); renderer.render(s, c); x.drawImage(renderer.domElement, 0, 0, N, N); const g = x.createRadialGradient(N / 2, N * 0.42, N * 0.25, N / 2, N / 2, N * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(6,12,10,.75)'); x.fillStyle = g; x.fillRect(0, 0, N, N); POR[id] = k.toDataURL('image/jpeg', 0.9); s.remove(o.g); o.dispose(); }
}

// ───────── spojení
function connect(addr) {
  server = addr; const sec = /^(https|wss):/.test(addr) || (location.protocol === 'https:' && addr === location.host), h = addr.replace(/^\w+:\/\//, '').replace(/\/.*$/, '');
  if (ws) { ws.onclose = null; ws.close(); } let ok = false, s; try { s = ws = new WebSocket(`${sec ? 'wss' : 'ws'}://${h}`); } catch { toast('Tahle adresa není platná. Zkus třeba 192.168.0.12:7777.'); return back(); }
  const to = setTimeout(() => { if (!ok) s.close(); }, 6000);
  s.onopen = () => { ok = true; retry = 0; send({ t: 'hello', token, name: name || 'Hráč' }); };
  s.onmessage = e => { const m = JSON.parse(e.data); on[m.t]?.(m); };
  s.onclose = () => { clearTimeout(to); if (ws !== s) return; if (s.fatal) return; if (!ok && server !== location.host && !G) { toast('K téhle adrese se nejde připojit. Zkontroluj ji a ověř, že jste ve stejné síti.'); return back(); } retry++; if (retry === 2) toast('Spojení vypadlo, zkouším ho obnovit.'); setTimeout(() => ws === s && connect(server), Math.min(4000, 400 * retry)); };
}
const back = () => { retry = 0; connect(location.host); };
const on = {
  welcome(m) { pid = m.pid; addrs = m.addr; room = null; if (G) quitGame(); screen(); },
  rooms(m) { rooms = m.rooms; if (!room && !G) screen(); },
  room(m) { const was = room; room = m; const me = mySlot(); if (!focusHero) focusHero = me?.hero || HERO_IDS[0]; if (!was) chatLog = []; if (!G && !ended) screen(); },
  start(m) { ended = null; startGame(m); }, s(m) { if (G) snap(m); }, end(m) { finish(m); },
  chat(m) { addLog(`<span style="--c:${TEAMS[m.team].color}"><b>${esc(m.name)}</b>${m.only ? ' (tým)' : ''}: ${esc(m.text)}</span>`); }, sys(m) { addLog(`<span style="color:var(--dim)">${esc(m.text)}</span>`); },
  err(m) { toast(m.text); play('no'); if (m.fatal) ws.fatal = 1; }, pong(m) { if (G) G.ping = Math.round(performance.now() - m.v); },
};
function addLog(h) { chatLog.push([h, performance.now()]); if (chatLog.length > 60) chatLog.shift(); for (const l of document.querySelectorAll('.log')) { const d = document.createElement('div'); d.innerHTML = h; l.append(d); l.scrollTop = 1e6; if (G) { while (l.children.length > 7) l.firstChild.remove(); setTimeout(() => d.remove(), 14000); } } }
const mySlot = () => room?.slots.find(s => s?.pid === pid), myIdx = () => room.slots.findIndex(s => s?.pid === pid);

// ───────── úvod a lobby
const act = {
  create: () => { autoFull(); send({ t: 'create' }); }, join: d => { autoFull(); send({ t: 'join', id: +d.id }); }, leave: () => { room = null; focusHero = null; send({ t: 'leave' }); screen(); },
  connect: () => { const a = $('#adr').value.trim(); if (!a) return toast('Napiš adresu, kterou ti poslal hostitel.'); store.set('z-adr', a); toast('Připojuju se…'); connect(/:\d+$|^\w+:\/\//.test(a) ? a : `${a}:7777`); }, home: () => back(),
  slot: d => send({ t: 'slot', i: +d.i }), hero: d => { focusHero = d.h; const me = mySlot(); if (me && !me.ready) send({ t: 'hero', h: d.h }); screen(); }, ready: () => send({ t: 'ready', v: !mySlot().ready }), begin: () => send({ t: 'begin' }),
  solo: () => { send({ t: 'ready', v: true }); send({ t: 'begin' }); }, closeEnd: () => { ended = null; hud.hidden = true; screen(); }, resume: () => { $('.panel')?.remove(); }, quit: () => { $('.panel')?.remove(); quitGame(); room = null; send({ t: 'leave' }); screen(); },
  help: () => { const h = $('.help'); h.hidden = !h.hidden; store.set('z-help', h.hidden ? 0 : 1); }, menu: () => pause(), full: () => { $('.panel')?.remove(); if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => toast('Celou obrazovku prohlížeč nepovolil.')); },
  lvl: d => send({ t: 'lvl', i: +d.i }), arm: d => arm(+d.i), perk: d => takePerk(+d.i),
};
document.addEventListener('click', e => { unlock(); const b = e.target.closest('[data-a]'); if (b && !b.disabled) { if (!G) play('ui'); act[b.dataset.a](b.dataset); b.blur(); } });
ui.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (f.id === 'cf') { const i = f.elements[0], v = i.value.trim(); if (v) send({ t: 'chat', text: v }); i.value = ''; } else act.connect(); });
ui.addEventListener('input', e => { if (e.target.id === 'nm') { name = e.target.value.trim(); store.set('z-name', name); send({ t: 'name', name: name || 'Hráč' }); } });
ui.addEventListener('change', e => { if (e.target.id === 'bots') send({ t: 'opts', bots: e.target.checked }); if (e.target.id === 'afs') store.set('z-autofull', e.target.checked ? 1 : 0); if (e.target.id === 'mode') send({ t: 'opts', mode: e.target.value }); if (e.target.id === 'diff') send({ t: 'opts', diff: e.target.value }); });
const ic = (h, i, ult) => `<span class="ic${ult ? ' ult' : ''}" style="--c:${HEROES[h].color}">${ICON[h][i]}</span>`;
function screen() {
  if (G || ended) return; hud.hidden = true; const act0 = document.activeElement, keep = act0?.id && ui.contains(act0) ? { id: act0.id, v: act0.value, s: act0.selectionStart } : null, msg = $('#msg')?.value;
  ui.innerHTML = room ? lobby() : menu(); const l = $('.log', ui); if (l) l.scrollTop = 1e6; if (msg && $('#msg')) $('#msg').value = msg;
  if (keep) { const n = document.getElementById(keep.id); if (n) { if (n.type !== 'checkbox' && n.tagName === 'INPUT') { n.value = keep.v; n.focus(); try { n.setSelectionRange(keep.s, keep.s); } catch {} } else n.focus(); } }
}
// Prohlížeč celou obrazovku povolí jen přímo při kliknutí, proto se volá z tlačítek a ne až po odpovědi serveru.
function autoFull() { if (store.get('z-autofull', '1') === '1' && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }
function menu() {
  const away = server !== location.host;
  return `<main class="menu"><h1>Živly</h1><p>Hrdinové z českých pověstí, čtyři živly a noc, ve které není vidět. Vyhrává, kdo soupeři zboří všechny věže, nebo jich po vypršení času má víc.</p>
  <section><label for="nm">Tvoje jméno<input id="nm" maxlength="18" value="${esc(name)}" placeholder="Hráč" autocomplete="off" spellcheck="false"></label></section>
  <section><h2>Hry${away ? ` na ${esc(server)}` : ''}</h2><div class="games">${rooms.map(r => `<button data-a="join" data-id="${r.id}" ${r.phase !== 'lobby' || r.n >= r.max ? 'disabled' : ''}><span>${esc(r.name)}</span><span>${r.phase === 'lobby' ? `${MODES[r.mode].name}, ${r.n} z ${r.max} hráčů` : 'právě se hraje'}</span></button>`).join('') || '<p class="empty">Zatím tu žádná není. Založ ji a kamarádi se přidají.</p>'}</div>
  <div class="row"><button class="main" data-a="create">Založit hru</button>${away ? '<button data-a="home">Zpět na můj počítač</button>' : ''}</div><label class="chk"><input type="checkbox" id="afs" ${store.get('z-autofull', '1') === '1' ? 'checked' : ''}>Po založení nebo připojení přepnout na celou obrazovku</label></section>
  <section><h2>Připojit se ke kamarádovi</h2><form class="row"><input id="adr" placeholder="192.168.0.12:7777" value="${esc(store.get('z-adr', ''))}" aria-label="Adresa hostitele" autocomplete="off" spellcheck="false"><button>Připojit se</button></form>
  ${addrs.length ? `<p class="empty">Ostatní se k tobě ve stejné síti připojí na <span class="addr">${esc(addrs[0])}</span>. Stačí jim i prohlížeč.</p>` : ''}</section></main>`;
}
const comboList = () => Object.values(COMBOS).map(c => `<span><i style="--c:${ELEMENTS[c.els[0]].color}"></i><i style="--c:${ELEMENTS[c.els[1]].color}"></i><b style="color:${c.color}">${c.name}</b> ${ELEMENTS[c.els[0]].name.toLowerCase()} a ${ELEMENTS[c.els[1]].name.toLowerCase()}: ${c.desc}</span>`).join('');
const nums = a => a.map(v => Math.round(v * 100) / 100).filter((v, i, l) => l.some(x => x !== l[0]) || i === 0).join(' / ').replaceAll('.', ',');
const passive = (h, l) => { const p = h.passive; return p.desc.replace('{v}', l ? String(p.v(l)).replace('.', ',') : `${p.v(1)} až ${p.v(10)}`.replaceAll('.', ',')) + (h.dn ? ` ${h.dn.text}` : ''); };
function lobby() {
  const me = mySlot(); if (!me) return ''; const ix = myIdx(), team = ix / 5 | 0, host = room.host === pid, n = room.slots.filter(Boolean).length, others = room.slots.filter(s => s && s !== me), alone = !others.length, h = HEROES[focusHero], size = MODES[room.mode].team;
  const T5 = t => `<div class="team" style="--c:${TEAMS[t].color}"><h2>${TEAMS[t].name}</h2>${[...Array(size).keys()].map(j => { const i = t * 5 + j, s = room.slots[i]; return s ? `<div class="slot${s === me ? ' me' : ''}">${s.hero ? `<img src="${POR[s.hero]}" alt="">` : '<span class="nop"></span>'}<div><b>${esc(s.name)}</b><small>${s.hero ? HEROES[s.hero].name : 'Vybírá hrdinu'}</small></div>${s.ready ? '<span class="ok">Připraven</span>' : ''}</div>` : `<button class="slot free" data-a="slot" data-i="${i}"><span class="nop"></span><div>${room.bots ? 'Doplní bot' : 'Volné místo'}<br><small>Přesednout sem</small></div></button>`; }).join('')}</div>`;
  const wait = others.filter(s => !s.ready);
  return `<main class="lobby"><header><h1>${esc(room.name)}</h1>${addrs.length ? `<p>Pozvi ostatní: <span class="addr">${esc(addrs[0])}</span></p>` : ''}<span>${MODES[room.mode].name}: ${MODES[room.mode].about}</span><span>${n} z ${size * 2} hráčů</span><button data-a="leave">Odejít</button></header>${T5(0)}
  <div class="pick">${Object.entries(ELEMENTS).map(([e, E], c) => `<h2 style="--c:${E.color};grid-column:${c + 1}">${E.name}</h2>` + HERO_IDS.filter(i => HEROES[i].el === e).map((i, r) => { const tk = room.slots.find((s, k) => s && s !== me && (k / 5 | 0) === team && s.hero === i); return `<button class="card${me.hero === i ? ' sel' : ''}" style="--c:${E.color};grid-column:${c + 1};grid-row:${r + 2}" data-a="hero" data-h="${i}" ${tk || (me.ready && me.hero !== i) ? 'disabled' : ''}><img src="${POR[i]}" alt=""><em class="reach">${reachName(HEROES[i])}</em><span>${HEROES[i].name}${tk ? `<br>má ${esc(tk.name)}` : ''}</span></button>`; }).join('')).join('')}
  <section class="info"><header><h2 style="color:${h.color}">${h.name}</h2><p><b class="reach">${reachName(h)}</b> ${h.about}</p></header>
  <div class="abi">${ic(focusHero, 0)}<b>${h.passive.name}<small>pasivní</small></b><p>${passive(h)}</p></div>${h.ab.map((a, i) => `<div class="abi">${ic(focusHero, i + 1, i === 2)}<b>${a.name}<small>${i === 2 ? 'primární, ' : ''}klávesa ${KEYS[i]}</small></b><p>${a.desc}</p></div>`).join('')}<div class="combos"><b>Kombinace živlů</b> Zasáhněte soupeře dvěma kouzly různých hrdinů krátce po sobě.<div>${comboList()}</div></div></section></div>${T5(1)}
  <footer><div class="chat"><div class="log">${chatLog.map(l => `<div>${l[0]}</div>`).join('')}</div><form id="cf"><input id="msg" style="width:100%" maxlength="160" placeholder="Napiš ostatním" autocomplete="off"></form></div><span style="flex:1"></span>
  ${host ? `<label>Režim <select id="mode">${Object.entries(MODES).map(([k, m]) => `<option value="${k}" ${room.mode === k ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label><label><input type="checkbox" id="bots" ${room.bots ? 'checked' : ''}>Doplnit boty</label><label>Boti <select id="diff">${[['easy', 'lehcí'], ['normal', 'střední'], ['hard', 'těžcí']].map(([v, l]) => `<option value="${v}" ${room.diff === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
  ${alone && host ? `<button class="main" data-a="solo" ${me.hero && room.bots ? '' : 'disabled'}>${me.hero ? 'Spustit hru' : 'Vyber si hrdinu'}</button>` : `<button class="${me.ready ? '' : 'main'}" data-a="ready" ${me.hero ? '' : 'disabled'}>${!me.hero ? 'Vyber si hrdinu' : me.ready ? 'Ještě nejsem připraven' : 'Jsem připraven'}</button>${host ? `<button class="main" data-a="begin" ${me.ready && !wait.length ? '' : 'disabled'}>Spustit hru</button>` : ''}`}</footer></main>`;
}

// ───────── zápas
const DELAY = 0.12, FOE = '#ff4634';
// červený kruh s hroty ven: nepřítele odliší i tvarem, nejen barvou
function foeRing(r, o) { const g = new T.Group(), m = FX.ringMesh(r, FOE, o, r * 0.13); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, k = new T.Mesh(new T.CircleGeometry(r * 0.24, 3), m.material); k.position.set(Math.cos(a) * r * 1.13, Math.sin(a) * r * 1.13, 0); k.rotation.z = a; k.renderOrder = m.renderOrder; m.add(k); } g.add(m); return g; }
const creepRing = FX.ringMesh(0.6, FOE, 0.5, 0.07), bossRing = foeRing(2.2, 0.9); // obyčejné jednotky jen tence, ať vynikne cíl
function startGame(m) {
  if (G) quitGame(); FX.clearAll(); placeStructs(m.structs); ui.innerHTML = '';
  G = { mode: MODES[m.mode] || MODES.full, talk: new Map(), offer: '', id: m.you, R: new Map(m.roster.map(r => [r.id, r])), S: [], H: new Map(), C: new Map(), off: null, now: 0, arm: -1, lock: store.get('z-lock', '0') === '1', vx: 0, vz: 0, dmg: [], keys: {}, mx: innerWidth / 2, my: innerHeight / 2, aim: null, ping: 0, last: {}, died: 0 }; G.me = G.R.get(m.you); G.team = G.me.team;
  for (const r of m.roster) { const o = heroModel(r.hero, TEAMS[r.team].color), lamp = null; const ring = r.team !== G.team ? foeRing(1.05, 0.95) : FX.ringMesh(r.id === m.you ? 1.15 : 1, r.id === m.you ? '#eaffb0' : TEAMS[r.team].color, 0.85, 0.12); const w = new T.Group(); w.add(o.g, ring); scene.add(w); G.H.set(r.id, { ...o, m: o, w, ring, r, walk: 0, hit: 0, x: 0, z: 0, tp: -1 }); }
  for (const s of structs.values()) if (s.lane >= 0 && !G.mode.lanes.includes(s.lane)) { s.hp = 0; s.down = 1; }
  setTimeout(() => G && talk(G.id, 'start'), 1200);
  const b = M.BASES[G.team]; cam.x = b.x; cam.z = b.z; cam.zoom = Math.min(1.35, Math.max(0.7, +store.get('z-zoom', 1))); buildHud(); hud.hidden = false; play('start'); say(`Bráníš ${TEAMS[G.team].name}`, TEAMS[G.team].color);
}
function quitGame() { if (!G) return; for (const o of G.H.values()) { scene.remove(o.w); o.m.dispose(); } for (const o of G.C.values()) { scene.remove(o.m); o.q.dispose(); } G = null; FX.clearAll(); hud.hidden = true; document.body.classList.remove('dying'); octx.clearRect(0, 0, ov.width, ov.height); }
function snap(m) {
  const t = performance.now() / 1000, o = m.n - t; G.off = G.off === null || Math.abs(o - G.off) > 0.6 ? o : G.off + (o - G.off) * (o > G.off ? 0.12 : 0.02);
  m.ix = { h: new Map(m.h.map(e => [e[0], e])), c: new Map(m.c.map(e => [e[0], e])), p: new Map(m.p.map(e => [e[0], e])), b: new Map(m.b.map(e => [e[0], e])), z: new Map(m.z.map(e => [e[0], e])) }; G.S.push(m); if (G.S.length > 30) G.S.shift();
  for (const e of m.ev) event(e); hudTick(m);
}
const pal = id => { const r = G.R.get(id); return TEAMS[r.team].color; }, nm = id => { const r = G.R.get(id); return `<span style="color:${pal(id)}">${esc(r.name)}</span>`; };
const near = u => u && !u.hid; // jednotka, kterou tvůj tým právě vidí
// hláška hrdiny v bublině nad hlavou
function talk(id, kind, chance = 1) { const r = G.R.get(id), l = r && LINES[r.hero]?.[kind]; if (!l || Math.random() > chance) return; G.talk.set(id, { s: l[Math.random() * l.length | 0], t: performance.now() + 3600 }); }
const floatText = (x, z, v, c, big) => G.dmg.push({ x, z, y: big ? 6.2 : 3.4, v, c, t: big ? -0.5 : 0, big });
function extraEvent([k, a, b, c, d, f, g], V) {
  if (k === 'combo') { const C = COMBOS[a]; FX.onCombo(a, b, c, d, C.color); floatText(b, c, `${C.name}!`, C.color, 1); play('combo', V({ x: b, z: c })); if (f === G.id || g === G.id) { talk(G.id, 'combo', 0.5); G.combos = (G.combos || 0) + 1; } }
  else if (k === 'strike') { if (V({ x: b, z: c }) <= 0) return; FX.onStrike(a, b, c, d); play(a === 'blesk' ? 'thunder' : 'fire', V({ x: b, z: c })); }
  else if (k === 'boss') { say(`${MONSTERS[a].name} ${a === 'san' ? 'vylezla' : 'povstal'} z řeky`, MONSTERS[a].color); play('boss'); FX.beam(b, c, 2.4, 20, '#ffffff', MONSTERS[a].color, 1.6); }
  else if (k === 'bossdead') { const us = b === G.team; say(`${MONSTERS[a].name} teď bojuje ${us ? 'za vás' : 'za soupeře'}, ${M.LANE_NAMES[f]}`, us ? '#c8f59a' : FOE); play(us ? 'kill' : 'boss'); FX.shock(c, d, 0.5, 9, '#ffffff', TEAMS[b].color, 1, 1.4); FX.beam(c, d, 2.2, 18, '#ffffff', TEAMS[b].color, 1.4); }
  else if (k === 'event') { const E = EVENTS[a]; say(E.name, E.color); toast(E.text); play('event'); }
  else if (k === 'wisp') { FX.sparks(b, c, 16, '#d8ff8a', 5, 1); FX.ring(b, c, 0.3, 2, '#c8ff7a', 0.6); if (a === G.id) play('wisp'); }
  else if (k === 'perk' && a === G.id) { play('perk'); const [n] = b.split(':'); toast(`Máš vylepšení ${PERKS[n].name}.`); }
}
function takePerk(i) { const L = G?.S.at(-1); if (L?.me.of && L.me.of[i]) send({ t: 'perk', i }); }
function perkPanel(me) { // nabídka vylepšení se překreslí jen při změně
  const key = me.of ? me.of.join() : ''; if (key === G.offer) return; if (key) play('perk'); G.offer = key; E.perks.hidden = !key; if (!key) return;
  E.perks.innerHTML = `<h3>Vyber si vylepšení</h3>${me.of.map((id, i) => { const [n, s] = id.split(':'), p = PERKS[n]; return `<button data-a="perk" data-i="${i}" tabindex="-1"><kbd>${i + 7}</kbd><span><b>${p.name}</b>${p.desc(HEROES[G.me.hero].ab[s])}</span></button>`; }).join('')}`;
}
function eventBar(m) { const p = []; if (m.e) p.push(`<span style="color:${EVENTS[m.e[0]].color}"><b>${EVENTS[m.e[0]].name}</b> ${m.e[1]} s</span>`); if (m.mo) p.push(`<span style="color:${MONSTERS[m.mo[0]].color}"><b>${MONSTERS[m.mo[0]].name}</b> v řece, ${m.mo[3]} %</span>`); const h = p.join(''); if (G.evH !== h) { G.evH = h; E.evt.innerHTML = h; E.evt.hidden = !h; } }
function event(e) {
  const [k, a, b, c, d, f, g, h] = e, V = o => (o ? Math.max(0, 1 - Math.hypot(o.x - cam.x, o.z - cam.z) / 34) : 0), P = id => G.H.get(id) || G.C.get(id) || structs.get(id);
  extraEvent(e, V); if (k === 'cast') { const u = P(a); if (u) { u.cast = 0.5; FX.onCast(b, c, d, f, g, h, u); const el = HEROES[b].el; play(c === 2 ? 'ult' : el, V(u) * (c === 2 ? 1 : 0.75)); } }
  else if (k === 'boom') { FX.onBoom(a, b, c, d, f, g); play(b === 2 ? 'ult' : HEROES[a].el, V({ x: c, z: d }) * 0.6); } else if (k === 'land') { FX.onLand(a, b, c, d); play(HEROES[a].el, V({ x: c, z: d }) * 0.7); }
  else if (k === 'atk') { const u = P(a); if (u) { u.swing = 0.42; if (u.r && !u.team) play(HEROES[u.r.hero]?.shot ? 'shot' : 'hit', V(u) * 0.9); else play('hit', V(u) * 0.2); } }
  else if (k === 'dmg') { const u = P(a); if (near(u)) { G.dmg.push({ x: u.x + (Math.random() - 0.5), z: u.z, y: u.gem ? 5 : 2.6, v: b, c: a === G.id ? '#ff8a78' : '#fff2c4', t: 0, big: b > 150 }); const by = HEROES[G.R.get(c)?.hero]; FX.puff(u.x, 1.2, u.z, { n: 3, c: '#fff2c4', sp: 2.5, size: 0.3, life: 0.25 }); FX.sparks(u.x, u.z, b > 150 ? 12 : 4, by ? FX.PAL[by.el] : '#ffd98a', b > 150 ? 6 : 4, 1.2); } } else if (k === 'heal') { const u = P(a); if (u) G.dmg.push({ x: u.x, z: u.z, y: 2.6, v: `+${b}`, c: '#9af07f', t: 0 }); }
  else if (k === 'miss') { const u = P(a); if (u) G.dmg.push({ x: u.x, z: u.z, y: 2.6, v: 'vedle', c: '#cfeee6', t: 0 }); }
  else if (k === 'cd') { const m = G.C.get(a); if (m) { FX.puff(b, 0.6, c, { n: 8, c: d ? ['#8f86b8', '#5a4a8a'] : ['#e3c9a0', '#c98f35'], sp: 2, vy: 2.5, g: 6, size: 0.45 }); } }
  else if (k === 'lvl') { const u = P(a); if (near(u)) { FX.ring(u.x, u.z, 0.4, 2.8, '#ffe07a', 0.8); FX.beam(u.x, u.z, 1.1, 10, '#fff3c0', '#ffb43a', 1); FX.puff(u.x, 0.2, u.z, { n: 24, c: ['#ffe07a', '#fff6cf'], spread: 0.9, vy: 5, size: 0.4, life: 0.9 }); if (a === G.id) play('lvl'); } }
  else if (k === 'spawn') { FX.ring(b, c, 0.5, 3, pal(a), 0.8); FX.beam(b, c, 1.4, 14, '#ffffff', pal(a), 1.1); FX.puff(b, 0.2, c, { n: 26, c: [pal(a), '#fff'], spread: 1, vy: 5, size: 0.45, life: 1 }); if (a === G.id) { cam.x = b; cam.z = c; talk(a, 'start', 0.35); } }
  else if (k === 'kill') { const row = document.createElement('div'); row.innerHTML = `${a ? nm(a) : { s: 'Věž', m: 'Příšera', n: 'Blesk' }[d] || 'Jednotky'} ${UI.swords} ${nm(b)}`; const l = $('.feed'); l.append(row); if (l.children.length > 6) l.firstChild.remove(); setTimeout(() => row.remove(), 7000); if (a && near(P(a))) talk(a, 'kill', a === G.id ? 0.8 : 0.45); const u = P(b); if (near(u)) FX.puff(u.x, 1, u.z, { n: 30, c: [pal(b), '#fff', '#777'], sp: 3, vy: 4, g: 5, size: 0.55, life: 1 }); if (a === G.id) { play('kill'); say(`${G.R.get(b).name} padl`, '#fff2c4'); } else if (b === G.id) play('death'); }
  else if (k === 'fall') { const s = structs.get(a); if (s) { s.down = 0; FX.shake(s.x, s.z, 1.4); FX.shock(s.x, s.z, 1, 11, TEAMS[s.team].color, '#8d8577', 1, 1.4); FX.flash(s.x, s.z, 13, TEAMS[s.team].color, 0.7, 1.3); FX.scorch(s.x, s.z, 6, '#ff7a22', '#14100c', 14); FX.sparks(s.x, s.z, 50, [TEAMS[s.team].color, '#ffd98a'], 11, 3); for (let i = 0; i < 5; i++) setTimeout(() => FX.puff(s.x, 1 + i * 0.7, s.z, { n: 26, c: ['#8d8577', '#5c574d', '#c4bba6'], sp: 5, vy: 4, g: 5, size: 1.4, grow: 1, life: 1.3 }), i * 130); } play('fall'); if (c >= 0) say(b === G.team ? `Přišli jste o věž, ${M.LANE_NAMES[c]}` : `Soupeřova věž padla, ${M.LANE_NAMES[c]}`, TEAMS[1 - b].color); }
  else if (k === 'last') setTimeout(() => G && !G.over && say(a === G.team ? 'Zbývá vám poslední věž. Braňte ji!' : 'Soupeři zbývá poslední věž. Zbořte ji!', TEAMS[1 - a].color), 2600);
}
let sayT; function say(s, c) { const e = $('.say'); if (!e) return; e.textContent = s; e.style.color = c; clearTimeout(sayT); sayT = setTimeout(() => { e.textContent = ''; }, 2500); }

// ───────── HUD
let E = {}; const MC = document.createElement('canvas');
function buildHud() {
  const h = HEROES[G.me.hero], c = h.color, hd = t => `<div class="heads">${[...G.R.values()].filter(r => r.team === t).map(r => `<div class="hd" style="--c:${TEAMS[t].color}" id="hd${r.id}"><img src="${POR[r.hero]}" alt=""><i></i></div>`).join('')}</div>`, tw = t => `<span class="tw" style="--c:${TEAMS[t].color}">${[...structs.values()].filter(s => s.team === t && G.mode.lanes.includes(s.lane)).sort((a, b) => a.lane - b.lane).map(s => `<i id="tw${s.id}"></i>`).join('')}</span>`;
  hud.innerHTML = `<div class="top">${hd(0)}<div class="mid"><b style="color:${TEAMS[0].color}" id="s0">0</b><span class="clock"><time id="tm">0:00</time><span class="phase" id="ph"></span></span><b style="color:${TEAMS[1].color}" id="s1">0</b>${tw(0)}<span></span>${tw(1)}</div>${hd(1)}</div>
  <div class="tools"><button data-a="help">Ovládání</button><button data-a="menu">Menu</button></div><div class="evt" hidden></div><div class="perks" hidden></div><div class="feed"></div><div class="say"></div><div class="died" hidden></div>
  <canvas id="mm" class="hit" width="440" height="440"></canvas><div class="gchat"><div class="log"></div><input id="gc" maxlength="160" hidden autocomplete="off"></div>
  <div class="help" ${store.get('z-help', '1') === '0' ? 'hidden' : ''}><b class="gold">pravý klik</b> jít, na nepřítele útočit<br><kbd>držet pravé</kbd> jít za myší i přes nepřátele<br>bílá značka: na koho míříš<br><b class="gold">zlatá značka</b>: na koho útočíš<br>světlé zdraví: padne jednou ranou<br><kbd>Q W R</kbd> připravit kouzlo, <kbd>levý klik</kbd> ho sešle<br><kbd>pravý klik</kbd> nebo <kbd>Esc</kbd> zruší připravené kouzlo<br><kbd>A</kbd> a pravý klik: jít a cestou útočit<br><kbd>S</kbd> zastavit<br><kbd>1 2 3</kbd> vylepšit Q, W, R, <kbd>7 8 9</kbd> vybrat vylepšení<br><kbd>myš k okraji</kbd> nebo <kbd>kolečko a táhnout</kbd>: kamera<br><kbd>levý klik do minimapy</kbd> kamera, <kbd>pravý</kbd> jít tam<br><kbd>mezerník</kbd> na hrdinu, <kbd>C</kbd> sledovat hrdinu<br><kbd>Tab</kbd> tabulka, <kbd>Enter</kbd> chat</div>
  <div class="score" hidden></div><div class="tip" hidden style="--c:${c}"></div>
  <div class="bar hit"><div class="por"><img src="${POR[G.me.hero]}" alt=""><div class="xp"><i></i></div><span class="lv">1</span></div><div><div class="abs"><button class="ab pas" data-tip="-1" tabindex="-1">${ic(G.me.hero, 0)}</button>${h.ab.map((a, i) => `<div style="position:relative"><button class="ab off" data-a="arm" data-i="${i}" data-tip="${i}" tabindex="-1">${ic(G.me.hero, i + 1, i === 2)}<span class="cd"></span><span class="k">${KEYS[i]}</span><span class="mp"></span><span class="pips">${'<i></i>'.repeat(RANKS[i])}</span></button><span class="ab" style="position:absolute;inset:0;pointer-events:none"><button class="plus" data-a="lvl" data-i="${i}" hidden tabindex="-1" aria-label="Vylepšit ${a.name}">+</button></span></div>`).join('')}</div>
  <div class="hp"><i style="background:#5da83f"></i><em></em><span></span></div><div class="hp"><i style="background:#2f78b5"></i><span></span></div></div></div>`;
  const q = s => $(s, hud); E = { ph: q('#ph'), tm: q('#tm'), s0: q('#s0'), s1: q('#s1'), lv: q('.lv'), xp: q('.xp i'), hp: q('.hp i'), sh: q('.hp em'), hpt: q('.hp span'), mp: hud.querySelectorAll('.hp i')[1], mpt: hud.querySelectorAll('.hp span')[1], ab: [...hud.querySelectorAll('button.ab[data-a]')], plus: [...hud.querySelectorAll('.plus')], died: q('.died'), mm: q('#mm').getContext('2d'), tip: q('.tip'), perks: q('.perks'), evt: q('.evt'), score: q('.score') };
  for (const b of hud.querySelectorAll('[data-tip]')) { b.onmouseenter = () => { G.tip = +b.dataset.tip; showTip(); }; b.onmouseleave = () => { G.tip = null; E.tip.hidden = true; }; }
  // minimapa: levé tlačítko vede kameru i tažením, pravé pošle hrdinu
  const map = q('#mm'), at = e => { const r = map.getBoundingClientRect(), f = (v, a, n) => Math.max(0, Math.min(1, (v - a) / n)) * M.S; return { x: f(e.clientX, r.left, r.width), z: f(e.clientY, r.top, r.height) }; };
  const look = e => { const p = at(e); setLock(false); cam.x = p.x; cam.z = p.z; clampCam(); };
  map.onpointerdown = e => { if (!G || G.over) return; if (e.button === 2 || (e.button === 0 && e.ctrlKey)) send({ t: 'move', ...at(e) }); else if (e.button === 0) { G.mapDrag = true; try { map.setPointerCapture(e.pointerId); } catch {} look(e); } };
  map.onpointermove = e => { if (G?.mapDrag) { if (e.buttons & 1) look(e); else G.mapDrag = false; } }; map.onpointerup = map.onpointercancel = () => { if (G) G.mapDrag = false; };
}
function showTip() {
  const h = HEROES[G.me.hero], i = G.tip, L = G.S.at(-1); if (i === null || !L) return; const lv = L.ix.h.get(G.id)[7]; let s;
  if (i < 0) s = `<h3>${h.passive.name}</h3><p>${passive(h, lv)}</p><small>Pasivní schopnost. Sílí s každým levelem.</small>${L.me.pk.length ? `<p><b>Tvoje vylepšení</b></p>${L.me.pk.map(id => { const [n, s] = id.split(':'); return `<small><b>${PERKS[n].name}.</b> ${PERKS[n].desc(h.ab[s])}</small>`; }).join('')}` : ''}<div class="combos"><b>Kombinace s ostatními</b><div>${comboList()}</div></div>`; else { const a = h.ab[i], l = [];
    if (a.dmg) l.push(`Poškození ${nums(a.dmg)}${a.tick ? (a.tick < 1 ? ' každé půl sekundy' : ' za zásah') : ''}`); if (a.heal) l.push(`Léčení ${nums(a.heal)}`); if (a.shield) l.push(`Štít ${nums(a.shield)}`); if (a.stun) l.push(`Omráčení ${nums(a.stun)} s`); if (a.root) l.push(`Přikování ${nums(a.root)} s`); if (a.rush) l.push(`Rychlejší útoky o ${nums(a.rush.map(r => r[0] * 100))} %`); l.push(`Znovu za ${nums(a.cd)} s`, `Mana ${nums(a.mp)}`, a.aim === 'self' ? 'Sešle se hned po stisku klávesy.' : 'Po stisku klávesy klikni levým tlačítkem na cíl.');
    s = `<h3>${a.name}</h3><p>${a.desc}</p>${l.map(x => `<small>${x}</small>`).join('')}${i === 2 ? '<small>Primární schopnost, od levelu 5. Vylepšíš ji na levelu 10.</small>' : ''}`; }
  E.tip.innerHTML = s; E.tip.hidden = false;
}
const mmss = t => `${t / 60 | 0}:${String(t % 60 | 0).padStart(2, '0')}`, set = (e, v) => { if (e.textContent !== v) e.textContent = v; };
const manaK = me => (me.pk.includes('studanka') ? 0.85 : 1);
function hudTick(m) {
  const h = m.ix.h.get(G.id), me = m.me, H = HEROES[G.me.hero]; if (!h) return; set(E.tm, mmss(m.n)); E.tm.classList.toggle('late', m.n >= G.mode.time - 60); perkPanel(me); eventBar(m); const MT = G.mode.time, PT = G.mode.phase;
  const nt = isNight(m.n, PT), left = Math.ceil(PT - m.n % PT); if (G.night !== nt) { if (G.night !== undefined) { say(nt ? 'Padla noc' : 'Svítá', nt ? '#a9c2ff' : '#ffd98a'); if (nt) toast('Nepřátele teď vidíš jen poblízku svých hrdinů, věží a jednotek.'); } G.night = nt; E.ph.classList.toggle('night', nt); E.ph.innerHTML = `${nt ? UI.moon : UI.sun}<span></span>`; } set(E.ph.lastChild, `${nt ? 'den' : 'noc'} za ${mmss(left)}`);
  if (G.lastN !== undefined && G.lastN < MT - 60 && m.n >= MT - 60) say('Poslední minuta!', '#ff8a78'); G.lastN = m.n; set(E.s0, String(m.sc[0])); set(E.s1, String(m.sc[1])); set(E.lv, String(h[7]));
  E.xp.style.width = h[7] >= MAX_LEVEL ? '100%' : `${(me.xp - XP[h[7] - 1]) / (XP[h[7]] - XP[h[7] - 1]) * 100}%`; E.hp.style.transform = `scaleX(${h[3] / h[4]})`; E.sh.style.width = `${Math.min(1, h[10] / h[4]) * 100}%`; set(E.hpt, `${h[3]} / ${h[4]}${h[10] ? ` + ${h[10]}` : ''}`); E.mp.style.transform = `scaleX(${h[5] / h[6]})`; set(E.mpt, `${h[5]} / ${h[6]}`);
  H.ab.forEach((a, i) => { const b = E.ab[i], r = me.rk[i], cd = me.cd[i], mp = r && Math.round(a.mp[r - 1] * manaK(me)); b.className = `ab${!r ? ' off' : h[5] < mp ? ' nomp' : ''}${G.arm === i ? ' arm' : ''}`; const c = b.querySelector('.cd'); set(c, cd > 0 ? (cd < 1 ? cd.toFixed(1).replace('.', ',') : String(Math.ceil(cd))) : ''); const f = cd > 0 && r ? cd / a.cd[r - 1] * 100 : 0; c.style.background = f ? `conic-gradient(#0b1815dd ${f}%,#0b181566 0)` : ''; set(b.querySelector('.mp'), r ? String(mp) : ''); b.querySelectorAll('.pips i').forEach((p, j) => p.classList.toggle('on', j < r)); E.plus[i].hidden = !(me.pt > 0 && canRank(h[7], me.rk, i)); });
  for (const e of m.h) { const d = $(`#hd${e[0]}`); d.classList.toggle('dead', e[15] > 0); set(d.lastChild, e[15] > 0 ? String(Math.ceil(e[15])) : ''); }
  for (const [id, hp] of m.s) { const s = structs.get(id); s.hp = hp; if (s.lane >= 0) $(`#tw${id}`)?.classList.toggle('off', hp <= 0); }
  const dead = h[15]; document.body.classList.toggle('dying', dead > 0); E.died.hidden = !dead; if (dead) { const s = Math.ceil(dead); if (G.died !== s) { G.died = s; E.died.innerHTML = `<b>${s}</b>Vrátíš se na náhodné bezpečné místo na své půlce mapy.`; } G.arm = -1; }
  if (!E.score.hidden) table(m); if ((G.pn = (G.pn || 0) + 1) % 40 === 0) send({ t: 'ping', v: performance.now() });
}
function table(m) { E.score.innerHTML = `<div class="two">${[0, 1].map(t => tbl(t, m.h.filter(e => G.R.get(e[0]).team === t).map(e => ({ ...G.R.get(e[0]), bot: e[9] & 256, lvl: e[7], k: e[11], d: e[12], a: e[13], c: e[14] })), G.id)).join('')}</div><small style="color:var(--dim)">Odezva ${G.ping} ms</small>`; }
const awards = (r, m) => [m?.mvp === r.id ? '<em class="mvp">Hráč zápasu</em>' : '', ...(m?.titles?.[r.id] || []).map(k => `<em>${TITLES[k].name}</em>`)].join('');
const tbl = (t, rows, me, dmg) => `<table style="--c:${TEAMS[t].color}"><caption>${TEAMS[t].name}</caption><tr><th></th><th>Hráč</th><th>Level</th><th>Zabití</th><th>Smrti</th><th>Asistence</th><th>Jednotky</th>${dmg ? '<th>Poškození hrdinům</th>' : ''}</tr>${rows.map(r => `<tr class="${r.id === me ? 'me' : ''}"><td><img src="${POR[r.hero]}" alt=""></td><td><b>${esc(r.name)}</b><small>${HEROES[r.hero].name}${r.bot ? ', bot' : ''}</small>${awards(r, dmg)}</td><td>${r.lvl}</td><td>${r.k}</td><td>${r.d}</td><td>${r.a}</td><td>${r.c}</td>${dmg ? `<td>${r.dmg.toLocaleString('cs')}</td>` : ''}</tr>`).join('')}</table>`;
function finish(m) { if (!G) return; const won = m.winner === G.team, draw = m.winner < 0, id = G.id, g = G; ended = m; play(won ? 'win' : 'lose'); g.over = true; g.mapDrag = g.drag = null; if (m.why === 'towers') { const s = [...structs.values()].find(s => s.lane < 0 && s.team !== m.winner); cam.x = s.x; cam.z = s.z; s.hp = 0; FX.onLand('rarach', 2, s.x, s.z); } else say('Čas vypršel', '#fff2c4'); const why = draw ? 'Čas vypršel a oba týmy jsou na tom úplně stejně.' : m.why === 'towers' ? `${TEAMS[m.winner].name} zbořil soupeřovu poslední věž za ${mmss(m.time)}.` : `Čas vypršel. ${m.towers[0] !== m.towers[1] ? `${TEAMS[m.winner].name} má víc stojících věží.` : m.score[0] !== m.score[1] ? `Věží stojí stejně, ${TEAMS[m.winner].name} má víc zabití.` : `Rozhodlo zdraví věží, víc ho zbylo týmu ${TEAMS[m.winner].name}.`}`; document.body.classList.remove('dying'); setTimeout(() => { if (G !== g || ended !== m) return; quitGame(); hud.hidden = false; hud.innerHTML = `<div class="panel"><div><h1 style="color:${draw ? '#fff2c4' : TEAMS[m.winner].color}">${draw ? 'Remíza' : won ? 'Vítězství' : 'Porážka'}</h1><p>${why} Věže ${m.towers[0]} : ${m.towers[1]}, zabití ${m.score[0]} : ${m.score[1]}.</p>${[0, 1].map(t => tbl(t, m.rows.filter(r => r.team === t), id, m)).join('')}<div class="row"><button class="main" data-a="closeEnd">Zpět do lobby</button></div></div></div>`; }, 3200); }
function pause() { if ($('.panel')) return; const d = document.createElement('div'); d.className = 'panel'; d.innerHTML = `<div><h1>Menu</h1><p>Hra běží dál i s otevřeným menu.</p><label>Hlasitost<br><input type="range" min="0" max="1" step=".05" value="${vol.v}" style="width:100%"></label><label>Otřesy kamery<br><input type="range" id="shk" min="0" max="1" step=".1" value="${cam.power}" style="width:100%"></label><label class="chk"><input type="checkbox" id="clm" ${store.get('z-calm', '0') === '1' ? 'checked' : ''}>Tlumit záblesky</label><label class="chk"><input type="checkbox" id="cnf" ${store.get('z-confine', '1') === '1' ? 'checked' : ''}>Na celé obrazovce držet kurzor ve hře</label><label>Grafika<br><select id="gq" style="width:100%">${[['auto', 'Automaticky podle výkonu'], ['low', 'Nízká'], ['mid', 'Střední'], ['high', 'Vysoká']].map(([v, l]) => `<option value="${v}" ${gfx.q === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label><div class="row"><button class="main" data-a="resume">Pokračovat</button><button data-a="full">Celá obrazovka</button><button data-a="quit">Opustit zápas</button></div></div>`; d.querySelector('input').oninput = e => { setVol(+e.target.value); store.set('z-vol', e.target.value); }; $('#gq', d).onchange = e => { store.set('z-gfx', e.target.value); setQuality(e.target.value); FX.setDetail(e.target.value === 'low'); }; $('#shk', d).oninput = e => { cam.power = +e.target.value; store.set('z-shake', e.target.value); }; $('#clm', d).onchange = e => { FX.setCalm(e.target.checked); store.set('z-calm', e.target.checked ? 1 : 0); }; $('#cnf', d).onchange = e => { setConfine(e.target.checked); store.set('z-confine', e.target.checked ? 1 : 0); }; hud.append(d); }

// ───────── ovládání
const clampCam = () => { cam.x = Math.max(4, Math.min(M.S - 4, cam.x)); cam.z = Math.max(4, Math.min(M.S - 2, cam.z)); };
const setLock = v => { if (G.lock === v) return; G.lock = v; store.set('z-lock', v ? 1 : 0); };
// Kamera jako v Dotě: čím hlouběji je kurzor v okrajovém pásu, tím rychleji jede. Rozjezd a dojezd jsou plynulé.
const EDGE = 26, SPEED = 52;
function panCam(dt) {
  const K = G.keys, on = document.hasFocus() && !G.mapDrag && !G.drag && !G.overUi && !$('.panel'), push = d => (on ? Math.max(0, Math.min(1, (EDGE - d) / (EDGE - 6))) : 0), ax = (a, b, v, n) => Math.max(-1, Math.min(1, (K[a] ? 1 : 0) - (K[b] ? 1 : 0) + push(n - 1 - v) - push(v)));
  let x = ax('ArrowRight', 'ArrowLeft', G.mx, innerWidth), z = ax('ArrowDown', 'ArrowUp', G.my, innerHeight); const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
  const k = 1 - Math.exp(-dt * 16), s = SPEED * cam.zoom; G.vx += (x * s - G.vx) * k; G.vz += (z * s - G.vz) * k; cam.x += G.vx * dt; cam.z += G.vz * dt; clampCam();
}
const cv = renderer.domElement, SELF = i => HEROES[G.me.hero].ab[i].aim === 'self';
const usable = i => { const L = G.S.at(-1); return L && L.me.rk[i] > 0; };
function castNow(i) { const L = G.S.at(-1); if (!L) return; G.arm = -1; if (!usable(i)) { play('no'); return toast(i === 2 ? 'Primární schopnost se odemkne na levelu 5.' : `Tuhle schopnost ještě neumíš. Vylepšíš ji klávesou ${i + 1}.`); } if (L.me.cd[i] > 0.15) return play('no'); if (L.ix.h.get(G.id)[5] < HEROES[G.me.hero].ab[i].mp[L.me.rk[i] - 1] * manaK(L.me)) { play('no'); return toast('Nemáš dost many.'); } const p = toGround(G.mx, G.my) || { x: 0, z: 0 }; send({ t: 'cast', i, x: p.x, z: p.z }); }
// kouzla na hrdinu se sešlou hned, ostatní se jen připraví a sešle je až kliknutí
function arm(i) { const L = G.S.at(-1); if (!L || G.over || L.ix.h.get(G.id)[15]) return; if (SELF(i) || !usable(i) || L.me.cd[i] > 0.15) return castNow(i); G.arm = i; }
// nepřítel pod kurzorem: nejdřív rozhoduje skutečný tvar modelu, teprve pak malá tolerance kolem těla (úsečka od nohou k hlavě)
// Tvar zastupuje pár set bodů rozesetých po trojúhelnících. Paprsek proti celému modelu stál přes 8 ms na snímek.
const SKIN = new WeakMap(), PICKN = 260, pickV = new T.Vector3(), pickM = new T.Matrix4();
function skin(m) {
  let l = SKIN.get(m); if (l) return l; SKIN.set(m, l = []); const parts = []; let sum = 0; m.updateWorldMatrix(true, true);
  m.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; const p = o.geometry.attributes.position, ix = o.geometry.index, n = (ix ? ix.count : p.count) / 3 | 0, ar = new Float32Array(n), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(); let t = 0;
    for (let i = 0; i < n; i++) { const [A, B, C] = [0, 1, 2].map(k => (ix ? ix.getX(i * 3 + k) : i * 3 + k)); a.fromBufferAttribute(p, A).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(p, B).applyMatrix4(o.matrixWorld).sub(a); c.fromBufferAttribute(p, C).applyMatrix4(o.matrixWorld).sub(a); t += b.cross(c).length(); ar[i] = t; } sum += t; parts.push([o, p, ix, ar, t]); });
  for (const [o, p, ix, ar, t] of parts) { const n = t ? Math.max(6, Math.round(PICKN * t / sum)) : 0, pts = new Float32Array(n * 3), v = new T.Vector3(); for (let j = 0, i = 0; j < n; j++) { const want = (j + 0.5) / n * t; while (i < ar.length - 1 && ar[i] < want) i++; let u = (j * 0.7549) % 1, w = (j * 0.5698) % 1; if (u + w > 1) { u = 1 - u; w = 1 - w; } const q = [1 - u - w, u, w]; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, ix ? ix.getX(i * 3 + k) : i * 3 + k); pts[j * 3] += v.x * q[k]; pts[j * 3 + 1] += v.y * q[k]; pts[j * 3 + 2] += v.z * q[k]; } } l.push([o, pts]); }
  return l;
}
function onSkin(m, px, py, r) {
  const X = px / innerWidth * 2 - 1, Y = 1 - py / innerHeight * 2, kx = innerWidth / 2, ky = innerHeight / 2;
  for (const [o, pts] of skin(m)) { let vis = true; for (let q = o; q; q = q.parent) if (!q.visible) { vis = false; break; } if (!vis) continue; pickM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(o.matrixWorld); for (let i = 0; i < pts.length; i += 3) { pickV.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(pickM); if (Math.hypot((pickV.x - X) * kx, (pickV.y - Y) * ky) < r) return true; } }
  return false;
}
function foeAt(px, py) {
  const L = G.S.at(-1); if (!L) return null; let best = null, bd = 9;
  const chk = (id, x, z, h, r, k, m) => { const a = toScreen(x, 0, z), b = toScreen(x, h, z), u = Math.abs(toScreen(x + 1, 0, z).x - a.x), dx = b.x - a.x, dy = b.y - a.y, q = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1))), l = Math.hypot(a.x + dx * q - px, a.y + dy * q - py); if (l > u * h * 1.6 + 12) return; const on = onSkin(m, px, py, u * (h > 5 ? 0.35 : 0.13) + 1), d = on ? 0.3 * l / (u * h) : l / (r * u + 2); if (!on && d > 1) return; const v = (on ? d : 0.6 + d) * k * (id === G.hov ? 0.8 : 1); if (v < bd) { bd = v; best = id; } };
  for (const e of L.h) if (!e[15] && !(e[9] & 512) && G.R.get(e[0]).team !== G.team) { const o = G.H.get(e[0]); chk(e[0], o.x, o.z, 2.4, 0.5, 0.7, o.g); }
  for (const [id, o] of G.C) if (o.team !== G.team) chk(id, o.x, o.z, o.boss ? 4 : 1.5, o.boss ? 1.6 : 0.42, 1, o.g);
  for (const [id, s] of structs) if (s.team !== G.team && s.hp > 0 && s.lane >= 0) chk(id, s.x, s.z, 6, 1.4, 1.3, s.base);
  return best;
}
// Pravé tlačítko: země = jít, nepřítel = základní útok. Levé tlačítko v herním světě jen sesílá připravené schopnosti.
// Držené tlačítko, které začalo chůzí, zůstává chůzí i nad nepřáteli. Útok se držením na chůzi nikdy nezmění.
function order(first) {
  const p = toGround(G.mx, G.my); if (!p) return; if (first) G.walk = false; const id = G.walk ? null : foeAt(G.mx, G.my);
  if (!id) { G.walk = true; G.want = null; send({ t: 'move', x: p.x, z: p.z }); if (first) FX.clickMark(p.x, p.z, 0); return; }
  if (first) { send({ t: 'atk', id }); G.want = { id, t: performance.now() + 350 }; const o = unitOf(id); FX.clickMark(o.x, o.z, 1); }
}
addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => { unlock(); if (!G || G.over) return; e.preventDefault(); document.activeElement?.blur?.(); G.mx = e.clientX; G.my = e.clientY; const left = e.button === 0 && !e.ctrlKey;
  if (e.button === 1) { setLock(false); G.drag = { x: e.clientX, y: e.clientY }; return; } if (e.button > 2) return;
  if (left) { if (G.arm >= 0 && G.arm < 9) castNow(G.arm); return; }
  if (G.arm === 9) { G.arm = -1; const p = toGround(G.mx, G.my), id = foeAt(G.mx, G.my); if (id) { send({ t: 'atk', id }); G.want = { id, t: performance.now() + 350 }; } else if (p) send({ t: 'amove', x: p.x, z: p.z }); if (p) FX.clickMark(p.x, p.z, 1); return; } G.arm = -1;
  order(true); G.hold = G.walk ? performance.now() + 180 : 0; });
addEventListener('pointermove', e => { if (!G) return; G.mx = e.clientX; G.my = e.clientY; G.overUi = !!e.target.closest?.('#mm,.tools'); G.onHud = e.target !== cv; if (!G.drag) return; if (!(e.buttons & 4)) { G.drag = null; return; } const a = toGround(G.drag.x, G.drag.y), b = toGround(e.clientX, e.clientY); if (a && b) { cam.x += a.x - b.x; cam.z += a.z - b.z; clampCam(); aim(0); } G.drag = { x: e.clientX, y: e.clientY }; }); addEventListener('pointerup', e => { if (!G) return; if (!(e.buttons & 2)) { G.hold = 0; G.walk = false; } if (e.button === 1) G.drag = null; }); document.addEventListener('mouseleave', e => { if (G) { G.mx = e.clientX; G.my = e.clientY; } }); addEventListener('blur', () => { if (G) { G.hold = 0; G.walk = false; G.keys = {}; G.arm = -1; G.drag = null; G.mapDrag = false; } });
addEventListener('wheel', e => { if (!G) return; if (e.target.closest?.('.panel')) return; e.preventDefault(); cam.zoom = Math.max(0.62, Math.min(1.4, cam.zoom * Math.exp(Math.max(-40, Math.min(40, e.deltaY)) * 0.0022))); store.set('z-zoom', cam.zoom); }, { passive: false });
initCursor({ el: cv, active: () => !!G && !G.over && !$('.panel'), onLost: () => { if (!G) return; G.arm = -1; pause(); } });
const KEY = { KeyQ: 0, KeyW: 1, KeyR: 2, KeyE: 2 }, LV = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 2 }, PK = { Digit7: 0, Digit8: 1, Digit9: 2, Numpad7: 0, Numpad8: 1, Numpad9: 2 };
addEventListener('keydown', e => {
  if (!G) return; const gc = $('#gc'); if (!gc || G.over) return;
  if (document.activeElement === gc) { if (e.code === 'Enter' || e.code === 'NumpadEnter') { const v = gc.value.trim(); if (v) send({ t: 'chat', text: v, team: !e.shiftKey && !gc.dataset.all }); gc.value = ''; gc.hidden = true; gc.blur(); } if (e.code === 'Escape') { gc.hidden = true; gc.blur(); } e.stopPropagation(); return; }
  if (e.metaKey) return; if (e.code === 'Tab') { e.preventDefault(); if (E.score.hidden) { E.score.hidden = false; const L = G.S.at(-1); if (L) table(L); } return; }
  if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); gc.hidden = false; gc.dataset.all = e.shiftKey ? '1' : ''; gc.placeholder = e.shiftKey ? 'Napiš všem' : 'Napiš týmu (Shift + Enter píše všem)'; gc.focus(); return; }
  G.keys[e.code] = 1; if (e.repeat) return; const L = G.S.at(-1);
  if (e.code in PK) return takePerk(PK[e.code]);
  if (e.code in LV) return send({ t: 'lvl', i: LV[e.code] });
  if (e.code in KEY) { return arm(KEY[e.code]); }
  if (e.code === 'KeyA') G.arm = 9; if (e.code === 'KeyS') { send({ t: 'stop' }); G.arm = -1; } if (e.code === 'KeyC') { setLock(!G.lock); toast(G.lock ? 'Kamera sleduje hrdinu.' : 'Volná kamera. Posouvá se myší k okraji, šipkami nebo přes minimapu.'); }
  if (e.code === 'Escape') { if (G.arm >= 0) G.arm = -1; else if ($('.panel')) $('.panel').remove(); else pause(); } if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { if (!G) return; delete G.keys[e.code]; if (e.code === 'Tab') E.score.hidden = true; });

// ───────── vykreslování
const ov = $('#ov'), octx = ov.getContext('2d'); const fit = () => { setQuality(gfx.q); const d = Math.min(devicePixelRatio, 2); ov.width = innerWidth * d; ov.height = innerHeight * d; }; addEventListener('resize', fit); fit();
let A = null, B = null, al = 0; const lerp = (k, id, x, z) => { const a = A?.ix[k].get(id), b = B?.ix[k].get(id); if (!a || !b) return [x, z]; return [a[1] + (b[1] - a[1]) * al, a[2] + (b[2] - a[2]) * al]; };
const aimG = new T.Group(); scene.add(aimG); let aimKey = '';
function aimDraw() {
  const i = G.arm; if (i < 0) { aimG.visible = false; aimKey = ''; return; } const o = G.H.get(G.id), h = HEROES[G.me.hero], a = i < 9 ? h.ab[i] : null; const key = `${i}`; const p = toGround(G.mx, G.my); if (!p) return; aimG.visible = true;
  if (key !== aimKey) { aimKey = key; aimG.clear(); const c = h.color; aimG.add(FX.ringMesh(a ? (a.aim === 'line' ? 1.4 : a.range) : h.range + 0.4, a ? c : '#ff6a5a', 0.55, 0.12)); if (a?.aim === 'line') { const g = new T.Group(), m = FX.ringMesh(1, '#ffffff', 0.34); m.geometry = new T.PlaneGeometry(a.range, a.w * 2); m.position.x = a.range / 2; const t = FX.ringMesh(1, '#ffffff', 0.85); t.geometry = new T.CircleGeometry(a.w * 1.3, 3); t.position.x = a.range; g.add(m, t); aimG.add(g); } else if (a) { const g = new T.Group(); g.add(FX.ringMesh(a.r || 1, '#ffffff', 0.9)); const f = FX.ringMesh(1, c, 0.3); f.geometry = new T.CircleGeometry(a.r || 1, 36); g.add(f); aimG.add(g); } }
  aimG.position.set(o.x, groundY(o.x, o.z) + 0.12, o.z); const g = aimG.children[1]; if (g) { const dx = p.x - o.x, dz = p.z - o.z; if (a.aim === 'line') g.rotation.y = -Math.atan2(dz, dx); else { const d = Math.hypot(dx, dz) || 1, k = Math.min(1, a.range / d); g.position.set(dx * k, 0, dz * k); } }
}
const starG = new T.OctahedronGeometry(0.14), starM = new T.MeshBasicMaterial({ color: '#ffe066' }), shG = new T.SphereGeometry(1.45, 16, 12), shM = new T.MeshBasicMaterial({ color: '#dfeaff', transparent: true, opacity: 0.26, depthWrite: false }), rtG = new T.ConeGeometry(0.12, 1.1, 4), rtM = new T.MeshLambertMaterial({ color: '#7a5a34' });
function status(o, f, shield) {
  const want = (k, on, make) => { if (on && !o[k]) { o[k] = make(); o.w.add(o[k]); } if (o[k]) o[k].visible = !!on; }; want('stars', f & 2, () => { const g = new T.Group(); for (let i = 0; i < 4; i++) { const m = new T.Mesh(starG, starM); m.position.set(Math.cos(i * 1.57) * 0.6, 3, Math.sin(i * 1.57) * 0.6); g.add(m); } return g; }); if (o.stars) o.stars.rotation.y = time.value * 5;
  want('roots', f & 4, () => { const g = new T.Group(); for (let i = 0; i < 7; i++) { const m = new T.Mesh(rtG, rtM), a = i * 0.9; m.position.set(Math.cos(a) * 0.75, 0.45, Math.sin(a) * 0.75); m.rotation.set(-Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5); g.add(m); } return g; }); want('sh', shield > 0 || f & 32, () => { const m = new T.Mesh(shG, shM); m.position.y = 1.35; return m; });
}
function heroes(dt) {
  for (const [id, o] of G.H) {
    const e = B.ix.h.get(id), a = A.ix.h.get(id); if (!e) continue; if (e[9] & 512) { o.hid = 1; o.w.visible = false; o.tp = -1; o.die = 0; continue; } o.hid = 0; const dead = e[15] > 0; let x = e[1], z = e[2]; if (a && a[16] === e[16] && !(a[9] & 512)) [x, z] = lerp('h', id, x, z);
    if (e[16] !== o.tp && o.tp >= 0) o.face = e[8]; o.tp = e[16]; o.x = x; o.z = z; o.w.position.set(x, groundY(x, z), z); const f = e[9];
    let d = e[8] - (o.face ?? e[8]); d = Math.atan2(Math.sin(d), Math.cos(d)); o.face = (o.face ?? e[8]) + d * Math.min(1, dt * 14); o.g.rotation.y = Math.PI / 2 - o.face;
    const mv = (f & 1) && !dead ? 1 : 0; o.walk += dt * mv * 8.6; o.mv = (o.mv || 0) + (mv - (o.mv || 0)) * Math.min(1, dt * 9); o.swing = Math.max(0, (o.swing || 0) - dt); o.cast = Math.max(0, (o.cast || 0) - dt);
    o.die = Math.max(0, Math.min(1, (o.die || 0) + (dead ? dt * 2.2 : -9))); o.g.rotation.order = 'YXZ'; o.g.rotation.x = -o.die * o.die * 1.45; o.g.position.y = o.die * 0.22; o.w.visible = !dead || e[15] > 0 && (o.vis = (o.vis || 0) + dt) < 2.5; if (!dead) o.vis = 0; o.ring.visible = !dead; const near = Math.abs(x - cam.x) < 36 && Math.abs(z - cam.z) < 34; if (!near) o.w.visible = false; else if (o.w.visible) o.m.update(dt, { t: time.value + id, walk: o.walk, mv: o.mv, swing: o.swing ? 1 - o.swing / 0.42 : 0, cast: o.cast ? 1 - o.cast / 0.5 : 0, stun: f & 2 && !dead, dead: o.die }); status(o, dead ? 0 : f, e[10]);
    if (f & 8 && Math.random() < dt * 12) FX.puff(x, 0.2, z, { c: '#9fdcff', spread: 0.8, size: 0.35, vy: 1 }); if (f & 16 && mv && Math.random() < dt * 25) FX.puff(x, 0.5, z, { c: '#e8fff6', spread: 0.5, size: 0.35, life: 0.35 }); if (f & 64 && Math.random() < dt * 25) FX.puff(x, 0.8, z, { c: FX.PAL.fire, spread: 0.6, size: 0.45, vy: 2.5, life: 0.4 }); if (f & 128 && Math.random() < dt * 25) FX.puff(x, 1.4, z, { c: '#ffe07a', spread: 0.6, size: 0.3, vy: 2 });
  }
}
function creeps(dt) {
  for (const e of B.c) { let o = G.C.get(e[0]); if (!o) { const bk = e[7], q = bk ? bossModel(bk) : creepModel(e[4] & 1, TEAMS[e[4] >> 1].color), w = new T.Group(); w.add(q.g); if (e[4] >> 1 !== G.team) { w.add((bk ? bossRing : creepRing).clone()); } else if (bk) w.add(FX.ringMesh(2.2, TEAMS[G.team].color, 0.85, 0.2)); if (bk && e[4] < 4) q.g.scale.setScalar(0.8); scene.add(w); o = { m: w, w, g: q.g, q, boss: bk, team: e[4] >> 1, k: e[4], walk: Math.random() * 6 }; G.C.set(e[0], o); } const [x, z] = lerp('c', e[0], e[1], e[2]), dx = x - (o.x ?? x), dz = z - (o.z ?? z); if (Math.hypot(dx, dz) > 0.008) o.want = Math.atan2(dz, dx); o.x = x; o.z = z; o.hp = e[3]; o.m.position.set(x, groundY(x, z), z); let d = (o.want ?? (o.team ? 2.36 : -0.78)) - (o.face ?? 0); d = Math.atan2(Math.sin(d), Math.cos(d)); o.face = (o.face ?? 0) + d * Math.min(1, dt * 9); o.g.rotation.y = Math.PI / 2 - o.face; const mv = e[5] & 1; o.walk += dt * 9.5 * mv; o.mv = (o.mv || 0) + (mv - (o.mv || 0)) * Math.min(1, dt * 9); o.swing = Math.max(0, (o.swing || 0) - dt); o.m.visible = Math.abs(x - cam.x) < 34 && z - cam.z < 17 && z - cam.z > -30; if (!o.m.visible) continue; o.q.update(dt, { t: time.value + e[0], walk: o.walk, mv: o.mv, swing: o.swing ? 1 - o.swing / 0.42 : 0, cast: 0, stun: e[5] & 2, dead: 0 }); status(o, e[5], 0); }
  for (const [id, o] of G.C) if (!B.ix.c.has(id)) { scene.remove(o.m); o.q.dispose(); G.C.delete(id); }
}
function overlay(dt) {
  const d = Math.min(devicePixelRatio, 2), c = octx; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight); c.textAlign = 'center'; const tg = target(), hv = G.hov, mine = B.ix.h.get(G.id); const hitDmg = HEROES[G.me.hero].dmg[0] + HEROES[G.me.hero].dmg[1] * (mine[7] - 1);
  const bar = (x, y, w, h, f, col, sh = 0) => { c.fillStyle = '#08120fdd'; c.fillRect(x - w / 2 - 1.5, y - 1.5, w + 3, h + 3); c.fillStyle = col; c.fillRect(x - w / 2, y, w * Math.max(0, f), h); if (sh) { c.fillStyle = '#e8eef5'; c.fillRect(x - w / 2, y, w * Math.min(1, sh), Math.max(2, h * 0.4)); } };
  const mark = (x, y, s) => { c.beginPath(); c.moveTo(x - s, y - s * 1.1); c.lineTo(x, y - s * 0.65); c.lineTo(x + s, y - s * 1.1); c.lineTo(x, y); c.closePath(); c.lineWidth = 3; c.strokeStyle = '#08120f'; c.stroke(); c.fillStyle = FOE; c.fill(); };
  // zlatá šipka nad cílem a popisek toho, na co míříš
  const aimAt = (x, y, s) => { y -= 3 + Math.abs(Math.sin(performance.now() / 190)) * 6; c.beginPath(); c.moveTo(x - s, y - s * 1.15); c.lineTo(x + s, y - s * 1.15); c.lineTo(x, y); c.closePath(); c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = '#08120f'; c.stroke(); c.fillStyle = '#ffc83d'; c.fill(); };
  const label = (x, y, s, col = '#ffffff') => { c.font = '700 15px "Alegreya Sans"'; c.lineWidth = 4; c.strokeStyle = '#08120fdd'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); };
  const far = o => (!mine[15] && !inReach(o) ? ', mimo dosah' : '');
  for (const e of B.c) { const o = G.C.get(e[0]), p = toScreen(o.x, o.boss ? (o.boss === 'san' ? 6 : 8) : 2.35, o.z); if (p.x < -40 || p.x > innerWidth + 40 || p.y < -20 || p.y > innerHeight + 20) continue; const foe = o.team !== G.team, last = foe && e[3] / 100 * e[6] <= hitDmg; if (o.boss) { bar(p.x, p.y, 150, 11, e[3] / 100, foe ? '#e0503c' : '#7fd14f'); c.font = '700 17px "Alegreya Sans"'; c.lineWidth = 4; c.strokeStyle = '#08120fcc'; c.strokeText(MONSTERS[o.boss].name, p.x, p.y - 7); c.fillStyle = foe ? '#ffa396' : '#d9f7c0'; c.fillText(MONSTERS[o.boss].name, p.x, p.y - 7); } else if (foe || e[3] < 100) { const T1 = foe && e[0] === tg, H1 = foe && e[0] === hv, w = T1 || H1 ? 54 : 36, h = T1 || H1 ? 7 : 4; if (T1 || H1) { c.fillStyle = T1 ? '#ffc83d' : '#ffffff'; c.fillRect(p.x - w / 2 - 3.5, p.y - 3.5, w + 7, h + 7); } bar(p.x, p.y, w, h, e[3] / 100, foe ? (last ? '#fff2c4' : '#e0503c') : '#76a95a'); if (H1) label(p.x, p.y + 23, `${e[4] & 1 ? 'Střelec' : 'Pěšák'} ${Math.ceil(e[3] / 100 * e[6])}${far(o)}`); }
    if (foe && e[0] === tg) aimAt(p.x, p.y - (o.boss ? 24 : 4), o.boss ? 13 : 10); }
  for (const s of structs.values()) { if (s.hp <= 0 || s.lane < 0) continue; const p = toScreen(s.x, 8, s.z); if (p.x < -100 || p.x > innerWidth + 100 || p.y < -40 || p.y > innerHeight + 40) continue; bar(p.x, p.y, 110, 8, s.hp / s.mhp, s.team === G.team ? '#76a95a' : '#d9543f'); if (s.team !== G.team) { if (s.id === tg || structs.get(tg) === s) aimAt(p.x, p.y - 4, 14); else mark(p.x, p.y - 5, 10); if (structs.get(hv) === s) label(p.x, p.y + 25, `Věž ${Math.ceil(s.hp)}${far(s)}`); } }
  for (const e of B.h) { if (e[15] || e[9] & 512) continue; const o = G.H.get(e[0]), r = o.r, p = toScreen(o.x, 3.7, o.z); if (p.x < -80 || p.x > innerWidth + 80) continue; const me = e[0] === G.id, foe = r.team !== G.team, w = 84; bar(p.x, p.y, w, 9, e[3] / e[4], me ? '#7fd14f' : foe ? '#e0503c' : '#5fae8a', e[10] / e[4]); c.fillStyle = '#08120f88'; for (let i = 250; i < e[4]; i += 250) c.fillRect(p.x - w / 2 + w * i / e[4], p.y, 1, 9); if (!foe) bar(p.x, p.y + 11, w, 3, e[5] / e[6], '#4a9fe0'); if (e[17]) { const X = p.x + w / 2 + 12, Y = p.y + 4.5; c.beginPath(); c.moveTo(X, Y - 9); c.lineTo(X + 8, Y); c.lineTo(X, Y + 9); c.lineTo(X - 8, Y); c.closePath(); c.lineWidth = 3; c.strokeStyle = '#08120f'; c.stroke(); c.fillStyle = ELC[e[17] - 1]; c.fill(); } c.fillStyle = TEAMS[r.team].color; c.fillRect(p.x - w / 2 - 21, p.y - 3, 18, 16); c.font = '800 14px "Alegreya Sans"'; c.fillStyle = '#10211d'; c.fillText(e[7], p.x - w / 2 - 12, p.y + 10); c.font = '700 14px "Alegreya Sans"'; c.lineWidth = 3; c.strokeStyle = '#08120fcc'; c.strokeText(r.name, p.x, p.y - 6); if (foe) { mark(p.x, p.y - (e[9] & 2 ? 36 : 21), 9); c.lineWidth = 3; c.strokeStyle = '#08120fcc'; } c.fillStyle = foe ? '#ffa396' : '#fff'; c.fillText(r.name, p.x, p.y - 6); if (e[9] & 2) { c.fillStyle = '#ffe066'; c.strokeText('omráčen', p.x, p.y - 21); c.fillText('omráčen', p.x, p.y - 21); } }
  if (B.e && B.e[0] === 'bourka') { // déšť jako šikmé čáry přes obraz
    c.beginPath(); const t = performance.now() / 1000; for (let i = 0; i < 130; i++) { const v = 900 + i % 7 * 90, x = (i * 97.3 + Math.floor(t * v / (innerHeight + 60) + i * 0.37) * 211) % innerWidth, y = (t * v + i * 0.37 * (innerHeight + 60)) % (innerHeight + 60) - 30; c.moveTo(x, y); c.lineTo(x - 4, y + 22); } c.lineWidth = 1.2; c.strokeStyle = '#bcd0ec55'; c.stroke();
  }
  for (const [id, b] of G.talk) {
    const o = G.H.get(id), e = B.ix.h.get(id); if (performance.now() > b.t || !o || o.hid || e[15]) { G.talk.delete(id); continue; } const p = toScreen(o.x, 3.7, o.z); c.font = '500 16px "Alegreya Sans"'; const w = c.measureText(b.s).width + 22, y = p.y - 76;
    c.fillStyle = '#efe7d2'; c.beginPath(); c.roundRect(p.x - w / 2, y, w, 30, 8); c.moveTo(p.x - 7, y + 30); c.lineTo(p.x + 7, y + 30); c.lineTo(p.x, y + 39); c.fill(); c.fillStyle = '#1c2a22'; c.fillText(b.s, p.x, y + 20);
  }
  G.dmg = G.dmg.filter(q => { q.t += dt; if (q.t > 0.95) return false; const p = toScreen(q.x, q.y + Math.max(0, q.t) * 2.2, q.z); c.globalAlpha = Math.min(1, (0.95 - q.t) * 3); c.font = `800 ${q.big ? 30 : 20}px "Alegreya Sans"`; c.lineWidth = 4; c.strokeStyle = '#08120fcc'; c.strokeText(q.v, p.x, p.y); c.fillStyle = q.c; c.fillText(q.v, p.x, p.y); return true; }); c.globalAlpha = 1;
}
const ELC = Object.values(ELEMENTS).map(e => e.color);
const bossIcon = (c, x, y, col) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 7 : 16; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fillStyle = col; c.lineWidth = 4; c.strokeStyle = '#08120f'; c.stroke(); c.fill(); };
let mt = 0; function minimap() {
  if (performance.now() < mt) return; mt = performance.now() + 66; const c = E.mm, k = 440 / M.S; c.drawImage(mm, 0, 0); const nk = nightAt(B.n, G.mode.phase); if (nk) { c.fillStyle = `rgba(10,20,52,${nk * 0.5})`; c.fillRect(0, 0, 440, 440); } for (const s of structs.values()) { c.fillStyle = s.hp > 0 ? TEAMS[s.team].color : '#39453f'; const r = s.lane < 0 ? 17 : 10; const foe = s.hp > 0 && s.team !== G.team; c.strokeStyle = foe ? FOE : '#08120f'; c.lineWidth = foe ? 5 : 3; c.beginPath(); c.moveTo(s.x * k, s.z * k - r * 1.2); c.lineTo(s.x * k + r, s.z * k); c.lineTo(s.x * k, s.z * k + r * 1.2); c.lineTo(s.x * k - r, s.z * k); c.closePath(); c.stroke(); c.fill(); }
  for (const [, x, z] of B.w) { c.fillStyle = '#d8ff8a'; c.beginPath(); c.arc(x * k, z * k, 5, 0, 7); c.fill(); } if (B.mo) bossIcon(c, B.mo[1] * k, B.mo[2] * k, MONSTERS[B.mo[0]].color);
  for (const e of B.c) { if (e[4] > 3) continue; if (e[7]) { bossIcon(c, e[1] * k, e[2] * k, e[4] >> 1 === G.team ? '#9be06a' : FOE); continue; } c.fillStyle = e[4] >> 1 !== G.team ? '#ff8172' : e[4] > 1 ? '#c4aefc' : '#ffd27a'; c.fillRect(e[1] * k - 3, e[2] * k - 3, 6, 6); } for (const e of B.h) { if (e[15] || e[9] & 512) continue; const me = e[0] === G.id; const t = G.R.get(e[0]).team, x = e[1] * k, y = e[2] * k; c.beginPath(); if (t !== G.team) { c.moveTo(x - 12, y - 9); c.lineTo(x + 12, y - 9); c.lineTo(x, y + 12); c.closePath(); c.fillStyle = FOE; } else { c.arc(x, y, me ? 11 : 9, 0, 7); c.fillStyle = TEAMS[t].color; } c.lineWidth = me ? 4 : 2.5; c.strokeStyle = me ? '#fff' : '#08120f'; c.fill(); c.stroke(); }
  c.strokeStyle = '#ffffffcc'; c.lineWidth = 2; c.beginPath(); [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].forEach(([x, y], i) => { const p = toGround(x, y); if (p) c[i ? 'lineTo' : 'moveTo'](p.x * k, p.z * k); }); c.closePath(); c.stroke();
}
const lights = () => { const l = []; for (const [id, s] of structs) if (s.hp > 0) l.push([id, s.x, s.z, s.lane < 0 ? 13 : 9, TEAMS[s.team].color, 0.5]); const me = G.H.get(G.id); if (me && !B.ix.h.get(G.id)[15]) l.push(['me', me.x, me.z, 7, '#ffd9a0', 0.32]); return l; };
// odkud tvůj tým v noci vidí (stejná čísla používá server)
const eyes = () => { const l = [], sova = G.S.at(-1)?.me.pk.includes('sova'); for (const e of B.h) { const r = G.R.get(e[0]); if (r.team === G.team && !e[15]) l.push([e[1], e[2], 14 + (HEROES[r.hero].dn?.sight || 0) + (e[0] === G.id && sova ? 6 : 0)]); } for (const e of B.c) if (e[4] >> 1 === G.team) l.push([e[1], e[2], 8]); for (const s of structs.values()) if (s.team === G.team && s.hp > 0) l.push([s.x, s.z, 16]); return l; };
let lt = performance.now(), demo = 0;
export function frame(now) {
  const dt = Math.min(0.1, Math.max(0.001, (now - lt) / 1000)); lt = now; time.value += dt;
  if (G && G.S.length > 1) {
    const t = now / 1000 + G.off - DELAY; let i = G.S.length - 1; while (i > 1 && G.S[i - 1].n > t) i--; A = G.S[i - 1]; B = G.S[i]; al = Math.max(0, Math.min(1.15, (t - A.n) / (B.n - A.n || 1)));
    heroes(dt); creeps(dt); const me = G.H.get(G.id);
    if (!G.over) { const dead = B.ix.h.get(G.id)[15] > 0; if ((G.lock && !dead) || G.keys.Space) { const k = 1 - Math.exp(-dt * 12); cam.x += (me.x - cam.x) * k; cam.z += (me.z + 1 - cam.z) * k; } else if (!G.keys.Space) panCam(dt); else G.vx = G.vz = 0; }
    if (G.hold && now > G.hold) { G.hold = now + 130; order(false); }
  } else if (!G) { demo += dt * 0.022; cam.zoom = 0.86; const k = 0.5 + 0.34 * Math.sin(demo * 3); cam.x = 24 + 84 * k; cam.z = 104 - 84 * k + 4; }
  for (const s of structs.values()) { s.gem.rotation.y += dt * 0.8; s.gem.position.y = s.top + Math.sin(now / 700 + s.x) * 0.16; if (s.dome) s.dome.visible = s.hp > 0 && [...structs.values()].some(q => q.team === s.team && q.lane >= 0 && q.hp > 0); if (s.hp <= 0 && G) { s.down = Math.min(1, (s.down || 0) + dt * 0.9); s.gem.visible = false; s.base.position.y = -s.down * (s.lane < 0 ? 3.4 : 4.6); s.base.rotation.z = s.down * 0.12; } }
  const night = G && B ? nightAt(B.n, G.mode.phase) : 0; setNight(night); setVision(night, night > 0.01 ? eyes() : [], now); setFlood(!!(G && B?.e && B.e[0] === 'povoden'), dt);
  aim(dt); if (G && B) { FX.sync(B, lerp, dt); FX.extras(B, dt); FX.ambient(night, dt, lights()); aimDraw(); } else aimG.visible = false; pointer(dt); FX.step(dt); setTime(time.value); adapt(now); render(); if (G && B && G.S.length > 1) { overlay(dt); minimap(); }
}
// nepřítel pod kurzorem: červený kruh pod ním a kurzor s mečem
// Značky: bílá závorka = na koho míříš, zlatá = na koho tvůj hrdina útočí.
function brackets(col) { const m = FX.ringMesh(0.02, col, 1, 0.01), g = new T.Group(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; m.add(new T.Mesh(new T.RingGeometry(0.9, 1.08, 14, 1, a, 0.95), m.material)); } m.children.forEach(k => { k.renderOrder = 4; }); g.add(m); g.visible = false; scene.add(g); return g; }
const hovG = brackets('#ffffff'), tgtG = brackets('#ffc83d'), unitOf = id => id && (G.H.get(id) || G.C.get(id) || structs.get(id));
const target = () => (G.want && performance.now() < G.want.t ? G.want.id : G.S.at(-1).me.at);
const inReach = o => { const h = G.H.get(G.id); return Math.hypot(o.x - h.x, o.z - h.z) <= HEROES[G.me.hero].range + 0.4 + (structs.has(o.id) || o.lane !== undefined ? 1.8 : o.boss ? 1.5 : 0.6); };
function place(g, id, o, k, spin) { g.visible = !!o && !o.hid && o.x !== undefined; if (!g.visible) return; g.position.set(o.x, groundY(o.x, o.z) + 0.1, o.z); g.scale.setScalar(k * (structs.has(id) ? 2.9 : o.boss ? 2.7 : G.H.has(id) ? 1.45 : 0.95)); g.rotation.y += spin; }
function pointer(dt) {
  const play = G && !G.over && G.S.length > 1 && B, id = play && !G.onHud && !G.drag && !$('.panel') && !G.walk && !(G.arm >= 0 && G.arm < 9) ? foeAt(G.mx, G.my) : null, o = play && unitOf(id), tid = play ? target() : 0, dead = play && B.ix.h.get(G.id)[15] > 0, t = play && !dead && unitOf(tid);
  if (G) G.hov = id; place(hovG, id, id !== tid || !t ? o : null, 1, 0); place(tgtG, tid, t && !(t.hp <= 0) ? t : null, 1 + Math.sin(performance.now() / 140) * 0.06, dt * 1.8);
  // dosah útoku se ukáže, jen když je cíl pod kurzorem moc daleko
  if (play) { const h = G.H.get(G.id); if (!h.reach) h.w.add(h.reach = FX.ringMesh(HEROES[G.me.hero].range + 1, '#ffffff', 0.4, 0.08)); h.reach.visible = !!o && !dead && !inReach(o); }
  setCursor(!play || G.onHud ? 'arrow' : G.arm === 9 ? 'amove' : G.arm >= 0 ? 'aim' : id ? 'atk' : 'arrow'); tickCursor();
}
const loop = t => { if (!window.__stop) frame(performance.now()); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
if (new URLSearchParams(location.search).has('test')) window.__z = { gfx, groundY, get G() { return G; }, get B() { return B; }, cam, frame, send, get room() { return room; }, toScreen, structs, FX, renderer, foeAt, camera, T };
LOADER.remove(); screen(); connect(location.host);
