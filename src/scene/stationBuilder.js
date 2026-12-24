import * as THREE from 'three';

function mat(color, roughness = 0.72, metalness = 0.08, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
    envMapIntensity: 0.7 // pantulan lingkungan lembut ala HDR
  });
}

function makeSignTexture(title, subtitle, bg = '#0f766e', fg = '#fef08a') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = fg;
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 62);

  if (subtitle) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(subtitle, canvas.width / 2, 114);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Membangun lingkungan dunia hidup (tanah, jalan, pohon, awan, bukit).
 */
export function buildLivingEnvironment(scene) {
  const envGroup = new THREE.Group();

  // Tanah rumput utama
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 110),
    mat(0x4ade80, 0.92, 0.0)
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  envGroup.add(ground);

  // Patch area stasiun
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.05, 11),
    mat(0xd6d3d1, 0.88)
  );
  plaza.position.set(0, 0.025, 2.2);
  plaza.receiveShadow = true;
  envGroup.add(plaza);

  // Jalan setapak penumpang dari depan
  const walkway = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.04, 16),
    mat(0xcbd5e1, 0.85)
  );
  walkway.position.set(0, 0.02, 10.5);
  walkway.receiveShadow = true;
  envGroup.add(walkway);

  // Bukit jauh untuk nuansa diorama sinematik
  const hillMat = mat(0x22c55e, 0.95);
  const hillPositions = [
    [-22, -20, 9],
    [-8, -24, 12],
    [12, -22, 10],
    [25, -18, 8]
  ];
  hillPositions.forEach(([x, z, r]) => {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), hillMat);
    hill.scale.set(1.5, 0.55, 1.1);
    hill.position.set(x, -1.2, z);
    envGroup.add(hill);
  });

  // Pohon low-poly bergoyang lembut
  const trees = [];
  const trunkMat = mat(0x78350f, 0.9);
  const leafMats = [mat(0x16a34a, 0.82), mat(0x15803d, 0.85), mat(0x22c55e, 0.8)];
  const treeCoords = [
    [-10.5, 4.5],
    [-12, -1.2],
    [-9.5, 9.5],
    [10.5, 4.0],
    [12.2, -1.0],
    [9.8, 9.8],
    [-15, -10.5],
    [15, -10.5]
  ];

  treeCoords.forEach(([x, z], idx) => {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.4, 7), trunkMat);
    trunk.position.y = 0.7;
    trunk.castShadow = true;

    const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.7, 7), leafMats[idx % leafMats.length]);
    crown1.position.y = 2.0;
    crown1.castShadow = true;

    const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.3, 7), leafMats[(idx + 1) % leafMats.length]);
    crown2.position.y = 2.95;
    crown2.castShadow = true;

    tree.add(trunk, crown1, crown2);
    envGroup.add(tree);
    trees.push({ group: tree, phase: idx * 1.3 });
  });

  // Awan bergerak di langit
  const clouds = [];
  const cloudMat = mat(0xffffff, 0.95);
  for (let i = 0; i < 6; i++) {
    const cloud = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 1.3), cloudMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.1), cloudMat);
    b2.position.set(0.3, 0.45, 0);
    cloud.add(b1, b2);
    cloud.position.set(-28 + i * 11, 11 + (i % 3) * 1.4, -14 - (i % 2) * 6);
    envGroup.add(cloud);
    clouds.push({ group: cloud, speed: 0.45 + (i % 3) * 0.18 });
  }

  scene.add(envGroup);

  return {
    envGroup,
    plaza,
    update(elapsed, dt) {
      for (const t of trees) {
        t.group.rotation.z = Math.sin(elapsed * 1.3 + t.phase) * 0.035;
      }
      for (const c of clouds) {
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 34) {
          c.group.position.x = -34;
        }
      }
    }
  };
}

/**
 * Membangun visual stasiun sesuai Level 0 - 7.
 * Mengembalikan Group + referensi bel & objek interaktif untuk animasi.
 */
export function buildStationForLevel(level, envRef) {
  const group = new THREE.Group();
  let bellMesh = null;
  let holoRing = null;
  let signalLight = null;

  // Sesuaikan warna plaza berdasarkan level
  if (envRef?.plaza) {
    if (level === 0) envRef.plaza.material.color.setHex(0xc29b61); // Tanah kosong
    else if (level <= 3) envRef.plaza.material.color.setHex(0xd6d3d1); // Beton
    else if (level <= 6) envRef.plaza.material.color.setHex(0xe2e8f0); // Keramik kota
    else envRef.plaza.material.color.setHex(0x1e293b); // Futuristik gelap elegan
  }

  // Helper membuat bel loket interaktif
  const addInteractiveBellAndStamp = (x, y, z) => {
    const bellGroup = new THREE.Group();
    bellGroup.position.set(x, y, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 12), mat(0x1f2937, 0.5));
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      mat(0xfacc15, 0.25, 0.85)
    );
    dome.position.y = 0.02;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), mat(0xef4444, 0.4));
    knob.position.y = 0.14;

    bellGroup.add(base, dome, knob);
    bellGroup.traverse((o) => {
      o.userData.interactType = 'bell';
    });
    group.add(bellGroup);
    bellMesh = bellGroup;

    // Bantalan stempel & buku tiket
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.26), mat(0x2563eb, 0.7));
    ledger.position.set(-0.42, y + 0.02, z);
    ledger.userData.interactType = 'booth';
    group.add(ledger);
  };

  // === LEVEL 0: TANAH KOSONG ===
  if (level === 0) {
    // Peti kayu darurat sebagai meja loket
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.82, 0.8), mat(0x92400e, 0.88));
    crate.position.set(0, 0.41, 0.2);
    crate.castShadow = true;
    crate.receiveShadow = true;
    crate.userData.interactType = 'booth';
    group.add(crate);

    // Papan kayu miring "CALON STASIUN DODO"
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.2, 8), mat(0x78350f, 0.9));
    pole.position.set(-1.6, 1.1, 0.3);
    pole.castShadow = true;
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.72, 0.09),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('SOBULJOU', 'CALON STASIUN • TANAH KOSONG', '#78350f', '#fde047'),
        roughness: 0.75
      })
    );
    signBoard.position.set(-1.6, 1.95, 0.36);
    signBoard.rotation.z = -0.05;
    signBoard.castShadow = true;
    group.add(pole, signBoard);

    // Patok pembatas tanah
    [
      [-3.5, 2.5],
      [3.5, 2.5],
      [-3.5, -2.5],
      [3.5, -2.5]
    ].forEach(([px, pz]) => {
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 6), mat(0xb45309, 0.9));
      stake.position.set(px, 0.37, pz);
      group.add(stake);
    });

    addInteractiveBellAndStamp(0.45, 0.82, 0.25);
  }

  // === LEVEL 1+: LOKET SEDERHANA ===
  if (level >= 1 && level < 4) {
    // Kios loket kayu + atap kanopi
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 1.0), mat(0x0f766e, 0.7));
    desk.position.set(0, 0.48, 0.2);
    desk.castShadow = true;
    desk.receiveShadow = true;
    desk.userData.interactType = 'booth';

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.2), mat(0xfef3c7, 0.6));
    counterTop.position.set(0, 0.98, 0.22);
    counterTop.castShadow = true;
    counterTop.userData.interactType = 'booth';
    group.add(desk, counterTop);

    // Tiang kios & atap seng warna-warni
    [-1.15, 1.15].forEach((px) => {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 0.14), mat(0x92400e, 0.8));
      p1.position.set(px, 1.25, -0.35);
      p1.castShadow = true;
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.35, 0.12), mat(0x92400e, 0.8));
      p2.position.set(px, 1.18, 0.65);
      p2.castShadow = true;
      group.add(p1, p2);
    });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.14, 1.8), mat(0xef4444, 0.55));
    roof.position.set(0, 2.5, 0.15);
    roof.rotation.x = 0.12;
    roof.castShadow = true;
    group.add(roof);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.55, 0.08),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('SOBULJOU', 'LOKET AMEL • TIKET & CURHAT', '#0f766e', '#fef08a'),
        roughness: 0.6
      })
    );
    sign.position.set(0, 2.85, 0.8);
    group.add(sign);

    addInteractiveBellAndStamp(0.65, 1.03, 0.28);
  }

  // === LEVEL 2+: PERON PENUMPANG ===
  if (level >= 2) {
    const platMat = level >= 7 ? mat(0x334155, 0.4, 0.4) : mat(0x94a3b8, 0.85);
    const platform = new THREE.Mesh(new THREE.BoxGeometry(16, 0.36, 2.9), platMat);
    platform.position.set(0, 0.18, -3.1);
    platform.receiveShadow = true;
    group.add(platform);

    // Garis kuning pengaman peron
    const safetyLine = new THREE.Mesh(
      new THREE.BoxGeometry(15.8, 0.03, 0.22),
      level >= 7 ? mat(0x22d3ee, 0.3, 0.2, 0x06b6d4, 0.9) : mat(0xfacc15, 0.6)
    );
    safetyLine.position.set(0, 0.37, -4.35);
    group.add(safetyLine);

    // Bangku tunggu peron
    [-4.5, 4.5].forEach((bx) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.42, 0.65), mat(0xb45309, 0.75));
      bench.position.set(bx, 0.45, -2.5);
      bench.castShadow = true;
      group.add(bench);
    });

    // Lampu peron
    [-6.2, 6.2].forEach((lx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8), mat(0x1e293b, 0.5, 0.5));
      post.position.set(lx, 1.75, -2.3);
      post.castShadow = true;
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 10, 10),
        mat(0xfef08a, 0.2, 0.1, level >= 7 ? 0x22d3ee : 0xfde047, 0.85)
      );
      lamp.position.set(lx, 3.4, -2.3);
      group.add(post, lamp);
    });
  }

  // === LEVEL 3+: REL KERETA API ===
  if (level >= 3) {
    // Batu kricak (ballast)
    const ballast = new THREE.Mesh(new THREE.BoxGeometry(72, 0.12, 2.6), mat(0x57534e, 0.95));
    ballast.position.set(0, 0.06, -5.8);
    ballast.receiveShadow = true;
    group.add(ballast);

    // Bantalan rel kayu/beton
    const sleeperMat = level >= 7 ? mat(0x0f172a, 0.5) : mat(0x451a03, 0.9);
    const sleeperGeo = new THREE.BoxGeometry(0.28, 0.12, 2.0);
    for (let x = -32; x <= 32; x += 1.1) {
      const sleeper = new THREE.Mesh(sleeperGeo, sleeperMat);
      sleeper.position.set(x, 0.14, -5.8);
      group.add(sleeper);
    }

    // Sepasang rel baja / rel neon maglev
    const railMat =
      level >= 7
        ? mat(0x38bdf8, 0.2, 0.9, 0x0ea5e9, 0.7)
        : mat(0xcbd5e1, 0.3, 0.88);
    const railGeo = new THREE.BoxGeometry(72, 0.12, 0.12);
    const railFront = new THREE.Mesh(railGeo, railMat);
    railFront.position.set(0, 0.24, -5.25);
    const railBack = new THREE.Mesh(railGeo, railMat);
    railBack.position.set(0, 0.24, -6.35);
    group.add(railFront, railBack);

    // Tiang sinyal kereta api
    const sigPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.0, 8), mat(0x334155, 0.5));
    sigPost.position.set(-7.5, 1.5, -4.5);
    const sigBox = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, 0.3), mat(0x0f172a, 0.5));
    sigBox.position.set(-7.5, 2.75, -4.5);
    signalLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 10),
      mat(0x22c55e, 0.3, 0.2, 0x22c55e, 0.9)
    );
    signalLight.position.set(-7.5, 2.9, -4.32);
    group.add(sigPost, sigBox, signalLight);
  }

  // === LEVEL 4+: STASIUN KECIL / KOTA / INTERNASIONAL / FUTURISTIK ===
  if (level >= 4) {
    const isFuturistic = level >= 7;
    const isIntl = level >= 6;
    const isCity = level >= 5;

    const wallColor = isFuturistic ? 0xe2e8f0 : isIntl ? 0xf8fafc : isCity ? 0xf1f5f9 : 0xfef3c7;
    const trimColor = isFuturistic ? 0x06b6d4 : isIntl ? 0xd97706 : isCity ? 0x2563eb : 0xb91c1c;
    const wallMat = mat(wallColor, isFuturistic ? 0.35 : 0.72, isFuturistic ? 0.25 : 0.05);
    const trimMat = mat(trimColor, 0.45, isFuturistic ? 0.6 : 0.2, isFuturistic ? 0x06b6d4 : 0x000000, isFuturistic ? 0.45 : 0);

    // Meja loket modern di tengah
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 1.1), trimMat);
    counter.position.set(0, 0.5, 0.2);
    counter.castShadow = true;
    counter.userData.interactType = 'booth';

    const topSlab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.25), wallMat);
    topSlab.position.set(0, 1.04, 0.22);
    topSlab.userData.interactType = 'booth';
    group.add(counter, topSlab);

    // Sayap bangunan kiri & kanan (memberi ruang terbuka di tengah untuk Mas Dodo & penumpang)
    const wingWidth = isCity ? 4.4 : 3.2;
    const wingHeight = isIntl ? 3.8 : isCity ? 3.3 : 2.8;
    const wingX = isCity ? 4.2 : 3.5;

    [-wingX, wingX].forEach((wx) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, wingHeight, 2.2), wallMat);
      wing.position.set(wx, wingHeight / 2, -0.4);
      wing.castShadow = true;
      wing.receiveShadow = true;
      group.add(wing);

      // Jendela kaca
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(wingWidth * 0.68, wingHeight * 0.48, 0.1),
        mat(isFuturistic ? 0x38bdf8 : 0x7dd3fc, 0.2, 0.4, isFuturistic ? 0x0284c7 : 0x000000, isFuturistic ? 0.5 : 0)
      );
      glass.position.set(wx, wingHeight * 0.55, 0.72);
      group.add(glass);

      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(wingWidth + 0.3, 0.28, 2.5), trimMat);
      roofTrim.position.set(wx, wingHeight + 0.14, -0.4);
      roofTrim.castShadow = true;
      group.add(roofTrim);
    });

    // Atap penghubung tengah + Papan nama Stasiun
    const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(isCity ? 12.8 : 10.4, 0.35, 3.0), trimMat);
    mainRoof.position.set(0, wingHeight + 0.35, -0.1);
    mainRoof.castShadow = true;
    group.add(mainRoof);

    const titles = {
      4: ['SOBULJOU', 'EKSPRES NUSANTARA', '#991b1b'],
      5: ['SOBULJOU CENTRAL', 'STASIUN KOTA MODERN', '#1d4ed8'],
      6: ['SOBULJOU INTL HUB', 'TURKI • JEPANG • USA', '#b45309'],
      7: ['SOBULJOU GALAXY 3000', 'MAGLEV ANTAR DIMENSI', '#0f172a']
    };
    const [tMain, tSub, tBg] = titles[level];
    const stationSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.95, 0.18),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture(tMain, tSub, tBg, isFuturistic ? '#22d3ee' : '#fef08a'),
        roughness: 0.4
      })
    );
    stationSign.position.set(0, wingHeight + 1.05, 0.9);
    group.add(stationSign);

    // Menara jam (Level 4+)
    if (!isFuturistic) {
      const clockFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 16), trimMat);
      clockFrame.rotation.x = Math.PI / 2;
      clockFrame.position.set(0, wingHeight + 2.05, 0.6);
      const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 16), mat(0xffffff, 0.4));
      clockFace.rotation.x = Math.PI / 2;
      clockFace.position.set(0, wingHeight + 2.05, 0.6);
      group.add(clockFrame, clockFace);
    }

    // Level 5+: Kedai Kopi Mini di plaza
    if (isCity) {
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 1.1), mat(0x9a3412, 0.7));
      kiosk.position.set(-5.8, 0.65, 3.2);
      kiosk.castShadow = true;
      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.15, 1.3), mat(0xfbbf24, 0.6));
      awning.position.set(-5.8, 1.6, 3.2);
      group.add(kiosk, awning);
    }

    // Level 6+: Tiang Bendera Internasional
    if (isIntl) {
      const flagColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15];
      flagColors.forEach((fc, idx) => {
        const fx = -3.0 + idx * 2.0;
        const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.4, 6), mat(0xe2e8f0, 0.3, 0.7));
        fPole.position.set(fx, wingHeight + 1.5, -1.2);
        const flag = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.38, 0.04), mat(fc, 0.6));
        flag.position.set(fx + 0.34, wingHeight + 2.4, -1.2);
        group.add(fPole, flag);
      });
    }

    // Level 7: Gerbang Hologram Neon & Pylon Melayang
    if (isFuturistic) {
      holoRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.1, 0.09, 10, 32),
        mat(0x22d3ee, 0.2, 0.8, 0x06b6d4, 1.2)
      );
      holoRing.position.set(0, 6.2, -0.5);
      group.add(holoRing);

      [-6.5, 6.5].forEach((px) => {
        const pylon = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.55, 0),
          mat(0xa855f7, 0.25, 0.6, 0x9333ea, 0.9)
        );
        pylon.position.set(px, 3.6, 2.5);
        group.add(pylon);
      });
    }

    addInteractiveBellAndStamp(0.85, 1.1, 0.3);
  }

  return {
    group,
    bellMesh,
    holoRing,
    signalLight,
    update(elapsed) {
      if (holoRing) {
        holoRing.rotation.y = elapsed * 0.9;
        holoRing.rotation.x = Math.sin(elapsed * 1.1) * 0.15;
      }
    }
  };
}

/**
 * Mengelola kereta api 3D yang datang, berhenti di peron, dan berangkat.
 */
export class TrainController {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.set(-40, 0.3, -5.8);
    this.scene.add(this.group);

    this.currentTier = -1;
    this.state = 'IDLE'; // IDLE | ARRIVING | BOARDING | DEPARTING
    this.boardTimer = 0;
    this.speed = 0;
    this.visible = false;
    this.onHornCallback = null;
  }

  setStationLevel(level) {
    if (level < 3) {
      this.group.visible = false;
      this.visible = false;
      this.state = 'IDLE';
      return;
    }

    this.visible = true;
    this.group.visible = true;
    const tier = level >= 7 ? 2 : level >= 6 ? 1 : 0;
    if (tier !== this.currentTier) {
      this._rebuildTrainMesh(tier);
      this.currentTier = tier;
      this.triggerArrival();
    }
  }

  _rebuildTrainMesh(tier) {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }

    const isMaglev = tier === 2;
    const isExpress = tier === 1;

    const primaryColor = isMaglev ? 0xf8fafc : isExpress ? 0x1d4ed8 : 0xdc2626;
    const accentColor = isMaglev ? 0x22d3ee : isExpress ? 0xfacc15 : 0xfbbf24;
    const bodyMat = mat(primaryColor, isMaglev ? 0.25 : 0.45, 0.35);
    const accentMat = mat(accentColor, 0.35, 0.4, isMaglev ? 0x06b6d4 : 0x000000, isMaglev ? 0.85 : 0);
    const windowMat = mat(0xbae6fd, 0.15, 0.2, isMaglev ? 0x38bdf8 : 0x000000, isMaglev ? 0.35 : 0);
    const darkMat = mat(0x1e293b, 0.6, 0.5);

    // Lokomotif (menghadap +X saat melaju dari kiri ke kanan)
    const loco = new THREE.Group();
    loco.position.set(4.5, 0, 0);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.35, 1.75), darkMat);
    chassis.position.y = 0.42;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.45, 1.65), bodyMat);
    cabin.position.y = 1.25;
    cabin.castShadow = true;

    const nose = new THREE.Mesh(
      isMaglev || isExpress ? new THREE.ConeGeometry(0.92, 1.7, 8) : new THREE.BoxGeometry(1.1, 1.1, 1.55),
      accentMat
    );
    if (isMaglev || isExpress) {
      nose.rotation.z = -Math.PI / 2;
      nose.position.set(2.9, 1.0, 0);
    } else {
      nose.position.set(2.2, 1.05, 0);
    }

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.68, 0.22, 1.7), accentMat);
    stripe.position.y = 0.95;

    // Lampu depan kereta
    const headlight = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      mat(0xfef08a, 0.2, 0.1, 0xfef08a, 1.0)
    );
    headlight.position.set(isMaglev || isExpress ? 3.55 : 2.75, 1.05, 0);

    // Cerobong asap untuk kereta klasik
    if (tier === 0) {
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.65, 10), darkMat);
      chimney.position.set(1.5, 2.2, 0);
      loco.add(chimney);
    }

    loco.add(chassis, cabin, nose, stripe, headlight);
    this.group.add(loco);

    // 2 Gerbong Penumpang
    [-1.4, -7.0].forEach((cx) => {
      const car = new THREE.Group();
      car.position.set(cx, 0, 0);

      const cChassis = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.3, 1.7), darkMat);
      cChassis.position.y = 0.4;
      const cBody = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.38, 1.62), bodyMat);
      cBody.position.y = 1.22;
      cBody.castShadow = true;

      const cStripe = new THREE.Mesh(new THREE.BoxGeometry(4.86, 0.2, 1.66), accentMat);
      cStripe.position.y = 0.95;

      const winStrip = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.48, 1.68), windowMat);
      winStrip.position.y = 1.42;

      car.add(cChassis, cBody, cStripe, winStrip);
      this.group.add(car);
    });

    this.group.traverse((o) => {
      o.userData.interactType = 'train';
    });
  }

  triggerArrival() {
    if (!this.visible) return;
    if (this.state === 'IDLE') {
      this.group.position.x = -38;
      this.state = 'ARRIVING';
      this.speed = 15;
    } else if (this.state === 'BOARDING') {
      this.state = 'DEPARTING';
      this.speed = 2;
      if (this.onHornCallback) this.onHornCallback();
    }
  }

  update(dt, elapsed) {
    if (!this.visible) return { statusText: 'Bangun Rel (Lv.3) untuk Kereta' };

    // Efek melayang halus jika Maglev
    this.group.position.y = this.currentTier === 2 ? 0.45 + Math.sin(elapsed * 4) * 0.08 : 0.26;

    if (this.state === 'IDLE') {
      // Otomatis memanggil kereta datang berkala
      this.boardTimer += dt;
      if (this.boardTimer > 4.5) {
        this.boardTimer = 0;
        this.triggerArrival();
      }
      return { statusText: 'Kereta menuju stasiun...' };
    }

    if (this.state === 'ARRIVING') {
      const dist = 0 - this.group.position.x;
      this.speed = Math.max(2.5, Math.min(18, dist * 1.4));
      this.group.position.x += this.speed * dt;
      if (this.group.position.x >= -0.05) {
        this.group.position.x = 0;
        this.state = 'BOARDING';
        this.boardTimer = 6.0;
        if (this.onHornCallback) this.onHornCallback();
      }
      return { statusText: 'Kereta tiba di peron!' };
    }

    if (this.state === 'BOARDING') {
      this.boardTimer -= dt;
      if (this.boardTimer <= 0) {
        this.state = 'DEPARTING';
        this.speed = 1.5;
        if (this.onHornCallback) this.onHornCallback();
      }
      return { statusText: `Naik penumpang (${Math.ceil(Math.max(0, this.boardTimer))}d)` };
    }

    if (this.state === 'DEPARTING') {
      this.speed = Math.min(24, this.speed + dt * 9.5);
      this.group.position.x += this.speed * dt;
      if (this.group.position.x > 40) {
        this.state = 'IDLE';
        this.boardTimer = 0;
      }
      return { statusText: 'Kereta berangkat!' };
    }

    return { statusText: 'Kereta beroperasi' };
  }
}

/**
 * Sistem partikel ringan untuk efek bangunan, koin, dan asap.
 */
export class ParticlePool {
  constructor(scene, maxCount = 60) {
    this.particles = [];
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    for (let i = 0; i < maxCount; i++) {
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 1 })
      );
      m.visible = false;
      scene.add(m);
      this.particles.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
    }
  }

  burst(x, y, z, colorHex = 0xfacc15, count = 14, speed = 4.5) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life <= 0) {
        p.mesh.position.set(x, y, z);
        p.mesh.material.color.setHex(colorHex);
        p.mesh.material.opacity = 1;
        p.mesh.scale.setScalar(0.8 + Math.random() * 0.8);
        p.mesh.visible = true;
        const angle = Math.random() * Math.PI * 2;
        const spd = (0.4 + Math.random() * 0.8) * speed;
        p.vx = Math.cos(angle) * spd;
        p.vy = 2.2 + Math.random() * speed;
        p.vz = Math.sin(angle) * spd;
        p.maxLife = 0.65 + Math.random() * 0.45;
        p.life = p.maxLife;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  update(dt) {
    for (const p of this.particles) {
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= 9.5 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += 5 * dt;
        p.mesh.rotation.y += 4 * dt;
        p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
        if (p.life <= 0) {
          p.mesh.visible = false;
        }
      }
    }
  }
}
