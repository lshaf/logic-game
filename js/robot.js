import * as THREE from 'three';

const Q = 1 / 16;
const S = 64;
const R = 2;
const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];

const PARTS = {
  headB: [10, 8, 8, 0, 0],
  headA: [11, 6, 9, 0, 16],
  bodyB: [7, 5, 5, 0, 32],
  bodyA: [8, 4, 6, 24, 32],
  arm: [2, 3, 2, 40, 0],
  hand: [3, 2, 3, 40, 6],
  foot: [3, 2, 5, 0, 44],
};

const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const W = rgb('#f4f8ff'), WL = rgb('#ffffff'), WS = rgb('#e3ecf8'), WD = rgb('#cbd9ec'), LINE = rgb('#a9bcd8');
const BLUE = rgb('#6cc4ff'), BLUEL = rgb('#9ad8ff'), BLUED = rgb('#3f93d6');
const FOOT = rgb('#5b6d8f'), FOOTL = rgb('#7d90b3'), FOOTD = rgb('#3c4a66'), FOOTX = rgb('#2e3950');
const GRAD = [W, W, WS];
const RIVET = [WL, WS, WS, LINE];
const BLUEB = mix(BLUE, BLUED, 0.5);

const EYE = '#59f3ff', EYE_D = '#3fd2ea', SHINE = '#e9feff', SPARK = '#ffffff', PINK = '#ff7fb6', TEAR = '#7fb8ff', TEAR_L = '#dff0ff';
const SCREEN_BG = '#121a2c', SCREEN_SCAN = '#151f35', SCREEN_RIM = '#25324e', RIM_HI = '#34446a', RIM_LO = '#1a2338', SCREEN_SHADE = '#0d1322', GLARE = '#24314f';
const HEART_C = '#ff5c8a', HEART_HL = '#ffc2d4', HEART_SPARK = '#fff0f5';
const HALO = { [EYE]: ['#1d3a4c', '#2b6676'], [PINK]: ['#362941', '#653d5c'], [TEAR]: ['#22324c', '#385176'], [HEART_C]: ['#37263c', '#66324e'] };
const BULB_A = new THREE.Color('#ffcf3f'), BULB_B = new THREE.Color('#fff4b8'), ALARM = new THREE.Color('#ff3b3b');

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
  const g = new THREE.BoxGeometry(w, h, d);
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

function pixelTex(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function canvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')];
}

const rect = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

function glow(g, list) {
  for (const p of [2, 1]) for (const [c, x, y, w, h] of list) if (HALO[c]) rect(g, HALO[c][2 - p], x * 2 - p, y * 2 - p, w * 2 + 2 * p, h * 2 + 2 * p);
  for (const [c, x, y, w, h] of list) rect(g, c, x * 2, y * 2, w * 2, h * 2);
}

function paintAtlas() {
  const T = S * R;
  const [cv, ctx] = canvas(T, T);
  const img = ctx.createImageData(T, T);
  const paint = (part, fn) => {
    const [w, h, d, ox, oy] = PARTS[part];
    const r = rects(ox, oy, w, h, d);
    for (const k of FACES) {
      const [x0, y0, fw, fh] = r[k].map((v) => v * R);
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        const c = fn(k, x, y, fw, fh);
        const i = ((y0 + y) * T + x0 + x) * 4;
        img.data[i] = c[0];
        img.data[i + 1] = c[1];
        img.data[i + 2] = c[2];
        img.data[i + 3] = 255;
      }
    }
  };
  const bevel = (k, x, y, fw, fh) => {
    if (k === 'py') return x === 0 || y === 0 || x === fw - 1 || y === fh - 1 ? W : WL;
    if (k === 'ny') return WD;
    if (y === 0) return WL;
    if (y === fh - 1) return WD;
    if (y === fh - 2) return WS;
    if (x === 0 || x === fw - 1) return WS;
    if (y === 1) return W;
    return GRAD[Math.floor((y * 3) / fh)];
  };
  const rivet = (x, y, pts) => {
    for (const [px, py] of pts) {
      const dx = x - px, dy = y - py;
      if (dx >= 0 && dx < 2 && dy >= 0 && dy < 2) return RIVET[dy * 2 + dx];
    }
    return null;
  };
  const corners = (fw, fh, m) => [[m, m], [fw - m - 2, m], [m, fh - m - 2], [fw - m - 2, fh - m - 2]];
  const slots = (x, y, x0, x1, y0, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1 ? ((y - y0) % 2 ? WS : LINE) : null;
  const side = (k) => k !== 'py' && k !== 'ny';

  paint('headB', (k, x, y, fw, fh) => (k === 'py' || k === 'nz' || k === 'pz') && x >= 8 && x <= 11 ? (x === 8 ? BLUEL : x === 11 ? BLUED : BLUE) : bevel(k, x, y, fw, fh));
  paint('headA', (k, x, y, fw, fh) => {
    if (k === 'nz') { const v = slots(x, y, 6, 15, 4, 7); if (v) return v; }
    if (k === 'pz' && (x === 2 || x === fw - 3) && y >= 1 && y <= fh - 2) return WD;
    if (k === 'nz' || k === 'px' || k === 'nx') { const v = rivet(x, y, corners(fw, fh, 2)); if (v) return v; }
    return bevel(k, x, y, fw, fh);
  });
  paint('bodyB', (k, x, y, fw, fh) => k === 'ny' ? FOOTD : bevel(k, x, y, fw, fh));
  paint('bodyA', (k, x, y, fw, fh) => {
    if (side(k) && y >= fh - 2) return y === fh - 2 ? BLUE : BLUEB;
    if (k === 'nz') { const v = slots(x, y, 4, 11, 2, 5); if (v) return v; }
    if (k === 'pz' || k === 'nz') { const v = rivet(x, y, [[1, 2], [fw - 3, 2]]); if (v) return v; }
    if ((k === 'px' || k === 'nx') && x === 6 && y >= 1 && y <= fh - 3) return LINE;
    return bevel(k, x, y, fw, fh);
  });
  paint('arm', (k, x, y, fw, fh) => side(k) && y === 2 ? LINE : bevel(k, x, y, fw, fh));
  paint('hand', (k, x, y, fw, fh) => {
    if (k === 'ny') return BLUED;
    if (k === 'py') return BLUE;
    if (y === 0) return BLUEL;
    if (y === fh - 1) return BLUED;
    if (y === 1) return BLUE;
    return x === 0 || x === fw - 1 ? BLUEB : BLUE;
  });
  paint('foot', (k, x, y, fw, fh) => {
    if (k === 'ny') return (x >> 1) % 2 === 0 && (y >> 1) % 2 === 0 ? FOOTX : FOOTD;
    if (k === 'py') return y === fh - 1 ? BLUEL : y === fh - 2 ? BLUE : FOOT;
    if (k === 'pz') return y === 0 ? BLUEL : y === 1 ? BLUE : BLUED;
    if (k !== 'nz' && (k === 'px' ? x : fw - 1 - x) < 2) return y === 0 ? BLUEL : y === 1 ? BLUE : BLUED;
    return y === 0 ? FOOTL : y === 1 ? FOOT : y === fh - 1 ? FOOTX : FOOTD;
  });
  ctx.putImageData(img, 0, 0);
  return pixelTex(cv);
}

const FACE_CACHE = new Map();
function faceTex(mood, closed) {
  const key = mood + (closed && mood !== 'happy' ? '_c' : '');
  if (FACE_CACHE.has(key)) return FACE_CACHE.get(key);
  const [cv, g] = canvas(32, 20);
  const L = [];
  const cuts = [];
  const s = (c, x, y, w = 1, h = 1) => L.push([c, x, y, w, h]);
  const pts = (c, list) => list.forEach(([x, y]) => s(c, x, y));
  rect(g, SCREEN_RIM, 0, 0, 32, 20);
  rect(g, RIM_HI, 1, 0, 30, 1);
  rect(g, RIM_LO, 1, 19, 30, 1);
  rect(g, SCREEN_BG, 2, 2, 28, 16);
  for (let y = 3; y < 18; y += 2) rect(g, SCREEN_SCAN, 2, y, 28, 1);
  rect(g, SCREEN_SHADE, 2, 2, 28, 1);
  rect(g, GLARE, 25, 3, 3, 1);
  rect(g, GLARE, 27, 4, 1, 2);
  const shut = closed && mood !== 'happy';
  if (mood === 'happy') {
    for (const c of [4, 11]) {
      s(EYE, c - 1, 2, 3, 1);
      pts(EYE, [[c - 2, 3], [c + 2, 3], [c - 2, 4], [c + 2, 4]]);
      s(EYE, c - 1.5, 2.5, 0.5, 0.5);
      s(EYE, c + 2, 2.5, 0.5, 0.5);
    }
    s(EYE, 6, 6, 4, 1);
    s(EYE, 7, 7, 2, 1);
    s(EYE, 6.5, 7, 0.5, 0.5);
    s(EYE, 9, 7, 0.5, 0.5);
    pts(PINK, [[2, 6], [13, 6]]);
  } else if (mood === 'sad') {
    if (shut) {
      s(EYE, 3, 4, 3, 1);
      s(EYE, 10, 4, 3, 1);
    } else {
      s(EYE, 3, 3, 3, 3);
      s(EYE, 10, 3, 3, 3);
      s(EYE_D, 3, 5.5, 3, 0.5);
      s(EYE_D, 10, 5.5, 3, 0.5);
      s(SHINE, 5, 3.5, 0.5, 0.5);
      s(SHINE, 10.5, 3.5, 0.5, 0.5);
      cuts.push([3, 3, -1], [12, 3, 1]);
    }
    s(TEAR, 3.5, 6, 0.5, 0.5);
    s(TEAR, 3, 6.5, 1, 1.5);
    s(TEAR_L, 3, 7, 0.5, 0.5);
    s(EYE, 7, 7, 2, 1);
    pts(EYE, [[6, 8], [9, 8]]);
    s(EYE, 6.5, 7.5, 0.5, 0.5);
    s(EYE, 9, 7.5, 0.5, 0.5);
  } else if (mood === 'think') {
    if (shut) {
      s(EYE, 4, 2, 3, 1);
      s(EYE, 11, 2, 3, 1);
    } else {
      s(EYE, 4, 1, 3, 3);
      s(EYE, 11, 1, 3, 3);
      s(EYE_D, 4, 3.5, 3, 0.5);
      s(EYE_D, 11, 3.5, 3, 0.5);
      pts(SHINE, [[6, 1], [13, 1]]);
      s(SPARK, 6.5, 1, 0.5, 0.5);
      s(SPARK, 13.5, 1, 0.5, 0.5);
    }
    s(EYE, 8, 7, 3, 1);
    s(EYE, 11, 6.5, 0.5, 0.5);
  } else {
    if (shut) {
      s(EYE, 3, 4, 3, 1);
      s(EYE, 10, 4, 3, 1);
    } else {
      s(EYE, 3, 2, 3, 4);
      s(EYE, 10, 2, 3, 4);
      s(EYE_D, 3, 5.5, 3, 0.5);
      s(EYE_D, 10, 5.5, 3, 0.5);
      pts(SHINE, [[3, 2], [10, 2]]);
      s(SPARK, 3, 2, 0.5, 0.5);
      s(SPARK, 10, 2, 0.5, 0.5);
      s(SHINE, 4.5, 4.5, 0.5, 0.5);
      s(SHINE, 11.5, 4.5, 0.5, 0.5);
    }
    pts(EYE, [[6, 6], [9, 6], [7, 7], [8, 7]]);
    s(EYE, 7, 6.5, 0.5, 0.5);
    s(EYE, 8.5, 6.5, 0.5, 0.5);
    pts(PINK, [[2, 6], [13, 6]]);
  }
  g.save();
  g.beginPath();
  g.rect(2, 2, 28, 16);
  g.clip();
  glow(g, L);
  for (const [x, y, dir] of cuts) {
    const o = x * 2 + (dir > 0 ? 1 : 0), n = o - dir;
    rect(g, HALO[EYE][0], o, y * 2);
    rect(g, HALO[EYE][1], n, y * 2);
    rect(g, HALO[EYE][1], o, y * 2 + 1);
  }
  g.restore();
  const t = pixelTex(cv);
  FACE_CACHE.set(key, t);
  return t;
}

function panelTex() {
  const [cv, g] = canvas(14, 12);
  rect(g, '#3a4664', 0, 0, 14, 12);
  rect(g, '#4c5a7e', 1, 0, 12, 1);
  rect(g, '#2a3450', 1, 11, 12, 1);
  rect(g, '#141c2e', 2, 2, 10, 8);
  for (const [x, y] of [[1, 1], [12, 1], [1, 10], [12, 10]]) rect(g, '#8796bb', x, y);
  const L = [];
  const s = (c, x, y, w = 1, h = 1) => L.push([c, x, y, w, h]);
  for (const [x, y, w] of [[2, 1, 1], [4, 1, 1], [1, 2, 5], [2, 3, 3], [3, 4, 1]]) s(HEART_C, x, y, w, 1);
  for (const [x, y, w] of [[1.5, 1.5, 0.5], [5, 1.5, 0.5], [3, 1.5, 1], [1.5, 3, 0.5], [5, 3, 0.5], [2.5, 4, 0.5], [4, 4, 0.5]]) s(HEART_C, x, y, w, 0.5);
  s(HEART_HL, 2, 1.5, 0.5, 1);
  s(HEART_HL, 2.5, 2, 0.5, 0.5);
  s(HEART_SPARK, 2, 1.5, 0.5, 0.5);
  g.save();
  g.beginPath();
  g.rect(2, 2, 10, 8);
  g.clip();
  glow(g, L);
  g.restore();
  return pixelTex(cv);
}

let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const geo = Object.fromEntries(Object.entries(PARTS).map(([k, a]) => [k, uvBox(...a)]));
  geo.neck = new THREE.BoxGeometry(2.5, 1.4, 2.5);
  geo.bolt = new THREE.BoxGeometry(1, 2.5, 2.5);
  geo.stem = new THREE.BoxGeometry(0.8, 3, 0.8);
  geo.bulb = new THREE.BoxGeometry(2, 2, 2);
  geo.screen = new THREE.PlaneGeometry(8, 5);
  geo.panel = new THREE.PlaneGeometry(3.5, 3);
  SHARED = {
    geo,
    body: new THREE.MeshLambertMaterial({ map: paintAtlas() }),
    dark: new THREE.MeshLambertMaterial({ color: '#3c4a66' }),
    blue: new THREE.MeshLambertMaterial({ color: '#6cc4ff' }),
    panel: panelTex(),
  };
  return SHARED;
}

export class Robot {
  constructor() {
    const { geo, body, dark, blue, panel } = shared();
    this.root = new THREE.Group();
    this.rig = new THREE.Group();
    this.rig.scale.setScalar(Q);
    this.root.add(this.rig);
    this.bubbleHeight = 1.45;

    const group = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const mk = (g, mat, parent, x, y, z) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };

    this.footL = group(this.rig, 2, 0, 0.5);
    this.footR = group(this.rig, -2, 0, 0.5);
    mk(geo.foot, body, this.footL, 0, 1, 0);
    mk(geo.foot, body, this.footR, 0, 1, 0);

    this.upper = group(this.rig, 0, 2, 0);
    mk(geo.bodyB, body, this.upper, 0, 2.5, 0);
    mk(geo.bodyA, body, this.upper, 0, 2.5, 0);
    this.heartMat = new THREE.MeshBasicMaterial({ map: panel });
    mk(geo.panel, this.heartMat, this.upper, 0, 3, 3.08);

    this.armL = group(this.upper, 5, 4.3, 0);
    this.armR = group(this.upper, -5, 4.3, 0);
    for (const a of [this.armL, this.armR]) {
      mk(geo.arm, body, a, 0, -1.3, 0);
      mk(geo.hand, body, a, 0, -3.6, 0);
    }

    this.head = group(this.upper, 0, 5, 0);
    mk(geo.neck, dark, this.head, 0, 0.5, 0);
    mk(geo.headB, body, this.head, 0, 5, 0);
    mk(geo.headA, body, this.head, 0, 5, 0);
    for (const s of [-1, 1]) mk(geo.bolt, blue, this.head, s * 5.95, 5, 0);
    this.screenMat = new THREE.MeshBasicMaterial();
    mk(geo.screen, this.screenMat, this.head, 0, 5, 4.58);

    this.antenna = group(this.head, 0, 9, -0.5);
    mk(geo.stem, dark, this.antenna, 0, 1.5, 0);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: BULB_A });
    mk(geo.bulb, this.bulbMat, this.antenna, 0, 4, 0);

    this.mv = this.dn = this.pn = this.phase = 0;
    this.blinking = false;
    this.blinkT = 2 + Math.random() * 3;
    this.setFace('normal');
  }

  setFace(mood) {
    this.mood = ['normal', 'happy', 'sad', 'think'].includes(mood) ? mood : 'normal';
    this.screenMat.map = faceTex(this.mood, this.blinking);
    this.screenMat.needsUpdate = true;
  }

  update(dt, time, state = {}) {
    const { moving = false, dance = 0, panic = 0 } = state;
    const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
    const k = 1 - Math.exp(-dt * 8);
    this.mv += ((moving ? 1 : 0) - this.mv) * k;
    this.dn += (clamp(dance, 0, 1) - this.dn) * k;
    this.pn += (clamp(panic, 0, 1) - this.pn) * k;
    const { mv, dn, pn } = this;
    this.phase += dt * 11 * mv;
    const st = Math.sin(this.phase), ct = Math.cos(this.phase);

    this.footL.position.set(2, Math.max(0, st) * 1.2 * mv, 0.5 + ct * 0.8 * mv);
    this.footR.position.set(-2, Math.max(0, -st) * 1.2 * mv, 0.5 - ct * 0.8 * mv);

    this.rig.position.y = Math.abs(Math.sin(time * 5)) * 2.5 * Q * dn;
    const bob = (0.5 + 0.5 * Math.sin(time * 2.6)) * 0.5 * (1 - mv) + Math.abs(st) * 0.4 * mv;
    this.upper.position.set(Math.sin(time * 47) * 0.45 * pn, 2 - bob, 0);
    this.upper.rotation.set(0.14 * mv, 0, Math.sin(time * 39) * 0.07 * pn + Math.sin(time * 5) * 0.06 * dn);

    const idleZ = 0.12 + 0.05 * Math.sin(time * 2.6);
    let lz = lerp(idleZ, 1.6 + Math.sin(time * 10) * 0.7, dn);
    let rz = lerp(idleZ, 1.6 - Math.sin(time * 10) * 0.7, dn);
    lz = lerp(lz, 2.7 + Math.sin(time * 30) * 0.25, pn);
    rz = lerp(rz, 2.7 + Math.sin(time * 30 + 1.5) * 0.25, pn);
    const ax = st * 0.6 * mv * (1 - Math.max(dn, pn));
    this.armL.rotation.set(-ax, 0, lz);
    this.armR.rotation.set(ax, 0, -rz);

    this.head.rotation.set(
      -0.05 * mv + Math.sin(time * 1.7) * 0.03,
      Math.sin(time * 0.7) * 0.12 * (1 - mv) + Math.sin(time * 35) * 0.2 * pn,
      lerp(Math.sin(time * 1.2) * 0.04, Math.sin(time * 5) * 0.3, dn),
    );
    this.antenna.rotation.set(
      Math.sin(time * 2.3) * 0.06 - 0.2 * mv + Math.sin(this.phase * 2) * 0.06 * mv,
      0,
      Math.sin(time * 3.1) * 0.12 + Math.sin(time * 20) * 0.25 * pn + Math.sin(time * 5 + 1) * 0.25 * dn,
    );

    this.bulbMat.color.copy(BULB_A).lerp(BULB_B, 0.5 + 0.5 * Math.sin(time * 3));
    if (pn > 0.01) this.bulbMat.color.lerp(ALARM, pn * (Math.sin(time * 16) > 0 ? 1 : 0.3));
    const beat = Math.pow(0.5 + 0.5 * Math.sin(time * (3 + 9 * pn)), 4);
    this.heartMat.color.setScalar(0.65 + 0.35 * beat);

    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      this.blinking = !this.blinking;
      this.blinkT = this.blinking ? 0.13 : 2 + Math.random() * 3;
      this.screenMat.map = faceTex(this.mood, this.blinking);
    }
  }
}
