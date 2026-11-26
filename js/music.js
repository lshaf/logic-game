import { audioContext } from './audio.js';

// Generated background music: every room theme has its own mood, and every level its own melody.

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  pentatonic: [0, 2, 4, 7, 9, 12, 14],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
};

const MOODS = {
  home: { bpm: 96, root: 60, scale: 'major', prog: [0, 5, 3, 4], lead: 'triangle', bass: 'triangle', pad: 0.5, kick: 0.5, hat: 0.4, arp: 0, ambience: 'birds' },
  library: { bpm: 78, root: 62, scale: 'dorian', prog: [0, 3, 4, 0], lead: 'sine', bass: 'sine', pad: 0.7, kick: 0, hat: 0.15, arp: 0.3, ambience: 'clock' },
  garden: { bpm: 104, root: 65, scale: 'pentatonic', prog: [0, 3, 4, 0], lead: 'triangle', bass: 'triangle', pad: 0.4, kick: 0.5, hat: 0.5, arp: 0.4, ambience: 'birds' },
  cave: { bpm: 70, root: 57, scale: 'minor', prog: [0, 5, 6, 4], lead: 'sine', bass: 'sine', pad: 0.9, kick: 0.3, hat: 0, arp: 0.3, ambience: 'drips' },
  snow: { bpm: 84, root: 64, scale: 'major', prog: [0, 3, 5, 4], lead: 'sine', bass: 'triangle', pad: 0.7, kick: 0, hat: 0.2, arp: 0.7, ambience: 'wind' },
  desert: { bpm: 92, root: 62, scale: 'harmonic', prog: [0, 6, 5, 4], lead: 'triangle', bass: 'triangle', pad: 0.4, kick: 0.6, hat: 0.4, arp: 0.2, ambience: 'breeze' },
  workshop: { bpm: 112, root: 60, scale: 'mixolydian', prog: [0, 6, 3, 0], lead: 'square', bass: 'triangle', pad: 0.3, kick: 0.7, hat: 0.6, arp: 0.2, ambience: 'clank' },
  castle: { bpm: 88, root: 62, scale: 'dorian', prog: [0, 6, 5, 4], lead: 'square', bass: 'triangle', pad: 0.6, kick: 0.5, hat: 0.3, arp: 0.2, ambience: 'none' },
  magma: { bpm: 76, root: 55, scale: 'minor', prog: [0, 5, 3, 4], lead: 'triangle', bass: 'sawtooth', pad: 0.7, kick: 0.6, hat: 0.2, arp: 0.1, ambience: 'lava' },
  crystal: { bpm: 100, root: 67, scale: 'lydian', prog: [0, 1, 5, 4], lead: 'sine', bass: 'triangle', pad: 0.8, kick: 0.3, hat: 0.3, arp: 0.9, ambience: 'chimes' },
};

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

class Music {
  constructor() {
    this.on = true;
    this.playing = null;
    this.timer = 0;
  }

  setup() {
    if (this.ctx) return;
    const a = (this.ctx = audioContext());
    this.master = a.createGain();
    this.master.gain.value = 0;
    this.master.connect(a.destination);
    this.delay = a.createDelay(1);
    this.delay.delayTime.value = 0.32;
    const fb = a.createGain();
    fb.gain.value = 0.32;
    const wet = a.createGain();
    wet.gain.value = 0.28;
    const tone = a.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    this.delay.connect(tone).connect(fb).connect(this.delay);
    tone.connect(wet).connect(this.master);
    const n = a.sampleRate * 2;
    this.noise = a.createBuffer(1, n, a.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  setEnabled(on) {
    this.on = on;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(on && this.playing ? 0.55 : 0, t, 0.4);
  }

  play(theme, level) {
    this.setup();
    const key = `${theme}|${level}`;
    if (this.playing === key) return;
    this.stop(true);
    this.playing = key;
    const mood = MOODS[theme] || MOODS.home;
    this.song = this.compose(mood, level);
    this.step = 0;
    this.next = this.ctx.currentTime + 0.3;
    this.startAmbience(mood.ambience);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.schedule(), 25);
    this.setEnabled(this.on);
  }

  stop(quick = false) {
    clearInterval(this.timer);
    this.timer = 0;
    this.playing = null;
    if (this.amb) {
      for (const n of this.amb.nodes) { try { n.stop(); } catch { /* already stopped */ } }
      clearInterval(this.amb.timer);
      this.amb = null;
    }
    if (this.ctx && !quick) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
  }

  compose(mood, level) {
    const r = rng(level * 7919 + mood.bpm * 31 + 5);
    const scale = SCALES[mood.scale];
    const deg = (d, oct = 0) => {
      const n = scale.length;
      const o = Math.floor(d / n);
      return mood.root + scale[((d % n) + n) % n] + 12 * (o + oct);
    };
    const prog = [...mood.prog];
    if (r() > 0.5) prog.reverse();
    const chords = prog.map((c) => [deg(c), deg(c + 2), deg(c + 4)]);
    const rhythms = [
      [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
      [1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0],
      [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    ];
    const phrase = () => {
      const bars = [];
      let d = 4 + Math.floor(r() * 3);
      for (let b = 0; b < 4; b++) {
        const rh = rhythms[Math.floor(r() * rhythms.length)];
        const chord = prog[b];
        const notes = [];
        for (let i = 0; i < 16; i++) {
          if (!rh[i]) { notes.push(null); continue; }
          if (i % 4 === 0) {
            const tones = [chord, chord + 2, chord + 4].map((x) => x + 7 * Math.round((d - x) / 7));
            d = tones.reduce((a, b2) => (Math.abs(b2 - d) < Math.abs(a - d) ? b2 : a));
          } else {
            d += r() > 0.5 ? 1 : -1;
            if (r() > 0.8) d += r() > 0.5 ? 2 : -2;
          }
          d = Math.max(2, Math.min(11, d));
          notes.push(deg(d));
        }
        if (b === 3) notes[12] = deg(chord + 7);
        bars.push(notes);
      }
      return bars;
    };
    const a = phrase();
    const b = phrase();
    return { mood, chords, melody: [...a, ...b, ...a, ...b.map((bar, i) => (i === 3 ? a[3] : bar))], r };
  }

  schedule() {
    if (!this.song || !this.ctx) return;
    const spb = 60 / this.song.mood.bpm / 4;
    while (this.next < this.ctx.currentTime + 0.25) {
      this.playStep(this.step, this.next, spb);
      this.step = (this.step + 1) % (16 * 16);
      this.next += spb;
    }
  }

  playStep(step, t, spb) {
    const { mood, chords, melody, r } = this.song;
    const bar = Math.floor(step / 16) % melody.length;
    const i = step % 16;
    const chord = chords[bar % chords.length];
    const intro = step < 32;
    if (i === 0 && mood.pad) chord.forEach((m) => this.pad(hz(m - 12), t, spb * 16, 0.018 * mood.pad));
    if ((i === 0 || i === 8) && !intro) this.voice(mood.bass, hz(chord[0] - 24 + (i === 8 ? 7 : 0)), t, spb * 6, 0.07, 600);
    if (!intro) {
      const note = melody[bar][i];
      if (note) this.voice(mood.lead, hz(note), t, spb * 3, mood.lead === 'square' ? 0.025 : 0.05, 2600, true);
    }
    if (mood.arp && i % 2 === 0 && r() < mood.arp * 0.6) this.voice('triangle', hz(chord[(i / 2) % 3] + 12), t, spb * 1.5, 0.022, 5000, true);
    if (mood.kick && !intro && (i === 0 || i === 8)) this.kick(t, 0.12 * mood.kick);
    if (mood.hat && !intro && i % 4 === 2) this.hat(t, 0.025 * mood.hat);
  }

  voice(type, f, t, dur, vol, cutoff, wet = false) {
    const a = this.ctx;
    const o = a.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(vol * 0.5, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(this.master);
    if (wet) g.connect(this.delay);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  pad(f, t, dur, vol) {
    const a = this.ctx;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    lp.connect(g).connect(this.master);
    for (const det of [-6, 6]) {
      const o = a.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  kick(t, vol) {
    const a = this.ctx;
    const o = a.createOscillator();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.2);
  }

  noiseBurst(t, dur, vol, type, freq, q = 1, dest = this.master) {
    const a = this.ctx;
    const s = a.createBufferSource();
    s.buffer = this.noise;
    const f = a.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }

  hat(t, vol) {
    this.noiseBurst(t, 0.05, vol, 'highpass', 7000);
  }

  startAmbience(kind) {
    const a = this.ctx;
    const amb = (this.amb = { nodes: [], timer: 0 });
    const bed = (type, freq, vol, lfoRate) => {
      const s = a.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const f = a.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = a.createGain();
      g.gain.value = vol;
      const lfo = a.createOscillator();
      lfo.frequency.value = lfoRate;
      const lg = a.createGain();
      lg.gain.value = vol * 0.8;
      lfo.connect(lg).connect(g.gain);
      s.connect(f).connect(g).connect(this.master);
      s.start();
      lfo.start();
      amb.nodes.push(s, lfo);
    };
    const chirp = (t) => {
      const base = 2200 + Math.random() * 1600;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) {
        const o = a.createOscillator();
        const g = a.createGain();
        const s = t + k * 0.11;
        o.frequency.setValueAtTime(base, s);
        o.frequency.exponentialRampToValueAtTime(base * 1.5, s + 0.06);
        g.gain.setValueAtTime(0.0001, s);
        g.gain.exponentialRampToValueAtTime(0.012, s + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, s + 0.08);
        o.connect(g).connect(this.master);
        o.start(s);
        o.stop(s + 0.1);
      }
    };
    const plink = (t, f, vol) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.15);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(this.master);
      g.connect(this.delay);
      o.start(t);
      o.stop(t + 0.35);
    };
    let tick = 0;
    const events = {
      birds: () => { if (Math.random() < 0.18) chirp(a.currentTime + 0.05); },
      drips: () => { if (Math.random() < 0.15) plink(a.currentTime + 0.05, 900 + Math.random() * 700, 0.035); },
      clock: () => { tick++; if (tick % 2 === 0) this.noiseBurst(a.currentTime + 0.02, 0.03, 0.03, 'bandpass', tick % 4 ? 3200 : 2600, 8); },
      clank: () => { if (Math.random() < 0.08) this.noiseBurst(a.currentTime + 0.02, 0.12, 0.05, 'bandpass', 1800 + Math.random() * 1500, 14); },
      chimes: () => { if (Math.random() < 0.12) plink(a.currentTime + 0.05, hz(84 + [0, 4, 7, 11][Math.floor(Math.random() * 4)]), 0.02); },
      lava: () => { if (Math.random() < 0.25) this.noiseBurst(a.currentTime + 0.02, 0.12, 0.06, 'lowpass', 300 + Math.random() * 300, 6); },
    };
    if (kind === 'wind') bed('bandpass', 500, 0.05, 0.13);
    if (kind === 'breeze') bed('bandpass', 800, 0.025, 0.09);
    if (kind === 'lava') bed('lowpass', 160, 0.07, 0.2);
    if (kind === 'drips') bed('lowpass', 220, 0.02, 0.05);
    const ev = events[kind];
    if (ev) amb.timer = setInterval(ev, 500);
  }
}

export const music = new Music();
