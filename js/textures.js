import * as THREE from 'three';

const T = 32;
const G = 8;
const CELL = T + G * 2;
const COLS = 10;
const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const HEX = new Map();
const col = (c) => {
  if (typeof c !== 'string') return c;
  let v = HEX.get(c);
  if (!v) {
    const n = parseInt(c.slice(1), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    HEX.set(c, v);
  }
  return v;
};
const wr = (v) => ((v % T) + T) % T;
const sd = (a, b) => {
  const d = a - b;
  return d > T / 2 ? d - T : d < -T / 2 ? d + T : d;
};
const pow2 = (n) => 2 ** Math.ceil(Math.log2(n));

class Painter {
  constructor(seed) {
    this.r = rng(seed);
    this.d = new Float32Array(T * T * 4);
  }
  ri(n) {
    return (this.r() * n) | 0;
  }
  jit(a) {
    return 1 + (this.r() - 0.5) * a;
  }
  at(x, y) {
    return (wr(Math.floor(y)) * T + wr(Math.floor(x))) * 4;
  }
  px(x, y, c, f = 1, a = 1) {
    const [r, g, b] = col(c);
    const i = this.at(x, y);
    const d = this.d;
    d[i] = r * f;
    d[i + 1] = g * f;
    d[i + 2] = b * f;
    d[i + 3] = a;
  }
  mul(x, y, f) {
    const i = this.at(x, y);
    const d = this.d;
    d[i] *= f;
    d[i + 1] *= f;
    d[i + 2] *= f;
  }
  mix(x, y, c, t) {
    const [r, g, b] = col(c);
    const i = this.at(x, y);
    const d = this.d;
    const k = Math.max(0, Math.min(1, t));
    d[i] += (r - d[i]) * k;
    d[i + 1] += (g - d[i + 1]) * k;
    d[i + 2] += (b - d[i + 2]) * k;
  }
  each(fn) {
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) fn(x, y);
  }
  dots(n, f) {
    for (let i = 0; i < n; i++) this.mul(this.ri(T), this.ri(T), f);
  }
  field(nx, ny = nx) {
    const g = Array.from({ length: nx * ny }, () => this.r());
    const at = (a, b) => g[(((b % ny) + ny) % ny) * nx + (((a % nx) + nx) % nx)];
    return (x, y) => {
      const fx = (x * nx) / T;
      const fy = (y * ny) / T;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      let tx = fx - x0;
      let ty = fy - y0;
      tx = tx * tx * (3 - 2 * tx);
      ty = ty * ty * (3 - 2 * ty);
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
      const bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
      return top + (bot - top) * ty;
    };
  }
  fbm(...ns) {
    const fs = ns.map((n) => this.field(n));
    const v = new Float32Array(T * T);
    this.each((x, y) => {
      let s = 0;
      let w = 1;
      for (const f of fs) {
        s += f(x, y) * w;
        w *= 0.5;
      }
      v[y * T + x] = s;
    });
    const order = Array.from(v.keys()).sort((a, b) => v[a] - v[b]);
    const rank = new Float32Array(T * T);
    order.forEach((k, i) => (rank[k] = i / (T * T - 1)));
    return (x, y) => rank[wr(Math.floor(y)) * T + wr(Math.floor(x))];
  }
  walk(x, y, len, fn) {
    const h = this.r() < 0.5;
    const s = this.r() < 0.5 ? -1 : 1;
    for (let i = 0; i < len; i++) {
      fn(x, y);
      if (this.r() < 0.45) {
        const j = this.r() < 0.5 ? -1 : 1;
        if (h) y += j;
        else x += j;
      }
      if (h) x += s;
      else y += s;
    }
  }
  crack(x, y, len, f = 0.62) {
    this.walk(x, y, len, (a, b) => {
      this.mul(a + 1, b + 1, 1.1);
      this.mul(a, b, f);
    });
  }
  bevel(light, dark) {
    this.each((x, y) => {
      const a = Math.min(x, y);
      const b = Math.min(T - 1 - x, T - 1 - y);
      const m = Math.min(a, b);
      if (m < light.length) this.mul(x, y, a < b ? light[m] : a > b ? dark[m] : 1);
    });
  }
}

const ring = (x, y) => {
  const a = Math.min(x, y);
  const b = Math.min(T - 1 - x, T - 1 - y);
  return [Math.min(a, b), a < b ? -1 : a > b ? 1 : 0];
};

const GRASS = '#6cbf3f';
const DIRT = '#8b5a3c';

const dirt = (p) => {
  const n = p.fbm(4, 8, 16);
  p.each((x, y) => p.px(x, y, DIRT, (0.84 + n(x, y) * 0.28) * p.jit(0.16)));
  p.dots(34, 0.7);
  for (let i = 0; i < 11; i++) {
    const x = p.ri(T);
    const y = p.ri(T);
    p.px(x, y, '#a88a6c', p.jit(0.12));
    p.mul(x, y + 1, 0.72);
    if (p.r() < 0.45) {
      p.px(x + 1, y, '#9a7b5e', p.jit(0.1));
      p.mul(x + 1, y + 1, 0.72);
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = p.ri(T);
    const y = p.ri(T);
    p.mul(x, y, 0.6);
    p.mul(x + 1, y, 0.7);
    p.mul(x, y - 1, 1.12);
  }
};

const planks = (base) => (p) => {
  const grain = p.field(4, 32);
  const fine = p.field(16, 32);
  const tone = [1, 0.92, 1.05, 0.95].map((s) => s * p.jit(0.05));
  const joints = [0, 1, 2, 3].map((k) => (k * 13 + 5 + p.ri(6)) % T);
  p.each((x, y) => {
    const k = y >> 3;
    const r = y & 7;
    const j = joints[k];
    let f = tone[k] * (0.9 + grain(x, y) * 0.16 + fine(x, y) * 0.05) * p.jit(0.05);
    if (r === 7) f = tone[k] * 0.6;
    else if (x === j) f = tone[k] * 0.66;
    else {
      if (r === 0) f *= 1.1;
      else if (r === 6) f *= 0.88;
      if (x === wr(j + 1)) f *= 1.08;
      else if (x === wr(j - 1)) f *= 0.9;
    }
    p.px(x, y, base, f);
  });
  for (let k = 0; k < 4; k++) {
    for (let s = 0; s < 2; s++) {
      const y = k * 8 + 1 + p.ri(5);
      const x0 = p.ri(T);
      const len = 6 + p.ri(11);
      for (let i = 0; i < len; i++) {
        const x = x0 + i;
        if (wr(x) === joints[k]) break;
        p.mul(x, y, i === 0 || i === len - 1 ? 0.93 : 0.85);
      }
    }
  }
  for (let i = 0; i < 2; i++) {
    const k = p.ri(4);
    const kx = wr(joints[k] + 6 + p.ri(18));
    const ky = k * 8 + 3 + p.ri(2);
    for (let y = ky - 2; y <= ky + 2; y++) {
      for (let x = kx - 4; x <= kx + 4; x++) {
        if ((y & 7) === 7 || (y >> 3) !== k) continue;
        const d = Math.hypot((x - kx) / 2, (y - ky) / 1.2);
        if (d < 0.7) p.mul(x, y, 0.68);
        else if (d < 1.4) p.mul(x, y, 0.84);
        else if (d < 2.2) p.mul(x, y, 0.93);
      }
    }
  }
};

const logSide = (bark) => (p) => {
  const n = p.field(16, 4);
  const m = p.fbm(8, 16);
  p.each((x, y) => p.px(x, y, bark, (0.82 + n(x, y) * 0.26) * (0.92 + m(x, y) * 0.14) * p.jit(0.1)));
  for (let i = 0; i < 6; i++) {
    const x0 = i * 5 + p.ri(3);
    const ph = p.r() * TAU;
    const k = 1 + p.ri(2);
    for (let y = 0; y < T; y++) {
      const x = x0 + Math.round(Math.sin((y / T) * TAU * k + ph) * 1.2);
      p.mul(x - 1, y, 1.1);
      p.mul(x, y, 0.6);
      p.mul(x + 1, y, 0.84);
    }
  }
  for (let i = 0; i < 7; i++) {
    const x = p.ri(T);
    const y = p.ri(T);
    const len = 2 + p.ri(2);
    for (let k = 0; k < len; k++) {
      p.mul(x + k, y, 0.7);
      p.mul(x + k, y + 1, 1.08);
    }
  }
};

const logTop = (bark, inner) => (p) => {
  const n = p.fbm(4, 8);
  const a = p.r() * TAU;
  p.each((x, y) => {
    const dx = x - 15.5;
    const dy = y - 15.5;
    const d = Math.max(Math.abs(dx), Math.abs(dy)) * 0.55 + Math.hypot(dx, dy) * 0.45;
    if (d > 13.5) return p.px(x, y, bark, (0.85 + p.r() * 0.25) * (d < 14.4 ? 0.78 : 1));
    if (d > 12.7) return p.px(x, y, inner, 0.7 * p.jit(0.08));
    if (d < 1.3) return p.px(x, y, inner, 0.68);
    const rr = d + (n(x, y) - 0.5) * 1.4;
    let f = (Math.floor(rr / 2.2) % 2 ? 0.92 : 1) * (1.06 - d * 0.008);
    if (rr % 2.2 < 0.55) f *= 0.8;
    p.px(x, y, inner, f * p.jit(0.05));
  });
  for (let t = 2; t < 12; t++) p.mul(15.5 + t * Math.cos(a), 15.5 + t * Math.sin(a), 0.66);
};

const bricks = (base, mortar) => (p) => {
  const shade = Array.from({ length: 8 }, () => 0.86 + p.r() * 0.24);
  const n = p.fbm(8, 16);
  p.each((x, y) => {
    const row = y >> 3;
    const off = row % 2 ? 8 : 0;
    const bx = (x + off) & 15;
    const by = y & 7;
    if (by >= 6 || bx >= 14) {
      const f = by === 6 && bx < 14 ? 0.78 : bx === 14 && by < 6 ? 0.84 : 1;
      return p.px(x, y, mortar, f * p.jit(0.1));
    }
    let f = shade[row * 2 + (((x + off) >> 4) & 1)] * (0.93 + n(x, y) * 0.12) * p.jit(0.1);
    if (by === 0) f *= 1.12;
    else if (by === 5) f *= 0.84;
    if (bx === 0) f *= 1.07;
    else if (bx === 13) f *= 0.88;
    p.px(x, y, base, f);
  });
  for (let i = 0; i < 9; i++) {
    const x = p.ri(T);
    const top = p.r() < 0.5;
    const y = p.ri(4) * 8 + (top ? 0 : 5);
    p.px(x, y, mortar, 0.9);
    if (p.r() < 0.5) p.px(x + 1, y, mortar, 0.94);
    p.mul(x, y + (top ? 1 : -1), 0.86);
  }
  p.dots(24, 0.84);
  p.dots(14, 1.1);
};

const stoneBricks = (base) => (p) => {
  const n = p.fbm(4, 8, 16);
  const tone = [p.jit(0.12), p.jit(0.12)];
  p.each((x, y) => {
    const row = y >> 4;
    const by = y & 15;
    const bx = row ? (x + 16) & 31 : x;
    if (by >= 14 || bx >= 30) return p.px(x, y, base, ((by === 14 && bx < 30) || (bx === 30 && by < 14) ? 0.46 : 0.56) * p.jit(0.08));
    let f = tone[row] * (0.9 + n(x, y) * 0.16) * p.jit(0.08);
    if (by === 0 || bx === 0) f *= 1.16;
    else if (by === 1 || bx === 1) f *= 1.06;
    if (by === 13 || bx === 29) f *= 0.78;
    else if (by === 12 || bx === 28) f *= 0.9;
    p.px(x, y, base, f);
  });
  for (let i = 0; i < 2; i++) p.crack(4 + p.ri(22), i * 16 + 4 + p.ri(6), 4 + p.ri(4));
  for (let i = 0; i < 6; i++) {
    const row = p.ri(2);
    const x = p.ri(T);
    const y = row * 16 + (p.r() < 0.5 ? 0 : 13);
    p.mul(x, y, 0.62);
    p.mul(x + 1, y, 0.7);
  }
  p.dots(30, 0.86);
  p.dots(18, 1.1);
};

const wool = (c) => (p) => {
  const n = p.fbm(4, 8);
  const K = [1.08, 1, 0.94, 0.88];
  p.each((x, y) => {
    const lx = x & 3;
    p.px(x, y, c, K[(y - (lx < 2 ? lx : 3 - lx)) & 3] * (0.95 + n(x, y) * 0.08) * p.jit(0.06));
  });
  for (let i = 0; i < 14; i++) {
    const x = p.ri(T);
    const y = p.ri(T);
    const f = p.r() < 0.5 ? 1.1 : 0.9;
    p.mul(x, y, f);
    p.mul(x + 1, y + 1, f);
  }
};

const metal = (c, rivet = true) => (p) => {
  const n = p.fbm(4, 8);
  const rows = Array.from({ length: T }, () => p.jit(0.05));
  p.each((x, y) => {
    const s = x + y;
    const shine = s >= 20 && s <= 21 ? 1.1 : s >= 18 && s <= 24 ? 1.06 : s >= 27 && s <= 28 ? 1.05 : 1;
    p.px(x, y, c, rows[y] * shine * (0.96 + n(x, y) * 0.06) * p.jit(0.03));
  });
  p.bevel([1.2, 1.07], [0.68, 0.86]);
  if (rivet) {
    for (const [x, y] of [[4, 4], [26, 4], [4, 26], [26, 26]]) {
      p.mul(x, y, 1.25);
      p.mul(x + 1, y, 1.05);
      p.mul(x, y + 1, 1.05);
      p.mul(x + 1, y + 1, 0.72);
      p.mul(x + 2, y + 1, 0.82);
      p.mul(x + 1, y + 2, 0.82);
      p.mul(x + 2, y + 2, 0.86);
    }
  }
};

const slot = (accent) => (p) => {
  const frame = '#8892a3';
  p.each((x, y) => {
    const [e, s] = ring(x, y);
    if (e === 0) p.px(x, y, frame, s < 0 ? 1.22 : s > 0 ? 0.7 : 1);
    else if (e < 3) p.px(x, y, frame, (e === 1 ? 1.05 : 1) * p.jit(0.06));
    else if (e === 3) p.px(x, y, frame, s < 0 ? 0.66 : s > 0 ? 1.15 : 0.9);
    else if (e === 4) p.px(x, y, accent, 0.82);
    else if (e === 5) {
      p.px(x, y, accent, 1.08);
      p.mix(x, y, '#ffffff', 0.3);
    } else {
      p.px(x, y, '#232a36', p.jit(0.06));
      p.mix(x, y, accent, 0.32 * 0.6 ** (e - 6));
    }
  });
  for (const [x, y] of [[1, 1], [29, 1], [1, 29], [29, 29]]) {
    p.mul(x, y, 0.75);
    p.mul(x + 1, y, 0.85);
    p.mul(x, y + 1, 0.85);
    p.mul(x + 1, y + 1, 1.1);
  }
  for (const [x, y] of [[5, 5], [26, 5], [5, 26], [26, 26]]) p.mix(x, y, '#ffffff', 0.55);
};

const streak = (p, c, x0, x1, color, t) => {
  for (let x = x0; x <= x1; x++) p.mix(x, c - x, color, t);
};

const PAINTERS = {
  grass_top: (p) => {
    const n = p.fbm(4, 8, 16);
    const h = p.fbm(2, 4);
    p.each((x, y) => {
      p.px(x, y, GRASS, (0.88 + n(x, y) * 0.22) * p.jit(0.12));
      const t = h(x, y);
      if (t > 0.62) p.mix(x, y, '#93cf4c', (t - 0.62) * 0.9);
      else if (t < 0.38) p.mix(x, y, '#4f9a33', (0.38 - t) * 1.1);
    });
    for (let i = 0; i < 80; i++) {
      const x = p.ri(T);
      const y = p.ri(T);
      const len = 2 + p.ri(2);
      const lean = p.r() < 0.3 ? (p.r() < 0.5 ? -1 : 1) : 0;
      for (let k = 0; k < len; k++) p.mul(x + (k === 0 ? lean : 0), y + k, k === 0 ? 1.2 : k === len - 1 ? 0.8 : 1.06);
    }
    p.dots(18, 0.74);
  },
  dirt,
  grass_side: (p) => {
    dirt(p);
    const n = p.field(8, 1);
    const tone = p.field(4, 1);
    for (let x = 0; x < T; x++) {
      const len = 4 + Math.floor(n(x, 0) * 4) + (p.r() < 0.2 ? 1 + p.ri(4) : 0);
      const t = 0.94 + tone(x, 0) * 0.1;
      for (let y = 0; y < len; y++) p.px(x, y, GRASS, t * (y === len - 1 ? 0.76 : 1.1 - y * 0.04) * p.jit(0.16));
      if (p.r() < 0.35) p.mul(x, p.ri(len - 1), 1.18);
      p.mul(x, len, 0.66);
      p.mul(x, len + 1, 0.84);
    }
  },
  stone: (p) => {
    const n = p.fbm(4, 8, 16);
    p.each((x, y) => p.px(x, y, '#8a8f96', (0.88 + n(x, y) * 0.2) * p.jit(0.1)));
    p.dots(40, 0.8);
    p.dots(30, 1.14);
    for (let i = 0; i < 8; i++) {
      const x = p.ri(T);
      const y = p.ri(T);
      p.mul(x, y, 0.82);
      p.mul(x + 1, y, 0.86);
      p.mul(x, y + 1, 1.08);
      p.mul(x + 1, y + 1, 1.08);
    }
    for (let i = 0; i < 3; i++) p.crack(p.ri(T), p.ri(T), 6 + p.ri(7));
  },
  cobble: (p) => {
    const pts = [];
    for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) pts.push([gx * 8 + 1.5 + p.r() * 5, gy * 8 + 1.5 + p.r() * 5, 0.84 + p.r() * 0.3]);
    const n = p.fbm(8, 16);
    p.each((x, y) => {
      let d1 = 99;
      let d2 = 99;
      let best = null;
      for (const q of pts) {
        const dx = sd(x + 0.5, q[0]);
        const dy = sd(y + 0.5, q[1]);
        const d = Math.hypot(dx, dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          best = [dx, dy, q[2]];
        } else if (d < d2) d2 = d;
      }
      const e = d2 - d1;
      if (e < 1.1) return p.px(x, y, '#5f6369', p.jit(0.12));
      const [dx, dy, tone] = best;
      const dir = (dx + dy) / (Math.abs(dx) + Math.abs(dy) + 0.001);
      let f = tone * (1.04 - d1 * 0.012) * (0.94 + n(x, y) * 0.12) * p.jit(0.08);
      if (e < 2.4) f *= dir < -0.2 ? 1.16 : dir > 0.2 ? 0.74 : 0.92;
      else if (e < 3.6 && dir > 0.3) f *= 0.88;
      p.px(x, y, '#8d9298', f);
    });
    for (const [x, y] of pts) {
      p.mul(x - 2, y - 2, 1.18);
      p.mul(x - 1, y - 2, 1.1);
      p.mul(x - 2, y - 1, 1.1);
    }
  },
  planks_oak: planks('#b8945f'),
  planks_birch: planks('#d9c48c'),
  planks_dark: planks('#6a4a2c'),
  log_oak: logSide('#6b5034'),
  log_oak_top: logTop('#6b5034', '#b8945f'),
  log_birch: (p) => {
    const n = p.field(4, 16);
    p.each((x, y) => p.px(x, y, '#e8e4da', (0.95 + n(x, y) * 0.07) * p.jit(0.05)));
    for (let i = 0; i < 10; i++) {
      const x = p.ri(T);
      const y = p.ri(T);
      const len = 6 + p.ri(8);
      for (let k = 0; k < len; k++) p.mix(x + k, y, '#cfc8b8', 0.5);
    }
    for (let i = 0; i < 12; i++) {
      const x = p.ri(T);
      const y = p.ri(T);
      const len = 2 + p.ri(5);
      const thick = p.r() < 0.35;
      for (let k = 0; k < len; k++) {
        const end = k === 0 || k === len - 1;
        p.px(x + k, y, end ? '#4a4a4a' : '#2f2f2f');
        if (thick && !end) p.px(x + k, y + 1, '#3a3a3a');
      }
    }
  },
  log_birch_top: logTop('#e8e4da', '#d9c48c'),
  bricks: bricks('#a5523f', '#cfc6bb'),
  dark_bricks: bricks('#5b2b33', '#2a1418'),
  stone_bricks: stoneBricks('#8f949b'),
  tile_side: stoneBricks('#cfc8bb'),
  bookshelf: (p) => {
    const wood = '#b8945f';
    const books = ['#c0392b', '#2e86de', '#27ae60', '#f1c40f', '#8e44ad', '#e67e22', '#16a085', '#d35400'];
    const grain = p.field(4, 32);
    const boards = { 0: 1.12, 1: 1, 2: 0.74, 14: 1.12, 15: 1, 16: 0.96, 17: 0.72, 29: 1.12, 30: 1, 31: 0.76 };
    p.each((x, y) => {
      const b = boards[y];
      if (b) p.px(x, y, wood, b * (0.94 + grain(x, y) * 0.1) * p.jit(0.05));
      else if (x === 0 || x === 31) p.px(x, y, wood, (x ? 0.72 : 1.06) * p.jit(0.06));
      else p.px(x, y, '#3a2614', p.jit(0.1));
    });
    for (const [y0, y1] of [[3, 13], [18, 28]]) {
      let x = 1;
      while (x < 31) {
        if (p.r() < 0.12) {
          x += 1 + p.ri(2);
          continue;
        }
        const w = 2 + p.ri(3);
        const c = books[p.ri(books.length)];
        const top = y0 + 1 + p.ri(4);
        const band = p.r() < 0.6;
        const label = w > 2 && p.r() < 0.6;
        for (let i = 0; i < w && x + i < 31; i++) {
          const side = i === 0 ? 1.16 : i === w - 1 ? 0.72 : 1;
          for (let y = top; y <= y1; y++) {
            const f = side * (y === top ? 1.28 : y === y1 ? 0.86 : 1);
            if (band && (y === top + 2 || y === y1 - 2)) {
              p.px(x + i, y, '#e8c860', side);
              continue;
            }
            p.px(x + i, y, c, f * p.jit(0.05));
            if (label && i > 0 && i < w - 1 && y >= top + 4 && y <= top + 5) p.mix(x + i, y, '#f3ead2', 0.6);
          }
        }
        x += w;
        if (x < 31) p.mul(x, y1, 0.7);
      }
      for (let xx = 1; xx < 31; xx++) {
        p.mul(xx, y0, 0.6);
        p.mul(xx, y0 + 1, 0.82);
      }
    }
  },
  glass: (p) => {
    p.each((x, y) => {
      const [m, s] = ring(x, y);
      if (m === 0) p.px(x, y, s < 0 ? '#dfefff' : s > 0 ? '#b8cfe6' : '#cfe3f5');
      else if (m === 1) p.px(x, y, s < 0 ? '#c6dcf0' : s > 0 ? '#a8c2dc' : '#b8cfe6');
      else p.px(x, y, '#cfe3f5', 1, 0);
    });
    const shine = (c, x0, x1, color) => {
      for (let x = x0; x <= x1; x++) p.px(x, c - x, color);
    };
    shine(12, 3, 9, '#f4faff');
    shine(13, 3, 10, '#e2f0ff');
    shine(16, 4, 12, '#e8f4ff');
    shine(44, 18, 26, '#e2f0ff');
    shine(46, 20, 26, '#eef7ff');
  },
  leaves: (p) => {
    const L = '#3f9b35';
    const n = p.fbm(8, 16);
    p.each((x, y) => {
      const v = n(x, y);
      if (v > 0.24) p.px(x, y, L, (0.6 + v * 0.16) * p.jit(0.12));
      else p.px(x, y, L, 0.55, 0);
    });
    for (const [count, f] of [[18, 0.82], [16, 1], [12, 1.16]]) {
      for (let i = 0; i < count; i++) {
        const cx = p.r() * T;
        const cy = p.r() * T;
        const r = 1.8 + p.r() * 1.8;
        for (let y = Math.floor(cy - r); y <= cy + r; y++) {
          for (let x = Math.floor(cx - r); x <= cx + r; x++) {
            const dx = x + 0.5 - cx;
            const dy = y + 0.5 - cy;
            const d = Math.hypot(dx, dy * 1.15);
            if (d > r) continue;
            let g = f * (1 - (dx + dy) / (r * 2.6)) * p.jit(0.1);
            if (d > r - 0.9) g *= 0.82;
            p.px(x, y, L, g);
          }
        }
        if (f > 1) p.mul(cx - 1, cy - 1, 1.15);
      }
    }
  },
  sand: (p) => {
    const n = p.fbm(4, 8);
    const ph = p.r() * TAU;
    p.each((x, y) => {
      const s = Math.sin((TAU * 4 * y) / T + 1.6 * Math.sin((TAU * 2 * x) / T + ph));
      p.px(x, y, '#e6d7a3', (s > 0.55 ? 1.06 : s < -0.55 ? 0.94 : 1) * (0.95 + n(x, y) * 0.08) * p.jit(0.07));
    });
    p.dots(40, 0.84);
    p.dots(30, 1.1);
    for (let i = 0; i < 10; i++) p.px(p.ri(T), p.ri(T), '#c9b78a');
    for (let i = 0; i < 8; i++) p.px(p.ri(T), p.ri(T), '#f4ead0');
  },
  sandstone: (p) => {
    const st = p.field(2, 16);
    const n = p.fbm(8, 16);
    p.each((x, y) => {
      let f = y < 8 ? 1.07 : y > 23 ? 1.04 : 0.98 + st(x, y) * 0.06;
      if (y === 0 || y === 24) f *= 1.05;
      if (y === 7) f *= 0.94;
      if (y === 8 || y === 22) f = 0.82;
      else if (y === 9 || y === 23) f = 0.9;
      p.px(x, y, '#dcc88f', f * (0.96 + n(x, y) * 0.06) * p.jit(0.06));
    });
    p.dots(24, 0.88);
    p.dots(12, 1.08);
  },
  sandstone_top: (p) => {
    const n = p.fbm(4, 8, 16);
    p.each((x, y) => p.px(x, y, '#e2d09a', (0.96 + n(x, y) * 0.07) * p.jit(0.05)));
    p.bevel([1.05], [0.9]);
    p.dots(16, 0.9);
    p.dots(10, 1.06);
  },
  snow: (p) => {
    const n = p.fbm(2, 4, 8);
    p.each((x, y) => {
      p.px(x, y, '#f6f9ff', p.jit(0.03));
      p.mix(x, y, '#d6e3f3', (1 - n(x, y)) * 0.45);
    });
    for (let i = 0; i < 18; i++) p.mix(p.ri(T), p.ri(T), '#c9dbf0', 0.6);
    for (let i = 0; i < 9; i++) {
      const x = p.ri(T);
      const y = p.ri(T);
      p.px(x, y, '#ffffff');
      if (p.r() < 0.5) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.mix(x + a, y + b, '#ffffff', 0.7);
    }
  },
  ice: (p) => {
    const n = p.fbm(2, 4, 8);
    p.each((x, y) => {
      const t = n(x, y);
      p.px(x, y, '#9fd0ff', p.jit(0.04));
      if (t < 0.4) p.mix(x, y, '#78b4ee', (0.4 - t) * 1.2);
      else if (t > 0.65) p.mix(x, y, '#c6e6ff', (t - 0.65) * 1.4);
    });
    for (let i = 0; i < 3; i++) {
      p.walk(p.ri(T), p.ri(T), 7 + p.ri(8), (a, b) => {
        p.mix(a, b + 1, '#6fa6dc', 0.5);
        p.px(a, b, '#e9f6ff');
      });
    }
    streak(p, 10, 3, 8, '#ffffff', 0.55);
    streak(p, 11, 3, 9, '#ffffff', 0.45);
    streak(p, 14, 4, 11, '#ffffff', 0.3);
    streak(p, 50, 22, 28, '#ffffff', 0.3);
    p.dots(10, 1.12);
    p.bevel([1.08], [0.9]);
  },
  quartz: (p) => {
    const n = p.fbm(4, 8);
    p.each((x, y) => p.px(x, y, '#efe9e0', (0.97 + n(x, y) * 0.05) * p.jit(0.03)));
    const ph = p.r() * TAU;
    for (let x = 0; x < T; x++) {
      const y = 14 + Math.round(Math.sin((x / T) * TAU + ph) * 4);
      p.mix(x, y, '#d8d0c2', 0.5);
      p.mix(x, y + 1, '#e2dbcf', 0.3);
    }
    p.bevel([1.04, 1.02], [0.86, 0.94]);
  },
  wool_red: wool('#d64545'),
  wool_blue: wool('#3c5bd6'),
  wool_yellow: wool('#f2c230'),
  wool_white: wool('#f2f2f2'),
  wool_green: wool('#5cae3c'),
  wool_pink: wool('#f08fb8'),
  wool_purple: wool('#8a4fd1'),
  wool_orange: wool('#f0882a'),
  wool_cyan: wool('#2fa6b8'),
  lamp: (p) => {
    const bar = { 0: 1.16, 1: 0.9, 15: 1.16, 16: 0.8, 30: 1.1, 31: 0.72 };
    p.each((x, y) => {
      const bx = bar[x];
      const by = bar[y];
      if (bx || by) return p.px(x, y, '#5a4a3a', (bx || 1) * (by || 1) * p.jit(0.08));
      const lx = x < 16 ? x - 2 : x - 17;
      const ly = y < 16 ? y - 2 : y - 17;
      p.px(x, y, '#ffd36a', p.jit(0.06));
      p.mix(x, y, '#fff6d0', (1 - Math.hypot(lx - 6, ly - 6) / 8.5) * 0.8);
      if (lx === 0 || ly === 0) p.mix(x, y, '#e0a040', 0.5);
      else if (lx === 12 || ly === 12) p.mix(x, y, '#e0a040', 0.25);
    });
    for (const ox of [2, 17]) {
      for (const oy of [2, 17]) {
        for (const [a, b] of [[2, 4], [3, 3], [4, 2], [2, 5], [5, 2]]) p.mix(ox + a, oy + b, '#ffffff', 0.6);
      }
    }
    for (const [x, y] of [[15, 15], [0, 0], [30, 0], [0, 30], [15, 0], [0, 15], [30, 15], [15, 30]]) p.px(x, y, '#9a8670');
  },
  crate: (p) => {
    planks('#a0703f')(p);
    const dark = '#6b4524';
    p.each((x, y) => {
      const [m, s] = ring(x, y);
      if (m < 4) {
        const f = m === 0 ? (s < 0 ? 1.25 : s > 0 ? 0.7 : 1) : m === 3 ? (s < 0 ? 0.72 : s > 0 ? 1.15 : 1) : 1;
        return p.px(x, y, dark, f * p.jit(0.08));
      }
      if (m === 4 && s < 0) p.mul(x, y, 0.75);
      const k = x + y - 31;
      if (k >= -2 && k <= 2) p.px(x, y, dark, (k === -2 ? 1.12 : k === 2 ? 0.7 : 1) * p.jit(0.08));
      else if (k === 3) p.mul(x, y, 0.78);
    });
    for (const [x, y] of [[1, 1], [29, 1], [1, 29], [29, 29], [15, 1], [15, 29], [1, 15], [29, 15], [7, 23], [23, 7]]) {
      p.px(x, y, '#d0d0d0');
      p.px(x + 1, y, '#a8a8a8');
      p.px(x, y + 1, '#a0a0a0');
      p.px(x + 1, y + 1, '#6e6e6e');
    }
  },
  iron: metal('#d8dde3'),
  gold: (p) => {
    metal('#ffcc33', false)(p);
    streak(p, 14, 4, 10, '#fff3b0', 1);
    streak(p, 15, 4, 11, '#fff3b0', 0.7);
    streak(p, 18, 6, 12, '#fff3b0', 0.45);
    streak(p, 47, 21, 26, '#fff3b0', 0.5);
    p.px(6, 5, '#ffffff');
    p.dots(12, 0.92);
  },
  water: (p) => {
    const n = p.fbm(4, 8);
    const ph = p.r() * TAU;
    p.each((x, y) => {
      const s = Math.sin((TAU * (x + 2 * y)) / T + 1.3 * Math.sin((TAU * (2 * x - y)) / T + ph) + n(x, y) * 1.5);
      p.px(x, y, '#3d7be0', (s < -0.45 ? 0.88 : s < 0.35 ? 0.97 : 1.06) * (0.95 + n(x, y) * 0.08) * p.jit(0.04));
      if (s >= 0.78) p.mix(x, y, '#7fb0ff', 0.75);
    });
    for (let i = 0; i < 10; i++) {
      const x = p.ri(T);
      const y = p.ri(T);
      p.mix(x, y, '#cfe2ff', 0.7);
      p.mix(x + 1, y, '#a8c8ff', 0.4);
    }
  },
  lava: (p) => {
    const n = p.fbm(4, 8, 16);
    const wx = p.fbm(2, 4);
    const wy = p.fbm(2, 4);
    p.each((x, y) => {
      const v = n(x + (wx(x, y) - 0.5) * 10, y + (wy(x, y) - 0.5) * 10);
      const r = 1 - Math.abs(v - 0.5) * 2;
      if (r > 0.92) p.px(x, y, '#fff09a');
      else if (r > 0.8) p.px(x, y, '#ffd23f', p.jit(0.05));
      else if (r > 0.6) p.px(x, y, '#ffa424', p.jit(0.06));
      else if (r > 0.25) p.px(x, y, '#ff6a00', p.jit(0.1));
      else p.px(x, y, '#c22a00', (0.75 + r) * p.jit(0.14));
    });
  },
  basalt: (p) => {
    const n = p.field(32, 4);
    const widths = [8, 6, 7, 5, 6];
    let x0 = 0;
    for (const w of widths) {
      const tone = 0.84 + p.r() * 0.3;
      const cuts = [p.ri(T), p.r() < 0.5 ? p.ri(T) : -9];
      for (let x = x0; x < x0 + w; x++) {
        for (let y = 0; y < T; y++) {
          let f = tone * (0.9 + n(x, y) * 0.18) * p.jit(0.1);
          if (x === x0) f = 0.62 * p.jit(0.1);
          else if (x === x0 + 1) f *= 1.12;
          else if (x === x0 + w - 1) f *= 0.84;
          if (x > x0 && cuts.includes(y)) f *= 0.66;
          else if (x > x0 && cuts.includes(y - 1)) f *= 1.1;
          p.px(x, y, '#3b3842', f);
        }
      }
      x0 += w;
    }
    p.dots(20, 1.15);
  },
  crystal: (p) => {
    const pts = [1.28, 1.12, 0.96, 0.84, 1.04, 0.9, 1.18].map((f) => [p.r() * T, p.r() * T, f, p.r() - 0.5, p.r() - 0.5]);
    p.each((x, y) => {
      let d1 = 99;
      let d2 = 99;
      let q = pts[0];
      let qx = 0;
      let qy = 0;
      for (const c of pts) {
        const dx = sd(x + 0.5, c[0]);
        const dy = sd(y + 0.5, c[1]);
        const d = Math.hypot(dx, dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          q = c;
          qx = dx;
          qy = dy;
        } else if (d < d2) d2 = d;
      }
      p.px(x, y, '#9b6bff', q[2] * (1 + (qx * q[3] + qy * q[4]) * 0.03) * p.jit(0.05));
      if (d2 - d1 < 0.9) p.mix(x, y, '#e2d2ff', 0.65);
      else if (d2 - d1 < 1.8) p.mul(x, y, 0.92);
    });
    for (let i = 0; i < 6; i++) {
      const x = p.ri(T);
      const y = p.ri(T);
      p.px(x, y, '#ffffff');
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.mix(x + a, y + b, '#ffffff', 0.5);
    }
  },
  slot_main: slot('#4de0ff'),
  slot_func: slot('#ff6fa8'),
  button_top: (p) => {
    metal('#b9c0ca', false)(p);
    const R = 11;
    p.each((x, y) => {
      const dx = x + 0.5 - 16;
      const dy = y + 0.5 - 16;
      const d = Math.hypot(dx, dy);
      if (d >= R) {
        if (d < R + 1.6) p.mul(x, y, dx + dy > 0 ? 0.62 : 0.8);
        return;
      }
      p.px(x, y, '#ff4d4d', 1 - ((dx + dy) / (R * 1.41)) * 0.18 - (d / R) ** 4 * 0.25);
      if (d > R - 1.3) p.px(x, y, '#b82f2f', dx + dy > 0 ? 0.85 : 1.05);
      else if (dx + dy > 0 && d > R - 3.5) p.mix(x, y, '#b82f2f', 0.45);
      if (d > R - 3 && d < R - 2 && dx + dy > R) p.mix(x, y, '#ff7a7a', 0.4);
      const h = Math.hypot(dx + 4, dy + 4.5);
      if (h < 1.3) p.px(x, y, '#ffffff');
      else if (h < 2.6) p.mix(x, y, '#ffd0d0', 0.85);
      else if (h < 4) p.mix(x, y, '#ff9a9a', 0.6);
    });
  },
  tile: (p) => {
    p.each((x, y) => p.px(x, y, '#f0ece4', p.jit(0.03)));
    p.each((x, y) => {
      const [m, s] = ring(x, y);
      if (m < 2) p.px(x, y, '#c9c1b3', m === 0 ? 0.94 : 1);
      else if (m === 2) p.mul(x, y, s < 0 ? 1.03 : s > 0 ? 0.95 : 1);
    });
  },
  target: (p) => {
    p.each((x, y) => {
      const k = Math.floor(Math.max(Math.abs(x - 15.5), Math.abs(y - 15.5)));
      const r = k % 6;
      if (k === 15) p.px(x, y, '#ffc531', 0.84);
      else if (r < 2) p.px(x, y, '#fff3a0', p.jit(0.03));
      else p.px(x, y, '#ffc531', (r === 2 ? 1.06 : r === 5 ? 0.9 : 1) * p.jit(0.05));
      if (k === 0) p.mix(x, y, '#ffffff', 0.5);
    });
  },
};

export const BLOCKS = {
  grass: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' },
  dirt: { all: 'dirt' },
  stone: { all: 'stone' },
  cobble: { all: 'cobble' },
  planks_oak: { all: 'planks_oak' },
  planks_birch: { all: 'planks_birch' },
  planks_dark: { all: 'planks_dark' },
  log_oak: { top: 'log_oak_top', side: 'log_oak' },
  log_birch: { top: 'log_birch_top', side: 'log_birch' },
  bricks: { all: 'bricks' },
  dark_bricks: { all: 'dark_bricks' },
  stone_bricks: { all: 'stone_bricks' },
  bookshelf: { top: 'planks_oak', side: 'bookshelf' },
  glass: { all: 'glass', cutout: true },
  leaves: { all: 'leaves', cutout: true },
  sand: { all: 'sand' },
  sandstone: { top: 'sandstone_top', side: 'sandstone', bottom: 'sandstone_top' },
  snow: { all: 'snow' },
  ice: { all: 'ice' },
  quartz: { all: 'quartz' },
  wool_red: { all: 'wool_red' },
  wool_blue: { all: 'wool_blue' },
  wool_yellow: { all: 'wool_yellow' },
  wool_white: { all: 'wool_white' },
  wool_green: { all: 'wool_green' },
  wool_pink: { all: 'wool_pink' },
  wool_purple: { all: 'wool_purple' },
  wool_orange: { all: 'wool_orange' },
  wool_cyan: { all: 'wool_cyan' },
  lamp: { all: 'lamp', glow: true },
  crate: { all: 'crate' },
  iron: { all: 'iron' },
  gold: { all: 'gold' },
  water: { all: 'water', liquid: true },
  lava: { all: 'lava', liquid: true, glow: true },
  basalt: { all: 'basalt' },
  crystal: { all: 'crystal', glow: true },
  slot_main: { top: 'slot_main', side: 'iron' },
  slot_func: { top: 'slot_func', side: 'iron' },
  button: { top: 'button_top', side: 'iron' },
  tile: { top: 'tile', side: 'tile_side' },
  target: { top: 'target', side: 'tile_side', glow: true },
  barrier: { invisible: true },
};

const TONES = { grass_side: 9, cobble: 7, log_oak_top: 8, log_birch_top: 8, bricks: 7, dark_bricks: 7, bookshelf: 0, glass: 0, lamp: 8, crate: 9, slot_main: 9, slot_func: 9, button_top: 10, crystal: 7, tile: 4, target: 0 };

const quantize = (d, k) => {
  const px = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 0.5) px.push(i);
  if (px.length <= k) return;
  const dist = (i, c) => 2 * (d[i] - c[0]) ** 2 + 4 * (d[i + 1] - c[1]) ** 2 + 3 * (d[i + 2] - c[2]) ** 2;
  const lum = (i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  const sorted = [...px].sort((a, b) => lum(a) - lum(b));
  const q = Math.min(k, 4);
  const cs = [];
  for (let j = 0; j < q; j++) {
    const i = sorted[Math.floor(((j + 0.5) / q) * sorted.length)];
    cs.push([d[i], d[i + 1], d[i + 2]]);
  }
  while (cs.length < k) {
    let far = px[0];
    let best = -1;
    for (const i of px) {
      const m = Math.min(...cs.map((c) => dist(i, c)));
      if (m > best) {
        best = m;
        far = i;
      }
    }
    cs.push([d[far], d[far + 1], d[far + 2]]);
  }
  const own = new Int32Array(d.length >> 2);
  for (let it = 0; it < 10; it++) {
    const sum = cs.map(() => [0, 0, 0, 0]);
    for (const i of px) {
      let m = Infinity;
      cs.forEach((c, j) => {
        const v = dist(i, c);
        if (v < m) {
          m = v;
          own[i >> 2] = j;
        }
      });
      const s = sum[own[i >> 2]];
      s[0] += d[i];
      s[1] += d[i + 1];
      s[2] += d[i + 2];
      s[3]++;
    }
    sum.forEach((s, j) => {
      if (s[3]) cs[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
  }
  for (const i of px) {
    const c = cs[own[i >> 2]];
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
  }
};

const paint = (name, i) => {
  const p = new Painter(i * 7919 + 13);
  PAINTERS[name](p);
  const k = TONES[name] ?? 6;
  if (k) quantize(p.d, k);
  const out = new Uint8Array(T * T * 4);
  for (let k = 0; k < out.length; k++) out[k] = Math.max(0, Math.min(255, Math.round((k & 3) === 3 ? p.d[k] * 255 : p.d[k]))) || 0;
  return out;
};

const toTexture = (data, w, h) => {
  const t = new THREE.DataTexture(data, w, h);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

export function createAtlas() {
  const names = Object.keys(PAINTERS);
  const W = pow2(COLS * CELL);
  const H = pow2(Math.ceil(names.length / COLS) * CELL);
  const data = new Uint8Array(W * H * 4);
  const tiles = {};
  const index = {};
  names.forEach((name, i) => {
    const tile = paint(name, i);
    const cx = (i % COLS) * CELL;
    const cy = Math.floor(i / COLS) * CELL;
    tiles[name] = tile;
    index[name] = [cx + G, cy + G];
    for (let y = 0; y < CELL; y++) {
      const ty = Math.max(0, Math.min(T - 1, y - G));
      const row = (H - 1 - (cy + y)) * W;
      for (let x = 0; x < CELL; x++) {
        const tx = Math.max(0, Math.min(T - 1, x - G));
        data.set(tile.subarray((ty * T + tx) * 4, (ty * T + tx) * 4 + 4), (row + cx + x) * 4);
      }
    }
  });

  const texture = toTexture(data, W, H);
  texture.minFilter = THREE.NearestMipmapNearestFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;

  const iu = 0.02 / W;
  const iv = 0.02 / H;
  const uv = (name) => {
    const [ox, oy] = index[name];
    return [ox / W + iu, 1 - (oy + T) / H + iv, (ox + T) / W - iu, 1 - oy / H - iv];
  };

  const single = (name, repeat = 1) => {
    const src = tiles[name];
    const flipped = new Uint8Array(src.length);
    for (let y = 0; y < T; y++) flipped.set(src.subarray(y * T * 4, (y + 1) * T * 4), (T - 1 - y) * T * 4);
    const t = toTexture(flipped, T, T);
    t.minFilter = THREE.NearestFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    return t;
  };

  return { texture, uv, single };
}

export function faceTexture(block, face) {
  const b = BLOCKS[block];
  return b.all || (face === 'top' ? b.top : face === 'bottom' ? b.bottom || b.top : b.side);
}
