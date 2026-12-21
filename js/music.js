// Two original loops, played live by a small synthesiser. No samples.
const hz = m => 440 * 2 ** ((m - 69) / 12);

class Band {
  constructor(ac, out, noise) {
    this.ac = ac; this.nb = noise; this.out = out;
    const d = this.delay = ac.createDelay(1), f = ac.createGain(), w = ac.createGain(); f.gain.value = .36; w.gain.value = .3; d.connect(f).connect(d); d.connect(w).connect(out);
  }
  env(t, a, peak, d) { const g = this.ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); return g; }
  osc(type, f, t, end, to) { const o = this.ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.connect(to); o.start(t); o.stop(end); return o; }
  lp(f, q = 1, type = 'lowpass') { const b = this.ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  hiss(t, type, f, q, peak, d) { const s = this.ac.createBufferSource(), b = this.lp(f, q, type), g = this.env(t, .001, peak, d); s.buffer = this.nb; s.loop = true; s.connect(b).connect(g).connect(this.out); s.start(t, (t * 7.3) % 1.5); s.stop(t + d + .05); }
  kick(t, v = 1) { const g = this.env(t, .002, .95 * v, .26), o = this.osc('sine', 155, t, t + .32, g); o.frequency.exponentialRampToValueAtTime(46, t + .09); g.connect(this.out); this.hiss(t, 'highpass', 3000, 1, .09 * v, .012); }
  snare(t, v = 1) { this.hiss(t, 'bandpass', 1900, .7, .8 * v, .13); const g = this.env(t, .001, .26 * v, .09); this.osc('triangle', 196, t, t + .14, g); g.connect(this.out); }
  clap(t, v = 1) { for (const [o, k] of [[0, .5], [.012, .5], [.024, 1]]) this.hiss(t + o, 'bandpass', 1350, 1.1, .85 * v * k, o > .02 ? .16 : .012); }
  hat(t, v = 1, d = .035) { this.hiss(t, 'highpass', 7800, 1, .3 * v, d); }
  bass(t, m, len, v = 1, from) { const f = this.lp(240, 5), g = this.env(t, .006, .42 * v, len); f.frequency.setValueAtTime(820, t); f.frequency.exponentialRampToValueAtTime(190, t + len * .8); const a = this.osc('sawtooth', hz(from || m), t, t + len + .05, f), b = this.osc('sine', hz(from || m), t, t + len + .05, g); if (from) for (const o of [a, b]) o.frequency.exponentialRampToValueAtTime(hz(m), t + .09); f.connect(g).connect(this.out); }
  pad(t, notes, len, v = 1, cut = 1500) { const f = this.lp(cut, .6), g = this.ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.05 * v, t + .08); g.gain.setValueAtTime(.05 * v, t + len * .7); g.gain.linearRampToValueAtTime(.0001, t + len); for (const n of notes) for (const c of [-7, 7]) this.osc('sawtooth', hz(n), t, t + len + .02, f).detune.value = c; f.connect(g).connect(this.out); }
  pluck(t, m, v = 1, type = 'square', d = .16) { const f = this.lp(3200, 2), g = this.env(t, .003, .085 * v, d); f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(700, t + d); this.osc(type, hz(m), t, t + d + .05, f); f.connect(g); g.connect(this.out); g.connect(this.delay); }
  whistle(t, m, len, from, v = 1) { const g = this.ac.createGain(), f = this.lp(3000, .7); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.075 * v, t + .03); g.gain.setValueAtTime(.075 * v, t + Math.max(.04, len - .06)); g.gain.linearRampToValueAtTime(.0001, t + len); const L = this.ac.createOscillator(), lg = this.ac.createGain(); L.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(14, t + .28); L.connect(lg); L.start(t); L.stop(t + len + .05); for (const [ty, k] of [['sine', 1], ['sawtooth', .22]]) { const o = this.ac.createOscillator(), og = this.ac.createGain(); o.type = ty; og.gain.value = k; o.frequency.setValueAtTime(hz(from || m), t); o.frequency.exponentialRampToValueAtTime(hz(m), t + .07); lg.connect(o.detune); o.connect(og).connect(f); o.start(t); o.stop(t + len + .05); } f.connect(g); g.connect(this.out); g.connect(this.delay); }
}

export const TRACKS = [
  {name: '千禧電音', bpm: 131, swing: .14,
    chords: [[53, 60, 63, 67], [53, 56, 60, 61], [56, 60, 63, 67], [55, 58, 62, 65]], roots: [41, 37, 44, 39], arp: [0, 2, 1, 3, 2, 0, 3, 1, 2, 3, 0, 2, 1, 3, 2, 1],
    tune: [[[0, 72, 3], [3, 75, 3], [6, 72, 2], [8, 70, 3], [11, 68, 4]], [[0, 68, 4], [4, 72, 2], [6, 73, 4], [10, 72, 5]], [[0, 75, 3], [3, 75, 2], [6, 79, 2], [8, 75, 4], [12, 72, 3]], [[0, 70, 4], [4, 74, 4], [8, 70, 2], [10, 67, 6]]],
    play(b, t, i, bar, q) {
      const c = bar % 4, sec = bar % 32, full = sec > 3 && sec < 28, ch = this.chords[c], r = this.roots[c];
      if (i === 0) b.pad(t, ch, q * 15, full ? 1 : 1.3, full ? 1500 : 900);
      if (full || sec > 29) { if (i === 0 || i === 10 || (i === 7 && bar % 2)) b.kick(t, i ? .85 : 1); if (i === 4 || i === 12) { b.snare(t, .8); b.clap(t, .35); } if (i === 15 && bar % 4 === 3) b.snare(t, .4); }
      if (i % 4 === 2) b.hat(t, 1, .07); else if (i % 2 === 1 && full) b.hat(t, .42);
      if (full && [0, 3, 6, 10, 13].includes(i)) b.bass(t, r + (i === 6 || i === 13 ? 12 : 0), q * 2.1, .9);
      if (sec > 1 && (i % 2 === 0 || i % 8 === 3)) b.pluck(t, ch[this.arp[i]] + 12 + (i > 11 ? 12 : 0), full ? .75 : 1);
      if (full && (sec >> 2) % 2) for (const [s, m, l] of this.tune[c]) if (s === i) b.pluck(t, m + 12, 1.5, 'sawtooth', q * l * .9);
    }},
  {name: '街頭放克', bpm: 95, swing: .22,
    chords: [[57, 60, 64, 65], [57, 60, 64, 65], [58, 62, 65, 69], [55, 61, 64, 69]], roots: [38, 38, 34, 33],
    tune: [[[0, 81, 5], [5, 84, 2], [7, 81, 3], [10, 79, 2], [12, 77, 4]], [[0, 76, 3], [3, 77, 5], [10, 74, 6]], [[0, 77, 4], [4, 79, 2], [6, 81, 6], [12, 82, 4]], [[0, 81, 4], [4, 79, 2], [6, 76, 4], [10, 73, 6]]],
    play(b, t, i, bar, q) {
      const c = bar % 4, sec = bar % 24, full = sec > 1 && sec < 22, ch = this.chords[c], r = this.roots[c];
      if (i === 0) b.pad(t, ch, q * 15.5, .8, 1000);
      if (full) { if ([0, 7, 10].includes(i)) b.kick(t, i ? .8 : 1); if (i === 4 || i === 12) { b.clap(t, .9); b.snare(t, .35); } }
      if (i % 2 === 0) b.hat(t, i % 4 ? .8 : .45, i === 14 ? .14 : .035); else if (i === 7 || i === 15) b.hat(t, .3);
      const line = {0: [0], 3: [0], 5: [10], 6: [12, 10], 10: [7], 12: [10], 14: [12, 10]}[i]; if (line && sec > 0) b.bass(t, r + line[0], q * (i === 0 ? 2.6 : 1.7), 1.05, line[1] !== undefined ? r + line[1] : undefined);
      if (i === 6 || i === 9 || i === 14) for (const n of ch) b.pluck(t, n + 12, .42, 'sawtooth', .07);
      if (full && (sec >> 2) % 2 === 0) { const T = this.tune[c], k = T.findIndex(n => n[0] === i); if (k >= 0) b.whistle(t, T[k][1], q * T[k][2] * .95, k ? T[k - 1][1] : undefined); }
    }}
];

export class Player {
  constructor(ac, out, noise) { this.ac = ac; this.band = new Band(ac, out, noise); this.i = 0; this.next = 0; this.rate = 1; this.track = 0; }
  set(k) { this.track = k; this.i = 0; this.next = 0; }
  // schedule everything up to `until`
  run(until) {
    const T = TRACKS[this.track]; if (!T) return; const now = this.ac.currentTime; if (this.next < now) this.next = now + .06;
    while (this.next < until) { const q = 15 / (T.bpm * this.rate), s = this.i % 16; T.play(this.band, this.next, s, this.i >> 4, q); this.next += q * (s % 2 ? 1 - T.swing : 1 + T.swing); this.i++; }
  }
}
