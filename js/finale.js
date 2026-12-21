// The three endings on the train. A good score dances and knocks him down the carriage,
// a middling one scrolls on the phone, a poor one is held by the arm and cannot get away.
import * as THREE from 'three';
import {aim} from './foes.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const keep = (p, n) => (p.kept ||= []).push([p.bones[n], p.bones[n].quaternion.clone()]);
// turn a bone about an axis of the world
const turn = (p, n, axis, w) => { const b = p.bones[n]; if (!b || Math.abs(w) < .001) return; keep(p, n); q3.setFromAxisAngle(axis, w); b.parent.getWorldQuaternion(q2); b.quaternion.premultiply(q2).premultiply(q3).premultiply(q2.invert()); b.updateMatrixWorld(true); };
// two-bone reach: shoulder, elbow, wrist, or hip, knee, ankle
const limb = (p, a, b, c, T, pole) => {
  const B = p.bones; keep(p, a); keep(p, b); const S = B[a].getWorldPosition(V()), M = B[b].getWorldPosition(V()), E = B[c].getWorldPosition(V()), la = S.distanceTo(M), lb = M.distanceTo(E), dir = T.clone().sub(S), d = clamp(dir.length(), .14, la + lb - .004); dir.normalize();
  const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x)), o = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize(), end = S.clone().addScaledVector(dir, d);
  aim(B[a], B[b], S.addScaledVector(dir, x).addScaledVector(o, h), 1); aim(B[b], B[c], end, 1);
};
const axes = p => { const f = V(0, 0, 1).applyQuaternion(p.root.quaternion).setY(0).normalize(); return [f, V(f.z, 0, -f.x)]; }; // forwards, and to the person's own left

// A pose in numbers. Hands are [left, up, forwards] from the spot between the feet, in metres.
const REST = {hx: 0, hz: 0, drop: 0, roll: 0, lean: 0, chest: 0, twist: 0, nod: 0, tilt: 0, look: 0, open: .15, st: .11, Lx: .24, Ly: .86, Lz: .06, Rx: -.24, Ry: .86, Rz: .06};
const strike = (p, P, w) => {
  const r = p.root, B = p.bones; p.kept ||= []; r.updateMatrixWorld(true); const [f, u] = axes(p), o = r.position.clone(), k = (B.L_UpperArm.getWorldPosition(V()).y - o.y) / 1.36;
  const feet = [['L', 1], ['R', -1]].map(([s, e]) => { const F = B[s + '_Foot'], at = F.getWorldPosition(V()), to = o.clone().addScaledVector(u, e * P.st).setY(at.y); return [s, e, at.lerp(to, w), F.getWorldQuaternion(new THREE.Quaternion())]; });
  const hands = [['L', 1], ['R', -1]].map(([s, e]) => [s, e, B[s + '_Hand'].getWorldPosition(V()).lerp(o.clone().addScaledVector(u, P[s + 'x']).addScaledVector(f, P[s + 'z']).setY(o.y + P[s + 'y'] * k), w)]);
  r.position.addScaledVector(u, P.hx * w).addScaledVector(f, P.hz * w).y -= P.drop * k * w; r.updateMatrixWorld(true);
  turn(p, 'Spine', u, P.lean * w); turn(p, 'Spine', f, P.roll * w); turn(p, 'Spine1', f, -P.roll * 1.55 * w); turn(p, 'Spine1', u, P.chest * w); turn(p, 'Spine2', UP, P.twist * w);
  turn(p, 'Head', u, P.nod * w); turn(p, 'Head', f, P.tilt * w); turn(p, 'Head', UP, P.look * w);
  for (const [s, e, T, Q] of feet) { limb(p, s + '_Thigh', s + '_Calf', s + '_Foot', T, f.clone().addScaledVector(u, e * P.open)); keep(p, s + '_Foot'); B[s + '_Calf'].getWorldQuaternion(q2); B[s + '_Foot'].quaternion.copy(q2.invert().multiply(Q)); B[s + '_Foot'].updateMatrixWorld(true); }
  for (const [s, e, T] of hands) limb(p, s + '_UpperArm', s + '_Forearm', s + '_Hand', T, u.clone().multiplyScalar(e).addScaledVector(f, -.45).addScaledVector(UP, -.35));
};

// ---- the dance: four steps of eight beats, in time with the music
const snap = b => { const s = Math.sin(b * PI); return Math.sign(s) * Math.pow(Math.abs(s), .55); };
const STEPS = [
  b => { const s = snap(b); return {hx: .105 * s, roll: .17 * s, drop: .06 + .035 * Math.cos(b * 2 * PI), open: .3, st: .15, tilt: -.14 * s, twist: .12 * s, Lx: .24 + .17 * s, Ly: 1.9, Lz: .12, Rx: -.24 + .17 * s, Ry: 1.9, Rz: .12}; },
  b => { const c = b % 4, d = ease(c / 1.3) * (1 - ease((c - 2.4) / 1.3)), s = Math.sin(b * 2 * PI); return {hx: .05 * s, hz: -.1 * d, drop: .05 + .39 * d + .03 * d * s, roll: .05 * s, lean: .42 * d - .1 * Math.sin(clamp((c - 2.6) / 1.4, 0, 1) * PI), chest: -.12 * d, nod: -.3 * d, open: .3 + .75 * d, st: .15 + .07 * d, Lx: .2 + .1 * d, Ly: 1.02 - .4 * d, Lz: .14 + .2 * d, Rx: -.2 - .1 * d, Ry: 1.02 - .4 * d, Rz: .14 + .2 * d}; },
  b => { const s = snap(b), m = b % 8 < 4 ? 1 : -1, up = s * m > 0 ? 1 : 0, P = {hx: .12 * s, roll: .19 * s, drop: .07, open: .35, st: .16, twist: m * (up ? -.25 : .3), look: m * (up ? -.35 : .2), nod: up ? -.12 : .08}, hip = [.27, .99, -.02], pt = up ? [.52, 1.88, .2] : [-.2, .84, .34], [L, R] = m > 0 ? [hip, pt] : [pt, hip]; [P.Lx, P.Ly, P.Lz] = L; [P.Rx, P.Ry, P.Rz] = R; P.Rx *= -1; return P; },
  b => { const s = Math.sin(b * PI), c = Math.cos(b * PI); return {hx: .07 * c, hz: .04 * s, roll: .09 * c, drop: .09 + .05 * s, lean: .12 * s, chest: -.2 * s, nod: .14 * s, open: .3, st: .15, tilt: .08 * c, Lx: .6, Ly: 1.38 + .24 * s, Lz: .1, Rx: -.6, Ry: 1.38 - .24 * s, Rz: .1}; }
];
const ORDER = [0, 1, 2, 3, 0, 1, 3, 2];

const phoneMesh = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(.07, .14, .009), new THREE.MeshStandardMaterial({color: '#f1ede4', roughness: .35}))); const s = new THREE.Mesh(new THREE.PlaneGeometry(.062, .128), new THREE.MeshBasicMaterial({color: '#bfe0ff'})); s.position.z = .0052; g.add(s); g.visible = false; return g; };
const N = 80, COL = ['#ffd23e', '#ff5ca8', '#7cc0ff', '#5fd08a', '#f59a1b', '#ffffff'];

export class Finale {
  constructor(scene) {
    this.scene = scene; this.tier = 0; this.phone = phoneMesh(); scene.add(this.phone); this.P = {...REST};
    const c = this.paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(.028, .045), new THREE.MeshBasicMaterial({side: 2, toneMapped: false}), N), k = new THREE.Color(); c.frustumCulled = false; for (let i = 0; i < N; i++) { c.setMatrixAt(i, new THREE.Matrix4()); c.setColorAt(i, k.set(COL[i % 6])); } c.visible = false; scene.add(c); this.bits = Array.from({length: N}, () => [0, 0, 0, 0, 0]);
  }
  // o: star, bro, sg (which way the camera is), v (view), sfx, say(text) her line, him(text) his line, cheer(text), pow(), calm
  start(tier, o) {
    Object.assign(this, o); this.tier = tier; this.t = 0; this.w = 0; this.beat = 0; this.P = {...REST}; this.hit = 0; this.hot = 0; this.spun = 0; const b = this.bro, st = this.star.p.root.position, [, u] = axes(this.star.p), B = b.root.position; this.side = Math.sign(b.x - this.at[1]) || 1; this.lr = Math.sign((B.x - st.x) * u.x + (B.z - st.z) * u.z) || 1; this.near = this.lr > 0 ? 'L' : 'R'; this.pull = 0; this.glow = 0; this.was = -1;
    this.sunC ||= o.v.sun.color.clone(); this.hemC ||= o.v.hemi.color.clone();
    this.home = [b.s, b.x]; b.act = null; b.actAfter = null; this.ev = {
      3: [[.4, () => o.say('看我的！')], [3.4, () => o.him('妳…是不是我妹妹？')], [5.6, () => o.say('讓開！')], [6.3, () => this.swing()], [8.4, () => o.cheer('好會跳喔！')], [11, () => o.him('原來…妳不是我妹妹…')], [15, () => o.cheer('再來一個！')]],
      2: [[.3, () => o.say('呼…好狼狽。')], [5.2, () => o.say('嗯…做得還不錯嘛。')], [8.4, () => o.him('那妳為什麼像我的妹妹？')], [11.6, () => o.say('不認識。')]],
      1: [[.1, () => this.seize()], [.7, () => o.him('妳就是我妹妹！')], [2.8, () => o.say('放開我啦！')], [4.9, () => o.him('不要走嘛！')], [7.2, () => o.say('救命啊…')], [10.5, () => o.him('那妳為什麼會像我的妹妹，出現在我的生命中？')], [16, () => o.say('我真的不認識你啦。')]]
    }[tier]; if (tier === 3) { o.sfx.party(); this.toss(st); } if (tier === 1) o.sfx.cloth();
  }
  stop() {
    if (this.sunC && this.v) { this.v.sun.color.copy(this.sunC); this.v.hemi.color.copy(this.hemC); } if (this.bro) { this.bro.act = this.bro.actAfter = null; if (this.bro.shadow) this.bro.shadow.visible = true; }
    this.tier = 0; this.phone.visible = this.paper.visible = false;
  }
  toss(st) { if (this.calm) return; this.paper.visible = true; this.floor = st.y; for (const b of this.bits) { b[0] = st.x + (Math.random() - .5) * 2; b[1] = st.y + .5 + Math.random() * 1.7; b[2] = st.z + (Math.random() - .5) * 5; b[3] = Math.random() * 6; b[4] = .35 + Math.random() * .4; } }
  // she spins, her arm catches him, he leaves
  swing() {
    this.spun = .62; this.spin(); this.sfx.whoosh(); const b = this.bro, sg = this.sg, s0 = b.s, x0 = b.x, cx = this.cx; let t = -.24, hit = false, down = false; b.point = 0;
    b.act = dt => {
      t += dt; if (t < 0) return [0, 0]; if (!hit) { hit = true; this.hit = 1; this.sfx.punch(); this.pow(); this.him('啊～～～'); }
      const k = clamp(t / 1.6, 0, 1), far = 6.2 * (1 - (1 - k) * (1 - k)); b.s = s0 - sg * far; b.x = x0 + (cx + sg * .24 - x0) * ease(k * 3); b.vs = b.vx = 0; if (k >= .86 && !down) { down = true; this.sfx.bump(); } return [0, 0];
    };
    b.actAfter = () => { // flat on his back, turning like a drill, then sliding to a stop
      if (t < 0) return; const k = clamp(t / 1.6, 0, 1), r = b.root; r.position.y += .17 + 1.05 * Math.sin(Math.min(1, k * 1.12) * PI) * (1 - k * .25) + .25 * (1 - ease(k * 2)) * k; r.rotateX(-PI / 2 * ease(k * 3.2)); r.rotateY(ease(k) * PI * 4); b.shadow.visible = false; r.updateMatrixWorld(true);
      const p = b.p, w = 1 - ease((t - 1.7) / .5); if (w > .02) { const f = V(0, 0, 1).applyQuaternion(r.quaternion), u = V(0, 1, 0).applyQuaternion(r.quaternion); for (const [s, e] of [['L', 1], ['R', -1]]) { const S = p.bones[s + '_UpperArm'].getWorldPosition(V()), T = S.clone().addScaledVector(f, .4).addScaledVector(u, .35 + .2 * Math.sin(t * 21 + e)); b.aim(s + '_UpperArm', s + '_Forearm', T, w); b.aim(s + '_Forearm', s + '_Hand', T.addScaledVector(f, .4), w); b.bend(s + '_Thigh', 0, 0, 1, .45 * Math.sin(t * 17 + e * 1.5) * w); } }
    };
  }
  // he steps beside her and takes her arm with both hands
  seize() {
    const b = this.bro, st = this.star.p, sg = this.sg; b.act = dt => { const S = this.at[0] - sg * .3, X = this.at[1] + this.side * .52; b.face = Math.atan2(this.at[1] - b.x, this.at[0] - b.s); b.point = 0; return [clamp((S - b.s) * 5, -1.6, 1.6), clamp((X - b.x) * 5, -1.6, 1.6)]; };
    b.actAfter = () => {
      const p = b.p, k = ease((this.t - .5) / .5); if (k < .02) return; const [f, u] = axes(p), H = st.bones[this.near + '_Hand'].getWorldPosition(V()), E = st.bones[this.near + '_Forearm'].getWorldPosition(V()); turn(p, 'Spine', f.clone().cross(UP).negate(), -.13 * k - .05 * this.pull);
      for (const [s, m] of [['L', .25], ['R', .6]]) { const T = p.bones[s + '_Hand'].getWorldPosition(V()).lerp(H.clone().lerp(E, m), k); limb(p, s + '_UpperArm', s + '_Forearm', s + '_Hand', T, u.clone().multiplyScalar(s === 'L' ? .7 : -.7).addScaledVector(UP, -1)); }
    };
  }
  // called once a frame after her animation has run
  pose(dt) {
    if (!this.tier) return 0; const p = this.star.p, F = this.star.F, T = this.tier; this.t += dt; const t = this.t; while (this.ev.length && t >= this.ev[0][0]) this.ev.shift()[1]();
    this.w = Math.min(1, this.w + dt * 2.2); this.hit *= Math.exp(-dt * 6); this.hot = Math.min(1, this.hot + dt); const aimP = {...REST}, w = ease(this.w);
    if (T === 3) {
      const m = this.sfx.pulse(), bpm = m ? m.bpm : 124; this.beat += dt * bpm / 60; if (m) { let d = m.phase - this.beat % 1; d -= Math.round(d); this.beat += d * Math.min(1, dt * 5); }
      const b = Math.max(0, this.beat), i = Math.floor(b / 4) % 8; Object.assign(aimP, STEPS[ORDER[i]](b % 8)); if (i !== this.was) { if (this.was === 7 || this.was === 3) this.spin(); this.was = i; }
      if (this.spun > 0) { this.spun -= dt; Object.assign(aimP, {Lx: .75, Ly: 1.36, Lz: .1, Rx: -.75, Ry: 1.36, Rz: .1, drop: .1, st: .1, roll: 0, hx: 0, lean: 0}); }
      // the carriage turns into a dance floor
      const q = this.calm ? .2 : .55, h = t * .16; this.v.sun.color.copy(this.sunC).lerp(HC.setHSL(h % 1, 1, .6), q * this.hot); this.v.hemi.color.copy(this.hemC).lerp(HC.setHSL((h + .4) % 1, .9, .65), q * .7 * this.hot); this.glow = this.calm ? 0 : (1 - (this.beat % 1)) * .3 * this.hot;
      if (this.paper.visible) { this.bits.forEach((b, i) => { b[1] -= b[4] * dt; b[3] += dt * 4; if (b[1] < this.floor + .02) b[1] += 2.15; M4.makeRotationFromEuler(EU.set(b[3], b[3] * .7 + i, i)); M4.setPosition(b[0] + Math.sin(b[3] * .5 + i) * .08, b[1], b[2]); this.paper.setMatrixAt(i, M4); }); this.paper.instanceMatrix.needsUpdate = true; }
    } else if (T === 2) {
      // brush off the clothes, then the phone
      const ph = t > 4.4; this.glow = -.12 * this.hot; const own = this.star.have.includes('phone') || this.star.have.includes('phone2');
      p.root.updateMatrixWorld(true); const [f, u] = axes(p); turn(p, 'Spine1', u, .1 * w); turn(p, 'Head', u, (ph ? .14 : .05) * w); if (t % 6 > 4.6 && ph) turn(p, 'Head', UP, -.5 * this.side * Math.sin((t % 6 - 4.6) / 1.4 * PI));
      if (ph) { this.phone.visible = !own; const a = p.bones.R_Hand.getWorldPosition(V()), b = p.bones.R_Finger2.getWorldPosition(V()); this.phone.position.copy(a.lerp(b, .95)).y += .05; this.phone.rotation.set(-.9, Math.atan2(f.x, f.z) + PI, 0, 'YXZ'); }
      return 0;
    } else {
      // she throws herself away from him, he pulls her back; every try is a little weaker
      const c = t % 2.6, tired = clamp((t - 6) / 10, 0, .55), pull = this.pull = t < .9 ? 0 : (c < 1.5 ? ease(c / .35) * (1 - ease((c - 1) / .5)) : 0) * (1 - tired), sh = Math.sin(t * 17) * .03 * pull, e = this.lr; // e: +1 if he is on her left
      Object.assign(aimP, {hx: -e * (.05 + .17 * pull), drop: .06 + .1 * pull, roll: e * (.05 + .16 * pull) + sh, lean: .1 + .12 * pull + .1 * tired, twist: -e * .3 * pull, nod: .12 + .32 * tired - .2 * pull, look: -e * .25 * pull + Math.sin(t * 9) * .22 * pull, tilt: e * .12, st: .15 + .05 * pull, open: .35});
      const near = [e * .4, 1.03, -.02], far = pull > .3 ? [-e * .62, 1.3 + sh * 3, .3] : [-e * .22, 1.12 - .2 * tired, .24], [L, R] = e > 0 ? [near, far] : [far, near]; [aimP.Lx, aimP.Ly, aimP.Lz] = L; [aimP.Rx, aimP.Ry, aimP.Rz] = R;
      this.v.sun.color.copy(this.sunC).lerp(HC.set('#6f86b8'), .75 * this.hot); this.v.hemi.color.copy(this.hemC).lerp(HC.set('#7f8fb5'), .7 * this.hot); this.glow = -.42 * this.hot;
    }
    const s = 1 - Math.exp(-dt * (T === 3 ? 15 : 9)); for (const n in aimP) this.P[n] += (aimP[n] - this.P[n]) * s; strike(p, this.P, w); return this.P.drop * w;
  }
  get clip() { return this.tier === 2 ? this.t > 4.2 ? this.star.F + 'text' : 'dust' : null; }
  // framing for the camera: distance, height of the middle, height of the picture, height of the eye, step to the side
  get shot() { return [null, [2.25, 1.13, 1.85, 1.6, 0], [1.9, 1.24, 1.55, 1.5, .1], [2.95, 1.06, 2.2, 1.25, .75]][this.tier]; }
}
const HC = new THREE.Color(), M4 = new THREE.Matrix4(), EU = new THREE.Euler();
