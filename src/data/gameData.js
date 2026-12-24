/**
 * Data utama game DODO STATION: THE LIVE SIMULATOR
 * Berisi level stasiun (0-7), destinasi, komentar TikTok simulasi,
 * hadiah penonton, template misi, serta generator humor Mas Dodo.
 */

export const STATION_LEVELS = [
  {
    level: 0,
    name: 'Tanah Kosong',
    cost: 0,
    multiplier: 1.0,
    maxRoutesLabel: 'Jalan Kaki & Niat Baik',
    description: 'Cuma rumput, patok kayu, dan Mas Dodo yang penuh semangat di bawah matahari.',
    perks: 'Modal Rp 0 • Penumpang bayar seikhlasnya & saweran LIVE',
    unlockText: 'Selamat datang di Tanah Kosong Dodo!'
  },
  {
    level: 1,
    name: 'Loket Sederhana',
    cost: 15000,
    multiplier: 1.35,
    maxRoutesLabel: 'Rute Lokal & Angkot Estafet',
    description: 'Kios kayu beratap seng lengkap dengan jendela tiket, stempel, dan bel meja.',
    perks: 'Tarif tiket +35% • Kios teduh & interaksi stempel',
    unlockText: 'Loket Sederhana berdiri! Mas Dodo gak kepanasan lagi!'
  },
  {
    level: 2,
    name: 'Peron',
    cost: 45000,
    multiplier: 1.8,
    maxRoutesLabel: 'Rute Regional Jawa-Bali',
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
    unlockText: 'REL KERETA SELESAI! Kereta Api Dodo Ekspres segera meluncur!'
  },
  {
    level: 4,
    name: 'Stasiun Kecil',
    cost: 220000,
    multiplier: 3.2,
    maxRoutesLabel: 'Kereta Ekspres Nusantara',
    description: 'Bangunan stasiun bata bergaya klasik dengan menara jam dan papan nama megah.',
    perks: 'Tarif x3.2 • Bonus reputasi penonton lebih tinggi',
    unlockText: 'Stasiun Kecil Dodo resmi beroperasi dengan menara jam!'
  },
  {
    level: 5,
    name: 'Stasiun Kota',
    cost: 480000,
    multiplier: 4.5,
    maxRoutesLabel: 'Seluruh Nusantara & VIP',
    description: 'Terminal kota modern dengan kanopi kaca, papan jadwal digital, dan kedai kopi.',
    perks: 'Tarif x4.5 • Penonton & gift TikTok makin ramai',
    unlockText: 'Stasiun Kota megah! Penumpang antre sampai luar!'
  },
  {
    level: 6,
    name: 'Stasiun Internasional',
    cost: 950000,
    multiplier: 6.5,
    maxRoutesLabel: 'Turki, Jepang, Amerika & Dunia',
    description: 'Hub lintas benua dengan bendera negara, ruang tunggu VIP, dan kereta peluru!',
    perks: 'MEMBUKA RUTE INTERNASIONAL (Turki, Jepang, AS) • Tarif x6.5',
    unlockText: 'STASIUN INTERNASIONAL! Sekarang ke Turki pun ada relnya!'
  },
  {
    level: 7,
    name: 'Stasiun Futuristik',
    cost: 2000000,
    multiplier: 10.0,
    maxRoutesLabel: 'Dunia, Mars & Antar Dimensi',
    description: 'Terminal maglev bercahaya neon dengan gerbang hologram dan kereta anti-gravitasi!',
    perks: 'MEMBUKA KERETA MAGLEV NEON • Semua tujuan absurd diterima! Tarif x10',
    unlockText: 'ERA FUTURISTIK TERCAPAI! Dodo Station jadi pusat galaksi!'
  }
];

export const DESTINATIONS = [
  {
    id: 'bandung',
    name: 'Bandung',
    category: 'Lokal',
    minLevel: 1,
    baseFare: 6000,
    requests: [
      'Saya mau ke Bandung, Mas! Mau cari seblak.',
      'Bang, tiket ke Bandung satu! Yang deket jendela ya.',
      'Mas Dodo, anterin ke Bandung dong, mau ngadem.'
    ],
    acceptReplies: [
      'Bandung siap! Jangan lupa beli batagor buat Mas Dodo ya!',
      'Tiket Bandung meluncur! Hati-hati kena macet di hati mantan.',
      'Oke ke Bandung! Nanti turun langsung nyari cilok anget.'
    ],
    rejectReplies: [
      'Waduh, masinisnya lagi ngantre seblak level 10, ditunda dulu ya!',
      'Bandung lagi penuh sama rombongan healing, coba naik misi aja!'
    ]
  },
  {
    id: 'jogja',
    name: 'Yogyakarta',
    category: 'Antar Kota',
    minLevel: 3,
    baseFare: 9500,
    requests: [
      'Saya mau ke Jogja, Mas. Kangen Malioboro!',
      'Tiket ke Yogyakarta dong, mau makan gudeg tengah malam.'
    ],
    acceptReplies: [
      'Jogja istimewa! Selamat menikmati gudeg dan angin Malioboro!',
      'Berangkat ke Jogja! Awas baper kalau denger lagu di Tugu.'
    ],
    rejectReplies: [
      'Relnya belum nyambung sampai Tugu, Kak! Baru sampai semak belukar ini!',
      'Ke Jogja naik niat dulu ya, kereta kita belum jadi!'
    ]
  },
  {
    id: 'surabaya',
    name: 'Surabaya',
    category: 'Antar Kota',
    minLevel: 3,
    baseFare: 11000,
    requests: [
      'Mas, saya mau ke Surabaya! Urusan bisnis penting nih.',
      'Ke Surabaya satu dong, sebelum panasnya makin nambah!'
    ],
    acceptReplies: [
      'Surabaya siap! Jangan lupa bawa kipas angin pribadi ya Bos!',
      'Tiket Surabaya dicetak! Sukses terus bisnisnya, Bosku!'
    ],
    rejectReplies: [
      'Surabaya jauh, Mas! Ini stasiun aja masih bentuk tanah kapling!',
      'Waduh belum ada kereta ke Surabaya, naik semangat dulu ya!'
    ]
  },
  {
    id: 'bali',
    name: 'Bali',
    category: 'Nusantara',
    minLevel: 4,
    baseFare: 14500,
    requests: [
      'Saya mau ke Bali, Mas! Butuh vitamin sea!',
      'Tiket kereta ke Bali ada gak bang? Mau lihat sunset.'
    ],
    acceptReplies: [
      'Bali siap! Kereta kita lewat jembatan apung spesial Dodo Express!',
      'Cus ke Bali! Jangan lupa oleh-oleh pie susu buat penonton LIVE!'
    ],
    rejectReplies: [
      'Ke Bali relnya ketahan selat, Kak! Tunggu stasiun gede dulu!',
      'Stasiun aja belum ada atapnya, masa udah minta sunset di Kuta!'
    ]
  },
  {
    id: 'turki',
    name: 'Turki',
    category: 'Internasional',
    minLevel: 6,
    baseFare: 26000,
    requests: [
      'Saya mau ke Turki!',
      'Mas Dodo, jual tiket ke Turki gak? Mau naik balon udara Cappadocia!'
    ],
    acceptReplies: [
      'Turki lewat jalur sutra Dodo International! Selamat naik balon udara!',
      'Tiket ke Turki disahkan! Nanti jangan lupa salam buat kucing Istanbul!'
    ],
    rejectReplies: [
      'Turki? Tiketnya ada, relnya belum ada, Pak!',
      'Ke Turki dari tanah kosong? Bapak kira rel kita nyebrang samudra pakai bambu?'
    ]
  },
  {
    id: 'jepang',
    name: 'Jepang',
    category: 'Internasional',
    minLevel: 6,
    baseFare: 28000,
    requests: [
      'Saya mau ke Jepang! Mau ketemu anime favorit.',
      'Mas, satu tiket ke Tokyo Jepang ya, pulang pergi!'
    ],
    acceptReplies: [
      'Irasshaimase! Shinkansen Dodo siap meluncur ke Tokyo!',
      'Ke Jepang diterima! Nanti di Akihabara beliin Mas Dodo action figure ya!'
    ],
    rejectReplies: [
      'Jepang? Di sini aja gerbongnya masih pakai gerobak dorong, Kak!',
      'Tiket ke Jepang belum tersedia, tapi kalau mau ke warung depan tinggal belok!'
    ]
  },
  {
    id: 'amerika',
    name: 'Amerika',
    category: 'Internasional',
    minLevel: 6,
    baseFare: 30000,
    requests: [
      'Saya mau ke Amerika! Mau foto sama Patung Liberty.',
      'Bang, jurusan New York Amerika lewat sini gak?'
    ],
    acceptReplies: [
      'Welcome to Dodo Airlines—eh, Dodo Train to New York! Berangkat!',
      'Amerika oke! Jangan lupa pakai jaket, di Samudra Pasifik anginnya kenceng!'
    ],
    rejectReplies: [
      'Amerika? Masinis kita aja bahasa Inggrisnya masih "yes no maybe"!',
      'Rel ke Amerika masih ketutup laut, Kak! Bantu bangun Stasiun Internasional dulu!'
    ]
  },
  {
    id: 'korea',
    name: 'Korea Selatan',
    category: 'Internasional',
    minLevel: 6,
    baseFare: 27000,
    requests: [
      'Saya mau ke Korea, mau ketemu oppa!',
      'Mas Dodo, tiket ke Seoul satu! Urgent banget nih!'
    ],
    acceptReplies: [
      'Annyeonghaseyo! Tiket ke Seoul mendarat mulus!',
      'Berangkat ke Korea! Kalau ketemu oppa bilangin Mas Dodo juga mirip dikit!'
    ],
    rejectReplies: [
      'Ke Korea belum ada jalur K-Train, Kak! Sabar ya, oppa-nya juga lagi antre!',
      'Korea jauh banget Kak, di sini baru ada warung kopi!'
    ]
  },
  {
    id: 'mars',
    name: 'Planet Mars',
    category: 'Futuristik',
    minLevel: 7,
    baseFare: 50000,
    requests: [
      'Saya mau ke Mars! Bosen di Bumi macet terus.',
      'Mas, kereta ke Planet Mars berangkat jam berapa?'
    ],
    acceptReplies: [
      'Maglev Anti-Gravitasi siap melesat ke Planet Mars! Pakai helmnya ya!',
      'Tiket ke Mars diterima! Jangan lupa bawa oksigen cadangan!'
    ],
    rejectReplies: [
      'Ke Mars?! Stasiun kita aja belum punya gerbang luar angkasa, Bro!',
      'Mars masih di luar jangkauan rel baja! Upgrade ke Stasiun Futuristik dulu!'
    ]
  },
  {
    id: 'atlantis',
    name: 'Atlantis',
    category: 'Futuristik',
    minLevel: 7,
    baseFare: 45000,
    requests: [
      'Saya mau ke Atlantis, mau berenang bareng duyung.',
      'Bang, ada tiket kereta bawah laut ke Atlantis?'
    ],
    acceptReplies: [
      'Kereta Selam Neon Dodo meluncur ke Atlantis! Jangan lupa kacamata renang!',
      'Atlantis disetujui! Hati-hati keretanya agak lembap!'
    ],
    rejectReplies: [
      'Atlantis? Keretanya nanti konslet kena air laut, Kak!',
      'Belum ada rute bawah laut! Mas Dodo aja belum bisa berenang gaya kupu-kupu!'
    ]
  },
  {
    id: 'warung',
    name: 'Warung Sebelah',
    category: 'Lokal',
    minLevel: 0,
    baseFare: 4000,
    requests: [
      'Mas, saya cuma mau ke warung sebelah tapi males jalan.',
      'Tiket ke ujung gang satu dong Mas Dodo!'
    ],
    acceptReplies: [
      'Siap! Ini tiket VIP jalan kaki 15 langkah ke warung sebelah!',
      'Oke diterima! Sekalian nitip gorengan tempe ya Kak!'
    ],
    rejectReplies: [
      'Ke warung sebelah tinggal ngesot aja kali, gak usah beli tiket!',
      'Duh jauh banget tuh, 20 meter! Jalan kaki sehat lho!'
    ]
  },
  {
    id: 'kampung',
    name: 'Kampung Halaman',
    category: 'Lokal',
    minLevel: 0,
    baseFare: 5500,
    requests: [
      'Saya mau pulang kampung, Mas! Kangen masakan ibu.',
      'Tiket mudik ke kampung satu ya Mas Dodo!'
    ],
    acceptReplies: [
      'Pulang kampung selalu diutamakan! Salam hangat buat keluarga di rumah!',
      'Tiket mudik disahkan! Hati-hati di jalan, jangan lupa bawa rindu!'
    ],
    rejectReplies: [
      'Waduh, bus mudiknya baru lewat barusan, tunggu misi khusus aja ya!',
      'Rute kampung lagi padat merayap, coba ambil tantangan dulu!'
    ]
  }
];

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
  'Semangat Mas Dodo! Dari tanah kosong jadi stasiun kece!',
  'Ngakak terus nonton live ini 😂',
  'Bangun loketnya bang biar gak kepanasan!',
  'Spill harga tiket ke Turki bang!',
  'Mas Dodo mirip penjaga loket komplek saya wkwk',
  'Gas terus sampai Stasiun Futuristik 🚀',
  'Jangan lupa minum air putih Mas Dodo!',
  'Penumpangnya random banget hari ini 🤣',
  'Tap-tap layar biar rame live-nya!! ❤️',
  'Kapan keretanya lewat nih? Pengen denger klaksonnya!',
  'Salam dari Bekasi bang! 🚂',
  'Penjaga loket paling sabar se-TikTok!'
];

export const LIVE_GIFTS = [
  { name: 'Mawar Merah', icon: '🌹', reward: 2500 },
  { name: 'Kopi Susu', icon: '☕', reward: 5000 },
  { name: 'Topi Masinis', icon: '🧢', reward: 8500 },
  { name: 'Kereta Mini', icon: '🚂', reward: 15000 },
  { name: 'Roket Dodo', icon: '🚀', reward: 25000 }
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
 * Mencocokkan teks komentar bebas (mis. dari input custom atau preset)
 * ke destinasi yang paling sesuai, atau menghasilkan destinasi dinamis.
 */
export function parseDestinationFromComment(text) {
  const lower = (text || '').toLowerCase();

  for (const dest of DESTINATIONS) {
    if (
      lower.includes(dest.name.toLowerCase()) ||
      lower.includes(dest.id) ||
      (dest.id === 'jogja' && lower.includes('jogja')) ||
      (dest.id === 'korea' && (lower.includes('korea') || lower.includes('seoul'))) ||
      (dest.id === 'jepang' && (lower.includes('tokyo') || lower.includes('jepang'))) ||
      (dest.id === 'amerika' && (lower.includes('amerika') || lower.includes('new york') || lower.includes('usa'))) ||
      (dest.id === 'mars' && (lower.includes('bulan') || lower.includes('mars') || lower.includes('angkasa')))
    ) {
      return { destination: dest, isCustom: false, customPlace: dest.name };
    }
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
        `${place}? Siap! Mas Dodo buatkan tiket jalur khusus ekspres!`,
        `Oke ke ${place}! Pegangan yang erat ya, jalurnya agak belok-belok!`
      ],
      rejectReplies: [
        `${place}? Tiketnya sih ada, tapi relnya belum sampai sana, Pak!`,
        `Waduh ke ${place} belum buka rute nih! Sabar tunggu stasiun naik level ya!`
      ]
    },
    isCustom: true,
    customPlace: place
  };
}

/**
 * Menghasilkan respon humor bahasa Indonesia yang natural untuk Mas Dodo
 * berdasarkan keputusan (ACCEPT / REJECT / MISSION) dan level stasiun saat ini.
 */
export function generateKeeperResponse(dest, decision, stationLevel) {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const canServeProperly = stationLevel >= dest.minLevel;

  if (decision === 'ACCEPT') {
    if (stationLevel === 0 && dest.minLevel >= 3) {
      return `${dest.name}?! Stasiunnya aja masih rumput, tapi oke deh Mas Dodo kasih tiket jalan kaki dulu!`;
    }
    if (!canServeProperly) {
      return `Jalur ke ${dest.name} belum resmi sih, tapi demi penonton LIVE, naik transit estafet dulu ya!`;
    }
    return pick(dest.acceptReplies);
  }

  if (decision === 'REJECT') {
    if (canServeProperly && dest.minLevel <= 1) {
      return `Maaf ya Kak, ke ${dest.name} lagi istirahat makan siang dulu loketnya!`;
    }
    return pick(dest.rejectReplies);
  }

  // MISSION
  const missionReplies = [
    `Sebelum ke ${dest.name}, bantu Mas Dodo kerjain Misi Khusus dulu ya! Penonton jadi saksi!`,
    `Wah tujuan ${dest.name} cocok banget buat Misi Spesial! Selesaikan dan dapatkan bonus cuan!`,
    `Tiket ${dest.name} ditahan dulu—kita buka Misi Khusus biar LIVE makin seru!`
  ];
  return pick(missionReplies);
}
