import assert from 'assert';
import fs from 'fs';
import WebSocket from 'ws';
import { ControlEvent, WebcastEvent } from 'tiktok-live-connector';

import {
  LIVE_STATUS,
  TikTokConnectorService,
  normalizeAndValidateUsername
} from '../server/tiktokConnector.js';
import { AIService } from '../server/aiService.js';
import { VoiceService } from '../server/voiceService.js';
import { startServer } from '../server.js';
import { getDefaultState } from '../src/systems/saveManager.js';
import { STATION_LEVELS, parseDestinationFromComment, DESTINATIONS } from '../src/data/gameData.js';
import { answerComment, HOST_PHRASES } from '../src/audio/hostBrain.js';
import { VOICE_TEXTS, voiceIdForText } from '../src/audio/voiceManifest.js';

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
  assert.strictEqual(normalizeAndValidateUsername('https://tiktok.com/@budi').valid, false);
  assert.strictEqual(normalizeAndValidateUsername('user invalid!').valid, false);
  console.log('   OK');

  console.log('3. Verifikasi deteksi status offline (TIDAK BOLEH fake CONNECTED), error & reconnect...');
  const svcOffline = new TikTokConnectorService({ pollIntervalMs: 60000 });
  svcOffline._createConnectorInstance = () => ({
    fetchIsLive: async () => false,
    disconnect: async () => {},
    removeAllListeners: () => {}
  });
  await svcOffline.connectUsername('@akun_offline');
  assert.strictEqual(svcOffline.status, LIVE_STATUS.WAITING_FOR_LIVE);
  await svcOffline.disconnectUser();
  assert.strictEqual(svcOffline.status, LIVE_STATUS.DISCONNECTED);

  const svcError = new TikTokConnectorService({ pollIntervalMs: 60000 });
  svcError._createConnectorInstance = () => ({
    fetchIsLive: async () => {
      throw new Error('Sign server rate limit 429');
    },
    disconnect: async () => {},
    removeAllListeners: () => {}
  });
  await svcError.connectUsername('@akun_error');
  assert.strictEqual(svcError.status, LIVE_STATUS.ERROR);
  assert.ok(svcError.statusDetail.includes('rate limit 429'));
  await svcError.disconnectUser();
  console.log('   OK');

  console.log('4. Verifikasi deduplikasi komentar & event gift TikTok...');
  const { EventEmitter } = await import('events');
  const fakeConn = new EventEmitter();
  fakeConn.fetchIsLive = async () => true;
  fakeConn.connect = async () => ({ roomId: '999888' });
  fakeConn.disconnect = async () => {};

  const svcLive = new TikTokConnectorService({ pollIntervalMs: 60000 });
  svcLive._createConnectorInstance = () => fakeConn;

  const chats = [];
  const gifts = [];
  svcLive.on('chat', (c) => chats.push(c));
  svcLive.on('gift', (g) => gifts.push(g));

  await svcLive.connectUsername('@streamer_aktif');
  assert.strictEqual(svcLive.status, LIVE_STATUS.CONNECTED);

  // Kirim komentar sama dengan msgId sama -> harus terdeduplikasi
  fakeConn.emit(WebcastEvent.CHAT, {
    common: { msgId: 'msg-1' },
    user: { uniqueId: 'budi' },
    comment: 'Saya mau ke Jepang.'
  });
  fakeConn.emit(WebcastEvent.CHAT, {
    common: { msgId: 'msg-1' },
    user: { uniqueId: 'budi' },
    comment: 'Saya mau ke Jepang.'
  });
  assert.strictEqual(chats.length, 1);
  assert.strictEqual(chats[0].username, '@budi');

  // Gift streak (repeatEnd: 0) ditahan, baru diproses saat repeatEnd: 1
  fakeConn.emit(WebcastEvent.GIFT, {
    common: { msgId: 'g-1' },
    user: { uniqueId: 'sultan' },
    giftId: 5655,
    repeatCount: 2,
    repeatEnd: 0,
    giftDetails: { giftName: 'Rose', diamondCount: 1, giftType: 1 }
  });
  assert.strictEqual(gifts.length, 0);

  fakeConn.emit(WebcastEvent.GIFT, {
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
  fakeConn.emit(ControlEvent.DISCONNECTED);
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
  ws.send(JSON.stringify({ type: 'connect_tiktok', username: 'https://tiktok.com/@budi' }));

  await new Promise((r) => setTimeout(r, 400));
  const aiMsg = messages.find((m) => m.type === 'ai_decision_ready');
  assert.ok(aiMsg && aiMsg.payload.reply, 'Harus menerima ai_decision_ready via WebSocket');

  const errStatus = messages.find((m) => m.type === 'live_status' && m.payload.status === LIVE_STATUS.ERROR);
  assert.ok(errStatus, 'Username berupa URL harus memicu status ERROR');

  ws.close();
  await srv.tiktokConnector.disconnectUser();
  srv.wss.close();
  srv.httpServer.close();
  console.log('   OK');
  console.log('8. Verifikasi penjawab host Bahasa Indonesia & manifest suara Amel...');
  const a1 = answerComment({ username: '@budi', text: 'Harga tiket ke Turki berapa?', stationLevel: 2, money: 1000 });
  assert.strictEqual(a1.segments[0].voiceId, 'price_turki');
  const a2 = answerComment({ username: '@siti', text: 'Assalamualaikum Mas', stationLevel: 0, money: 0 });
  assert.strictEqual(a2.intent, 'salam');
  const a3 = answerComment({ username: '@andi', text: 'Saya mau ke Bandung', stationLevel: 1, money: 0 });
  assert.strictEqual(a3, null); // permintaan tiket ditangani alur penumpang
  const a4 = answerComment({ username: '@x', text: 'Jadwal kereta jam berapa?', stationLevel: 3, money: 0 });
  assert.ok(a4.segments[0].voiceId.startsWith('ans_jadwal'));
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

  console.log('\nSEMUA PENGUJIAN BERHASIL!');
}

run().catch((err) => {
  console.error('TEST GAGAL:', err);
  process.exit(1);
});
