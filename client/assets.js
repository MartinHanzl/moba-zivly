// Načítání modelů a textur.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
const base = 'pack/'; let done = 0, total = 0, cb = () => {}; const tick = p => { total++; return p.finally(() => { done++; cb(done / total); }); };
export const onProgress = f => { cb = f; };
const TL = new T.TextureLoader(); export const tex = {}; export const env = {}; export const models = {}; export const A = {};
export const load = (n, srgb = 1, wrap = 1) => tick(TL.loadAsync(`${base}${n}.webp`).then(t => { if (srgb) t.colorSpace = T.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; tex[n] = t; return t; }));
const img = n => tick(TL.loadAsync(`${base}${n}.webp`).then(t => t.image));
async function layers() { // vrstvy země v jednom poli textur
  const N = 5, S = 1024, col = new Uint8Array(N * S * S * 4), nor = new Uint8Array(N * S * S * 4), c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true });
  const px = i => { x.drawImage(i, 0, 0, S, S); return x.getImageData(0, 0, S, S).data; };
  const all = await Promise.all([0, 1, 2, 3, 4].flatMap(i => ['c', 'n', 'h'].map(k => img(`g${i}_${k}`))));
  for (let i = 0; i < N; i++) { const a = px(all[i * 3]), o = i * S * S * 4; col.set(a, o); nor.set(px(all[i * 3 + 1]), o); const h = px(all[i * 3 + 2]); for (let k = 0; k < S * S * 4; k += 4) { col[o + k + 3] = h[k]; nor[o + k + 3] = h[k + 1]; } }
  const mk = (d, s) => { const t = new T.DataArrayTexture(d, S, S, N); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (s) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; }; A.gCol = mk(col, 1); A.gNor = mk(nor, 0);
}
async function envMeshes() {
  const [j, b] = await Promise.all([tick(fetch(`${base}env.json`).then(r => r.json())), tick(fetch(`${base}env.bin`).then(r => r.arrayBuffer()))]);
  for (const [n, m] of Object.entries(j)) env[n] = { size: m.size, prims: m.prims.map(p => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(b, p.P[0], p.P[1]), 3)); const q = new T.InterleavedBuffer(new Int8Array(b, p.N[0], p.N[1]), 4); g.setAttribute('normal', new T.InterleavedBufferAttribute(q, 3, 0, true)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(b, p.U[0], p.U[1]), 2)); g.setIndex(new T.BufferAttribute(new Uint32Array(b, p.I[0], p.I[1]), 1)); return { mat: p.mat, geo: g }; }) };
}
const GL = new GLTFLoader(); export const glb = n => tick(GL.loadAsync(`${base}${n}.glb`).then(g => { models[n] = g; return g; }));
export async function loadAll(list = []) {
  await Promise.all([layers(), envMeshes(), ...['fir_twig', 'pine_twig', 'fern', 'grass', 'moss', 'cover', 'leaf'].map(n => load(n, 1, 0)), ...['fir_bark', 'pine_bark', 'leaf_bark', 'rock1', 'rock2', 'roots1', 'roots2', 'deadwood', 'stump'].flatMap(n => [load(n), load(n + '_n', 0)]), load('rock', 0), tick(new HDRLoader().loadAsync(`${base}sky.hdr`).then(t => { t.mapping = T.EquirectangularReflectionMapping; A.sky = t; })), ...list.map(n => glb(n))]);
}
