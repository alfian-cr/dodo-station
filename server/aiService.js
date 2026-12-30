/**
 * AI Response Service (Gemini API + Anti-Repeat Indonesian Humor Fallback)
 * Berjalan eksklusif di backend Node.js; API key dibaca dari .env.
 */

const STATION_NAMES = [
  'Level 0 (Tanah Kosong)',
  'Level 1 (Loket Sederhana)',
  'Level 2 (Peron Penumpang)',
  'Level 3 (Rel Kereta Api)',
  'Level 4 (Stasiun Kecil)',
  'Level 5 (Stasiun Kota)',
  'Level 6 (Stasiun Internasional)',
  'Level 7 (Stasiun Futuristik Maglev)'
];

export class AIService {
  constructor() {
    this.apiKey = (process.env.GEMINI_API_KEY || '').trim();
    this.model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
    this.recentReplies = [];
  }

  hasApiKey() {
    return Boolean(this.apiKey);
  }

  _rememberReply(text) {
    if (!text) return;
    this.recentReplies.push(text);
    if (this.recentReplies.length > 15) {
      this.recentReplies.shift();
    }
  }

  _isDuplicate(text) {
    return this.recentReplies.some((r) => r.toLowerCase() === text.toLowerCase());
  }

  async generateTicketDecision({ username, comment, stationLevel = 0, aiEnabled = true }) {
    if (aiEnabled && this.apiKey) {
      try {
        const res = await this._callGemini({ username, comment, stationLevel });
        if (res && res.reply) {
          this._rememberReply(res.reply);
          return { ...res, source: 'gemini' };
        }
      } catch (err) {
        console.warn('[AIService] Gemini fallback aktif:', err.message);
      }
    }

    const local = this._localFallback({ username, comment, stationLevel });
    this._rememberReply(local.reply);
    return { ...local, source: 'local' };
  }

  async _callGemini({ username, comment, stationLevel }) {
    const levelLabel = STATION_NAMES[stationLevel] || STATION_NAMES[0];
    const avoidList = this.recentReplies.slice(-8).map((r) => `- ${r}`).join('\n');

    const prompt = `Kamu adalah Amel, penjaga loket Stasiun Sobuljou stasiun kereta 3D yang kocak, ramah, dan natural berbahasa Indonesia di siaran TikTok LIVE.
Kondisi stasiun saat ini: ${levelLabel}.
Komentar penonton ${username}: "${comment}"

Tugas:
1. Pahami maksud komentar (tujuan perjalanan atau obrolan penonton).
2. Tentukan keputusan:
   - "ACCEPT": jika layak dilayani / diterima untuk tujuan yang masuk akal dengan level stasiun (atau diterima secara kocak).
   - "REJECT": jika tujuannya mustahil untuk level stasiun saat ini (misal ke Kota Jamur/Desa Salju Abadi/Puncak Bintang saat masih Tanah Kosong/stasiun kecil).
   - "MISSION": jika cocok dijadikan misi khusus/tantangan seru buat penonton.
3. Buat balasan dialog lucu, natural bahasa Indonesia (maksimal 18 kata, cocok diucapkan suara pria).
4. JANGAN mengulang kalimat yang mirip dengan daftar ini:
${avoidList || '- (belum ada)'}

Balas HANYA JSON valid tanpa markdown:
{"decision":"ACCEPT|REJECT|MISSION","destination":"Nama Tujuan Singkat","reply":"Kalimat Amel"}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.9,
            maxOutputTokens: 160,
            responseMimeType: 'application/json'
          }
        })
      });

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleanJson = rawText.replace(/```json|```/gi, '').trim();
      const parsed = JSON.parse(cleanJson);

      const validDecisions = new Set(['ACCEPT', 'REJECT', 'MISSION']);
      const decision = validDecisions.has(parsed.decision) ? parsed.decision : 'ACCEPT';
      const destination = String(parsed.destination || 'Perjalanan').slice(0, 32);
      const reply = String(parsed.reply || '').trim();

      if (!reply || this._isDuplicate(reply)) {
        return null;
      }
      return { decision, destination, reply };
    } finally {
      clearTimeout(timer);
    }
  }

  _localFallback({ username, comment, stationLevel }) {
    const cleanUser = (username || '@penonton').replace(/^@/, '');
    const lower = (comment || '').toLowerCase();

    const destMatch = comment.match(/(?:ke|menuju|tiket|destinasi)\s+([a-zA-Z0-9\s]{2,22})/i);
    const destination = destMatch ? destMatch[1].trim().replace(/[!?.]+$/, '') : 'Tujuan Rahasia';

    const international = ['turki', 'jepang', 'tokyo', 'amerika', 'usa', 'korea', 'paris', 'london', 'eropa', 'arab', 'mekkah'];
    const futuristic = ['mars', 'bulan', 'pluto', 'atlantis', 'wakanda', 'isekai', 'angkasa', 'dimensi'];
    const domestic = ['bandung', 'jogja', 'yogyakarta', 'surabaya', 'bali', 'malang', 'semarang', 'solo', 'jakarta', 'bekasi', 'medan'];

    let minLevel = 1;
    if (futuristic.some((k) => lower.includes(k))) minLevel = 7;
    else if (international.some((k) => lower.includes(k))) minLevel = 6;
    else if (domestic.some((k) => lower.includes(k))) minLevel = 2;

    const isTravelAsk =
      Boolean(destMatch) ||
      [...international, ...futuristic, ...domestic].some((k) => lower.includes(k)) ||
      lower.includes('tiket') ||
      lower.includes('kereta');

    let decision = 'ACCEPT';
    let pool = [];

    if (!isTravelAsk) {
      decision = Math.random() < 0.35 ? 'MISSION' : 'ACCEPT';
      pool = [
        `Halo Kak ${cleanUser}! Komentarnya masuk, Amel kasih tiket senyum gratis nih!`,
        `Siap Kak ${cleanUser}, duduk manis dulu sambil mantau penumpang lain di loket!`,
        `Mantap Kak ${cleanUser}! Bantu ramaikan stasiun biar cepet naik level ya!`,
        `Wah ide bagus tuh Kak ${cleanUser}! Langsung Amel catat di buku sakti loket!`
      ];
    } else if (stationLevel < minLevel) {
      decision = Math.random() < 0.22 ? 'MISSION' : 'REJECT';
      if (decision === 'REJECT') {
        pool = [
          `${destination}? Waduh Kak ${cleanUser}, tiketnya ada, relnya belum nyambung ke sana!`,
          `Ke ${destination} dari ${STATION_NAMES[stationLevel]}? Sabar dulu ya Kak, tunggu relnya jadi!`,
          `Waduh ${destination} jauh amat Kak ${cleanUser}! Masinis kita aja belum bawa paspor!`,
          `Maaf Kak ${cleanUser}, jalur ke ${destination} masih dalam doa dan pembangunan!`
        ];
      } else {
        pool = [
          `Mau ke ${destination}, Kak ${cleanUser}? Selesaikan misi spesial dulu biar tiketnya tembus!`,
          `Sebelum berangkat ke ${destination}, bantu Amel kerjain misi LIVE dulu ya!`
        ];
      }
    } else {
      decision = Math.random() < 0.15 ? 'MISSION' : 'ACCEPT';
      pool = [
        `${destination}? Wah, pas banget Kak ${cleanUser}! Tiket tersedia, langsung meluncur!`,
        `Siap Kak ${cleanUser}! Tiket ke ${destination} langsung Amel stempel lunas!`,
        `Ke ${destination} diterima! Jangan lupa bawa oleh-oleh buat penonton LIVE ya!`,
        `Jalur ke ${destination} aman jaya, Kak ${cleanUser}! Silakan menuju peron!`
      ];
    }

    // Pilih yang belum pernah dipakai baru-baru ini
    const fresh = pool.filter((p) => !this._isDuplicate(p));
    const reply = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];

    return {
      decision,
      destination: isTravelAsk ? destination : 'Obrolan LIVE',
      reply
    };
  }
}
