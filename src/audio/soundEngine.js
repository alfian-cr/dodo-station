/**
 * SoundEngine - Mesin audio multi-voice + efek stasiun + atmosfer hidup.
 * Mendukung profil:
 * - amel: suara host Amel perempuan (file lokal, fallback TTS perempuan id-ID)
 * - commentator: Narator perempuan bahasa Indonesia
 * - announcer: Pengumuman stasiun formal + chime ding-dong
 * - visitor_male / visitor_female: Variasi suara pengunjung stasiun
 *
 * Suara host utama: suara Amel sendiri (ZONOS3-Mini) yang sudah
 * direkam jadi file lokal assets/voice/*.mp3 (voiceManifest.js).
 * TTS Android/Web Speech id-ID hanya fallback untuk kalimat dinamis.
 */
import { voiceIdForText, voiceUrl } from './voiceManifest.js';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.ttsEnabled = true;
    this.voiceEnabled = true;
    this.volume = 0.85;
    this.speechRate = 1.05;
    this.isUnlocked = false;
    this.activeVoiceAudio = null;
    this.voicesLoaded = [];

    if ('speechSynthesis' in window) {
      const loadVoices = () => {
        this.voicesLoaded = window.speechSynthesis.getVoices() || [];
      };
      loadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    }
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.isUnlocked = true;
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
  }

  setTtsEnabled(enabled) {
    this.ttsEnabled = Boolean(enabled);
    if (!this.ttsEnabled && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  setVoiceEnabled(enabled) {
    this.voiceEnabled = Boolean(enabled);
    if (!this.voiceEnabled) {
      if (this.activeVoiceAudio) {
        this.activeVoiceAudio.pause();
        this.activeVoiceAudio = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  }

  
  async _speakAndroidTTS(text, lang = "id-ID", rate = 1.0, pitch = 1.0) {
    try {
      const tts = window?.Capacitor?.Plugins?.TextToSpeech;
      if (tts && typeof tts.speak === "function") {
        await tts.speak({
          text: String(text || ""),
          lang,
          rate,
          pitch,
          volume: this.volume,
          category: "ambient"
        });
        return true;
      }
    } catch (_) {}
    return false;
  }

  setVolume(volPercent) {
    this.volume = Math.max(0, Math.min(1, Number(volPercent) / 100));
    if (this.activeVoiceAudio) {
      this.activeVoiceAudio.volume = this.volume;
    }
  }

  setSpeechRate(rate) {
    this.speechRate = Math.max(0.75, Math.min(1.4, Number(rate) || 1.05));
  }

  _canPlay() {
    if (!this.sfxEnabled) return false;
    if (!this.ctx) this.unlock();
    return Boolean(this.ctx);
  }

  _playTone(freq, duration, type = 'sine', baseVolume = 0.14, delay = 0, slideTo = null) {
    if (!this._canPlay() || this.volume <= 0.01) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const scaledVol = Math.max(0.002, baseVolume * this.volume);

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(scaledVol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPop() {
    this._playTone(520, 0.07, 'sine', 0.08, 0, 760);
  }

  playBell() {
    if (!this._canPlay()) return;
    this._playTone(1318, 0.45, 'sine', 0.18, 0);
    this._playTone(2637, 0.35, 'triangle', 0.07, 0);
  }

  playStationChime() {
    if (!this._canPlay()) return;
    // Nada pengumuman stasiun klasik (Ding-Dong-Ding!)
    this._playTone(587.33, 0.25, 'sine', 0.12, 0);
    this._playTone(739.99, 0.25, 'sine', 0.12, 0.22);
    this._playTone(880.0, 0.45, 'sine', 0.14, 0.44);
  }

  playCrowdMurmur() {
    if (!this._canPlay() || this.volume <= 0.01) return;
    // Bisikan percakapan halus suasana stasiun ramai
    const base = 240 + Math.random() * 240;
    for (let i = 0; i < 3; i++) {
      this._playTone(base + (Math.random() - 0.5) * 90, 0.07, 'sine', 0.028, i * 0.085);
    }
  }

  playStamp() {
    this._playTone(140, 0.09, 'triangle', 0.2, 0, 65);
    this._playTone(420, 0.06, 'square', 0.06, 0.04, 260);
  }

  playCash() {
    this._playTone(987.77, 0.12, 'sine', 0.14, 0);
    this._playTone(1318.51, 0.25, 'sine', 0.16, 0.08);
  }

  playAccept() {
    this.playStamp();
    this._playTone(523.25, 0.12, 'triangle', 0.14, 0.09);
    this._playTone(659.25, 0.12, 'triangle', 0.14, 0.17);
    this._playTone(783.99, 0.22, 'triangle', 0.16, 0.25);
  }

  playReject() {
    this._playTone(360, 0.16, 'sawtooth', 0.09, 0, 290);
    this._playTone(250, 0.26, 'sawtooth', 0.09, 0.14, 150);
  }

  playMission() {
    this._playTone(587.33, 0.1, 'sine', 0.13, 0);
    this._playTone(783.99, 0.1, 'sine', 0.13, 0.09);
    this._playTone(1046.5, 0.24, 'triangle', 0.15, 0.18);
  }

  playUpgradeFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this._playTone(n, 0.22, 'triangle', 0.16, idx * 0.1);
    });
  }

  playTrainHorn() {
    if (!this._canPlay()) return;
    this._playTone(277.18, 0.55, 'sawtooth', 0.08, 0);
    this._playTone(349.23, 0.55, 'sawtooth', 0.07, 0);
    this._playTone(277.18, 0.7, 'sawtooth', 0.08, 0.65);
    this._playTone(349.23, 0.7, 'sawtooth', 0.07, 0.65);
  }

  playGift() {
    this._playTone(784, 0.1, 'sine', 0.12, 0);
    this._playTone(988, 0.1, 'sine', 0.12, 0.08);
    this._playTone(1175, 0.18, 'sine', 0.14, 0.16);
    this._playTone(1568, 0.28, 'sine', 0.14, 0.24);
  }

  playChatter(pitchBase = 340) {
    for (let i = 0; i < 4; i++) {
      const freq = pitchBase + (Math.random() - 0.3) * 140;
      this._playTone(freq, 0.055, 'triangle', 0.06, i * 0.065);
    }
  }

  _pickVoiceForProfile(profile) {
    const voices = this.voicesLoaded.length
      ? this.voicesLoaded
      : 'speechSynthesis' in window
        ? window.speechSynthesis.getVoices() || []
        : [];
    const idVoices = voices.filter((v) => (v.lang || '').toLowerCase().startsWith('id'));
    if (!idVoices.length) return null;

    if (profile === 'amel' || profile === 'commentator' || profile === 'visitor_female' || profile === 'announcer') {
      const fem = idVoices.find((v) => /female|perempuan|wanita|gadis|sari|damayanti|id-id-x-idd|id-id-x-dfz/i.test(v.name));
      return fem || idVoices[0];
    }
    if (profile === 'visitor_male') {
      const male = idVoices.find((v) => /male|pria|laki|ardi|budi|id-id-x-idc|id-id-x-ide/i.test(v.name));
      return male || idVoices[idVoices.length - 1];
    }
    return idVoices[0];
  }

  _getPitchAndRate(profile) {
    const r = this.speechRate;
    switch (profile) {
      case 'commentator':
        return { pitch: 1.18, rate: Math.min(1.45, r * 1.02) };
      case 'announcer':
        return { pitch: 1.05, rate: Math.max(0.72, r * 0.92) };
      case 'visitor_female':
        return { pitch: 1.24, rate: r };
      case 'visitor_male':
        return { pitch: 0.9, rate: r };
      case 'amel':
      default:
        return { pitch: 1.15, rate: r };
    }
  }

  /**
   * Memutar klip audio base64 (ElevenLabs) dan mengembalikan Promise saat selesai.
   */
  playVoiceAudioPromise(base64, mimeType = 'audio/mpeg', onStart = null, onEnd = null) {
    return new Promise((resolve) => {
      if (!this.voiceEnabled || !base64) {
        resolve(false);
        return;
      }
      try {
        if (this.activeVoiceAudio) {
          this.activeVoiceAudio.pause();
          this.activeVoiceAudio = null;
        }
        const audio = new Audio(`data:${mimeType};base64,${base64}`);
        audio.volume = this.volume;
        audio.playbackRate = Math.max(0.8, Math.min(1.35, this.speechRate));
        this.activeVoiceAudio = audio;

        let settled = false;
        const finish = (playedOk) => {
          if (settled) return;
          settled = true;
          if (this.activeVoiceAudio === audio) this.activeVoiceAudio = null;
          if (onEnd) onEnd();
          resolve(playedOk);
        };

        audio.addEventListener('play', () => {
          if (onStart) onStart();
        });
        audio.addEventListener('ended', () => finish(true));
        audio.addEventListener('error', () => finish(false));

        audio.play().catch(() => finish(false));
      } catch {
        if (onEnd) onEnd();
        resolve(false);
      }
    });
  }

  /** Memutar file suara suara Amel lokal. Promise true bila benar terputar. */
  playVoiceFilePromise(voiceId, onStart = null, onEnd = null) {
    return new Promise((resolve) => {
      if (!this.voiceEnabled || !voiceId) { resolve(false); return; }
      try {
        if (this.activeVoiceAudio) { this.activeVoiceAudio.pause(); this.activeVoiceAudio = null; }
        const audio = new Audio(voiceUrl(voiceId));
        audio.preload = 'auto';
        audio.volume = Math.max(0.35, this.volume);
        this.activeVoiceAudio = audio;
        let settled = false;
        const finish = (ok) => {
          if (settled) return; settled = true;
          clearTimeout(guard);
          if (this.activeVoiceAudio === audio) this.activeVoiceAudio = null;
          if (onEnd) onEnd();
          resolve(ok);
        };
        const guard = setTimeout(() => finish(true), 20000);
        audio.addEventListener('play', () => { if (onStart) onStart(); });
        audio.addEventListener('ended', () => finish(true));
        audio.addEventListener('error', () => finish(false));
        audio.play().catch(() => finish(false));
      } catch { if (onEnd) onEnd(); resolve(false); }
    });
  }

  /** Memutar segmen berurutan: {voiceId} suara Amel, {tts} fallback id-ID. */
  async speakSegmentsPromise(segments, profile = 'amel', onStart = null, onEnd = null) {
    if (!this.voiceEnabled || !segments?.length) { if (onEnd) onEnd(); return false; }
    let any = false;
    for (const seg of segments) {
      if (seg.voiceId) any = (await this.playVoiceFilePromise(seg.voiceId, onStart, null)) || any;
      else if (seg.tts) any = (await this.speakPromise(seg.tts, profile, onStart, null, true)) || any;
    }
    if (onEnd) onEnd();
    return any;
  }

  /**
   * Animasi mulut tanpa suara robot bawaan browser (untuk mode tanpa ElevenLabs & TTS browser OFF).
   */
  animateLipSyncOnly(text = '', onStart = null, onEnd = null) {
    return new Promise((resolve) => {
      if (!this.voiceEnabled || !text) {
        resolve(false);
        return;
      }
      const durationMs = Math.max(1400, Math.min(4200, text.length * 65));
      if (onStart) onStart();
      if (this.sfxEnabled) {
        this.playChatter(330);
      }
      setTimeout(() => {
        if (onEnd) onEnd();
        resolve(true);
      }, durationMs);
    });
  }

  /**
   * Alias kompatibel untuk pemutaran audio base64 ElevenLabs.
   */
  playVoiceAudioBase64(base64, mimeType = 'audio/mpeg', onStart = null, onEnd = null) {
    if (!this.voiceEnabled || !base64) return false;
    this.playVoiceAudioPromise(base64, mimeType, onStart, onEnd);
    return true;
  }

  /**
   * Alias kompatibel untuk dialog Indonesia (tanpa suara robot jika ttsEnabled=false).
   */
  speakIndonesian(text, _rate = 1.05, onStart = null, onEnd = null) {
    // Clone suara Mas selalu didahulukan; TTS hanya fallback kalimat dinamis.
    this.speakPromise(text, 'amel', onStart, onEnd);
  }

  /**
   * Membacakan teks Bahasa Indonesia sesuai profil suara dan mengembalikan Promise saat selesai.
   */
  speakPromise(text, profile = 'commentator', onStart = null, onEnd = null, _fromSegment = false) {
    return new Promise((resolve) => {
      if (!this.voiceEnabled || !text) {
        if (onEnd) onEnd();
        resolve(false);
        return;
      }
      // 1) Frasa tetap host -> file suara Amel (tidak tergantung toggle TTS)
      const vid = voiceIdForText(text);
      if (vid) {
        this.playVoiceFilePromise(vid, onStart, onEnd).then(resolve);
        return;
      }
      // 2) Kalimat dinamis -> TTS id-ID bila diaktifkan
      if (!this.ttsEnabled) {
        this.animateLipSyncOnly(text, onStart, onEnd).then(resolve);
        return;
      }
      const { pitch, rate } = this._getPitchAndRate(profile);
      const nativeTts = window?.Capacitor?.Plugins?.TextToSpeech;

      if (nativeTts && typeof nativeTts.speak === 'function') {
        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          clearTimeout(guardTimer);
          if (onEnd) onEnd();
          resolve(ok);
        };
        const guardTimer = setTimeout(() => finish(true), Math.max(3500, String(text).length * 120));
        if (onStart) {
          try { onStart(); } catch (_) {}
        }
        this._speakAndroidTTS(text, 'id-ID', rate, pitch)
          .then((ok) => finish(Boolean(ok)))
          .catch(() => finish(false));
        return;
      }

      if (!('speechSynthesis' in window)) {
        if (onEnd) onEnd();
        resolve(false);
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'id-ID';
        const voice = this._pickVoiceForProfile(profile);
        if (voice) utter.voice = voice;
        utter.pitch = pitch;
        utter.rate = rate;
        utter.volume = this.volume;
        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          clearTimeout(guardTimer);
          if (onEnd) onEnd();
          resolve(ok);
        };
        const guardTimer = setTimeout(() => finish(true), Math.max(3000, text.length * 110));
        utter.onstart = () => {
          if (onStart) onStart();
        };
        utter.onend = () => finish(true);
        utter.onerror = () => finish(false);
        window.speechSynthesis.speak(utter);
      } catch {
        if (onEnd) onEnd();
        resolve(false);
      }
    });
  }
}
