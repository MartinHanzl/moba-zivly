// Autoritativní simulace jednoho zápasu.
import { HEROES, XP, MAX_LEVEL, TOWER, CORE, MODES, canRank, respawnTime, ELEMENTS } from '../shared/data.js';
import * as M from '../shared/map.js';
import { botThink } from './bots.js'; import { Extras } from './extras.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const R1 = v => Math.round(v * 10) / 10;
const ELS = Object.keys(ELEMENTS);
const arr = (v, i) => (Array.isArray(v) ? v[i] : v);
export const WAVE_EVERY = 25;

const CHASE = 7; // o kolik dál než k původnímu místu cíle hrdina pronásleduje, pak se zastaví
export class Game {
  constructor(players, { mode = 'full' } = {}) {
    this.mode = MODES[mode]; const W = this.mode;
    this.time = 0; this.nid = 1; this.units = new Map(); this.heroes = []; this.structs = [];
    this.shots = []; this.bolts = []; this.zones = []; this.ev = []; this.fights = [];
    this.wave = 5; this.waveN = 0; this.over = null; this.score = [0, 0];
    for (const s of M.STRUCTS) {
      const c = s.lane < 0 ? CORE : { ...TOWER, hp: TOWER.hp * W.tower }, off = s.lane >= 0 && !W.lanes.includes(s.lane); // věže mimo hrané linky jsou od začátku zbořené
      this.structs.push(this.add({ k: 's', team: s.team, lane: s.lane, x: s.x, z: s.z, r: s.r, hp: off ? 0 : c.hp, mhp: c.hp, dmg: c.dmg, as: c.as, range: c.range, next: 0 }));
    }
    const cnt = [0, 0];
    for (const p of players) {
      const d = HEROES[p.hero], i = cnt[p.team]++, b = M.BASES[p.team], a = p.team ? Math.PI * (0.62 + i * 0.09) : Math.PI * (1.62 + i * 0.09);
      const h = this.add({
        k: 'h', team: p.team, hero: p.hero, d, name: p.name, bot: !!p.bot, skill: p.skill ?? 0.8, slot: i,
        x: b.x + Math.cos(a) * 7, z: b.z + Math.sin(a) * 7, r: 0.8, lvl: 1, xp: 0, points: 1, ranks: [0, 0, 0], cd: [0, 0, 0],
        hp: d.hp[0], mhp: d.hp[0], mp: d.mp[0], mmp: d.mp[0], next: 0, order: null, dead: 0, kills: 0, deaths: 0, assists: 0, creeps: 0, dealt: 0,
        hits: new Map(), think: Math.random() * 0.3, face: p.team ? 2.35 : -0.78, atkN: 0,
      });
      this.heroes.push(h);
    }
    this.initExtras();
  }
  add(u) {
    Object.assign(u, { id: this.nid++, stun: 0, root: 0, slow: 0, slowP: 0, haste: 0, hasteP: 0, rush: 0, rushP: 0, sh: 0, shT: 0, burn: 0, burnD: 0, burnS: null, combat: -9, prot: 0, push: null, wind: null, path: null, vx: 0, vz: 0, mark: null, blind: 0 });
    this.units.set(u.id, u); return u;
  }
  alive(u) { return u && u.hp > 0; }
  towersLeft(t) { let n = 0; for (const s of this.structs) if (s.team === t && s.lane >= 0 && s.hp > 0) n++; return n; }
  // srdce se zranit nedá, o výhře rozhodují věže
  canHit(src, t) { return this.alive(t) && t.team !== src.team && t.prot <= this.time && !(t.k === 's' && t.lane < 0); }
  // Vypršel čas: víc stojících věží, pak víc zabití, pak víc zdraví věží. Jinak remíza (-1).
  leader() {
    const hp = t => this.structs.reduce((n, s) => n + (s.team === t && s.lane >= 0 ? s.hp : 0), 0);
    for (const [a, b] of [[this.towersLeft(0), this.towersLeft(1)], this.score, [Math.round(hp(0)), Math.round(hp(1))]]) if (a !== b) return a > b ? 0 : 1;
    return -1;
  }
  finish(winner, why) { if (!this.over) this.over = { winner, why, time: this.time, towers: [this.towersLeft(0), this.towersLeft(1)] }; }
  near(x, z, r, f) { const o = []; for (const u of this.units.values()) if (u.hp > 0 && Math.hypot(u.x - x, u.z - z) <= r + u.r && f(u)) o.push(u); return o; }
  emit(...e) { this.ev.push(e); }

  // ── příkazy hráče
  cmd(h, m) {
    if (this.over || !h) return;
    const num = v => typeof v === 'number' && isFinite(v);
    if (m.t === 'lvl') {
      const i = m.i; if (i !== 0 && i !== 1 && i !== 2) return;
      if (h.points > 0 && canRank(h.lvl, h.ranks, i)) { h.points--; h.ranks[i]++; } return;
    }
    if (m.t === 'perk') { this.takePerk(h, m.i); return; }
    if (h.hp <= 0) return;
    if (m.t === 'move' && num(m.x) && num(m.z)) this.goto(h, m.x, m.z);
    else if (m.t === 'amove' && num(m.x) && num(m.z)) { h.order = { t: 'amove', x: m.x, z: m.z }; h.path = null; }
    else if (m.t === 'atk') { const t = this.units.get(m.id); if (t && t.team !== h.team && t.hp > 0 && this.visible(h.team, t)) { h.order = { t: 'atk', id: t.id, x0: h.x, z0: h.z, max: D(h, t) + CHASE }; h.path = null; } }
    else if (m.t === 'stop') { h.order = { t: 'hold' }; h.path = null; h.wind = null; }
    else if (m.t === 'cast' && num(m.x) && num(m.z)) this.cast(h, m.i, m.x, m.z);
  }
  goto(h, x, z) { h.order = { t: 'move' }; h.path = M.findPath(h.x, h.z, x, z); if (h.wind) { h.wind = null; h.next = this.time + 0.1; } }

  cast(h, i, x, z) {
    if (i !== 0 && i !== 1 && i !== 2) return false;
    const T = this.time, a = h.ab[i]; if (!a) return false; const k = h.ranks[i] - 1, cost = k < 0 ? 0 : a.mp[k] * (h.pk.has('studanka') ? 0.85 : 1);
    if (k < 0 || h.hp <= 0 || h.stun > T || h.cd[i] > T || h.mp < cost || h.dash) return false;
    if (a.k === 'dash' && h.root > T) return false;
    h.mp -= cost; h.cd[i] = T + a.cd[k] * (h.pk.has('zarikani') ? 0.85 : 1); h.shown = T + 1.5; h.wind = null; h.prot = 0;
    let dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz); if (d < 0.05) { dx = Math.cos(h.face); dz = Math.sin(h.face); d = 1e-6; } else { dx /= d; dz /= d; }
    if (a.aim !== 'self') h.face = Math.atan2(dz, dx);
    if (a.aim === 'area') { d = Math.min(d, a.range); x = h.x + dx * d; z = h.z + dz * d; } else if (a.aim === 'self') { x = h.x; z = h.z; }
    const fx = { a, k, src: h, hero: h.hero, slot: i };
    this.emit('cast', h.id, h.hero, i, R1(x), R1(z), R1(dx * 10) / 10, R1(dz * 10) / 10);
    if (a.k === 'bolt') for (const q of a.split ? [0, -0.24, 0.24] : [0]) { const c = Math.cos(q), s = Math.sin(q); this.bolts.push({ id: this.nid++, ...fx, mul: q ? 0.5 : 1, x: h.x, z: h.z, dx: dx * c - dz * s, dz: dx * s + dz * c, left: a.range, hit: new Set() }); }
    else if (a.k === 'crack') { const c = { ...fx, crack: 1, x: h.x, z: h.z, dx, dz, at: T + (a.delay || 0) }; if (a.delay) this.zones.push({ id: this.nid++, ...c, end: c.at }); else this.crack(c); }
    else if (a.k === 'nova') { for (const u of this.near(h.x, h.z, a.r, u => this.canHit(h, u))) this.apply(fx, u, h.x, h.z); if (a.echo) this.later.push({ at: T + 0.6, fn: () => { if (h.hp <= 0) return; for (const u of this.near(h.x, h.z, a.r, u => this.canHit(h, u))) this.apply({ ...fx, mul: 0.5 }, u, h.x, h.z); this.emit('boom', h.hero, i, R1(h.x), R1(h.z)); } }); }
    else if (a.k === 'buff') this.boon(fx, h);
    else if (a.k === 'dash') {
      this.boon(fx, h);
      if (a.blink) {
        const [tx, tz] = M.nearestOpen(x, z); h.x = tx; h.z = tz; h.path = null; if (h.order?.t === 'move') h.order = null; h.tp = (h.tp || 0) + 1;
        if (a.dmg) for (const u of this.near(tx, tz, a.r, u => this.canHit(h, u))) this.apply(fx, u, tx, tz);
        this.emit('land', h.hero, i, R1(tx), R1(tz));
      } else {
        // přelet skončí na posledním průchozím místě
        let L = Math.min(a.range, Math.max(3, d)); while (L > 0 && M.blocked(h.x + dx * L, h.z + dz * L)) L -= 0.4;
        for (const u of this.units.values()) if (this.canHit(h, u) && this.inLine(u, h.x, h.z, dx, dz, Math.max(L, 1), a.w)) this.apply(fx, u, h.x, h.z);
        if (L > 0) h.dash = { x: h.x + dx * L, z: h.z + dz * L, sp: 34 }; h.path = null; if (h.order?.t === 'move') h.order = null;
      }
    } else if (a.k === 'zone') {
      const Z = { id: this.nid++, ...fx, x, z, dx, dz, r: a.r, next: T + (a.delay || 0), end: T + (a.delay || 0) + (a.dur || 0), n: 0 };
      if (a.follow) this.boon(fx, h);
      if (!a.delay && !a.dur) this.zoneHit(Z); else this.zones.push(Z);
    }
    return true;
  }
  inLine(u, x, z, dx, dz, L, w) { const px = u.x - x, pz = u.z - z, t = px * dx + pz * dz; return t > -u.r && t < L + u.r && Math.abs(px * dz - pz * dx) < w + u.r; }
  crack(c) { for (const u of this.units.values()) if (this.canHit(c.src, u) && this.inLine(u, c.x, c.z, c.dx, c.dz, c.a.range, c.a.w)) this.apply(c, u, c.x, c.z); this.emit('boom', c.hero, c.slot, R1(c.x), R1(c.z), c.dx, c.dz); }
  zoneHit(Z) {
    const a = Z.a;
    if (a.heal || (a.shield && !a.follow)) for (const u of this.near(Z.x, Z.z, Z.r, u => u.team === Z.src.team && u.k === 'h')) this.boon(Z, u);
    if (a.dmg) for (const u of this.near(Z.x, Z.z, Z.r, u => this.canHit(Z.src, u))) this.apply(Z, u, Z.x, Z.z, Z.n === 0);
    Z.n++;
    if (a.delay || a.tick >= 1) this.emit('boom', Z.hero, Z.slot, R1(Z.x), R1(Z.z));
  }
  boon(f, u) {
    const { a, k } = f, T = this.time;
    if (a.heal) this.heal(f.src, u, a.heal[k]);
    if (a.shield) { u.sh = Math.max(u.shT > T ? u.sh : 0, a.shield[k]); u.shT = T + 5; }
    if (a.haste) { u.hasteP = a.haste[k][0]; u.haste = T + a.haste[k][1]; }
    if (a.rush) { u.rushP = a.rush[k][0]; u.rush = T + a.rush[k][1]; }
    if (u !== f.src && f.src.combat > T - 4) u.hits.size && f.src;
  }
  heal(src, u, v) { if (u.hp <= 0) return; // mrtvého léčení neoživí
    const g = Math.min(v, u.mhp - u.hp); if (g > 0) { u.hp += g; if (src !== u && src.k === 'h') src.healed += g; if (g > 15) this.emit('heal', u.id, Math.round(g)); } }
  apply(f, u, ox, oz, first = true) {
    const { a, k, src } = f, T = this.time; let d = a.dmg ? a.dmg[k] * (f.mul || 1) : 0;
    if (a.execute) d *= 1 + (1 - u.hp / u.mhp);
    if (u.k === 's') d *= 0.35;
    const got = this.damage(src, u, d, 'abl'); if (a.leech && got) this.heal(src, src, got * a.leech * (u.k === 'c' ? 0.4 : 1));
    if (u.k === 's' || u.hp <= 0) return; this.mark(src, u); if (u.hp <= 0) return;
    if (a.slow) this.slow(u, a.slow[0], a.slow[1]);
    const st = a.stun ? arr(a.stun, k) : a.stun1 && first ? a.stun1 : 0;
    if (st) this.stunFor(u, st);
    if (a.root) u.root = Math.max(u.root, T + a.root[k]);
    if (a.push && u.k !== 'm' && !u.boss) { let dx = f.dx, dz = f.dz; if (a.k === 'nova') { dx = u.x - ox; dz = u.z - oz; const q = Math.hypot(dx, dz) || 1; dx /= q; dz /= q; } u.push = { vx: dx * a.push / 0.4, vz: dz * a.push / 0.4, t: T + 0.4 }; u.dash = null; }
  }
  slow(u, p, s) { const T = this.time; if (u.slow < T || p >= u.slowP) u.slowP = p; u.slow = Math.max(u.slow, T + s); }

  damage(src, u, d, kind) {
    const T = this.time; if (!this.canHit(src, u) || d <= 0) return 0;
    const sh = src.k === 'h', uh = u.k === 'h';
    if (kind === 'atk' && src.blind > T && Math.random() < 0.6) { this.emit('miss', u.id); return 0; }
    if (sh) d *= this.power(src, u, kind);
    if (kind === 'atk' && uh && u.d.passive.id === 'evade' && Math.random() * 100 < u.d.passive.v(u.lvl)) { this.emit('miss', u.id); return 0; }
    if (sh && src.d.passive.id === 'rage') d *= 1 + src.d.passive.v(src.lvl) / 100 * (1 - src.hp / src.mhp);
    if (sh && u.k === 's' && src.d.passive.id === 'miner') d *= 1 + src.d.passive.v(src.lvl) / 100;
    if (uh && u.d.passive.id === 'granite') d *= 1 - u.d.passive.v(u.lvl) / 100;
    const total = d;
    if (u.shT > T && u.sh > 0) { const ab = Math.min(u.sh, d); u.sh -= ab; d -= ab; }
    u.hp -= d; u.combat = T;
    if (sh) { if (u.k === 's') src.tdmg += total; else if (u.k === 'm') { src.bdmg += total; if (!u.tgt || Math.random() < 0.15) u.tgt = src.id; } else if (uh && src.pk.has('upir')) this.heal(src, src, total * 0.1); }
    if (uh) { u.taken += total; if (u.hp > 0 && u.hp < u.mhp * 0.25 && u.pk.has('zachrana') && u.saveAt <= T) { u.saveAt = T + 60; u.sh = u.mhp * 0.3; u.shT = T + 5; } }
    if (sh) {
      if (uh) { src.combat = T; u.hits.set(src.id, T); src.aggro = { t: T, on: u.id }; src.dealt += total; this.fights.push({ x: u.x, z: u.z, t: T }); }
      if (kind !== 'burn' && u.k !== 's' && src.d.passive.id === 'burn') { u.burn = T + 3; u.burnD = src.d.passive.v(src.lvl); u.burnS = src; }
      if (kind !== 'burn') this.emit('dmg', u.id, Math.round(total), src.id);
    } else if (uh) { u.hitBy = src.k; if (src.k !== 'c') this.emit('dmg', u.id, Math.round(total), src.id); }
    if (u.hp <= 0) { u.hp = 0; this.die(u, src); }
    return total;
  }
  gain(h, x) {
    if (h.lvl >= MAX_LEVEL) return; h.xp += x * this.mode.xp;
    while (h.lvl < MAX_LEVEL && h.xp >= XP[h.lvl]) {
      h.lvl++; h.points++; h.mhp += h.d.hp[1]; h.mmp += h.d.mp[1]; if (h.hp > 0) { h.hp += h.d.hp[1]; h.mp += h.d.mp[1]; }
      this.emit('lvl', h.id, h.lvl); this.levelPerk(h);
    }
  }
  share(u, amt, r) { const hs = this.heroes.filter(h => h.team !== u.team && h.hp > 0 && D(h, u) < r); const f = [0, 1, 0.65, 0.5, 0.42, 0.36][hs.length]; for (const h of hs) this.gain(h, amt * f); return hs; }
  die(u, src) {
    const T = this.time; u.wind = null; if (u.k === 'm') { this.bossDied(u, src); return; }
    if (u.k === 'c') { this.share(u, u.boss ? 140 : u.rng ? 30 : 24, 19); if (src.k === 'h') src.creeps++; this.emit('cd', u.id, R1(u.x), R1(u.z), u.team); this.units.delete(u.id); return; }
    if (u.k === 's') {
      for (const h of this.heroes) if (h.team !== u.team) this.gain(h, 150);
      this.emit('fall', u.id, u.team, u.lane, src.k === 'h' ? src.id : 0);
      const left = this.towersLeft(u.team); if (!left) this.finish(1 - u.team, 'towers'); else if (left === 1) this.emit('last', u.team);
      return;
    }
    u.deaths++; const rt = respawnTime(u.lvl) * this.mode.respawn; u.mark = null; u.blind = 0; u.dead = T + rt; u.order = u.path = u.push = u.dash = null; u.burn = u.stun = u.slow = u.root = u.haste = u.rush = u.sh = u.shT = 0;
    const by = [...u.hits].filter(([, t]) => T - t < 9).sort((a, b) => b[1] - a[1]).map(([id]) => this.units.get(id));
    const killer = src.k === 'h' ? src : by[0] || null; this.score[1 - u.team]++;
    if (killer) { killer.kills++; killer.ab.forEach((a, i) => { if (a.reset) killer.cd[i] = 0; }); this.gain(killer, 40 + 12 * u.lvl); }
    for (const h of by) if (h !== killer) { h.assists++; this.gain(h, 20 + 6 * u.lvl); }
    this.share(u, 50 + 14 * u.lvl, 19); u.hits.clear();
    this.emit('kill', killer ? killer.id : 0, u.id, by.filter(h => h !== killer).map(h => h.id), src.k);
  }
  // Náhodné místo na vlastní polovině, mimo dohled nepřátel a mimo jakýkoli boj.
  spawnPoint(team) {
    const T = this.time, foes = [...this.units.values()].filter(u => u.team !== team && u.hp > 0);
    const hot = this.fights.filter(f => T - f.t < 6).concat(this.heroes.filter(h => h.hp > 0 && T - h.combat < 4), [...this.units.values()].filter(u => u.k !== 'h' && u.hp > 0 && T - u.combat < 3));
    let best = null, bs = -1;
    for (let i = 0; i < 300; i++) {
      const x = 6 + Math.random() * (M.S - 12), z = 6 + Math.random() * (M.S - 12);
      if (M.sideOf(x, z) !== team || M.riverDist(x, z) < 10 || M.blocked(x, z)) continue;
      let m = 1e9; for (const f of foes) m = Math.min(m, Math.hypot(f.x - x, f.z - z) / (f.k === 'h' ? 26 : 17)); for (const f of hot) m = Math.min(m, Math.hypot(f.x - x, f.z - z) / 20);
      if (m >= 1) return [x, z]; if (m > bs) { bs = m; best = [x, z]; }
    }
    return best || [M.BASES[team].x + 6, M.BASES[team].z - 6];
  }

  // ── hlavní krok
  step(dt) {
    if (this.over) return; this.time += dt; const T = this.time;
    if (T >= this.mode.time) { this.time = this.mode.time; this.finish(this.leader(), 'time'); return; }
    if (T >= this.wave) { this.wave += WAVE_EVERY; this.spawnWave(); }
    this.fights = this.fights.filter(f => T - f.t < 6);
    for (const h of this.heroes) this.heroStep(h, dt);
    for (const u of [...this.units.values()]) { if (u.hp <= 0) continue; if (u.burn > T && u.burnS) this.damage(u.burnS, u, u.burnD * dt, 'burn'); if (u.hp <= 0) continue; if (u.k === 'c') this.creepStep(u, dt); else if (u.k === 's') this.structStep(u); }
    for (const u of this.units.values()) if (u.wind && T >= u.wind.at) { const w = u.wind; u.wind = null; if (u.hp > 0 && u.stun <= T) this.release(u, this.units.get(w.id)); }
    this.projectiles(dt); this.zoneStep(dt); this.extraStep(dt); this.separate(dt);
  }
  spawnWave() {
    this.waveN++; const g = 1 + 0.05 * (this.time / 60);
    for (let team = 0; team < 2; team++) for (const lane of this.mode.lanes) {
      const boost = this.structs.some(s => s.team !== team && s.lane === lane && s.hp <= 0) ? 1.35 : 1;
      for (let i = 0; i < 4; i++) {
        const rng = i === 3, s = 10 - i * 1.5, L = M.laneLen(lane), [x, z] = M.laneAt(lane, team ? L - s : s), hp = (rng ? 250 : 370) * g * boost;
        this.add({ k: 'c', team, lane, rng, x: x + (i % 2 - 0.5), z: z + (i % 2 - 0.5), r: 0.6, hp, mhp: hp, dmg: (rng ? 24 : 16) * g * boost, as: 1.1, range: rng ? 7.5 : 1.5, next: 0, scan: Math.random() * 0.3, tgt: 0, off: (i % 3 - 1) * 1.2 });
      }
    }
  }
  speed(u) { const T = this.time; let s = u.k === 'h' ? u.d.speed : u.boss ? 4.4 : 5.2; if (u.k === 'h') { if (u.pk.has('boty')) s *= 1.1; if (u.d.dn?.speed && u.d.dn.night === this.night()) s *= 1 + u.d.dn.speed; if (this.flooded(u)) s *= u.d.el === 'water' ? 1.15 : 0.7; } if (u.haste > T) s *= 1 + u.hasteP; if (u.slow > T) s *= 1 - u.slowP; if (u.k === 'h') { const p = u.d.passive; if (p.id === 'forest' && u.far) s *= 1 + p.v(u.lvl) / 100; if (p.id === 'pond' && u.riv) s *= 1.15; } return s; }
  moveTo(u, x, z, dt) {
    const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz); if (d < 1e-3) return true;
    const T = this.time; if (u.stun > T || u.root > T) return false;
    const s = Math.min(d, this.speed(u) * dt); u.face = Math.atan2(dz, dx); u.moving = 1; this.slide(u, dx / d * s, dz / d * s); return d - s < 0.15;
  }
  slide(u, mx, mz) {
    const nx = u.x + mx, nz = u.z + mz;
    if (!M.blocked(nx, nz) || M.blocked(u.x, u.z)) { u.x = nx; u.z = nz; } else if (!M.blocked(nx, u.z)) u.x = nx; else if (!M.blocked(u.x, nz)) u.z = nz;
    else { const [ox, oz] = M.nearestOpen(u.x, u.z), d = Math.hypot(ox - u.x, oz - u.z); if (d > 1) { u.x = ox; u.z = oz; } }
    u.x = Math.max(2, Math.min(M.S - 2, u.x)); u.z = Math.max(2, Math.min(M.S - 2, u.z));
  }
  follow(u, dt) { if (!u.path || !u.path.length) return true; if (this.moveTo(u, u.path[0][0], u.path[0][1], dt)) u.path.shift(); return !u.path.length; }
  chase(u, t, dt) {
    if (M.clear(u.x, u.z, t.x, t.z)) { u.path = null; this.moveTo(u, t.x, t.z, dt); return; }
    if (!u.path || !u.path.length || (u.repath || 0) < this.time) { u.path = M.findPath(u.x, u.z, t.x, t.z); u.repath = this.time + 0.5; }
    this.follow(u, dt);
  }
  inRange(u, t, extra = 0) { return D(u, t) <= u.range + t.r + 0.4 + extra; }
  attack(u, t) {
    const T = this.time; if (u.stun > T) return; u.face = Math.atan2(t.z - u.z, t.x - u.x); if (T < u.next || u.wind) return;
    let as = u.as; if (u.rush > T) as /= 1 + u.rushP; u.next = T + as; u.wind = { id: t.id, at: T + Math.min(0.22, as * 0.25) }; u.prot = 0; u.shown = T + 1.5; this.emit('atk', u.id);
  }
  release(u, t) {
    if (!t || !this.canHit(u, t) || D(u, t) > u.range + t.r + 3) return;
    const sp = u.k === 'h' ? u.d.shot : u.k === 's' ? 20 : u.rng || u.k === 'm' ? 15 : 0;
    let dmg = u.k === 'h' ? u.d.dmg[0] + u.d.dmg[1] * (u.lvl - 1) : u.dmg, big = 0;
    if (u.k === 'h' && u.d.passive.id === 'third' && ++u.atkN % 3 === 0) { dmg += u.d.passive.v(u.lvl); big = 1; }
    if (sp) this.shots.push({ id: this.nid++, x: u.x, z: u.z, tid: t.id, src: u, dmg, sp, big }); else this.hit(u, t, dmg);
  }
  hit(u, t, dmg) {
    if (!this.alive(t)) return; if (u.k === 'h' && t.k === 's') dmg *= 0.9; if (u.k === 'c' && t.k === 'h') dmg *= 0.7;
    if (u.k === 's' && t.k === 'c') dmg *= 1.3;
    const g = this.damage(u, t, dmg, 'atk'); if (!g || u.k !== 'h') return; const p = u.d.passive;
    if (p.id === 'leech' && t.k !== 's') this.heal(u, u, g * p.v(u.lvl) / 100); if (p.id === 'chill' && t.k !== 's') this.slow(t, p.v(u.lvl) / 100, 1);
  }
  heroStep(h, dt) {
    const T = this.time; h.moving = 0;
    this.gain(h, 1.4 * dt);
    if (h.bot && T >= h.think) { h.think = T + 0.2 + Math.random() * 0.12; botThink(this, h); }
    if (h.hp <= 0) { if (T >= h.dead) { [h.x, h.z] = this.spawnPoint(h.team); h.hp = h.mhp; h.mp = h.mmp; h.prot = T + 2; h.dead = 0; h.combat = -9; h.tp = (h.tp || 0) + 1; this.emit('spawn', h.id, R1(h.x), R1(h.z)); } return; }
    const p = h.d.passive, v = p.v(h.lvl), b = M.BASES[h.team], home = Math.hypot(h.x - b.x, h.z - b.z) < 13;
    h.riv = M.inRiver(h.x, h.z); h.far = p.id === 'forest' && M.laneDist(h.x, h.z) > 6;
    let hr = 1.5 + 0.35 * h.lvl, mr = (3 + 0.55 * h.lvl) * (h.pk.has('studanka') ? 2 : 1); const calm = T - h.combat > 5;
    if (home) { hr += h.mhp * (calm ? 0.1 : 0.03); mr += h.mmp * 0.1; } else if (calm) hr += h.mhp * 0.004;
    if (p.id === 'pond' && calm) hr += h.mhp * v / 100 * (h.riv ? 2 : 1); if (p.id === 'regrow') hr += (h.mhp - h.hp) * v / 100;
    if (p.id === 'aura') for (const a of this.heroes) if (a !== h && a.team === h.team && a.hp > 0 && D(a, h) < 12) a.mp = Math.min(a.mmp, a.mp + v * dt); if (p.id === 'aura') mr += v;
    h.hp = Math.min(h.mhp, h.hp + hr * dt); h.mp = Math.min(h.mmp, h.mp + mr * dt); h.range = h.d.range; h.as = h.d.as;
    if (h.dash) { const q = h.dash, dx = q.x - h.x, dz = q.z - h.z, d = Math.hypot(dx, dz), s = q.sp * dt; if (d <= s) { h.x = q.x; h.z = q.z; h.dash = null; } else { h.x += dx / d * s; h.z += dz / d * s; } return; }
    if (h.push) { if (T < h.push.t) { this.slide(h, h.push.vx * dt, h.push.vz * dt); return; } h.push = null; if (h.path?.length) { const e = h.path[h.path.length - 1]; h.path = M.findPath(h.x, h.z, e[0], e[1]); } }
    if (h.stun > T) return;
    const o = h.order;
    if (o?.t === 'move') { if (this.follow(h, dt)) h.order = null; return; }
    if (o?.t === 'atk') { const t = this.units.get(o.id); if (!this.canHit(h, t)) { h.order = null; h.path = null; return; } if (!this.visible(h.team, t)) { this.goto(h, o.lx ?? h.x, o.lz ?? h.z); return; } o.lx = t.x; o.lz = t.z; // zmizel ve tmě: dojdi jen tam, kde byl naposledy vidět
      if (o.max && !this.inRange(h, t) && Math.hypot(h.x - o.x0, h.z - o.z0) > o.max) { h.order = null; h.path = null; return; } // utekl moc daleko, nehoň ho přes celou mapu
      if (this.inRange(h, t)) { h.path = null; this.attack(h, t); } else if (!h.wind) this.chase(h, t, dt); return; }
    let t = this.units.get(h.auto); if (!this.canHit(h, t) || !this.inRange(h, t, o?.t === 'amove' ? 2.5 : 0)) { t = this.acquire(h, h.range + (o?.t === 'amove' ? 2 : 0.4)); h.auto = t ? t.id : 0; h.ax = h.x; h.az = h.z; }
    if (t && o?.t === 'amove' && !this.inRange(h, t) && Math.hypot(h.x - h.ax, h.z - h.az) > CHASE) { h.skip = t.id; h.skipT = T + 3; h.auto = 0; h.path = null; t = null; }
    if (t) { if (this.inRange(h, t)) { h.path = null; this.attack(h, t); } else if (o?.t === 'amove') this.chase(h, t, dt); return; }
    if (o?.t === 'amove') { if (!h.path || !h.path.length) h.path = M.findPath(h.x, h.z, o.x, o.z); if (this.follow(h, dt)) h.order = null; }
  }
  acquire(u, r) {
    let best = null, bs = 1e9;
    for (const t of this.units.values()) { if (!this.canHit(u, t) || (u.skip === t.id && u.skipT > this.time) || (t.k === 'm' && t.tgt !== u.id) || (u.k === 'h' && !this.visible(u.team, t))) continue; let d = D(u, t) - t.r; if (d > r) continue; if (u.k === 'h' && t.k === 'h') d -= 4; if (t.k === 's') d += 3; if (u.k === 'c' && t.k === 'h') d += 2.5; if (d < bs) { bs = d; best = t; } }
    return best;
  }
  creepStep(u, dt) {
    const T = this.time; u.moving = 0;
    if (u.push) { if (T < u.push.t) { this.slide(u, u.push.vx * dt, u.push.vz * dt); return; } u.push = null; } if (u.stun > T) return;
    let t = this.units.get(u.tgt);
    if (T >= u.scan || !this.canHit(u, t)) { u.scan = T + 0.4; if (!this.canHit(u, t) || D(u, t) > 11 || t.k !== 'c') t = this.acquire(u, 8.5); u.tgt = t ? t.id : 0; }
    if (t) { if (this.inRange(u, t)) this.attack(u, t); else if (!u.wind) this.chase(u, t, dt); return; }
    const s = M.laneProject(u.lane, u.x, u.z), dir = u.team ? -1 : 1, n = s + dir * 4, L = M.laneLen(u.lane), [x, z] = M.laneAt(u.lane, n); if (n < -2 || n > L + 2) return;
    const [ax, az] = M.laneAt(u.lane, s); const q = Math.hypot(x - ax, z - az) || 1;
    this.chase(u, { x: x - (z - az) / q * u.off, z: z + (x - ax) / q * u.off }, dt);
  }
  structStep(s) {
    const T = this.time; if (T < s.next) return; let t = null;
    for (const h of this.heroes) if (h.team !== s.team && h.aggro && T - h.aggro.t < 1.5 && this.canHit(s, h) && this.inRange(s, h)) { const v = this.units.get(h.aggro.on); if (v && D(v, s) < s.range + 3) t = h; }
    if (!t) { t = this.units.get(s.tgt); if (!this.canHit(s, t) || !this.inRange(s, t)) { let b = 1e9; t = null; for (const u of this.units.values()) if (this.canHit(s, u) && this.inRange(s, u)) { const d = D(s, u) + (u.k === 'h' ? 100 : 0); if (d < b) { b = d; t = u; } } } }
    s.tgt = t ? t.id : 0; if (t) this.attack(s, t);
  }
  projectiles(dt) {
    const T = this.time;
    this.shots = this.shots.filter(p => { const t = this.units.get(p.tid); if (!t || t.hp <= 0) return false; const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), s = p.sp * dt; if (d <= s + 0.3) { this.hit(p.src, t, p.dmg); return false; } p.x += dx / d * s; p.z += dz / d * s; return true; });
    this.bolts = this.bolts.filter(b => {
      const a = b.a, s = Math.min(b.left, a.sp * dt); b.x += b.dx * s; b.z += b.dz * s; b.left -= s;
      for (const u of [...this.units.values()]) {
        if (b.hit.has(u.id) || !this.canHit(b.src, u)) continue;
        const px = u.x - b.x, pz = u.z - b.z, al = px * b.dx + pz * b.dz, ac = Math.abs(px * b.dz - pz * b.dx);
        if (ac > a.w + u.r || Math.abs(al) > (a.pierce ? 0.8 : a.w) + u.r + s) continue;
        b.hit.add(u.id);
        if (a.r) { for (const v of this.near(b.x, b.z, a.r, v => this.canHit(b.src, v))) this.apply(b, v, b.x, b.z); } else this.apply(b, u, b.x, b.z);
        if (!a.pierce) { this.emit('boom', b.hero, b.slot, R1(b.x), R1(b.z)); return false; }
      }
      return b.left > 0;
    });
  }
  zoneStep(dt) {
    const T = this.time;
    this.zones = this.zones.filter(Z => {
      if (Z.crack) { if (T >= Z.at) { this.crack(Z); return false; } return true; }
      const a = Z.a; if (a.follow) { if (Z.src.hp <= 0) return false; Z.x = Z.src.x; Z.z = Z.src.z; }
      if (a.drift) { Z.x += Z.dx * a.drift * dt; Z.z += Z.dz * a.drift * dt; }
      if (a.pull && T >= Z.end - a.dur) for (const u of this.near(Z.x, Z.z, Z.r, u => u.k !== 's' && this.canHit(Z.src, u))) { const dx = Z.x - u.x, dz = Z.z - u.z, d = Math.hypot(dx, dz); if (d > 0.6 && !u.dash) this.slide(u, dx / d * a.pull * dt, dz / d * a.pull * dt); }
      while (T >= Z.next && Z.next <= Z.end + 1e-6) { this.zoneHit(Z); if (!a.tick) return false; Z.next += a.tick; }
      return T < Z.end;
    });
  }
  separate(dt) {
    const us = [...this.units.values()].filter(u => u.k !== 's' && u.hp > 0 && !u.dash);
    for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
      const a = us[i], b = us[j]; if (Math.abs(a.x - b.x) > 1.7) continue; let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); const m = (a.r + b.r) * 0.95; if (d >= m) continue;
      if (d < 1e-3) { dx = Math.random() - 0.5; dz = Math.random() - 0.5; d = Math.hypot(dx, dz) || 1; }
      const f = Math.min(m - d, 4 * dt) * 0.5 / d, wa = a.k === 'h' && b.k === 'c' ? 0.3 : 1, wb = b.k === 'h' && a.k === 'c' ? 0.3 : 1;
      this.slide(a, -dx * f * wa, -dz * f * wa); this.slide(b, dx * f * wb, dz * f * wb);
    }
  }

  // ── stav pro klienty
  // team = pohled jednoho týmu; bez něj je vidět všechno
  snapshot(team) {
    const T = this.time, h = [], c = [], s = [], p = [], b = [], z = [];
    for (const u of this.units.values()) {
      const seen = this.visible(team, u);
      if (u.k === 'h' && !seen) { h.push([u.id, 0, 0, 1, u.mhp, 0, u.mmp, u.lvl, 0, 512 | (u.bot ? 256 : 0), 0, u.kills, u.deaths, u.assists, u.creeps, u.dead ? R1(u.dead - T) : 0, u.tp || 0, 0]); continue; }
      if (!seen) continue;
      if (u.k === 'h') h.push([u.id, R1(u.x), R1(u.z), Math.ceil(u.hp), u.mhp, Math.floor(u.mp), u.mmp, u.lvl, Math.round(u.face * 100) / 100, (u.moving ? 1 : 0) | (u.stun > T ? 2 : 0) | (u.root > T ? 4 : 0) | (u.slow > T ? 8 : 0) | (u.haste > T ? 16 : 0) | (u.prot > T ? 32 : 0) | (u.burn > T ? 64 : 0) | (u.rush > T ? 128 : 0) | (u.bot ? 256 : 0), u.shT > T ? Math.ceil(u.sh) : 0, u.kills, u.deaths, u.assists, u.creeps, u.dead ? R1(u.dead - T) : 0, u.tp || 0, u.mark?.t > T ? ELS.indexOf(u.mark.el) + 1 : 0]);
      else if (u.k === 'c' || u.k === 'm') c.push([u.id, R1(u.x), R1(u.z), Math.ceil(u.hp / u.mhp * 100), u.team * 2 + (u.rng ? 1 : 0), (u.moving ? 1 : 0) | (u.stun > T ? 2 : 0) | (u.root > T ? 4 : 0) | (u.slow > T ? 8 : 0), Math.round(u.mhp), u.boss || u.kind || 0]);
      else s.push([u.id, Math.ceil(u.hp)]);
    }
    for (const q of this.shots) if (this.sees(team, q.x, q.z)) p.push([q.id, R1(q.x), R1(q.z), q.src.k === 'h' ? q.src.hero : q.src.k + q.src.team, q.big]);
    for (const q of this.bolts) if (q.src.team === team || this.sees(team, q.x, q.z)) b.push([q.id, R1(q.x), R1(q.z), q.hero, q.slot, Math.round(Math.atan2(q.dz, q.dx) * 100) / 100]);
    for (const q of this.zones) if (q.crack || q.src.team === team || this.sees(team, q.x, q.z)) z.push([q.id, R1(q.x), R1(q.z), q.hero, q.slot, q.src.team, R1((q.crack ? q.at : q.end) - T), q.crack ? Math.round(Math.atan2(q.dz, q.dx) * 100) / 100 : 0]);
    return `"n":${T.toFixed(3)},"h":${JSON.stringify(h)},"c":${JSON.stringify(c)},"s":${JSON.stringify(s)},"p":${JSON.stringify(p)},"b":${JSON.stringify(b)},"z":${JSON.stringify(z)},"sc":[${this.score}],"k":${JSON.stringify(this.fields.map(f => [f.id, R1(f.x), R1(f.z), f.r, f.kind, f.team, R1(Math.max(0, f.at - T))]))},"w":${JSON.stringify(this.wisps.map(w => [w.id, R1(w.x), R1(w.z)]))},"e":${this.event ? JSON.stringify([this.event.kind, Math.ceil(this.event.end - T)]) : 0},"mo":${this.boss ? JSON.stringify([this.boss.kind, this.boss.hx, this.boss.hz, Math.ceil(this.boss.hp / this.boss.mhp * 100)]) : 0}`;
  }
  me(h) { const T = this.time; return JSON.stringify({ xp: Math.floor(h.xp), pt: h.points, rk: h.ranks, cd: h.cd.map(c => R1(Math.max(0, c - T))), at: h.order?.t === 'atk' ? h.order.id : h.order?.t === 'move' ? 0 : h.auto || 0, of: h.offer || 0, pk: [...h.pk] }); }
  static roster(g) { return g.heroes.map(h => ({ id: h.id, team: h.team, hero: h.hero, name: h.name, bot: h.bot })); }
}
Object.assign(Game.prototype, Extras);
