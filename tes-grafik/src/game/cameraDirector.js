// v2.1.0 Sutradara kamera SOBULJOU: penonton mengikuti kejadian,
// bukan diam di stasiun. Prioritas shot:
//   1. Perjalanan kereta (tiba/berangkat) — kamera ikut kereta sampai ujung
//   2. Hukuman lucu — kamera ikut penumpang yang dibimbing/dihukum
//   3. Boarding — sorot peron/pintu kereta
//   4. Pulang ke framing stasiun (halus, tidak menyentak)
// Murni (tanpa THREE/DOM) supaya bisa diuji di tests/runTests.js.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const HOME_TARGET = { x: -1, y: 0.8, z: -2.4 };
export function homeShot(isPortrait) {
  return {
    mode: 'home',
    pos: isPortrait ? { x: 13, y: 17, z: 24 } : { x: 9, y: 11, z: 20 },
    target: { ...HOME_TARGET },
    rate: 2.2
  };
}

// train: { state, x } | punished: { x, z } | null | boarding: bool
export function chooseCameraShot({ train, punished, boarding, isPortrait }) {
  const tx = Number(train?.x ?? 0);
  // Kereta berangkat: ikuti sampai jauh melewati desa (x 24), baru pulang.
  // Kereta tiba: mulai ikuti saat sudah dekat stasiun (x > -22) supaya
  // kamera tidak melompat ke rel kosong yang jauh.
  if (train && ((train.state === 'DEPARTING' && tx < 24)
      || (train.state === 'ARRIVING' && tx > -22))) {
    const cx = clamp(tx, -20, 22);
    return {
      mode: 'train-journey',
      pos: { x: cx + 4.5, y: 7.5, z: 7.5 },
      target: { x: cx - 1.5, y: 1.2, z: -5.8 },
      rate: 8 // cukup cepat mengikuti kereta melaju, framing relatif tetap
    };
  }
  if (punished) {
    return {
      mode: 'punishment',
      pos: { x: punished.x * 0.55, y: 6.5, z: punished.z + 10.5 },
      target: { x: punished.x, y: 1.0, z: punished.z },
      rate: 3.0
    };
  }
  if (boarding) {
    return {
      mode: 'boarding',
      pos: { x: -0.5, y: 8.5, z: 13.5 },
      target: { x: -2.2, y: 1.0, z: -4.6 },
      rate: 2.5
    };
  }
  return homeShot(isPortrait);
}
