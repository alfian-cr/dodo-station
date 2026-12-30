// v2.0.0 Mang Angkot: NPC pelanggan singgah di stasiun SOBULJOU.
// Bukan petugas (petugas tetap perempuan), bukan game menyetir.
// Dialog Bahasa Indonesia + bumbu Jawa ringan. Data murni, bisa dites.
export const MANG_ANGKOT = {
  nama: 'Mang Angkot',
  pesananFavorit: [
    { nama: 'gorengan hangat', harga: 5000 },
    { nama: 'kopi hitam', harga: 7000 },
    { nama: 'sate tiga tusuk', harga: 12000 },
    { nama: 'teh manis', harga: 5000 }
  ],
  dialogDatang: [
    'Permisi, numpang singgah sebentar ya!',
    'Angkotku parkir di pangkalan, aku mampir dulu.',
    'Wah, stasiunnya makin rame, rek!'
  ],
  dialogMenunggu: [
    'Nunggu penumpang, sekalian lihat kereta.',
    'Santai dulu, ora usah kesusu.',
    'Tadi macet di jalan, untung sampai juga.'
  ],
  dialogPesan: [
    'Pesan {pesanan} satu ya, buat bekal jalan.',
    'Aku mau {pesanan}, sing anget ya!',
    '{pesanan} saja, terima kasih banyak.'
  ],
  dialogMakan: [
    'Hmm, enak tenan!',
    'Pas banget buat lanjut narik angkot.',
    'Maturnuwun, perut sudah aman.'
  ],
  dialogPergi: [
    'Sudah kenyang, aku lanjut narik lagi. Dadah!',
    'Penumpang sudah nunggu, pamit dulu ya!',
    'Sampai ketemu lagi di stasiun!'
  ]
};

// State machine murni: DATANG -> MENUNGGU -> BICARA -> MAKAN -> PERGI -> SELESAI
export const MANG_STATES = ['DATANG', 'MENUNGGU', 'BICARA', 'MAKAN', 'PERGI', 'SELESAI'];
export const MANG_DURASI = { MENUNGGU: 14, BICARA: 6, MAKAN: 9 };

export function buatSiklusMang(pilih = Math.random) {
  const ambil = (arr) => arr[Math.floor(pilih() * arr.length) % arr.length];
  const pesanan = ambil(MANG_ANGKOT.pesananFavorit);
  return {
    state: 'DATANG',
    timer: 0,
    pesanan,
    dialog: {
      DATANG: ambil(MANG_ANGKOT.dialogDatang),
      MENUNGGU: ambil(MANG_ANGKOT.dialogMenunggu),
      BICARA: ambil(MANG_ANGKOT.dialogPesan).replace('{pesanan}', pesanan.nama),
      MAKAN: ambil(MANG_ANGKOT.dialogMakan),
      PERGI: ambil(MANG_ANGKOT.dialogPergi)
    },
    hadiahDiberikan: false
  };
}

// Maju satu langkah. sampaiTujuan=true bila waypoint tercapai (DATANG/PERGI).
// Mengembalikan state baru; hadiah hanya sekali saat MAKAN selesai.
export function langkahMang(siklus, dt, sampaiTujuan = false) {
  if (!siklus || siklus.state === 'SELESAI') return siklus;
  siklus.timer += dt;
  const pindah = (s) => { siklus.state = s; siklus.timer = 0; };
  switch (siklus.state) {
    case 'DATANG': if (sampaiTujuan) pindah('MENUNGGU'); break;
    case 'MENUNGGU': if (siklus.timer >= MANG_DURASI.MENUNGGU) pindah('BICARA'); break;
    case 'BICARA': if (siklus.timer >= MANG_DURASI.BICARA) pindah('MAKAN'); break;
    case 'MAKAN':
      if (siklus.timer >= MANG_DURASI.MAKAN) {
        if (!siklus.hadiahDiberikan) siklus.hadiahDiberikan = true;
        pindah('PERGI');
      }
      break;
    case 'PERGI': if (sampaiTujuan) pindah('SELESAI'); break;
  }
  return siklus;
}
