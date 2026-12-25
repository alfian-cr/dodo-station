/**
 * AudioQueueManager v1.6.2
 * Antrean suara prioritas. Jawaban Amel (priority >= 90) adalah URGENT:
 * - langsung menyalip antrean pengumuman/joke/bacaan Inoo lama (dibuang),
 * - memotong ucapan non-urgent yang sedang jalan,
 * - tidak pernah dibuang pruning/dedup (suara Amel tidak hilang),
 * - jeda antar ucapan pendek (120-180ms) seperti petugas loket sigap.
 * Bacaan Inoo dibatasi maxDurationMs agar Amel mulai bicara ~1 detik
 * setelah keputusan. Watchdog hanya membatalkan ucapan yang benar-benar
 * macet (tidak ada audio aktif), bukan suara Amel yang sedang normal.
 * File suara/segmen/base64 yang gagal selalu fallback TTS id-ID.
 */

const URGENT_PRIORITY = 90;
const DROPPABLE_KINDS = new Set(['inoo_read', 'announcement', 'joke', 'bell', 'resident_settle', 'dest_intro']);

export class AudioQueueManager {
  constructor(soundEngine, options = {}) {
    this.sound = soundEngine;
    this.gapMs = options.gapMs ?? 180;
    this.maxQueueSize = options.maxQueueSize ?? 8;

    this.queue = [];
    this.isPlaying = false;
    this.current = null;
    this.spokenHistory = new Map();
    this.enabled = true;
    this.timingLog = [];
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) this.clear();
  }

  setGapMs(ms) {
    this.gapMs = Math.max(80, Math.min(2000, Number(ms) || 180));
  }

  clear() {
    const dropped = this.queue;
    this.queue = [];
    for (const item of dropped) { try { item.onEnd?.(); } catch {} }
  }

  getQueueSize() {
    return this.queue.length;
  }

  _rememberKey(key) {
    if (!key) return;
    this.spokenHistory.set(key, Date.now());
    if (this.spokenHistory.size > 160) {
      const oldest = this.spokenHistory.keys().next().value;
      this.spokenHistory.delete(oldest);
    }
  }

  hasSpoken(key, windowMs = null) {
    if (!key || !this.spokenHistory.has(key)) return false;
    if (!windowMs) return true;
    return Date.now() - this.spokenHistory.get(key) < windowMs;
  }

  _dropQueued(predicate) {
    const kept = [];
    for (const q of this.queue) {
      if (predicate(q)) { try { q.onEnd?.(); } catch {} }
      else kept.push(q);
    }
    this.queue = kept;
  }

  enqueue(item) {
    if (!this.enabled || !item || !item.text) return false;
    const priority = item.priority ?? 50;
    const urgent = priority >= URGENT_PRIORITY;

    if (!urgent && item.dedupKey && this.hasSpoken(item.dedupKey, item.dedupWindowMs || null)) {
      return false;
    }
    if (!urgent && item.dedupKey && this.queue.some((q) => q.dedupKey === item.dedupKey)) {
      return false;
    }

    const entry = {
      priority: 50,
      profile: 'amel',
      ...item,
      enqueuedAt: Date.now()
    };

    if (urgent) {
      // Bacaan Inoo yang baru masuk (<1,5 dtk, pasangan jawaban ini) tidak
      // dibuang; bacaan/pengumuman lama dibuang agar Amel tidak telat.
      this._dropQueued((q) => DROPPABLE_KINDS.has(q.kind)
        && !(q.kind === 'inoo_read' && Date.now() - q.enqueuedAt < 1500));
      if (this.current && (this.current.item.priority ?? 50) < URGENT_PRIORITY
          && this.current.item.kind !== 'amel_reply' && this.current.item.kind !== 'host_answer') {
        this.current.interrupt();
      }
    }

    this.queue.push(entry);
    this.queue.sort((a, b) => b.priority - a.priority || a.enqueuedAt - b.enqueuedAt);

    while (this.queue.length > this.maxQueueSize) {
      let idx = -1;
      for (let i = this.queue.length - 1; i >= 0; i--) {
        if ((this.queue[i].priority ?? 50) < URGENT_PRIORITY) { idx = i; break; }
      }
      if (idx < 0) break;
      const [dropped] = this.queue.splice(idx, 1);
      try { dropped?.onEnd?.(); } catch {}
    }

    if (entry.dedupKey) this._rememberKey(entry.dedupKey);
    this._processNext();
    return true;
  }

  _expectedMs(item) {
    let chars = String(item.text || '').length;
    if (item.segments?.length) {
      chars = Math.max(chars, item.segments.reduce(
        (n, s) => n + String(s.tts || s.text || '').length + (s.voiceId ? 55 : 0), 0));
    }
    return Math.min(40000, Math.max(8000, chars * 240 + 3000));
  }

  async _processNext() {
    if (this.isPlaying || this.queue.length === 0) return;
    this.isPlaying = true;
    const item = this.queue.shift();
    const startedAt = Date.now();
    this.timingLog.push({
      kind: item.kind || 'voice', priority: item.priority ?? 50,
      enqueuedAt: item.enqueuedAt, startedAt, waitMs: startedAt - item.enqueuedAt
    });
    if (this.timingLog.length > 60) this.timingLog.shift();

    let endCalled = false;
    const origOnEnd = item.onEnd;
    item.onEnd = () => { if (!endCalled) { endCalled = true; try { origOnEnd?.(); } catch {} } };

    let resolveRace;
    const raceDone = new Promise((r) => { resolveRace = r; });
    let finished = false;
    let watchdogTimer = null;
    let maxTimer = null;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(watchdogTimer);
      clearTimeout(maxTimer);
      item.onEnd();
      resolveRace();
    };
    const interrupt = () => {
      try { this.sound.cancelCurrentVoice?.(); } catch {}
      finish();
    };
    this.current = { item, interrupt };

    if (item.maxDurationMs) maxTimer = setTimeout(interrupt, item.maxDurationMs);

    const hardCapAt = startedAt + 60000;
    const armWatchdog = (ms) => {
      watchdogTimer = setTimeout(() => {
        let active = false;
        try { active = Boolean(this.sound.isVoiceActive?.()); } catch {}
        if (active && Date.now() < hardCapAt) { armWatchdog(3000); return; }
        interrupt();
      }, ms);
    };
    armWatchdog(this._expectedMs(item));

    try {
      await Promise.race([
        (async () => {
          if (item.preChime) {
            this.sound.playStationChime();
            await new Promise((r) => setTimeout(r, 500));
          }
          let played = false;
          if (item.segments?.length) {
            played = await this.sound.speakSegmentsPromise(
              item.segments, item.profile, item.onStart, null);
          } else if (item.voiceId) {
            played = await this.sound.playVoiceFilePromise(item.voiceId, item.onStart, null);
          }
          if (!played && item.audioBase64) {
            played = await this.sound.playVoiceAudioPromise(
              item.audioBase64, item.mimeType || 'audio/mpeg', item.onStart, null);
          }
          if (!played) {
            await this.sound.speakPromise(item.text, item.profile, item.onStart, null);
          }
        })(),
        raceDone
      ]);
    } catch {
    } finally {
      finish();
      this.current = null;
      const gap = item.gapAfterMs ?? ((item.priority ?? 50) >= URGENT_PRIORITY ? 120 : this.gapMs);
      await new Promise((r) => setTimeout(r, gap));
      this.isPlaying = false;
      if (this.queue.length > 0) this._processNext();
    }
  }
}
