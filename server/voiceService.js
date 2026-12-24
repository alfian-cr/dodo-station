/**
 * ElevenLabs Multi-Voice Service dengan LRU Audio Cache
 * Mendukung profil suara:
 * - dodo: Suara pria Bang Dodo (ELEVENLABS_VOICE_ID)
 * - commentator: Suara narator perempuan (ELEVENLABS_FEMALE_VOICE_ID)
 * - announcer: Suara pria formal pengumuman stasiun (ELEVENLABS_ANNOUNCER_VOICE_ID)
 * Menghemat kuota API dengan caching frasa yang sama & fallback aman.
 */

export class VoiceService {
  constructor() {
    this.apiKey = (process.env.ELEVENLABS_API_KEY || '').trim();
    this.modelId = (process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2').trim();
    this.voices = {
      dodo: (process.env.ELEVENLABS_VOICE_ID || '').trim(),
      commentator: (process.env.ELEVENLABS_FEMALE_VOICE_ID || '').trim(),
      announcer: (process.env.ELEVENLABS_ANNOUNCER_VOICE_ID || process.env.ELEVENLABS_VOICE_ID || '').trim()
    };
    this.cache = new Map(); // key -> { mimeType, audioBase64 }
    this.maxCacheEntries = 80;
  }

  isConfigured(profile = 'dodo') {
    return Boolean(this.apiKey && this.voices[profile]);
  }

  getCapabilities() {
    return {
      elevenLabsConfigured: this.isConfigured('dodo'),
      femaleVoiceConfigured: this.isConfigured('commentator'),
      announcerVoiceConfigured: this.isConfigured('announcer')
    };
  }

  _getProfileSettings(profile) {
    if (profile === 'announcer') {
      return { stability: 0.72, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true };
    }
    if (profile === 'commentator') {
      return { stability: 0.55, similarity_boost: 0.78, style: 0.3, use_speaker_boost: true };
    }
    // dodo (ekspresif natural)
    return { stability: 0.48, similarity_boost: 0.78, style: 0.35, use_speaker_boost: true };
  }

  async synthesize(text, profile = 'dodo') {
    const cleanText = (text || '').trim();
    const voiceId = this.voices[profile];
    if (!this.apiKey || !voiceId || !cleanText) {
      return { ok: false, reason: 'not_configured', audioBase64: null, profile };
    }

    const cacheKey = `${profile}:${cleanText.toLowerCase()}`;
    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      // Segarkan urutan LRU
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, cached);
      return { ok: true, ...cached, profile, cached: true };
    }

    const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'xi-api-key': this.apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg'
        },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleanText,
          model_id: this.modelId,
          voice_settings: this._getProfileSettings(profile)
        })
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        throw new Error(`ElevenLabs HTTP ${resp.status}: ${errText.slice(0, 120)}`);
      }

      const arrayBuffer = await resp.arrayBuffer();
      const audioBase64 = Buffer.from(arrayBuffer).toString('base64');
      const entry = { mimeType: 'audio/mpeg', audioBase64 };

      this.cache.set(cacheKey, entry);
      if (this.cache.size > this.maxCacheEntries) {
        const oldestKey = this.cache.keys().next().value;
        this.cache.delete(oldestKey);
      }

      return {
        ok: true,
        ...entry,
        profile,
        cached: false
      };
    } catch (err) {
      console.warn(`[VoiceService:${profile}] Gagal sintesis suara:`, err.message);
      return {
        ok: false,
        reason: err.message,
        audioBase64: null,
        profile
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
