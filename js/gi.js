// Baked light. The station was ray traced once (tools/bake.html); every hall
// keeps a small 3D grid that says how much light arrives there and from where.
import * as THREE from 'three';
import {SEG, segAt} from './path.js';
import {WEAK} from './lite.js';

export const PERIOD = 18;                        // length of one carriage plus its gangway
// hall: [segment, x0, x1, y0, y1, forward0, forward1, cell, mean light]
export const DEF = {
  entry: ['entry', -9, 9, 0, 6.5, -7.5, 13.5, .5, 3.4],
  esc1: ['esc1', -2.12, 2.12, -10, 3.4, -1, 21.4, .36, 2.9],
  land1: ['land1', -2.12, 3.6, 0, 3.15, 0, 10.15, .3, 2.9],
  hall: ['hall', -2.6, 2.6, 0, 3, 0, 15, .3, 3],
  conc: ['conc', -6.24, 6.24, 0, 3, 0, 12, .35, 3],
  blue: ['blue', -8.25, 8.25, -1.25, 9.1, -23.3, 59.6, .55, 2.7],
  stair: ['stair', -2.2, 2.2, -5, 1.2, -1, 12.2, .3, 2.6],
  land2: ['land2', -2.12, 3.6, 0, 2.95, 0, 9.6, .3, 2.7],
  pass: ['pass', -2.6, 2.6, 0, 2.95, 0, 7, .3, 2.8],
  orange: ['orange', -8.1, 8.1, -1.25, 3.1, 0, 42.9, .4, 2.8],
  car: [null, -1.29, 1.29, .02, 2.31, 0, PERIOD, .2, 3.1]
};
export const VOL = {};
for (const id in DEF) {
  const [seg, x0, x1, y0, y1, f0, f1, c, mean] = DEF[id], g = seg ? SEG[seg] : {p: [0, 0, 0], h: 0}, C = Math.round(Math.cos(g.h)), S = Math.round(Math.sin(g.h));
  const w = (x, f) => [g.p[0] + S * f + C * x, g.p[2] - C * f + S * x], a = w(x0, f0), b = w(x1, f1);
  const min = [Math.min(a[0], b[0]), g.p[1] + y0, Math.min(a[1], b[1])], max = [Math.max(a[0], b[0]), g.p[1] + y1, Math.max(a[1], b[1])], n = min.map((m, i) => Math.max(2, Math.round((max[i] - m) / c)));
  VOL[id] = {id, min, max, n, cell: c, mean, wrap: id === 'car', list: [], k: {value: 1}, A: {value: null}, B: {value: null}, N: {value: new THREE.Vector3(...n)}, M: {value: new THREE.Matrix4()}, env: null, bmin: {value: new THREE.Vector3(...min)}, bmax: {value: new THREE.Vector3(...max)}, bpos: {value: new THREE.Vector3()}, box: {value: 0}};
  VOL[id].M.value.makeScale(1 / (max[0] - min[0]), 1 / (max[1] - min[1]), 1 / (max[2] - min[2])).multiply(new THREE.Matrix4().makeTranslation(-min[0], -min[1], -min[2]));
}
export const OFF = {value: new THREE.Vector3()};  // the whole station slides back while the train runs
export const REFL = {map: {value: null}, mat: {value: new THREE.Matrix4()}, y: {value: -999}, k: {value: 0}};
const macro = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 8 + Math.random() * 42, v = Math.random() < .5 ? 0 : 255; for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { if (x + dx + r < 0 || x + dx - r > 256 || y + dy + r < 0 || y + dy - r > 256) continue; const l = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); l.addColorStop(0, `rgba(${v},${v},${v},.11)`); l.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = l; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return {value: t}; })();

const HEAD = `
uniform highp sampler3D gA; uniform highp sampler3D gB; uniform mat4 gM; uniform vec3 gN, gO, gBmin, gBmax, gBpos; uniform float gK, gCell, gBox; uniform mat3 gR; uniform sampler2D gMac;
#ifdef FLOOR
uniform sampler2D gRef; uniform mat4 gRefM; uniform float gRefY, gRefK;
#endif
varying vec3 vGp;
vec3 giE(vec3 p, vec3 n) {
  vec3 q = (gM * vec4(p + n * gCell * .55, 1.)).xyz, h = .5 / gN;
  q.xy = clamp(q.xy, h.xy, 1. - h.xy);
  #ifndef WRAP
  q.z = clamp(q.z, h.z, 1. - h.z);
  #endif
  vec3 a = texture(gA, q).rgb, d = (texture(gB, q).xyz - .5) * 3.; return a * a * gK * max(.06, 1. + dot(d, gR * n));
}`;
const BOXP = `
vec3 giBox(vec3 r, vec3 p) { if (gBox < .5) return r; vec3 a = (gBmax - p) / r, b = (gBmin - p) / r, m = max(a, b); float t = max(0., min(min(m.x, m.y), m.z)); return p + r * t - gBpos; }
`;
// Station surfaces. `vol` is the hall whose grid they read; `floor` adds the wet-look mirror.
export const lit = (m, vol, floor = false, own) => {
  const V = own || VOL[vol], wrap = V.wrap; m.userData.vol = vol; V.list.push(m); if (V.env) m.envMap = V.env;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, {gA: V.A, gB: V.B, gM: V.M, gN: V.N, gK: V.k, gCell: {value: V.cell}, gO: wrap ? {value: new THREE.Vector3()} : OFF, gBmin: V.bmin, gBmax: V.bmax, gBpos: V.bpos, gBox: V.box, gR: V.R || {value: new THREE.Matrix3()}, gMac: macro, gRef: REFL.map, gRefM: REFL.mat, gRefY: REFL.y, gRefK: REFL.k});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
      w = instanceMatrix * w;
      #endif
      vGp = (modelMatrix * w).xyz; }`);
    let f = s.fragmentShader; const D = (wrap ? '#define WRAP\n' : '') + (floor ? '#define FLOOR\n' : '');
    f = f.replace('#include <common>', '#include <common>\n' + D + HEAD).replace('#include <envmap_physical_pars_fragment>', BOXP + THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix ); reflectVec = giBox(reflectVec, vGp - gO);'));
    // slow, uneven wear so that big tiled areas never look stamped
    if (!wrap && (floor || !WEAK)) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { vec3 q = vGp - gO, an = abs(cross(dFdx(vGp), dFdy(vGp))); vec2 uv = an.y > max(an.x, an.z) ? q.xz : an.x > an.z ? q.zy : q.xy; float w = texture2D(gMac, uv * .115).r + texture2D(gMac, uv * .037 + .3).r - 1.; diffuseColor.rgb *= 1. + w * ${floor ? '.34' : '.2'}; roughnessFactor = clamp(roughnessFactor * (1. - w * ${floor ? '1.1' : '.5'}), .04, 1.); }`);
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { vec3 wn = inverseTransformDirection(normal, viewMatrix), gi = giE(vGp - gO, wn); irradiance = gi; iblIrradiance = vec3(0.);
        float lum = dot(gi, vec3(.3, .59, .11)) / ${V.mean.toFixed(2)}; radiance *= clamp(.25 + .75 * lum, .12, 1.5); }`);
    if (floor) f = f.replace('#include <lights_fragment_end>', `
      if (gRefK > .01 && abs(vGp.y - gRefY) < .06) { vec4 rp = gRefM * vec4(vGp, 1.); vec2 ruv = rp.xy / rp.w + normal.xz * .0 + (inverseTransformDirection(normal, viewMatrix).xz) * .05; float lod = clamp(material.roughness * 7.5, 0., 5.); vec3 rc = textureLod(gRef, ruv, lod).rgb; vec2 e = smoothstep(vec2(0.), vec2(.04), ruv) * smoothstep(vec2(0.), vec2(.04), 1. - ruv); radiance = mix(radiance, rc * 1.15, gRefK * e.x * e.y); }
      #include <lights_fragment_end>`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'gi' + (wrap ? 'w' : '') + (floor ? 'f' : ''); return m;
};

// People: one light value per person, looked up where they stand.
export const human = (m, u) => {
  u = m.userData.gi = u || {pE: {value: new THREE.Vector3(2.6, 2.5, 2.4)}, pD: {value: new THREE.Vector3(0, .5, 0)}};
  const skin = /head|body/.test(m.name) ? 1 : 0;
  const prev = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') && !m.userData.human ? m.onBeforeCompile : null; m.userData.human = 1;
  m.onBeforeCompile = s => {
    prev?.(s); Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 pE, pD;').replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { vec3 wn = inverseTransformDirection(normal, viewMatrix); float a = dot(pD, wn); vec3 gi = pE * max(.1, 1. + a);
        // light bleeds a little through skin and cloth at the edge of the shade
        ${skin ? 'gi *= mix(vec3(1.), vec3(1.1, .985, .95), smoothstep(.45, -.35, a));' : ''}
        float lum = dot(pE, vec3(.3, .59, .11)) / 2.8, up = .55 + .45 * smoothstep(-.7, .5, wn.y), rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
        irradiance = gi * (1. + rim * .35); iblIrradiance = vec3(0.); radiance *= clamp(lum, .15, 1.4) * up; }`);
  };
  m.customProgramCacheKey = () => 'human' + skin + (prev ? 'fur' : ''); return m;
};
const t3 = (d, n, wrap) => { const t = new THREE.Data3DTexture(d, ...n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.wrapR = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
export const setVolume = (id, k, a, b) => { const v = VOL[id]; v.k.value = k; v.a = a; v.b = b; v.A.value = t3(a, v.n, v.wrap); v.B.value = t3(b, v.n, v.wrap); };
export const blank = () => { for (const id in VOL) { const v = VOL[id]; if (!v.a) { const c = v.n[0] * v.n[1] * v.n[2]; setVolume(id, v.mean, new Uint8Array(c * 4).fill(255), new Uint8Array(c * 4).fill(128)); } } };
export const loadLight = async () => {
  try { const j = await (await fetch('assets/light.json')).json(); for (const id in j) { const v = VOL[id], u = Uint8Array.from(atob(j[id].d), c => c.charCodeAt(0)), c = v.n[0] * v.n[1] * v.n[2], a = new Uint8Array(c * 4).fill(255), b = new Uint8Array(c * 4).fill(255); if (u.length !== c * 6) continue; for (let i = 0; i < c; i++) for (let q = 0; q < 3; q++) { a[i * 4 + q] = u[i + c * q]; b[i * 4 + q] = u[i + c * (q + 3)]; } setVolume(id, j[id].k, a, b); } } catch (e) { console.warn('light', e); }
  blank();
};
// trilinear lookup on the CPU: E (rgb) and direction, at world point p
const T = new THREE.Vector3();
export const sample = (id, p, E, D, M) => {
  const v = VOL[id], n = v.n; T.copy(p); if (M) T.applyMatrix4(M); else T.sub(OFF.value); const f = [0, 0, 0], i0 = [0, 0, 0];
  for (let k = 0; k < 3; k++) { let q = (T.getComponent(k) - v.min[k]) / (v.max[k] - v.min[k]); if (v.wrap && k === 2) q -= Math.floor(q); q = Math.max(0, Math.min(n[k] - 1.001, q * n[k] - .5)); i0[k] = q | 0; f[k] = q - i0[k]; }
  let r = 0, g = 0, b = 0, x = 0, y = 0, z = 0; for (let c = 0; c < 8; c++) { const w = (c & 1 ? f[0] : 1 - f[0]) * (c & 2 ? f[1] : 1 - f[1]) * (c & 4 ? f[2] : 1 - f[2]), i = 4 * (i0[0] + (c & 1) + n[0] * (i0[1] + (c >> 1 & 1) + n[1] * (i0[2] + (c >> 2)))); r += w * v.a[i]; g += w * v.a[i + 1]; b += w * v.a[i + 2]; x += w * v.b[i]; y += w * v.b[i + 1]; z += w * v.b[i + 2]; }
  E.set(r * r, g * g, b * b).multiplyScalar(v.k.value / 65025); D.set(x / 255 - .5, y / 255 - .5, z / 255 - .5).multiplyScalar(3);
};
export const volAt = s => { const g = segAt(s), id = g.id; return id === 'turn1' ? 'land1' : id === 'turn2' ? 'land2' : id === 'esc2' || id === 'conc' && s > g.s0 + 12 ? 'blue' : id; };
const SP = new THREE.Vector3();
export const shine = (L, s, pos, car) => { SP.copy(pos); SP.y += 1.15; if (car) { sample('car', SP, L.pE.value, L.pD.value, car.inv); L.pD.value.applyMatrix3(car.Rt); } else sample(volAt(s), SP, L.pE.value, L.pD.value); };