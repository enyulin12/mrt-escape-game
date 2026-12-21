import * as THREE from 'three';
import {View} from './view.js';
import {buildStation} from './station.js';
import {SEG, LEN, at, segAt, GATE, LANES, DOORS} from './path.js';
import {loadAnims, loadPack} from './chars.js';
import {LOOKS, NAMES, Star3, buildLoose, LIGHT} from './looks.js';
import {Crowd, populate, blob} from './crowd.js';
import {makeFoes, placeFoes, FOES, crouch, sit, hang, lap} from './foes.js';
import {loadLight, shine, VOL, OFF} from './gi.js';
import {sfx, TRACKS} from './sfx.js';
import {say, who} from './say.js';
import {Finale} from './finale.js';
import {LITE, rest, shrink} from './lite.js';

let fin; const $ = i => document.getElementById(i), PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = (a, b) => a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }};
const T0 = 100;                                  // seconds until the train leaves
let v, st, crowd, foes, star, look = 0, stars = {}, mode = 'load', paused = false, face = false, wide = 0;
const pl = {s: -1.2, x: 0, vs: 0, vx: 0, yaw: PI, side: 0, foot: 0};
const G = {t: 0, cloth: 100, make: 100, heat: 0, hits: 0, cool: 0, safe: 0, orb: 1, ly: 0, lp: 0, lk: 9, view: 0, spin: 0, met: {}, shake: 0, wob: 0, loose: [], lanes: [], trains: [], missed: false, door: 0};
const keys = {}, touch = {on: false, x: 0, y: 0, side: false};

// ---------------------------------------------------------------- interface
let toastT = 0;
const toast = (t, bad = true) => { const e = $('toast'); e.textContent = say(t); e.className = 'on ' + (bad ? 'bad' : 'good'); toastT = 2.1; };
const bar = (k, val, warn) => { const e = $(k); e.style.setProperty('--v', clamp(val, 0, 100) / 100); e.classList.toggle('warn', !!warn); e.setAttribute('aria-valuenow', Math.round(val)); };
const outfit = () => G.cloth * .55 + 45 * star.have.length / star.look.items.length;
const mmss = t => { t = Math.max(0, Math.ceil(t)); return (t / 60 | 0) + ':' + String(t % 60).padStart(2, '0'); };
const STOPS = [['出口 4', 0], ['大廳', SEG.hall.s0], ['閘門', GATE], ['板南線', SEG.blue.s0], ['轉乘樓梯', SEG.stair.s0], ['中和新蘆線', SEG.orange.s0]];
const buildLine = () => { $('line').innerHTML = STOPS.map(([n, s], i) => `<li style="left:${s / LEN * 100}%" class="${i > 3 ? 'o' : 'b'}"><span>${n}</span></li>`).join('') + '<i id="me"></i>'; };
const itemList = () => { $('items').innerHTML = star.look.items.map(k => `<li class="${star.have.includes(k) ? '' : 'lost'}">${NAMES[k]}</li>`).join(''); };
let hudT = 0;
const hud = dt => {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').className = '';
  if ((hudT -= dt) > 0) return; hudT = .1;
  bar('b1', outfit(), outfit() < 50); bar('b2', G.make, G.make < 50); bar('b3', G.heat, G.heat > 55);
  $('me').style.left = clamp(pl.s / LEN, 0, 1) * 100 + '%';
  const left = T0 - G.t; $('clock').textContent = left > 0 ? mmss(left) : '下一班'; $('clock').parentNode.classList.toggle('warn', left < 15);
};
const hint = (a, once) => { if (once && (G['h_' + once] || G.t < G.quiet)) return; if (once) G['h_' + once] = 1; $('hint').textContent = say(a); $('hint').className = 'on'; clearTimeout(hint.t); hint.t = setTimeout(() => $('hint').className = '', 4200); };

// ---------------------------------------------------------------- trains
class Run {
  constructor(tr, o = {}) { this.tr = tr; this.t = 0; this.in = o.in || 3.4; this.hold = !!o.hold; this.dwell = o.dwell || 14; this.o = o; this.ph = 'in'; tr.set(70, 0); if (o.sound !== false) sfx.train(); }
  step(dt) {
    this.t += dt; const {tr, t} = this;
    if (this.ph === 'in') { const u = Math.min(1, t / this.in); tr.set(70 * (1 - u) ** 2, 0); if (u >= 1 && !this.hold) this.go('open'); }
    else if (this.ph === 'open') { tr.set(0, Math.min(1, t / .9)); if (t > .9 && !this.op) { this.op = 1; this.o.open?.(); } if (this.o.until ? this.o.until() : t > this.dwell) this.go('close'); }
    else if (this.ph === 'close') { tr.set(0, Math.max(0, 1 - t / .9)); if (t > 1.6) this.go('out'); }
    else if (this.ph === 'out' && this === G.or && G.aboard) { G.rv = Math.min(15, G.rv + 1.15 * dt); G.rd += G.rv * dt; st.ride(G.rd); }
    else if (this.ph === 'out') { tr.set(-.9 * t * t, 0); if (t > 11) { this.done = true; this.o.gone?.(); } }
  }
  go(p) { this.ph = p; this.t = 0; if (p === 'open' || p === 'close') sfx.door(); if (p === 'out') sfx.train(); }
  get isOpen() { return this.ph === 'open' && this.t > .6; }
}
const orangeIn = (until) => { const r = G.or = new Run(st.trains.or, {in: 4, until, open() { if (G.aboard) return;
  sfx.say('往迴龍列車，請先下車，再上車');
  for (const d of DOORS) for (let k = 0; k < (d > DOORS[0] && d < DOORS[4] ? 2 : 1); k++) crowd.put({s: d + R(-.3, .3), x: 5.8, mode: 'path', v: 1.3, wait: .2 + k * .7, prop: k && d === DOORS[2] ? 'backpack' : null, pts: [[d, 4.2], [d - 1.5, 1.9], [SEG.orange.s0 + 1, R(-1.5, 1)], [SEG.pass.s0 - 2, 0]]});
  for (const n of crowd.live) if (n.tag === 'queue') { const d = DOORS.reduce((a, b) => Math.abs(b - n.s) < Math.abs(a - n.s) ? b : a); n.wait = 2.2 + (4 - n.x) * 1.4 + R(0, .5); n.mode = 'path'; n.v = 1.1; n.pts = [[d + Math.sign(n.s - d) * .2, 4.3], [d, 6.4]]; }
}}); G.trains.push(r); st.ledOrange('往迴龍', '進站中'); sfx.chime(); };

// ---------------------------------------------------------------- run set-up
const reset = () => {
  crowd.clear(); G.loose.forEach(l => v.scene.remove(l.g)); star.reset();
  Object.assign(G, {t: 0, cloth: 100, make: 100, heat: 0, hits: 0, cool: 0, safe: 0, shake: 0, wob: 0, loose: [], trains: [], missed: false, or: null, beep: false, mood: 5, sndT: 0, pick: null, near: null, talk: null, quiet: 0, held: null, met: {}, spin: 0, ly: 0, lp: 0, lk: 9, camx: 0, camy: undefined, stop: 0, exc: 0});
  for (const k in G) if (k.startsWith('h_')) delete G[k];
  Object.assign(pl, {vs: 0, vx: 0, side: 0, foot: 0, low: 0, dir: 0}); Object.assign(G, {rev: null, goal: null, ret: null, cs: 1, csh: 0});
  G.aboard = false; G.rd = G.rv = 0; st.ride(0); G.seg = null; const T = st.trains; T.bl.set(90, 0); T.br.set(90, 0); T.or.set(90, 0); T.ol.set(0, 0); st.ledOrange('往迴龍', '2 分鐘'); st.ledBlue('往頂埔', '進站中');
  const o = [0, 1, 2, 3, 4].sort(() => Math.random() - .5); G.lanes = LANES.map((_, i) => o.indexOf(i) < 3); st.gateSigns.forEach((g, i) => g.set(G.lanes[i]));
  delete document.body.dataset.held; itemList();
};
const api = {tip: hint,get lanes() { return G.lanes; }, get stuck() { return G.lanes.indexOf(true); },
  blueOpen() { if (G.bl) { G.bl.hold = false; } }, blueRight() { G.trains.push(new Run(st.trains.br, {in: 2.6, dwell: 16})); st.ledBlue('往南港展覽館', '進站中'); }};
// Mouse look: the picture takes the mouse if the browser allows it, otherwise drag.
const grabMouse = () => { if (touch.on || mode !== 'run' || document.pointerLockElement) return; try { $('c').requestPointerLock()?.catch?.(() => { }); } catch (e) { } };
const freeMouse = () => { if (document.pointerLockElement) { freeMouse.own = true; document.exitPointerLock(); } };
const start = () => {
  sfx.start(); sfx.hush(); sfx.music(sfx.track); crowd.skip = star.look.id; reset(); mode = 'run'; pl.s = -1.2; pl.x = 0; face = false; document.body.dataset.mode = 'run'; populate(crowd, st, api); crowd.starHead = star.p.bones.Head; placeFoes(crowd, foes, star.look.mul); showStar();
  crowd.on(SEG.conc.s0 + 11, () => { G.trains.push(G.bl = new Run(st.trains.bl, {in: 3.6, hold: true, dwell: 26})); sfx.say('往頂埔列車即將進站'); });
  crowd.on(SEG.pass.s0 + 1, () => { G.trains.push(Object.assign(new Run(st.trains.ol, {sound: false}), {ph: 'out', t: 0})); sfx.train(); });
  hint(touch.on ? '左邊拖曳往任何方向走，推到底是跑。右邊畫面拖曳轉視角' : 'W 往看的方向走，S 轉身往回，拖曳滑鼠或 Q E 轉視角，Shift 跑'); sfx.say('歡迎搭乘台北捷運'); if (!window.__bot) grabMouse();
  $('c').focus();
};

// ---------------------------------------------------------------- damage
const wp = new THREE.Vector3();
// After any hit nothing can touch her for three seconds: no bumps, no stains, nothing falls off, nobody grabs her.
const SAFE = 3, guard = () => { G.safe = SAFE; };
const lose = (why, prob) => {
  if (G.safe > 0 || !star.have.length || Math.random() > prob * (star.look.mul * 1.5 - .7)) return false; const d = star.drop(); if (!d) return false;
  const g = buildLoose(d.key, star.look), s = clamp(pl.s + (Math.random() < .55 ? -1 : 1) * R(.8, 1.8), 0, LEN - 1), seg = segAt(s), W = Math.min(seg.W, segAt(pl.s).W) - .5, x = clamp(pl.x + R(-.8, .8), seg.esc && pl.x > .27 ? .7 : -W, seg.esc && pl.x <= .27 ? -.4 : W);
  star.p.root.getWorldPosition(wp); const ring = new THREE.Mesh(new THREE.RingGeometry(.26, .32, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({color: '#ffd23e', transparent: true, toneMapped: false, depthWrite: false})); ring.position.y = .03;
  const h = new THREE.Group(); h.add(g, ring); v.scene.add(h); G.loose.push({g: h, o: g, ring, key: d.key, s, x, t: 0, from: wp.clone().setY(wp.y + 1.3)}); sfx.drop(); toast(why + NAMES[d.key] + '掉了，快撿'); itemList(); hint(touch.on ? '掉在後面就把搖桿往下拉，她會轉身走回去' : '掉在後面就按 S，她會轉身走回去撿', 'turn'); return true;
};
const hurt = (cloth, make) => { if (G.safe > 0) return; G.cloth = clamp(G.cloth - cloth, 0, 100); if (make) { G.make = clamp(G.make - make, 0, 100); if (star.setMakeup(G.make)) star.p.root.userData.f = 1; } };
// What people say to you. Everybody is late and nobody is in the mood.
const SAY = {
  bump: ['幹嘛啦！', '小姐，妳是不是撞到我了？', '走路看路好不好！', '欸！會痛欸！', '趕什麼趕啊？', '妳撞到我了欸！', '眼睛長哪裡啊？', '撞到人不用道歉喔？'],
  push: ['妳想怎樣？', '推什麼推啦！', '借過不會用講的喔？', '小姐，排隊好嗎？', '有沒有禮貌啊？', '兇什麼兇啊？', '哇，很急是不是？', '好啦好啦，妳先走！'],
  kick: ['誰的東西亂丟啊？', '欸，地上有東西！', '不要蹲在路中間啦！'],
  mood: ['前面到底在幹嘛啦？', '不要擠啦！', '很慢欸！', '又誤點喔？', '熱死了，煩欸！', '先下車再上車好不好！', '可以走快一點嗎？', '每天都這樣，受不了']
};
const talk = (n, k, o = {}) => { // a line above the head, spoken from that side, never the same one twice running
  const L = SAY[k]; let i = Math.random() * L.length | 0; if (i === talk['_' + k]) i = (i + 1) % L.length; talk['_' + k] = i; const line = say(L[i]), id = n.p.root.id;
  G.talk = {n, say: line, t: 1.1 + line.length * .13, wait: o.after ? .45 : 0}; sfx.person(line, {level: k === 'mood' ? 0 : 2, role: n.f ? 'w' : 'm', rate: .88 + id % 7 * .04, pan: clamp(((n.x - pl.x) * Math.cos(G.ly) - (n.s - pl.s) * Math.sin(G.ly)) * .4, -.8, .8), vol: k === 'mood' ? .55 : 1, ...o});
};
const PUSH = .3;                                // chance that pushing costs you something
const bump = n => {
  const rel = Math.hypot(pl.vs - n.vs, pl.vx - (n.vx || 0)), soft = pl.side > .6;
  if (soft && rel < 1.9) { if (!n.used) { n.used = true; } return; }
  if (G.safe > 0 || G.cool > 0 || n.hit > 0) return; G.cool = 1.0; n.hit = 2.5; G.hits++; G.stop = .32; G.wob = (n.x > pl.x ? 1 : -1) * .22; G.shake = calm ? 0 : .5; sfx.bump(); n.x0 += Math.sign(n.x - pl.x || 1) * .22; talk(n, G.pick ? 'kick' : 'bump');
  if (G.pick) { const l = G.pick.l; G.pick = null; l.vs = Math.sign(n.vs || 1) * 1.6; l.vx = R(-.8, .8); hurt(3, 0); toast(NAMES[l.key] + '被踢走了'); return guard(); }
  if (n.kind === 'drink' && !n.used) { n.used = true; sfx.splash(); star.stain('#5e3216', 11); hurt(15, 0); toast('奶茶潑到衣服了'); n.prop(null); }
  else if (n.kind === 'umbrella' && !n.used) { n.used = true; sfx.splash(); star.stain('#4c5a68', 8); hurt(9, 8); toast('濕傘蹭了一身水'); }
  else if (n.kind === 'backpack') { hurt(4, 0); if (!lose('背包勾到，', .85)) toast('被背包撞到'); }
  else if (n.kind === 'suitcase') { hurt(5, 0); if (!lose('行李箱勾到，', .6)) toast('被行李箱絆到'); }
  else if (n.kind === 'zombie') { hurt(3, 0); if (!lose('低頭族急停，', .4)) toast('低頭族突然停下來'); }
  else { hurt(rel > 2.6 ? 6 : 4, 0); sfx.cloth(); if (!lose('撞到人，', rel > 2.4 ? .55 : .25)) toast(rel > 2.4 ? '跑太快，撞上了' : '擠到了，衣服皺了'); }
  guard();
};

// ---------------------------------------------------------------- the people who come for you
const bubble = (t, d = 700) => { $('say').textContent = t; $('say').className = 'on'; clearTimeout(bubble.t); bubble.t = setTimeout(() => $('say').className = '', d); };
const mine = (l, level, cut) => sfx.person(l, {role: who.male ? 'pm' : 'pf', level, cut});
const reply = t => { const l = say(t); G.talk = {n: {live: true, root: star.p.root, p: star.p}, say: l, t: 1.4, wait: 0}; return mine(l, 3); };
const X = {sfx, reply, live: () => crowd.live, kid: (t, p, pan) => sfx.person(say(t), {role: 'k', level: 1, rate: p, pan: clamp(pan, -.8, .8)}), say: (t, role, level = 2) => sfx.person(role === 'a' && level === 1 ? t : say(t), {role, level}), can: () => mode === 'run' && G.safe <= 0 && G.cool <= 0 && !G.held, meet(id, tip) { G.met[id] ||= 'ok'; hint(tip); G.quiet = G.t + 3.6; },
  smack(n, id) {
    G.cool = 1.4; G.hits++; G.stop = .35; G.met[id] = 'hit'; G.wob = (n.x > pl.x ? 1 : -1) * .3; G.shake = calm ? 0 : .7; pl.vx = Math.sign(pl.x - n.x || 1) * 3; sfx.bump();
    if (id === 'aunt') { n.speak('哎唷！小姐妳走路要看啦', 2.2); X.say('哎唷！小姐妳走路要看啦', 'a'); hurt(6, 3); if (!lose('購物袋掃到，', .9)) toast('被阿姨的購物袋掃到'); }
    else if (id === 'kids') {
      const l = Math.random() < .5 ? '阿姨對不起！' : '哎唷！阿姨妳擋到我了'; n.speak(l, 1.8); X.say(l, 'k'); hurt(2, 0);
      if (!lose('小朋友撞上來，', .25)) toast('被小朋友撞到');
    }
    else { n.speak('歹勢歹勢…嗝', 2.2); X.say('歹勢歹勢…嗝', 'u'); sfx.splash(); star.stain('#cbbd84', 9); hurt(12, 4); toast('米酒灑到衣服上了'); }
    guard();
  },
  grab(n) { $('say').className = ''; G.held = n; G.talk = null; n.go('held'); G.q = {i: 0, miss: 0, t: 0, z: R(.3, .7), w: .27, wait: .5}; document.body.dataset.held = 1; sfx.cloth(); G.wob = .2; qui(); }
};
// Being held: smile, turn, wave goodbye. Press on the pink three times and she glides out; rush it and the dress pays.
const EXIT = [['微笑', '不好意思～'], ['轉身', '你認錯人了'], ['揮手', '掰掰～']];
const qui = () => { const q = G.q; $('qsteps').innerHTML = EXIT.map(([n], i) => `<li class="${i < q.i ? 'ok' : i === q.i ? 'now' : ''}">${n}</li>`).join(''); $('qz').style.left = (q.z - q.w / 2) * 100 + '%'; $('qz').style.width = q.w * 100 + '%'; };
const letGo = grace => {
  const n = G.held, q = G.q; G.held = null; delete document.body.dataset.held; n.go('stun'); G.cool = 1.6; pl.vs = 2; pl.dir = 0; G.spin = calm ? 0 : 1; G.stop = 0;
  if (grace) { if (G.met.brother !== 'torn') G.met.brother = 'grace'; n.speak('…喔，好。', 2); X.say('…喔，好。', 'b', 3); toast('優雅脫身', false); sfx.pick(); }
  else { G.met.brother = 'torn'; n.speak('蛤？不是喔…', 2); X.say('蛤？不是喔…', 'b', 3); if (q.miss < 5 || !lose('硬扯開，', 1)) toast('掙脫了，衣服被扯皺'); }
  guard();
};
const held = (I, dt) => {
  const q = G.q; q.t += dt; q.wait -= dt; G.t0 = 0; pl.vs = pl.vx = pl.real = 0; pl.side += -pl.side * Math.min(1, dt * 9); G.heat = clamp(G.heat - 6 * dt, 0, 100); G.cool -= dt;
  q.m = .5 - .5 * Math.cos(q.t * 2 * PI / (1.9 - q.i * .22)); $('qm').style.left = q.m * 100 + '%'; const press = I.side && !G.was; G.was = I.side; if (!press || q.wait > 0) return; q.wait = .28;
  if (Math.abs(q.m - q.z) < q.w / 2 + .02) { bubble(EXIT[q.i][1], 900); mine(EXIT[q.i][1], 3, true); sfx.good(q.i); q.i++; q.w -= .035; q.z = q.z > .5 ? R(.2, .42) : R(.58, .8); if (q.i > 2) return letGo(!q.miss); }
  else { q.miss++; hurt(4, 1); sfx.cloth(); G.wob = (q.miss % 2 ? 1 : -1) * .22; $('qte').classList.remove('no'); void $('qte').offsetWidth; $('qte').classList.add('no'); if (q.miss > 4) return letGo(false); }
  qui();
};
// on an upright phone the thumbs own the bottom: tags and voices from behind stay above them
const low = (up, k) => touch.on && innerHeight > innerWidth ? innerHeight - up : innerHeight * k;
const tagAt = (e, x, y) => { const w = e.offsetWidth / 2 + 8; e.style.transform = `translate(${clamp(x, w, innerWidth - w)}px,${clamp(y, 110, low(186, .84))}px) translate(-50%,-100%)`; };
const pickTag = () => { // what lies on the floor, where it is, and the key to pick it up
  const e = $('pk'), l = mode === 'run' && !G.held && !G.pick && (G.near || G.loose.find(l => l.t > .5)); e.hidden = !l; if (!l) return;
  const near = l === G.near, ds = l.s - pl.s, dx = l.x - pl.x, far = Math.hypot(ds, dx).toFixed(0), a = wrap(Math.atan2(dx, ds) - G.ly); wp.copy(l.g.position); wp.y += .42; wp.project(v.cam);
  const out = wp.z > 1 || Math.abs(wp.x) > .96 || Math.abs(wp.y) > .98, side = out && Math.abs(a) < 2.1, t = near ? (touch.on ? '撿起' : 'F 撿起') + NAMES[l.key] : NAMES[l.key] + (!out ? (far > 3 ? `　${far} 公尺` : '') : side ? `　${a > 0 ? '右' : '左'}邊 ${far} 公尺` : `　後面 ${far} 公尺${touch.on ? '' : '，按 S 轉身'}`);
  if (e.textContent !== t) e.textContent = t; e.classList.toggle('near', near);
  if (!out) tagAt(e, (wp.x + 1) / 2 * innerWidth, (1 - wp.y) / 2 * innerHeight); else tagAt(e, side ? (a > 0 ? innerWidth : 0) : innerWidth / 2, side ? innerHeight * .6 : low(186, .84));
};
const bubs = dt => { // speech bubbles follow heads; someone behind you is shown at the bottom edge
  pickTag(); if (G.talk) { if (G.talk.wait > 0) G.talk.wait -= dt; else if ((G.talk.t -= dt) <= 0) G.talk = null; } const T = G.talk && !(G.talk.wait > 0) ? G.talk : null, c = v.cam; [...foes.all, T ? {live: T.n.live && T.n.root.visible, say: T.say, p: T.n.p} : {}].forEach((f, i) => { const e = $('u' + i), on = f.live && f.say && mode !== 'pick'; e.classList.toggle('on', !!on); if (!on) return; f.p.bones.Head.getWorldPosition(wp); wp.y += .27; wp.project(c); const back = wp.z > 1; if (back && i > 2) { e.classList.remove('on'); return; } const t = back ? '後面：' + f.say : f.say; if (e.textContent !== t) e.textContent = t; const w = e.offsetWidth / 2 + 8, x = back ? innerWidth / 2 : clamp((wp.x + 1) / 2 * innerWidth, w, innerWidth - w), y = back ? low(316, .8) : clamp((1 - wp.y) / 2 * innerHeight, mode === 'run' ? 110 : 52, innerHeight * .8); if (back && f.ph === 'done') { e.classList.remove('on'); return; } e.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; });
};

// the three safe seconds: a blue ring at her feet and a countdown on the little mirror
let halo = null;
const shield = () => {
  const k = mode === 'run' && G.safe > 0 ? G.safe / SAFE : 0, e = $('safe') || document.createElement('i'); e.hidden = !k; if (!k) { if (halo) halo.visible = false; return; }
  if (!halo) { halo = new THREE.Mesh(new THREE.RingGeometry(.4, .47, 48).rotateX(-PI / 2), new THREE.MeshBasicMaterial({color: '#7cc0ff', transparent: true, toneMapped: false, depthWrite: false})); v.scene.add(halo); }
  halo.visible = true; halo.position.copy(star.p.root.position); halo.position.y += .035; halo.material.opacity = Math.min(.95, k * 2.4);
  const t = say('無敵 ' + Math.ceil(G.safe)); if (e.textContent !== t) e.textContent = t; e.style.setProperty('--v', k);
};

// ---------------------------------------------------------------- particles (sneeze mist, sweat)
const mist = {p: [], make() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), l = g.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, 'rgba(255,255,255,.8)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: t, transparent: true, depthWrite: false, opacity: 0})); s.visible = false; v.scene.add(s); this.p.push({s, t: 9, v: new THREE.Vector3()}); } },
  puff(pos, dir) { for (const q of this.p) { q.t = 0; q.s.visible = true; q.s.position.copy(pos); q.v.copy(dir).multiplyScalar(R(.8, 2.6)).add(new THREE.Vector3(R(-.4, .4), R(-.3, .3), R(-.4, .4))); } },
  step(dt) { for (const q of this.p) { if (!q.s.visible) continue; q.t += dt; q.v.multiplyScalar(Math.exp(-dt * 2.4)); q.s.position.addScaledVector(q.v, dt); q.s.scale.setScalar(.08 + q.t * .4); q.s.material.opacity = Math.max(0, .42 - q.t * .3); if (q.t > 1.4) q.s.visible = false; } }};

// ---------------------------------------------------------------- the player
const limits = s => { const g = segAt(s), i = Object.values(SEG), nx = i[i.indexOf(g) + 1]; let W = g.W; if (nx && nx.W < W) W = Math.min(W, nx.W + (g.s1 - s) * 1.6); return W - .27; };
const COLS = [[SEG.conc.s0 + 4.4, 5.2, .36], [SEG.conc.s0 + 4.4, -5.2, .36], [SEG.conc.s0 + 8.8, 5.3, 1.05], ...[4, 16].flatMap(d => [[SEG.blue.s0 + d, 3.3, .4], [SEG.blue.s0 + d, -3.3, .4]]), ...[6.5, 14.5, 22.5, 30].map(d => [SEG.orange.s0 + d, 0, .46])];
// Everything is relative to where the camera looks: f = forwards, x = to the right, any angle in between.
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const input = () => {
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), run = !!(keys.ShiftLeft || keys.ShiftRight), side = !!keys.Space || touch.side, abs = false;
  if (touch.x || touch.y) { x = touch.x; f = touch.y; run = Math.hypot(x, f) > .9; if (f > 0 && Math.abs(x) < f * .16) x = 0; }
  let pick = false; if (window.__bot) { ({f = 0, x = 0, run = false, side = false, pick = false} = window.__bot(pl, G, crowd)); abs = true; } // test runs steer along the route
  return {f, x, run, side, abs, pick: pick || !!keys.KeyF || touch.pick};
};
const turnCam = d => { G.ly += d; if (G.rev) G.rev.b += d; else G.goal = null; G.lk = 0; };
// 借過 really pushes. It works every time, and three times in ten something of yours comes off.
const excuse = () => {
  if (mode !== 'run' || G.exc > 0 || G.pick) return; G.exc = .8; const L = crowd.excuse(pl); bubble('借過！'); if (!L.length) return;
  sfx.cloth(); sfx.whoosh(); G.wob = L[0].sd * -.12; mine('借過！', 2); talk(L[0], 'push', {after: true}); hint('推人很快，但有三成機率自己掉東西', 'push');
  if (G.safe <= 0 && Math.random() < PUSH) { if (!lose('推太大力，', 99)) { hurt(5, 0); toast('推太大力，衣服扯皺了'); } guard(); }
};
const move = dt => {
  const I = input(); if (G.held) { G.pick = null; pl.low += -pl.low * Math.min(1, dt * 9); return held(I, dt); }
  if (I.pick && G.near && !G.pick) { G.pick = {l: G.near, t: 0}; sfx.cloth(); } if (G.pick) { if (G.pick.l.dead) G.pick = null; else { I.f = I.x = 0; I.run = I.side = false; } }
  pl.low += ((G.pick ? 1 : 0) - pl.low) * Math.min(1, dt * 9); const g = segAt(pl.s), slope = g.drop && !g.esc ? .74 : 1, escR = g.esc && pl.x > .27;
  G.cool -= dt; G.safe -= dt; G.stop -= dt; G.exc -= dt;
  // which way: straight from the camera. Pulling back turns her round and swings the camera behind her.
  const L = Math.hypot(I.f, I.x), go = L > .2, a = go ? Math.atan2(I.x, I.f) : 0;
  if (go && !I.abs && Math.abs(a) > (G.rev ? 1.9 : 2.2)) { G.rev ||= {b: G.ly}; pl.dir = G.rev.b + a; G.goal = pl.dir; } else { G.rev = null; if (go) pl.dir = (I.abs ? 0 : G.ly) + a; }
  const dc = Math.cos(pl.dir), dn = Math.sin(pl.dir); if (I.side && !G.was) excuse(); G.was = I.side;
  pl.side += ((I.side ? 1 : 0) - pl.side) * Math.min(1, dt * 9);
  const running = I.run && go && !I.side && G.stop <= 0;
  let want = go ? (running ? 3.35 : I.side ? 1.2 : 2.05) * Math.min(1, L / .5) * (1 + .36 * Math.abs(Math.sin(2 * a))) : 0; want *= slope * (g.esc ? .8 : 1); if (G.stop > 0) want *= .1;
  { const k = Math.min(1, dt * (want < Math.hypot(pl.vs, pl.vx) ? 10 : 7)); pl.vs += (want * dc - pl.vs) * k; pl.vx += (want * dn - pl.vx) * k; }
  let s = Math.max(-1.5, pl.s + (pl.vs + (escR ? .55 : 0)) * dt), x = pl.x + pl.vx * dt;
  // walls, dividers, columns
  // heading for an open train door: you are drawn to its middle, and people getting off cannot wash you past it
  const into = go && dn > .35 && x > 2.9 && segAt(s).id === 'orange' && G.or?.isOpen ? DOORS.find(d => Math.abs(d - s) < 1.25) : undefined; if (into !== undefined) s += clamp((into - s) * 7, -2.2, 2.2) * dt;
  const gs = segAt(s), door = gs.id === 'orange' && G.or?.isOpen && DOORS.some(d => Math.abs(d - s) < .72); let W = door ? 5.6 : limits(s); if (Math.abs(x) > W) { const nx = Math.sign(x) * W; if (Math.abs(pl.x) - W > .25) { s = pl.s; pl.vs *= .4; x = pl.x - Math.sign(pl.x) * dt * 1.6; } else x = nx; }
  if (gs.esc) { const wasIn = segAt(pl.s) === gs, right = wasIn ? pl.x > .27 : x > .27; x = right ? clamp(x, .68, 1.38) : clamp(x, -1.8, -.32); }
  if (gs.id === 'stair') { const wasIn = g.id === 'stair', right = wasIn ? pl.x > 0 : x > 0; x = right ? clamp(x, .3, 1.8) : clamp(x, -1.8, -.3); }
  if (gs.id === 'hall' && s - gs.s0 > 7.4 && s - gs.s0 < 10.9) x = Math.min(x, 1.8);
  if (gs.id === 'orange') { const open = G.or?.isOpen, d = DOORS.find(d => Math.abs(d - s) < .72); if (open && d && x > 4.2) { s += (d - s) * dt * 6; if (x > 5.1) return board(d); x = Math.min(x, 5.3); } else x = Math.min(x, 4.42); s = Math.min(s, gs.s1 - .5); }
  for (const [cs, cx, r] of COLS) { const a = s - cs, b = x - cx, d = Math.hypot(a, b), m = r + .24; if (d < m && d > 0) { s = cs + a / d * m; x = cx + b / d * m; if (Math.abs(b) < .12) x += dt * 1.4; } }
  // ticket gates, from either side
  if (Math.abs(s - GATE) < 1.25) {
    let i = 0; LANES.forEach((L, k) => { if (Math.abs(L - x) < Math.abs(LANES[i] - x)) i = k; }); const front = pl.s < GATE, dx = x - LANES[i];
    if (Math.abs(pl.s - GATE) >= 1.25) {
      const red = front && !G.lanes[i]; if (red || Math.abs(dx) > .42) { s = GATE + (front ? -1.251 : 1.251); if (!red) x = pl.x - Math.sign(dx) * dt * 2; else if (!G.denied) { G.denied = 1; sfx.deny(); toast('這道閘門亮紅燈，換一道'); } }
    } else x = LANES[i] + clamp(dx, -.42, .42);
    if ((pl.s - GATE + .6) * (s - GATE + .6) < 0) { sfx.beep(); G.denied = 0; }
  }
  // people
  let hit = null;
  for (const n of crowd.live) {
    const a = n.s - s, b = n.x - x, fw = a * dc + b * dn; if (!n.root.visible && fw < 0 || n.boss && (n.ph === 'stun' || n.ph === 'done')) continue; const need = n.r + (pl.side > .5 ? .13 : .22), d = Math.hypot(a * .92, b);
    if (d < need) { const k = (need - d) * (into !== undefined ? .2 : 1); if (into !== undefined && d > .001) n.s += a / d * (need - d) * .5; if (d > .001) { x -= b / d * k; s -= a / d * k * (fw > 0 ? 1 : .3); n.x += b / d * k * .4; } if (fw > -.15 && !n.boss) hit ||= n; }
    if (n.kind === 'sneeze' && !n.used && a > .2 && a < 2.7 && !n.arm) { n.arm = .75; n.sneeze = 1.3; n.face = -Math.sign(n.x) * PI / 2; sfx.sneeze(); }
    if (n.arm) { n.arm -= dt; if (n.arm <= .35 && !n.used) { n.used = true; const o = at(n.s, n.x), q = at(n.s, 0); wp.set(o.x, o.y + 1.5, o.z); } if (n.used && !n.puffed) { n.puffed = 1; const o = {...at(n.s, n.x)}, q = at(n.s - .4, n.x - Math.sign(n.x) * 1); mist.puff(new THREE.Vector3(o.x, o.y + 1.5, o.z), new THREE.Vector3(q.x - o.x, -.15, q.z - o.z).normalize()); if (Math.abs(n.s - s) < 1.7 && Math.abs(b) < 2.1 && G.safe <= 0) { hurt(3, 11); toast('噴嚏正面命中，妝花了'); guard(); } } }
  }
  if (hit) bump(hit);
  x = pl.x + clamp(x - pl.x, -5 * dt, 5 * dt); W = door ? 5.6 : limits(s); x = clamp(x, -Math.max(W, Math.abs(pl.x)), gs.id === 'orange' ? 5.3 : Math.max(W, Math.abs(pl.x)));
  const q = Math.max(dt, .001), ds = (s - pl.s) / q - (escR ? .55 : 0), real = Math.min(4, Math.hypot(ds, (x - pl.x) / q)); pl.real = go ? real : Math.min(real, .2); pl.s = s; pl.x = x;
  // heat and makeup
  G.heat = clamp(G.heat + (running ? 6.4 : go ? -3.4 : -7) * dt, 0, 100);
  if (G.heat > 50) { hurt(0, (G.heat - 50) / 50 * 2.5 * dt); hint('流汗會讓妝花掉，走一段降溫', 'heat'); }
  // steps
  pl.foot += pl.real * dt; if (pl.foot > (running ? 1.15 : .74)) { pl.foot = 0; sfx.step(running, !!g.esc, G.heat > 45); }
  // dropped things
  G.near = null; let nd = 9;
  for (const l of G.loose) {
    l.t += dt; const o = at(l.s, l.x), u = Math.min(1, l.t / .55); l.g.position.set(o.x, o.y, o.z); l.o.position.set((l.from.x - o.x) * (1 - u), (l.from.y - o.y) * (1 - u) + Math.sin(u * PI) * .35 + .16, (l.from.z - o.z) * (1 - u)); l.o.rotation.y += dt * 1.6; l.ring.material.opacity = .55 + Math.sin(l.t * 7) * .35; l.ring.visible = u >= 1;
    // on the floor it is fair game: passers-by kick it along, five kicks and it is gone
    if (l.vs || l.vx) { l.s = clamp(l.s + (l.vs || 0) * dt, .3, LEN - 1); l.x = clamp(l.x + (l.vx || 0) * dt, -limits(l.s), limits(l.s)); const k = Math.exp(-dt * 5); l.vs *= k; l.vx *= k; if (Math.abs(l.vs) < .02) l.vs = l.vx = 0; }
    if (l.x > .27 && segAt(l.s).esc) l.s += .55 * dt;
    l.kc = (l.kc || 0) - dt; if (u >= 1 && l.kc <= 0) for (const n of crowd.live) if (n.cur > .3 && Math.hypot(n.s - l.s, n.x - l.x) < .27) { l.kc = .9; l.kick = (l.kick || 0) + 1; l.vs = Math.sign(n.vs) * 1.5; l.vx = R(-.7, .7); if (Math.abs(l.s - s) < 6) sfx.kick(); if (G.pick?.l === l) { G.pick = null; toast(NAMES[l.key] + '被踢走了'); } break; }
    l.ring.material.color.set(l.kick > 4 || l.t > 32 ? '#ff4a36' : '#ffd23e');
    const far = Math.hypot(l.s - s, l.x - x); if (u >= 1 && far < 1.05 && far < nd) { nd = far; G.near = l; }
    if (G.pick?.l === l) { G.pick.t += dt; if (G.pick.t > 1.1) { l.dead = 1; G.pick = null; star.pick(l.key); sfx.pick(); toast(NAMES[l.key] + '撿回來了', false); itemList(); } }
    else if (l.kick > 6 || l.t > 45 || Math.abs(l.s - s) > 32) { l.dead = 1; toast(NAMES[l.key] + (l.kick > 6 || l.t > 45 ? '被踩壞了' : '留在後面了')); }
    if (l.dead) v.scene.remove(l.g);
  }
  G.loose = G.loose.filter(l => !l.dead);
  // section hints
  if (g.esc && g.id === 'esc1') hint('手扶梯站右邊、走左邊；樓梯那側要逆著人走', 'esc'); if (g.id === 'conc') hint('走亮綠箭頭的閘門', 'gate'); if (g.id === 'blue' && Math.abs(pl.x) > 3.9 && (pl.x < 0 ? st.trains.bl : st.trains.br).open > .5) hint('這是板南線。要搭的是中和新蘆線，往前下樓梯轉乘', 'wrong'); if (g.id === 'blue' && pl.s > g.s0 + 8) hint('整個月台都往這座樓梯擠', 'stair'); if (g.id === 'orange') hint(G.or?.isOpen ? '門開了，往右邊上車，每個門都可以進' : '在右邊月台門前等車', G.or?.isOpen ? 'go' : 'wait');
};
const pose = dt => {
  const o = at(pl.s, pl.x), p = star.p, r = pl.real || 0; p.root.position.set(o.x, o.y, o.z); pl.h = o.h; shine(LIGHT, pl.s, p.root.position, G.aboard ? crowd.car : null);
  const dir = mode === 'run' && G.pick ? Math.atan2(G.pick.l.x - pl.x, G.pick.l.s - pl.s) : mode === 'run' ? pl.dir + pl.side * 1.05 : pl.yaw, d = wrap(dir - pl.yaw); pl.yaw += d * Math.min(1, dt * 9);
  G.wob *= Math.exp(-dt * 5); G.spin = Math.max(0, G.spin - dt / .75); p.root.rotation.set(0, PI - o.h - pl.yaw + (1 - Math.cos(G.spin * PI)) * PI, 0); p.root.rotateZ(G.wob + (crowd.sway || 0)); star.blob.visible = !o.g.drop;
  const F = star.F, man = F === 'm'; if (r < .25) p.play(fin?.clip || F + 'idle', .3); else if (r < 1.3) p.play(F + 'walk', .2, clamp(r / (man ? 1.01 : 1.21), .6, 1.4)); else if (r < 2.5) p.play(F + 'fast', .2, r / (man ? 1.5 : 1.53)); else p.play('run', .2, r / 2.77);
  p.kept ||= []; while (p.kept.length) { const [b, q] = p.kept.pop(); b.quaternion.copy(q); } p.update(dt); blink(p, dt); if (mode === 'end') star.blob.position.y = .012 + fin.pose(dt); const low = mode === 'run' ? pl.low || 0 : 0; if (low > .02) crouch(p, low, G.pick && G.pick.l.g.getWorldPosition(wp).clone()); if (mode !== 'end') star.blob.position.y = .012 + .44 * low;
};
// eyelids
const LQ = new THREE.Quaternion(), LAX = new THREE.Vector3(0, 0, 1);
const blink = (p, dt) => { p.blink -= dt; const t = p.blink; if (t < -.18) p.blink = R(1.8, 4.6); const k = t < 0 ? Math.sin(clamp(-t / .18, 0, 1) * PI) : 0; for (const [b, q] of p.lids) { b.quaternion.copy(q); if (k > .01) b.quaternion.multiply(LQ.setFromAxisAngle(LAX, k * LID)); } };
let LID = .95;

// ---------------------------------------------------------------- camera
const cp = new THREE.Vector3(), ct = new THREE.Vector3(), camT = new THREE.Vector3(), camP = new THREE.Vector3();
const look3 = {id: null, x: 0, y: 0};
const showStar = () => { if (star) star.p.root.traverse(o => { if (crowd.first && mode === 'run') o.layers.disable(0); else o.layers.enable(0); }); };
const VIEWS = ['遠景', '近景', '第一人稱'], nextView = () => { G.view = (G.view + 1) % 3; $('vw').textContent = VIEWS[G.view]; hint('視角：' + VIEWS[G.view] + (touch.on ? '。拖曳畫面轉視角' : '。滑鼠或 Q E 轉視角')); store.set('mrtview', G.view); };
const room = (top, bottom, mid) => { const H = innerHeight, a = top ? $(top).getBoundingClientRect().bottom + 6 : 0, b = $(bottom).getBoundingClientRect().top - 8; v.cam.setViewOffset(innerWidth, H, 0, (H - a - b) / 2 * mid, innerWidth, H); return Math.max(.2, (b - a) / H); };
const camera = (dt, snap) => {
  const c = v.cam, tall = innerHeight > innerWidth; let fov = tall ? 66 : 55;
  if (mode === 'pick') {
    const o = at(pl.s, 0), f = face ? 1 : 0; G.fk = (G.fk ?? 0) + (f - (G.fk ?? 0)) * (snap ? 1 : 1 - Math.exp(-dt * 5)); const k = G.fk, d = THREE.MathUtils.lerp(tall ? 5.6 : 4.5, tall ? 1.25 : .95, k), up = who.male ? .085 * k : 0; fov = THREE.MathUtils.lerp(36, 30, k); const free = tall ? room($('lead').offsetHeight ? 'lead' : 'name', 'sex', 1) : 0;
    const sw = calm ? 0 : Math.sin(G.idle * .5) * .12 * (1 - k * .4); cp.set(o.x + Math.sin(sw) * d, o.y + up + THREE.MathUtils.lerp(1.25, 1.62, k), o.z + Math.cos(sw) * d); ct.set(o.x, o.y + up + THREE.MathUtils.lerp(tall ? .93 : .98, tall ? 1.58 : 1.6, k), o.z); if (tall) fov = 2 * Math.atan(THREE.MathUtils.lerp(2.02, .56, k) / free / 2 / d) * 180 / PI; pl.yaw = PI + (G.turn || 0);
    c.position.copy(cp); c.lookAt(ct); if (!tall) c.setViewOffset(innerWidth, innerHeight, innerWidth * .17, 0, innerWidth, innerHeight);
  } else if (mode === 'run') {
    c.clearViewOffset(); G.camx += (pl.x - G.camx) * (1 - Math.exp(-dt * 7)); G.orb = Math.max(0, G.orb - dt / 1.5);
    // the camera stays where you point it. It swings behind her after a turn, and lines up gently in narrow passages.
    const turn = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0), me = {...at(pl.s, pl.x)}, g = segAt(pl.s);
    if (turn) turnCam(turn * dt * 2.7); G.lk += dt;
    if (G.held) { G.ret ??= G.ly; if (G.lk > .4) G.ly += wrap(Math.atan2(G.held.x - pl.x, G.held.s - pl.s) + (pl.x > 0 ? 1.15 : -1.15) - G.ly) * (1 - Math.exp(-dt * 4)); }
    else {
      if (G.ret != null) { G.goal = G.ret; G.ret = null; }
      if (G.goal != null) { let d = wrap(G.goal - G.ly); if (Math.abs(d) > 2.9) d = Math.abs(d) * (pl.x < 0 ? -1 : 1); G.ly += clamp(d * (1 - Math.exp(-dt * 6)), -6.5 * dt, 6.5 * dt); if (Math.abs(d) < .01) G.goal = null; }
      else if (G.lk > 1.5 && pl.real > .5 && g.W < 3 && !look3.id) { const d = wrap((Math.cos(G.ly) > 0 ? 0 : PI) - G.ly); if (Math.abs(d) < .4) G.ly += d * (1 - Math.exp(-dt * 1.2)); }
      if (G.lk > 1.5 && pl.real > .5) G.lp *= Math.exp(-dt * 1.5);
    }
    const ly = G.ly, c0 = Math.cos(ly), s0 = Math.sin(ly), first = G.view === 2 && G.orb <= 0; if (first !== !!crowd.first) { crowd.first = first; showStar(); }
    if (first) {
      const n = at(pl.s + c0 * 2.5, G.camx), dy = clamp((n.y - me.y) / 2.5, -.4, .4) * .7, h = me.h + ly, bob = calm ? 0 : Math.sin(pl.foot / .74 * PI) * .018; cp.set(me.x + Math.sin(h) * .06, me.y + 1.55 - .72 * (pl.low || 0) + bob, me.z - Math.cos(h) * .06); ct.set(cp.x + Math.sin(h), cp.y - .07 - .75 * (pl.low || 0) + dy + G.lp, cp.z - Math.cos(h)); fov = tall ? 78 : 68; G.camy = undefined;
    } else {
    const back = G.view ? (tall ? 2.2 : 1.75) : (tall ? 3.3 : 2.75), low = g.drop ? .08 : 0, aw = Math.abs(c0), clip = q => clamp(q, -4.5, LEN + .3);
    // behind her and a little to the right; a wall in the way pushes the camera along it instead of into her
    const raw = pl.s - c0 * back - s0 * .34, bw = limits(clamp(raw, 0, LEN - .01)) - .05, off = clamp(G.camx * (1 - .14 * aw) + c0 * .34 - s0 * back, -bw, bw), side = Math.abs(off - pl.x), room = back * .72, need = side < room ? Math.sqrt(room * room - side * side) : 0;
    if (aw > .2) G.cs = Math.sign(c0); const along = Math.abs(raw - pl.s); G.csh += ((along < need ? pl.s - G.cs * need - raw : 0) - G.csh) * (snap ? 1 : 1 - Math.exp(-dt * 8));
    const a = {...at(clip(raw + G.csh), off)}, f = {...at(clip(pl.s + c0 * 3.4), G.camx * (1 - .2 * aw) + s0 * 3.4)};
    const ya = THREE.MathUtils.lerp(me.y, a.y, .62) + 1.98 - low - G.lp * 1.6 - (G.view ? .16 : 0), yt = THREE.MathUtils.lerp(me.y, f.y, .55) + 1.12 + G.lp; if (G.camy === undefined) { G.camy = ya; G.cty = yt; } const k = 1 - Math.exp(-dt * 9); G.camy += (ya - G.camy) * k; G.cty += (yt - G.cty) * k;
    const sq = clamp(Math.abs(G.csh) / 1.2, 0, 1); cp.set(a.x, G.camy + sq * .25, a.z); ct.set(f.x, G.cty, f.z); if (sq > .01) { ct.x += (me.x + Math.sin(me.h + ly) * .7 - ct.x) * sq; ct.z += (me.z - Math.cos(me.h + ly) * .7 - ct.z) * sq; }
    if (G.orb > 0) { const e = G.orb * G.orb * (3 - 2 * G.orb), an = e * PI, r = back + e * 1.4, w = Math.min(1, G.orb * 4); cp.x += (me.x + Math.sin(an) * r * .9 + (off - me.x) * (1 - e) - cp.x) * w; cp.z += (me.z + Math.cos(an) * r - cp.z) * w; ct.x += (me.x - ct.x) * e; ct.z += (me.z - ct.z) * e; }
    }
    G.shake *= Math.exp(-dt * 7); if (G.shake > .01) { cp.x += R(-1, 1) * .05 * G.shake; cp.y += R(-1, 1) * .05 * G.shake; }
    c.position.copy(cp); c.lookAt(ct);
  } else if (mode === 'board' || mode === 'end') {
    const sg = G.sg, k = G.ek = Math.min(1, (G.ek || 0) + dt / 3.2), e = k * k * (3 - 2 * k), Q = fin.shot, z = G.ez = (G.ez || 0) + ((Q ? 1 : 0) - (G.ez || 0)) * (1 - Math.exp(-dt * 3)), mix = (a, i) => a + ((Q ? Q[i] : a) - a) * z, d = mix(THREE.MathUtils.lerp(2.5, tall ? 1.75 : 1.5, e), 0), a = at(pl.s + sg * d, 6.3 - sg * .2 + sg * mix(0, 4)); cp.set(a.x, a.y + mix(THREE.MathUtils.lerp(1.45, 1.52, e), 3), a.z); const b = at(pl.s, 6.3); ct.set(b.x, b.y + mix(tall ? THREE.MathUtils.lerp(1, 1.49, e) : 1.32, 1), b.z); fov = tall ? THREE.MathUtils.lerp(62, 2 * Math.atan(mix(1.36, 2) / room(null, 'rank', e) / 2 / d) * 180 / PI, e) : 46; { const k = calm ? 0 : Math.min(1, G.rv / 9), t = G.idle; cp.y += Math.sin(t * 7.3) * .0022 * k; cp.x += Math.sin(t * 2.1) * .005 * k; ct.y += Math.sin(t * 5.1) * .003 * k; } G.shake *= Math.exp(-dt * 6); if (G.shake > .01 && !calm) { cp.x += R(-1, 1) * .06 * G.shake; cp.y += R(-1, 1) * .06 * G.shake; }
    c.position.copy(cp); c.lookAt(ct); if (!tall) c.setViewOffset(innerWidth, innerHeight, innerWidth * .19 * e, 0, innerWidth, innerHeight);
  }
  if (Math.abs(c.fov - fov) > .05) { c.fov += (fov - c.fov) * (snap || mode !== 'run' ? 1 : 1 - Math.exp(-dt * 4)); c.updateProjectionMatrix(); }
};
// live mirror in the HUD
const mc = new THREE.PerspectiveCamera(24, .8, .05, 6); mc.layers.set(1); const MB = new THREE.Color('#aebcc4');
// It is a small picture of its own, renewed every few frames and pasted into the big one.
const MR = new THREE.WebGLRenderTarget(4, 4, {type: THREE.HalfFloatType, samples: 4}), MS = new THREE.Scene(), MO = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); MS.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({map: MR.texture, depthTest: false, depthWrite: false, fog: false})));
let mirN = 0, mirR = null; addEventListener('resize', () => { mirR = null; });
const mirror = () => {
  if (mode !== 'run') { mirR = null; return; } const r = mirR?.width && mirN % 30 ? mirR : mirR = $('mirror').getBoundingClientRect(), R3 = v.r, y = innerHeight - r.bottom; if (!r.width) return;
  if (mirN++ % (LITE ? 6 : 3) === 0) shoot(r); const au = R3.shadowMap.autoUpdate; R3.shadowMap.autoUpdate = false;
  R3.setScissorTest(true); R3.setViewport(r.left, y, r.width, r.height); R3.setScissor(r.left, y, r.width, r.height); R3.render(MS, MO); R3.setScissorTest(false); R3.setViewport(0, 0, innerWidth, innerHeight); R3.shadowMap.autoUpdate = au;
};
const shoot = r => {
  const R3 = v.r, q = Math.min(2, devicePixelRatio), w = Math.round(r.width * q), hh = Math.round(r.height * q); if (MR.width !== w || MR.height !== hh) MR.setSize(w, hh); const h = star.p.bones.Head; h.getWorldPosition(wp); const a = star.p.root.rotation.y, d = .74;
  mc.aspect = r.width / r.height; mc.position.set(wp.x + Math.sin(a) * d, wp.y + .07, wp.z + Math.cos(a) * d); mc.lookAt(wp.x, wp.y + .035, wp.z); mc.updateProjectionMatrix();
  const bg = v.scene.background, fog = v.scene.fog, fa = fog.near, fb = fog.far; v.scene.background = MB; fog.near = 900; fog.far = 999; R3.shadowMap.autoUpdate = false; R3.autoClear = true; R3.setRenderTarget(MR); R3.clear(); R3.render(v.scene, mc); R3.setRenderTarget(null); R3.shadowMap.autoUpdate = true; v.scene.background = bg; fog.near = fa; fog.far = fb;
};

// ---------------------------------------------------------------- ending
const RANKS = [[80, '全身而退', '妝還在，人也還在。這節車廂是妳的舞台。'], [60, '大致體面', '有點狼狽，不過做得還不錯。'], [40, '通勤倖存者', '人到了，造型留在月台上，他還不放手。'], [0, '被捷運洗禮', '打扮兩小時，一趟轉乘用完，他還不放手。']];
const MET = {ok: ['閃過了', 3], hit: ['被波及', 0], grace: ['優雅脫身', 5], torn: ['扯破臉', 0]};
// everything out of 100; 80 and more dances, under 60 does not get away
const score = () => { const t = G.end, sp = G.missed ? 5 : Math.round(clamp(40 - (t - 60) * .8, 12, 40)), of = Math.round(outfit() * .35), mk = Math.round(G.make * .25), met = Object.keys(FOES).filter(k => G.met[k]), extra = met.reduce((a, k) => a + MET[G.met[k]][1], 0), sum = Math.min(100, sp + of + mk + extra); return {t, sp, of, mk, met, extra, sum, tier: sum >= 80 ? 3 : sum >= 60 ? 2 : 1}; };
const CX = 6.3, SECT = [[2.7, 7.3], [8.7, 13.3], [14.7, 17.6]];   // centre line of the train, benches between its doors
const board = d => {
  const at0 = d; d = Math.max(d, SEG.orange.s0 + 4.4); fin.stop(); mode = 'board'; freeMouse(); document.body.dataset.mode = 'board'; const sg = G.sg = d >= DOORS[3] ? 1 : -1; pl.s = at0; G.home = d; G.ez = 0; G.show = []; G.count = null; pl.vs = pl.vx = pl.real = 0; pl.side = pl.low = 0; G.ek = 0; G.bt = 0; G.wob = 0; G.end = G.t; G.shut = 0; G.aboard = true; G.rd = G.rv = 0; crowd.car = st.trains.or.t.gi; const S = G.score = score();
  G.held = null; delete document.body.dataset.held; crowd.first = false; showStar();
  // the platform keeps its people; whoever was squeezing in is seated properly below
  for (const n of crowd.live) if (!n.boss) { if (n.x > 4.5 || Math.abs(n.s - d) > 16 || n.s < SEG.orange.s0) { n.live = false; n.root.visible = false; } else { n.mode = 'fixed'; n.face = n.yaw; } }
  crowd.triggers = []; foes.all.forEach(f => f.gone()); const put = (s, x, face, o) => { const n = crowd.add({s, x: CX + x, face, mode: 'fixed', aboard: true, ...o}); if (n) n.p.kept = []; return n; };
  { const B = foes.brother, x = CX + sg * .46, s = d - sg * 1.12; B.spawn({s, x, lim: [5, 7.6], star: star.p.bones.Head, ph: 'train', aboard: true}); B.face = Math.atan2(CX - x, d - s); G.tl = [[1.7, '妳…是不是認識我？']]; }
  // benches fill up first, everybody else holds a strap
  const seats = []; for (const c of [0, 18]) for (const [a, b] of SECT) { const n = Math.floor((b - a - .5) / .455), m = SEG.orange.s0 + c + (a + b) / 2; for (let i = 0; i < n; i++) seats.push(m + (i - (n - 1) / 2) * .455); }
  const back = seats.map(s => [s, (d - s) * sg]).filter(([, k]) => k > 1.2 && k < 8.5).sort((a, b) => a[1] - b[1]); let q = 0;
  for (const side of [-1, 1]) back.forEach(([s], i) => { if (q > 9 || (i + (side > 0 ? 1 : 0)) % 4 === 3 || i % 2 && i > 7) return; q++; put(s, side * 1.0, -side * PI / 2, {rig: 'sit', prop: (i + side) % 3 ? null : 'phone', anim: (i + side) % 3 ? undefined : null}); });
  // a dancer needs the aisle, and so does he, in a moment
  (S.tier > 2 ? [[7.6, -.4, -1], [8, .38, 1]] : [[2.1, -.38, -1], [2.75, .4, 1], [3.5, -.4, -1], [4.4, .36, 1]]).forEach(([a, x, f], i) => put(d - sg * a, x * (sg > 0 ? 1 : -1), f * (sg > 0 ? 1 : -1) * PI / 2, {rig: 'hang', prop: i === 2 ? 'backpack' : null}));
  if (G.or) G.or.o.until = () => G.bt > 1.1; sfx.pick();
};
const HV = new THREE.Vector3(); // the strap nearest to a standing passenger
const bend = n => { if (n.rig === 'sit') { sit(n.p); if (n.kind !== 'phone') lap(n.p); } else if (n.rig === 'hang') { const k = Math.sign(n.x - CX) || 1, s0 = SEG.orange.s0, c = Math.floor((n.s - s0) / 18) * 18 + s0, q = c + .75 + Math.round((n.s - c - .75) / .36) * .36, o = at(q, CX + k * .62); HV.set(o.x, o.y + 1.69, o.z); hang(n.p, HV, k * Math.sin(n.face) > 0 ? 'R' : 'L'); } };
const boarding = dt => { // a step inside, then she turns to face the camera
  G.bt += dt; if (G.tl?.length && G.bt > G.tl[0][0]) { const l = G.tl.shift()[1]; let d; if (l[0] === '@') { foes.brother.speak(null); d = reply(l.slice(1)); } else { foes.brother.speak(l, 1e9); d = X.say(l, 'b', 3); } if (G.tl.length) G.tl[0][0] = Math.max(G.tl[0][0], G.bt + d + .4); }
  if (mode === 'board' && G.bt > 3.2) result(); if (mode === 'end') settle(dt); if (G.bt > .5) pl.s += (G.home - pl.s) * (1 - Math.exp(-dt * 2.6));
  const u = clamp(G.bt / .85, 0, 1), was = pl.x; pl.x += (CX - pl.x) * (1 - Math.exp(-dt * 5)); pl.real = u < 1 ? Math.abs(pl.x - was) / Math.max(dt, .001) : 0; pl.yaw += Math.atan2(Math.sin((u < .7 ? PI / 2 : G.sg > 0 ? 0 : PI) - pl.yaw), Math.cos((u < .7 ? PI / 2 : G.sg > 0 ? 0 : PI) - pl.yaw)) * Math.min(1, dt * 7);
  const k = calm ? 0 : Math.min(1, G.rv / 9), t = G.idle; crowd.sway = k * (Math.sin(t * 1.9) * .012 + Math.sin(t * 4.7) * .004) + (G.rv > .05 && G.rv < 3 && !calm ? -.02 * Math.sin(G.rv) : 0);
  const L = st.lamp(G.rd, pl.s); VOL.car.k.value = CK * (1 + L * .16);
};
let CK = 1;
// The score comes in one drum beat at a time, then the ending for that score plays.
const result = () => {
  if (mode !== 'board') return; mode = 'end'; const D = document.body.dataset, S = G.score, E = $('end'); D.mode = 'end'; D.tier = ''; E.className = 'scr';
  const r = RANKS.find(r => S.sum >= r[0]), total = Math.round((S.sp + S.of + S.mk + S.extra) * star.look.mul), best = +(store.get('mrt3best') || 0);
  $('rank').textContent = '結算'; $('rankt').textContent = say((G.missed ? '第一班沒趕上，搭了下一班。' : '') + r[2]); $('total').textContent = 0;
  const row = (n, a, m, d) => `<tr><th scope="row">${n}</th><td class="m"><i style="--v:${a / m}"></i></td><td class="d">${d}</td><td class="n">${a}<small>/${m}</small></td></tr>`;
  $('rows').innerHTML = row('速度', S.sp, 40, S.t.toFixed(1) + ' 秒') + row('服裝', S.of, 35, `配件 ${star.have.length}/${star.look.items.length}`) + row(say('妝容'), S.mk, 25, (who.male ? ['清爽', '冒汗了', '出油了', '很狼狽'] : ['完整', '有點脫', '暈開了', '全花了'])[star.stage]);
  $('met').innerHTML = S.met.map(k => { const [t, p] = MET[G.met[k]]; return `<li class="${p ? 'ok' : 'no'}"><b>${say(FOES[k])}</b><span>${t}${p ? ' +' + p : ''}</span></li>`; }).join('');
  $('mul').textContent = `${star.look.name} ×${star.look.mul}　挑戰分 ${total}`; $('best').textContent = total > best ? '個人最佳' : '個人最佳 ' + best; if (total > best) store.set('mrt3best', total);
  const tr = $('rows').children, li = $('met').children, to = (n, d) => { G.count = {a: G.sum0 || 0, b: n, t: 0, d}; G.sum0 = n; }, hit = (el, i) => { el.classList.add('in'); sfx.deng(i); G.shake = .35 + i * .12; bang(E, 'thud'); }; G.sum0 = 0;
  const q = [[.55, () => { hit(tr[0], 0); to(S.sp, .4); }], [1.25, () => { hit(tr[1], 1); to(S.sp + S.of, .4); }], [1.95, () => { hit(tr[2], 2); to(S.sp + S.of + S.mk, .4); }]]; let t = 2.6;
  [...li].forEach((l, i) => { q.push([t, () => { l.classList.add('in'); l.classList.contains('ok') ? sfx.good(i % 3) : sfx.tick(); }]); t += .16; });
  q.push([t, () => { to(S.sum, .6); sfx.roll(.62); }], [t + .72, () => { $('rank').textContent = say(r[1]); D.tier = S.tier; E.classList.add('done'); $('total').textContent = S.sum; sfx.slam(S.tier); G.shake = 1; bang(E, 'thud'); $('again').focus({preventScroll: true}); }], [t + 1.5, perform]); G.show = q; G.sh = 0;
};
const bang = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
const perform = () => { const B = foes.brother, her = t => { B.speak(null); reply(t); }, him = t => { if (G.talk?.n.p === star.p) G.talk = null; const l = X.say(t, 'b', 3); B.speak(t, Math.max(1.7, l + .3)); };
  G.tl = []; fin.start(G.score.tier, {star, bro: B, sg: G.sg, cx: CX, at: [G.home, CX], v, sfx, calm, say: her, him, spin: () => { G.spin = 1; }, pow: () => { G.shake = 1.6; bang($('pow'), 'on'); }, cheer: t => { const c = crowd.live.filter(n => !n.boss && n.aboard && n.root.visible); if (!c.length) return; const n = c[Math.random() * Math.min(6, c.length) | 0], role = n.f ? 'w' : 'm'; G.talk = {n, say: t, t: 1.8, wait: 0}; sfx.person(t, {role, level: 2}); }}); };
const settle = dt => { G.sh += dt; while (G.show.length && G.sh >= G.show[0][0]) G.show.shift()[1](); const c = G.count; if (c) { c.t += dt; const k = Math.min(1, c.t / c.d); $('total').textContent = Math.round(c.a + (c.b - c.a) * k); if (k >= 1) G.count = null; } };
// a tap on the board skips the drum roll
const skip = () => { if (mode !== 'end' || !G.show.length) return; const q = G.show; G.show = [[G.sh + .5, q.pop()[1]]]; for (const e of document.querySelectorAll('#rows tr,#met li')) e.classList.add('in'); if (q.length) q.pop()[1](); G.count = null; };
// ---------------------------------------------------------------- main loop
const ROOM = {entry: [1400, .05, 0], esc1: [700, .06, .035], esc2: [800, .09, .03], hall: [600, .07, 0], conc: [900, .1, 0], blue: [800, .14, 0], stair: [600, .13, 0], orange: [700, .1, 0]};
const step = dt => {
  G.idle = (G.idle || 0) + dt; st.tick(dt);
  if (mode === 'run') {
    if (pl.s > .5 || G.t > 0) G.t += dt; move(dt);
    if (mode === 'run') {
      const lead = pl.s > SEG.stair.s0 + 5; if (!G.or && (lead || G.t > T0 - 13)) orangeIn(() => G.t > T0);
      if (G.t > T0 && !G.missed && G.or && !G.or.isOpen) { G.missed = true; toast('車走了，等下一班'); st.ledOrange('往迴龍', '即將進站'); G.next = G.t + 7; } if (G.missed && G.next && G.t > G.next) { G.next = 0; orangeIn(() => false); }
      if (Math.ceil(T0 - G.t) !== G.sec) { G.sec = Math.ceil(T0 - G.t); if (G.sec < 11 && G.sec > 0) sfx.tick(); }
      const q = ROOM[segAt(pl.s).id]; if (q && G.room !== q) { G.room = q; sfx.room(...q); }
    }
  }
  if (mode === 'board' || mode === 'end') boarding(dt); else crowd.sway = 0;
  for (const r of G.trains) r.step(dt); G.trains = G.trains.filter(r => !r.done);
  const run = mode === 'run'; crowd.update(dt, mode === 'pick' ? {s: -1.2, x: 9} : run ? pl : {s: pl.s - 2, x: 99}, v.cam, v.quality > 1 ? 9 : LITE ? 3 : 5);
  pose(dt); mist.step(dt); soundscape(dt); if (run) hud(dt);
};
// music and murmur follow the scene: muffled while choosing, choked when somebody holds you, faster near departure
const soundscape = dt => {
  if ((G.sndT -= dt) > 0) return; G.sndT = .25; const run = mode === 'run';
  if (!run) { const k = mode === 'end' ? fin.tier || (G.show?.length ? 4 : 0) : 0, [cut, vol, rate] = mode === 'pick' ? [1300, .75] : [[9000, .85], [380, .5, .8], [2600, .6], [16000, 1.7], [700, .3]][k]; sfx.scene(cut, vol, rate); sfx.crowd(mode === 'pick' ? .06 : k === 3 ? .3 : .14); return; }
  const near = crowd.live.filter(n => !n.boss && Math.abs(n.s - pl.s) < 8), k = near.length, id = segAt(pl.s).id; sfx.crowd(id === 'entry' ? .08 : Math.min(.5, .12 + k * .02));
  sfx.scene(G.held ? 420 : id === 'entry' ? 5000 : 12000, G.held ? .8 : 1, T0 - G.t < 15 && !G.missed ? 1.09 : 1);
  if ((G.mood -= .25) < 0) { G.mood = R(5, 9); const c = near.filter(n => n.root.visible && n.s > pl.s + .8 && n.s < pl.s + 5 && Math.abs(n.x - pl.x) < 2.6); if (c.length && k > 8 && !G.talk && !G.held && G.t > G.quiet) talk(c[Math.random() * c.length | 0], 'mood'); }
};
// draw only the halls that can be seen from here
const SEE = {entry: 'entry esc1 land1', esc1: 'entry esc1 land1', land1: 'entry esc1 land1 hall', turn1: 'esc1 land1 hall conc', hall: 'esc1 land1 hall conc blue esc2', conc: 'land1 hall conc esc2 blue', esc2: 'conc esc2 blue stair', blue: 'conc esc2 blue stair land2', stair: 'conc blue stair land2', land2: 'blue stair land2 pass orange', turn2: 'stair land2 pass orange', pass: 'land2 pass orange', orange: 'pass orange land2'};
const cull = () => { const id = mode === 'run' || mode === 'pick' ? segAt(pl.s).id : 'orange'; if (id === G.seg) return; G.seg = id; const s = SEE[id].split(' '); st.zones.forEach(z => z.group.visible = s.includes(z.g.id)); crowd.see = new Set(s); };
// The station never moves on its own, so only visible people and loose things get their positions worked out.
const place = () => { for (const o of v.scene.children) if (o !== st.root && o.visible) o.updateMatrixWorld(); };
const warmUp = async () => {
  const off = [], seen = []; v.scene.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; off.push(o); } }); st.zones.forEach(z => z.group.visible = true); for (const o of [st.tunnel, fin.phone, fin.paper, ...foes.all.map(f => f.root)]) { seen.push([o, o.visible]); o.visible = true; o.updateMatrixWorld(true); }
  const T = st.trains; for (const k in T) T[k].set(0, 0); v.cam.position.set(0, 1.6, 6); v.cam.lookAt(0, 1, 0); v.sun.position.set(2, 11, 2);
  await crowd.warm(async () => { place(); try { await Promise.race([v.r.compileAsync(v.scene, v.cam), new Promise(r => setTimeout(r, 20000))]); } catch (e) { } v.render(.016); });
  off.forEach(o => { o.frustumCulled = true; }); seen.forEach(([o, k]) => { o.visible = k; }); G.seg = null;
  // one real picture of every hall, both ways, and wait until the graphics card has finished it
  const was = mode, gl = v.r.getContext(), px = new Uint8Array(4); mode = 'run'; document.body.dataset.mode = 'run'; Object.assign(G, {orb: 0, camx: 0, cs: 1, csh: 0, goal: null, rev: null});
  reset(); populate(crowd, st, api); crowd.starHead = star.p.bones.Head; placeFoes(crowd, foes, 1); for (const k of ['bl', 'br', 'or', 'ol']) T[k].set(4, .5);
  for (const g of Object.values(SEG)) for (const ly of [0, PI]) { pl.s = (g.s0 + g.s1) / 2; pl.x = 0; G.ly = ly; G.camy = undefined; crowd.update(.03, pl, v.cam, 5); frame(.016, true); crowd.update(.03, pl, v.cam, 5); frame(.016, true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); await rest(); }
  pl.s = -1.2; for (const e of [1, .6, .2, 0]) { G.orb = e; G.camy = undefined; crowd.update(.03, pl, v.cam, 5); frame(.016, true); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  mode = was; document.body.dataset.mode = was; G.ly = 0; G.camy = undefined; G.seg = null;
};
const frame = (dt, snap) => { camera(dt, snap); cull(); const o = star.p.root.position; v.zone(mode === 'run' || mode === 'pick' ? pl.s : SEG.orange.s0 + 9, G.aboard); { const g = segAt(pl.s), F = v.floor, k = g.drop || G.aboard ? 0 : 1; if (k) F.y = g.p[1]; F.k += (k - F.k) * Math.min(1, dt * 6); if (!k && F.k < .02) F.k = 0; } v.follow(o.x, o.y, o.z, dt); place(); shield(); { const g = mode === 'end' ? fin.glow || 0 : 0, r = v.r, e = r.toneMappingExposure; r.toneMappingExposure = e * (1 + g); v.render(dt); r.toneMappingExposure = e; } mirror(); bubs(dt); };
let last = 0; const loop = now => { requestAnimationFrame(loop); const ms = now - last; last = now; if (paused || mode === 'load' || G.manual) return; const dt = Math.min(.05, ms / 1000); step(dt); if (!star) return; frame(dt); if (document.hasFocus()) v.watch(ms); };

// ---------------------------------------------------------------- choosing a look
const zoomText = () => { $('zoom').textContent = face ? '看全身' : who.male ? '看臉' : '看妝容'; };
const wear = async i => {
  look = i; const L = LOOKS[i]; who.male = !!L.male; document.querySelectorAll('.look').forEach(b => { b.setAttribute('aria-pressed', +b.dataset.i === i); b.hidden = !!LOOKS[b.dataset.i].male !== who.male; }); document.querySelectorAll('#sex button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.m === '1') === who.male)); $('b2').firstChild.nodeValue = say('妝容'); $('b2').setAttribute('aria-label', say('妝容')); $('lead').textContent = say('從 4 號出口走到中和新蘆線，100 秒後發車。比誰快，也比誰到的時候衣服和妝還在。'); zoomText();
  if (!stars[i]) { $('go').disabled = true; stars[i] = Star3.make(L).then(s => { s.p.root.traverse(o => o.layers.enable(1)); s.blob = blob(); s.p.root.add(s.blob); v.scene.add(s.p.root); s.p.root.visible = false; s.p.play(s.F + 'idle', 0); return s; }); }
  const s = await stars[i]; if (look !== i) return; if (star && star !== s) star.p.root.visible = false; star = s; if (LITE) for (const j in stars) if (+j !== i) { stars[j].then(o => o.dispose()); delete stars[j]; } s.p.root.visible = true; s.reset(); $('go').disabled = false; $('kit').textContent = L.items.map(k => NAMES[k]).join('、');
};
const pickMode = () => { fin?.stop(); if (st) { G.aboard = false; st.ride(0); st.trains.or.set(90, 0); G.seg = null; } mode = 'pick'; sfx.hush(); G.turn = 0; crowd.first = false; showStar(); delete document.body.dataset.held; G.held = null; document.body.dataset.mode = 'pick'; crowd.clear(); G.trains = []; G.loose.forEach(l => v.scene.remove(l.g)); G.loose = []; Object.assign(pl, {s: -1.2, x: 0, yaw: PI, vs: 0, vx: 0, real: 0, side: 0}); G.orb = 1; G.wob = 0; star.reset(); };
const pause = (p = !paused) => { if (mode !== 'run') return; paused = p; sfx.pause(p); $('pause').hidden = !p; if (p) { freeMouse(); $('resume').focus(); } else { last = performance.now(); $('c').focus(); grabMouse(); } };

const QN = ['自動', '高畫質', '順暢']; let QL = clamp(+(store.get('mrtq') ?? 0) || 0, 0, 2);
const quality = k => { QL = k; v.choose(k); for (const i of ['ql', 'ql2']) $(i).textContent = '畫質：' + QN[k]; store.set('mrtq', k); };
const wire = () => {
  quality(QL); $('ql').onclick = $('ql2').onclick = () => quality((QL + 1) % 3);
  $('looks').innerHTML = LOOKS.map((L, i) => `<button class="look" type="button" aria-pressed="false" data-i="${i}"><b>${L.name}</b><span>${L.level}　配件 ${L.items.length}</span><em>×${L.mul}</em></button>`).join('');
  $('looks').onclick = e => { const b = e.target.closest('.look'); if (b) { sfx.start(); sfx.tick(); wear(+b.dataset.i); } };
  $('end').onclick = e => { if (!e.target.closest('button')) skip(); }; $('c').addEventListener('click', skip);
  $('zoom').onclick = () => { face = !face; zoomText(); };
  $('sex').onclick = e => { const b = e.target.closest('button'); if (b) { sfx.start(); sfx.tick(); wear(LOOKS.findIndex(L => !!L.male === (b.dataset.m === '1'))); } };
  $('go').onclick = start; $('again').onclick = () => { pickMode(); start(); }; $('change').onclick = pickMode; $('resume').onclick = () => pause(false); $('quit').onclick = () => { pause(false); pickMode(); };
  $('pz').onclick = () => pause(); const mu = () => { sfx.mute(!sfx.muted); $('mu').textContent = sfx.muted ? '開聲音' : '靜音'; }; $('mu').onclick = mu;
  const NM = [...TRACKS.map(t => t.name), '關'], song = k => { sfx.music(k); $('bg').textContent = '音樂：' + NM[k]; $('bg2').textContent = '音樂：' + NM[k]; store.set('mrtsong', k); }, nextSong = () => { sfx.start(); song((sfx.track + 1) % NM.length); }; $('bg').onclick = $('bg2').onclick = nextSong; song(clamp(+(store.get('mrtsong') ?? 0) || 0, 0, NM.length - 1));
  addEventListener('keydown', e => { if (e.repeat && e.code === 'Space') e.preventDefault(); keys[e.code] = true; if (mode === 'run') { if (/^(Arrow|Space)/.test(e.code) && !paused) e.preventDefault(); if (e.code === 'Escape' || e.code === 'KeyP') pause(); } if (e.code === 'KeyM') mu(); if (e.code === 'KeyN' && !e.repeat) nextSong(); if (e.code === 'KeyV' && mode === 'run' && !e.repeat) nextView(); });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (mode === 'run' && !G.manual) pause(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) sfx.pause(true); else if (!paused) sfx.pause(false); });
  if (matchMedia('(pointer: coarse)').matches) { touch.on = true; document.body.classList.add('touch'); }
  addEventListener('touchstart', () => { touch.on = true; document.body.classList.add('touch'); }, {passive: true, once: true});
  for (const t of ['pointerdown', 'touchend']) addEventListener(t, () => sfx.wake(), {passive: true, capture: true});
  G.view = clamp(+store.get('mrtview') || 0, 0, 2); $('vw').textContent = VIEWS[G.view]; $('vw').onclick = nextView;
  const cv = $('c'), locked = () => document.pointerLockElement === cv;
  cv.addEventListener('pointerdown', e => { if (mode !== 'run' && mode !== 'pick') return; if (locked()) { if (G.held) touch.side = true; else if (G.near) touch.pick = true; return; } if (look3.id) return; look3.id = e.pointerId || 1; look3.x = e.clientX; look3.y = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (_) { } });
  cv.addEventListener('pointerup', e => { if (locked()) touch.side = touch.pick = false; else if (e.pointerType === 'mouse' && mode === 'run') grabMouse(); });
  const lookBy = (dx, dy, k) => { turnCam(dx * k); G.lp = clamp(G.lp - dy * k * .5, -.55, .6); };
  cv.addEventListener('pointermove', e => { if (mode === 'pick' && look3.id === (e.pointerId || 1)) { G.turn = (G.turn || 0) + (e.clientX - look3.x) * .011; look3.x = e.clientX; look3.y = e.clientY; return; } if (mode !== 'run' || paused) return; if (locked()) return lookBy(clamp(e.movementX, -120, 120), clamp(e.movementY, -120, 120), .0028); if (look3.id !== (e.pointerId || 1)) return; lookBy(e.clientX - look3.x, e.clientY - look3.y, touch.on ? .009 : .0075); look3.x = e.clientX; look3.y = e.clientY; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(t, e => { if (look3.id === (e.pointerId || 1)) { look3.id = null; G.lk = 0; } });
  document.addEventListener('pointerlockchange', () => { if (locked()) { look3.id = null; hint('移動滑鼠就能轉視角，按 Esc 放開滑鼠'); return; } touch.side = touch.pick = false; if (!freeMouse.own && mode === 'run' && !paused) hint('滑鼠放開了。點一下畫面，再用滑鼠轉視角'); freeMouse.own = false; });
  const pk = $('pk'); pk.onpointerdown = e => { e.preventDefault(); touch.pick = true; }; pk.onpointerup = pk.onpointercancel = pk.onpointerleave = () => { touch.pick = false; };
  const qp = $('qte'); qp.onpointerdown = e => { e.preventDefault(); touch.side = true; }; qp.onpointerup = qp.onpointercancel = qp.onpointerleave = () => { touch.side = false; };
  const pad = $('pad'), nub = $('nub'); let id = null, ox = 0, oy = 0; const mv = e => { if (e.pointerId !== id) return; const m = 52; let x = (e.clientX - ox) / m, y = (oy - e.clientY) / m; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } touch.x = x; touch.y = y; nub.style.transform = `translate(${x * m}px,${-y * m}px)`; };
  pad.onpointerdown = e => { id = e.pointerId; pad.setPointerCapture(id); const r = pad.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; mv(e); }; pad.onpointermove = mv; pad.onpointerup = pad.onpointercancel = e => { if (e.pointerId === id) { id = null; touch.x = touch.y = 0; nub.style.transform = ''; } };
  const sb = $('sidebtn'); sb.onpointerdown = e => { touch.side = true; sb.setPointerCapture(e.pointerId); }; sb.onpointerup = sb.onpointercancel = () => { touch.side = false; }; sb.oncontextmenu = pad.oncontextmenu = e => e.preventDefault();
};

const boot = async () => {
  let done = 0; const total = 27, tick = (t, k = 1) => { done += k; $('prog').style.setProperty('--v', done / total); if (t) $('loadt').textContent = t; };
  try {
    let got = 0; const people = loadPack(q => { tick(0, (q - got) * 10); got = q; }); people.catch(() => { });
    const glyphs = '忠孝新生站板南線中和蘆往月台橋華光緊握扶手穩踏階尖峰時段請靠右行走頂埔進中迴龍分鐘飲料濕傘背包打噴嚏大吉宮平安福新生里贊助米酒進香團拍貼回來了出再喝黑糖珍珠鮮奶夏夜音樂祭牛仔褲節流汗也不花洲';
    await Promise.race([Promise.all([500, 700, 900].map(w => document.fonts.load(w + ' 40px "Noto Sans TC"', glyphs))), new Promise(r => setTimeout(r, 4500))]); tick('蓋車站');
    v = new View($('c')); await new Promise(r => setTimeout(r)); st = buildStation(v.scene); shrink(v.scene); await loadLight(); CK = VOL.car.k.value; tick('請乘客進站'); await new Promise(r => setTimeout(r));
    v.choose(QL);  v.hemi.layers.enable(1); v.sun.layers.enable(1); v.size(); st.ledBlue('往頂埔', '進站中'); st.ledOrange('往迴龍', '2 分鐘'); const T = st.trains; T.bl.set(0, 0); T.br.set(0, 0); T.or.set(0, 0); T.ol.set(0, 0); v.capture(T.or.t); G.seg = null; tick();
    $('c').addEventListener('webglcontextlost', () => { if (!LITE) return; try { sessionStorage.setItem('mrtsmall', '1'); } catch (_) { } location.reload(); });
    wire(); buildLine(); mist.make(); $('loadt').textContent = '請乘客進站'; await people; const a = loadAnims().then(() => tick()); [crowd] = await Promise.all([Crowd.make(v.scene, () => tick()), a]); foes = await makeFoes(v.scene); fin = new Finale(v.scene); crowd.foes = foes.all; crowd.X = X; crowd.bend = bend; crowd.carAt = (s, x) => { const id = segAt(s).id, T = st.trains, t = id === 'orange' && x > 4.95 ? T.or : id === 'blue' && x < -5 ? T.bl : id === 'blue' && x > 5 ? T.br : null; return t && Math.abs(t.z) < 1 ? t.t.gi : null; }; $('loadt').textContent = '化妝中'; await wear(0); const gh = crowd.all.find(n => n.p.meshes.length > 2); gh.fade(.5); v.build(); gh.fade(1); tick();
    v.scene.updateMatrixWorld(true); v.scene.matrixWorldAutoUpdate = false; $('loadt').textContent = '暖機中'; await new Promise(r => setTimeout(r, 30)); v.zone(-1.2); await warmUp();
    pickMode(); G.fk = 0; step(.02); frame(.02, true); last = performance.now(); requestAnimationFrame(loop); document.body.classList.add('ready');
    if (!LITE) wear.rest = setTimeout(async () => { for (const i of [1, 2, 3, 4, 5]) { while (mode !== 'pick') await new Promise(r => setTimeout(r, 900)); if (!stars[i]) { stars[i] = Star3.make(LOOKS[i]).then(s => { s.p.root.traverse(o => o.layers.enable(1)); s.blob = blob(); s.p.root.add(s.blob); v.scene.add(s.p.root); s.p.root.visible = false; s.p.play(s.F + 'idle', 0); return s; }); await stars[i]; } } }, 1500);
  } catch (e) { console.error(e); $('loadt').textContent = '載入失敗，請重新整理。' + (e.message || ''); }
};
window.__game = {get fin() { return fin; }, score, result, skip, quality, VOL, G, pl, step, frame, start, wear, pickMode, turnCam, lose, CAM: camera, get v() { return v; }, get st() { return st; }, get crowd() { return crowd; }, get star() { return star; }, get foes() { return foes; }, sfx, talk, look3, nextView, X, get mode() { return mode; }, outfit, keys, SEG, set lid(k) { LID = k; }, LAX, at, set face(f) { face = f; }, board, THREE};
boot();
