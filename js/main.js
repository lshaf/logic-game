import { Game } from './game.js';
import { ROOMS } from './rooms.js';
import { FAIL_TEXT } from './arena.js';
import { CODE_TYPES, codeIconSVG } from './codeblocks.js';
import { LOOK_OPTIONS, DEFAULT_LOOK } from './character.js';
import { showSkillIntro, Coach } from './onboarding.js';
import { sfx, setMuted, isMuted, unlockAudio } from './audio.js';
import { music } from './music.js';

const SAVE_KEY = 'code-island-v2';
const SPEEDS = [1, 2, 0.5];
const SPEED_LABEL = { 0.5: 'x½', 1: 'x1', 2: 'x2' };
const params = new URLSearchParams(location.search);
const DEBUG_UNLOCK_ALL = true;
const unlockAll = DEBUG_UNLOCK_ALL || params.has('unlock');
const $ = (id) => document.getElementById(id);

// ---------- device ----------

function detectDevice() {
  const forced = params.get('device');
  if (forced) return { kind: forced, touch: forced !== 'desktop' };
  const ua = navigator.userAgent;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const touchPoints = navigator.maxTouchPoints || 0;
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const android = /Android/.test(ua);
  const phone = /iPhone|iPod/.test(ua) || (android && /Mobile/.test(ua)) || (navigator.userAgentData && navigator.userAgentData.mobile && Math.min(screen.width, screen.height) < 600);
  if (phone) return { kind: 'phone', touch: true };
  if (iPad || android || (coarse && touchPoints > 0)) return { kind: 'tablet', touch: true };
  return { kind: 'desktop', touch: false };
}

const device = detectDevice();
document.body.classList.add(`device-${device.kind}`);
if (device.touch) document.body.classList.add('device-touch');

// ---------- save ----------

const save = loadSave();
function loadSave() {
  const base = { stars: {}, code: {}, unlocked: {}, seenSkills: [], look: { ...DEFAULT_LOOK }, muted: false, musicOn: true, speed: 1, level: 0, seenHelp: false };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY)) || {};
    return { ...base, ...s, unlocked: s.unlocked || {}, seenSkills: s.seenSkills || [], look: { ...DEFAULT_LOOK, ...(s.look || {}) } };
  } catch {
    return base;
  }
}
function persist() {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

try { await Promise.all([document.fonts.load('700 40px "Atkinson Hyperlegible"'), document.fonts.load('700 40px "Monocraft"')]); } catch { /* offline: fallback font */ }

if (!LOOK_OPTIONS.hairStyle.includes(save.look.hairStyle)) save.look.hairStyle = DEFAULT_LOOK.hairStyle;
const game = new Game($('game'), $('labels'), save.look, { lowPower: device.touch });
game.setLook(save.look);
game.speed = save.speed;
setMuted(save.muted);

let levelIndex = 0;
let skills = { list: [], unlocked: [] };

// ---------- HUD ----------

let promptText = null;
game.on('prompt', (text) => {
  promptText = text;
  $('prompt').hidden = !text;
  if (text) $('prompt-text').textContent = text;
  updateActButton();
});

let nameTimer = 0;
game.on('held', (type) => {
  coachEvent('held', type);
  document.querySelectorAll('.hslot').forEach((b) => b.classList.toggle('on', b.dataset.type === type));
  const el = $('item-name');
  el.textContent = type ? CODE_TYPES[type].name : 'Tangan kosong';
  el.classList.add('show');
  clearTimeout(nameTimer);
  nameTimer = setTimeout(() => el.classList.remove('show'), 1400);
  updateActButton();
});

game.on('skills', (s) => {
  skills = s;
  save.unlocked[levelIndex] = s.unlocked.filter((t) => t !== 'erase');
  persist();
  renderHotbar();
});

game.on('unlock', (types) => {
  toast(`✨ Skill baru: ${types.map((t) => CODE_TYPES[t].name).join(', ')}!`, 'unlock');
  setTimeout(() => introduce(types), 900);
});

game.on('program', (prog) => {
  coachEvent('program', prog);
  save.code[levelIndex] = prog;
  persist();
  renderProgram(prog);
});

game.on('highlight', (at) => {
  document.querySelectorAll('.pslot.on').forEach((e) => e.classList.remove('on'));
  if (at) {
    const el = document.querySelector(`.pslot[data-row="${at.row}"][data-i="${at.slot}"]`);
    if (el) el.classList.add('on');
  }
});

game.on('toast', (t) => toast(t, 'info'));
game.on('button', () => runOrStop());

function updateActButton() {
  const btn = $('t-act');
  const held = game.held;
  let label = 'Pakai';
  if (promptText) {
    if (promptText.startsWith('Hapus')) label = 'Hapus';
    else if (promptText.startsWith('Jalankan')) label = 'Start';
    else if (promptText.startsWith('Stop')) label = 'Stop';
    else if (held) label = 'Taruh';
  }
  $('t-act-label').textContent = label;
  btn.classList.toggle('idle', !promptText);
}

function renderHotbar() {
  const bar = $('hotbar');
  bar.innerHTML = '';
  skills.list.forEach((type, i) => {
    const b = document.createElement('button');
    const locked = !skills.unlocked.includes(type);
    b.className = `hslot${locked ? ' locked' : ''}${game.held === type ? ' on' : ''}`;
    b.dataset.type = type;
    b.setAttribute('aria-label', `${CODE_TYPES[type].name}${locked ? ' (terkunci)' : ''}`);
    b.title = CODE_TYPES[type].name;
    b.innerHTML = `<span class="key">${i + 1}</span>${codeIconSVG(type, device.touch ? 44 : 38)}${locked ? '<svg class="lock ico"><use href="#i-lock"/></svg>' : ''}`;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      unlockAudio();
      game.selectSkill(type);
    });
    bar.append(b);
  });
}

let lastProg = null;
function renderProgram(prog) {
  const room = ROOMS[levelIndex];
  const prev = lastProg;
  lastProg = { main: [...prog.main], func: [...prog.func] };
  const row = (name, list, label) => {
    if (!list.length) return '';
    const cells = list.map((t, i) => {
      const pop = prev && t && prev[name] && prev[name][i] !== t ? ' pop' : '';
      return `<div class="pslot${pop}" data-row="${name}" data-i="${i}"><span class="n">${i + 1}</span>${t ? codeIconSVG(t, 26) : ''}</div>`;
    }).join('');
    return `<div class="prow ${name}"><span class="prow-label">${label}</span>${cells}</div>`;
  };
  const used = prog.main.filter(Boolean).length + prog.func.filter(Boolean).length;
  const good = used > 0 && used <= room.par;
  $('program').innerHTML = row('main', prog.main, 'PERINTAH') + row('func', prog.func, 'FUNGSI')
    + `<div class="pcount${good ? ' good' : ''}"><span>🧩 <b>${used}</b> blok</span><span>⭐ target ${room.par}</span></div>`;
}

function blockChip(type) {
  return `<span class="bchip">${codeIconSVG(type, 22)}${CODE_TYPES[type].name}</span>`;
}

function isUnlocked(i) {
  return unlockAll || i === 0 || save.stars[i - 1] > 0 || save.stars[i] > 0;
}

const STAR_PX = [
  '....#....',
  '...#h#...',
  '...#h#...',
  '####h####',
  '.#hh####.',
  '..#####..',
  '..##.##..',
  '.##...##.',
  '##.....##',
];

function starIcon(on, size) {
  const fill = on ? { '#': '#ffc81e', h: '#fff3a0' } : { '#': '#8b8b8b', h: '#b4b4b4' };
  const edge = on ? '#7a4a00' : '#3a3a3a';
  let out = '';
  let rects = '';
  STAR_PX.forEach((row, y) => row.split('').forEach((ch, x) => {
    if (ch === '.') return;
    out += `<rect x="${x}" y="${y}" width="1" height="1" fill="${edge}" transform="translate(0.35 0.35)"/>`;
    rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${fill[ch]}"/>`;
  }));
  return `<svg class="star-icon${on ? ' on' : ''}" width="${size}" height="${size}" viewBox="-0.3 -0.3 9.9 9.9" shape-rendering="crispEdges" aria-hidden="true">${out}${rects}</svg>`;
}

function starsHTML(n, size) {
  return [0, 1, 2].map((i) => starIcon(i < n, size)).join('');
}

function loadLevel(i, showStory = true) {
  coachStop();
  closeOverlays();
  setRunUI(false);
  hideToast();
  levelIndex = i;
  save.level = i;
  persist();
  const room = ROOMS[i];
  lastProg = null;
  game.loadRoom(i, { ...(save.code[i] || {}), unlocked: save.unlocked[i] || [] });
  $('level-num').textContent = `Level ${i + 1}`;
  $('level-name').textContent = room.title;
  $('level-stars').innerHTML = starsHTML(save.stars[i] || 0, 30);
  $('level-stars').setAttribute('aria-label', `${save.stars[i] || 0} dari 3 bintang`);
  const gems = game.arena.gems.length;
  $('goal-item').textContent = room.item;
  $('goal-text').textContent = gems ? `Antar Robo ke tujuan 🏁 dan ambil ${gems} ⭐` : 'Antar Robo ke tujuan 🏁';
  renderProgram(game.program());
  music.play(room.decor, i);
  syncMusic();
  if (showStory) openStory();
}

// ---------- run ----------

function setRunUI(on) {
  $('run-label').textContent = on ? 'Stop' : 'Start';
  $('run-use').setAttribute('href', on ? '#i-stop' : '#i-play');
  $('btn-run').classList.toggle('running', on);
}

async function runOrStop() {
  unlockAudio();
  if (game.running) {
    game.stopRun();
    setRunUI(false);
    return;
  }
  hideToast();
  coachEvent('run');
  setRunUI(true);
  const res = await game.run();
  if (res.status === 'stopped') return;
  setRunUI(false);
  if (res.status === 'empty') toast('Taruh skill di slot PERINTAH dulu, ya!', 'info');
  else if (res.status === 'won') onWin(res);
  else if (res.status === 'failed') toast(FAIL_TEXT[res.reason] || 'Ups!');
  else toast(FAIL_TEXT.notFinished);
}

function onWin(res) {
  const room = ROOMS[levelIndex];
  const gemsOk = res.collected === res.total;
  const parOk = res.blocksUsed <= room.par;
  const stars = 1 + (gemsOk ? 1 : 0) + (parOk ? 1 : 0);
  save.stars[levelIndex] = Math.max(save.stars[levelIndex] || 0, stars);
  persist();
  $('level-stars').innerHTML = starsHTML(save.stars[levelIndex], 30);
  $('level-stars').setAttribute('aria-label', `${save.stars[levelIndex]} dari 3 bintang`);
  const idx = levelIndex;
  setTimeout(() => {
    if (idx !== levelIndex || game.running) return;
    const last = levelIndex === ROOMS.length - 1;
    $('win-title').textContent = stars === 3 ? 'Perfect!' : 'Level Clear!';
    $('win-stars').innerHTML = [0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}" style="animation-delay:${i * 0.18}s">${starIcon(i < stars, 84)}</span>`).join('');
    $('win-story').textContent = room.win;
    const items = [
      [true, '🏁 Robo sampai di tujuan'],
      [gemsOk, res.total ? `⭐ Dapat ${res.collected} dari ${res.total} bintang` : '⭐ Nggak ada bintang di sini, bonus!'],
      [parOk, `🧩 Pakai ${res.blocksUsed} blok (target: ${room.par} atau kurang)`],
    ];
    $('win-list').innerHTML = items.map(([ok, t]) => `<li class="${ok ? '' : 'miss'}">${ok ? '✅' : '⬜'} ${t}</li>`).join('');
    let tip = '';
    if (!gemsOk) tip = 'Bisa ambil semua bintang juga?';
    else if (!parOk) tip = room.blocks.includes('rep2') ? 'Bisa pakai blok lebih sedikit? Coba Ulangi atau Fungsi!' : 'Bisa pakai blok lebih sedikit?';
    $('win-tip').textContent = tip;
    $('next-label').textContent = last ? 'Pilih Level' : 'Next';
    openOverlay('win-modal');
  }, 1500);
}

// ---------- toast ----------

let toastTimer = 0;
function toast(text, kind = '') {
  const t = $('toast');
  t.textContent = text;
  t.className = `toast ${kind}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 4500);
}
function hideToast() {
  $('toast').hidden = true;
}

// ---------- overlays ----------

const OVERLAYS = ['story-modal', 'help-modal', 'levels-modal', 'win-modal'];

function syncPause() {
  game.paused = OVERLAYS.some((id) => !$(id).hidden) || !$('style-panel').hidden;
  if (game.paused) game.setJoystick(0, 0);
}

function openOverlay(id) {
  OVERLAYS.forEach((o) => { $(o).hidden = o !== id; });
  syncPause();
}

function closeOverlays() {
  OVERLAYS.forEach((o) => { $(o).hidden = true; });
  if (!$('style-panel').hidden) closeStyle();
  syncPause();
}

function openStory() {
  const room = ROOMS[levelIndex];
  $('story-item').textContent = room.item;
  $('story-chapter').textContent = `Level ${levelIndex + 1} dari ${ROOMS.length}`;
  $('story-title').textContent = room.title;
  $('story-text').textContent = room.story;
  openOverlay('story-modal');
}

function openHelp() {
  sfx.click();
  $('shape-guide').innerHTML = Object.keys(CODE_TYPES).filter((t) => t !== 'rep3' && t !== 'rep4').map(blockChip).join('');
  openOverlay('help-modal');
}

function openLevels() {
  sfx.click();
  const grid = $('level-grid');
  grid.innerHTML = '';
  ROOMS.forEach((room, i) => {
    const b = document.createElement('button');
    const open = isUnlocked(i);
    b.className = `mc-btn level-btn${open ? '' : ' locked'}${i === levelIndex ? ' current' : ''}`;
    b.innerHTML = `<span class="num">${open ? i + 1 : '<svg class="ico"><use href="#i-lock"/></svg>'}</span><span class="name">${room.title}</span><span class="s">${starsHTML(save.stars[i] || 0, 28)}</span>`;
    b.disabled = !open;
    b.onclick = () => { sfx.click(); loadLevel(i); };
    grid.append(b);
  });
  openOverlay('levels-modal');
}

// ---------- avatar panel ----------

const LABELS = {
  hairStyle: { none: 'Botak', short: 'Pendek', long: 'Panjang', pigtails: 'Kuncir Dua', bun: 'Cepol' },
  hat: { none: 'Nggak pakai', cap: 'Topi', crown: 'Mahkota', bunny: 'Kelinci', cat: 'Kucing', flower: 'Bunga', party: 'Pesta' },
};
const GROUPS = [
  ['skin', 'Warna kulit'],
  ['hairStyle', 'Rambut'],
  ['hair', 'Warna rambut'],
  ['hat', 'Aksesoris kepala'],
  ['shirt', 'Baju'],
  ['pants', 'Celana'],
];

function buildStyleOptions() {
  const box = $('style-options');
  box.innerHTML = '';
  for (const [key, title] of GROUPS) {
    const g = document.createElement('div');
    g.className = 'opt-group';
    g.innerHTML = `<h3>${title}</h3>`;
    const row = document.createElement('div');
    row.className = 'swatches';
    for (const val of LOOK_OPTIONS[key]) {
      const b = document.createElement('button');
      const isColor = val.startsWith('#');
      b.className = `${isColor ? 'swatch' : 'mc-btn opt'}${save.look[key] === val ? ' on' : ''}`;
      if (isColor) {
        b.style.background = val;
        b.setAttribute('aria-label', `${title} ${val}`);
      } else {
        b.textContent = LABELS[key][val];
      }
      b.onclick = () => {
        sfx.pop();
        save.look[key] = val;
        game.setLook(save.look);
        persist();
        row.querySelectorAll('.on').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
      };
      row.append(b);
    }
    g.append(row);
    box.append(g);
  }
}

function openStyle() {
  sfx.click();
  OVERLAYS.forEach((o) => { $(o).hidden = true; });
  $('name-input').value = save.look.name;
  buildStyleOptions();
  $('style-panel').hidden = false;
  $('game').classList.add('styling');
  game.focusPlayer(true);
  syncPause();
}

function closeStyle() {
  $('style-panel').hidden = true;
  $('game').classList.remove('styling');
  game.focusPlayer(false);
  syncPause();
}

$('name-input').addEventListener('input', (e) => {
  save.look.name = e.target.value.trim();
  game.setLook(save.look);
  persist();
});

// ---------- touch controls ----------

function enableTouch() {
  $('touch').hidden = false;
}
if (device.touch) enableTouch();
window.addEventListener('touchstart', enableTouch, { once: true, passive: true });

const joy = $('joy');
const knob = $('joy-knob');
let joyId = null;
const joyMove = (e) => {
  const r = joy.getBoundingClientRect();
  let x = e.clientX - (r.left + r.width / 2);
  let y = e.clientY - (r.top + r.height / 2);
  const max = r.width / 2 - 12;
  const len = Math.hypot(x, y);
  if (len > max) { x = (x / len) * max; y = (y / len) * max; }
  knob.style.transform = `translate(${x}px, ${y}px)`;
  game.setJoystick(x / max, y / max);
};
joy.addEventListener('pointerdown', (e) => { unlockAudio(); joyId = e.pointerId; try { joy.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } joyMove(e); });
joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = (e) => {
  if (e.pointerId !== joyId) return;
  joyId = null;
  knob.style.transform = '';
  game.setJoystick(0, 0);
};
joy.addEventListener('pointerup', joyEnd);
joy.addEventListener('pointercancel', joyEnd);
$('t-act').addEventListener('pointerdown', (e) => { e.preventDefault(); unlockAudio(); game.act(); });
$('t-jump').addEventListener('pointerdown', (e) => { e.preventDefault(); game.jump(); });

// ---------- fullscreen ----------

const fsEnabled = document.fullscreenEnabled || document.webkitFullscreenEnabled;
if (fsEnabled) $('btn-full').hidden = false;
async function toggleFullscreen() {
  sfx.click();
  const el = document.documentElement;
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      await (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    }
  } catch { /* fullscreen refused */ }
}

// ---------- onboarding: new skill intro + coach ----------

const coach = new Coach();
let coachSteps = [];

function coachStop() {
  coachSteps = [];
  coach.hide();
}

function coachShow() {
  const step = coachSteps[0];
  if (!step) { coach.hide(); return; }
  coach.show(step.text, { target: step.target, placement: step.placement || 'top' });
}

function coachEvent(kind, data) {
  const step = coachSteps[0];
  if (!step || !step.done(kind, data)) return;
  coachSteps.shift();
  sfx.pop();
  coachShow();
}

function countOf(prog, type) {
  return [...prog.main, ...prog.func].filter((t) => t === type).length;
}

function coachFor(type) {
  const name = CODE_TYPES[type].name;
  const steps = [{
    text: `Pilih skill ${name} di hotbar`,
    target: `.hslot[data-type="${type}"]`,
    done: (k, d) => k === 'held' && d === type,
  }];
  if (type === 'erase') {
    steps.push({
      text: device.touch ? 'Dekati blok yang salah, lalu tekan Hapus' : 'Dekati blok yang salah, lalu tekan E',
      target: device.touch ? '#t-act' : null,
      done: (k, d) => k === 'held' && d !== 'erase',
    });
    return steps;
  }
  const before = countOf(game.program(), type);
  steps.push({
    text: device.touch ? 'Jalan ke slot PERINTAH, lalu tekan tombol Pakai' : 'Jalan ke slot PERINTAH, lalu tekan E',
    target: device.touch ? '#t-act' : '#program',
    placement: device.touch ? 'top' : 'bottom',
    done: (k, d) => k === 'program' && countOf(d, type) > before,
  });
  if (type === 'func') {
    steps.push({
      text: 'Isi baris FUNGSI (slot pink) dengan langkah-langkah, lalu panggil pakai bintang',
      target: '#program',
      placement: 'bottom',
      done: (k) => k === 'run',
    });
  }
  if (levelIndex === 0) {
    steps.push({
      text: 'Taruh lagi sampai Robo bisa sampai, lalu tekan START!',
      target: '#btn-run',
      done: (k) => k === 'run',
    });
  }
  return steps;
}

async function introduce(types) {
  const fresh = types.filter((t) => !save.seenSkills.includes(t));
  if (!fresh.length) return;
  save.seenSkills.push(...fresh);
  persist();
  game.paused = true;
  try {
    await showSkillIntro(fresh);
  } finally {
    syncPause();
  }
  const main = fresh.find((t) => t !== 'erase') || fresh[0];
  coachSteps = coachFor(main);
  coachShow();
}

// ---------- music ----------

function syncMusic() {
  music.setEnabled(save.musicOn && !save.muted && document.visibilityState === 'visible');
  $('music-use').setAttribute('href', save.musicOn ? '#i-music' : '#i-music-off');
}
document.addEventListener('visibilitychange', syncMusic);
window.addEventListener('pointerdown', () => { unlockAudio(); syncMusic(); }, { once: true });

// ---------- buttons & keys ----------

$('btn-run').onclick = () => { sfx.click(); runOrStop(); };
$('btn-reset').onclick = () => { sfx.click(); unlockAudio(); game.stopRun(); setRunUI(false); hideToast(); };
$('btn-speed').onclick = () => {
  sfx.click();
  save.speed = SPEEDS[(SPEEDS.indexOf(save.speed) + 1) % SPEEDS.length];
  game.speed = save.speed;
  $('btn-speed').textContent = SPEED_LABEL[save.speed];
  persist();
};
$('btn-view').onclick = () => { sfx.click(); game.toggleArenaView(); };
$('btn-full').onclick = toggleFullscreen;
$('btn-story').onclick = () => { sfx.click(); openStory(); };
$('btn-story-go').onclick = () => {
  unlockAudio();
  sfx.click();
  closeOverlays();
  if (device.touch && fsEnabled && !document.fullscreenElement && !save.seenHelp) toggleFullscreen();
  save.seenHelp = true;
  persist();
  const fresh = skills.unlocked.filter((t) => !save.seenSkills.includes(t) && (t !== 'erase' || levelIndex > 0));
  introduce(fresh);
};
$('btn-help').onclick = openHelp;
$('btn-levels').onclick = openLevels;
$('btn-style').onclick = () => ($('style-panel').hidden ? openStyle() : (sfx.click(), closeStyle()));
$('btn-style-close').onclick = () => { sfx.click(); closeStyle(); };
$('btn-sound').onclick = () => {
  setMuted(!isMuted());
  save.muted = isMuted();
  persist();
  $('sound-use').setAttribute('href', save.muted ? '#i-mute' : '#i-sound');
  syncMusic();
  sfx.click();
};
$('btn-music').onclick = () => {
  unlockAudio();
  save.musicOn = !save.musicOn;
  persist();
  syncMusic();
  sfx.click();
};
$('btn-again').onclick = () => { sfx.click(); closeOverlays(); game.stopRun(); };
$('btn-next').onclick = () => {
  sfx.click();
  if (levelIndex < ROOMS.length - 1) loadLevel(levelIndex + 1);
  else openLevels();
};
document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => { sfx.click(); closeOverlays(); }));
for (const id of ['levels-modal', 'help-modal']) $(id).addEventListener('click', (e) => { if (e.target.id === id) closeOverlays(); });

window.addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (e.code === 'Escape') closeOverlays();
  const m = /^Digit([1-9])$/.exec(e.code);
  if (m && !game.paused) {
    const type = skills.list[Number(m[1]) - 1];
    if (type) { unlockAudio(); game.selectSkill(type); }
  }
});
document.addEventListener('pointerup', (e) => {
  const b = e.target.closest && e.target.closest('button');
  if (b) setTimeout(() => b.blur(), 0);
});
document.addEventListener('contextmenu', (e) => e.preventDefault());

$('btn-speed').textContent = SPEED_LABEL[save.speed] || 'x1';
$('sound-use').setAttribute('href', save.muted ? '#i-mute' : '#i-sound');

const startAt = Math.min(save.level || 0, ROOMS.length - 1);
loadLevel(isUnlocked(startAt) ? startAt : 0);
