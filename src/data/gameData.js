/**
 * Data utama game SOBULJOU: THE LIVE SIMULATOR
 * Berisi level stasiun (0-7), destinasi, komentar TikTok simulasi,
 * hadiah penonton, template misi, serta generator humor Amel.
 */

export const STATION_LEVELS = [
  {
    level: 0,
    name: 'Tanah Kosong',
    cost: 0,
    multiplier: 1.0,
    maxRoutesLabel: 'Jalan Kaki & Niat Baik',
    description: 'Cuma rumput, patok kayu, dan Amel yang penuh semangat di bawah matahari Sobuljou.',
    perks: 'Modal Rp 0 • Penumpang bayar seikhlasnya & saweran LIVE',
    unlockText: 'Selamat datang di Tanah Kosong Sobuljou!'
  },
  {
    level: 1,
    name: 'Loket Sederhana',
    cost: 15000,
    multiplier: 1.35,
    maxRoutesLabel: 'Rute Lokal & Angkot Estafet',
    description: 'Kios kayu beratap seng lengkap dengan jendela tiket, stempel, dan bel meja.',
    perks: 'Tarif tiket +35% • Kios teduh & interaksi stempel',
    unlockText: 'Loket Sederhana berdiri! Amel gak kepanasan lagi!'
  },
  {
    level: 2,
    name: 'Peron',
    cost: 45000,
    multiplier: 1.8,
    maxRoutesLabel: 'Rute Antar Lembah Sobuljou',
    description: 'Peron beton rapi dengan garis kuning pengaman, bangku tunggu, dan lampu taman.',
    perks: 'Tarif tiket +80% • Penumpang bisa menunggu nyaman di peron',
    unlockText: 'Peron resmi dibuka! Penumpang gak perlu duduk di tanah!'
  },
  {
    level: 3,
    name: 'Rel Kereta',
    cost: 100000,
    multiplier: 2.4,
    maxRoutesLabel: 'Jalur Kereta Antar Kota',
    description: 'Rel baja kokoh lengkap dengan sinyal perlintasan. Kereta api asli mulai melintas!',
    perks: 'MEMBUKA KERETA API BERGERAK • Tarif x2.4!',
    unlockText: 'REL KERETA SELESAI! Kereta Api Sobuljou Ekspres segera meluncur!'
  },
  {
    level: 4,
    name: 'Stasiun Kecil',
    cost: 220000,
    multiplier: 3.2,
    maxRoutesLabel: 'Kereta Ekspres Negeri Awan',
    description: 'Bangunan stasiun bata bergaya klasik dengan menara jam dan papan nama megah.',
    perks: 'Tarif x3.2 • Bonus reputasi penonton lebih tinggi',
    unlockText: 'Stasiun Kecil Sobuljou resmi beroperasi dengan menara jam!'
  },
  {
    level: 5,
    name: 'Stasiun Kota',
    cost: 480000,
    multiplier: 4.5,
    maxRoutesLabel: 'Seluruh Negeri Awan & VIP',
    description: 'Terminal kota modern dengan kanopi kaca, papan jadwal digital, dan kedai kopi.',
    perks: 'Tarif x4.5 • Penonton & gift TikTok makin ramai',
    unlockText: 'Stasiun Kota megah! Penumpang antre sampai luar!'
  },
  {
    level: 6,
    name: 'Stasiun Negeri Awan',
    cost: 950000,
    multiplier: 6.5,
    maxRoutesLabel: 'Kota Jamur, Desa Salju Abadi, Hutan Pinus Biru',
    description: 'Hub lintas negeri awan dengan bendera fantasi, ruang tunggu VIP, dan kereta peluru!',
    perks: 'MEMBUKA RUTE NEGERI AWAN (Kota Jamur, Desa Salju Abadi, Hutan Pinus Biru) • Tarif x6.5',
    unlockText: 'STASIUN NEGERI AWAN! Sekarang ke Kota Jamur pun ada relnya!'
  },
  {
    level: 7,
    name: 'Stasiun Futuristik',
    cost: 2000000,
    multiplier: 10.0,
    maxRoutesLabel: 'Puncak Bintang & Antar Dimensi',
    description: 'Terminal maglev bercahaya neon dengan gerbang hologram dan kereta anti-gravitasi!',
    perks: 'MEMBUKA KERETA MAGLEV NEON • Semua tujuan absurd diterima! Tarif x10',
    unlockText: 'ERA FUTURISTIK TERCAPAI! Sobuljou jadi pusat galaksi!'
  }
];

export const DESTINATIONS = [
  {
    id: 'warung', destinationId: 'taman-kunang-kunang', name: 'Taman Kunang-Kunang', category: 'Lokal Sobuljou', minLevel: 0, baseFare: 4000, trait: 'taman berkilau kunang-kunang malam',
    aliases: ['warung sebelah', 'warung', 'ujung gang'],
    requests: [
      'Kak Amel, saya mau ke Taman Kunang-Kunang, lampunya lagi bagus-bagusnya!',
      'Tiket ke Taman Kunang-Kunang satu ya, yang deket bangku bunga.'
    ],
    acceptReplies: [
      'Taman Kunang-Kunang siap! Hati-hati, kunang-kunangnya suka ikut pulang!',
      'Oke diterima! Jalan pelan-pelan ya, tamannya lagi berkilau.'
    ],
    rejectReplies: ['Ke Taman Kunang-Kunang tinggal jalan santai aja kali, gak usah beli tiket!']
  },
  {
    id: 'kampung', destinationId: 'kampung-pelangi', name: 'Kampung Pelangi', category: 'Lokal Sobuljou', minLevel: 0, baseFare: 5500, trait: 'kampung warna-warni penuh rindu',
    aliases: ['kampung halaman', 'pulang kampung', 'mudik', 'kampung'],
    requests: [
      'Saya mau pulang ke Kampung Pelangi, Kak Amel! Kangen masakan ibu.',
      'Tiket mudik ke Kampung Pelangi satu ya Kak Amel!'
    ],
    acceptReplies: [
      'Pulang ke Kampung Pelangi selalu diutamakan! Salam hangat buat keluarga di rumah!',
      'Tiket mudik disahkan! Hati-hati di jalan, jangan lupa bawa rindu!'
    ],
    rejectReplies: ['Waduh, kereta pelanginya baru lewat barusan, tunggu misi khusus aja ya!']
  },
  {
    id: 'bandung', destinationId: 'lembah-awan', name: 'Lembah Awan', category: 'Antar Lembah', minLevel: 1, baseFare: 6000, trait: 'lembah berkabut di atas awan',
    aliases: ['bandung'],
    requests: [
      'Saya mau ke Lembah Awan, Kak Amel! Mau naik balon udara di atas awan.',
      'Kak, tiket ke Lembah Awan satu! Yang deket jendela ya.',
      'Amel, anterin ke Lembah Awan dong, mau lihat awan dari dekat.'
    ],
    acceptReplies: [
      'Lembah Awan siap! Jangan lupa bawa jaket, angin awannya sejuk banget!',
      'Tiket Lembah Awan meluncur! Hati-hati kesasar di hati mantan.'
    ],
    rejectReplies: ['Waduh, masinisnya lagi ngantre balon udara, ditunda dulu ya!']
  },
  {
    id: 'jogja', destinationId: 'bukit-lonceng', name: 'Bukit Lonceng', category: 'Antar Lembah', minLevel: 3, baseFare: 9500, trait: 'bukit lonceng berbunyi sendiri',
    aliases: ['yogyakarta', 'jogja'],
    requests: [
      'Saya mau ke Bukit Lonceng, Kak Amel. Kangen bunyi loncengnya!',
      'Tiket ke Bukit Lonceng dong, mau lihat matahari terbit dari bukitnya.'
    ],
    acceptReplies: [
      'Bukit Lonceng istimewa! Selamat mendengar loncengnya berbunyi sendiri!',
      'Berangkat ke Bukit Lonceng! Awas baper dengar dentangnya.'
    ],
    rejectReplies: ['Relnya belum nyambung sampai Bukit Lonceng, Kak! Baru sampai semak belukar ini!']
  },
  {
    id: 'surabaya', destinationId: 'pelabuhan-langit', name: 'Pelabuhan Langit', category: 'Antar Lembah', minLevel: 3, baseFare: 11000, trait: 'kapal terbang berlabuh di langit',
    aliases: ['surabaya'],
    requests: [
      'Kak Amel, saya mau ke Pelabuhan Langit! Mau lihat kapal terbang berlabuh.',
      'Ke Pelabuhan Langit satu dong, sebelum kabutnya turun!'
    ],
    acceptReplies: [
      'Pelabuhan Langit siap! Jangan lupa bawa syal, angin langitnya kencang!',
      'Tiket Pelabuhan Langit dicetak! Sukses terus perjalanannya, Bosku!'
    ],
    rejectReplies: ['Pelabuhan Langit jauh, Kak! Ini stasiun aja masih bentuk tanah kapling!']
  },
  {
    id: 'bali', destinationId: 'danau-cermin', name: 'Danau Cermin', category: 'Negeri Awan', minLevel: 4, baseFare: 14500, trait: 'danau memantulkan bintang malam',
    aliases: ['bali'],
    requests: [
      'Saya mau ke Danau Cermin, Kak Amel! Butuh vitamin air!',
      'Tiket kereta ke Danau Cermin ada gak kak? Mau lihat pantulan bintangnya.'
    ],
    acceptReplies: [
      'Danau Cermin siap! Kereta kita lewat jembatan kabut spesial Sobuljou!',
      'Cus ke Danau Cermin! Jangan lupa bawa kamera buat penonton LIVE!'
    ],
    rejectReplies: ['Ke Danau Cermin relnya ketahan kabut tebal, Kak! Tunggu stasiun gede dulu!']
  },
  {
    id: 'korea', destinationId: 'sungai-bintang', name: 'Sungai Bintang', category: 'Negeri Awan', minLevel: 6, baseFare: 27000, trait: 'sungai berkelip seperti bintang',
    aliases: ['korea selatan', 'korea', 'seoul'],
    requests: [
      'Saya mau ke Sungai Bintang, mau lihat airnya berkelip!',
      'Kak Amel, tiket ke Sungai Bintang satu! Urgent banget nih!'
    ],
    acceptReplies: [
      'Sungai Bintang siap! Tiketmu berkilau seperti airnya!',
      'Berangkat ke Sungai Bintang! Kalau dapat bintang jatuh, titip satu buat Amel ya!'
    ],
    rejectReplies: ['Ke Sungai Bintang belum ada jalur keretanya, Kak! Sabar ya, bintangnya juga lagi antre!']
  },
  {
    id: 'turki', destinationId: 'kota-jamur', name: 'Kota Jamur', category: 'Negeri Awan', minLevel: 6, baseFare: 26000, trait: 'rumah jamur raksasa warna-warni',
    aliases: ['turki', 'cappadocia'],
    requests: [
      'Saya mau ke Kota Jamur!',
      'Kak Amel, jual tiket ke Kota Jamur gak? Mau lihat rumah jamur raksasa!'
    ],
    acceptReplies: [
      'Kota Jamur lewat jalur hutan Sobuljou! Selamat melihat rumah jamur raksasa!',
      'Tiket ke Kota Jamur disahkan! Nanti beliin Amel payung jamur ya!'
    ],
    rejectReplies: ['Kota Jamur? Tiketnya ada, relnya belum ada, Kak!']
  },
  {
    id: 'jepang', destinationId: 'desa-salju-abadi', name: 'Desa Salju Abadi', category: 'Negeri Awan', minLevel: 6, baseFare: 28000, trait: 'desa bersalju sepanjang tahun',
    aliases: ['jepang', 'tokyo'],
    requests: [
      'Saya mau ke Desa Salju Abadi! Mau main salju sepuasnya.',
      'Kak, satu tiket ke Desa Salju Abadi ya, pulang pergi!'
    ],
    acceptReplies: [
      'Desa Salju Abadi siap! Kereta Sobuljou meluncur ke negeri salju!',
      'Ke Desa Salju Abadi diterima! Nanti bawain Amel bola salju ya!'
    ],
    rejectReplies: ['Desa Salju Abadi? Di sini aja gerbongnya masih pakai gerobak dorong, Kak!']
  },
  {
    id: 'amerika', destinationId: 'hutan-pinus-biru', name: 'Hutan Pinus Biru', category: 'Negeri Awan', minLevel: 6, baseFare: 30000, trait: 'hutan pinus biru sejuk',
    aliases: ['amerika', 'new york', 'usa'],
    requests: [
      'Saya mau ke Hutan Pinus Biru! Mau ngadem di bawah pohonnya.',
      'Kak, jurusan Hutan Pinus Biru lewat sini gak?'
    ],
    acceptReplies: [
      'Hutan Pinus Biru berangkat! Jangan lupa bawa bekal piknik ya!',
      'Hutan Pinus Biru oke! Di sana angin pinusnya sejuk, pegangan yang erat!'
    ],
    rejectReplies: ['Hutan Pinus Biru? Masinis kita aja belum punya peta hutannya!']
  },
  {
    id: 'atlantis', destinationId: 'air-terjun-pelangi', name: 'Air Terjun Pelangi', category: 'Dunia Tersembunyi', minLevel: 7, baseFare: 45000, trait: 'air terjun berpelangi dobel',
    aliases: ['atlantis'],
    requests: [
      'Saya mau ke Air Terjun Pelangi, mau lihat pelangi dobel.',
      'Kak, ada tiket kereta ke Air Terjun Pelangi?'
    ],
    acceptReplies: [
      'Kereta Sobuljou meluncur ke Air Terjun Pelangi! Jangan lupa jas hujan!',
      'Air Terjun Pelangi disetujui! Hati-hati keretanya agak lembap!'
    ],
    rejectReplies: ['Air Terjun Pelangi? Keretanya nanti konslet kena percikan air, Kak!']
  },
  {
    id: 'mars', destinationId: 'puncak-bintang', name: 'Puncak Bintang', category: 'Dunia Tersembunyi', minLevel: 7, baseFare: 50000, trait: 'puncak tertinggi menyentuh bintang',
    aliases: ['planet mars', 'mars', 'bulan', 'angkasa'],
    requests: [
      'Saya mau ke Puncak Bintang! Bosen di darat macet terus.',
      'Kak, kereta ke Puncak Bintang berangkat jam berapa?'
    ],
    acceptReplies: [
      'Maglev Anti-Gravitasi siap melesat ke Puncak Bintang! Pakai helmnya ya!',
      'Tiket ke Puncak Bintang diterima! Jangan lupa bawa oksigen cadangan!'
    ],
    rejectReplies: ['Ke Puncak Bintang?! Stasiun kita aja belum punya gerbang bintang, Kak!']
  }
];


// v1.7.3 usul Shin: enam tujuan fantasi yang diperkenalkan bergiliran
// di awal live dan antara kereta (papan tujuan + peta mini + suara Amel).
export const FEATURED_DESTINATION_IDS = ['bandung', 'jogja', 'surabaya', 'bali', 'turki', 'jepang'];
export const FEATURED_DESTINATIONS = FEATURED_DESTINATION_IDS
  .map((id) => DESTINATIONS.find((d) => d.id === id)).filter(Boolean);

/** Subtitle pengumuman tiket: "Lembah Awan, lembah berkabut di atas awan, Rp6.000." */
export function ticketAnnouncement(dest) {
  if (!dest) return '';
  const fare = 'Rp' + Number(dest.baseFare || 0).toLocaleString('id-ID');
  return dest.trait ? `${dest.name}, ${dest.trait}, ${fare}.` : `${dest.name}, ${fare}.`;
}

export const TIKTOK_PROFILES = [
  { handle: '@andi_gaming99', color: '#38bdf8' },
  { handle: '@siti_healing', color: '#f472b6' },
  { handle: '@pak_rt_santai', color: '#fbbf24' },
  { handle: '@neng_ayla', color: '#a78bfa' },
  { handle: '@budi_bakso', color: '#34d399' },
  { handle: '@abang_ojol', color: '#fb7185' },
  { handle: '@sultan_bekasi', color: '#facc15' },
  { handle: '@mamah_muda', color: '#c084fc' },
  { handle: '@udin_petot', color: '#60a5fa' },
  { handle: '@cici_traveler', color: '#2dd4bf' },
  { handle: '@om_kumis', color: '#fb923c' },
  { handle: '@dewi_senja', color: '#e879f9' }
];

export const RANDOM_BANTER_COMMENTS = [
  'Semangat Amel! Dari tanah kosong jadi stasiun kece!',
  'Ngakak terus nonton live ini 😂',
  'Bangun loketnya bang biar gak kepanasan!',
  'Spill harga tiket ke Lembah Awan kak!',
  'Kak Amel penjaga loket paling sabar wkwk',
  'Gas terus sampai Stasiun Futuristik 🚀',
  'Jangan lupa minum air putih Kak Amel!',
  'Penumpangnya random banget hari ini 🤣',
  'Tap-tap layar biar rame live-nya!! ❤️',
  'Kapan keretanya lewat nih? Pengen denger klaksonnya!',
  'Salam dari Kampung Pelangi kak! 🚂',
  'Penjaga loket paling sabar se-TikTok!'
];

// Mode Offline (Main Sendiri): penumpang warga kampung, tanpa username TikTok.
export const KAMPUNG_PROFILES = [
  { handle: 'Bu RT Sari', color: '#f472b6' },
  { handle: 'Pak Kades Haji Udin', color: '#fbbf24' },
  { handle: 'Mbah Wiryo', color: '#a78bfa' },
  { handle: 'Bu Warung Imah', color: '#34d399' },
  { handle: 'Kang Dedi', color: '#38bdf8' },
  { handle: 'Neng Ayu', color: '#fb7185' },
  { handle: 'Pak Guru Bambang', color: '#60a5fa' },
  { handle: 'Mbok Darmi', color: '#facc15' },
  { handle: 'Mas Tono', color: '#2dd4bf' },
  { handle: 'Dek Rina', color: '#e879f9' },
  { handle: 'Pak Lurah Slamet', color: '#fb923c' },
  { handle: 'Bu Bidan Ratna', color: '#c084fc' }
];

export const KAMPUNG_BANTER_COMMENTS = [
  'Stasiunnya makin bagus ya, Nak Amel!',
  'Kereta pagi ini rame bener, alhamdulillah.',
  'Jangan lupa gorengan buat petugasnya!',
  'Kapan peronnya dikasih atap, Kak?',
  'Salam dari dusun sebelah!',
  'Tiketnya murah, pelayanannya ramah.',
  'Anak saya pengen naik kereta ke Kota Jamur!',
  'Semangat jaga loketnya, Amel!',
  'Hujan-hujan begini enaknya ngopi di warung Bu Imah.',
  'Klakson keretanya kedengaran sampai sawah!'
];

export const LIVE_GIFTS = [
  { name: 'Mawar Merah', icon: '🌹', reward: 2500 },
  { name: 'Kopi Susu', icon: '☕', reward: 5000 },
  { name: 'Topi Masinis', icon: '🧢', reward: 8500 },
  { name: 'Kereta Mini', icon: '🚂', reward: 15000 },
  { name: 'Roket Sobuljou', icon: '🚀', reward: 25000 }
];

export const MISSION_TEMPLATES = [
  {
    id: 'serve_passengers',
    title: 'Penjaga Ramah',
    desc: 'Layani {target} penumpang di loket.',
    type: 'serve',
    target: 3,
    reward: 12000
  },
  {
    id: 'smart_reject',
    title: 'Polisi Rute Lucu',
    desc: 'Tolak {target} permintaan perjalanan secara humoris.',
    type: 'reject',
    target: 2,
    reward: 14000
  },
  {
    id: 'accept_tickets',
    title: 'Lariskan Tiket',
    desc: 'Terima & cetak tiket untuk {target} penumpang.',
    type: 'accept',
    target: 3,
    reward: 15000
  },
  {
    id: 'ring_bell',
    title: 'Bunyikan Bel / Klakson',
    desc: 'Ketuk tombol Bel/Klakson atau objek di stasiun {target} kali.',
    type: 'bell',
    target: 3,
    reward: 10000
  },
  {
    id: 'custom_chat',
    title: 'Sapa Penonton LIVE',
    desc: 'Kirim {target} komentar custom di kolom chat LIVE.',
    type: 'chat',
    target: 1,
    reward: 11000
  }
];

/**
 * Format angka ke Rupiah Indonesia yang rapi.
 */
export function formatRupiah(amount) {
  const num = Math.max(0, Math.round(amount || 0));
  return 'Rp ' + num.toLocaleString('id-ID');
}

/**
 * Perintah umum TikFinity gratis (usul Shin): satu pemicu webhook
 * !tujuan / !tiket membawa username + teks komentar, game yang
 * mem-parsing enam tujuan fantasi. Bentuk diterima:
 *   !tujuan Pelabuhan Langit | !tiket desa salju abadi
 *   !pelabuhanlangit | !desasaljuabadi (tanpa spasi, huruf kecil)
 * Mengembalikan objek destinasi FEATURED atau null.
 */
export function normalizeCommandText(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function commandTokens(text) {
  return String(text || '').toLowerCase().match(/[a-z0-9]+/g) || [];
}

/**
 * Indeks token pertama kandidat cocok, atau -1. Cocok hanya kata utuh:
 * urutan kata berurutan ("kota jamur kak", "ke bali kak") atau satu
 * token gabungan persis ("!pelabuhanlangit"). Substring di dalam kata
 * lain TIDAK cocok — alias "bali" tidak boleh kena "kembali"/"balik"/
 * "Balikpapan" (catatan QC Inoo Chan v1.7.8). Indeks dipakai agar dua
 * nama dalam satu teks dimenangkan nama yang muncul pertama di teks,
 * bukan urutan FEATURED (catatan QC Inoo Chan v1.9.1).
 */
function candidateMatchIndex(tokens, candidate) {
  const candTokens = commandTokens(candidate);
  if (!candTokens.length || !tokens.length) return -1;
  const concat = candTokens.join('');
  let best = -1;
  const concatIdx = tokens.indexOf(concat);
  if (concatIdx >= 0) best = concatIdx;
  const joined = tokens.join('');
  if (joined === concat || joined === 'tujuan' + concat ||
      joined === 'tiket' + concat) best = 0;
  for (let i = 0; i + candTokens.length <= tokens.length; i++) {
    if (candTokens.every((t, j) => tokens[i + j] === t)) {
      if (best < 0 || i < best) best = i;
      break;
    }
  }
  return best;
}

function candidateMatchesTokens(tokens, candidate) {
  return candidateMatchIndex(tokens, candidate) >= 0;
}

/**
 * Kandidat cocok paling awal di teks. Seri di posisi sama: kandidat
 * lebih panjang menang, lalu nama > slug > alias.
 * entries: [{dest, candidates: [[teks, prioritas], ...]}]
 */
function earliestDestination(tokens, entries) {
  let best = null;
  for (const { dest, candidates } of entries) {
    for (const [candidate, priority] of candidates) {
      const index = candidateMatchIndex(tokens, candidate);
      if (index < 0) continue;
      const length = commandTokens(candidate).length;
      if (!best || index < best.index ||
          (index === best.index && (length > best.length ||
            (length === best.length && priority < best.priority)))) {
        best = { dest, index, length, priority };
      }
    }
  }
  return best ? best.dest : null;
}

export function parseTujuanCommand(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  // Slug langsung dari payload lama: "pelabuhan-langit"
  const bySlug = FEATURED_DESTINATIONS.find(
    (d) => d.destinationId === raw.toLowerCase() || d.id === raw.toLowerCase());
  if (bySlug) return bySlug;
  // Perintah rusak ditolak: "!tiket2 ..." / "!tujuanku ..." bukan
  // perintah tujuan, kecuali gabungan persis "!tujuanpelabuhanlangit".
  const firstToken = (raw.match(/^!([a-z0-9]+)/i) || [])[1]?.toLowerCase();
  if (firstToken && firstToken !== 'tujuan' && firstToken !== 'tiket' &&
      (firstToken.startsWith('tujuan') || firstToken.startsWith('tiket'))) {
    const suffix = firstToken.replace(/^(tujuan|tiket)/, '');
    const exact = FEATURED_DESTINATIONS.some((d) =>
      [d.name, d.destinationId, ...(d.aliases || [])]
        .some((c) => commandTokens(c).join('') === suffix));
    if (!exact) return null;
  }
  let rest = raw;
  const cmd = raw.match(/^!\s*(tujuan|tiket)\b\s*[:\-]?\s*(.*)$/i);
  if (cmd) rest = cmd[2] || '';
  else if (!raw.startsWith('!')) return null;
  const tokens = commandTokens(rest);
  if (!tokens.length) return null;
  // Dua nama dalam satu teks: yang muncul pertama yang menang,
  // mis. "!tujuan bali kota jamur" -> Danau Cermin,
  // "!tujuan kota jamur bali" -> Kota Jamur.
  return earliestDestination(tokens, FEATURED_DESTINATIONS.map((dest) => ({
    dest,
    candidates: [[dest.name, 0], [dest.destinationId, 1],
                 ...(dest.aliases || []).map((a) => [a, 2])]
  })));
}
/**
 * Mencocokkan teks komentar bebas (mis. dari input custom atau preset)
 * ke destinasi yang paling sesuai, atau menghasilkan destinasi dinamis.
 */
export function parseDestinationFromComment(text) {
  const commanded = parseTujuanCommand(text);
  if (commanded) return { destination: commanded, isCustom: false, customPlace: commanded.name };
  const lower = (text || '').toLowerCase();
  const tokens = commandTokens(lower);

  // Nama fantasi baru + alias nama kota lama: komentar lama tetap
  // dikenali dan diarahkan ke padanan fantasinya (id tetap, save aman).
  // Pencocokan kata utuh (bukan substring): "kembali lagi kak" tidak
  // boleh memicu alias "bali" -> Danau Cermin. Nama didahulukan atas alias.
  const earliest = earliestDestination(tokens, DESTINATIONS.map((dest) => ({
    dest,
    candidates: [[dest.name, 0], ...(dest.aliases || []).map((a) => [a, 2])]
  })));
  if (earliest) {
    return { destination: earliest, isCustom: false, customPlace: earliest.name };
  }

  // Ekstrak nama tempat jika user menulis "Saya mau ke X"
  const match = text.match(/(?:ke|menuju|destinasi|tiket)\s+([a-zA-Z0-9\s]{2,24})/i);
  const place = match ? match[1].trim().replace(/[!?.]+$/, '') : 'Tempat Rahasia';

  // Deteksi apakah terdengar jauh/absurd
  const absurdKeywords = ['bulan', 'pluto', 'akhirat', 'surga', 'hatimu', 'masa lalu', 'wakanda', 'isekai', 'paris', 'london', 'eropa', 'arab', 'mekkah', 'singapura', 'malaysia'];
  const isFar = absurdKeywords.some((k) => lower.includes(k));

  return {
    destination: {
      id: 'custom_' + place.toLowerCase().replace(/\s+/g, '_'),
      name: place,
      category: isFar ? 'Eksotis' : 'Khusus',
      minLevel: isFar ? 6 : 2,
      baseFare: isFar ? 24000 : 9000,
      requests: [text],
      acceptReplies: [
      
    ],
      rejectReplies: [
      
    ]
    },
    isCustom: true,
    customPlace: place
  };
}

/**
 * Menghasilkan respon humor bahasa Indonesia yang natural untuk Amel
 * berdasarkan keputusan (ACCEPT / REJECT / MISSION) dan level stasiun saat ini.
 */
export function generateKeeperResponse(dest, decision, stationLevel) {
  // v1.6.2 jawaban Amel singkat saja: 1 kalimat pendek langsung ke inti,
  // seperti petugas loket sigap (juga membuat suara tidak telat).
  const name = String(dest?.name || 'tujuan itu').slice(0, 24);
  if (decision === 'ACCEPT') return `Siap Kak, tiket ke ${name} Amel stempel ya!`;
  if (decision === 'REJECT') return 'Maaf Kak, rute itu belum bisa, hukuman lucu dulu ya!';
  return 'Siap Kak, misi khusus Amel catat ya!';
}

/** Potong jawaban AI jadi 1 kalimat pendek maksimal 70 karakter. */
export function shortenKeeperReply(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Siap Kak, Amel proses ya!';
  const first = clean.split(/(?<=[.!?])\s+/)[0];
  return first.length <= 70 ? first : `${first.slice(0, 67).trim()}!`;
}
