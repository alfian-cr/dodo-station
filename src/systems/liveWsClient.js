/**
 * LiveWsClient - Klien WebSocket untuk komunikasi real-time dengan Backend Node.js.
 * Mendukung auto-reconnect, deteksi origin WebView Capacitor (127.0.0.1:8080 / localhost:8080), dan heartbeat.
 */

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

    const host = location.hostname || '';
    const isCapacitorOrFile =
      location.protocol === 'capacitor:' ||
      location.protocol === 'file:' ||
      (location.protocol === 'https:' && (host === 'localhost' || host === '127.0.0.1'));

    if (isCapacitorOrFile || !host) {
      return ['ws://127.0.0.1:8080', 'ws://localhost:8080'];
    }

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const portPart = location.port ? `:${location.port}` : (host === 'localhost' || host === '127.0.0.1' ? ':8080' : '');
    return [`${proto}//${host}${portPart}`];
  }

  connect() {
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

    this.ws.addEventListener('open', () => {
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

    this.ws.addEventListener('message', (event) => {
      try {
        const parsed = JSON.parse(event.data);
        this.onServerMessage(parsed);
      } catch {
        // Abaikan pesan tidak valid
      }
    });

    this.ws.addEventListener('close', () => {
      this._stopHeartbeat();
      this.onWsState(false);
      if (!opened) {
        this._candidateIndex += 1;
      }
      if (!this.closedIntentionally) {
        this._scheduleReconnect();
      }
    });

    this.ws.addEventListener('error', () => {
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
