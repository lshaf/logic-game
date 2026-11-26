import { VoxelWorld } from './voxel.js';

// ---------------------------------------------------------------------------
// Rooms — easy to edit!
//
// Story: 30 chapters. A storm put out the Code Island lighthouse and Robo collects
// the parts (the item floating over each goal) to light it again.
//
// tiles:  stage grid, one character per square. '.' = hole (water/lava), 1-5 = height
//         (max 10 wide, 7 deep)
// things: N E S W = Robo start (facing North/East/South/West), F = goal, * = collectible star, C = crate
// blocks: code blocks available in the room (move, left, right, jump, rep2, rep3, rep4, func)
// perch:  skills locked until the player climbs the high platform and grabs the skill orb
// slots / funcSlots: number of command slots, par: block count for the 3rd star
// solution: one reference answer that wins with every star in exactly `par` blocks
//           (not shown to players)
// ---------------------------------------------------------------------------

export const ROOM_W = 22;
export const ROOM_D = 18;
export const WALL_H = 5;

const THEMES = {
  home: { floor: 'planks_oak', wall: 'planks_birch', pillar: 'log_oak', trim: 'planks_dark', rug: ['wool_red', 'wool_yellow'] },
  library: { floor: 'planks_dark', wall: 'stone_bricks', pillar: 'log_oak', trim: 'planks_oak', rug: ['wool_blue', 'wool_yellow'] },
  garden: { floor: 'grass', wall: 'glass', pillar: 'log_birch', trim: 'planks_birch', rug: null, noWindows: true },
  cave: { floor: 'stone', wall: 'cobble', pillar: 'stone', trim: 'cobble', rug: null, noWindows: true },
  snow: { floor: 'snow', wall: 'snow', pillar: 'ice', trim: 'quartz', rug: ['wool_cyan', 'wool_white'] },
  desert: { floor: 'sand', wall: 'sandstone', pillar: 'sandstone', trim: 'sandstone', rug: ['wool_orange', 'wool_yellow'] },
  workshop: { floor: 'stone', wall: 'bricks', pillar: 'iron', trim: 'planks_dark', rug: null },
  castle: { floor: 'stone_bricks', wall: 'stone_bricks', pillar: 'cobble', trim: 'cobble', rug: ['wool_red', 'wool_yellow'] },
  magma: { floor: 'basalt', wall: 'dark_bricks', pillar: 'basalt', trim: 'dark_bricks', rug: null, gap: 'lava', noWindows: true },
  crystal: { floor: 'quartz', wall: 'quartz', pillar: 'crystal', trim: 'quartz', rug: ['wool_purple', 'wool_cyan'] },
};

const BASIC = ['move', 'left', 'right'];
const WITH_JUMP = [...BASIC, 'jump'];
const WITH_REPEAT = [...WITH_JUMP, 'rep2', 'rep3', 'rep4'];
const ALL = [...WITH_REPEAT, 'func'];

export const ROOMS = [
  {
    title: 'Kamar Kayu', decor: 'home', theme: THEMES.home, item: '🔋',
    story: 'Badai semalam bikin Mercusuar Code Island padam! Robo mau memperbaikinya, tapi baterainya lemah. 🔋 Taruh skill Maju di slot PERINTAH, lalu tekan tombol merah START.',
    win: 'Ting! Baterai penuh. Robo siap berpetualang!',
    blocks: ['move'], slots: 5, funcSlots: 0, par: 3,
    tiles: ['1111'],
    things: ['E..F'],
    solution: { main: ['move', 'move', 'move'], func: [] },
  },
  {
    title: 'Rumah Kaca', decor: 'garden', theme: THEMES.garden, item: '🧭',
    story: 'Biar nggak tersesat, Robo butuh kompas. 🧭 Kompasnya ada di balik tikungan. Ini skill baru: Belok Kanan! Robo berputar ke kanan tanpa pindah kotak.',
    win: 'Kompas ketemu! Jarumnya menunjuk ke mercusuar.',
    blocks: ['move', 'right'], slots: 6, funcSlots: 0, par: 5,
    tiles: ['111', '..1', '..1'],
    things: ['E..', '...', '..F'],
    solution: { main: ['move', 'move', 'right', 'move', 'move'], func: [] },
  },
  {
    title: 'Perpustakaan', decor: 'library', theme: THEMES.library, item: '🗺️',
    story: 'Di perpustakaan ada peta Code Island! 🗺️ Tapi tikungannya ke arah lain. Coba skill baru: Belok Kiri.',
    win: 'Petanya lengkap! Sekarang Robo tahu jalan ke mercusuar.',
    blocks: ['move', 'left'], slots: 7, funcSlots: 0, par: 6,
    tiles: ['111', '..1', '..1', '..1'],
    things: ['F..', '...', '...', '..N'],
    solution: { main: ['move', 'move', 'move', 'left', 'move', 'move'], func: [] },
  },
  {
    title: 'Gudang Peti', decor: 'workshop', theme: THEMES.workshop, item: '🔩',
    story: 'Lampu mercusuar butuh baut emas. 🔩 Bautnya ada di gudang yang penuh peti. Pakai Belok Kiri dan Belok Kanan biar Robo nggak nabrak!',
    win: 'Baut emas sudah di tangan. Satu bagian beres!',
    blocks: BASIC, slots: 9, funcSlots: 0, par: 8,
    tiles: ['11111', '11111', '11111'],
    things: ['E..CC', 'CC.CC', '....F'],
    solution: { main: ['move', 'move', 'right', 'move', 'move', 'left', 'move', 'move'], func: [] },
  },
  {
    title: 'Halaman Salju', decor: 'snow', theme: THEMES.snow, item: '🧤',
    story: 'Brrr, dingin! Robo butuh sarung tangan hangat. 🧤 Lihat Bintang ⭐ yang berkilau? Ambil semua Bintang di jalan biar dapat bonus!',
    win: 'Tangan Robo hangat, Bintangnya juga terkumpul!',
    blocks: BASIC, slots: 8, funcSlots: 0, par: 6,
    tiles: ['1111', '1..1', '1111'],
    things: ['*.*F', '....', 'N...'],
    solution: { main: ['move', 'move', 'right', 'move', 'move', 'move'], func: [] },
  },
  {
    title: 'Oasis Gurun', decor: 'desert', theme: THEMES.desert, item: '🔌',
    story: 'Kabel mercusuar terbang terbawa angin sampai ke gurun. 🔌 Jalan pintasnya dekat, tapi Bintang ada di jalan memutar. Kamu pilih yang mana?',
    win: 'Kabelnya ketemu, panjang dan masih bagus!',
    blocks: BASIC, slots: 9, funcSlots: 0, par: 8,
    tiles: ['111', '1.1', '111'],
    things: ['E.*', '...', 'F.*'],
    solution: { main: ['move', 'move', 'right', 'move', 'move', 'right', 'move', 'move'], func: [] },
  },
  {
    title: 'Dapur Hangat', decor: 'home', theme: THEMES.home, item: '🍪',
    story: 'Wangi kue energi dari dapur! 🍪 Tapi ada Bintang di ujung lorong buntu. Ambil Bintangnya, lalu putar balik: belok dua kali ke arah yang sama.',
    win: 'Nyam! Kue energinya bikin Robo makin semangat.',
    blocks: BASIC, slots: 9, funcSlots: 0, par: 8,
    tiles: ['111', '.1.', '.1.'],
    things: ['E.*', '.*.', '.F.'],
    solution: { main: ['move', 'move', 'right', 'right', 'move', 'left', 'move', 'move'], func: [] },
  },
  {
    title: 'Gua Batu', decor: 'cave', theme: THEMES.cave, item: '🔦',
    story: 'Gelap banget di gua! 🔦 Senter ada di atas batu yang tinggi. Maju nggak bisa naik, jadi pakai skill baru: Lompat! Lompat bisa naik satu kotak.',
    win: 'Senternya nyala! Gua jadi terang benderang.',
    blocks: ['move', 'jump'], slots: 6, funcSlots: 0, par: 5,
    tiles: ['112233'],
    things: ['E....F'],
    solution: { main: ['move', 'jump', 'move', 'jump', 'move'], func: [] },
  },
  {
    title: 'Bukit Es', decor: 'snow', theme: THEMES.snow, item: '🔍',
    story: 'Lensa besar mercusuar tersangkut di bukit es. 🔍 Jalannya naik, turun, lalu belok. Ingat: turun boleh pakai Maju, naik harus Lompat!',
    win: 'Lensanya bening dan nggak retak. Hore!',
    blocks: WITH_JUMP, slots: 9, funcSlots: 0, par: 8,
    tiles: ['1232', '...1', '..21'],
    things: ['E.*.', '....', '..F.'],
    solution: { main: ['jump', 'jump', 'move', 'right', 'move', 'move', 'right', 'jump'], func: [] },
  },
  {
    title: 'Tangga Kuil', decor: 'desert', theme: THEMES.desert, item: '⚙️',
    story: 'Roda gigi mercusuar ada di kuil tua. ⚙️ Tangganya naik turun dan belok-belok. Hati-hati: batu yang terlalu tinggi nggak bisa dilompati!',
    win: 'Roda giginya berputar lagi. Krek, krek, beres!',
    blocks: WITH_JUMP, slots: 9, funcSlots: 0, par: 8,
    tiles: ['123..', '..2..', '..321'],
    things: ['E.*..', '.....', '..*.F'],
    solution: { main: ['jump', 'jump', 'right', 'move', 'jump', 'left', 'move', 'move'], func: [] },
  },
  {
    title: 'Jembatan Kastil', decor: 'castle', theme: THEMES.castle, item: '🔔',
    story: 'Lonceng mercusuar dibawa ke kastil. 🔔 Jalannya lurus, tapi slotnya cuma 3! Skill baru Ulangi masih terkunci di panggung tinggi. Panjat dan ambil bola skill-nya!',
    win: 'Ding dong! Loncengnya berbunyi nyaring.',
    blocks: ['move', 'rep2', 'rep3', 'rep4'], perch: ['rep2', 'rep3', 'rep4'], slots: 3, funcSlots: 0, par: 2,
    tiles: ['11111'],
    things: ['E.*.F'],
    solution: { main: ['rep4', 'move'], func: [] },
  },
  {
    title: 'Kebun Lebah', decor: 'garden', theme: THEMES.garden, item: '🧲',
    story: 'Magnet ajaib jatuh di kebun lebah. 🧲 Ulangi bikin blok berikutnya jalan berkali-kali. Hitung dulu kotaknya: berapa ke kanan, berapa ke atas?',
    win: 'Magnetnya nempel! Baut-baut jadi gampang diangkut.',
    blocks: ['move', 'left', 'right', 'rep2', 'rep3', 'rep4'], slots: 6, funcSlots: 0, par: 5,
    tiles: ['...1', '...1', '...1', '...1', '1111'],
    things: ['...F', '...*', '....', '....', 'E.*.'],
    solution: { main: ['rep3', 'move', 'left', 'rep4', 'move'], func: [] },
  },
  {
    title: 'Menara Pasir', decor: 'desert', theme: THEMES.desert, item: '💧',
    story: 'Panas sekali! Robo haus. 💧 Botol air ada di bawah menara pasir. Naik tangga dulu, lalu turun. Ulangi juga bisa dipakai buat Lompat, lho!',
    win: 'Segaaar! Robo siap jalan lagi.',
    blocks: WITH_REPEAT, slots: 6, funcSlots: 0, par: 5,
    tiles: ['54321', '4....', '3....', '2....', '1....'],
    things: ['*...F', '.....', '*....', '.....', 'N....'],
    solution: { main: ['rep4', 'jump', 'right', 'rep4', 'move'], func: [] },
  },
  {
    title: 'Jembatan Es', decor: 'snow', theme: THEMES.snow, item: '🧣',
    story: 'Syal hangat Robo ada di ujung jembatan es: 9 langkah! 🧣 Slotnya cuma 3. Rahasianya: taruh Ulangi di depan Ulangi. 3 kali 3 sama dengan 9!',
    win: 'Syalnya hangat! Robo nggak menggigil lagi.',
    blocks: ['move', 'rep2', 'rep3', 'rep4'], slots: 3, funcSlots: 0, par: 3,
    tiles: ['1111111111'],
    things: ['E..*..*..F'],
    solution: { main: ['rep3', 'rep3', 'move'], func: [] },
  },
  {
    title: 'Tembok Kastil', decor: 'castle', theme: THEMES.castle, item: '🗝️',
    story: 'Kunci gudang mercusuar disimpan di tembok kastil. 🗝️ Tangganya panjang: 6 kali Lompat. Pakai Ulangi di dalam Ulangi lagi, terus turun ke kunci!',
    win: 'Klik! Kuncinya pas. Gudang mercusuar terbuka.',
    blocks: WITH_REPEAT, slots: 6, funcSlots: 0, par: 6,
    tiles: ['1122334', '......3', '......2', '......1'],
    things: ['E..*...', '.......', '......*', '......F'],
    solution: { main: ['rep3', 'rep2', 'jump', 'right', 'rep3', 'move'], func: [] },
  },
  {
    title: 'Bengkel Robo', decor: 'workshop', theme: THEMES.workshop, item: '🔧',
    story: 'Roda Robo bunyi krek-krek! 🔧 Kunci pas ada di ujung tangga zig-zag. Skill baru Fungsi ⭐ terkunci di panggung tinggi. Isi baris FUNGSI, lalu panggil pakai blok bintang!',
    win: 'Rodanya sudah kencang. Robo jalan mulus!',
    blocks: ['move', 'left', 'right', 'func'], perch: ['func'], slots: 4, funcSlots: 4, par: 7,
    tiles: ['11..', '.11.', '..11', '...1'],
    things: ['E...', '.*..', '..*.', '...F'],
    solution: { main: ['func', 'func', 'func'], func: ['move', 'right', 'move', 'left'] },
  },
  {
    title: 'Kolam Teratai', decor: 'garden', theme: THEMES.garden, item: '🐚',
    story: 'Kerang ajaib di kolam teratai bisa menyimpan cahaya. 🐚 Jalannya kotak mengelilingi kolam. Satu sisi kotak masukkan ke Fungsi, lalu ulangi Fungsinya!',
    win: 'Kerangnya bersinar lembut. Cantik sekali!',
    blocks: ['move', 'left', 'right', 'rep2', 'rep3', 'rep4', 'func'], slots: 4, funcSlots: 3, par: 5,
    tiles: ['1111', '1..1', '1..1', '1111'],
    things: ['E..*', 'C...', 'F...', '*..*'],
    solution: { main: ['rep4', 'func'], func: ['rep3', 'move', 'right'] },
  },
  {
    title: 'Tangga Buku', decor: 'library', theme: THEMES.library, item: '📘',
    story: 'Buku petunjuk mercusuar ada di bawah tangga buku. 📘 Tiap anak tangga sama polanya: 2 langkah, belok, turun. Ulangi juga boleh dipakai di dalam Fungsi!',
    win: 'Bukunya ketemu! Sekarang Robo tahu cara menyalakan mercusuar.',
    blocks: ['move', 'left', 'right', 'rep2', 'rep3', 'rep4', 'func'], slots: 3, funcSlots: 5, par: 7,
    tiles: ['111......', '..111....', '....111..', '......111', '........1'],
    things: ['E.*......', '....*....', '......*..', '........*', '........F'],
    solution: { main: ['rep4', 'func'], func: ['rep2', 'move', 'right', 'move', 'left'] },
  },
  {
    title: 'Tangga Raja', decor: 'castle', theme: THEMES.castle, item: '🛡️',
    story: 'Perisai badai milik raja bisa melindungi mercusuar. 🛡️ Tangganya naik zig-zag sampai ke singgasana. Polanya sama terus: lompat, belok, lompat, belok. Masukkan ke Fungsi!',
    win: 'Perisainya kuat! Badai nggak akan ganggu lagi.',
    blocks: ALL, slots: 3, funcSlots: 4, par: 6,
    tiles: ['12...', '.23..', '..34.', '...45'],
    things: ['E....', '.*...', '..*..', '...*F'],
    solution: { main: ['rep4', 'func'], func: ['jump', 'right', 'jump', 'left'] },
  },
  {
    title: 'Taman Bunga', decor: 'garden', theme: THEMES.garden, item: '🌸',
    story: 'Bunga sakura di tengah taman punya serbuk cahaya. 🌸 Robo harus menari ke setiap kelopak: maju, putar balik, kembali, belok. Gerakan ini cocok jadi Fungsi!',
    win: 'Tarian Robo bikin bunganya mekar dan bersinar!',
    blocks: ['move', 'left', 'right', 'rep2', 'rep3', 'rep4', 'func'], slots: 3, funcSlots: 5, par: 7,
    tiles: ['.1.', '111', '.1.'],
    things: ['.*.', 'FN*', '.*.'],
    solution: { main: ['rep4', 'func'], func: ['move', 'right', 'right', 'move', 'left'] },
  },
  {
    title: 'Lorong Kristal', decor: 'crystal', theme: THEMES.crystal, item: '🔮',
    story: 'Bola kristal ada di ujung tangga zig-zag yang panjaaang. 🔮 Fungsi bisa diulang juga! Coba Ulangi di depan Ulangi, lalu Fungsi.',
    win: 'Bola kristalnya berkilau. Mercusuar makin dekat!',
    blocks: ['move', 'left', 'right', 'rep2', 'rep3', 'rep4', 'func'], slots: 3, funcSlots: 4, par: 7,
    tiles: ['11.....', '.11....', '..11...', '...11..', '....11.', '.....11', '......1'],
    things: ['E......', '.......', '..*....', '.......', '....*..', '.......', '......F'],
    solution: { main: ['rep3', 'rep2', 'func'], func: ['move', 'right', 'move', 'left'] },
  },
  {
    title: 'Kawah Lava', decor: 'magma', theme: THEMES.magma, item: '❄️',
    story: 'Panas! Kolam lava bikin mercusuar kepanasan. 🔥 Tombol pendingin ❄️ ada di seberang. Jalan memutar sambil naik turun. Jangan sampai jatuh ke lava ya!',
    win: 'Psssh! Lavanya mendingin. Aman deh!',
    blocks: ALL, slots: 4, funcSlots: 3, par: 5,
    tiles: ['11223', '3...3', '3...4', '3...4', '33445'],
    things: ['E...*', 'F....', '.....', '.....', '*...*'],
    solution: { main: ['rep4', 'func'], func: ['rep4', 'jump', 'right'] },
  },
  {
    title: 'Gua Petir', decor: 'cave', theme: THEMES.cave, item: '⚡',
    story: 'Batu petir ⚡ bisa mengisi listrik mercusuar! Jalannya seperti petir: zig-zag ke kanan, lalu zig-zag ke kiri. Fungsi yang sama bisa dipakai setelah belok, lho!',
    win: 'Zzzt! Batu petirnya penuh energi.',
    blocks: ALL, slots: 5, funcSlots: 4, par: 9,
    tiles: ['11..', '.11.', '..11', '...1', '..11', '.11.', '11..'],
    things: ['E...', '..*.', '....', '...*', '....', '.*..', 'F...'],
    solution: { main: ['rep3', 'func', 'right', 'rep3', 'func'], func: ['move', 'right', 'move', 'left'] },
  },
  {
    title: 'Piramida', decor: 'desert', theme: THEMES.desert, item: '🔭',
    story: 'Teropong ada di balik piramida. 🔭 Robo naik zig-zag sampai puncak, lalu turun zig-zag. Satu Fungsi bisa dipakai buat naik dan turun!',
    win: 'Dari teropong, mercusuar sudah kelihatan!',
    blocks: ALL, slots: 6, funcSlots: 4, par: 10,
    tiles: ['...45...', '..3444..', '.23..33.', '12....22'],
    things: ['....*...', '..*.....', '......*.', 'E......F'],
    solution: { main: ['rep3', 'func', 'jump', 'right', 'rep3', 'func'], func: ['jump', 'left', 'jump', 'right'] },
  },
  {
    title: 'Benteng Es', decor: 'snow', theme: THEMES.snow, item: '🎁',
    story: 'Peri salju menyimpan kado untuk Robo di benteng es. 🎁 Bentengnya berbentuk angka 8. Kelilingi kotak bawah, lalu kotak atas. Fungsinya cukup satu!',
    win: 'Isinya kabel emas! Terima kasih, peri salju!',
    blocks: ['move', 'left', 'right', 'rep2', 'rep3', 'rep4', 'func'], slots: 5, funcSlots: 3, par: 8,
    tiles: ['1111', '1..1', '1..1', '1111', '1..1', '1..1', '1111'],
    things: ['*..*', '...F', '....', 'E...', '....', '....', '*..*'],
    solution: { main: ['rep4', 'func', 'left', 'rep3', 'func'], func: ['rep3', 'move', 'right'] },
  },
  {
    title: 'Jendela Kembar', decor: 'library', theme: THEMES.library, item: '📜',
    story: 'Gulungan rahasia tersimpan di dekat dua jendela kembar. 📜 Robo harus mengelilingi kedua jendela untuk ambil Bintang. Kotaknya sama, jadi Fungsinya juga sama!',
    win: 'Gulungannya berisi mantra cahaya. Keren!',
    blocks: ['move', 'left', 'right', 'rep2', 'rep3', 'rep4', 'func'], slots: 6, funcSlots: 3, par: 9,
    tiles: ['111.111', '1.1.1.1', '1111111'],
    things: ['*.*.*.*', '....F..', 'E......'],
    solution: { main: ['rep4', 'func', 'rep4', 'move', 'rep4', 'func'], func: ['rep2', 'move', 'left'] },
  },
  {
    title: 'Jembatan Lava', decor: 'magma', theme: THEMES.magma, item: '🔥',
    story: 'Api abadi 🔥 bisa menyalakan lampu mercusuar! Tangganya naik di atas lava, lalu ada jembatan lurus. Pikirkan: bagian mana yang masuk Fungsi?',
    win: 'Apinya hangat dan nggak pernah padam!',
    blocks: ALL, slots: 4, funcSlots: 5, par: 9,
    tiles: ['111.......', '..222.....', '....333...', '......4455'],
    things: ['E.*.......', '....*.....', '......*...', '........*F'],
    solution: { main: ['rep3', 'func', 'rep3', 'jump'], func: ['rep2', 'jump', 'right', 'jump', 'left'] },
  },
  {
    title: 'Menara Spiral', decor: 'castle', theme: THEMES.castle, item: '🎺',
    story: 'Terompet emas 🎺 ada di tengah menara spiral. Kalau ditiup, semua warga pulau tahu mercusuar mau menyala! Jalannya memutar ke dalam sambil naik.',
    win: 'Tuuut! Seluruh pulau mendengar terompetnya.',
    blocks: ALL, slots: 7, funcSlots: 3, par: 9,
    tiles: ['11122', '....2', '555.3', '4...3', '44433'],
    things: ['E....', '....*', '..F..', '.....', '*...*'],
    solution: { main: ['rep3', 'func', 'rep2', 'jump', 'right', 'func'], func: ['rep4', 'jump', 'right'] },
  },
  {
    title: 'Jantung Gunung', decor: 'magma', theme: THEMES.magma, item: '💡',
    story: 'Bohlam raksasa mercusuar ada di puncak gunung api! 💡 Ambil dulu Bintang di tiga kelopak batu, lalu naik tangga ke bohlam. Panas, tapi Robo berani!',
    win: 'Bohlamnya utuh! Tinggal satu langkah lagi.',
    blocks: ALL, slots: 7, funcSlots: 5, par: 12,
    tiles: ['5...', '5...', '4.2.', '3332', '..2.'],
    things: ['F...', '....', '..*.', '..N*', '..*.'],
    solution: { main: ['rep3', 'func', 'rep2', 'jump', 'right', 'rep3', 'jump'], func: ['jump', 'right', 'right', 'jump', 'left'] },
  },
  {
    title: 'Istana Kristal', decor: 'crystal', theme: THEMES.crystal, item: '🌟',
    story: 'Ini dia! Kristal Bintang 🌟 ada di puncak istana. Kalau Robo sampai, Mercusuar Code Island menyala lagi! Naik tangga, seberangi jembatan, lalu naik lagi. Pakai semua kemampuanmu!',
    win: 'Mercusuar menyala terang! Kamu dan Robo pahlawan Code Island! 🏆',
    blocks: ALL, slots: 7, funcSlots: 4, par: 11,
    tiles: ['....55..', '.....55.', '......44', '...32223', '..33....', '.22.....', '11......'],
    things: ['....F...', '......*.', '........', '...*...*', '........', '.*......', 'E.......'],
    solution: { main: ['rep3', 'func', 'rep4', 'jump', 'left', 'rep3', 'func'], func: ['jump', 'left', 'jump', 'right'] },
  },
];

// ---------------------------------------------------------------------------

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildRoom(room, index) {
  const W = ROOM_W;
  const D = ROOM_D;
  const H = WALL_H;
  const th = room.theme;
  const w = new VoxelWorld();
  const r = rng(index * 977 + 31);
  const M = 8;

  for (let x = -M; x < W + M; x++) {
    for (let z = -M; z < D + M; z++) {
      const inside = x >= 0 && x < W && z >= 0 && z < D;
      w.set(x, -1, z, inside ? th.floor : 'grass');
      if (!inside) w.set(x, -2, z, 'dirt');
    }
  }

  for (let y = 0; y < H; y++) {
    for (let x = -1; x <= W; x++) {
      for (const z of [-1, D]) w.set(x, y, z, th.wall);
    }
    for (let z = -1; z <= D; z++) {
      for (const x of [-1, W]) w.set(x, y, z, th.wall);
    }
  }
  const pillarXs = [-1, 4, 10, 11, 17, W];
  const pillarZs = [-1, 5, 11, D];
  for (let y = 0; y < H; y++) {
    for (const x of pillarXs) for (const z of [-1, D]) w.set(x, y, z, th.pillar);
    for (const z of pillarZs) for (const x of [-1, W]) w.set(x, y, z, th.pillar);
  }
  for (let x = -1; x <= W; x++) for (const z of [-1, D]) w.set(x, H - 1, z, th.pillar);
  for (let z = -1; z <= D; z++) for (const x of [-1, W]) w.set(x, H - 1, z, th.pillar);
  for (let x = -1; x <= W; x++) for (const z of [-1, D]) w.fill(x, H, z, x, H + 8, z, 'barrier');
  for (let z = -1; z <= D; z++) for (const x of [-1, W]) w.fill(x, H, z, x, H + 8, z, 'barrier');

  if (!th.noWindows) {
    for (const x0 of [1, 6, 13, 18]) {
      w.fill(x0, 1, -1, x0 + 1, 2, -1, 'glass');
      w.fill(x0, 1, D, x0 + 1, 2, D, 'glass');
    }
    for (const z0 of [1, 7, 13]) {
      w.fill(-1, 1, z0, -1, 2, z0 + 1, 'glass');
      w.fill(W, 1, z0, W, 2, z0 + 1, 'glass');
    }
  }
  for (const x of [4, 17]) for (const z of [-1, D]) w.set(x, 3, z, 'lamp');
  for (const z of [5, 11]) for (const x of [-1, W]) w.set(x, 3, z, 'lamp');

  // stage
  const aw = Math.max(...room.tiles.map((t) => t.length));
  const ad = room.tiles.length;
  const ax = Math.floor((W - aw) / 2);
  const az = 2;
  const gap = th.gap || 'water';
  for (let x = ax - 1; x <= ax + aw; x++) {
    for (let z = az - 1; z <= az + ad; z++) {
      const border = x === ax - 1 || x === ax + aw || z === az - 1 || z === az + ad;
      if (border) {
        w.set(x, 0, z, th.trim);
        w.fill(x, 1, z, x, 8, z, 'barrier');
        continue;
      }
      const t = room.tiles[z - az][x - ax] || '.';
      const thing = (room.things[z - az] && room.things[z - az][x - ax]) || '.';
      if (t === '.') {
        w.set(x, 0, z, gap);
        continue;
      }
      const h = Number(t);
      w.fill(x, 0, z, x, h - 1, z, th.trim);
      w.set(x, h, z, thing === 'F' ? 'target' : 'tile');
      if (thing === 'C') w.set(x, h + 1, z, 'crate');
    }
  }

  // command console
  const cz = az + ad + 2;
  const nMain = room.slots;
  const nFunc = room.funcSlots || 0;
  const total = nMain + (nFunc ? nFunc + 2 : 0);
  const x0 = Math.floor((W - total) / 2) + 1;
  const mainSlots = [];
  const funcSlots = [];
  for (let i = 0; i < nMain; i++) {
    w.set(x0 + i, 0, cz, 'slot_main');
    mainSlots.push({ x: x0 + i + 0.5, y: 1, z: cz + 0.5 });
  }
  for (let i = 0; i < nFunc; i++) {
    const x = x0 + nMain + 2 + i;
    w.set(x, 0, cz, 'slot_func');
    funcSlots.push({ x: x + 0.5, y: 1, z: cz + 0.5 });
  }
  const button = { x: x0 - 2 + 0.5, y: 1, z: cz + 0.5 };
  w.set(x0 - 2, 0, cz, 'button');

  // skill orbs on the high platform
  const perch = room.perch || [];
  const orbs = [];
  if (perch.length) {
    w.fill(1, 0, 2, 3, 2, 4, th.trim);
    w.fill(1, 0, 5, 3, 1, 5, th.trim);
    w.fill(1, 0, 6, 3, 0, 6, th.trim);
    w.set(2, 3, 2, 'gold');
    orbs.push({ types: perch, x: 2.5, y: 4, z: 2.5 });
  }

  // rug
  if (th.rug) {
    const rz0 = cz + 2;
    const rz1 = D - 5;
    for (let x = 7; x <= W - 8; x++) {
      for (let z = rz0; z <= rz1; z++) {
        const edge = x === 7 || x === W - 8 || z === rz0 || z === rz1;
        w.set(x, -1, z, edge ? th.rug[1] : th.rug[0]);
      }
    }
  }

  decorate(w, room.decor, { W, D, H, r, westFree: !perch.length, cz });
  outside(w, W, D, r);

  return {
    world: w,
    stage: { ax, az, aw, ad },
    mainSlots,
    funcSlots,
    button,
    orbs,
    start: { x: W / 2, y: 0, z: Math.min(cz + 3, D - 5) + 0.5 },
  };
}

function tree(w, x, z, h, leaves = 'leaves', log = 'log_oak') {
  w.fill(x, 0, z, x, h - 1, z, log);
  w.fill(x - 2, h - 2, z - 2, x + 2, h - 1, z + 2, leaves);
  w.fill(x - 1, h, z - 1, x + 1, h, z + 1, leaves);
  w.set(x, h + 1, z, leaves);
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) w.set(x + dx, h - 1, z + dz, null);
}

function outside(w, W, D, r) {
  const spots = [[-5, 3], [-6, 12], [W + 4, 2], [W + 5, 10], [W + 3, D + 3], [4, D + 5], [14, D + 4], [-4, D + 3], [8, -6], [16, -5], [-5, -4], [W + 4, -4]];
  for (const [x, z] of spots) tree(w, x, z, 4 + ((r() * 2) | 0));
}

function decorate(w, kind, { W, D, r, westFree, cz }) {
  const east = W - 2;
  const lampPost = (x, z) => { w.set(x, 0, z, 'planks_dark'); w.set(x, 1, z, 'lamp'); };
  const bush = (x, z) => { w.set(x, 0, z, 'leaves'); if (r() > 0.4) w.set(x, 1, z, 'leaves'); };

  switch (kind) {
    case 'home':
      w.fill(east - 1, 0, 0, east, 0, 2, 'planks_dark');
      w.fill(east - 1, 1, 0, east, 1, 1, 'wool_red');
      w.fill(east - 1, 1, 2, east, 1, 2, 'wool_white');
      w.fill(W - 1, 0, 5, W - 1, 2, 7, 'bookshelf');
      w.set(east, 0, 9, 'crate');
      lampPost(W - 1, 9);
      if (westFree) { w.fill(0, 0, 0, 1, 0, 1, 'crate'); w.set(0, 1, 0, 'crate'); bush(0, 5); }
      break;
    case 'library':
      for (const x of [0, W - 1]) {
        for (let z = 0; z < cz - 1; z++) if (z % 4 !== 3) w.fill(x, 0, z, x, 2, z, 'bookshelf');
      }
      w.set(east - 1, 0, 11, 'planks_oak');
      lampPost(east - 1, 13);
      break;
    case 'garden':
      for (let i = 0; i < 8; i++) bush(W - 1 - ((r() * 3) | 0), (r() * (cz - 1)) | 0);
      for (let x = 0; x < W; x += 3) { w.set(x, 0, D - 1, 'wool_pink'); w.set(x + 1, 0, D - 1, 'wool_yellow'); }
      tree(w, W - 2, 12, 4);
      if (westFree) tree(w, 1, 3, 4);
      break;
    case 'cave':
      for (let i = 0; i < 14; i++) {
        const x = r() > 0.5 ? W - 1 : 0;
        if (x === 0 && !westFree) continue;
        const z = (r() * (D - 4)) | 0;
        w.fill(x, 0, z, x, (r() * 3) | 0, z, r() > 0.5 ? 'stone' : 'cobble');
      }
      lampPost(east, 12);
      lampPost(1, 13);
      break;
    case 'snow':
      for (let i = 0; i < 7; i++) {
        const x = W - 1 - ((r() * 2) | 0);
        const z = (r() * (cz - 1)) | 0;
        w.fill(x, 0, z, x, (r() * 3) | 0, z, 'ice');
      }
      w.fill(east, 0, 12, east, 1, 12, 'snow');
      w.set(east, 2, 12, 'wool_orange');
      lampPost(1, 13);
      break;
    case 'desert':
      for (const [x, z] of [[W - 1, 1], [W - 2, 6], [W - 1, 10], [1, 12]]) w.fill(x, 0, z, x, 1 + ((r() * 2) | 0), z, 'wool_green');
      w.fill(W - 1, 0, 3, W - 1, 3, 3, 'sandstone');
      if (westFree) w.fill(0, 0, 3, 0, 3, 3, 'sandstone');
      break;
    case 'workshop':
      w.fill(east - 1, 0, 0, east, 1, 1, 'crate');
      w.set(east, 2, 0, 'crate');
      w.fill(W - 1, 0, 4, W - 1, 0, 6, 'planks_oak');
      w.set(W - 1, 1, 5, 'iron');
      w.set(east, 0, 10, 'iron');
      lampPost(W - 1, 12);
      lampPost(0, 12);
      break;
    case 'castle':
      for (const z of [1, 7]) { w.fill(W - 1, 1, z, W - 1, 3, z, 'wool_red'); if (westFree) w.fill(0, 1, z, 0, 3, z, 'wool_red'); }
      w.set(east, 0, 4, 'gold');
      w.fill(east, 1, 4, east, 1, 4, 'wool_red');
      lampPost(east, 12);
      lampPost(1, 12);
      break;
    case 'magma':
      for (const z of [2, 8, 14]) { w.fill(W, 2, z, W, 3, z, 'lava'); w.fill(-1, 2, z, -1, 3, z, 'lava'); }
      for (let i = 0; i < 6; i++) {
        const z = (r() * (D - 4)) | 0;
        w.fill(W - 1, 0, z, W - 1, (r() * 2) | 0, z, 'basalt');
      }
      lampPost(1, 13);
      break;
    case 'crystal':
      for (let i = 0; i < 9; i++) {
        const x = W - 1 - ((r() * 2) | 0);
        const z = (r() * (D - 4)) | 0;
        w.fill(x, 0, z, x, (r() * 3) | 0, z, 'crystal');
      }
      w.fill(east, 0, 12, east, 0, 12, 'gold');
      lampPost(1, 13);
      break;
    default:
      break;
  }
}
