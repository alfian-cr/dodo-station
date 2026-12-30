import assert from 'assert';
import fs from 'fs';
import WebSocket from 'ws';
import { EventType } from 'piratetok-live-js';

import {
  LIVE_STATUS,
  TikTokConnectorService,
  normalizeAndValidateUsername
} from '../server/tiktokConnector.js';
import { AIService } from '../server/aiService.js';
import { VoiceService } from '../server/voiceService.js';
import { startServer } from '../server.js';
import { getDefaultState } from '../src/systems/saveManager.js';
import { STATION_LEVELS, parseDestinationFromComment, DESTINATIONS, FEATURED_DESTINATIONS, ticketAnnouncement } from '../src/data/gameData.js';
import { answerComment, HOST_PHRASES } from '../src/audio/hostBrain.js';
import { generateKeeperResponse, shortenKeeperReply, DESTINATIONS as DESTS } from '../src/data/gameData.js';
import { VOICE_TEXTS, voiceIdForText } from '../src/audio/voiceManifest.js';
import { AudioQueueManager } from '../src/audio/audioQueue.js';

async function run() {
  console.log('1. Verifikasi DOM IDs antara index.html & src/main.js...');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const mainJs = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const idsInMain = [...mainJs.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);
  const missingIds = idsInMain.filter((id) => !html.includes(`id="${id}"`));
  assert.strictEqual(missingIds.length, 0, `ID hilang di index.html: ${missingIds.join(', ')}`);
  console.log(`   OK (${idsInMain.length} ID cocok)`);

  console.log('2. Verifikasi validasi username TikTok...');
  assert.strictEqual(normalizeAndValidateUsername('@budi_gaming').valid, true);
  assert.strictEqual(normalizeAndValidateUsername('@budi_gaming').username, 'budi_gaming');
  assert.strictEqual(normalizeAndValidateUsername('').valid, false);
  assert.strictEqual(normalizeAndValidateUsername('https://tiktok.com/@budi/live').valid, true);
  assert.strictEqual(normalizeAndValidateUsername('https://tiktok.com/@budi/live').username, 'budi');
  assert.strictEqual(normalizeAndValidateUsername('user invalid!').valid, false);
  console.log('   OK');

  console.log('3. Verifikasi deteksi status offline (TIDAK BOLEH fake CONNECTED), error & reconnect...');
  const offlineErr = new Error('not live'); offlineErr.name = 'HostNotOnlineError';
  const svcOffline = new TikTokConnectorService({
    pollIntervalMs: 60000,
    checkOnline: async () => { throw offlineErr; }
  });
  await svcOffline.connectUsername('@akun_offline');
  assert.strictEqual(svcOffline.status, LIVE_STATUS.WAITING_FOR_LIVE);
  assert.ok(!svcOffline.statusDetail.includes('401'), 'tidak boleh ada Sign Error 401 lagi');
  await svcOffline.disconnectUser();
  assert.strictEqual(svcOffline.status, LIVE_STATUS.DISCONNECTED);

  const notFoundErr = new Error('not found'); notFoundErr.name = 'UserNotFoundError';
  const svcError = new TikTokConnectorService({
    pollIntervalMs: 60000,
    checkOnline: async () => { throw notFoundErr; }
  });
  await svcError.connectUsername('@akun_error');
  assert.strictEqual(svcError.status, LIVE_STATUS.ERROR);
  assert.ok(svcError.statusDetail.includes('tidak ditemukan'));
  await svcError.disconnectUser();
  console.log('   OK');

  console.log('4. Verifikasi deduplikasi komentar & event gift TikTok...');
  const { EventEmitter } = await import('events');
  const fakeConn = new EventEmitter();
  fakeConn.connect = async () => '999888';
  fakeConn.disconnect = () => {};

  const svcLive = new TikTokConnectorService({
    pollIntervalMs: 60000,
    checkOnline: async () => ({ roomId: '999888' }),
    createClient: () => fakeConn
  });

  const chats = [];
  const gifts = [];
  svcLive.on('chat', (c) => chats.push(c));
  svcLive.on('gift', (g) => gifts.push(g));

  await svcLive.connectUsername('@streamer_aktif');
  assert.strictEqual(svcLive.status, LIVE_STATUS.CONNECTED);

  // Kirim komentar sama dengan msgId sama -> harus terdeduplikasi
  fakeConn.emit(EventType.chat, {
    common: { msgId: 'msg-1' },
    user: { uniqueId: 'budi' },
    content: 'Saya mau ke Jepang.'
  });
  fakeConn.emit(EventType.chat, {
    common: { msgId: 'msg-1' },
    user: { uniqueId: 'budi' },
    content: 'Saya mau ke Jepang.'
  });
  assert.strictEqual(chats.length, 1);
  assert.strictEqual(chats[0].username, '@budi');

  // Gift streak (repeatEnd: 0) ditahan, baru diproses saat repeatEnd: 1
  fakeConn.emit(EventType.gift, {
    common: { msgId: 'g-1' },
    user: { uniqueId: 'sultan' },
    giftId: 5655,
    repeatCount: 2,
    repeatEnd: 0,
    giftDetails: { giftName: 'Rose', diamondCount: 1, giftType: 1 }
  });
  assert.strictEqual(gifts.length, 0);

  fakeConn.emit(EventType.gift, {
    common: { msgId: 'g-2' },
    user: { uniqueId: 'sultan' },
    giftId: 5655,
    repeatCount: 5,
    repeatEnd: 1,
    giftDetails: { giftName: 'Rose', diamondCount: 1, giftType: 1 }
  });
  assert.strictEqual(gifts.length, 1);
  assert.strictEqual(gifts[0].totalDiamonds, 5);
  assert.strictEqual(gifts[0].giftName, 'Rose');

  // Simulasi putus mendadak -> harus RECONNECTING
  fakeConn.emit(EventType.disconnected);
  assert.strictEqual(svcLive.status, LIVE_STATUS.RECONNECTING);
  await svcLive.disconnectUser();
  console.log('   OK');

  console.log('5. Verifikasi AI Service anti-repeat & Gemini mock...');
  const ai = new AIService();
  const r1 = await ai.generateTicketDecision({
    username: '@budi',
    comment: 'Saya mau ke Jepang.',
    stationLevel: 0,
    aiEnabled: false
  });
  const r2 = await ai.generateTicketDecision({
    username: '@budi',
    comment: 'Saya mau ke Jepang.',
    stationLevel: 0,
    aiEnabled: false
  });
  assert.ok(['ACCEPT', 'REJECT', 'MISSION'].includes(r1.decision));
  assert.notStrictEqual(r1.reply, r2.reply, 'AI tidak boleh mengulang kalimat berturut-turut');
  console.log('   OK (r1:', r1.reply, ')');

  console.log('6. Verifikasi Voice Service fallback & pengaturan default...');
  const voice = new VoiceService();
  const vRes = await voice.synthesize('Tes suara Amel');
  assert.strictEqual(typeof vRes.ok, 'boolean');
  const defState = getDefaultState();
  assert.strictEqual(defState.settings.giftRatePerDiamond, 100);
  assert.strictEqual(defState.settings.autoMode, true);
  assert.strictEqual(STATION_LEVELS.length, 8);
  assert.strictEqual(parseDestinationFromComment('Saya mau ke Jepang').destination.name, 'Desa Salju Abadi');
  console.log('   OK');

  console.log('7. Verifikasi End-to-End HTTP + WebSocket Server + Keamanan .env...');
  const srv = startServer(0);
  await new Promise((resolve) => srv.httpServer.once('listening', resolve));
  const port = srv.httpServer.address().port;

  // Pastikan .env dan /server/ diblokir HTTP (403)
  const envResp = await fetch(`http://127.0.0.1:${port}/.env`);
  assert.strictEqual(envResp.status, 403, '.env wajib diblokir dari HTTP!');
  const srvResp = await fetch(`http://127.0.0.1:${port}/server/aiService.js`);
  assert.strictEqual(srvResp.status, 403, '/server/ wajib diblokir dari HTTP!');
  const indexResp = await fetch(`http://127.0.0.1:${port}/`);
  assert.strictEqual(indexResp.status, 200);

  // Koneksi WebSocket nyata
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const messages = [];
  ws.on('message', (raw) => {
    messages.push(JSON.parse(raw.toString()));
  });

  await new Promise((resolve, reject) => {
    ws.on('open', resolve);
    ws.on('error', reject);
  });

  await new Promise((r) => setTimeout(r, 150));
  const initMsg = messages.find((m) => m.type === 'init_state');
  assert.ok(initMsg, 'Harus menerima init_state');
  assert.strictEqual(initMsg.payload.live.status, LIVE_STATUS.DISCONNECTED);

  // Uji request AI reply via WebSocket
  ws.send(
    JSON.stringify({
      type: 'request_ai_reply',
      payload: { id: 't-1', username: '@budi', comment: 'Saya mau ke Jepang.' }
    })
  );

  // Uji validasi username invalid via WebSocket
  ws.send(JSON.stringify({ type: 'connect_tiktok', username: 'user invalid!' }));

  await new Promise((r) => setTimeout(r, 400));
  const aiMsg = messages.find((m) => m.type === 'ai_decision_ready');
  assert.ok(aiMsg && aiMsg.payload.reply, 'Harus menerima ai_decision_ready via WebSocket');

  const errStatus = messages.find((m) => m.type === 'live_status' && m.payload.status === LIVE_STATUS.ERROR);
  assert.ok(errStatus, 'Username invalid harus memicu status ERROR');

  ws.close();
  await srv.tiktokConnector.disconnectUser();
  srv.wss.close();
  srv.httpServer.close();
  console.log('   OK');
  console.log('8. Verifikasi penjawab host Bahasa Indonesia & manifest suara Amel...');
  const a1 = answerComment({ username: '@budi', text: 'Harga tiket ke Turki berapa?', stationLevel: 2, money: 1000 });
  assert.ok(a1.text.includes('rupiah') && a1.text.length <= 62, `harga singkat: ${a1.text}`); // v1.6.2
  const a2 = answerComment({ username: '@siti', text: 'Assalamualaikum Mas', stationLevel: 0, money: 0 });
  assert.strictEqual(a2.intent, 'salam');
  const a3 = answerComment({ username: '@andi', text: 'Saya mau ke Bandung', stationLevel: 1, money: 0 });
  assert.strictEqual(a3, null); // permintaan tiket ditangani alur penumpang
  const a4 = answerComment({ username: '@x', text: 'Jadwal kereta jam berapa?', stationLevel: 3, money: 0 });
  assert.ok(a4.text.length <= 45, `jadwal singkat: ${a4.text}`); // v1.6.2
  // Semua frasa host & balasan destinasi punya file suara di manifest
  for (const id of Object.keys(HOST_PHRASES)) assert.ok(VOICE_TEXTS[id], `manifest hilang: ${id}`);
  for (const d of DESTINATIONS) {
    for (const t of [...d.acceptReplies, ...d.rejectReplies]) {
      assert.ok(voiceIdForText(t), `balasan tanpa suara Amel: ${t}`);
    }
  }
  assert.strictEqual(getDefaultState().settings.tts, true);
  // v1.4 nama fantasi + alias kota lama + warga menetap
  assert.strictEqual(parseDestinationFromComment('Saya mau ke Bandung').destination.name, 'Lembah Awan');
  assert.strictEqual(parseDestinationFromComment('Tiket ke Turki').destination.name, 'Kota Jamur');
  assert.strictEqual(parseDestinationFromComment('Saya mau ke Lembah Awan').destination.id, 'bandung');
  assert.ok(!Object.values(VOICE_TEXTS).some((x) => /Mas Dodo|Stasiun Dodo|Bandung|Turki/.test(x)), 'frasa lama tersisa');
  assert.deepStrictEqual(getDefaultState().residents, []);
  console.log(`   OK (${Object.keys(VOICE_TEXTS).length} frasa suara Amel)`);

  console.log('9. Verifikasi v1.5.1 ruang loket + alur Inoo membacakan, Amel menjawab...');
  const stationJs = fs.readFileSync(new URL('../src/scene/stationBuilder.js', import.meta.url), 'utf8');
  const engineJs = fs.readFileSync(new URL('../src/game/GameEngine.js', import.meta.url), 'utf8');
  assert.ok(stationJs.includes('buildTicketOffice'), 'ruang loket berdinding harus ada');
  assert.ok(stationJs.includes("makeSignTexture('LOKET'"), 'papan LOKET harus ada');
  assert.ok(engineJs.includes('this.keeper.root.position.set(0, 0, 0.26)'),
    'Amel harus di dalam ruang loket (0,0,0.26), bukan di samping');
  assert.ok(engineJs.includes("kind: 'inoo_read'") && engineJs.includes("profile: 'inoo'"),
    'Inoo harus membacakan komentar tiket');
  assert.ok(mainJs.includes('showInooReading') && mainJs.includes("kind: 'inoo_read'"),
    'alur komentar umum: Inoo membacakan dulu');
  assert.ok(html.includes('id="inoo-bubble"'), 'bubble Inoo harus ada di index.html');
  // Dedup jendela waktu: komentar sama dalam 25 dtk tidak dibacakan ulang,
  // dan onEnd item yang dibuang tetap dipanggil (rantai ke jawaban Amel).
  const fakeSound = { playStationChime() {}, speakPromise: async () => true };
  const q = new AudioQueueManager(fakeSound, { gapMs: 1 });
  q.isPlaying = true; // tahan antrean agar item menunggu
  let chained = false;
  assert.strictEqual(q.enqueue({
    kind: 'inoo_read', profile: 'inoo', text: 'Komentar dari @budi: halo',
    dedupKey: 'inoo_read:@budi:halo', dedupWindowMs: 25000,
    onEnd: () => { chained = true; }
  }), true);
  assert.strictEqual(q.enqueue({
    kind: 'inoo_read', profile: 'inoo', text: 'Komentar dari @budi: halo',
    dedupKey: 'inoo_read:@budi:halo', dedupWindowMs: 25000
  }), false, 'komentar sama dalam jendela dedup tidak dibaca ulang');
  q.clear();
  assert.strictEqual(chained, true, 'onEnd harus terpanggil saat antrean dibersihkan');
  console.log('   OK');

  console.log('10. Verifikasi v1.5.2 catatan Shin: framing, gerbong, scaffold...');
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('flex-wrap: wrap') && css.includes('overflow-wrap: anywhere'),
    'pill HUD + toast harus membungkus, tidak terpotong portrait');
  assert.ok(engineJs.includes('w < h ? 48 : 34') && engineJs.includes('w < h ? 48 : 32'),
    'FOV portrait awal dan resize harus sama-sama 48');
  assert.ok(engineJs.includes("x: -1.3, z: 2.1"), 'Inoo Chan masuk frame portrait');
  assert.ok(engineJs.includes('canvas.width = 512') && engineJs.includes('opts.officer'),
    'label petugas canvas besar + sprite officer');
  assert.ok(stationJs.includes('lowerPanel') && stationJs.includes('upperPanel')
    && !stationJs.includes('const cBody'), 'gerbong berongga, bukan kotak solid');
  assert.ok(stationJs.includes('windowMat.opacity = 0.26'), 'kaca gerbong jernih');
  assert.ok(stationJs.includes('y: 0.34, z: 0.4'), 'kepala penumpang sejajar jendela');
  assert.ok(stationJs.includes('Papan platform scaffold'), 'scaffold berplatform terbaca');
  assert.ok(engineJs.includes('Tukang ${i + 1}'), 'tiga tukang berlabel');
  console.log('   OK');

  console.log('11. Verifikasi v1.6 rekaman gameplay: bubble ringkas, kamera, loket...');
  assert.ok(css.includes('v1.6 ringkas') && css.includes('-webkit-line-clamp: 2'),
    'bubble ringkas 2 baris');
  const mainJs16 = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(mainJs16.includes('replaceChildren()') && mainJs16.includes('commentDisplayMs'),
    'toast maks 1 + bubble Inoo durasi baca v2.1.0');
  assert.ok(engineJs.includes('13, 17, 24') && engineJs.includes('_updateCameraDirector'),
    'kamera depan + sutradara kamera v2.1.0');
  assert.ok(engineJs.includes("x: 4.8, z: -3.7"), 'Shin terlihat di peron');
  assert.ok(engineJs.includes('boardingLong') && engineJs.includes('kursi basi'),
    'failsafe boarding + kursi basi dibersihkan');
  const aq = fs.readFileSync(new URL('../src/audio/audioQueue.js', import.meta.url), 'utf8');
  assert.ok(aq.includes('armWatchdog') && aq.includes('isVoiceActive'),
    'watchdog antrean suara anti macet tanpa memotong suara normal');
  assert.ok(mainJs16.includes('cukup username yang live') && mainJs16.includes("pointerdown"),
    'LIVE username-saja + resume audio tiap interaksi');
  const html16 = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html16.indexOf('input-tiktok-username') < html16.indexOf('input-server-url')
    && html16.includes('server-advanced'), 'username dulu, server lanjutan opsional');
  assert.ok(stationJs.includes('3.05, 1.62') && stationJs.includes('opacity: 0.08'),
    'jendela loket besar + kaca jernih');
  assert.ok(engineJs.includes('setScalar(1.05)'), 'v1.6.1 Amel proporsional di loket, bukan raksasa');
  console.log('   OK');

  console.log('12. Verifikasi v1.6.2 suara Amel sigap, jawaban singkat, hukuman ditolak...');
  // Jawaban singkat 1 kalimat
  for (const d of DESTS) {
    for (const dec of ['ACCEPT', 'REJECT', 'MISSION']) {
      const r = generateKeeperResponse(d, dec, 5);
      assert.ok(r.length <= 62 && (r.match(/[.!?]/g) || []).length === 1,
        `jawaban harus singkat 1 kalimat: ${r}`);
    }
  }
  assert.ok(shortenKeeperReply('Halo Kak ini jawaban panjang sekali. Kalimat kedua tidak perlu dibacakan sama sekali ya.').length <= 70);
  const ansShort = answerComment({ username: 'budi', text: 'halo amel', stationLevel: 3, money: 1000 });
  assert.ok(ansShort.text.length <= 45, `jawaban komentar singkat: ${ansShort.text}`);
  // Timing: antrean sibuk pengumuman panjang + Inoo membaca lama,
  // jawaban Amel urgent harus mulai <= ~1,3 detik dan tidak hilang.
  const starts = [];
  const slowSound = {
    playStationChime() {},
    isVoiceActive: () => true,
    cancelCurrentVoice() { this.cancelled = (this.cancelled || 0) + 1; },
    speakPromise: async (text, profile, onStart) => {
      starts.push({ text, at: Date.now() }); onStart?.();
      await new Promise((r) => setTimeout(r, text.includes('PENGUMUMAN') ? 6000 : 2500));
      return true;
    },
    speakSegmentsPromise: async () => false, // segmen gagal -> fallback TTS wajib
    playVoiceFilePromise: async () => false
  };
  const q2 = new AudioQueueManager(slowSound, { gapMs: 180 });
  q2.enqueue({ kind: 'announcement', profile: 'announcer', priority: 85, text: 'PENGUMUMAN panjang stasiun' });
  await new Promise((r) => setTimeout(r, 50));
  const decisionAt = Date.now();
  q2.enqueue({ kind: 'inoo_read', profile: 'inoo', priority: 96, maxDurationMs: 950, gapAfterMs: 80, text: 'mau ke Lembah Awan kak' });
  q2.enqueue({ kind: 'amel_reply', profile: 'amel', priority: 95, text: 'Siap Kak, tiket Amel stempel ya!' });
  await new Promise((r) => setTimeout(r, 1900));
  const amelStart = starts.find((x) => x.text.startsWith('Siap Kak'));
  assert.ok(amelStart, 'suara Amel tidak boleh hilang');
  const amelDelay = amelStart.at - decisionAt;
  assert.ok(amelDelay <= 1500, `Amel mulai ${amelDelay}ms setelah keputusan, harus <=1500ms`);
  console.log(`   timing Amel mulai ${amelDelay}ms setelah keputusan (antrean sibuk)`);
  // Keputusan beruntun: 5 jawaban Amel semua mulai, tidak ada yang dibuang
  const q3starts = [];
  const fastSound = {
    playStationChime() {}, isVoiceActive: () => false, cancelCurrentVoice() {},
    speakPromise: async (text, profile, onStart) => {
      q3starts.push(text); onStart?.();
      await new Promise((r) => setTimeout(r, 60)); return true;
    }
  };
  const q3 = new AudioQueueManager(fastSound, { gapMs: 10 });
  for (let i = 0; i < 5; i++) {
    q3.enqueue({ kind: 'amel_reply', profile: 'amel', priority: 95, text: `Jawaban Amel ${i}` });
    q3.enqueue({ kind: 'announcement', profile: 'announcer', priority: 30, text: `pengumuman ${i}` });
  }
  await new Promise((r) => setTimeout(r, 1500));
  assert.strictEqual(q3starts.filter((t) => t.startsWith('Jawaban Amel')).length, 5,
    '5 jawaban Amel beruntun semua bersuara');
  // Hukuman ditolak selalu tampil + penumpang menjalani hukuman
  assert.ok(engineJs.includes("p.phase = 'PUNISHED'") && engineJs.includes('attachPunishmentProp'),
    'penumpang ditolak menjalani hukuman lucu');
  assert.ok(engineJs.includes("shin: 'sweep', wulan: 'balloon', inoo: 'lostfound'"),
    'hukuman petugas: Shin menyapu, Wulan badut balon, Inoo koper raksasa');
  assert.ok(engineJs.includes("this.keeper.state = 'shake'"), 'Amel geleng menunjuk papan lain');
  assert.ok(!engineJs.includes('tidak ditimpa animasi reaksi'),
    'reaksi Inoo tidak lagi tertimpa status membaca');
  console.log('   OK');


  console.log('13. Verifikasi v1.7 audit suara, gorengan, papan tugas...');
  const fsx = fs;
  assert.ok(!fsx.existsSync(new URL('../src/audio/geminiCommentReader.js', import.meta.url)),
    'GeminiCommentReader mati harus dihapus');
  const soundJs = fs.readFileSync(new URL('../src/audio/soundEngine.js', import.meta.url), 'utf8');
  assert.ok(!soundJs.includes('animateLipSyncOnly') && !soundJs.includes('visitor_male'),
    'jalur diam + profil visitor mati harus hilang');
  assert.ok(soundJs.includes("profile = 'amel'") && soundJs.includes("SPEECH_PROFILES"),
    'profil suara Amel + Inoo harus ada');
  assert.ok(!html.includes('select-narrator-mode') && !html.includes('toggle-tts'),
    'UI ElevenLabs/TTS mati harus hilang dari APK');
  assert.ok(html.includes('id="btn-gorengan"') && html.includes('id="tugas-modal"')
    && html.includes('Papan Tugas Pegawai'), 'tombol gorengan + papan tugas harus ada');
  for (const role of ['Amel — Penjaga Loket', 'Inoo Chan — Kepala Stasiun', 'Shin — Petugas Sinyal', 'Wulan — Petugas Informasi']) {
    assert.ok(html.includes(role), `papan tugas hilang: ${role}`);
  }
  assert.ok(engineJs.includes('startGorenganBreak') && engineJs.includes("kind: 'gorengan_amel'")
    && engineJs.includes("kind: 'gorengan_inoo'"), 'momen gorengan + suara Amel/Inoo harus ada');
  const charJs = fs.readFileSync(new URL('../src/scene/characterBuilder.js', import.meta.url), 'utf8');
  assert.ok(charJs.includes("case 'snack'") && charJs.includes('attachGorenganProp'),
    'animasi makan gorengan + prop harus ada');
  // Semua file suara manifest ada di disk dan tidak ada file yatim
  const voiceDir = new URL('../assets/voice/', import.meta.url);
  const files = fs.readdirSync(voiceDir).filter((f) => f.endsWith('.mp3'));
  for (const id of Object.keys(VOICE_TEXTS)) {
    assert.ok(files.includes(`${id}.mp3`), `file suara hilang: ${id}.mp3`);
  }
  for (const f of files) {
    assert.ok(VOICE_TEXTS[f.replace('.mp3', '')], `file suara yatim tidak terpakai: ${f}`);
    assert.ok(fs.statSync(new URL(f, voiceDir)).size > 5000, `file suara kosong/rusak: ${f}`);
  }
  console.log(`   OK (${files.length} file suara semua terpakai)`);

  console.log('14. Verifikasi v1.7.1 penumpang dihukum berjalan dibimbing petugas...');
  for (const frag of ['PUNISH_AREAS', "p.phase = 'ESCORT_WAIT'", "p.phase = 'ESCORTED'",
    '_tryStartEscort', '_moveOfficer', "stage: 'fetch'", "o.escort.stage = 'lead'",
    "o.escort.stage = 'watch'", "escort.stage = 'return'",
    'dibimbing ${GUIDE_NAMES[guideRole]}', 'Hukuman: ${punish.label}']) {
    assert.ok(engineJs.includes(frag), `escort hukuman hilang: ${frag}`);
  }
  assert.ok(!engineJs.includes("p.punishTimer = 2.4"), 'hukuman diam di loket harus hilang');
  console.log('   OK');

  console.log('15. Verifikasi v1.7.2 suara Amel file lokal, bukan TTS Google...');
  const brainJs = fs.readFileSync(new URL('../src/audio/hostBrain.js', import.meta.url), 'utf8');
  assert.ok(!brainJs.includes('segments: [{ tts:'), 'jawaban Amel tidak boleh TTS saja');
  assert.ok(brainJs.includes('voiceId: `short_${voiceId}`'), 'hostBrain harus file short_*');
  assert.ok(engineJs.includes('short_accept_') && engineJs.includes("'short_reject'")
    && engineJs.includes("voiceId: 'short_gorengan'"), 'keputusan+gorengan harus file suara Amel');
  assert.ok(soundJs.includes('_logVoice') && soundJs.includes('VOICE_TEXTS[voiceId]'),
    'log jalur suara + guard manifest harus ada');
  for (const id of ['short_accept_bandung','short_reject','short_mission','short_gorengan','short_ans_halo_1']) {
    assert.ok(VOICE_TEXTS[id], `frasa singkat hilang: ${id}`);
  }
  console.log('   OK');

  console.log('16. Verifikasi v1.7.3 papan tujuan, peta mini, rotasi perkenalan (usul Shin)...');
  assert.deepStrictEqual(FEATURED_DESTINATIONS.map((d) => d.name),
    ['Lembah Awan', 'Bukit Lonceng', 'Pelabuhan Langit', 'Danau Cermin', 'Kota Jamur', 'Desa Salju Abadi'],
    'enam tujuan rotasi sesuai usul Shin');
  for (const d of DESTINATIONS) {
    const words = String(d.trait || '').split(' ').length;
    assert.ok(words >= 3 && words <= 5, `ciri ${d.name} harus 3-5 kata: ${d.trait}`);
    assert.ok(VOICE_TEXTS[`intro_${d.id}`], `suara perkenalan hilang: intro_${d.id}`);
  }
  assert.strictEqual(ticketAnnouncement(FEATURED_DESTINATIONS[0]),
    'Lembah Awan, lembah berkabut di atas awan, Rp6.000.');
  // Penonton ketik nama tempat saja di komentar -> tujuan terpilih
  for (const d of FEATURED_DESTINATIONS) {
    assert.strictEqual(parseDestinationFromComment(d.name).destination.id, d.id,
      `ketik "${d.name}" harus memilih tujuan itu`);
    assert.strictEqual(parseDestinationFromComment(`mau ke ${d.name.toLowerCase()} kak`).destination.id, d.id);
  }
  assert.ok(html.includes('id="dest-board"') && html.includes('id="dest-map"')
    && html.includes('TUJUAN') && html.includes('Ketik nama tempat di komentar'),
    'papan tujuan + peta mini harus ada di HUD');
  const mainJs173 = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  for (const frag of ['renderDestBoard', 'setActiveDestination', 'startDestRotation',
    "kind: 'dest_intro'", 'big-subtitle', "event === 'trainDeparted'",
    "event === 'destinationChosen'"]) {
    assert.ok(mainJs173.includes(frag), `rotasi/papan hilang di main.js: ${frag}`);
  }
  for (const frag of ['ticketAnnouncement(dest)', 'intro_${dest.id}', 'Tiket Kak ${cleanUsernameForSpeech(commentUser)} ke ${dest.name}!',
    "onUIEvent('trainDeparted'", "onUIEvent('destinationChosen'", 'bigSubtitle']) {
    assert.ok(engineJs.includes(frag), `pengumuman tiket hilang di GameEngine: ${frag}`);
  }
  const css173 = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.ok(css173.includes('.dest-board') && css173.includes('.dest-row.active')
    && css173.includes('.keeper-bubble.big-subtitle'), 'CSS papan/peta/subtitle besar harus ada');
  console.log('   OK');


  console.log('17. Verifikasi v1.7.4 papan tujuan bisa dikecilkan/dilipat...');
  assert.ok(html.includes('id="dest-board-toggle"') && html.includes('id="dest-board-body"')
    && html.includes('dest-board-active-mini') && html.includes('Kecilkan'),
    'tombol kecilkan/buka papan harus ada');
  const mainJs174 = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  for (const frag of ['destBoardCollapsed', 'applyDestBoardCollapsed',
    'sobuljou_dest_board_collapsed', 'destBoardActiveMini']) {
    assert.ok(mainJs174.includes(frag), `logika lipat papan hilang: ${frag}`);
  }
  const css174 = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  for (const frag of ['.dest-board.collapsed', '.dest-board-toggle',
    '.dest-board.collapsed .dest-board-body { display: none; }',
    'width: min(40vw, 176px)']) {
    assert.ok(css174.includes(frag), `CSS lipat papan hilang: ${frag}`);
  }
  console.log('   OK');


  console.log('18. Verifikasi v1.7.6 QC Inoo: dedup-saat-main, grup urutan, cooldown...');
  {
    const played = [];
    const mkSound = (ms = 5) => ({
      playStationChime() {},
      cancelCurrentVoice() {},
      isVoiceActive: () => false,
      speakPromise: async (text) => {
        played.push(text);
        await new Promise((r) => setTimeout(r, ms));
        return true;
      },
      playVoiceFilePromise: async () => false,
      speakSegmentsPromise: async () => false
    });
    const waitIdle = async (q) => {
      for (let i = 0; i < 200 && (q.isPlaying || q.getQueueSize() > 0); i++) {
        await new Promise((r) => setTimeout(r, 5));
      }
    };

    // Poin 1a: item terbuang pruning TIDAK memblokir pengulangan.
    played.length = 0;
    const q1 = new AudioQueueManager(mkSound(), { gapMs: 1, maxQueueSize: 2 });
    q1.isPlaying = true; // tahan
    q1.enqueue({ kind: 'announcement', text: 'pengumuman A', priority: 50,
      dedupKey: 'ann:A', dedupWindowMs: 25000 });
    q1.enqueue({ kind: 'announcement', text: 'pengisi B', priority: 60 });
    q1.enqueue({ kind: 'announcement', text: 'pengisi C', priority: 61 }); // A ter-pruning
    assert.ok(q1.dropLog.some((d) => d.dedupKey === 'ann:A' && d.reason === 'pruning-antrean-penuh'),
      'buang pruning harus tercatat alasannya');
    assert.strictEqual(q1.hasSpoken('ann:A', 25000), false,
      'item terbuang tidak boleh ditandai sudah dimainkan');
    q1.isPlaying = false; q1._processNext();
    await waitIdle(q1);
    assert.strictEqual(q1.enqueue({ kind: 'announcement', text: 'pengumuman A', priority: 50,
      dedupKey: 'ann:A', dedupWindowMs: 25000 }), true,
      'pengulangan setelah terbuang harus diterima lagi');
    await waitIdle(q1);
    assert.ok(played.includes('pengumuman A'), 'pengulangan benar-benar dimainkan');
    // Poin 1b: setelah BENAR-BENAR dimainkan, dedup memblokir dalam jendela.
    assert.strictEqual(q1.enqueue({ kind: 'announcement', text: 'pengumuman A', priority: 50,
      dedupKey: 'ann:A', dedupWindowMs: 25000 }), false,
      'setelah dimainkan, dedup dalam jendela memblokir');
    assert.ok(q1.dropLog.some((d) => d.reason === 'dedup-sudah-dimainkan'),
      'blokir dedup tercatat alasannya');

    // Poin 1c: clear() juga tidak menandai spoken.
    const q1b = new AudioQueueManager(mkSound(), { gapMs: 1 });
    q1b.isPlaying = true;
    q1b.enqueue({ kind: 'inoo_read', text: 'halo', priority: 50,
      dedupKey: 'inoo_read:@x:halo', dedupWindowMs: 25000 });
    q1b.clear();
    assert.strictEqual(q1b.hasSpoken('inoo_read:@x:halo', 25000), false,
      'clear tidak menandai spoken');
    q1b.isPlaying = false;
    assert.strictEqual(q1b.enqueue({ kind: 'inoo_read', text: 'halo', priority: 50,
      dedupKey: 'inoo_read:@x:halo', dedupWindowMs: 25000 }), true,
      'setelah clear pengulangan diterima');
    await waitIdle(q1b);

    // Poin 2: grup Inoo->Amel tidak disalip suara prioritas global di tengah.
    played.length = 0;
    const q2 = new AudioQueueManager(mkSound(15), { gapMs: 1, maxQueueSize: 5 });
    q2.enqueue({ kind: 'announcement', text: 'pembuka', priority: 50 });
    const gid = q2.enqueueGroup([
      { kind: 'inoo_read', profile: 'inoo', text: 'Inoo membaca komentar', priority: 96,
        maxDurationMs: 950, gapAfterMs: 1, dedupKey: 'inoo_read:@budi:halo', dedupWindowMs: 25000 },
      { kind: 'amel_reply', profile: 'amel', text: 'Jawaban Amel', priority: 95 }
    ]);
    assert.ok(gid, 'enqueueGroup harus diterima');
    // Penyalip prioritas lebih tinggi dari jawaban Amel, masuk di tengah grup:
    q2.enqueue({ kind: 'greeting', text: 'PENYALIP', priority: 99 });
    q2.enqueue({ kind: 'announcement', text: 'pengumuman lain', priority: 97 });
    await waitIdle(q2);
    const iInoo = played.indexOf('Inoo membaca komentar');
    const iAmel = played.indexOf('Jawaban Amel');
    assert.ok(iInoo >= 0 && iAmel === iInoo + 1,
      `jawaban Amel harus tepat setelah bacaan Inoo, urutan: ${played.join(' | ')}`);

    // Poin 2b: dua grup berurutan tidak saling menyisip.
    played.length = 0;
    const q2b = new AudioQueueManager(mkSound(10), { gapMs: 1, maxQueueSize: 8 });
    q2b.isPlaying = true;
    q2b.enqueueGroup([
      { kind: 'inoo_read', text: 'Inoo-1', priority: 96, gapAfterMs: 1 },
      { kind: 'amel_reply', text: 'Amel-1', priority: 95 }]);
    q2b.enqueueGroup([
      { kind: 'inoo_read', text: 'Inoo-2', priority: 96, gapAfterMs: 1 },
      { kind: 'amel_reply', text: 'Amel-2', priority: 95 }]);
    q2b.enqueue({ kind: 'greeting', text: 'PENYALIP-2', priority: 99 });
    q2b.isPlaying = false; q2b._processNext();
    await waitIdle(q2b);
    const seq = played.filter((t) => /Inoo|Amel/.test(t));
    assert.deepStrictEqual(seq, ['Inoo-1', 'Amel-1', 'Inoo-2', 'Amel-2'],
      `grup tidak boleh saling menyisip: ${played.join(' | ')}`);

    // Poin 3: cooldown menunda + mencatat, bukan membuang diam-diam (statis main.js).
    const mainJs176 = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    for (const frag of ['pendingHostAnswer', 'ditunda-cooldown',
      'digabung-ke-komentar-terbaru-saat-cooldown', '__sobuljouHostAnswerLog',
      'enqueueGroup']) {
      assert.ok(mainJs176.includes(frag), `cooldown/grup hilang di main.js: ${frag}`);
    }
    assert.ok(!/if \(now - lastHostAnswerAt < cooldown\) return;/.test(mainJs176),
      'cooldown lama yang membuang diam-diam harus hilang');
    const engine176 = fs.readFileSync(new URL('../src/game/GameEngine.js', import.meta.url), 'utf8');
    assert.ok(engine176.includes('enqueueGroup(groupItems)'),
      'GameEngine harus memakai grup urutan atomik');
    const aq176 = fs.readFileSync(new URL('../src/audio/audioQueue.js', import.meta.url), 'utf8');
    assert.ok(aq176.includes('dropLog') && aq176.includes('activeGroupId'),
      'dropLog + grup aktif harus ada di audioQueue');
    console.log('   OK');
  }

  console.log('19. Verifikasi v1.7.7 celah QC: urgent grup lain & dedup pasangan...');
  {
    const played = [];
    const mkSound = (ms = 5) => ({
      playStationChime() {}, cancelCurrentVoice() {}, isVoiceActive: () => false,
      speakPromise: async (text) => { played.push(text);
        await new Promise((r) => setTimeout(r, ms)); return true; },
      playVoiceFilePromise: async () => false,
      speakSegmentsPromise: async () => false
    });
    const waitIdle = async (q) => {
      for (let i = 0; i < 300 && (q.isPlaying || q.getQueueSize() > 0); i++)
        await new Promise((r) => setTimeout(r, 5));
    };

    // Celah 1: grup lama menunggu >1,5 dtk, urgent grup berikutnya masuk.
    // Bacaan Inoo lama TIDAK boleh dibuang; jawaban Amel tidak yatim.
    played.length = 0;
    const q1 = new AudioQueueManager(mkSound(8), { gapMs: 1, maxQueueSize: 8 });
    q1.isPlaying = true; // tahan antrean, simulasikan stasiun sibuk
    q1.enqueueGroup([
      { kind: 'inoo_read', profile: 'inoo', text: 'Inoo-lama', priority: 96,
        maxDurationMs: 950, gapAfterMs: 1,
        dedupKey: 'inoo_read:@a:lama', dedupWindowMs: 25000 },
      { kind: 'amel_reply', text: 'Amel-lama', priority: 95 }]);
    // Paksa umur bacaan >1,5 detik (celah v1.7.6 persis di sini).
    for (const q of q1.queue) q.enqueuedAt = Date.now() - 5000;
    q1.enqueueGroup([
      { kind: 'inoo_read', profile: 'inoo', text: 'Inoo-baru', priority: 96,
        maxDurationMs: 950, gapAfterMs: 1,
        dedupKey: 'inoo_read:@b:baru', dedupWindowMs: 25000 },
      { kind: 'amel_reply', text: 'Amel-baru', priority: 95 }]);
    q1.enqueue({ kind: 'greeting', text: 'URGENT-LAIN', priority: 99 });
    assert.ok(q1.queue.some((q) => q.text === 'Inoo-lama'),
      'bacaan grup lama tidak boleh dibuang urgent grup lain');
    assert.ok(!q1.dropLog.some((d) => d.text === 'Inoo-lama'),
      'bacaan grup lama tidak boleh tercatat terbuang');
    q1.isPlaying = false; q1._processNext();
    await waitIdle(q1);
    const iLama = played.indexOf('Inoo-lama');
    assert.ok(iLama >= 0 && played[iLama + 1] === 'Amel-lama',
      `pasangan lama selesai utuh berurutan: ${played.join(' | ')}`);
    const iBaru = played.indexOf('Inoo-baru');
    assert.ok(iBaru >= 0 && played[iBaru + 1] === 'Amel-baru',
      `pasangan baru utuh berurutan: ${played.join(' | ')}`);

    // Celah 1b: bacaan TANPA pasangan tetap boleh dibuang urgent (perilaku lama).
    const q1b = new AudioQueueManager(mkSound(), { gapMs: 1 });
    q1b.isPlaying = true;
    q1b.enqueue({ kind: 'inoo_read', text: 'Inoo-solo', priority: 50 });
    for (const q of q1b.queue) q.enqueuedAt = Date.now() - 5000;
    q1b.enqueue({ kind: 'amel_reply', text: 'Amel-urgent', priority: 95 });
    assert.ok(!q1b.queue.some((q) => q.text === 'Inoo-solo'),
      'bacaan solo lama tetap dibuang urgent seperti v1.7.6');
    q1b.clear(); q1b.isPlaying = false;

    // Celah 2a: bacaan ter-dedup (sudah dimainkan) -> jawaban ikut ditolak.
    played.length = 0;
    const q2 = new AudioQueueManager(mkSound(), { gapMs: 1 });
    q2.enqueueGroup([
      { kind: 'inoo_read', text: 'Inoo-duplikat', priority: 96, gapAfterMs: 1,
        dedupKey: 'inoo_read:@c:sama', dedupWindowMs: 25000 },
      { kind: 'amel_reply', text: 'Amel-pertama', priority: 95 }]);
    await waitIdle(q2);
    assert.deepStrictEqual(played, ['Inoo-duplikat', 'Amel-pertama']);
    const gid2 = q2.enqueueGroup([
      { kind: 'inoo_read', text: 'Inoo-duplikat', priority: 96, gapAfterMs: 1,
        dedupKey: 'inoo_read:@c:sama', dedupWindowMs: 25000 },
      { kind: 'amel_reply', text: 'Amel-yatim', priority: 95 }]);
    assert.strictEqual(gid2, null, 'grup ter-dedup harus ditolak utuh');
    await waitIdle(q2);
    assert.ok(!played.includes('Amel-yatim'),
      'jawaban tidak boleh bunyi sendiri tanpa bacaan');
    assert.ok(q2.dropLog.some((d) => d.text === 'Amel-yatim'
      && d.reason === 'dedup-pasangan-grup'),
      'penolakan jawaban pasangan tercatat alasannya');
    assert.ok(q2.dropLog.some((d) => d.text === 'Inoo-duplikat'
      && d.reason === 'dedup-sudah-dimainkan'),
      'dedup bacaan tercatat alasannya');

    // Celah 2b: bacaan duplikat yang masih ANTRE -> pasangan kedua ditolak utuh.
    played.length = 0;
    const q2b = new AudioQueueManager(mkSound(), { gapMs: 1 });
    q2b.isPlaying = true;
    q2b.enqueueGroup([
      { kind: 'inoo_read', text: 'Inoo-antre', priority: 96, gapAfterMs: 1,
        dedupKey: 'inoo_read:@d:antre', dedupWindowMs: 25000 },
      { kind: 'amel_reply', text: 'Amel-antre', priority: 95 }]);
    const gid2b = q2b.enqueueGroup([
      { kind: 'inoo_read', text: 'Inoo-antre', priority: 96, gapAfterMs: 1,
        dedupKey: 'inoo_read:@d:antre', dedupWindowMs: 25000 },
      { kind: 'amel_reply', text: 'Amel-yatim-2', priority: 95 }]);
    assert.strictEqual(gid2b, null, 'duplikat masih antre: grup ditolak utuh');
    q2b.isPlaying = false; q2b._processNext();
    await waitIdle(q2b);
    assert.deepStrictEqual(played, ['Inoo-antre', 'Amel-antre'],
      `hanya pasangan pertama yang bunyi: ${played.join(' | ')}`);
    console.log('   OK');
  }


  // Seksi 20: pemicu umum TikFinity !tujuan/!tiket (usul Shin, jalan gratis).
  console.log('20. Pemicu umum !tujuan/!tiket enam tujuan...');
  {
    const { parseTujuanCommand } = await import('../src/data/gameData.js');
    const cases = [
      ['!tujuan Lembah Awan', 'lembah-awan'],
      ['!tiket Bukit Lonceng', 'bukit-lonceng'],
      ['!tujuan Pelabuhan Langit', 'pelabuhan-langit'],
      ['!tiket Danau Cermin', 'danau-cermin'],
      ['!tujuan Kota Jamur', 'kota-jamur'],
      ['!tiket Desa Salju Abadi', 'desa-salju-abadi'],
      ['!pelabuhanlangit', 'pelabuhan-langit'],
      ['!desasaljuabadi', 'desa-salju-abadi'],
      ['!TUJUAN: kota jamur kak', 'kota-jamur'],
      ['!tujuan ke bali kak', 'danau-cermin'],
      ['!bali', 'danau-cermin'],
      // Regresi QC Inoo Chan v1.7.8: alias "bali" kata utuh saja,
      // substring di "kembali"/"balik"/"Balikpapan" tidak boleh kena.
      ['!tujuan kembali', null],
      ['!tujuan balik lagi kak', null],
      ['!tujuan Balikpapan', null],
      ['!kembali', null],
      // Nama fantasi menang atas alias yang ikut disebut.
      ['!tujuan kota jamur bali', 'kota-jamur'],
      ['!tujuan', null],
      ['halo kak', null]
    ];
    for (const [text, slug] of cases) {
      const d = parseTujuanCommand(text);
      assert.strictEqual(d ? d.destinationId : null, slug, text);
    }
    assert.strictEqual(
      parseDestinationFromComment('!tujuan Pelabuhan Langit').destination.destinationId,
      'pelabuhan-langit', 'komentar perintah memilih tujuan');
    // Komentar bebas: "kembali/balik" bukan permintaan ke Danau Cermin,
    // alias "bali" sebagai kata utuh tetap dikenali.
    for (const text of ['kembali lagi kak', 'balik lagi ya',
                        'saya kembali ke stasiun', 'dari Balikpapan kak']) {
      const r = parseDestinationFromComment(text);
      assert.notStrictEqual(r.destination.destinationId, 'danau-cermin', text);
      assert.strictEqual(r.isCustom, true, text);
    }
    assert.strictEqual(
      parseDestinationFromComment('mau ke bali kak').destination.destinationId,
      'danau-cermin', 'alias bali kata utuh tetap jalan');
    // Urutan FEATURED = urutan papan tujuan (main.js me-render
    // FEATURED_DESTINATIONS langsung), harga & level menaik.
    assert.deepStrictEqual(FEATURED_DESTINATIONS.map((d) => d.destinationId),
      ['lembah-awan', 'bukit-lonceng', 'pelabuhan-langit', 'danau-cermin',
       'kota-jamur', 'desa-salju-abadi'],
      'urutan FEATURED sesuai papan tujuan');
    for (let i = 1; i < FEATURED_DESTINATIONS.length; i++) {
      assert.ok(FEATURED_DESTINATIONS[i].baseFare >=
        FEATURED_DESTINATIONS[i - 1].baseFare, 'harga FEATURED menaik');
      assert.ok(FEATURED_DESTINATIONS[i].minLevel >=
        FEATURED_DESTINATIONS[i - 1].minLevel, 'level FEATURED menaik');
    }
    console.log('   OK');
  }


  // Seksi 21: meteran kereta penuh, kartu pos top 3, gift naik kelas
  // visual (riset medsos 26 Des 2026). Nominal gift tidak di layar.
  console.log('21. Meteran penuh + kartu pos + gift naik kelas...');
  {
    const { trainFullPercent, postcardSummary, giftClassTier, TRAIN_CAPACITY } =
      await import('../src/game/roundPayoff.js');
    assert.strictEqual(TRAIN_CAPACITY, 8);
    assert.strictEqual(trainFullPercent(0), 0);
    assert.strictEqual(trainFullPercent(4), 50);
    assert.strictEqual(trainFullPercent(8), 100);
    assert.strictEqual(trainFullPercent(99), 100, 'tidak lewat 100%');
    assert.strictEqual(trainFullPercent(-2), 0);
    const card = postcardSummary([
      { handle: '@andi', destinationName: 'Kota Jamur' },
      { handle: '@budi', destinationName: 'Kota Jamur',
        giftClass: giftClassTier(50) },
      { handle: '@citra', destinationName: 'Danau Cermin' },
      { handle: '@dodi', destinationName: 'Kota Jamur' },
      { handle: '', destinationName: 'Kota Jamur' }
    ]);
    assert.strictEqual(card.total, 4, 'nama kosong dibuang');
    assert.deepStrictEqual(card.destinations[0], { name: 'Kota Jamur', count: 3 });
    assert.strictEqual(card.top.length, 3, 'top 3 saja');
    assert.strictEqual(card.top[0].handle, '@budi', 'gift naik kelas didahulukan');
    assert.strictEqual(postcardSummary([]).total, 0);
    assert.strictEqual(giftClassTier(0), null);
    assert.strictEqual(giftClassTier(1).label, 'Kursi Depan');
    assert.strictEqual(giftClassTier(30).label, 'Kelas Bisnis');
    assert.strictEqual(giftClassTier(100).label, 'Kelas Sultan');
    // Nominal gift tidak digambar: banner/chat main.js bersih.
    assert.ok(!mainJs.includes('💎'), 'nominal diamond tidak tampil di layar');
    assert.ok(!mainJs.includes("giftReward.textContent = `+"),
      'banner gift tanpa nominal rupiah');
    assert.ok(html.includes('id="train-full-meter"'), 'meteran ada di HUD');
    assert.ok(html.includes('id="postcard"'), 'kartu pos ada di HUD');
    console.log('   OK');
  }


  // Seksi 22: sistem live antre/VIP/anti-spam/milestone/menu gift/struk.
  console.log('22. Statistik antre + VIP + anti-spam + milestone like + menu gift + struk...');
  {
    const { queueStats, vipJumpQueue, createSpamGuard, nextLikeMilestone,
      likeProgress, crossedLikeMilestones, giftMenuAction, GIFT_MENU,
      recordServedTicket, receiptText } =
      await import('../src/game/liveSystems.js');
    const pax = [
      { phase: 'AT_COUNTER', req: { handle: '@andi' } },
      { phase: 'WAITING', req: { handle: '@budi' } },
      { phase: 'ENTERING', req: { handle: '@citra' } },
      { phase: 'WAIT_TRAIN', req: { handle: '@dodi' }, accepted: true },
      { phase: 'ON_TRAIN', req: { handle: '@ema' }, accepted: true },
      { phase: 'REACTING', req: { handle: '@fajar' }, accepted: true },
      { phase: 'REACTING', req: { handle: '@gita' }, accepted: false }
    ];
    assert.deepStrictEqual(
      queueStats(pax, 2, { served: 9, departed: 4 }),
      { antre: 5, dilayani: 9, bon: 3, berangkat: 4 });
    // VIP melompat tepat di belakang yang sedang dilayani.
    const vip = vipJumpQueue(pax, 'citra');
    assert.strictEqual(vip.moved, true);
    assert.strictEqual(vip.position, 1);
    assert.deepStrictEqual(pax.slice(0, 3).map((p) => p.req.handle),
      ['@andi', '@citra', '@budi'], 'VIP tidak menyalip loket');
    assert.strictEqual(vipJumpQueue(pax, '@tidakada').moved, false);
    assert.strictEqual(vipJumpQueue(pax, '@andi').moved, false, 'di loket tetap');
    // Anti-spam: peringatan sekali per cooldown, bukan hukuman.
    const guard = createSpamGuard({ windowMs: 8000, threshold: 4, warnCooldownMs: 20000 });
    assert.strictEqual(guard.register('@spam', 0).spam, false);
    guard.register('@spam', 1000); guard.register('@spam', 2000);
    assert.strictEqual(guard.register('@spam', 3000).spam, true, 'spam ke-4 diperingatkan');
    assert.strictEqual(guard.register('@spam', 4000).spam, false, 'cooldown peringatan');
    assert.strictEqual(guard.register('@lain', 4000).spam, false);
    assert.strictEqual(guard.register('@spam', 30000).spam, false, 'jendela lewat');
    // Milestone like bertahap + progres.
    assert.strictEqual(nextLikeMilestone(0), 500);
    assert.strictEqual(nextLikeMilestone(500), 1000);
    assert.strictEqual(nextLikeMilestone(9999), 10000);
    assert.strictEqual(nextLikeMilestone(10000), 20000);
    assert.deepStrictEqual(crossedLikeMilestones(450, 1200), [500, 1000]);
    assert.deepStrictEqual(crossedLikeMilestones(1200, 1200), []);
    assert.strictEqual(likeProgress(250).percent, 50);
    assert.strictEqual(likeProgress(750).target, 1000);
    // Menu gift: label aksi saja, tanpa nominal.
    assert.deepStrictEqual(GIFT_MENU.map((g) => g.id),
      ['prioritas', 'joget', 'joget-bareng', 'juragan']);
    assert.strictEqual(giftMenuAction(0), null);
    assert.strictEqual(giftMenuAction(1).id, 'prioritas');
    assert.strictEqual(giftMenuAction(10).id, 'joget');
    assert.strictEqual(giftMenuAction(30).id, 'joget-bareng');
    assert.strictEqual(giftMenuAction(100).id, 'juragan');
    // Struk + poin setia + sapaan kembali.
    const loyalty = {};
    const first = recordServedTicket(loyalty, '@Andi', 'Kota Jamur');
    assert.strictEqual(first.returning, false);
    assert.strictEqual(first.points, 10);
    const again = recordServedTicket(loyalty, 'andi', 'Danau Cermin');
    assert.strictEqual(again.returning, true, 'username sama dikenali kembali');
    assert.strictEqual(again.points, 20);
    assert.strictEqual(again.served, 2);
    const receipt = receiptText({ handle: '@andi', destinationName: 'Danau Cermin',
      fare: 'Rp14.500', points: again.points, returning: true });
    assert.ok(receipt.includes('STRUK DILAYANI'), 'struk tampil');
    assert.ok(receipt.includes('Poin setia: 20'));
    assert.ok(receipt.includes('Selamat datang kembali'));
    // HUD ada dan bisa dilipat; nominal gift tetap tidak di layar.
    for (const id of ['live-stats-strip', 'stat-antre', 'stat-dilayani',
        'stat-bon', 'stat-berangkat', 'like-progress-fill', 'event-banner',
        'gift-menu', 'receipt-card']) {
      assert.ok(html.includes(`id="${id}"`), `HUD ${id} ada`);
    }
    assert.ok(mainJs.includes('JALUR VIP PRIORITAS'), 'banner VIP ada');
    assert.ok(mainJs.includes('antre jangan spam'), 'peringatan anti-spam lucu ada');
    assert.ok(!mainJs.includes('💎'), 'nominal diamond tetap tidak tampil');
    console.log('   OK');
  }


  console.log('23. Verifikasi bacaan lancar ala kasir live...');
  {
    const { cleanUsernameForSpeech, rupiahWords, numberWordsId, prepareSpeechText,
      splitSentences, fluentExcerpt, receiptSpeech, vipSpeech, spamSpeech,
      SPEECH_PROFILES } = await import('../src/audio/speechText.js');
    assert.strictEqual(cleanUsernameForSpeech('@andi_12345'), 'Andi');
    assert.strictEqual(cleanUsernameForSpeech('@siti.rahma99'), 'Siti Rahma');
    assert.strictEqual(cleanUsernameForSpeech('@12345'), 'Kak');
    assert.strictEqual(rupiahWords(6000), 'enam ribu rupiah');
    assert.strictEqual(rupiahWords(14500), 'empat belas ribu lima ratus rupiah');
    assert.strictEqual(rupiahWords(28000), 'dua puluh delapan ribu rupiah');
    assert.strictEqual(numberWordsId(1150), 'seribu seratus lima puluh');
    assert.ok(!prepareSpeechText('⚡ VIP @andi_99 Rp6.000!').includes('⚡'));
    assert.ok(prepareSpeechText('Total Rp14.500 ya').includes('empat belas ribu lima ratus rupiah'));
    assert.deepStrictEqual(splitSentences('Halo Kak. Tiket sudah distempel! Silakan menunggu ya.'),
      ['Halo Kak.', 'Tiket sudah distempel!', 'Silakan menunggu ya.']);
    const long='kak aku mau ke Danau Cermin naik kereta yang paling cepat ya tolong tiketnya satu saja terima kasih banyak kak Amel';
    assert.ok(fluentExcerpt(long,120).length>60 && !fluentExcerpt(long,120).includes('…'),
      'bacaan tidak dipenggal elipsis di tengah');
    const rec=receiptSpeech({handle:'@andi_123',destinationName:'Danau Cermin',fareAmount:14500,points:20,returning:true});
    assert.ok(rec.includes('Selamat datang kembali, Kak Andi'));
    assert.ok(rec.includes('empat belas ribu lima ratus rupiah'));
    assert.ok(rec.includes('dua puluh'));
    assert.ok(vipSpeech('@budi99').includes('Kak Budi'));
    assert.ok(spamSpeech('@budi99').includes('antre satu-satu'));
    assert.ok(SPEECH_PROFILES.amel.rate>=1.05&&SPEECH_PROFILES.amel.rate<=1.15,'rate Amel natural sedikit cepat');
    assert.ok(SPEECH_PROFILES.inoo.pitch<=1.25,'pitch Inoo tidak cempreng');
    const engineJs=fs.readFileSync(new URL('../src/game/GameEngine.js',import.meta.url),'utf8');
    const mainJs=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
    const soundJs=fs.readFileSync(new URL('../src/audio/soundEngine.js',import.meta.url),'utf8');
    assert.ok(!engineJs.includes('maxDurationMs: 950')&&!mainJs.includes('maxDurationMs: 950'),
      'bacaan Inoo tidak dipotong 950ms');
    assert.ok(engineJs.includes('fluentExcerpt(commentText, 120)'));
    assert.ok(mainJs.includes('receiptSpeech(payload)')&&mainJs.includes('vipSpeech(payload.sender)'));
    assert.ok(soundJs.includes('splitSentences(text)'),'TTS per kalimat utuh');
    console.log('   OK');
  }


  console.log('24. Review risiko Shin: grup atomik, VIP adil, beban...');
  {
    const { createVipFairness, createGiftGuard, vipJumpQueue: vjq } =
      await import('../src/game/liveSystems.js');
    const fair = createVipFairness();
    assert.ok(fair.check('@a').ok);
    fair.record('@a');
    assert.strictEqual(fair.check('@b').reason, 'giliran-reguler');
    fair.noteServed(false); fair.noteServed(false);
    assert.strictEqual(fair.check('@a').reason, 'cooldown-username');
    assert.ok(fair.check('@b').ok);
    const guard = createGiftGuard();
    assert.ok(guard.accept('g1') && !guard.accept('g1'), 'gift replay idempotent');
    const now = Date.now();
    const ps = [
      { phase: 'AT_COUNTER', req: { handle: '@front' }, queuedAt: now },
      { phase: 'WAITING', req: { handle: '@lama' }, queuedAt: now - 60000 },
      { phase: 'WAITING', req: { handle: '@vip' }, queuedAt: now }];
    const r = vjq(ps, '@vip', { now });
    assert.ok(!r.moved && ps[1].req.handle === '@lama', 'aging: reguler lama tidak disalip');
    const locked = vjq(ps, '@vip', { now, boardingLocked: true });
    assert.strictEqual(locked.reason, 'boarding-terkunci');
    const aq = fs.readFileSync(new URL('../src/audio/audioQueue.js', import.meta.url), 'utf8');
    assert.ok(aq.includes('basi-umur-antrean') && aq.includes('pruning-grup-tertua-penuh'));
    assert.ok(aq.includes('!cur.groupId'), 'urgent tidak memotong grup');
    const mainJs = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    assert.ok(mainJs.includes('_statsCache') && mainJs.includes('_meterCache'),
      'HUD update hanya saat berubah');
    console.log('   OK');
  }


  console.log('25. Dua varian: mode offline kampung tanpa jaringan + mode live...');
  {
    const gm = await import('../src/systems/gameMode.js');
    assert.strictEqual(gm.normalizeMode('live'), 'live');
    assert.strictEqual(gm.normalizeMode('offline'), 'offline');
    assert.strictEqual(gm.normalizeMode('ngawur'), 'offline');
    assert.strictEqual(gm.modeAllowsNetwork('offline'), false, 'offline nol jaringan');
    assert.strictEqual(gm.modeAllowsNetwork('live'), true);
    const store = { v: {}, getItem(k) { return this.v[k] ?? null; },
      setItem(k, val) { this.v[k] = val; } };
    assert.strictEqual(gm.loadSavedMode(store), null, 'belum memilih = null');
    gm.saveMode(store, 'live');
    assert.strictEqual(gm.loadSavedMode(store), 'live', 'pilihan tersimpan');
    gm.saveMode(store, 'offline');
    assert.strictEqual(gm.loadSavedMode(store), 'offline');

    // Simulator offline: warga kampung, tanpa handle TikTok, hadiah simulasi.
    const { LiveSimulator } = await import('../src/systems/liveSimulator.js');
    const { KAMPUNG_PROFILES } = await import('../src/data/gameData.js');
    const kampungNames = new Set(KAMPUNG_PROFILES.map((k) => k.handle));
    const events = { chat: [], req: [], gift: [] };
    const simOff = new LiveSimulator({
      mode: 'offline',
      onChatMessage: (m) => events.chat.push(m),
      onPassengerRequest: (r) => events.req.push(r),
      onGiftReceived: (g) => events.gift.push(g),
      onViewerUpdate: () => {}
    });
    for (let i = 0; i < 40; i++) {
      simOff.banterTimer = 0; simOff.requestTimer = 0; simOff.giftTimer = 0;
      simOff.update(0.1, { stationLevel: 3, queueCount: 0 });
    }
    assert.ok(events.req.length > 0, 'penumpang kampung datang berkala');
    assert.ok(events.req.every((r) => kampungNames.has(r.handle) && !r.handle.startsWith('@')),
      'offline tanpa username TikTok');
    assert.ok(events.chat.every((m) => kampungNames.has(m.user)), 'komentar simulasi warga kampung');
    assert.ok(events.gift.length > 0 && events.gift.every((g) =>
      kampungNames.has(g.sender) && g.diamonds >= 1 && g.mode === 'offline'),
      'hadiah simulasi warga untuk joget/VIP');
    assert.strictEqual(simOff.injectCustomComment('mau ke Lembah Awan').handle, 'Kamu');

    // Simulator live: profil TikTok seperti sebelumnya.
    const liveReq = [];
    const simLive = new LiveSimulator({
      mode: 'live',
      onChatMessage: () => {}, onPassengerRequest: (r) => liveReq.push(r),
      onGiftReceived: () => {}, onViewerUpdate: () => {}
    });
    simLive.requestTimer = 0;
    simLive.update(0.1, { stationLevel: 3, queueCount: 0 });
    assert.ok(liveReq.length && liveReq[0].handle.startsWith('@'), 'mode live profil TikTok');
    simLive.setMode('offline');
    assert.strictEqual(simLive.mode, 'offline', 'ganti mode tanpa restart');

    // WS client offline: connect tidak membuka socket sama sekali.
    const { LiveWsClient } = await import('../src/systems/liveWsClient.js');
    let sockets = 0;
    const RealWS = globalThis.WebSocket;
    globalThis.WebSocket = class {
      constructor() { sockets += 1; this.readyState = 0; }
      addEventListener() {} close() { this.readyState = 3; } send() {}
    };
    globalThis.location = { hostname: 'localhost', protocol: 'http:', port: '' };
    globalThis.localStorage = store;
    try {
      const client = new LiveWsClient({ onWsState: () => {}, onServerMessage: () => {} });
      client.setEnabled(false);
      client.connect();
      assert.strictEqual(client.connectTikTok('rakakecil.animasi'), false);
      assert.strictEqual(sockets, 0, 'offline: nol socket dibuka');
      client.setEnabled(true);
      client.connect();
      assert.strictEqual(sockets, 1, 'live: socket dibuka');
      client.setEnabled(false);
      assert.strictEqual(client.ws, null, 'ganti offline: socket ditutup');
      assert.strictEqual(client.reconnectTimer, null, 'offline: reconnect berhenti');
    } finally {
      globalThis.WebSocket = RealWS;
    }

    // UI: layar pilih mode + saklar pengaturan + HUD penanda mode.
    const html25 = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    for (const id of ['btn-mode-offline', 'btn-mode-live',
      'btn-mode-offline-settings', 'btn-mode-live-settings', 'mode-label']) {
      assert.ok(html25.includes(`id="${id}"`), `UI mode hilang: ${id}`);
    }
    const main25 = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    assert.ok(main25.includes('function applyMode'), 'applyMode ada');
    assert.ok(main25.includes("if (isLiveMode(gameMode)) wsClient.connect()"),
      'start hanya membuka jaringan di mode live');
    assert.ok(main25.includes('window.SOBULJOU_VARIANT'), 'varian APK terkunci didukung');
    assert.ok(main25.includes('engine.applyTikTokGift'), 'hadiah offline jalur VIP/joget');
    console.log('   OK');
  }

  console.log('26. v2.1.0 kamera ikut kereta/hukuman + timing komentar...');
  {
    const { chooseCameraShot } = await import('../src/game/cameraDirector.js');
    const { commentDisplayMs, answerDisplayMs, isStaleComment, COMMENT_STALE_MS } =
      await import('../src/game/commentTiming.js');
    // Kereta berangkat diikuti sampai ujung, lalu pulang
    let s = chooseCameraShot({ train: { state: 'DEPARTING', x: 10 }, punished: null, boarding: false, isPortrait: true });
    assert.strictEqual(s.mode, 'train-journey');
    assert.ok(s.target.x > 5 && s.pos.x > s.target.x, 'kamera mengikuti kereta ke kanan');
    s = chooseCameraShot({ train: { state: 'DEPARTING', x: 30 }, punished: null, boarding: false, isPortrait: true });
    assert.strictEqual(s.mode, 'home', 'kereta sudah jauh: kamera pulang');
    s = chooseCameraShot({ train: { state: 'ARRIVING', x: -30 }, punished: null, boarding: false, isPortrait: true });
    assert.strictEqual(s.mode, 'home', 'kereta tiba masih jauh: tidak lompat ke rel kosong');
    s = chooseCameraShot({ train: { state: 'ARRIVING', x: -10 }, punished: null, boarding: false, isPortrait: true });
    assert.strictEqual(s.mode, 'train-journey', 'kereta tiba dekat: diikuti masuk stasiun');
    // Hukuman diikuti bila kereta tidak perjalanan; kereta menang prioritas
    s = chooseCameraShot({ train: { state: 'BOARDING', x: 0 }, punished: { x: -4.9, z: 5.4 }, boarding: true, isPortrait: true });
    assert.strictEqual(s.mode, 'punishment');
    assert.strictEqual(s.target.x, -4.9);
    s = chooseCameraShot({ train: { state: 'DEPARTING', x: 5 }, punished: { x: 4.9, z: 5.4 }, boarding: false, isPortrait: true });
    assert.strictEqual(s.mode, 'train-journey', 'perjalanan kereta prioritas di atas hukuman');
    s = chooseCameraShot({ train: { state: 'BOARDING', x: 0 }, punished: null, boarding: true, isPortrait: false });
    assert.strictEqual(s.mode, 'boarding');
    // Timing komentar: cukup lama dibaca, naik mengikuti panjang, ada batas
    assert.ok(commentDisplayMs('@budi', 'halo') >= 4500, 'komentar pendek minimal 4,5 dtk');
    assert.ok(commentDisplayMs('@budi_panjang', 'x'.repeat(120)) > commentDisplayMs('@budi', 'halo'));
    assert.ok(commentDisplayMs('@budi', 'x'.repeat(500)) <= 9500, 'komentar sangat panjang dibatasi 9,5 dtk');
    assert.ok(answerDisplayMs('Siap Kak!') >= 5200, 'jawaban Amel minimal 5,2 dtk');
    assert.ok(answerDisplayMs('x'.repeat(500)) <= 10500);
    assert.ok(answerDisplayMs('tiket', true) >= 6500, 'subtitle besar lebih lama');
    // Basi: >15 dtk tidak dibacakan
    assert.strictEqual(isStaleComment(1000, 1000 + COMMENT_STALE_MS + 1), true);
    assert.strictEqual(isStaleComment(1000, 1000 + 5000), false);
    const main210 = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    assert.ok(main210.includes('inooMinUntil'), 'bubble komentar punya durasi minimum');
    assert.ok(!main210.includes("els.inooBubble.classList.add('hidden');\n  els.keeperBubble"),
      'jawaban Amel tidak lagi menghilangkan bubble komentar');
    const eng210 = fs.readFileSync(new URL('../src/game/GameEngine.js', import.meta.url), 'utf8');
    assert.ok(eng210.includes('_updateCameraDirector'), 'sutradara kamera terpasang');
    assert.ok(eng210.includes('p.punishTimer = 6'), 'hukuman 6 detik agar payoff terbaca');
    console.log('   OK');
  }

  console.log('27. v2.2.0 grafik V2 teroptimasi terpasang...');
  {
    const v2 = fs.readFileSync(new URL('../src/scene/v2Graphics.js', import.meta.url), 'utf8');
    const eng220 = fs.readFileSync(new URL('../src/game/GameEngine.js', import.meta.url), 'utf8');
    assert.ok(eng220.includes('buildV2Graphics(this.scene, this.env)'), 'lapisan V2 dipasang di GameEngine');
    for (const k of ['InstancedMesh', 'bumpMap', 'ShaderMaterial', 'zebra', 'buildV2Graphics'])
      assert.ok(v2.includes(k), 'V2 memuat ' + k);
    assert.ok(!v2.includes('.glb') && !v2.includes('GLTFLoader'),
      'GLB V2 mentah 7,2MB tidak dimuat apa adanya (duplikasi+berat)');
    const instanced = (v2.match(/new THREE\.InstancedMesh/g) || []).length;
    assert.ok(instanced >= 7, 'scatter memakai instancing, bukan mesh satuan: ' + instanced);
    console.log('   OK');
  }

  console.log('28. v2.3.0 UI portrait bersih (patokan Buma)...');
  {
    const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
    const main230 = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.strictEqual(pkg.version, '2.3.0');
    for (const k of ['v2.3.0 PERBAIKAN UI PORTRAIT', 'max-height: 35dvh',
      'max-height: 20dvh', 'max-height: 8dvh', '.inoo-bubble { display: none'])
      assert.ok(css.includes(k), 'CSS UI v2.3.0 memuat ' + k);
    // Panel default tertutup + tutup sendiri, kunci migrasi baru
    for (const k of ['sobuljou_dest_board_collapsed_v230',
      'sobuljou_gift_menu_collapsed_v230', 'sobuljou_live_stats_collapsed_v230'])
      assert.ok(main230.includes(k), 'default tertutup: ' + k);
    assert.ok((main230.match(/7000/g) || []).length >= 2, 'panel buka tutup sendiri 7 dtk');
    console.log('   OK');
  }

  console.log('\nSEMUA PENGUJIAN BERHASIL!');
}

run().catch((err) => {
  console.error('TEST GAGAL:', err);
  process.exit(1);
});
