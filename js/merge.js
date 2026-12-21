// Fewer, bigger pieces: every separate piece costs the processor time in every frame.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {LITE, WEAK} from './lite.js';

const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'alphaMap', 'emissiveMap', 'aoMap'];
const own = m => Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
// one plain colour and nothing else: the colour can live in the geometry
const plain = m => m.isMeshStandardMaterial && !own(m) && !m.alphaTest && !m.vertexColors && !MAPS.some(k => m[k]) && !(m.emissive.r + m.emissive.g + m.emissive.b);
export const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
// a loose copy of the shape, moved to where it is used
export const baked = (geo, mat, keep) => {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.morphAttributes = {}; for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k); g.applyMatrix4(mat);
  if (mat.determinant() < 0) for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize, v = a.array; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < s; c++) { const p = (i + 1) * s + c, q = (i + 2) * s + c, t = v[p]; v[p] = v[q]; v[q] = t; } }
  return g;
};
// Everything one accessory is made of, in as few pieces as possible. `o` has no parent yet.
export const pack = o => {
  o.updateMatrixWorld(true); const out = new THREE.Group(), by = new Map(), rest = [];
  o.traverse(q => {
    if (!q.isMesh) return; const m = q.material; if (q.type !== 'Mesh' || Array.isArray(m) || own(m) || !q.visible || !q.geometry.attributes.normal) { rest.push(q); return; }
    const p = plain(m), soft = m.isMeshPhysicalMaterial && !LITE, k = (p ? [m.side, m.metalness > .5, soft, soft ? m.clearcoat : 0, LITE ? 0 : Math.round(m.roughness * 6), m.transparent, m.transparent ? m.opacity.toFixed(1) : 1, m.depthWrite].join() : m.uuid) + q.renderOrder + q.castShadow;
    if (!p && !q.geometry.attributes.uv) { rest.push(q); return; }
    if (!by.has(k)) by.set(k, {p, q, l: []}); by.get(k).l.push(q);
  });
  for (const {p, q, l} of by.values()) {
    let m = q.material; const geo = mergeGeometries(l.map(e => { const g = baked(e.geometry, e.matrixWorld, p ? ['position', 'normal'] : ['position', 'normal', 'uv']); return p ? paint(g, e.material.color) : g; }));
    if (p) { const av = k => l.reduce((a, e) => a + e.material[k], 0) / l.length, soft = m.isMeshPhysicalMaterial && !LITE; m = soft ? m.clone() : new THREE.MeshStandardMaterial({side: m.side}); Object.assign(m, {transparent: q.material.transparent, opacity: q.material.opacity, depthWrite: q.material.depthWrite}); m.color.set('#fff'); m.vertexColors = true; m.roughness = av('roughness'); m.metalness = av('metalness'); m.envMapIntensity = av('envMapIntensity'); }
    const e = new THREE.Mesh(geo, m); e.castShadow = q.castShadow; e.renderOrder = q.renderOrder; out.add(e);
  }
  for (const q of rest) { const m = q.matrixWorld.clone(); q.removeFromParent(); m.decompose(q.position, q.quaternion, q.scale); out.add(q); } return out;
};
// Flat pictures that share one print
export const planes = group => {
  const by = new Map(); for (const o of group.children) if (o.userData.flat) { const k = o.material.uuid + o.renderOrder; if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
  for (const l of by.values()) { if (l.length < 2) continue; l.forEach(o => { o.updateMatrix(); o.removeFromParent(); }); const m = new THREE.Mesh(mergeGeometries(l.map(o => baked(o.geometry, o.matrix, ['position', 'normal', 'uv']))), l[0].material); m.renderOrder = l[0].renderOrder; group.add(m); }
};
// On a phone or a modest graphics card all plain station colours share three materials: matt, metal and glowing.
export const mix = z => {
  if (!WEAK) return; for (const k of Object.keys(z.lists)) {
    const m = z.M[k]; if (/^mix/.test(k) || m.transparent || m.map) continue; const to = m.isMeshBasicMaterial ? 'mixG' : m.isMeshStandardMaterial && !(m.emissive.r + m.emissive.g + m.emissive.b) ? m.metalness > .5 ? 'mixS' : 'mixP' : null; if (!to) continue;
    (z.lists[to] ||= []).push(...z.lists[k].map(g => paint(g, m.color))); delete z.lists[k];
  }
};
