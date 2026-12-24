/**
 * AudioQueueManager
 * Mengatur antrean pemutaran suara secara berurutan (tidak pernah bertabrakan),
 * berdasarkan prioritas, jeda antar percakapan, dan deduplikasi komentar.
 */

export class AudioQueueManager {
  constructor(soundEngine, options = {}) {
    this.sound = soundEngine;
    this.gapMs = options.gapMs ?? 420;
    this.maxQueueSize = options.maxQueueSize ?? 12;

    this.queue = [];
    this.isPlaying = false;
    this.spokenHistory = new Set(); // Mencegah komentar / kalimat sama dibaca 2x
    this.enabled = true;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.clear();
    }
  }

  setGapMs(ms) {
    this.gapMs = Math.max(150, Math.min(2000, Number(ms) || 420));
  }

  clear() {
    this.queue = [];
  }

  getQueueSize() {
    return this.queue.length;
  }

  _rememberKey(key) {
    if (!key) return;
    this.spokenHistory.add(key);
    if (this.spokenHistory.size > 120) {
      const oldest = this.spokenHistory.values().next().value;
      this.spokenHistory.delete(oldest);
    }
  }

  hasSpoken(key) {
    return Boolean(key && this.spokenHistory.has(key));
  }

  /**
   * Menambahkan item suara ke antrean terurut prioritas.
   * item: { kind, profile, priority, text, audioBase64, mimeType, dedupKey, preChime, onStart, onEnd }
   */
  enqueue(item) {
    if (!this.enabled || !item || !item.text) return false;

    if (item.dedupKey && this.hasSpoken(item.dedupKey)) {
      return false;
    }

    // Hindari duplikasi item yang masih menunggu di antrean
    if (item.dedupKey && this.queue.some((q) => q.dedupKey === item.dedupKey)) {
      return false;
    }

    const entry = {
      priority: 50,
      profile: 'commentator',
      ...item,
      enqueuedAt: Date.now()
    };

    this.queue.push(entry);
    // Urutkan prioritas tertinggi di depan; jika sama, FIFO
    this.queue.sort((a, b) => b.priority - a.priority || a.enqueuedAt - b.enqueuedAt);

    // Pangkas item prioritas terendah bila antrean kepanjangan
    while (this.queue.length > this.maxQueueSize) {
      this.queue.pop();
    }

    if (entry.dedupKey) {
      this._rememberKey(entry.dedupKey);
    }

    this._processNext();
    return true;
  }

  async _processNext() {
    if (this.isPlaying || this.queue.length === 0) return;
    this.isPlaying = true;

    const item = this.queue.shift();
    try {
      if (item.preChime) {
        this.sound.playStationChime();
        await new Promise((r) => setTimeout(r, 720));
      }

      let played = false;
      if (item.segments?.length) {
        played = await this.sound.speakSegmentsPromise(
          item.segments, item.profile, item.onStart, item.onEnd);
      } else if (item.voiceId) {
        played = await this.sound.playVoiceFilePromise(item.voiceId, item.onStart, item.onEnd);
      }
      if (!played && item.audioBase64) {
        played = await this.sound.playVoiceAudioPromise(
          item.audioBase64,
          item.mimeType || 'audio/mpeg',
          item.onStart,
          item.onEnd
        );
      }

      if (!played && !item.segments?.length && !item.voiceId) {
        // speakPromise: file suara Amel dulu, fallback TTS id-ID
        await this.sound.speakPromise(item.text, item.profile, item.onStart, item.onEnd);
      }
    } catch {
      if (item.onEnd) item.onEnd();
    } finally {
      await new Promise((r) => setTimeout(r, this.gapMs));
      this.isPlaying = false;
      if (this.queue.length > 0) {
        this._processNext();
      }
    }
  }
}
