const SAVE_KEY = 'dodo_station_live_save_v1';

export function getDefaultState() {
  return {
    money: 0, // Mulai dari Rp 0!
    stationLevel: 0, // Mulai dari Level 0: Tanah kosong!
    viewers: 128,
    likes: 450,
    stats: {
      served: 0,
      accepted: 0,
      rejected: 0,
      missionsCompleted: 0,
      departed: 0 // penumpang berangkat total (HUD Berangkat)
    },
    loyalty: {}, // poin penumpang setia per username {points,served,lastDest}
    residents: [], // v1.4 warga Sobuljou dari penonton live (maks 100 tersimpan)
    construction: null, // v1.5 pekerjaan tukang {targetLevel,paidCost,progress,duration,startedAt,updatedAt}
    waitingTickets: [], // v1.5 penumpang bertiket menunggu kereta {handle,destId}
    activeMissions: [
      {
        uid: 'init_1',
        id: 'serve_passengers',
        title: 'Penjaga Ramah',
        desc: 'Layani 3 penumpang di loket.',
        type: 'serve',
        progress: 0,
        target: 3,
        reward: 12000
      }
    ],
    settings: {
      quality: 'medium',
      sfx: true,
      tts: true, // fallback TTS id-ID; suara host utama Amel (file lokal)
      autoChat: true,
      tiktokUsername: '',
      autoMode: true,
      aiEnabled: true,
      voiceEnabled: true,
      commentReaderEnabled: true,
      narratorMode: 'auto_smart',
      commentPriority: 'balanced',
      stationAtmosphere: true,
      volume: 85,
      serviceSpeedMs: 2000,
      giftRatePerDiamond: 100,
      giftFacilityDiamonds: 30,
      giftSpecialTrainDiamonds: 100
    }
  };
}

export function loadGameState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { state: getDefaultState(), hasExistingSave: false };
    const parsed = JSON.parse(raw);
    // Migrasi v1.4: backup save lama sekali sebelum format warga ditambah
    try {
      if (!localStorage.getItem(SAVE_KEY + '_backup_v131')) {
        localStorage.setItem(SAVE_KEY + '_backup_v131', raw);
      }
    } catch { /* backup gagal tidak boleh menggagalkan load */ }
    const def = getDefaultState();
    const settings = { ...def.settings, ...(parsed.settings || {}) };
    // Migrasi v1.2: save lama menyimpan tts:false sehingga suara host hilang.
    // Nyalakan lagi sekali; setelah itu pilihan pengguna dihormati.
    if (!settings.voiceV12) { settings.tts = true; settings.voiceEnabled = true; settings.voiceV12 = true; }
    return {
      hasExistingSave: true,
      state: {
        ...def,
        ...parsed,
        stats: { ...def.stats, ...(parsed.stats || {}) },
        settings,
        activeMissions: Array.isArray(parsed.activeMissions) ? parsed.activeMissions : def.activeMissions,
        residents: Array.isArray(parsed.residents)
          ? parsed.residents.filter((r) => r && r.handle).slice(-100)
          : [],
        construction: parsed.construction && parsed.construction.targetLevel > (parsed.stationLevel || 0)
          ? parsed.construction : null,
        waitingTickets: Array.isArray(parsed.waitingTickets)
          ? parsed.waitingTickets.filter((t) => t && t.handle).slice(-16) : [],
        loyalty: (parsed.loyalty && typeof parsed.loyalty === 'object' && !Array.isArray(parsed.loyalty))
          ? Object.fromEntries(Object.entries(parsed.loyalty)
              .filter(([k, v]) => k && v && typeof v === 'object')
              .slice(-200)
              .map(([k, v]) => [k, { points: Number(v.points) || 0,
                served: Number(v.served) || 0, lastDest: String(v.lastDest || '') }]))
          : {}
      }
    };
  } catch {
    return { state: getDefaultState(), hasExistingSave: false };
  }
}

export function saveGameState(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearGameState() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Abaikan error storage
  }
}
