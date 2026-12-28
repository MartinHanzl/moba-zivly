// Všechny postavy a stavby se skládají z jednoduchých tvarů přímo v kódu.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const mat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
export const glow = new T.MeshBasicMaterial({ vertexColors: true });
const G = {
  box: (x, y, z) => new T.BoxGeometry(x, y, z), cone: (r, h, n = 7) => new T.ConeGeometry(r, h, n), cyl: (a, b, h, n = 8) => new T.CylinderGeometry(a, b, h, n),
  sph: (r, d = 1) => new T.IcosahedronGeometry(r, d), oct: r => new T.OctahedronGeometry(r), tor: (r, t, a = 6.2832) => new T.TorusGeometry(r, t, 5, 16, a), dod: r => new T.DodecahedronGeometry(r), skirt: (a, b, h, n = 9) => new T.CylinderGeometry(a, b, h, n, 1, true),
};
const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3();
// [tvar, barva, [x,y,z], [rx,ry,rz], měřítko]
export function build(list, material = mat) {
  const out = list.map(([g, c, p = [0, 0, 0], r = [0, 0, 0], s = 1]) => {
    let o = g.index ? g.toNonIndexed() : g.clone(); o.deleteAttribute('uv'); o.deleteAttribute('uv1');
    o.applyMatrix4(m4.compose(v.set(...p), q.setFromEuler(e.set(...r)), Array.isArray(s) ? sc.set(...s) : sc.set(s, s, s)));
    const n = o.attributes.position.count, a = new Float32Array(n * 3), col = new T.Color(c); for (let i = 0; i < n; i++) col.toArray(a, i * 3); o.setAttribute('color', new T.BufferAttribute(a, 3)); return o;
  });
  const m = new T.Mesh(mergeGeometries(out), material); m.castShadow = material !== glow; return m;
}
