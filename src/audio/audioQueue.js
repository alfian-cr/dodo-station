/**
 * AudioQueueManager v1.7.7 (QC statis Inoo Chan atas v1.7.6)
 * Antrean suara prioritas. Jawaban Amel (priority >= 90) adalah URGENT.
 *
 * Perbaikan QC v1.7.6:
 * 1. Dedup HANYA ditandai saat item benar-benar mulai dimainkan.
 *    Item yang dibuang antrean (pruning/clear/drop) tidak memblokir
 *    pengulangan berikutnya; duplikat yang masih menunggu di antrean
 *    tetap ditolak selama item aslinya masih ada.
 * 2. Grup urutan komentar-jawaban: item dengan groupId yang sama
 *    (bacaan Inoo groupOrder 0 + jawaban Amel groupOrder 1) bergerak
 *    sebagai satu unit — prioritas global suara lain tidak bisa
 *    menyisip di tengah grup, dan selama grup aktif dimainkan,
 *    anggota grup berikutnya mendahului semua suara lain.
 *    enqueueGroup() memasukkan pasangan secara atomik.
 * 3. Tidak ada pembuangan diam-diam: setiap item yang dibuang dicatat
 *    di dropLog dengan alasannya (pruning/clear/urgent-drop/dedup).
 *    Cooldown jawaban ditangani pemanggil dengan penundaan, bukan buang.
 *
 * Perbaikan celah QC v1.7.7:
 * 4. Urgent-drop/pruning grup lain TIDAK boleh membuang anggota grup yang
 *    pasangannya masih antre/bermain — jawaban Amel tidak boleh yatim
 *    tanpa bacaan Inoo, berapa pun lama bacaan itu menunggu (>1,5 dtk).
 *    Grup lama selesai sebagai pasangan; pembuangan hanya utuh
 *    (clear) dengan log alasan per anggota.
 * 5. enqueueGroup atomik terhadap dedup: bila bacaan Inoo ter-dedup
 *    (sudah dimainkan / masih antre), SELURUH pasangan ditolak dan
 *    dicatat — jawaban Amel tidak bunyi sendiri tanpa konteks.
 *
 * Tetap dari v1.6.2: bacaan Inoo dibatasi maxDurationMs, watchdog hanya
 * membatalkan ucapan macet, file suara gagal selalu fallback TTS id-ID.
 */

const URGENT_PRIORITY = 90;
const DROPPABLE_KINDS = new Set(['inoo_read', 'announcement', 'joke', 'bell', 'resident_settle', 'dest_intro']);

export class AudioQueueManager {
  constructor(soundEngine, options = {}) {
    this.sound = soundEngine;
    this.gapMs = options.gapMs ?? 180;
    this.maxQueueSize = options.maxQueueSize ?? 8;
    this.maxAgeMs = options.maxAgeMs ?? 25000; // komentar basi dibuang utuh dgn alasan

    this.queue = [];
    this.isPlaying = false;
    this.current = null;
    this.spokenHistory = new Map();
    this.enabled = true;
    this.timingLog = [];
    this.dropLog = [];
    this._seq = 0;
    this._groupSeq = 0;
    this.activeGroupId = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) this.clear();
  }

  setGapMs(ms) {
    this.gapMs = Math.max(80, Math.min(2000, Number(ms) || 180));
  }

  _logDrop(item, reason) {
    this.dropLog.push({
      kind: item?.kind || 'voice',
      text: String(item?.text || '').slice(0, 80),
      dedupKey: item?.dedupKey || null,
      groupId: item?.groupId || null,
      reason,
      at: Date.now()
    });
    if (this.dropLog.length > 80) this.dropLog.shift();
  }

  clear() {
    const dropped = this.queue;
    this.queue = [];
    for (const item of dropped) {
      this._logDrop(item, 'clear');
      try { item.onEnd?.(); } catch {}
    }
  }

  getQueueSize() {
    return this.queue.length;
  }

  _rememberKey(key) {
    if (!key) return;
    this.spokenHistory.set(key, Date.now());
    if (this.spokenHistory.size > 160) {
      const oldest = this.spokenHistory.keys().next().value;
      this.spokenHistory.delete(oldest);
    }
  }

  hasSpoken(key, windowMs = null) {
    if (!key || !this.spokenHistory.has(key)) return false;
    if (!windowMs) return true;
    return Date.now() - this.spokenHistory.get(key) < windowMs;
  }

  // Anggota grup yang pasangannya masih antre atau sedang dimainkan:
  // tidak boleh dibuang sendirian (menyisakan pasangan yatim).
  _hasGroupPartner(q) {
    if (!q?.groupId) return false;
    if (this.current?.item && this.current.item !== q
        && this.current.item.groupId === q.groupId) return true;
    return this.queue.some((o) => o !== q && o.groupId === q.groupId);
  }

  _dropQueued(predicate, reason = 'urgent-drop') {
    const kept = [];
    for (const q of this.queue) {
      if (predicate(q)) {
        this._logDrop(q, reason);
        try { q.onEnd?.(); } catch {}
      } else kept.push(q);
    }
    this.queue = kept;
  }

  /**
   * Urutkan antrean. Unit urutan = grup (groupId sama) atau item tunggal.
   * - Anggota grup aktif (sedang dimainkan) selalu paling depan.
   * - Grup dibandingkan sebagai unit: prioritas efektif = prioritas
   *   tertinggi anggotanya, jangkar waktu = anggota paling awal masuk.
   *   Suara lain boleh mendahului grup utuh, tapi tidak menyisip di tengah.
   * - Di dalam grup: groupOrder, lalu urutan masuk.
   */
  _sortQueue() {
    const stats = new Map();
    for (const q of this.queue) {
      if (!q.groupId) continue;
      const s = stats.get(q.groupId) || { prio: -Infinity, anchor: Infinity };
      s.prio = Math.max(s.prio, q.priority ?? 50);
      s.anchor = Math.min(s.anchor, q.seq);
      stats.set(q.groupId, s);
    }
    const unitOf = (q) => {
      if (q.groupId && q.groupId === this.activeGroupId) {
        return { tier: 0, prio: Infinity, anchor: -Infinity };
      }
      if (q.groupId) {
        const s = stats.get(q.groupId);
        return { tier: 1, prio: s.prio, anchor: s.anchor };
      }
      return { tier: 1, prio: q.priority ?? 50, anchor: q.seq };
    };
    this.queue.sort((a, b) => {
      const ua = unitOf(a);
      const ub = unitOf(b);
      if (ua.tier !== ub.tier) return ua.tier - ub.tier;
      const sameUnit = a.groupId && a.groupId === b.groupId;
      if (!sameUnit) {
        if (ub.prio !== ua.prio) return ub.prio - ua.prio;
        if (ua.anchor !== ub.anchor) return ua.anchor - ub.anchor;
      }
      const oa = a.groupOrder ?? 0;
      const ob = b.groupOrder ?? 0;
      if (oa !== ob) return oa - ob;
      return a.seq - b.seq;
    });
  }

  // Buang item/grup yang menunggu terlalu lama (basi): grup dibuang
  // UTUH supaya tidak ada jawaban yatim; alasan tercatat di dropLog.
  _pruneStale(now = Date.now()) {
    const staleGroups = new Set(this.queue
      .filter((q) => q.groupId && now - q.enqueuedAt > (q.maxAgeMs ?? this.maxAgeMs))
      .map((q) => q.groupId));
    this._dropQueued((q) => (q.groupId && staleGroups.has(q.groupId))
      || (!q.groupId && now - q.enqueuedAt > (q.maxAgeMs ?? this.maxAgeMs)),
      'basi-umur-antrean');
  }

  enqueue(item) {
    this._pruneStale();
    if (!this.enabled || !item || !item.text) return false;
    const priority = item.priority ?? 50;
    const urgent = priority >= URGENT_PRIORITY;

    // Dedup: hanya melawan yang BENAR-BENAR sudah dimainkan (spokenHistory
    // diisi saat mulai main) atau duplikat yang masih menunggu di antrean.
    if (item.dedupKey && this.hasSpoken(item.dedupKey, item.dedupWindowMs || null)) {
      this._logDrop(item, 'dedup-sudah-dimainkan');
      return false;
    }
    if (item.dedupKey && this.queue.some((q) => q.dedupKey === item.dedupKey)) {
      this._logDrop(item, 'dedup-masih-antre');
      return false;
    }

    const entry = {
      priority: 50,
      profile: 'amel',
      ...item,
      enqueuedAt: Date.now(),
      seq: this._seq++
    };

    if (urgent) {
      // Buang bacaan/pengumuman lama agar Amel tidak telat, TAPI jangan
      // pernah membuang pasangan grup sendiri, dan bacaan Inoo yang baru
      // masuk (<1,5 dtk) tetap dijaga.
      this._dropQueued((q) => DROPPABLE_KINDS.has(q.kind)
        && !(entry.groupId && q.groupId === entry.groupId)
        // v1.7.7 celah 1: bacaan grup lama yang pasangannya (jawaban
        // Amel) masih antre tidak boleh dibuang urgent grup lain,
        // walau sudah menunggu >1,5 detik. Pasangan selesai utuh.
        && !this._hasGroupPartner(q)
        && !(q.kind === 'inoo_read' && Date.now() - q.enqueuedAt < 1500));
      const cur = this.current?.item;
      if (cur && (cur.priority ?? 50) < URGENT_PRIORITY
          && cur.kind !== 'amel_reply' && cur.kind !== 'host_answer'
          && !cur.groupId
          // Bacaan Inoo yang pasangannya masih antre tidak dipotong di
          // tengah grup; maxDurationMs-nya pendek, jawaban menyusul utuh.
          && !(cur.groupId && this.queue.some((q) => q.groupId === cur.groupId))) {
        this.current.interrupt();
      }
    }

    this.queue.push(entry);
    this._sortQueue();

    while (this.queue.length > this.maxQueueSize) {
      // Pruning dari belakang: hanya non-urgent dan bukan anggota grup
      // yang punya anggota urgent (pasangan komentar-jawaban utuh).
      const urgentGroups = new Set(
        this.queue.filter((q) => q.groupId && (q.priority ?? 50) >= URGENT_PRIORITY)
          .map((q) => q.groupId));
      let idx = -1;
      for (let i = this.queue.length - 1; i >= 0; i--) {
        const q = this.queue[i];
        if ((q.priority ?? 50) < URGENT_PRIORITY
            && !(q.groupId && urgentGroups.has(q.groupId))
            && !this._hasGroupPartner(q)) { idx = i; break; }
      }
      if (idx < 0) {
        // Antrean penuh grup urgent: buang grup tertua UTUH (bukan
        // aktif, bukan yang baru masuk) agar antrean tidak membengkak
        // tak terbatas saat 100 komentar masuk; alasan tercatat.
        const oldest = this.queue.find((q) => q.groupId
          && q.groupId !== this.activeGroupId && q.groupId !== entry.groupId);
        if (!oldest) break;
        this._dropQueued((q) => q.groupId === oldest.groupId, 'pruning-grup-tertua-penuh');
        continue;
      }
      const [dropped] = this.queue.splice(idx, 1);
      this._logDrop(dropped, 'pruning-antrean-penuh');
      try { dropped?.onEnd?.(); } catch {}
      // Catatan QC: dropped.dedupKey TIDAK ditandai spoken, jadi
      // pengulangan berikutnya tidak terblokir.
    }

    const stillQueued = this.queue.includes(entry) || this.current?.item === entry;
    this._processNext();
    return stillQueued || this.current?.item === entry;
  }

  /**
   * Masukkan pasangan komentar-jawaban sebagai satu grup urutan atomik.
   * items[0] dibaca/dimainkan dulu, items[1] menyusul tanpa disalip.
   * Mengembalikan groupId, atau null bila tidak ada yang masuk antrean.
   */
  enqueueGroup(items) {
    const list = (items || []).filter(Boolean);
    if (!list.length) return null;
    const groupId = `grp-${Date.now()}-${this._groupSeq++}`;
    // v1.7.7 celah 2: periksa dedup/validitas SELURUH pasangan sebelum
    // ada yang masuk. Bila bacaan Inoo ter-dedup, jawaban Amel ikut
    // ditolak (tercatat), tidak bunyi sendiri tanpa konteks.
    const seenKeys = new Set();
    let rejectReason = null;
    for (const item of list) {
      if (!this.enabled || !item.text) { rejectReason = 'grup-tidak-valid'; break; }
      if (!item.dedupKey) continue;
      if (seenKeys.has(item.dedupKey)) { rejectReason = 'dedup-masih-antre'; break; }
      seenKeys.add(item.dedupKey);
      if (this.hasSpoken(item.dedupKey, item.dedupWindowMs || null)) {
        rejectReason = 'dedup-sudah-dimainkan'; break;
      }
      if (this.queue.some((q) => q.dedupKey === item.dedupKey)
          || this.current?.item?.dedupKey === item.dedupKey) {
        rejectReason = 'dedup-masih-antre'; break;
      }
    }
    if (rejectReason) {
      for (const item of list) {
        this._logDrop({ ...item, groupId },
          rejectReason === 'grup-tidak-valid' ? rejectReason
            : item.dedupKey && seenKeys.has(item.dedupKey)
            && (this.hasSpoken(item.dedupKey, item.dedupWindowMs || null)
              || this.queue.some((q) => q.dedupKey === item.dedupKey)
              || this.current?.item?.dedupKey === item.dedupKey)
            ? rejectReason : 'dedup-pasangan-grup');
      }
      return null;
    }
    let accepted = 0;
    list.forEach((item, i) => {
      const ok = this.enqueue({
        ...item,
        groupId,
        groupOrder: item.groupOrder ?? i,
        groupLast: i === list.length - 1
      });
      if (ok) accepted++;
    });
    return accepted ? groupId : null;
  }

  _expectedMs(item) {
    let chars = String(item.text || '').length;
    if (item.segments?.length) {
      chars = Math.max(chars, item.segments.reduce(
        (n, s) => n + String(s.tts || s.text || '').length + (s.voiceId ? 55 : 0), 0));
    }
    return Math.min(40000, Math.max(8000, chars * 240 + 3000));
  }

  async _processNext() {
    if (this.isPlaying || this.queue.length === 0) return;
    this.isPlaying = true;
    this._pruneStale();
    if (!this.queue.length) { this.isPlaying = false; return; }
    this._sortQueue();
    const item = this.queue.shift();
    const startedAt = Date.now();
    // QC poin 1: dedup ditandai SEKARANG, saat item benar-benar dimainkan,
    // bukan saat enqueue. Item terbuang tidak pernah sampai sini.
    if (item.dedupKey) this._rememberKey(item.dedupKey);
    if (item.groupId) this.activeGroupId = item.groupId;
    this.timingLog.push({
      kind: item.kind || 'voice', priority: item.priority ?? 50,
      groupId: item.groupId || null,
      enqueuedAt: item.enqueuedAt, startedAt, waitMs: startedAt - item.enqueuedAt
    });
    if (this.timingLog.length > 60) this.timingLog.shift();

    let endCalled = false;
    const origOnEnd = item.onEnd;
    item.onEnd = () => { if (!endCalled) { endCalled = true; try { origOnEnd?.(); } catch {} } };

    let resolveRace;
    const raceDone = new Promise((r) => { resolveRace = r; });
    let finished = false;
    let watchdogTimer = null;
    let maxTimer = null;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(watchdogTimer);
      clearTimeout(maxTimer);
      item.onEnd();
      resolveRace();
    };
    const interrupt = () => {
      try { this.sound.cancelCurrentVoice?.(); } catch {}
      finish();
    };
    this.current = { item, interrupt };

    if (item.maxDurationMs) maxTimer = setTimeout(interrupt, item.maxDurationMs);

    // Timeout per ucapan: pengaman macet, bukan pemotong bacaan normal.
    const hardCapAt = startedAt + Math.min(20000, this._expectedMs(item) + 5000);
    const armWatchdog = (ms) => {
      watchdogTimer = setTimeout(() => {
        let active = false;
        try { active = Boolean(this.sound.isVoiceActive?.()); } catch {}
        if (active && Date.now() < hardCapAt) { armWatchdog(3000); return; }
        interrupt();
      }, ms);
    };
    armWatchdog(this._expectedMs(item));

    try {
      await Promise.race([
        (async () => {
          if (item.preChime) {
            this.sound.playStationChime();
            await new Promise((r) => setTimeout(r, 500));
          }
          let played = false;
          if (item.segments?.length) {
            played = await this.sound.speakSegmentsPromise(
              item.segments, item.profile, item.onStart, null);
          } else if (item.voiceId) {
            played = await this.sound.playVoiceFilePromise(item.voiceId, item.onStart, null);
          }
          if (!played && item.audioBase64) {
            played = await this.sound.playVoiceAudioPromise(
              item.audioBase64, item.mimeType || 'audio/mpeg', item.onStart, null);
          }
          if (!played) {
            await this.sound.speakPromise(item.text, item.profile, item.onStart, null);
          }
        })(),
        raceDone
      ]);
    } catch {
    } finally {
      finish();
      this.current = null;
      // Grup selesai bila ini anggota terakhir atau tidak ada lagi
      // anggota grup yang menunggu.
      if (item.groupId && this.activeGroupId === item.groupId
          && (item.groupLast || !this.queue.some((q) => q.groupId === item.groupId))) {
        this.activeGroupId = null;
      }
      const gap = item.gapAfterMs ?? ((item.priority ?? 50) >= URGENT_PRIORITY ? 120 : this.gapMs);
      await new Promise((r) => setTimeout(r, gap));
      this.isPlaying = false;
      if (this.queue.length > 0) this._processNext();
    }
  }
}
