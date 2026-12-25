import { STATION_LEVELS, FEATURED_DESTINATIONS, formatRupiah, parseDestinationFromComment, ticketAnnouncement } from './data/gameData.js';
import { AudioQueueManager } from './audio/audioQueue.js';
import { answerComment, HOST_PHRASES } from './audio/hostBrain.js';
import { SoundEngine } from './audio/soundEngine.js';
import { GameEngine } from './game/GameEngine.js';
import { LiveSimulator } from './systems/liveSimulator.js';
import { LiveWsClient } from './systems/liveWsClient.js';
import {
  clearGameState,
  getDefaultState,
  loadGameState,
  saveGameState
} from './systems/saveManager.js';

const { state: initialState, hasExistingSave } = loadGameState();
let gameState = initialState;

// Mode overlay web (Browser Source OBS / aplikasi streaming Android)
const __params = new URLSearchParams(location.search);
const __overlay = __params.get('overlay') === '1';
if (__overlay) {
  gameState.settings.autoMode = __params.get('auto') !== '0';
  if (__params.get('sim') === '0') gameState.settings.autoChat = false;
  const __server = __params.get('server');
  try { if (__server) localStorage.setItem('dodo_ws_url', __server); } catch (_) {}
}
window.__sobuljouParams = __params;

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
let destBoardCollapsed = localStorage.getItem('sobuljou_dest_board_collapsed') === '1';
function applyDestBoardCollapsed() {
  els.destBoard.classList.toggle('collapsed', destBoardCollapsed);
  els.destBoardToggle.setAttribute('aria-expanded', String(!destBoardCollapsed));
  els.destBoardToggle.title = destBoardCollapsed ? 'Buka papan tujuan' : 'Kecilkan papan tujuan';
  els.destBoardToggleIcon.textContent = destBoardCollapsed ? '➕ Buka' : '➖ Kecilkan';
}
els.destBoardToggle.addEventListener('click', () => {
  destBoardCollapsed = !destBoardCollapsed;
  localStorage.setItem('sobuljou_dest_board_collapsed', destBoardCollapsed ? '1' : '0');
  applyDestBoardCollapsed();
});
function renderDestBoard() {
  const activeDest = FEATURED_DESTINATIONS.find((d) => d.id === activeDestId);
  els.destBoardActiveMini.textContent = activeDest
    ? `⭐ ${activeDest.name} Rp${activeDest.baseFare.toLocaleString('id-ID')}` : '';
  els.destBoardRows.innerHTML = FEATURED_DESTINATIONS.map((d) => `
    <div class="dest-row${d.id === activeDestId ? ' active' : ''}" data-dest="${d.id}">
      <span class="dest-row-main"><span class="dest-name">${d.name}</span>
      <span class="dest-price">Rp${d.baseFare.toLocaleString('id-ID')}</span></span>
      <span class="dest-trait">${d.trait}</span>
    </div>`).join('');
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
let lastInooChatKey = '';
let lastInooChatAt = 0;
function showInooReading(user, text) {
  // v1.6 maks 2 bubble: bubble Amel lama disembunyikan saat Inoo membaca
  els.keeperBubble.classList.add('hidden');
  els.inooBubble.classList.remove('hidden');
  // v1.6 jaring pengaman: bubble Inoo tidak basi tertinggal >9 detik
  clearTimeout(inooBubbleTimer);
  inooBubbleTimer = setTimeout(() => els.inooBubble.classList.add('hidden'), 9000);
  els.inooText.textContent = `"${user}: ${text}"`;
  clearTimeout(inooBubbleTimer);
  const key = `${user}:${text}`;
  if (key !== lastInooChatKey || Date.now() - lastInooChatAt > 25000) {
    lastInooChatKey = key;
    lastInooChatAt = Date.now();
    addChatMessage({ user: 'Inoo Chan', text: user === 'Inoo Chan' ? text : `membacakan komentar ${user}: "${text}"`, kind: 'host' });
  }
}
function hideInooReading(delayMs = 350) { // v1.6 cepat hilang setelah selesai membaca
  clearTimeout(inooBubbleTimer);
  inooBubbleTimer = setTimeout(() => els.inooBubble.classList.add('hidden'), delayMs);
}

let lastHostAnswerAt = 0;
function hostAnswerComment(user, text, kind) {
  if (!(gameState.settings.commentReaderEnabled ?? true)) return;
  if (kind === 'gift') return; // v1.6.2 jawaban Amel urgent, tidak ditolak antrean
  const ans = answerComment({
    username: user, text,
    stationLevel: gameState.stationLevel, money: gameState.money
  });
  if (!ans) return;
  const now = Date.now();
  const cooldown = /\?/.test(text) ? 4000 : 12000;
  if (now - lastHostAnswerAt < cooldown) return;
  lastHostAnswerAt = now;
  // v1.6.2 alur sigap: Inoo membaca cuplikan singkat maks ~1,1 detik,
  // jawaban Amel priority 94 langsung antre sejak komentar masuk.
  showInooReading(user, text);
  addChatMessage({ user: 'Amel', text: ans.text, kind: 'host' });
  showKeeperBubble({ text: ans.text, tag: 'JAWABAN AMEL', tagClass: 'tag-mission' });
  const excerpt = text.length > 28 ? `${text.slice(0, 28)}…` : text;
  const readingQueued = audioQueue.enqueue({
    kind: 'inoo_read', profile: 'inoo', priority: 96,
    maxDurationMs: 950, gapAfterMs: 80,
    text: excerpt,
    dedupKey: `inoo_read:${user}:${text}`,
    dedupWindowMs: 25000,
    onStart: () => engine.startInooReading(),
    onEnd: () => { engine.stopInooReading(); hideInooReading(); }
  });
  if (!readingQueued) {
    engine.startInooReading();
    setTimeout(() => { engine.stopInooReading(); hideInooReading(); }, 900);
  }
  audioQueue.enqueue({
    kind: 'host_answer', profile: 'amel', priority: 94,
    text: ans.text, segments: ans.segments,
    onStart: () => engine.startKeeperSpeaking(),
    onEnd: () => engine.stopKeeperSpeaking()
  });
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
  const isRealLive = liveState.status === 'CONNECTED';
  const displayedViewers = isRealLive ? liveState.viewers : gameState.viewers;

  els.viewerCount.textContent = `👁️ ${Number(displayedViewers || 0).toLocaleString('id-ID')}`;
  els.topLiveTag.innerHTML = isRealLive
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

  els.wsBridgeBadge.textContent = liveState.wsConnected ? 'WS: Terhubung' : 'WS: Terputus';
  els.wsBridgeBadge.className = `ws-badge ${liveState.wsConnected ? 'ws-ok' : ''}`;

  els.liveStatusBadge.textContent = liveState.status;
  els.liveStatusBadge.className = `status-pill ${getStatusCssClass(liveState.status)}`;
  els.liveStatusDetail.textContent = liveState.statusDetail || '-';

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
  els.likeCount.textContent = `❤️ ${gameState.likes.toLocaleString('id-ID')}`;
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
        : `${autoTag} • Menunggu komentar penumpang...`;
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
  // v1.6 maks 2 bubble: Inoo langsung hilang saat Amel menjawab
  clearTimeout(inooBubbleTimer);
  els.inooBubble.classList.add('hidden');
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
  }, bigSubtitle ? 5200 : 3600); // v1.7.3 subtitle tiket besar tampil lebih lama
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
    switch (msg.type) {
      case 'init_state': {
        const live = msg.payload?.live || {};
        liveState = {
          ...liveState,
          ...live,
          capabilities: msg.payload?.capabilities || liveState.capabilities
        };
        liveSim.setAutoChat(gameState.settings.autoChat && liveState.status !== 'CONNECTED');
        refreshHUD();
        break;
      }

      case 'live_status': {
        const prevStatus = liveState.status;
        liveState = { ...liveState, ...msg.payload };
        const isConnected = liveState.status === 'CONNECTED';
        liveSim.setAutoChat(gameState.settings.autoChat && !isConnected);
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
          text: `mengirim ${g.giftName} x${g.repeatCount} (${g.totalDiamonds} 💎)!`,
          kind: 'gift'
        });

        els.giftIcon.textContent = '🎁';
        els.giftSender.textContent = `${g.sender} kirim ${g.giftName} x${g.repeatCount}!`;
        els.giftReward.textContent = `+${formatRupiah(reward)}`;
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

      case 'tiktok_viewers': {
        if (typeof msg.payload?.viewers === 'number') {
          liveState.viewers = msg.payload.viewers;
          updateLiveStatusUI();
        }
        break;
      }

      case 'tiktok_like': {
        gameState.likes += Number(msg.payload?.count || 1);
        spawnHeart();
        refreshHUD();
        break;
      }

      default:
        break;
    }
  }
});

window.__sobuljouFeed = (msg) => wsClient.onServerMessage(msg);
window.__sobuljouWsClient = wsClient;

function syncBackendConfig() {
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
    } else if (event === 'trainDeparted') {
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
  onChatMessage: (msg) => {
    addChatMessage(msg);
  },
  onPassengerRequest: (req, prioritize) => {
    const commentId = `sim_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const enrichedReq = { ...req, commentId };
    engine.enqueuePassenger(enrichedReq, prioritize);
    updateFrontPassengerUI(engine.getFrontPassenger()?.req || null);

    // Jika Auto Mode atau AI aktif, minta backend memproses komentar simulasi/custom ini!
    if ((gameState.settings.autoMode || gameState.settings.aiEnabled) && liveState.wsConnected) {
      wsClient.requestAiReply({
        id: commentId,
        username: req.handle,
        comment: req.text
      });
    }
  },
  onGiftReceived: ({ sender, giftName, icon, reward }) => {
    gameState.money += reward;
    gameState.likes += 40;
    sound.playGift();

    els.giftIcon.textContent = icon;
    els.giftSender.textContent = `${sender} mengirim ${giftName}!`;
    els.giftReward.textContent = `+${formatRupiah(reward)}`;
    els.giftBanner.classList.remove('hidden');

    clearTimeout(giftBannerTimer);
    giftBannerTimer = setTimeout(() => {
      els.giftBanner.classList.add('hidden');
    }, 3800);

    refreshHUD();
    saveGameState(gameState);
  },
  onViewerUpdate: (deltaV, deltaLikes) => {
    gameState.viewers = Math.max(45, gameState.viewers + deltaV);
    gameState.likes += deltaLikes;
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

// Event Listeners
els.btnStartGame.addEventListener('click', () => {
  sound.unlock();
  sound.playBell();
  els.startOverlay.classList.add('hidden');
  els.hud.classList.remove('hidden');

  wsClient.connect();
  engine.start();
  refreshHUD();
  addChatMessage({
    user: 'Sistem LIVE',
    text: 'Siaran dimulai! Hubungkan username TikTok di menu LIVE atau mainkan mode simulasi!',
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
      : 'Kosong = server lokal ws://127.0.0.1:8080. Isi alamat Cloudflare (wss://…workers.dev/ws) agar LIVE jalan dari HP.';
  }
}
refreshServerUrlUI();

els.btnSaveServer?.addEventListener('click', () => {
  sound.unlock();
  const saved = wsClient.setServerUrl(els.inputServerUrl.value);
  if (saved === null) {
    showToast('⚠️ Alamat server tidak valid. Contoh: wss://sobuljou-live.namakamu.workers.dev/ws', 'warn');
    return;
  }
  refreshServerUrlUI();
  showToast(saved ? `🌐 Menghubungkan ke ${saved}` : '🏠 Kembali ke server lokal ws://127.0.0.1:8080', 'info');
});

els.btnLocalServer?.addEventListener('click', () => {
  sound.unlock();
  wsClient.setServerUrl('');
  refreshServerUrlUI();
  showToast('🏠 Server lokal ws://127.0.0.1:8080', 'info');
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
  const rawUser = els.inputTiktokUsername.value.trim();
  gameState.settings.tiktokUsername = rawUser;
  saveGameState(gameState);

  // v1.6 cukup username yang live: connect_tiktok diantrekan dan otomatis
  // terkirim begitu jembatan/backend tersambung, tanpa kolom alamat server.
  if (!rawUser) { showToast('Isi username TikTok yang sedang LIVE dulu ya', 'warn'); return; }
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
  liveSim.setAutoChat(e.target.checked && liveState.status !== 'CONNECTED');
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
  liveSim.setAutoChat(gameState.settings.autoChat && liveState.status !== 'CONNECTED');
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
