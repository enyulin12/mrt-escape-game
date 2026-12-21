// The route through the station. Everything that moves lives in (s, x):
// s = metres along the route, x = metres to the right of its centre line.
const D = [
  {id: 'entry', L: 7, W: 2.1},
  {id: 'esc1', L: 17.3, W: 2.1, drop: 10, esc: 1},
  {id: 'land1', L: 4, W: 2.1},
  {id: 'turn1', L: 0, W: 1.7, r: 3.6},
  {id: 'hall', L: 15, W: 2.6},
  {id: 'conc', L: 26, W: 6},
  {id: 'esc2', L: 9.4, W: 2.1, drop: 5.4, esc: 1},
  {id: 'blue', L: 34, W: 4.75},
  {id: 'stair', L: 8.6, W: 2.1, drop: 5},
  {id: 'land2', L: 3.4, W: 2.1},
  {id: 'turn2', L: 0, W: 1.7, r: 3.6},
  {id: 'pass', L: 7, W: 2.6},
  {id: 'orange', L: 42, W: 4.7}
];
let s = 0, p = [0, 0, 0], h = 0;
export const SEG = {};
export const segs = D.map(d => {
  const g = {drop: 0, ...d, s0: s, p: [...p], h};
  if (d.r) {
    g.L = d.r * Math.PI / 2;
    const f = [Math.sin(h), -Math.cos(h)], q = [Math.cos(h), Math.sin(h)];
    p = [p[0] + (f[0] + q[0]) * d.r, p[1], p[2] + (f[1] + q[1]) * d.r]; h += Math.PI / 2;
  } else p = [p[0] + Math.sin(h) * d.L, p[1] - g.drop, p[2] - Math.cos(h) * d.L];
  s += g.L; g.s1 = s;
  return SEG[g.id] = g;
});
export const LEN = s;
export const segAt = q => { for (const g of segs) if (q < g.s1) return g; return segs[segs.length - 1]; };
const out = {x: 0, y: 0, z: 0, h: 0, g: null};
export const at = (q, x = 0, o = out) => {
  const g = segAt(q), t = q - g.s0;
  o.g = g;
  if (g.r) {
    const a = t / g.r, R = g.r - x, cx = g.p[0] + Math.cos(g.h) * g.r, cz = g.p[2] + Math.sin(g.h) * g.r;
    o.h = g.h + a; o.x = cx - Math.cos(o.h) * R; o.z = cz - Math.sin(o.h) * R; o.y = g.p[1];
  } else {
    o.h = g.h; o.x = g.p[0] + Math.sin(g.h) * t + Math.cos(g.h) * x; o.z = g.p[2] - Math.cos(g.h) * t + Math.sin(g.h) * x;
    o.y = g.p[1] - g.drop * Math.max(0, Math.min(1, t / g.L));
  }
  return o;
};
export const GATE = SEG.conc.s0 + 9;
export const GATES = [-4, -2.4, -.8, .8, 2.4, 4];          // gate cabinets
export const LANES = [-3.2, -1.6, 0, 1.6, 3.2];            // the gaps between them
export const HOLE = SEG.blue.s1;                            // where the transfer stair opens
export const DOORS = [2, 8, 14, 20, 26, 32].map(d => SEG.orange.s0 + d); // orange line doors, right-hand side
export const BLUE_DOORS = [2.4, 8.4, 14.4, 20.4, 26.4, 32.4];
