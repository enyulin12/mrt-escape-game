// Passengers: pooled people that live in route coordinates (s, x).
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {CROWD, loadChar, Person, dress} from './chars.js';
import {OFF, human, shine} from './gi.js';
import {LITE, rest} from './lite.js';
import {SEG, at, segAt, LANES, GATE, DOORS, BLUE_DOORS} from './path.js';

const R = (a, b) => a + Math.random() * (b - a), PI = Math.PI;
const pick = a => a[Math.random() * a.length | 0];

// Second wardrobe: shift the hue of clothes, leave anything skin-coloured alone.
export const recolour = (t, shift) => {
  const i = t.image, c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(i, 0, 0, 512, 512);
  const d = g.getImageData(0, 0, 512, 512), a = d.data, co = Math.cos(shift), si = Math.sin(shift), k = 1 / 3, q = Math.sqrt(k);
  const m = [co + (1 - co) * k, k * (1 - co) - q * si, k * (1 - co) + q * si];
  for (let p = 0; p < a.length; p += 4) {
    const r = a[p], G = a[p + 1], b = a[p + 2], mx = Math.max(r, G, b), mn = Math.min(r, G, b), sat = mx ? (mx - mn) / mx : 0, hue = mx === mn ? 0 : r === mx ? (G - b) / (mx - mn) : 9;
    const skin = r === mx && hue > .1 && hue < .85 && sat > .18 && sat < .68 && mx > 70 ? 1 : 0; if (skin) continue;
    a[p] = m[0] * r + m[1] * G + m[2] * b; a[p + 1] = m[2] * r + m[0] * G + m[1] * b; a[p + 2] = m[1] * r + m[2] * G + m[0] * b;
  }
  g.putImageData(d, 0, 0); const n = new THREE.CanvasTexture(c); n.colorSpace = THREE.SRGBColorSpace; n.anisotropy = 4; n.flipY = t.flipY; n.wrapS = t.wrapS; n.wrapT = t.wrapT; return n;
};

const std = (color, roughness = .6, metalness = 0, x = {}) => new THREE.MeshStandardMaterial({color, roughness, metalness, ...x});
const put = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
const rbox = (w, h, d, r) => { const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.absarc(a, b, r, 0, PI / 2); s.absarc(-a, b, r, PI / 2, PI); s.absarc(-a, -b, r, PI, PI * 1.5); s.absarc(a, -b, r, PI * 1.5, PI * 2); const g = new THREE.ExtrudeGeometry(s, {depth: d - .03, bevelSize: .015, bevelThickness: .015, bevelSegments: 3, curveSegments: 6}); g.translate(0, 0, -(d - .03) / 2); return g; };
const PROPS = {
  drink() { const g = new THREE.Group(); put(g, new THREE.CylinderGeometry(.046, .034, .15, 24), new THREE.MeshPhysicalMaterial({color: '#b8794a', roughness: .12, clearcoat: 1})); put(g, new THREE.CylinderGeometry(.0465, .0455, .03, 24), std('#f6e9d8', .3), 0, .062, 0); put(g, new THREE.CylinderGeometry(.049, .049, .008, 24), std('#ffffff', .2), 0, .08, 0); put(g, new THREE.CylinderGeometry(.0055, .0055, .15, 8), std('#e0364a', .4), .01, .13, 0).rotation.z = -.12; for (let i = 0; i < 16; i++) put(g, new THREE.SphereGeometry(.0075, 8, 6), std('#1c0f0a', .2), Math.cos(i * 2.4) * .031, -.066 + (i % 3) * .012, Math.sin(i * 2.4) * .031); return g; },
  umbrella() { const g = new THREE.Group(); put(g, new THREE.ConeGeometry(.045, .56, 9), std('#24466e', .25), 0, -.26, 0).rotation.x = PI; put(g, new THREE.CylinderGeometry(.006, .006, .8, 8), std('#c8ccd0', .2, 1), 0, -.24, 0); put(g, new THREE.TorusGeometry(.028, .008, 8, 18, PI), std('#3a2417', .4), .028, .15, 0); return g; },
  backpack(c = pick(['#23262b', '#33475e', '#7a3b2c', '#4a5a3a'])) { const g = new THREE.Group(), m = std(c, .85), d = std('#17191c', .7); put(g, rbox(.31, .43, .17, .07), m); put(g, rbox(.24, .19, .06, .04), m, 0, -.09, -.105); put(g, new THREE.BoxGeometry(.21, .009, .012), d, 0, -.005, -.142); put(g, new THREE.TorusGeometry(.035, .008, 6, 14, PI), d, 0, .21, .03); for (const k of [-1, 1]) { const b = put(g, new THREE.TorusGeometry(.17, .019, 6, 20, PI * 1.1), d, k * .11, .03, .1); b.rotation.set(0, PI / 2, 0); b.rotation.z = -PI * .55; b.scale.set(1, 1, 1.5); } return g; },
  phone() { const g = new THREE.Group(); put(g, new THREE.BoxGeometry(.07, .14, .009), std('#101113', .2)); const s = put(g, new THREE.PlaneGeometry(.062, .128), new THREE.MeshBasicMaterial({color: '#bfe0ff'}), 0, 0, .0052); s.castShadow = false; return g; }
};
PROPS.zombie = PROPS.phone;
PROPS.suitcase = (c = pick(['#c8483f', '#2f5d8a', '#d9b23c', '#5b6067'])) => { const g = new THREE.Group(), m = std(c, .35), d = std('#1b1d20', .6), s = std('#c8ccd0', .25, 1); put(g, rbox(.38, .54, .25, .06), m, 0, .36, 0); for (let i = -2; i < 3; i++) for (const z of [-.128, .128]) put(g, new THREE.BoxGeometry(.012, .46, .012), m, i * .065, .36, z); for (const x of [-.09, .09]) put(g, new THREE.CylinderGeometry(.007, .007, .44, 8), s, x, .84, .08); put(g, new THREE.BoxGeometry(.21, .03, .03), d, 0, 1.06, .08); for (const x of [-.14, .14]) for (const z of [-.08, .08]) put(g, new THREE.CylinderGeometry(.03, .03, .03, 14).rotateZ(PI / 2), d, x, .04, z); return g; };
const TPL = {}, SETS = {backpack: 4, suitcase: 3};
const propOf = (k, tint) => {
  const set = tint ? [] : TPL[k] ||= []; if (set.length < (SETS[k] || 1)) {
    const src = PROPS[k](tint || undefined), by = new Map(), g = new THREE.Group(); src.updateMatrixWorld(true);
    src.traverse(o => { if (!o.isMesh) return; let q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(o.matrixWorld); for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(q); });
    for (const [m, l] of by) { const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = !m.isMeshBasicMaterial; g.add(o); } set.push(g);
  }
  const o = pick(set).clone(true); o.traverse(q => { if (q.isMesh) q.material = q.material.clone(); }); return o;
};
const LABEL = {zombie: '低頭族', suitcase: '行李箱', drink: '飲料', umbrella: '濕傘', backpack: '背包', sneeze: '打噴嚏'};
const labelTex = {};
const labelMat = k => labelTex[k] ||= (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#f7c21a'; g.beginPath(); g.roundRect(28, 8, 200, 62, 12); g.fill(); g.beginPath(); g.moveTo(112, 69); g.lineTo(128, 90); g.lineTo(144, 69); g.fill(); g.font = '900 42px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#15191d'; g.fillText(LABEL[k], 128, 41); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({map: t, depthTest: false, transparent: true, toneMapped: false}); })();

export class Npc {
  constructor(t, mats) {
    this.p = new Person(t, mats); this.f = t.female; this.root = this.p.root; this.root.visible = false; this.live = false; this.props = {}; this.w = R(.95, 1.04); this.root.scale.setScalar(this.w);
    this.shadow = new THREE.Mesh(Npc.sg, Npc.sm); this.shadow.position.y = .012; this.shadow.renderOrder = 2; this.root.add(this.shadow);
  }
  prop(k) {
    for (const i in this.props) this.props[i].visible = false; if (this.label) this.label.visible = false; this.kind = k; if (!k) return;
    if (PROPS[k] && !this.props[k]) {
      const o = propOf(k, this.tint), b = this.p.bones; this.root.updateMatrixWorld(true);
      if (k === 'backpack') { const s = b.Spine2, wp = s.getWorldPosition(new THREE.Vector3()), q = this.root.getWorldQuaternion(new THREE.Quaternion()); o.position.copy(wp).add(new THREE.Vector3(0, .0, -.245).applyQuaternion(q)); o.quaternion.copy(q); o.updateMatrixWorld(true); s.attach(o); }
      else if (k === 'suitcase') { this.root.add(o); o.position.set(-.27, 0, -.5); o.rotation.x = .3; }
      else { const h = b.R_Hand, m = b.R_Finger2 || b.R_Finger1, wp = h.getWorldPosition(new THREE.Vector3()), fp = m ? m.getWorldPosition(new THREE.Vector3()) : wp; o.position.copy(wp).lerp(fp, .9); this.root.add(o); this.root.worldToLocal(o.position); o.userData.hand = [h, m || h]; }
      this.props[k] = o; dress(o, this.p.light);
    }
    if (this.props[k]) this.props[k].visible = true;
    if (LABEL[k]) { if (!this.label) { this.label = new THREE.Sprite(labelMat(k)); this.label.scale.set(.52, .195, 1); this.label.renderOrder = 9; this.root.add(this.label); } this.label.material = labelMat(k); this.label.position.y = this.f ? 1.92 : 2.05; this.label.visible = true; }
  }
  // people who stand between the camera and the player turn to glass
  fade(k) {
    if (Math.abs(k - (this.op ?? 1)) < .004) return; const was = (this.op ?? 1) < .99, now = k < .99; this.op = k;
    if (now && !this.gm) this.gm = this.p.meshes.map(m => { const c = m.material.clone(); c.transparent = true; if (c.alphaTest > .3) c.alphaTest = .02; if (m.material.userData.gi) human(c, this.p.light); return [m.material, c]; });
    if (now !== was) this.p.meshes.forEach((m, i) => { m.material = this.gm[i][now ? 1 : 0]; });
    for (const o of this.p.worn || []) o.visible = k > .55;
    if (now) for (const [, c] of this.gm) c.opacity = k; for (const i in this.props) this.props[i].visible = k > .55 && (i === this.kind || this.boss);
  }
  hold() { const o = this.props[this.kind]; if (!o?.userData.hand) return; const [h, f] = o.userData.hand; h.getWorldPosition(A).lerp(f.getWorldPosition(B), .95); this.root.worldToLocal(A); o.position.copy(A); if (this.kind === 'phone' || this.kind === 'zombie') { o.position.y += .05; o.rotation.set(-.9, PI, 0); } else if (this.kind === 'drink') { o.position.z += .045; o.position.y += .02; } else o.position.y += .02; }
}
const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SP = new THREE.Sphere(new THREE.Vector3(), 1.9), HALL = {turn1: 'land1', turn2: 'land2'};
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
Npc.sg = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
Npc.sm = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), l = g.createRadialGradient(32, 32, 2, 32, 32, 31); l.addColorStop(0, 'rgba(0,0,0,.62)'); l.addColorStop(.5, 'rgba(0,0,0,.26)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); return new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3}); })();
export const blob = () => { const m = new THREE.Mesh(Npc.sg, Npc.sm); m.position.y = .012; m.renderOrder = 2; return m; };

export class Crowd {
  static async make(scene, onLoad) {
    const C = new Crowd(); C.scene = scene; C.all = []; C.foes = []; C.triggers = [];
    const T = []; await Promise.all(CROWD.map(async n => { const t = await loadChar(n); T.push(t); onLoad?.(); }));
    for (let round = 0; round < (LITE ? 5 : 4); round++) for (const [i, t] of T.entries()) {
      let mats = t.mats; if (round) { t.alt ||= {...t.mats, body: Object.assign(t.mats.body.clone(), {map: recolour(t.mats.body.map, R(1.6, 4.4))})}; mats = round === 1 ? t.alt : (i + round) % 2 ? t.mats : t.alt; }
      const n = new Npc(t, mats); scene.add(n.root); C.all.push(n);
    }
    C.all.sort(() => Math.random() - .5); return C;
  }
  // show everybody and everything once while loading, so that nothing has to be prepared mid-run
  async warm(draw) {
    const kinds = [null, ...Object.keys(PROPS), 'sneeze']; this.all.forEach((n, i) => { n.root.position.set((i % 10) - 5, 0, -(i / 10 | 0)); n.root.visible = true; n.prop(kinds[i % kinds.length]); n.root.updateMatrixWorld(true); });
    for (let r = 0; r < 3; r++) for (const k in PROPS) propOf(k);
    for (const k of [.6, 1]) { this.all.forEach(n => { n.fade(k); for (const m of n.p.meshes) m.castShadow = m.userData.k !== 'opacity'; }); await draw(); await rest(); }
    this.all.forEach(n => { n.prop(null); n.root.visible = false; });
  }
  clear() { for (const n of this.all) { n.live = false; n.root.visible = false; } for (const f of this.foes) f.gone(); this.triggers = []; }
  get live() { return this.all.concat(this.foes).filter(n => n.live); }
  // passengers of the station: one in five stays at home, two in five on a phone short of memory
  put(o) { this.nth = (this.nth || 0) + 1; if (!o.tag && !(this.nth % 5 && (LITE < 2 || this.nth % 5 !== 2))) return null; return this.add(o); }
  // o: s, x, dir, v (speed), mode walk|stand|ride|path, prop, pts, face
  add(o) {
    const use = {}; for (const m of this.all) if (m.live) use[m.p.t.name] = (use[m.p.t.name] || 0) + 1;
    let n = null, b = 99; for (const m of this.all) if (!m.live && m.p.t.name !== this.skip) { const k = (use[m.p.t.name] || 0) + (o.f === undefined || m.f === o.f ? 0 : 9); if (k < b) { b = k; n = m; } } if (!n) { for (const m of this.all) if (!m.root.visible && m.s < (this.ps ?? 0) - 5 && (!n || m.s < n.s)) n = m; if (!n) return null; }
    n.fade(1);
    this.all.splice(this.all.indexOf(n), 1); this.all.push(n);
    Object.assign(n, {live: true, s: o.s, x: o.x, x0: o.x, dir: o.dir ?? 1, v: o.v ?? 1.1, cur: 0, mode: o.mode || 'walk', pts: o.pts, face: o.face, hit: 0, step: 0, used: false, sneeze: 0, wait: o.wait || 0, shove: 0, ck: R(0, 3), turned: false, r: o.prop === 'backpack' ? .29 : o.prop === 'suitcase' ? .33 : .23, lim: o.lim, anim: o.anim, yaw: null, tag: o.tag, stayX: o.stayX, aboard: o.aboard, rig: o.rig}); while (n.p.kept?.length) { const [b, q] = n.p.kept.pop(); b.quaternion.copy(q); }
    n.prop(o.prop); n.root.visible = true; n.p.cur = null; n.p.mixer.stopAllAction(); this.pose(n, 0); return n;
  }
  on(s, f) { this.triggers.push([s, f]); this.triggers.sort((a, b) => a[0] - b[0]); }
  pose(n, dt) {
    const o = at(n.s, n.x), g = o.g; n.root.position.set(o.x, o.y, o.z); if (!n.aboard) n.root.position.add(OFF.value); n.shadow.visible = !g.drop; shine(n.p.light, n.s, n.root.position, n.aboard ? this.car : this.carAt?.(n.s, n.x));
    let a; if (n.boss && n.face != null) a = n.face; else if (n.cur > .12) a = Math.atan2(n.vx || 0, n.vs || 0); else a = n.face ?? (n.mode === 'ride' ? 0 : n.yaw ?? (n.dir < 0 ? PI : 0));
    if (n.yaw === null) n.yaw = a; else { let d = a - n.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); n.yaw += d * Math.min(1, dt * 6); }
    n.root.rotation.set(0, PI - o.h - n.yaw, 0); if (n.aboard && n.rig !== 'sit') n.root.rotateZ(this.sway || 0);
    const F = n.f ? 'f' : 'm', c = n.cur;
    if (n.boss) { const w = c > 2.1 && n.runner || n.walk; if (c < .2) n.p.play(n.idle, .3); else n.p.play(w[0], .25, Math.max(.55, c / w[1])); }
    else if (n.sneeze > 0) n.p.play('cough', .2, 1.2, 0);
    else if (c < .12) n.p.play(n.anim || (n.kind === 'phone' || n.kind === 'zombie' ? F + 'text' : F + 'idle'), .3);
    else if (c < 1.35) n.p.play(F + 'walk', .25, Math.max(.5, c / (n.f ? 1.21 : 1.01)));
    else n.p.play(F + 'fast', .25, c / (n.f ? 1.53 : 1.5));
  }
  update(dt, pl, cam, near = 8) {
    while (this.triggers.length && this.triggers[0][0] <= pl.s) this.triggers.shift()[1]();
    const L = this.live; this.frame = (this.frame || 0) + 1; this.ps = pl.s; cam.getWorldDirection(D); FR.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const sp = at(clamp(pl.s, 0, 999), pl.x < 50 ? pl.x : 0), px = sp.x, pz = sp.z, cx = cam.position.x, cz = cam.position.z, lx = px - cx, lz = pz - cz, ll = Math.max(.01, lx * lx + lz * lz), glass = pl.x < 50 && !this.first;
    // is this person on screen, and are they in the way of the view?
    const view = (n, k = Math.min(1, dt * 11)) => { const x = n.root.position.x - cx, z = n.root.position.z - cz, u = (x * lx + z * lz) / ll, off = Math.hypot(x - lx * u, z - lz * u), near = Math.hypot(x, z); let o = 1; if (glass && u > -.05 && u < .86 && off < .54 + (1 - u) * .3) o = .13; if (near < (this.first ? .42 : 1.3)) o = 0; const v = (n.op ?? 1) + (o - (n.op ?? 1)) * k; SP.center.copy(n.root.position).y += .9; const id = segAt(n.s).id; n.root.visible = x * D.x + z * D.z > -.5 && v > .02 && FR.intersectsSphere(SP) && (n.aboard || !this.see || this.see.has(HALL[id] || id)); n.fade(v > .985 ? 1 : v); };
    for (const n of L) {
      const g = segAt(n.s); let vs = 0, vx = 0;
      if (n.boss) {
        [vs, vx] = n.brain(dt, pl, this.X); if (!n.live) continue; if (n.sayT > 0 && (n.sayT -= dt) <= 0) n.say = null;
        const k = Math.min(1, dt * 8); n.vs += (vs - n.vs) * k; n.vx += (vx - n.vx) * k; n.cur = Math.hypot(n.vs, n.vx); n.s += n.vs * dt; n.x += n.vx * dt; const W = segAt(n.s).W - .34; n.x = n.lim ? clamp(n.x, ...n.lim) : clamp(n.x, -W, W);
        n.pre(); this.pose(n, dt); view(n); n.p.update(dt); n.root.updateMatrixWorld(true); n.after(); for (const m of n.p.meshes) m.castShadow = Math.abs(n.s - pl.s) < near && m.userData.k !== 'opacity'; continue;
      }
      if (n.mode === 'fixed') { // passengers on the train, and whoever is left on the platform
        n.vs = n.vx = n.cur = 0; this.pose(n, dt); view(n); if (!n.root.visible) continue;
        n.p.kept ||= []; while (n.p.kept.length) { const [b, q] = n.p.kept.pop(); b.quaternion.copy(q); } n.p.update(dt); if (n.rig) this.bend(n); n.hold(); if (n.label) n.label.visible = false; for (const m of n.p.meshes) m.castShadow = n.aboard && Math.abs(n.s - pl.s) < 7 && m.userData.k !== 'opacity'; continue;
      }
      if (n.hit > 0) n.hit -= dt; if (n.sneeze > 0) n.sneeze -= dt;
      if (n.wait > 0) { n.wait -= dt; } else if (n.mode === 'walk') { vs = n.dir * n.v; vx = (n.x0 + n.step - n.x) * 1.6;
        if (n.kind === 'zombie') { n.ck += dt; if (n.ck % 3.2 > 2) vs = 0; else n.x0 += Math.sin(n.ck * 1.1) * .5 * dt; }
        // leaving by the long stairs: cross over to the side that goes up
        if (n.dir < 0 && g.id === 'land1' && !n.turned) { n.turned = true; n.lim = [-1.8, 1.8]; n.x0 = n.x0 > 0 ? -.65 : -1.5; }
      }
      else if (n.mode === 'stand' || n.mode === 'ride') { vx = (n.x0 + n.step - n.x) * 2.4; }
      else if (n.mode === 'path') {
        const p = n.pts[0]; if (!p) { n.live = false; n.root.visible = false; continue; }
        const ds = p[0] - n.s, dx = p[1] - n.x, d = Math.hypot(ds, dx); if (d < .35) { n.pts.shift(); if (!n.pts.length && n.then) n.then(n); } else { vs = ds / d * n.v; vx = dx / d * n.v; }
      }
      if (n.step) n.step *= Math.exp(-dt * .22);
      // follow whoever is in front, drift apart when overlapping
      let slow = 1;
      for (const m of L) { if (m === n) continue; const ds = m.s - n.s, dx = m.x - n.x; if (Math.abs(ds) > 1.1 || Math.abs(dx) > .9) continue; const d = Math.hypot(ds, dx); if (d < .46 && d > .001) { const k = (.46 - d) * 2.2; vx -= dx / d * k; if (n.mode !== 'ride') vs -= ds / d * k * .6; } if (vs * ds > 0 && Math.abs(dx) < .42 && Math.abs(ds) < .95) { if (m.vs * vs > 0) slow = Math.min(slow, Math.max(.1, Math.abs(ds) - .3)); else vx += (dx > 0 ? -1 : 1) * .5; } }
      if (!(pl.low > .3)) { const ds = pl.s - n.s, dx = pl.x - n.x; if (vs * ds > 0 && Math.abs(ds) < 1.5 && Math.abs(dx) < .5) { if (vs < 0) vx += (dx > 0 ? -1 : 1) * .32; if (Math.abs(ds) < .6) slow = Math.min(slow, .25); } }
      vs *= slow; if (vs || vx) { const k = Math.min(1, dt * 6); n.vs = (n.vs || 0) + (vs - (n.vs || 0)) * k; n.vx = (n.vx || 0) + (vx - (n.vx || 0)) * k; } else { n.vs = n.vx = 0; }
      if (n.shove > 0) { n.shove -= dt; n.vx = n.sd * 2.5; n.vs *= .4; }
      const ride = g.esc && n.x > .27 ? .55 : 0;
      n.cur = Math.hypot(n.vs, n.vx); if (n.mode === 'stand' || n.mode === 'ride') { n.cur = Math.abs(n.vx) > .25 ? Math.abs(n.vx) : 0; n.vs = 0; }
      n.s += (n.vs + ride) * dt; n.x += n.vx * dt;
      if (n.mode !== 'path') { let a = -g.W + .28, b = g.W - .28; if (n.lim) { a = Math.max(a, n.lim[0]); b = Math.min(b, n.lim[1]); } if (g.id === 'esc1' && n.dir < 0) b = -.32; n.x = Math.max(a, Math.min(b, n.x)); }
      if (n.mode === 'ride' && !g.esc) { n.mode = 'walk'; n.v = R(1, 1.35); n.x0 = n.x; }
      if (n.s < pl.s - 22 || n.s > pl.s + 46 || n.s < .2) { n.live = false; n.root.visible = false; continue; }
      const far = Math.abs(n.s - pl.s); this.pose(n, dt);
      const cd = n.root.position.distanceTo(cam.position); view(n);
      n.lag = (n.lag || 0) + dt; if (n.root.visible && (cd < 11 || this.frame % 3 === n.p.root.id % 3)) { n.p.update(n.lag); n.lag = 0; if (far < 12) n.hold(); }
      if (n.label && n.kind) n.label.visible = !!(pl.x < 50 && !n.used && LABEL[n.kind] && cd < 9 && cd > 1.7);
      for (const m of n.p.meshes) m.castShadow = far < near && m.userData.k !== 'opacity';
    }
  }
  // 借過: whoever is right in front gets pushed to the side. Returns them.
  excuse(pl) {
    const out = [];
    for (const n of this.live) {
      if (n.boss) continue; const ds = n.s - pl.s, dx = n.x - pl.x, c = Math.cos(pl.dir), q = Math.sin(pl.dir), fw = ds * c + dx * q; if (fw < -.25 || fw > 1.5 || Math.abs(dx * c - ds * q) > .72) continue;
      const g = segAt(n.s), split = g.esc || g.id === 'stair'; let lo = -g.W + .3, hi = g.W - .3; if (split) [lo, hi] = n.x > 0 ? [.32, hi] : [lo, -.32]; n.lim = [lo, hi];
      let d = dx >= 0 ? 1 : -1; if (d > 0 && n.x > hi - .3) d = -1; else if (d < 0 && n.x < lo + .3) d = 1; if (g.esc && n.x > .27) d = 1;
      n.sd = d; n.shove = .32; n.step = d * .85; n.hit = 1.6; n.sneeze = 0; out.push(n);
    }
    return out;
  }
}

// ---- who is where ----------------------------------------------------------
// Everything keeps time. People come in rows with one gap, and the gap moves
// one place to the right with every row, so the next opening can be read ahead.
export function populate(C, st, api) {
  const S = SEG, W = (s, x, dir, v, o = {}) => C.put({s, x, dir, v, ...o}), stand = (s, x, face, o = {}) => C.put({s, x, face, mode: 'stand', ...o});
  const rows = (s, step, lanes, gaps, v, o = {}) => gaps.forEach((g, i) => lanes.forEach((x, k) => { if (k !== g) W(s + i * step, x, -1, v, {lim: [x - .16, x + .16], prop: o.prop && (i + k) % 4 === 1 ? o.prop[(i + k >> 2) % o.prop.length] : null, ...o.x}); }));
  // street
  W(5.4, .9, 1, .95, {prop: 'backpack', f: false}); W(6.6, -1.1, -1, 1.1, {lim: [-1.8, -.5]}); stand(3.6, -1.7, 1.2, {prop: 'phone'});
  // long escalator: stand on the right, walk on the left; the stairs zigzag
  const e = S.esc1.s0;
  for (let i = 0; i < 7; i++) C.put({s: e + 1.2 + i * 1.75, x: i === 4 ? .84 : 1.36, mode: 'ride', lim: [.7, 1.4], prop: [null, 'phone', 'umbrella', null][i % 4]});
  for (let i = 0; i < 5; i++) W(e + 4 + i * 3, i % 2 ? -1.5 : -.65, -1, .8, {lim: [-1.8, -.3], prop: i === 2 ? 'drink' : null});
  // the bottom of the escalator: rush hour from the first step
  C.on(e + 5, () => {
    const h = S.hall.s0, L = S.land1.s0;
    rows(h - 1, 2.7, [-1.7, -.55, .6, 1.75], [0, 1, 2, 3, 2, 1], 1.05, {prop: ['drink', 'backpack']});
    W(L + 1.2, .9, 1, .8); W(L + 3, -.3, 1, .85, {prop: 'suitcase'}); W(h + .5, .6, 1, .75, {prop: 'zombie'}); W(h + 4.6, -1.1, 1, .8, {prop: 'backpack'}); W(h + 9, .5, 1, .7, {prop: 'zombie'});
    for (const [d, x, p, f] of [[1.6, -2.28, 'phone'], [5, -2.28, 'sneeze', true], [6.3, 2.28, 'phone'], [12.6, 2.28, null], [13.4, -2.28, 'phone']]) stand(h + d, x, Math.sign(-x) * PI / 2, {prop: p, f});
  });
  C.on(e + 12, () => {
    // queues at the open gates; the outermost one is always the shortest
    const c = S.conc.s0, open = LANES.map((x, i) => [x, i]).filter(([, i]) => api.lanes[i]), far = open.reduce((a, b) => Math.abs(b[0]) > Math.abs(a[0]) ? b : a);
    for (const q of open) { const k = q === far ? 2 : 5; for (let i = 0; i < k; i++) W(GATE - 1.7 - i * .82, q[0] + (i % 2 ? .07 : -.07), 1, .95, {wait: 9 + i * 1.7, face: 0, lim: [q[0] - .12, q[0] + .12], prop: i === 1 ? 'umbrella' : i === 3 ? 'backpack' : null}); }
    stand(GATE - 1.35, LANES[LANES.findIndex((_, i) => !api.lanes[i])], 0, {anim: 'flook', f: true, tag: 'stuck'});
    for (const [d, x, p, f] of [[1.6, -5.2, 'phone'], [2.6, -4.3, 'sneeze', true], [5.6, -4.7, null], [2.2, 4.6, 'phone'], [5, 4.6, null], [6.6, 4.3, 'suitcase']]) stand(c + d, x, Math.sign(-x) * PI / 2, {prop: p, f});
  });
  C.on(S.land1.s0 + 1, () => api.tip('尖峰時段。一排一排來，空位每排往右移一格', 'rows'));
  C.on(S.hall.s0 + 9, () => api.tip('閘門在排隊，最旁邊那一道最短', 'queue'));
  C.on(S.hall.s0 + 5, () => {
    const c = S.conc.s0, open = LANES.filter((_, i) => api.lanes[i]);
    [0, 1, 2].forEach(i => [-2.7, -.9, .9, 2.7].forEach((x, k) => { if (k === i + 1) return; const L = open[k % open.length]; C.put({s: c + 18.5 + i * 2.7, x, mode: 'path', v: 1, prop: i === 1 && k === 0 ? 'umbrella' : i === 2 && k === 1 ? 'backpack' : null, pts: [[GATE + 2.6, x], [GATE + 1.1, L], [GATE - 1.4, L], [c + 1, x], [S.hall.s0 + 2, clamp(x, -1.8, 1.4)]]}); }));
    W(c + 12.5, 1.5, 1, .6, {prop: 'suitcase'}); W(c + 15, -1.4, 1, .6, {prop: 'zombie'});
  });  C.on(S.conc.s0 + 10, () => {
    const q = S.esc2.s0; for (let i = 0; i < 4; i++) C.put({s: q + .8 + i * 1.8, x: 1.36, mode: 'ride', lim: [.7, 1.4], prop: i % 2 ? 'phone' : null}); for (const [d, x] of [[4, -1.5], [7, -.65]]) W(q + d, x, -1, .75, {lim: [-1.8, -.3]});
    const b = S.blue.s0; for (const [d, x, p] of [[3.4, 3.7, 'phone'], [8.4, -3.7, null], [9.3, 3.8, 'umbrella'], [14.2, 3.7, 'phone'], [20.4, -3.8, 'backpack'], [20.9, 3.6, null]]) stand(b + d, x, Math.sign(x) * PI / 2, {prop: p});
  });
  // doors open: one wave per set of doors, front to back, all heading for the one staircase
  C.on(S.esc2.s0 + 4.5, () => { api.blueOpen(); const b = S.blue.s0, end = S.blue.s1;
    BLUE_DOORS.slice(1, 6).forEach((d, i) => { for (let k = 0; k < 2; k++) C.put({s: b + d + (k ? .25 : -.25), x: -5.7 - k * .5, mode: 'path', v: 1.15, wait: .5 + i * .8 + k * 1.1, prop: k === 0 && i === 2 ? 'umbrella' : k === 1 && i === 3 ? 'backpack' : null, pts: [[b + d, -4], [b + d + 3, k ? -.9 : -2.2], [end - 1.6, k ? 1.6 : .7], [end + .5, k ? 1.5 : .7], [S.stair.s1 + 3, k ? 1.5 : .7], [S.pass.s0 + 5, 1]]}); });
  });
  C.on(S.blue.s0 + 9, () => {
    // the packed stair: a zigzag on the way up, another on the way down
    const q = S.stair.s0; for (let i = 0; i < 9; i++) W(q + .5 + i * .98, i % 2 ? .62 : 1.52, 1, .52, {lim: i % 2 ? [.45, .8] : [1.35, 1.7], prop: i === 2 ? 'backpack' : i === 5 ? 'phone' : i === 7 ? 'umbrella' : null});
    for (let i = 0; i < 9; i++) W(q + 1.2 + i * 1.35, i % 2 ? -.7 : -1.5, -1, .62, {lim: [-1.8, -.32], prop: i === 1 ? 'umbrella' : null});
  });
  C.on(S.blue.s0 + 16, () => { api.blueRight(); const b = S.blue.s0; rows(b + 27.5, 2.6, [-2.4, -.8, .8, 2.4], [2, 3], 1.1, {prop: ['drink']}); for (const [d, w] of [[26.4, .4], [32.4, .2], [32.4, 1.3]]) C.put({s: b + d, x: 5.8, mode: 'path', v: 1.15, wait: 3.4 + w, pts: [[b + d, 4], [S.blue.s1 - 2.2, 2], [S.blue.s1 + .4, 1.1], [S.stair.s1 + 3, 1.2], [S.pass.s0 + 5, 1]]}); });
  C.on(S.stair.s0 + 1, () => api.tip('樓梯是之字形：一個靠左、一個靠右，跟著穿', 'zig'));
  C.on(S.stair.s0 + 2, () => { const p = S.pass.s0; rows(p - 1, 3, [-1.5, 0, 1.5], [0, 1, 2], 1.1, {prop: ['backpack']}); });
  C.on(S.land2.s0, () => { const o = S.orange.s0; for (const d of DOORS) for (const [a, x, p] of [[-1.35, 3.9, 'phone'], [1.35, 3.9, null], [-1.4, 3.2, 'backpack'], [1.5, 3.1, 'phone']]) if (d > DOORS[0] && d < DOORS[4] ? d !== DOORS[1] || x > 3.5 : x > 3.5 && a > 0) stand(d + a, x, PI / 2, {prop: p, tag: 'queue'}); W(o + 11, -1.8, -1, 1.1, {prop: 'umbrella'}); W(o + 14, -1.0, -1, 1.1); });
}