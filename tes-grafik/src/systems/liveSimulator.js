import {
  DESTINATIONS,
  KAMPUNG_BANTER_COMMENTS,
  KAMPUNG_PROFILES,
  LIVE_GIFTS,
  RANDOM_BANTER_COMMENTS,
  TIKTOK_PROFILES,
  parseDestinationFromComment
} from '../data/gameData.js';
import { normalizeMode } from './gameMode.js';

/**
 * LiveSimulator - Arus penumpang simulasi lokal.
 * Mode live: penonton TikTok simulasi (cadangan sebelum LIVE nyata tersambung).
 * Mode offline: warga kampung datang berkala, komentar + hadiah simulasi,
 * tanpa username TikTok dan tanpa jaringan apa pun.
 */
export class LiveSimulator {
  constructor({ onChatMessage, onPassengerRequest, onGiftReceived, onViewerUpdate, mode, getGiftSenderCandidates }) {
    this.onChatMessage = onChatMessage;
    this.onPassengerRequest = onPassengerRequest;
    this.onGiftReceived = onGiftReceived;
    this.onViewerUpdate = onViewerUpdate;

    this.mode = normalizeMode(mode);
    this.getGiftSenderCandidates = getGiftSenderCandidates || null;
    this.autoChatEnabled = true;
    this.realLiveConnected = false;
    this.banterTimer = 2.0;
    this.giftTimer = 14.0;
    this.viewerTimer = 3.0;
    this.requestTimer = 1.2;
  }

  setAutoChat(enabled) {
    this.autoChatEnabled = Boolean(enabled);
  }

  // LIVE TikTok asli tersambung: simulasi berhenti TOTAL (penonton, like,
  // komentar, penumpang, gift) agar angka yang tampil murni asli TikTok.
  // Sebelumnya like/penonton simulasi jalan terus karena dihitung sebelum
  // cek autoChat, jadi like terlihat simulasi walau sudah konek live.
  setRealLiveConnected(connected) {
    this.realLiveConnected = Boolean(connected);
  }

  setMode(mode) {
    this.mode = normalizeMode(mode);
  }

  get profiles() {
    return this.mode === 'offline' ? KAMPUNG_PROFILES : TIKTOK_PROFILES;
  }

  get banterComments() {
    return this.mode === 'offline' ? KAMPUNG_BANTER_COMMENTS : RANDOM_BANTER_COMMENTS;
  }

  _pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  createRandomPassengerRequest(stationLevel) {
    const profile = this._pick(this.profiles);

    // Campurkan rute sesuai level dan rute Negeri Awan
    let pool = DESTINATIONS;
    if (stationLevel <= 1 && Math.random() < 0.45) {
      // Sering munculkan komentar ikonik: Kota Jamur, Desa Salju Abadi, Hutan Pinus Biru, atau Lokal
      pool = DESTINATIONS.filter((d) => ['turki', 'jepang', 'amerika', 'warung', 'kampung', 'bandung'].includes(d.id));
    }

    const dest = this._pick(pool);
    const commentText = this._pick(dest.requests);

    return {
      handle: profile.handle,
      color: profile.color,
      text: commentText,
      destination: dest
    };
  }

  injectCustomComment(rawText) {
    const clean = (rawText || '').trim();
    if (!clean) return null;

    const parsed = parseDestinationFromComment(clean);
    const req = {
      handle: this.mode === 'offline' ? 'Kamu' : '@kamu_penonton',
      color: '#25f4ee',
      text: clean,
      destination: parsed.destination,
      isCustomUser: true
    };

    this.onChatMessage({
      user: req.handle,
      text: req.text,
      kind: 'request'
    });
    this.onPassengerRequest(req, true);
    return req;
  }

  update(dt, { stationLevel, queueCount }) {
    if (this.realLiveConnected) return;
    // Update jumlah penonton & likes secara organik
    this.viewerTimer -= dt;
    if (this.viewerTimer <= 0) {
      this.viewerTimer = 2.8 + Math.random() * 2.5;
      const baseTarget = 120 + stationLevel * 280;
      const deltaV = Math.floor((Math.random() - 0.42) * 18 + (baseTarget > 0 ? 3 : 0));
      const deltaLikes = 4 + Math.floor(Math.random() * (12 + stationLevel * 8));
      this.onViewerUpdate(deltaV, deltaLikes);
    }

    if (!this.autoChatEnabled) return;

    // Kirim komentar penonton acak
    this.banterTimer -= dt;
    if (this.banterTimer <= 0) {
      this.banterTimer = 3.2 + Math.random() * 3.5;
      const profile = this._pick(this.profiles);
      this.onChatMessage({
        user: profile.handle,
        text: this._pick(this.banterComments),
        kind: 'banter'
      });
    }

    // Spawn permintaan penumpang dari komentar jika antrean masih muat
    this.requestTimer -= dt;
    if (this.requestTimer <= 0) {
      this.requestTimer = queueCount === 0 ? 1.4 : 4.8 + Math.random() * 2.5;
      if (queueCount < 3) {
        const req = this.createRandomPassengerRequest(stationLevel);
        this.onChatMessage({
          user: req.handle,
          text: req.text,
          kind: 'request'
        });
        this.onPassengerRequest(req, false);
      }
    }

    // Gift berkala. Offline: hadiah warga kampung sesekali memicu
    // joget/VIP lewat jalur gift yang sama; pengirim diutamakan yang
    // sedang antre agar jalur VIP benar-benar terasa.
    this.giftTimer -= dt;
    if (this.giftTimer <= 0) {
      this.giftTimer = 18 + Math.random() * 14;
      const gift = this._pick(LIVE_GIFTS);
      if (this.mode === 'offline') {
        const candidates = (this.getGiftSenderCandidates?.() || [])
          .filter((h) => KAMPUNG_PROFILES.some((k) => k.handle === h));
        const sender = candidates.length && Math.random() < 0.75
          ? this._pick(candidates)
          : this._pick(KAMPUNG_PROFILES).handle;
        const roll = Math.random();
        const diamonds = roll < 0.5 ? 1 + Math.floor(Math.random() * 9)
          : roll < 0.8 ? 10 + Math.floor(Math.random() * 20)
          : roll < 0.95 ? 30 + Math.floor(Math.random() * 31)
          : 100;
        this.onChatMessage({
          user: sender,
          text: `memberi hadiah ${gift.icon} ${gift.name}!`,
          kind: 'gift'
        });
        this.onGiftReceived({
          sender, giftName: gift.name, icon: gift.icon,
          reward: diamonds * 100, diamonds, simulated: true, mode: this.mode
        });
      } else {
        const profile = this._pick(TIKTOK_PROFILES);
        const scaledReward = Math.round(gift.reward * (1 + stationLevel * 0.35));
        this.onChatMessage({
          user: profile.handle,
          text: `mengirim ${gift.icon} ${gift.name}!`,
          kind: 'gift'
        });
        this.onGiftReceived({
          sender: profile.handle,
          giftName: gift.name,
          icon: gift.icon,
          reward: scaledReward, simulated: true, mode: this.mode
        });
      }
    }
  }
}
