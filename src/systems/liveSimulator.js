import {
  DESTINATIONS,
  LIVE_GIFTS,
  RANDOM_BANTER_COMMENTS,
  TIKTOK_PROFILES,
  parseDestinationFromComment
} from '../data/gameData.js';

/**
 * LiveSimulator - Mensimulasikan arus penonton TikTok LIVE,
 * komentar penumpang, banter penonton, like mengambang, dan gift saweran.
 */
export class LiveSimulator {
  constructor({ onChatMessage, onPassengerRequest, onGiftReceived, onViewerUpdate }) {
    this.onChatMessage = onChatMessage;
    this.onPassengerRequest = onPassengerRequest;
    this.onGiftReceived = onGiftReceived;
    this.onViewerUpdate = onViewerUpdate;

    this.autoChatEnabled = true;
    this.banterTimer = 2.0;
    this.giftTimer = 14.0;
    this.viewerTimer = 3.0;
    this.requestTimer = 1.2;
  }

  setAutoChat(enabled) {
    this.autoChatEnabled = Boolean(enabled);
  }

  _pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  createRandomPassengerRequest(stationLevel) {
    const profile = this._pick(TIKTOK_PROFILES);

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
      handle: '@kamu_penonton',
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
      const profile = this._pick(TIKTOK_PROFILES);
      this.onChatMessage({
        user: profile.handle,
        text: this._pick(RANDOM_BANTER_COMMENTS),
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

    // Gift saweran TikTok LIVE berkala
    this.giftTimer -= dt;
    if (this.giftTimer <= 0) {
      this.giftTimer = 18 + Math.random() * 14;
      const profile = this._pick(TIKTOK_PROFILES);
      const gift = this._pick(LIVE_GIFTS);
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
        reward: scaledReward
      });
    }
  }
}
