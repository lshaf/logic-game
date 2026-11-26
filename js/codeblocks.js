import * as THREE from 'three';

const RING = [
  '.######.',
  '##....##',
  '#......#',
  '#......#',
  '#......#',
  '#......#',
  '##....##',
  '.######.',
];

const DIGITS = {
  2: ['.##.', '#..#', '..#.', '.#..', '####'],
  3: ['###.', '...#', '.##.', '...#', '###.'],
  4: ['#..#', '#..#', '####', '...#', '...#'],
};

function ring(n) {
  const rows = RING.map((r) => r.split(''));
  DIGITS[n].forEach((line, y) => line.split('').forEach((ch, x) => { if (ch === '#') rows[y + 1][x + 2] = 'w'; }));
  return rows.map((r) => r.join(''));
}

export const CODE_TYPES = {
  move: {
    name: 'Maju', color: '#3c8dff',
    bitmap: ['...##...', '..####..', '.######.', '########', '..####..', '..####..', '..####..', '..####..'],
  },
  left: {
    name: 'Belok Kiri', color: '#2fbf5f',
    bitmap: ['..#.....', '.##.....', '########', '.##...##', '..#...##', '......##', '......##', '......##'],
  },
  right: {
    name: 'Belok Kanan', color: '#ff9124',
    bitmap: ['.....#..', '.....##.', '########', '##...##.', '##...#..', '##......', '##......', '##......'],
  },
  jump: {
    name: 'Lompat', color: '#f5c518',
    bitmap: ['...##...', '..####..', '.##..##.', '##....##', '...##...', '..####..', '.##..##.', '##....##'],
  },
  rep2: { name: 'Ulangi 2x', color: '#9a5cff', bitmap: ring(2), repeat: 2 },
  rep3: { name: 'Ulangi 3x', color: '#9a5cff', bitmap: ring(3), repeat: 3 },
  rep4: { name: 'Ulangi 4x', color: '#9a5cff', bitmap: ring(4), repeat: 4 },
  func: {
    name: 'Fungsi', color: '#ff4d7a',
    bitmap: ['...##...', '...##...', '########', '.######.', '..####..', '.######.', '.##..##.', '##....##'],
  },
  erase: {
    name: 'Hapus', color: '#aab4c0', tool: true,
    bitmap: ['.######.', '##.bb.##', '#..bb..#', '...bb...', '...bb...', '...bb...', '...bb...', '...bb...'],
  },
};

const PIXEL = { w: '#ffffff', b: '#8b5a2b' };

const PX = 0.09;
const DEPTH = 0.24;
const cache = new Map();

function buildGeometry(type) {
  return voxelGeometry(CODE_TYPES[type].bitmap, CODE_TYPES[type].color, PIXEL);
}

function voxelGeometry(bitmap, color, palette, PX = 0.09, DEPTH = 0.24) {
  const H = bitmap.length;
  const W = bitmap[0].length;
  const main = new THREE.Color(color);
  const tint = (ch) => (palette[ch] ? new THREE.Color(palette[ch]) : main);
  const pos = [];
  const nor = [];
  const col = [];
  const filled = (x, y) => y >= 0 && y < H && x >= 0 && x < W && bitmap[y][x] !== '.';
  const quad = (a, b, c, d, n, k, base) => {
    const cc = base.clone().multiplyScalar(k);
    for (const p of [a, b, c, a, c, d]) {
      pos.push(...p);
      nor.push(...n);
      col.push(cc.r, cc.g, cc.b);
    }
  };
  const hz = DEPTH / 2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!filled(x, y)) continue;
      const base = tint(bitmap[y][x]);
      const x0 = (x - W / 2) * PX;
      const x1 = x0 + PX;
      const y1 = (H - y) * PX;
      const y0 = y1 - PX;
      quad([x0, y0, hz], [x1, y0, hz], [x1, y1, hz], [x0, y1, hz], [0, 0, 1], 1, base);
      quad([x1, y0, -hz], [x0, y0, -hz], [x0, y1, -hz], [x1, y1, -hz], [0, 0, -1], 0.8, base);
      if (!filled(x, y - 1)) quad([x0, y1, hz], [x1, y1, hz], [x1, y1, -hz], [x0, y1, -hz], [0, 1, 0], 0.92, base);
      if (!filled(x, y + 1)) quad([x0, y0, -hz], [x1, y0, -hz], [x1, y0, hz], [x0, y0, hz], [0, -1, 0], 0.55, base);
      if (!filled(x - 1, y)) quad([x0, y0, -hz], [x0, y0, hz], [x0, y1, hz], [x0, y1, -hz], [-1, 0, 0], 0.7, base);
      if (!filled(x + 1, y)) quad([x1, y0, hz], [x1, y0, -hz], [x1, y1, -hz], [x1, y1, hz], [1, 0, 0], 0.7, base);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const material = new THREE.MeshLambertMaterial({ vertexColors: true });

const PIX = 32;
const texCache = new Map();

function rgbOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function pixelTexture(key, paint) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = PIX;
  const ctx = c.getContext('2d');
  let seed = 0;
  for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const px = (x, y, rgb, f = 1) => {
    ctx.fillStyle = `rgb(${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * f)))).join(',')})`;
    ctx.fillRect(x, y, 1, 1);
  };
  paint(px, rand);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

function bevelPaint(base, { edge = 3, outline = true, specks = 0.08, rivets = false } = {}) {
  return (px, rand) => {
    for (let y = 0; y < PIX; y++) {
      for (let x = 0; x < PIX; x++) {
        let f = [0.94, 1, 1.05][Math.floor(rand() * 3)];
        if (rand() < specks) f *= rand() < 0.5 ? 0.85 : 1.12;
        const d = Math.min(x, y, PIX - 1 - x, PIX - 1 - y);
        if (outline && d === 0) f = 0.35;
        else if (d < edge + (outline ? 1 : 0)) {
          const lit = (y < PIX / 2 && y <= x && y <= PIX - 1 - x) || (x < PIX / 2 && x <= y && x <= PIX - 1 - y);
          f = lit ? 1.32 : 0.62;
        }
        px(x, y, base, f);
      }
    }
    if (rivets) {
      for (const [x, y] of [[6, 6], [PIX - 7, 6], [6, PIX - 7], [PIX - 7, PIX - 7]]) {
        px(x, y, base, 0.45);
        px(x + 1, y, base, 0.6);
        px(x, y + 1, base, 0.6);
        px(x + 1, y + 1, base, 1.45);
      }
    }
  };
}

const matCache = new Map();
function pixelMaterial(key, base, opts, extra = {}) {
  const k = `${key}|${base}`;
  if (!matCache.has(k)) {
    matCache.set(k, new THREE.MeshLambertMaterial({ map: pixelTexture(k, bevelPaint(rgbOf(base), opts)), ...extra }));
  }
  return matCache.get(k);
}

function darker(hex, f) {
  return '#' + rgbOf(hex).map((v) => Math.round(v * f).toString(16).padStart(2, '0')).join('');
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const capGeo = box(0.84, 0.84, 0.1);

export function makeCodeBlock(type) {
  if (!cache.has(type)) cache.set(type, buildGeometry(type));
  const mesh = new THREE.Mesh(cache.get(type), material);
  mesh.castShadow = true;
  const cap = new THREE.Mesh(capGeo, pixelMaterial('cap', darker(CODE_TYPES[type].color, 0.6), { edge: 3, specks: 0.1 }));
  cap.position.set(0, 0.37, -0.17);
  cap.castShadow = true;
  const g = new THREE.Group();
  g.add(cap, mesh);
  g.userData.codeType = type;
  return g;
}

export function makeSocket(accent) {
  const g = new THREE.Group();
  const iron = pixelMaterial('iron', '#a9b1be', { edge: 2, specks: 0.12, outline: true });
  const glow = new THREE.MeshBasicMaterial({ color: accent });
  for (const [w, d, x, z] of [[0.98, 0.1, 0, 0.44], [0.98, 0.1, 0, -0.44], [0.1, 0.78, 0.44, 0], [0.1, 0.78, -0.44, 0]]) {
    const bar = new THREE.Mesh(box(w, 0.09, d), iron);
    bar.position.set(x, 0.045, z);
    bar.castShadow = true;
    bar.receiveShadow = true;
    g.add(bar);
  }
  for (const [w, d, x, z] of [[0.78, 0.03, 0, 0.375], [0.78, 0.03, 0, -0.375], [0.03, 0.72, 0.375, 0], [0.03, 0.72, -0.375, 0]]) {
    const strip = new THREE.Mesh(box(w, 0.02, d), glow);
    strip.position.set(x, 0.012, z);
    g.add(strip);
  }
  return g;
}

export function makePushButton() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(box(0.86, 0.1, 0.86), pixelMaterial('btnbase', '#4a505c', { edge: 2, rivets: true, specks: 0.12 }));
  base.position.y = 0.05;
  base.castShadow = true;
  base.receiveShadow = true;
  const red = pixelMaterial('btnred', '#e83a3a', { edge: 3, specks: 0.06 }, { emissive: '#ff1a1a', emissiveIntensity: 0.4 });
  const cap = new THREE.Group();
  let y = 0;
  for (const [s, h] of [[0.62, 0.08], [0.5, 0.07], [0.34, 0.05]]) {
    const step = new THREE.Mesh(box(s, h, s), red);
    step.position.y = y + h / 2;
    step.castShadow = true;
    cap.add(step);
    y += h;
  }
  cap.position.y = 0.1;
  cap.userData.baseY = 0.1;
  cap.material = red;
  g.add(base, cap);
  g.userData.cap = cap;
  return g;
}

const STAR = [
  '....#....',
  '...#h#...',
  '...#h#...',
  '####h####',
  '.#he#e##.',
  '..##d##..',
  '..##.##..',
  '.##...##.',
  '##.....##',
];
let starGeo = null;
const starMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ff9900', emissiveIntensity: 0.35 });

export function makeGem() {
  starGeo ??= voxelGeometry(STAR, '#ffc81e', { h: '#fff3a0', e: '#5a3a10', d: '#e08a1a' }, 0.085, 0.22);
  const mesh = new THREE.Mesh(starGeo, starMat);
  mesh.position.y = -STAR.length * 0.085 / 2;
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

export function codeIconSVG(type, size = 32) {
  const { bitmap, color } = CODE_TYPES[type];
  let rects = '';
  bitmap.forEach((row, y) => row.split('').forEach((ch, x) => {
    if (ch !== '.') rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${PIXEL[ch] || color}"/>`;
  }));
  return `<svg class="code-icon" width="${size}" height="${size}" viewBox="-0.5 -0.5 9 9" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
