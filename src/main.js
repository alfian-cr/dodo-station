import { STATION_LEVELS, FEATURED_DESTINATIONS, formatRupiah, parseDestinationFromComment, parseTujuanCommand, ticketAnnouncement } from './data/gameData.js';
import { fluentExcerpt, receiptSpeech, vipSpeech, spamSpeech } from './audio/speechText.js';
import { AudioQueueManager } from './audio/audioQueue.js';
import { answerComment, HOST_PHRASES } from './audio/hostBrain.js';
import { SoundEngine } from './audio/soundEngine.js';
import { mintaJawabanLoket } from './audio/otakLoket.js';
import { GameEngine } from './game/GameEngine.js';
import { COMMENT_STALE_MS, commentDisplayMs, answerDisplayMs, isStaleComment } from './game/commentTiming.js';
import { createSpamGuard, likeProgress, crossedLikeMilestones } from './game/liveSystems.js';
import { LiveSimulator } from './systems/liveSimulator.js';
import { LiveWsClient } from './systems/liveWsClient.js';
import {
  GAME_MODES, isLiveMode, loadSavedMode, modeLabel, modeTitle, saveMode
} from './systems/gameMode.js';
import {
  clearGameState,
  getDefaultState,
  loadGameState,
  saveGameState
} from './systems/saveManager.js';

const { state: initialState, hasExistingSave } = loadGameState();
let gameState = initialState;

// Dua varian: offline (Main Sendiri, tanpa jaringan) dan live (TikTok).
// APK varian mengunci mode lewat window.SOBULJOU_VARIANT; versi web/dev
// bebas memilih di layar awal dan mengganti dari pengaturan.
const LOCKED_VARIANT = ['offline', 'live'].includes(window.SOBULJOU_VARIANT)
  ? window.SOBULJOU_VARIANT : null;
let gameMode = LOCKED_VARIANT || loadSavedMode(localStorage) || GAME_MODES.OFFLINE;
let gameStarted = false;

const sound = new SoundEngine();
sound.setSfxEnabled(gameState.settings.sfx);
sound.setTtsEnabled(true); // v1.7 TTS id-ID selalu aktif, fallback suara Amel/Inoo tidak boleh diam
sound.setVoiceEnabled(gameState.settings.voiceEnabled ?? true);
sound.setVolume(gameState.settings.volume ?? 85);

const audioQueue = new AudioQueueManager(sound, { gapMs: 180, maxQueueSize: 5 });

// v1.4.1 chat bisa ciut; di portrait mulai ciut agar warga/penumpang terlihat
{
  const panel = document.getElementById('chat-panel');
  const btn = document.getElementById('btn-toggle-chat');
  if (panel && btn) {
    const sync = () => { btn.textContent = panel.classList.contains('chat-collapsed') ? '💬 Chat ▸' : '💬 Chat ▾'; };
    if (window.matchMedia('(orientation: portrait)').matches) panel.classList.add('chat-collapsed');
    sync();
    btn.addEventListener('click', () => { panel.classList.toggle('chat-collapsed'); sync(); });
  }
}
audioQueue.setEnabled(gameState.settings.voiceEnabled ?? true);

// v1.7 pembaca komentar Gemini dihapus: tidak pernah dipanggil gameplay, tidak ada UI API key (jalur mati).

// State status koneksi TikTok LIVE (real-time dari backend)
let liveState = {
  wsConnected: false,
  username: gameState.settings.tiktokUsername || '',
  status: 'DISCONNECTED',
  statusDetail: 'Masukkan username TikTok lalu tekan Hubungkan LIVE.',
  viewers: 0,
  commentCount: 0,
  giftCount: 0,
  likeCount: 0, // total like ASLI TikTok saat CONNECTED
  capabilities: {
    geminiConfigured: false,
    elevenLabsConfigured: false
  }
};

// DOM Elements
const els = {
  startOverlay: document.getElementById('start-overlay'),
  continueInfo: document.getElementById('continue-info'),
  savedSummary: document.getElementById('saved-summary'),
  btnStartGame: document.getElementById('btn-start-game'),
  btnStartLabel: document.getElementById('btn-start-label'),
  startModePill: document.getElementById('start-mode-pill'),
  modeLabel: document.getElementById('mode-label'),
  destBoardHint: document.getElementById('dest-board-hint'),
  giftMenuHint: document.getElementById('gift-menu-hint'),
  liveConnectBox: document.getElementById('live-connect-box'),
  modeSwitchHint: document.getElementById('mode-switch-hint'),
  hud: document.getElementById('hud'),

  btnLiveBadge: document.getElementById('btn-live-badge'),
  topLiveTag: document.getElementById('top-live-tag'),
  viewerCount: document.getElementById('viewer-count'),
  likeCount: document.getElementById('like-count'),
  moneyValue: document.getElementById('money-value'),
  levelLabel: document.getElementById('level-label'),
  btnTopLevel: document.getElementById('btn-top-level'),
  btnAudio: document.getElementById('btn-audio'),
  btnSettings: document.getElementById('btn-settings'),

  activeMissionPill: document.getElementById('active-mission-pill'),
  activeMissionText: document.getElementById('active-mission-text'),
  trainStatusPill: document.getElementById('train-status-pill'),
  trainStatusText: document.getElementById('train-status-text'),
  constructionPill: document.getElementById('construction-pill'),
  constructionText: document.getElementById('construction-text'),

  destBoard: document.getElementById('dest-board'),
  destBoardToggle: document.getElementById('dest-board-toggle'),
  destBoardToggleIcon: document.getElementById('dest-board-toggle-icon'),
  destBoardActiveMini: document.getElementById('dest-board-active-mini'),
  destBoardRows: document.getElementById('dest-board-rows'),
  trainFullLabel: document.getElementById('train-full-label'),
  trainFullFill: document.getElementById('train-full-fill'),
  liveStatsStrip: document.getElementById('live-stats-strip'),
  liveStatsToggle: document.getElementById('live-stats-toggle'),
  statAntre: document.getElementById('stat-antre'),
  statDilayani: document.getElementById('stat-dilayani'),
  statBon: document.getElementById('stat-bon'),
  statBerangkat: document.getElementById('stat-berangkat'),
  likeProgressLabel: document.getElementById('like-progress-label'),
  likeProgressFill: document.getElementById('like-progress-fill'),
  eventBanner: document.getElementById('event-banner'),
  giftMenu: document.getElementById('gift-menu'),
  giftMenuToggle: document.getElementById('gift-menu-toggle'),
  giftMenuIcon: document.getElementById('gift-menu-icon'),
  receiptCard: document.getElementById('receipt-card'),
  receiptBody: document.getElementById('receipt-body'),
  postcard: document.getElementById('postcard'),
  postcardBody: document.getElementById('postcard-body'),
  destMap: document.getElementById('dest-map'),
  passengerBubble: document.getElementById('passenger-bubble'),
  passengerHandle: document.getElementById('passenger-handle'),
  passengerTag: document.getElementById('passenger-tag'),
  passengerText: document.getElementById('passenger-text'),

  inooBubble: document.getElementById('inoo-bubble'),
  inooText: document.getElementById('inoo-text'),
  keeperBubble: document.getElementById('keeper-bubble'),
  decisionBadge: document.getElementById('decision-badge'),
  keeperText: document.getElementById('keeper-text'),

  giftBanner: document.getElementById('gift-banner'),
  giftIcon: document.getElementById('gift-icon'),
  giftSender: document.getElementById('gift-sender'),
  giftReward: document.getElementById('gift-reward'),

  chatFeed: document.getElementById('chat-feed'),
  customChatForm: document.getElementById('custom-chat-form'),
  customChatInput: document.getElementById('custom-chat-input'),

  queueIndicator: document.getElementById('queue-indicator'),
  btnAccept: document.getElementById('btn-accept'),
  btnReject: document.getElementById('btn-reject'),
  btnMission: document.getElementById('btn-mission'),
  hintAccept: document.getElementById('hint-accept'),
  hintReject: document.getElementById('hint-reject'),

  btnOpenBuild: document.getElementById('btn-open-build'),
  buildBadge: document.getElementById('build-badge'),
  btnOpenMissions: document.getElementById('btn-open-missions'),
  missionCountBadge: document.getElementById('mission-count-badge'),
  btnActionHorn: document.getElementById('btn-action-horn'),
  actionHornIcon: document.getElementById('action-horn-icon'),
  actionHornLabel: document.getElementById('action-horn-label'),
  btnOpenLive: document.getElementById('btn-open-live'),
  liveMiniDot: document.getElementById('live-mini-dot'),
  btnResetCam: document.getElementById('btn-reset-cam'),
  btnGorengan: document.getElementById('btn-gorengan'),
  btnOpenTugas: document.getElementById('btn-open-tugas'),
  tugasModal: document.getElementById('tugas-modal'),
  tugasStatus: document.getElementById('tugas-status'),

  buildModal: document.getElementById('build-modal'),
  modalMoney: document.getElementById('modal-money'),
  modalLevel: document.getElementById('modal-level'),
  buildList: document.getElementById('build-list'),

  missionsModal: document.getElementById('missions-modal'),
  missionsList: document.getElementById('missions-list'),

  settingsModal: document.getElementById('settings-modal'),
  statServed: document.getElementById('stat-served'),
  statAccepted: document.getElementById('stat-accepted'),
  statRejected: document.getElementById('stat-rejected'),
  statMissions: document.getElementById('stat-missions'),

  wsBridgeBadge: document.getElementById('ws-bridge-badge'),
  inputServerUrl: document.getElementById('input-server-url'),
  btnSaveServer: document.getElementById('btn-save-server'),
  btnLocalServer: document.getElementById('btn-local-server'),
  serverUrlHint: document.getElementById('server-url-hint'),
  inputTiktokUsername: document.getElementById('input-tiktok-username'),
  btnConnectLive: document.getElementById('btn-connect-live'),
  btnDisconnectLive: document.getElementById('btn-disconnect-live'),
  liveStatusBadge: document.getElementById('live-status-badge'),
  liveStatusDetail: document.getElementById('live-status-detail'),
  liveMetricViewers: document.getElementById('live-metric-viewers'),
  liveMetricComments: document.getElementById('live-metric-comments'),
  liveMetricGifts: document.getElementById('live-metric-gifts'),

  toggleAutoMode: document.getElementById('toggle-automode'),
  toggleAi: document.getElementById('toggle-ai'),
  aiCapabilityDesc: document.getElementById('ai-capability-desc'),
  toggleVoice: document.getElementById('toggle-voice'),
  voiceCapabilityDesc: document.getElementById('voice-capability-desc'),
  toggleCommentReader: document.getElementById('toggle-comment-reader'),
  toggleStationAtmosphere: document.getElementById('toggle-station-atmosphere'),
  btnTestAnnouncement: document.getElementById('btn-test-announcement'),
  sliderVolume: document.getElementById('slider-volume'),
  valVolume: document.getElementById('val-volume'),
  sliderSpeed: document.getElementById('slider-speed'),
  valSpeed: document.getElementById('val-speed'),

  inputGiftRate: document.getElementById('input-gift-rate'),
  inputGiftFacility: document.getElementById('input-gift-facility'),
  inputGiftTrain: document.getElementById('input-gift-train'),

  selectQuality: document.getElementById('select-quality'),
  toggleSfx: document.getElementById('toggle-sfx'),
  toggleAutoChat: document.getElementById('toggle-autochat'),
  btnSaveNow: document.getElementById('btn-save-now'),
  btnResetSave: document.getElementById('btn-reset-save'),
  btnResetResidents: document.getElementById('btn-reset-residents'),
  residentsList: document.getElementById('residents-list'),
  residentsCount: document.getElementById('residents-count'),

  heartsLayer: document.getElementById('hearts-layer'),
  toastContainer: document.getElementById('toast-container'),
  canvasContainer: document.getElementById('canvas-container')
};

if (hasExistingSave) {
  const lvlCfg = STATION_LEVELS[gameState.stationLevel] || STATION_LEVELS[0];
  els.continueInfo.classList.remove('hidden');
  els.savedSummary.textContent = `Lv.${lvlCfg.level} (${lvlCfg.name}) • ${formatRupiah(gameState.money)}`;
}


// v1.7.3 papan tujuan/jadwal + peta mini (usul Shin): enam tujuan fantasi
// selalu terbaca (nama, ciri singkat, harga), tujuan aktif disorot di
// papan dan peta, rotasi perkenalan di awal live dan antara kereta.
const MAP_POINTS = [[8,32],[24,14],[42,26],[58,10],[76,24],[92,12]];
let activeDestId = null;
let activeDestUntil = 0;
let rotationIdx = 0;
let rotationBurst = 0; // sisa perkenalan bersuara (awal live / antara kereta)
// v1.7.4 papan bisa dilipat: terlipat hanya tombol kecil + sorotan
// tujuan aktif versi ringkas, tidak menutupi loket/peron/kereta.
// v2.3.0 UI bersih: papan tujuan DEFAULT TERTUTUP (kunci baru agar
// pilihan lama yang terbuka tidak menumpuk lagi), buka = tutup sendiri 7 dtk.
let destBoardCollapsed = localStorage.getItem('sobuljou_dest_board_collapsed_v230') !== '0';
let destBoardAutoClose = null;
function applyDestBoardCollapsed() {
  els.destBoard.classList.toggle('collapsed', destBoardCollapsed);
  els.destBoardToggle.setAttribute('aria-expanded', String(!destBoardCollapsed));
  els.destBoardToggle.title = destBoardCollapsed ? 'Buka papan tujuan' : 'Kecilkan papan tujuan';
  els.destBoardToggleIcon.textContent = destBoardCollapsed ? '➕ Buka' : '➖ Kecilkan';
}
els.destBoardToggle.addEventListener('click', () => {
  destBoardCollapsed = !destBoardCollapsed;
  localStorage.setItem('sobuljou_dest_board_collapsed_v230', destBoardCollapsed ? '1' : '0');
  applyDestBoardCollapsed();
  clearTimeout(destBoardAutoClose);
  if (!destBoardCollapsed) destBoardAutoClose = setTimeout(() => {
    destBoardCollapsed = true;
    localStorage.setItem('sobuljou_dest_board_collapsed_v230', '1');
    applyDestBoardCollapsed();
  }, 7000);
});
function renderDestBoard() {
  const activeDest = FEATURED_DESTINATIONS.find((d) => d.id === activeDestId);
  els.destBoardActiveMini.textContent =
    `🚂 ${trainFullPercentShown}%` + (activeDest
    ? ` ⭐ ${activeDest.name} Rp${activeDest.baseFare.toLocaleString('id-ID')}` : '');
  els.destBoardRows.innerHTML = FEATURED_DESTINATIONS.map((d) => `
    <div class="dest-row${d.id === activeDestId ? ' active' : ''}" data-dest="${d.id}">
      <span class="dest-row-main"><span class="dest-name">${d.name}</span>
      <span class="dest-price">Rp${d.baseFare.toLocaleString('id-ID')}</span></span>
      <span class="dest-trait">${d.trait}</span>
    </div>`).join('') +
    '<div class="dest-row dest-hint"><span class="dest-trait">Ketik !tujuan + nama tempat, contoh: !tujuan Pelabuhan Langit</span></div>';
  const pts = MAP_POINTS.map((pt) => pt.join(',')).join(' ');
  els.destMap.innerHTML =
    `<polyline points="${pts}" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="3 2"/>` +
    `<circle cx="50" cy="38" r="3.2" fill="#f59e0b"><title>Sobuljou</title></circle>` +
    FEATURED_DESTINATIONS.map((d, i) => {
      const on = d.id === activeDestId;
      return `<circle cx="${MAP_POINTS[i][0]}" cy="${MAP_POINTS[i][1]}" r="${on ? 5 : 3}" ` +
        `fill="${on ? '#facc15' : '#e2e8f0'}" stroke="${on ? '#b45309' : '#0369a1'}" stroke-width="1.2">` +
        `<title>${d.name}</title></circle>`;
    }).join('');
}
// v1.8 meteran KERETA PENUH % ikut papan tujuan: terlipat persennya
// tetap terbaca di tombol, terbuka bar-nya terlihat. Ringkas, tidak
// menutupi layar portrait.
let trainFullPercentShown = 0;
let _meterCache = '';
function updateTrainFullMeter() {
  try {
    const full = engine.getTrainFullness();
    const key = `${full.percent}|${full.occupied}/${full.capacity}`;
    if (key === _meterCache) return; // HUD hanya update saat berubah
    _meterCache = key;
    trainFullPercentShown = full.percent;
    els.trainFullLabel.textContent = `🚂 PENUH ${full.percent}% ${full.occupied}/${full.capacity}`;
    els.trainFullFill.style.width = `${full.percent}%`;
  } catch { /* engine belum siap */ }
}
let postcardTimer = null;
function showPostcard(postcard) {
  if (!postcard || !postcard.total) return;
  const destLine = postcard.destinations.length
    ? `Tujuan: ${postcard.destinations.map((d) => `${d.name} x${d.count}`).join(' • ')}` : '';
  const topLine = postcard.top.map((t, i) =>
    `${['🥇','🥈','🥉'][i]} ${t.handle}${t.giftClass ? ' ' + t.giftClass.stars : ''}`).join('<br>');
  els.postcardBody.innerHTML =
    `${postcard.total} penumpang berangkat!<br>${destLine}<br>${topLine}`;
  els.postcard.classList.remove('hidden');
  clearTimeout(postcardTimer);
  postcardTimer = setTimeout(() => els.postcard.classList.add('hidden'), 6000);
}
// Banner acara kuning: jalur VIP, anti-spam lucu, milestone like.
let eventBannerTimer = null;
function showEventBanner(text, kind = 'vip', ms = 4200) {
  els.eventBanner.textContent = text;
  els.eventBanner.className = `event-banner ${kind === 'vip' ? '' : kind}`;
  clearTimeout(eventBannerTimer);
  eventBannerTimer = setTimeout(() => els.eventBanner.classList.add('hidden'), ms);
}
// Statistik live Antre/Dilayani/Bon/Berangkat + progres milestone like.
let _statsCache = '';
// Angka like yang ditampilkan: CONNECTED ke LIVE asli = total like TikTok,
// belum konek/offline = like simulasi game.
function displayedLikes() {
  return (isLiveMode(gameMode) && liveState.status === 'CONNECTED')
    ? Math.max(0, Number(liveState.likeCount) || 0)
    : gameState.likes;
}
function updateLiveStatsStrip() {
  const lp = likeProgress(displayedLikes());
  let st = null;
  try { st = engine.getLiveStats(); } catch { /* engine belum siap */ }
  const key = `${st ? [st.antre, st.dilayani, st.bon, st.berangkat].join('|') : '-'}|${lp.likes}/${lp.target}|${lp.percent}`;
  if (key === _statsCache) return; // angka sama = tidak sentuh DOM
  _statsCache = key;
  if (st) {
    els.statAntre.textContent = st.antre;
    els.statDilayani.textContent = st.dilayani;
    els.statBon.textContent = st.bon;
    els.statBerangkat.textContent = st.berangkat;
  }
  els.likeProgressLabel.textContent =
    `${lp.likes.toLocaleString('id-ID')}/${lp.target.toLocaleString('id-ID')}`;
  els.likeProgressFill.style.width = `${lp.percent}%`;
}
function celebrateLikeMilestones(prev, next) {
  for (const m of crossedLikeMilestones(prev, next)) {
    try { engine.triggerLikeMilestone(m); } catch { /* engine belum siap */ }
    showEventBanner(`⚡ ${m.toLocaleString('id-ID')} LIKE! Stasiun tersambar petir perayaan!`, 'milestone', 5200);
    addChatMessage({ user: 'Stasiun Sobuljou',
      text: `${m.toLocaleString('id-ID')} like tercapai, terima kasih semua!`, kind: 'host' });
  }
}
// Like simulasi/webhook lama: masuk hitungan game.
function addLikes(count) {
  const prev = gameState.likes;
  gameState.likes += Math.max(0, Number(count) || 0);
  celebrateLikeMilestones(prev, gameState.likes);
  updateLiveStatsStrip();
}
// Like ASLI TikTok: total room dari server adalah kebenaran, tidak mundur.
function addRealLikes(count, total) {
  const prev = Math.max(0, Number(liveState.likeCount) || 0);
  const t = Number(total) || 0;
  liveState.likeCount = t > 0 ? Math.max(prev, t) : prev + Math.max(0, Number(count) || 0);
  celebrateLikeMilestones(prev, liveState.likeCount);
  updateLiveStatsStrip();
}
// Anti-spam lucu: komentar beruntun username sama diperingatkan petugas.
const spamGuard = createSpamGuard();
function registerCommentSpam(user) {
  const r = spamGuard.register(user);
  if (r.spam) {
    showEventBanner(`🚦 Woy ${user}, antre jangan spam, satu-satu ya!`, 'spam', 4200);
    addChatMessage({ user: 'Wulan', text: `${user} sabar ya, antre satu-satu, semua kebagian tiket!`, kind: 'host' });
    audioQueue.enqueue({kind:'spam_warn',profile:'amel',priority:88,text:spamSpeech(user),dedupKey:`spam:${user}`,dedupWindowMs:20000});
  }
  return r;
}
// Panel statistik + menu gift bisa dilipat. v2.3.0: DEFAULT TERTUTUP
// (kunci baru), dibuka penonton/host lalu menutup sendiri 7 detik agar
// tengah layar tetap bersih untuk adegan kereta/komentar/gift.
for (const [key, panel, toggle, icon] of [
  ['sobuljou_live_stats_collapsed_v230', els.liveStatsStrip, els.liveStatsToggle, null],
  ['sobuljou_gift_menu_collapsed_v230', els.giftMenu, els.giftMenuToggle, els.giftMenuIcon]
]) {
  let autoClose = null;
  const apply = () => {
    const collapsed = localStorage.getItem(key) !== '0';
    panel.classList.toggle('collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    if (icon) icon.textContent = collapsed ? '➕' : '➖';
    return collapsed;
  };
  toggle.addEventListener('click', () => {
    const collapsed = localStorage.getItem(key) !== '0';
    localStorage.setItem(key, collapsed ? '0' : '1');
    clearTimeout(autoClose);
    if (!apply()) autoClose = setTimeout(() => {
      localStorage.setItem(key, '1');
      apply();
    }, 7000);
  });
  apply();
}
let receiptTimer = null;
function showReceipt(payload) {
  if (!payload?.text) return;
  els.receiptBody.textContent = payload.text;
  els.receiptCard.classList.remove('hidden');
  clearTimeout(receiptTimer);
  receiptTimer = setTimeout(() => els.receiptCard.classList.add('hidden'), 5200);
  if (payload.returning) {
    addChatMessage({ user: 'Amel', text: `Selamat datang kembali, ${payload.handle}! Poin setiamu ${payload.points}.`, kind: 'host' });
  }
  audioQueue.enqueue({kind:'receipt',profile:'amel',priority:93,text:receiptSpeech(payload),dedupKey:`receipt:${payload.handle}:${payload.points}`,dedupWindowMs:30000,onStart:()=>engine.startKeeperSpeaking(),onEnd:()=>engine.stopKeeperSpeaking()});
}
function setActiveDestination(destId, holdMs = 9000) {
  if (!FEATURED_DESTINATIONS.some((d) => d.id === destId)) return;
  activeDestId = destId;
  activeDestUntil = Date.now() + holdMs;
  renderDestBoard();
}
function startDestRotation() { rotationBurst = FEATURED_DESTINATIONS.length; }
setInterval(() => {
  if (document.hidden || els.hud.classList.contains('hidden')) return;
  if (Date.now() < activeDestUntil) return; // tujuan penumpang/tiket sedang disorot
  const dest = FEATURED_DESTINATIONS[rotationIdx % FEATURED_DESTINATIONS.length];
  rotationIdx += 1;
  activeDestId = dest.id;
  renderDestBoard();
  // Perkenalan bersuara hanya saat antrean suara kosong agar tidak
  // menimpa jawaban Amel/Inoo; sorotan visual tetap berputar.
  if (rotationBurst > 0 && gameState.settings.voiceEnabled && audioQueue.getQueueSize() === 0 && !audioQueue.isPlaying
      && !engine.getFrontPassenger()) {
    rotationBurst -= 1;
    audioQueue.enqueue({
      kind: 'dest_intro', profile: 'amel', priority: 40,
      text: ticketAnnouncement(dest), voiceId: `intro_${dest.id}`,
      onStart: () => engine.startKeeperSpeaking(),
      onEnd: () => engine.stopKeeperSpeaking()
    });
    showKeeperBubble({ text: ticketAnnouncement(dest), tag: 'PERKENALAN TUJUAN', tagClass: 'tag-mission', bigSubtitle: true });
  }
}, 4200);
applyDestBoardCollapsed();
renderDestBoard();
setInterval(() => { updateTrainFullMeter(); updateLiveStatsStrip(); renderDestBoard(); }, 900);

let keeperBubbleTimer = null;
let giftBannerTimer = null;

function showToast(text, kind = 'info') {
  // v1.6 maksimal 1 toast, tidak menumpuk HUD/bubble
  els.toastContainer.replaceChildren();
  const div = document.createElement('div');
  div.className = `toast toast-${kind}`;
  div.textContent = text;
  els.toastContainer.appendChild(div);
  setTimeout(() => div.remove(), 2200);
}

// v1.5.1 bubble Inoo Chan membacakan komentar penonton
let inooBubbleTimer = null;
let inooMinUntil = 0; // v2.1.0 username+teks komentar tampil cukup lama
let lastInooChatKey = '';
let lastInooChatAt = 0;
function showInooReading(user, text) {
  // v1.6 maks 2 bubble: bubble Amel lama disembunyikan saat Inoo membaca
  els.keeperBubble.classList.add('hidden');
  els.inooBubble.classList.remove('hidden');
  // v2.1.0 dulu timer 9 dtk langsung di-clear lalu bubble ditimpa jawaban
  // Amel <1 dtk: penonton hanya sempat melihat username. Sekarang durasi
  // mengikuti panjang teks (4,5-9,5 dtk) dan tidak bisa dipotong lebih awal.
  const displayMs = commentDisplayMs(user, text);
  inooMinUntil = Date.now() + displayMs;
  clearTimeout(inooBubbleTimer);
  inooBubbleTimer = setTimeout(() => els.inooBubble.classList.add('hidden'), displayMs);
  els.inooText.textContent = `"${user}: ${text}"`;
  const key = `${user}:${text}`;
  if (key !== lastInooChatKey || Date.now() - lastInooChatAt > 25000) {
    lastInooChatKey = key;
    lastInooChatAt = Date.now();
    addChatMessage({ user: 'Inoo Chan', text: user === 'Inoo Chan' ? text : `membacakan komentar ${user}: "${text}"`, kind: 'host' });
  }
}
function hideInooReading(delayMs = 350) {
  // Suara selesai bukan berarti teks selesai dibaca: hormati durasi minimum.
  const wait = Math.max(delayMs, inooMinUntil - Date.now());
  clearTimeout(inooBubbleTimer);
  inooBubbleTimer = setTimeout(() => els.inooBubble.classList.add('hidden'), wait);
}

let lastHostAnswerAt = 0;
// v1.7.6 QC: cooldown TIDAK membuang jawaban diam-diam. Komentar yang
// masuk saat cooldown ditunda (yang terbaru menang, sisanya digabung dan
// dicatat alasannya), lalu dijawab begitu cooldown selesai.
let pendingHostAnswer = null;
let pendingHostTimer = null;
const hostAnswerLog = [];
window.__sobuljouHostAnswerLog = hostAnswerLog;
function hostAnswerComment(user, text, kind, enqueuedAt = Date.now()) {
  if (isStaleComment(enqueuedAt)) { // v2.1.0 komentar basi tidak dibacakan terlambat
    hostAnswerLog.push({ user, text, reason: 'basi-tidak-dibacakan', at: Date.now() });
    return;
  }
  if (!(gameState.settings.commentReaderEnabled ?? true)) return;
  if (kind === 'gift') return; // v1.6.2 jawaban Amel urgent, tidak ditolak antrean
  const ans = answerComment({
    username: user, text,
    stationLevel: gameState.stationLevel, money: gameState.money
  });
  const pakaiOtak = isLiveMode(gameMode);
  if (!ans && !pakaiOtak) return;
  const now = Date.now();
  const cooldown = /\?/.test(text) ? 4000 : 12000;
  const waitMs = lastHostAnswerAt + cooldown - now;
  if (waitMs > 0) {
    if (pendingHostAnswer) {
      hostAnswerLog.push({
        user: pendingHostAnswer.user, text: pendingHostAnswer.text,
        reason: 'digabung-ke-komentar-terbaru-saat-cooldown', at: now
      });
    }
    pendingHostAnswer = { user, text, kind, enqueuedAt };
    hostAnswerLog.push({ user, text, reason: `ditunda-cooldown-${cooldown}ms`, waitMs, at: now });
    clearTimeout(pendingHostTimer);
    pendingHostTimer = setTimeout(() => {
      const next = pendingHostAnswer;
      pendingHostAnswer = null;
      if (next) hostAnswerComment(next.user, next.text, next.kind, next.enqueuedAt);
    }, waitMs + 30);
    return;
  }
  lastHostAnswerAt = now;
  // v1.6.2 alur sigap: Inoo membaca cuplikan singkat maks ~1,1 detik,
  // jawaban Amel priority 94 langsung antre sejak komentar masuk.
  showInooReading(user, text);
  const ucapkan = (jawaban) => {
    addChatMessage({ user: 'Amel', text: jawaban.text, kind: 'host' });
    showKeeperBubble({ text: jawaban.text, tag: 'JAWABAN AMEL', tagClass: 'tag-mission' });
    const excerpt = fluentExcerpt(text, 120);
    // v1.7.6 QC: bacaan Inoo + jawaban Amel satu grup urutan atomik.
    const groupId = audioQueue.enqueueGroup([
      {
        kind: 'inoo_read', profile: 'inoo', priority: 96, maxAgeMs: COMMENT_STALE_MS,
        gapAfterMs: 150,
        text: excerpt,
        dedupKey: `inoo_read:${user}:${text}`,
        dedupWindowMs: 25000,
        onStart: () => engine.startInooReading(),
        onEnd: () => { engine.stopInooReading(); hideInooReading(); }
      },
      {
        kind: 'host_answer', profile: 'amel', priority: 94, maxAgeMs: COMMENT_STALE_MS,
        text: jawaban.text, segments: jawaban.segments,
        onStart: () => engine.startKeeperSpeaking(),
        onEnd: () => engine.stopKeeperSpeaking()
      }
    ]);
    if (!groupId) {
      engine.startInooReading();
      setTimeout(() => { engine.stopInooReading(); hideInooReading(); }, 900);
    }
  };
  if (pakaiOtak) {
    mintaJawabanLoket({ username: user, comment: text }).then((otak) => {
      if (isStaleComment(enqueuedAt)) {
        hostAnswerLog.push({ user, text, reason: 'basi-otak-telat', at: Date.now() });
        return;
      }
      if (otak) ucapkan({ text: otak.text, segments: [{ tts: otak.text }] });
      else if (ans) ucapkan(ans);
    });
  } else if (ans) ucapkan(ans);
}

function addChatMessage({ user, text, kind = 'banter' }) {
  if (kind !== 'host' && user !== 'Pengumuman Stasiun' && text) {
    hostAnswerComment(user || 'Penonton', text, kind);
  }
  const item = document.createElement('div');
  item.className = `chat-item chat-${kind}`;

  const uSpan = document.createElement('span');
  uSpan.className = 'chat-user';
  uSpan.textContent = user;

  const tSpan = document.createElement('span');
  tSpan.textContent = text;

  item.append(uSpan, tSpan);
  els.chatFeed.appendChild(item);

  while (els.chatFeed.children.length > 28) {
    els.chatFeed.firstChild.remove();
  }
  els.chatFeed.scrollTop = els.chatFeed.scrollHeight;
}

function spawnHeart() {
  if (els.heartsLayer.children.length > 10) return;
  const h = document.createElement('span');
  h.className = 'floating-heart';
  const icons = ['❤️', '💖', '🩷', '✨', '🚂'];
  h.textContent = icons[Math.floor(Math.random() * icons.length)];
  h.style.left = `${10 + Math.random() * 44}px`;
  h.style.setProperty('--drift', `${(Math.random() - 0.5) * 32}px`);
  h.style.setProperty('--rot', `${(Math.random() - 0.5) * 30}deg`);
  els.heartsLayer.appendChild(h);
  setTimeout(() => h.remove(), 2200);
}

function getStatusCssClass(status) {
  switch (status) {
    case 'CONNECTED':
      return 'status-connected';
    case 'WAITING FOR LIVE':
      return 'status-waiting';
    case 'CONNECTING':
      return 'status-connecting';
    case 'RECONNECTING':
      return 'status-reconnecting';
    case 'ERROR':
      return 'status-error';
    default:
      return 'status-disconnected';
  }
}

function updateLiveStatusUI() {
  const offline = !isLiveMode(gameMode);
  const isRealLive = !offline && liveState.status === 'CONNECTED';
  const displayedViewers = isRealLive ? liveState.viewers : gameState.viewers;

  els.viewerCount.textContent = `👁️ ${Number(displayedViewers || 0).toLocaleString('id-ID')}`;
  els.modeLabel.textContent = offline ? 'OFFLINE' : 'LIVE';
  els.topLiveTag.innerHTML = offline
    ? '🎮 MAIN SENDIRI'
    : isRealLive
      ? '<span class="dot-pulse"></span> TIKTOK LIVE'
      : '<span class="dot-pulse"></span> SIMULASI';

  // Mini dot di tombol LIVE dock bawah
  if (liveState.status === 'CONNECTED') {
    els.liveMiniDot.className = 'live-dot-on';
  } else if (liveState.status === 'WAITING FOR LIVE' || liveState.status === 'CONNECTING' || liveState.status === 'RECONNECTING') {
    els.liveMiniDot.className = 'live-dot-wait';
  } else if (liveState.status === 'ERROR') {
    els.liveMiniDot.className = 'live-dot-err';
  } else {
    els.liveMiniDot.className = 'live-dot-off';
  }

  els.wsBridgeBadge.textContent = offline
    ? 'WS: Offline'
    : liveState.wsConnected ? 'WS: Terhubung' : 'WS: Terputus';
  els.wsBridgeBadge.className = `ws-badge ${!offline && liveState.wsConnected ? 'ws-ok' : ''}`;

  els.liveStatusBadge.textContent = offline ? 'OFFLINE' : liveState.status;
  els.liveStatusBadge.className = `status-pill ${offline ? 'status-disconnected' : getStatusCssClass(liveState.status)}`;
  els.liveStatusDetail.textContent = offline
    ? 'Mode Main Sendiri: warga kampung simulasi, tanpa internet.'
    : liveState.statusDetail || '-';

  els.liveMetricViewers.textContent = Number(liveState.viewers || 0).toLocaleString('id-ID');
  els.liveMetricComments.textContent = Number(liveState.commentCount || 0).toLocaleString('id-ID');
  els.liveMetricGifts.textContent = Number(liveState.giftCount || 0).toLocaleString('id-ID');

  const isActive = liveState.status !== 'DISCONNECTED';
  els.btnDisconnectLive.disabled = !isActive;

  els.aiCapabilityDesc.textContent = 'Penjawab lokal Bahasa Indonesia aktif di aplikasi';
  els.voiceCapabilityDesc.textContent = 'Suara Amel (file lokal) + Inoo membacakan komentar (TTS id-ID), tanpa API berbayar';
}

function refreshHUD() {
  const lvlCfg = STATION_LEVELS[gameState.stationLevel] || STATION_LEVELS[0];
  els.likeCount.textContent = `❤️ ${displayedLikes().toLocaleString('id-ID')}`;
  els.moneyValue.textContent = formatRupiah(gameState.money);
  els.levelLabel.textContent = `Lv.${lvlCfg.level} ${lvlCfg.name}`;
  els.btnAudio.textContent = gameState.settings.sfx ? '🔊' : '🔇';

  updateLiveStatusUI();

  const nextLvl = STATION_LEVELS[gameState.stationLevel + 1];
  if (nextLvl && gameState.money >= nextLvl.cost) {
    els.buildBadge.classList.remove('hidden');
  } else {
    els.buildBadge.classList.add('hidden');
  }

  if (gameState.stationLevel >= 3) {
    els.actionHornIcon.textContent = '🚂';
    els.actionHornLabel.textContent = 'Klakson';
    els.trainStatusPill.classList.remove('hidden');
  } else {
    els.actionHornIcon.textContent = '🔔';
    els.actionHornLabel.textContent = 'Bel Loket';
    els.trainStatusPill.classList.add('hidden');
  }

  const missions = gameState.activeMissions || [];
  els.missionCountBadge.textContent = String(missions.length);
  if (missions.length > 0) {
    const first = missions[0];
    const ready = first.progress >= first.target;
    els.activeMissionPill.classList.remove('hidden');
    els.activeMissionText.textContent = ready
      ? `✅ Klaim: ${first.title}!`
      : `Misi: ${first.title} (${first.progress}/${first.target})`;
  } else {
    els.activeMissionPill.classList.add('hidden');
  }

  if (!els.buildModal.classList.contains('hidden')) renderBuildModal();
  if (!els.missionsModal.classList.contains('hidden')) renderMissionsModal();
  if (!els.settingsModal.classList.contains('hidden')) renderSettingsModal();
}

function updateFrontPassengerUI(req) {
  const queueTotal = engine.getQueueCount();
  const autoTag = gameState.settings.autoMode ? '🤖 AUTO' : '🎮 MANUAL';
  if (!req) {
    els.passengerBubble.classList.add('hidden');
    els.btnAccept.disabled = true;
    els.btnReject.disabled = true;
    els.btnMission.disabled = true;
    els.queueIndicator.textContent =
      queueTotal > 0
        ? `${autoTag} • Penumpang berjalan ke loket (${queueTotal} antre)...`
        : `${autoTag} • ${isLiveMode(gameMode) ? 'Menunggu komentar penumpang...' : 'Menunggu warga kampung datang...'}`;
    return;
  }

  els.passengerBubble.classList.remove('hidden');
  setActiveDestination(req.destination?.id, 12000);
  els.passengerHandle.textContent = req.handle;
  els.passengerTag.textContent = `${req.destination.name} (${req.destination.category})`;
  els.passengerText.textContent = `"${req.text}"`;

  const supported = gameState.stationLevel >= req.destination.minLevel;
  els.hintAccept.textContent = supported ? 'Tiket Resmi' : 'Transit Lucu';
  els.hintReject.textContent = supported ? 'Tolak Halus' : 'Rel Belum Ada!';

  els.btnAccept.disabled = false;
  els.btnReject.disabled = false;
  els.btnMission.disabled = false;
  els.queueIndicator.textContent = `${autoTag} • Melayani ${req.handle} • Antrean: ${queueTotal}`;
}

function showKeeperBubble({ text, tag, tagClass, chatLine, destId, bigSubtitle }) {
  if (destId) setActiveDestination(destId);
  els.keeperBubble.classList.toggle('big-subtitle', Boolean(bigSubtitle));
  // v2.1.0 bubble komentar TIDAK lagi dihilangkan saat Amel menjawab:
  // username+teks penonton dan jawaban Amel tampil bersama sampai
  // masing-masing cukup lama dibaca.
  els.keeperBubble.classList.remove('hidden');
  els.keeperText.textContent = text;
  els.decisionBadge.textContent = tag || '';
  els.decisionBadge.className = `decision-tag ${tagClass || ''}`;

  if (chatLine) {
    addChatMessage({ user: 'Amel', text: chatLine, kind: 'host' });
  }

  clearTimeout(keeperBubbleTimer);
  keeperBubbleTimer = setTimeout(() => {
    els.keeperBubble.classList.add('hidden');
  }, answerDisplayMs(text, bigSubtitle)); // v2.1.0 5,2-10,5 dtk mengikuti panjang jawaban
}

// Inisialisasi WebSocket Client ke Backend Node.js
const wsClient = new LiveWsClient({
  onWsState: (connected) => {
    liveState.wsConnected = connected;
    if (connected) {
      syncBackendConfig();
    }
    updateLiveStatusUI();
  },
  onServerMessage: (msg) => {
    if (!isLiveMode(gameMode)) return; // offline: tidak ada event jaringan
    switch (msg.type) {
      case 'init_state': {
        const live = msg.payload?.live || {};
        liveState = {
          ...liveState,
          ...live,
          capabilities: msg.payload?.capabilities || liveState.capabilities
        };
        liveSim.setAutoChat(gameState.settings.autoChat && (!isLiveMode(gameMode) || liveState.status !== 'CONNECTED'));
        liveSim.setRealLiveConnected(isLiveMode(gameMode) && liveState.status === 'CONNECTED');
        refreshHUD();
        break;
      }

      case 'live_status': {
        const prevStatus = liveState.status;
        const prevLike = liveState.likeCount || 0;
        const prevUser = liveState.username;
        liveState = { ...liveState, ...msg.payload };
        if (liveState.username === prevUser) {
          liveState.likeCount = Math.max(prevLike, Number(liveState.likeCount) || 0);
        }
        liveSim.setRealLiveConnected(isLiveMode(gameMode) && liveState.status === 'CONNECTED');
        const isConnected = liveState.status === 'CONNECTED';
        liveSim.setAutoChat(gameState.settings.autoChat && (!isLiveMode(gameMode) || !isConnected));
        if (prevStatus !== liveState.status) {
          if (liveState.status === 'CONNECTED') {
            showToast(`📡 Terhubung ke TikTok LIVE @${liveState.username}!`, 'money');
          } else if (liveState.status === 'ERROR') {
            showToast(`⚠️ Error TikTok: ${liveState.statusDetail}`, 'warn');
          } else if (liveState.status === 'WAITING FOR LIVE') {
            showToast(`⏳ Menunggu @${liveState.username} mulai LIVE...`, 'info');
          }
        }
        refreshHUD();
        break;
      }

      case 'tiktok_chat': {
        const c = msg.payload;
        if (!c) break;
        const parsed = parseDestinationFromComment(c.comment);
        registerCommentSpam(c.username);
        addChatMessage({ user: c.username, text: c.comment, kind: 'request' });
        engine.enqueuePassenger(
          {
            commentId: c.id,
            handle: c.username,
            color: '#25f4ee',
            text: c.comment,
            destination: parsed.destination,
            isRealTikTok: true
          },
          false
        );
        updateFrontPassengerUI(engine.getFrontPassenger()?.req || null);
        break;
      }

      case 'jawaban_loket': {
        if (!msg.reply) break;
        showInooReading(msg.username || 'Penonton', msg.comment || '');
        addChatMessage({ user: 'Amel', text: msg.reply, kind: 'host' });
        showKeeperBubble({ text: msg.reply, tag: 'JAWABAN AMEL', tagClass: 'tag-mission' });
        audioQueue.enqueueGroup([{
          kind: 'host_answer', profile: 'amel', priority: 94, maxAgeMs: COMMENT_STALE_MS,
          text: msg.reply, segments: [{ tts: msg.reply }],
          onStart: () => engine.startKeeperSpeaking(),
          onEnd: () => engine.stopKeeperSpeaking()
        }]);
        break;
      }

      case 'ai_decision_ready': {
        engine.attachAiDecision(msg.payload);
        break;
      }

      case 'audience_voice_event': {
        const v = msg.payload;
        if (!v || !gameState.settings.voiceEnabled) break;
        if (v.kind === 'announcement') {
          addChatMessage({ user: 'Pengumuman Stasiun', text: v.text, kind: 'host' });
        }
        audioQueue.enqueue({
          kind: v.kind || 'voice',
          profile: v.profile === 'announcer' ? 'announcer' : 'inoo',
          priority: v.priority || 50,
          preChime: v.kind === 'announcement',
          text: v.text,
          audioBase64: v.audioBase64 || null,
          mimeType: v.mimeType || 'audio/mpeg',
          dedupKey: v.kind === 'announcement' ? null : `${v.kind}:${v.username || ''}:${v.text}`,
          onStart: v.profile === 'amel' ? () => engine.startKeeperSpeaking() : null,
          onEnd: v.profile === 'amel' ? () => engine.stopKeeperSpeaking() : null
        });
        break;
      }

      case 'tiktok_gift': {
        const g = msg.payload;
        if (!g) break;
        const reward = engine.applyTikTokGift(g);
        addChatMessage({
          user: g.sender,
          text: `mengirim ${g.giftName}, naik kelas visual! ⭐`,
          kind: 'gift'
        });

        els.giftIcon.textContent = '🎁';
        els.giftSender.textContent = `${g.sender} kirim ${g.giftName} x${g.repeatCount}!`;
        els.giftReward.textContent = 'naik kelas ⭐ tiket tetap komentar gratis!';
        els.giftBanner.classList.remove('hidden');
        clearTimeout(giftBannerTimer);
        giftBannerTimer = setTimeout(() => {
          els.giftBanner.classList.add('hidden');
        }, 4200);
        audioQueue.enqueue({
          kind: 'gift_thanks', profile: 'amel', priority: 80,
          text: HOST_PHRASES.gift_thanks, voiceId: 'gift_thanks',
          onStart: () => engine.startKeeperSpeaking(),
          onEnd: () => engine.stopKeeperSpeaking()
        });
        break;
      }

      case 'hello': {
        // Jembatan tersambung BUKAN berarti TikTok LIVE terhubung.
        if (liveState.status !== 'CONNECTED') {
          liveState.statusDetail = liveState.username
            ? `Jembatan tersambung. Tekan HUBUNGKAN LIVE untuk @${liveState.username}.`
            : 'Jembatan tersambung. Isi username TikTok lalu tekan HUBUNGKAN LIVE.';
        }
        updateLiveStatusUI();
        break;
      }

      case 'tujuan':
      case 'tiket': {
        // Pemicu umum TikFinity !tujuan/!tiket: payload membawa username
        // + teks komentar; game mem-parsing enam tujuan fantasi dari teks.
        // Payload lama per-tujuan (msg.tujuan = slug) tetap diterima.
        const commentText = msg.comment || msg.text || msg.message ||
          msg.payload?.comment || msg.payload?.text || '';
        const dest = parseTujuanCommand(msg.tujuan || '') ||
          parseTujuanCommand(commentText) ||
          (commentText ? parseDestinationFromComment(commentText).destination : null);
        const user = msg.username || msg.user || msg.nickname ||
          msg.payload?.username || 'Penonton';
        if (!dest || !FEATURED_DESTINATIONS.includes(dest)) {
          // Teks tidak membawa tujuan yang dikenal: jangan karang penumpang.
          addChatMessage({ user, text: commentText || '!tujuan', kind: 'request' });
          showToast('Ketik !tujuan + nama tempatnya ya, contoh: !tujuan Pelabuhan Langit', 'info');
          break;
        }
        registerCommentSpam(user);
        addChatMessage({ user, text: commentText || `mau ke ${dest.name}!`, kind: 'request' });
        engine.enqueuePassenger(
          {
            commentId: `tikfinity-${msg.ts || Date.now()}`,
            handle: user,
            color: '#25f4ee',
            text: `Saya mau ke ${dest.name}, Kak Amel!`,
            destination: dest,
            isRealTikTok: true
          },
          false
        );
        updateFrontPassengerUI(engine.getFrontPassenger()?.req || null);
        break;
      }

      case 'gift': {
        const user = msg.username || 'Penonton';
        const g = { sender: user, giftName: 'Gift TikTok', repeatCount: 1, totalDiamonds: 1 };
        const reward = engine.applyTikTokGift(g);
        addChatMessage({ user, text: 'mengirim gift!', kind: 'gift' });
        els.giftIcon.textContent = '🎁';
        els.giftSender.textContent = `${user} kirim gift!`;
        els.giftReward.textContent = 'naik kelas ⭐ tiket tetap komentar gratis!';
        els.giftBanner.classList.remove('hidden');
        clearTimeout(giftBannerTimer);
        giftBannerTimer = setTimeout(() => els.giftBanner.classList.add('hidden'), 4200);
        break;
      }

      case 'like': {
        addRealLikes(Number(msg.count || msg.payload?.count || 1), Number(msg.total || msg.payload?.total || 0));
        if (liveState.status !== 'CONNECTED') addLikes(Number(msg.count || msg.payload?.count || 1));
        spawnHeart();
        refreshHUD();
        break;
      }

      case 'tiktok_viewers': {
        if (typeof msg.payload?.viewers === 'number') {
          liveState.viewers = msg.payload.viewers;
          updateLiveStatusUI();
        }
        break;
      }

      case 'tiktok_like': {
        addRealLikes(Number(msg.payload?.count || 1), Number(msg.payload?.total || 0));
        spawnHeart();
        refreshHUD();
        break;
      }

      default:
        break;
    }
  }
});

function syncBackendConfig() {
  if (!isLiveMode(gameMode)) return; // offline: tidak ada backend
  wsClient.syncConfig({
    stationLevel: gameState.stationLevel,
    autoMode: Boolean(gameState.settings.autoMode),
    aiEnabled: Boolean(gameState.settings.aiEnabled),
    voiceEnabled: Boolean(gameState.settings.voiceEnabled),
    commentReaderEnabled: Boolean(gameState.settings.commentReaderEnabled ?? true),
    narratorMode: 'browser_female', // v1.7 ElevenLabs backend dimatikan dari APK (jalur mati)
    commentPriority: 'balanced',
    serviceDelayMs: Number(gameState.settings.serviceSpeedMs || 2000)
  });
}

// Inisialisasi GameEngine
const engine = new GameEngine({
  container: els.canvasContainer,
  state: gameState,
  sound,
  audioQueue,
  onStateChanged: () => {
    syncBackendConfig();
    refreshHUD();
    saveGameState(gameState);
  },
  onUIEvent: (event, payload) => {
    if (event === 'frontPassenger') {
      updateFrontPassengerUI(payload);
    } else if (event === 'keeperSpeak') {
      showKeeperBubble(payload);
    } else if (event === 'inooRead' && payload) {
      if (payload.state === 'start') showInooReading(payload.user, payload.text);
      else hideInooReading();
    } else if (event === 'destinationChosen' && payload?.destId) {
      setActiveDestination(payload.destId, 12000);
    } else if (event === 'giftMenu' && payload) {
      const actionLabel = payload.action ? payload.action.label : '🎁 Gift';
      showEventBanner(payload.vip?.moved
        ? `⚡ JALUR VIP PRIORITAS: ${payload.sender} melompat antrean! ${actionLabel}`
        : `${actionLabel} dari ${payload.sender}!`, 'vip', 4600);
      if(payload.vip?.moved)audioQueue.enqueue({kind:'vip',profile:'amel',priority:92,text:vipSpeech(payload.sender),dedupKey:`vip:${payload.sender}`,dedupWindowMs:15000});
      updateLiveStatsStrip();
    } else if (event === 'receipt') {
      showReceipt(payload);
      updateLiveStatsStrip();
    } else if (event === 'trainDeparted') {
      showPostcard(payload?.postcard); // v1.8 payoff kartu pos top 3
      updateTrainFullMeter();
      startDestRotation(); // v1.7.3 rotasi perkenalan antara kereta
    } else if (event === 'toast') {
      showToast(payload.text, payload.kind);
    } else if (event === 'trainStatus' && payload?.statusText) {
      els.trainStatusText.textContent = payload.statusText;
    } else if (event === 'constructionStatus') {
      if (payload) {
        els.constructionPill.classList.remove('hidden');
        els.constructionText.textContent =
          `Tukang membangun ${payload.name} ${Math.floor(payload.progress * 100)}%`;
      } else {
        els.constructionPill.classList.add('hidden');
        renderBuildModal();
      }
    }
  }
});

window.__sobuljouEngine = engine; // hook QA/screenshot
window.__sobuljouAudioQueue = audioQueue; // hook QA/screenshot

// Inisialisasi LiveSimulator (aktif saat belum terhubung ke TikTok LIVE nyata)
const liveSim = new LiveSimulator({
  mode: gameMode,
  getGiftSenderCandidates: () => {
    try { return engine.passengers.map((q) => q.req?.handle).filter(Boolean); }
    catch { return []; }
  },
  onChatMessage: (msg) => {
    addChatMessage(msg);
  },
  onPassengerRequest: (req, prioritize) => {
    const commentId = `sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const enrichedReq = { ...req, commentId };
    engine.enqueuePassenger(enrichedReq, prioritize);
    updateFrontPassengerUI(engine.getFrontPassenger()?.req || null);

    // Jika Auto Mode atau AI aktif, minta backend memproses komentar simulasi/custom ini!
    // Mode offline tidak pernah menyentuh jaringan.
    if (isLiveMode(gameMode) && (gameState.settings.autoMode || gameState.settings.aiEnabled) && liveState.wsConnected) {
      wsClient.requestAiReply({
        id: commentId,
        username: req.handle,
        comment: req.text
      });
    }
  },
  onGiftReceived: ({ sender, giftName, icon, reward, diamonds }) => {
    if (!isLiveMode(gameMode)) {
      // Hadiah warga kampung: jalur gift yang sama (VIP/joget/naik kelas/struk).
      engine.applyTikTokGift({
        sender, giftName, totalDiamonds: diamonds || 1, repeatCount: 1,
        eventId: `offline-gift-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
      });
      addLikes(40);
      els.giftIcon.textContent = icon;
      els.giftSender.textContent = `${sender} memberi hadiah ${giftName}!`;
      els.giftReward.textContent = 'naik kelas ⭐ tiket tetap gratis!';
      els.giftBanner.classList.remove('hidden');
      clearTimeout(giftBannerTimer);
      giftBannerTimer = setTimeout(() => els.giftBanner.classList.add('hidden'), 3800);
      refreshHUD();
      saveGameState(gameState);
      return;
    }
    gameState.money += reward;
    addLikes(40);
    sound.playGift();

    els.giftIcon.textContent = icon;
    els.giftSender.textContent = `${sender} mengirim ${giftName}!`;
    els.giftReward.textContent = 'naik kelas ⭐ tiket tetap komentar gratis!';
    els.giftBanner.classList.remove('hidden');

    clearTimeout(giftBannerTimer);
    giftBannerTimer = setTimeout(() => {
      els.giftBanner.classList.add('hidden');
    }, 3800);

    refreshHUD();
    saveGameState(gameState);
  },
  onViewerUpdate: (deltaV, deltaLikes) => {
    if (isLiveMode(gameMode) && liveState.status === 'CONNECTED') return; // angka asli TikTok
    gameState.viewers = Math.max(45, gameState.viewers + deltaV);
    addLikes(deltaLikes);
    spawnHeart();
    refreshHUD();
  }
});
liveSim.setAutoChat(gameState.settings.autoChat);

// Render Modals
function renderBuildModal() {
  els.modalMoney.textContent = formatRupiah(gameState.money);
  els.modalLevel.textContent = `Lv.${gameState.stationLevel}`;
  els.buildList.innerHTML = '';

  STATION_LEVELS.forEach((lvl) => {
    const isBuilt = lvl.level <= gameState.stationLevel;
    const isCurrent = lvl.level === gameState.stationLevel;
    const isNext = lvl.level === gameState.stationLevel + 1;
    const canAfford = gameState.money >= lvl.cost;

    const card = document.createElement('div');
    card.className = `build-card ${isCurrent ? 'is-current' : isBuilt ? 'is-unlocked' : ''}`;

    const badgeText = isCurrent ? 'AKTIF' : isBuilt ? 'SELESAI' : isNext ? 'BERIKUTNYA' : 'TERKUNCI';
    const badgeCls = isBuilt ? 'done' : isNext ? 'next' : '';

    card.innerHTML = `
      <div class="build-card-top">
        <div class="build-title">Level ${lvl.level}: ${lvl.name}</div>
        <span class="build-badge ${badgeCls}">${badgeText}</span>
      </div>
      <div class="build-desc">${lvl.description}</div>
      <div class="build-perks">✨ ${lvl.perks} • Rute: ${lvl.maxRoutesLabel}</div>
    `;

    if (isNext) {
      const btn = document.createElement('button');
      btn.className = 'btn-upgrade';
      const building = gameState.construction?.targetLevel === lvl.level;
      btn.disabled = building || !canAfford;
      btn.textContent = building
        ? `🔨 Tukang membangun... ${Math.floor(gameState.construction.progress * 100)}%`
        : canAfford
          ? `🏗️ Bangun Sekarang (${formatRupiah(lvl.cost)})`
          : `🔒 Butuh ${formatRupiah(lvl.cost)}`;
      btn.addEventListener('click', () => {
        engine.upgradeStation();
      });
      card.appendChild(btn);
    }

    els.buildList.appendChild(card);
  });
}

function renderMissionsModal() {
  els.missionsList.innerHTML = '';
  const missions = gameState.activeMissions || [];

  if (missions.length === 0) {
    els.missionsList.innerHTML =
      '<div class="build-desc">Belum ada misi aktif. Pilih tombol <strong>MISI KHUSUS</strong> saat penumpang datang!</div>';
    return;
  }

  missions.forEach((m) => {
    const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
    const isReady = m.progress >= m.target;
    const card = document.createElement('div');
    card.className = `mission-card ${isReady ? 'is-ready' : ''}`;

    card.innerHTML = `
      <div class="mission-head">
        <div class="mission-title">🎯 ${m.title}</div>
        <div class="mission-reward">+${formatRupiah(m.reward)}</div>
      </div>
      <div class="mission-desc">${m.desc} (${m.progress}/${m.target})</div>
      <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
    `;

    if (isReady) {
      const btn = document.createElement('button');
      btn.className = 'btn-claim';
      btn.textContent = `🎁 Klaim Hadiah ${formatRupiah(m.reward)}`;
      btn.addEventListener('click', () => {
        engine.claimMission(m.uid);
      });
      card.appendChild(btn);
    }

    els.missionsList.appendChild(card);
  });
}

function renderSettingsModal() {
  els.statServed.textContent = gameState.stats.served;
  els.statAccepted.textContent = gameState.stats.accepted;
  els.statRejected.textContent = gameState.stats.rejected;
  els.statMissions.textContent = gameState.stats.missionsCompleted;

  if (document.activeElement !== els.inputTiktokUsername) {
    els.inputTiktokUsername.value = gameState.settings.tiktokUsername || '';
  }

  els.toggleAutoMode.checked = Boolean(gameState.settings.autoMode);
  els.toggleAi.checked = Boolean(gameState.settings.aiEnabled);
  els.toggleVoice.checked = Boolean(gameState.settings.voiceEnabled);
  els.toggleCommentReader.checked = Boolean(gameState.settings.commentReaderEnabled ?? true);
  els.toggleStationAtmosphere.checked = Boolean(gameState.settings.stationAtmosphere ?? true);

  const vol = Number(gameState.settings.volume ?? 85);
  els.sliderVolume.value = String(vol);
  els.valVolume.textContent = `${vol}%`;

  const spdMs = Number(gameState.settings.serviceSpeedMs ?? 2000);
  els.sliderSpeed.value = String(Math.round(spdMs / 100));
  els.valSpeed.textContent = `${(spdMs / 1000).toFixed(1)} dtk`;

  els.inputGiftRate.value = String(gameState.settings.giftRatePerDiamond ?? 100);
  els.inputGiftFacility.value = String(gameState.settings.giftFacilityDiamonds ?? 30);
  els.inputGiftTrain.value = String(gameState.settings.giftSpecialTrainDiamonds ?? 100);

  els.selectQuality.value = gameState.settings.quality;
  els.toggleSfx.checked = gameState.settings.sfx;
  els.toggleAutoChat.checked = gameState.settings.autoChat;

  updateLiveStatusUI();
}

function openModal(modalEl) {
  sound.playPop();
  modalEl.classList.remove('hidden');
  refreshHUD();
}

function closeModal(modalEl) {
  modalEl.classList.add('hidden');
}

// Terapkan mode offline/live: jaringan hanya dibuka di mode live,
// simulator berganti warga kampung <-> penonton TikTok, HUD diperbarui.
// Bisa dipanggil dari layar awal maupun pengaturan, tanpa restart.
function applyMode(mode, { announce = false } = {}) {
  gameMode = LOCKED_VARIANT || saveMode(localStorage, mode);
  const live = isLiveMode(gameMode);
  liveSim.setMode(gameMode);
  liveSim.setAutoChat(gameState.settings.autoChat && (!live || liveState.status !== 'CONNECTED'));
  wsClient.setEnabled(live); // offline: socket ditutup, reconnect berhenti
  if (!live) {
    liveState.wsConnected = false;
    liveState.status = 'DISCONNECTED';
    liveState.statusDetail = 'Mode Main Sendiri: warga kampung simulasi, tanpa internet.';
  } else if (gameStarted) {
    wsClient.connect();
  }
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    const active = btn.getAttribute('data-mode') === gameMode;
    btn.classList.toggle('mode-active', active);
    btn.setAttribute('aria-pressed', String(active));
    if (LOCKED_VARIANT) btn.disabled = btn.getAttribute('data-mode') !== LOCKED_VARIANT;
  });
  els.startModePill.textContent = live ? 'MODE LIVE TIKTOK' : 'MAIN SENDIRI • OFFLINE';
  els.btnStartLabel.textContent = live ? 'MULAI LIVE' : 'MULAI MAIN SENDIRI';
  els.destBoardHint.textContent = live
    ? 'Ketik !tujuan + nama tempat di komentar!'
    : 'Warga kampung memilih tujuannya sendiri!';
  els.giftMenuHint.textContent = live
    ? 'Tiket tetap komentar gratis!'
    : 'Hadiah warga sesekali memicu joget & jalur VIP!';
  els.liveConnectBox.classList.toggle('hidden', !live);
  els.modeSwitchHint.textContent = LOCKED_VARIANT
    ? `Varian ${modeTitle(gameMode)}: mode terkunci di APK ini.`
    : live
      ? 'Mode Live: hubungkan username TikTok di bawah. Penonton nyata menggerakkan stasiun.'
      : 'Mode Main Sendiri: warga kampung simulasi, tanpa internet dan tanpa username TikTok.';
  updateLiveStatusUI();
  if (announce && gameStarted) {
    showToast(live ? '📺 Mode Live TikTok aktif' : '🎮 Mode Main Sendiri (offline) aktif', 'info');
    addChatMessage({
      user: 'Sistem',
      text: live
        ? 'Mode Live aktif. Hubungkan username TikTok di menu LIVE.'
        : 'Mode Main Sendiri aktif. Warga kampung datang berkala, tanpa internet.',
      kind: 'host'
    });
  }
}
document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.unlock();
    applyMode(btn.getAttribute('data-mode'), { announce: gameStarted });
  });
});
applyMode(gameMode);

// Event Listeners
els.btnStartGame.addEventListener('click', () => {
  sound.unlock();
  sound.playBell();
  els.startOverlay.classList.add('hidden');
  els.hud.classList.remove('hidden');
  gameStarted = true;

  if (isLiveMode(gameMode)) wsClient.connect(); // offline: nol jaringan
  engine.start();
  refreshHUD();
  addChatMessage({
    user: isLiveMode(gameMode) ? 'Sistem LIVE' : 'Sistem',
    text: isLiveMode(gameMode)
      ? 'Siaran dimulai! Hubungkan username TikTok di menu LIVE!'
      : 'Stasiun dibuka! Warga kampung akan datang berkala. Selamat jaga loket!',
    kind: 'host'
  });
  addChatMessage({ user: 'Amel', text: HOST_PHRASES.greeting_start, kind: 'host' });
  audioQueue.enqueue({
    kind: 'greeting', profile: 'amel', priority: 90,
    text: HOST_PHRASES.greeting_start, voiceId: 'greeting_start',
    onStart: () => engine.startKeeperSpeaking(),
    onEnd: () => engine.stopKeeperSpeaking()
  });

  startDestRotation(); // v1.7.3 rotasi perkenalan enam tujuan di awal live

  // Suasana stasiun ramai berkala (ringan & hemat baterai untuk Android)
  setInterval(() => {
    if (document.hidden || !gameState.settings.stationAtmosphere) return;
    if (gameState.settings.sfx) {
      sound.playCrowdMurmur();
    }
  }, 14000);

  setInterval(() => {
    if (document.hidden || !gameState.settings.stationAtmosphere || !gameState.settings.voiceEnabled) return;
    if (audioQueue.getQueueSize() > 0) return;
    const vid = Math.random() < 0.5 ? 'ann_1' : 'ann_2';
    audioQueue.enqueue({
      kind: 'announcement', profile: 'announcer', priority: 30,
      preChime: true, text: HOST_PHRASES[vid], voiceId: vid
    });
  }, 55000);

  setInterval(() => { // v1.7 istirahat gorengan berkala
    if (!document.hidden && gameState.settings.stationAtmosphere) engine.startGorenganBreak(true);
  }, 150000);

  let lastTick = performance.now();
  const simTick = () => {
    const now = performance.now();
    const dt = Math.min(0.5, (now - lastTick) / 1000);
    lastTick = now;
    liveSim.setRealLiveConnected(isLiveMode(gameMode) && liveState.status === 'CONNECTED');
    liveSim.update(dt, {
      stationLevel: gameState.stationLevel,
      queueCount: engine.getQueueCount()
    });
    setTimeout(simTick, 250);
  };
  simTick();
});

els.btnAccept.addEventListener('click', () => {
  sound.unlock();
  const front = engine.getFrontPassenger();
  engine.resolveDecision('ACCEPT', front?.req?.aiResult?.decision === 'ACCEPT' ? front.req.aiResult : null);
});

els.btnReject.addEventListener('click', () => {
  sound.unlock();
  const front = engine.getFrontPassenger();
  engine.resolveDecision('REJECT', front?.req?.aiResult?.decision === 'REJECT' ? front.req.aiResult : null);
});

els.btnMission.addEventListener('click', () => {
  sound.unlock();
  const front = engine.getFrontPassenger();
  engine.resolveDecision('MISSION', front?.req?.aiResult?.decision === 'MISSION' ? front.req.aiResult : null);
});

els.btnActionHorn.addEventListener('click', () => {
  sound.unlock();
  engine.triggerBellOrHorn();
});

els.btnResetCam.addEventListener('click', () => {
  engine.resetCamera();
});

// v1.7 pegawai bersantai + gorengan, papan tugas pegawai
els.btnGorengan.addEventListener('click', () => {
  sound.unlock();
  engine.startGorenganBreak();
});
els.btnOpenTugas.addEventListener('click', () => {
  els.tugasStatus.textContent = engine.gorenganTimer > 0
    ? '🍤 Sedang istirahat gorengan bersama. Santai dulu!'
    : 'Semua pegawai siap bertugas di posnya masing-masing.';
  openModal(els.tugasModal);
});

els.customChatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  sound.unlock();
  const txt = els.customChatInput.value.trim();
  if (!txt) return;
  els.customChatInput.value = '';
  sound.playPop();
  registerCommentSpam('Penonton');
  liveSim.injectCustomComment(txt);
  engine.notifyCustomChatSent();
});

els.btnAudio.addEventListener('click', () => {
  sound.unlock();
  gameState.settings.sfx = !gameState.settings.sfx;
  sound.setSfxEnabled(gameState.settings.sfx);
  if (gameState.settings.sfx) sound.playPop();
  refreshHUD();
  saveGameState(gameState);
});

els.btnOpenBuild.addEventListener('click', () => openModal(els.buildModal));
els.btnTopLevel.addEventListener('click', () => openModal(els.buildModal));
els.btnOpenMissions.addEventListener('click', () => openModal(els.missionsModal));
els.activeMissionPill.addEventListener('click', () => openModal(els.missionsModal));
els.btnSettings.addEventListener('click', () => openModal(els.settingsModal));
els.btnOpenLive.addEventListener('click', () => openModal(els.settingsModal));
els.btnLiveBadge.addEventListener('click', () => openModal(els.settingsModal));

document.querySelectorAll('[data-close]').forEach((el) => {
  el.addEventListener('click', () => {
    const targetId = el.getAttribute('data-close');
    const modal = document.getElementById(targetId);
    if (modal) closeModal(modal);
  });
});

// Pengaturan alamat server LIVE (v1.4.2: Cloudflare wss:// atau lokal)
function refreshServerUrlUI() {
  const saved = wsClient.getServerUrl();
  if (els.inputServerUrl) els.inputServerUrl.value = saved;
  if (els.serverUrlHint) {
    els.serverUrlHint.textContent = saved
      ? `Server aktif: ${saved}`
      : 'Bawaan HP: wss://sobuljou-webhook.garaboxker.workers.dev/ws (TikFinity, tanpa PC).';
  }
}
refreshServerUrlUI();

els.btnSaveServer?.addEventListener('click', () => {
  sound.unlock();
  if (!isLiveMode(gameMode)) { showToast('🎮 Mode offline: ganti ke Mode Live dulu di pengaturan', 'warn'); return; }
  const saved = wsClient.setServerUrl(els.inputServerUrl.value);
  if (saved === null) {
    showToast('⚠️ Alamat server tidak valid. Contoh: wss://sobuljou-live.namakamu.workers.dev/ws', 'warn');
    return;
  }
  refreshServerUrlUI();
  showToast(`🌐 Menghubungkan ke ${saved || 'wss://sobuljou-webhook.garaboxker.workers.dev/ws'}`, 'info');
});

els.btnLocalServer?.addEventListener('click', () => {
  sound.unlock();
  if (!isLiveMode(gameMode)) { showToast('🎮 Mode offline: ganti ke Mode Live dulu di pengaturan', 'warn'); return; }
  wsClient.setServerUrl('');
  refreshServerUrlUI();
  showToast('🌐 Server bawaan TikFinity wss://sobuljou-webhook.garaboxker.workers.dev/ws', 'info');
});

// Pengaturan Koneksi TikTok LIVE
els.inputTiktokUsername.addEventListener('input', (e) => {
  gameState.settings.tiktokUsername = e.target.value;
  saveGameState(gameState);
});

// v1.6 AudioContext bisa suspended tiba-tiba di HP: resume tiap interaksi
document.addEventListener('pointerdown', () => sound.unlock(), { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) sound.unlock(); });

els.btnConnectLive.addEventListener('click', () => {
  sound.unlock();
  if (!isLiveMode(gameMode)) { showToast('🎮 Mode offline: ganti ke Mode Live dulu di pengaturan', 'warn'); return; }
  // cukup username yang live: terima @username, username polos, atau link TikTok.
  let rawUser = els.inputTiktokUsername.value.trim();
  const urlMatch = rawUser.match(/tiktok\.com\/@([a-zA-Z0-9._]+)/i);
  if (urlMatch) rawUser = urlMatch[1];
  rawUser = rawUser.replace(/^@+/, '').trim();
  if (!rawUser) { showToast('Isi username TikTok yang sedang LIVE dulu ya', 'warn'); return; }
  if (!/^[a-zA-Z0-9._]{2,24}$/.test(rawUser)) {
    showToast('Username tidak valid, contoh: melys289', 'warn'); return;
  }
  els.inputTiktokUsername.value = rawUser;
  gameState.settings.tiktokUsername = rawUser;
  saveGameState(gameState);
  liveState.username = rawUser;
  liveState.status = 'CONNECTING';
  liveState.statusDetail = `Menghubungkan ke LIVE @${rawUser}...`;
  updateLiveStatusUI();
  // Tombol selalu bisa ditekan ulang untuk ganti akun tanpa restart:
  // connect_tiktok baru menggantikan koneksi username lama di agen.
  wsClient.connectTikTok(rawUser);
  if (!liveState.wsConnected) {
    liveState.statusDetail = `Menunggu jembatan LIVE tersambung untuk @${rawUser.replace(/^@/, '')}... (belum tersambung)`;
    updateLiveStatusUI();
    showToast('⏳ Username tersimpan, menghubungkan jembatan LIVE...', 'info');
  }
});

els.btnDisconnectLive.addEventListener('click', () => {
  wsClient.disconnectTikTok();
});

// Pengaturan Auto Mode, AI, Voice, Volume, Kecepatan, Gift
els.toggleAutoMode.addEventListener('change', (e) => {
  gameState.settings.autoMode = e.target.checked;
  syncBackendConfig();
  saveGameState(gameState);
  updateFrontPassengerUI(engine.getFrontPassenger()?.req || null);
  showToast(`Auto Mode: ${e.target.checked ? 'ON' : 'OFF'}`, 'info');
});

els.toggleAi.addEventListener('change', (e) => {
  gameState.settings.aiEnabled = e.target.checked;
  syncBackendConfig();
  saveGameState(gameState);
});

els.toggleVoice.addEventListener('change', (e) => {
  gameState.settings.voiceEnabled = e.target.checked;
  sound.setVoiceEnabled(e.target.checked);
  audioQueue.setEnabled(e.target.checked);
  syncBackendConfig();
  saveGameState(gameState);
});

els.toggleCommentReader.addEventListener('change', (e) => {
  gameState.settings.commentReaderEnabled = e.target.checked;
  syncBackendConfig();
  saveGameState(gameState);
});

els.toggleStationAtmosphere.addEventListener('change', (e) => {
  gameState.settings.stationAtmosphere = e.target.checked;
  saveGameState(gameState);
});

els.btnTestAnnouncement.addEventListener('click', () => {
  sound.unlock();
  audioQueue.enqueue({
    kind: 'announcement', profile: 'announcer', priority: 85,
    preChime: true, text: HOST_PHRASES.ann_test, voiceId: 'ann_test'
  });
  showToast('📢 Pengumuman stasiun dimasukkan ke antrean suara', 'info');
});

els.sliderVolume.addEventListener('input', (e) => {
  const v = Number(e.target.value);
  gameState.settings.volume = v;
  els.valVolume.textContent = `${v}%`;
  sound.setVolume(v);
  saveGameState(gameState);
});

els.sliderSpeed.addEventListener('input', (e) => {
  const tenths = Number(e.target.value);
  const ms = tenths * 100;
  gameState.settings.serviceSpeedMs = ms;
  els.valSpeed.textContent = `${(ms / 1000).toFixed(1)} dtk`;
  syncBackendConfig();
  saveGameState(gameState);
});

els.inputGiftRate.addEventListener('change', (e) => {
  gameState.settings.giftRatePerDiamond = Math.max(1, Number(e.target.value || 100));
  saveGameState(gameState);
});

els.inputGiftFacility.addEventListener('change', (e) => {
  gameState.settings.giftFacilityDiamonds = Math.max(1, Number(e.target.value || 30));
  saveGameState(gameState);
});

els.inputGiftTrain.addEventListener('change', (e) => {
  gameState.settings.giftSpecialTrainDiamonds = Math.max(1, Number(e.target.value || 100));
  saveGameState(gameState);
});

// Pengaturan Grafis & Audio
els.selectQuality.addEventListener('change', (e) => {
  engine.applyQuality(e.target.value);
  saveGameState(gameState);
  showToast(`Grafis diubah ke: ${e.target.value.toUpperCase()}`, 'info');
});

els.toggleSfx.addEventListener('change', (e) => {
  gameState.settings.sfx = e.target.checked;
  sound.setSfxEnabled(e.target.checked);
  refreshHUD();
  saveGameState(gameState);
});

els.toggleAutoChat.addEventListener('change', (e) => {
  gameState.settings.autoChat = e.target.checked;
  liveSim.setAutoChat(e.target.checked && (!isLiveMode(gameMode) || liveState.status !== 'CONNECTED'));
  saveGameState(gameState);
});

els.btnSaveNow.addEventListener('click', () => {
  saveGameState(gameState);
  sound.playCash();
  showToast('💾 Progres berhasil disimpan!', 'money');
});

function renderResidentsList() {
  const list = gameState.residents || [];
  if (els.residentsCount) els.residentsCount.textContent = String(list.length);
  if (!els.residentsList) return;
  els.residentsList.innerHTML = list.length ? '' : '<div class="setting-desc">Belum ada warga. Layani penumpang live agar menetap di desa.</div>';
  for (const r of [...list].reverse()) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;align-items:center;justify-content:space-between;padding:4px 0';
    const label = document.createElement('span');
    label.textContent = `${r.pinned ? '📌 ' : ''}${r.handle} · ${r.spotLabel || 'desa'}`;
    const pin = document.createElement('button'); pin.className = 'btn-secondary'; pin.textContent = r.pinned ? 'Lepas Pin' : 'Pin';
    pin.onclick = () => { engine.togglePinResident(r.handle); saveGameState(gameState); renderResidentsList(); };
    const del = document.createElement('button'); del.className = 'btn-danger'; del.textContent = 'Hapus';
    del.onclick = () => { engine.deleteResident(r.handle); saveGameState(gameState); renderResidentsList(); };
    const btns = document.createElement('span'); btns.append(pin, del);
    row.append(label, btns); els.residentsList.append(row);
  }
}
renderResidentsList();
setInterval(renderResidentsList, 5000);

els.btnResetResidents?.addEventListener('click', () => {
  if (!confirm('Hapus semua warga Sobuljou yang menetap? Progres stasiun tetap aman.')) return;
  engine.clearResidents();
  saveGameState(gameState);
  renderResidentsList();
  showToast('🏡 Warga Sobuljou dihapus, desa kembali sepi', 'info');
});

els.btnResetSave.addEventListener('click', () => {
  if (!confirm('Yakin reset progres kembali ke Tanah Kosong (Lv.0) dan Rp 0?')) return;
  clearGameState();
  const fresh = getDefaultState();
  Object.keys(gameState).forEach((k) => delete gameState[k]);
  Object.assign(gameState, fresh);
  engine.clearResidents();
  engine.rebuildStation(false);
  engine.applyQuality(gameState.settings.quality);
  sound.setSfxEnabled(gameState.settings.sfx);
  sound.setTtsEnabled(true); // v1.7 TTS id-ID selalu aktif, fallback suara Amel/Inoo tidak boleh diam
  sound.setVoiceEnabled(gameState.settings.voiceEnabled);
  audioQueue.setEnabled(gameState.settings.voiceEnabled);
  sound.setVolume(gameState.settings.volume);
  liveSim.setAutoChat(gameState.settings.autoChat && (!isLiveMode(gameMode) || liveState.status !== 'CONNECTED'));
  syncBackendConfig();
  refreshHUD();
  closeModal(els.settingsModal);
  showToast('🌱 Reset selesai! Kembali ke Tanah Kosong Rp 0', 'info');
});

// Auto-save berkala setiap 15 detik
setInterval(() => {
  saveGameState(gameState);
}, 15000);

// Render frame awal di belakang overlay start
engine.start();
refreshHUD();
