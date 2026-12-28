// Mapa: zrcadlově souměrná podle řeky (x = z). Úsvit vlevo dole, Soumrak vpravo nahoře.
import { TOWER, CORE } from './data.js';
export const S = 128;
export const BASES = [{ x: 17, z: 111 }, { x: 111, z: 17 }];
export const LANE_NAMES = ['horní linka', 'střední linka', 'dolní linka'];
export const LANES = [
  [[17, 111], [16, 98], [16, 26], [18.5, 18.5], [26, 16], [98, 16], [111, 17]],
  [[17, 111], [64, 64], [111, 17]],
  [[17, 111], [30, 112], [102, 112], [109.5, 109.5], [112, 102], [112, 30], [111, 17]],
];
export const STRUCTS = [
  { team: 0, lane: 0, x: 11.5, z: 62 }, { team: 0, lane: 1, x: 44, z: 77 }, { team: 0, lane: 2, x: 66, z: 116.5 },
  { team: 1, lane: 0, x: 62, z: 11.5 }, { team: 1, lane: 1, x: 77, z: 44 }, { team: 1, lane: 2, x: 116.5, z: 66 },
  { team: 0, lane: -1, x: 15, z: 113 }, { team: 1, lane: -1, x: 113, z: 15 },
].map(s => ({ ...s, r: s.lane < 0 ? CORE.r : TOWER.r }));

const segD = (px, pz, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
};
export const laneDist = (x, z) => {
  let m = 1e9;
  for (const l of LANES) for (let i = 1; i < l.length; i++) m = Math.min(m, segD(x, z, l[i - 1], l[i]));
  return m;
};
export const riverHalf = (x, z) => 4.6 + 0.8 * Math.cos((x + z - S) * 0.14);
export const riverDist = (x, z) => Math.abs(x - z) / Math.SQRT2;
export const inRiver = (x, z) => riverDist(x, z) < riverHalf(x, z);
export const sideOf = (x, z) => (x < z ? 0 : 1);

let seed = 20261;
export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const lat = Array.from({ length: 1024 }, rnd);
export const noise = (x, z) => {
  const xi = Math.floor(x), zi = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - xi), v = f(z - zi);
  const g = (a, b) => lat[((a & 31) * 32 + (b & 31))];
  return (g(xi, zi) * (1 - u) + g(xi + 1, zi) * u) * (1 - v) + (g(xi, zi + 1) * (1 - u) + g(xi + 1, zi + 1) * u) * v;
};
// překážky vzniknou v jedné čtvrtině a zrcadlí se, aby byla mapa férová
export const OBST = [];
for (let gx = 5; gx < S; gx += 2.5) for (let gz = 5; gz < S; gz += 2.5) {
  const x = gx + rnd() * 1.3 - 0.65, z = gz + rnd() * 1.3 - 0.65, k = rnd(), sz = 0.85 + rnd() * 0.45;
  if (x >= z - 1 || x + z >= S - 1) continue;
  if (laneDist(x, z) < 6.6 || riverDist(x, z) < riverHalf(x, z) + 1.6) continue;
  if (Math.hypot(x - BASES[0].x, z - BASES[0].z) < 23) continue;
  if (STRUCTS.some(s => Math.hypot(s.x - x, s.z - z) < 5)) continue;
  if (noise(x * 0.17 + 3, z * 0.17 + 9) < 0.47) continue;
  const o = { rock: k < 0.13, r: sz };
  for (const [ox, oz] of [[x, z], [z, x], [S - z, S - x], [S - x, S - z]]) OBST.push({ ...o, x: ox, z: oz });
}
export const grid = new Uint8Array(S * S); // 1 = neprůchozí
for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
  const cx = x + 0.5, cz = z + 0.5;
  let b = cx < 5 || cz < 5 || cx > S - 5 || cz > S - 5;
  if (!b) for (const o of OBST) if (Math.hypot(o.x - cx, o.z - cz) < o.r + 0.45) { b = true; break; }
  if (!b) for (const s of STRUCTS) if (Math.hypot(s.x - cx, s.z - cz) < s.r + 0.3) { b = true; break; }
  grid[z * S + x] = b ? 1 : 0;
}
{ // uzavřené kapsy v lese zrušíme, ať se nikdo nezasekne
  const seen = new Uint8Array(S * S), q = [64 * S + 64]; seen[q[0]] = 1;
  while (q.length) { const c = q.pop(); for (const d of [1, -1, S, -S]) { const n = c + d; if (!seen[n] && !grid[n]) { seen[n] = 1; q.push(n); } } }
  for (let i = 0; i < grid.length; i++) if (!seen[i]) grid[i] = 1;
}
export const blocked = (x, z) => { const a = x | 0, b = z | 0; return a < 0 || b < 0 || a >= S || b >= S || grid[b * S + a] === 1; };
export const clear = (x, z, X, Z) => {
  const n = Math.ceil(Math.hypot(X - x, Z - z) / 0.35);
  for (let i = 1; i <= n; i++) if (blocked(x + (X - x) * i / n, z + (Z - z) * i / n)) return false;
  return true;
};
export function nearestOpen(x, z) {
  x = Math.max(1, Math.min(S - 1.01, x)); z = Math.max(1, Math.min(S - 1.01, z));
  if (!blocked(x, z)) return [x, z];
  for (let r = 0.7; r < 60; r += 0.7) {
    const n = Math.ceil(r * 6);
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (!blocked(X, Z)) return [X, Z]; }
  }
  return [64.5, 64.5];
}
const G = new Float32Array(S * S), from = new Int32Array(S * S), mark = new Uint32Array(S * S), done = new Uint32Array(S * S);
let run = 0;
export function findPath(x, z, tx, tz) {
  [tx, tz] = nearestOpen(tx, tz);
  if (clear(x, z, tx, tz)) return [[tx, tz]];
  const [sx, sz] = nearestOpen(x, z);
  const s = (sz | 0) * S + (sx | 0), e = (tz | 0) * S + (tx | 0), ex = tx | 0, ez = tz | 0;
  run++;
  const hk = [], hv = [];
  const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => {
    const r = hv[0], k = hk.pop(), v = hv.pop(), n = hk.length; if (!n) return r;
    let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; }
    hk[i] = k; hv[i] = v; return r;
  };
  const h = c => { const dx = Math.abs(c % S - ex), dz = Math.abs((c / S | 0) - ez); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  G[s] = 0; mark[s] = run; from[s] = -1; push(h(s), s);
  while (hk.length) {
    const c = pop(); if (c === e) break; if (done[c] === run) continue; done[c] = run;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const n = c + dz * S + dx; if (grid[n]) continue;
      if (dx && dz && (grid[c + dx] || grid[c + dz * S])) continue;
      const g = G[c] + (dx && dz ? 1.414 : 1);
      if (mark[n] !== run || g < G[n] - 1e-4) { mark[n] = run; G[n] = g; from[n] = c; push(g + h(n), n); }
    }
  }
  if (mark[e] !== run) return [[sx, sz]];
  const pts = [[tx, tz]]; for (let c = from[e]; c !== -1 && c !== s; c = from[c]) pts.push([c % S + 0.5, (c / S | 0) + 0.5]);
  pts.reverse();
  const out = []; let ax = x, az = z, i = 0;
  if (blocked(x, z)) { out.push([sx, sz]); ax = sx; az = sz; }
  while (i < pts.length) { let j = Math.min(pts.length - 1, i + 40); while (j > i && !clear(ax, az, pts[j][0], pts[j][1])) j--; out.push(pts[j]); [ax, az] = pts[j]; i = j + 1; }
  return out;
}
// poloha podél linky (0 = báze Úsvitu)
const LEN = LANES.map(l => { const a = [0]; for (let i = 1; i < l.length; i++) a.push(a[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); return a; });
export const laneLen = l => LEN[l][LEN[l].length - 1];
export function laneAt(l, s) {
  const L = LANES[l], A = LEN[l]; s = Math.max(0, Math.min(laneLen(l), s));
  let i = 1; while (i < A.length - 1 && A[i] < s) i++;
  const t = (s - A[i - 1]) / (A[i] - A[i - 1]); return [L[i - 1][0] + (L[i][0] - L[i - 1][0]) * t, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * t];
}
export function laneProject(l, x, z) {
  const L = LANES[l], A = LEN[l]; let best = 1e9, s = 0;
  for (let i = 1; i < L.length; i++) {
    const [ax, az] = L[i - 1], dx = L[i][0] - ax, dz = L[i][1] - az, q = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / q));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) { best = d; s = A[i - 1] + t * Math.sqrt(q); }
  }
  return s;
}
