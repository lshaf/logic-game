import * as THREE from 'three';

export const LOOK_OPTIONS = {
  skin: ['#ffe2cc', '#f5c9a5', '#e2a97c', '#c68657', '#8d5a3b', '#5c3a24'],
  hairStyle: ['none', 'short', 'long', 'pigtails', 'bun'],
  hair: ['#2b1d14', '#5a3825', '#a0522d', '#e8b04a', '#f6e7bd', '#ff6fa8', '#8a6bff', '#3ec7ff'],
  shirt: ['#ff6b9a', '#ff9f43', '#ffd23f', '#3ccf6e', '#3ec7ff', '#8a6bff', '#ffffff', '#33394d'],
  pants: ['#3b5bdb', '#2d2f3e', '#8a6bff', '#ff6b9a', '#3ccf6e', '#c98b5b'],
  hat: ['none', 'cap', 'crown', 'bunny', 'cat', 'flower', 'party'],
};

export const DEFAULT_LOOK = { name: 'Player', skin: '#f5c9a5', hairStyle: 'pigtails', hair: '#5a3825', shirt: '#ff6b9a', pants: '#3b5bdb', hat: 'none' };

const P = 0.9 / 16;
const S = 64;
const R = 2;
const T = S * R;
const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];

const PARTS = {
  head: [8, 8, 8, 0, 0],
  body: [8, 12, 4, 16, 16],
  armR: [4, 12, 4, 40, 16],
  armL: [4, 12, 4, 32, 48],
  legR: [4, 12, 4, 0, 16],
  legL: [4, 12, 4, 16, 48],
};

const HAIR = {
  short: { front: [3, 2, 2, 1, 2, 2, 2, 3], side: [2, 2, 2, 3, 4, 5, 6, 6], back: 6 },
  long: { front: [7, 3, 2, 1, 1, 2, 3, 7], side: [7, 3, 3, 8, 8, 8, 8, 8], back: 8 },
  pigtails: { front: [3, 2, 2, 1, 2, 2, 2, 3], side: [3, 2, 2, 3, 4, 5, 6, 6], back: 6 },
  bun: { front: [2, 2, 1, 1, 1, 1, 2, 2], side: [2, 2, 2, 3, 4, 5, 5, 5], back: 5 },
};

const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hx = (a) => '#' + a.map((v) => v.toString(16).padStart(2, '0')).join('');
const shade = (c, f) => c.map((v) => Math.min(255, Math.round(v * f)));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const speck = (lo, mid, hi, x, y) => { const h = Math.imul(x * 73 + y * 151 + 17, 0x9e3779b1) >>> 28; return h === 0 ? lo : h === 15 ? hi : mid; };
const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

const WHITE = [255, 255, 255];
const IRIS = [42, 35, 66];
const IRIS_LOW = [70, 58, 110];
const LASH = [60, 40, 40];
const SHOE = [58, 46, 42];
const SOLE = [35, 27, 24];
const SOLE_RIM = mix(SOLE, WHITE, 0.4);
const SOLE_DARK = shade(SOLE, 0.75);
const LACE = [236, 232, 226];
const BLUSH = [255, 120, 150];
const HEART = ['XX..XX', 'XXXXXX', 'XXXXXX', '.XXXX.', '..XX..'];

function rects(ox, oy, w, h, d) {
  return {
    px: [ox + d + w, oy + d, d, h],
    nx: [ox, oy + d, d, h],
    py: [ox + d, oy, w, d],
    ny: [ox + d + w, oy, w, d],
    pz: [ox + d, oy + d, w, h],
    nz: [ox + 2 * d + w, oy + d, w, h],
  };
}

function uvBox(w, h, d, ox, oy) {
  const g = new THREE.BoxGeometry(w * P, h * P, d * P);
  const r = rects(ox, oy, w, h, d);
  const uv = g.attributes.uv;
  const e = 0.01;
  FACES.forEach((k, i) => {
    const [x, y, fw, fh] = r[k];
    const u0 = (x + e) / S, u1 = (x + fw - e) / S, v1 = 1 - (y + e) / S, v0 = 1 - (y + fh - e) / S;
    uv.setXY(i * 4, u0, v1);
    uv.setXY(i * 4 + 1, u1, v1);
    uv.setXY(i * 4 + 2, u0, v0);
    uv.setXY(i * 4 + 3, u1, v0);
  });
  return g;
}

function limbGeo(part, joint) {
  const [w, h, d, ox, oy] = PARTS[part];
  const g = new THREE.BoxGeometry(w * P, h * P, d * P, 1, h, 1);
  const r = rects(ox, oy, w, h, d);
  const uv = g.attributes.uv;
  const idx = g.index;
  const e = 0.01;
  g.groups.forEach((grp, gi) => {
    const [x, y, fw, fh] = r[FACES[gi]];
    const seen = new Set();
    for (let n = grp.start; n < grp.start + grp.count; n++) {
      const vi = idx.getX(n);
      if (seen.has(vi)) continue;
      seen.add(vi);
      const u = uv.getX(vi);
      const v = uv.getY(vi);
      uv.setXY(vi, (x + e + u * (fw - 2 * e)) / S, 1 - (y + e + (1 - v) * (fh - 2 * e)) / S);
    }
  });
  const top = part.startsWith('arm') ? 2 : 0;
  g.translate(0, (top - h / 2) * P, 0);
  const pos = g.attributes.position;
  const count = pos.count;
  const si = new Uint16Array(count * 4);
  const sw = new Float32Array(count * 4);
  const jy = joint * P;
  const blend = 1.5 * P;
  for (let n = 0; n < count; n++) {
    const t = THREE.MathUtils.clamp((jy + blend - pos.getY(n)) / (2 * blend), 0, 1);
    si[n * 4 + 1] = 1;
    sw[n * 4] = 1 - t;
    sw[n * 4 + 1] = t;
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return g;
}

let GEO = null;
const geos = () => GEO ??= {
  head: uvBox(...PARTS.head),
  body: uvBox(...PARTS.body),
  armR: limbGeo('armR', -4),
  armL: limbGeo('armL', -4),
  legR: limbGeo('legR', -6),
  legL: limbGeo('legL', -6),
};

const BOXES = new Map();
function box(w, h, d) {
  const k = `${w}|${h}|${d}`;
  if (!BOXES.has(k)) BOXES.set(k, new THREE.BoxGeometry(w, h, d));
  return BOXES.get(k);
}

const MATS = new Map();
function flat(c) {
  if (!MATS.has(c)) MATS.set(c, new THREE.MeshLambertMaterial({ color: c }));
  return MATS.get(c);
}

function paintSkin(look, closed) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = T;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(T, T);
  const skin = rgb(look.skin), hair = rgb(look.hair), shirt = rgb(look.shirt), pants = rgb(look.pants);
  const hs = HAIR[look.hairStyle] || null;
  const long = hs === HAIR.long;
  const K = [skin, shade(skin, 0.9), shade(skin, 0.8)];
  const H = [shade(hair, 0.66), shade(hair, 0.82), hair, mix(hair, WHITE, 0.18)];
  const C = [shade(shirt, 0.66), shade(shirt, 0.78), shade(shirt, 0.9), shirt, mix(shirt, WHITE, 0.14)];
  const N = [shade(pants, 0.7), shade(pants, 0.84), pants, mix(pants, WHITE, 0.15)];
  const SH = [SHOE, shade(SHOE, 1.35), shade(SHOE, 1.7)];
  const accent = lum(shirt) > 190 ? (lum(shirt) > 245 ? rgb('#ff6b9a') : shade(shirt, 0.72)) : mix(shirt, WHITE, 0.55);
  const accentHi = mix(accent, WHITE, 0.5);
  const blush = [mix(skin, BLUSH, 0.25), mix(skin, BLUSH, 0.48)];
  const mouth = mix(skin, [150, 50, 60], 0.55), tongue = mix(mouth, [255, 130, 140], 0.4), lip = mix(skin, mouth, 0.4);
  const lashSoft = mix(skin, LASH, 0.6), lashFaint = mix(skin, LASH, 0.3);
  const whiteLow = mix(WHITE, skin, 0.3), irisDeep = mix(IRIS_LOW, WHITE, 0.18);
  const cloth = (gx, gy) => speck(C[2], C[3], C[4], gx, gy);

  const paint = (part, fn) => {
    const [w, h, d, ox, oy] = PARTS[part];
    const r = rects(ox, oy, w, h, d);
    for (const k of FACES) {
      const [x0, y0, fw, fh] = r[k].map((v) => v * R);
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        const c = fn(k, x, y, x0 + x, y0 + y, fw, fh);
        const i = ((y0 + y) * T + x0 + x) * 4;
        img.data[i] = c[0];
        img.data[i + 1] = c[1];
        img.data[i + 2] = c[2];
        img.data[i + 3] = 255;
      }
    }
  };

  const hairAt = (gx, gy) => {
    const s = Math.imul(gx * 7 + (gy >> 3) * 3 + 11, 0x9e3779b1) >>> 29;
    return s < 2 ? H[1] : s === 7 ? H[3] : H[2];
  };
  const edge = (base, x, fh) => { const L = base * R; return L > 0 && L < fh && (x * 5 + base) % 3 === 0 ? L + 1 : L; };
  const strands = (base, x, y, gx, gy, fh, below) => {
    const L = edge(base, x, fh);
    if (y < L) return y === L - 1 ? H[0] : hairAt(gx, gy);
    return L > 0 && y === L ? below : null;
  };

  const face = (x, y) => {
    const ex = x < 8 ? x - 2 : 13 - x;
    if (closed) {
      if (y === 10 && ex >= 0 && ex <= 3) return LASH;
      if (y === 11 && ex >= 1 && ex <= 2) return lashSoft;
    } else {
      if (y === 7 && ex >= -1 && ex <= 3) return ex < 0 ? lashFaint : lashSoft;
      if (y >= 8 && y <= 11 && ex >= 0 && ex <= 3) {
        if (ex <= 1) return y === 11 ? whiteLow : WHITE;
        if (y === 8 && (x === 5 || x === 10)) return WHITE;
        return y <= 9 ? IRIS : y === 10 ? IRIS_LOW : irisDeep;
      }
    }
    const bx = Math.min(Math.abs(x - 2.5), Math.abs(x - 12.5)), by = Math.abs(y - 12.5);
    const bd = (bx / 2) ** 2 + (by / 2) ** 2;
    if (bd < 1) return blush[bd < 0.3 ? 1 : 0];
    if (y === 12 && x >= 6 && x <= 9) return mouth;
    if (y === 13 && (x === 7 || x === 8)) return tongue;
    if (y === 13 && (x === 6 || x === 9)) return lip;
    if ((y === 10 && x === 8) || (y === 14 && (x === 7 || x === 8))) return K[1];
    return null;
  };

  paint('head', (k, x, y, gx, gy, fw, fh) => {
    if (k === 'py') return hs ? hairAt(gx, gy) : K[0];
    if (k === 'ny') return long && y >= 10 ? hairAt(gx, gy) : K[1];
    if (k === 'nz') return (hs && strands(hs.back, x, y, gx, gy, fh, K[2])) || K[1];
    if (k === 'px' || k === 'nx') {
      const c = k === 'px' ? x : fw - 1 - x;
      const hc = hs && strands(hs.side[c >> 1], c, y, gx, gy, fh, K[1]);
      if (hc) return hc;
      if (c >= 6 && c <= 9 && y >= 8 && y <= 11) return c >= 7 && c <= 8 && y >= 9 && y <= 10 ? K[2] : K[1];
      return K[0];
    }
    const hc = hs && strands(hs.front[x >> 1], x, y, gx, gy, fh, null);
    if (hc) return hc;
    return face(x, y) || (hs && y === edge(hs.front[x >> 1], x, fh) ? K[1] : K[0]);
  });

  paint('body', (k, x, y, gx, gy, fw, fh) => {
    if (k === 'ny') return N[2];
    if (k === 'py') return cloth(gx, gy);
    if (k === 'nz' && long) {
      const hc = strands(x < 2 || x > 13 ? 3 : 4, x, y, gx, gy, fh, C[2]);
      if (hc) return hc;
    }
    if (y === fh - 2) return x % 3 === 1 ? C[4] : C[1];
    if (y === fh - 1) return C[0];
    if (k === 'pz') {
      const cx = x < 8 ? x : 15 - x;
      if ((y === 0 && cx >= 6) || (y === 1 && cx === 7)) return K[2];
      if ((y === 1 && cx === 4) || (y === 2 && cx === 6)) return C[4];
      if ((y <= 1 && cx >= 4) || (y === 2 && cx >= 6)) return C[1];
      if (y === 3 && cx >= 6) return C[2];
      const hy = y - 6, hx = x - 8;
      if (hy >= 0 && hy < HEART.length && hx >= 0 && hx < 6 && HEART[hy][hx] === 'X') return hx === 1 && hy === 1 ? accentHi : accent;
    }
    if (x === 0 || x === fw - 1) return C[2];
    if ((k === 'pz' || k === 'nz') && y >= 15 && y <= 20) {
      const fx = x < 8 ? x : 15 - x, f = 2 + ((y - 15) >> 1);
      if (fx === f) return C[2];
      if (fx === f + 1) return C[4];
    }
    return cloth(gx, gy);
  });

  const arm = (k, x, y, gx, gy, fw, fh) => {
    if (k === 'py') return cloth(gx, gy);
    if (k === 'ny') return K[1];
    if (y < 6) return y === 5 ? C[2] : cloth(gx, gy);
    if (y === 6) return x % 3 === 1 ? C[4] : C[1];
    if (y === 7) return C[0];
    if (y === 8) return K[1];
    if (y === 19) return x % 2 ? K[2] : K[1];
    if (y === fh - 1) return K[1];
    return K[0];
  };
  paint('armR', arm);
  paint('armL', arm);

  const leg = (m) => (k, x, y, gx, gy, fw, fh) => {
    if (k === 'py') return N[2];
    if (k === 'ny') return ((x >> 1) + (y >> 1)) % 2 ? SOLE_DARK : SOLE;
    if (y === fh - 1) return SOLE;
    if (y === fh - 2) return SOLE_RIM;
    if (y >= 20) {
      if (k !== 'pz') return y === 20 ? SH[1] : SH[0];
      if (y === 20) return x === 2 || x === 5 ? LACE : x === 3 || x === 4 ? SH[1] : SH[0];
      return x === 3 || x === 4 ? LACE : (m ? fw - 1 - x : x) === 1 ? SH[2] : SH[0];
    }
    if (y === 18) return x % 3 === 1 ? N[3] : N[1];
    if (y === 19) return N[0];
    if (y === 0) return N[1];
    if (k === 'px' || k === 'nx') {
      if (x === 3) return N[0];
      if (x === 4 && y % 3 === 1) return N[3];
    }
    if (k === 'pz') {
      const px = m ? fw - 1 - x : x;
      if ((px === 4 && y <= 2) || (px === 3 && y === 3) || (px <= 2 && y === 4)) return N[0];
    }
    return speck(N[1], N[2], N[3], gx, gy);
  };
  paint('legR', leg(false));
  paint('legL', leg(true));

  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}


export class Character {
  constructor(look = DEFAULT_LOOK) {
    const G = geos();
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.root.add(this.rig);
    this.mat = new THREE.MeshLambertMaterial();
    const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const mk = (geo, parent, y) => { const m = new THREE.Mesh(geo, this.mat); m.position.y = y; m.castShadow = true; parent.add(m); return m; };
    this.upper = pivot(this.rig, 0, 12 * P, 0);
    this.head = pivot(this.upper, 0, 12 * P, 0);
    this.limbs = [];
    const limb = (parent, x, y, geo, joint) => {
      const mesh = new THREE.SkinnedMesh(geo, this.mat);
      mesh.position.set(x, y, 0);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      const a = new THREE.Bone();
      const b = new THREE.Bone();
      b.position.y = joint * P;
      a.add(b);
      mesh.add(a);
      parent.add(mesh);
      this.limbs.push([mesh, new THREE.Skeleton([a, b])]);
      return [a, b];
    };
    [this.legR, this.kneeR] = limb(this.rig, -2 * P, 12 * P, G.legR, -6);
    [this.legL, this.kneeL] = limb(this.rig, 2 * P, 12 * P, G.legL, -6);
    [this.armR, this.elbowR] = limb(this.upper, -6 * P, 10 * P, G.armR, -4);
    [this.armL, this.elbowL] = limb(this.upper, 6 * P, 10 * P, G.armL, -4);
    mk(G.body, this.upper, 6 * P);
    mk(G.head, this.head, 4 * P);
    this.root.updateMatrixWorld(true);
    for (const [mesh, sk] of this.limbs) mesh.bind(sk);
    this.acc = pivot(this.head, 0, 4 * P, 0);
    this.acc.scale.setScalar(P);
    this.handAnchor = pivot(this.root, 0, 1.0, 0.4);
    this.sp = this.air = this.carry = this.wv = this.phase = 0;
    this.blinking = false;
    this.blinkT = 2 + Math.random() * 3;
    this.tex = null;
    this.nameHeight = 2.05;
    this.applyLook(look);
  }

  _part(parent, w, h, d, x, y, z, color) {
    const m = new THREE.Mesh(box(w, h, d), flat(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    this._top = Math.max(this._top, (parent === this.acc ? 0 : parent.position.y) + y + h / 2);
    return m;
  }

  _group(x, y, z, rz = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.z = rz;
    this.acc.add(g);
    return g;
  }

  applyLook(look = DEFAULT_LOOK) {
    const L = this.look = { ...DEFAULT_LOOK, ...look };
    if (this.tex) { this.tex.open.dispose(); this.tex.closed.dispose(); }
    this.tex = { open: paintSkin(L, false), closed: paintSkin(L, true) };
    this.mat.map = this.blinking ? this.tex.closed : this.tex.open;
    this.acc.clear();
    this._top = 4;

    const A = this.acc;
    const p = (...a) => this._part(A, ...a);
    const sc = rgb(L.shirt);

    if (L.hairStyle === 'long') p(8.6, 8.9, 1.2, 0, -0.15, -4.5, hx(shade(rgb(L.hair), 0.92)));
    if (L.hairStyle === 'pigtails') {
      for (const s of [-1, 1]) {
        p(2.6, 4, 2.6, s * 5.2, 0.6, -1.5, L.hair);
        p(3, 3.4, 3, s * 5.6, -2.6, -1.5, L.hair);
        p(3.1, 1, 3.1, s * 5.2, 1.6, -1.5, L.shirt);
      }
    }
    if (L.hairStyle === 'bun') {
      p(4, 3, 4, 0, 5.2, -2.2, L.hair);
      p(4.4, 0.8, 4.4, 0, 4.2, -2.2, L.shirt);
    }

    switch (L.hat) {
      case 'cap':
        p(8.6, 2.4, 8.6, 0, 4.9, 0, L.shirt);
        p(7.4, 0.6, 4, 0, 3.95, 5.6, hx(shade(sc, 0.8)));
        p(1.4, 0.6, 1.4, 0, 6.3, 0, hx(mix(sc, WHITE, 0.5)));
        break;
      case 'crown': {
        const gold = '#ffcc33', dark = '#eaa81f';
        p(8.8, 1.6, 0.8, 0, 4.6, 4, gold);
        p(8.8, 1.6, 0.8, 0, 4.6, -4, gold);
        p(0.8, 1.6, 7.2, 4, 4.6, 0, gold);
        p(0.8, 1.6, 7.2, -4, 4.6, 0, gold);
        for (const z of [-4, 4]) for (const x of [-3.6, 0, 3.6]) {
          const tall = z > 0 && x === 0;
          p(0.8, tall ? 1.8 : 1.2, 0.8, x, tall ? 6.3 : 6, z, dark);
        }
        for (const x of [-4, 4]) p(0.8, 1.2, 0.8, x, 6, 0, dark);
        p(1.4, 1.2, 0.4, 0, 4.6, 4.5, '#ff3b6b');
        break;
      }
      case 'bunny':
        for (const s of [-1, 1]) {
          const g = this._group(s * 2, 3.7, -1, -s * 0.18);
          this._part(g, 1.8, 6, 1, 0, 3, 0, '#ffffff');
          this._part(g, 1, 4.4, 0.2, 0, 3.2, 0.55, '#ffb3c7');
        }
        break;
      case 'cat':
        for (const s of [-1, 1]) {
          p(3, 1, 1.4, s * 2.5, 4.4, -0.6, L.hair);
          p(2, 1, 1.4, s * 3, 5.4, -0.6, L.hair);
          p(1, 1, 1.4, s * 3.5, 6.4, -0.6, L.hair);
          p(1, 0.8, 0.2, s * 2.6, 4.45, 0.15, '#ffb3c7');
        }
        break;
      case 'flower': {
        const g = this._group(4.5, 2.2, 0.8);
        this._part(g, 1, 1.4, 1.4, 0, 0, 0, '#ffd23f');
        for (const [dy, dz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) this._part(g, 0.8, 1.6, 1.6, -0.15, dy, dz, '#ff8fc8');
        this._part(g, 0.6, 1, 0.8, -0.25, -2.4, -1.2, '#3ccf6e');
        break;
      }
      case 'party': {
        const g = this._group(0.8, 3.8, -0.4, -0.12);
        const cols = ['#8a6bff', '#ffd23f', '#3ec7ff', '#ff6b9a'];
        let y = 0;
        [[5, 1.4], [3.8, 1.4], [2.6, 1.4], [1.4, 1.2]].forEach(([s, h], i) => {
          this._part(g, s, h, s, 0, y + h / 2, 0, cols[i]);
          y += h;
        });
        this._part(g, 1.6, 1.6, 1.6, 0, y + 0.8, 0, '#ffffff');
        break;
      }
    }
    this.nameHeight = Math.max(2.05, (28 + this._top) * P + 0.17);
  }

  play(name) {
    if (name === 'Interact') this.reach = 1;
    if (name === 'Cheer') this.cheer = 1.6;
  }

  update(dt, time, state = {}) {
    this.animate(dt, time, state);
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      this.blinking = !this.blinking;
      this.blinkT = this.blinking ? 0.13 : 2 + Math.random() * 3;
      this.mat.map = this.blinking ? this.tex.closed : this.tex.open;
    }
  }

  animate(dt, time, state) {
    const { speed = 0, onGround = true, carrying = false, wave = 0, vy = 0, turn = 0, dist = 0 } = state;
    const clamp = THREE.MathUtils.clamp;
    const lerp = THREE.MathUtils.lerp;
    const k = 1 - Math.exp(-dt * 10);
    this.sp += (clamp(speed, 0, 1) - this.sp) * k;
    this.air += ((onGround ? 0 : 1) - this.air) * (1 - Math.exp(-dt * 18));
    this.carry += ((carrying ? 1 : 0) - this.carry) * k;
    this.wv += (clamp(wave, 0, 1) - this.wv) * k;
    this.bank = (this.bank || 0) + (clamp(turn, -6, 6) - (this.bank || 0)) * (1 - Math.exp(-dt * 6));
    this.vys = (this.vys || 0) + (clamp(vy / 9, -1, 1) - (this.vys || 0)) * (1 - Math.exp(-dt * 12));
    this.reach = Math.max(0, (this.reach || 0) - dt * 3.2);
    this.cheer = Math.max(0, (this.cheer || 0) - dt);
    this.airT = onGround ? 0 : (this.airT || 0) + dt;
    if (onGround && this.wasAir > 0.15) this.land = 1;
    this.wasAir = onGround ? 0 : this.airT;
    this.land = Math.max(0, (this.land || 0) - dt * 4.5);

    const { sp, air, carry, wv, bank, vys } = this;
    const ground = 1 - air;
    const run = clamp((sp - 0.45) / 0.45, 0, 1);

    const prev = this.phase;
    if (onGround) this.phase += dist * 2.9;
    this.footstep = onGround && sp > 0.12 && Math.floor(this.phase / Math.PI) !== Math.floor(prev / Math.PI);
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const g = sp * ground;
    const legAmp = lerp(0.55, 1.05, run) * g;
    const armAmp = lerp(0.45, 0.95, run) * g;
    const lift = 0.22 * run * g;

    const breath = Math.sin(time * 2.3);
    const idle = (1 - Math.min(1, sp * 3)) * ground;
    const rise = Math.max(0, vys);
    const fall = Math.max(0, -vys);
    const landDip = Math.sin(this.land * Math.PI) * this.land;

    const legR = -s * legAmp - Math.max(0, s) * lift;
    const legL = s * legAmp - Math.max(0, -s) * lift;
    this.legR.rotation.set(legR + air * (-0.75 * rise - 0.2 * fall) + landDip * -0.35, 0, -0.04 * g - air * 0.12 * fall);
    this.legL.rotation.set(legL + air * (0.45 * rise + 0.15 * fall) + landDip * 0.25, 0, 0.04 * g + air * 0.12 * fall);

    const bounce = (Math.abs(c) - 0.6) * lerp(0.03, 0.085, run) * g;
    this.rig.position.set(0, bounce - landDip * 0.1 - air * 0.02 * rise, 0);
    this.rig.rotation.set(0, s * 0.09 * g, -bank * 0.04 * sp + s * 0.025 * g);

    const lean = lerp(0.06, 0.3, run) * g + 0.08 * air * fall - 0.1 * air * rise + landDip * 0.3;
    this.upper.position.y = 12 * P + breath * 0.008 * idle;
    this.upper.rotation.set(lean, -s * lerp(0.1, 0.2, run) * g - this.rig.rotation.y * 0.5, s * 0.03 * g);

    const sway = Math.sin(time * 1.1) * idle;
    let rx = s * armAmp + air * (-2.1 * rise - 0.5 * fall) + landDip * 0.4 + 0.04 * breath * idle;
    let lx = -s * armAmp + air * (-2.1 * rise - 0.5 * fall) + landDip * 0.4 + 0.04 * breath * idle;
    let rz = -(0.07 + 0.1 * run * g + air * (0.25 + 0.9 * fall) + 0.02 * sway);
    let lz = 0.07 + 0.1 * run * g + air * (0.25 + 0.9 * fall) + 0.02 * sway;

    const hold = -1.15 + c * 0.06 * g - 0.2 * air;
    rx = lerp(rx, hold, carry);
    lx = lerp(lx, hold, carry);
    rz = lerp(rz, -0.08, carry);
    lz = lerp(lz, 0.08, carry);

    const reach = Math.sin(Math.min(1, this.reach) * Math.PI);
    rx -= reach * 0.9;
    const ch = Math.min(1, this.cheer * 3) * (this.cheer > 0 ? 1 : 0);
    const cw = Math.sin(time * 14) * 0.25;
    rx = lerp(rx, -2.9 + cw, ch);
    lx = lerp(lx, -2.9 - cw, ch);
    rx = lerp(rx, 0, wv);
    rz = lerp(rz, -2.5 + Math.sin(time * 12) * 0.35, wv);

    this.armR.rotation.set(rx, 0, rz);
    this.armL.rotation.set(lx, 0, lz);
    for (const j of [this.elbowR, this.elbowL, this.kneeR, this.kneeL]) j.rotation.set(0, 0, 0);

    this.head.rotation.set(
      -this.upper.rotation.x * 0.85 - 0.15 * air * rise + Math.sin(time * 0.6) * 0.03 * idle,
      -this.upper.rotation.y * 0.9 - this.rig.rotation.y + bank * 0.06 + Math.sin(time * 0.45) * 0.2 * idle * idle,
      -this.upper.rotation.z * 0.8 + Math.sin(time * 1.3) * 0.025 * idle + 0.12 * wv,
    );
  }
}
