/**
 * SoundEngine - Mesin audio multi-voice + efek stasiun + atmosfer hidup.
 * Mendukung profil:
 * - amel: suara host Amel perempuan (file lokal, fallback TTS perempuan id-ID)
 * - inoo: Inoo Chan membacakan komentar (perempuan id-ID, pitch di atas Amel)
 * - announcer: Pengumuman stasiun formal + chime ding-dong
 * v1.7 profil visitor/commentator dihapus (tidak pernah dipakai gameplay).
 *
 * Suara host utama: suara Amel sendiri (ZONOS3-Mini) yang sudah
 * direkam jadi file lokal assets/voice/*.mp3 (voiceManifest.js).
 * TTS Android/Web Speech id-ID hanya fallback untuk kalimat dinamis.
 */
import { voiceIdForText, voiceUrl, VOICE_TEXTS } from './voiceManifest.js';
import { prepareSpeechText, splitSentences, SPEECH_PROFILES } from './speechText.js';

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
    this.nativeSpeaking = false;
    this.voicesLoaded = [];
    this.voiceLog = []; // v1.7.2 log jalur suara per ucapan: file/tts + hasil
    if (typeof window !== 'undefined') window.__voiceLog = this.voiceLog;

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
    // v1.6.2 unlock TTS WebView: resume antrean speechSynthesis yang
    // kadang tertahan Android sampai sentuhan pertama.
    try { window.speechSynthesis?.resume(); } catch {}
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
        this.nativeSpeaking = true;
        await tts.speak({
          text: String(text || ""),
          lang,
          rate,
          pitch,
          volume: this.volume,
          category: "ambient"
        });
        this.nativeSpeaking = false;
        return true;
      }
    } catch (_) { this.nativeSpeaking = false; }
    return false;
  }

  // v1.6.2: apakah suara benar-benar sedang berbunyi (watchdog antrean
  // tidak boleh memotong suara Amel yang normal).
  isVoiceActive() {
    if (this.activeVoiceAudio && !this.activeVoiceAudio.paused && !this.activeVoiceAudio.ended) return true;
    if (this.nativeSpeaking) return true;
    try { if (window.speechSynthesis?.speaking) return true; } catch {}
    return false;
  }

  cancelCurrentVoice() {
    try { this.activeVoiceAudio?.pause(); } catch {}
    this.activeVoiceAudio = null;
    this.nativeSpeaking = false;
    try { window.speechSynthesis?.cancel(); } catch {}
    try { window?.Capacitor?.Plugins?.TextToSpeech?.stop?.(); } catch {}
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

  playBoing() { // v1.6.2 hukuman lucu ditolak: boing terpental
    this._playTone(180, 0.32, 'sine', 0.2, 0, 620);
    this._playTone(620, 0.22, 'sine', 0.14, 0.3, 240);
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

    const score=(v)=>{const n=(v.name||'').toLowerCase();let sc=0;
      if(/female|perempuan|wanita|gadis|sari|damayanti|ayu|putri/.test(n))sc+=5;
      if(/id-id-x-idd|id-id-x-dfz|google bahasa indonesia/.test(n))sc+=4;
      if(v.localService)sc+=1; if(v.default)sc+=1;
      if(/male|laki|pria/.test(n)&&!/female/.test(n))sc-=5; return sc;};
    return [...idVoices].sort((a,b)=>score(b)-score(a))[0];
  }

  _getPitchAndRate(profile) {
    const base=SPEECH_PROFILES[profile]||SPEECH_PROFILES.amel;
    const scale=this.speechRate/1.05;
    return {pitch:base.pitch,rate:Math.max(0.85,Math.min(1.3,base.rate*scale))};
  }

  /**
   * Memutar klip audio base64 dari backend bila ada dan mengembalikan Promise saat selesai.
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

        const guard = setTimeout(() => finish(true), 20000); // v1.6 anti macet
        const origFinish = finish;
        audio.addEventListener('play', () => {
          if (onStart) onStart();
        });
        audio.addEventListener('ended', () => { clearTimeout(guard); origFinish(true); });
        audio.addEventListener('error', () => { clearTimeout(guard); origFinish(false); });

        audio.play().catch(() => { clearTimeout(guard); origFinish(false); });
      } catch {
        if (onEnd) onEnd();
        resolve(false);
      }
    });
  }

  _logVoice(route, detail, ok) {
    const e = { route, detail, ok, at: Date.now() };
    this.voiceLog.push(e); if (this.voiceLog.length > 80) this.voiceLog.shift();
    try { console.info(`[VOICE] ${route}:${detail} ${ok ? 'OK' : 'GAGAL'}`); } catch {}
  }

  /** Memutar file suara Amel lokal. Promise true bila benar terputar. */
  playVoiceFilePromise(voiceId, onStart = null, onEnd = null) {
    return new Promise((resolve) => {
      if (!this.voiceEnabled || !voiceId || !VOICE_TEXTS[voiceId]) {
        if (voiceId) this._logVoice('file', voiceId, false);
        resolve(false); return;
      }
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
        let started = false;
        audio.addEventListener('play', () => { started = true; this._logVoice('file', voiceId, true); if (onStart) onStart(); });
        audio.addEventListener('ended', () => finish(started));
        audio.addEventListener('error', () => { this._logVoice('file', voiceId, false); finish(false); });
        // v1.7.2 Android WebView: play() bisa ditolak autoplay/decode
        // sesaat; muat dulu lalu coba lagi sekali sebelum fallback TTS.
        audio.load();
        audio.play().catch(() => {
          setTimeout(() => audio.play().catch(() => { this._logVoice('file', voiceId, false); finish(false); }), 250);
        });
      } catch { if (onEnd) onEnd(); resolve(false); }
    });
  }

  /** Memutar segmen berurutan: {voiceId} suara Amel, {tts} fallback id-ID. */
  async speakSegmentsPromise(segments, profile = 'amel', onStart = null, onEnd = null) {
    if (!this.voiceEnabled || !segments?.length) { if (onEnd) onEnd(); return false; }
    let any = false;
    for (const seg of segments) {
      if (seg.voiceId) {
        const ok = await this.playVoiceFilePromise(seg.voiceId, onStart, null);
        if (ok) any = true;
        else if (seg.tts || seg.text) {
          // v1.6.2 file suara hilang/gagal: langsung TTS, jangan diam
          any = (await this.speakPromise(seg.tts || seg.text, profile, onStart, null, true)) || any;
        }
      } else if (seg.tts) any = (await this.speakPromise(seg.tts, profile, onStart, null, true)) || any;
    }
    if (onEnd) onEnd();
    return any;
  }

  /**
   * Membacakan teks Bahasa Indonesia sesuai profil suara dan mengembalikan Promise saat selesai.
   */
  speakPromise(text, profile = 'amel', onStart = null, onEnd = null, _fromSegment = false) {
    return new Promise((resolve) => {
      if (!this.voiceEnabled || !text) {
        if (onEnd) onEnd();
        resolve(false);
        return;
      }
      // 1) Frasa tetap host -> file suara Amel (tidak tergantung toggle TTS)
      const vid = _fromSegment ? null : voiceIdForText(text);
      if (vid) {
        this.playVoiceFilePromise(vid, onStart, null).then((ok) => {
          if (ok) { if (onEnd) onEnd(); resolve(true); }
          else this.speakPromise(text, profile, onStart, onEnd, true).then(resolve);
        });
        return;
      }
      // 2) Kalimat dinamis dibaca utuh per kalimat, jeda napas pendek.
      const sentences=splitSentences(text);
      if(sentences.length>1&&!_fromSegment){
        (async()=>{let ok=false;for(const sent of sentences){
          ok=(await this.speakPromise(sent,profile,onStart,null,true))||ok;
          await new Promise(r=>setTimeout(r,130));}
          if(onEnd)onEnd();resolve(ok);})();
        return;
      }
      text=prepareSpeechText(text);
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
        const guardTimer = setTimeout(() => finish(true), Math.max(6000, String(text).length * 260 + 3500)); // v1.6.2 jangan potong Amel
        if (onStart) {
          try { onStart(); } catch (_) {}
        }
        this._logVoice('tts-native', profile, true);
        this._speakAndroidTTS(text, 'id-ID', rate, pitch)
          .then((ok) => {
            if (ok) finish(true);
            else if (!settled) {
              // TTS native gagal: fallback Web Speech, jangan diam
              clearTimeout(guardTimer);
              settled = true;
              this._speakWebTTS(text, profile, onStart, onEnd).then(resolve);
            }
          })
          .catch(() => finish(false));
        return;
      }

      this._speakWebTTS(text, profile, onStart, onEnd).then(resolve);
    });
  }

  _speakWebTTS(text, profile = 'amel', onStart = null, onEnd = null) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) {
        if (onEnd) onEnd();
        resolve(false);
        return;
      }
      const { pitch, rate } = this._getPitchAndRate(profile);
      try {
        // v1.6.2 tidak cancel() di sini: cancel memotong ucapan Amel
        // sebelumnya yang masih jalan (suara hilang tiba-tiba).
        try { window.speechSynthesis.resume(); } catch {}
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
        const guardTimer = setTimeout(() => finish(true), Math.max(6000, text.length * 260 + 3500));
        utter.onstart = () => {
          if (onStart) onStart();
        };
        utter.onend = () => finish(true);
        utter.onerror = () => finish(false);
        this._logVoice('tts-web', profile, true);
        window.speechSynthesis.speak(utter);
      } catch {
        if (onEnd) onEnd();
        resolve(false);
      }
    });
  }
}
