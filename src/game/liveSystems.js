// Sistem live stasiun: statistik antre, jalur VIP, anti-spam lucu,
// milestone like, menu gift joget, struk + poin penumpang setia.
// Modul murni tanpa DOM/three supaya bisa dites regresi di Node.
// Mekanik umum saja; tiket masuk tetap komentar gratis, gift hanya
// prioritas visual/joget, nominal gift tidak pernah digambar di layar.

export function cleanHandle(handle) {
  return String(handle || '').replace(/^@/, '').trim().toLowerCase();
}

const QUEUE_PHASES = ['ENTERING', 'WAITING', 'AT_COUNTER'];
// Bon = tiket sudah diterima (struk terbuka) tapi belum berangkat.
const BON_PHASES = ['WAIT_TRAIN', 'TO_PLATFORM', 'BOARDING', 'ON_TRAIN'];

export function queueStats(passengers = [], pendingCount = 0, stats = {}) {
  const list = Array.isArray(passengers) ? passengers : [];
  const antre = list.filter((p) => QUEUE_PHASES.includes(p.phase)).length +
    Math.max(0, Number(pendingCount) || 0);
  const bon = list.filter((p) =>
    BON_PHASES.includes(p.phase) || (p.phase === 'REACTING' && p.accepted)).length;
  return {
    antre,
    dilayani: Math.max(0, Number(stats.served) || 0),
    bon,
    berangkat: Math.max(0, Number(stats.departed) || 0)
  };
}

// Gift = jalur VIP: penumpang pengirim melompat antrean loket, tepat
// di belakang yang sedang dilayani (tidak menyalip orang di loket).
// Mengembalikan { moved, position } posisi baru di antrean (0 = depan).
// Keadilan VIP (review Shin): maks 1 VIP di antara 2 reguler dilayani,
// batas VIP per kereta, cooldown username, reguler menunggu lama
// (aging) tidak boleh disalip, boarding terkunci = tidak ada lompatan.
export const VIP_FAIR = { maxPerTrain: 3, cooldownMs: 60000,
  agingMs: 45000, regularsBetweenVip: 2 };
export function createVipFairness() {
  return { vipThisTrain: 0, regularsSinceVip: 99, lastVipAt: new Map(),
    resetTrain() { this.vipThisTrain = 0; },
    noteServed(wasVip) {
      if (wasVip) this.regularsSinceVip = 0;
      else this.regularsSinceVip += 1;
    },
    check(username, now = Date.now()) {
      const clean = cleanHandle(username);
      if (this.vipThisTrain >= VIP_FAIR.maxPerTrain)
        return { ok: false, reason: 'batas-vip-per-kereta' };
      if (this.regularsSinceVip < VIP_FAIR.regularsBetweenVip)
        return { ok: false, reason: 'giliran-reguler' };
      if (now - (this.lastVipAt.get(clean) || -Infinity) < VIP_FAIR.cooldownMs)
        return { ok: false, reason: 'cooldown-username' };
      return { ok: true };
    },
    record(username, now = Date.now()) {
      this.vipThisTrain += 1;
      this.regularsSinceVip = 0;
      this.lastVipAt.set(cleanHandle(username), now);
    } };
}
// Gift idempotent: replay event yang sama tidak dobel prioritas/poin/joget.
export function createGiftGuard({ windowMs = 120000, maxKeys = 300 } = {}) {
  const seen = new Map();
  return { accept(key, now = Date.now()) {
    if (!key) return true;
    for (const [k, at] of seen) if (now - at > windowMs) seen.delete(k);
    if (seen.has(key)) return false;
    seen.set(key, now);
    if (seen.size > maxKeys) seen.delete(seen.keys().next().value);
    return true;
  } };
}

export function vipJumpQueue(passengers, username, opts = {}) {
  const clean = cleanHandle(username);
  if (!clean || !Array.isArray(passengers)) return { moved: false, position: -1 };
  const queueIdx = passengers
    .map((p, i) => (QUEUE_PHASES.includes(p.phase) ? i : -1))
    .filter((i) => i >= 0);
  const fromPos = queueIdx.findIndex((i) =>
    cleanHandle(passengers[i].req?.handle) === clean);
  if (fromPos <= 0) return { moved: false, position: fromPos };
  if (opts.boardingLocked) return { moved: false, position: fromPos, reason: 'boarding-terkunci' };
  const frontAtCounter = passengers[queueIdx[0]]?.phase === 'AT_COUNTER';
  let toPos = frontAtCounter ? 1 : 0;
  // Aging: reguler yang menunggu > agingMs tidak boleh disalip VIP.
  const now = opts.now ?? Date.now();
  while (toPos < fromPos) {
    const ahead = passengers[queueIdx[toPos]];
    const waited = now - (ahead.queuedAt || ahead.req?.at || now);
    if (!ahead.vip && waited > (opts.agingMs ?? VIP_FAIR.agingMs)) toPos += 1;
    else break;
  }
  if (fromPos <= toPos) return { moved: false, position: fromPos };
  const [movedPassenger] = passengers.splice(queueIdx[fromPos], 1);
  passengers.splice(queueIdx[toPos], 0, movedPassenger);
  movedPassenger.vip = true;
  return { moved: true, position: toPos };
}

// Anti-spam lucu: komentar beruntun username sama dalam jendela singkat
// memicu peringatan petugas sekali per cooldown, bukan hukuman keras.
export function createSpamGuard({ windowMs = 8000, threshold = 4, warnCooldownMs = 20000 } = {}) {
  const hits = new Map(); // handle -> [timestamps]
  const warnedAt = new Map();
  return {
    register(username, now = Date.now()) {
      const clean = cleanHandle(username);
      if (!clean) return { spam: false, count: 0 };
      const recent = (hits.get(clean) || []).filter((t) => now - t < windowMs);
      recent.push(now);
      hits.set(clean, recent);
      const spam = recent.length >= threshold &&
        now - (warnedAt.get(clean) || -Infinity) >= warnCooldownMs;
      if (spam) warnedAt.set(clean, now);
      return { spam, count: recent.length };
    }
  };
}

// Milestone like bertahap: 500, 1000, 2500, 5000, 10000, lalu +10000.
const LIKE_STEPS = [500, 1000, 2500, 5000, 10000];
export function nextLikeMilestone(likes) {
  const n = Math.max(0, Number(likes) || 0);
  for (const step of LIKE_STEPS) if (n < step) return step;
  return Math.ceil((n + 1) / 10000) * 10000;
}
export function likeProgress(likes) {
  const n = Math.max(0, Number(likes) || 0);
  const target = nextLikeMilestone(n);
  const prev = LIKE_STEPS.filter((s) => s <= n).pop() ||
    (n >= 10000 ? Math.floor(n / 10000) * 10000 : 0);
  const span = Math.max(1, target - prev);
  return { likes: n, target, remaining: target - n,
    percent: Math.min(100, Math.round(((n - prev) / span) * 100)) };
}
export function crossedLikeMilestones(prevLikes, nextLikes) {
  const crossed = [];
  let cursor = Math.max(0, Number(prevLikes) || 0);
  const end = Math.max(cursor, Number(nextLikes) || 0);
  while (nextLikeMilestone(cursor) <= end) {
    const m = nextLikeMilestone(cursor);
    crossed.push(m);
    cursor = m;
  }
  return crossed;
}

// Menu gift ringkas: gift lebih besar = aksi lebih meriah. Yang tampil
// label aksi saja, bukan nominal. Prioritas selalu ikut di semua gift.
export const GIFT_MENU = [
  { id: 'prioritas', label: '⚡ Prioritas', desc: 'lompat antrean loket' },
  { id: 'joget', label: '💃 Joget', desc: 'petugas joget' },
  { id: 'joget-bareng', label: '🪩 Joget Bareng', desc: 'semua joget' },
  { id: 'juragan', label: '👑 Juragan Stasiun', desc: 'joget + mahkota' }
];
export function giftMenuAction(totalDiamonds) {
  const d = Math.max(0, Number(totalDiamonds) || 0);
  if (d >= 100) return GIFT_MENU[3];
  if (d >= 30) return GIFT_MENU[2];
  if (d >= 10) return GIFT_MENU[1];
  if (d >= 1) return GIFT_MENU[0];
  return null;
}

// Poin penumpang setia tersimpan lokal di state.loyalty:
// { handle: { points, served, lastDest } }. Struk DILAYANI tiap tiket
// diterima; sapaan kembali bila username pernah dilayani.
export function loyaltyRecord(loyalty, username) {
  const clean = cleanHandle(username);
  if (!clean || !loyalty || typeof loyalty !== 'object') return null;
  return loyalty[clean] || null;
}
export function recordServedTicket(loyalty, username, destinationName = '') {
  const clean = cleanHandle(username);
  if (!clean) return null;
  const store = (loyalty && typeof loyalty === 'object') ? loyalty : {};
  const prev = store[clean] || { points: 0, served: 0, lastDest: '' };
  const returning = prev.served > 0;
  const record = {
    points: prev.points + 10,
    served: prev.served + 1,
    lastDest: destinationName || prev.lastDest || ''
  };
  store[clean] = record;
  return { ...record, returning };
}
export function receiptText({ handle, destinationName, fare, points, returning }) {
  const lines = [
    `🧾 STRUK DILAYANI — ${handle}`,
    destinationName ? `Tujuan: ${destinationName}` : '',
    fare ? `Tiket: ${fare}` : '',
    `Poin setia: ${points}`,
    returning ? 'Selamat datang kembali!' : 'Penumpang baru, selamat datang!'
  ];
  return lines.filter(Boolean).join('\n');
}
