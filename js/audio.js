// Tiny synth sound effects made with Web Audio, so no sound files are needed.

let ctx = null;
let muted = false;

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', vol = 0.15, slide = null, delay = 0 } = {}) {
  if (muted) return;
  const a = ac();
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, { vol = 0.2, freq = 800, delay = 0 } = {}) {
  if (muted) return;
  const a = ac();
  const t0 = a.currentTime + delay;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t0);
  f.frequency.exponentialRampToValueAtTime(150, t0 + dur);
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0);
}

export const sfx = {
  click: () => tone(660, 0.06, { type: 'triangle', vol: 0.12 }),
  snap: () => tone(880, 0.05, { type: 'triangle', vol: 0.08 }),
  step: () => tone(420, 0.06, { type: 'triangle', vol: 0.07, slide: 520 }),
  turn: () => tone(560, 0.07, { type: 'sine', vol: 0.07, slide: 700 }),
  jump: () => tone(300, 0.22, { type: 'square', vol: 0.05, slide: 820 }),
  land: () => noise(0.08, { vol: 0.12, freq: 600 }),
  think: (ok) => tone(ok ? 740 : 330, 0.1, { type: 'sine', vol: 0.08 }),
  gem: () => [880, 1109, 1319, 1760].forEach((f, i) => tone(f, 0.14, { type: 'triangle', vol: 0.1, delay: i * 0.06 })),
  bonk: () => tone(160, 0.25, { type: 'sawtooth', vol: 0.09, slide: 70 }),
  splash: () => { noise(0.5, { vol: 0.3, freq: 2200 }); tone(500, 0.3, { vol: 0.06, slide: 120 }); },
  oops: () => [440, 370, 311].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.08, delay: i * 0.12 })),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.4 : 0.14, { type: 'triangle', vol: 0.12, delay: i * 0.11 })),
  pop: () => tone(520, 0.08, { type: 'sine', vol: 0.1, slide: 980 }),
  pick: () => { tone(620, 0.07, { type: 'triangle', vol: 0.1, slide: 900 }); tone(990, 0.08, { type: 'triangle', vol: 0.08, delay: 0.06 }); },
  rustle: () => noise(0.25, { vol: 0.1, freq: 3000 }),
};

export function audioContext() { return ac(); }
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
export function unlockAudio() { try { ac(); } catch { /* no audio */ } }
