import * as THREE from 'three';
import { BLOCKS, faceTexture } from './textures.js';

const OFF = 512;
const SPAN = 1024;
const K = (x, y, z) => ((x + OFF) * SPAN + (y + OFF)) * SPAN + (z + OFF);

const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], f: 'side' },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], f: 'side' },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], f: 'top' },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], f: 'bottom' },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], f: 'side' },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], f: 'side' },
];
const AO = [0.5, 0.68, 0.84, 1];

function bucketOf(b) {
  if (b.glow) return 'glow';
  if (b.liquid) return 'water';
  if (b.cutout) return 'cutout';
  return 'opaque';
}

export class VoxelWorld {
  constructor() {
    this.map = new Map();
  }

  set(x, y, z, t) {
    if (t) this.map.set(K(x, y, z), t);
    else this.map.delete(K(x, y, z));
  }

  get(x, y, z) {
    return this.map.get(K(x, y, z)) || null;
  }

  fill(x0, y0, z0, x1, y1, z1, t) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
        for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) this.set(x, y, z, t);
  }

  solid(x, y, z) {
    const t = this.get(x, y, z);
    return !!t && !BLOCKS[t].liquid;
  }

  occluder(x, y, z) {
    const t = this.get(x, y, z);
    if (!t) return false;
    const b = BLOCKS[t];
    return !(b.cutout || b.liquid || b.invisible);
  }

  blocksView(x, y, z) {
    const t = this.get(x, y, z);
    if (!t) return false;
    const b = BLOCKS[t];
    return !(b.liquid || b.invisible || b.cutout);
  }

  build(atlas) {
    const buckets = {};
    const bucket = (name) => (buckets[name] ||= { pos: [], nor: [], uv: [], col: [], idx: [] });

    for (const [k, t] of this.map) {
      const b = BLOCKS[t];
      if (b.invisible) continue;
      const z = (k % SPAN) - OFF;
      const y = (Math.floor(k / SPAN) % SPAN) - OFF;
      const x = Math.floor(k / (SPAN * SPAN)) - OFF;
      const out = bucket(bucketOf(b));
      const lowTop = b.liquid && this.get(x, y + 1, z) !== t;

      for (const face of FACES) {
        const [nx, ny, nz] = face.n;
        const nb = this.get(x + nx, y + ny, z + nz);
        if (nb) {
          const B = BLOCKS[nb];
          if (!(B.cutout || B.liquid || B.invisible)) continue;
          if (nb === t) continue;
        }
        const axis = nx ? 0 : ny ? 1 : 2;
        const ua = axis === 0 ? 1 : 0;
        const va = axis === 2 ? 1 : 2;
        const ao = face.c.map((c) => {
          const base = [x + nx, y + ny, z + nz];
          const du = [0, 0, 0];
          const dv = [0, 0, 0];
          du[ua] = c[ua] ? 1 : -1;
          dv[va] = c[va] ? 1 : -1;
          const s1 = this.occluder(base[0] + du[0], base[1] + du[1], base[2] + du[2]);
          const s2 = this.occluder(base[0] + dv[0], base[1] + dv[1], base[2] + dv[2]);
          const cc = this.occluder(base[0] + du[0] + dv[0], base[1] + du[1] + dv[1], base[2] + du[2] + dv[2]);
          return s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
        });
        const [u0, v0, u1, v1] = atlas.uv(faceTexture(t, face.f));
        const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
        const start = out.pos.length / 3;
        face.c.forEach((c, i) => {
          const cy = lowTop && c[1] === 1 ? 0.85 : c[1];
          out.pos.push(x + c[0], y + cy, z + c[2]);
          out.nor.push(nx, ny, nz);
          out.uv.push(uvs[i][0], uvs[i][1]);
          const l = b.glow ? 1 : AO[ao[i]];
          out.col.push(l, l, l);
        });
        if (ao[0] + ao[2] < ao[1] + ao[3]) out.idx.push(start, start + 1, start + 3, start + 1, start + 2, start + 3);
        else out.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
      }
    }

    const group = new THREE.Group();
    const mats = {
      opaque: new THREE.MeshLambertMaterial({ map: atlas.texture, vertexColors: true }),
      cutout: new THREE.MeshLambertMaterial({ map: atlas.texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
      glow: new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true }),
      water: new THREE.MeshLambertMaterial({ map: atlas.texture, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false }),
    };
    for (const [name, d] of Object.entries(buckets)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(d.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(d.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(d.col, 3));
      g.setIndex(d.idx);
      const m = new THREE.Mesh(g, mats[name]);
      m.castShadow = name === 'opaque';
      m.receiveShadow = name !== 'glow';
      if (name === 'water') m.renderOrder = 2;
      group.add(m);
    }
    return group;
  }

  raycast(o, d, max) {
    let x = Math.floor(o.x);
    let y = Math.floor(o.y);
    let z = Math.floor(o.z);
    const sx = Math.sign(d.x);
    const sy = Math.sign(d.y);
    const sz = Math.sign(d.z);
    const tdx = sx ? Math.abs(1 / d.x) : Infinity;
    const tdy = sy ? Math.abs(1 / d.y) : Infinity;
    const tdz = sz ? Math.abs(1 / d.z) : Infinity;
    let tmx = sx > 0 ? (x + 1 - o.x) * tdx : sx < 0 ? (o.x - x) * tdx : Infinity;
    let tmy = sy > 0 ? (y + 1 - o.y) * tdy : sy < 0 ? (o.y - y) * tdy : Infinity;
    let tmz = sz > 0 ? (z + 1 - o.z) * tdz : sz < 0 ? (o.z - z) * tdz : Infinity;
    let t = 0;
    while (t <= max) {
      if (this.blocksView(x, y, z)) return t;
      if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; }
      else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; }
      else { z += sz; t = tmz; tmz += tdz; }
    }
    return max;
  }
}
