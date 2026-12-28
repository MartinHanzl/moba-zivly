// Plošné efekty přes jeden shader: rázové vlny, živly na zemi, stopy, záře, paprsky a ohony střel.
// Pevný počet připravených ploch, takže se za hry nic nevytváří a prohlížeč nezadrhává.
import * as T from 'three';
import { scene, groundY, time, WATER } from './world.js';
export const KIND = { shock: 0, fire: 1, water: 2, earth: 3, air: 4, scorch: 5, glow: 6, streak: 7, beam: 8 };
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const FS = `varying vec2 u; uniform float t,k,a,kd,sd,r0,sz; uniform vec3 c1,c2;
// vlastní smoothstep: obrácené meze nejsou v GLSL definované
float S(float a0,float b0,float x){float q=clamp((x-a0)/(b0-a0),0.,1.);return q*q*(3.-2.*q);}
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 p){return n(p)*.62+n(p*2.3+7.)*.38;}
void main(){
  if(a<.004) discard; vec2 p=u*2.-1.; float r=length(p), al=0.; vec3 c=vec3(0.);
  if(kd<6.5&&r>1.) discard;
  float edge=S(1.,.88,r), rim=S(.84,.95,r)*S(1.,.96,r);
  if(kd<.5){ float R=mix(r0,.95,1.-pow(1.-k,3.)), w=mix(.34,.12,k)*max(R,.25), q=f(p*5.+sd); float b=S(R-w,R,r+(q-.5)*.07)*S(R+.045,R,r); c=mix(c2,c1,b)*b*(.45+q)*1.5*(1.-k); }
  else if(kd<1.5){ vec2 s=p*sz; float q=f(s*.8+vec2(sd,t*.7)), z=f(s*1.7+vec2(q*1.6,t*1.3)); float b=S(.36,.78,q*.5+z*.55); c=(mix(c2,c1,b*b)*b*1.35+c1*rim*.7)*edge; al=edge*.42; }
  else if(kd<2.5){ vec2 s=p*sz; float q=n(s*1.1+vec2(t*.5,sd)), z=n(s*1.4-vec2(sd,t*.6)); float v=pow(1.-abs(q+z-1.),7.), w=S(.75,1.,sin(r*sz*2.6-t*4.+q*3.)); c=(c2*.3+c1*(v*.5+w*.16)+c1*rim*.6)*edge; al=edge*.3; }
  else if(kd<3.5){ vec2 s=p*sz; float q=abs(f(s*.75+sd)*2.-1.), z=S(.13,.0,q); c=(c2*.1+c1*z*(.5+.25*sin(t*4.+s.x))+c1*rim*.35)*edge; al=edge*(.3+.35*S(.3,.0,q)); }
  else if(kd<4.5){ float g=atan(p.y,p.x), q=n(p*sz+sd); float w=S(.25,1.,sin(g*3.+r*8.+t*5.+q*2.4)); c=(mix(c2,c1,w)*w*.42*S(.02,.4,r)+c1*rim*.5)*edge; al=edge*.1; }
  else if(kd<5.5){ float q=f(p*3.2+sd), m=S(.95,.3,r+(q-.5)*.75), e=S(.56,.72,f(p*6.+sd*2.))*m*pow(1.-k,4.); c=c2*m*.12+c1*e*1.7; al=m*.72; }
  else if(kd<6.5){ float g=1.-r; c=c1*g*g; }
  else if(kd<7.5){ float v=abs(p.y), q=n(vec2(u.x*7.-t*16.+sd,p.y*2.5)); float s=u.x*u.x*S(.12+.88*u.x,.0,v)*S(1.,.93,u.x); c=mix(c2,c1,s)*s*(.45+q)*1.3; }
  else { float q=n(vec2(sin(u.x*6.2832)*5.+sd,u.y*3.5-t*5.)); c=mix(c2,c1,1.-u.y)*pow(1.-u.y,1.6)*(.35+.75*q)*(1.-k)*S(0.,.08,k+.02); }
  gl_FragColor=vec4(c*a,al*a);
}`;
const mkMat = () => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40,
  uniforms: { t: time, k: { value: 0 }, a: { value: 0 }, kd: { value: 0 }, sd: { value: 0 }, r0: { value: 0 }, sz: { value: 4 }, c1: { value: new T.Color() }, c2: { value: new T.Color() } } });
const setup = (o, kind, r, c1, c2) => { const u = o.material.uniforms; u.kd.value = KIND[kind]; u.k.value = 0; u.a.value = 1; u.sd.value = Math.random() * 40; u.r0.value = 0.1; u.sz.value = r; u.c1.value.set(c1); u.c2.value.set(c2 || c1); };

// plochy kopírující terén
const Q = 8, SIDE = Q + 1, LOW = 26, MAX = 56; let limit = MAX; export const setBudget = low => { limit = low ? LOW : MAX; };
const pool = Array.from({ length: MAX }, () => { const g = new T.PlaneGeometry(2, 2, Q, Q); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, mkMat()); m.visible = false; m.frustumCulled = false; m.renderOrder = 3; scene.add(m); return m; });
const lie = (m, x, z, r) => { const p = m.geometry.attributes.position; for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const X = x + (i / Q * 2 - 1) * r, Z = z + (j / Q * 2 - 1) * r; p.setXYZ(j * SIDE + i, X, Math.max(groundY(X, Z), WATER) + 0.14, Z); } p.needsUpdate = true; m.userData.x = x; m.userData.z = z; m.userData.r = r; };
// vrátí plochu, nebo null, když jsou všechny obsazené
export function decal(kind, x, z, r, c1, c2) { let m = null; for (let i = 0; i < limit; i++) if (!pool[i].visible) { m = pool[i]; break; } if (!m) return null; setup(m, kind, r, c1, c2); m.renderOrder = kind === 'scorch' ? 2 : 3; m.visible = true; lie(m, x, z, r); return m; }
export const moveDecal = (m, x, z) => { if (Math.hypot(m.userData.x - x, m.userData.z - z) > 0.12) lie(m, x, z, m.userData.r); };
export const freeDecal = m => { m.visible = false; };

// svislé paprsky
const cyl = new T.CylinderGeometry(1, 1, 1, 20, 1, true); cyl.translate(0, 0.5, 0);
const beams = Array.from({ length: 8 }, () => { const m = new T.Mesh(cyl, mkMat()); m.visible = false; m.renderOrder = 4; scene.add(m); return m; });
export function beamMesh(x, z, r, hgt, c1, c2) { const m = beams.find(b => !b.visible); if (!m) return null; setup(m, 'beam', r, c1, c2); m.visible = true; m.position.set(x, groundY(x, z), z); m.scale.set(r, hgt, r); return m; }

// ohon za střelou, materiál se sdílí podle barvy
const tailG = new T.PlaneGeometry(1, 1); tailG.rotateX(-Math.PI / 2); tailG.translate(-0.5, 0, 0); const tailM = new Map();
export function tail(len, w, c1, c2) { const key = c1 + c2; let mat = tailM.get(key); if (!mat) { mat = mkMat(); setup({ material: mat }, 'streak', 1, c1, c2); tailM.set(key, mat); } const m = new T.Mesh(tailG, mat); m.scale.set(len, 1, w); m.position.y = 1; m.renderOrder = 4; m.userData.keep = 1; return m; }
export function clearDecals() { for (const m of pool) m.visible = false; for (const m of beams) m.visible = false; }
