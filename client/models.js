// Postavy, vojáci a stavby: materiály, kostra a pohyb.
import * as T from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { models, tex, A } from './assets.js';
import { build, glow } from './fx_models.js';
export { build };
const time = { value: 0 }; export const setTime = t => { time.value = t; };

// ── drobná struktura povrchů (výška, odstín, drsnost), opakuje se beze švů
const N = 256, per = (cell, seed) => { const r = []; let s = seed * 7919 + 1; for (let i = 0; i < cell * cell; i++) { s = (s * 16807) % 2147483647; r.push(s / 2147483647); } return (x, y) => { const u = x / N * cell, v = y / N * cell, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, F = f * f * (3 - 2 * f), G = g * g * (3 - 2 * g), q = (i, j) => r[((j % cell + cell) % cell) * cell + (i % cell + cell) % cell]; return (q(a, b) * (1 - F) + q(a + 1, b) * F) * (1 - G) + (q(a, b + 1) * (1 - F) + q(a + 1, b + 1) * F) * G; }; };
const n8 = per(8, 1), n16 = per(16, 2), n32 = per(32, 3), n64 = per(64, 4), n128 = per(128, 5), S = Math.sin, PI2 = Math.PI * 2 / N;
const worley = (cell, seed) => { const p = []; let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < cell * cell; i++) p.push([r(), r()]); return (x, y) => { const u = x / N * cell, v = y / N * cell, a = Math.floor(u), b = Math.floor(v); let m = 9, m2 = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = p[((b + j + cell) % cell) * cell + (a + i + cell) % cell], d = Math.hypot(a + i + q[0] - u, b + j + q[1] - v); if (d < m) { m2 = m; m = d; } else if (d < m2) m2 = d; } return [m, m2]; }; };
const w20 = worley(20, 11), w12 = worley(12, 5);
const DET = {
  cloth: (x, y) => { const a = S(x * PI2 * 32), b = S(y * PI2 * 32), o = ((x * 32 / N | 0) + (y * 32 / N | 0)) & 1, h = o ? 0.5 + 0.5 * Math.abs(a) : 0.5 + 0.5 * Math.abs(b) - 0.12; return [h * 0.7 + n64(x, y) * 0.3, 0.72 + n32(x, y) * 0.22 + n8(x, y) * 0.2 + h * 0.08, 1]; },
  leather: (x, y) => { const [m, k] = w20(x, y), e = Math.min(1, (k - m) * 3); return [e * 0.6 + n64(x, y) * 0.4, 0.72 + e * 0.07 + n16(x, y) * 0.16 + n8(x, y) * 0.12, 0.85 + n32(x, y) * 0.25]; },
  skin: (x, y) => [n64(x, y) * 0.5 + n128(x, y) * 0.5, 0.86 + n16(x, y) * 0.16 + n64(x, y) * 0.08, 0.85 + n32(x, y) * 0.3],
  metal: (x, y) => [n64(x, y) * 0.35 + n16(x, y) * 0.65, 0.6 + n8(x, y) * 0.35 + n64(x, y) * 0.2, 0.65 + n16(x, y) * 0.6 + n128(x, y) * 0.2],
  bark: (x, y) => { const v = per2(x * 1, y * 0.25); return [v, 0.45 + v * 0.75, 1]; },
  scale: (x, y) => { const [m, k] = w12(x, y), e = Math.min(1, (k - m) * 2.4); return [e * 0.85 + n64(x, y) * 0.15, 0.85 + e * 0.16, 0.8 + (1 - e) * 0.35]; },
  mail: (x, y) => { const c = 24, u = x / N * c, v = y / N * c, r = v | 0, f = (u + (r & 1) * 0.5) % 1 - 0.5, g = v % 1 - 0.5, d = Math.abs(Math.hypot(f, g * 1.15) - 0.34); const h = Math.max(0, 1 - d * 6); return [h, 0.25 + h * 0.95, 0.8]; },
};
const bk1 = per(16, 21), bk2 = per(64, 22); function per2(x, y) { const a = 1 - Math.abs(bk1(x, y * 1) * 2 - 1), b = bk2(x, y * 4 % N); return Math.min(1, a * 0.75 + b * 0.35); }
const det = {}; function detail(n) { if (n === 'stone') return tex.rock; if (det[n]) return det[n]; const d = new Uint8Array(N * N * 4), f = DET[n]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = f(x, y), i = (y * N + x) * 4; d[i] = 255 * Math.min(1, v[0]); d[i + 1] = 200 * v[1] > 255 ? 255 : 200 * v[1]; d[i + 2] = 200 * v[2] > 255 ? 255 : 200 * v[2]; d[i + 3] = 255; } const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (det[n] = t); }
let hairT; function hairTex() { // čtyři pramínky vedle sebe
  if (hairT) return hairT; const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; x.lineCap = 'round';
  for (let k = 0; k < 4; k++) for (let i = 0; i < 95; i++) { const a = k * 128 + 8 + r() * 112, l = H * (0.45 + r() * 0.55), cx = k * 128 + 64, b = a + (cx - a) * (0.15 + r() * 0.5), v = 110 + r() * 145 | 0; x.strokeStyle = `rgba(${v},${v},${v},${0.75 + r() * 0.25})`; x.lineWidth = 1.2 + r() * 2.6; x.beginPath(); x.moveTo(a, 0); x.bezierCurveTo(a + (r() - 0.5) * 16, l * 0.3, b + (r() - 0.5) * 20, l * 0.7, b, l); x.stroke(); }
  const im = x.getImageData(0, 0, W, H); for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] < 8) im.data[i] = im.data[i + 1] = im.data[i + 2] = 150; const t = new T.DataTexture(new Uint8Array(im.data.buffer), W, H); t.colorSpace = T.SRGBColorSpace; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return (hairT = t);
}
//         struktura, měřítko, reliéf, drsnost, kovovost
const TY = { cloth: ['cloth', 5, 1, 0.92, 0], felt: ['cloth', 9, 0.4, 0.95, 0], silk: ['cloth', 8, 0.3, 0.55, 0], veil: ['cloth', 8, 0.2, 0.6, 0], team: ['cloth', 5, 1, 0.88, 0], leather: ['leather', 7, 0.6, 0.62, 0], skin: ['skin', 5, 0.35, 0.55, 0], wet: ['skin', 5, 0.35, 0.28, 0], salam: ['scale', 5, 0.35, 0.34, 0], metal: ['metal', 3, 0.5, 0.42, 0.9], steel: ['metal', 3, 0.3, 0.22, 1], gold: ['metal', 3, 0.3, 0.3, 1], mail: ['mail', 7, 1.4, 0.45, 0.85], wood: ['bark', 3, 1, 0.8, 0], horn: ['bark', 4, 0.8, 0.6, 0], bark: ['bark', 2.2, 2, 0.95, 0], lava: ['bark', 3, 1.4, 0.7, 0], hairbase: ['cloth', 3, 0.3, 0.8, 0], eye: ['skin', 1, 0, 0.12, 0], glass: ['skin', 1, 0, 0.05, 0], ice: ['metal', 3, 0.6, 0.12, 0], stone: ['stone', 0.42, 6, 0.88, 0], rubble: ['stone', 0.9, 4, 0.9, 0], magma: ['bark', 0.7, 3, 0.7, 0] };
const cache = {}; const shared = new Set();
function mk(type, team) {
  const key = type.startsWith('team') ? type + team : type; if (cache[key]) return cache[key]; let m;
  if (type === 'glow') m = new T.MeshBasicMaterial({ vertexColors: true }), m.color.setScalar(2.6);
  else if (type === 'dark') m = new T.MeshBasicMaterial({ color: '#050504' });
  else if (type === 'teamglow') { m = new T.MeshBasicMaterial({ color: team }); m.color.multiplyScalar(2.4); }
  else if (type === 'hair' || type === 'ember') {
    m = new T.MeshStandardMaterial({ map: hairTex(), vertexColors: true, alphaTest: 0.42, side: T.DoubleSide, roughness: 0.5, metalness: 0 }); if (type === 'ember') { m.emissive.set('#ff5a10'); m.emissiveMap = hairTex(); m.emissiveIntensity = 2.6; }
    m.onBeforeCompile = s => { s.uniforms.t = time; if (type === 'ember') s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float t;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz+=vec2(sin(t*9.+position.y*22.+position.x*30.),cos(t*8.+position.y*25.))*.03*uv.y; transformed.y*=1.+.0*t;'); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '{ vec2 dx=dFdx(vMapUv*256.),dy=dFdy(vMapUv*256.); float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); diffuseColor.a*=1.+mip*.35; }\n#include <alphatest_fragment>'); };
  } else {
    const [d, sc, bump, ro, me] = TY[type] || TY.cloth; m = new T.MeshStandardMaterial({ vertexColors: true, roughness: ro, metalness: me, side: T.DoubleSide }); if (type.startsWith('team')) { m.color.set(team); const g = (m.color.r + m.color.g + m.color.b) / 3; m.color.lerp(new T.Color(g, g, g), 0.38).multiplyScalar(0.5); } if (me > 0.5) m.envMapIntensity = 1.5; if (d !== 'stone') m.userData.lift = 1; if (type === 'veil') { m.transparent = true; m.opacity = 0.62; m.depthWrite = false; } if (type === 'silk' || type === 'cloth') m.envMapIntensity = 1; if (type === 'ice') { m.emissive.set('#2a7fa8'); m.emissiveIntensity = 0.35; } if (type === 'glass') { m.emissive.set('#2f9fe0'); m.emissiveIntensity = 1.2; }
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { dt: { value: detail(d) }, t: time }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 rp; varying vec3 rn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrp=position; rn=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 rp; varying vec3 rn; uniform sampler2D dt; uniform float t; vec3 dd; vec3 em;
        vec3 tri(vec3 p,vec3 n){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; return texture2D(dt,p.zy).rgb*w.x+texture2D(dt,p.xz).rgb*w.y+texture2D(dt,p.xy).rgb*w.z; }
        float h3(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.71)))*43758.5);} float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\ndd=tri(rp*${sc.toFixed(1)},normalize(rn)+1e-4); em=vec3(0.); diffuseColor.rgb*=${d === 'stone' ? '1.' : '1.3'}; diffuseColor.rgb*=${d === 'stone' ? 'mix(vec3(dd.g),dd,.5)*1.75' : 'dd.g*1.28'};
        ${type === 'lava' || type === 'magma' ? 'float c1=abs(n3(rp*' + (type === 'lava' ? '11.' : '1.9') + ')-.5)+abs(n3(rp*' + (type === 'lava' ? '23.' : '4.3') + '+7.)-.5)*.5; float ck=(1.-smoothstep(.03,.13,c1)); float pu=.65+.35*sin(t*2.+rp.y*5.+n3(rp*4.)*6.); em=(vec3(1.9,.42,.05)*ck+vec3(1.6,1.,.25)*pow(ck,6.))*pu*(.5+.8*n3(rp*3.+t*.25)); diffuseColor.rgb*=.75-.4*ck;' : ''}
        ${type === 'salam' ? 'float sp=n3(rp*6.5+3.)+.18*n3(rp*21.); float ya=smoothstep(.70,.74,sp); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.47,.03)*(.55+.45*dd.g)*vColor.r*4.2+vec3(.02),ya);' : ''}
        ${type === 'metal' ? 'float ru=smoothstep(.55,.8,n3(rp*9.)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.42,.28),ru*.55);' : ''}
        ${type === 'cloth' || type === 'leather' || type === 'team' ? 'float di=smoothstep(.9,.0,rp.y)*(.35+.65*n3(rp*7.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.062,.042),di*.22);' : ''}`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(roughness*${d === 'stone' ? '1.' : 'dd.b*1.28'},.04,1.);`)
        .replace('#include <normal_fragment_maps>', `{ vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float de=dot(sx,r1)*faceDirection; float hx=dFdx(dd.r),hy=dFdy(dd.r); vec3 gr=sign(de)*(hx*r1+hy*r2)*${(bump * 0.02).toFixed(4)}; normal=normalize(abs(de)*normal-gr); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=em; ${d === 'stone' ? '' : '{ float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); totalEmissiveRadiance+=diffuseColor.rgb*.10+vec3(.30,.34,.38)*fr*.22; }'}`);
      if (type === 'skin' || type === 'wet') s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.10,.035,.02);');
    };
  }
  m.name = type; m.customProgramCacheKey = () => 'z' + type; shared.add(m); return (cache[key] = m);
}

// ── pohyb: směry končetin v prostoru modelu, kostra se dopočítá
const V = (x, y, z) => new T.Vector3(x, y, z), qa = new T.Quaternion(), qb = new T.Quaternion(), qe = new T.Euler(), v1 = new T.Vector3(), v2 = new T.Vector3();
const LIMB = [['upperarm_l', 'lowerarm_l'], ['lowerarm_l', 'hand_l'], ['upperarm_r', 'lowerarm_r'], ['lowerarm_r', 'hand_r'], ['thigh_l', 'calf_l'], ['calf_l', 'foot_l'], ['thigh_r', 'calf_r'], ['calf_r', 'foot_r']];
class Rig {
  constructor(root) { this.b = {}; root.traverse(o => { if (o.isBone) this.b[o.name] = o; }); this.W = {}; this.rest = {}; for (const [a, c] of LIMB) this.rest[a] = this.b[c].position.clone().normalize(); this.dir = {}; for (const [a] of LIMB) this.dir[a] = this.rest[a].clone(); this.tg = {}; for (const [a] of LIMB) this.tg[a] = this.rest[a].clone(); }
  eul(n, x, y, z) { const b = this.b[n]; b.quaternion.setFromEuler(qe.set(x, y, z)); this.W[n] = (this.W[n] || new T.Quaternion()).copy(this.W[b.parent.name] || qa.identity()).multiply(b.quaternion); }
  lim(n, k) { const b = this.b[n], P = this.W[b.parent.name]; this.dir[n].lerp(this.tg[n], k).normalize(); qb.setFromUnitVectors(this.rest[n], this.dir[n]); const w = (this.W[n] ||= new T.Quaternion()); w.copy(qb); b.quaternion.copy(P).invert().multiply(qb); }
  world(n, q) { const b = this.b[n]; b.quaternion.copy(this.W[b.parent.name]).invert().multiply(q); (this.W[n] ||= new T.Quaternion()).copy(q); }
}
const HOLD = { krakonos: 'staff', svetlonos: 'staff', vodnik: 'staff', mlok: 'spear', ohnivec: 'heavy', permonik: 'heavy', polednice: 'blade', guard: 'sword', mage: 'staff' }, FLOAT = { rusalka: 0.12, meluzina: 0.32, bilapani: 0.22 };
const SCALE = { krakonos: 1.52, svetlonos: 1.52, ohnivec: 1.54, vodnik: 1.55, rusalka: 1.55, mlok: 1.52, hejkal: 1.5, permonik: 1.62, meluzina: 1.55, polednice: 1.54, bilapani: 1.54, rarach: 1.56, guard: 1.1, mage: 1.1 };
const X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), qq = new T.Quaternion(), qr = new T.Quaternion();
function animate(o, dt, s) { // s: { t, walk, mv, swing 0..1, cast 0..1, stun, dead 0..1 }
  const r = o.rig, T0 = r.tg, h = o.hold, k = 1 - Math.exp(-dt * 18), fl = o.float, mv = s.mv, sn = Math.sin(s.walk) * mv, cs = Math.cos(s.walk) * mv, br = Math.sin(s.t * 1.7 + o.ph) * 0.5 + 0.5, sw = s.swing, a = sw > 0 ? Math.sin(Math.min(1, sw * 1.15) * Math.PI) : 0, wind = sw > 0 && sw < 0.4 ? sw / 0.4 : sw >= 0.4 ? Math.max(0, 1 - (sw - 0.4) / 0.25) : 0, hit = sw >= 0.35 ? Math.sin(Math.min(1, (sw - 0.35) / 0.65) * Math.PI) : 0, c = s.cast > 0 ? Math.sin(s.cast * Math.PI) : 0, st = s.stun ? 1 : 0, d = s.dead;
  r.W = r.W || {}; const lean = mv * (fl ? 0.42 : 0.2) + hit * 0.28 - wind * 0.16 - c * 0.1 + st * 0.35;
  o.root.position.y = (fl ? fl + Math.sin(s.t * 1.9 + o.ph) * 0.05 : -0.012 + Math.abs(sn) * 0.045 - mv * 0.05) * (1 - d) - st * 0.03;
  const b = r.b, p = b.pelvis; p.position.y = o.py; p.quaternion.setFromEuler(qe.set(lean * 0.35, cs * 0.12 * (fl ? 0 : 1) - hit * 0.25 + wind * 0.35, sn * 0.05)); (r.W.pelvis ||= new T.Quaternion()).copy(p.quaternion);
  r.eul('spine_01', lean * 0.3 + br * 0.012, -cs * 0.08 - hit * 0.2 + wind * 0.25, 0); r.eul('spine_02', lean * 0.3, -cs * 0.08 - hit * 0.2 + wind * 0.2, 0); r.eul('spine_03', lean * 0.15 - br * 0.02, -cs * 0.05, -sn * 0.03); r.eul('neck_01', -lean * 0.4, 0, 0); r.eul('head', -lean * 0.4 + st * 0.5 + Math.sin(s.t * 0.7 + o.ph) * 0.03, Math.sin(s.t * 0.45 + o.ph) * 0.16 * (1 - mv), st * Math.sin(s.t * 5) * 0.15); r.eul('clavicle_l', 0, 0, 0); r.eul('clavicle_r', 0, 0, 0);
  if (fl) { T0.thigh_l.set(0.05, -1, -0.12 - mv * 0.5); T0.calf_l.set(0, -1, -0.3 - mv * 0.9); T0.thigh_r.set(-0.05, -1, 0.05 - mv * 0.4); T0.calf_r.set(0, -1, -0.25 - mv * 0.8); }
  else { const w = o.w, L = sn, R = -sn, kl = Math.max(0, cs) * 1.15 + mv * 0.18, kr = Math.max(0, -cs) * 1.15 + mv * 0.18; T0.thigh_l.set(w, -1, L * 0.85 + st * 0.15 + hit * 0.25); T0.calf_l.set(w * 0.5, -1, L * 0.85 - kl - 0.05 - st * 0.35 + hit * 0.1); T0.thigh_r.set(-w, -1, R * 0.85 + st * 0.05 - hit * 0.25); T0.calf_r.set(-w * 0.5, -1, R * 0.85 - kr - 0.05 - st * 0.3 - hit * 0.35); }
  // paže
  const l = T0.upperarm_l, ll = T0.lowerarm_l, u = T0.upperarm_r, ul = T0.lowerarm_r; l.set(0.34, -1, 0.05 - sn * 0.75); ll.set(0.14, -1, 0.35 - sn * 0.75 + mv * 0.5); u.set(-0.34, -1, 0.05 + sn * 0.75); ul.set(-0.14, -1, 0.35 + sn * 0.75 + mv * 0.5);
  if (o.id === 'guard') { l.set(0.5, -0.8, 0.45); ll.set(-0.25, 0.1, 1); }
  if (h === 'staff') { u.set(-0.42, -0.85, 0.42 + sn * 0.2); ul.set(-0.22, -0.02 + br * 0.03, 1); } else if (h === 'heavy') { u.set(-0.4, -0.95, 0.25 + sn * 0.25); ul.set(0.2, -0.35, 0.95); l.set(0.5, -0.8, 0.4); ll.set(-0.55, -0.25, 0.8); } else if (h === 'spear') { u.set(-0.45, -0.9, 0.1 + sn * 0.2); ul.set(-0.05, -0.25, 1); } else if (h) { u.set(-0.45, -0.9, 0.05 + sn * 0.3); ul.set(-0.15, -0.3, 0.95); }
  if (fl || !h) { if (fl) { l.set(0.55, -0.75, 0.15 - mv * 0.6); ll.set(0.35, -0.45, 0.65 - mv * 1.1); u.set(-0.55, -0.75, 0.15 - mv * 0.6); ul.set(-0.35, -0.45, 0.65 - mv * 1.1); } }
  const mix = (vv, x, y, z, q) => vv.lerp(v1.set(x, y, z), q);
  if (a > 0) { if (!h) { mix(u, -0.3, 0.1, 1, a); mix(ul, 0.1, 0.12, 1, a); } else if (h === 'staff') { mix(u, -0.25, -0.1, 1, a); mix(ul, 0, 0.35, 1, a); } else if (h === 'spear') { mix(u, -0.6, -0.4, -0.9, wind); mix(ul, 0, 0, 1, wind); mix(u, -0.15, -0.05, 1, hit); mix(ul, 0, -0.05, 1, hit); } else { mix(u, -0.5, 0.95, -0.15, wind); mix(ul, 0.1, 0.8, -0.6, wind); mix(u, 0.1, -0.35, 1, hit); mix(ul, 0.35, -0.55, 0.9, hit); if (h === 'heavy') { mix(l, 0.1, 0.9, 0.2, wind); mix(ll, -0.5, 0.7, -0.3, wind); mix(l, -0.1, -0.35, 1, hit); mix(ll, -0.4, -0.5, 0.9, hit); } } }
  if (c > 0) { mix(l, 0.55, 0.35, 0.8, c); mix(ll, 0.1, 0.8, 0.75, c); mix(u, -0.45, 0.4, 0.75, c); mix(ul, -0.1, 1, 0.45, c); }
  if (st || d) { const q = Math.max(st * 0.8, d); mix(l, 0.4, -1, 0.1, q); mix(ll, 0.2, -1, 0.15, q); mix(u, -0.5, -1, 0.1, q); mix(ul, -0.25, -1, 0.2, q); }
  for (const [n] of LIMB) r.lim(n, k); for (const x of 'lr') { qq.copy(r.W['lowerarm_' + x]); r.world('hand_' + x, qq); qq.copy(r.W['calf_' + x]).slerp(qa.identity(), fl ? 0.2 : 0.75); if (!fl) { qr.setFromAxisAngle(X, Math.max(0, x === 'l' ? cs : -cs) * 0.7); qq.multiply(qr); } else { qr.setFromAxisAngle(X, 0.7); qq.multiply(qr); } r.world('foot_' + x, qq); }
  // zbraň
  if (h === 'staff') qq.setFromAxisAngle(X, 0.06 + mv * 0.28 + a * 0.75 - c * 0.35 + d * 1.2); else if (h === 'spear') { qq.setFromAxisAngle(X, 0.5 + mv * 0.45); qr.setFromAxisAngle(X, 1.5); qq.slerp(qr, Math.max(a, 0)); } else if (h === 'heavy') { qq.setFromEuler(qe.set(0.95 - wind * 1.6 + hit * 0.9, 0, 0.75 * (1 - a))); } else qq.setFromEuler(qe.set(0.95 - wind * 1.9 + hit * 0.75, 0, h === 'blade' ? 0.25 : 0.1));
  o.pq.slerp(qq, Math.min(1, k * 1.4)); r.world('prop', o.pq);
  // plášť, vlasy a ocas dobíhají za pohybem
  const cp = mv * 0.62 + (fl ? 0.12 : 0), fw = Math.sin(s.t * 5.5 + o.ph) * 0.09 * mv + Math.sin(s.t * 1.6 + o.ph) * 0.025; o.sec += (cp - o.sec) * Math.min(1, dt * 5); const e = o.sec; if (b.cape1) { b.cape1.quaternion.setFromEuler(qe.set(e * 0.55 - lean * 0.6 + fw * 0.5, 0, 0)); b.cape2.quaternion.setFromEuler(qe.set(e * 0.55 + fw, 0, fw * 0.4)); b.cape3.quaternion.setFromEuler(qe.set(e * 0.5 + fw * 1.6, 0, 0)); }
  if (b.hair1) b.hair1.quaternion.setFromEuler(qe.set(e * 0.6 + lean * 0.3 + fw, 0, fw * 0.5)); if (b.tail1) { const w = Math.sin(s.t * 2.2 + o.ph) * 0.22 + Math.sin(s.walk) * 0.2 * mv; b.tail1.quaternion.setFromEuler(qe.set(e * 0.4, w * 0.6, 0)); b.tail2.quaternion.setFromEuler(qe.set(e * 0.2, w, 0)); b.tail3.quaternion.setFromEuler(qe.set(-0.15, w * 1.3, 0)); }
}
function make(file, id, team) {
  const src = models[file], g = new T.Group(), root = skClone(src.scene); g.add(root); root.scale.setScalar(SCALE[id]); root.traverse(o => { if (o.isMesh) { o.material = mk(o.material.name, team); o.castShadow = !['eye', 'glow', 'hairbase', 'veil'].includes(o.material.name); o.receiveShadow = true; o.frustumCulled = false; if (o.material.name === 'glow') o.receiveShadow = false; } });
  let sk = null; root.traverse(o => { if (o.isSkinnedMesh) { if (sk) o.bind(sk, o.bindMatrix); else sk = o.skeleton; } });
  const rig = new Rig(root), o = { g, dispose: () => sk?.dispose(), root, rig, id, hold: HOLD[id], float: FLOAT[id] || 0, ph: Math.random() * 6, py: rig.b.pelvis.position.y, w: 0.09, sec: 0, pq: new T.Quaternion(), height: 1.8 * SCALE[id] }; o.update = (dt, s) => animate(o, dt, s); return o;
}
export const heroModel = (id, team) => make('h_' + id, id, team);
export const creepModel = (kind, team) => make(kind ? 'c_mage' : 'c_guard', kind ? 'mage' : 'guard', team);
export const fxMat = t => mk(t);
// ── stavby
const TC = ['#ffb43c', '#9a6cff']; const crystal = {};
function gemMesh(team, r, sy, extra) { const m = (crystal[team] ||= new T.MeshStandardMaterial({ color: team ? '#8a5cf0' : '#ffae30', roughness: 0.08, metalness: 0.1, flatShading: true, emissive: TC[team], emissiveIntensity: 0.55 })); const g = new T.Group(), add = (r, sy, x, y, z, rx = 0) => { const o = new T.Mesh(new T.ConeGeometry(r, r * sy, 6), m), p = new T.Mesh(new T.ConeGeometry(r, r * sy * 0.6, 6), m); o.position.y = r * sy / 2; p.position.y = -r * sy * 0.3; p.rotation.x = Math.PI; const q = new T.Group(); q.add(o, p); q.position.set(x, y, z); q.rotation.z = rx; o.castShadow = true; g.add(q); }; add(r, sy, 0, 0, 0); for (const e of extra || []) add(...e); return g; }
function solid(file, team) { const g = new T.Group(); models[file].scene.traverse(o => { if (o.isMesh) { const q = new T.Mesh(o.geometry, mk(o.material.name, TC[team])); q.castShadow = q.receiveShadow = true; g.add(q); } }); return g; }
export function towerModel(team) { const g = new T.Group(), base = solid('s_tower' + team, team), gem = gemMesh(team, 0.42, 2.6); gem.position.y = 6.3; g.add(base, gem); return { g, base, gem, team, top: 6.3 }; }
export function coreModel(team) {
  const g = new T.Group(), base = solid('s_core' + team, team), gem = gemMesh(team, 0.95, 2.5, [[0.26, 2.4, 1.7, 0.4, 0, 0.3], [0.2, 2.4, -1.5, -0.4, 0.6, -0.4], [0.22, 2.4, 0.2, 0.1, -1.7, 0.2], [0.16, 2.6, -0.4, 0.8, 1.6, -0.2]]); gem.position.y = 3.6;
  const dome = new T.Mesh(new T.SphereGeometry(5.3, 40, 20, 0, 6.2832, 0, 1.62), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { c: { value: new T.Color(TC[team]) }, t: time }, vertexShader: 'varying vec3 n,v,p; void main(){ p=position; n=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(position,1.); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec3 n,v,p; uniform vec3 c; uniform float t; void main(){ float f=pow(1.-abs(dot(n,v)),2.6); float w=.5+.5*sin(p.y*7.-t*2.+sin(atan(p.z,p.x)*5.)*1.5); gl_FragColor=vec4(c*1.5,f*.55+w*f*.18+.025); }' })); g.add(base, gem, dome); return { g, base, gem, dome, team, top: 3.6 };
}
