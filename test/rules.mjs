// Kontrola pravidel hry a síťového lobby.
import { WebSocket } from 'ws'; import { startServer } from '../server/server.js'; import { Game } from '../server/sim.js'; import * as M from '../shared/map.js'; import { HERO_IDS, HEROES, canRank, MATCH_TIME, PHASE_TIME, isNight, nightAt, COMBOS, PERKS } from '../shared/data.js';
let bad = 0; const ok = (c, n) => { console.log(c ? '  ok ' : 'CHYBA', n); if (!c) bad++; }, wait = ms => new Promise(r => setTimeout(r, ms));
ok(HERO_IDS.length === 12 && ['fire', 'water', 'earth', 'air'].every(e => HERO_IDS.filter(h => HEROES[h].el === e).length === 3), '12 hrdinů, 3 od každého živlu');
const mk = bot => new Game([0, 1].flatMap(t => HERO_IDS.slice(t * 5, t * 5 + 5).map(hero => ({ team: t, hero, name: hero, bot }))));
{ // zápas končí pádem poslední věže
  const g = mk(false), h = g.heroes[0], core = g.structs.find(s => s.team === 1 && s.lane < 0), tw = g.structs.filter(s => s.team === 1 && s.lane >= 0); ok(tw.length === 3 && g.structs.length === 8, '3 linky, 1 věž na linku a tým, 1 srdce na tým');
  for (const t of tw) { g.damage(h, core, 1e6, 'atk'); ok(core.hp === core.mhp && !g.over, `stojí ještě ${g.towersLeft(1)} věže: srdce nejde zranit a hraje se dál`); g.damage(h, t, 1e6, 'atk'); }
  ok(g.over?.winner === 0 && g.over.why === 'towers', 'pádem poslední věže zápas končí');
}
{ // časový limit
  const late = f => { const g = mk(false); g.wave = 1e9; f(g); g.time = MATCH_TIME - 0.05; g.step(1 / 40); const early = !!g.over; g.step(1 / 40); g.step(1 / 40); return !early && g.over?.why === 'time' && g.over.time === MATCH_TIME ? g.over.winner : null; };
  const tower = (g, t) => g.structs.find(s => s.team === t && s.lane === 0);
  ok(MATCH_TIME === 1260 && late(() => {}) === -1, 'po 21 minutách konec, při úplné shodě remíza');
  ok(late(g => { g.score = [0, 9]; tower(g, 1).hp = 0; }) === 0, 'po limitu rozhodují nejdřív věže');
  ok(late(g => { g.score = [3, 4]; tower(g, 1).hp = 10; }) === 1, 'při stejném počtu věží rozhodují zabití');
  ok(late(g => { tower(g, 0).hp = 10; }) === 1, 'pak rozhoduje zdraví věží');
}
ok(PHASE_TIME === 180 && !isNight(179) && isNight(180) && isNight(359) && !isNight(360), 'den a noc se střídají po 3 minutách');
ok(nightAt(0) === 0 && nightAt(180) === 0 && nightAt(200) === 1 && nightAt(360) === 1 && nightAt(380) === 0, 'světlo přechází plynule');
{ const g = mk(false), h = g.heroes[0]; g.gain(h, 1e6); ok(h.lvl === 10 && h.points === 10, 'nejvyšší level je 10'); for (let k = 0; k < 20; k++) for (const i of [2, 0, 1]) g.cmd(h, { t: 'lvl', i }); ok(h.points === 0 && h.ranks.join() === '4,4,2', '10 bodů přesně vystačí na všechny schopnosti'); ok(!canRank(4, [2, 2, 0], 2) && canRank(5, [2, 2, 0], 2), 'primární schopnost od levelu 5'); }
{ // dva druhy hrdinů a konec pronásledování
  ok(HERO_IDS.every(h => HEROES[h].range === (HEROES[h].shot ? 9 : 2.4)), 'hrdinové útočí jen na blízko, nebo na dálku');
  for (const night of [false, true]) { const g = mk(false), a = g.heroes[0], b = g.heroes[5]; g.wave = g.bossAt = g.eventAt = 1e9; g.time = night ? 185 : 5; for (const h of g.heroes) { h.x = 20; h.z = 100; } a.x = 62; a.z = 66; b.x = 70; b.z = 60; b.d = { ...b.d, speed: 9 }; a.hp = a.mhp = b.hp = b.mhp = 1e6;
    g.cmd(a, { t: 'atk', id: b.id }); g.goto(b, 105, 110); for (let i = 0; i < 280; i++) g.step(0.05); ok(!a.order && Math.hypot(a.x - 62, a.z - 66) < 20, `utíkajícího nepřítele hrdina nehoní přes celou mapu (${night ? 'noc' : 'den'})`); }
}
{ // respawn
  let n = 0, side = 0, foe = 0, fight = 0, blk = 0; const xs = new Set();
  for (let q = 0; q < 8 && n < 40; q++) for (const g = mk(true); n < 400 && g.time < 1500 && !g.over;) { const dead = g.heroes.filter(h => h.hp <= 0); g.step(1 / 30); for (const h of dead) if (h.hp > 0) { n++; xs.add(`${h.x | 0},${h.z | 0}`); if (M.sideOf(h.x, h.z) !== h.team) side++; if (M.blocked(h.x, h.z)) blk++; if (g.heroes.some(e => e.team !== h.team && e.hp > 0 && Math.hypot(e.x - h.x, e.z - h.z) < 22)) foe++; if (g.fights.some(f => Math.hypot(f.x - h.x, f.z - h.z) < 18)) fight++; } g.ev.length = 0; }
  ok(n > 10 && !side && !blk, `${n} respawnů, všechny na vlastní půlce a na volném místě`); ok(!foe && !fight, `žádný respawn u nepřítele ani do boje (${foe}/${fight})`); ok(xs.size > n * 0.8, 'místa jsou náhodná');
}
{ // každá schopnost něco udělá a nespadne
  let dead = []; for (const id of HERO_IDS) for (let i = 0; i < 3; i++) { const g = new Game([{ team: 0, hero: id, name: 'a' }, { team: 0, hero: 'rarach', name: 'p' }, { team: 1, hero: 'rusalka', name: 'b' }]), [h, p, e] = g.heroes; g.wave = 1e9; h.ranks = [4, 4, 2]; h.mp = h.mmp = 900; e.mhp = e.hp = 5000; p.hp = 100; h.x = 62; h.z = 66; e.x = 64.5; e.z = 63.5; p.x = 61; p.z = 66; e.stun = 0; const sh0 = h.sh, a = HEROES[id].ab[i]; if (!g.cast(h, i, e.x, e.z)) dead.push(id + i + ' nesesláno'); const p0 = [h.x, h.z], haste = h.rush > 0 || h.haste > 0 || h.sh > 0; const h0 = 100; let healed = false; for (let k = 0; k < 200; k++) { g.step(1 / 40); if (p.hp > h0 + 60 || p.sh > 0) healed = true; } const hurt = e.hp < 4990; if (!(hurt || haste || healed)) dead.push(id + i); g.snapshot(); }
  ok(!dead.length, `všech 36 kouzel funguje ${dead}`);
}
// lobby po síti
const s = await startServer({ port: 0, dir: 'dist/client', host: '127.0.0.1' }); const C = [];
const at = (u, x, z) => { u.x = x; u.z = z; }, quiet = g => { g.wave = g.bossAt = g.eventAt = 1e9; return g; }, vs = (a, b, e = 'permonik') => quiet(new Game([{ team: 0, hero: a, name: 'a' }, { team: 0, hero: b, name: 'b' }, { team: 1, hero: e, name: 'c' }]));
{ // noc a viditelnost
  const g = quiet(mk(false)), row = (g, t, h) => JSON.parse(`{${g.snapshot(t)}}`).h.find(q => q[0] === h.id); g.heroes.forEach(h => at(h, h.team ? 100 : 20, h.team ? 20 : 100)); const e = g.heroes[5];
  ok(g.visible(0, e) && row(g, 0, e)[1] === e.x, 've dne je soupeř vidět i z dálky'); g.time = 200; g.step(1 / 40); const r = row(g, 0, e);
  ok(!g.visible(0, e) && r[9] & 512 && r[1] === 0 && r[2] === 0 && r[3] === 1, 'v noci server vzdáleného soupeře skryje, ani polohu neposílá'); ok(row(g, 1, e)[1] !== 0 && !(row(g, 1, e)[9] & 512), 'vlastní tým ho vidí');
  at(g.heroes[0], e.x - 6, e.z); g.step(1 / 40); ok(g.visible(0, e), 'zblízka je vidět i v noci'); at(g.heroes[0], e.x - 20, e.z); g.step(1 / 40); const far = g.visible(0, e); e.shown = g.time + 1; ok(!far && g.visible(0, e), 'kdo zaútočí, na chvíli se prozradí');
  e.shown = 0; g.cmd(g.heroes[0], { t: 'atk', id: e.id }); ok(g.heroes[0].order?.id !== e.id, 'na skrytého soupeře nejde zaútočit'); ok(!g.eventFor(0, ['cast', e.id]) && g.eventFor(1, ['cast', e.id]), 'kouzlo skrytého soupeře se neprozradí');
}
{ // kombinace živlů
  const by = { fire: 'rarach', water: 'vodnik', earth: 'krakonos', air: 'meluzina' }; let bad = [];
  for (const [k, c] of Object.entries(COMBOS)) { const g = vs(by[c.els[0]], by[c.els[1]]), [a, b, e] = g.heroes; at(a, 60, 66); at(b, 61, 66); at(e, 62, 64); e.mhp = e.hp = 9000; g.mark(a, e); const h0 = e.hp; g.mark(b, e); const f = g.fields[0]; if (e.hp >= h0 || !g.ev.some(q => q[0] === 'combo' && q[1] === k) || !!c.dur !== !!f || (c.stun && e.stun <= g.time)) bad.push(k); for (let i = 0; i < 20; i++) g.step(1 / 40); if ((c.slow && !(e.slow > g.time)) || (c.blind && !(e.blind > g.time))) bad.push(k + ' pole'); }
  ok(!bad.length, `všech ${Object.keys(COMBOS).length} kombinací živlů funguje ${bad}`); const g = vs('rarach', 'svetlonos'), [a, b, e] = g.heroes; g.mark(a, e); g.mark(a, e); g.mark(b, e); ok(!g.ev.some(q => q[0] === 'combo'), 'stejný živel ani jeden hráč sám kombinaci neudělá');
  g.ev = []; const g2 = vs('rarach', 'vodnik'); g2.mark(g2.heroes[0], g2.heroes[2]); g2.time += 4; g2.mark(g2.heroes[1], g2.heroes[2]); ok(!g2.ev.some(q => q[0] === 'combo'), 'po 3,5 sekundy už se živly nespojí');
}
{ // příšera
  const g = quiet(mk(false)); g.bossAt = 0; g.step(1 / 40); const m = g.boss, h = g.heroes[0]; ok(m?.kind === 'san' && M.inRiver(m.x, m.z), 've dne vyleze z řeky saň'); at(h, m.x + 4, m.z + 3); h.mhp = h.hp = 5000; g.cmd(h, { t: 'atk', id: m.id }); for (let i = 0; i < 200; i++) g.step(1 / 40); ok(m.hp < m.mhp && h.hp < 5000, 'jde s ní bojovat a brání se');
  g.damage(h, m, 1e6, 'atk'); const al = [...g.units.values()].find(u => u.boss); ok(!g.boss && al?.team === 0 && g.bossAt > g.time + 60, 'poražená příšera se přidá k vítězům'); al.dmg = 5000; let n = 0; g.heroes.forEach(h => { h.mhp = h.hp = 1e6; at(h, 5, 120); }); while (g.towersLeft(1) === 3 && n++ < 8000) g.step(1 / 40); ok(g.towersLeft(1) < 3, 'a dojde zbořit věž'); const n2 = quiet(mk(false)); n2.time = 200; n2.bossAt = 0; n2.step(1 / 40); ok(n2.boss?.kind === 'cernobog', 'v noci povstane Černobog');
}
{ // vylepšení
  const g = quiet(mk(false)), h = g.heroes[0]; g.gain(h, 1e6); ok(h.owed === 3 && h.offer.length === 3 && new Set(h.offer).size === 3, 'na 3., 6. a 9. levelu čeká výběr ze tří'); for (const i of [-1, 9, 'x', null, '0', 0.5]) g.cmd(h, { t: 'perk', i }); ok(h.pk.size === 0, 'nesmyslná volba nic nedá'); for (let k = 0; k < 5; k++) g.cmd(h, { t: 'perk', i: 0 }); ok(h.pk.size === 3 && !h.offer, 'vybrat jde právě třikrát');
  let bad = []; for (const id of HERO_IDS) for (const [n, p] of Object.entries(PERKS)) for (const s of p.slot ? [0, 1].filter(i => p.slot(HEROES[id].ab[i])) : ['']) { const g = vs(id, 'rusalka'), [h, , e] = g.heroes; try { h.offer = [p.slot ? `${n}:${s}` : n]; h.owed = 1; g.cmd(h, { t: 'perk', i: 0 }); at(h, 62, 66); at(e, 64, 64); h.ranks = [4, 4, 2]; h.mp = 900; e.mhp = e.hp = 5000; for (const i of [0, 1, 2]) { g.cmd(h, { t: 'cast', i, x: 64, z: 64 }); for (let k = 0; k < 30; k++) g.step(1 / 40); } g.damage(e, h, h.mhp * 0.8, 'atk'); if (!Number.isFinite(h.hp) || !Number.isFinite(e.hp) || h.pk.size !== 1) bad.push(`${id} ${n}`); } catch (x) { bad.push(`${id} ${n} ${x.message}`); } }
  ok(!bad.length, `všechna vylepšení fungují u všech hrdinů ${bad}`); const t = vs('rarach', 'rusalka'), r = t.heroes[0], s = r.ab.findIndex(a => a.k === 'bolt'); if (s >= 0) { r.offer = [`troj:${s}`]; r.owed = 1; t.takePerk(r, 0); r.ranks = [4, 4, 2]; r.mp = 900; t.cast(r, s, r.x + 9, r.z); ok(t.bolts.length === 3 && !HEROES.rarach.ab[s].split, 'střela se rozdělí na tři a jen tomu hráči'); }
}
{ const g = vs('rarach', 'vodnik'), [h, , e] = g.heroes; h.pk.add('upir'); g.damage(e, h, 1e6, 'atk'); g.damage(h, e, 100, 'burn'); ok(h.hp <= 0, 'léčení neoživí mrtvého hrdinu'); }
{ // události
  const g = quiet(mk(false)), h = g.heroes[0]; at(h, 64, 64); g.event = { kind: 'povoden', end: g.time + 5, next: 1e9 }; const w = g.speed(h); g.event = null; ok(w !== g.speed(h), 'povodeň mění rychlost v řece');
  h.hp = 50; g.wisps = [{ id: 9999, x: 64, z: 64, ph: 0 }]; g.event = { kind: 'bludicky', end: g.time + 5, next: 1e9 }; g.step(1 / 40); ok(h.hp > 80 && !g.wisps.length, 'bludička léčí a zmizí'); h.hp = 400; h.prot = 0; const h0 = h.hp; g.event = null; g.fields.push({ id: 9998, kind: 'blesk', x: h.x, z: h.z, r: 3, team: 2, src: { id: 0, k: 'n', team: 2, hp: 1, x: 0, z: 0 }, at: g.time + 0.5, end: g.time + 1, dmg: 100 }); g.step(1 / 40); const before = h.hp; for (let i = 0; i < 30; i++) g.step(1 / 40); ok(before >= h0 && h.hp < h0, 'blesk udeří až po varování');
  h.kills = 9; h.tdmg = 9000; const a = g.awards(); ok(a.mvp === h.id && a.titles[h.id].includes('tdmg'), 'nejlepší hráč a tituly');
}
{ // rychlý režim
  const g = new Game([0, 1].flatMap(t => ['rarach', 'vodnik'].map(hero => ({ team: t, hero, name: hero, bot: true }))), { mode: 'quick' }); ok(g.towersLeft(0) === 1 && g.towersLeft(1) === 1 && !g.over, 'rychlý režim: jedna věž na tým'); g.step(1 / 40); for (let i = 0; i < 1200; i++) g.step(1 / 40); const c = [...g.units.values()].filter(u => u.k === 'c'); ok(c.length && c.every(u => u.lane === 1), 'jednotky chodí jen prostřední linkou'); let n = 0; while (!g.over && n++ < 30000) g.step(1 / 40); ok(g.over && g.over.time <= 480, 'skončí nejpozději po 8 minutách');
}
const cl = (name, tok) => new Promise(r => { const ws = new WebSocket(`ws://127.0.0.1:${s.port}`), c = { ws, name, err: [], snaps: 0, bytes: 0, send: m => ws.send(JSON.stringify(m)) }; ws.on('open', () => c.send({ t: 'hello', name, token: tok || `token-${name}-${Math.random()}` })); ws.on('message', b => { const m = JSON.parse(b); if (m.t === 'welcome') { c.pid = m.pid; } if (m.t === 'rooms') { c.rooms = m.rooms; r(c); } if (m.t === 'room') c.room = m; if (m.t === 'err') c.err.push(m.text); if (m.t === 'start') { c.start = m; r(c); } if (m.t === 's') { c.snaps++; c.bytes += b.length; c.last = m; } if (m.t === 'end') c.end = m; }); });
for (let i = 0; i < 11; i++) C.push(await cl('H' + i, i === 3 ? 'token-reconnect-3' : 0)); C[0].send({ t: 'create' }); await wait(60); const id = C[1].rooms[0].id; for (let i = 1; i < 11; i++) { C[i].send({ t: 'join', id }); await wait(15); } await wait(50);
ok(C[0].room.slots.filter(Boolean).length === 10 && C[10].err.length === 1, `11. hráč se nedostane dovnitř: „${C[10].err[0]}“`);
const pos = c => c.room.slots.findIndex(p => p.pid === c.pid); C.sort((a, b) => (a.room ? pos(a) : 99) - (b.room ? pos(b) : 99)); const L = C.slice(0, 10); ok(L.filter(c => pos(c) < 5).length === 5, 'týmy 5 na 5');
L[0].send({ t: 'hero', h: 'vodnik' }); await wait(30); L[1].send({ t: 'hero', h: 'vodnik' }); L[5].send({ t: 'hero', h: 'vodnik' }); await wait(50); const sl = L[0].room.slots; ok(sl[1].hero === null && L[1].err.length === 1, 'stejný hrdina v týmu nejde'); ok(sl[5].hero === 'vodnik', 'soupeř stejného hrdinu mít může');
L.forEach((c, i) => c.send({ t: 'hero', h: HERO_IDS[(i % 5) + 4] })); await wait(60); L.forEach((c, i) => { if (!c.room.slots[pos(c)].hero) c.send({ t: 'hero', h: HERO_IDS[i % 5] }); }); await wait(60); const host = L.find(c => c.name === 'H0'); host.send({ t: 'begin' }); await wait(40); ok(host.err.some(e => e.startsWith('Čeká se')), 'bez připravených hráčů hra nezačne'); L.forEach(c => c.send({ t: 'ready', v: true })); await wait(80); host.send({ t: 'begin' }); await wait(1500);
ok(L.every(c => c.start && c.snaps > 20), '10 hráčů je v zápase a dostává stav hry'); const a = L[2]; const me = () => a.last.h.find(h => h[0] === a.start.you), x0 = me()[1]; a.send({ t: 'move', x: 40, z: 90 }); await wait(1500); ok(Math.abs(me()[1] - x0) > 4, 'pohyb hráče funguje po síti');
const rc = L.find(c => c.name === 'H3'), you = rc.start.you; rc.ws.close(); await wait(200); ok(a.last.h.find(h => h[0] === you)[9] & 256, 'po výpadku hraje bot'); const back = await cl('H3', 'token-reconnect-3'); await wait(200); ok(back.start?.you === you && !(a.last.h.find(h => h[0] === you)[9] & 256), 'hráč se vrátí ke svému hrdinovi');
for (const m of ['{"t":"cast","i":99,"x":1,"z":1}', '{"t":"move","x":"a","z":null}', '{"t":"__proto__"}', 'nesmysl', '{"t":"cast","i":"constructor","x":1,"z":1}', 'null', '{"t":"hero","h":"toString"}']) a.ws.send(m); await wait(300); ok(a.last.n > 3, 'nesmyslné zprávy server neshodí');
const n0 = a.bytes, t0 = Date.now(); await wait(3000); console.log(`  data na hráče: ${((a.bytes - n0) / (Date.now() - t0)).toFixed(0)} kB/s`);
[...s.rooms.values()][0].game.over = { winner: 0, time: 9 }; const R = [...s.rooms.values()][0]; R.game.over = null; const G = R.game; for (const q of G.structs.filter(q => q.team === 1).sort((p, q) => q.lane - p.lane)) G.damage(G.heroes[0], q, 1e6, 'atk'); await wait(300); ok(a.end?.winner === 0 && a.room.phase === 'lobby', 'po pádu věží přijde výsledek a lobby se otevře znovu');
{ // přepnutí režimu v lobby
  const [x, y, z, w, v] = await Promise.all(['Q1', 'Q2', 'Q3', 'Q4', 'Q5'].map(n => cl(n))); x.send({ t: 'create' }); await wait(80); const id = x.room.id ?? y.rooms.at(-1).id; for (const c of [y, z, w]) { c.send({ t: 'join', id }); await wait(30); } y.send({ t: 'opts', mode: 'quick' }); await wait(60); ok(x.room.mode === 'full', 'režim mění jen hostitel');
  z.send({ t: 'slot', i: 4 }); await wait(40); x.send({ t: 'opts', mode: 'quick' }); await wait(80); const sl = x.room.slots; ok(x.room.mode === 'quick' && sl.filter(Boolean).length === 4 && sl.every((p, i) => !p || i % 5 < 2), 'po přepnutí si všichni přesednou na platná místa'); v.send({ t: 'join', id }); await wait(60); ok(v.err.length === 1, `pátý se nevejde: „${v.err[0]}“`);
}
s.close(); console.log(bad ? `\n${bad} chyb` : '\nVše v pořádku'); process.exit(bad ? 1 : 0);
