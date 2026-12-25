// SOBULJOU Overlay bridge — generik, tidak terkunci TikFinity.
// Sumber event yang didukung:
//  1) ?ws=wss://host/events        WebSocket event umum (relay webhook, TikFinity desktop, dll)
//  2) ?tikfinity=1                  jalan pintas ws://127.0.0.1:21213 (TikFinity Desktop Event API)
//  3) ?server=wss://.../ws          backend SOBULJOU lama (protokol tiktok_chat dll, ditangani main.js)
//  4) postMessage {sobuljou:'chat'|'gift'|'like', user, text, giftName, diamonds, count}
//  5) Tanpa sumber: simulasi komentar bawaan game tetap jalan (matikan dengan sim=0).
// Parameter lain: overlay=1 (auto-start), clean=1 (sembunyikan tombol/chat form),
// transparent=1 (latar transparan), auto=0 (keputusan manual), test=1 (kirim event contoh).
const params = new URLSearchParams(location.search);
const isOverlay = params.get('overlay') === '1';

function statusPill(text) {
  let el = document.getElementById('overlay-status');
  if (!el) {
    el = document.createElement('div');
    el.id = 'overlay-status';
    el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;background:rgba(0,0,0,.55);color:#fff;' +
      'font:12px system-ui;padding:4px 10px;border-radius:999px;pointer-events:none';
    document.body.appendChild(el);
  }
  el.textContent = text;
}

if (params.get('transparent') === '1') {
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
}
if (params.get('clean') === '1') {
  const style = document.createElement('style');
  style.textContent = '#custom-chat-form,.decision-prompt,.controls-dock,#btn-settings,#btn-audio{display:none!important}';
  document.head.appendChild(style);
}

function feed(msg) {
  if (window.__sobuljouFeed) window.__sobuljouFeed(msg);
  else setTimeout(() => feed(msg), 300);
}
let seq = 0;
function chat(user, text) {
  if (!text) return;
  feed({ type: 'tiktok_chat', payload: { id: 'ov' + (++seq) + '_' + Date.now(), username: String(user || 'penonton').replace(/^@/, ''), comment: String(text) } });
}
function gift(user, giftName, diamonds, count) {
  feed({ type: 'tiktok_gift', payload: { sender: String(user || 'penonton'), giftName: String(giftName || 'Gift'), totalDiamonds: Number(diamonds || 1), repeatCount: Number(count || 1) } });
}
function like(count) { feed({ type: 'tiktok_like', payload: { count: Number(count || 1) } }); }
function viewers(n) { feed({ type: 'tiktok_viewers', payload: { viewers: Number(n) } }); }

// Terjemahkan bentuk event umum dari berbagai sumber (relay webhook, TikFinity, Streamer.bot, dll)
function translate(raw) {
  if (!raw || typeof raw !== 'object') return;
  if (raw.type && String(raw.type).startsWith('tiktok_')) { feed(raw); return; } // protokol SOBULJOU
  const ev = String(raw.event || raw.type || raw.kind || '').toLowerCase();
  const d = raw.data || raw.payload || raw;
  const user = d.uniqueId || d.username || d.user || d.nickname || d.sender || d.name;
  if (ev.includes('chat') || ev.includes('comment') || d.comment || d.message) {
    chat(user, d.comment || d.message || d.text);
  } else if (ev.includes('gift')) {
    gift(user, d.giftName || d.gift || d.name, d.diamondCount ?? d.diamonds ?? d.coins ?? d.value, d.repeatCount ?? d.count ?? d.amount);
  } else if (ev.includes('like')) {
    like(d.likeCount ?? d.count ?? 1);
  } else if (ev.includes('viewer') || ev.includes('room')) {
    if (d.viewerCount ?? d.viewers) viewers(d.viewerCount ?? d.viewers);
  } else if (ev.includes('follow') || ev.includes('share') || ev.includes('join') || ev.includes('member')) {
    chat(user, ev.includes('follow') ? 'halo, aku baru follow!' : 'halo semua!');
  }
}
window.__sobuljouTranslate = translate;

window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (d.sobuljou === 'chat') chat(d.user, d.text);
  else if (d.sobuljou === 'gift') gift(d.user, d.giftName, d.diamonds, d.count);
  else if (d.sobuljou === 'like') like(d.count);
  else translate(d);
});

function connectWs(url, label) {
  let attempt = 0;
  const open = () => {
    statusPill('⏳ Menyambung ' + label + '…');
    let ws;
    try { ws = new WebSocket(url); } catch (_) { statusPill('⚠️ URL event tidak valid'); return; }
    ws.onopen = () => { attempt = 0; statusPill('📡 Event tersambung: ' + label); };
    ws.onmessage = (m) => { try { translate(JSON.parse(m.data)); } catch (_) {} };
    ws.onclose = () => { statusPill('🔌 Event terputus, coba lagi…'); setTimeout(open, Math.min(15000, 1000 * ++attempt)); };
    ws.onerror = () => { try { ws.close(); } catch (_) {} };
  };
  open();
}

const wsUrl = params.get('ws') || (params.get('tikfinity') === '1' ? 'ws://127.0.0.1:21213' : '');
if (wsUrl) connectWs(wsUrl, params.get('tikfinity') === '1' ? 'TikFinity' : 'WebSocket');
else if (isOverlay) statusPill(params.get('sim') === '0' ? '🎮 Overlay siap (tanpa simulasi)' : '🎮 Overlay siap • mode simulasi');

if (isOverlay) {
  const start = () => document.getElementById('btn-start-game')?.click();
  if (document.readyState === 'complete') setTimeout(start, 400);
  else window.addEventListener('load', () => setTimeout(start, 400));
}

if (params.get('test') === '1') {
  setTimeout(() => chat('penonton_tes', 'halo Amel, mau ke Danau Cermin dong'), 2500);
  setTimeout(() => gift('sultan_tes', 'Mawar', 1, 3), 6000);
  setTimeout(() => like(25), 8000);
}
