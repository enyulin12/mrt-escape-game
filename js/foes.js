// The three people who come looking for you. All original characters.
import {pack} from './merge.js';
import * as THREE from 'three';
import {loadChar, clips, dress} from './chars.js';
import {canvasOf} from './looks.js';
import {Npc, recolour} from './crowd.js';
import {SEG, at, segAt, GATE} from './path.js';
import {say} from './say.js';

const PI = Math.PI, R = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const std = (color, roughness = .6, metalness = 0, x = {}) => new THREE.MeshStandardMaterial({color, roughness, metalness, ...x});
const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const put = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
const KAI = '"DFKai-SB","BiauKai","Noto Sans TC",serif', SANS = '"Noto Sans TC","Microsoft JhengHei",sans-serif';
const V = () => new THREE.Vector3(), v1 = V(), v2 = V(), v3 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();

// Garment = the body's own triangles pushed outwards, so it bends with the body.
const garment = (p, bones, off, y0, y1, mat) => {
  const m = p.meshes.find(m => m.userData.k === 'body'), g = m.geometry, sk = m.skeleton, ok = sk.bones.map(b => bones.test(b.name.replace('Bip01_', '')));
  p.root.updateMatrixWorld(true); const I = g.index, A = g.attributes, P = [], N = [], U = [], SI = [], SW = [], w = V(), n = V();
  const good = i => { let s = 0; for (let k = 0; k < 4; k++) if (ok[A.skinIndex.getComponent(i, k)]) s += A.skinWeight.getComponent(i, k); return s; }, scale = 1 / m.getWorldScale(V()).x;
  for (let t = 0; t < I.count; t += 3) {
    const id = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (id.some(i => good(i) < .5)) continue;
    const W = id.map(i => m.getVertexPosition(i, V()).applyMatrix4(m.matrixWorld)); if (W.some(q => q.y < y0 || q.y > y1)) continue;
    const back = W[1].clone().sub(W[0]).cross(W[2].clone().sub(W[0])).z < 0;
    id.forEach((i, k) => { w.fromBufferAttribute(A.position, i); n.fromBufferAttribute(A.normal, i); w.addScaledVector(n, off * scale); P.push(w.x, w.y, w.z); N.push(n.x, n.y, n.z); const q = W[k]; U.push(back ? .5 + (.3 - q.x) / 1.2 : (q.x + .3) / 1.2, (q.y - y0) / (y1 - y0)); for (let c = 0; c < 4; c++) { SI.push(A.skinIndex.getComponent(i, c)); SW.push(A.skinWeight.getComponent(i, c)); } });
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); G.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  const o = new THREE.SkinnedMesh(G, mat); o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); m.parent.add(o); o.updateMatrixWorld(true); o.bind(sk, m.bindMatrix); o.castShadow = true; o.frustumCulled = false; p.meshes.push(o); return o;
};
const headBox = p => { const b = new THREE.Box3(), w = V(); p.root.updateMatrixWorld(true); const y = p.bones.Head.getWorldPosition(V()).y; for (const m of p.meshes) { const n = m.geometry.attributes.position.count; for (let i = 0; i < n; i += 2) { m.getVertexPosition(i, w).applyMatrix4(m.matrixWorld); if (w.y > y + .03 && Math.abs(w.x) < .16) b.expandByPoint(w); } } return b; };
const wear = (p, bone, o) => { if (o.isGroup) o = pack(o); p.root.add(o); o.updateMatrixWorld(true); p.bones[bone].attach(o); (p.worn ||= []).push(o); return o; };

// Turn an arm bone so that it points from its joint towards `target` (world space).
export const aim = (bone, child, target, w) => { if (w < .01) return; bone.getWorldPosition(v1); child.getWorldPosition(v2).sub(v1).normalize(); v3.copy(target).sub(v1).normalize(); q1.setFromUnitVectors(v2, v3); q3.identity().slerp(q1, w); bone.parent.getWorldQuaternion(q2); bone.quaternion.premultiply(q2).premultiply(q3).premultiply(q2.invert()); bone.updateMatrixWorld(true); };

// Squat down to the floor: feet stay planted, knees go forward, one hand reaches for `target`.
export const crouch = (p, k, target) => {
  const B = p.bones, r = p.root, keep = n => p.kept.push([B[n], B[n].quaternion.clone()]); r.updateMatrixWorld(true);
  const feet = ['L', 'R'].map(s => { const f = B[s + '_Foot']; return [s, f.getWorldPosition(V()), f.getWorldQuaternion(new THREE.Quaternion())]; }), a = r.rotation.y, fwd = V().set(Math.sin(a), 0, Math.cos(a)), side = V().set(Math.cos(a), 0, -Math.sin(a));
  r.position.y -= .44 * k; r.updateMatrixWorld(true);
  const lean = (n, w) => { keep(n); q3.setFromAxisAngle(side, w); B[n].parent.getWorldQuaternion(q2); B[n].quaternion.premultiply(q2).premultiply(q3).premultiply(q2.invert()); B[n].updateMatrixWorld(true); };
  lean('Spine', .5 * k); lean('Spine1', .3 * k); lean('Head', -.2 * k);
  for (const [s, F, Q] of feet) {
    const T = s + '_Thigh', C = s + '_Calf', O = s + '_Foot'; [T, C, O].forEach(keep); const H = B[T].getWorldPosition(V()), K = B[C].getWorldPosition(V()), la = H.distanceTo(K), lb = K.distanceTo(B[O].getWorldPosition(V())), dir = F.clone().sub(H), d = Math.min(dir.length(), la + lb - .002); dir.normalize();
    const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x)), pole = fwd.clone().addScaledVector(dir, -fwd.dot(dir)).normalize(), knee = H.addScaledVector(dir, x).addScaledVector(pole, h);
    aim(B[T], B[C], knee, 1); aim(B[C], B[O], F, 1); B[C].getWorldQuaternion(q2); B[O].quaternion.copy(q2.invert().multiply(Q));
  }
  if (target) { keep('R_UpperArm'); keep('R_Forearm'); aim(B.R_UpperArm, B.R_Forearm, target, k); aim(B.R_Forearm, B.R_Hand, target, k); }
};

// Sit on a bench: hips on the seat, feet flat in front of it.
export const sit = (p, drop = .4) => {
  const B = p.bones, r = p.root, keep = n => p.kept.push([B[n], B[n].quaternion.clone()]), a = r.rotation.y, fwd = V().set(Math.sin(a), 0, Math.cos(a)), side = V().set(Math.cos(a), 0, -Math.sin(a)); r.updateMatrixWorld(true);
  const feet = ['L', 'R'].map(s => { const f = B[s + '_Foot']; return [s, f.getWorldPosition(V()).addScaledVector(fwd, .4), f.getWorldQuaternion(new THREE.Quaternion())]; }); r.position.y -= drop; r.updateMatrixWorld(true);
  keep('Spine'); q3.setFromAxisAngle(side, -.1); B.Spine.parent.getWorldQuaternion(q2); B.Spine.quaternion.premultiply(q2).premultiply(q3).premultiply(q2.invert()); B.Spine.updateMatrixWorld(true);
  for (const [s, F, Q] of feet) {
    const T = s + '_Thigh', C = s + '_Calf', O = s + '_Foot'; [T, C, O].forEach(keep); const H = B[T].getWorldPosition(V()), la = H.distanceTo(B[C].getWorldPosition(V())), lb = B[C].getWorldPosition(V()).distanceTo(B[O].getWorldPosition(V())), dir = F.clone().sub(H), d = Math.min(dir.length(), la + lb - .002); dir.normalize();
    const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x)), pole = fwd.clone().addScaledVector(dir, -fwd.dot(dir)); pole.y += .6; pole.addScaledVector(dir, -pole.dot(dir)).normalize(); const knee = H.addScaledVector(dir, x).addScaledVector(pole, h);
    aim(B[T], B[C], knee, 1); aim(B[C], B[O], F, 1); B[C].getWorldQuaternion(q2); B[O].quaternion.copy(q2.invert().multiply(Q));
  }
};
// Hands resting on the thighs.
export const lap = p => { const B = p.bones, a = p.root.rotation.y, f = V().set(Math.sin(a), 0, Math.cos(a)), r = V().set(Math.cos(a), 0, -Math.sin(a)); for (const [s, k] of [['L', 1], ['R', -1]]) { const T = B[s + '_Thigh'].getWorldPosition(V()).lerp(B[s + '_Calf'].getWorldPosition(V()), .62).addScaledVector(r, -k * .02); T.y += .125; hang(p, T, s, true); } };
// One hand up in a strap.
export const hang = (p, ring, s = 'R', low) => { const B = p.bones; p.kept ||= []; for (const n of ['_UpperArm', '_Forearm']) p.kept.push([B[s + n], B[s + n].quaternion.clone()]); p.root.updateMatrixWorld(true); v3.set(0, 0, 1).applyQuaternion(p.root.quaternion); const a = Math.atan2(v3.x, v3.z), S = B[s + '_UpperArm'].getWorldPosition(V()), la = S.distanceTo(B[s + '_Forearm'].getWorldPosition(V())), lb = B[s + '_Forearm'].getWorldPosition(V()).distanceTo(B[s + '_Hand'].getWorldPosition(V())), dir = ring.clone().sub(S), d = Math.min(dir.length(), la + lb - .01); dir.normalize(); const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x)), out = V().set(Math.cos(a) * (s === 'R' ? -.5 : .5) + Math.sin(a) * .5, -1, -Math.sin(a) * (s === 'R' ? -.5 : .5) + Math.cos(a) * .5); if (low) out.set(Math.cos(a) * (s === 'R' ? -.7 : .7) - Math.sin(a), -.3, -Math.sin(a) * (s === 'R' ? -.7 : .7) - Math.cos(a)); out.addScaledVector(dir, -out.dot(dir)).normalize(); aim(B[s + '_UpperArm'], B[s + '_Forearm'], S.clone().addScaledVector(dir, x).addScaledVector(out, h), 1); aim(B[s + '_Forearm'], B[s + '_Hand'], ring, 1); };

class Foe extends Npc {
  constructor(t, mats, scene, id) {
    super(t, mats); this.foe = id; this.boss = true; this.r = .26; this.vt = V(); this.kept = []; this.vs = this.vx = 0; this.say = null; this.sayT = 0; scene.add(this.root);
    const mk = (g, c, o) => { const m = new THREE.Mesh(g.rotateX(-PI / 2), new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: 2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4})); m.renderOrder = 4; m.visible = false; scene.add(m); return m; };
    this.disc = mk(new THREE.CircleGeometry(1, 48), '#ff4a36', .24); this.ring = mk(new THREE.RingGeometry(.94, 1, 56), '#ffd23e', .95); this.lane = mk(new THREE.PlaneGeometry(.62, 1).translate(0, .5, 0), '#ff4a36', .34);
  }
  spawn(o) { Object.assign(this, {live: true, vs: 0, vx: 0, cur: 0, hit: 0, step: 0, used: false, sneeze: 0, wait: 0, mode: 'boss', dir: -1, yaw: null, t: 0, ph: 'idle', pt: 0, calm: 0, face: null, on: 0, lift: 0, stop: 0, kind: null, lim: null, tag: null, anim: null, point: 0, hold: null, seen: false, aboard: false, rig: null, act: null, actAfter: null, ...o, x0: o.x}); this.root.visible = true; this.p.cur = null; this.p.mixer.stopAllAction(); this.speak(null); }
  // the mixer only rewrites bones that change, so put back what we bent last frame
  pre() { while (this.kept.length) { const [b, q] = this.kept.pop(); b.quaternion.copy(q); } }
  aim(b, c, t, w) { if (w < .01) return; const B = this.p.bones; this.kept.push([B[b], B[b].quaternion.clone()]); aim(B[b], B[c], t, w); }
  bend(b, x, y, z, w) { const o = this.p.bones[b]; if (!o) return; this.kept.push([o, o.quaternion.clone()]); o.quaternion.multiply(q1.setFromAxisAngle(v1.set(x, y, z), w)); }
  after() { }
  gone() { this.live = false; this.root.visible = false; this.disc.visible = this.ring.visible = this.lane.visible = false; this.say = null; }
  speak(t, d = 2.2) { this.say = say(t); this.sayT = d; }
  go(ph) { this.ph = ph; this.pt = 0; }
  mark(r, hot) { const o = at(this.s, this.x), d = this.disc, k = this.ring; d.visible = hot > .02; k.visible = r > 0; for (const m of [d, k]) { m.position.set(o.x, o.y + .02, o.z); m.scale.setScalar(Math.max(.01, r)); } d.material.opacity = .34 * hot; k.material.color.set(hot > .6 ? '#ff4a36' : '#ffd23e'); }
  hideMark() { this.disc.visible = this.ring.visible = this.lane.visible = false; }
}

// ---- 大動作阿姨 ------------------------------------------------------------
const floral = () => canvas(1024, 512, (g, w, h) => { g.fillStyle = '#6b1f5c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { const x = R(0, w), y = R(0, h), r = R(9, 21), c = ['#ff5a7d', '#ffb43c', '#f4e8ff', '#3fb8a8', '#ff86c8'][i % 5]; g.fillStyle = c; for (let k = 0; k < 5; k++) { const a = k * 1.257 + i; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .6, y + Math.sin(a) * r * .6, r * .52, r * .36, a, 0, 7); g.fill(); } g.fillStyle = '#fff3a8'; g.beginPath(); g.arc(x, y, r * .26, 0, 7); g.fill(); if (i % 3 == 0) { g.fillStyle = '#2f7a4a'; g.beginPath(); g.ellipse(x + r * 1.3, y, r * .6, r * .22, i, 0, 7); g.fill(); } } });
const aunt = async scene => {
  const t = await loadChar('Female_Adult_05'), n = new Foe(t, {...t.mats}, scene, 'aunt'), p = n.p; n.w = .97; n.root.scale.setScalar(1);
  garment(p, /^(Spine|Spine1|Spine2|Pelvis|[LR]_Clavicle|[LR]_UpperArm|[LR]_Forearm)$/, .011, .86, 1.5, new THREE.MeshStandardMaterial({map: tex(floral()), roughness: .75, side: 2}));
  const b = headBox(p), c = b.getCenter(V()), s = b.getSize(V()), top = b.max.y;
  const curl = new THREE.InstancedMesh(new THREE.TorusGeometry(.0165, .0085, 6, 12), std('#2c1a1c', .42), 520), d = new THREE.Object3D(); let k = 0;
  for (let i = 0; i < 1500 && k < 520; i++) { const u = R(-.35, 1), a = R(0, 2 * PI), r = Math.sqrt(1 - u * u), x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > .42 && u < .62) continue; d.position.set(c.x + x * (.098 + R(0, .014)), top - .1 + u * .108, c.z - .006 + z * (.108 + R(0, .014))); d.rotation.set(R(0, 6), R(0, 6), 0); d.scale.setScalar(R(.8, 1.25)); d.updateMatrix(); curl.setMatrixAt(k++, d.matrix); } curl.count = k; curl.frustumCulled = false; curl.castShadow = true; wear(p, 'Head', curl);
  const visor = new THREE.Group(), brim = new THREE.Mesh(new THREE.RingGeometry(.098, .215, 40, 1, PI * 1.1, PI * .8).rotateX(-PI / 2), new THREE.MeshPhysicalMaterial({color: '#2f9e6b', roughness: .1, transparent: true, opacity: .62, side: 2, clearcoat: 1})); brim.rotation.x = .45; brim.castShadow = true; visor.add(brim); const band = put(visor, new THREE.CylinderGeometry(.112, .11, .034, 40, 1, true), std('#e9f3e4', .8, 0, {side: 2}), 0, .012, 0); band.scale.z = 1.08; visor.position.set(c.x, top - .078, c.z); wear(p, 'Head', visor);
  // 茄芷袋: the red, green and blue nylon market bag
  const nylon = tex(canvas(256, 256, (g, w, h) => { const S = [['#d0243a', 34], ['#f3e9e4', 6], ['#1f5fb0', 22], ['#f3e9e4', 5], ['#1f8f5a', 26], ['#f3e9e4', 6]]; let x = 0, i = 0; while (x < w) { const [c, q] = S[i++ % S.length]; g.fillStyle = c; g.fillRect(x, 0, q, h); x += q; } g.fillStyle = 'rgba(255,255,255,.13)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 2); }));
  n.bags = [-1, 1].map(k => { let g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({map: nylon, roughness: .55}); put(g, new THREE.BoxGeometry(.3, .29, .13), m, 0, -.36, 0); for (const z of [-.05, .05]) put(g, new THREE.TorusGeometry(.085, .007, 6, 20, PI), std('#1f5fb0', .5), 0, -.215, z).scale.y = 2.2; if (k > 0) for (let i = 0; i < 4; i++) { const q = put(g, new THREE.CylinderGeometry(.012, .017, .3, 8), std(i % 2 ? '#5f9a3a' : '#dfe8cf', .8), -.09 + i * .05, -.16, 0); q.rotation.z = R(-.3, .3); } g = pack(g); n.root.add(g); return [g, p.bones[k < 0 ? 'R_Hand' : 'L_Hand']]; });
  n.beat = 0; n.idle = 'aunt'; n.walk = ['fwalk', 1.05];
  n.brain = (dt, pl, X) => {
    const ds = n.s - pl.s; if (ds < -16) { n.gone(); return [0, 0]; }
    if (!n.seen) { n.face = PI; if (ds > 7.5) return [0, 0]; n.seen = true; n.t = 1.2; X.meet('aunt', '阿姨：紅圈亮＝在揮手，等圈消失再從旁邊過'); n.speak('小姐～借問一下！', 2); X.say('小姐～借問一下！', 'a'); }
    // she strolls ahead of you and keeps strict time: .7 s warning, 1.3 s windmill, 1.3 s pause
    n.t += dt; const g = segAt(n.s), T = n.t % 3.3, warn = T < .7 ? T / .7 : 0, on = T > .7 && T < 2 ? 1 : 0; if (on && !n.on) { const l = ['我跟妳講齁！', '哎唷～這邊啦！', '那個手扶梯齁～', '蛤？在哪一邊？'][n.beat++ % 4]; n.speak(l, 1.7); if (Math.abs(ds) < 8) { X.sfx.whoosh(); X.say(l, 'a'); } } n.on = on;
    n.lift += (on - n.lift) * Math.min(1, dt * 9); n.mark(on ? 1 : warn ? .35 + warn * .65 : 0, on ? 1 : warn * .3);
    if (on && T > .85 && Math.hypot(ds, n.x - pl.x) < 1.14 && X.can()) X.smack(n, 'aunt');
    const W = g.W - .6, tx = Math.sin((n.t - 1.2) * 2 * PI / 6.6) * Math.min(W, 1.5) * .8, end = n.s > n.stay; n.face = end || T > 2.3 && ds > .6 ? PI - (n.x - pl.x) * .3 : null;
    return [end || ds > 5 ? 0 : .8, clamp((tx - n.x) * 2, -.8, .8)];
  };
  n.after = () => {
    const B = p.bones, w = n.lift, a = n.root.rotation.y, sx = Math.cos(a), sz = -Math.sin(a), fx = Math.sin(a), fz = Math.cos(a);
    if (w > .01) for (const [k, q] of [['L', 1], ['R', -1]]) { const r = n.t * 8.5 + (q > 0 ? 0 : PI), up = Math.sin(r), fw = Math.cos(r) * .7; for (const [b, c, m] of [['_UpperArm', '_Forearm', .8], ['_Forearm', '_Hand', 1.15]]) { B[k + b].getWorldPosition(n.vt); n.vt.x += sx * q + fx * fw * m; n.vt.z += sz * q + fz * fw * m; n.vt.y += up * m * .8; n.aim(k + b, k + c, n.vt, w * .95); } }
    n.bags.forEach(([g, h], i) => { h.getWorldPosition(g.position); n.root.worldToLocal(g.position); g.rotation.set(Math.sin(n.t * 7 + i) * .1 + Math.cos(n.t * 8.5 + i * PI) * .6 * w, 0, (i ? 1 : -1) * w * (.6 + Math.sin(n.t * 8.5 + i * PI) * .4)); });
  };  return n;
};

// ---- 宮廟背心阿伯 ----------------------------------------------------------
const vestTex = () => canvas(1024, 1024, (g, w, h) => {
  g.fillStyle = '#c4161f'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(R(0, w), R(0, h), 2, 2); }
  const X = m => (m + .3) / 1.2 * w, cx = X(0), bx = w * .5 + .3 / 1.2 * w; g.textAlign = 'center'; g.textBaseline = 'middle'; const Y = '#ffd21f';
  // front: open placket with yellow piping, two rows of characters
  g.clearRect(cx - 34, 0, 68, h); g.fillStyle = Y; g.fillRect(cx - 48, 0, 15, h); g.fillRect(cx + 33, 0, 15, h); g.font = `900 58px ${KAI}`; '大吉宮'.split('').forEach((c, i) => g.fillText(c, cx + 104, h * .3 + i * 66)); '平安'.split('').forEach((c, i) => g.fillText(c, cx - 104, h * .33 + i * 66)); for (const s of [-1, 1]) { g.strokeStyle = Y; g.lineWidth = 6; g.strokeRect(cx + s * 108 - 52, h * .62, 104, 140); }
  // back: temple name in an arc, emblem, group name
  g.save(); g.translate(bx, h * .45); g.font = `900 104px ${KAI}`; ['大', '吉', '宮'].forEach((c, i) => { g.save(); g.rotate((i - 1) * .52); g.fillText(c, 0, -166); g.restore(); }); g.strokeStyle = Y; g.lineWidth = 9; g.beginPath(); g.arc(0, 12, 82, 0, 7); g.stroke(); g.fillStyle = Y; g.beginPath(); g.arc(0, 12, 66, 0, 7); g.fill(); g.fillStyle = '#c4161f'; g.font = `900 92px ${KAI}`; g.fillText('福', 0, 18); g.fillStyle = Y; g.font = `900 70px ${KAI}`; g.fillText('進香團', 0, 168); g.font = `900 34px ${SANS}`; g.fillText('新生里　贊助', 0, 232); g.restore();
  g.fillStyle = Y; g.fillRect(0, h - 146, cx - 34, 14); g.fillRect(cx + 34, h - 146, w - cx - 34, 14); g.clearRect(0, h - 118, w, 118);
});
const uncle = async scene => {
  const t = await loadChar('Male_Adult_14'), hd = canvasOf(t.mats.head.map), g = hd.getContext('2d'), s = hd.width, im = g.getImageData(0, 0, s, s), a = im.data;
  for (let i = 0; i < a.length; i += 4) { const y = (i / 4 / s | 0) / s, l = (a[i] + a[i + 1] + a[i + 2]) / 3; if (y < .62 && l < 118) { const v = 96 + l * .85; a[i] = v; a[i + 1] = v * .99; a[i + 2] = v * .96; } } g.putImageData(im, 0, 0);
  const red = (x, y, rx, ry, al) => { g.save(); g.globalAlpha = al; g.globalCompositeOperation = 'multiply'; g.filter = `blur(${s * .018}px)`; g.fillStyle = '#f0605a'; g.beginPath(); g.ellipse(x * s, y * s, rx * s, ry * s, 0, 0, 7); g.fill(); g.restore(); }; red(.41, .355, .055, .04, .36); red(.59, .355, .055, .04, .36); red(.5, .335, .024, .036, .42); red(.5, .2, .1, .03, .12);
  const n = new Foe(t, {...t.mats, head: Object.assign(t.mats.head.clone(), {map: tex(hd), roughness: .38})}, scene, 'uncle'), p = n.p;
  garment(p, /^(Spine|Spine1|Spine2|Pelvis|Neck|[LR]_Clavicle)$/, .017, .84, 1.56, new THREE.MeshStandardMaterial({map: tex(vestTex()), roughness: .55, side: 2, alphaTest: .5}));
  let bot = new THREE.Group(); put(bot, new THREE.CylinderGeometry(.034, .034, .17, 20), new THREE.MeshPhysicalMaterial({color: '#3c6b35', roughness: .1, clearcoat: 1}), 0, 0, 0); put(bot, new THREE.CylinderGeometry(.013, .032, .06, 20), std('#3c6b35', .1), 0, .115, 0); put(bot, new THREE.CylinderGeometry(.013, .013, .05, 14), std('#3c6b35', .1), 0, .165, 0); put(bot, new THREE.CylinderGeometry(.0345, .0345, .08, 20), new THREE.MeshStandardMaterial({map: tex(canvas(256, 80, (g, w, h) => { g.fillStyle = '#f6efe0'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4161f'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10); g.font = `900 40px ${KAI}`; g.textAlign = 'center'; for (const x of [.25, .75]) g.fillText('米酒', w * x, 54); }))}), 0, -.02, 0); bot = pack(bot); n.root.add(bot);
  n.idle = 'drunkidle'; n.walk = ['drunkwalk', .82];
  n.brain = (dt, pl, X) => {
    n.t += dt; n.pt += dt; const ds = n.s - pl.s, W = segAt(n.s).W - .5; if (ds < -14) { n.gone(); return [0, 0]; } if (n.calm > 0) n.calm -= dt;
    if (!n.seen && ds < 9) { n.seen = true; X.meet('uncle', '阿伯走 S 形，紅色地線亮了就往旁邊閃'); n.speak('嗝…小姐，乾一杯啦', 2.6); X.say('嗝…小姐，乾一杯啦', 'u'); }
    if (n.ph === 'idle') { n.lane.visible = false; if (ds < 3.6 && ds > 1.2 && n.pt > 1.2) { n.go('tell'); n.aimx = clamp(pl.x + pl.vx * .25, -W, W); n.froms = n.s; n.fromx = n.x; n.speak('來～喔～', 1); X.say('來～喔～', 'u'); X.sfx.whoosh(); } else return [ds > 8 || n.s < n.stay ? 0 : -.8, Math.cos(n.t * 2 * PI / 4) * 1.5 + (clamp(pl.x, -W, W) * .6 - n.x) * .5]; }
    if (n.ph === 'tell') { // the floor shows exactly where he will fall
      const o = {...at(n.s, n.x)}, q = at(n.s - 2.6, n.aimx); n.lane.visible = true; n.lane.position.set(o.x, o.y + .025, o.z); n.lane.rotation.y = Math.atan2(-(q.x - o.x), -(q.z - o.z)); n.lane.scale.z = Math.hypot(q.x - o.x, q.z - o.z); n.lane.material.opacity = .2 + .3 * Math.abs(Math.sin(n.pt * 14)); if (n.pt > .75) { n.go('dash'); n.dx = n.aimx - n.x; } return [0, 0]; }
    if (n.ph === 'dash') { if (Math.hypot(ds, n.x - pl.x) < .56 && X.can()) { X.smack(n, 'uncle'); n.go('rest'); } if (n.pt > .72) n.go('rest'); return [-3.6, n.dx / .72]; }
    if (n.ph === 'rest') { n.lane.visible = false; if (n.pt > 2) n.go('idle'); return [0, 0]; }
    return [0, 0];
  };
  n.after = () => { const B = p.bones, h = B.R_Hand, w = n.ph === 'tell' ? Math.min(1, n.pt * 5) : n.ph === 'dash' ? 1 : 0, a = n.root.rotation.y, fx = Math.sin(a), fz = Math.cos(a); if (w) for (const [k, q] of [['L', 1], ['R', -1]]) { B[k + '_UpperArm'].getWorldPosition(n.vt); n.vt.x += fx + Math.cos(a) * q * .3; n.vt.z += fz - Math.sin(a) * q * .3; n.vt.y += .1; n.aim(k + '_UpperArm', k + '_Forearm', n.vt, w * .85); } h.getWorldPosition(bot.position); (B.R_Finger2 || h).getWorldPosition(v1); bot.position.lerp(v1, .9); n.root.worldToLocal(bot.position); bot.position.z += .03; bot.rotation.set(Math.sin(n.t * 2) * .25, 0, Math.cos(n.t * 1.7) * .25); };
  return n;
};

// ---- 「妳是不是我妹妹」 ----------------------------------------------------
// His lines run in order, whatever happens in between. '@' is your own answer. After the last one he starts again at LOOP.
export const ASK = ['欸，妳是不是認識我？', '@不認識。', '那妳為什麼像我的妹妹？', '那妳為什麼會像我的妹妹？', '那妳為什麼會像我的妹妹，出現在我的生命中？', '@我真的不認識你啦。', '妳是不是我妹妹？', '@不是。', '不是？那妳為什麼長得這麼像？', '妳轉過來，我再看一次。', '妳真的不是我妹妹？'], LOOP = 2;
const brother = async scene => {
  const t = await loadChar('Male_Adult_09'), S = t.mats.body.map.image.width / 1024;
  // white tee: lift the dark cloth to white and keep its folds; paint out print and tattoo
  const bc = canvasOf(t.mats.body.map), g = bc.getContext('2d', {willReadFrequently: true}); g.drawImage(bc, 150 * S, 740 * S, 50 * S, 115 * S, 88 * S, 740 * S, 50 * S, 115 * S); g.drawImage(bc, 380 * S, 545 * S, 70 * S, 180 * S, 440 * S, 545 * S, 155 * S, 180 * S); g.drawImage(bc, 440 * S, 780 * S, 90 * S, 76 * S, 540 * S, 780 * S, 100 * S, 76 * S);
  for (const [x, y, w, h] of [[326, 30, 372, 885], [0, 445, 318, 160], [706, 445, 318, 160]]) { const d = g.getImageData(x * S, y * S, w * S, h * S), a = d.data; for (let i = 0; i < a.length; i += 4) { const l = (a[i] + a[i + 1] + a[i + 2]) / 3; if (l > 82 || a[i] > a[i + 2] + 22) continue; const v = clamp(176 + (l - 22) * 2.5, 150, 243); a[i] = v; a[i + 1] = v * .992; a[i + 2] = v * .975; } g.putImageData(d, x * S, y * S); }
  // cropped hair and a bit of stubble
  const hc = canvasOf(t.mats.head.map), q = hc.getContext('2d', {willReadFrequently: true}), H = hc.width / 1024, im = q.getImageData(0, 0, 1024 * H, 560 * H), a = im.data;
  for (let i = 0; i < a.length; i += 4) { const l = (a[i] + a[i + 1] + a[i + 2]) / 3, x = i / 4 % im.width / H, y = (i / 4 / im.width | 0) / H, face = x > 385 && x < 640 && y > 190 || x > 205 && x < 290 && y > 300 || x > 735 && x < 825 && y > 300; if (l < 92 && !face) { const v = 20 + l * .16 + Math.random() * 17; a[i] = v * 1.05; a[i + 1] = v; a[i + 2] = v * .97; } } q.putImageData(im, 0, 0);
  q.lineCap = 'round'; for (let i = 0; i < 5200; i++) { const x = 512 + (R(-1, 1) + R(-1, 1)) * 74, y = R(376, 486), lip = Math.abs(x - 512) < 58 && y > 392 && y < 440, beard = y < 393 ? Math.abs(x - 512) < 56 : y > 436 || Math.abs(x - 512) > 60; if (lip || !beard) continue; q.strokeStyle = `rgba(34,27,25,${y < 393 ? .42 : .25})`; q.lineWidth = R(.7, 1.3) * H; q.beginPath(); q.moveTo(x * H, y * H); q.lineTo((x + R(-1.4, 1.4)) * H, (y + R(1, 3.6)) * H); q.stroke(); }
  const n = new Foe(t, {...t.mats, body: Object.assign(t.mats.body.clone(), {map: tex(bc)}), head: Object.assign(t.mats.head.clone(), {map: tex(hc), roughness: .6})}, scene, 'brother'), p = n.p;
  // the ponytail of the base model goes
  for (const m of p.meshes) { if (m.userData.k === 'opacity') { m.visible = false; continue; } if (m.userData.k !== 'head') continue; const G = m.geometry.clone(), U = G.attributes.uv, I = G.index, keep = []; for (let i = 0; i < I.count; i += 3) { if ([0, 1, 2].some(j => { const k = I.getX(i + j); return U.getX(k) > .5 && U.getY(k) < .385 && U.getX(k) + (.385 - U.getY(k)) * .75 > .66; })) continue; keep.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); } G.setIndex(keep); G.clearGroups(); m.geometry = G; }
  { const b = headBox(p), c = b.getCenter(V()), k = new THREE.Mesh(new THREE.SphereGeometry(.062, 20, 14), std('#1d1918', .85)); k.scale.set(1, 1.1, .8); k.position.set(c.x, b.max.y - .125, b.min.z + .062); wear(p, 'Head', k); }
  n.tint = '#f29ab8'; n.prop('backpack'); if (n.label) n.label.visible = false; n.kind = null;
  garment(p, /^(Spine|Spine1|Spine2|[LR]_Clavicle|[LR]_UpperArm)$/, .013, 1.1, 1.62, new THREE.MeshStandardMaterial({map: tex(canvas(1024, 512, (c, w, h) => { for (const m of [-.115, .115]) { const x = (m + .3) / 1.2 * w; c.fillStyle = '#e887a9'; c.fillRect(x - 21, 0, 42, h); c.fillStyle = '#c9638a'; c.fillRect(x - 21, 0, 4, h); c.fillRect(x + 17, 0, 4, h); } })), roughness: .8, side: 2, alphaTest: .5}));
  n.askN = 0; n.idle = 'midle'; n.walk = ['mfast', 1.5]; n.runner = ['run', 2.77];
  const ask = X => { const i = n.askN; n.askN = i + 1 < ASK.length ? i + 1 : LOOP; const l = ASK[i]; if (l[0] === '@') { n.speak(null); n.q = Math.max(1.5, X.reply(l.slice(1)) + .3); return; } n.q = 1.2 + l.length * .17; n.q = Math.max(n.q, X.say(l, 'b', 3) + .35); n.speak(l, n.q); }, to = s => clamp(s, -3.4, 3.4);
  n.brain = (dt, pl, X) => {
    if (n.act) return n.act(dt); n.t += dt; n.pt += dt; n.q = (n.q || 0) - dt; const P = n.ph; if (P === 'train') { n.point += (1 - n.point) * Math.min(1, dt * 3); return [0, 0]; }
    const ds = n.s - pl.s, dx = pl.x - n.x; n.face = P === 'idle' ? PI : Math.atan2(dx, -ds); const want = P === 'rush' || P === 'block' || P === 'chase' || P === 'held' ? 1 : 0; n.point += (want - n.point) * Math.min(1, dt * 8);
    if (P === 'idle') { if (ds < 7.5) { n.go('rush'); if (!n.seen) { n.seen = true; X.meet('brother', '他會跟著妳左右擋。先晃一邊，再切另一邊'); } if (n.q < 0 || !n.askN) ask(X); } return [0, 0]; }
    if (P === 'rush') { const gs = pl.s + 1.9 - n.s; if (Math.hypot(gs, dx) < .55 || n.pt > 2.5) n.go('block'); return [to(gs * 4), to(dx * 3)]; }
    if (P === 'block') { if (ds > 9) { n.go('idle'); return [0, 0]; } if (n.q < 0) ask(X); if (ds < -.35) { n.go('chase'); } if (Math.hypot(ds, dx) < .74 && X.can()) X.grab(n); return [clamp((pl.s + 1.25 - n.s) * 2, -1, 1.45), clamp(dx * 3.2, -1.4, 1.4)]; }
    if (P === 'chase') { if (n.q < 0) ask(X); if (Math.hypot(ds, dx) < .7 && X.can()) X.grab(n); if (n.pt > 6 || ds < -8 || segAt(pl.s).drop && ds < -1) { n.speak('好像…不是', 1.8); X.say('好像…不是', 'b', 3); n.go('done'); } return [to((pl.s - n.s) * 3) * .78, to(dx * 2) * .6]; }
    if (P === 'held') { if (n.q < 0) ask(X); return [clamp(pl.s + .64 - n.s, -.5, .5) * 5, clamp(dx, -.5, .5) * 5]; }
    if (P === 'stun') { if (n.pt > 2.4) { n.go(n.once ? 'done' : 'chase'); n.once = true; n.q = Math.min(n.q, .4); } return [0, 0]; }
    if (ds < -12) n.gone(); return [0, 0];
  };
  n.after = () => { // the point: arm out, index finger out, the other fingers curled
    if (n.actAfter) n.actAfter(); const w = n.point; if (w < .02) return; const a = n.root.rotation.y, B = p.bones, T = V(); if (n.star) { n.star.getWorldPosition(T); T.y -= n.ph === 'held' ? .32 : .04; } else { B.R_UpperArm.getWorldPosition(T); T.x += Math.sin(a) * 2; T.z += Math.cos(a) * 2; }
    n.aim('R_UpperArm', 'R_Forearm', T, w); n.aim('R_Forearm', 'R_Hand', T, w); n.aim('R_Hand', 'R_Finger1', T, w); if (n.ph !== 'held') for (const f of [2, 3, 4]) for (const k of ['', '1', '2']) n.bend('R_Finger' + f + k, 0, 0, 1, n.curl * w);
  }; n.curl = -1.3;
  return n;
};
// ---- 亂竄小朋友 ------------------------------------------------------------
// Two children playing tag on one side of the hall. They stay on their patch and
// swerve when you come close, so the other side is always free.
const kid = async (scene, name, lag, cap, bag) => {
  const t = await loadChar(name), n = new Foe(t, {...t.mats}, scene, 'kids'), p = n.p, hip = p.root.getObjectByName('Bip01'), k = hip.position.length() / 91, id = '_' + name; n.r = .15; n.kidK = k;
  for (const c of ['run', 'fidle', 'fwalk']) clips[c + id] ||= new THREE.AnimationClip(c + id, clips[c].duration, clips[c].tracks.map(q => { if (!/position$/.test(q.name)) return q; const w = q.clone(); w.values = w.values.map(v => v * k); return w; }));
  n.idle = 'fidle' + id; n.walk = ['fwalk' + id, 1.21 * k * .86]; n.runner = ['run' + id, 2.6 * k * .86];
  // yellow school cap and a satchel
  const b = headBox(p), o = b.getCenter(V()), s = b.getSize(V()), hat = new THREE.Group(), m = std(cap, .8, 0, {side: 2}); put(hat, new THREE.SphereGeometry(1, 28, 14, 0, PI * 2, 0, PI * .5), m).scale.set(s.x * .57, s.y * .52, s.z * .57); const brim = put(hat, new THREE.CylinderGeometry(1, 1, .008, 32), m, 0, .004, s.z * .2); brim.scale.set(s.x * .5, 1, s.z * .58); hat.position.set(o.x, b.max.y - s.y * .43, o.z); wear(p, 'Head', hat);
  n.tint = bag; n.prop('backpack'); n.props.backpack.scale.multiplyScalar(.74); if (n.label) n.label.visible = false; n.kind = null; n.root.scale.setScalar(.86);
  const LINE = lag ? ['等我啦！', '抓到你了！', '不要跑！'] : ['來抓我啊！', '哈哈哈，抓不到！', '借過借過～']; n.beat = 0;
  n.brain = (dt, pl, X) => {
    const [a, b] = n.zone, ds = n.s - pl.s; n.t += dt; n.pt += dt; n.q = (n.q ?? 1.5 + lag * 2) - dt; if (ds < -16) { n.gone(); return [0, 0]; }
    if (!n.seen && ds < 7) { n.seen = true; if (!lag) { X.meet('kids', '小朋友在一邊玩鬼抓人，走另一邊就過得去'); X.say('弟弟！妹妹！不要用跑的！', 'a', 1); } }
    if (n.ph === 'oops') { n.hideMark(); if (n.pt > 1.1) n.go('idle'); return [0, 0]; }
    if (n.q < 0 && Math.abs(ds) < 8) { n.q = R(3.4, 5); const l = LINE[n.beat++ % 3]; n.speak(l, 1.5); X.kid(l, lag ? .95 : 1.08, (n.x - pl.x) * .4); }
    const th = n.t * .95 - lag * .7, ts = clamp(n.cs + Math.sin(th * 2) * 1.2, a, b), tx = n.cx + Math.sin(th) * n.wide, gap = Math.hypot(ds, n.x - pl.x); let vs = (ts - n.s) * 4, vx = (tx - n.x) * 4;
    for (const m of X.live()) { if (m === n || m.boss) continue; const e = n.s - m.s, d = n.x - m.x, r = Math.hypot(e, d); if (r < .55 && r > .01) { const w = (.55 - r) * 9; vs += e / r * w; vx += d / r * w; } }
    if (gap < 1.3 && gap > .01) { const w = (1.3 - gap) * 7; vs += ds / gap * w; vx += (n.x - pl.x) / gap * w; }
    const v = Math.hypot(vs, vx), lim = Math.min(1, 2.3 / Math.max(.01, v)); n.mark(Math.abs(ds) < 5 ? .34 : 0, 0);
    if (gap < .34 && !n.done && X.can()) { n.done = true; X.smack(n, 'kids'); n.go('oops'); }
    return [vs * lim, vx * lim];
  };
  return n;
};
const release = (F, s, a, b, cx, wide) => F.kids.forEach((k, i) => k.spawn({s: s + i * .8, x: cx + (i ? -.5 : .5), zone: [a, b], cs: s, cx, wide, q: undefined, seen: false, done: false}));
export const FOES = {kids: '亂竄小朋友',aunt: '大動作阿姨', uncle: '進香團阿伯', brother: '妳是不是我妹妹'};
export const makeFoes = async scene => { const [a, u, b, k, l] = await Promise.all([aunt(scene), uncle(scene), brother(scene), kid(scene, 'Male_Child_01', 0, '#f6c21c', '#2f6fc4'), kid(scene, 'Female_Child_01', 1, '#f6c21c', '#e0567f')]); const F = {aunt: a, uncle: u, brother: b, kids: [k, l], all: [a, u, b, k, l]}; F.all.forEach(f => { dress(f.root, f.p.light); f.gone(); }); return F; };
// Where they wait. Harder outfits meet them again on the orange line.
export const placeFoes = (C, F, hard) => {
  F.brother.askN = 0; F.brother.q = 0;
  C.on(SEG.esc1.s0 + 8, () => F.aunt.spawn({s: SEG.hall.s0 + 7.5, x: 0, stay: SEG.hall.s1 - 1.2}));
  C.on(SEG.hall.s0 + 3, () => F.uncle.spawn({s: SEG.conc.s0 + 22.5, x: .4, stay: GATE + 3}));
  C.on(SEG.hall.s0 + 2, () => release(F, SEG.conc.s0 + 4, SEG.conc.s0 + 2.4, GATE - 3, Math.random() < .5 ? -1.9 : 1.9, 1.1));
  C.on(SEG.esc2.s0 + 2, () => F.brother.spawn({s: SEG.blue.s0 + 13.5, x: 2.6, star: C.starHead, once: false}));
  if (hard > 1) C.on(SEG.blue.s0 + 24, () => F.aunt.spawn({s: SEG.pass.s0 + 2, x: 0, stay: SEG.pass.s1 - 1}));
  if (hard > 1.3) C.on(SEG.stair.s0 + 5, () => F.uncle.spawn({s: SEG.orange.s0 + 9.5, x: 1.6, stay: SEG.orange.s0 + 1}));
};
