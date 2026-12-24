import { EventEmitter } from 'events';
import { ControlEvent, TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';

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
  const trimmed = raw.trim().replace(/^@+/, '');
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

export class TikTokConnectorService extends EventEmitter {
  constructor(options = {}) {
    super();
    this.signApiKey = options.signApiKey || process.env.TIKTOK_SIGN_API_KEY || '';
    this.pollIntervalMs = Math.max(10000, Number(options.pollIntervalMs || process.env.WAIT_LIVE_POLL_MS || 15000));

    this.username = '';
    this.status = LIVE_STATUS.DISCONNECTED;
    this.statusDetail = 'Belum terhubung';
    this.lastError = null;
    this.roomId = null;

    this.viewers = 0;
    this.commentCount = 0;
    this.giftCount = 0;

    this.connection = null;
    this.shouldMaintainConnection = false;
    this.waitTimer = null;
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
    this.seenComments = new Set();
    this.seenGiftKeys = new Set();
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
      giftCount: this.giftCount
    };
  }

  _setStatus(status, detail = '', errorMsg = null) {
    this.status = status;
    this.statusDetail = detail;
    this.lastError = errorMsg;
    this.emit('status', this.getSnapshot());
  }

  _clearTimers() {
    if (this.waitTimer) {
      clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  async _cleanupConnection() {
    if (this.connection) {
      try {
        this.connection.removeAllListeners();
        await this.connection.disconnect();
      } catch {
        // Abaikan error saat menutup koneksi lama
      }
      this.connection = null;
    }
  }

  async connectUsername(rawUsername) {
    const check = normalizeAndValidateUsername(rawUsername);
    if (!check.valid) {
      this._clearTimers();
      this.shouldMaintainConnection = false;
      await this._cleanupConnection();
      this._setStatus(LIVE_STATUS.ERROR, check.error, check.error);
      return { ok: false, error: check.error };
    }

    this._clearTimers();
    await this._cleanupConnection();

    this.username = check.username;
    this.shouldMaintainConnection = true;
    this.reconnectAttempt = 0;
    this.roomId = null;
    this.viewers = 0;
    this.commentCount = 0;
    this.giftCount = 0;
    this.seenComments.clear();
    this.seenGiftKeys.clear();

    await this._attemptLiveConnect(false);
    return { ok: true, username: this.username };
  }

  async disconnectUser() {
    this.shouldMaintainConnection = false;
    this._clearTimers();
    await this._cleanupConnection();
    this.roomId = null;
    this._setStatus(LIVE_STATUS.DISCONNECTED, 'Koneksi diputuskan oleh pengguna.', null);
  }

  _createConnectorInstance() {
    const opts = {
      processInitialData: false,
      fetchRoomInfoOnConnect: true,
      enableExtendedGiftInfo: true
    };
    if (this.signApiKey) {
      opts.apiKey = this.signApiKey;
    }
    return new TikTokLiveConnection(this.username, opts);
  }

  async _attemptLiveConnect(isReconnect = false) {
    if (!this.shouldMaintainConnection || !this.username) return;

    this._setStatus(
      isReconnect ? LIVE_STATUS.RECONNECTING : LIVE_STATUS.CONNECTING,
      isReconnect
        ? `Menghubungkan ulang ke @${this.username} (percobaan ${this.reconnectAttempt})...`
        : `Memeriksa status LIVE @${this.username}...`
    );

    await this._cleanupConnection();
    const conn = this._createConnectorInstance();
    this.connection = conn;

    try {
      const isLive = await conn.fetchIsLive();
      if (!this.shouldMaintainConnection || this.connection !== conn) return;

      if (!isLive) {
        this._setStatus(
          LIVE_STATUS.WAITING_FOR_LIVE,
          `@${this.username} belum LIVE. Menunggu otomatis...`
        );
        this._scheduleWaitPoll();
        return;
      }

      this._attachEventHandlers(conn);
      const state = await conn.connect();
      if (!this.shouldMaintainConnection || this.connection !== conn) return;

      this.roomId = state?.roomId || conn.roomId || null;
      this.reconnectAttempt = 0;
      this._setStatus(
        LIVE_STATUS.CONNECTED,
        `Terhubung ke LIVE @${this.username}`
      );
    } catch (err) {
      if (!this.shouldMaintainConnection || this.connection !== conn) return;
      const msg = this._extractReadableError(err);

      if (this._isOfflineError(err, msg)) {
        this._setStatus(
          LIVE_STATUS.WAITING_FOR_LIVE,
          `@${this.username} sedang offline. Menunggu mulai LIVE...`
        );
        this._scheduleWaitPoll();
      } else {
        // Jika error autentikasi/sign/rate-limit/jaringan, laporkan jelas dengan status ERROR
        // dan jadwalkan retry ringan bila ini error jaringan sementara
        this._setStatus(LIVE_STATUS.ERROR, `Gagal terhubung: ${msg}`, msg);
        if (this._isTransientNetworkError(msg)) {
          this._scheduleReconnect();
        }
      }
    }
  }

  _scheduleWaitPoll() {
    this._clearTimers();
    if (!this.shouldMaintainConnection) return;
    this.waitTimer = setTimeout(() => {
      this._attemptLiveConnect(false);
    }, this.pollIntervalMs);
  }

  _scheduleReconnect() {
    this._clearTimers();
    if (!this.shouldMaintainConnection) return;
    this.reconnectAttempt += 1;
    const delay = Math.min(25000, 3000 * Math.pow(1.6, this.reconnectAttempt - 1));
    this._setStatus(
      LIVE_STATUS.RECONNECTING,
      `Koneksi terputus. Reconnect dalam ${Math.round(delay / 1000)} detik...`
    );
    this.reconnectTimer = setTimeout(() => {
      this._attemptLiveConnect(true);
    }, delay);
  }

  _attachEventHandlers(conn) {
    conn.on(WebcastEvent.CHAT, (data) => {
      const user = data?.user?.uniqueId || data?.uniqueId || 'penonton';
      const nickname = data?.user?.nickname || user;
      const comment = (data?.comment ?? data?.content ?? '').trim();
      if (!comment) return;

      const msgId = data?.common?.msgId || `${user}:${comment}:${Math.floor(Date.now() / 8000)}`;
      if (this.seenComments.has(msgId)) return;
      this.seenComments.add(msgId);
      if (this.seenComments.size > 300) {
        const oldest = this.seenComments.values().next().value;
        this.seenComments.delete(oldest);
      }

      this.commentCount += 1;
      this.emit('chat', {
        id: String(msgId),
        username: `@${user.replace(/^@/, '')}`,
        nickname,
        comment,
        timestamp: Date.now()
      });
      this.emit('status', this.getSnapshot());
    });

    conn.on(WebcastEvent.GIFT, (data) => {
      const giftType = data?.giftDetails?.giftType ?? data?.giftType ?? 0;
      const repeatEnd = Boolean(data?.repeatEnd);
      // Tunggu akhir streak agar gift combo tidak dihitung berulang kali
      if (giftType === 1 && !repeatEnd) return;

      const msgId = data?.common?.msgId || `${data?.user?.uniqueId}:${data?.giftId}:${data?.groupId || Date.now()}`;
      if (this.seenGiftKeys.has(msgId)) return;
      this.seenGiftKeys.add(msgId);
      if (this.seenGiftKeys.size > 200) {
        const oldest = this.seenGiftKeys.values().next().value;
        this.seenGiftKeys.delete(oldest);
      }

      const senderRaw = data?.user?.uniqueId || data?.uniqueId || 'sultan_tiktok';
      const sender = `@${senderRaw.replace(/^@/, '')}`;
      const giftName =
        data?.giftDetails?.giftName ||
        data?.extendedGiftInfo?.name ||
        data?.giftName ||
        `Gift #${data?.giftId || '?'}`;
      const diamondCount = Math.max(
        1,
        Number(data?.giftDetails?.diamondCount ?? data?.extendedGiftInfo?.diamond_count ?? data?.diamondCount ?? 1)
      );
      const repeatCount = Math.max(1, Number(data?.repeatCount || 1));
      const totalDiamonds = diamondCount * repeatCount;

      this.giftCount += 1;
      this.emit('gift', {
        id: String(msgId),
        sender,
        giftId: data?.giftId || 0,
        giftName,
        diamondCount,
        repeatCount,
        totalDiamonds,
        timestamp: Date.now()
      });
      this.emit('status', this.getSnapshot());
    });

    conn.on(WebcastEvent.ROOM_USER, (data) => {
      const count = Number(data?.viewerCount ?? data?.total ?? 0);
      if (!Number.isNaN(count) && count >= 0) {
        this.viewers = count;
        this.emit('viewers', { viewers: count });
        this.emit('status', this.getSnapshot());
      }
    });

    conn.on(WebcastEvent.LIKE, (data) => {
      const count = Number(data?.likeCount ?? data?.count ?? 1);
      this.emit('like', { count });
    });

    conn.on(WebcastEvent.MEMBER, (data) => {
      const rawUser = data?.user?.uniqueId || data?.uniqueId || '';
      if (!rawUser) return;
      const username = `@${rawUser.replace(/^@/, '')}`;
      const nickname = data?.user?.nickname || rawUser;
      this.emit('member', {
        id: String(data?.common?.msgId || `mem_${rawUser}_${Date.now()}`),
        username,
        nickname,
        timestamp: Date.now()
      });
    });

    conn.on(WebcastEvent.STREAM_END, () => {
      if (!this.shouldMaintainConnection) return;
      this._setStatus(
        LIVE_STATUS.WAITING_FOR_LIVE,
        `LIVE @${this.username} berakhir. Menunggu sesi LIVE berikutnya...`
      );
      this._scheduleWaitPoll();
    });

    conn.on(ControlEvent.DISCONNECTED, () => {
      if (!this.shouldMaintainConnection) return;
      if (this.status === LIVE_STATUS.CONNECTED || this.status === LIVE_STATUS.CONNECTING) {
        this._scheduleReconnect();
      }
    });

    conn.on(ControlEvent.ERROR, (err) => {
      const msg = this._extractReadableError(err);
      this.emit('log', `TikTok Connector warning: ${msg}`);
    });
  }

  _extractReadableError(err) {
    if (!err) return 'Kesalahan tidak diketahui';
    const raw = typeof err === 'string' ? err : err.message || err.info || String(err);
    const lower = raw.toLowerCase();

    if (lower.includes('user_not_found') || lower.includes('19881007')) {
      return `Akun @${this.username} tidak ditemukan di TikTok (user_not_found).`;
    }
    if (lower.includes('failed to extract the sigi_state') && lower.includes('401')) {
      return 'Gagal cek LIVE dari TikTok (akses dibatasi / butuh TIKTOK_SIGN_API_KEY).';
    }
    if (lower.includes('rate limit') || lower.includes('429')) {
      return 'Terkena batas permintaan (rate limit 429). Coba lagi sebentar.';
    }
    // Potong agar tetap rapi di layar HP
    return raw.split('\n')[0].slice(0, 160);
  }

  _isOfflineError(err, msg) {
    const name = err?.name || '';
    const lower = (msg || '').toLowerCase();
    return (
      name.includes('UserOfflineError') ||
      lower.includes('offline') ||
      lower.includes('not live') ||
      lower.includes('isn\'t live') ||
      lower.includes('room id') && lower.includes('not found')
    );
  }

  _isTransientNetworkError(msg) {
    const lower = (msg || '').toLowerCase();
    return (
      lower.includes('econnreset') ||
      lower.includes('etimedout') ||
      lower.includes('enotfound') ||
      lower.includes('network') ||
      lower.includes('socket') ||
      lower.includes('timeout')
    );
  }
}
