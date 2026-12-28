import { Game } from '../server/sim.js'; import { HERO_IDS, MODES } from '../shared/data.js';
const MODE = process.argv[3] || 'full', X = { combos: 0, perks: 0, boss: 0, ev: {} };
const N = +process.argv[2] || 20, W = {}, len = [], win = [0, 0]; let l10 = [], ks = 0; for (const h of HERO_IDS) W[h] = { g: 0, w: 0, k: 0, d: 0, a: 0, dmg: 0 };
const t0 = performance.now(); let ticks = 0;
for (let n = 0; n < N; n++) {
  const pl = []; for (let t = 0; t < 2; t++) { const p = HERO_IDS.slice().sort(() => Math.random() - 0.5).slice(0, MODES[MODE].team); for (const hero of p) pl.push({ team: t, hero, name: hero, bot: 1, skill: 0.8 }); }
  const g = new Game(pl, { mode: MODE }); let ten = 0, ev = []; while (!g.over && g.time < 3600) { g.step(1 / 30); for (const e of g.ev) X.ev[e[0]] = (X.ev[e[0]] || 0) + 1; g.ev.length = 0; ticks++; if (!ten && g.heroes.some(h => h.lvl === 10)) ten = g.time; }
  if (g.over?.winner >= 0) win[g.over.winner]++; for (const h of g.heroes) { X.combos += h.combos / 2; X.perks += h.pk.size; } X.boss += Math.max(...g.heroes.map(h => h.bosses)); len.push((g.time / 60).toFixed(1)); l10.push((ten / 60).toFixed(1)); ks += g.score[0] + g.score[1];
  for (const h of g.heroes) { const w = W[h.hero]; w.g++; w.k += h.kills; w.d += h.deaths; w.a += h.assists; w.dmg += h.dealt; if (g.over?.winner === h.team) w.w++; }
}
console.log('minuty', len.join(' '), '\nlvl10', l10.join(' '), '\nvýhry', win, 'killů/hru', ks / N, 'ms/tick', ((performance.now() - t0) / ticks).toFixed(3));
for (const h of HERO_IDS) { const w = W[h]; console.log(h.padEnd(11), 'her', w.g, 'výhry', (w.w / w.g * 100).toFixed(0) + '%', 'KDA', (w.k / w.g).toFixed(1), (w.d / w.g).toFixed(1), (w.a / w.g).toFixed(1), 'dmg', Math.round(w.dmg / w.g)); }
console.log('na zápas: kombinací', X.combos / N, 'vylepšení', X.perks / N, 'příšer', X.ev.bossdead / N, 'událostí', X.ev.event / N, 'bludiček', X.ev.wisp / N);
