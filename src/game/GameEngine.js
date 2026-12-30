import * as THREE from 'three';
import { fluentExcerpt, cleanUsernameForSpeech } from '../audio/speechText.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  DESTINATIONS,
  MISSION_TEMPLATES,
  STATION_LEVELS,
  formatRupiah,
  generateKeeperResponse,
  ticketAnnouncement,
  shortenKeeperReply
} from '../data/gameData.js';
import {
  createBuilderCharacter,
  createKeeperCharacter,
  createOfficerCharacter,
  createPassengerCharacter,
  createMangAngkotCharacter,
  attachPunishmentProp,
  attachGorenganProp,
  updateCharacterAnimation
} from '../scene/characterBuilder.js';
import {
  ParticlePool,
  TrainController,
  buildConstructionSite,
  buildLivingEnvironment,
  buildStationForLevel
} from '../scene/stationBuilder.js';
import { buildV2Graphics } from '../scene/v2Graphics.js';
import { buatSiklusMang, langkahMang } from '../data/mangAngkot.js';
import { trainFullPercent, postcardSummary, giftClassTier } from './roundPayoff.js';
import { queueStats, vipJumpQueue, giftMenuAction, recordServedTicket, receiptText, cleanHandle, createVipFairness, createGiftGuard } from './liveSystems.js';
import { chooseCameraShot } from './cameraDirector.js';
import { COMMENT_STALE_MS } from './commentTiming.js';

// v1.4 Warga Sobuljou: penumpang live yang sudah dilayani menetap di desa.
// Maks 12 tampil (ringan HP kentang), sisanya tersimpan di daftar warga.
const RESIDENT_SPOTS = [
  { x: -2.6, z: -1.8, label: 'bangku taman', slotId: 'bench-01' }, { x: 2.6, z: -1.8, label: 'bangku taman', slotId: 'bench-02' },
  { x: -3.6, z: -3.4, label: 'taman bunga', slotId: 'garden-01' }, { x: 3.6, z: -3.4, label: 'taman bunga', slotId: 'garden-02' },
  { x: -1.8, z: -4.6, label: 'jalan setapak', slotId: 'path-01' }, { x: 1.8, z: -4.6, label: 'jalan setapak', slotId: 'path-02' },
  { x: -5.2, z: -2.0, label: 'tepi sungai', slotId: 'river-01' }, { x: 5.2, z: -2.6, label: 'pagar kayu', slotId: 'fence-01' },
  { x: -7.5, z: -6.5, label: 'depan rumah desa', slotId: 'house-01' }, { x: 8.0, z: -7.0, label: 'depan rumah desa', slotId: 'house-02' },
  { x: -2.8, z: -2.8, label: 'plaza stasiun', slotId: 'plaza-01' }, { x: 2.8, z: -2.8, label: 'plaza stasiun', slotId: 'plaza-02' }
];

// v1.5 titik tunggu peron aman di belakang garis kuning z -4,55 (desain Shin)
const PLATFORM_SPOTS = [-8.6, -5.4, -3.0, 0.2].flatMap((x) => [
  { x: x - 0.45, z: -4.15 }, { x: x + 0.45, z: -4.15 }
]);
// Plaza aman untuk level <3 / penumpang ke-9 menunggu kereta berikutnya
const PLAZA_WAIT_SPOTS = [
  { x: -4.6, z: 2.6 }, { x: -3.8, z: 3.4 }, { x: 4.6, z: 2.6 }, { x: 3.8, z: 3.4 },
  { x: -5.4, z: 1.4 }, { x: 5.4, z: 1.4 }, { x: -4.2, z: 4.4 }, { x: 4.2, z: 4.4 }
];

// v1.7.1 area hukuman lucu di plaza samping (aman, jauh dari rel/peron):
// penumpang ditolak BERJALAN dibimbing petugas ke sini, bukan diam di loket.
const PUNISH_AREAS = [
  { x: -4.9, z: 5.4 }, { x: 4.9, z: 5.4 },
  { x: -5.7, z: 3.0 }, { x: 5.7, z: 3.0 }
];
const GUIDE_NAMES = { shin: 'Shin', wulan: 'Wulan', inoo: 'Inoo Chan' };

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
    this.residents = []; // v1.4 { char, record, waveTimer } warga menetap tampil (maks 12)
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
    this.builders = []; // v1.5 pool 3 tukang
    this._spawnOfficers();
    this._initMangAngkot();
    this.constructionSite = null;
    this.builderLeaveTimer = 0;
    this.seatOccupants = new Array(8).fill(null);
    this.train.canDepart = () => !this.passengers.some(
      (p) => p.phase === 'BOARDING' || ((p.phase === 'WAIT_TRAIN' || p.phase === 'TO_PLATFORM') && p.seatId != null)); // v1.6 jangan berangkat saat bertiket masih jalan ke peron
    this.train.onBoardingStart = () => this._callBoarding();
    this.train.onDeparted = () => this._onTrainDeparted();
    this.rebuildStation(false);
    this._spawnSavedResidents();
    this._restoreConstruction();
    this._restoreWaitingTickets();

    window.addEventListener('resize', this._handleResize);
    document.addEventListener('visibilitychange', this._handleVisibility);
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0xb8dcf5, 0.0095);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    // FOV sempit memberi efek isometric diorama sinematik
    this.camera = new THREE.PerspectiveCamera(w < h ? 48 : 34, w / h, 0.5, 180); // v1.5.2 FOV portrait 48: Inoo/petugas tidak terpotong tepi
    this._setDefaultCamera();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Fondasi cahaya HDR: ACES filmik + exposure seimbang agar sorot salju/paving tidak pecah
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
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
      // v1.4.1 mundur + geser: Amel/warga tidak tertutup loket & panel,
      // menara gereja utuh, gunung salju terlihat
      this.camera.position.set(13, 17, 24); // v1.6 diagonal tinggi: loket+peron+kereta sekaligus
    } else {
      this.camera.position.set(9, 11, 20); // v1.6
    }
  }

  _initScene() {
    // Pencahayaan realistis hangat: hemisphere langit-rumput + matahari + rim + fill
    const hemi = new THREE.HemisphereLight(0xbce0ff, 0x5c7c40, 0.92);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    this.sunLight.position.set(16, 21, 13);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const d = 17;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 3.5;
    this.scene.add(this.sunLight);

    const rimLight = new THREE.DirectionalLight(0x8fd8ff, 0.78);
    rimLight.position.set(-14, 10, -14);
    this.scene.add(rimLight);

    // Fill light hangat dari depan agar wajah karakter tidak gelap (3-point)
    const fillLight = new THREE.DirectionalLight(0xffe6cc, 0.62);
    fillLight.position.set(6, 8, 18);
    this.scene.add(fillLight);

    this.env = buildLivingEnvironment(this.scene);
    this.v2Graphics = buildV2Graphics(this.scene, this.env); // v2.2.0 grafik V2 teroptimasi (instancing+PBR prosedural)

    // Karakter utama Amel, penjaga loket Sobuljou
    this.keeper = createKeeperCharacter();
    // v1.5.1 Amel DI DALAM ruang loket, di balik kaca menghadap antrean (+Z)
    this.keeper.root.position.set(0, 0, 0.26);
    this.keeper.root.rotation.y = 0;
    this.keeper.root.scale.setScalar(1.05); // v1.6.1 proporsional manusia normal, kepala/wajah penuh di balik kaca, tidak tertutup papan LOKET
    this.keeper.root.position.z = 0.35;
    attachGorenganProp(this.keeper); // v1.7 gorengan Amel di loket
    this.scene.add(this.keeper.root);

    // Kereta api & sistem partikel
    this.train = new TrainController(this.scene);
    this.train.onHornCallback = () => this.sound.playTrainHorn();
    this.particles = new ParticlePool(this.scene, 64);
    this.vipFair = createVipFairness();
    this.giftGuard = createGiftGuard();

    this.stationRoot = null;
    this.stationRefs = null;
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(-1, 0.8, -2.4); // v1.6 target loket-peron
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 40;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.42;
    this.controls.minAzimuthAngle = -Math.PI * 0.35;
    this.controls.maxAzimuthAngle = Math.PI * 0.45;
    this.controls.update();
  }

  resetCamera() {
    this._setDefaultCamera();
    this.controls.target.set(-1, 0.8, -2.4); this._camMode = 'home'; this.controls.enabled = true;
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
        'Amel siap melayani dari tanah kosong sampai Pelabuhan Langit!',
        'Ada yang mau ke Lembah Awan? Tunggu stasiun naik level ya, ges ya!'
      ];
      const ji = Math.floor(Math.random() * jokes.length);
      const msg = jokes[ji];
      this.onUIEvent('keeperSpeak', { text: msg, tag: 'Sapaan', tagClass: 'tag-mission' });
      this.audioQueue?.enqueue({
        kind: 'joke', profile: 'amel', priority: 70,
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
      this.particles.burst(0, 1.25, 1.2, 0x38bdf8, 8, 2.5);
    } else if (type === 'gift') {
      this._collectBonusDrop(hitObj);
    }
  }

  applyQuality(preset) {
    this.state.settings.quality = preset;
    const dpr = window.devicePixelRatio || 1;
    const highFx = preset === 'high';
    if (preset === 'low') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.0));
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMappingExposure = 1.04;
    } else if (highFx) {
      this.renderer.setPixelRatio(Math.min(dpr, 2.0));
      this.renderer.shadowMap.enabled = true;
      this.renderer.toneMappingExposure = 1.1;
      if (this.sunLight) {
        this.sunLight.shadow.mapSize.set(2048, 2048); // v1.3 bayangan lebih halus di kualitas tinggi
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    } else {
      // 'medium' optimal untuk Android kelas menengah (OPPO A78 5G)
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.renderer.toneMappingExposure = 1.08;
      if (this.sunLight) {
        this.sunLight.shadow.mapSize.set(512, 512);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    // Refleksi / efek ekstra hanya aktif di mode Tinggi
    this.scene?.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const m = o.material;
      if ('envMapIntensity' in m && m.metalness > 0.35) {
        m.envMapIntensity = highFx ? 1.0 : (preset === 'medium' ? 0.5 : 0.2);
      }
    });
    if (this.v2Graphics?.group) {
      this.v2Graphics.group.traverse((o) => {
        if (o.isMesh) o.castShadow = highFx ? o.userData._origCast !== false : (preset === 'medium' ? !!o.userData._origCast : false);
      });
    }
    this._handleResize();
  }

  getDrawCallStats() {
    const info = this.renderer?.info?.render || {};
    const mem = this.renderer?.info?.memory || {};
    return {
      quality: this.state?.settings?.quality || 'medium',
      calls: info.calls || 0,
      triangles: info.triangles || 0,
      geometries: mem.geometries || 0,
      textures: mem.textures || 0
    };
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
    this.camera.fov = w < h ? 48 : 32; // v1.5.2 samakan dgn FOV awal (dulu resize menimpa 46->40, framing menyempit)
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

  // --- v2.0.0 Mang Angkot NPC pelanggan singgah ---
  _initMangAngkot() {
    this.mang = null;
    this.mangSpawnTimer = 3; // kedatangan pertama cepat agar terlihat
    // Papan pangkalan + siluet angkot parkir statis di sisi plaza
    const g = new THREE.Group();
    const tiang = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.0, 8),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.7 }));
    tiang.position.y = 1.0;
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256; signCanvas.height = 96;
    const sc = signCanvas.getContext('2d');
    sc.fillStyle = '#0369a1'; sc.fillRect(0, 0, 256, 96);
    sc.strokeStyle = '#fef08a'; sc.lineWidth = 6; sc.strokeRect(4, 4, 248, 88);
    sc.fillStyle = '#ffffff'; sc.font = 'bold 28px sans-serif'; sc.textAlign = 'center';
    sc.fillText('PANGKALAN', 128, 40);
    sc.fillStyle = '#fde047'; sc.font = 'bold 26px sans-serif';
    sc.fillText('ANGKOT', 128, 74);
    const papan = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.52, 0.06),
      new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(signCanvas), roughness: 0.55 }));
    papan.position.y = 1.95; papan.castShadow = true;
    g.add(tiang, papan);

    const angkot = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.35 });
    const badan = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 1.25),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.1 }));
    badan.position.y = 0.85; badan.castShadow = true;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.14, 1.27),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5 }));
    strip.position.y = 0.92;
    const atap = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 1.15),
      new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.55 }));
    atap.position.y = 1.62;
    const kaca = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.34, 1.17),
      new THREE.MeshStandardMaterial({ color: 0x0f3b4c, roughness: 0.15, metalness: 0.45 }));
    kaca.position.y = 1.5;
    // Bemper depan & belakang
    [-1.33, 1.33].forEach((bx) => {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 1.28), darkMat);
      bumper.position.set(bx, 0.42, 0);
      angkot.add(bumper);
    });
    // Lampu depan (kuning hangat) & lampu belakang (merah)
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 0.8, roughness: 0.2 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.55, roughness: 0.3 });
    [-0.42, 0.42].forEach((lz) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.22), headMat);
      hl.position.set(1.31, 0.72, lz);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.16), tailMat);
      tl.position.set(-1.31, 0.72, lz);
      angkot.add(hl, tl);
    });
    // Spion kiri & kanan
    [-0.7, 0.7].forEach((sz) => {
      const spion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.1), darkMat);
      spion.position.set(0.96, 1.38, sz);
      angkot.add(spion);
    });
    // Pelat nomor depan & belakang (Indonesia)
    const plateCanvas = document.createElement('canvas');
    plateCanvas.width = 128; plateCanvas.height = 48;
    const pc = plateCanvas.getContext('2d');
    pc.fillStyle = '#0f172a'; pc.fillRect(0, 0, 128, 48);
    pc.strokeStyle = '#ffffff'; pc.lineWidth = 3; pc.strokeRect(2, 2, 124, 44);
    pc.fillStyle = '#ffffff'; pc.font = 'bold 20px monospace'; pc.textAlign = 'center';
    pc.fillText('D 1234 SB', 64, 31);
    const plateMat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(plateCanvas), roughness: 0.4 });
    [1.38, -1.38].forEach((px, i) => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.42), plateMat);
      plate.position.set(px, 0.54, 0);
      if (i === 1) plate.rotation.y = Math.PI;
      angkot.add(plate);
    });
    angkot.add(badan, strip, atap, kaca);
    // Roda menapak di y=0 + velg perak
    const rimGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.2, 10);
    [[-0.85, 0.55], [0.85, 0.55], [-0.85, -0.55], [0.85, -0.55]].forEach(([x, z]) => {
      const roda = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 14),
        new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 }));
      roda.rotation.x = Math.PI / 2; roda.position.set(x, 0.3, z); roda.castShadow = true;
      const velg = new THREE.Mesh(rimGeo, metalMat);
      velg.rotation.x = Math.PI / 2; velg.position.set(x, 0.3, z);
      angkot.add(roda, velg);
    });
    angkot.position.set(-1.6, 0, -0.4); angkot.rotation.y = 0.25;
    g.add(angkot);
    g.position.set(-6.2, 0, 7.6); g.rotation.y = 0.5;
    this.scene.add(g);
    this.mangPangkalan = new THREE.Vector3(-5.2, 0, 7.0);
    this.mangTunggu = new THREE.Vector3(2.1, 0, 5.0);
  }

  _spawnMangAngkot() {
    const char = createMangAngkotCharacter();
    attachGorenganProp(char);
    char.root.position.copy(this.mangPangkalan);
    this.scene.add(char.root);
    this._attachNameplate(char, 'Mang Angkot');
    const siklus = buatSiklusMang();
    this.mang = { char, siklus, bubble: null, bubbleText: '', hadiahSudah: false };
    this._mangBubble(siklus.dialog.DATANG);
    this.onUIEvent('toast', { text: '🚐 Mang Angkot singgah di stasiun!', kind: 'info' });
  }

  _mangBubble(text) {
    if (!this.mang || this.mang.bubbleText === text) return;
    this.mang.bubbleText = text;
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 150;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(255,251,235,0.95)';
    ctx.beginPath(); ctx.roundRect(8, 8, 624, 112, 28); ctx.fill();
    ctx.beginPath(); ctx.moveTo(300, 118); ctx.lineTo(340, 118); ctx.lineTo(320, 146); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(146,64,14,0.6)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(8, 8, 624, 112, 28); ctx.stroke();
    ctx.fillStyle = '#292524'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let fs = 40; ctx.font = `bold ${fs}px system-ui, sans-serif`;
    const words = String(text).split(' ');
    const lines = []; let line = '';
    for (const w of words) {
      if (ctx.measureText(line + ' ' + w).width > 580 && line) { lines.push(line); line = w; }
      else line = line ? line + ' ' + w : w;
    }
    if (line) lines.push(line);
    lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, 320, lines.length > 1 ? 42 + i * 44 : 64));
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (!this.mang.bubble) {
      this.mang.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      this.mang.bubble.scale.set(2.6, 0.61, 1);
      this.mang.bubble.position.y = 2.85;
      this.mang.char.root.add(this.mang.bubble);
    } else {
      this.mang.bubble.material.map?.dispose();
      this.mang.bubble.material.map = tex;
      this.mang.bubble.material.needsUpdate = true;
    }
  }

  _updateMangAngkot(dt) {
    if (!this.mang) {
      this.mangSpawnTimer -= dt;
      if (this.mangSpawnTimer <= 0) this._spawnMangAngkot();
      return;
    }
    const { char, siklus } = this.mang;
    const pos = char.root.position;
    let sampai = false;
    const jalanKe = (target) => {
      const dx = target.x - pos.x, dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.15) return true;
      const step = Math.min(dist, 1.5 * dt);
      pos.x += (dx / dist) * step; pos.z += (dz / dist) * step;
      char.root.rotation.y = Math.atan2(dx, dz);
      char.state = 'walk';
      return false;
    };
    if (siklus.state === 'DATANG') sampai = jalanKe(this.mangTunggu);
    else if (siklus.state === 'PERGI') sampai = jalanKe(this.mangPangkalan);
    else {
      char.root.rotation.y += (0.35 - char.root.rotation.y) * Math.min(1, dt * 3);
      char.state = siklus.state === 'MAKAN' ? 'snack'
        : siklus.state === 'BICARA' ? 'talk'
        : (Math.sin(this.elapsed * 0.5) > 0.75 ? 'wave' : 'idle');
    }
    if (char.props?.snack) char.props.snack.visible = siklus.state === 'MAKAN';
    const sebelum = siklus.state;
    langkahMang(siklus, dt, sampai);
    if (siklus.state !== sebelum) {
      if (siklus.dialog[siklus.state]) this._mangBubble(siklus.dialog[siklus.state]);
      if (siklus.state === 'PERGI' && !this.mang.hadiahSudah) {
        this.mang.hadiahSudah = true;
        const hadiah = siklus.pesanan.harga;
        this.state.money += hadiah;
        this.onStateChanged?.();
        this.onUIEvent('toast', { text: `🚐 Mang Angkot bayar ${siklus.pesanan.nama} +${formatRupiah(hadiah)}`, kind: 'money' });
      }
      if (siklus.state === 'SELESAI') {
        this.scene.remove(char.root);
        this.mang = null;
        this.mangSpawnTimer = 55; // satu NPC per siklus, jeda antar kedatangan
        return;
      }
    }
    updateCharacterAnimation(char, dt, this.elapsed);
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

    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    this.elapsed += dt;
    // Kualitas adaptif (auto-quality): FPS rendah berkelanjutan -> turunkan pixelRatio lalu preset
    this._fpsAcc = (this._fpsAcc || 0) + rawDt; this._fpsN = (this._fpsN || 0) + 1;
    if (this._fpsAcc >= 3) {
      const fps = this._fpsN / this._fpsAcc;
      const pr = this.renderer.getPixelRatio();
      if (fps < 24) {
        this._lowFpsStreak = (this._lowFpsStreak || 0) + 1;
        if (pr > 0.75) {
          this.renderer.setPixelRatio(Math.max(0.75, pr - 0.25));
        }
        if (this._lowFpsStreak >= 2) {
          const cur = this.state?.settings?.quality || 'medium';
          if (cur === 'high') this.applyQuality('medium');
          else if (cur === 'medium') this.applyQuality('low');
          this._lowFpsStreak = 0;
        }
      } else if (fps >= 45) {
        this._lowFpsStreak = 0;
      }
      this._fpsAcc = 0; this._fpsN = 0;
    }

    this._update(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  _update(dt) {
    this.env.update(this.elapsed, dt);
    this.v2Graphics?.update?.(this.elapsed);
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

    // Animasi Amel
    if (this.isKeeperSpeaking) {
      this.keeper.state = 'talk';
    } else if (this.gorenganTimer > 0 && this.keeperActionTimer <= 0) {
      this.keeper.state = 'snack'; // v1.7 Amel ikut makan gorengan dari loket
    } else if (this.keeperActionTimer > 0) {
      this.keeperActionTimer -= dt;
      if (this.keeperActionTimer <= 0) {
        this.keeper.state = 'idle';
      }
    }
    if (this.serveCombo > 0 && this.elapsed - this.lastServeAt > 12) this.serveCombo = 0;
    // v1.6 watchdog keputusan: error di tengah resolve tidak boleh mengunci
    // loket selamanya (penumpang tidak dilayani = tidak bisa naik kereta,
    // suara Amel ikut hilang). Reset + jadwalkan ulang pelayanan otomatis.
    if (this.isResolvingDecision && this.elapsed - (this._resolvingSince || 0) > 6) {
      this.isResolvingDecision = false;
      const stuck = this.getFrontPassenger();
      if (stuck) this._scheduleAutoServeIfEnabled(stuck);
    }
    if (this.gorenganTimer > 0) this.gorenganTimer -= dt; // v1.7 istirahat gorengan
    updateCharacterAnimation(this.keeper, dt, this.elapsed);

    // v2.1.0 kamera diatur sutradara di akhir _update (posisi kereta &
    // penumpang sudah terbaru): ikut perjalanan kereta / hukuman / boarding.
    // v1.6 sembunyikan label nama yang jauh dari kamera (anti bertumpuk)
    this._labelTick = (this._labelTick || 0) + dt;
    if (this._labelTick > 0.4) {
      this._labelTick = 0;
      this.scene.traverse((o) => {
        if (o.userData?.isNameplate) {
          const wp = new THREE.Vector3(); o.getWorldPosition(wp);
          o.visible = o.userData.officer || wp.distanceTo(this.camera.position) < 26;
        }
      });
    }

    // Update kereta
    const trainInfo = this.train.update(dt, this.elapsed);
    this.onUIEvent('trainStatus', trainInfo);

    this.train.passengersWaiting = this.passengers.filter(
      (p) => p.phase === 'WAIT_TRAIN' && p.seatId != null).length;
    this._updateConstruction(dt);
    this._updateOfficers(dt);
    // Update penumpang dalam antrean
    this._updatePassengers(dt);
    this._updateResidents(dt);
    this._updateMangAngkot(dt);
    this._updateCameraDirector(dt);

    // Spawn bonus 3D drop (koin / kotak hadiah di plaza)
    this._updateBonusDrops(dt);

    // Partikel
    this.particles.update(dt);
  }

  // v2.1.0 Sutradara kamera: ikut kereta berangkat/tiba sampai ujung,
  // ikut penumpang yang dibimbing ke hukuman, sorot boarding, lalu
  // pulang halus ke stasiun. Saat shot aktif kontrol orbit dimatikan
  // sebentar; di framing rumah penonton bebas menggeser lagi.
  _updateCameraDirector(dt) {
    const punishedP = this.passengers.find(
      (p) => p.phase === 'PUNISHED' || p.phase === 'ESCORTED');
    const isPortrait = (this.container.clientHeight || window.innerHeight)
      > (this.container.clientWidth || window.innerWidth);
    const shot = chooseCameraShot({
      train: { state: this.train.state, x: this.train.group.position.x },
      punished: punishedP
        ? { x: punishedP.char.root.position.x, z: punishedP.char.root.position.z }
        : null,
      boarding: this.train.state === 'BOARDING' || this.train.state === 'DOORS_CLOSING',
      isPortrait
    });
    this._camShot = shot; // hook QA/screenshot
    if (shot.mode === 'home' && this._camMode === 'home') {
      this.controls.enabled = true;
      return; // jangan melawan geseran penonton di framing rumah
    }
    this._camMode = shot.mode;
    this.controls.enabled = shot.mode === 'home';
    const k = 1 - Math.exp(-dt * shot.rate); // halus, bebas frame-rate
    this.camera.position.lerp(
      new THREE.Vector3(shot.pos.x, shot.pos.y, shot.pos.z), k);
    this.controls.target.lerp(
      new THREE.Vector3(shot.target.x, shot.target.y, shot.target.z), k);
    if (shot.mode === 'home'
        && this.camera.position.distanceTo(
          new THREE.Vector3(shot.pos.x, shot.pos.y, shot.pos.z)) < 0.35) {
      this._camMode = 'home';
      this.controls.enabled = true;
    }
  }

  startKeeperSpeaking() {
    this.isKeeperSpeaking = true;
    this.keeper.state = 'talk';
  }

  stopKeeperSpeaking() {
    this.isKeeperSpeaking = false;
    if (this.gorenganTimer > 0) this.keeper.state = 'snack'; // v1.7 lanjut makan gorengan
    else if (this.keeperActionTimer <= 0) {
      this.keeper.state = 'idle';
    }
  }

  // v1.7 seluruh pegawai bersantai diberi gorengan: Shin, Wulan, Inoo Chan
  // makan gorengan di posnya, Amel melambai lalu ikut makan dari loket.
  // Suara: Amel mengajak singkat, Inoo menimpali. auto=true hanya bila santai.
  startGorenganBreak(auto = false) {
    if (this.gorenganTimer > 0) return false;
    if (auto && (this.isResolvingDecision || this.getFrontPassenger()
        || this.state.construction || this.train.state === 'BOARDING')) return false;
    this.gorenganTimer = 7;
    for (const o of this.officers || []) {
      if (o.escort) continue; // v1.7.1 sedang membimbing penumpang dihukum
      o.reactState = 'snack'; o.timer = 7; o.char.state = 'snack';
    }
    this.keeper.state = 'wave'; // Amel melambai dari loket dulu
    this.keeperActionTimer = 1.2;
    setTimeout(() => { if (this.gorenganTimer > 0 && !this.isKeeperSpeaking) this.keeper.state = 'snack'; }, 1250);
    this.onUIEvent('toast', { text: '🍤 Istirahat gorengan! Semua pegawai bersantai dulu.', kind: 'money' });
    this.onUIEvent('keeperSpeak', {
      text: 'Istirahat dulu ya, gorengan buat semua pegawai!',
      tag: '🍤 GORENGAN', tagClass: 'tag-mission',
      chatLine: '🍤 Istirahat gorengan buat Shin, Wulan, Inoo, dan Amel!'
    });
    this.audioQueue?.enqueue({
      kind: 'gorengan_amel', profile: 'amel', priority: 90, voiceId: 'short_gorengan',
      text: 'Istirahat dulu ya, gorengan buat semua pegawai!',
      onStart: () => this.startKeeperSpeaking(), onEnd: () => this.stopKeeperSpeaking()
    });
    this.audioQueue?.enqueue({
      kind: 'gorengan_inoo', profile: 'inoo', priority: 88,
      text: 'Gorengannya mantap, terima kasih Amel!',
      onStart: () => this.startInooReading(), onEnd: () => this.stopInooReading()
    });
    this.particles.burst(0, 2.2, 2.2, 0xf59e0b, 16, 4);
    return true;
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
      queuedAt: Date.now(), // aging anti-salip VIP
      accepted: false
    };

    this.passengers.push(pObj);
    // v1.7.3 penonton memilih tujuan: papan + peta mini menyorot tujuan aktif
    this.onUIEvent('destinationChosen', { destId: req.destination?.id || null, handle: req.handle });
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
          // Menghadap Amel (-Z)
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
        // Gift joget bareng: tetap berjalan ke loket sambil joget,
        // antrean tidak dibekukan.
        if (p.danceUntil && this.elapsed < p.danceUntil && p.phase !== 'AT_COUNTER') {
          p.char.state = 'dance';
        }
      } else if (p.phase === 'AT_COUNTER') {
        p.char.state = 'talk';
      } else if (p.phase === 'REACTING') {
        p.reactTimer -= dt;
        if (p.reactTimer <= 0) {
          if (p.accepted) {
            // v1.5: bertiket -> peron aman / plaza, naik kereta, baru jadi warga
            this._assignSeat(p);
            this._sendToWaitingArea(p);
          } else {
            // v1.7.1 yang ditolak BERJALAN dibimbing petugas ke area hukuman
            p.phase = 'ESCORT_WAIT';
            p.char.state = 'sad';
            this._tryStartEscort(p);
          }
        }
      } else if (p.phase === 'ESCORT_WAIT') {
        // Menunggu petugas pembimbing datang menjemput di depan loket
        p.char.state = 'sad';
        if (p.bounceT > 0) {
          p.bounceT -= dt;
          p.char.root.position.y = Math.abs(Math.sin((0.9 - p.bounceT) * 9)) * 0.45 * Math.max(0, p.bounceT);
          p.char.root.rotation.y += dt * 7;
          if (p.bounceT <= 0) { p.char.root.position.y = 0; p.char.root.rotation.y = Math.PI; }
        }
        if (!p.guide) this._tryStartEscort(p);
      } else if (p.phase === 'ESCORTED') {
        // Berjalan di samping petugas pembimbing menuju area hukuman;
        // setelah petugas sampai, penumpang menempati titik hukumannya.
        const guide = p.guide;
        const area = p.punishArea || PUNISH_AREAS[0];
        let tx, tz;
        if (guide && guide.escort && guide.escort.stage === 'lead') {
          const gp = guide.char.root.position;
          const side = guide.heading || { x: 0, z: 1 };
          tx = gp.x - side.z * 0.9; // di samping petugas
          tz = gp.z + side.x * 0.9;
        } else { tx = area.x; tz = area.z; }
        const dx = tx - pos.x, dz = tz - pos.z;
        const dist = Math.hypot(dx, dz);
        const arrivedArea = Math.hypot(area.x - pos.x, area.z - pos.z) <= 0.22;
        if (guide && guide.escort && guide.escort.stage === 'watch' && arrivedArea) {
          pos.x = area.x; pos.z = area.z;
          p.phase = 'PUNISHED';
          p.punishTimer = 6; // v2.1.0 hukuman 6 dtk: kamera sempat mengikuti & payoff terbaca
          p.char.state = p.punishState || 'sweep';
          p.char.root.rotation.y = Math.PI; // menghadap kamera/loket, hukuman terbaca
        } else if (dist > 0.18) {
          const speed = 3.5;
          pos.x += (dx / dist) * speed * dt;
          pos.z += (dz / dist) * speed * dt;
          p.char.root.rotation.y = Math.atan2(dx, dz);
          p.char.state = 'walk';
        } else {
          p.char.state = 'walk'; // tetap melangkah di samping pembimbing
        }
      } else if (p.phase === 'PUNISHED') {
        p.char.state = p.punishState || 'sweep';
        if (p.bounceT > 0) { // terpental + berputar sebentar, lalu hukuman
          p.bounceT -= dt;
          p.char.root.position.y = Math.abs(Math.sin((0.9 - p.bounceT) * 9)) * 0.45 * Math.max(0, p.bounceT);
          p.char.root.rotation.y += dt * 7;
          if (p.bounceT <= 0) { p.char.root.position.y = 0; p.char.root.rotation.y = Math.PI; }
        }
        p.punishTimer -= dt;
        if (p.punishTimer <= 0) {
          if (p.punishPlate) { p.char.root.remove(p.punishPlate); p.punishPlate = null; }
          p.phase = 'LEAVING';
          const side = pos.x >= 0 ? 1 : -1;
          p.targetPos.set(side * 8.5, 0, 11.5); // berjalan pergi dari area hukuman
          if (p.guide && p.guide.escort && p.guide.escort.p === p) {
            p.guide.escort.stage = 'return'; // petugas kembali ke pos tugasnya
          }
          p.guide = null;
        }
      } else if (p.phase === 'TO_PLATFORM') {
        if (this._moveAlong(p, dt, 4.6)) { // v1.6 ke peron lebih cepat
          p.phase = 'WAIT_TRAIN';
          p.char.state = 'idle';
          p.char.root.rotation.y = Math.PI; // menghadap kereta
          this._syncWaitingTickets();
        }
      } else if (p.phase === 'WAIT_TRAIN') {
        p.char.state = 'idle';
        if (p.seatId == null) this._tryPromote(p);
        // v1.6 failsafe boarding: boardAt basi/masa depan tidak boleh
        // mengunci penumpang; kereta BOARDING >1,5d = semua bertiket dipanggil
        const boardingLong = this.train.state === 'BOARDING' && this.train.boardingElapsed > 1.5;
        if (p.seatId != null && this.train.state === 'BOARDING'
            && (this.train.doorsOpen || boardingLong)
            && (this.elapsed >= (p.boardAt || 0) || boardingLong)) {
          p.phase = 'BOARDING';
          const door = this.train.getDoorWorldPosition(p.doorId);
          p.waypoints = [new THREE.Vector3(door.x, 0, -4.55), new THREE.Vector3(door.x, 0, door.z)];
          this._syncWaitingTickets();
        }
      } else if (p.phase === 'BOARDING') {
        if (this._moveAlong(p, dt, 3.4)) { // v1.6 naik kereta lebih cepat
          // Masuk gerbong: attach ke kereta, duduk di kursi, ikut berangkat
          const seat = this.train.getSeatLocalPosition(p.seatId);
          this.train.group.add(p.char.root);
          p.char.root.position.set(seat.x, seat.y, seat.z);
          p.char.root.rotation.y = 0;
          p.char.state = 'sit';
          p.phase = 'ON_TRAIN';
        }
      } else if (p.phase === 'ON_TRAIN') {
        p.char.state = 'sit';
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
  applyTikTokGift({ sender, giftName, totalDiamonds, repeatCount, eventId }) {
    // Replay gift yang sama (webhook dobel) tidak dobel efek apa pun.
    const giftKey = eventId || `${cleanHandle(sender)}|${giftName}|${totalDiamonds}|${repeatCount}`;
    if (!this.giftGuard.accept(giftKey)) return { duplicate: true };
    const rate = Math.max(1, Number(this.state.settings.giftRatePerDiamond || 100));
    const facilityThreshold = Math.max(1, Number(this.state.settings.giftFacilityDiamonds || 30));
    const trainThreshold = Math.max(1, Number(this.state.settings.giftSpecialTrainDiamonds || 100));

    const reward = Math.round(totalDiamonds * rate);
    // v1.8 gift = naik kelas visual penumpang pengirim (bila sedang
    // jadi penumpang), nominal tidak digambar di layar.
    const giftClass = giftClassTier(totalDiamonds);
    if (giftClass) {
      const clean = String(sender || '').replace(/^@/, '').toLowerCase();
      const rider = this.passengers.find((q) =>
        String(q.req?.handle || '').replace(/^@/, '').toLowerCase() === clean);
      if (rider && (rider.giftClass?.tier || 0) < giftClass.tier) {
        rider.giftClass = giftClass;
        const pos = rider.char.root.position;
        this.particles.burst(pos.x, 2.2, pos.z, giftClass.color, 16, 4);
      }
      this.onUIEvent('giftClass', { sender, giftClass });
    }
    // Jalur VIP prioritas: gift membuat penumpang pengirim melompat
    // antrean loket + menu gift joget sesuai besar gift (tanpa nominal).
    const vip = this.applyVipPriority(sender);
    const menuAction = giftMenuAction(totalDiamonds);
    if (menuAction && menuAction.id !== 'prioritas') {
      this.startDanceParty(menuAction.id === 'joget' ? 'officers' : 'all',
        menuAction.id === 'juragan');
    }
    this.onUIEvent('giftMenu', { sender, action: menuAction, vip });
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
          text: `🏗️ Dana Fasilitas dari ${sender}! Stasiun makin bagus!`,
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
    this._resolvingSince = this.elapsed;
    const lvl = this.state.stationLevel;
    const levelCfg = STATION_LEVELS[lvl];
    const dest = front.req.destination;
    const routeSupported = lvl >= dest.minLevel;

    const knownDest = DESTINATIONS.some((d) => d.id === dest?.id);
    // v1.7.3 tiap tiket: Inoo mengumumkan, Amel menjawab nama tempat +
    // ciri 3-5 kata + harga sebagai subtitle besar (suara file intro_*).
    const replyText = aiOverride?.reply ? shortenKeeperReply(aiOverride.reply)
      : decision === 'ACCEPT' && knownDest ? ticketAnnouncement(dest)
      : generateKeeperResponse(dest, decision, lvl);
    let earned = 0;
    let hypeLikes = 0;
    let tagLabel = 'DITERIMA';
    let tagClass = 'tag-accept';

    this.state.stats.served += 1;
    this.vipFair?.noteServed(Boolean(front.vip));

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
      this.particles.burst(0, 1.35, 1.25, 0x22c55e, 14, 4.2);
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
      this.keeper.state = 'stamp'; // stempel DITOLAK besar
      this.keeperActionTimer = 1.2;
      this.sound.playStamp();
      this.sound.playBoing();
      this.particles.burst(0, 2.0, 1.6, 0xfacc15, 22, 5); // bintang hukuman
      front.bounceT = 0.9; // terpental lucu
      this.onUIEvent('toast', { text: '❌ STEMPEL DITOLAK! Hukuman lucu dimulai!', kind: 'money' });
      this.particles.burst(0, 1.35, 1.25, 0xef4444, 10, 3.2);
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
      this.particles.burst(0, 1.5, 1.25, 0xa855f7, 16, 4.5);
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
      this.particles.burst(0, 1.9, 1.25, 0xf59e0b, 16, 5);
      if (this.serveCombo >= 5) { this.keeper.state = 'wave'; this.keeperActionTimer = 1.4; }
    }

    this.state.money += earned;
    this.state.likes += hypeLikes;
    this.state.viewers += Math.floor(Math.random() * 8) + 2;

    if (earned > 0) {
      setTimeout(() => this.sound.playCash(), 180);
    }

    // v1.5.1 alur komentar: Inoo Chan membacakan komentar penonton dulu,
    // baru Amel berbicara menjawab dari dalam loket (suara terantai onEnd).
    const commentUser = front.req.handle || '@penonton';
    const commentText = String(front.req.text || '').trim();
    const readerOn = this.state.settings.commentReaderEnabled ?? true;
    const inooAnnounce = decision === 'ACCEPT' && knownDest
      ? `Tiket Kak ${cleanUsernameForSpeech(commentUser)} ke ${dest.name}!` : null;
    if (readerOn && commentText) {
      this.onUIEvent('inooRead', inooAnnounce
        ? { user: 'Inoo Chan', text: inooAnnounce, state: 'start' }
        : { user: commentUser, text: commentText, state: 'start' });
    }
    if (this.audioQueue) {
      // v1.6.2: Amel menjawab sigap. Inoo hanya membaca cuplikan singkat
      // (maks ~1,1 detik, bubble tetap menampilkan komentar penuh), lalu
      // jawaban Amel priority 95 langsung antre sejak keputusan diambil,
      // tidak menunggu bacaan Inoo selesai dan tidak kalah antrean lain.
      // v1.7.6 QC: bacaan Inoo + jawaban Amel satu grup urutan atomik,
      // suara lain tidak bisa menyalip di tengah pasangan ini.
      const groupItems = [];
      if (readerOn && commentText) {
        const excerpt = inooAnnounce || fluentExcerpt(commentText, 120);
        groupItems.push({
          kind: 'inoo_read',
          profile: 'inoo',
          priority: 96,
          maxAgeMs: COMMENT_STALE_MS, // v2.1.0 basi >15 dtk tidak dibacakan
          gapAfterMs: 150,
          text: excerpt,
          dedupKey: `inoo_read:${commentUser}:${commentText}`,
          dedupWindowMs: 25000,
          onStart: () => this.startInooReading(),
          onEnd: () => {
            this.stopInooReading();
            this.onUIEvent('inooRead', { user: commentUser, text: commentText, state: 'end' });
          }
        });
      }
      groupItems.push({
        kind: 'amel_reply',
        profile: 'amel',
        priority: 95,
        maxAgeMs: COMMENT_STALE_MS,
        text: replyText,
        // v1.7.2 jawaban Amel WAJIB file suara lokal (bukan TTS Google):
        // frasa singkat v1.6.2 kini punya file short_* di manifest.
        voiceId: aiOverride?.audioBase64 ? null
          : decision === 'ACCEPT' && knownDest ? `intro_${dest.id}`
          : decision === 'ACCEPT' ? `short_accept_${dest?.id || 'bandung'}`
          : decision === 'REJECT' ? 'short_reject' : 'short_mission',
        audioBase64: aiOverride?.audioBase64 || null,
        mimeType: aiOverride?.mimeType || 'audio/mpeg',
        onStart: () => this.startKeeperSpeaking(),
        onEnd: () => this.stopKeeperSpeaking()
      });
      const groupId = this.audioQueue.enqueueGroup(groupItems);
      if (!groupId && readerOn && commentText) {
        // Pasangan gagal antre sama sekali: bubble Inoo tetap ditampilkan
        // sebentar, alasan buang tercatat di audioQueue.dropLog.
        this.startInooReading();
        setTimeout(() => {
          this.stopInooReading();
          this.onUIEvent('inooRead', { user: commentUser, text: commentText, state: 'end' });
        }, 900);
      }
    } else {
      // v1.7 tanpa antrean: suara Amel langsung, base64 backend bila ada,
      // selain itu file/TTS id-ID. Tidak ada jalur diam.
      const speak = () => this.sound.speakPromise(replyText, 'amel',
        () => this.startKeeperSpeaking(), () => this.stopKeeperSpeaking());
      if (aiOverride?.audioBase64) {
        this.sound.playVoiceAudioPromise(aiOverride.audioBase64, aiOverride.mimeType,
          () => this.startKeeperSpeaking(), () => this.stopKeeperSpeaking())
          .then((ok) => { if (!ok) speak(); });
      } else speak();
    }

    // Struk DILAYANI + poin penumpang setia tersimpan lokal;
    // sapaan kembali bila username pernah dilayani sebelumnya.
    if (front.accepted) {
      if (!this.state.loyalty || typeof this.state.loyalty !== 'object') this.state.loyalty = {};
      const rec = recordServedTicket(this.state.loyalty, commentUser, dest?.name || '');
      if (rec) {
        this.onUIEvent('receipt', {
          handle: commentUser,
          text: receiptText({ handle: commentUser, destinationName: dest?.name || '',
            fare: formatRupiah(earned), points: rec.points, returning: rec.returning }),
          points: rec.points, returning: rec.returning, fareAmount: earned, destinationName: dest?.name || ''
        });
      }
    }
    this.onUIEvent('keeperSpeak', {
      text: replyText,
      tag: `${tagLabel} • +${formatRupiah(earned)}`,
      tagClass,
      chatLine: replyText,
      destId: knownDest ? dest.id : null,
      bigSubtitle: decision === 'ACCEPT' && knownDest
    });
    this.onUIEvent('toast', {
      text: comboBonus > 0
        ? `🔥 Combo x${this.serveCombo}! ${tagLabel} +${formatRupiah(earned)} (bonus ${formatRupiah(comboBonus)})`
        : `${tagLabel}! +${formatRupiah(earned)}`,
      kind: 'money'
    });

    this._officerReact(decision, front);
    front.phase = 'REACTING';
    front.reactTimer = 0.65;
    if (front.accepted) this._prepareResident(front);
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


  // --- v1.4 Warga Sobuljou ---
  _tintResident(char, handle) {
    // Variasi warna baju deterministik dari hash username (tanpa material baru per warga)
    let h = 0; const s = String(handle || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    const palette = [0x38bdf8,0xf472b6,0xfbbf24,0xa78bfa,0x34d399,0xfb7185,0x60a5fa,0x2dd4bf,0xfb923c,0xe879f9,0x4ade80,0xfacc15];
    if (char.shirtMat) char.shirtMat.color.setHex(palette[h % palette.length]);
  }

  _attachNameplate(char, handle, opts = {}) {
    // v1.5.2 canvas 512 + font auto-fit: label panjang tidak lagi kecil/terpotong;
    // petugas (officer) dapat sprite lebih besar agar terbaca di portrait.
    const label = String(handle || '@warga').slice(0, 30);
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(15,23,42,0.78)';
    ctx.beginPath(); ctx.roundRect(8, 14, 496, 68, 30); ctx.fill();
    ctx.strokeStyle = 'rgba(254,249,195,0.55)'; ctx.lineWidth = 3; ctx.stroke();
    let fontSize = 44;
    ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
    while (ctx.measureText(label).width > 460 && fontSize > 24) {
      fontSize -= 2;
      ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef9c3';
    ctx.fillText(label, 256, 50);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    if (opts.officer) sprite.scale.set(2.5, 0.47, 1); // v1.6 label petugas lebih besar
    else sprite.scale.set(1.45, 0.28, 1); // v1.6 label penumpang/warga lebih ringkas
    sprite.userData.isNameplate = true; sprite.userData.officer = !!opts.officer;
    sprite.position.y = 2.18;
    char.root.add(sprite);
    return sprite;
  }

  _freeResidentSlot() {
    const used = new Set([
      ...this.residents.map((r) => r.record.slot),
      ...this.passengers.filter((p) => p.settleRecord).map((p) => p.settleRecord.slot)
    ]);
    for (let i = 0; i < RESIDENT_SPOTS.length; i++) if (!used.has(i)) return i;
    // Penuh: warga tampil terlama kembali ke daftar saja, slotnya dipakai ulang
    const oldest = this.residents.shift();
    if (oldest) {
      this.scene.remove(oldest.char.root);
      return oldest.record.slot;
    }
    return 0;
  }

  _prepareResident(front) {
    if (!Array.isArray(this.state.residents)) this.state.residents = [];
    const handle = front.req.handle || '@penonton';
    const existing = this.state.residents.find((r) => r.handle === handle);
    const slot = existing && this.residents.some((r) => r.record.handle === handle)
      ? existing.slot : this._freeResidentSlot();
    const record = {
      handle,
      destId: front.req.destination?.id || '',
      destName: front.req.destination?.name || '',
      slot,
      spotLabel: RESIDENT_SPOTS[slot].label,
      at: Date.now(),
      pinned: !!(existing && existing.pinned)
    };
    // v1.5 catatan warga baru diaktifkan setelah kereta berangkat
    front.settleSpot = RESIDENT_SPOTS[slot];
    front.settleRecord = record;
    front.residentExisting = existing || null;
  }

  _activateResident(p) {
    if (!Array.isArray(this.state.residents)) this.state.residents = [];
    const record = p.settleRecord;
    if (!record) return;
    const existing = this.state.residents.find((r) => r.handle === record.handle);
    if (existing) Object.assign(existing, record);
    else this.state.residents.push(record);
    while (this.state.residents.length > 100) {
      const i = this.state.residents.findIndex((r) => !r.pinned);
      if (i < 0) break;
      this.state.residents.splice(i, 1);
    }
    if (!this.residents.some((r) => r.record.handle === record.handle)) {
      this._spawnResidentChar(record);
    }
    this.onUIEvent('toast', {
      text: `🏡 ${record.handle} menetap jadi warga Sobuljou di ${record.spotLabel}!`,
      kind: 'info'
    });
  }

  _spawnResidentChar(record) {
    const spot = RESIDENT_SPOTS[record.slot % RESIDENT_SPOTS.length];
    const char = createPassengerCharacter();
    char.root.position.set(spot.x, 0, spot.z);
    char.root.rotation.y = Math.PI * 0.85;
    char.state = 'idle';
    char.root.traverse((o) => { o.castShadow = false; });
    this.scene.add(char.root);
    this._tintResident(char, record.handle);
    this._attachNameplate(char, record.handle);
    this.residents.push({ char, record, waveTimer: 3 + Math.random() * 9 });
  }

  // --- v1.5 penumpang naik kereta ---
  _moveAlong(p, dt, speed) {
    const pos = p.char.root.position;
    while (p.waypoints && p.waypoints.length) {
      const t = p.waypoints[0];
      const dx = t.x - pos.x, dz = t.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 0.14) { pos.x = t.x; pos.z = t.z; p.waypoints.shift(); continue; }
      pos.x += (dx / dist) * speed * dt;
      pos.z += (dz / dist) * speed * dt;
      p.char.root.rotation.y = Math.atan2(dx, dz);
      p.char.state = 'walk';
      return false;
    }
    return true;
  }

  _assignSeat(p) {
    if (p.seatId != null || this.state.stationLevel < 3) return false;
    const free = this.seatOccupants.findIndex((o) => !o);
    if (free < 0) return false;
    p.seatId = free;
    p.doorId = Math.floor(free / 2);
    this.seatOccupants[free] = p;
    return true;
  }

  _tryPromote(p) {
    if (this._assignSeat(p)) this._sendToWaitingArea(p);
  }

  _sendToWaitingArea(p) {
    const pos = p.char.root.position;
    const side = pos.x >= 0 ? 1 : -1;
    let spot;
    if (p.seatId != null) {
      spot = PLATFORM_SPOTS[p.seatId];
    } else {
      const idx = this.passengers.filter((q) => q !== p && q.seatId == null
        && (q.phase === 'WAIT_TRAIN' || q.phase === 'TO_PLATFORM')).length;
      spot = PLAZA_WAIT_SPOTS[idx % PLAZA_WAIT_SPOTS.length];
      if (this.state.stationLevel < 3) {
        this.onUIEvent('toast', { text: '🚂 Kereta dibuka pada level 3. Penumpang menunggu di plaza aman.', kind: 'info' });
      } else {
        this.onUIEvent('toast', { text: '🎫 Kursi kereta penuh, penumpang menunggu kereta berikutnya di plaza aman.', kind: 'info' });
      }
    }
    p.waypoints = [
      new THREE.Vector3(side * 2.2, 0, 0.9),
      new THREE.Vector3(side * 3.4, 0, -2.2),
      new THREE.Vector3(spot.x, 0, spot.z)
    ];
    if (p.seatId == null) p.waypoints = [new THREE.Vector3(spot.x, 0, spot.z)];
    p.phase = 'TO_PLATFORM';
    this._syncWaitingTickets();
  }

  // v1.8 meteran kolektif KERETA PENUH %: kursi terisi dari 8,
  // naik saat penumpang diterima/duduk, reset kereta berikutnya
  // karena kursi dikosongkan saat berangkat.
  getTrainFullness() {
    const occupied = this.seatOccupants.filter(Boolean).length;
    return { occupied, capacity: this.seatOccupants.length,
      percent: trainFullPercent(occupied, this.seatOccupants.length) };
  }

  // HUD statistik live: Antre / Dilayani / Bon / Berangkat, angka hidup.
  getLiveStats() {
    return queueStats(this.passengers, this.pendingRequests.length, this.state.stats);
  }

  // Jalur VIP: penumpang pengirim gift melompat antrean loket (tepat
  // di belakang yang sedang dilayani). Bila masih di antrean komentar
  // pending, request-nya dipindah ke depan pending.
  applyVipPriority(sender) {
    const boardingLocked = this.train.state === 'BOARDING' || this.train.state === 'DOORS_CLOSING';
    const fair = this.vipFair.check(sender);
    if (!fair.ok || boardingLocked) {
      return { moved: false, position: -1, reason: boardingLocked ? 'boarding-terkunci' : fair.reason };
    }
    const result = vipJumpQueue(this.passengers, sender, { boardingLocked });
    if (result.moved) {
      this.vipFair.record(sender);
      this._recomputeQueueSlots();
      return result;
    }
    const clean = cleanHandle(sender);
    const idx = this.pendingRequests.findIndex((r) => cleanHandle(r.handle) === clean);
    if (idx > 0) {
      const [req] = this.pendingRequests.splice(idx, 1);
      this.pendingRequests.unshift(req);
      this.vipFair.record(sender);
      return { moved: true, position: -1, pending: true };
    }
    return result;
  }

  // Menu gift joget: petugas joget, joget bareng semua, juragan + mahkota
  // partikel emas di atas penumpang pengirim/petugas. Tanpa nominal.
  startDanceParty(scope = 'officers', crown = false) {
    const dur = scope === 'all' ? 6 : 4;
    for (const o of this.officers || []) {
      if (o.escort) continue; // sedang membimbing, jangan ditimpa
      o.reactState = 'dance'; o.timer = dur; o.char.state = 'dance';
    }
    if (!this.isKeeperSpeaking) { this.keeper.state = 'dance'; this.keeperActionTimer = dur; }
    if (scope === 'all') {
      for (const p of this.passengers) {
        if (p.phase === 'WAITING' || p.phase === 'ENTERING') p.danceUntil = this.elapsed + dur;
      }
    }
    this.particles.burst(0, 2.6, 2.0, crown ? 0xfacc15 : 0xf472b6, crown ? 18 : 12, 5); // partikel dibatasi (HP)
    if (crown) this.particles.burst(0, 3.4, 1.8, 0xfacc15, 10, 3);
    this.sound.playGift();
    return true;
  }

  // Milestone like tercapai: petir perayaan stasiun (kilat partikel +
  // klakson + petugas happy), banner ditangani HUD.
  triggerLikeMilestone(milestone) {
    this.particles.burst(0, 5.5, -2, 0xfde047, 40, 8);
    this.particles.burst(-3, 4.5, 0, 0x38bdf8, 24, 6);
    this.particles.burst(3, 4.5, 0, 0xf472b6, 24, 6);
    this.sound.playTrainHorn();
    for (const o of this.officers || []) {
      if (o.escort) continue;
      o.reactState = 'happy'; o.timer = 2.5; o.char.state = 'happy';
    }
    this.onUIEvent('likeMilestone', { milestone });
    return true;
  }

  _callBoarding() {
    // v1.6 bersihkan kursi basi (penumpang sudah hilang/pergi) agar kursi
    // tidak terkunci selamanya dan penumpang baru bisa naik
    this.seatOccupants = this.seatOccupants.map((o) =>
      (o && this.passengers.includes(o) && o.phase !== 'LEAVING') ? o : null);
    const seated = this.passengers.filter((p) => p.phase === 'WAIT_TRAIN' && p.seatId != null);
    seated.forEach((p, i) => { p.boardAt = this.elapsed + 0.4 + i * 0.7; });
    if (seated.length) {
      this.audioQueue?.enqueue({ kind: 'boarding', profile: 'amel', priority: 80, voiceId: 'train_boarding_call',
        text: 'Penumpang bertiket, silakan naik kereta lewat pintu yang dibuka. Hati-hati di peron ya!',
        onStart: () => this.startKeeperSpeaking(), onEnd: () => this.stopKeeperSpeaking() });
      this.onUIEvent('toast', { text: `🚂 ${seated.length} penumpang naik kereta!`, kind: 'info' });
    }
  }

  _onTrainDeparted() {
    this.vipFair?.resetTrain();
    // v1.8 payoff kartu pos: kumpulkan penumpang ronde ini sebelum
    // dihapus, top 3 + tujuan terbanyak ditampilkan singkat di HUD.
    const postcard = postcardSummary(this.passengers
      .filter((q) => q.phase === 'ON_TRAIN')
      .map((q) => ({ handle: q.req?.handle,
        destinationName: q.req?.destination?.name, giftClass: q.giftClass })));
    let departed = 0;
    for (let i = this.passengers.length - 1; i >= 0; i--) {
      const p = this.passengers[i];
      if (p.phase !== 'ON_TRAIN') continue;
      departed++;
      this.train.group.remove(p.char.root);
      if (p.seatId != null) this.seatOccupants[p.seatId] = null;
      this._activateResident(p);
      this.passengers.splice(i, 1);
    }
    if (departed) {
      this.state.stats.departed = (this.state.stats.departed || 0) + departed;
      this.audioQueue?.enqueue({ voiceId: 'train_departed', priority: 60, profile: 'amel',
        text: 'Kereta berangkat! Selamat jalan, sampai jumpa di Sobuljou!' });
    }
    // v1.7.3 antara kereta: rotasi perkenalan enam tujuan fantasi
    this.onUIEvent('trainDeparted', { departed, postcard });
    // Penumpang plaza dipromosikan untuk kereta berikutnya
    for (const p of this.passengers) {
      if (p.phase === 'WAIT_TRAIN' && p.seatId == null) this._tryPromote(p);
    }
    this._syncWaitingTickets();
    this.onStateChanged?.();
  }

  _syncWaitingTickets() {
    this.state.waitingTickets = this.passengers
      .filter((p) => p.accepted && (p.phase === 'TO_PLATFORM' || p.phase === 'WAIT_TRAIN'))
      .map((p) => ({ handle: p.req.handle, destId: p.req.destination?.id || '' }));
  }

  _restoreWaitingTickets() {
    for (const t of (this.state.waitingTickets || [])) {
      const dest = DESTINATIONS.find((d) => d.id === t.destId) || DESTINATIONS[0];
      const char = createPassengerCharacter();
      char.state = 'idle';
      this.scene.add(char.root);
      const p = { char, req: { handle: t.handle, text: '', destination: dest },
        phase: 'WAIT_TRAIN', slotIdx: 99, targetPos: new THREE.Vector3(),
        reactTimer: 0, accepted: true, seatId: null, doorId: null, waypoints: [] };
      this.passengers.push(p);
      this._prepareResident(p);
      this._assignSeat(p);
      const spot = p.seatId != null ? PLATFORM_SPOTS[p.seatId]
        : PLAZA_WAIT_SPOTS[this.passengers.length % PLAZA_WAIT_SPOTS.length];
      char.root.position.set(spot.x, 0, spot.z);
      char.root.rotation.y = Math.PI;
    }
  }

  _spawnSavedResidents() {
    const all = Array.isArray(this.state.residents) ? this.state.residents : [];
    const saved = [...all.filter((r) => r.pinned), ...all.filter((r) => !r.pinned).slice(-12)].slice(0, 12);
    for (const record of saved) {
      if (this.residents.some((r) => r.record.slot === record.slot)) continue;
      this._spawnResidentChar(record);
    }
  }

  _updateResidents(dt) {
    for (const r of this.residents) {
      r.waveTimer -= dt;
      if (r.waveTimer <= 0) {
        r.char.state = r.char.state === 'wave' ? 'idle' : 'wave';
        r.waveTimer = r.char.state === 'wave' ? 1.6 : 5 + Math.random() * 9;
      }
      updateCharacterAnimation(r.char, dt, this.elapsed);
    }
  }

  clearResidents() {
    for (const r of this.residents) this.scene.remove(r.char.root);
    this.residents = [];
    this.state.residents = [];
    for (const p of this.passengers) { p.settleSpot = null; p.settleRecord = null; }
    this.onStateChanged?.();
  }

  togglePinResident(handle) {
    const r = (this.state.residents || []).find((x) => x.handle === handle);
    if (!r) return false;
    r.pinned = !r.pinned;
    this.onStateChanged?.();
    return r.pinned;
  }

  deleteResident(handle) {
    const before = (this.state.residents || []).length;
    this.state.residents = (this.state.residents || []).filter((x) => x.handle !== handle);
    const i = this.residents.findIndex((x) => x.record.handle === handle);
    if (i >= 0) { this.scene.remove(this.residents[i].char.root); this.residents.splice(i, 1); }
    this.onStateChanged?.();
    return this.state.residents.length < before;
  }

  // --- v1.5 petugas lingkaran: Shin, Wulan, Inoo Chan (Amel tetap loket) ---
  _spawnOfficers() {
    const defs = [
      // v1.5.2 digeser masuk frame portrait (Inoo dulu terpotong tepi kiri)
      { role: 'shin', label: 'Shin • Sinyal', x: 4.8, z: -3.7, rot: -0.35 }, // v1.6 Shin terlihat di ujung peron dekat rel aman
      { role: 'wulan', label: 'Wulan • Informasi', x: 3.3, z: 2.0, rot: -0.55 },
      { role: 'inoo', label: 'Inoo • Kepala Stasiun', x: -1.3, z: 2.1, rot: 0.55 }
    ];
    this.officers = defs.map((d) => {
      const char = createOfficerCharacter(d.role);
      char.root.position.set(d.x, 0, d.z);
      char.root.rotation.y = d.rot;
      char.state = 'idle';
      this.scene.add(char.root);
      this._attachNameplate(char, d.label, { officer: true }); // v1.5.2 label petugas lebih besar
      attachGorenganProp(char); // v1.7 gorengan pegawai
      return { char, role: d.role, timer: 0, escort: null,
        home: { x: d.x, z: d.z, rot: d.rot }, heading: { x: 0, z: 1 } };
    });
  }

  // v1.5.1 Inoo Chan membacakan komentar penonton sebelum Amel menjawab
  startInooReading() {
    this.inooReading = true;
    const inoo = (this.officers || []).find((o) => o.role === 'inoo');
    if (inoo) inoo.char.state = 'talk';
  }

  stopInooReading() {
    this.inooReading = false;
    const inoo = (this.officers || []).find((o) => o.role === 'inoo');
    if (inoo && inoo.escort) return; // v1.7.1 sedang membimbing, jangan ditimpa
    if (inoo && inoo.timer > 0 && inoo.reactState) inoo.char.state = inoo.reactState;
    else if (inoo) inoo.char.state = 'idle';
  }

  _officerReact(decision, front = null) {
    const accepted = decision !== 'REJECT';
    const states = accepted
      ? { shin: 'flag', wulan: 'point', inoo: Math.random() < 0.5 ? 'schedule' : 'whistle' }
      : { shin: 'sweep', wulan: 'balloon', inoo: 'lostfound' };
    for (const o of this.officers || []) {
      o.reactState = states[o.role];
      o.timer = accepted ? 3.2 : 4.5;
      // v1.6.2 hukuman/reaksi petugas SELALU tampil tiap keputusan,
      // termasuk Inoo yang baru selesai membacakan komentar.
      o.char.state = states[o.role];
    }
    if (!accepted) { // Amel geleng ramah menunjuk papan tujuan lain
      this.keeper.state = 'shake';
      this.keeperActionTimer = 2.2;
      // Penumpang ditolak menjalani hukuman lucu bergiliran di depan loket:
      // menyapu (Shin), balon badut (Wulan), koper raksasa (Inoo), geleng (Amel).
      const punishments = [
        { state: 'sweep', label: 'menyapu confetti' },
        { state: 'balloon', label: 'jadi badut balon kereta' },
        { state: 'lostfound', label: 'bawa koper raksasa lost and found' },
        { state: 'shake', label: 'geleng menunjuk papan tujuan lain' }
      ];
      this._punishIdx = ((this._punishIdx || 0) + 1) % punishments.length;
      const punish = punishments[this._punishIdx];
      // v1.7.1 petugas pembimbing bergiliran Shin -> Wulan -> Inoo Chan;
      // Amel tetap di loket. Penumpang berjalan dibimbing ke area hukuman.
      const guideRoles = ['shin', 'wulan', 'inoo'];
      this._guideIdx = ((this._guideIdx || 0) + 1) % guideRoles.length;
      const guideRole = guideRoles[this._guideIdx];
      this._punishAreaIdx = ((this._punishAreaIdx || 0) + 1) % PUNISH_AREAS.length;
      if (front) {
        front.punishState = punish.state;
        front.punishLabel = punish.label;
        front.guideRole = guideRole;
        front.punishArea = PUNISH_AREAS[this._punishAreaIdx];
        attachPunishmentProp(front.char, punish.state);
        // Label hukuman terbaca di atas penumpang selama dibimbing + dihukum
        front.punishPlate = this._attachNameplate(front.char, `Hukuman: ${punish.label}`, { officer: true });
        front.punishPlate.position.y = 2.62;
      }
      this.onUIEvent('toast', {
        text: `Hukuman lucu: ${front?.req?.handle || 'penumpang'} dibimbing ${GUIDE_NAMES[guideRole]} ${punish.label}!`,
        kind: 'money'
      });
    }
  }

  // v1.7.1 petugas pembimbing: jemput penumpang ditolak di loket, berjalan
  // di sampingnya ke area hukuman, mengawasi hukuman, lalu kembali ke pos.
  _tryStartEscort(p) {
    const officers = this.officers || [];
    let guide = officers.find((o) => o.role === p.guideRole && !o.escort)
      || officers.find((o) => !o.escort);
    if (!guide) return false; // semua petugas sibuk membimbing, penumpang menunggu
    p.guide = guide;
    p.guideRole = guide.role;
    guide.escort = { p, stage: 'fetch' };
    guide.timer = 0;
    guide.reactState = null;
    return true;
  }

  _moveOfficer(o, dt, tx, tz, speed = 3.6) {
    const pos = o.char.root.position;
    const dx = tx - pos.x, dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.16) { pos.x = tx; pos.z = tz; return true; }
    o.heading = { x: dx / dist, z: dz / dist };
    pos.x += o.heading.x * speed * dt;
    pos.z += o.heading.z * speed * dt;
    o.char.root.rotation.y = Math.atan2(dx, dz);
    o.char.state = 'walk';
    return false;
  }

  _updateOfficers(dt) {
    for (const o of this.officers || []) {
      if (o.escort) {
        const { p, stage } = o.escort;
        const pp = p.char.root.position;
        if (stage === 'fetch') {
          // Jemput di samping penumpang depan loket
          if (this._moveOfficer(o, dt, pp.x + 0.95, pp.z + 0.25)) {
            o.escort.stage = 'lead';
            if (p.phase === 'ESCORT_WAIT') p.phase = 'ESCORTED';
            o.char.state = 'point'; // menunjuk jalan ke area hukuman
          }
        } else if (stage === 'lead') {
          const area = p.punishArea || PUNISH_AREAS[0];
          const watchX = area.x + (area.x < 0 ? 1.15 : -1.15); // di samping titik hukuman
          if (this._moveOfficer(o, dt, watchX, area.z)) o.escort.stage = 'watch';
        } else if (stage === 'watch') {
          // Mengawasi sambil ikut hukuman lucu, menghadap penumpang
          o.char.state = p.punishState || 'sweep';
          o.char.root.rotation.y = Math.atan2(pp.x - o.char.root.position.x, pp.z - o.char.root.position.z);
        } else if (stage === 'return') {
          if (this._moveOfficer(o, dt, o.home.x, o.home.z)) {
            o.escort = null;
            o.char.state = 'idle';
            o.char.root.rotation.y = o.home.rot;
          }
        }
        updateCharacterAnimation(o.char, dt, this.elapsed);
        continue;
      }
      // Reaksi/hukuman petugas tidak ditimpa status membaca Inoo
      if (o.role === 'inoo' && this.inooReading && !(o.timer > 0 && o.reactState)) o.char.state = 'talk';
      if (o.timer > 0) {
        o.timer -= dt;
        if (o.timer <= 0 && !(o.role === 'inoo' && this.inooReading)) o.char.state = 'idle';
      }
      updateCharacterAnimation(o.char, dt, this.elapsed);
    }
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
      kind: 'mission_claim', profile: 'amel', priority: 78,
      text: 'Misi selesai! Hadiahnya sudah masuk, terima kasih sudah membantu Amel!',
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

  // --- v1.5 sistem tukang upgrade bangunan ---
  upgradeStation() {
    if (this.state.construction) {
      const c = this.state.construction;
      this.onUIEvent('toast', {
        text: `🔨 Tukang sedang membangun (${Math.floor(c.progress * 100)}%). Tunggu sampai selesai ya!`,
        kind: 'info'
      });
      return false;
    }
    const nextLvl = this.state.stationLevel + 1;
    if (nextLvl >= STATION_LEVELS.length) return false;
    const cfg = STATION_LEVELS[nextLvl];
    if (this.state.money < cfg.cost) {
      this.sound.playReject();
      this.audioQueue?.enqueue({
        kind: 'upgrade_kurang', profile: 'amel', priority: 72,
        text: 'Uangnya belum cukup, Kak. Kumpulkan dulu dari tiket dan gift penonton ya!',
        voiceId: 'upgrade_kurang',
        onStart: () => this.startKeeperSpeaking(),
        onEnd: () => this.stopKeeperSpeaking()
      });
      this.onUIEvent('toast', { text: `Uang belum cukup! Butuh ${formatRupiah(cfg.cost)}`, kind: 'warn' });
      return false;
    }
    // Potong biaya satu kali, level lama tetap aktif sampai tukang selesai
    this.state.money -= cfg.cost;
    const now = Date.now();
    this.state.construction = {
      targetLevel: nextLvl,
      paidCost: cfg.cost,
      progress: 0,
      duration: Math.min(45, 20 + nextLvl * 3),
      startedAt: now,
      updatedAt: now
    };
    this._startConstructionVisuals();
    this.onUIEvent('toast', { text: `🔨 Tukang Sobuljou mulai membangun ${cfg.name}!`, kind: 'upgrade' });
    this.audioQueue?.enqueue({
      kind: 'construction_start', profile: 'amel', priority: 82, voiceId: 'build_start',
      text: `Para tukang mulai membangun ${cfg.name}. Amel tetap melayani dari dalam loket ya!`,
      onStart: () => this.startKeeperSpeaking(), onEnd: () => this.stopKeeperSpeaking()
    });
    this._emitConstruction();
    this.onStateChanged();
    return true;
  }

  _emitConstruction() {
    const c = this.state.construction;
    this.onUIEvent('constructionStatus', c ? {
      targetLevel: c.targetLevel,
      name: STATION_LEVELS[c.targetLevel].name,
      progress: c.progress
    } : null);
  }

  _startConstructionVisuals() {
    if (!this.constructionSite) {
      this.constructionSite = buildConstructionSite();
      this.constructionSite.group.position.set(0, 0, -0.4);
      this.scene.add(this.constructionSite.group);
    }
    this.constructionSite.setProgress(this.state.construction?.progress || 0);
    if (!this.builders.length) {
      // v1.5.2 tiga titik kerja di sisi depan/samping scaffold agar ketiganya
      // terlihat jelas di portrait (dulu satu tukang di belakang bangunan)
      const spots = [
        { x: -3.15, z: 2.0, role: 'carry' },
        { x: 3.55, z: 1.7, role: 'hammer' },
        { x: 1.7, z: 3.1, role: 'saw' }
      ];
      spots.forEach((spot, i) => {
        const char = createBuilderCharacter();
        char.root.scale.setScalar(1.1); // v1.5.2 tukang lebih terbaca
        this._attachNameplate(char, `🔨 Tukang ${i + 1}`);
        char.root.position.set(9 + i * 1.2, 0, 7.5 - i); // datang dari arah desa
        char.state = 'carry';
        this.scene.add(char.root);
        this.builders.push({ char, spot, roleTimer: 3 + i * 1.7 });
      });
    }
  }

  _restoreConstruction() {
    const c = this.state.construction;
    if (!c) return;
    // Progres offline dari waktu berlalu, dibatasi maks +50% dan tidak langsung selesai
    const elapsedSec = Math.max(0, (Date.now() - (c.updatedAt || c.startedAt || Date.now())) / 1000);
    c.progress = Math.min(0.95, c.progress + Math.min(0.5, elapsedSec / (c.duration || 30)));
    c.updatedAt = Date.now();
    this._startConstructionVisuals();
    this._emitConstruction();
  }

  _updateConstruction(dt) {
    // Tukang pulang setelah peresmian
    if (this.builderLeaveTimer > 0) {
      this.builderLeaveTimer -= dt;
      for (const b of this.builders) {
        b.char.state = 'walk';
        b.char.root.position.x += 3.2 * dt;
        b.char.root.rotation.y = Math.PI / 2;
        updateCharacterAnimation(b.char, dt, this.elapsed);
      }
      if (this.builderLeaveTimer <= 0) {
        for (const b of this.builders) this.scene.remove(b.char.root);
        this.builders = [];
      }
      return;
    }
    const c = this.state.construction;
    if (!c) return;
    c.progress = Math.min(1, c.progress + dt / (c.duration || 30));
    c.updatedAt = Date.now();
    this.constructionSite?.setProgress(c.progress);
    // Tukang: jalan ke titik kerja lalu peran bergantian
    const roles = ['carry', 'hammer', 'saw', 'paint'];
    for (const b of this.builders) {
      const pos = b.char.root.position;
      const dx = b.spot.x - pos.x, dz = b.spot.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.25) {
        pos.x += (dx / dist) * 3.0 * dt;
        pos.z += (dz / dist) * 3.0 * dt;
        b.char.root.rotation.y = Math.atan2(dx, dz);
        b.char.state = 'carry';
      } else {
        b.char.root.rotation.y = Math.atan2(-pos.x, -0.4 - pos.z);
        b.roleTimer -= dt;
        if (b.roleTimer <= 0) {
          b.roleTimer = 3.5 + Math.random() * 2;
          b.spot.role = roles[(roles.indexOf(b.spot.role) + 1) % roles.length];
        }
        b.char.state = c.progress < 0.25 && b.spot.role === 'paint' ? 'hammer' : b.spot.role;
      }
      updateCharacterAnimation(b.char, dt, this.elapsed);
    }
    this._emitConstruction();
    if (c.progress >= 1) this._finishConstruction();
  }

  _finishConstruction() {
    const c = this.state.construction;
    if (!c) return;
    const nextLvl = c.targetLevel;
    const cfg = STATION_LEVELS[nextLvl];
    this.state.construction = null;
    this.state.stationLevel = nextLvl;
    this.state.viewers += 150 * nextLvl;
    this.state.likes += 200;
    if (this.constructionSite) {
      this.scene.remove(this.constructionSite.group);
      this.constructionSite = null;
    }
    for (const b of this.builders) b.char.state = 'wave';
    this.builderLeaveTimer = 2.6;
    this.rebuildStation(true);
    this.sound.playUpgradeFanfare();
    this.audioQueue?.enqueue({
      kind: 'construction_done', profile: 'announcer', priority: 85, preChime: true, voiceId: 'build_done',
      text: `Bangunan ${cfg.name} selesai. Terima kasih, para tukang! ${cfg.unlockText}`,
      onStart: () => this.startKeeperSpeaking(), onEnd: () => this.stopKeeperSpeaking()
    });
    this.onUIEvent('toast', { text: `🏗️ Lv.${nextLvl}: ${cfg.name} Selesai Dibangun!`, kind: 'upgrade' });
    this.onUIEvent('keeperSpeak', {
      text: cfg.unlockText, tag: `LEVEL ${nextLvl}`, tagClass: 'tag-mission',
      chatLine: `🎉 ${cfg.unlockText}`
    });
    this._emitConstruction();
    // Kereta baru dibuka: penumpang plaza dipanggil ke peron
    if (nextLvl >= 3) {
      for (const p of this.passengers) {
        if (p.phase === 'WAIT_TRAIN' && p.seatId == null) this._tryPromote(p);
      }
      this.train.triggerArrival();
    }
    this.onStateChanged();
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
        kind: 'bell', profile: 'amel', priority: 55,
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
