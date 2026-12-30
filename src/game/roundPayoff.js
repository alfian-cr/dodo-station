// v1.8 riset medsos: meteran kolektif, kartu pos payoff, gift naik kelas.
// Modul murni tanpa DOM/three supaya bisa dites regresi di Node.
// Tiket masuk tetap komentar gratis; gift hanya mengubah kelas visual,
// nominal gift tidak pernah digambar di layar.

export const TRAIN_CAPACITY = 8; // dua gerbong, delapan kursi

export function trainFullPercent(occupied, capacity = TRAIN_CAPACITY) {
  const cap = Math.max(1, Number(capacity) || TRAIN_CAPACITY);
  const occ = Math.min(cap, Math.max(0, Number(occupied) || 0));
  return Math.round((occ / cap) * 100);
}

// Ringkasan kartu pos akhir ronde: tujuan terbanyak + top 3 penumpang.
// Penumpang gift naik kelas didahulukan urutannya (payoff visual),
// lalu urutan naik kereta. Nama kosong dibuang, tidak dikarang.
export function postcardSummary(passengers = []) {
  const list = (Array.isArray(passengers) ? passengers : [])
    .filter((p) => p && (p.handle || p.req?.handle));
  const destCounts = new Map();
  for (const p of list) {
    const name = p.destinationName || p.req?.destination?.name || '';
    if (name) destCounts.set(name, (destCounts.get(name) || 0) + 1);
  }
  const destinations = [...destCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count }));
  const top = list
    .map((p, i) => ({
      handle: p.handle || p.req.handle,
      destinationName: p.destinationName || p.req?.destination?.name || '',
      giftClass: p.giftClass || null,
      order: i
    }))
    .sort((a, b) =>
      ((b.giftClass?.tier || 0) - (a.giftClass?.tier || 0)) || (a.order - b.order))
    .slice(0, 3)
    .map(({ order, ...rest }) => rest);
  return { total: list.length, destinations, top };
}

// Kelas visual dari gift: makin besar gift makin tinggi kelasnya,
// yang tampil hanya label kelas + bintang, bukan nominal.
export function giftClassTier(totalDiamonds) {
  const d = Math.max(0, Number(totalDiamonds) || 0);
  if (d >= 100) return { tier: 3, label: 'Kelas Sultan', stars: '⭐⭐⭐', color: 0xfacc15 };
  if (d >= 30) return { tier: 2, label: 'Kelas Bisnis', stars: '⭐⭐', color: 0xf59e0b };
  if (d >= 1) return { tier: 1, label: 'Kursi Depan', stars: '⭐', color: 0xfde68a };
  return null;
}
