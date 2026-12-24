/**
 * Membantu merangkai balasan/narasi komentar menggunakan Gemini API
 * lalu memasukkannya ke AudioQueueManager agar disuarakan oleh TTS.
 */
export class GeminiCommentReader {
  constructor({ audioQueue, getApiKey = null, model = 'gemini-2.5-flash' }) {
    this.audioQueue = audioQueue;
    this.getApiKey = getApiKey;
    this.model = model;
  }

  resolveApiKey() {
    if (typeof this.getApiKey === 'function') {
      const k = this.getApiKey();
      if (k && String(k).trim()) return String(k).trim();
    }
    if (typeof window !== 'undefined' && window.DODO_GEMINI_API_KEY) {
      return String(window.DODO_GEMINI_API_KEY).trim();
    }
    try {
      const saved = localStorage.getItem('dodo_gemini_api_key');
      return saved ? saved.trim() : '';
    } catch (_) {
      return '';
    }
  }

  async generateSpokenText(username = 'Penonton', commentText = '', stationName = 'Stasiun Sobuljou') {
    const cleanUser = String(username || 'Penonton').trim().slice(0, 30);
    const cleanComment = String(commentText || '').trim().slice(0, 160);
    if (!cleanComment) return '';

    const fallbackText = `${cleanUser} bilang: ${cleanComment}`;
    const apiKey = this.resolveApiKey();
    if (!apiKey) return fallbackText;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const prompt = [
      `Kamu adalah narator komentar seru di game simulasi stasiun "${stationName}".`,
      `Penonton "${cleanUser}" berkomentar: "${cleanComment}".`,
      `Buat 1 kalimat pendek berbahasa Indonesia (maksimal 22 kata) yang membacakan atau menanggapi komentar tersebut dengan gaya santai dan ramah. Jangan pakai emoji atau tanda baca aneh.`
    ].join(' ');

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 80
          }
        })
      });
      if (!res.ok) return fallbackText;
      const data = await res.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      return reply ? reply.replace(/\s+/g, ' ') : fallbackText;
    } catch (_) {
      return fallbackText;
    }
  }

  async speakComment({ username = 'Penonton', text = '', stationName = 'Stasiun Sobuljou', priority = 60, dedupKey = null }) {
    if (!this.audioQueue || !text) return false;
    const spokenText = await this.generateSpokenText(username, text, stationName);
    if (!spokenText) return false;
    return this.audioQueue.enqueue({
      kind: 'comment',
      profile: 'commentator',
      priority,
      text: spokenText,
      dedupKey: dedupKey || `gemini-comment:${username}:${text}`
    });
  }
}
