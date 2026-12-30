/**
 * OtakLoket - klien otak DeepSeek petugas loket Amel (wanita).
 * Game TIDAK memegang API key: komentar dikirim ke worker Cloudflare
 * POST /otak, worker yang memanggil TokenRouter dengan secret-nya.
 * Gagal/timeout/offline -> null, pemanggil pakai hostBrain lokal.
 * Jawaban selalu menyebut username penonton dan dibacakan profil
 * suara 'amel' (perempuan id-ID) oleh pemanggil.
 */

export const OTAK_URL_DEFAULT =
  'https://sobuljou-webhook.garaboxker.workers.dev/otak';

export function otakUrl() {
  try {
    const saved = localStorage.getItem('sobuljou_otak_url');
    if (saved && /^https:\/\//.test(saved)) return saved;
  } catch (_) {}
  return OTAK_URL_DEFAULT;
}

/**
 * Minta jawaban loket menyesuaikan komentar.
 * @returns {Promise<{text:string, sumber:string, username:string}|null>}
 */
export async function mintaJawabanLoket(
  { username = 'Penonton', comment = '' } = {},
  { fetchFn = fetch, timeoutMs = 7000, url = null } = {}
) {
  const text = String(comment || '').trim();
  if (!text) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchFn(url || otakUrl(), {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: String(username || 'Penonton'), comment: text })
    });
    if (!res.ok) return null;
    const data = await res.json();
    const reply = String(data?.reply || '').trim();
    if (!data?.ok || !reply) return null;
    return {
      text: reply.slice(0, 240),
      sumber: data.sumber || 'deepseek',
      username: data.username || String(username || 'Penonton')
    };
  } catch {
    return null; // fallback lokal di pemanggil, live tidak diam
  } finally {
    clearTimeout(timer);
  }
}
