/**
 * gameMode - Dua varian SOBULJOU yang jelas:
 *  - 'offline' : Main Sendiri. Penumpang simulasi lokal warga kampung,
 *                komentar + hadiah simulasi, TANPA username TikTok,
 *                TANPA websocket/webhook/jaringan apa pun.
 *  - 'live'    : Mode Live TikTok. Hubungkan TikTok/TikFinity/webhook,
 *                event komentar/gift/like nyata dari penonton.
 * Pilihan tersimpan di localStorage dan bisa diganti dari menu
 * pengaturan tanpa restart game.
 */

export const GAME_MODES = Object.freeze({
  OFFLINE: 'offline',
  LIVE: 'live'
});

export const MODE_STORAGE_KEY = 'sobuljou_game_mode';

export function normalizeMode(raw) {
  return raw === GAME_MODES.LIVE ? GAME_MODES.LIVE : GAME_MODES.OFFLINE;
}

export function isLiveMode(mode) {
  return normalizeMode(mode) === GAME_MODES.LIVE;
}

/** Hanya mode live yang boleh membuka koneksi jaringan. */
export function modeAllowsNetwork(mode) {
  return isLiveMode(mode);
}

export function modeLabel(mode) {
  return isLiveMode(mode) ? '📺 LIVE' : '🎮 OFFLINE';
}

export function modeTitle(mode) {
  return isLiveMode(mode) ? '📺 Mode Live TikTok' : '🎮 Main Sendiri (Offline)';
}

/** Baca mode tersimpan; null bila pemain belum pernah memilih. */
export function loadSavedMode(storage) {
  try {
    const raw = storage?.getItem(MODE_STORAGE_KEY);
    if (raw === GAME_MODES.OFFLINE || raw === GAME_MODES.LIVE) return raw;
  } catch { /* storage tidak tersedia */ }
  return null;
}

export function saveMode(storage, mode) {
  const normalized = normalizeMode(mode);
  try {
    storage?.setItem(MODE_STORAGE_KEY, normalized);
  } catch { /* abaikan, mode tetap berlaku sesi ini */ }
  return normalized;
}
