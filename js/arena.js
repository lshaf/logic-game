// Robot puzzle logic on the stage grid. No graphics here.

export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const START = 'NESW';

export const FAIL_TEXT = {
  water: 'Byur! 💦 Robo jatuh ke air. Coba jalan lain!',
  lava: 'Aduh! 🔥 Robo jatuh ke lava. Coba jalan lain!',
  crate: 'Duk! 📦 Ada peti yang menghalangi.',
  edge: 'Hampir jatuh! 😱 Itu ujung panggung. Coba belok dulu.',
  high: 'Terlalu tinggi! Pakai blok Lompat.',
  tooHigh: 'Wah, terlalu tinggi, lompat pun nggak sampai!',
  loop: 'Fiuh, langkahnya kebanyakan! 😵',
  notFinished: 'Hampir! Perintahnya habis sebelum Robo sampai tujuan 🏁.',
};

export class Arena {
  constructor(room) {
    this.gap = room.theme.gap || 'water';
    const rows = room.tiles.length;
    const cols = Math.max(...room.tiles.map((r) => r.length));
    this.rows = rows;
    this.cols = cols;
    this.cells = [];
    this.gems = [];
    for (let z = 0; z < rows; z++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        const t = room.tiles[z][x] || '.';
        const th = (room.things[z] && room.things[z][x]) || '.';
        if (t === '.') { row.push(null); continue; }
        row.push({ x, z, h: Number(t), thing: th });
        if (START.includes(th)) this.start = { x, z, dir: START.indexOf(th) };
        if (th === '*') this.gems.push(`${x},${z}`);
        if (th === 'F') this.goal = { x, z };
      }
      this.cells.push(row);
    }
    if (!this.start || !this.goal) throw new Error(`Room "${room.title}" needs a robot start and a goal`);
    this.reset();
  }

  reset() {
    this.x = this.start.x;
    this.z = this.start.z;
    this.dir = this.start.dir;
    this.gemsLeft = new Set(this.gems);
    this.collected = 0;
    this.status = 'ready';
    this.actions = 0;
  }

  cell(x, z) {
    return (this.cells[z] && this.cells[z][x]) || null;
  }

  get h() {
    return this.cell(this.x, this.z).h;
  }

  get pos() {
    return { x: this.x, z: this.z, h: this.h, dir: this.dir };
  }

  atGoal() {
    return this.x === this.goal.x && this.z === this.goal.z;
  }

  fail(reason, extra = {}) {
    this.status = 'failed';
    return { type: 'fail', reason, from: this.pos, ...extra };
  }

  step(kind) {
    this.actions++;
    const from = this.pos;
    const x = this.x + DIRS[this.dir][0];
    const z = this.z + DIRS[this.dir][1];
    const c = this.cell(x, z);
    if (x < 0 || z < 0 || x >= this.cols || z >= this.rows) return this.fail('edge', { kind, to: { x, z, h: this.h } });
    if (!c) return this.fail(this.gap, { kind, to: { x, z } });
    if (c.thing === 'C') return this.fail('crate', { kind, to: { x, z, h: c.h } });
    const rise = c.h - this.h;
    if (kind === 'move' && rise > 0) return this.fail('high', { kind, to: { x, z, h: c.h } });
    if (kind === 'jump' && rise > 1) return this.fail('tooHigh', { kind, to: { x, z, h: c.h } });
    this.x = x;
    this.z = z;
    const ev = { type: kind, from, to: this.pos };
    const key = `${x},${z}`;
    if (this.gemsLeft.has(key)) {
      this.gemsLeft.delete(key);
      this.collected++;
      ev.gem = key;
    }
    if (this.atGoal()) {
      this.status = 'won';
      ev.win = true;
    }
    return ev;
  }

  move() { return this.step('move'); }
  jump() { return this.step('jump'); }

  turn(delta) {
    this.actions++;
    const from = this.pos;
    this.dir = (this.dir + delta + 4) % 4;
    return { type: 'turn', delta, from, to: this.pos };
  }

  left() { return this.turn(-1); }
  right() { return this.turn(1); }
}
