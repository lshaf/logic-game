import { CODE_TYPES, codeIconSVG } from './codeblocks.js';

const PAL = { o: '#1e1e1e', w: '#f4f6f8', g: '#b4bec9', d: '#22303c', c: '#4de0ff', y: '#ffd23f', s: '#6b7480', a: '#ffd23f', r: '#e8413c', v: '#46d356' };

const ROBO_SIDE = [
  '....yy....',
  '....yy....',
  '....ss....',
  '.oooooooo.',
  'owwwwwwwwo',
  'owddddddgo',
  'owdcddcdgo',
  'owdcddcdgo',
  'owddddddgo',
  'owwwwwwggo',
  '.oooooooo.',
  '..oo..oo..',
];

const ROBO_TOP = [
  '.oooooooo.',
  'oddddddddo',
  'odcddddcdo',
  'oddddddddo',
  'owwwwwwwwo',
  'owwwyywwwo',
  'owwwyywwwo',
  'owwwwwwwwo',
  'oggggggggo',
  '.oooooooo.',
];

const FACING = ['..oo..', '.oaao.', 'oaaaao', 'oooooo'];

const ARROW = [
  '...ooo...',
  '...oao...',
  '...oao...',
  '...oao...',
  'oooaaaooo',
  '.oaaaaao.',
  '..oaaao..',
  '...oao...',
  '....o....',
];

const ARC = [
  '....aaaa....',
  '..aaaaaaaa..',
  '.aaa....aaa.',
  '.aa......aa.',
  'aaaa.....aa.',
  '.aa.........',
];

const CROSS = ['rr...rr', 'rrr.rrr', '.rrrrr.', '..rrr..', '.rrrrr.', 'rrr.rrr', 'rr...rr'];
const CHECK = ['......vv', '.....vvv', 'vv..vvv.', 'vvvvvv..', '.vvvv...', '..vv....'];

const mirror = (rows) => rows.map((r) => [...r].reverse().join(''));

function sprite(rows, px, pal = {}) {
  let rects = '';
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== '.') rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${pal[ch] || PAL[ch]}"/>`;
  }));
  const w = rows[0].length;
  const h = rows.length;
  return `<svg class="ob-px" width="${w * px}" height="${h * px}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const rich = (s) => esc(s).replace(/\{(\w+)\}/g, (m, t) => (CODE_TYPES[t] ? `<span class="ob-ic" role="img" aria-label="${esc(CODE_TYPES[t].name)}">${codeIconSVG(t, 28)}</span>` : m));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const repInfo = (n) => ({
  title: `Ulangi ${n}x`,
  lines: [`Mengulang blok di sebelah kanannya ${n} kali.`, 'Programmu jadi pendek, tapi Robo tetap jalan jauh!'],
  example: `{rep${n}}{move} sama dengan ${Array(n).fill('Maju').join(', ')}!`,
});

export const SKILL_INFO = {
  move: {
    title: 'Maju',
    lines: ['Robo jalan 1 kotak ke depan.', 'Depan itu arah hadap Robo. Lihat panah kuningnya!', 'Tapi Maju nggak bisa naik ke kotak yang lebih tinggi.'],
    example: '{move}{move} = Robo jalan 2 kotak.',
  },
  left: {
    title: 'Belok Kiri',
    lines: ['Robo berputar ke kiri.', 'Robo tetap di kotaknya, cuma ganti arah hadap.'],
    example: '{left} lalu {move} = Robo jalan ke kiri.',
  },
  right: {
    title: 'Belok Kanan',
    lines: ['Robo berputar ke kanan.', 'Robo tetap di kotaknya, cuma ganti arah hadap.'],
    example: '{right} lalu {move} = Robo jalan ke kanan.',
  },
  jump: {
    title: 'Lompat',
    lines: ['Robo lompat ke depan dan naik ke kotak yang lebih tinggi.', 'Kalau pakai Maju, Robo nabrak!'],
    example: 'Ada kotak tinggi di depan? Pakai {jump}, bukan {move}.',
  },
  rep2: repInfo(2),
  rep3: repInfo(3),
  rep4: repInfo(4),
  func: {
    title: 'Fungsi',
    lines: ['Taruh langkah yang sering dipakai di baris FUNGSI.', 'Lalu panggil semuanya pakai blok bintang.', 'Satu bintang = semua langkah di FUNGSI.'],
    example: 'FUNGSI isinya {move}{right}? Satu {func} menjalankan keduanya.',
  },
  erase: {
    title: 'Hapus',
    lines: ['Ini beliung untuk membersihkan slot.', 'Salah taruh skill? Pakai Hapus di slot itu. Bloknya pecah, slotnya kosong lagi.'],
    example: 'Slot {right} salah? Pakai {erase}, lalu taruh {move}.',
  },
};

const chip = (t = '', cls = '') => `<span class="ob-chip ${cls}">${t ? codeIconSVG(t, 34) : ''}</span>`;
const tiles = (n) => '<i class="ob-tile"></i>'.repeat(n);
const prog = (t) => `<div class="ob-prog"><small>PERINTAH</small>${chip(t, 'ob-exec')}</div>`;
const roboTop = (cls, pos) => `<div class="ob-robo top ${cls}" style="${pos}"><i class="ob-facing">${sprite(FACING, 3)}</i>${sprite(ROBO_TOP, 3)}</div>`;
const roboSide = (cls) => `<div class="ob-robo side ${cls}" style="left:0;top:40px">${sprite(ROBO_SIDE, 3)}</div>`;
const STEP = '<i class="ob-tile" style="left:40px;top:40px"></i><i class="ob-tile" style="left:80px;top:40px"></i>';

const turn = (t) => ['top', prog(t)
  + `<div class="ob-board" style="--cols:3">${tiles(9)}${roboTop(`ob-a-${t}`, 'left:40px;top:40px')}`
  + `<i class="ob-mark ob-a-arc" style="left:36px;top:6px">${sprite(t === 'left' ? ARC : mirror(ARC), 4, { a: CODE_TYPES[t].color })}</i></div>`];

const repeat = (n) => [`top rep ob-n${n}`,
  `<div class="ob-eq"><span class="ob-pair">${chip(`rep${n}`, 'ob-exec-r')}${chip('move', 'ob-exec-r')}</span><b class="ob-eqs">=</b><span class="ob-reveal">${chip('move').repeat(n)}</span></div>`
  + `<div class="ob-board" style="--cols:${n + 1}">${tiles(n + 1)}${roboTop('ob-a-rep face-r', 'left:0;top:0')}</div>`];

const DEMOS = {
  move: () => ['top', prog('move')
    + `<div class="ob-board" style="--cols:4">${tiles(4)}<i class="ob-goal" style="left:40px;top:0"></i>${roboTop('ob-a-move face-r', 'left:0;top:0')}</div>`],
  left: () => turn('left'),
  right: () => turn('right'),
  jump: () => ['side', [
    ['move', 'ob-a-bump', `<i class="ob-mark ob-a-x" style="left:26px;top:8px">${sprite(CROSS, 4)}</i>`],
    ['jump', 'ob-a-hop', `<i class="ob-mark ob-a-ok" style="left:84px;top:8px">${sprite(CHECK, 4)}</i>`],
  ].map(([t, a, mark]) => `<div class="ob-mini">${chip(t, 'ob-exec')}<div class="ob-side">${STEP}${roboSide(a)}${mark}</div></div>`).join('')],
  rep2: () => repeat(2),
  rep3: () => repeat(3),
  rep4: () => repeat(4),
  func: () => ['code func',
    `<div class="ob-prow"><span class="ob-plabel">PERINTAH</span>${chip('func', 'ob-a-star')}${chip()}${chip()}</div>`
    + `<div class="ob-prow f"><span class="ob-plabel">FUNGSI</span><span class="ob-frow">${chip('move')}${chip('right')}${chip('move')}<i class="ob-hl"></i></span></div>`],
  erase: () => {
    const c = CODE_TYPES.right.color;
    const bits = [10, 70, 130, 190, 250, 310].map((a, i) => `<i style="rotate:${a}deg"><b style="background:${i % 2 ? '#ffffff' : c}"></b></i>`).join('');
    return ['code', `<div class="ob-ewrap"><span class="ob-chip big ob-target">${codeIconSVG('right', 44)}</span><i class="ob-bits">${bits}</i><span class="ob-pick">${codeIconSVG('erase', 56)}</span></div>`];
  },
};

function cardHTML(t, heading) {
  const info = SKILL_INFO[t];
  const [cls, demo] = DEMOS[t]();
  return `<p class="ob-ribbon"><span>${esc(heading)}</span></p>`
    + `<div class="ob-head"><span class="ob-big">${codeIconSVG(t, 72)}</span><h2 class="ob-name" id="ob-name">${esc(info.title)}</h2></div>`
    + `<div class="ob-demo ${cls}" aria-hidden="true">${demo}</div>`
    + `<ul class="ob-lines" id="ob-lines">${info.lines.map((l) => `<li>${rich(l)}</li>`).join('')}</ul>`
    + (info.example ? `<p class="ob-example"><b>Contoh</b> ${rich(info.example)}</p>` : '');
}

function openIntro(list, opts) {
  return new Promise((resolve) => {
    const back = document.activeElement;
    const multi = list.length > 1;
    const root = document.createElement('div');
    root.className = 'ob-overlay';
    root.innerHTML = `<div class="panel ob-card" role="dialog" aria-modal="true" aria-labelledby="ob-name" aria-describedby="ob-lines">`
      + `<div class="ob-body"></div><div class="ob-foot${multi ? ' multi' : ''}">`
      + (multi ? `<div class="ob-dots" role="img">${'<i></i>'.repeat(list.length)}</div>` : '')
      + `<button class="mc-btn green big ob-next" type="button"></button></div></div>`;
    const body = root.querySelector('.ob-body');
    const btn = root.querySelector('.ob-next');
    const dots = root.querySelector('.ob-dots');
    let i = 0;
    let last = 0;
    let done = false;

    const render = () => {
      const t = list[i];
      body.style.setProperty('--c', CODE_TYPES[t].color);
      body.innerHTML = cardHTML(t, opts.title || 'Skill Baru!');
      body.classList.remove('in');
      void body.offsetWidth;
      body.classList.add('in');
      btn.innerHTML = i === list.length - 1 ? 'Mengerti!' : 'Lanjut<svg class="ico"><use href="#i-next"/></svg>';
      if (dots) {
        [...dots.children].forEach((d, k) => d.classList.toggle('on', k <= i));
        dots.setAttribute('aria-label', `${i + 1} dari ${list.length}`);
      }
      last = performance.now();
    };

    const close = () => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocus, true);
      root.classList.add('out');
      setTimeout(() => {
        root.remove();
        if (back && back !== document.body && back.isConnected && back.focus) back.focus({ preventScroll: true });
        resolve();
      }, reduced() ? 0 : 160);
    };

    const next = () => {
      if (done || performance.now() - last < 300) return;
      if (i >= list.length - 1) { close(); return; }
      i++;
      render();
      btn.focus({ preventScroll: true });
    };

    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === 'Tab') { e.preventDefault(); btn.focus({ preventScroll: true }); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); if (!e.repeat) next(); }
    };

    const onFocus = (e) => { if (!root.contains(e.target)) btn.focus({ preventScroll: true }); };

    btn.addEventListener('click', next);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus, true);
    render();
    document.body.append(root);
    btn.focus({ preventScroll: true });
  });
}

let queue = Promise.resolve();

export function showSkillIntro(types, opts = {}) {
  const list = [].concat(types ?? []).filter((t) => SKILL_INFO[t] && DEMOS[t]);
  const job = queue.then(() => (list.length ? openIntro(list, opts) : null)).then(() => {});
  queue = job;
  return job;
}

export class Coach {
  constructor() {
    this._on = false;
    this._raf = 0;
    this._key = '';
    this._last = null;
    this._tip = null;
    this._tick = this._tick.bind(this);
  }

  get visible() {
    return this._on;
  }

  show(text, { target = null, placement = 'top', pulse = true } = {}) {
    if (!this._tip) this._build();
    const fresh = !this._on || text !== this._last;
    Object.assign(this, { _last: text, _target: target, _place: placement, _pulse: pulse, _on: true, _key: '' });
    this._tip.hidden = false;
    if (fresh) {
      this._text.innerHTML = rich(text);
      this._tip.classList.remove('pop');
      void this._tip.offsetWidth;
      this._tip.classList.add('pop');
    }
    if (!this._raf) this._tick();
  }

  hide() {
    if (!this._tip) return;
    this._on = false;
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    this._tip.hidden = this._arrow.hidden = this._ring.hidden = true;
  }

  _build() {
    const add = (cls, html) => {
      const e = document.createElement('div');
      e.className = cls;
      e.innerHTML = html;
      e.hidden = true;
      document.body.append(e);
      return e;
    };
    this._ring = add('ob-ring', '');
    this._arrow = add('ob-coach-arrow', `<i>${sprite(ARROW, 4)}</i>`);
    this._tip = add('panel ob-coach', `<span class="ob-coach-face">${sprite(ROBO_SIDE, 2)}</span><p></p>`);
    this._ring.setAttribute('aria-hidden', 'true');
    this._arrow.setAttribute('aria-hidden', 'true');
    this._tip.setAttribute('role', 'status');
    this._text = this._tip.querySelector('p');
  }

  _tick() {
    this._raf = requestAnimationFrame(this._tick);
    const el = typeof this._target === 'string' ? document.querySelector(this._target) : this._target;
    const vw = innerWidth;
    const vh = innerHeight;
    let r = el && el.isConnected ? el.getBoundingClientRect() : null;
    if (r && ((!r.width && !r.height) || r.bottom < 0 || r.right < 0 || r.top > vh || r.left > vw)) r = null;
    this._tip.classList.toggle('banner', !r);
    const bw = this._tip.offsetWidth;
    const bh = this._tip.offsetHeight;
    const key = [vw, vh, bw, bh, this._place, this._pulse, r ? [r.left, r.top, r.width, r.height].map(Math.round).join('/') : '-'].join();
    if (key === this._key) return;
    this._key = key;

    const M = 8;
    const P = 6;
    const A = 40;
    let x;
    let y;
    this._arrow.hidden = !r;
    this._ring.hidden = !r || !this._pulse;
    if (!r) {
      x = (vw - bw) / 2;
      y = 76;
    } else {
      const L = r.left - P;
      const T = r.top - P;
      const R = r.right + P;
      const B = r.bottom + P;
      const cx = (L + R) / 2;
      const cy = (T + B) / 2;
      let p = this._place;
      if (p === 'top' && T - A - bh < M) p = 'bottom';
      else if (p === 'bottom' && B + A + bh > vh - M) p = 'top';
      else if (p === 'left' && L - A - bw < M) p = 'right';
      else if (p === 'right' && R + A + bw > vw - M) p = 'left';
      let ax;
      let ay;
      let rot;
      if (p === 'bottom') { x = cx - bw / 2; y = B + A; ax = cx - 18; ay = B + 6; rot = 180; }
      else if (p === 'left') { x = L - A - bw; y = cy - bh / 2; ax = L - 42; ay = cy - 18; rot = -90; }
      else if (p === 'right') { x = R + A; y = cy - bh / 2; ax = R + 6; ay = cy - 18; rot = 90; }
      else { x = cx - bw / 2; y = T - A - bh; ax = cx - 18; ay = T - 42; rot = 0; }
      this._arrow.style.transform = `translate(${Math.round(ax)}px, ${Math.round(ay)}px) rotate(${rot}deg)`;
      Object.assign(this._ring.style, {
        transform: `translate(${Math.round(L)}px, ${Math.round(T)}px)`,
        width: `${Math.round(R - L)}px`,
        height: `${Math.round(B - T)}px`,
      });
    }
    const clamp = (v, max) => Math.min(Math.max(v, M), Math.max(M, max));
    this._tip.style.transform = `translate(${Math.round(clamp(x, vw - bw - M))}px, ${Math.round(clamp(y, vh - bh - M))}px)`;
  }
}
