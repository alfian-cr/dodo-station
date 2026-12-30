// v2.1.0 Timing komentar LIVE: teks + username harus sempat dibaca
// penonton sebelum hilang, dan komentar basi tidak dibacakan terlambat.
// Murni (tanpa DOM) supaya bisa diuji di tests/runTests.js.

export const COMMENT_STALE_MS = 15000; // >15 dtk menunggu = basi, jangan dibacakan

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Bubble komentar penonton (Inoo membacakan): minimal 4,5 detik,
// komentar panjang sampai 9,5 detik.
export function commentDisplayMs(user, text) {
  const len = String(user || '').length + String(text || '').length;
  return Math.round(clamp(3800 + len * 55, 4500, 9500));
}

// Bubble jawaban Amel: minimal 5,2 detik, jawaban panjang sampai 10,5 detik.
export function answerDisplayMs(text, bigSubtitle = false) {
  const len = String(text || '').length;
  const ms = clamp(4200 + len * 50, 5200, 10500);
  return Math.round(bigSubtitle ? Math.max(6500, ms) : ms);
}

export function isStaleComment(enqueuedAt, now = Date.now(), maxAgeMs = COMMENT_STALE_MS) {
  if (!enqueuedAt) return false;
  return now - enqueuedAt > maxAgeMs;
}
