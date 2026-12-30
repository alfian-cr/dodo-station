/**
 * GameEventManager
 * Mengoordinasikan event TikTok LIVE (komentar, member baru, gift, penonton),
 * antrean pemrosesan AI Gemini, Multi-Voice ElevenLabs hemat biaya (dengan cache),
 * serta sinkronisasi real-time ke klien WebSocket.
 */

export class GameEventManager {
  constructor({ tiktokConnector, aiService, voiceService }) {
    this.tiktok = tiktokConnector;
    this.ai = aiService;
    this.voice = voiceService;

    this.clients = new Set();
    this.config = {
      stationLevel: 0,
      autoMode: true,
      aiEnabled: true,
      voiceEnabled: true,
      commentReaderEnabled: true,
      narratorMode: 'auto_smart', // 'browser_female' | 'auto_smart' | 'elevenlabs_female'
      commentPriority: 'balanced', // 'balanced' | 'comment_first' | 'travel_only'
      serviceDelayMs: 2200
    };

    this.pendingAiQueue = [];
    this.isProcessingAi = false;
    this.lastMemberWelcomeAt = 0;
    this.welcomedUsers = new Set();

    this._bindConnectorEvents();
  }

  _bindConnectorEvents() {
    this.tiktok.on('status', (snapshot) => {
      this.broadcast({ type: 'live_status', payload: snapshot });
    });

    this.tiktok.on('viewers', (data) => {
      this.broadcast({ type: 'tiktok_viewers', payload: data });
    });

    this.tiktok.on('like', (data) => {
      this.broadcast({ type: 'tiktok_like', payload: data });
    });

    this.tiktok.on('member', (memberData) => {
      this.broadcast({ type: 'tiktok_member', payload: memberData });
      this._handleRealMemberJoin(memberData);
    });

    this.tiktok.on('gift', (giftData) => {
      this.broadcast({ type: 'tiktok_gift', payload: giftData });
      this._handleGiftThanksVoice(giftData);
    });

    this.tiktok.on('chat', (chatData) => {
      this.broadcast({ type: 'tiktok_chat', payload: chatData });

      if (this.config.autoMode || this.config.aiEnabled) {
        this._enqueueAiTask(chatData);
      }
    });

    this.tiktok.on('log', (message) => {
      this.broadcast({ type: 'server_log', payload: { message } });
    });
  }

  async _handleRealMemberJoin(memberData) {
    if (!this.config.voiceEnabled) return;
    const now = Date.now();
    // Cooldown 12 detik agar sambutan tidak spam saat banyak penonton masuk bersamaan
    if (now - this.lastMemberWelcomeAt < 12000) return;
    const cleanName = (memberData.nickname || memberData.username || '').replace(/^@/, '').trim();
    if (!cleanName || this.welcomedUsers.has(cleanName.toLowerCase())) return;

    this.lastMemberWelcomeAt = now;
    this.welcomedUsers.add(cleanName.toLowerCase());
    if (this.welcomedUsers.size > 150) {
      const oldest = this.welcomedUsers.values().next().value;
      this.welcomedUsers.delete(oldest);
    }

    const text = `Selamat datang Kak ${cleanName} di Stasiun Sobuljou! Mau beli tiket ke mana nih?`;
    this.broadcast({
      type: 'audience_voice_event',
      payload: {
        kind: 'welcome',
        profile: 'commentator',
        priority: 35,
        username: memberData.username,
        text,
        isRealTikTok: true,
        audioBase64: null
      }
    });
  }

  async _handleGiftThanksVoice(giftData) {
    if (!this.config.voiceEnabled) return;
    const cleanSender = (giftData.sender || 'penonton').replace(/^@/, '').trim();
    const repeatText = giftData.repeatCount > 1 ? ` sebanyak ${giftData.repeatCount} kali` : '';
    const text = `Terima kasih banyak Kak ${cleanSender} atas kiriman ${giftData.giftName}${repeatText}! Semoga rezekinya lancar terus!`;

    let voiceRes = { ok: false, audioBase64: null };
    if (this.config.narratorMode !== 'browser_female') {
      voiceRes = await this.voice.synthesize(text, 'dodo');
    }

    this.broadcast({
      type: 'audience_voice_event',
      payload: {
        kind: 'gift',
        profile: 'dodo',
        priority: 100,
        username: giftData.sender,
        text,
        isRealTikTok: true,
        audioBase64: voiceRes.ok ? voiceRes.audioBase64 : null,
        mimeType: voiceRes.mimeType || 'audio/mpeg'
      }
    });
  }

  registerClient(ws) {
    this.clients.add(ws);
    this.sendTo(ws, {
      type: 'init_state',
      payload: {
        live: this.tiktok.getSnapshot(),
        capabilities: {
          geminiConfigured: this.ai.hasApiKey(),
          ...this.voice.getCapabilities()
        }
      }
    });
  }

  unregisterClient(ws) {
    this.clients.delete(ws);
  }

  sendTo(ws, message) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(message));
    }
  }

  broadcast(message) {
    const raw = JSON.stringify(message);
    for (const ws of this.clients) {
      if (ws.readyState === 1) {
        ws.send(raw);
      }
    }
  }

  async handleClientMessage(ws, raw) {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    switch (msg.type) {
      case 'ping':
        this.sendTo(ws, { type: 'pong', ts: Date.now() });
        break;

      case 'connect_tiktok':
        await this.tiktok.connectUsername(msg.username || '');
        break;

      case 'disconnect_tiktok':
        await this.tiktok.disconnectUser();
        break;

      case 'sync_config': {
        const p = msg.payload || {};
        if (typeof p.stationLevel === 'number') this.config.stationLevel = p.stationLevel;
        if (typeof p.autoMode === 'boolean') this.config.autoMode = p.autoMode;
        if (typeof p.aiEnabled === 'boolean') this.config.aiEnabled = p.aiEnabled;
        if (typeof p.voiceEnabled === 'boolean') this.config.voiceEnabled = p.voiceEnabled;
        if (typeof p.commentReaderEnabled === 'boolean') this.config.commentReaderEnabled = p.commentReaderEnabled;
        if (typeof p.narratorMode === 'string') this.config.narratorMode = p.narratorMode;
        if (typeof p.commentPriority === 'string') this.config.commentPriority = p.commentPriority;
        if (typeof p.serviceDelayMs === 'number') {
          this.config.serviceDelayMs = Math.max(800, Math.min(8000, p.serviceDelayMs));
        }
        break;
      }

      case 'request_ai_reply': {
        const item = msg.payload;
        if (item && item.comment) {
          this._enqueueAiTask({
            id: item.id || `local_${Date.now()}`,
            username: item.username || '@penonton',
            comment: item.comment,
            isRealTikTok: Boolean(item.isRealTikTok)
          });
        }
        break;
      }

      case 'request_announcement': {
        const text = (msg.payload?.text || '').trim();
        if (!text || !this.config.voiceEnabled) break;
        let voiceRes = { ok: false, audioBase64: null };
        if (this.config.narratorMode !== 'browser_female') {
          // Pengumuman menggunakan cache LRU di VoiceService sehingga hemat biaya API!
          voiceRes = await this.voice.synthesize(text, 'announcer');
        }
        this.sendTo(ws, {
          type: 'audience_voice_event',
          payload: {
            kind: 'announcement',
            profile: 'announcer',
            priority: 65,
            text,
            audioBase64: voiceRes.ok ? voiceRes.audioBase64 : null,
            mimeType: voiceRes.mimeType || 'audio/mpeg'
          }
        });
        break;
      }

      default:
        break;
    }
  }

  _enqueueAiTask(chatData) {
    if (this.pendingAiQueue.length >= 12) {
      this.pendingAiQueue.shift();
    }
    this.pendingAiQueue.push(chatData);
    this._processNextAiTask();
  }

  async _processNextAiTask() {
    if (this.isProcessingAi || this.pendingAiQueue.length === 0) return;
    this.isProcessingAi = true;

    const item = this.pendingAiQueue.shift();
    try {
      const aiResult = await this.ai.generateTicketDecision({
        username: item.username,
        comment: item.comment,
        stationLevel: this.config.stationLevel,
        aiEnabled: this.config.aiEnabled
      });

      let dodoVoice = { ok: false, audioBase64: null, mimeType: 'audio/mpeg' };
      if (this.config.voiceEnabled && aiResult.reply && this.config.narratorMode !== 'browser_female') {
        dodoVoice = await this.voice.synthesize(aiResult.reply, 'dodo');
      }

      // Opsional ElevenLabs Narator Perempuan HANYA jika pengguna memilih mode Premium
      let commentVoice = { ok: false, audioBase64: null, mimeType: 'audio/mpeg' };
      if (
        this.config.voiceEnabled &&
        this.config.commentReaderEnabled &&
        this.config.narratorMode === 'elevenlabs_female' &&
        item.isRealTikTok
      ) {
        const cleanUser = (item.username || 'penonton').replace(/^@/, '');
        const readLine = `${cleanUser} bilang: ${item.comment}`;
        commentVoice = await this.voice.synthesize(readLine, 'commentator');
      }

      this.broadcast({
        type: 'ai_decision_ready',
        payload: {
          commentId: item.id,
          username: item.username,
          comment: item.comment,
          decision: aiResult.decision,
          destination: aiResult.destination,
          reply: aiResult.reply,
          source: aiResult.source,
          audioBase64: dodoVoice.ok ? dodoVoice.audioBase64 : null,
          mimeType: dodoVoice.mimeType || 'audio/mpeg',
          commentAudioBase64: commentVoice.ok ? commentVoice.audioBase64 : null
        }
      });
    } catch (err) {
      console.warn('[GameEventManager] Error proses AI task:', err.message);
    } finally {
      this.isProcessingAi = false;
      if (this.pendingAiQueue.length > 0) {
        setTimeout(() => this._processNextAiTask(), 150);
      }
    }
  }
}
