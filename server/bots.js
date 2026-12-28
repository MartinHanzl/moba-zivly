// Boti: drží linku, poslouchají stejná pravidla i příkazy jako hráči.
import * as M from '../shared/map.js';
import { canRank, comboOf } from '../shared/data.js';
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const START = [1, 0, 2, 0, 2];

function pickLane(g, h) {
  const foe = 1 - h.team, up = l => g.structs.some(s => s.team === foe && s.lane === l && s.hp > 0);
  const own = START[h.slot];
  if (up(own) && g.time < 600) return own;
  const ls = [1, 0, 2].filter(up); if (up(own) && ls.length > 1 && h.slot % 2) return own;
  return ls[0];
}
export function botThink(g, h) {
  const T = g.time;
  if (h.points > 0) for (const i of [2, h.d.ab[0].dmg ? 0 : 1, 1, 0]) if (canRank(h.lvl, h.ranks, i) && !(i !== 2 && h.lvl === 1 && !h.d.ab[i].dmg && canRank(1, h.ranks, 1 - i) && h.d.ab[1 - i].dmg)) { g.cmd(h, { t: 'lvl', i }); break; }
  if (h.offer) g.takePerk(h, Math.random() * h.offer.length | 0);
  if (h.hp <= 0 || h.stun > T || h.dash) return;
  const foe = 1 - h.team, hp = h.hp / h.mhp, base = M.BASES[h.team];
  const foes = g.heroes.filter(e => e.team === foe && e.hp > 0 && e.prot <= T && D(e, h) < 15 && g.visible(h.team, e)).sort((a, b) => D(a, h) - D(b, h));
  const pals = g.heroes.filter(e => e.team === h.team && e !== h && e.hp > 0 && D(e, h) < 15);
  const tw = g.structs.find(s => s.team === foe && s.hp > 0 && D(s, h) < s.range + 4);
  const tank = tw ? [...g.units.values()].filter(u => u.k === 'c' && u.team === h.team && D(u, tw) < tw.range).length : 0;
  const threat = tw && D(tw, h) < tw.range + 1.6 && (tank < 1 || g.units.get(tw.tgt) === h);

  // ústup a léčení
  if (h.back && hp > 0.85 && h.mp > h.mmp * 0.6) h.back = false;
  if (hp < 0.3 || (hp < 0.42 && foes.length > pals.length + 1)) h.back = true;
  if (h.back) {
    const e = foes[0];
    if (e && D(e, h) < 9 && Math.random() < h.skill) { const d = D(h, base) || 1, bx = h.x + (base.x - h.x) / d * 9, bz = h.z + (base.z - h.z) / d * 9; for (let i = 0; i < 3; i++) { const a = h.d.ab[i]; if (a.k === 'dash') { if (g.cast(h, i, bx, bz)) return; } else if (i < 2 && (a.stun || a.root || a.push || a.slow)) { if (D(e, h) < (a.range || a.r) && g.cast(h, i, e.x, e.z)) return; } else if ((a.shield || a.heal) && g.cast(h, i, h.x, h.z)) return; } }
    if (D(h, base) > 5) g.goto(h, base.x + 3 - h.team * 6, base.z - 3 + h.team * 6); else h.order = null; return;
  }
  if (threat && !(tw.hp < 250)) { const d = D(h, tw) || 1; g.goto(h, h.x + (h.x - tw.x) / d * 6, h.z + (h.z - tw.z) / d * 6); return; }

  // léčení a štíty pro spojence
  if (Math.random() < h.skill) for (let i = 0; i < 2; i++) {
    const a = h.d.ab[i]; if (a.k !== 'zone' || a.dmg) continue;
    const p = [h, ...pals].filter(u => D(u, h) < a.range + 2).sort((x, y) => x.hp / x.mhp - y.hp / y.mhp)[0]; if (p && (a.heal ? p.hp / p.mhp < 0.65 : foes.length && p.hp / p.mhp < 0.8) && g.cast(h, i, p.x, p.z)) return;
  }
  // souboj hrdinů
  const pow = u => u.hp * (0.6 + 0.1 * u.lvl); let mine = pow(h), their = 0; for (const p of pals) mine += pow(p); for (const e of foes) their += pow(e);
  if (foes.length) {
    // cíl, na kterém spoluhráč nechal živel, láká ke kombinaci
    const val = u => u.hp / u.mhp * 10 + D(u, h) * 0.5 - (u.mark?.t > T && u.mark.src !== h.id && comboOf(u.mark.el, h.d.el) ? 3 : 0);
    const e = foes.slice().sort((a, b) => val(a) - val(b))[0], d = D(e, h);
    const ft = g.structs.find(s => s.team === foe && s.hp > 0 && D(s, e) < s.range + 2), dive = ft && !(e.hp < h.d.dmg[0] * 3 && hp > 0.6);
    const go = mine > their * 0.8 && !dive;
    if (Math.random() < 0.35 + 0.6 * h.skill) for (const i of [2, 0, 1]) {
      const a = h.d.ab[i]; if (h.ranks[i] < 1 || h.cd[i] > T || (!a.dmg && a.k === 'zone')) continue;
      if (i === 2 && !(go && (e.hp / e.mhp < 0.75 || foes.length > 1))) continue;
      if (a.k === 'dash' && !(go && hp > 0.45 && d > h.d.range)) continue;
      const t = (a.delay || 0) + (a.sp ? d / a.sp : 0.05), n = (1.05 - h.skill) * 3 * (Math.random() - 0.5), l = e.moving ? 0.75 * h.skill : 0, sp = g.speed(e);
      const x = e.x + Math.cos(e.face) * sp * t * l + n, z = e.z + Math.sin(e.face) * sp * t * l + n, reach = a.aim === 'self' ? (a.r ? a.r - 0.6 : h.d.range + 2) : a.range + (a.aim === 'area' ? a.r * 0.5 : 0);
      if (Math.hypot(x - h.x, z - h.z) < reach && (a.aim !== 'self' || a.r || go) && g.cast(h, i, x, z)) return;
    }
    if (go && d < 13) { g.cmd(h, { t: 'atk', id: e.id }); return; }
    if (!go && d < 8) { const q = D(h, base) || 1; g.goto(h, h.x + (base.x - h.x) / q * 8, h.z + (base.z - h.z) / q * 8); return; }
  }
  // blesk nebo dech příšery: uhnout
  const hot = g.fields.find(f => f.at > T && D(f, h) < f.r + 0.8); if (hot && Math.random() < h.skill) { const d = D(hot, h) || 1; g.goto(h, h.x + (h.x - hot.x) / d * 4, h.z + (h.z - hot.z) / d * 4); return; }
  if (!foes.length) {
    const w = g.wisps.find(w => D(w, h) < 11); if (w && !threat) { g.goto(h, w.x, w.z); return; }
    // příšera: vyrazí skupina, nebo se přidají k tomu, kdo už bojuje
    const m = g.boss; if (m && hp > 0.55) {
      const near = g.heroes.filter(p => p.team === h.team && p.hp > 0 && D(p, m) < 16).length, join = T - m.combat < 4 && D(h, m) < 26 && near > 0, lead = h.lvl >= 5 && T > m.born + 12 && (g.mode.team < 3 || h.slot % 2 === 0);
      if (join || lead) { if (D(h, m) > 11 || (near < 2 && T - m.combat > 4)) { const d = D(h, m); if (d > 9) g.goto(h, m.x, m.z); return; } if (Math.random() < 0.4) for (let i = 0; i < 2; i++) { const a = h.d.ab[i]; if (a.dmg && a.k !== 'dash' && D(h, m) < (a.range || a.r) && g.cast(h, i, m.x, m.z)) return; } g.cmd(h, { t: 'atk', id: m.id }); return; }
    }
  }
  // linka
  const lane = pickLane(g, h);
  const dir = h.team ? -1 : 1, L = M.laneLen(lane), my = [], them = [];
  for (const u of g.units.values()) if (u.k === 'c' && u.lane === lane) (u.team === h.team ? my : them).push(M.laneProject(lane, u.x, u.z) * dir);
  const ownT = g.structs.find(s => s.team === h.team && s.lane === lane && s.hp > 0), home = (ownT ? M.laneProject(lane, ownT.x, ownT.z) : h.team ? L - 18 : 18) * dir;
  let front = my.length ? Math.max(...my) : home; if (T < 12) front = home;
  if (tw && (tank >= 1 || tw.hp < 250) && D(tw, h) < tw.range + 4 && g.canHit(h, tw)) {
    const a0 = h.d.ab[0]; if (h.d.passive.id === 'miner' && h.mp > h.mmp * 0.5) g.cast(h, 0, tw.x, tw.z);
    g.cmd(h, { t: 'atk', id: tw.id }); return;
  }
  const s = Math.max(home, front - (h.d.range > 4 ? 4 : 1)), at = M.laneProject(lane, h.x, h.z) * dir, [lx, lz] = M.laneAt(lane, s * dir), off = Math.hypot(h.x - lx, h.z - lz);
  if (off > 9) { g.goto(h, lx, lz); return; }
  const cr = g.near(h.x, h.z, h.d.range + 3, u => u.k === 'c' && u.team === foe);
  if (cr.length && at < front + 3) {
    if (cr.length >= 3 && h.mp > h.mmp * 0.55 && Math.random() < 0.3 * h.skill) for (let i = 0; i < 2; i++) { const a = h.d.ab[i]; if (a.dmg && a.k !== 'dash' && !a.stun && !a.root) { const c = cr[1]; if (D(c, h) < (a.range || a.r) && g.cast(h, i, c.x, c.z)) return; } }
    const w = cr.sort((a, b) => a.hp - b.hp)[0]; g.cmd(h, { t: 'atk', id: w.id }); return;
  }
  g.cmd(h, { t: 'amove', x: lx + (Math.random() - 0.5) * 3, z: lz + (Math.random() - 0.5) * 3 });
}
