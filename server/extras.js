// Pravidla navíc: noc a viditelnost, kombinace živlů, příšery, vylepšení, události a tituly. Metody se přidávají do třídy Game.
import { HEROES, PERKS, PERK_LEVELS, COMBOS, comboOf, MONSTERS, TITLES, isNight } from '../shared/data.js';
import * as M from '../shared/map.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), R1 = v => Math.round(v * 10) / 10;
const pick = a => a[Math.random() * a.length | 0];
const LAIRS = [[36, 36], [92, 92]], SKY = { id: 0, k: 'n', team: 2, hp: 1, x: 0, z: 0 };
export const SIGHT = { h: 14, s: 16, c: 8 };

export const Extras = {
  initExtras() {
    const m = this.mode; this.fields = []; this.wisps = []; this.later = []; this.boss = null; this.bossAt = m.boss; this.event = null; this.eventAt = m.event; this.lastEvent = ''; this.eyes = [null, null]; this.eyesT = -1;
    for (const h of this.heroes) Object.assign(h, { ab: h.d.ab.map(a => ({ ...a })), pk: new Set(), offer: null, owed: 0, saveAt: 0, blind: 0, shown: 0, tdmg: 0, bdmg: 0, taken: 0, healed: 0, combos: 0, bosses: 0 });
  },
  night() { return isNight(this.time, this.mode.phase); },

  // ── viditelnost: ve dne je vidět všechno, v noci jen okolí vlastních hrdinů, věží a jednotek
  sees(team, x, z) {
    if (team === undefined || !this.night()) return true;
    if (this.eyesT !== this.time) { this.eyesT = this.time; this.eyes = [null, null]; }
    const e = this.eyes[team] ||= [...this.units.values()].filter(u => u.team === team && u.hp > 0).map(u => [u.x, u.z, (SIGHT[u.k] + (u.k === 'h' ? (u.d.dn?.sight || 0) + (u.pk.has('sova') ? 6 : 0) : 0)) ** 2]);
    return e.some(q => (q[0] - x) ** 2 + (q[1] - z) ** 2 <= q[2]);
  },
  visible(team, u) {
    if (team === undefined || u.team === team || u.k === 's') return true;
    const near = r => this.heroes.some(h => h.team === team && h.hp > 0 && D(h, u) < r);
    if (this.fields.some(f => f.kind === 'para' && f.team === u.team && D(f, u) < f.r) && !near(4)) return false;
    return this.sees(team, u.x, u.z) || (u.shown > this.time && near(24)); // kdo útočí, na chvíli se prozradí
  },
  eventFor(team, e) {
    const u = this.units.get(e[1]);
    if (e[0] === 'cast' || e[0] === 'atk') return !u || this.visible(team, u);
    if (e[0] === 'boom' || e[0] === 'land') return this.sees(team, e[3], e[4]);
    if (e[0] === 'cd') return this.sees(team, e[2], e[3]);
    if (e[0] === 'perk') return u?.team === team; if (e[0] === 'wisp') return u?.team === team || this.sees(team, e[2], e[3]);
    if (e[0] === 'combo') return this.units.get(e[5])?.team === team || this.sees(team, e[2], e[3]); if (e[0] === 'strike') return this.sees(team, e[2], e[3]);
    if (e[0] === 'spawn') return u?.team === team || this.sees(team, e[2], e[3]);
    return true;
  },

  // ── kombinace živlů: dvě kouzla různých spoluhráčů na stejném cíli
  mark(src, u) {
    if (u.k !== 'h' && u.k !== 'm') return; const T = this.time, el = src.d.el, m = u.mark, on = m && m.t > T && m.team === src.team;
    const kind = on && m.src !== src.id && comboOf(m.el, el);
    if (kind && (u.comboT || 0) <= T) { u.mark = null; u.comboT = T + 3; this.combo(kind, src, this.units.get(m.src), u); } else if (!on || !kind) u.mark = { el, src: src.id, team: src.team, t: T + 3.5 };
  },
  combo(kind, src, pal, u) {
    const T = this.time, c = COMBOS[kind], x = u.x, z = u.z, pow = src.pk.has('zivelnik') || pal?.pk.has('zivelnik') ? 1.5 : 1, base = (70 + 14 * ((src.lvl + (pal?.lvl || src.lvl)) / 2)) * pow;
    src.combos++; if (pal) { pal.combos++; if (u.k === 'h') u.hits.set(pal.id, T); }
    this.emit('combo', kind, R1(x), R1(z), c.r, src.id, pal?.id || 0);
    for (const v of this.near(x, z, c.r, v => v.k !== 's' && this.canHit(src, v))) {
      this.damage(src, v, base * c.dmg, 'combo'); if (v.hp <= 0) continue;
      if (c.stun) this.stunFor(v, c.stun); if (c.burn) { v.burn = T + 3; v.burnD = base * 0.12; v.burnS = src; }
    }
    if (c.dur) this.fields.push({ id: this.nid++, kind, x, z, r: c.r, team: src.team, src, at: T, end: T + c.dur, next: T, base });
  },
  stunFor(u, s) { if (u.boss || u.k === 'm') s *= 0.3; u.stun = Math.max(u.stun, this.time + s); u.wind = null; },
  fieldStep() {
    const T = this.time;
    this.fields = this.fields.filter(f => {
      if (T < f.at) return true; const c = COMBOS[f.kind];
      if (!c) { for (const u of this.near(f.x, f.z, f.r, u => u.k !== 's' && u.k !== 'm' && this.canHit(f.src, u))) this.damage(f.src, u, f.dmg, 'sky'); this.emit('strike', f.kind, R1(f.x), R1(f.z), f.r); return false; }
      if (T >= f.next) { f.next += 0.25; for (const u of this.near(f.x, f.z, f.r, u => u.k !== 's' && this.canHit(f.src, u))) { if (c.slow) this.slow(u, c.slow, 0.4); if (c.blind) u.blind = T + 0.5; if (c.tick) this.damage(f.src, u, f.base * c.tick * 0.25, 'burn'); } }
      return T < f.end;
    });
  },

  // ── příšery v řece
  bossStep(dt) {
    const T = this.time, min = T / 60, m = this.boss;
    if (!m) {
      if (T < this.bossAt) return; const kind = this.night() ? 'cernobog' : 'san', [x, z] = pick(LAIRS), hp = (1500 + 230 * min) * this.mode.bossHp;
      this.boss = this.add({ k: 'm', kind, team: 2, x, z, hx: x, hz: z, r: 1.6, hp, mhp: hp, dmg: 62 + 5 * min, as: 1.5, range: 6, next: 0, tgt: 0, spec: 0, born: T, face: 0 }); this.emit('boss', kind, x, z); return;
    }
    m.moving = 0; if (m.stun > T) return; const home = { x: m.hx, z: m.hz }; let t = this.units.get(m.tgt);
    if (!this.canHit(m, t) || D(t, home) > 15) { t = this.heroes.filter(h => this.canHit(m, h) && D(h, home) < 11 && T - m.combat < 4).sort((a, b) => D(a, m) - D(b, m))[0]; m.tgt = t?.id || 0; }
    if (!t) { if (D(m, home) > 0.6) this.moveTo(m, m.hx, m.hz, dt); if (T - m.combat > 4) m.hp = Math.min(m.mhp, m.hp + m.mhp * 0.08 * dt); return; }
    if (T >= m.spec) { if (m.spec) { this.fields.push({ id: this.nid++, kind: 'dech', x: t.x, z: t.z, r: 3.6, team: 2, src: m, at: T + 1.1, end: T + 1.2, dmg: m.dmg * 1.8 }); m.spec = T + 6; } else m.spec = T + 3; }
    if (this.inRange(m, t)) this.attack(m, t); else if (!m.wind) this.chase(m, t, dt);
  },
  bossDied(m, src) {
    this.units.delete(m.id); this.boss = null; this.bossAt = this.time + this.mode.bossEvery; const team = src.team; if (team > 1) return;
    for (const h of this.heroes) if (h.team === team) { this.gain(h, 130); if (h.hp > 0 && D(h, m) < 22) h.bosses++; }
    // poražená příšera se přidá k vítězům a jde bořit nejbližší věž
    const off = l => { const [x, z] = M.laneAt(l, M.laneProject(l, m.x, m.z)); return Math.hypot(x - m.x, z - m.z); };
    const lane = this.mode.lanes.filter(l => this.structs.some(s => s.team !== team && s.lane === l && s.hp > 0)).sort((a, b) => off(a) - off(b))[0] ?? 1, hp = (1300 + 90 * this.time / 60) * this.mode.bossHp;
    this.add({ k: 'c', boss: m.kind, team, lane, rng: true, x: m.x, z: m.z, r: 1.4, hp, mhp: hp, dmg: 65 + 3 * this.time / 60, as: 1.3, range: 5, next: 0, scan: 0, tgt: 0, off: 0 });
    this.emit('bossdead', m.kind, team, R1(m.x), R1(m.z), lane);
  },

  // ── vylepšení na 3., 6. a 9. levelu
  levelPerk(h) { if (PERK_LEVELS.includes(h.lvl)) { h.owed++; if (!h.offer) this.rollPerks(h); } },
  rollPerks(h) {
    const own = [], any = [];
    for (const [id, p] of Object.entries(PERKS)) { if (p.slot) h.d.ab.forEach((a, i) => { if (i < 2 && p.slot(a) && !h.pk.has(`${id}:${i}`)) own.push(`${id}:${i}`); }); else if (!h.pk.has(id)) any.push(id); }
    const mix = a => { for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const o = mix(own).slice(0, 1); h.offer = o.concat(mix(any).slice(0, 3 - o.length));
  },
  takePerk(h, i) {
    if (!h.offer || !Number.isInteger(i) || !h.offer[i]) return; const id = h.offer[i], [n, s] = id.split(':'), a = h.ab[s]; h.pk.add(id); h.offer = null; h.owed--;
    if (n === 'dub') { h.mhp += 220; if (h.hp > 0) h.hp += 220; }
    if (n === 'dlouho') a.dur *= 1.5; if (n === 'okovy') for (const k of ['stun', 'root']) if (a[k]) a[k] = a[k].map(v => v * 1.35);
    if (n === 'troj') a.split = 1; if (n === 'ozvena') a.echo = 1; if (n === 'lovec') a.reset = 1;
    this.emit('perk', h.id, id); if (h.owed > 0) this.rollPerks(h);
  },
  // násobič poškození podle vylepšení a denní doby
  power(h, u, kind) {
    const p = h.pk; let k = 1; if (kind === 'atk' && p.has('paze')) k *= 1.18; if (kind === 'abl' && p.has('krev')) k *= 1.14;
    if (p.has('kat') && u.hp < u.mhp * 0.35) k *= 1.2; if (p.has('beran') && u.k === 's') k *= 1.3; const n = this.night(); if (n && p.has('sova')) k *= 1.08;
    if (h.d.dn?.dmg && h.d.dn.night === n) k *= 1 + h.d.dn.dmg; return k;
  },

  // ── události
  eventStep(dt) {
    const T = this.time, e = this.event;
    if (!e) {
      if (T < this.eventAt || T > this.mode.time - 20) return; const kinds = ['povoden', 'bourka']; if (this.night()) kinds.push('bludicky', 'bludicky'); const kind = pick(kinds.filter(k => k !== this.lastEvent));
      this.lastEvent = kind; this.event = { kind, end: T + 25, next: T + 2 }; this.emit('event', kind);
      if (kind === 'bludicky') for (let i = 0; i < 4; i++) { let x, z; do { x = 14 + Math.random() * 100; z = 14 + Math.random() * 100; } while (M.blocked(x, z) || M.blocked(z, x)); for (const [a, b] of [[x, z], [z, x]]) this.wisps.push({ id: this.nid++, x: a, z: b, ph: Math.random() * 6 }); }
      return;
    }
    if (e.kind === 'bourka' && T >= e.next) {
      e.next = T + 0.8; const live = this.heroes.filter(h => h.hp > 0), h = pick(live); if (h) { const a = Math.random() * 6.283, r = Math.random() * 7; this.fields.push({ id: this.nid++, kind: 'blesk', x: h.x + Math.cos(a) * r, z: h.z + Math.sin(a) * r, r: 2.6, team: 2, src: SKY, at: T + 1.1, end: T + 1.2, dmg: 70 + 9 * T / 60 }); }
    }
    this.wisps = this.wisps.filter(w => {
      const x = w.x + Math.cos(T * 0.7 + w.ph) * 1.4 * dt, z = w.z + Math.sin(T * 0.9 + w.ph) * 1.4 * dt; if (!M.blocked(x, z)) { w.x = x; w.z = z; }
      const h = this.heroes.find(h => h.hp > 0 && D(h, w) < 1.9); if (!h) return true;
      this.heal(h, h, h.mhp * 0.18); h.mp = Math.min(h.mmp, h.mp + h.mmp * 0.3); h.hasteP = 0.2; h.haste = T + 4; this.gain(h, 45); this.emit('wisp', h.id, R1(w.x), R1(w.z)); return false;
    });
    if (T >= e.end) { this.event = null; this.wisps = []; this.eventAt = T + this.mode.eventEvery; }
  },
  flooded(u) { return this.event?.kind === 'povoden' && M.riverDist(u.x, u.z) < M.riverHalf(u.x, u.z) + 4; },
  extraStep(dt) { const T = this.time; this.fieldStep(); this.bossStep(dt); this.eventStep(dt); if (this.later.length) this.later = this.later.filter(q => { if (T < q.at) return true; q.fn(); return false; }); },

  // ── nejlepší hráč a tituly na konci
  awards() {
    const H = this.heroes, sc = h => h.kills * 3 + h.assists * 1.5 - h.deaths * 1.5 + h.dealt / 900 + h.tdmg / 700 + h.healed / 700 + h.combos + h.bosses * 2 + (this.over?.winner === h.team ? 3 : 0);
    const mvp = H.slice().sort((a, b) => sc(b) - sc(a))[0].id, titles = {}; for (const [k, t] of Object.entries(TITLES)) { const h = H.slice().sort((a, b) => b[k] - a[k])[0]; if (h[k] >= t.min && (titles[h.id] || []).length < 2) (titles[h.id] ||= []).push(k); }
    return { mvp, titles };
  },
};
