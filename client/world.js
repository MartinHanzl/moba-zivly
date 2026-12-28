// Scéna: terén, řeka, les, stavby, světlo, kamera a vykreslení.
import * as T from 'three';
import { N8AOPass } from 'n8ao';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import * as M from '../shared/map.js';
import { A, env, tex } from './assets.js';
import { towerModel, coreModel } from './models.js';

export const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
export const scene = new T.Scene(); scene.fog = new T.Fog('#8d9aa0', 48, 135); scene.background = new T.Color('#8d9aa0');
export const camera = new T.PerspectiveCamera(36, 1, 2, 220);
export const sun = new T.DirectionalLight('#ffdcae', 4.2); sun.castShadow = true;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 1, far: 120 }); scene.add(sun, sun.target);
export const time = { value: 0 };
// ── den a noc: 0 = den, 1 = noc, mezi tím krátké šero
const dayU = { value: 1 }, DAY = { sun: new T.Color('#ffdcae'), fog: new T.Color('#8d9aa0') }, NIGHT = { sun: new T.Color('#8fb2ff'), fog: new T.Color('#16223a') }, DUSK = new T.Color('#ff8a4c'); let nightNow = -1;
export function setNight(n) {
  if (Math.abs(n - nightNow) < 0.002) return; nightNow = n; const d = 4 * n * (1 - n);
  sun.color.lerpColors(DAY.sun, NIGHT.sun, n).lerp(DUSK, d * 0.55); sun.intensity = 4.2 + (1.7 - 4.2) * n; scene.environmentIntensity = 0.8 + (0.3 - 0.8) * n;
  scene.fog.color.lerpColors(DAY.fog, NIGHT.fog, n).lerp(DUSK, d * 0.18); scene.background.copy(scene.fog.color); dayU.value = 1 - 0.82 * n;
}

// ── výška terénu (jen vzhled, pravidla hry počítají s rovinou)
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function groundY(x, z) {
  const rd = M.riverDist(x, z) - M.riverHalf(x, z), ld = M.laneDist(x, z), out = Math.max(5 - x, 5 - z, x - M.S + 5, z - M.S + 5, 0), n = M.noise(x * 0.16 + 60, z * 0.16 + 60), n2 = M.noise(x * 0.5 + 20, z * 0.5 + 20);
  let h = ss(5, 11, ld) * (n * 1.1 - 0.15) * ss(0, 6, rd) + (n2 - 0.5) * 0.14 + out * 0.16 + out * out * 0.012;
  for (const b of M.BASES) h *= ss(13, 19, Math.hypot(x - b.x, z - b.z)); for (const s of M.STRUCTS) h *= ss(2, 5, Math.hypot(x - s.x, z - s.z));
  return h - 0.8 * (1 - ss(-2.6, 1.4, rd)) + (out > 6 && rd < 3 ? -out * 0.1 : 0);
}
export const WATER = -0.3;
const PAD = 34, W = M.S + PAD * 2;
// ── noční tma: kam tvůj tým nevidí, tam krajina potemní. Mřížka dohledu se posílá do materiálů jako malá textura.
const VN = 64, visD = new Uint8Array(VN * VN).fill(255), visF = new Float32Array(VN * VN).fill(1), visT = new T.DataTexture(visD, VN, VN, T.RedFormat), visK = { value: 0 }, flood = { value: 0 }; visT.minFilter = visT.magFilter = T.LinearFilter; visT.needsUpdate = true;
let visAt = 0; export function setVision(night, eyes, now) { // eyes: [x, z, dohled]
  visK.value = night; if (night < 0.01 || now < visAt) return; visAt = now + 90; const k = M.S / VN;
  for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) { const x = (i + 0.5) * k, z = (j + 0.5) * k; let v = 0; for (const [a, b, r] of eyes) { const d = Math.hypot(a - x, b - z); if (d < r + 2.5) v = Math.max(v, Math.min(1, (r + 2.5 - d) / 5)); if (v >= 1) break; } const q = j * VN + i; visF[q] += (v - visF[q]) * 0.45; visD[q] = visF[q] * 255; } visT.needsUpdate = true;
}
const veil = s => {
  s.uniforms.visT = { value: visT }; s.uniforms.visK = visK;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vz;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvz=(modelMatrix*q).xz; }');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vz; uniform sampler2D visT; uniform float visK;').replace('#include <opaque_fragment>', `outgoingLight*=mix(1.,mix(.3,1.12,texture2D(visT,vz/${M.S}.).r),visK);\n#include <opaque_fragment>`);
};
let waterO; export function setFlood(on, dt) { flood.value += ((on ? 1 : 0) - flood.value) * Math.min(1, dt * 0.9); if (waterO) waterO.position.y = WATER + flood.value * 0.42; }

function terrain() {
  // mapa povrchů: r cesta, g les, b dlažba, a štěrk u řeky
  const N = 1024, d = new Uint8Array(N * N * 4), k = W / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * k - PAD, z = (j + 0.5) * k - PAD, w = (M.noise(x * 0.35 + 40, z * 0.35 + 40) - 0.5) * 2.6 + (M.noise(x * 1.3 + 80, z * 1.3 + 80) - 0.5) * 1.6, ld = M.laneDist(x, z), rd = M.riverDist(x, z) - M.riverHalf(x, z), out = Math.max(5 - x, 5 - z, x - M.S + 5, z - M.S + 5), q = (j * N + i) * 4;
    let b = 0; for (const s of M.BASES) b = Math.max(b, 1 - ss(12, 15, Math.hypot(x - s.x, z - s.z) + w * 0.8)); for (const s of M.STRUCTS) if (s.lane >= 0) b = Math.max(b, 0.75 * (1 - ss(2.6, 4.2, Math.hypot(x - s.x, z - s.z) + w * 0.4)));
    d[q] = 255 * (1 - ss(2.6, 5, ld + w)); d[q + 1] = 255 * Math.max(ss(-1, 3, out), ss(6, 9, ld) * ss(0.36, 0.56, M.noise(x * 0.17 + 3, z * 0.17 + 9) + w * 0.03)); d[q + 2] = 255 * b; d[q + 3] = 255 * (1 - ss(-0.6, 1.9, rd + w * 0.45));
  }
  const ctl = new T.DataTexture(d, N, N); ctl.minFilter = ctl.magFilter = T.LinearFilter; ctl.needsUpdate = true;
  const seg = 270, g = new T.PlaneGeometry(W, W, seg, seg); g.rotateX(-Math.PI / 2); g.translate(M.S / 2, 0, M.S / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { ctl: { value: ctl }, gc: { value: A.gCol }, gn: { value: A.gNor } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wp; uniform sampler2D ctl; uniform mediump sampler2DArray gc,gn; vec4 gN; float gH;
      float hh(vec2 a){return fract(sin(dot(a,vec2(41.3,289.1)))*4375.5);} float nn(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <map_fragment>', `
      vec4 cw=texture(ctl,(wp.xz+${PAD}.)/${W}.); float big=nn(wp.xz*.11), mid=nn(wp.xz*.42+9.); vec2 r2=mat2(.8,.6,-.6,.8)*wp.xz;
      vec4 W1=vec4(cw.g,cw.r,cw.a,cw.b); vec4 c[5]; vec4 n[5]; float sel=smoothstep(.38,.62,mid);
      // textury se čtou jen pro povrchy, které jsou v daném bodě opravdu vidět; derivace proto počítáme předem
      vec2 dX=dFdx(wp.xz),dY=dFdy(wp.xz),eX=dFdx(r2),eY=dFdy(r2);
      // skládání podle výšky povrchu: kamínky a trsy lezou jeden přes druhý
      float w[5]; w[0]=1.; w[1]=W1.x; w[2]=W1.y; w[3]=W1.z; w[4]=W1.w; w[0]*=(1.-w[1]); w[0]*=1.-w[2]; w[1]*=1.-w[2]; for(int i=0;i<3;i++) w[i]*=1.-w[3]; for(int i=0;i<4;i++) w[i]*=1.-w[4];
      #define S(i,s) c[i]=vec4(0.); n[i]=vec4(.5,.5,1.,1.); if(w[i]>.004){ vec4 a=vec4(0.),b=a,na=a,nb=a; if(sel<.999){ vec3 u=vec3(wp.xz*s,i); a=textureGrad(gc,u,dX*s,dY*s); na=textureGrad(gn,u,dX*s,dY*s); } if(sel>.001){ vec3 u=vec3(r2*s*.83+.37,i); b=textureGrad(gc,u,eX*s*.83,eY*s*.83); nb=textureGrad(gn,u,eX*s*.83,eY*s*.83); nb.xy=(mat2(.8,-.6,.6,.8)*(nb.xy-.5))+.5; } c[i]=mix(a,b,sel); n[i]=mix(na,nb,sel); }
      S(0,.2) S(1,.22) S(2,.24) S(3,.3) c[4]=vec4(0.); n[4]=vec4(.5,.5,1.,1.); if(w[4]>.004){ vec3 u=vec3(wp.xz*.14,4); c[4]=textureGrad(gc,u,dX*.14,dY*.14); n[4]=textureGrad(gn,u,dX*.14,dY*.14); }
      float mx=0.; for(int i=0;i<5;i++) mx=max(mx,w[i]+c[i].a*.55*step(.004,w[i])); float sm=0.; vec4 cc=vec4(0.); gN=vec4(0.); for(int i=0;i<5;i++){ float q=step(.004,w[i])*max(0.,w[i]+c[i].a*.55-mx+.16); sm+=q; cc+=c[i]*q; gN+=n[i]*q; } cc/=sm; gN/=sm; gH=cc.a;
      float dusk=smoothstep(-9.,9.,wp.x-wp.z); vec3 al=cc.rgb; float gr=(w[0]);
      al*=mix(.78,1.18,big); al=mix(al,al*vec3(.66,.8,.42),(1.-dusk)*gr); al=mix(al,mix(vec3(dot(al,vec3(.33))),al,.42)*vec3(.74,.84,1.02),dusk*.85);
      float wet=1.-smoothstep(${(WATER + 0.02).toFixed(2)},${(WATER + 0.38).toFixed(2)},wp.y); al*=mix(1.,.5,wet); diffuseColor.rgb*=al;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(clamp(gN.a*1.02+.04,.35,1.),.22,wet*.85);')
      .replace('#include <normal_fragment_maps>', 'vec3 tn=gN.xyz*2.-1.; tn.xy*=1.35; vec3 wn=normalize(vec3(tn.x,tn.z*1.2,-tn.y)); vec3 gw=inverseTransformDirection(normal,viewMatrix); normal=normalize((viewMatrix*vec4(normalize(vec3(gw.x+wn.x,gw.y*wn.y+.0001,gw.z+wn.z)),0.)).xyz);')
      .replace('#include <aomap_fragment>', 'float ga=mix(.55,1.,smoothstep(.15,.6,gH)); reflectedLight.indirectDiffuse*=ga; reflectedLight.indirectSpecular*=ga;'); veil(s);
  };
  const o = new T.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; scene.add(o); // až po stromech a postavách, zakryté body se nepočítají
}
function waterNormal() { // opakovatelná normála vln
  const N = 256, h = new Float32Array(N * N); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const wv = Array.from({ length: 46 }, () => { const a = r() * 6.28, k = 2 + r() * r() * 22; return [Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.28, 1 / (1 + k * 0.55)]; });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (const [a, b, p, m] of wv) v += m * (1 - Math.abs(Math.sin((a * x + b * y) / N * 3.14159 + p))); h[y * N + x] = v; }
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + (x + N) % N]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) * 1.5, dy = (at(x, y - 1) - at(x, y + 1)) * 1.5, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4; d[i] = (dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255; }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function water() {
  const m = new T.MeshStandardMaterial({ color: '#16302f', roughness: 0.09, metalness: 0, transparent: true, envMapIntensity: 1 }), wn = waterNormal();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { t: time, wn: { value: wn } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp; uniform float t,fl; uniform sampler2D wn; float foam;')
      .replace('#include <map_fragment>', `float rd=abs(wp.x-wp.z)*.70711, hw=4.6+.8*cos((wp.x+wp.z-${M.S}.)*.14)+fl*3.6, e=hw-rd; vec2 q=vec2(wp.x+wp.z,wp.x-wp.z)*.70711;
        vec3 n1=texture(wn,q*vec2(.10,.16)-vec2(t*.055,0.)).xyz*2.-1., n2=texture(wn,q*vec2(.23,.3)-vec2(t*.1,t*.012)).xyz*2.-1., n3=texture(wn,q.yx*.052+vec2(0.,-t*.02)).xyz*2.-1.;
        vec2 nx=(n1.xy*.5+n2.xy*.4+n3.xy*.55); float dep=smoothstep(.0,2.8,e); float br=texture(wn,q*vec2(.35,.5)-vec2(t*.16,0.)).x; foam=smoothstep(.62,.8,br+(1.-smoothstep(-.4,.9,e))*.32)*(1.-smoothstep(.2,1.7,e))*.55;
        diffuseColor.rgb=mix(vec3(.075,.10,.075),vec3(.02,.062,.068),dep); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.66,.64),foam); diffuseColor.a=smoothstep(-1.5,.1,e)*mix(.5,.9,dep); diffuseColor.a=max(diffuseColor.a,foam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.09,.7,foam);')
      .replace('#include <normal_fragment_maps>', 'vec3 wN=normalize(vec3((nx.x+nx.y)*.42,1.,(nx.x-nx.y)*.42)); normal=normalize((viewMatrix*vec4(wN,0.)).xyz);'); veil(s); s.uniforms.fl = flood;
  };
  const o = new T.Mesh(new T.PlaneGeometry(220, 23, 1, 1), m); o.rotation.set(-Math.PI / 2, 0, -Math.PI / 4); o.position.set(64, WATER, 64); o.renderOrder = 1; o.receiveShadow = true; scene.add(o); waterO = o;
}
// ── vegetace
const FOL = { fir_twig: ['fir_twig', 0.4, 0.1], pine_twig: ['pine_twig', 0.4, 0.1], fir_dead_branches: 0, pine_dead_branches: 0, fir_sapling_branches: ['fir_bark'], fir_bark: ['fir_bark'], pine_bark: ['pine_bark'], leaf: ["leaf", 0.42, 0.16], leaf_bark: ['leaf_bark'], fern_02: ['fern', 0.4, 0.12], grass_medium_01: ['grass', 0.36, 0.16], moss_01: ['moss', 0.4, 0], pine_cover: ['cover', 0.4, 0], rock_moss_set_01: ['rock1'], rock_moss_set_02: ['rock2'], tree_roots_01: ['roots1'], tree_roots_02: ['roots2'], dead_tree: ['deadwood'], tree_trunk: ['stump'] };
const mats = {};
function mat(n) {
  if (mats[n]) return mats[n]; const [t, cut, wind] = FOL[n], m = new T.MeshStandardMaterial({ map: tex[t], normalMap: tex[t + '_n'] || null, roughness: cut ? 0.78 : 0.92, metalness: 0, side: cut ? T.DoubleSide : T.FrontSide, alphaTest: cut || 0 }); m.onBeforeCompile = veil;
  if (cut) {
    const sway = s => { s.uniforms.t = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float t;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ vec3 ip=instanceMatrix[3].xyz; float hy=length(instanceMatrix[1].xyz); float w=${wind.toFixed(3)}*clamp(position.y*hy*.35,0.,1.6)/hy; transformed.x+=(sin(t*1.3+ip.x*.4+position.y*hy*.6)+.5*sin(t*3.1+position.x*hy*2.+ip.z))*w; transformed.z+=cos(t*1.1+ip.z*.5+position.y*hy*.5)*w*.7; }\n#endif`); };
    m.onBeforeCompile = s => { sway(s); veil(s); s.uniforms.dayK = dayU; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float dayK;').replace('#include <alphatest_fragment>', `{ vec2 dx=dFdx(vMapUv*512.),dy=dFdy(vMapUv*512.); float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); diffuseColor.a*=1.+mip*.32; }\n#include <alphatest_fragment>`)
      // prosvítání slunce listím
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.5,.6,.18)*dayK*' + (n === 'leaf' ? '.12' : '.22') + ';').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); };
    m.userData.depth = new T.MeshDepthMaterial({ map: tex[t], alphaTest: cut, side: T.DoubleSide }); m.userData.depth.onBeforeCompile = sway;
  }
  return (mats[n] = m);
}
const soft = new Set(); function soften(p, c) { if (soft.has(p.geo)) return; soft.add(p.geo); const g = p.geo, P = g.attributes.position, N = new Float32Array(P.count * 3), v = new T.Vector3(); for (let i = 0; i < P.count; i++) { v.set(P.getX(i), (P.getY(i) - c) * 0.8 + c * 0.35, P.getZ(i)).normalize().toArray(N, i * 3); } g.setAttribute('normal', new T.BufferAttribute(N, 3)); }
const CH = 26; const o3 = new T.Object3D(), col = new T.Color();
function scatter(name, list, { shadow = true, tint, soft: sf, up } = {}) { // list: [x, y, z, měřítko, otočení, náklon]
  const e = env[name], cells = new Map(); for (const i of list) { const k = Math.floor(i[0] / CH) * 1000 + Math.floor(i[2] / CH); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  for (const p of e.prims) { if (!FOL[p.mat]) continue; const m = mat(p.mat); if (sf && m.alphaTest) soften(p, e.size[1] * 0.5); if (up && !soft.has(p.geo)) { soft.add(p.geo); const N = p.geo.attributes.position, a = new Float32Array(N.count * 3); for (let i = 0; i < N.count; i++) { a[i * 3] = N.getX(i) * 0.6; a[i * 3 + 1] = 1; a[i * 3 + 2] = N.getZ(i) * 0.6; } p.geo.setAttribute('normal', new T.BufferAttribute(a, 3)); }
    for (const l of cells.values()) { const I = new T.InstancedMesh(p.geo, m, l.length); l.forEach(([x, y, z, s, r, tilt = 0, sy = 1], i) => { o3.position.set(x, y, z); o3.rotation.set(tilt, r, tilt * 0.6); o3.scale.set(s, s * sy, s); o3.updateMatrix(); I.setMatrixAt(i, o3.matrix); if (tint) I.setColorAt(i, tint(col, x, z)); }); I.castShadow = shadow; I.receiveShadow = true; if (m.userData.depth) I.customDepthMaterial = m.userData.depth; I.computeBoundingSphere(); scene.add(I); } }
}
function forest() {
  const R = M.rnd, L = {}; const add = (n, ...a) => (L[n] ||= []).push(a), gy = groundY, pick = a => a[R() * a.length | 0];
  const tree = (x, z, r, far) => { const side = M.sideOf(x, z), k = R(), h = (4.6 + R() * 2.2) * (0.8 + r * 0.25) * (far ? 1.35 : 1), rot = R() * 6.28, tl = (R() - 0.5) * 0.07; let n; if (side === 0) n = k < 0.5 ? 'leaf' : k < 0.75 ? 'fir1' : 'fir3'; else n = k < 0.42 ? 'fir3' : k < 0.72 ? 'fir2' : k < 0.9 ? 'psap2' : 'dead'; const s = h / env[n].size[1] * (n === 'leaf' ? 1.05 : 1); add(n, x, gy(x, z) - 0.12, z, s, rot, tl); };
  for (const o of M.OBST) { if (!o.rock) tree(o.x, o.z, o.r); else { const n = pick(['rockB', 'rockB', 'stoneA']); add(n, o.x, gy(o.x, o.z) - 0.25, o.z, o.r * (n === 'stoneA' ? 1.9 : 6.4), R() * 6.28, (R() - 0.5) * 0.25, 1.15); add('stoneB', o.x + R() - 0.5, gy(o.x, o.z) - 0.1, o.z + R() - 0.5, 0.9, R() * 6); } }
  for (let i = 0; i < 1150; i++) { const x = R() * (W - 6) - PAD + 3, z = R() * (W - 6) - PAD + 3, out = Math.max(3.5 - x, 3.5 - z, x - M.S + 3.5, z - M.S + 3.5); if (out < 0 || M.riverDist(x, z) < 7.5 || (z > M.S && out < 2)) continue; tree(x, z, 1.1, out > 6); }
  const free = (x, z, l, r) => M.laneDist(x, z) > l && M.riverDist(x, z) - M.riverHalf(x, z) > r && !M.BASES.some(b => Math.hypot(b.x - x, b.z - z) < 15.5) && !M.STRUCTS.some(s => Math.hypot(s.x - x, s.z - z) < 3.4);
  for (let i = 0; i < 60000; i++) { const x = R() * 136 - 4, z = R() * 136 - 4, n = M.noise(x * 0.22 + 11, z * 0.22 + 5), f = M.noise(x * 0.17 + 3, z * 0.17 + 9); if (!free(x, z, 4.3 + R() * 1.2, 0.3) || R() > ss(0.3, 0.62, n) * (f > 0.55 ? 0.35 : 1)) continue; add(pick(['grass1', 'grass2', 'grass3', 'grass4']), x, gy(x, z) - 0.02, z, 2.1 + R() * 1.5, R() * 6.28); }
  for (let i = 0; i < 5200; i++) { const x = R() * 136 - 4, z = R() * 136 - 4, f = M.noise(x * 0.17 + 3, z * 0.17 + 9); if (!free(x, z, 6, 1) || R() > ss(0.42, 0.62, f)) continue; add(pick(['fern2', 'fern3', 'fern4']), x, gy(x, z) - 0.03, z, 1.1 + R() * 0.8, R() * 6.28); }
  for (let i = 0; i < 2600; i++) { const x = R() * 128, z = R() * 128; if (!free(x, z, 3.4, -9) || (M.riverDist(x, z) < M.riverHalf(x, z) - 0.6 && R() < 0.8)) continue; const n = pick(['stoneA', 'stoneB', 'rockC', 'rockD']), s = n[0] === 's' ? 0.2 + R() * 0.45 : 0.8 + R() * 1.3; add(n, x, gy(x, z) - s * 0.08, z, s, R() * 6.28); }
  for (let i = 0; i < 700; i++) { const x = R() * 128, z = M.S - 0 - x + 0, s = (R() - 0.5) * 128, px = 64 + s + (R() < 0.5 ? 1 : -1) * (3.4 + R() * 1.6), pz = 64 + s - (px - 64 - s); if (M.blocked(px, pz) || M.laneDist(px, pz) < 4) continue; const n = pick(['stoneA', 'stoneB', 'rockA', 'rockB']); add(n, px, gy(px, pz) - 0.1, pz, n[0] === 's' ? 0.35 + R() * 0.8 : 1.2 + R() * 2.2, R() * 6.28); }
  for (let i = 0; i < 420; i++) { const x = R() * 128, z = R() * 128, f = M.noise(x * 0.17 + 3, z * 0.17 + 9); if (!free(x, z, 6, 1.5) || f < 0.5) continue; const k = R(); if (k < 0.22) add('log', x, gy(x, z), z, 1.1 + R() * 0.5, R() * 6.28, 0.03); else if (k < 0.4) add('stump', x, gy(x, z) - 0.05, z, 1.1 + R() * 0.5, R() * 6.28); else if (k < 0.7) add('roots1', x, gy(x, z) - 0.05, z, 1.4, R() * 6.28); else add('fsap2', x, gy(x, z), z, 1.4 + R(), R() * 6.28); }
  const cool = (a, b, g = 1) => (c, x, z) => { const d = ss(-8, 8, x - z), v = 0.8 + M.noise(x * 0.9, z * 0.9) * 0.45; return c.set(d > 0.5 ? b : a).multiplyScalar(v * g); };
  for (const [n, l] of Object.entries(L)) { const g = n.startsWith('grass'), f = n.startsWith('fern'), t = ['leaf', 'fir1', 'fir2', 'fir3', 'psap2', 'fsap2'].includes(n), dd = n === 'dead'; scatter(n, l, { shadow: !g && !f && !['stoneA', 'stoneB', 'rockC', 'rockD', 'roots1'].includes(n), soft: n === 'leaf', up: g || f, tint: /rock|stone/.test(n) ? cool('#a9adb3', '#8d98a8') : t ? cool('#c9c9a8', '#93a6b0') : g || f ? cool('#d8ffa0', '#a9c4c0', 1.55) : null }); }
}
// ── stavby
export const structs = new Map(); const sg = new T.Group(); scene.add(sg);
export function placeStructs(list) { sg.clear(); structs.clear(); for (const s of list) { const m = s.lane < 0 ? coreModel(s.team) : towerModel(s.team); m.g.position.set(s.x, 0, s.z); m.g.rotation.y = s.team ? 0.785 : 0.4; if (s.lane < 0) m.g.scale.setScalar(0.84); sg.add(m.g); structs.set(s.id, { ...s, ...m, hp: s.mhp }); } }

// ── obraz a kvalita
let comp, ao, plain, bloom, smaa, fxaa, cw = 1, ch = 1, lv = 0; export const gfx = { q: 'auto', scale: 1, frame: 0 };
export function build() {
  scene.environment = A.sky; scene.environmentIntensity = 0.8; scene.environmentRotation = new T.Euler(0, 2.4, 0); terrain(); water(); forest(); placeStructs(M.STRUCTS.map((s, i) => ({ ...s, id: -1 - i, mhp: 1 })));
  comp = new EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType })); ao = new N8AOPass(scene, camera, 4, 4); Object.assign(ao.configuration, { aoRadius: 1.6, distanceFalloff: 0.7, intensity: 2.6, halfRes: true, gammaCorrection: false, aoSamples: 10, denoiseSamples: 4, transparencyAware: false });
  // scénu kreslí buď průchod se zastíněním koutů (AO), nebo obyčejný a mnohem levnější
  plain = new RenderPass(scene, camera); comp.addPass(plain); comp.addPass(ao);
  bloom = new UnrealBloomPass(new T.Vector2(4, 4), 0.32, 0.5, 1.15); comp.addPass(bloom);
  const size = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => (gfx.q === 'high' ? size(w, h) : size(w / 2, h / 2)); // záře je rozmazaná, poloviční rozlišení stačí
  comp.addPass(new OutputPass()); smaa = new SMAAPass(); comp.addPass(smaa); fxaa = new FXAAPass(); comp.addPass(fxaa); setQuality(gfx.q); gfx.dbg = { ao, plain, bloom, smaa, fxaa, comp, sun, scene };
}
// stupně automatické kvality: [podíl rozlišení, AO a lepší vyhlazování hran]
const STEPS = [[1, 1], [0.86, 1], [0.86, 0], [0.74, 0], [0.62, 0], [0.5, 0]];
const top = () => Math.min(devicePixelRatio, gfx.max);
function apply() { const auto = gfx.q === 'auto', [k, a] = auto ? STEPS[lv] : [1, gfx.q !== 'low']; gfx.scale = top() * k; gfx.lv = lv; if (ao) { ao.enabled = !!a; plain.enabled = !a; smaa.enabled = !!a; fxaa.enabled = !a; } resize(); }
export function setQuality(q) {
  gfx.q = q; const low = q === 'low'; gfx.max = low ? 1 : q === 'high' ? 2 : 1.5; const s = low ? 1536 : q === 'high' ? 4096 : 2560; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  // na velké obrazovce začíná automatika níž, ať první vteřiny neškubou
  const mp = innerWidth * innerHeight * top() ** 2 / 1e6; lv = mp > 4 ? 2 : mp > 2.6 ? 1 : 0; reset(); if (bloom) bloom.enabled = !low; apply();
}
export function resize() { cw = innerWidth; ch = innerHeight; renderer.setPixelRatio(gfx.scale); renderer.setSize(cw, ch); comp?.setPixelRatio(gfx.scale); comp?.setSize(cw, ch); camera.aspect = cw / ch; camera.updateProjectionMatrix(); gfx.frame = 0; }
// Automatika: každou vteřinu porovná délku snímku s cílem (60 FPS, na pomalejším monitoru jeho frekvence) a podle toho mění stupeň.
let last = 0, win = [], good = 0, hold = 0, raised = 0, wait = 8; function reset() { win = []; good = 0; hold = 0; raised = 0; wait = 8; }
export function adapt(now) {
  const d = now - last; last = now; if (gfx.q !== 'auto') return; if (d > 250 || document.hidden) { win = []; return; } if (now < hold) return; win.push(d); let sum = 0; for (const v of win) sum += v; if (sum < 1000) return;
  const avg = sum / win.length, fast = win.sort((a, b) => a - b)[win.length * 0.1 | 0], goal = Math.max(16.7, Math.min(20, fast)) * 1.1; win = [];
  if (avg > goal) { good = 0; if (lv < STEPS.length - 1) { if (raised && now - raised < 6000) wait = Math.min(120, wait * 3); raised = 0; lv = Math.min(STEPS.length - 1, lv + (avg > goal * 1.5 ? 2 : 1)); apply(); hold = now + 500; } }
  else if (lv > 0 && ++good >= wait) { good = 0; lv--; raised = now; apply(); hold = now + 500; }
}
// stíny se přepočítávají každý druhý snímek, okem to není poznat
export const render = () => { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = gfx.frame++ % 2 === 0; comp.render(); };

export const cam = { x: 64, z: 64, zoom: 0.95, shake: 0, power: 1 };
export function aim(dt) {
  const z = cam.zoom; cam.shake = Math.max(0, cam.shake - dt * 2.2); const k = Math.min(1.6, cam.shake * cam.shake) * 0.4 * cam.power, st = performance.now() / 1000;
  camera.position.set(cam.x + Math.sin(st * 51) * k, 24.5 * z, cam.z + 22.5 * z + Math.sin(st * 69 + 1) * k); camera.lookAt(cam.x, 0.8, cam.z - 0.5);
  const q = 0.5; sun.target.position.set(Math.round(cam.x / q) * q, 0, Math.round((cam.z - 3) / q) * q); sun.position.copy(sun.target.position).add(new T.Vector3(-34, 40, -14));
}
const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hitv = new T.Vector3(), nd = new T.Vector2();
export function toGround(px, py) { nd.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2); ray.setFromCamera(nd, camera); plane.constant = 0; if (!ray.ray.intersectPlane(plane, hitv)) return null; for (let i = 0; i < 2; i++) { plane.constant = -groundY(hitv.x, hitv.z); if (!ray.ray.intersectPlane(plane, hitv)) return null; } return { x: hitv.x, z: hitv.z }; }
const pv = new T.Vector3(); export function toScreen(x, y, z) { pv.set(x, y + groundY(x, z), z).project(camera); return { x: (pv.x + 1) / 2 * innerWidth, y: (1 - pv.y) / 2 * innerHeight, v: pv.z < 1 }; }
export function minimapSrc() { // snímek skutečné krajiny shora
  const N = 440, c = document.createElement('canvas'); c.width = c.height = N; const rt = new T.WebGLRenderTarget(N, N), o = new T.OrthographicCamera(-64, 64, 64, -64, 1, 200); o.position.set(64, 90, 64); o.up.set(0, 0, -1); o.lookAt(64, 0, 64); const f = scene.fog, sh = sun.castShadow; scene.fog = null; sun.target.position.set(64, 0, 64); sun.position.set(30, 104, 50); sg.visible = false; sun.castShadow = false;
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, o); const b = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, b); renderer.setRenderTarget(null); scene.fog = f; sun.castShadow = sh; sg.visible = true; rt.dispose(); const im = new ImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const s = ((N - 1 - y) * N + x) * 4, d = (y * N + x) * 4; for (let k = 0; k < 3; k++) im.data[d + k] = 255 * Math.min(1, Math.pow(b[s + k] / 255, 0.4545) * 1.12); im.data[d + 3] = 255; } c.getContext('2d').putImageData(im, 0, 0); return c;
}
