// Efekty: částice, krátké animace, střely a oblasti.
import * as T from 'three';
import { scene, cam, groundY } from './world.js';
import { build, fxMat } from './models.js';
import { HEROES } from '../shared/data.js';
import { decal, moveDecal, freeDecal, beamMesh, tail, clearDecals, setBudget } from './decals.js';
export const PAL = { fire: ['#ffd76a', '#ff8a2b', '#e2401b'], water: ['#e2fbff', '#5cc8f5', '#2478c8'], earth: ['#e6dc9a', '#a8984f', '#6b5636'], air: ['#ffffff', '#bff3e6', '#8fb8e8'] };
const N = 3500, ext = new Float32Array(N * 2), pos = new Float32Array(N * 3), col = new Float32Array(N * 4), siz = new Float32Array(N), P = Array.from({ length: N }, () => ({ l: 0 })); let pi = 0;
const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('c', new T.BufferAttribute(col, 4)); geo.setAttribute('s', new T.BufferAttribute(siz, 1)); geo.setAttribute('e', new T.BufferAttribute(ext, 2));
const pm = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { h: { value: 900 } }, vertexShader: 'attribute vec4 c; attribute float s; attribute vec2 e; varying vec4 v; varying vec2 w; uniform float h; void main(){ v=c; w=e; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=s*h/-m.z; gl_Position=projectionMatrix*m; }', fragmentShader: `varying vec4 v; varying vec2 w; float h(vec2 a){return fract(sin(dot(a,vec2(41.3,289.1)))*4375.5);} float n(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){ vec2 p=gl_PointCoord-.5; float d=length(p); if(d>.5||v.a<.01)discard; float q=n(p*5.+w.y*40.)*.65+n(p*11.+w.y*90.)*.35; float a=v.a*smoothstep(.5,.08,d+(q-.5)*.34); vec3 c=v.rgb*(.75+.5*q)*(1.+w.x*2.2*smoothstep(.45,.0,d)); gl_FragColor=vec4(c*a,a*(1.-w.x)); }` });
const pts = new T.Points(geo, pm); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
const tc = new T.Color(); let dens = 1; export function setDetail(low) { dens = low ? 0.5 : 1; setBudget(low); }
export function puff(x, y, z, o = {}) {
  let n = o.n || 1; if (dens < 1) { n *= dens; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); if (!n) return; } const gy = groundY(x, z); for (let i = 0; i < n; i++) {
    const p = P[pi = (pi + 1) % N], a = Math.random() * 6.283, sp = (o.sp || 0) * (0.4 + Math.random() * 0.8), sr = (o.spread || 0) * Math.sqrt(Math.random()), b = Math.random() * 6.283;
    p.e = o.e ?? (o.c === PAL.fire ? 0.8 : o.c === PAL.air ? 0.3 : o.c === PAL.water ? 0.15 : 0); p.k = Math.random(); p.fl = gy; p.x = x + Math.cos(b) * sr; p.y = gy + y + Math.random() * (o.h || 0); p.z = z + Math.sin(b) * sr; p.vx = Math.cos(a) * sp + (o.vx || 0); p.vz = Math.sin(a) * sp + (o.vz || 0); p.vy = (o.vy || 0) * (0.5 + Math.random()); p.g = o.g || 0; p.l = p.L = (o.life || 0.6) * (0.6 + Math.random() * 0.7); p.s = (o.size || 0.4) * (0.6 + Math.random() * 0.8); p.gr = o.grow || 0; p.a = o.a || 0.9;
    const c = o.c; tc.set(Array.isArray(c) ? c[Math.random() * c.length | 0] : c || '#fff'); p.r = tc.r; p.gg = tc.g; p.b = tc.b;
  }
}
const live = []; export const anim = (obj, dur, fn, end) => { if (obj) scene.add(obj); live.push({ obj, t: 0, dur, fn, end }); fn(0, obj); };
const free = o => o.traverse(m => { if (m.geometry && !m.userData.keep) m.geometry.dispose(); if (m.material && m.userData.own) m.material.dispose(); });
export function step(dt) {
  pm.uniforms.h.value = innerHeight * Math.min(devicePixelRatio, 2) * 1.45;
  for (let i = 0; i < N; i++) { const p = P[i]; if (p.l > 0) { p.l -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y = Math.max(p.fl + 0.05, p.y + p.vy * dt); p.z += p.vz * dt; const k = Math.max(0, p.l / p.L); pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; col[i * 4] = p.r; col[i * 4 + 1] = p.gg; col[i * 4 + 2] = p.b; col[i * 4 + 3] = p.a * Math.min(1, k * 2); siz[i] = p.s * 1.35 * (1 + p.gr * (1 - k)); ext[i * 2] = p.e; ext[i * 2 + 1] = p.k; } else col[i * 4 + 3] = siz[i] = 0; }
  geo.attributes.position.needsUpdate = geo.attributes.c.needsUpdate = geo.attributes.s.needsUpdate = geo.attributes.e.needsUpdate = true;
  for (let i = live.length - 1; i >= 0; i--) { const a = live[i]; a.t += dt; const k = Math.min(1, a.t / a.dur); a.fn(k, a.obj, dt); if (k >= 1) { if (a.obj) { scene.remove(a.obj); free(a.obj); } a.end?.(); live.splice(i, 1); } }
}
const basic = (c, o = 0.6) => new T.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -60, color: c, transparent: true, opacity: o, depthWrite: false, side: T.DoubleSide });
const own = m => { m.userData.own = 1; return m; };
const flat = (g, c, o, y = 0.12) => { const m = own(new T.Mesh(g, basic(c, o))); m.rotation.x = -Math.PI / 2; m.position.y = y + 0.08; m.renderOrder = 3; return m; };
export const ringMesh = (r, c, o = 0.8, w = 0.14) => flat(new T.RingGeometry(r - w, r, 48), c, o);
const fade = (m, dur, a = 1, pow = 1) => m && anim(null, dur, k => { m.material.uniforms.k.value = k; m.material.uniforms.a.value = a * (1 - k) ** pow; }, () => freeDecal(m));
export const shock = (x, z, r0, r1, c, c2, dur = 0.5, a = 1) => { const m = decal('shock', x, z, r1 * 1.05, c, c2); if (m) { m.material.uniforms.r0.value = r0 / r1; fade(m, dur, a, 0.3); } return m; };
// ve dne by přičítané světlo vypálilo obraz do bíla, proto je slabší než v noci
let dark = 0; const glare = (day, night) => day + (night - day) * dark;
// tlumené záblesky: slabší a delší záře místo prudkého bliknutí
let calm = false; export const setCalm = v => { calm = v; };
export const flash = (x, z, r, c, dur = 0.35, a = 1) => fade(decal('glow', x, z, r, c), calm ? dur * 2 : dur, a * glare(0.5, 1) * (calm ? 0.25 : 1));
export const scorch = (x, z, r, c, c2 = '#1a1410', dur = 5) => fade(decal('scorch', x, z, r, c, c2), dur, 1, 0.6);
export function beam(x, z, r, h, c, c2, dur = 0.8) { const m = beamMesh(x, z, r, h, c, c2); if (m) anim(null, dur, k => { m.material.uniforms.k.value = k; m.material.uniforms.a.value = glare(0.4, 0.9); m.scale.x = m.scale.z = r * (1 - k * 0.45); }, () => { m.visible = false; }); }
export const sparks = (x, z, n, c, sp = 6, y = 0.8) => puff(x, y, z, { n, c, sp, vy: sp * 0.9, g: 17, size: 0.17, life: 0.75, e: 1 });
export function ring(x, z, r0, r1, c, dur = 0.45, o = 0.8) { if (r1 > r0 && shock(x, z, r0, r1, c, c, dur * 1.15, o)) return; const m = flat(new T.RingGeometry(0.93, 1, 56), c, o); m.position.set(x, groundY(x, z) + 0.2, z); o *= 0.6; m.material.color.multiplyScalar(1.15); anim(m, dur, k => { const s = r0 + (r1 - r0) * (1 - (1 - k) ** 3); m.scale.set(s, s, 1); m.material.opacity = o * (1 - k); }); }
export function strip(x, z, dx, dz, len, w, c, dur, o = 0.6, y = 0.14) { const m = flat(new T.PlaneGeometry(len, w * 2), c, o, y), g = new T.Group(); g.add(m); m.position.x = len / 2; g.position.set(x, groundY(x, z) + 0.1, z); g.rotation.y = -Math.atan2(dz, dx); anim(g, dur, k => { m.material.opacity = o * (1 - k); }); }
const spike = (cols, h, r) => { const g = new T.ConeGeometry(r * 1.25, h, 6, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < h * 0.49) p.setXYZ(i, p.getX(i) * (0.8 + Math.sin(p.getY(i) * 9 + i) * 0.22), p.getY(i), p.getZ(i) * (0.8 + Math.cos(p.getY(i) * 7) * 0.2)); g.computeVertexNormals(); return build([[g, '#a08f74', [0, h / 2, 0]]], fxMat('rubble')); };
export function spikes(list, el, dur = 0.9) { for (const [x, z, h, d] of list) { const m = spike(PAL[el], h, h * 0.3); const gy = groundY(x, z); m.position.set(x, gy - h, z); m.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5); anim(m, dur + d, (k, o) => { const t = k * (dur + d) - d; m.position.y = gy + (t < 0 ? -h : t < 0.1 ? -h + h * t * 10 : t > dur - 0.3 ? -h * (t - dur + 0.3) / 0.3 : 0); }); } }
function meteor(x, z, r, dur) {
  const q = new T.IcosahedronGeometry(1.9, 4), pp = q.attributes.position; for (let i = 0; i < pp.count; i++) { const a = pp.getX(i), b = pp.getY(i), c = pp.getZ(i), f = 1 + 0.16 * Math.sin(a * 2.1 + b) + 0.1 * Math.sin(b * 4.3 + c * 3) + 0.05 * Math.sin(c * 9 + a * 7); pp.setXYZ(i, a * f, b * f, c * f); } q.computeVertexNormals(); const m = build([[q, '#4a3a34']], fxMat('magma')); anim(m, dur, k => { m.position.set(x - 13 * (1 - k), 26 * (1 - k) + 0.6, z - 7 * (1 - k)); m.rotation.x += 0.2; puff(m.position.x, m.position.y, m.position.z, { n: 9, c: PAL.fire, size: 2, life: 0.55, spread: 1.1, vy: 1 }); puff(m.position.x - 1, m.position.y + 1.4, m.position.z, { n: 3, c: ['#2a2522', '#3b3430'], size: 2.6, grow: 1.4, life: 1.1, spread: 0.8, vy: 1.2, a: 0.5 }); });
}
const MARK = { fire: ['#ff7a22', '#120c08'], water: ['#1c4a66', '#0a161c'], earth: ['#7a5a2a', '#1c140c'], air: ['#3f5f6c', '#141c20'] };
const burst = (x, z, r, el, n = 30) => { const p = PAL[el], big = n > 60; shock(x, z, r * 0.2, r * 1.1, p[0], p[1], big ? 0.75 : 0.5, 1.2); flash(x, z, r * 1.5, p[1], big ? 0.5 : 0.3, big ? 1.5 : 1); sparks(x, z, big ? 46 : 16, [p[0], p[1]], r * 1.7 + 2); if (el !== 'air') scorch(x, z, r * 0.85, ...MARK[el], el === 'water' ? 2.5 : big ? 7 : 4); if (big) beam(x, z, r * 0.55, 13, p[0], p[1], 0.7); puff(x, 0.5, z, { n, c: p, sp: r * 1.8, vy: 5, g: 10, size: 0.65, life: 0.6 }); if (el === 'fire') puff(x, 0.6, z, { n: 10, c: ['#5a4a42', '#3d332f'], sp: r * 0.6, vy: 2.5, size: 2.2, grow: 1.2, life: 1.2, a: 0.5 }); };
const inCam = (x, z, d = 24) => Math.hypot(x - cam.x, z - cam.z) < d;

// kouzlo právě sesláno
export function onCast(hero, slot, x, z, dx, dz, u) {
  const h = HEROES[hero], a = h.ab[slot], p = PAL[h.el]; puff(u.x, 1.4, u.z, { n: 8, c: p, sp: 2.5, vy: 2, size: 0.45 }); flash(u.x, u.z, slot === 2 ? 5 : 2.6, p[1], slot === 2 ? 0.6 : 0.3, slot === 2 ? 1.1 : 0.7); if (slot === 2) { beam(u.x, u.z, 1.2, 9, p[0], p[1], 0.7); shock(u.x, u.z, 0.4, 3.4, p[0], p[1], 0.55); }
  if (a.k === 'nova') { burst(x, z, a.r, h.el, 34); if (hero === 'polednice') slash(x, z, a.r, '#fff6cf'); if (hero === 'hejkal') { for (let i = 0; i < 3; i++) setTimeout(() => ring(x, z, 1, a.r, '#c8ff6a', 0.6), i * 110); shake(x, z, 0.8); } if (hero === 'mlok') slash(x, z, a.r, '#a8e0f2'); }
  else if (a.k === 'dash' && !a.blink) { strip(u.x, u.z, dx, dz, a.range, a.w * 0.7, p[1], 0.4, 0.5); for (let i = 0; i < 8; i++) puff(u.x + dx * i, 1, u.z + dz * i, { n: 3, c: p, sp: 1.5, vy: 1.5, size: 0.6 }); }
  else if (a.k === 'dash') puff(u.x, 0.8, u.z, { n: 18, c: p, sp: 3, vy: 3, size: 0.7 });
  else if (a.k === 'buff') { ring(x, z, 0.5, 2.6, p[0]); puff(x, 0.2, z, { n: 22, c: p, spread: 1.1, vy: 4, size: 0.45, life: 0.8 }); }
  else if (a.k === 'crack' && !a.delay) crackFx(hero, slot, u.x, u.z, dx, dz);
  else if (a.k === 'zone' && !a.dur && !a.delay) { ring(x, z, 0.5, a.r, p[0], 0.7); puff(x, 0.2, z, { n: 40, c: a.heal ? ['#d8ffe2', '#7fe8c0', '#5cc8f5'] : p, spread: a.r, vy: 3.2, size: 0.5, life: 1 }); const m = decal(a.heal ? 'water' : 'air', x, z, a.r, a.heal ? '#9dffd0' : p[0], a.heal ? '#1f8f6a' : p[2]); fade(m, 1.1, 0.9); }
  else if (hero === 'rarach' && slot === 2) meteor(x, z, a.r, a.delay); else if (hero === 'krakonos' && slot === 2) shake(x, z, 1);
  else if (hero === 'permonik' && slot === 0) { const m = build([[new T.CylinderGeometry(0.3, 0.3, 0.7, 7), '#b5402f', [0, 0, 0], [0, 0, 1.4]], [new T.SphereGeometry(0.1, 5, 4), '#ffe07a', [0.45, 0.1, 0]]]), sx = u.x, sz = u.z; anim(m, a.delay, k => { const q = Math.min(1, k * 1.6); m.position.set(sx + (x - sx) * q, groundY(x, z) + 0.4 + Math.sin(q * Math.PI) * 3, sz + (z - sz) * q); m.rotation.x += 0.2; }); }
  else if (hero === 'polednice' && slot === 2) { const m = own(new T.Mesh(new T.CylinderGeometry(a.r * 0.8, a.r, 18, 24, 1, true), basic('#fff0a8', 0.35))); m.position.set(x, 9, z); m.material.color.multiplyScalar(2); anim(m, a.delay + 0.25, k => { m.scale.x = m.scale.z = 1.1 - k * 0.7; m.material.opacity = 0.15 + k * 0.4; }); }
}
function slash(x, z, r, c) { const m = flat(new T.RingGeometry(r * 0.55, r, 32, 1, 0, 4.2), c, 0.8, 1); m.position.x = x; m.position.z = z; anim(m, 0.28, k => { m.rotation.z = -k * 6; m.material.opacity = 0.8 * (1 - k); }); }
export const shake = (x, z, v) => { if (inCam(x, z)) cam.shake = Math.max(cam.shake, v); };
function crackFx(hero, slot, x, z, dx, dz) {
  const h = HEROES[hero], a = h.ab[slot]; if (hero === 'svetlonos') { strip(x, z, dx, dz, a.range, a.w, '#ffdf90', 0.55, 0.95, 0.9); strip(x, z, dx, dz, a.range, a.w * 0.45, '#ffffff', 0.45, 1, 1.3); for (let i = 1; i < a.range; i += 1.2) puff(x + dx * i, 0.6, z + dz * i, { n: 3, c: PAL.fire, spread: a.w, vy: 4, size: 0.55 }); for (let i = 3; i < a.range; i += 7) { flash(x + dx * i, z + dz * i, 5, '#ffb04a', 0.6); scorch(x + dx * i, z + dz * i, a.w * 1.3, ...MARK.fire, 4); } shake(x, z, 0.7); return; }
  const l = []; for (let i = 1; i < a.range; i += 0.8) { const s = (Math.random() - 0.5) * a.w; l.push([x + dx * i - dz * s, z + dz * i + dx * s, 0.9 + Math.random() * 1.1, i * 0.018]); puff(x + dx * i, 0.2, z + dz * i, { n: 3, c: PAL.earth, sp: 1.5, vy: 4, g: 12, size: 0.4 }); } spikes(l, 'earth'); for (let i = 2; i < a.range; i += 3.5) scorch(x + dx * i, z + dz * i, a.w * 1.5, ...MARK.earth, 4); shake(x, z, 0.35);
}
export function onBoom(hero, slot, x, z, dx, dz) {
  const h = HEROES[hero], a = h.ab[slot]; if (a.k === 'crack') return crackFx(hero, slot, x, z, dx, dz);
  if (hero === 'krakonos') { const l = []; for (let i = 0; i < 16; i++) { const g = Math.random() * 6.28, r = a.r * Math.sqrt(Math.random()); l.push([x + Math.cos(g) * r, z + Math.sin(g) * r, 0.7 + Math.random() * 1.2, Math.random() * 0.15]); } spikes(l, 'earth', 0.7); shock(x, z, 1, a.r, '#e6dc9a', '#a8743a', 0.7, 1.3); scorch(x, z, a.r * 0.8, ...MARK.earth, 4); shake(x, z, 0.8); return; }
  if (hero === 'permonik' && slot === 2) { for (let i = 0; i < 9; i++) { const g = Math.random() * 6.28, r = a.r * Math.sqrt(Math.random()), X = x + Math.cos(g) * r, Z = z + Math.sin(g) * r, m = build([[new T.DodecahedronGeometry(0.5 + Math.random() * 0.5, 1), '#a08f78']], fxMat('rubble')); anim(m, 0.3 + Math.random() * 0.3, k => { m.position.set(X, groundY(X, Z) + 12 * (1 - k * k), Z); m.rotation.x += 0.15; }, () => puff(X, 0.3, Z, { n: 5, c: ['#9a8a6a', '#6b5a42'], sp: 3, vy: 3, g: 8, size: 0.6 })); } shake(x, z, 0.5); return; }
  burst(x, z, a.r || 1.2, hero === 'permonik' ? 'fire' : h.el, slot === 2 ? 70 : 24); if (slot === 2) shake(x, z, 1.1); else if (hero === 'permonik') shake(x, z, 0.4);
}
export function onLand(hero, slot, x, z) { const h = HEROES[hero], a = h.ab[slot]; if (a.r) burst(x, z, a.r, h.el, slot === 2 ? 70 : 24); else puff(x, 0.8, z, { n: 16, c: PAL[h.el], sp: 3, vy: 3, size: 0.6 }); if (slot === 2) shake(x, z, 1.1); }

// měkký kruh oblasti a skutečná vlna
let discT; function softDisc(r, c, o) { if (!discT) { const k = document.createElement('canvas'); k.width = k.height = 128; const x = k.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(0.7, 'rgba(255,255,255,.5)'); g.addColorStop(0.94, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); discT = new T.CanvasTexture(k); } const m = flat(new T.PlaneGeometry(r * 2, r * 2), c, o, 0.09); m.material.map = discT; return m; }
let waveM; function waveMesh() { const g = new T.BufferGeometry(), P = [], I = [], U = 14, V = 40; for (let j = 0; j <= V; j++) { const w = (j / V - 0.5) * 12, e = Math.cos(w / 12 * Math.PI) ** 0.45, h = 3.1 * e * (0.92 + 0.12 * Math.sin(w * 2.3)); for (let i = 0; i <= U; i++) { const a = i / U, th = a * 3.5; let x = a < 0.55 ? -3.2 + a / 0.55 * 3.2 : Math.sin((a - 0.55) / 0.45 * 2.6) * 1.05, y = a < 0.55 ? h * (a / 0.55) ** 1.8 : h - (1 - Math.cos((a - 0.55) / 0.45 * 2.6)) * 0.62 * e; P.push(x - Math.abs(w) * 0.16, y, w); } } for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); waveM ||= new T.MeshStandardMaterial({ color: '#1d5560', roughness: 0.08, transparent: true, opacity: 0.88, side: T.DoubleSide, envMapIntensity: 1.6 }); const m = new T.Mesh(g, waveM), q = new T.Group(); q.add(m); return q; }
// střely
const boltMesh = (hero, slot) => {
  const a = HEROES[hero].ab[slot], k = hero + slot; let l;
  if (k === 'vodnik2') return waveMesh();
  else if (k === 'meluzina0') l = [[new T.TorusGeometry(1.1, 0.13, 4, 14, 3.1), '#e6fff8', [0, 0.9, 0], [1.57, 0, -1.57]]];
  else if (k === 'vodnik0') l = [-1, 0, 1].map(i => [new T.OctahedronGeometry(0.55), i ? '#9fe0ff' : '#e8fbff', [-Math.abs(i) * 0.7, 0.9, i * 0.9], [0, 0, 0], [2, 0.6, 0.6]]);
  else if (k === 'rusalka0') { const m = own(new T.Mesh(new T.SphereGeometry(0.85, 14, 10), basic('#8fe3ff', 0.55))), g = new T.Group(); m.position.y = 1.1; g.add(m); return g; }
  else if (k === 'hejkal0') l = [0, 1, 2].map(i => [new T.ConeGeometry(0.16, 1.9, 6), '#6b4c2c', [0, 0.6, (i - 1) * 0.4], [0, 0, -1.57]]);
  else if (k === 'bilapani0') l = [-1, 0, 1].map(i => [new T.TorusGeometry(0.8 + i * 0.12, 0.09, 4, 12, 3.1), '#eef2ff', [-(i + 1) * 0.6, 1, 0], [1.57, 0, -1.57]]);
  else l = [[new T.IcosahedronGeometry(hero === 'rarach' ? 0.6 : 0.5, 1), PAL[HEROES[hero].el][0], [0, 1.1, 0]]];
  const m = build(l, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92 })); m.userData.own = 1; return m;
};
const bolts = new Map(), shots = new Map(), zones = new Map(); const gone = (map, seen) => { for (const [id, o] of map) if (!seen.has(id)) { scene.remove(o.m); free(o.m); if (o.dec) { const d = o.dec, a0 = d.material.uniforms.a.value; anim(null, 0.35, k => { d.material.uniforms.a.value = a0 * (1 - k); }, () => freeDecal(d)); } map.delete(id); } };
const shotGeo = new T.IcosahedronGeometry(0.24, 0), shotM = {};
export function clearAll() { clearExtras(); gone(bolts, new Set()); gone(shots, new Set()); gone(zones, new Set()); for (const a of live) if (a.obj) scene.remove(a.obj); live.length = 0; lamps.clear(); clearDecals(); }
// noční světla: záře věží, světlo kolem tvého hrdiny a světlušky
const lamps = new Map();
export function ambient(night, dt, lights) {
  dark = night;
  const seen = new Set(); if (night > 0.02) for (const [id, x, z, r, c, a] of lights) { if (!inCam(x, z, 40)) continue; let m = lamps.get(id); if (!m) { m = decal('glow', x, z, r, c); if (!m) continue; lamps.set(id, m); } seen.add(id); moveDecal(m, x, z); m.material.uniforms.a.value = a * night * (0.92 + 0.08 * Math.sin(performance.now() / 170 + x)); }
  for (const [id, m] of lamps) if (!seen.has(id)) { freeDecal(m); lamps.delete(id); }
  if (night > 0.4 && Math.random() < dt * 9 * night) puff(cam.x + (Math.random() - 0.5) * 44, 0.5 + Math.random() * 1.6, cam.z - 4 + (Math.random() - 0.5) * 34, { c: ['#d8ff7a', '#aef06a'], sp: 0.5, vy: 0.35, size: 0.2, life: 3.2, e: 1 });
}
export function sync(S, lerp, dt) {
  let seen = new Set();
  for (const [id, x, z, hero, slot, ang] of S.b) { seen.add(id); let o = bolts.get(id); if (!o) { o = { m: boltMesh(hero, slot), x, z }; if (!(hero === 'vodnik' && slot === 2)) { const q = PAL[HEROES[hero].el], w = HEROES[hero].ab[slot].w; const g = new T.Group(); g.add(o.m, tail(5.5, w * 1.7, q[0], q[1])); o.m = g; } o.m.rotation.y = -ang; scene.add(o.m); bolts.set(id, o); } const [X, Z] = lerp('b', id, x, z); o.m.position.set(X, groundY(X, Z), Z); const c = PAL[HEROES[hero].el], big = hero === 'vodnik' && slot === 2; puff(X, big ? 2.4 : 1, Z, { n: big ? 14 : 3, c: big ? ['#e8f4f6', '#c4dde2'] : c, spread: big ? 5 : 0.4, size: big ? 1.1 : 0.7, life: 0.45, vy: big ? 1.5 : 0.6, g: big ? 6 : 0, a: big ? 0.5 : 0.9 }); }
  gone(bolts, seen); seen = new Set();
  for (const [id, x, z, src, big] of S.p) { seen.add(id); let o = shots.get(id); if (!o) { const c = HEROES[src] ? PAL[HEROES[src].el][HEROES[src].el === 'fire' ? 0 : 1] : src === 's0' ? '#ffcf5a' : src === 's1' ? '#b48cff' : src === 'c0' ? '#ffe07a' : '#c9a8ff'; const m = new T.Mesh(shotGeo, shotM[c] ||= new T.MeshBasicMaterial({ color: c })); m.userData.keep = 1; m.scale.setScalar(src[0] === 's' && src.length === 2 ? 2.2 : big ? 2 : HEROES[src] ? 1.15 : 0.75); o = { m, c, h: src.length === 2 && src[0] === 's' ? 5.8 : 1.3 }; scene.add(m); shots.set(id, o); } const [X, Z] = lerp('p', id, x, z); o.h += (1.2 - o.h) * Math.min(1, dt * 5); o.m.position.set(X, o.h + groundY(X, Z), Z); if (HEROES[src] || src[0] === 's') puff(X, o.h, Z, { c: o.c, size: big ? 0.6 : 0.3, life: 0.25, a: 0.6 }); }
  gone(shots, seen); seen = new Set();
  for (const [id, x, z, hero, slot, team, left, ang] of S.z) {
    seen.add(id); const h = HEROES[hero], a = h.ab[slot], p = PAL[h.el]; let o = zones.get(id);
    if (!o) {
      const g = new T.Group(); o = { m: g, t: 0 };
      if (a.k === 'crack') { const s = flat(new T.PlaneGeometry(a.range, a.w * 2), '#ffd76a', 0.25); s.position.x = a.range / 2; g.add(s); g.rotation.y = -ang; }
      else { o.dec = decal(h.el, x, z, a.r, p[0], p[2]); if (o.dec) o.dec.material.uniforms.a.value = 0; else g.add(softDisc(a.r, p[2], a.follow ? 0.3 : 0.5)); g.add(o.ring = ringMesh(a.r, p[0], 0.5, 0.09)); if (a.delay) { o.fill = flat(new T.CircleGeometry(a.r, 40), p[1], 0.35, 0.11); g.add(o.fill); }
        if (hero === 'meluzina' || (hero === 'rusalka' && slot === 2)) { o.spin = new T.Group(); const w = hero === 'rusalka'; for (let i = 0; i < (w ? 4 : 7); i++) { const q = own(new T.Mesh(w ? new T.RingGeometry(a.r * (0.25 + i * 0.2) - 0.35, a.r * (0.25 + i * 0.2), 28, 1, i, 4.6) : new T.TorusGeometry(0.5 + i * 0.42, 0.16, 4, 20, 4.9), basic(p[i % 2], 0.6))); q.rotation.x = -Math.PI / 2; q.rotation.z = i; q.position.y = w ? 0.25 : 0.4 + i * 0.95; o.spin.add(q); } g.add(o.spin); }
        if (hero === 'hejkal') { const l = []; for (let i = 0; i < 26; i++) { const q = Math.random() * 6.28, r = a.r * Math.sqrt(Math.random()), H = 0.7 + Math.random() * 0.9; l.push([new T.ConeGeometry(0.13, H, 4), i % 3 ? '#44561f' : '#5a4228', [Math.cos(q) * r, H / 2, Math.sin(q) * r], [Math.random() - 0.5, 0, Math.random() - 0.5]]); } const m = build(l, fxMat('wood')); m.receiveShadow = true; g.add(m); } }
      scene.add(g); zones.set(id, o);
    }
    o.t += dt; const [X, Z] = lerp('z', id, x, z); o.m.position.set(X, groundY(X, Z) + 0.1, Z); if (o.dec) { moveDecal(o.dec, X, Z); o.dec.material.uniforms.a.value = Math.min(1, o.t * 4) * (a.delay && o.t < a.delay ? 0.45 : a.follow ? 0.75 : 1); } if (o.fill) { const k = Math.min(1, o.t / a.delay); o.fill.scale.set(k, k, 1); if (k >= 1) o.fill.visible = false; } if (o.spin) o.spin.children.forEach((q, i) => { q.rotation.z -= dt * (9 - i); });
    if (a.k === 'crack' || (a.delay && o.t < a.delay)) continue; const f = Math.min(1, dt * 60);
    if (h.el === 'fire') { puff(X, 0.2, Z, { n: Math.ceil(a.r * 1.3 * f), c: p, spread: a.r, vy: 3.2, size: 1.05, life: 0.6 }); if (Math.random() < 0.4) puff(X, 1.2, Z, { c: ['#2b2623', '#3a332e'], spread: a.r, vy: 2, size: 2, grow: 1, life: 1.2, a: 0.35 }); }
    else if (hero === 'rusalka') puff(X, 0.5, Z, { n: 2, c: slot ? ['#dcecf0', '#b5d5e0'] : p, spread: a.r, size: slot === 1 ? 2.2 : 0.6, life: 0.9, a: slot === 1 ? 0.22 : 0.7, vy: 0.7 });
    else if (hero === 'meluzina') puff(X, 0.4, Z, { n: 2, c: p, spread: a.r, size: 0.5, vy: 4, life: 0.8 });
    else if (hero === 'bilapani') { puff(X, 7, Z, { n: 1, c: ['#8b93b8', '#6d7599'], spread: a.r, size: 3, life: 0.8, a: 0.22 }); if (Math.random() < dt * 9) { const q = Math.random() * 6.28, r = a.r * Math.sqrt(Math.random()); lightning(X + Math.cos(q) * r, Z + Math.sin(q) * r); } }
    else if (h.el === 'earth' && Math.random() < 0.5) puff(X, 0.1, Z, { c: ['#9a8a6a', '#6b5a42'], spread: a.r, vy: 2, size: 0.6, life: 0.6, a: 0.5 });
  }
  gone(zones, seen);
}
function lightning(x, z) { const l = []; let px = x + 1, pz = z; for (let y = 9; y > 0; y -= 1.5) { const nx = x + (Math.random() - 0.5) * 1.4 * (y / 9), nz = z + (Math.random() - 0.5) * 1.4; l.push([new T.BoxGeometry(0.13, 1.75, 0.13), '#f4f2ff', [(px + nx) / 2, y - 0.75, (pz + nz) / 2], [(pz - nz) * -0.6, 0, (nx - px) * -0.6]]); px = nx; pz = nz; } const m = build(l, new T.MeshBasicMaterial({ vertexColors: true, transparent: true })); m.userData.own = 1; anim(m, 0.18, k => { m.material.opacity = 1 - k; }); puff(x, 0.2, z, { n: 6, c: PAL.air, sp: 3, vy: 3, size: 0.4 }); flash(x, z, 3.6, '#a9b8ff', 0.25, 1.2); sparks(x, z, 6, '#dfe6ff', 5, 0.3); }
export function clickMark(x, z, atk) { ring(x, z, 0.9, 0.15, atk ? '#ff5a4a' : '#d7f59a', 0.35, 1); }

// ── kombinace živlů, události a příšery
const FIELD = { para: ['air', '#f4f8fa', '#a9b8c0'], bahno: ['earth', '#a07c48', '#3a2a16'], lava: ['fire', '#ffb03a', '#e2401b'], pisek: ['air', '#f0d694', '#a88648'] };
export function onCombo(kind, x, z, r, c) {
  shock(x, z, 0.4, r * 1.25, '#ffffff', c, 0.7, 1.3); flash(x, z, r * 1.7, c, 0.5, 1.4); ring(x, z, 0.5, r, c, 0.8); beam(x, z, 1.5, 12, '#ffffff', c, 0.8); shake(x, z, 0.55);
  if (kind === 'boure') { burst(x, z, r, 'fire', 70); for (let i = 0; i < 26; i++) { const a = i * 0.7, q = r * i / 26; puff(x + Math.cos(a) * q, i * 0.16, z + Math.sin(a) * q, { n: 3, c: PAL.fire, vx: -Math.sin(a) * 7, vz: Math.cos(a) * 7, vy: 4, size: 0.9, life: 0.8 }); } }
  else if (kind === 'led') { const l = []; for (let i = 0; i < 13; i++) { const a = i * 2.4, q = r * Math.sqrt(i / 13); l.push([x + Math.cos(a) * q, z + Math.sin(a) * q, 0.9 + Math.random() * 1.3]); } iceSpikes(l); puff(x, 0.5, z, { n: 34, c: ['#ffffff', '#bfeaff', '#7fc8f0'], spread: r, vy: 2, size: 0.5, life: 1.1, e: 0.4 }); }
  else puff(x, 0.5, z, { n: 40, c: FIELD[kind].slice(1), sp: r * 1.4, vy: 3, g: 5, size: 0.9, life: 0.8 });
}
function iceSpikes(l) { const m = build(l.map(([x, z, h]) => [new T.ConeGeometry(h * 0.24, h, 5), Math.random() < 0.5 ? '#d8f4ff' : '#8fd0f2', [x, groundY(x, z) + h / 2 - 0.1, z], [(Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5]]), fxMat('ice')); m.userData.keep = 0; anim(m, 1.2, k => { m.scale.y = k < 0.08 ? k / 0.08 : k > 0.8 ? (1 - k) / 0.2 + 0.001 : 1; }); }
export function onStrike(kind, x, z, r) { if (kind === 'blesk') { lightning(x, z); lightning(x, z); flash(x, z, 9, '#cdd4ff', 0.35, 1.2); shock(x, z, 0.3, r * 1.2, '#eef0ff', '#8f9cff', 0.45); scorch(x, z, r * 0.8, '#8f9cff', '#14141c', 4); shake(x, z, 0.5); } else burst(x, z, r, 'fire', 50); }
const fieldM = new Map(), wispM = new Map(); const wispG = new T.IcosahedronGeometry(0.2, 1), wispMat = new T.MeshBasicMaterial({ color: '#d8ff8a' }); wispMat.color.multiplyScalar(2);
export function clearExtras() { for (const o of fieldM.values()) dropField(o); fieldM.clear(); for (const m of wispM.values()) scene.remove(m); wispM.clear(); }
function dropField(o) { if (o.dec) freeDecal(o.dec); if (o.g) { scene.remove(o.g); free(o.g); } }
export function extras(S, dt) {
  const seen = new Set(), f = Math.min(1, dt * 60);
  for (const [id, x, z, r, kind, team, wait] of S.k) {
    seen.add(id); let o = fieldM.get(id); const F = FIELD[kind];
    if (!o) { o = { t: 0, w: wait || 1 }; if (F) { o.dec = decal(F[0], x, z, r, F[1], F[2]); if (o.dec) o.dec.material.uniforms.a.value = 0; } else { o.g = new T.Group(); const c = kind === 'blesk' ? '#c4c9ff' : '#ff5a24'; o.fill = flat(new T.CircleGeometry(r, 36), c, 0.4); o.g.add(ringMesh(r, c, 0.95, 0.16), o.fill); o.g.position.set(x, groundY(x, z) + 0.14, z); scene.add(o.g); } fieldM.set(id, o); }
    o.t += dt; if (o.fill) { const k = Math.min(1, o.t / o.w); o.fill.scale.set(k, k, 1); continue; } if (o.dec) o.dec.material.uniforms.a.value = Math.min(1, o.t * 4);
    if (kind === 'para') puff(x, 0.6, z, { n: Math.ceil(3 * f), c: ['#f4f8fa', '#d5dfe4'], spread: r, vy: 0.7, size: 2.6, grow: 0.6, life: 1.2, a: 0.3 }); else if (kind === 'pisek') { const a = Math.random() * 6.28; puff(x + Math.cos(a) * r * 0.6, 0.6, z + Math.sin(a) * r * 0.6, { n: Math.ceil(4 * f), c: ['#e8cf90', '#c4a05c'], spread: 2, vx: -Math.sin(a) * 7, vz: Math.cos(a) * 7, vy: 1.5, size: 1.3, life: 0.7, a: 0.5 }); } else if (kind === 'lava') puff(x, 0.2, z, { n: Math.ceil(3 * f), c: PAL.fire, spread: r, vy: 2.6, size: 0.7, life: 0.6 }); else if (Math.random() < 0.35) puff(x, 0.1, z, { c: ['#8a6a3c', '#5c4424'], spread: r, vy: 1.8, g: 5, size: 0.5, life: 0.6 });
  }
  for (const [id, o] of fieldM) if (!seen.has(id)) { dropField(o); fieldM.delete(id); }
  const ws = new Set(); for (const [id, x, z] of S.w) { ws.add(id); let m = wispM.get(id); if (!m) { m = new T.Mesh(wispG, wispMat); m.position.set(x, 1, z); scene.add(m); wispM.set(id, m); } const k = Math.min(1, dt * 8); m.position.x += (x - m.position.x) * k; m.position.z += (z - m.position.z) * k; m.position.y = groundY(x, z) + 1.2 + Math.sin(performance.now() / 400 + id) * 0.3; if (Math.random() < dt * 22) puff(m.position.x, 1.1, m.position.z, { c: ['#d8ff8a', '#8fe06a'], spread: 0.25, vy: 0.5, size: 0.45, life: 0.8, e: 1 }); }
  for (const [id, m] of wispM) if (!ws.has(id)) { scene.remove(m); wispM.delete(id); }
}
