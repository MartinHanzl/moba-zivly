// HTTP + WebSocket server: seznam her, lobby a běžící zápasy.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { WebSocketServer } from 'ws';
import { Game } from './sim.js';
import { HEROES, HERO_IDS, PORT, TEAM_SIZE, MODES } from '../shared/data.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream', '.glb': 'model/gltf-binary' };
const TICK = 1 / 40, SKILL = { easy: 0.4, normal: 0.8, hard: 1 };
const BOTN = ['Vilém', 'Božena', 'Kryštof', 'Ludmila', 'Matouš', 'Drahomíra', 'Prokop', 'Zdislava', 'Havel', 'Rozálie'];
const clean = (s, n, d) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, n) : '') || d;
export const addresses = () => Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address).sort((a, b) => /^(192\.168|10\.)/.test(b) - /^(192\.168|10\.)/.test(a));

export function startServer({ port = PORT, dir, host = '0.0.0.0' }) {
  const rooms = new Map(), clients = new Set(); let rid = 1;
  const root = path.resolve(dir);
  const srv = http.createServer((q, r) => {
    let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
    const f = path.resolve(root, '.' + (p === '/' ? '/index.html' : p));
    if (!f.startsWith(root + path.sep) || !MIME[path.extname(f)]) { r.writeHead(404).end(); return; }
    fs.readFile(f, (e, b) => { if (e) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': MIME[path.extname(f)], 'cache-control': p.startsWith('/pack/') ? 'max-age=3600' : 'no-cache', 'x-content-type-options': 'nosniff' }).end(b); });
  });
  const wss = new WebSocketServer({ server: srv, maxPayload: 4096 });
  wss.on('error', () => {});
  const send = (c, m) => { if (c.ws?.readyState === 1) c.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
  const err = (c, text) => send(c, { t: 'err', text });

  // token hráče se ostatním neposílá, jen odvozený identifikátor
  const ids = new Map(); let pidN = 1; const pub = t => { if (!ids.has(t)) ids.set(t, pidN++); return ids.get(t); };
  const view = R => ({ t: 'room', id: R.id, name: R.name, host: pub(R.host), phase: R.phase, bots: R.bots, diff: R.diff, mode: R.mode, slots: R.slots.map(p => p && { pid: pub(p.pid), name: p.name, hero: p.hero, ready: p.ready, on: !!p.c }) });
  const cast = (R, m) => { const s = typeof m === 'string' ? m : JSON.stringify(m); for (const p of R.slots) if (p?.c) send(p.c, s); };
  const upd = R => { cast(R, view(R)); list(); };
  const listMsg = () => JSON.stringify({ t: 'rooms', rooms: [...rooms.values()].map(R => ({ id: R.id, name: R.name, n: R.slots.filter(Boolean).length, max: size(R) * 2, mode: R.mode, phase: R.phase })) });
  const list = () => { const s = listMsg(); for (const c of clients) if (!c.room) send(c, s); };
  const mine = c => c.room?.slots.find(p => p?.pid === c.pid);
  const taken = (R, team, hero, pid) => R.slots.some((p, i) => p && (i / TEAM_SIZE | 0) === team && p.hero === hero && p.pid !== pid);

  const size = R => MODES[R.mode].team, inPlay = (R, i) => i % TEAM_SIZE < size(R);
  function join(c, R) {
    if (R.phase !== 'lobby') return err(c, 'Tahle hra už běží.');
    const n = [0, 1].map(t => R.slots.slice(t * 5, t * 5 + 5).filter(Boolean).length), order = n[1] < n[0] ? [5, 6, 7, 8, 9, 0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const i = order.find(i => !R.slots[i] && inPlay(R, i)); if (i === undefined) return err(c, `Hra je plná, hraje už ${size(R) * 2} hráčů.`);
    R.slots[i] = { pid: c.pid, name: c.name, hero: null, ready: false, c }; c.room = R; if (!R.host) R.host = c.pid; upd(R);
  }
  function drop(R, p) {
    const i = R.slots.indexOf(p); if (i >= 0) R.slots[i] = null; if (p.c) p.c.room = null;
    const left = R.slots.filter(Boolean); if (!left.length) { stop(R); rooms.delete(R.id); } else if (R.host === p.pid) R.host = (left.find(x => x.c) || left[0]).pid;
    upd(R);
  }
  function leave(c) {
    const R = c.room, p = mine(c); if (!R || !p) return;
    if (R.phase === 'game') { p.c = null; p.gone = true; c.room = null; if (p.unit) p.unit.bot = true; cast(R, { t: 'sys', text: `${p.name} odešel ze hry, hraje za něj bot.` }); if (!R.slots.some(x => x?.c)) end(R, null); else list(); } else drop(R, p);
  }
  function lost(c) { // výpadek spojení: hrdinu dočasně převezme bot
    const R = c.room, p = mine(c); if (!R || !p || p.c !== c) return;
    if (R.phase === 'game') { p.c = null; if (p.unit) p.unit.bot = true; cast(R, { t: 'sys', text: `${p.name} ztratil spojení, zatím za něj hraje bot.` }); R.empty = Date.now(); } else drop(R, p);
  }
  function start(R) {
    const pl = []; let b = Math.random() * 10 | 0;
    for (let t = 0; t < 2; t++) {
      const free = HERO_IDS.filter(h => !taken(R, t, h)).sort(() => Math.random() - 0.5), els = new Set(R.slots.slice(t * 5, t * 5 + 5).filter(p => p?.hero).map(p => HEROES[p.hero].el));
      for (let i = 0; i < size(R); i++) {
        const p = R.slots[t * 5 + i]; if (p) { pl.push({ team: t, hero: p.hero, name: p.name, p }); continue; }
        let k = free.findIndex(h => !els.has(HEROES[h].el)); if (k < 0) k = 0; const hero = free.splice(k, 1)[0]; els.add(HEROES[hero].el);
        pl.push({ team: t, hero, name: BOTN[b++ % 10], bot: true, skill: SKILL[R.diff] });
      }
    }
    const g = R.game = new Game(pl, { mode: R.mode }); R.phase = 'game'; g.heroes.forEach((h, i) => { if (pl[i].p) pl[i].p.unit = h; });
    for (const p of R.slots) if (p?.c) enter(R, p); list();
    let last = performance.now(), acc = 0, n = 0;
    R.timer = setInterval(() => {
      const now = performance.now(); acc = Math.min(0.25, acc + (now - last) / 1000 * (R.speed || 1)); last = now; if (R.pause) { acc = 0; return; }
      while (acc >= TICK) { acc -= TICK; g.step(TICK); if (++n % 2 === 0 || g.over) push(R); if (g.over) { end(R, g.over); return; } }
      if (!R.slots.some(p => p?.c) && Date.now() - R.empty > 90000) end(R, null);
    }, 12);
  }
  function enter(R, p) { p.unit.bot = false; send(p.c, { t: 'start', you: p.unit.id, mode: R.mode, roster: Game.roster(R.game), structs: R.game.structs.map(s => ({ id: s.id, team: s.team, lane: s.lane, x: s.x, z: s.z, mhp: s.mhp })) }); }
  function push(R) {
    const g = R.game, ev = g.ev, S = [], P = []; g.ev = []; const all = ev.filter(e => e[0] !== 'dmg' && e[0] !== 'heal'), priv = ev.filter(e => e[0] === 'dmg');
    for (const p of R.slots) { if (!p?.c) continue; if (p.c.ws.bufferedAmount > 400000) continue; const id = p.unit.id, tm = p.unit.team, s = S[tm] ||= g.snapshot(tm), pub = P[tm] ||= all.filter(e => g.eventFor(tm, e)), own = priv.filter(e => e[1] === id || e[3] === id).concat(ev.filter(e => e[0] === 'heal' && e[1] === id)); send(p.c, `{"t":"s",${s},"me":${g.me(p.unit)},"ev":${JSON.stringify(own.length ? pub.concat(own) : pub)}}`); }
  }
  function stop(R) { clearInterval(R.timer); R.timer = null; }
  function end(R, o) {
    stop(R); const g = R.game;
    if (o) cast(R, { t: 'end', winner: o.winner, why: o.why, towers: o.towers, time: o.time, score: g.score, ...g.awards(), rows: g.heroes.map(h => ({ id: h.id, team: h.team, hero: h.hero, name: h.name, lvl: h.lvl, k: h.kills, d: h.deaths, a: h.assists, c: h.creeps, dmg: Math.round(h.dealt) })) });
    R.game = null; R.phase = 'lobby'; R.slots = R.slots.map(p => (p?.c ? { ...p, ready: false, unit: null } : null));
    for (const p of R.slots) if (p && p.c) p.c.room = R;
    const left = R.slots.filter(Boolean); if (!left.length) { rooms.delete(R.id); list(); return; } if (!left.some(p => p.pid === R.host)) R.host = left[0].pid; upd(R);
  }

  const H = {
    create(c) { if (c.room) return; if (rooms.size >= 50) return err(c, 'Na serveru už je příliš mnoho her.'); const R = { id: rid++, name: `Hra hráče ${c.name}`, host: c.pid, phase: 'lobby', bots: true, diff: 'normal', mode: 'full', slots: Array(10).fill(null) }; rooms.set(R.id, R); join(c, R); },
    join(c, m) { if (c.room) return; const R = rooms.get(m.id); if (!R) return err(c, 'Tahle hra už neexistuje.'); join(c, R); },
    leave, 
    slot(c, m) { const R = c.room, p = mine(c), i = m.i; if (!p || R.phase !== 'lobby' || !Number.isInteger(i) || i < 0 || i > 9 || !inPlay(R, i) || R.slots[i]) return; R.slots[R.slots.indexOf(p)] = null; R.slots[i] = p; p.ready = false; if (p.hero && taken(R, i / 5 | 0, p.hero, p.pid)) { p.hero = null; err(c, 'Tvého hrdinu už v tomhle týmu někdo má. Vyber si jiného.'); } upd(R); },
    hero(c, m) { const R = c.room, p = mine(c); if (!p || R.phase !== 'lobby' || p.ready || !Object.hasOwn(HEROES, m.h)) return; if (taken(R, R.slots.indexOf(p) / 5 | 0, m.h, p.pid)) return err(c, 'Tohohle hrdinu už má někdo ve tvém týmu.'); p.hero = m.h; upd(R); },
    ready(c, m) { const R = c.room, p = mine(c); if (!p || R.phase !== 'lobby') return; if (!p.hero) return err(c, 'Nejdřív si vyber hrdinu.'); p.ready = !!m.v; upd(R); },
    opts(c, m) { const R = c.room; if (!R || R.host !== c.pid || R.phase !== 'lobby') return; if (typeof m.bots === 'boolean') R.bots = m.bots; if (Object.hasOwn(SKILL, m.diff)) R.diff = m.diff;
      if (Object.hasOwn(MODES, m.mode) && m.mode !== R.mode) {
        const ps = R.slots.filter(Boolean), n = MODES[m.mode].team; if (ps.length > n * 2) return err(c, `Do rychlého režimu se vejdou jen ${n * 2} hráči.`); R.mode = m.mode;
        // koho nový režim vytlačil, ten si přesedne na nejbližší volné místo
        R.slots.forEach((p, i) => { if (!p || inPlay(R, i)) return; const t = i / TEAM_SIZE | 0, free = [t, 1 - t].flatMap(t => [...Array(n).keys()].map(j => t * TEAM_SIZE + j)).find(j => !R.slots[j]); R.slots[i] = null; R.slots[free] = p; p.ready = false; if (p.hero && taken(R, free / TEAM_SIZE | 0, p.hero, p.pid)) p.hero = null; });
      }
      upd(R); },
    begin(c) {
      const R = c.room; if (!R || R.host !== c.pid || R.phase !== 'lobby') return; const h = R.slots.filter(Boolean);
      const wait = h.filter(p => !p.ready); if (wait.length) return err(c, `Čeká se na: ${wait.map(p => p.name).join(', ')}.`);
      if (!R.bots && h.length < size(R) * 2) return err(c, `Chybí ${size(R) * 2 - h.length} hráčů. Počkej na ně, nebo zapni doplnění boty.`); start(R);
    },
    chat(c, m) { const R = c.room, p = mine(c), text = clean(m.text, 160, ''); if (!p || !text) return; const n = Date.now(); if (n - (c.chatT || 0) < 400) return; c.chatT = n; const i = R.slots.indexOf(p), team = i / 5 | 0; const s = JSON.stringify({ t: 'chat', name: p.name, team, only: !!m.team, text }); R.slots.forEach((q, j) => { if (q?.c && (!m.team || (j / 5 | 0) === team)) send(q.c, s); }); },
    ping(c, m) { send(c, { t: 'pong', v: +m.v || 0 }); },
  };
  const GAME = new Set(['move', 'amove', 'atk', 'stop', 'cast', 'lvl', 'perk']);
  wss.on('connection', (ws, q) => {
    const c = { ws, pid: null, name: 'Hráč', room: null, n: 0, nT: 0 }; const ip = q.socket.remoteAddress || '', local = /^(::1|127\.|::ffff:127\.)/.test(ip); ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; }); ws.on('error', () => {});
    ws.on('message', raw => {
      const now = Date.now(); if (now - c.nT > 1000) { c.nT = now; c.n = 0; } if (++c.n > 80) return;
      let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') {
        if (c.pid) return; const tok = clean(m.token, 64, ''); if (tok.length < 8) return; c.pid = tok; c.name = clean(m.name, 18, 'Hráč'); clients.add(c);
        for (const o of clients) if (o !== c && o.pid === tok) { lost(o); o.room = null; clients.delete(o); send(o, { t: 'err', text: 'Hra je otevřená v jiném okně.', fatal: 1 }); o.ws.close(); }
        send(c, { t: 'welcome', pid: pub(tok), addr: local ? addresses().map(a => `${a}:${srv.address().port}`) : [] });
        for (const R of rooms.values()) { const p = R.phase === 'game' && R.slots.find(p => p?.pid === tok && !p.gone); if (p) { p.c = c; c.room = R; send(c, view(R)); enter(R, p); cast(R, { t: 'sys', text: `${p.name} je zpátky.` }); return; } }
        send(c, listMsg()); return;
      }
      if (!c.pid) return; if (m.t === 'name' && !c.room) { c.name = clean(m.name, 18, 'Hráč'); return; }
      if (GAME.has(m.t)) { const p = mine(c); if (p?.unit && c.room.phase === 'game') c.room.game.cmd(p.unit, m); return; }
      if (Object.hasOwn(H, m.t)) H[m.t](c, m);
    });
    ws.on('close', () => { lost(c); clients.delete(c); });
  });
  const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 15000);
  return new Promise((ok, no) => { srv.once('error', no); srv.listen(port, host, () => ok({ port: srv.address().port, rooms, close: () => { clearInterval(beat); for (const R of rooms.values()) stop(R); wss.close(); for (const w of wss.clients) w.terminate(); srv.close(); } })); });
}
