// All sound is synthesised here; spoken lines are recordings (assets/voice.json).
import {Player, TRACKS} from './music.js';
export {TRACKS};
const MUSIC = .38;
let ac, master, fx, wet, amb, ambF, hum, walla, mus, musF, duck, player, timer, nb, muted = false, held = false, track = 0, foot = 1;
const noiseBuf = c => { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .6 + (Math.random() * 2 - 1) * .4; d[i] = l; } return b; };
const R = (a, b) => a + Math.random() * (b - a);
const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
const out = pan => { if (!pan || !ac.createStereoPanner) return fx; const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(fx); return p; };
const noise = (f, q, peak, a, d, type = 'bandpass', f2, pan, at = 0) => { if (!ac) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + a + d); b.Q.value = q; env(g, t, a, peak, d); s.connect(b).connect(g).connect(out(pan)); s.start(t, Math.random()); s.stop(t + a + d + .1); };
const tone = (f, peak, d, at = 0, type = 'sine', pan, f2) => { if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); env(g, t, .008, peak, d); o.connect(g).connect(out(pan)); o.start(t); o.stop(t + d + .1); };

// A voice made of a buzz and two formants. Talks nonsense, but it talks.
const VOWEL = [[750, 1250], [420, 2100], [330, 2400], [480, 950], [360, 780], [600, 1700]];
const mumble = (c, dest, t, dur, f0, peak, spk = {}) => {
  const o = c.createOscillator(), g = c.createGain(), A = c.createBiquadFilter(), B = c.createBiquadFilter(), end = t + dur; o.type = 'sawtooth'; A.type = B.type = 'bandpass'; A.Q.value = 6; B.Q.value = 9; o.connect(A).connect(g); o.connect(B).connect(g); g.connect(dest); g.gain.setValueAtTime(.0001, t); o.start(t);
  for (let u = t; u < end - .06;) { const l = R(.09, .2), [a, b] = VOWEL[Math.random() * 6 | 0], k = spk.k || 1; A.frequency.setTargetAtTime(a * k, u, .02); B.frequency.setTargetAtTime(b * k, u, .02); o.frequency.setTargetAtTime(f0 * R(.86, 1.22) * (1 - .12 * (u - t) / dur), u, .04); g.gain.setTargetAtTime(peak * R(.6, 1), u, .012); g.gain.setTargetAtTime(peak * .08, u + l * .72, .018); u += l; }
  g.gain.setTargetAtTime(.0001, end - .03, .015); o.stop(end + .1);
};
// Ten seconds of a crowded hall: a few dozen people talking over each other, and feet.
export const renderWalla = async (rate = 24000, n = 26) => {
  const D = 10, c = new OfflineAudioContext(2, rate * D, rate), b = noiseBuf(c);
  for (let i = 0; i < n; i++) { const p = c.createStereoPanner(), f = c.createBiquadFilter(), near = i < 5; p.pan.value = R(-.9, .9); f.type = 'lowpass'; f.frequency.value = near ? 2600 : R(700, 1500); f.connect(p).connect(c.destination); const w = Math.random() < .5, f0 = w ? R(175, 240) : R(95, 145), k = w ? 1.14 : 1; for (let t = R(0, 1.6); t < D - 1.2;) { const d = Math.min(R(.7, 2.6), D - .3 - t); mumble(c, f, t, d, f0, near ? .11 : .15, {k}); t += d + R(.3, 1.8); } }
  for (let i = 0; i < 95; i++) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), t = R(0, D - .2); s.buffer = b; f.type = 'bandpass'; f.frequency.value = R(500, 1700); p.pan.value = R(-1, 1); env(g, t, .003, R(.02, .07), R(.04, .09)); s.connect(f).connect(g).connect(p).connect(c.destination); s.start(t, R(0, 1.5)); s.stop(t + .15); }
  const out = await c.startRendering(); for (let k = 0; k < 2; k++) { const d = out.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] *= 3.2; } return out;
};

// ---- spoken lines: recorded clips, so every phone and computer says the same thing. Key: role|text
const bank = {}, clip = {}, live = new Set(); let vox, prio = -1, until = 0, seq = 0;
const bankIn = fetch('assets/voice.json').then(r => r.json()).then(j => Object.assign(bank, j)).catch(e => console.warn('voice', e));
const getClip = k => clip[k] ||= (async () => {
  await bankIn; if (!bank[k]) { console.warn('no voice', k); return null; } const b = await ac.decodeAudioData(Uint8Array.from(atob(bank[k]), c => c.charCodeAt(0)).buffer);
  // trim the silence at both ends and bring every line to the same loudness
  const d = b.getChannelData(0); let hi = 0, a = 0, z = d.length - 1; for (let i = 0; i < d.length; i++) hi = Math.max(hi, Math.abs(d[i])); while (a < z && Math.abs(d[a]) < hi * .03) a++; while (z > a && Math.abs(d[z]) < hi * .03) z--;
  const r = b.sampleRate, at = Math.max(0, a / r - .02); return clip[k].c = {b, at, len: Math.min(b.duration, z / r + .06) - at, g: .9 / (hi || 1)};
})().catch(e => { console.warn('voice', k, e); return null; });
const quiet = on => { if (duck) duck.gain.setTargetAtTime(on ? (prio > 2 ? .22 : .45) : 1, ac.currentTime, on ? .05 : .3); };
const hush = () => { hush.id = seq + 1; for (const s of live) { try { s.g.gain.setTargetAtTime(0, ac.currentTime, .015); s.s.stop(ac.currentTime + .08); } catch (e) { } } live.clear(); seq++; until = 0; prio = -1; if (duck) quiet(false); };
// level: 0 chatter (only when nobody speaks), 1 announcements, 2 somebody talking to you, 3 the brother and your answers: never dropped, they take turns.
// `cut` speaks at once, `after` waits its turn. Returns how many seconds until the line is over.
const speak = (t, {role = 'm', rate = 1, level = 1, after = false, cut = false, polite = false, pan = 0, vol = 1} = {}) => {
  if (!ac) return 0; const k = role + '|' + t, c = clip[k]?.c, now = ac.currentTime; let busy = now < until; if (busy && !cut && !after && (level < prio || level === 0)) return 0;
  // two people snapping at once: the first finishes, the second is a grumble on top
  if (busy && polite && !after && !cut && level < 3 && level === prio) { const low = role === 'm' || role === 'u'; mumble(ac, out(pan), now, Math.min(1.1, .25 + t.length * .1), low ? 118 : 215, .3, {k: low ? 1 : 1.15}); return 0; }
  if (busy && (cut || !after && !(level > 2 && prio > 2))) { hush(); busy = false; }
  const at = (busy ? until + .12 : now + .02), len = (c ? c.len : .3 + t.length * .2) / rate, id = ++seq; prio = level; until = at + len;
  getClip(k).then(c => {
    if (!c || id < hush.id) return; const s = ac.createBufferSource(), g = ac.createGain(), when = Math.max(at, ac.currentTime), me = {s, g}; s.buffer = c.b; s.playbackRate.value = rate; g.gain.value = c.g * vol; s.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(vox); } else g.connect(vox);
    if (id === seq) until = when + c.len / rate; s.start(when, c.at, c.len); live.add(me); if (when - ac.currentTime < .1) quiet(true); else setTimeout(() => { if (live.has(me)) quiet(true); }, (when - ac.currentTime) * 1000);
    s.onended = () => { live.delete(me); sfx.said++; if (id === seq) { prio = -1; quiet(false); } };
  });
  return until - now;
};

export const sfx = {
  said: 0,
  start() {
    if (ac) { ac.resume(); return; }
    // iPhone: play even when the ring switch is on silent
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); nb = noiseBuf(ac); master = ac.createGain(); master.gain.value = muted ? 0 : 1.15; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 12; lim.attack.value = .003; lim.release.value = .18; master.connect(lim).connect(ac.destination);
      // effects ring a little in the tiled halls
      vox = ac.createGain(); vox.gain.value = 1.25; vox.connect(master); fx = ac.createGain(); fx.connect(master); const cv = ac.createConvolver(), ir = ac.createBuffer(2, ac.sampleRate * 1.5, ac.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .45 + (Math.random() * 2 - 1) * .55; d[i] = l * Math.exp(-i / ac.sampleRate * 4.6); } } cv.buffer = ir; wet = ac.createGain(); wet.gain.value = .05; fx.connect(wet).connect(cv).connect(master);
      const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; ambF = ac.createBiquadFilter(); ambF.type = 'lowpass'; ambF.frequency.value = 500; amb = ac.createGain(); amb.gain.value = .05; s.connect(ambF).connect(amb).connect(master); s.start();
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 58; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; hum = ac.createGain(); hum.gain.value = 0; o.connect(f).connect(hum).connect(master); o.start();
      duck = ac.createGain(); duck.connect(master); walla = ac.createGain(); walla.gain.value = 0; walla.connect(duck); renderWalla().then(b => { const w = ac.createBufferSource(); w.buffer = b; w.loop = true; w.connect(walla); w.start(); }).catch(() => { });
      mus = ac.createGain(); mus.gain.value = MUSIC;  musF = ac.createBiquadFilter(); musF.type = 'lowpass'; musF.frequency.value = 900; mus.connect(musF).connect(duck);
      bankIn.then(() => Object.keys(bank).filter(k => /^(b|pf|pm)\|/.test(k)).forEach(getClip));
      player = new Player(ac, mus, nb); player.set(track); timer = setInterval(() => { if (ac.state === 'running' && track < TRACKS.length) player.run(ac.currentTime + .3); }, 90);
    } catch (e) { console.warn(e); ac = null; }
  },
  mute(v) { muted = v; if (master) master.gain.value = v ? 0 : 1.15; },
  get muted() { return muted; },
  get ctx() { return ac; },
  hush, wake() { if (ac && !held && ac.state !== 'running') ac.resume(); },
  // music: which loop (the last position is "off"), and how the scene colours it
  get track() { return track; },
  music(k) { track = k; if (!player) return; player.set(k); mus.gain.cancelScheduledValues(0); mus.gain.setTargetAtTime(k < TRACKS.length ? MUSIC : 0, ac.currentTime, .05); },
  scene(cut, vol = 1, rate = 1) { if (!ac) return; musF.frequency.setTargetAtTime(cut, ac.currentTime, .15); if (track < TRACKS.length) mus.gain.setTargetAtTime(MUSIC * vol, ac.currentTime, .2); player.rate = rate; },
  crowd(v) { if (walla) walla.gain.setTargetAtTime(v, ac.currentTime, .5); },
  pause(p) { held = p; if (!ac) return; if (p) ac.suspend(); else ac.resume(); },
  room(cut, vol, h) { if (!ac) return; const t = ac.currentTime; ambF.frequency.setTargetAtTime(cut, t, .6); amb.gain.setTargetAtTime(vol, t, .6); hum.gain.setTargetAtTime(h, t, .4); wet.gain.setTargetAtTime(cut > 1200 ? .05 : .32, t, .5); },
  // boots: heel, then sole. Running is harder, brighter, and she pants when she is hot.
  step(run, metal, hot) {
    foot = -foot; const p = foot * .16, v = run ? 1 : .55; tone(run ? 190 : 165, .34 * v, .055, 0, 'sine', p, 70); noise(run ? 2500 : 2100, 1.6, .3 * v, .001, .028, 'bandpass', 0, p); noise(run ? 1200 : 950, .9, .2 * v, .004, .07, 'bandpass', 500, p, run ? .035 : .055); if (metal) tone(720 + foot * 40, .05 * v, .12, 0, 'triangle', p);
    if (run && foot > 0) noise(hot ? 1500 : 1900, 1.1, hot ? .13 : .05, .09, .13, 'bandpass', hot ? 800 : 1300);
  },
  bump() { noise(240, .8, .8, .004, .16, 'lowpass'); noise(900, .7, .25, .005, .12); },
  cloth() { noise(2600, .6, .14, .03, .18); },
  splash() { noise(1800, .7, .4, .01, .4, 'bandpass', 500); },
  sneeze() { noise(1500, .8, .1, .28, .05, 'bandpass', 2600); noise(1700, .6, .6, .01, .28, 'bandpass', 600, 0, .33); },
  beep() { tone(1560, .16, .12, 0, 'square'); },
  deny() { tone(420, .18, .13, 0, 'square'); tone(420, .18, .22, .2, 'square'); },
  drop() { [2300, 3100, 2700].forEach((f, i) => tone(f, .1, .12, i * .07, 'triangle')); },
  pick() { [880, 1320, 1760].forEach((f, i) => tone(f, .12, .18, i * .06, 'triangle')); },
  chime() { [784, 659, 523].forEach((f, i) => { tone(f, .16, .7, i * .32); tone(f * 2, .05, .5, i * .32); }); },
  door() { for (let i = 0; i < 5; i++) tone(988, .1, .1, i * .2, 'square'); },
  train() { noise(130, .7, .9, 2, 3.2, 'lowpass', 60); noise(1900, 4, .07, 1.6, 2.2, 'bandpass', 700); },
  tick() { tone(1100, .06, .04); },
  kick() { noise(700, 1, .3, .003, .09); tone(1900, .06, .08, .03, 'triangle'); },
  whoosh() { noise(500, 1.1, .22, .12, .3, 'bandpass', 1700); },
  good(i) { [880, 1109, 1319][i] && tone([880, 1109, 1319][i], .16, .3, 0, 'triangle'); },
  // the score board: three drum hits that climb, one big one, and what follows
  deng(i = 0) { const f = [98, 123, 147, 165][i] || 98; tone(f, .75, .5, 0, 'triangle', 0, f * .72); tone(f * 4, .16, .5, 0, 'sawtooth', 0, f * 3.98); tone(f * 6, .1, .4); noise(180, .8, .8, .002, .16, 'lowpass'); noise(3200, .8, .16, .001, .07); },
  roll(d) { for (let t = 0; t < d; t += .055) noise(1900, .8, .05 + .16 * t / d, .002, .045, 'bandpass', 0, 0, t); },
  slam(k) { tone(82, 1, .9, 0, 'triangle', 0, 34); noise(150, .7, 1, .002, .5, 'lowpass'); noise(5200, .5, .3, .002, 1.1, 'highpass'); const C = [[], [147, 175, 208], [262, 330, 392], [262, 330, 392, 523, 659]][k]; for (const f of C) { tone(f, .13, k > 2 ? 1.5 : .9, 0, 'sawtooth'); tone(f * 2, .06, 1.1); }
    if (k > 2) [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .15, .5, .3 + i * .085, 'triangle')); if (k === 1) [[233, .35], [220, .8], [208, 1.25], [196, 1.7]].forEach(([f, at], i) => tone(f, .2, i > 2 ? 1.3 : .4, at, 'sawtooth', 0, f * (i > 2 ? .84 : .97))); },
  punch() { tone(170, 1, .3, 0, 'sine', 0, 38); noise(1500, .6, 1, .001, .1, 'bandpass', 420); noise(200, .7, 1, .002, .3, 'lowpass'); tone(380, .2, 1.05, .08, 'sine', 0, 1900); },
  party() { if (player && track < TRACKS.length) { player.i = 64; player.next = 0; } },
  // where the music is inside its beat, so that people can dance to it
  pulse() { if (!ac || ac.state !== 'running' || !player || track >= TRACKS.length) return null; const bpm = TRACKS[track].bpm * player.rate, p = (player.i - (player.next - ac.currentTime) * bpm / 15) / 4; return {bpm, phase: p - Math.floor(p)}; },
  say(t) { return speak(t, {role: 'n', level: 1, vol: .7}); },
  person(t, o) { return speak(t, {polite: true, ...o}); }
};
