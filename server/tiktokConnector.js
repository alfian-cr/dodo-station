import { EventEmitter } from 'events';
import {
  TikTokLiveClient,
  EventType,
  checkOnline,
  diamondTotal,
  LikeAccumulator,
  isComboGift,
  isStreakOver
} from 'piratetok-live-js';

// Konektor LIVE SOBULJOU v1.9.8 — direct WebSocket TikTok (piratetok-live-js,
// 0BSD). TIDAK memakai sign server Euler lagi: jalur lama
// tiktok-live-connector -> Euler menolak anonim dengan
// "[Sign Error] Unexpected sign server status 401" dan retry 3-20 detik
// membakar kuota gratisnya. Jalur baru: ttwid anonim + WSS langsung,
// tanpa API key, tanpa akun, bisa ganti username live mana saja.
// v1.9.8: proxy egress VM WAJIB diteruskan eksplisit ke piratetok
// (.proxy(url) + argumen proxy checkOnline). Tanpa itu, NODE_USE_ENV_PROXY
// membuat ws menembak TLS ke proxy polos -> "write EPROTO ... wrong version
// number" sesaat setelah event connected, lalu RECONNECTING terus di HP
// walau akunnya benar-benar LIVE (terbukti @rakakecil.animasi 28 Des 2026).

export const LIVE_STATUS = {
  DISCONNECTED: 'DISCONNECTED',
  WAITING_FOR_LIVE: 'WAITING FOR LIVE',
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
  RECONNECTING: 'RECONNECTING',
  ERROR: 'ERROR'
};

export function normalizeAndValidateUsername(raw) {
  if (typeof raw !== 'string') {
    return { valid: false, username: '', error: 'Username harus berupa teks.' };
  }
  let trimmed = raw.trim();
  const urlMatch = trimmed.match(/tiktok\.com\/@([a-zA-Z0-9._]+)/i);
  if (urlMatch) trimmed = urlMatch[1];
  trimmed = trimmed.replace(/^@+/, '');
  if (!trimmed) {
    return { valid: false, username: '', error: 'Username TikTok tidak boleh kosong.' };
  }
  if (trimmed.includes('http://') || trimmed.includes('https://') || trimmed.includes('/')) {
    return {
      valid: false,
      username: '',
      error: 'Cukup masukkan username TikTok (contoh: @namapengguna), bukan URL.'
    };
  }
  if (!/^[a-zA-Z0-9._]{2,24}$/.test(trimmed)) {
    return {
      valid: false,
      username: '',
      error: 'Format username TikTok tidak valid (gunakan huruf, angka, titik, atau underscore, 2-24 karakter).'
    };
  }
  return { valid: true, username: trimmed, error: null };
}

const num = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

export class TikTokConnectorService extends EventEmitter {
  constructor(options = {}) {
    super();
    this.pollIntervalMs = Math.max(10000, Number(options.pollIntervalMs || process.env.WAIT_LIVE_POLL_MS || 15000));
    this.username = '';
    this.status = LIVE_STATUS.DISCONNECTED;
    this.statusDetail = 'Belum terhubung';
    this.lastError = null;
    this.roomId = null;
    this.viewers = 0;
    this.commentCount = 0;
    this.giftCount = 0;
    this.likeCount = 0; // total like ASLI room TikTok (data.total)
    this.likeAccumulator = new LikeAccumulator();
    this.connection = null;
    this.shouldMaintainConnection = false;
    this.waitTimer = null;
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
    this.generation = 0; // naik tiap connect/disconnect: abaikan callback basi
    this.seenComments = new Set();
    this.seenGiftKeys = new Set();
    // Proxy egress (VM ini): tanpa diteruskan eksplisit, WSS TikTok gagal
    // EPROTO wrong version number dan status mentok RECONNECTING.
    this.proxy = options.proxy || process.env.https_proxy || process.env.HTTPS_PROXY ||
      process.env.all_proxy || process.env.ALL_PROXY || undefined;
    // Bisa disuntik saat tes; produksi memakai piratetok asli.
    this._checkOnline = options.checkOnline ||
      ((username) => checkOnline(username, 10000, 'id', 'ID', this.proxy));
    this._createClient = options.createClient || ((username) => {
      const client = new TikTokLiveClient(username)
        .maxRetries(5).staleTimeout(90000).language('id').region('ID');
      return this.proxy ? client.proxy(this.proxy) : client;
    });
  }

  getSnapshot() {
    return {
      username: this.username,
      status: this.status,
      statusDetail: this.statusDetail,
      lastError: this.lastError,
      roomId: this.roomId,
      viewers: this.viewers,
      commentCount: this.commentCount,
      giftCount: this.giftCount,
      likeCount: this.likeCount
    };
  }

  _setStatus(status, detail = '', errorMsg = null) {
    this.status = status;
    this.statusDetail = detail;
    this.lastError = errorMsg;
    this.emit('status', this.getSnapshot());
  }

  _clearTimers() {
    if (this.waitTimer) clearTimeout(this.waitTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.waitTimer = null;
    this.reconnectTimer = null;
  }

  _cleanupConnection() {
    if (this.connection) {
      try {
        this.connection.removeAllListeners();
        this.connection.disconnect();
      } catch { /* abaikan */ }
      this.connection = null;
    }
  }

  async connectUsername(rawUsername) {
    const check = normalizeAndValidateUsername(rawUsername);
    if (!check.valid) {
      this.generation += 1;
      this._clearTimers();
      this.shouldMaintainConnection = false;
      this._cleanupConnection();
      this._setStatus(LIVE_STATUS.ERROR, check.error, check.error);
      return { ok: false, error: check.error };
    }
    // Dedupe: tekan HUBUNGKAN berkali-kali untuk akun yang sama tidak
    // membuat koneksi baru (penyebab loop 401 kemarin).
    if (
      this.shouldMaintainConnection &&
      this.username === check.username &&
      [LIVE_STATUS.CONNECTING, LIVE_STATUS.CONNECTED, LIVE_STATUS.WAITING_FOR_LIVE, LIVE_STATUS.RECONNECTING].includes(this.status)
    ) {
      this.emit('status', this.getSnapshot());
      return { ok: true, username: this.username, deduped: true };
    }

    this.generation += 1;
    this._clearTimers();
    this._cleanupConnection();
    this.username = check.username;
    this.shouldMaintainConnection = true;
    this.reconnectAttempt = 0;
    this.roomId = null;
    this.viewers = 0;
    this.commentCount = 0;
    this.giftCount = 0;
    this.likeCount = 0;
    this.likeAccumulator.reset();
    this.seenComments.clear();
    this.seenGiftKeys.clear();
    await this._attemptLiveConnect(false);
    return { ok: true, username: this.username };
  }

  async disconnectUser() {
    this.generation += 1;
    this.shouldMaintainConnection = false;
    this._clearTimers();
    this._cleanupConnection();
    this.roomId = null;
    this._setStatus(LIVE_STATUS.DISCONNECTED, 'Koneksi diputuskan oleh pengguna.', null);
  }

  async _attemptLiveConnect(isReconnect = false) {
    if (!this.shouldMaintainConnection || !this.username) return;
    const gen = this.generation;
    const alive = () => this.shouldMaintainConnection && this.generation === gen;

    this._setStatus(
      isReconnect ? LIVE_STATUS.RECONNECTING : LIVE_STATUS.CONNECTING,
      isReconnect
        ? `Menghubungkan ulang ke @${this.username}...`
        : `Memeriksa status LIVE @${this.username}...`
    );

    // Cek online dulu (murah, tanpa sign server): belum live = menunggu,
    // bukan error, dan tidak membakar kuota apa pun.
    try {
      const info = await Promise.race([
        this._checkOnline(this.username),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout cek live')), 12000))
      ]);
      if (!alive()) return;
      this.roomId = info?.roomId ? String(info.roomId) : null;
    } catch (err) {
      if (!alive()) return;
      const name = err?.name || '';
      if (name === 'HostNotOnlineError') {
        this._setStatus(LIVE_STATUS.WAITING_FOR_LIVE, `@${this.username} belum LIVE. Menunggu otomatis, mulai live saja nanti tersambung sendiri.`);
        this._scheduleWaitPoll();
        return;
      }
      if (name === 'UserNotFoundError') {
        const msg = `Akun @${this.username} tidak ditemukan di TikTok. Periksa username-nya.`;
        this._setStatus(LIVE_STATUS.ERROR, msg, msg);
        return;
      }
      // Gangguan sesaat / dibatasi: tunggu lama, jangan loop cepat.
      this.emit('log', `checkOnline ${name}: ${err?.message || err}`);
      this._scheduleReconnect(name.includes('Blocked') ? 300000 : 60000);
      return;
    }

    this._cleanupConnection();
    const client = this._createClient(this.username);
    this.connection = client;
    this._attachEventHandlers(client, gen);

    try {
      const roomId = await client.connect();
      if (!alive() || this.connection !== client) return;
      this.roomId = roomId ? String(roomId) : this.roomId;
      this.reconnectAttempt = 0;
      this._setStatus(LIVE_STATUS.CONNECTED, `Terhubung ke LIVE @${this.username}. Komentar penonton masuk otomatis.`);
    } catch (err) {
      if (!alive() || this.connection !== client) return;
      const name = err?.name || '';
      this.emit('log', `connect ${name}: ${err?.message || err}`);
      if (name === 'HostNotOnlineError') {
        this._setStatus(LIVE_STATUS.WAITING_FOR_LIVE, `@${this.username} belum LIVE. Menunggu otomatis...`);
        this._scheduleWaitPoll();
      } else if (name === 'UserNotFoundError') {
        const msg = `Akun @${this.username} tidak ditemukan di TikTok. Periksa username-nya.`;
        this._setStatus(LIVE_STATUS.ERROR, msg, msg);
      } else {
        // Pesan ramah di HP, bukan raw error teknis.
        this._scheduleReconnect(name.includes('Blocked') ? 300000 : 45000);
      }
    }
  }

  _scheduleWaitPoll() {
    this._clearTimers();
    if (!this.shouldMaintainConnection) return;
    this.waitTimer = setTimeout(() => this._attemptLiveConnect(false), this.pollIntervalMs);
  }

  _scheduleReconnect(baseMs = 45000) {
    this._clearTimers();
    if (!this.shouldMaintainConnection) return;
    this.reconnectAttempt += 1;
    // Backoff panjang 45dtk -> 90 -> 180, maks 5 menit. Tidak ada loop 3 detik.
    const delay = Math.min(300000, baseMs * Math.pow(2, Math.min(3, this.reconnectAttempt - 1)));
    this._setStatus(
      LIVE_STATUS.RECONNECTING,
      `Koneksi LIVE @${this.username} terganggu. Coba lagi otomatis dalam ${Math.round(delay / 1000)} detik, tidak perlu tekan tombol lagi.`
    );
    this.reconnectTimer = setTimeout(() => this._attemptLiveConnect(true), delay);
  }

  _userOf(data) {
    const u = data?.user || data?.sender || {};
    const unique = String(u.uniqueId || u.unique_id || data?.uniqueId || 'penonton').replace(/^@/, '');
    return { unique, nickname: u.nickname || u.nickName || unique };
  }

  _attachEventHandlers(client, gen) {
    const alive = () => this.shouldMaintainConnection && this.generation === gen && this.connection === client;

    client.on(EventType.chat, (data) => {
      if (!alive()) return;
      const comment = String(data?.content ?? data?.comment ?? '').trim();
      if (!comment) return;
      const { unique, nickname } = this._userOf(data);
      const msgId = String(data?.common?.msgId || data?.msgId || `${unique}:${comment}:${Math.floor(Date.now() / 8000)}`);
      if (this.seenComments.has(msgId)) return;
      this.seenComments.add(msgId);
      if (this.seenComments.size > 300) this.seenComments.delete(this.seenComments.values().next().value);
      this.commentCount += 1;
      this.emit('chat', { id: msgId, username: `@${unique}`, nickname, comment, timestamp: Date.now() });
      this.emit('status', this.getSnapshot());
    });

    client.on(EventType.gift, (data) => {
      if (!alive()) return;
      try {
        const combo = Number(data?.gift?.type ?? data?.giftDetails?.giftType) === 1 || isComboGift(data);
        const over = Boolean(data?.repeatEnd) || (combo && isStreakOver(data) && data?.repeatEnd === undefined);
        if (combo && !over) return;
      } catch { /* lanjut */ }
      const { unique } = this._userOf(data);
      const giftId = data?.giftId ?? data?.gift?.id ?? data?.giftDetails?.giftId ?? 0;
      const msgId = String(data?.common?.msgId || data?.msgId || `${unique}:${giftId}:${data?.groupId || Date.now()}`);
      if (this.seenGiftKeys.has(msgId)) return;
      this.seenGiftKeys.add(msgId);
      if (this.seenGiftKeys.size > 200) this.seenGiftKeys.delete(this.seenGiftKeys.values().next().value);
      const repeatCount = Math.max(1, num(data?.repeatCount, 1));
      let total = 0;
      try { total = diamondTotal(data); } catch { /* abaikan */ }
      const diamondCount = total > 0 ? Math.max(1, Math.round(total / repeatCount)) : Math.max(1, num(data?.gift?.diamondCount ?? data?.giftDetails?.diamondCount ?? data?.diamondCount, 1));
      this.giftCount += 1;
      this.emit('gift', {
        id: msgId,
        sender: `@${unique}`,
        giftId,
        giftName: data?.gift?.name || data?.giftDetails?.giftName || data?.giftName || `Gift #${giftId || '?'}`,
        diamondCount,
        repeatCount,
        totalDiamonds: total > 0 ? total : diamondCount * repeatCount,
        timestamp: Date.now()
      });
    });

    client.on(EventType.roomUserSeq, (data) => {
      if (!alive()) return;
      const count = num(data?.totalUser ?? data?.viewerCount ?? data?.total ?? data?.userCount, NaN);
      if (Number.isFinite(count) && count >= 0) {
        this.viewers = count;
        this.emit('viewers', { viewers: count });
        this.emit('status', this.getSnapshot());
      }
    });

    client.on(EventType.like, (data) => {
      if (!alive()) return;
      // Like ASLI TikTok: count = delta event ini, total = total_like_count
      // room. LikeAccumulator memonotonkan total yang kadang mundur antar
      // shard server TikTok. Tanpa total, pakai akumulasi sejak tersambung.
      const stats = this.likeAccumulator.process({
        count: Math.max(0, num(data?.count ?? data?.likeCount, 0)),
        total: Math.max(0, num(data?.total ?? data?.totalLikeCount ?? data?.total_like_count, 0))
      });
      const count = Math.max(1, stats.eventLikeCount || 1);
      this.likeCount = stats.totalLikeCount > 0
        ? Math.max(this.likeCount, stats.totalLikeCount)
        : this.likeCount + count;
      const { unique } = this._userOf(data);
      this.emit('like', { count, total: this.likeCount, username: `@${unique}` });
    });

    const onMember = (data) => {
      if (!alive()) return;
      const { unique, nickname } = this._userOf(data);
      if (!unique || unique === 'penonton') return;
      this.emit('member', { id: `mem_${unique}_${Date.now()}`, username: `@${unique}`, nickname, timestamp: Date.now() });
    };
    client.on(EventType.member, onMember);
    client.on(EventType.join, onMember);

    client.on(EventType.liveEnded, () => {
      if (!alive()) return;
      this._setStatus(LIVE_STATUS.WAITING_FOR_LIVE, `LIVE @${this.username} berakhir. Menunggu sesi LIVE berikutnya...`);
      this._scheduleWaitPoll();
    });

    client.on(EventType.reconnecting, () => {
      if (!alive()) return;
      this.emit('log', 'piratetok reconnecting');
    });

    client.on(EventType.disconnected, () => {
      if (!alive()) return;
      if (this.status === LIVE_STATUS.CONNECTED || this.status === LIVE_STATUS.CONNECTING) {
        this._scheduleReconnect(30000);
      }
    });

    client.on('error', (err) => {
      this.emit('log', `TikTok connector warning: ${err?.name || ''} ${err?.message || err}`);
    });
  }
}
