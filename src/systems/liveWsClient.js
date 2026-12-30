/**
 * LiveWsClient - Klien WebSocket untuk komunikasi real-time dengan backend LIVE.
 * Mendukung auto-reconnect, deteksi origin WebView Capacitor (127.0.0.1:8080 / localhost:8080), dan heartbeat.
 * v1.4.2: alamat server bisa diatur dari UI (mis. wss://…workers.dev/ws) dan
 * tersimpan di localStorage 'dodo_ws_url'; kosong = default lokal.
 */

/**
 * Normalisasi alamat server dari kolom UI.
 * - '' -> '' (pakai default lokal)
 * - https://host[/path] -> wss://host[/path], http:// -> ws://
 * - host tanpa skema (mis. sobuljou-live.x.workers.dev) -> wss://host/ws
 * - path kosong/'/' -> ditambah /ws (endpoint backend Cloudflare)
 * Mengembalikan null bila tidak valid.
 */
export const DEFAULT_SERVER_URL = 'wss://sobuljou-webhook.garaboxker.workers.dev/ws';

export function normalizeServerUrl(raw) {
  let value = String(raw || '').trim();
  if (!value) return '';
  if (/^https:\/\//i.test(value)) value = 'wss://' + value.slice(8);
  else if (/^http:\/\//i.test(value)) value = 'ws://' + value.slice(7);
  else if (!/^wss?:\/\//i.test(value)) value = 'wss://' + value;

  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') return null;
  if (!url.hostname) return null;
  if (!url.pathname || url.pathname === '/') url.pathname = '/ws';
  return url.toString();
}

export class LiveWsClient {
  constructor({ onWsState, onServerMessage }) {
    this.onWsState = onWsState;
    this.onServerMessage = onServerMessage;
    this.ws = null;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
    this.closedIntentionally = false;
    this.pendingTikTokUser = null;
    this._candidateIndex = 0;
    this.enabled = true; // mode offline: false = tidak membuka jaringan apa pun
  }

  _getCandidateUrls() {
    try {
      if (typeof window !== 'undefined' && window.DODO_WS_URL) {
        return [String(window.DODO_WS_URL).trim()];
      }
      const saved = localStorage.getItem('dodo_ws_url');
      if (saved && saved.trim()) {
        return [saved.trim()];
      }
    } catch (_) {}

    // Build HP live: default langsung ke webhook Cloudflare, tanpa PC/server lokal.
    return [DEFAULT_SERVER_URL];
  }

  /** Alamat tersimpan dari UI ('' = default lokal). */
  getServerUrl() {
    try {
      return (localStorage.getItem('dodo_ws_url') || '').trim() || DEFAULT_SERVER_URL;
    } catch {
      return DEFAULT_SERVER_URL;
    }
  }

  /**
   * Simpan alamat server baru lalu sambung ulang ke alamat itu.
   * raw kosong = hapus pilihan, kembali ke default lokal.
   * Mengembalikan alamat ternormalisasi, atau null bila tidak valid.
   */
  setServerUrl(raw) {
    const normalized = normalizeServerUrl(raw);
    if (normalized === null) return null;
    try {
      if (normalized) localStorage.setItem('dodo_ws_url', normalized);
      else localStorage.removeItem('dodo_ws_url');
    } catch (_) {}
    this._candidateIndex = 0;
    this.reconnectAttempt = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      this.closedIntentionally = true;
      try { old.close(); } catch (_) {}
    }
    this.closedIntentionally = false;
    if (this.enabled) this.connect();
    return normalized;
  }

  /** Mode offline mematikan klien total: connect tidak membuka socket. */
  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) this.disconnect();
  }

  /** Putus total + hentikan reconnect (ganti ke mode offline). */
  disconnect() {
    this.closedIntentionally = true;
    this.pendingTikTokUser = null;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this._stopHeartbeat();
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try { old.close(); } catch (_) {}
      this.onWsState(false);
    }
  }

  connect() {
    if (!this.enabled) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.closedIntentionally = false;
    const candidates = this._getCandidateUrls();
    const url = candidates[this._candidateIndex % candidates.length];

    try {
      this.ws = new WebSocket(url);
    } catch {
      this._candidateIndex += 1;
      this._scheduleReconnect();
      return;
    }

    let opened = false;
    const socket = this.ws;

    socket.addEventListener('open', () => {
      if (this.ws !== socket) return;
      opened = true;
      this.reconnectAttempt = 0;
      this.onWsState(true);
      this._startHeartbeat();
      if (this.pendingTikTokUser) {
        const userToConnect = this.pendingTikTokUser;
        this.pendingTikTokUser = null;
        this.send({ type: 'connect_tiktok', username: userToConnect });
      }
    });

    socket.addEventListener('message', (event) => {
      if (this.ws !== socket) return;
      try {
        const parsed = JSON.parse(event.data);
        this.onServerMessage(parsed);
      } catch {
        // Abaikan pesan tidak valid
      }
    });

    socket.addEventListener('close', () => {
      if (this.ws !== socket) return; // socket lama diganti alamat server baru
      this._stopHeartbeat();
      this.onWsState(false);
      if (!opened) {
        this._candidateIndex += 1;
      }
      if (!this.closedIntentionally) {
        this._scheduleReconnect();
      }
    });

    socket.addEventListener('error', () => {
      // Event close akan menyusul dan memicu reconnect
    });
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    this.pingTimer = setInterval(() => {
      this.send({ type: 'ping' });
    }, 20000);
  }

  _stopHeartbeat() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectAttempt += 1;
    const delay = Math.min(15000, 1200 * Math.pow(1.35, this.reconnectAttempt - 1));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  send(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
      return true;
    }
    return false;
  }

  connectTikTok(username) {
    if (!this.enabled) return false;
    const clean = String(username || '').trim();
    if (!clean) return false;
    const sent = this.send({ type: 'connect_tiktok', username: clean });
    if (!sent) {
      this.pendingTikTokUser = clean;
      this.connect();
    }
    return true;
  }

  disconnectTikTok() {
    this.pendingTikTokUser = null;
    return this.send({ type: 'disconnect_tiktok' });
  }

  syncConfig(config) {
    return this.send({ type: 'sync_config', payload: config });
  }

  requestAiReply(payload) {
    return this.send({ type: 'request_ai_reply', payload });
  }

  requestAnnouncement(text) {
    return this.send({ type: 'request_announcement', payload: { text } });
  }
}
