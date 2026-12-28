// Příšery z řeky: tříhlavá saň složená z tvarů a Černobog z kostry Hejkala.
import * as T from 'three';
import { build, heroModel, fxMat } from './models.js';
const G = { sph: (r, a = 12, b = 9) => new T.SphereGeometry(r, a, b), cone: (r, h, n = 7) => new T.ConeGeometry(r, h, n), cyl: (a, b, h) => new T.CylinderGeometry(a, b, h, 9) };
const eyeM = {}; const glow = c => (eyeM[c] ||= Object.assign(new T.MeshBasicMaterial({ color: c }), {}));
for (const c of ['#ffd23a', '#c56bff']) glow(c).color.multiplyScalar(2.2);
const own = new Set(), mesh = (l, m) => { const o = build(l, m); o.receiveShadow = true; own.add(o.geometry); return o; };
let parts;
function sanParts() { // geometrie se skládá jen jednou, modely ji sdílejí
  if (parts) return parts; const M = fxMat('salam'), A = '#4c7a34', B = '#2f5426', C = '#b9b06a', H = '#d8cfa4';
  const body = [[G.sph(1.15), A, [0, 1.45, 0], [0, 0, 0], [1, 0.92, 1.55]], [G.sph(0.95), C, [0, 1.12, 0.25], [0, 0, 0], [0.9, 0.75, 1.5]]];
  for (const [x, z] of [[0.85, 0.95], [-0.85, 0.95], [0.9, -0.95], [-0.9, -0.95]]) body.push([G.sph(0.46), A, [x, 1.05, z], [0, 0, 0], [0.8, 1.2, 1]], [G.cyl(0.26, 0.2, 0.9), B, [x * 1.08, 0.5, z]], [G.sph(0.3, 8, 6), B, [x * 1.1, 0.12, z + 0.16], [0, 0, 0], [1, 0.5, 1.4]], ...[-1, 0, 1].map(i => [G.cone(0.07, 0.24, 5), H, [x * 1.1 + i * 0.16, 0.1, z + 0.58], [1.5, 0, 0]]));
  for (let i = 0; i < 9; i++) { const k = i / 8; body.push([G.sph(0.72 * (1 - k * 0.82), 10, 7), i % 2 ? A : B, [Math.sin(k * 3) * 0.7, 1.25 - k * 0.95, -1.4 - k * 3.2]]); } body.push([G.cone(0.3, 0.8, 4), H, [0.1, 0.32, -5], [-1.6, 0, 0], [1, 1, 0.4]]);
  for (let i = 0; i < 7; i++) body.push([G.cone(0.17, 0.62 - Math.abs(i - 2) * 0.06, 5), H, [0, 2.45 - Math.abs(i - 2.5) * 0.13, 1.1 - i * 0.48], [-0.35, 0, 0]]);
  const neck = [], eyes = []; for (let i = 0; i < 7; i++) { const k = i / 6; neck.push([G.sph(0.42 - k * 0.15, 10, 7), i % 2 ? A : B, [0, k * 1.55, Math.sin(k * 1.9) * 0.85]]); if (i > 0) neck.push([G.cone(0.08, 0.3, 4), H, [0, k * 1.55 + 0.32, Math.sin(k * 1.9) * 0.85 - 0.22], [-0.8, 0, 0]]); }
  neck.push([G.sph(0.38), A, [0, 1.68, 1.02], [0, 0, 0], [1, 0.85, 1.15]], [G.sph(0.27), A, [0, 1.62, 1.5], [0, 0, 0], [0.95, 0.65, 1.6]], [G.sph(0.24), C, [0, 1.42, 1.38], [0.18, 0, 0], [0.95, 0.38, 1.7]]);
  for (const s of [1, -1]) { neck.push([G.cone(0.1, 0.62, 6), H, [s * 0.2, 2.02, 0.72], [-0.9, 0, -s * 0.25]], [G.cone(0.035, 0.16, 4), '#fff6dc', [s * 0.15, 1.47, 1.82], [Math.PI, 0, 0]]); eyes.push([G.sph(0.08, 7, 5), '#ffffff', [s * 0.27, 1.8, 1.24]]); }
  const sh = new T.Shape([[0, 0], [0.5, 1.6], [2.9, 2.1], [2.35, 1.1], [2.5, 0.25], [1.6, 0.35], [1.2, -0.5], [0.6, 0]].map(p => new T.Vector2(...p))), wing = [[new T.ShapeGeometry(sh), '#7d3b2a'], ...[[0.5, 1.6, 0], [2.9, 2.1, 0.5], [2.5, 0.25, 0.5]].map(([x, y, q]) => { const l = Math.hypot(x - q, y - q * 3.2); return [G.cyl(0.04, 0.07, l), B, [(x + q) / 2, (y + q * 3.2) / 2, 0], [0, 0, Math.atan2(-(x - q), y - q * 3.2)]]; })];
  return (parts = { body: mesh(body, M), neck: mesh(neck, M), eyes: mesh(eyes, glow('#ffd23a')), wing: mesh(wing, fxMat('leather')) });
}
function san() {
  const p = sanParts(), g = new T.Group(), root = new T.Group(); g.add(root); root.scale.setScalar(1.35); root.add(p.body.clone());
  const necks = [-1, 0, 1].map(i => { const n = new T.Group(); n.position.set(i * 0.55, 1.75, 1.05 - Math.abs(i) * 0.15); n.rotation.y = i * 0.5; n.add(p.neck.clone(), p.eyes.clone()); root.add(n); return n; });
  const wings = [1, -1].map(s => { const w = new T.Group(); w.position.set(s * 0.6, 2, -0.1); w.scale.x = s; w.add(p.wing.clone()); root.add(w); return w; });
  return { g, dispose() {}, update(dt, s) {
    const hit = s.swing > 0 ? Math.sin(s.swing * Math.PI) : 0; root.position.y = Math.abs(Math.sin(s.walk * 0.6)) * 0.12 * s.mv; root.rotation.z = Math.sin(s.walk * 0.6) * 0.04 * s.mv;
    necks.forEach((n, i) => { n.rotation.x = Math.sin(s.t * 1.3 + i * 2) * 0.1 + hit * (i === 1 ? 0.75 : 0.45) - (s.stun ? -0.6 : 0); n.rotation.z = Math.sin(s.t * 0.9 + i * 1.7) * 0.14; n.rotation.y = (i - 1) * (0.5 - hit * 0.35) + Math.sin(s.t * 0.7 + i) * 0.12; });
    wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * -0.35; w.rotation.z = (i ? -1 : 1) * (Math.sin(s.t * 2.2) * 0.16 + hit * 0.35 - 0.1); });
  } };
}
let dark; function cernobog() {
  const o = heroModel('hejkal', '#5b2a96'); dark ||= new T.MeshStandardMaterial({ color: '#3a3148', emissive: '#30104f', emissiveIntensity: 0.1, roughness: 0.42, metalness: 0.35, side: T.DoubleSide });
  o.root.traverse(m => { if (m.isMesh) { const n = m.material.name; if (['hair', 'veil'].includes(n)) m.visible = false; else m.material = n === 'glow' || n === 'eye' || n === 'teamglow' ? glow('#c56bff') : dark; } }); const g = new T.Group(); g.add(o.g); o.g.scale.multiplyScalar(2.1);
  // koruna z krystalů a fialový oheň v hrudi, aby byl ve tmě poznat
  const crown = new T.Group(), cg = new T.ConeGeometry(0.16, 0.9, 5), mats = glow('#c56bff'); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, m = new T.Mesh(cg, mats); m.position.set(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5); crown.add(m); } crown.position.y = 3.2; g.add(crown); own.add(cg);
  return { g, dispose: o.dispose, update: (dt, s) => { o.update(dt, s); crown.rotation.y = s.t * 0.9; crown.position.y = 3.2 + Math.sin(s.t * 1.7) * 0.25; } };
}
export const bossModel = kind => (kind === 'san' ? san() : cernobog());
