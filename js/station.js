// Zhongxiao Xinsheng station, modelled from photographs. Unofficial, for a class project.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {SEG, GATES, LANES, DOORS, BLUE_DOORS, HOLE} from './path.js';
import {lit, OFF, VOL} from './gi.js';
import {buildTrain, buildTunnel} from './train.js';
import {LITE, WEAK} from './lite.js';
import {mix, planes} from './merge.js';

const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif', PI = Math.PI;
const R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
export const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
export const tex = (w, h, f, mx, my = mx, srgb = true) => { const t = new THREE.CanvasTexture(canvas(w, h, f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (mx) t.repeat.set(1 / mx, 1 / my); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = WEAK ? 2 : 8; return t; };
const noise = (g, w, h, n, cols, a = 1, r = 1.6) => { g.globalAlpha = a; for (let i = 0; i < n; i++) { g.fillStyle = pick(cols); g.fillRect(R(0, w), R(0, h), R(.6, r), R(.6, r)); } g.globalAlpha = 1; };
export const text = (g, s, x, y, px, col, al = 'left', wt = 700) => { g.font = `${wt} ${px}px ${FONT}`; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };

// ---- materials -------------------------------------------------------------
const tiles = (n, base, grout, pattern, speck, rough) => {
  const S = 1024, q = S / n, cells = Array.from({length: n * n}, (_, i) => [pattern?.(i % n, i / n | 0) || base, R(-.05, .05)]);
  const draw = kind => (g, w, h) => {
    g.fillStyle = kind ? '#fff' : grout; g.fillRect(0, 0, w, h);
    cells.forEach(([c, v], i) => {
      const x = i % n * q, y = (i / n | 0) * q;
      if (kind) { const k = 255 * Math.min(1, Math.max(0, rough + v * 1.4)); g.fillStyle = `rgb(0,${k},0)`; g.fillRect(x, y, q, q); g.strokeStyle = 'rgb(0,235,0)'; g.lineWidth = 4; g.strokeRect(x, y, q, q); return; }
      g.fillStyle = c; g.fillRect(x + 1.5, y + 1.5, q - 3, q - 3); g.fillStyle = v > 0 ? `rgba(255,255,255,${v * 1.4})` : `rgba(30,20,10,${-v * 1.6})`; g.fillRect(x + 1.5, y + 1.5, q - 3, q - 3);
    });
    if (!kind) { noise(g, w, h, 16000, speck, .28, 2.4); for (let i = 0; i < 26; i++) { g.save(); g.globalAlpha = R(.02, .06); g.filter = 'blur(9px)'; g.fillStyle = '#3a2f25'; g.beginPath(); g.ellipse(R(0, w), R(0, h), R(20, 90), R(8, 40), R(0, 3), 0, 7); g.fill(); g.restore(); } } else noise(g, w, h, 3000, ['rgb(0,120,0)', 'rgb(0,190,0)'], .25, 3);
  };
  return [draw(0), draw(1)];
};
const tilt = n => tex(1024, 1024, (g, w, h) => { const q = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = i * q, y = j * q; g.fillStyle = `rgb(${128 + R(-3.4, 3.4)},${128 + R(-3.4, 3.4)},255)`; g.fillRect(x, y, q, q); for (const [a, b, c, d, r, s] of [[0, 0, 3, q, 78, 128], [q - 3, 0, 3, q, 178, 128], [0, 0, q, 3, 128, 178], [0, q - 3, q, 3, 128, 78]]) { g.fillStyle = `rgb(${r},${s},225)`; g.fillRect(x + a, y + b, c, d); } } }, 1, 1, false);
const tileMat = (n, size, base, grout, pattern, speck, rough, x = {}) => { const [a, b] = tiles(n, base, grout, pattern, speck, rough), m = n * size; return new THREE.MeshStandardMaterial({map: tex(1024, 1024, a, m), roughnessMap: tex(1024, 1024, b, m, m, false), normalMap: (t => { t.repeat.set(1 / m, 1 / m); return t; })(tilt(n)), roughness: 1, ...x}); };
const panel = (w, h, col, seam, x = {}) => new THREE.MeshStandardMaterial({map: tex(512, 512, (g, W, H) => { g.fillStyle = col; g.fillRect(0, 0, W, H); const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, 'rgba(255,255,255,.05)'); l.addColorStop(1, 'rgba(0,0,0,.05)'); g.fillStyle = l; g.fillRect(0, 0, W, H); noise(g, W, H, 900, ['#fff', '#8a8578'], .08, 3); g.strokeStyle = seam; g.lineWidth = 4; g.strokeRect(0, 0, W, H); }, w, h), roughness: .3, ...x});
const brushed = (col, r = .32) => new THREE.MeshStandardMaterial({color: col, metalness: .92, roughness: r, roughnessMap: tex(256, 256, (g, w, h) => { g.fillStyle = '#0c0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(0,${R(120, 255) | 0},0,.35)`; g.fillRect(0, R(0, h), w, R(.5, 1.6)); } }, 1, 1, false)});
const flat = (color, roughness = .7, metalness = 0, x = {}) => new THREE.MeshStandardMaterial({color, roughness, metalness, ...x});
const glow = (c, k) => new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(k)});

export const makeMats = () => ({
  floor1: tileMat(8, .3, '#c9c4ba', '#8d877d', (x, y) => (x + y * 3) % 23 == 0 ? '#b9b3a8' : null, ['#fff', '#8c8478', '#a59c8f'], .31),
  floor2: tileMat(12, .3, '#d6cbbd', '#9a8d80', (x, y) => ((x % 6 > 3 && y % 6 > 3) ? '#9a7565' : (x % 6 > 3 || y % 6 > 3) ? '#cdb9a9' : null), ['#fff', '#8c7a6c', '#b19f90'], .29),
  floor3: tileMat(6, .4, '#cfd0cc', '#96979a', (x, y) => (x * 2 + y) % 11 == 0 ? '#bfc2c0' : null, ['#fff', '#8f9294', '#b0b2b0'], .26),
  walk: tileMat(8, .25, '#a8a49c', '#79756d', (x, y) => (x + y) % 5 == 0 ? '#9a8d80' : null, ['#d0ccc4', '#6f6a62'], .85),
  dark: tileMat(4, .4, '#4b4d50', '#34363a', null, ['#6d7075', '#2c2e32'], .4),
  white: panel(1.2, .9, '#eeece6', '#b3b0a8'), cream: panel(1.5, 1.2, '#ece2c8', '#b5a988', {roughness: .34}), blueW: panel(1.2, .9, '#2f6fae', '#1d4a78', {roughness: .28}),
  ceil: new THREE.MeshStandardMaterial({map: tex(256, 256, (g, w, h) => { g.fillStyle = '#dfe0dc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9fa19e'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); for (let i = 0; i < 22; i++) for (let j = 0; j < 22; j++) { g.fillStyle = 'rgba(90,95,95,.35)'; g.fillRect(8 + i * 11, 8 + j * 11, 2, 2); } }, 1.2), roughness: .8, emissive: '#fff', emissiveIntensity: .05}),
  slat: new THREE.MeshStandardMaterial({map: tex(256, 256, (g, w, h) => { g.fillStyle = '#17191b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const l = g.createLinearGradient(0, i * 32, 0, i * 32 + 20); l.addColorStop(0, '#565a5c'); l.addColorStop(1, '#2c2f31'); g.fillStyle = l; g.fillRect(0, i * 32, w, 18); } }, 1.2), roughness: .7}),
  mixP: new THREE.MeshStandardMaterial({vertexColors: true, roughness: .42}), mixS: new THREE.MeshStandardMaterial({vertexColors: true, roughness: .36, metalness: .9}), mixG: new THREE.MeshBasicMaterial({vertexColors: true}),
  steel: brushed('#c9ccce'), steelD: brushed('#8d9194', .4), rail: brushed('#e2e4e5', .2), black: flat('#141517', .45), rubber: flat('#0e0f10', .62), concrete: flat('#6d6b67', .95), tunnel: flat('#1a1b1c', 1),
  yellow: flat('#f2b90f', .55), blue: flat('#0c66b3', .35), orange: flat('#f59a1b', .4), creamP: flat('#efe6cf', .35), whiteP: flat('#f1f2f0', .3), red: flat('#c22026', .4), lime: flat('#b9c7a2', .6),
  tactile: new THREE.MeshStandardMaterial({map: tex(256, 256, (g, w, h) => { g.fillStyle = '#c9a53a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const x = 21 + i * 42.6, y = 21 + j * 42.6, l = g.createRadialGradient(x - 4, y - 4, 1, x, y, 13); l.addColorStop(0, '#f1d680'); l.addColorStop(.8, '#b8932a'); l.addColorStop(1, 'rgba(90,70,10,.2)'); g.fillStyle = l; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); } }, .4), roughness: .7}),
  tread: new THREE.MeshStandardMaterial({map: tex(128, 128, (g, w, h) => { g.fillStyle = '#3c3e40'; g.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#5b5e60' : '#232527'; g.fillRect(i * 8, 0, 5, h); } }, .16, .16), roughness: .5, metalness: .7}),
  glass: new THREE[LITE ? 'MeshStandardMaterial' : 'MeshPhysicalMaterial']({color: '#cfe0e2', roughness: .04, metalness: 0, transparent: true, opacity: .2, envMapIntensity: 1.5, depthWrite: false}), glassD: new THREE.MeshStandardMaterial({color: '#10161a', roughness: .06, metalness: .3, transparent: true, opacity: .55, depthWrite: false}),
  tube: glow('#fff8ec', 2.6), warm: glow('#fff0d0', 2.1), dl: glow('#ffffff', 3), lampY: glow('#ffc94a', 1.7), lampR: glow('#ff4a36', 1.8), lampG: glow('#4dff8a', 1.7), inside: new THREE.MeshStandardMaterial({color: '#e8e6dc', roughness: .5, emissive: '#fff4dc', emissiveIntensity: .42}), seat: flat('#2456a4', .5),
  vinyl: new THREE.MeshStandardMaterial({map: tex(512, 512, (g, w, h) => { g.fillStyle = '#8b9094'; g.fillRect(0, 0, w, h); noise(g, w, h, 9000, ['#c9ced1', '#5c6266', '#a9b4bd', '#6f7b86'], .55, 3.2); }, .8), roughness: .42}),
  cabin: flat('#e9e8e2', .34), cabinG: flat('#d3d5d3', .4), grille: new THREE.MeshStandardMaterial({map: tex(64, 64, (g, w, h) => { g.fillStyle = '#c9cccb'; g.fillRect(0, 0, w, h); g.fillStyle = '#2e3133'; for (let i = 0; i < 4; i++) g.fillRect(0, i * 16 + 3, w, 8); }, .1), roughness: .5}), diff: glow('#fffaf0', 2.3), gasket: flat('#1a1b1d', .75), bellows: flat('#3a3c3f', .9),
  steelR: (m => { m.color.set('#c3c7ca'); m.roughness = .42; return m; })(brushed('#c3c7ca')), seatB: flat('#2a64b4', .36), seatP: flat('#13356f', .36), ring: flat('#f4f4f0', .3), ringO: flat('#f59a1b', .4), strap: flat('#d8d9d6', .7),
  pane: new THREE.MeshStandardMaterial({color: '#0b1013', roughness: .03, metalness: .2, transparent: true, opacity: .3, envMapIntensity: 2.4, depthWrite: false}), glassK: flat('#07090b', .06, .4),
  leaf: flat('#3f6b2c', .95), leaf2: flat('#5a8a38', .95), bark: flat('#5a4636', 1), asphalt: flat('#4a4b4d', .95), canopy: flat('#eceeef', .45), stone: flat('#b7b0a6', .75),
  ao: new THREE.MeshBasicMaterial({map: tex(8, 128, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(.55, 'rgba(0,0,0,.14)'); l.addColorStop(1, 'rgba(0,0,0,.52)'); g.fillStyle = l; g.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2})
});

// ---- geometry collector ----------------------------------------------------
export const boxG = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, dim = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < 24; i++) { const [a, b] = dim[i / 4 | 0]; u.setXY(i, u.getX(i) * a, u.getY(i) * b); } return g; };
const LIT = {}, litM = (M, vol) => LIT[vol] ||= new Proxy({}, {get: (c, k) => c[k] ||= M[k].isMeshStandardMaterial && !M[k].transparent ? lit(M[k].clone(), vol, /^(floor|tactile)/.test(k)) : M[k]});
export const LAMPS = [], LAMP = /^(tube|warm|dl|diff)$/;
export class Zone {
  constructor(seg, mats, parent, vol) { this.g = seg; this.oz = 0; this.M = vol ? litM(mats, vol) : mats; this.lists = {}; this.group = new THREE.Group(); this.group.position.set(...seg.p); this.group.rotation.y = -seg.h; parent.add(this.group); }
  add(m, geo) { if (geo.index) geo = geo.toNonIndexed(); if (this.oz) geo.translate(0, 0, this.oz); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k); (this.lists[m] ||= []).push(geo); return this; }
  box(m, w, h, d, x, y, z, ry = 0, rx = 0) { const g = boxG(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); if (LAMP.test(m)) LAMPS.push({g: this.group, p: [x, y - h / 2, z + this.oz], w, d, rx, m}); return this.add(m, g); }
  cyl(m, r, h, x, y, z, n = 28, r2 = r) { const g = new THREE.CylinderGeometry(r2, r, h, n), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * r * 6.28, u.getY(i) * h); g.translate(x, y, z); if (LAMP.test(m)) LAMPS.push({g: this.group, p: [x, y - h / 2, z + this.oz], w: r * 1.8, d: r * 1.8, rx: 0, m}); return this.add(m, g); }
  // shape points [forward, up], extruded from x0 to x1
  prism(m, pts, x0, x1) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(s, {depth: x1 - x0, bevelEnabled: false}); g.rotateY(PI / 2); g.translate(x0, 0, 0); return this.add(m, g); }
  tube(m, pts, r, n = 40) { return this.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', .05), n, r, 10)); }
  // soft contact shadow on the floor along a wall. dir: +1 wall is on +x side
  ao(x, z0, z1, dir, w = .7, y = .004) { const L = Math.abs(z1 - z0), g = new THREE.PlaneGeometry(L, w); g.rotateX(-PI / 2); g.rotateY(dir > 0 ? PI / 2 : -PI / 2); g.translate(x - dir * w / 2, y, (z0 + z1) / 2); return this.add('ao', g); }
  aoW(x, y, z0, z1, dir, h = .6, flip = false) { const L = Math.abs(z1 - z0), g = new THREE.PlaneGeometry(L, h); if (flip) g.rotateZ(PI); g.rotateY(-dir * PI / 2); g.translate(x - dir * .012, y + (flip ? -h / 2 : h / 2), (z0 + z1) / 2); return this.add('ao', g); }
  plane(mat, w, h, x, y, z, ry = 0, rx = 0) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); o.position.set(x, y, z + this.oz); o.rotation.set(rx, ry, 0, 'YXZ'); o.userData.flat = true; this.group.add(o); return o; }
  bake() { mix(this); planes(this.group); for (const k in this.lists) { const o = new THREE.Mesh(mergeGeometries(this.lists[k]), this.M[k]); o.receiveShadow = !['glass', 'glassD', 'pane', 'ao', 'tube', 'warm', 'dl', 'diff'].includes(k); o.renderOrder = k == 'ao' ? 1 : /^(glass|pane)/.test(k) && k !== 'glassK' ? 3 : 0; if (/steel|creamP|whiteP|black/.test(k)) o.castShadow = false; this.group.add(o); } this.lists = {}; this.group.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; }); return this; }
}

// ---- signs and posters -----------------------------------------------------
export const signMat = (w, h, f, k = 1) => new THREE.MeshBasicMaterial({map: tex(w, h, f), color: new THREE.Color(k, k, k)});
const arrow = (g, x, y, s, a, col = '#fff') => { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = col; g.lineWidth = s * .17; g.lineCap = 'butt'; g.beginPath(); g.moveTo(0, s * .5); g.lineTo(0, -s * .42); g.moveTo(-s * .36, -s * .08); g.lineTo(0, -s * .46); g.lineTo(s * .36, -s * .08); g.stroke(); g.restore(); };
const hang = (zh, en, dir, chip, chipCol) => signMat(1024, 224, (g, w, h) => { g.fillStyle = '#15191d'; g.fillRect(0, 0, w, h); arrow(g, 96, 112, 120, dir); g.fillStyle = chipCol; g.beginPath(); g.roundRect(190, 42, 142, 140, 18); g.fill(); text(g, chip, 261, 114, 74, '#fff', 'center', 900); text(g, zh, 366, 84, zh.length > 7 ? 70 : 84, '#fff', 'left', 700); text(g, en, 368, 164, 44, '#d5dade', 'left', 500); }, 1.15);
const ADS = [
  g => { const l = g.createLinearGradient(0, 0, 900, 600); l.addColorStop(0, '#ffd3e6'); l.addColorStop(1, '#9fd6ff'); g.fillStyle = l; g.fillRect(0, 0, 900, 600); for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(255,255,255,${.15 + i * .03})`; g.beginPath(); g.arc(660 + Math.cos(i) * 130, 300 + Math.sin(i * 1.4) * 150, 130 - i * 11, 0, 7); g.fill(); } text(g, '拍貼回來了', 56, 190, 104, '#d32f79', 'left', 900); text(g, '一張四格，只要一百', 60, 300, 48, '#444', 'left', 500); text(g, '出口 3　光華商場旁', 60, 530, 36, '#444', 'left', 500); },
  g => { g.fillStyle = '#f4efe5'; g.fillRect(0, 0, 900, 600); for (const [x, c] of[[610, '#8a4a28'], [735, '#d9a05b']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - 58, 170); g.lineTo(x + 58, 170); g.lineTo(x + 42, 480); g.lineTo(x - 42, 480); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - 64, 152, 128, 24); g.fillStyle = '#2b1a12'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(x - 30 + i % 5 * 15, 462 - (i / 5 | 0) * 16, 8, 0, 7); g.fill(); } g.fillStyle = '#c4303f'; g.fillRect(x + 6, 70, 12, 90); } text(g, '出站再喝', 60, 200, 112, '#5a2c17', 'left', 900); text(g, '黑糖珍珠鮮奶', 64, 305, 52, '#5a2c17', 'left', 500); },
  g => { g.fillStyle = '#0f2c4d'; g.fillRect(0, 0, 900, 600); g.fillStyle = '#17406d'; g.beginPath(); g.moveTo(420, 600); g.lineTo(900, 60); g.lineTo(900, 600); g.fill(); text(g, '夏夜音樂祭', 60, 170, 100, '#ffe27a', 'left', 900); text(g, '大安森林公園', 64, 270, 50, '#fff', 'left', 500); g.fillStyle = '#ffe27a'; for (let i = 0; i < 18; i++) { const q = R(70, 300); g.fillRect(500 + i * 21, 520 - q, 12, q); } },
  g => { g.fillStyle = '#e9402d'; g.fillRect(0, 0, 900, 600); g.fillStyle = '#fff'; g.beginPath(); g.arc(680, 310, 190, 0, 7); g.fill(); g.fillStyle = '#e9402d'; g.beginPath(); g.arc(680, 310, 120, 0, 7); g.fill(); text(g, '牛仔褲節', 56, 190, 120, '#fff', 'left', 900); text(g, '低腰的都回來了', 60, 305, 52, '#fff', 'left', 500); },
  g => { const l = g.createLinearGradient(0, 0, 0, 600); l.addColorStop(0, '#d9efe6'); l.addColorStop(1, '#8cc7b0'); g.fillStyle = l; g.fillRect(0, 0, 900, 600); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(600, 130, 130, 340, 26); g.fill(); g.fillStyle = '#1f7a5c'; g.fillRect(632, 80, 66, 56); text(g, '定妝', 665, 300, 44, '#1f7a5c', 'center', 900); text(g, '流汗也不花', 56, 200, 100, '#125240', 'left', 900); text(g, '十二小時定妝噴霧', 60, 305, 50, '#125240', 'left', 500); }
];

export function buildStation(scene) {
  const M = makeMats(), root = new THREE.Group(); scene.add(root);
  const Zs = [], anim = [], Z = (id, vol = id) => { const z = new Zone(SEG[id], M, root, vol); Zs.push(z); return z; };
  // the way back: exit signs on the reverse of every hanging sign
  const exitM = signMat(1024, 224, (g, w, h) => { g.fillStyle = '#f7c21a'; g.fillRect(0, 0, w, h); arrow(g, 110, 112, 130, 0, '#15191d'); text(g, '出口', 220, 106, 130, '#15191d', 'left', 900); text(g, 'Exit', 510, 118, 84, '#15191d', 'left', 700); text(g, '1－7', 960, 112, 92, '#15191d', 'right', 900); }, 1.05);
  const adM = ADS.map(f => signMat(900, 600, f, 1.05));
  let adN = 0; const ad = (z, w, h, x, y, zz, ry, frame = true) => { if (frame) z.box('steelD', Math.abs(Math.sin(ry)) > .5 ? .05 : w + .12, h + .12, Math.abs(Math.sin(ry)) > .5 ? w + .12 : .05, x, y, zz); const e = .032; z.plane(adM[adN++ % ADS.length], w, h, x + Math.sin(ry) * e, y, zz + Math.cos(ry) * e, ry); };
  const lights = (z, x, y, z0, z1, step = 2.4, w = .16, len = 1.5, m = 'tube') => { for (let q = z0; q > z1; q -= step) { z.box('steelD', w + .08, .03, len + .06, x, y - .005, q); z.box(m, w, .035, len, x, y - .012, q); } };
  const down = (z, xs, y, z0, z1, step) => { for (let q = z0; q > z1; q -= step) for (const x of xs) { z.cyl('steel', .12, .02, x, y - .008, q, 20); z.cyl('dl', .085, .024, x, y - .012, q, 18); } };
  const column = (z, x, zz, H, r = .42, band = 'blue') => { z.cyl('whiteP', r, H, x, H / 2, zz, 40); z.cyl('steel', r + .012, .5, x, .25, zz, 40); z.cyl('steel', r + .012, .4, x, H - .2, zz, 40); z.cyl(band, r + .008, .34, x, H - .75, zz, 40); const g = new THREE.RingGeometry(r, r + .5, 40), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, .5, 1 - 0 - (1 - (Math.hypot(p.getX(i), p.getY(i)) - r) / .5)); g.rotateX(-PI / 2); g.translate(x, .005, zz); z.add('ao', g); };

  // moving steps
  const escalator = (z, x0, x1, drop, run) => {
    const ang = Math.atan2(drop, run), w = x1 - x0, cx = (x0 + x1) / 2, len = Math.hypot(drop, run);
    for (const x of [x0 - .11, x1 + .11]) {
      const e = .05; z.prism('steel', [[-1.1, -.35], [-1.1, .32], [0, .32], [run, -drop + .32], [run + 1.1, -drop + .32], [run + 1.1, -drop - .35], [run, -drop - .35], [0, -.35]], x - e, x + e);
      z.prism('glass', [[-1, .3], [-.95, .86], [0, .86], [run, -drop + .86], [run + .95, -drop + .86], [run + 1, -drop + .3], [run, -drop + .3], [0, .3]], x - .008, x + .008);
      z.tube('rubber', [[x, .35, 1.08], [x, .62, 1.24], [x, .9, 1.08], [x, .92, .6], [x, .92, 0], [x, .92 - drop / 2, -run / 2], [x, .92 - drop, -run], [x, .92 - drop, -run - .6], [x, .9 - drop, -run - 1.08], [x, .62 - drop, -run - 1.24], [x, .35 - drop, -run - 1.08]], .035, 90);
    }
    z.box('steelD', w + .12, .03, .9, cx, .012, .6); z.box('steelD', w + .12, .03, .9, cx, -drop + .012, -run - .6); z.box('yellow', w, .012, .07, cx, .03, .13); z.box('yellow', w, .012, .07, cx, -drop + .03, -run - .13);
    const dz = .4, dy = dz * drop / run, n = Math.ceil(run / dz) + 1, g = boxG(w, dy + .02, dz), st = new THREE.InstancedMesh(g, z.M.tread, n), li = new THREE.InstancedMesh(boxG(w, .006, .035), z.M.yellow, n), m4 = new THREE.Matrix4();
    st.receiveShadow = true; st.frustumCulled = li.frustumCulled = false; z.group.add(st, li);
    let off = 0; anim.push(dt => { off = (off + dt * .65 * Math.cos(ang)) % dz; for (let i = 0; i < n; i++) { const a = Math.min(run, i * dz + off - dz * .5), y = -Math.max(0, a) * drop / run; m4.setPosition(cx, y - dy / 2 - .0, -a - dz / 2 + .2); st.setMatrixAt(i, m4); m4.setPosition(cx, y + .012, -a - dz + .22); li.setMatrixAt(i, m4); } st.instanceMatrix.needsUpdate = li.instanceMatrix.needsUpdate = true; });
    return len;
  };
  const stairs = (z, x0, x1, drop, run, m = 'floor1') => { const n = Math.round(drop / .165), dy = drop / n, dz = run / n, w = x1 - x0, cx = (x0 + x1) / 2; for (let i = 0; i < n; i++) { z.box(m, w, dy + .16, dz + .01, cx, -(i + .5) * dy - .08 , -(i + .5) * dz); z.box('steelD', w, .008, .045, cx, -i * dy + .001 - dy, -(i) * dz - .03); z.box('yellow', w, .009, .018, cx, -i * dy + .001 - dy, -(i) * dz - .062); } };
  const handrail = (z, x, drop, run, h = .9, z0 = 0) => { z.tube('rail', [[x, h, z0 + .5], [x, h, z0], [x, h - drop, z0 - run], [x, h - drop, z0 - run - .5]], .024, 30); z.tube('rail', [[x, h - .22, z0 + .5], [x, h - .22, z0], [x, h - .22 - drop, z0 - run], [x, h - .22 - drop, z0 - run - .5]], .018, 30); for (let i = 0; i <= run / 1.7; i++) { const a = i * 1.7, y = -a * drop / run; z.cyl('rail', .02, h, x, y + h / 2, z0 - a, 10); } };

  // ===== street and exit =====
  { const z = Z('entry');
    z.box('walk', 34, .1, 13, 0, -.05, 6.6); z.box('walk', 14.6, .1, 9, -9.6, -.05, -4.4); z.box('walk', 14.6, .1, 9, 9.6, -.05, -4.4); z.box('stone', 34, .16, .3, 0, 0, 13.2); z.box('asphalt', 60, .1, 16, 0, -.12, 21.3); for (let i = -6; i < 7; i++) z.box('whiteP', 1.8, .012, .12, i * 4, -.062, 20); z.box('walk', 60, .1, 4, 0, -.05, 31.2); for (let i = 0; i < 9; i++) z.box('whiteP', .5, .012, 4, -3.6 + i * .95, -.06, 16.4);
    z.box('floor1', 4.4, .06, 7.4, 0, -.012, -3.4);
    for (const s of [-1, 1]) { z.box('stone', .42, .95, 9.4, s * 2.5, .475, -3.2); z.box('steel', .1, .05, 9.4, s * 2.5, 1.0, -3.2); for (let i = 0; i < 6; i++) z.box('steelD', .16, 2.7, .16, s * 2.5, 2.2, .9 - i * 2.9); for (let i = 0; i < 24; i++) z.box('black', .022, 1.55, .022, s * 2.5, 1.75, .7 - i * .6); z.box('black', .03, .04, 14.6, s * 2.5, 2.52, -6.4); z.box('black', .03, .04, 14.6, s * 2.5, 1.2, -6.4); for (let i = 0; i < 12; i++) { const g = new THREE.TorusGeometry(.2, .011, 6, 22); g.rotateY(PI / 2); g.translate(s * 2.5, 1.85, .4 - i * 1.2); z.add('black', g); } }
    // canopy
    const arc = Array.from({length: 19}, (_, i) => { const a = PI * i / 18; return [-Math.cos(a) * 3.05, 3.0 + Math.sin(a) * 1.0]; });
    for (let k = 0; k < 34; k++) { const q = 1.9 - k * .5; z.tube('canopy', arc.map(([x, y]) => [x, y, q]), .035, 26); }
    for (let i = 0; i < 18; i++) { const [a, b] = [arc[i], arc[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), g = boxG(l, .04, 17.4); g.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .06, -6.5); z.add('canopy', g); }
    z.box('steelD', 5.5, .74, .2, 0, 3.12, 1.72);
    z.plane(signMat(2048, 268, (g, w, h) => { g.fillStyle = '#f7b718'; g.fillRect(0, 0, w, 96); g.fillStyle = '#0b5ea8'; g.fillRect(0, 96, w, h); text(g, '忠孝新生站', 250, 134, 158, '#fff', 'left', 900); text(g, 'ZHONGXIAO XINSHENG', 1090, 186, 76, '#fff', 'left', 700); g.fillStyle = '#f7b718'; g.fillRect(0, 0, 210, h); text(g, '4', 105, 142, 210, '#13294b', 'center', 900); }, 1.05), 5.4, .7, 0, 3.12, 1.83);
    lights(z, 0, 3.62, .6, -13, 2.6, .18, 1.4, 'warm');
    // planting and street frontage
    const lg = [new THREE.IcosahedronGeometry(.1, 0), new THREE.IcosahedronGeometry(.1, 0)], d = new THREE.Object3D();
    [z.M.leaf, z.M.leaf2].forEach((m, k) => { const n = LITE ? 600 : 1500, o = new THREE.InstancedMesh(lg[k], m, n); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; if (i < n * .45) d.position.set(s * R(3.1, 12), R(.2, .95), R(-1.6, .2)); else { const t = [[-6.4, -3.6], [6.6, -3.4], [-11, -2.6], [11.4, -2.8]][i % 4], a = R(0, 6.28), r = Math.sqrt(Math.random()) * 1.9; d.position.set(t[0] + Math.cos(a) * r, 4.6 + R(-1, 1.2) * Math.sqrt(1 - (r / 2) ** 2) * 1.2, t[1] + Math.sin(a) * r); } d.rotation.set(R(0, 6), R(0, 6), 0); d.scale.setScalar(R(.8, i < n * .45 ? 1.9 : 3)); d.updateMatrix(); o.setMatrixAt(i, d.matrix); } o.receiveShadow = true; o.frustumCulled = false; z.group.add(o); });
    for (const [x, q] of [[-6.4, -3.6], [6.6, -3.4], [-11, -2.6], [11.4, -2.8]]) z.cyl('bark', .13, 4.4, x, 2.2, q, 10, .09);
    for (const s of [-1, 1]) z.box('stone', 9.4, .34, 2, s * 7.6, .17, -.7);
    const facade = (cols, wn, hn, bg) => lit(new THREE.MeshStandardMaterial({map: tex(1024, 1024, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); const a = w / wn, b = h / hn; for (let i = 0; i < wn; i++) for (let j = 0; j < hn; j++) { const l = g.createLinearGradient(0, j * b, a, j * b + b); l.addColorStop(0, pick(cols)); l.addColorStop(1, pick(cols)); g.fillStyle = l; g.fillRect(i * a + a * .1, j * b + b * .16, a * .8, b * .64); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(i * a + a * .1, j * b + b * .16, a * .8, b * .05); if (R(0, 1) < .3) { g.fillStyle = 'rgba(230,225,210,.7)'; g.fillRect(i * a + a * .14, j * b + b * .2, a * .34, b * .56); } } noise(g, w, h, 5000, ['#fff', '#444'], .07, 4); }), roughness: .5}), 'entry');
    const F = [facade(['#5e7f98', '#86a7bd', '#3d5870', '#a9c3d2'], 12, 10, '#bdb9b0'), facade(['#6d6a62', '#47505a', '#8d9aa3'], 8, 9, '#c9b9a2'), facade(['#3a5a6c', '#587c90', '#7ea3b5'], 16, 12, '#e4e4e0')];
    [[-13, 13, 12, -13, 0], [13.5, 14, 17, -14, 1], [-2, 16, 24, -34, 2], [-28, 16, 22, -26, 2], [28, 15, 14, -24, 0], [-22, 14, 16, 35, 1], [-7.5, 13, 21, 36, 2], [7, 14, 13, 35, 0], [22, 14, 19, 36, 1], [38, 16, 15, 35, 2], [-38, 16, 13, 36, 0]].forEach(([x, w, h, q, f]) => { const o = new THREE.Mesh(boxG(w, h, 9), F[f]); const u = o.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / w, u.getY(i) / h); o.position.set(x, h / 2, q); z.group.add(o); });
    z.bake(); }

  // ===== long escalator =====
  { const z = Z('esc1'), r = SEG.esc1.L, d = 10;
    escalator(z, .42, 1.62, d, r); stairs(z, -2.12, .12, d, r, 'floor1');
    z.box('white', .3, .3, .01, 0, -40, 0);
    for (const s of [-1, 1]) { z.prism('white', [[-.2, .9], [r + 4.2, .9], [r + 4.2, -d - .2], [r, -d - .2], [0, -.2], [-.2, -.2]], s > 0 ? 2.12 : -2.3, s > 0 ? 2.3 : -2.12); z.prism('blueW', [[0, .0], [r, -d], [r + 4, -d], [r + 4, -d + .85], [r, -d + .85], [0, .85]], s > 0 ? 2.105 : -2.125, s > 0 ? 2.125 : -2.105); }
    // sloping ceiling once below ground
    z.prism('ceil', [[7.2, .3], [r + .2, -d + 3.15], [r + 4.2, -d + 3.15], [r + 4.2, -d + 3.3], [r, -d + 3.3], [7.2, .5]], -2.2, 2.2); z.box('stone', 4.6, .9, .3, 0, .62, -7.2);
    for (let i = 0; i < 6; i++) { const a = 8.2 + i * 1.75, y = .3 - (a - 7.2) * (d - 2.85) / (r - 7) - .03; for (const x of [-1.25, 1.25]) z.box('tube', .15, .04, 1.2, x, y, -a, 0, -Math.atan2(d - 2.85, r - 7)); }
    for (let i = 0; i < 6; i++) { const a = 2.6 + i * 2.65, y = -a * d / r + 1.75; ad(z, 1.05, .7, 2.09, y, -a, -PI / 2); if (i % 2) ad(z, 1.05, .7, -2.09, y, -a, PI / 2); }
    handrail(z, -2.0, d, r); handrail(z, -.02, d, r);
    z.plane(signMat(512, 200, (g, w, h) => { g.fillStyle = '#f7c21a'; g.fillRect(0, 0, w, h); text(g, '緊握扶手　站穩踏階', w / 2, 72, 50, '#15191d', 'center', 900); text(g, 'Hold the handrail', w / 2, 145, 40, '#15191d', 'center', 500); }), 1.1, .43, 1.02, 2.35, -.9);
    z.bake(); }
  { const z = Z('land1'), t = 3.6 + 2.6, H = 3.15;     // landing + right-hand corner
    z.box('floor1', 4.5, .1, 4.1, 0, -.05, -2); z.box('floor1', 5.9, .1, t, .75, -.05, -4 - t / 2); z.box('ceil', 5.9, .1, t, .75, H + .05, -4 - t / 2);
    z.box('white', .1, H, t + .0, -2.17, H / 2, -4 - t / 2); z.box('blueW', .02, .85, t, -2.115, .43, -4 - t / 2); z.box('white', 5.9, H, .1, .75, H / 2, -4 - t - .05); z.box('blueW', 5.9, .85, .02, .75, .43, -4 - t + .005); z.box('steel', 5.9, .14, .03, .75, .07, -4 - t + .02);
    z.box('white', 1.5, H, 1.0, 2.9, H / 2, -4.5); z.box('steel', .03, H, .06, 2.13, H / 2, -4.98);
    z.ao(-2.12, 0, -4 - t, -1); { const g = new THREE.PlaneGeometry(5.8, .8); g.rotateX(-PI / 2); g.rotateY(PI); g.translate(.75, .004, -4 - t + .4); z.add('ao', g); }
    // Guanghua Bridge stone tablet with circuit-board lines
    z.plane(lit(new THREE.MeshStandardMaterial({roughness: .4, map: tex(1600, 760, (g, w, h) => { g.fillStyle = '#eceae4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b9b5aa'; g.lineWidth = 4; for (let i = 0; i < 46; i++) { let x = R(120, w - 120), y = R(30, h - 30); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { const L = R(40, 170) * (R(0, 1) < .5 ? -1 : 1), t2 = k % 2 ? 0 : 1; if (t2) x += L; else { x += L * .4; y += Math.abs(L) * .4 * Math.sign(R(-1, 1)); } g.lineTo(x, y); } g.stroke(); g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); } const x0 = 380, y0 = 230, W = 840, Hh = 270; g.fillStyle = '#3d463f'; g.fillRect(x0, y0, W, Hh); noise(g, w, h, 1, ['#fff']); g.save(); g.beginPath(); g.rect(x0, y0, W, Hh); g.clip(); for (let i = 0; i < 2600; i++) { g.fillStyle = pick(['#59655a', '#2c342e', '#76806f', '#1f2621']); g.globalAlpha = .5; g.fillRect(R(x0, x0 + W), R(y0, y0 + Hh), R(2, 16), R(1, 4)); } g.restore(); g.globalAlpha = 1; '橋華光'.split('').forEach((c, i) => text(g, c, x0 + 170 + i * 250, y0 + 138, 150, '#c9a75a', 'center', 900)); })}), 'land1'), 3.8, 1.8, .4, 1.85, -4 - t + .012);
    down(z, [-1.2, 1.2], H, -.8, -9.6, 2.1);
    z.box('black', 2.5, .56, .12, 0, 2.66, -2.6); z.plane(hang('板南線', 'Bannan Line', PI / 2, 'BL', '#0c66b3'), 2.4, .525, 0, 2.66, -2.53); z.plane(exitM, 2.4, .525, 0, 2.66, -2.67, PI);
    z.bake(); }
  { const z = Z('hall'), L = SEG.hall.L, H = 3.0;
    z.box('floor1', 5.2, .1, L, 0, -.05, -L / 2); z.box('ceil', 5.2, .1, L, 0, H + .05, -L / 2);
    for (const s of [-1, 1]) { z.box('white', .1, H, L, s * 2.65, H / 2, -L / 2); z.box('blueW', .02, .85, L, s * 2.595, .43, -L / 2); z.box('steel', .03, .14, L, s * 2.585, .07, -L / 2); z.box('steel', .03, .05, L, s * 2.58, .9, -L / 2); z.ao(s * 2.6, 0, -L, s); z.aoW(s * 2.6, H, 0, -L, s, .5, true); }
    for (let i = 0; i < 4; i++) { ad(z, 2.1, 1.4, -2.6, 1.78, -2 - i * 3.6, PI / 2); if (i != 2) ad(z, 2.1, 1.4, 2.6, 1.78, -2 - i * 3.6, -PI / 2); }
    // lockers
    z.box('whiteP', .5, 2.0, 2.7, 2.33, 1.0, -9.2); for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { z.box('orange', .012, .36, .42, 2.074, .24 + j * .39, -8.06 - i * .455); z.box('black', .016, .05, .03, 2.066, .24 + j * .39, -7.9 - i * .455); }
    lights(z, -1.1, H, -1, -L, 2.4); lights(z, 1.1, H, -1, -L, 2.4);
    z.box('tactile', .4, .008, L, -1.9, .003, -L / 2);
    z.box('black', 2.6, .57, .1, 0, 2.7, -8.6); z.plane(hang('板南線　中和新蘆線', 'Bannan / Zhonghe-Xinlu Line', 0, 'BL', '#0c66b3'), 2.5, .547, 0, 2.7, -8.54); z.plane(exitM, 2.5, .547, 0, 2.7, -8.66, PI);
    z.bake(); }

  // ===== concourse =====
  { const zv = Z('conc', 'blue'), z = Z('conc'), L = SEG.conc.L, H = 3.0, V = 11;  // V: where the balcony void starts
    z.box('floor1', 12.6, .1, V + 1, 0, -.05, -(V + 1) / 2); zv.box('floor1', 4.6, .12, L - V - .8, 0, -.05, -(V + .9 + L) / 2);
    z.box('ceil', 12.6, .1, V + 1, 0, H + .05, -(V + 1) / 2);
    for (const s of [-1, 1]) { z.box('white', 3.6, H, .1, s * 4.45, H / 2, .02); z.box('blueW', 3.6, .85, .02, s * 4.45, .43, -.04); z.box('white', .1, H, V + 1, s * 6.3, H / 2, -(V + 1) / 2); z.box('blueW', .02, .85, V + 1, s * 6.245, .43, -(V + 1) / 2); z.box('steel', .03, .14, V + 1, s * 6.235, .07, -(V + 1) / 2); z.ao(s * 6.24, 0, -V - 1, s); for (let i = 0; i < 3; i++) ad(z, 2.1, 1.4, s * 6.24, 1.8, -2 - i * 3.3, -s * PI / 2); lights(z, s * 1.5, H, -.9, -V, 2.4); lights(z, s * 4.4, H, -.9, -V, 2.4); }
    column(z, -5.2, -4.4, H, .36); column(z, 5.2, -4.4, H, .36);
    // information desk
    z.cyl('steel', 1.0, 1.05, 5.3, .525, -8.8, 40); z.cyl('whiteP', 1.08, .05, 5.3, 1.07, -8.8, 40); z.cyl('glass', .98, 1.2, 5.3, 1.7, -8.8, 40); z.cyl('steel', 1.05, .35, 5.3, 2.45, -8.8, 40);
    // gates
    const q = -9; for (const x of GATES) { const p = [[-.95, 0], [-.95, .84], [-.7, 1.02], [.72, 1.02], [.95, .86], [.95, 0]]; z.group.updateMatrix(); const g0 = z.lists.steel?.length || 0; z.prism('steel', p, x - .14, x + .14); for (let i = g0; i < z.lists.steel.length; i++) z.lists.steel[i].translate(0, 0, q); z.box('black', .285, .02, 1.36, x, 1.025, q); z.box('red', .3, .5, .1, x, .62, q + .28); z.box('red', .3, .5, .1, x, .62, q - .28); z.box('yellow', .2, .3, .012, x, .62, q + .957); z.box('blue', .17, .012, .22, x, 1.042, q + .48); }
    z.box('steelD', 9.4, .12, .1, 0, 2.72, q + .4);
    for (const s of [-1, 1]) { z.box('glass', 1.9, 1.05, .02, s * 5.2, .55, q); z.box('rail', 1.9, .05, .05, s * 5.2, 1.1, q); }
    // balcony around the void
    const y0 = -V - 1; for (const s of [-1, 1]) { zv.box('floor1', 1.7, .5, 84, s * 7.5, -.25, y0 - 42); zv.box('white', .1, 4, 84, s * 8.35, 1.8, y0 - 42); zv.box('steel', .06, .62, 84, s * 6.62, -.2, y0 - 42); zv.box('glass', .02, .95, 84, s * 6.64, .6, y0 - 42); zv.box('rail', .06, .06, 84, s * 6.64, 1.1, y0 - 42); zv.box('steel', 4.0, .62, .08, s * 4.35, -.2, y0 + .02); zv.box('glass', 4.0, .95, .02, s * 4.35, .6, y0 + .04); zv.box('rail', 4.0, .06, .06, s * 4.35, 1.1, y0 + .04); zv.box('glass', .02, .95, L - V - 1, s * 2.28, .6, (y0 - L) / 2); zv.box('rail', .06, .06, L - V - 1, s * 2.28, 1.1, (y0 - L) / 2); zv.box('steel', .06, .62, L - V - 1, s * 2.31, -.2, (y0 - L) / 2); for (let i = 0; i < 12; i++) ad(zv, 2.4, 1.3, s * 8.28, 1.7, y0 - 3 - i * 5.4, -s * PI / 2); }
    zv.box('black', 2.4, .52, .1, 0, 2.72, -3.4); zv.plane(hang('往月台', 'To Platforms', 0, 'BL', '#0c66b3'), 2.3, .5, 0, 2.72, -3.34); zv.plane(exitM, 2.3, .5, 0, 2.72, -3.46, PI);
    // big ceiling over the void, dark slats and light panels
    zv.box('slat', 17, .1, 84, 0, 3.75, y0 - 42); zv.box('white', 17, .8, .1, 0, 3.4, y0 - .02); for (let i = 0; i < 18; i++) for (const s of [-1, 1]) { zv.box('tube', 3.2, .05, .2, s * 3.2, 3.68, y0 - 2.4 - i * 4.4); zv.cyl('dl', .1, .03, s * 6.4, 3.69, y0 - 1 - i * 4.4, 16); }
    zv.box('black', 3.3, .72, .12, 0, 3.0, -L + 2.2); zv.plane(hang('板南線月台', 'Bannan Line Platform', PI, 'BL', '#0c66b3'), 3.2, .7, 0, 3.0, -L + 2.27); zv.plane(exitM, 3.2, .7, 0, 3.0, -L + 2.13, PI); for (const s of [-1, 1]) zv.box('white', 2.2, 4, .1, s * 7.35, 1.75, y0 + .06); zv.box('concrete', 13.2, .1, 10.9, 0, -.62, y0 - 5.45); for (const s of [-1, 1]) zv.box('steelD', .04, .5, .04, s * 1.3, 3.55, -L + 2.2);
    zv.bake();
    z.bake(); }
  const signs = LANES.map((x, i) => { const mk = ok => signMat(128, 128, g => { g.fillStyle = '#0b0d0e'; g.fillRect(0, 0, 128, 128); if (ok) arrow(g, 64, 66, 88, 0, '#46f08a'); else { g.strokeStyle = '#ff4a3a'; g.lineWidth = 18; g.beginPath(); g.moveTo(32, 32); g.lineTo(96, 96); g.moveTo(96, 32); g.lineTo(32, 96); g.stroke(); } }, 1.5); const z = Zs[Zs.length - 1], a = mk(true), b = mk(false), o = z.plane(a, .42, .42, x, 2.5, -8.53), fl = [-1, 1].map(s => { const f = new THREE.Mesh(new THREE.BoxGeometry(.62, .5, .05), z.M.red); f.position.set(x + s * .34, .64, -9); z.group.add(f); return f; }); return {set(ok) { o.material = ok ? a : b; fl.forEach(f => f.visible = !ok); }}; });

  { const z = Z('esc2', 'blue'), r = SEG.esc2.L, d = SEG.esc2.drop; escalator(z, .42, 1.62, d, r); stairs(z, -2.12, .12, d, r, 'floor1'); handrail(z, -2.02, d, r); handrail(z, -.02, d, r);
    z.prism('steel', [[0, -.4], [r, -d - .4], [r, -d - .7], [0, -.7]], -2.2, 2.2); for (const s of [-1, 1]) { const x = s * 2.24; z.prism('steel', [[-.1, .12], [r + .1, -d + .12], [r + .1, -d - .3], [0, -.7]], x - .05, x + .05); z.prism('glass', [[0, .12], [r, -d + .12], [r, -d + .95], [0, .95]], x - .01, x + .01); z.tube('rail', [[x, .97, 0], [x, .97 - d, -r]], .025, 2); }
    z.box('steelD', .3, .04, r, .27, -40, 0); z.bake(); }

  // ===== train =====
  // each train gets its own copies, so that it can be cut off at the tunnel ends
  const outer = vol => { const c = {}; return k => c[k] ||= lit(M[k].clone(), vol, false); };
  // Tunnel mouth over each track: a framed opening, a short dark bore, a black end.
  // z0 = the wall it sits in, dir = which way the bore runs, w = width of the opening
  const DEEP = 5, black = new THREE.MeshBasicMaterial({color: '#030404'});
  const mouth = (z, x, w, z0, dir, top, wallTop, bed, sides = [-1, 1]) => { for (const s of sides) {
    const X = s * x, m = z0 + dir * DEEP / 2, h = top - bed;
    z.box('white', w + .7, wallTop - top, .2, X + s * .3, (wallTop + top) / 2, z0 + dir * .1); z.box('white', .7, h, .2, X + s * (w / 2 + .3), bed + h / 2, z0 + dir * .1);
    z.box('concrete', w, .22, .34, X, top - .06, z0 + dir * .1); for (const k of [-1, 1]) z.box('concrete', .1, h, .34, X + k * w / 2, bed + h / 2, z0 + dir * .1);
    for (const k of [-1, 1]) { z.box('tunnel', .1, h, DEEP, X + k * (w / 2 + .02), bed + h / 2, m); for (const y of [.5, .62, 1.9]) z.box('steelD', .04, .04, DEEP, X + k * (w / 2 - .06), y, m); }
    z.box('tunnel', w, .1, DEEP, X, top + .04, m); z.box('tunnel', w, .1, DEEP, X, bed, m); z.box('lampY', .05, .07, .5, X + s * (w / 2 - .07), 2.1, z0 + dir * 1.6);
    z.plane(black, w, h, X, bed + h / 2, z0 + dir * DEEP, dir > 0 ? PI : 0);
  } };
  // Nothing of a train is drawn behind the black ends.
  const bound = (t, seg, back, front) => {
    const f = new THREE.Vector3(Math.sin(seg.h), 0, -Math.cos(seg.h)), k = f.dot(new THREE.Vector3(...seg.p)), P = [new THREE.Plane(f, back - k), new THREE.Plane(f.clone().negate(), front + k)], own = new Map();
    const mine = m => { if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) { m.clippingPlanes = P; return m; } if (!own.has(m)) { const c = m.clone(); c.clippingPlanes = P; own.set(m, c); } return own.get(m); };
    t.traverse(o => { if (!o.isMesh) return; o.material = mine(o.material); let tmp = false;   // the shading pass swaps in one shared material
      o.onBeforeRender = (r, s, c, g, m) => { tmp = !m.clippingPlanes; if (tmp) m.clippingPlanes = P; }; o.onAfterRender = (r, s, c, g, m) => { if (tmp) m.clippingPlanes = null; }; });
    t.free = on => { P[0].constant = on ? 1e5 : back - k; P[1].constant = on ? 1e5 : front + k; };
  };

  // ===== blue line platform =====
  const plat = {};
  { const z = Z('blue'), L = SEG.blue.L, E = 4.85, a = 12, b = -HOLE + SEG.blue.s0;  // b: z of stair opening
    const len = L + a + 26, mid = (a - L - 26) / 2, holeL = 8.0; z.box('white', 9.9, 10, .2, 0, 4, -L - 25.8); z.box('white', 9.9, 5.2, .2, 0, 2.2, a + .4); mouth(z, E + 1.75, 3.5, a + .3, 1, 2.8, 4.8, -1.35); mouth(z, E + 1.75, 3.5, -L - 25.7, -1, 2.8, 9, -1.35);
    z.box('floor2', 2 * E, .12, a - b, 0, -.06, (a + b) / 2); for (const s of [-1, 1]) z.box('floor2', E - 2.25, .12, holeL, s * (E + 2.25) / 2, -.06, b - holeL / 2); z.box('floor2', 2 * E, .12, 26 + L + b - holeL + .0, 0, -.06, b - holeL - (26 + L + b - holeL) / 2);
    for (const s of [-1, 1]) { z.box('tactile', .4, .01, len, s * (E - .55), .004, mid); z.box('yellow', .1, .008, len, s * (E - .22), .003, mid);
      z.box('concrete', .2, 1.3, len, s * (E + .02), -.72, mid); z.box('tunnel', 4.2, .1, len, s * (E + 2.1), -1.35, mid); for (const r of [.95, 2.4]) z.box('steelD', .07, .14, len, s * (E + r - .2), -1.2, mid);
      z.box('white', .12, 2.0, len, s * (E + 3.45), 2.0, mid); z.box('slat', .12, 2.4, len, s * (E + 3.46), -.2, mid);
      // fascia above the track edge: white panels with the blue name band
      z.box('white', .16, 2.2, len, s * (E + .35), 4.36, mid); z.box('slat', 1.4, .06, len, s * (E + 1.1), 5.3, mid); z.box('blue', .2, .58, len, s * (E + .34), 3.02, mid); z.box('steel', .22, .05, len, s * (E + .34), 2.71, mid); z.box('slat', 3.2, .1, len, s * (E + 2), 2.78, mid); z.box('tube', .1, .04, len, s * (E + .1), 2.69, mid);
      // half-height platform doors
      let e = a; const ds = []; for (let q = a - 2.4; q > -L - 25; q -= 6) ds.push(q); for (const q of ds) { const w = e - (q + .95); if (w > .1) { const m = e - w / 2; z.box('whiteP', .16, .62, w, s * E, .31, m); z.box('blue', .17, .1, w, s * E, .66, m); z.box('glass', .03, .55, w - .1, s * E, .98, m); z.box('steel', .1, .06, w, s * E, 1.28, m); } for (const k of [-1, 1]) { z.box('whiteP', .3, 1.34, .32, s * E, .67, q + k * 1.05); z.box('lampR', .31, .05, .26, s * E, 1.365, q + k * 1.05); z.box('yellow', .02, .5, .22, s * (E - .155), .75, q + k * 1.05); } e = q - .95; } }
    plat.gates = []; for (const s of [-1, 1]) for (const k of [-1, 1]) { const g = new THREE.Group(), y = new Zone({p: [0, 0, 0], h: 0}, M, g, 'blue'), X = s * (E + .02); for (let q = a - 2.4; q > -L - 25; q -= 6) { const f = q + k * .45; y.box('whiteP', .07, .6, .9, X, .36, f); y.box('yellow', .075, .3, .5, X, .4, f); y.box('glass', .03, .56, .88, X, .95, f); y.box('steel', .08, .05, .9, X, 1.25, f); } y.bake(); z.group.add(g); plat.gates.push([g, 0, k, s]); }
    const name = signMat(2048, 160, (g, w, h) => { g.fillStyle = '#0c5fa9'; g.fillRect(0, 0, w, h); for (const x of [120, 1150]) { g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(x, 30, 92, 100); text(g, 'BL', x + 46, 62, 38, '#fff', 'center', 900); text(g, '14', x + 46, 104, 42, '#fff', 'center', 900); text(g, '忠孝新生', x + 120, 82, 94, '#fff', 'left', 700); text(g, 'Zhongxiao Xinsheng', x + 520, 88, 44, '#fff', 'left', 500); } });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) z.plane(name, 7.2, .56, s * (E + .23), 3.02, 7 - i * 9, -s * PI / 2);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) ad(z, 3, 1.25, s * (E + 3.38), 1.75, 6 - i * 9, -s * PI / 2, false);
    // lift shaft and columns off the main line of travel
    column(z, -3.3, -4, 9.0, .4); column(z, 3.3, -4, 9.0, .4); column(z, -3.3, -16, 9.0, .4); column(z, 3.3, -16, 9.0, .4);
    // floor markings at the stair
    for (let i = 0; i < 5; i++) { z.box('yellow', 4.2, .006, .09, 0, .004, b + 3.6 - i * .8); }
    // stair opening: parapet, end wall, transfer sign on a steel beam
    for (const s of [-1, 1]) { z.box('steel', .16, 1.05, holeL, s * 2.32, .52, b - holeL / 2); z.box('rail', .2, .05, holeL, s * 2.32, 1.08, b - holeL / 2); z.ao(s * 2.4, b, b - holeL, -s, .6); } z.box('steel', 4.8, 1.05, .16, 0, .52, b - holeL);
    z.box('steel', 5.4, 1.5, .5, 0, 3.3, b - 1.4); for (const s of [-1, 1]) z.cyl('steel', .26, 2.6, s * 2.55, 1.3, b - 1.4, 28);
    z.plane(signMat(1400, 380, (g, w, h) => { g.fillStyle = '#15191d'; g.fillRect(0, 0, w, h); g.fillStyle = '#f59a1b'; g.beginPath(); g.roundRect(60, 60, 260, 260, 30); g.fill(); text(g, 'O', 190, 196, 190, '#fff', 'center', 900); text(g, '中和新蘆線', 370, 142, 150, '#fff', 'left', 900); text(g, 'Zhonghe-Xinlu Line', 376, 276, 68, '#d8dde1', 'left', 500); arrow(g, 1270, 190, 200, PI); }, 1.25), 4.2, 1.14, 0, 3.32, b - 1.14);
    for (const q of [-7, -20]) { z.box('black', 2.9, .5, .16, 0, 2.95, q); z.box('steelD', .05, 3, .05, -1.2, 4.6, q); z.box('steelD', .05, 3, .05, 1.2, 4.6, q); }
    plat.led = [-7, -20].map(q => { const c = canvas(1024, 160, () => { }), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({map: t}); z.plane(m, 2.8, .44, 0, 2.95, q + .085); z.plane(m, 2.8, .44, 0, 2.95, q - .085, PI); return [c, t]; });
    // benches and bins
    for (const q of [2, -10]) { z.box('stone', .5, .08, 2, -1.2, .45, q - 50); }
    z.bake(); plat.zone = z; }
  const tB = [0, 1].map(() => buildTrain(M, 'blue', 3, [3, 9, 15], false, outer('blue'), adM));
  tB.forEach((t, i) => { const s = i ? 1 : -1; t.position.set(s * (4.85 + 1.52), 0, 0); plat.zone.group.add(t); bound(t, SEG.blue, 12.3 + DEEP - .02, SEG.blue.L + 25.7 + DEEP - .02); });

  // ===== transfer stair =====
  { const z = Z('stair'), L = SEG.stair.L, d = 5; stairs(z, -2.22, 2.22, d, L, 'floor3');
    for (const s of [-1, 1]) { z.prism('white', [[-1.1, 0], [L + 3.6, 0], [L + 3.6, -d - .1], [L, -d - .1], [0, -.1], [-1.1, -.1]], s > 0 ? 2.22 : -2.4, s > 0 ? 2.4 : -2.22); }
    z.box('ceil', 4.6, .1, 4, 0, -2.0, -10); z.box('white', 4.6, 2.05, .16, 0, -1.03, -8.08); z.box('tube', 1.6, .04, .16, 0, -2.06, -L - .1); z.box('tube', 1.6, .04, .16, 0, -2.06, -L - 1.4);
    handrail(z, -2.1, d, L); handrail(z, 0, d, L); handrail(z, 2.1, d, L);
    z.plane(signMat(900, 240, (g, w, h) => { g.fillStyle = '#f59a1b'; g.fillRect(0, 0, w, h); text(g, '尖峰時段　請靠右行走', w / 2, 86, 66, '#15191d', 'center', 900); text(g, 'Keep right', w / 2, 176, 54, '#15191d', 'center', 500); }), 3, .8, 0, -1.3, -7.98);
    z.bake(); }
  { const z = Z('land2'), t = 3.6 + 2.6, H = 2.95;
    z.box('floor3', 4.5, .1, 3.6, 0, -.05, -1.7); z.box('floor3', 5.9, .1, t, .75, -.05, -3.4 - t / 2); z.box('ceil', 5.9, .1, t + 1.6, .75, H + .05, -2.6 - t / 2);
    z.box('cream', .1, H, t + 1, -2.17, H / 2, -2.9 - t / 2); z.box('cream', 5.9, H, .1, .75, H / 2, -3.4 - t - .05); z.box('cream', 1.5, H, 1.0, 2.9, H / 2, -3.9); z.ao(-2.12, 0, -3.4 - t, -1); { const g = new THREE.PlaneGeometry(5.8, .8); g.rotateX(-PI / 2); g.rotateY(PI); g.translate(.75, .004, -3.4 - t + .4); z.add('ao', g); }
    down(z, [-1.2, 1.2], H, -1, -9, 2); z.plane(hang('中和新蘆線', 'Zhonghe-Xinlu Line', PI / 2, 'O', '#f59a1b'), 3.6, .79, .2, 1.95, -3.4 - t + .02); ad(z, 2, 1.33, -2.1, 1.6, -6.5, PI / 2);
    z.bake(); }
  { const z = Z('pass'), L = SEG.pass.L, H = 2.95;
    z.box('floor3', 5.2, .1, L, 0, -.05, -L / 2); z.box('ceil', 5.2, .1, L, 0, H + .05, -L / 2); for (const s of [-1, 1]) { z.box('cream', .1, H, L, s * 2.65, H / 2, -L / 2); z.box('steel', .03, .14, L, s * 2.59, .07, -L / 2); z.box('orange', .02, .16, L, s * 2.592, 2.3, -L / 2); z.ao(s * 2.6, 0, -L, s); ad(z, 2.1, 1.3, s * 2.6, 1.4, -3.5, -s * PI / 2); } lights(z, 0, H, -1, -L, 2.2, .2, 1.5, 'warm'); z.bake(); }

  // ===== orange line platform =====
  const org = {};
  { const z = Z('orange'), L = SEG.orange.L, E = 4.8, H = 3.1, len = L + 1, mid = -(L + 1) / 2;
    z.box('floor3', 2 * E, .1, len, 0, -.05, mid); z.box('ceil', 2 * E + 4, .1, len, 0, H + .05, mid); for (const s of [-1, 1]) { z.box('cream', E - 2.55, H, .1, s * (E + 2.65) / 2, H / 2, .02); z.box('tactile', .4, .01, len, s * (E - .55), .004, mid); z.ao(s * (E - .1), 0, -len, s, .5); z.box('tunnel', .1, 5, len, s * (E + 3.4), 1, mid); z.box('tunnel', 3.6, .1, len, s * (E + 1.7), -1.3, mid); }
    z.box('cream', 2 * E, H, .1, 0, H / 2, -len); mouth(z, E + 1.75, 3.3, 0, 1, 2.85, 3.5, -1.3); mouth(z, E + 1.75, 3.3, -len, -1, 2.85, 3.5, -1.3, [-1]);
    org.end = new THREE.Group(); { const y = new Zone({p: [0, 0, 0], h: 0}, M, org.end, 'orange'); mouth(y, E + 1.75, 3.3, -len, -1, 2.85, 3.5, -1.3, [1]); y.bake(); z.group.add(org.end); }
    lights(z, -1.6, H, -1, -len, 2.3, .22, 1.6, 'warm'); lights(z, 1.6, H, -1, -len, 2.3, .22, 1.6, 'warm'); lights(z, -4.1, H, -1, -len, 2.3, .1, 1.6, 'warm'); lights(z, 4.1, H, -1, -len, 2.3, .1, 1.6, 'warm');
    for (const q of [-6.5, -14.5, -22.5, -30]) column(z, 0, q, H, .46, 'orange');
    const D = DOORS.map(d => -(d - SEG.orange.s0)), all = [...D, -38];
    org.gates = []; for (const s of [-1, 1]) { let e = 0; for (const q of [...all, -len - .95]) { const w = e - (q + .95), m = e - w / 2; if (w > .1) { z.box('creamP', .12, .42, w, s * E, .21, m); z.box('creamP', .12, .08, w, s * E, 1.16, m); z.box('glass', .02, 1.7, w - .1, s * E, 1.27, m); for (let k = 0; k <= Math.round(w / 1.5); k++) z.box('creamP', .13, 2.2, .08, s * E, 1.1, e - .04 - k * (w - .08) / Math.round(w / 1.5)); } e = q - .95; }
      z.box('creamP', .2, .9, len, s * E, 2.65, mid); z.box('steel', .22, .05, len, s * E, 2.18, mid); for (const q of all) { z.box('orange', .24, .5, 2, s * E, 2.46, q); z.box('lampY', .26, .06, .3, s * E, 2.15, q); } for (const k of [-1, 1]) { const g = new THREE.Group(), y1 = new Zone({p: [0, 0, 0], h: 0}, M, g, 'orange'), X = s * (E + .01), shut = new THREE.Group(), y2 = new Zone({p: [0, 0, 0], h: 0}, M, shut, 'orange'); for (const q of all) { const y = q < -36 ? y2 : y1, f = q + k * .47; for (const [u, h] of [[.1, .2], [2.05, .14], [1.06, .08]]) y.box('orange', .06, h, .92, X, u, f); for (const e2 of [-1, 1]) y.box('orange', .06, 2.1, .07, X, 1.05, f + e2 * .43); y.box('glass', .02, 1.9, .84, X, 1.08, f); } y1.bake(); y2.bake(); z.group.add(g, shut); org.gates.push([g, 0, k, s]); } }
    const nm = signMat(1400, 230, (g, w, h) => { g.fillStyle = '#efe6cf'; g.fillRect(0, 0, w, h); text(g, '忠孝新生', w / 2, 86, 112, '#2a2a2a', 'center', 700); text(g, 'ZHONGXIAO XINSHENG', w / 2, 180, 54, '#2a2a2a', 'center', 500); });
    const to = signMat(1000, 230, (g, w, h) => { g.fillStyle = '#efe6cf'; g.fillRect(0, 0, w, h); arrow(g, 110, 115, 130, -PI / 2, '#2a2a2a'); text(g, '蘆洲・迴龍', 220, 88, 96, '#2a2a2a', 'left', 700); text(g, 'Luzhou・Huilong', 224, 178, 50, '#2a2a2a', 'left', 500); });
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { z.plane(i % 2 ? to : nm, i % 2 ? 2.6 : 3.6, .6, s * (E - .115), 2.74, -5 - i * 6, -s * PI / 2); }
    org.led = canvas(1024, 200, () => { }); org.ledT = new THREE.CanvasTexture(org.led); org.ledT.colorSpace = THREE.SRGBColorSpace; for (const q of [-3.4, -17.5]) { z.box('steelD', 2.7, .62, .16, 2.3, 2.6, q); const m = new THREE.MeshBasicMaterial({map: org.ledT}); z.plane(m, 2.6, .51, 2.3, 2.6, q + .085); z.plane(m, 2.6, .51, 2.3, 2.6, q - .085, PI); }
    z.bake(); org.zone = z; }
  const tO = [false, true].map(full => buildTrain(M, 'orange', 2, [2, 8, 14], full, outer('orange'), adM));
  tO.forEach((t, i) => { const s = i ? 1 : -1; t.position.set(s * (4.8 + 1.5), 0, 0); org.zone.group.add(t); bound(t, SEG.orange, DEEP - .02, SEG.orange.L + 1 + DEEP - .02); });

  root.updateMatrixWorld(true);
  // Trains: phase machine. z offset 0 = stopped at the platform.
  const mk = (t, gates, side, home) => ({t, gates, side, home, z: home, open: 0, set(z, open) { this.z = z; t.position.z = home + z; t.updateMatrix(); if (open !== this.open) { this.open = open; t.setDoors(open, -side); for (const [g, q, k, s] of gates) if (s == side) { g.position.z = q + k * open * .8; g.updateMatrix(); g.updateMatrixWorld(true); } } t.updateMatrixWorld(true); t.sync(); t.visible = Math.abs(z) < 88; }});
  const trains = {bl: mk(tB[0], plat.gates, -1, 12.6), br: mk(tB[1], plat.gates, 1, 12.6), ol: mk(tO[0], org.gates, -1, 0), or: mk(tO[1], org.gates, 1, 0)};
  // The ride. The train and everybody on it stay where they are; the station
  // slides away behind them and the tunnel follows. Nothing on board can lag.
  const og = SEG.orange, tunnel = buildTunnel(), statics = org.zone.group.children.filter(o => o !== tO[1] && o !== org.end), near = new THREE.Vector3(), PORTAL = og.L + 1;
  tunnel.rotation.y = -og.h; tunnel.position.set(...og.p).add(near.set(Math.cos(og.h) * 6.3, 0, Math.sin(og.h) * 6.3)); scene.add(tunnel);
  const ride = d => {
    root.position.set(-Math.sin(og.h) * d, 0, Math.cos(og.h) * d); OFF.value.copy(root.position); root.updateMatrixWorld(true);
    const t = tO[1]; t.position.z = -d; t.updateMatrix(); t.updateMatrixWorld(true); t.sync(); t.free(d > 0); org.end.visible = d <= 0; tunnel.visible = d > 0; if (d > 0) tunnel.run(d, PORTAL);
    const here = d < PORTAL + 14; if (statics.here !== here) { statics.here = here; statics.forEach(o => { o.visible = here; }); }
  };
  const led = (c, t, a, b, col = '#ff7a1c') => { const g = c.getContext('2d'); g.fillStyle = '#0c0a08'; g.fillRect(0, 0, c.width, c.height); text(g, a, 36, c.height / 2 + 4, c.height * .52, col, 'left', 700); text(g, b, c.width - 36, c.height / 2 + 4, c.height * .58, col, 'right', 700); g.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < c.height; y += 5) g.fillRect(0, y, c.width, 1.6); t.needsUpdate = true; };
  return {root, M, zones: Zs, trains, ride, tunnel, lamp: (d, s) => tunnel.lamp(d, PORTAL, s - og.s0), gateSigns: signs, tick: dt => anim.forEach(f => f(dt)), ledOrange: (a, b) => led(org.led, org.ledT, a, b), ledBlue: (a, b) => plat.led.forEach(([c, t]) => led(c, t, a, b))};
}
