import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  MISSION_TEMPLATES,
  STATION_LEVELS,
  formatRupiah,
  generateKeeperResponse
} from '../data/gameData.js';
import {
  createKeeperCharacter,
  createPassengerCharacter,
  updateCharacterAnimation
} from '../scene/characterBuilder.js';
import {
  ParticlePool,
  TrainController,
  buildLivingEnvironment,
  buildStationForLevel
} from '../scene/stationBuilder.js';

const QUEUE_SPOTS = [
  new THREE.Vector3(0, 0, 1.8), // Posisi depan loket
  new THREE.Vector3(0, 0, 3.6), // Antre 1
  new THREE.Vector3(0, 0, 5.4)  // Antre 2
];

export class GameEngine {
  constructor({ container, state, sound, audioQueue = null, onStateChanged, onUIEvent }) {
    this.container = container;
    this.state = state;
    this.sound = sound;
    this.audioQueue = audioQueue;
    this.onStateChanged = onStateChanged;
    this.onUIEvent = onUIEvent;

    this.running = false;
    this.pausedByVisibility = false;
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this.passengers = []; // { char, req, phase, targetPos, reactTimer, accepted }
    this.pendingRequests = []; // Antrean komentar tambahan agar komentar LIVE diproses satu per satu
    this.bonusDrops = []; // { mesh, reward, life }
    this.dropSpawnTimer = 11;

    this.keeperActionTimer = 0;
    this.serveCombo = 0; // v1.3: combo melayani cepat (tidak disimpan, save lama aman)
    this.lastServeAt = -99;
    this.isKeeperSpeaking = false;
    this.bellBounceTimer = 0;
    this.isResolvingDecision = false;
    this.autoServeTimer = null;

    this._initThree();
    this._initScene();
    this._initControls();
    this._initRaycaster();
    this.applyQuality(this.state.settings.quality || 'medium');
    this.rebuildStation(false);

    window.addEventListener('resize', this._handleResize);
    document.addEventListener('visibilitychange', this._handleVisibility);
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0xa5d8ff, 0.011);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    // FOV sempit memberi efek isometric diorama sinematik
    this.camera = new THREE.PerspectiveCamera(w < h ? 40 : 32, w / h, 0.5, 160); // FOV adaptif portrait/landscape
    this._setDefaultCamera();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // HDR look: tone mapping filmik + ruang warna sRGB + exposure seimbang
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22; // v1.3 polish HDR
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.useLegacyLights = false;

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.pausedByVisibility = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.pausedByVisibility = false;
      this.clock.getDelta();
    });

    this.container.appendChild(this.renderer.domElement);
  }

  _setDefaultCamera() {
    const isPortrait = (this.container.clientHeight || window.innerHeight) > (this.container.clientWidth || window.innerWidth);
    if (isPortrait) {
      this.camera.position.set(13.5, 12.5, 16); // portrait lebih dekat, karakter terbaca
    } else {
      this.camera.position.set(13, 12, 15);
    }
  }

  _initScene() {
    // Pencahayaan realistis hangat
    const hemi = new THREE.HemisphereLight(0xbfdbfe, 0x65a30d, 0.85);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff2d9, 2.6);
    this.sunLight.position.set(14, 22, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const d = 16;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.radius = 4;
    this.scene.add(this.sunLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.9);
    rimLight.position.set(-14, 10, -14);
    this.scene.add(rimLight);

    // Fill light hangat dari depan agar wajah karakter tidak gelap (3-point)
    const fillLight = new THREE.DirectionalLight(0xffe4c7, 0.55);
    fillLight.position.set(6, 8, 18);
    this.scene.add(fillLight);

    this.env = buildLivingEnvironment(this.scene);

    // Karakter utama Amel, penjaga loket Sobuljou
    this.keeper = createKeeperCharacter();
    this.keeper.root.position.set(0, 0, -0.9);
    this.scene.add(this.keeper.root);

    // Kereta api & sistem partikel
    this.train = new TrainController(this.scene);
    this.train.onHornCallback = () => this.sound.playTrainHorn();
    this.particles = new ParticlePool(this.scene, 64);

    this.stationRoot = null;
    this.stationRefs = null;
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.05, 0.3);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 32;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.42;
    this.controls.minAzimuthAngle = -Math.PI * 0.35;
    this.controls.maxAzimuthAngle = Math.PI * 0.45;
    this.controls.update();
  }

  resetCamera() {
    this._setDefaultCamera();
    this.controls.target.set(0, 1.3, 0.3);
    this.controls.update();
    this.sound.playPop();
  }

  _initRaycaster() {
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
    });

    canvas.addEventListener('pointerup', (e) => {
      // Bedakan ketukan (tap) dengan geser kamera (drag)
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 10) return;

      const rect = canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.scene.children, true);
      for (const hit of hits) {
        const type = hit.object.userData?.interactType;
        if (type) {
          this._handleWorldTap(type, hit.object);
          break;
        }
      }
    });
  }

  _handleWorldTap(type, hitObj) {
    this.sound.unlock();
    if (type === 'bell') {
      this.triggerBellOrHorn();
    } else if (type === 'keeper') {
      this.keeper.state = 'wave';
      this.keeperActionTimer = 1.4;
      this.sound.playChatter(380);
      const jokes = [
        'Halo penonton! Jangan lupa tap-tap layar biar stasiun makin rame!',
        'Amel siap jaga loket Sobuljou, dari tanah kosong sampai luar angkasa!',
        'Ada yang mau ke Turki? Tunggu stasiun naik level ya, ges ya!'
      ];
      const ji = Math.floor(Math.random() * jokes.length);
      const msg = jokes[ji];
      this.onUIEvent('keeperSpeak', { text: msg, tag: 'Sapaan', tagClass: 'tag-mission' });
      this.audioQueue?.enqueue({
        kind: 'joke', profile: 'dodo', priority: 70,
        text: msg, voiceId: `joke_${ji + 1}`,
        onStart: () => this.startKeeperSpeaking(),
        onEnd: () => this.stopKeeperSpeaking()
      });
    } else if (type === 'train') {
      this.sound.playTrainHorn();
      this.particles.burst(this.train.group.position.x + 6, 2.5, -5.8, 0xe2e8f0, 12, 3.0);
      this.onUIEvent('toast', { text: '🚂 Tuuuut! Masinis menyapa penonton LIVE!', kind: 'info' });
    } else if (type === 'booth') {
      this.sound.playStamp();
      this.keeper.state = 'stamp';
      this.keeperActionTimer = 0.8;
      this.particles.burst(0, 1.2, 0.25, 0x38bdf8, 8, 2.5);
    } else if (type === 'gift') {
      this._collectBonusDrop(hitObj);
    }
  }

  applyQuality(preset) {
    this.state.settings.quality = preset;
    const dpr = window.devicePixelRatio || 1;
    if (preset === 'low') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
    } else if (preset === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 2.0));
      this.renderer.shadowMap.enabled = true;
      if (this.sunLight) {
        this.sunLight.shadow.mapSize.set(2048, 2048); // v1.3 bayangan lebih halus di kualitas tinggi
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    } else {
      // 'medium' optimal untuk Android kelas menengah (OPPO A78 5G)
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      if (this.sunLight) {
        this.sunLight.shadow.mapSize.set(512, 512);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this._handleResize();
  }

  _handleVisibility = () => {
    if (document.hidden) {
      this.pausedByVisibility = true;
    } else {
      this.pausedByVisibility = false;
      this.clock.getDelta();
    }
  };

  _handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    // Jaga framing proporsional: portrait FOV lebih lebar, landscape sinematik
    this.camera.fov = w < h ? 40 : 32;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  rebuildStation(withCelebration = true) {
    if (this.stationRoot) {
      this.scene.remove(this.stationRoot);
      this.stationRoot.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
    const lvl = this.state.stationLevel;
    this.stationRefs = buildStationForLevel(lvl, this.env);
    this.stationRoot = this.stationRefs.group;
    this.scene.add(this.stationRoot);

    // Ubah nuansa langit jadi futuristik di Level 7
    if (lvl >= 7) {
      this.scene.background.setHex(0x0f172a);
      this.scene.fog.color.setHex(0x1e1b4b);
    } else {
      this.scene.background.setHex(0x87ceeb);
      this.scene.fog.color.setHex(0xa5d8ff);
    }

    this.train.setStationLevel(lvl);

    if (withCelebration) {
      this.particles.burst(0, 1.8, 0, 0xfacc15, 28, 6.5);
      this.particles.burst(-2, 1.5, -1, 0x22d3ee, 18, 5.5);
      this.particles.burst(2, 1.5, -1, 0xf472b6, 18, 5.5);
      this.keeper.state = 'happy';
      this.keeperActionTimer = 2.0;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this._loop();
  }

  _loop = () => {
    if (!this.running) return;
    requestAnimationFrame(this._loop);
    if (this.pausedByVisibility) return;

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    this._update(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  _update(dt) {
    this.env.update(this.elapsed, dt);
    if (this.stationRefs?.update) {
      this.stationRefs.update(this.elapsed);
    }

    // Animasi bel memantul saat ditekan
    if (this.bellBounceTimer > 0 && this.stationRefs?.bellMesh) {
      this.bellBounceTimer -= dt;
      const s = 1 + Math.sin(this.bellBounceTimer * 35) * 0.16;
      this.stationRefs.bellMesh.scale.set(s, 1 / s, s);
      if (this.bellBounceTimer <= 0) {
        this.stationRefs.bellMesh.scale.set(1, 1, 1);
      }
    }

    // Animasi Mas Dodo
    if (this.isKeeperSpeaking) {
      this.keeper.state = 'talk';
    } else if (this.keeperActionTimer > 0) {
      this.keeperActionTimer -= dt;
      if (this.keeperActionTimer <= 0) {
        this.keeper.state = 'idle';
      }
    }
    if (this.serveCombo > 0 && this.elapsed - this.lastServeAt > 12) this.serveCombo = 0;
    updateCharacterAnimation(this.keeper, dt, this.elapsed);

    // Update kereta
    const trainInfo = this.train.update(dt, this.elapsed);
    this.onUIEvent('trainStatus', trainInfo);

    // Update penumpang dalam antrean
    this._updatePassengers(dt);

    // Spawn bonus 3D drop (koin / kotak hadiah di plaza)
    this._updateBonusDrops(dt);

    // Partikel
    this.particles.update(dt);
  }

  startKeeperSpeaking() {
    this.isKeeperSpeaking = true;
    this.keeper.state = 'talk';
  }

  stopKeeperSpeaking() {
    this.isKeeperSpeaking = false;
    if (this.keeperActionTimer <= 0) {
      this.keeper.state = 'idle';
    }
  }

  getQueueCount() {
    return (
      this.passengers.filter((p) => p.phase === 'ENTERING' || p.phase === 'AT_COUNTER' || p.phase === 'WAITING').length +
      this.pendingRequests.length
    );
  }

  getFrontPassenger() {
    return this.passengers.find((p) => p.phase === 'AT_COUNTER') || null;
  }

  enqueuePassenger(req, prioritize = false) {
    const activeQueue = this.passengers.filter((p) => p.phase === 'ENTERING' || p.phase === 'WAITING' || p.phase === 'AT_COUNTER');
    if (activeQueue.length >= QUEUE_SPOTS.length) {
      if (prioritize) {
        this.pendingRequests.unshift(req);
      } else if (this.pendingRequests.length < 25) {
        this.pendingRequests.push(req);
      }
      return;
    }

    const char = createPassengerCharacter();
    char.root.position.set((Math.random() - 0.5) * 2.5, 0, 12.5);
    char.state = 'walk';
    this.scene.add(char.root);

    const slotIdx = Math.min(activeQueue.length, QUEUE_SPOTS.length - 1);
    const pObj = {
      char,
      req,
      phase: 'ENTERING', // ENTERING | WAITING | AT_COUNTER | REACTING | LEAVING
      slotIdx,
      targetPos: QUEUE_SPOTS[slotIdx].clone(),
      reactTimer: 0,
      accepted: false
    };

    this.passengers.push(pObj);
    this._recomputeQueueSlots();
  }

  attachAiDecision(aiPayload) {
    if (!aiPayload) return;
    const matchTarget = (req) =>
      req &&
      ((aiPayload.commentId && req.commentId === aiPayload.commentId) ||
        (req.handle === aiPayload.username && req.text === aiPayload.comment));

    const pObj = this.passengers.find((p) => matchTarget(p.req));
    if (pObj) {
      pObj.req.aiResult = aiPayload;
      if (pObj.phase === 'AT_COUNTER') {
        this._scheduleAutoServeIfEnabled(pObj);
      }
      return;
    }

    const pending = this.pendingRequests.find((r) => matchTarget(r));
    if (pending) {
      pending.aiResult = aiPayload;
    }
  }

  _scheduleAutoServeIfEnabled(frontObj) {
    if (!this.state.settings.autoMode || !frontObj || frontObj.phase !== 'AT_COUNTER') return;
    if (this.autoServeTimer) {
      clearTimeout(this.autoServeTimer);
      this.autoServeTimer = null;
    }

    const baseDelay = Math.max(800, Number(this.state.settings.serviceSpeedMs || 2000));
    if (!frontObj.req.aiResult) {
      // Fallback otomatis bila backend AI belum merespons / sedang offline
      this.autoServeTimer = setTimeout(() => {
        this.autoServeTimer = null;
        const currentFront = this.getFrontPassenger();
        if (currentFront === frontObj && this.state.settings.autoMode && !this.isResolvingDecision) {
          if (frontObj.req.aiResult) {
            this.resolveDecision(frontObj.req.aiResult.decision, frontObj.req.aiResult);
          } else {
            const supported = this.state.stationLevel >= frontObj.req.destination.minLevel;
            const fallbackDecision = supported ? 'ACCEPT' : Math.random() < 0.25 ? 'MISSION' : 'REJECT';
            this.resolveDecision(fallbackDecision, null);
          }
        }
      }, baseDelay + 1400);
      return;
    }

    this.autoServeTimer = setTimeout(() => {
      this.autoServeTimer = null;
      const currentFront = this.getFrontPassenger();
      if (currentFront === frontObj && this.state.settings.autoMode && !this.isResolvingDecision) {
        this.resolveDecision(frontObj.req.aiResult.decision, frontObj.req.aiResult);
      }
    }, baseDelay);
  }

  _recomputeQueueSlots() {
    let waitingList = this.passengers.filter(
      (p) => p.phase === 'ENTERING' || p.phase === 'WAITING' || p.phase === 'AT_COUNTER'
    );
    while (waitingList.length < QUEUE_SPOTS.length && this.pendingRequests.length > 0) {
      const nextReq = this.pendingRequests.shift();
      this.enqueuePassenger(nextReq, false);
      waitingList = this.passengers.filter(
        (p) => p.phase === 'ENTERING' || p.phase === 'WAITING' || p.phase === 'AT_COUNTER'
      );
    }

    waitingList.forEach((p, idx) => {
      if (idx < QUEUE_SPOTS.length) {
        p.slotIdx = idx;
        p.targetPos.copy(QUEUE_SPOTS[idx]);
        if (p.phase === 'WAITING' && idx === 0) {
          p.phase = 'ENTERING';
        }
      }
    });
  }

  _updatePassengers(dt) {
    let frontChanged = false;

    for (let i = this.passengers.length - 1; i >= 0; i--) {
      const p = this.passengers[i];
      const pos = p.char.root.position;

      if (p.phase === 'ENTERING' || p.phase === 'WAITING') {
        const dx = p.targetPos.x - pos.x;
        const dz = p.targetPos.z - pos.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.12) {
          const speed = 3.2;
          pos.x += (dx / dist) * speed * dt;
          pos.z += (dz / dist) * speed * dt;
          p.char.root.rotation.y = Math.atan2(dx, dz);
          p.char.state = 'walk';
        } else {
          pos.copy(p.targetPos);
          // Menghadap Mas Dodo (-Z)
          p.char.root.rotation.y = Math.PI;
          if (p.slotIdx === 0) {
            if (p.phase !== 'AT_COUNTER') {
              p.phase = 'AT_COUNTER';
              p.char.state = 'talk';
              frontChanged = true;
              this.sound.playChatter(460);
            }
          } else {
            p.phase = 'WAITING';
            p.char.state = 'idle';
          }
        }
      } else if (p.phase === 'AT_COUNTER') {
        p.char.state = 'talk';
      } else if (p.phase === 'REACTING') {
        p.reactTimer -= dt;
        if (p.reactTimer <= 0) {
          p.phase = 'LEAVING';
          if (p.accepted && this.state.stationLevel >= 2) {
            // Jalan memutari loket menuju peron / kereta
            p.targetPos.set(Math.random() < 0.5 ? -3.4 : 3.4, 0, -3.4);
          } else {
            // Keluar lewat jalur samping
            p.targetPos.set(p.accepted ? 8.5 : -8.5, 0, 11.5);
          }
        }
      } else if (p.phase === 'LEAVING') {
        const dx = p.targetPos.x - pos.x;
        const dz = p.targetPos.z - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.2) {
          const speed = 3.6;
          pos.x += (dx / dist) * speed * dt;
          pos.z += (dz / dist) * speed * dt;
          p.char.root.rotation.y = Math.atan2(dx, dz);
          p.char.state = 'walk';
        } else {
          this.scene.remove(p.char.root);
          this.passengers.splice(i, 1);
          continue;
        }
      }

      updateCharacterAnimation(p.char, dt, this.elapsed);
    }

    if (frontChanged) {
      const front = this.getFrontPassenger();
      this.onUIEvent('frontPassenger', front ? front.req : null);
      if (front) {
        this._scheduleAutoServeIfEnabled(front);
      }
    }
  }

  _updateBonusDrops(dt) {
    this.dropSpawnTimer -= dt;
    if (this.dropSpawnTimer <= 0 && this.bonusDrops.length < 2) {
      this.dropSpawnTimer = 14 + Math.random() * 10;
      const coinGroup = new THREE.Group();
      const coin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.4, 0.12, 14),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          roughness: 0.25,
          metalness: 0.75,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.35
        })
      );
      coin.rotation.x = Math.PI / 2;
      coinGroup.add(coin);
      coinGroup.position.set((Math.random() > 0.5 ? 1 : -1) * (2.6 + Math.random() * 2.5), 0.85, 2.2 + Math.random() * 2.5);
      coinGroup.traverse((o) => {
        o.userData.interactType = 'gift';
      });
      this.scene.add(coinGroup);

      const reward = Math.round((3000 + Math.random() * 4000) * STATION_LEVELS[this.state.stationLevel].multiplier);
      this.bonusDrops.push({ mesh: coinGroup, reward, life: 16 });
    }

    for (let i = this.bonusDrops.length - 1; i >= 0; i--) {
      const drop = this.bonusDrops[i];
      drop.life -= dt;
      drop.mesh.rotation.y += 2.2 * dt;
      drop.mesh.position.y = 0.85 + Math.sin(this.elapsed * 3.5 + i) * 0.16;
      if (drop.life <= 0) {
        this.scene.remove(drop.mesh);
        this.bonusDrops.splice(i, 1);
      }
    }
  }

  _collectBonusDrop(hitObj) {
    const idx = this.bonusDrops.findIndex((d) => d.mesh === hitObj || d.mesh.children.includes(hitObj));
    if (idx === -1) return;
    const drop = this.bonusDrops[idx];
    this.particles.burst(drop.mesh.position.x, drop.mesh.position.y, drop.mesh.position.z, 0xfacc15, 14, 4);
    this.scene.remove(drop.mesh);
    this.bonusDrops.splice(idx, 1);

    this.state.money += drop.reward;
    this.sound.playCash();
    this.onUIEvent('toast', { text: `🪙 Bonus Koin Plaza! +${formatRupiah(drop.reward)}`, kind: 'money' });
    this.onStateChanged();
  }

  /**
   * Menangani event Gift nyata dari TikTok LIVE dengan nominal dinamis dari pengaturan.
   */
  applyTikTokGift({ sender, giftName, totalDiamonds, repeatCount }) {
    const rate = Math.max(1, Number(this.state.settings.giftRatePerDiamond || 100));
    const facilityThreshold = Math.max(1, Number(this.state.settings.giftFacilityDiamonds || 30));
    const trainThreshold = Math.max(1, Number(this.state.settings.giftSpecialTrainDiamonds || 100));

    const reward = Math.round(totalDiamonds * rate);
    this.state.money += reward;
    this.state.likes += Math.max(10, totalDiamonds * 5);
    this.sound.playGift();
    this.particles.burst(0, 2.0, 0.5, 0xf472b6, 18, 5);

    // Gift besar: Kereta Spesial!
    if (totalDiamonds >= trainThreshold) {
      if (this.state.stationLevel >= 3) {
        this.train.triggerArrival();
      }
      this.sound.playTrainHorn();
      this.particles.burst(0, 2.5, -4, 0xfacc15, 28, 7);
      this.onUIEvent('toast', {
        text: `🚄 KERETA SPESIAL dari ${sender} (${giftName} x${repeatCount})!`,
        kind: 'upgrade'
      });
    }

    // Gift tertentu: Pembangunan fasilitas / dorongan upgrade stasiun!
    if (totalDiamonds >= facilityThreshold) {
      const nextLvl = this.state.stationLevel + 1;
      const nextCfg = STATION_LEVELS[nextLvl];
      if (nextCfg && this.state.money >= nextCfg.cost) {
        this.upgradeStation();
      } else {
        const bonusSubsidy = Math.round(reward * 0.5);
        this.state.money += bonusSubsidy;
        this.onUIEvent('toast', {
          text: `🏗️ Dana Fasilitas dari ${sender}! Bonus +${formatRupiah(bonusSubsidy)}`,
          kind: 'upgrade'
        });
      }
    }

    this.onStateChanged();
    return reward;
  }

  /**
   * Memproses keputusan pemain atau Auto Mode: ACCEPT, REJECT, atau MISSION.
   */
  resolveDecision(decision, aiOverride = null) {
    const front = this.getFrontPassenger();
    if (!front || this.isResolvingDecision) return;

    if (this.autoServeTimer) {
      clearTimeout(this.autoServeTimer);
      this.autoServeTimer = null;
    }

    this.isResolvingDecision = true;
    const lvl = this.state.stationLevel;
    const levelCfg = STATION_LEVELS[lvl];
    const dest = front.req.destination;
    const routeSupported = lvl >= dest.minLevel;

    const replyText = aiOverride?.reply || generateKeeperResponse(dest, decision, lvl);
    let earned = 0;
    let hypeLikes = 0;
    let tagLabel = 'DITERIMA';
    let tagClass = 'tag-accept';

    this.state.stats.served += 1;

    if (decision === 'ACCEPT') {
      this.state.stats.accepted += 1;
      const base = routeSupported ? dest.baseFare : Math.max(3500, Math.round(dest.baseFare * 0.55));
      earned = Math.round(base * levelCfg.multiplier);
      hypeLikes = routeSupported ? 25 : 14;
      front.accepted = true;
      front.char.state = 'happy';
      this.keeper.state = 'stamp';
      this.keeperActionTimer = 1.2;
      this.sound.playAccept();
      this.particles.burst(0, 1.3, 0.4, 0x22c55e, 14, 4.2);
      this._advanceMission('serve', 1);
      this._advanceMission('accept', 1);
    } else if (decision === 'REJECT') {
      this.state.stats.rejected += 1;
      earned = routeSupported ? 1500 : Math.round(4500 * levelCfg.multiplier);
      hypeLikes = routeSupported ? 8 : 32;
      tagLabel = 'DITOLAK';
      tagClass = 'tag-reject';
      front.accepted = false;
      front.char.state = 'sad';
      this.keeper.state = 'talk';
      this.keeperActionTimer = 1.6;
      this.sound.playReject();
      this.particles.burst(0, 1.3, 0.4, 0xef4444, 10, 3.2);
      this._advanceMission('serve', 1);
      this._advanceMission('reject', 1);
    } else {
      earned = Math.round(3000 * levelCfg.multiplier);
      hypeLikes = 28;
      tagLabel = 'MISI KHUSUS';
      tagClass = 'tag-mission';
      front.accepted = true;
      front.char.state = 'happy';
      this.keeper.state = 'talk';
      this.keeperActionTimer = 1.6;
      this.sound.playMission();
      this.particles.burst(0, 1.5, 0.4, 0xa855f7, 16, 4.5);
      this._advanceMission('serve', 1);
      this._grantNewMission();
    }

    // v1.3 Combo Sobuljou: layani penumpang beruntun dalam 12 detik
    // untuk bonus uang bertingkat (combo x3 = +10%, x4 = +20%, maks +50%).
    this.serveCombo = (this.elapsed - this.lastServeAt <= 12) ? this.serveCombo + 1 : 1;
    this.lastServeAt = this.elapsed;
    let comboBonus = 0;
    if (this.serveCombo >= 3 && earned > 0) {
      comboBonus = Math.round(earned * Math.min(0.5, 0.1 * (this.serveCombo - 2)));
      earned += comboBonus;
      this.particles.burst(0, 1.9, 0.4, 0xf59e0b, 16, 5);
      if (this.serveCombo >= 5) { this.keeper.state = 'wave'; this.keeperActionTimer = 1.4; }
    }

    this.state.money += earned;
    this.state.likes += hypeLikes;
    this.state.viewers += Math.floor(Math.random() * 8) + 2;

    if (earned > 0) {
      setTimeout(() => this.sound.playCash(), 180);
    }

    // Putar suara ElevenLabs via AudioQueue (antrean terurut) + animasi mulut tanpa suara robot bawaan
    if (this.audioQueue) {
      if (aiOverride?.commentAudioBase64 && this.state.settings.commentReaderEnabled) {
        this.audioQueue.enqueue({
          kind: 'comment',
          profile: 'commentator',
          priority: 60,
          text: `${front.req.handle}: ${front.req.text}`,
          audioBase64: aiOverride.commentAudioBase64,
          mimeType: aiOverride.mimeType || 'audio/mpeg',
          dedupKey: aiOverride.commentId ? `cm_${aiOverride.commentId}` : null
        });
      }
      this.audioQueue.enqueue({
        kind: 'dodo_reply',
        profile: 'dodo',
        priority: 75,
        text: replyText,
        audioBase64: aiOverride?.audioBase64 || null,
        mimeType: aiOverride?.mimeType || 'audio/mpeg',
        dedupKey: `reply_${front.req.commentId || Date.now()}_${replyText.slice(0, 24)}`,
        onStart: () => this.startKeeperSpeaking(),
        onEnd: () => this.stopKeeperSpeaking()
      });
    } else {
      const playedEleven = aiOverride?.audioBase64
        ? this.sound.playVoiceAudioBase64(
            aiOverride.audioBase64,
            aiOverride.mimeType,
            () => this.startKeeperSpeaking(),
            () => this.stopKeeperSpeaking()
          )
        : false;

      if (!playedEleven) {
        this.sound.speakIndonesian(
          replyText,
          1.05,
          () => this.startKeeperSpeaking(),
          () => this.stopKeeperSpeaking()
        );
      }
    }

    this.onUIEvent('keeperSpeak', {
      text: replyText,
      tag: `${tagLabel} • +${formatRupiah(earned)}`,
      tagClass,
      chatLine: replyText
    });
    this.onUIEvent('toast', {
      text: comboBonus > 0
        ? `🔥 Combo x${this.serveCombo}! ${tagLabel} +${formatRupiah(earned)} (bonus ${formatRupiah(comboBonus)})`
        : `${tagLabel}! +${formatRupiah(earned)}`,
      kind: 'money'
    });

    front.phase = 'REACTING';
    front.reactTimer = 0.65;
    this.onUIEvent('frontPassenger', null);

    setTimeout(() => {
      this._recomputeQueueSlots();
      this.isResolvingDecision = false;
      const nextFront = this.getFrontPassenger();
      this.onUIEvent('frontPassenger', nextFront ? nextFront.req : null);
      if (nextFront) {
        this._scheduleAutoServeIfEnabled(nextFront);
      }
    }, 720);

    this.onStateChanged();
  }

  _grantNewMission() {
    if (this.state.activeMissions.length >= 3) {
      // Jika slot misi penuh, beri kemajuan instan pada misi pertama
      const m = this.state.activeMissions[0];
      if (m && m.progress < m.target) {
        m.progress = Math.min(m.target, m.progress + 1);
      }
      return;
    }

    const existingIds = new Set(this.state.activeMissions.map((m) => m.id));
    const candidates = MISSION_TEMPLATES.filter((t) => !existingIds.has(t.id));
    const tpl = (candidates.length ? candidates : MISSION_TEMPLATES)[
      Math.floor(Math.random() * (candidates.length || MISSION_TEMPLATES.length))
    ];

    const reward = Math.round(tpl.reward * STATION_LEVELS[this.state.stationLevel].multiplier);
    this.state.activeMissions.push({
      uid: 'm_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      id: tpl.id,
      title: tpl.title,
      desc: tpl.desc.replace('{target}', String(tpl.target)),
      type: tpl.type,
      progress: 0,
      target: tpl.target,
      reward
    });

    this.onUIEvent('toast', { text: `⭐ Misi Baru: ${tpl.title}!`, kind: 'info' });
  }

  _advanceMission(type, amount = 1) {
    let anyReady = false;
    for (const m of this.state.activeMissions) {
      if (m.type === type && m.progress < m.target) {
        m.progress = Math.min(m.target, m.progress + amount);
        if (m.progress >= m.target) {
          anyReady = true;
        }
      }
    }
    if (anyReady) {
      this.onUIEvent('toast', { text: '🎯 Ada Misi Selesai! Klaim hadiahnya di menu Misi!', kind: 'upgrade' });
    }
  }

  claimMission(uid) {
    const idx = this.state.activeMissions.findIndex((m) => m.uid === uid);
    if (idx === -1) return false;
    const m = this.state.activeMissions[idx];
    if (m.progress < m.target) return false;

    this.state.money += m.reward;
    this.state.stats.missionsCompleted += 1;
    this.state.activeMissions.splice(idx, 1);

    this.sound.playUpgradeFanfare();
    this.audioQueue?.enqueue({
      kind: 'mission_claim', profile: 'dodo', priority: 78,
      text: 'Misi selesai! Hadiahnya sudah masuk, terima kasih sudah membantu Mas Dodo!',
      voiceId: 'mission_claim',
      onStart: () => this.startKeeperSpeaking(),
      onEnd: () => this.stopKeeperSpeaking()
    });
    this.particles.burst(0, 2, 0, 0xa855f7, 20, 5);
    this.onUIEvent('toast', { text: `🏆 Misi "${m.title}" diklaim! +${formatRupiah(m.reward)}`, kind: 'money' });

    // Pastikan selalu ada 1 misi baru jika kosong
    if (this.state.activeMissions.length === 0) {
      this._grantNewMission();
    }

    this.onStateChanged();
    return true;
  }

  upgradeStation() {
    const nextLvl = this.state.stationLevel + 1;
    if (nextLvl >= STATION_LEVELS.length) return false;

    const cfg = STATION_LEVELS[nextLvl];
    if (this.state.money < cfg.cost) {
      this.sound.playReject();
      this.audioQueue?.enqueue({
        kind: 'upgrade_kurang', profile: 'dodo', priority: 72,
        text: 'Uangnya belum cukup, Kak. Kumpulkan dulu dari tiket dan gift penonton ya!',
        voiceId: 'upgrade_kurang',
        onStart: () => this.startKeeperSpeaking(),
        onEnd: () => this.stopKeeperSpeaking()
      });
      this.onUIEvent('toast', { text: `Uang belum cukup! Butuh ${formatRupiah(cfg.cost)}`, kind: 'warn' });
      return false;
    }

    this.state.money -= cfg.cost;
    this.state.stationLevel = nextLvl;
    this.state.viewers += 150 * nextLvl;
    this.state.likes += 200;

    this.rebuildStation(true);
    this.sound.playUpgradeFanfare();
    if (this.audioQueue) {
      this.audioQueue.enqueue({
        kind: 'upgrade',
        profile: 'announcer',
        priority: 85,
        preChime: true,
        text: cfg.unlockText,
        onStart: () => this.startKeeperSpeaking(),
        onEnd: () => this.stopKeeperSpeaking()
      });
    } else {
      this.sound.speakIndonesian(cfg.unlockText, 1.1, () => this.startKeeperSpeaking(), () => this.stopKeeperSpeaking());
    }

    this.onUIEvent('toast', { text: `🏗️ Lv.${nextLvl}: ${cfg.name} Selesai Dibangun!`, kind: 'upgrade' });
    this.onUIEvent('keeperSpeak', {
      text: cfg.unlockText,
      tag: `LEVEL ${nextLvl}`,
      tagClass: 'tag-mission',
      chatLine: `🎉 ${cfg.unlockText}`
    });

    this.onStateChanged();
    return true;
  }

  triggerBellOrHorn() {
    this.bellBounceTimer = 0.45;
    this._advanceMission('bell', 1);

    if (this.state.stationLevel >= 3) {
      this.sound.playTrainHorn();
      this.train.triggerArrival();
      this.particles.burst(0, 1.5, -5.2, 0x38bdf8, 10, 3);
      this.onUIEvent('toast', { text: '🚂 Klakson Kereta Berbunyi!', kind: 'info' });
    } else {
      this.sound.playBell();
      this.audioQueue?.enqueue({
        kind: 'bell', profile: 'dodo', priority: 55,
        text: 'Ding ding! Loket dibuka, ayo siapa berikutnya yang mau beli tiket?',
        voiceId: 'bell_sapa',
        onStart: () => this.startKeeperSpeaking(),
        onEnd: () => this.stopKeeperSpeaking()
      });
      this.keeper.state = 'wave';
      this.keeperActionTimer = 0.9;
      this.onUIEvent('toast', { text: '🔔 Ting! Ayo penumpang merapat!', kind: 'info' });
    }
    this.onStateChanged();
  }

  notifyCustomChatSent() {
    this._advanceMission('chat', 1);
    this.onStateChanged();
  }

  dispose() {
    this.running = false;
    window.removeEventListener('resize', this._handleResize);
    document.removeEventListener('visibilitychange', this._handleVisibility);
    this.renderer.dispose();
  }
}
