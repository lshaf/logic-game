import * as THREE from 'three';
import { createAtlas } from './textures.js';
import { ROOMS, ROOM_W, ROOM_D, buildRoom } from './rooms.js';
import { Arena } from './arena.js';
import { compileRow, runProgram, STOPPED } from './program.js';
import { makeCodeBlock, CODE_TYPES, makeSocket, makePushButton, makeGem } from './codeblocks.js';
import { Character } from './character.js';
import { Robot } from './robot.js';
import { sfx } from './audio.js';

const GRAVITY = 30;
const JUMP_V = 9.4;
const WALK = 4.2;
const HW = 0.3;
const PH = 1.7;
const REACH = 2.1;
const YAW = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];

const ease = {
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  linear: (t) => t,
};

function labelSprite(text, { bg = 'rgba(25,35,60,0.78)', fg = '#ffffff', height = 0.4 } = {}) {
  const size = 56;
  const pad = 22;
  const font = `700 ${size}px "Monocraft", "Atkinson Hyperlegible", sans-serif`;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = font;
  c.width = Math.ceil(ctx.measureText(text).width) + pad * 2;
  c.height = size + pad;
  ctx.font = font;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(0, 0, c.width, c.height, 6);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set((height * c.width) / c.height, height, 1);
  s.renderOrder = 5;
  return s;
}

const numberTexCache = new Map();
function numberTexture(n, color) {
  const key = `${n}|${color}`;
  if (numberTexCache.has(key)) return numberTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1e1e1e';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = color;
  ctx.fillRect(4, 4, 56, 56);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(4, 4, 56, 5);
  ctx.fillRect(4, 4, 5, 56);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(4, 55, 56, 5);
  ctx.fillRect(55, 4, 5, 56);
  ctx.font = '700 40px "Monocraft", "Atkinson Hyperlegible", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3a3a3a';
  ctx.fillText(String(n), 35, 37);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(n), 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  numberTexCache.set(key, t);
  return t;
}

const numberGeo = new THREE.PlaneGeometry(1, 1);
function numberPlate(n, color, size) {
  const m = new THREE.Mesh(numberGeo, new THREE.MeshBasicMaterial({ map: numberTexture(n, color), transparent: true }));
  m.scale.set(size, size, 1);
  m.renderOrder = 5;
  return m;
}

function emojiSprite(ch, height) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.font = '100px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, 64, 72);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(height, height, 1);
  s.renderOrder = 5;
  return s;
}

function skyTexture(top, bottom) {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  grad.addColorStop(0.7, bottom);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Game {
  constructor(container, labels, look, opts = {}) {
    this.container = container;
    this.labels = labels;
    this.speed = 1;
    this.tweens = [];
    this.particles = [];
    this.time = 0;
    this.keys = new Set();
    this.joy = { x: 0, y: 0 };
    this.paused = false;
    this.handlers = {};
    this.cam = { yaw: 0, pitch: 0.45, dist: 6.5, mode: 'follow' };
    this.camLook = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.onGround = false;
    this.face = Math.PI;
    this.held = null;
    this.heldMesh = null;
    this.target = null;
    this.runToken = 0;
    this.running = false;
    this.stepTimer = 0;
    this.wave = 0;
    this.rs = { moving: false, dance: 0, panic: 0 };
    this.swing = 0;
    this.landSquash = 0;
    this.takeoff = 0;
    this.turnRate = 0;
    this.moved = 0;
    this.headLook = 0;
    this.shake = 0;
    this.fxMeshes = [];

    this.lowPower = !!opts.lowPower;
    this.unlocked = new Set();
    this.orbs = [];
    this.ptrs = new Map();
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true }));
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.ratio = this.lowPower ? Math.min(this.maxRatio, 1.5) : this.maxRatio;
    this.perf = { t: 0, frames: 0 };
    r.setPixelRatio(this.ratio);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.className = 'scene-canvas';
    container.prepend(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = skyTexture('#6fb2ff', '#d8efff');
    this.scene.fog = new THREE.Fog('#d0eaff', 45, 110);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 300);

    this.hemi = new THREE.HemisphereLight('#e4f1ff', '#8c7a5a', 1.5);
    this.sun = new THREE.DirectionalLight('#fff3dc', 1.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -22;
    sc.right = sc.top = 22;
    sc.near = 1;
    sc.far = 80;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.atlas = createAtlas();
    this.roomGroup = new THREE.Group();
    this.propGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.roomGroup, this.propGroup, this.fxGroup);

    this.player = new Character(look);
    this.robot = new Robot();
    this.robot.root.rotation.order = 'YXZ';
    this.scene.add(this.player.root, this.robot.root);

    this.selBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06)),
      new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true }),
    );
    this.selBox.visible = false;
    this.slotGlow = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 1.08, 1.08),
      new THREE.MeshBasicMaterial({ color: '#4de0ff', transparent: true, opacity: 0.35, depthWrite: false }),
    );
    this.slotGlow.visible = false;
    this.scene.add(this.selBox, this.slotGlow);

    this.nameTag = document.createElement('div');
    this.nameTag.className = 'name-tag';
    this.bubble = document.createElement('div');
    this.bubble.className = 'bubble';
    this.bubble.hidden = true;
    labels.append(this.nameTag, this.bubble);

    this.fxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.buildClouds();
    this.setupInput();

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.clock = new THREE.Clock();
    r.setAnimationLoop(() => this.frame());
  }

  on(name, fn) { this.handlers[name] = fn; }
  emit(name, data) { if (this.handlers[name]) this.handlers[name](data); }

  resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  buildClouds() {
    this.clouds = [];
    const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.35 });
    for (let i = 0; i < 12; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(6 + (i % 4) * 3, 1, 4 + (i % 3) * 2), mat);
      c.position.set(-40 + ((i * 37) % 100), 24 + (i % 3) * 2, -30 + ((i * 53) % 80));
      this.scene.add(c);
      this.clouds.push(c);
    }
  }

  // ---------------- input ----------------

  setupInput() {
    const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    window.addEventListener('keydown', (e) => {
      if (typing(e) || this.paused) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.jump();
      if (e.code === 'KeyE') this.act();
      if (e.code === 'KeyQ') this.drop();
      if (e.code === 'KeyR') this.emit('button');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    const el = this.renderer.domElement;
    let pinch = 0;
    el.addEventListener('pointerdown', (e) => {
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      pinch = 0;
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.ptrs.size >= 2) {
        const [a, b] = [...this.ptrs.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) this.cam.dist = THREE.MathUtils.clamp(this.cam.dist * (pinch / d), 2.5, 13);
        pinch = d;
        return;
      }
      if (this.cam.mode === 'arena' && Math.hypot(dx, dy) > 2) this.cam.mode = 'follow';
      if (this.cam.mode === 'follow') {
        const k = e.pointerType === 'touch' ? 1.4 : 1;
        this.cam.yaw -= dx * 0.007 * k;
        this.cam.pitch = THREE.MathUtils.clamp(this.cam.pitch + dy * 0.005 * k, 0.05, 1.35);
      }
    });
    const end = (e) => { this.ptrs.delete(e.pointerId); pinch = 0; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.cam.dist = THREE.MathUtils.clamp(this.cam.dist * (e.deltaY > 0 ? 1.1 : 0.9), 2.5, 13);
    }, { passive: false });
  }

  setJoystick(x, y) {
    this.joy.x = x;
    this.joy.y = y;
  }

  jump() {
    if (this.paused || !this.onGround) return;
    this.vel.y = JUMP_V;
    this.onGround = false;
    this.takeoff = 1;
    sfx.jump();
  }

  // ---------------- room ----------------

  tileWorld(x, z, h) {
    return new THREE.Vector3(this.stage.ax + x + 0.5, h + 1, this.stage.az + z + 0.5);
  }

  loadRoom(index, saved = {}) {
    this.stopRun();
    this.roomIndex = index;
    const room = (this.room = ROOMS[index]);
    const L = (this.layout = buildRoom(room, index));
    this.world = L.world;
    this.stage = L.stage;

    if (this.voxelMesh) this.voxelMesh.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
    this.roomGroup.clear();
    this.propGroup.traverse((o) => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } });
    this.propGroup.clear();
    this.voxelMesh = L.world.build(this.atlas);
    this.roomGroup.add(this.voxelMesh);

    this.arena = new Arena(room);

    this.slots = [];
    const addSlots = (list, row) => list.forEach((p, i) => {
      const slot = { kind: 'slot', row, index: i, pos: new THREE.Vector3(p.x, p.y, p.z), block: null, mesh: null };
      this.slots.push(slot);
      const socket = makeSocket(row === 'main' ? '#4de0ff' : '#ff6fa8');
      socket.position.set(p.x, 1, p.z);
      this.propGroup.add(socket);
      const num = numberPlate(i + 1, row === 'main' ? '#1d6fd6' : '#d6336c', 0.5);
      num.position.set(p.x, 0.5, p.z + 0.505);
      this.propGroup.add(num);
    });
    addSlots(L.mainSlots, 'main');
    addSlots(L.funcSlots, 'func');
    const allowed = new Set(room.blocks);
    for (const s of this.slots) {
      const t = (saved[s.row] || [])[s.index];
      if (t && allowed.has(t) && !(s.row === 'func' && t === 'func')) this.setSlot(s, t);
    }
    const sign = (text, list, bg) => {
      if (!list.length) return;
      const x = list.reduce((a, p) => a + p.x, 0) / list.length;
      const s = labelSprite(text, { bg, height: 0.5 });
      s.position.set(x, 2.35, list[0].z);
      this.propGroup.add(s);
    };
    sign('PERINTAH', L.mainSlots, '#1d6fd6');
    sign('FUNGSI ⭐', L.funcSlots, '#d6336c');
    const startSign = labelSprite('START', { bg: '#e03131', height: 0.42 });
    startSign.position.set(L.button.x, 1.85, L.button.z);
    this.propGroup.add(startSign);
    this.buttonEnt = { kind: 'button', pos: new THREE.Vector3(L.button.x, L.button.y, L.button.z) };
    this.pushButton = makePushButton();
    this.pushButton.position.set(L.button.x, 1, L.button.z);
    this.propGroup.add(this.pushButton);

    const perch = room.perch || [];
    this.unlocked = new Set(room.blocks.filter((b) => !perch.includes(b) || (saved.unlocked || []).includes(b)));
    this.unlocked.add('erase');
    this.orbs = L.orbs.filter((o) => o.types.some((t) => !this.unlocked.has(t))).map((o) => {
      const group = new THREE.Group();
      group.position.set(o.x, o.y + 0.25, o.z);
      const shell = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.95, 0.95),
        new THREE.MeshBasicMaterial({ color: '#c59bff', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      shell.position.y = 0.4;
      const inner = makeCodeBlock(o.types[0]);
      inner.scale.setScalar(0.8);
      inner.position.y = 0.1;
      group.add(shell, inner);
      const label = labelSprite('Skill Baru!', { bg: '#7b3fe4', height: 0.36 });
      label.position.set(o.x, o.y + 1.6, o.z);
      this.propGroup.add(group, label);
      return { ...o, group, label, pos: new THREE.Vector3(o.x, o.y, o.z) };
    });

    const g = this.arena.goal;
    const gp = this.tileWorld(g.x, g.z, this.arena.cell(g.x, g.z).h);
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 9, 0.7),
      new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    beam.position.copy(gp).add(new THREE.Vector3(0, 4.5, 0));
    const item = emojiSprite(room.item, 0.85);
    item.position.copy(gp).add(new THREE.Vector3(0, 1.5, 0));
    this.propGroup.add(beam, item);
    this.goalFx = { beam, item, base: gp };

    this.gems = new Map();
    for (const key of this.arena.gems) {
      const [x, z] = key.split(',').map(Number);
      const m = makeGem();
      m.position.copy(this.tileWorld(x, z, this.arena.cell(x, z).h)).add(new THREE.Vector3(0, 0.62, 0));
      m.castShadow = true;
      m.userData.baseY = m.position.y;
      this.propGroup.add(m);
      this.gems.set(key, m);
    }

    this.resetRobot();
    this.pos.set(L.start.x, L.start.y, L.start.z);
    this.vel.set(0, 0, 0);
    this.face = Math.PI;
    this.cam.yaw = 0;
    this.cam.pitch = 0.45;
    this.cam.mode = 'follow';
    this.setHeld(null);
    this.emit('skills', this.skillState());
    this.sun.position.set(ROOM_W / 2 + 12, 30, ROOM_D / 2 + 16);
    this.sun.target.position.set(ROOM_W / 2, 0, ROOM_D / 2);
    this.camera.position.set(this.pos.x, 4, this.pos.z + 7);
    this.camLook.set(this.pos.x, 1.5, this.pos.z);
    this.emit('program', this.program());
  }

  program() {
    const main = this.slots.filter((s) => s.row === 'main').map((s) => s.block);
    const func = this.slots.filter((s) => s.row === 'func').map((s) => s.block);
    return { main, func };
  }

  blockCount() {
    return this.slots.filter((s) => s.block).length;
  }

  skillState() {
    return { list: [...this.room.blocks, 'erase'], unlocked: [...this.unlocked] };
  }

  selectSkill(type) {
    if (this.paused) return;
    if (type && !this.unlocked.has(type)) {
      sfx.oops();
      this.emit('toast', 'Skill ini masih terkunci. Cari bola skill di panggung tinggi!');
      return;
    }
    const next = type === this.held ? null : type;
    this.setHeld(next);
    if (next) sfx.pick();
    else sfx.pop();
  }

  collectOrb(o) {
    this.orbs = this.orbs.filter((x) => x !== o);
    this.propGroup.remove(o.label);
    o.types.forEach((t) => this.unlocked.add(t));
    sfx.gem();
    const g = o.group;
    const from = g.position.clone();
    this.tween(380, (k) => {
      const to = this.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
      g.position.lerpVectors(from, to, k);
      g.position.y += Math.sin(k * Math.PI) * 0.8;
      g.scale.setScalar(1 - k * 0.85);
      g.rotation.y += 0.3;
    }, ease.inOut, 'ui').then(() => {
      this.propGroup.remove(g);
      sfx.win();
      this.burst(this.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 40, ['#c59bff', '#ffffff', '#ffd23f'], 2.4, true);
      this.ring(this.pos.clone().add(new THREE.Vector3(0, 0.05, 0)), '#c59bff', 3, 600);
      this.landSquash = 1;
      this.emit('unlock', o.types);
      this.emit('skills', this.skillState());
    });
  }

  setSlot(slot, type, anim = null) {
    if (slot.mesh) {
      const old = slot.mesh;
      if (anim === 'break') this.breakMesh(old, slot.block);
      else this.propGroup.remove(old);
    }
    slot.mesh = null;
    slot.block = type || null;
    if (!type) return;
    const m = makeCodeBlock(type);
    const badge = numberPlate(slot.index + 1, slot.row === 'main' ? '#1d6fd6' : '#d6336c', 0.26);
    badge.position.set(0.27, 0.13, 0.126);
    m.add(badge);
    m.scale.setScalar(0.85);
    const end = new THREE.Vector3(slot.pos.x, 1, slot.pos.z);
    m.position.copy(end);
    this.propGroup.add(m);
    slot.mesh = m;
    if (anim !== 'place') return;
    const start = new THREE.Vector3();
    this.player.handAnchor.getWorldPosition(start);
    start.y -= 0.3;
    m.position.copy(start);
    m.scale.setScalar(0.62);
    this.tween(260, (k) => {
      if (slot.mesh !== m) return;
      m.position.lerpVectors(start, end, k);
      m.position.y += Math.sin(k * Math.PI) * 0.7;
      m.scale.setScalar(0.62 + 0.23 * k);
      m.rotation.y = (1 - k) * Math.PI;
    }, ease.out, 'ui').then(() => {
      if (slot.mesh !== m) return;
      sfx.snap();
      this.burst(end.clone().add(new THREE.Vector3(0, 0.05, 0)), 8, ['#ffffff', '#c9c9c9'], 1.1);
      this.tween(200, (k) => {
        if (slot.mesh !== m) return;
        const q = Math.sin(k * Math.PI) * (1 - k);
        m.scale.set(0.85 * (1 + q * 0.35), 0.85 * (1 - q * 0.45), 0.85 * (1 + q * 0.35));
      }, ease.linear, 'ui').then(() => { if (slot.mesh === m) m.scale.setScalar(0.85); });
    });
  }

  breakMesh(m, type) {
    const color = type ? CODE_TYPES[type].color : '#8a8f96';
    const at = m.position.clone().add(new THREE.Vector3(0, 0.35, 0));
    this.burst(at, 18, [color, color, '#ffffff', '#5a5a5a'], 1.8, false, 9, 1.4);
    const s0 = m.scale.x;
    this.tween(140, (k) => { m.scale.setScalar(s0 * (1 - k)); m.rotation.z = k * 0.6; }, ease.linear, 'ui').then(() => this.propGroup.remove(m));
  }

  setHeld(type) {
    if (this.heldMesh) this.player.handAnchor.remove(this.heldMesh);
    this.heldMesh = null;
    this.held = type || null;
    if (type) {
      this.heldMesh = makeCodeBlock(type);
      this.heldMesh.scale.setScalar(0.62);
      this.heldMesh.position.set(0, -0.22, 0);
      this.player.handAnchor.add(this.heldMesh);
    }
    this.emit('held', this.held);
  }

  // ---------------- interaction ----------------

  findTarget() {
    if (this.paused) return null;
    const f = { x: Math.sin(this.face), z: Math.cos(this.face) };
    let best = null;
    let bestScore = Infinity;
    const consider = (e) => {
      const dx = e.pos.x - this.pos.x;
      const dz = e.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > REACH || Math.abs(e.pos.y - 0.5 - this.pos.y) > 2.2) return;
      const dot = d > 0.01 ? (dx * f.x + dz * f.z) / d : 1;
      const score = d - dot * 0.9;
      if (score < bestScore) { bestScore = score; best = e; }
    };
    const placing = this.held && this.held !== 'erase';
    for (const s of this.slots) if (placing || s.block) consider(s);
    consider(this.buttonEnt);
    return best;
  }

  promptFor(t) {
    if (!t) return null;
    const name = (type) => CODE_TYPES[type].name;
    if (t.kind === 'slot') {
      const label = t.row === 'main' ? `slot ${t.index + 1}` : `Fungsi ${t.index + 1}`;
      if (this.held && this.held !== 'erase') {
        if (t.row === 'func' && this.held === 'func') return null;
        if (t.block === this.held) return null;
        return t.block ? `Ganti ${label} jadi ${name(this.held)}` : `Taruh ${name(this.held)} di ${label}`;
      }
      return `Hapus ${name(t.block)} dari ${label}`;
    }
    if (t.kind === 'button') return this.running ? 'Stop Robo' : 'Jalankan Robo!';
    return null;
  }

  act() {
    if (this.paused) return;
    const t = this.target;
    if (!t) return;
    if (t.kind === 'slot') {
      if (this.held && this.held !== 'erase') {
        if (t.row === 'func' && this.held === 'func') {
          sfx.oops();
          this.emit('toast', 'Blok Fungsi nggak bisa ditaruh di baris FUNGSI.');
          return;
        }
        if (t.block === this.held) return;
        this.player.play('Interact', 2);
        if (t.block) this.breakMesh(t.mesh, t.block);
        t.mesh = null;
        this.setSlot(t, this.held, 'place');
        sfx.pick();
      } else if (t.block) {
        this.player.play('Interact', 2);
        this.setSlot(t, null, 'break');
        sfx.bonk();
      }
      this.emit('program', this.program());
    } else if (t.kind === 'button') {
      this.player.play('Interact', 2);
      sfx.click();
      this.pressButton();
      this.emit('button');
    }
  }

  pressButton() {
    const cap = this.pushButton && this.pushButton.userData.cap;
    if (!cap) return;
    this.tween(260, (k) => { cap.position.y = cap.userData.baseY - Math.sin(k * Math.PI) * 0.07; }, ease.out, 'ui');
  }

  drop() {
    if (this.paused || !this.held) return;
    this.setHeld(null);
    sfx.pop();
  }

  // ---------------- running Robo ----------------

  async run() {
    const prog = this.program();
    const main = compileRow(prog.main, 'main');
    const func = compileRow(prog.func, 'func');
    if (!main.length) return { status: 'empty' };
    this.resetRobot();
    const token = ++this.runToken;
    this.running = true;
    this.lastFail = null;
    this.cam.mode = 'arena';
    const blocksUsed = this.blockCount();
    let status;
    try {
      status = await runProgram(main, func, this.arena, {
        stopped: () => token !== this.runToken,
        highlight: (at) => this.highlightSlot(at),
        tick: () => this.wait(90),
        act: (ev) => {
          if (ev.type === 'fail') this.lastFail = ev.reason;
          return this.play(ev);
        },
      });
    } catch (e) {
      if (e !== STOPPED) console.error(e);
      return { status: 'stopped' };
    }
    if (token !== this.runToken) return { status: 'stopped' };
    this.running = false;
    this.highlightSlot(null);
    if (status === 'unfinished') await this.robotNotFinished().catch(() => {});
    return { status, reason: this.lastFail, collected: this.arena.collected, total: this.arena.gems.length, blocksUsed };
  }

  stopRun() {
    this.runToken++;
    this.running = false;
    this.highlightSlot(null);
    if (this.arena) this.resetRobot();
  }

  highlightSlot(at) {
    if (!at) {
      this.slotGlow.visible = false;
      this.emit('highlight', null);
      return;
    }
    const s = this.slots.find((x) => x.row === at.row && x.index === at.slot);
    if (!s) return;
    this.slotGlow.visible = true;
    this.slotGlow.material.color.set(at.row === 'main' ? '#4de0ff' : '#ff6fa8');
    this.slotGlow.position.set(s.pos.x, 0.9, s.pos.z);
    const m = s.mesh;
    if (m) {
      this.tween(260, (k) => {
        if (s.mesh !== m) return;
        const q = Math.sin(k * Math.PI);
        m.position.y = 1 + q * 0.35;
        m.scale.setScalar(0.85 * (1 + q * 0.18));
      }, ease.out, 'ui').then(() => { if (s.mesh === m) { m.position.y = 1; m.scale.setScalar(0.85); } });
    }
    this.emit('highlight', at);
  }

  resetRobot() {
    this.arena.reset();
    for (const t of this.tweens.filter((x) => x.tag === 'robot')) t.rej(STOPPED);
    this.tweens = this.tweens.filter((x) => x.tag !== 'robot');
    this.clearFx();
    const a = this.arena;
    this.robot.root.position.copy(this.tileWorld(a.x, a.z, a.h));
    this.robot.root.rotation.set(0, YAW[a.dir], 0);
    this.robot.root.scale.set(1, 1, 1);
    this.rs = { moving: false, dance: 0, panic: 0 };
    this.robot.setFace('normal');
    for (const g of this.gems.values()) {
      g.visible = true;
      g.scale.set(1, 1, 1);
      g.position.y = g.userData.baseY;
    }
    if (this.goalFx) {
      const { beam, item, base } = this.goalFx;
      beam.material.opacity = 0.22;
      beam.scale.set(1, 1, 1);
      item.visible = true;
      item.scale.set(0.85, 0.85, 1);
      item.position.copy(base).add(new THREE.Vector3(0, 1.5, 0));
      this.goalFx.taken = false;
    }
    this.hideBubble();
  }

  squash(R, q) {
    R.scale.set(1 + q * 0.16, 1 - q * 0.24, 1 + q * 0.16);
  }

  async play(ev) {
    const R = this.robot.root;
    if (ev.type === 'turn') {
      sfx.turn();
      const from = R.rotation.y;
      const to = from - ev.delta * (Math.PI / 2);
      const y0 = R.position.y;
      this.rs.moving = true;
      await this.tween(90, (k) => this.squash(R, k * 0.35));
      await this.tween(280, (k) => {
        R.rotation.y = from + (to - from) * k;
        R.position.y = y0 + Math.sin(k * Math.PI) * 0.14;
        this.squash(R, 0.35 - k * 0.55 + Math.sin(k * Math.PI) * -0.1);
      }, ease.inOut);
      R.position.y = y0;
      await this.tween(110, (k) => this.squash(R, Math.sin(k * Math.PI) * 0.25));
      this.squash(R, 0);
      this.rs.moving = false;
      return;
    }
    if (ev.type === 'move' || ev.type === 'jump') {
      await this.hop(ev.from, ev.to, ev.type === 'jump');
      if (ev.gem) this.collectGem(ev.gem);
      if (ev.win) await this.robotWin();
      return;
    }
    if (ev.type === 'fail') await this.robotFail(ev);
  }

  async hop(from, to, isJump) {
    const R = this.robot.root;
    const p0 = this.tileWorld(from.x, from.z, from.h);
    const p1 = this.tileWorld(to.x, to.z, to.h);
    const dy = p1.y - p0.y;
    const arc = isJump ? 0.55 + Math.max(0, dy) : dy < 0 ? 0.3 : 0.12;
    this.rs.moving = true;
    await this.tween(isJump ? 150 : 90, (k) => {
      this.squash(R, k * (isJump ? 0.6 : 0.3));
      R.rotation.x = -k * 0.08;
    });
    if (isJump) sfx.jump();
    else sfx.step();
    await this.tween(isJump ? 480 : 380, (k) => {
      R.position.lerpVectors(p0, p1, k);
      R.position.y += arc * 4 * k * (1 - k);
      const air = Math.sin(k * Math.PI);
      this.squash(R, (isJump ? 0.6 : 0.3) * (1 - Math.min(1, k * 4)) - air * (isJump ? 0.3 : 0.12));
      R.rotation.x = 0.2 * air;
    }, isJump ? ease.linear : ease.inOut);
    R.rotation.x = 0;
    this.rs.moving = false;
    sfx.land();
    this.burst(p1.clone().add(new THREE.Vector3(0, 0.05, 0)), isJump || dy < 0 ? 10 : 4, ['#ffffff', '#dcd6c8'], isJump ? 1.3 : 0.7);
    await this.tween(isJump ? 170 : 120, (k) => this.squash(R, Math.sin(k * Math.PI) * (isJump ? 0.45 : 0.22)));
    this.squash(R, 0);
  }

  collectGem(key) {
    const g = this.gems.get(key);
    if (!g) return;
    sfx.gem();
    this.burst(g.position.clone(), 14, ['#ffd23f', '#ffffff', '#ff9900'], 1.8);
    const from = g.position.clone();
    const R = this.robot.root;
    g.scale.set(0.99, 0.99, 0.99);
    this.tween(420, (k) => {
      const to = R.position.clone().add(new THREE.Vector3(0, 0.7, 0));
      g.position.lerpVectors(from, to, k);
      g.position.y += Math.sin(k * Math.PI) * 0.9;
      g.rotation.y += 0.5;
      const sc = 1 - k * 0.9;
      g.scale.set(sc, sc, sc);
    }, ease.inOut).then(() => {
      g.visible = false;
      this.burst(R.position.clone().add(new THREE.Vector3(0, 0.7, 0)), 12, ['#ffd23f', '#ffffff'], 1.4);
    }).catch(() => {});
  }

  ring(at, color, size, ms) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.5, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.copy(at);
    this.fxGroup.add(m);
    this.fxMeshes.push(m);
    this.tween(ms, (k) => {
      m.scale.setScalar(1 + k * size);
      m.material.opacity = 0.9 * (1 - k);
    }, ease.out, 'ui').then(() => {
      this.fxGroup.remove(m);
      m.geometry.dispose();
      m.material.dispose();
      this.fxMeshes = this.fxMeshes.filter((x) => x !== m);
    });
  }

  dizzy() {
    const g = new THREE.Group();
    const geo = new THREE.OctahedronGeometry(0.07, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffe066' });
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(geo, mat);
      const a = (i / 3) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32);
      g.add(st);
    }
    g.position.y = 1.25;
    this.robot.root.add(g);
    this.fxMeshes.push(g);
    this.tween(1300, (k) => { g.rotation.y = k * 12; g.position.y = 1.25 + Math.sin(k * 20) * 0.03; }, ease.linear, 'ui').then(() => {
      if (g.parent) g.parent.remove(g);
      this.fxMeshes = this.fxMeshes.filter((x) => x !== g);
    });
  }

  async robotWin() {
    const R = this.robot.root;
    const { beam, item, base } = this.goalFx;
    this.robot.setFace('happy');
    sfx.win();
    this.player.play('Cheer', 1.2);
    this.goalFx.taken = true;
    const from = item.position.clone();
    await this.tween(450, (k) => {
      const to = R.position.clone().add(new THREE.Vector3(0, 1.35, 0));
      item.position.lerpVectors(from, to, k);
      const sc = 0.85 * (1 + Math.sin(k * Math.PI) * 0.4);
      item.scale.set(sc, sc, 1);
    }, ease.inOut);
    this.showBubble('🎉');
    this.ring(base.clone().add(new THREE.Vector3(0, 0.05, 0)), '#fff3a0', 5, 900);
    this.burst(base.clone().add(new THREE.Vector3(0, 1.4, 0)), 80, ['#ff4d6d', '#ffd23f', '#3ccf6e', '#3ec7ff', '#8a6bff', '#ffffff'], 3.8, true);
    this.tween(900, (k) => {
      beam.scale.set(1 + k * 1.6, 1, 1 + k * 1.6);
      beam.material.opacity = 0.6 * (1 - k) + 0.25;
    }, ease.out, 'ui');
    const y0 = R.position.y;
    const r0 = R.rotation.y;
    this.rs.dance = 1;
    for (let i = 0; i < 3; i++) {
      await this.tween(80, (k) => this.squash(R, k * 0.4));
      await this.tween(380, (k) => {
        R.position.y = y0 + Math.sin(k * Math.PI) * 0.7;
        R.rotation.y = r0 + (i + k) * Math.PI * (2 / 3);
        this.squash(R, 0.4 * (1 - Math.min(1, k * 4)) - Math.sin(k * Math.PI) * 0.2);
        item.position.copy(R.position).add(new THREE.Vector3(0, 1.35, 0));
      }, ease.inOut);
      await this.tween(100, (k) => this.squash(R, Math.sin(k * Math.PI) * 0.35));
      this.squash(R, 0);
    }
    R.position.y = y0;
  }

  async robotFail(ev) {
    const R = this.robot.root;
    this.robot.setFace('sad');
    if (ev.reason === 'water' || ev.reason === 'lava') {
      const p0 = R.position.clone();
      const p1 = this.tileWorld(ev.to.x, ev.to.z, 0);
      p1.y = 0.25;
      if (ev.kind === 'jump') sfx.jump();
      this.rs.moving = true;
      await this.tween(90, (k) => this.squash(R, k * 0.3));
      await this.tween(560, (k) => {
        R.position.lerpVectors(p0, p1, k);
        R.position.y = p0.y + (p1.y - p0.y) * k * k + 0.4 * 4 * k * (1 - k);
        R.rotation.x = k * 0.6;
        this.squash(R, 0.3 * (1 - Math.min(1, k * 4)));
      }, ease.linear);
      this.rs.moving = false;
      sfx.splash();
      this.shake = 0.25;
      const surface = new THREE.Vector3(p1.x, 0.9, p1.z);
      if (ev.reason === 'lava') {
        this.burst(surface, 16, ['#ff6a00', '#ffd23f'], 2.4);
        this.burst(surface, 14, ['#555555', '#777777', '#3a3a3a'], 0.6, false, -2.2, 2.4);
        this.ring(surface, '#ff9a3c', 2.5, 700);
      } else {
        this.burst(surface, 22, ['#ffffff', '#7fb0ff', '#bfe6ff'], 2.6);
        this.ring(surface, '#ffffff', 2.5, 700);
        this.ring(surface, '#bfe6ff', 4, 1000);
      }
      this.rs.panic = 1;
      this.showBubble(ev.reason === 'lava' ? '🔥' : '💦');
      await this.wait(700);
      return;
    }
    if (ev.reason === 'edge') {
      const p0 = R.position.clone();
      const p1 = this.tileWorld(ev.to.x, ev.to.z, ev.from.h);
      const dir = p1.sub(p0).multiplyScalar(0.36);
      if (ev.kind === 'jump') sfx.jump();
      this.rs.moving = true;
      await this.tween(220, (k) => { R.position.copy(p0).addScaledVector(dir, k); R.rotation.x = 0.35 * k; });
      this.rs.moving = false;
      this.rs.panic = 1;
      sfx.oops();
      this.showBubble('😱');
      await this.tween(700, (k) => { R.rotation.x = 0.35 + Math.sin(k * Math.PI * 6) * 0.12 * (1 - k); });
      await this.tween(260, (k) => { R.position.copy(p0).addScaledVector(dir, 1 - k); R.rotation.x = 0.35 * (1 - k); });
      R.rotation.x = 0;
      this.rs.panic = 0;
      return;
    }
    if (ev.reason === 'crate' || ev.reason === 'high' || ev.reason === 'tooHigh') {
      const p0 = R.position.clone();
      const p1 = this.tileWorld(ev.to.x, ev.to.z, ev.from.h);
      const dir = p1.sub(p0).multiplyScalar(0.32);
      if (ev.kind === 'jump') sfx.jump();
      this.rs.moving = true;
      await this.tween(90, (k) => this.squash(R, k * 0.3));
      await this.tween(180, (k) => {
        R.position.copy(p0).addScaledVector(dir, k);
        R.position.y += Math.sin(k * Math.PI) * (ev.kind === 'jump' ? 0.35 : 0.08);
        R.rotation.x = 0.25 * k;
        this.squash(R, 0.3 * (1 - k));
      }, ease.out);
      this.rs.moving = false;
      sfx.bonk();
      this.shake = 0.15;
      this.burst(p0.clone().add(dir).add(new THREE.Vector3(0, 0.9, 0)), 10, ['#ffe066', '#ffffff'], 1.6);
      this.dizzy();
      await this.tween(340, (k) => {
        R.position.copy(p0).addScaledVector(dir, 1 - ease.out(k));
        R.rotation.x = 0.25 * (1 - k) - Math.sin(k * Math.PI) * 0.3;
        this.squash(R, Math.sin(k * Math.PI) * 0.4);
      }, ease.linear);
      R.rotation.x = 0;
      this.squash(R, 0);
      this.showBubble('💫');
      this.rs.panic = 0.4;
      await this.wait(450);
      this.rs.panic = 0;
      return;
    }
    sfx.oops();
    this.showBubble('😵');
    this.rs.panic = 1;
    await this.wait(700);
    this.rs.panic = 0;
  }

  async robotNotFinished() {
    sfx.oops();
    this.robot.setFace('think');
    this.showBubble('🤔');
    const R = this.robot.root;
    const r0 = R.rotation.y;
    await this.tween(700, (k) => { R.rotation.y = r0 + Math.sin(k * Math.PI * 2) * 0.35; });
    R.rotation.y = r0;
  }

  // ---------------- camera views ----------------

  toggleArenaView() {
    this.cam.mode = this.cam.mode === 'arena' ? 'follow' : 'arena';
  }

  focusPlayer(on) {
    this.cam.mode = on ? 'focus' : 'follow';
  }

  presetView() {
    if (this.cam.mode === 'arena') {
      const { ax, az, aw, ad } = this.stage;
      const span = Math.max(aw, ad);
      const target = new THREE.Vector3(ax + aw / 2, 2, az + ad / 2 + 0.8);
      const pos = target.clone().add(new THREE.Vector3(0, 3.5 + span * 0.45, 4 + span * 0.6));
      return { target, pos };
    }
    const f = new THREE.Vector3(Math.sin(this.face), 0, Math.cos(this.face));
    const side = new THREE.Vector3(f.z, 0, -f.x);
    const target = this.pos.clone().add(new THREE.Vector3(0, 1.05, 0)).addScaledVector(side, -0.5);
    const pos = target.clone().addScaledVector(f, 3.1).addScaledVector(side, -0.6).add(new THREE.Vector3(0, 0.35, 0));
    return { target, pos };
  }

  // ---------------- tweens & fx ----------------

  tween(ms, fn, easing = ease.inOut, tag = 'robot') {
    return new Promise((res, rej) => {
      const dur = tag === 'robot' ? ms / 1000 / this.speed : ms / 1000;
      this.tweens.push({ t: 0, dur: Math.max(dur, 0.001), fn, easing, res, rej, tag });
    });
  }

  wait(ms) {
    return this.tween(ms, () => {});
  }

  burst(at, n, colors, speed = 2, confetti = false, gravity = 6, size = 1) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.fxGeo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true }));
      const s = ((confetti ? 0.08 : 0.06) + Math.random() * 0.04) * size;
      m.scale.set(s, confetti ? s * 0.35 : s, s);
      m.position.copy(at);
      const a = Math.random() * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a) * speed * (0.3 + Math.random() * 0.7), (confetti ? 2.5 : 1) + Math.random() * 1.5, Math.sin(a) * speed * (0.3 + Math.random() * 0.7));
      this.fxGroup.add(m);
      const life = confetti ? 2.4 : 0.9;
      this.particles.push({ m, v, life: gravity < 0 ? 1.4 : life, max: gravity < 0 ? 1.4 : life, spin: (Math.random() - 0.5) * 12, drag: confetti ? 1.6 : gravity < 0 ? 1.2 : 0.6, g: gravity, grow: gravity < 0 ? 1.6 : 0 });
    }
  }

  clearFx() {
    for (const p of this.particles) { this.fxGroup.remove(p.m); p.m.material.dispose(); }
    this.particles = [];
    for (const m of this.fxMeshes) if (m.parent) m.parent.remove(m);
    this.fxMeshes = [];
  }

  showBubble(text) {
    this.bubble.textContent = text;
    this.bubble.hidden = false;
    this.bubble.classList.remove('pop');
    void this.bubble.offsetWidth;
    this.bubble.classList.add('pop');
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = setTimeout(() => this.hideBubble(), 2200);
  }

  hideBubble() {
    this.bubble.hidden = true;
  }

  setLook(look) {
    this.player.applyLook(look);
    this.nameTag.textContent = look.name || '';
    this.nameTag.hidden = !look.name;
  }

  // ---------------- physics ----------------

  overlaps(px, py, pz) {
    const x0 = Math.floor(px - HW);
    const x1 = Math.floor(px + HW - 1e-4);
    const y0 = Math.floor(py);
    const y1 = Math.floor(py + PH - 1e-4);
    const z0 = Math.floor(pz - HW);
    const z1 = Math.floor(pz + HW - 1e-4);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++) if (this.world.solid(x, y, z)) return true;
    return false;
  }

  updatePlayer(dt) {
    const k = this.keys;
    let fwd = 0;
    let strafe = 0;
    if (!this.paused) {
      fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.joy.y;
      strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.joy.x;
    }
    const s = Math.sin(this.cam.yaw);
    const c = Math.cos(this.cam.yaw);
    let mx = -s * fwd + c * strafe;
    let mz = -c * fwd - s * strafe;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const moving = len > 0.05;
    if (moving && this.cam.mode !== 'follow') this.cam.mode = 'follow';

    const accel = 1 - Math.exp(-dt * (this.onGround ? (moving ? 9 : 12) : 4));
    this.vel.x += (mx * WALK - this.vel.x) * accel;
    this.vel.z += (mz * WALK - this.vel.z) * accel;
    this.vel.y = Math.max(this.vel.y - GRAVITY * dt, -30);

    const p = this.pos;
    const px0 = p.x;
    const pz0 = p.z;
    const nx = p.x + this.vel.x * dt;
    if (!this.overlaps(nx, p.y, p.z)) p.x = nx;
    else {
      this.vel.x = 0;
    }
    const nz = p.z + this.vel.z * dt;
    if (!this.overlaps(p.x, p.y, nz)) p.z = nz;
    else {
      this.vel.z = 0;
    }
    const ny = p.y + this.vel.y * dt;
    if (!this.overlaps(p.x, ny, p.z)) {
      p.y = ny;
      this.onGround = false;
    } else {
      if (this.vel.y < 0) {
        const top = Math.floor(ny) + 1;
        if (!this.overlaps(p.x, top, p.z)) p.y = top;
        if (!this.onGround && this.vel.y < -8) {
          sfx.land();
          this.landSquash = Math.min(1, -this.vel.y / 16);
          this.burst(p.clone().add(new THREE.Vector3(0, 0.05, 0)), 6, ['#ffffff', '#d8d2c4'], 1);
        }
        this.onGround = true;
      }
      this.vel.y = 0;
    }
    if (p.y < -8) {
      p.set(this.layout.start.x, 0, this.layout.start.z);
      this.vel.set(0, 0, 0);
    }

    const f0 = this.face;
    if (moving) {
      const want = Math.atan2(mx, mz);
      let d = want - this.face;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.face += d * (1 - Math.exp(-dt * 11));
    }
    this.turnRate = dt > 0 ? (this.face - f0) / dt : 0;
    this.moved = Math.hypot(p.x - px0, p.z - pz0);
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.player.root.position.copy(p);
    this.player.root.rotation.y = this.face;
    return hs / WALK;
  }

  updateCamera(dt) {
    let target;
    let pos;
    if (this.cam.mode === 'follow') {
      target = this.pos.clone().add(new THREE.Vector3(0, 1.45, 0));
      const { yaw, pitch, dist } = this.cam;
      const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      const hit = this.world.raycast(target, dir, dist);
      const d = Math.max(0.6, Math.min(dist, hit - 0.25));
      pos = target.clone().addScaledVector(dir, d);
      if (d < 1.6) pos.y += (1.6 - d) * 1.1;
      const k = 1 - Math.exp(-dt * 16);
      this.camera.position.lerp(pos, k);
      this.camLook.lerp(target, 1 - Math.exp(-dt * 20));
    } else {
      ({ target, pos } = this.presetView());
      const k = 1 - Math.exp(-dt * 4);
      this.camera.position.lerp(pos, k);
      this.camLook.lerp(target, k);
    }
    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 0.8);
    }
    this.camera.lookAt(this.camLook);
  }

  // ---------------- frame ----------------

  adaptQuality(dt) {
    const pf = this.perf;
    pf.t += dt;
    pf.frames++;
    if (pf.t < 2) return;
    const fps = pf.frames / pf.t;
    pf.t = 0;
    pf.frames = 0;
    let next = this.ratio;
    if (fps < 42 && this.ratio > 1) next = Math.max(1, this.ratio - 0.25);
    else if (fps > 57 && this.ratio < this.maxRatio) next = Math.min(this.maxRatio, this.ratio + 0.25);
    if (next !== this.ratio) {
      this.ratio = next;
      this.renderer.setPixelRatio(next);
      this.resize();
    }
  }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.time += dt;
    this.adaptQuality(dt);
    const t = this.time;

    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt / tw.dur;
      const k = Math.min(tw.t, 1);
      tw.fn(tw.easing(k));
      if (k >= 1) {
        this.tweens.splice(i, 1);
        tw.res();
      }
    }

    if (!this.world) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const steps = Math.max(1, Math.ceil(dt / 0.02));
    let speed = 0;
    let moved = 0;
    for (let i = 0; i < steps; i++) {
      speed = this.updatePlayer(dt / steps);
      moved += this.moved;
    }
    this.moved = moved;
    this.updateCamera(dt);

    this.target = this.findTarget();
    const txt = this.promptFor(this.target);
    if (txt !== this.lastPrompt) {
      this.lastPrompt = txt;
      this.emit('prompt', txt);
    }
    if (this.target) {
      this.selBox.visible = true;
      this.selBox.position.set(Math.floor(this.target.pos.x) + 0.5, this.target.pos.y - 0.5, Math.floor(this.target.pos.z) + 0.5);
      this.selBox.material.opacity = 0.55 + Math.sin(t * 6) * 0.35;
    } else this.selBox.visible = false;

    for (const o of this.orbs) {
      o.group.rotation.y = t * 1.5;
      o.group.position.y = o.pos.y + 0.25 + Math.sin(t * 2.4) * 0.1;
      const dx = o.pos.x - this.pos.x;
      const dz = o.pos.z - this.pos.z;
      if (Math.hypot(dx, dz) < 1.4 && Math.abs(o.pos.y - this.pos.y) < 1.6) this.collectOrb(o);
    }
    for (const g of this.gems.values()) {
      if (g.scale.x === 1) {
        g.rotation.y += dt * 1.8;
        g.position.y = g.userData.baseY + Math.sin(t * 2.5 + g.position.x) * 0.06;
      }
    }
    if (this.goalFx) {
      const { beam, item, base } = this.goalFx;
      beam.scale.x = beam.scale.z = 1 + Math.sin(t * 3) * 0.08;
      if (!this.goalFx.taken) item.position.y = base.y + 1.5 + Math.sin(t * 2) * 0.1;
    }
    if (this.slotGlow.visible) this.slotGlow.material.opacity = 0.3 + Math.sin(t * 10) * 0.15;
    if (this.pushButton) {
      const cap = this.pushButton.userData.cap;
      cap.material.emissiveIntensity = this.running ? 0.15 : 0.35 + Math.sin(t * 3.5) * 0.25;
    }
    for (const c of this.clouds) {
      c.position.x += dt * 0.6;
      if (c.position.x > 70) c.position.x = -50;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.v.y -= p.g * dt;
      if (p.grow) p.m.scale.multiplyScalar(1 + p.grow * dt);
      p.v.multiplyScalar(1 - p.drag * dt);
      p.m.position.addScaledVector(p.v, dt);
      p.m.rotation.x += p.spin * dt;
      p.m.rotation.z += p.spin * dt * 0.7;
      p.m.material.opacity = Math.min(1, p.life / (p.max * 0.4));
      if (p.life <= 0) {
        this.fxGroup.remove(p.m);
        p.m.material.dispose();
        this.particles.splice(i, 1);
      }
    }

    this.player.update(dt, t, { speed, onGround: this.onGround, carrying: !!this.held, wave: this.wave, vy: this.vel.y, turn: this.turnRate, dist: this.moved });
    if (this.player.footstep) {
      sfx.step();
      if (speed > 0.35) {
        const back = new THREE.Vector3(-Math.sin(this.face) * 0.25, 0.06, -Math.cos(this.face) * 0.25);
        this.burst(this.pos.clone().add(back), speed > 0.7 ? 4 : 2, ['#8b5a3c', '#6b4a2a', '#a0703f', '#c9b28a'], 0.9, false, 9, 0.9);
      }
    }
    let sq = 0;
    if (this.landSquash > 0) {
      sq += (Math.sin((1 - this.landSquash) * Math.PI) * 0.5 + this.landSquash * 0.5) * 1;
      this.landSquash = Math.max(0, this.landSquash - dt / 0.22);
    }
    if (this.takeoff > 0) {
      sq -= Math.sin((1 - this.takeoff) * Math.PI) * 0.8 * this.takeoff;
      this.takeoff = Math.max(0, this.takeoff - dt / 0.25);
    }
    this.player.root.scale.set(1 + sq * 0.05, 1 - sq * 0.07, 1 + sq * 0.05);
    this.robot.update(dt, t, this.rs);
    let look = 0;
    if (!this.running && this.rs.dance === 0) {
      const R = this.robot.root.position;
      const want = Math.atan2(this.pos.x - R.x, this.pos.z - R.z) - this.robot.root.rotation.y;
      look = THREE.MathUtils.clamp(Math.atan2(Math.sin(want), Math.cos(want)), -0.9, 0.9);
    }
    this.headLook += (look - this.headLook) * (1 - Math.exp(-dt * 5));
    this.robot.head.rotation.y += this.headLook;

    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }

  placeLabels() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const place = (el, obj, height, lift = 0) => {
      const v = obj.position.clone();
      v.y += height;
      v.project(this.camera);
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h - lift;
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      el.style.opacity = v.z < 1 ? 1 : 0;
    };
    place(this.nameTag, this.player.root, this.player.nameHeight || 2.05);
    place(this.bubble, this.robot.root, this.robot.bubbleHeight || 1.45);
  }
}
