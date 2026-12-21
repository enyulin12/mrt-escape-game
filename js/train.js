// The trains: body, cabin and the tunnel they disappear into.
import * as THREE from 'three';
import {Zone, boxG, signMat, text, canvas, tex} from './station.js';
import {VOL, PERIOD, lit} from './gi.js';

const PI = Math.PI, R = (a, b) => a + Math.random() * (b - a), CL = 17.6, W = 2.75;
const O_LINE = ['南勢角', '景安', '永安市場', '頂溪', '古亭', '東門', '忠孝新生', '松江南京', '行天宮', '中山國小', '民權西路', '大橋頭', '台北橋', '菜寮', '三重', '先嗇宮', '頭前庄', '新莊', '輔大', '丹鳳', '迴龍'];
const B_LINE = ['頂埔', '永寧', '土城', '海山', '亞東醫院', '府中', '板橋', '新埔', '江子翠', '龍山寺', '西門', '台北車站', '善導寺', '忠孝新生', '忠孝復興', '忠孝敦化', '國父紀念館', '市政府', '永春', '後山埤', '昆陽', '南港', '南港展覽館'];

const lineMap = (names, col, here) => signMat(2048, 300, (g, w, h) => {
  g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.fillRect(0, 0, w, 14); g.fillRect(70, 196, w - 140, 22);
  names.forEach((n, i) => { const x = 80 + i * (w - 160) / (names.length - 1); g.fillStyle = '#fff'; g.strokeStyle = i === here ? '#d3222a' : '#222'; g.lineWidth = i === here ? 9 : 5; g.beginPath(); g.arc(x, 207, i === here ? 19 : 13, 0, 7); g.fill(); g.stroke(); g.save(); g.translate(x + 6, 172); g.rotate(-.8); text(g, n, 0, 0, i === here ? 40 : 32, i === here ? '#d3222a' : '#222', 'left', i === here ? 900 : 700); g.restore(); });
}, .95);
const lcd = (next, en, col) => signMat(640, 260, (g, w, h) => {
  g.fillStyle = '#0c1a2a'; g.fillRect(0, 0, w, h); g.fillStyle = col; g.fillRect(0, 0, w, 62); text(g, '下一站　Next', 26, 32, 34, '#fff', 'left', 700); text(g, next, w / 2, 132, 92, '#fff', 'center', 900); text(g, en, w / 2, 214, 38, '#cfe0ee', 'center', 500);
}, 1.25);
const sticker = (a, b, bg, fg) => signMat(256, 256, (g, w, h) => { g.fillStyle = bg; g.beginPath(); g.roundRect(6, 6, 244, 244, 26); g.fill(); text(g, a, 128, 104, 58, fg, 'center', 900); text(g, b, 128, 186, 30, fg, 'center', 700); }, .95);

// wall panel in the (forward, up) plane with a rounded window
const windowed = (z, m, a, b, y0, y1, hole, x0, x1) => {
  const s = new THREE.Shape([[a, y0], [b, y0], [b, y1], [a, y1]].map(p => new THREE.Vector2(...p)));
  if (hole) { const [p, q, u, v, r] = hole, h = new THREE.Path(); h.moveTo(p + r, u); h.lineTo(q - r, u); h.quadraticCurveTo(q, u, q, u + r); h.lineTo(q, v - r); h.quadraticCurveTo(q, v, q - r, v); h.lineTo(p + r, v); h.quadraticCurveTo(p, v, p, v - r); h.lineTo(p, u + r); h.quadraticCurveTo(p, u, p + r, u); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, {depth: Math.abs(x1 - x0), bevelEnabled: false, curveSegments: 5}); g.rotateY(PI / 2); g.translate(Math.min(x0, x1), 0, 0); return g;
};
// profile in the (x, y) plane pulled along the car from forward f0 to f1
const along = (pts, f0, f1, bevel = 0) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, {depth: f1 - f0 - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 5}); g.translate(0, 0, -f1 + bevel); return g; };
const flip = (pts, s) => pts.map(([x, y]) => [x * s, y]);

let cache = {};
export const buildTrain = (M, line, cars, doors, full, outer, ads) => {
  const orange = line === 'orange', col = orange ? '#f59a1b' : '#0c66b3', root = new THREE.Group(), G = new THREE.Group(); root.add(G);
  // the cabin has its own light grid that travels with the train
  const base = VOL.car, own = {...base, M: {value: new THREE.Matrix4()}, R: {value: new THREE.Matrix3()}}, mats = {}, get = k => mats[k] ||= M[k].isMeshStandardMaterial && !M[k].transparent ? lit(M[k].clone(), 'car', false, own) : M[k];
  const inside = new Proxy({}, {get: (_, k) => get(k)}), skin = new Proxy({}, {get: (_, k) => M[k].isMeshStandardMaterial && !M[k].transparent ? outer(k) : M[k]});
  cache[line] ||= {map: lineMap(orange ? O_LINE : B_LINE, col, orange ? 6 : 13), lcd: orange ? lcd('松江南京', 'Songjiang Nanjing', col) : lcd('忠孝新生', 'Zhongxiao Xinsheng', col), a: sticker('小心夾手', 'Mind your hands', '#f7c21a', '#15191d'), b: sticker('博愛座', 'Priority Seat', '#17407c', '#fff'), c: sticker('請勿飲食', 'No eating', '#d3222a', '#fff'), led: signMat(512, 96, (g, w, h) => { g.fillStyle = '#0b0a08'; g.fillRect(0, 0, w, h); text(g, orange ? '迴龍' : '頂埔', w / 2, 52, 68, '#ff8a2a', 'center', 900); }, 1.4)};
  const S = cache[line], open = [];

  const O = {p: [0, 0, 0], h: 0}, z = new Zone(O, inside, G), x = new Zone(O, skin, G), leaf = {};
  for (const s of [-1, 1]) for (const k of [-1, 1]) { const dg = new THREE.Group(); G.add(dg); leaf[s + '_' + k] = [new Zone(O, inside, dg), new Zone(O, skin, dg)]; open.push([dg, 0, k, s]); }
  for (let c = 0; c < cars; c++) {
    const last = c === cars - 1; z.oz = x.oz = -c * PERIOD;
    // floor, ceiling, roof
    z.box('vinyl', 2.62, .03, CL, 0, .003, -CL / 2); z.box('cabin', 2.06, .03, CL, 0, 2.335, -CL / 2);
    z.add('cabinG', along([[-.44, 2.32], [-.4, 2.27], [.4, 2.27], [.44, 2.32]], .3, CL - .3)); for (let q = .8; q < CL - .8; q += 1.6) { z.box('grille', .5, .012, 1.2, 0, 2.266, -q - .2); z.box('steelD', .56, .006, 1.26, 0, 2.27, -q - .2); }
    for (const s of [-1, 1]) { for (let q = .35; q < CL - 1.2; q += 1.55) { z.box('steelD', .25, .014, 1.52, s * .7, 2.317, -q - .74); z.box('diff', .2, .022, 1.46, s * .7, 2.31, -q - .74); } z.box('black', .02, .01, CL, s * .92, 2.318, -CL / 2); }
    x.add('steelR', along([[-1.375, 2.3], [-1.33, 2.48], [-1.1, 2.62], [-.6, 2.7], [.6, 2.7], [1.1, 2.62], [1.33, 2.48], [1.375, 2.3]], 0, CL)); x.box('black', 2.3, .55, CL - .4, 0, -.47, -CL / 2);
    for (const q of [2.6, 4.7, CL - 4.7, CL - 2.6]) for (const s of [-1, 1]) { const w = new THREE.CylinderGeometry(.42, .42, .12, 24); w.rotateZ(PI / 2); w.translate(s * .75, -.86, -q); x.add('steelD', w); }
    for (const s of [-1, 1]) {
      const X = s * W / 2; let e = 0;
      for (const d of [...doors, CL + .7]) {
        const a = e, b = d - .7, w = b - a; e = d + .7;
        if (w > .12) {
          const hole = w > .9 ? [a + .2, b - .2, .93, 1.76, .09] : null, m = -(a + b) / 2;
          z.add('cabin', windowed(z, 0, a, b, .02, 1.88, hole, s * 1.29, s * 1.325)); x.add('steelR', windowed(x, 0, a, b, -.18, 2.32, hole && [a + .17, b - .17, .9, 1.79, .1], s * 1.335, X)); x.box(line, .012, .2, w, X + s * .002, .66, m); x.box(line, .012, .05, w, X + s * .002, 1.98, m);
          for (let q = 0; q < 4; q++) x.box('steelD', .012, .012, w, X + s * .002, .1 + q * .1, m);
          if (hole) { z.add('gasket', windowed(z, 0, a + .16, b - .16, .89, 1.8, [a + .215, b - .215, .945, 1.745, .08], s * 1.282, s * 1.292)); z.box('pane', .012, .86, w - .38, s * 1.33, 1.345, m); }
          // seats: moulded shells in a row
          if (w > 2) {
            const n = Math.floor((w - .5) / .455), st = -m - n * .455 / 2, prof = flip([[1.285, .92], [1.225, .93], [1.19, .9], [1.155, .56], [1.11, .478], [1.02, .45], [.87, .458], [.83, .445], [.822, .415], [.85, .395], [1.1, .4], [1.285, .43]], s);
            for (let i = 0; i < n; i++) z.add(i > n - 3 && d === doors[1] ? 'seatP' : 'seatB', along(prof, st + i * .455 + .008, st + (i + 1) * .455 - .008, .011));
            z.box('steelD', .3, .33, n * .455, s * 1.13, .2, m); z.box('steel', .34, .03, n * .455 + .1, s * 1.11, .375, m);
            if (d === doors[1]) z.plane(S.b, .2, .2, s * 1.277, 1.835 - .0, m + .9, -s * PI / 2).scale.set(.8, .5, 1);
            for (const [q, k] of [[st - .06, -1], [st + n * .455 + .06, 1]]) {   // draught screen and pole
              z.box('glass', .4, .62, .012, s * 1.07, 1.0, -q); z.tube('rail', [[s * 1.27, .62, -q], [s * .9, .62, -q], [s * .84, .68, -q], [s * .84, 1.2, -q], [s * .84, 2.3, -q]], .0165, 26); { const b = new THREE.CylinderGeometry(.012, .012, .43, 10); b.rotateZ(PI / 2); b.translate(s * 1.055, 1.34, -q); z.add('rail', b); }
              z.cyl('steel', .03, .02, s * .84, 2.305, -q, 14);
            }
          }
          // advertising cove above the windows
          if (w > 1.2) { const k = Math.floor((w - .2) / 1.05); for (let i = 0; i < k; i++) { const o = z.plane(ads[(i + c * 2 + (s > 0 ? 1 : 3) + doors.indexOf(d) + 5) % ads.length], .94, .26, s * 1.252, 2.0, m + (i - (k - 1) / 2) * 1.05, -s * PI / 2, .32); o.renderOrder = 0; } }
        }
        if (d < CL) { // door surround, line map, screen
          z.add('cabin', windowed(z, 0, d - .72, d + .72, 1.9, 2.02, null, s * 1.26, s * 1.325)); for (const k of [-1, 1]) { z.box('steel', .05, 1.9, .05, s * 1.3, .96, -d + k * .715); z.plane(S.a, .1, .1, s * 1.278, 1.35, -d + k * .8, -s * PI / 2); }
          x.box('steelR', .05, .4, 1.4, X - s * .025, 2.13, -d); z.box('steel', .16, .012, 1.36, s * 1.26, .024, -d); z.box('yellow', .07, .008, 1.36, s * 1.15, .022, -d); x.box('steelD', .05, .16, 1.4, X - s * .02, -.1, -d);
          z.box('cabinG', .1, .27, 1.42, s * 1.245, 2.08, -d); z.plane(S.map, 1.0, .2, s * 1.192, 2.08, -d + .18, -s * PI / 2); z.plane(S.lcd, .32, .19, s * 1.192, 2.08, -d - .51, -s * PI / 2); z.box('lampR', .03, .03, .05, s * 1.19, 1.965, -d);
        }
      }
      // cove
      z.add('cabin', along(flip([[1.33, 1.87], [1.29, 1.87], [1.225, 2.13], [1.13, 2.26], [1.0, 2.32], [1.0, 2.36], [1.33, 2.36]], s), 0, CL)); z.box('steelD', .02, .02, CL, s * 1.283, 1.876, -CL / 2);
      // grab rail and hanging handles
      z.tube('rail', [[s * .62, 1.98, -.5], [s * .62, 1.98, -CL + .5]], .016, 2); for (let q = 1.2; q < CL; q += 2.55) z.cyl('rail', .011, .33, s * .62, 2.15, -q, 8);
      if (full) for (let q = .75; q < CL - .6; q += .36) { const t = new THREE.TorusGeometry(.052, .0085, 6, 14); t.rotateY(R(-.25, .25)); t.translate(s * .62, 1.715, -q); z.add('ring', t); z.box('strap', .026, .2, .007, s * .62, 1.868, -q); z.box('ringO', .04, .045, .02, s * .62, 1.79, -q); }
      z.plane(S.c, .17, .17, s * 1.278, 1.62, -.62, -s * PI / 2);
    }
    // ends: open gangway between cars, cab wall at the outer ends
    for (const [k, gang] of [[0, c > 0], [1, !last]]) {
      const f = k ? CL : 0, i = k ? -1 : 1;
      if (gang) { for (const s of [-1, 1]) { z.box('cabin', .34, 2.34, .05, s * 1.15, 1.17, -f - i * .03); z.box('steel', .02, 2.1, .06, s * .975, 1.06, -f - i * .03); if (k) for (let q = 0; q < 5; q++) z.box('bellows', .05 + (q % 2) * .03, 2.2, .07, s * 1.03, 1.1, -f - .04 - q * .08); } z.box('cabin', 2.0, .26, .05, 0, 2.22, -f - i * .03); if (k) { z.box('steelD', 1.96, .02, .44, 0, .014, -f - .2); z.box('bellows', 2.1, .1, .42, 0, 2.16, -f - .2); } if (full && !k) { z.cyl('red', .062, .4, 1.02, .5, -.3, 18); z.cyl('black', .025, .08, 1.02, .73, -.3, 10); } }
      else { z.box('cabin', 2.6, 2.32, .06, 0, 1.17, -f - i * .03); z.box('steel', .8, 1.96, .02, 0, 1.0, -f - i * .068); z.box('cabinG', .74, 1.9, .02, 0, 1.0, -f - i * .076); z.box('glassD', .42, .62, .01, 0, 1.45, -f - i * .09); z.box('steelD', .03, .16, .03, .28, 1.0, -f - i * .1); z.plane(S.c, .2, .2, -.8, 1.5, -f - i * .064, k ? 0 : PI); x.box('steelR', 2.7, 2.5, .05, 0, 1.12, -f + i * .03); }
    }
    if (last || c === 0) { // driver's end
      const q = last ? [[CL, -.25], [CL + .5, -.25], [CL + .78, .25], [CL + .74, .95], [CL + .4, 2.1], [CL + .1, 2.62], [CL, 2.66]] : [[0, -.25], [-.5, -.25], [-.78, .25], [-.74, .95], [-.4, 2.1], [-.1, 2.62], [0, 2.66]], k = last ? 1 : -1, f0 = last ? CL : 0;
      x.prism('whiteP', q, -1.36, 1.36); x.box('glassK', 2.3, 1.0, .02, 0, 1.55, -(f0 + k * .59), 0, k * .295); x.box(line, 2.6, .16, .02, 0, .82, -(f0 + k * .765)); for (const s of [-1, 1]) { x.box(last ? 'dl' : 'lampR', .3, .12, .03, s * .95, .42, -(f0 + k * .77)); x.box('black', .4, .2, .02, s * .95, .42, -(f0 + k * .762)); } const o = x.plane(S.led, 1.3, .24, 0, 2.21, -(f0 + k * .395), last ? PI : 0, -.28); o.renderOrder = 1;
    }
    // sliding doors
    for (const d of doors) for (const s of [-1, 1]) for (const k of [-1, 1]) {
      const [a, b] = leaf[s + '_' + k], H = [-.215, .215, .72, 1.72, .1]; a.oz = b.oz = -c * PERIOD - d + k * .35;
      a.add('cabinG', windowed(a, 0, -.345, .345, .03, 1.9, H, s * 1.3, s * 1.315)); a.add('gasket', windowed(a, 0, -.24, .24, .695, 1.745, H, s * 1.294, s * 1.302)); a.box('gasket', .03, 1.86, .02, s * 1.31, .97, -k * .338); a.box('pane', .008, .98, .42, s * 1.325, 1.22, 0); a.box('steel', .02, .3, .05, s * 1.292, 1.0, -k * .285);
      b.add('steelR', windowed(b, 0, -.345, .345, -.02, 1.95, H, s * 1.332, s * 1.352)); b.box(line, .006, .2, .69, s * 1.355, .66, 0);
    }
  }
  z.bake(); x.bake(); for (const i in leaf) leaf[i].forEach(q => q.bake());
  root.setDoors = (v, side = 0) => { for (const [d, q, k, s] of open) if (!side || s === side) { d.position.z = q + k * v * .66; } };
  root.L = cars * PERIOD; root.gi = own;
  const m4 = new THREE.Matrix4(), base4 = base.M.value;   // carriage space runs towards -z
  root.sync = () => { root.updateWorldMatrix(true, false); m4.copy(root.matrixWorld).invert(); own.inv = m4.clone(); own.M.value.multiplyMatrices(base4, m4); own.R.value.setFromMatrix4(m4); own.Rt = own.R.value.clone().transpose(); };
  return root;
};

// ---- the tunnel ------------------------------------------------------------
export const LEN_T = 12;
export const buildTunnel = () => {
  const root = new THREE.Group(), wall = signMat(2048, 1024, (g, w, h) => {
    g.fillStyle = '#23262a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.08)'; g.fillRect(R(0, w), R(0, h), R(1, 14), R(1, 5)); }
    for (let i = 0; i < 10; i++) { const x = i * w / 10; g.fillStyle = '#121417'; g.fillRect(x, 0, 7, h); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 7, 0, 3, h); for (const y of [160, 420, 760]) { g.fillStyle = '#0d0f11'; g.beginPath(); g.arc(x + 100, y, 9, 0, 7); g.fill(); } } g.fillStyle = '#121417'; g.fillRect(0, 610, w, 6);
    for (let i = 0; i < 16; i++) { const x = R(0, w), l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(6,7,8,.5)'); l.addColorStop(1, 'rgba(6,7,8,0)'); g.fillStyle = l; g.fillRect(x, 0, R(4, 40), h * R(.3, 1)); }
    // the lamp and the pool of light under it
    g.globalCompositeOperation = 'lighter'; const p = g.createRadialGradient(w / 2, 330, 10, w / 2, 430, 760); p.addColorStop(0, 'rgba(255,226,170,.95)'); p.addColorStop(.18, 'rgba(190,155,105,.55)'); p.addColorStop(.5, 'rgba(80,66,48,.3)'); p.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = p; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    for (const [y, c, t] of [[250, '#0c0d0e', 16], [276, '#4d2b22', 11], [296, '#161a20', 14], [318, '#3b3d40', 9], [860, '#4a4d50', 26], [900, '#1b1d1f', 30]]) { const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, c); l.addColorStop(.5, '#a08a66'); l.addColorStop(1, c); g.fillStyle = l; g.globalAlpha = .9; g.fillRect(0, y, w, t); } g.globalAlpha = 1; for (let i = 0; i < 12; i++) { g.fillStyle = '#0b0c0d'; g.fillRect(i * w / 12 + 60, 236, 16, 106); }
    g.fillStyle = '#1f7a4a'; g.fillRect(300, 420, 150, 74); text(g, '← 210 m', 375, 458, 32, '#fff', 'center', 700);
  }), dark = new THREE.MeshBasicMaterial({color: '#0b0c0e'}), lamp = new THREE.MeshBasicMaterial({color: new THREE.Color('#ffdf9e').multiplyScalar(2.6)}), mods = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Group(); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(LEN_T, 4.6), wall); p.rotation.y = -s * PI / 2; p.position.set(s * 2.05, 1.1, 0); const l = new THREE.Mesh(new THREE.BoxGeometry(.07, .09, 1.1), lamp); l.position.set(s * 2.0, 1.95, 0); m.add(p, l); }
    const c = new THREE.Mesh(new THREE.PlaneGeometry(4.2, LEN_T).rotateX(PI / 2), dark), f = new THREE.Mesh(new THREE.PlaneGeometry(4.2, LEN_T).rotateX(-PI / 2), dark); c.position.y = 3.3; f.position.y = -1.2; m.add(c, f); root.add(m); mods.push(m);
  }
  root.visible = false;
  // travel: metres since departure; start: where the portal is, measured ahead of the train's origin
  root.run = (travel, start) => { const base = travel - start, N = mods.length * LEN_T; mods.forEach((m, i) => { let q = base - (i + .5) * LEN_T; if (q > 30) q -= Math.ceil((q - 30) / N) * N; m.position.z = q; }); };
  root.lamp = (travel, start, at) => { const u = ((travel - start + at) / LEN_T % 1 + 1) % 1; return travel - start + at > 0 ? Math.max(0, 1 - Math.abs(u - .5) * 5) : 0; };
  return root;
};
