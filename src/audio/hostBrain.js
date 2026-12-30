/**
 * HostBrain - Penjawab lokal Amel berbahasa Indonesia.
 * Rule-based + template bervariasi, paham konteks game (level, uang, destinasi).
 * Setiap jawaban utama memakai frasa tetap yang sudah direkam dengan suara Amel (assets/voice/*.mp3, lihat voiceManifest.js). Bagian dinamis
 * (nama penonton, nominal uang) dikirim sebagai segmen TTS id-ID.
 * v1.7 tanpa API eksternal: penjawab lokal saja.
 * aktif bila pengguna mengisi API key-nya sendiri; tidak ada kunci tertanam.
 */
import { DESTINATIONS, STATION_LEVELS, formatRupiah } from '../data/gameData.js';

const FARE_WORDS = {
  4000: 'empat ribu', 5500: 'lima ribu lima ratus', 6000: 'enam ribu',
  9500: 'sembilan ribu lima ratus', 11000: 'sebelas ribu',
  14500: 'empat belas ribu lima ratus', 26000: 'dua puluh enam ribu',
  27000: 'dua puluh tujuh ribu', 28000: 'dua puluh delapan ribu',
  30000: 'tiga puluh ribu',
  45000: 'empat puluh lima ribu', 50000: 'lima puluh ribu'
};

/** Frasa tetap host yang direkam suara Amel. id -> teks persis. */
export const HOST_PHRASES = {
  greeting_start: 'Halo penonton! Selamat datang di Stasiun Sobuljou! Amel siap jaga loket, ayo ketik tujuanmu di komentar!',
  voice_on: 'Suara Amel aktif!',
  joke_1: 'Halo penonton! Jangan lupa tap-tap layar biar stasiun makin rame!',
  joke_2: 'Amel siap melayani dari tanah kosong sampai Pelabuhan Langit!',
  joke_3: 'Ada yang mau ke Lembah Awan? Tunggu stasiun naik level ya, ges ya!',
  ann_1: 'Perhatian penumpang, Stasiun Sobuljou sedang melayani antrean tiket. Silakan ketik tujuanmu di kolom komentar!',
  ann_2: 'Informasi peron, kereta api ekspres siap berangkat. Harap antre dengan tertib di depan loket Amel.',
  ann_test: 'Perhatian seluruh penumpang, loket Amel sedang buka! Ayo sebutkan tujuan perjalananmu!',
  gift_thanks: 'Wah, terima kasih banyak gift-nya! Stasiun kita makin semangat nih!',
  mission_claim: 'Misi selesai! Hadiahnya sudah masuk, terima kasih sudah membantu Amel!',
  mission_new: 'Ada misi baru nih! Selesaikan ya, hadiahnya lumayan buat bangun stasiun!',
  upgrade_kurang: 'Uangnya belum cukup, Kak. Kumpulkan dulu dari tiket dan gift penonton ya!',
  bell_sapa: 'Ding ding! Loket dibuka, ayo siapa berikutnya yang mau beli tiket?',
  ans_halo_1: 'Halo juga, Kak! Selamat datang di Stasiun Sobuljou, mau pergi ke mana hari ini?',
  ans_salam: 'Waalaikumsalam! Semoga sehat selalu, Kak. Mau tiket ke mana nih?',
  ans_kabar: 'Alhamdulillah Amel sehat dan semangat! Kamu gimana, sudah siap jalan-jalan?',
  ans_harga_umum: 'Harga tiket tergantung tujuan, Kak. Sebutkan tujuannya, nanti Amel kasih tahu harganya!',
  ans_jadwal_1: 'Kereta berangkat begitu tiketmu Amel stempel, Kak. Jadi jangan sampai ketinggalan ya!',
  ans_gift_cara: 'Kalau mau kasih gift, tap ikon hadiah di layar ya, Kak. Gift-mu membantu stasiun naik level!',
  ans_puji_1: 'Wah, terima kasih pujiannya, Kak! Amel jadi makin semangat jaga loket!',
  ans_semangat: 'Siap, semangat terus! Dari tanah kosong kita bangun sampai stasiun futuristik!',
  ans_kereta_kapan: 'Keretanya lewat sebentar lagi, Kak. Bunyikan belnya biar masinisnya dengar!',
  ans_level_cara: 'Stasiun naik level pakai uang hasil tiket dan gift, Kak. Kumpulkan terus, lalu tekan tombol bangun!',
  ans_uang_cara: 'Uang didapat dari melayani penumpang dan gift penonton, Kak. Makin rame, makin cepat kaya!',
  ans_misi: 'Misi bisa dilihat di tombol misi, Kak. Selesaikan misinya, dapat hadiah uang buat bangun stasiun!',
  ans_tiket_cara: 'Cara beli tiket gampang, Kak. Ketik saja tujuanmu di komentar, misalnya mau ke Lembah Awan!',
  ans_terima_kasih: 'Sama-sama, Kak! Senang bisa melayani. Hati-hati di jalan ya!',
  ans_antre: 'Sabar ya, Kak, antreannya lagi jalan. Amel layani satu-satu biar adil!',
  ans_lucu: 'Penonton di sini memang paling lucu! Tap-tap layar terus ya!',
  ans_siapa: 'Saya Amel, penjaga loket Stasiun Sobuljou. Dari tanah kosong, kita bangun stasiun impian bareng penonton!',
  ans_makan: 'Amel sudah makan, Kak, terima kasih sudah perhatian. Kamu juga jangan lupa makan ya!',
  ans_fallback_1: 'Siap, Kak! Amel dengar kok. Kalau mau beli tiket, ketik tujuanmu ya!',
  ans_fallback_2: 'Oke, dicatat, Kak! Sambil menunggu, tap-tap layar biar live-nya makin rame!',
  resident_settle: 'Selamat menetap jadi warga Sobuljou! Rumah barumu di desa ini ya!'
};

// Harga tiket per destinasi (frasa tetap, bersuara clone)
for (const d of DESTINATIONS) {
  const fare = FARE_WORDS[d.baseFare] || `${d.baseFare}`;
  HOST_PHRASES[`price_${d.id}`] =
    `Tiket ke ${d.name} harganya mulai ${fare} rupiah ya, Kak. Mau Amel cetakkan sekarang?`;
}
HOST_PHRASES.ans_rute = 'Rute itu dibuka seiring stasiun naik level ya, Kak. Bantu kumpulkan gift biar cepat terbuka!';
HOST_PHRASES.ans_level_info = 'Stasiun kita terus naik level berkat penonton! Terus dukung ya, Kak, biar makin megah!';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function findDestination(lower) {
  return DESTINATIONS.find((d) =>
    [d.name.toLowerCase(), ...(d.aliases || [])].some((n) => lower.includes(n)));
}

/**
 * Menjawab komentar penonton.
 * @returns {{intent:string, text:string, segments:Array<{voiceId?:string, tts?:string}>}|null}
 * null = komentar tidak perlu dijawab host (banter biasa / permintaan tiket
 * yang sudah ditangani alur penumpang).
 */
export function answerComment({ username = '', text = '', stationLevel = 0, money = 0 } = {}) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const name = String(username || '').replace(/^@/, '').slice(0, 24);
  const dest = findDestination(lower);
  const isQuestion = raw.includes('?') ||
    /^(apa|berapa|kapan|gimana|bagaimana|kenapa|kok|siapa|mana|bisa|boleh|ada)\b/.test(lower);

  // v1.6.2 jawaban Amel singkat saja: 1 kalimat pendek langsung ke inti.
  const SHORT = {
    ans_halo_1: 'Halo Kak, mau tiket ke mana?',
    ans_salam: 'Waalaikumsalam Kak, mau ke mana?',
    ans_kabar: 'Amel sehat Kak, siap jaga loket!',
    ans_siapa: 'Saya Amel, penjaga loket Sobuljou!',
    ans_harga_umum: 'Sebut tujuannya, Amel kasih harganya!',
    ans_jadwal_1: 'Kereta berangkat setelah tiket distempel ya!',
    ans_kereta_kapan: 'Keretanya sebentar lagi lewat, Kak!',
    ans_gift_cara: 'Tap ikon hadiah di layar ya, Kak!',
    ans_puji_1: 'Makasih Kak, Amel makin semangat!',
    ans_semangat: 'Siap Kak, gas terus!',
    ans_terima_kasih: 'Sama-sama Kak, hati-hati ya!',
    ans_antre: 'Sabar ya Kak, Amel layani satu-satu!',
    ans_lucu: 'Penonton Sobuljou memang paling lucu!',
    ans_makan: 'Sudah Kak, kamu juga jangan lupa makan!',
    ans_level_cara: 'Naik level pakai uang tiket dan gift, Kak!',
    ans_uang_cara: 'Uang dari tiket dan gift penonton, Kak!',
    ans_misi: 'Misi ada di tombol misi ya, Kak!',
    ans_tiket_cara: 'Ketik tujuanmu di komentar ya, Kak!',
    ans_fallback_1: 'Siap Kak, mau tiket ke mana?',
    ans_rute: 'Rute dibuka seiring level naik ya, Kak!',
    ans_level_info: 'Stasiun kita terus naik level, Kak!'
  };
  const reply = (intent, voiceId, extraTts = '') => {
    const short = SHORT[voiceId] || HOST_PHRASES[voiceId].split(/(?<=[.!?])\s+/)[0];
    const text = extraTts ? `${short} ${extraTts}` : short;
    return { intent, text, segments: [{ voiceId: `short_${voiceId}`, tts: text }] }; // v1.7.2 file suara Amel utama, TTS cadangan
  };

  if (/assalamu|waalaikum/.test(lower)) return reply('salam', 'ans_salam');
  if (/\b(halo|hai|hello|hei|pagi|siang|sore|malam)\b/.test(lower) && !dest)
    return reply('sapaan', 'ans_halo_1');
  if (/apa kabar|gimana kabar|sehat/.test(lower)) return reply('kabar', 'ans_kabar');
  if (/siapa (kamu|amel|host)|nama kamu|namamu/.test(lower)) return reply('siapa', 'ans_siapa');
  if (/harga|berapa.*(tiket|ongkos|bayar)|tiket.*berapa|spill harga/.test(lower)) {
    if (dest) { const t = `Ke ${dest.name} mulai ${FARE_WORDS[dest.baseFare] || dest.baseFare} rupiah ya, Kak!`; return { intent: 'harga', text: t, segments: [{ voiceId: `short_price_${dest.id}`, tts: t }] }; }
    return reply('harga', 'ans_harga_umum');
  }
  if (/jadwal|jam berapa|berangkat.*(jam|kapan)|kapan berangkat/.test(lower))
    return reply('jadwal', 'ans_jadwal_1');
  if (/kapan.*kereta|kereta.*(kapan|lewat|datang)|klakson/.test(lower))
    return reply('kereta', 'ans_kereta_kapan');
  if (/gift|sawer|hadiah.*(gimana|cara)|cara.*gift/.test(lower) && isQuestion)
    return reply('gift', 'ans_gift_cara');
  if (/level berapa|level stasiun|stasiun.*level/.test(lower)) {
    const lvl = STATION_LEVELS[Math.min(stationLevel, STATION_LEVELS.length - 1)];
    const extra = `Sekarang level ${lvl.level}, namanya ${lvl.name}.`;
    return { intent: 'level', text: `Sekarang level ${lvl.level}, ${lvl.name} ya, Kak!`,
             segments: [{ voiceId: 'short_ans_level_info', tts: `Sekarang level ${lvl.level}, ${lvl.name} ya, Kak!` }] };
  }
  if (/naik level|upgrade|bangun stasiun|cara.*level/.test(lower))
    return reply('upgrade', 'ans_level_cara');
  if (/uang|duit|cuan|saldo/.test(lower) && isQuestion) {
    const extra = `Uang stasiun sekarang ${formatRupiah(money)}.`;
    return { intent: 'uang', text: extra,
             segments: [{ voiceId: 'short_ans_uang_cara', tts: extra }] };
  }
  if (/misi/.test(lower)) return reply('misi', 'ans_misi');
  if (/cara.*(beli|pesan).*tiket|beli tiket.*gimana|pesan tiket/.test(lower))
    return reply('tiket', 'ans_tiket_cara');
  if (dest && /(bisa|boleh|ada|buka|rute|jalur)/.test(lower) && isQuestion) {
    const extra = dest.minLevel <= stationLevel
      ? `Ke ${dest.name} sudah bisa berangkat sekarang.`
      : `Ke ${dest.name} butuh stasiun level ${dest.minLevel}.`;
    return { intent: 'rute', text: extra,
             segments: [{ voiceId: dest.minLevel <= stationLevel ? `short_accept_${dest.id}` : 'short_ans_rute', tts: extra }] };
  }
  if (/keren|mantap|bagus|hebat|seru banget|gokil|terbaik/.test(lower))
    return reply('pujian', 'ans_puji_1');
  if (/semangat|gas terus|lanjutkan/.test(lower)) return reply('semangat', 'ans_semangat');
  if (/terima kasih|makasih|thanks/.test(lower)) return reply('terima_kasih', 'ans_terima_kasih');
  if (/lucu|ngakak|wkwk|haha|kocak/.test(lower)) return reply('lucu', 'ans_lucu');
  if (/sabar|antre|antri|lama/.test(lower)) return reply('antre', 'ans_antre');
  if (/makan|minum|istirahat|capek|lelah/.test(lower)) return reply('perhatian', 'ans_makan');
  if (isQuestion && !dest) return reply('umum', 'ans_fallback_1');
  return null;
}
