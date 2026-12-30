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
  // v1.6 pohon digeser jauh ke samping, tidak menutupi kamera loket/peron
  const treeCoords = [
    [-13.5, 4.5],
    [-14, -1.2],
    [-13, 10.5],
    [13.5, 4.0],
    [14.2, -1.0],
    [13, 10.8],
    [-16, -10.5],
    [16, -10.5]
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

  // --- Desa lembah Sobuljou (referensi Vinxi): gereja putih menara lancip,
  // rumah cokelat atap merah, sungai kecil, gunung salju, pagar kayu,
  // jalan setapak. Low-poly, geometri/material bersama, tanpa bayangan
  // dinamis (jauh dari kamera) agar ringan di HP kentang.
  const village = new THREE.Group();
  const flat = (c, r = 0.9) => new THREE.MeshStandardMaterial({
    color: c, roughness: r, metalness: 0, flatShading: true, envMapIntensity: 0.5
  });
  const rockMat = flat(0x7d8aa5), snowMat = flat(0xffffff, 0.6),
    slopeMat = flat(0x3fae4a), whiteMat = flat(0xf8fafc, 0.8),
    brownMat = flat(0x6b4226), roofMat = flat(0xa83c2a, 0.85),
    darkRoofMat = flat(0x334155, 0.8), woodMat = flat(0x9a6b3f),
    pathMat = flat(0xe7e5e4, 0.95);

  // Gunung salju jauh (backdrop low-poly)
  const coneGeo = new THREE.ConeGeometry(1, 1, 7);
  [[-15, -26, 11, 13.5], [-26, -31, 15, 17], [-2, -35, 18, 20], [16, -30, 14, 16], [32, -25, 11, 13]]
    .forEach(([x, z, r, h]) => {
      const m = new THREE.Mesh(coneGeo, rockMat);
      m.scale.set(r, h, r); m.position.set(x, h / 2 - 0.5, z);
      const cap = new THREE.Mesh(coneGeo, snowMat);
      cap.scale.set(r * 0.42, h * 0.4, r * 0.42);
      cap.position.set(x, h - h * 0.2 - 0.5, z);
      village.add(m, cap);
    });

  // Lereng hijau lembah kiri-kanan
  const slopeGeo = new THREE.SphereGeometry(1, 10, 8);
  [[-26, -15, 12, 3.6], [24, -17, 11, 3.2], [-17, -27, 14, 4], [17, -28, 13, 3.6]]
    .forEach(([x, z, r, h]) => {
      const s = new THREE.Mesh(slopeGeo, slopeMat);
      s.scale.set(r, h, r * 0.8); s.position.set(x, -h * 0.35, z);
      village.add(s);
    });

  // Rumah desa modular: badan + atap limas, material bersama
  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  const roofGeo = new THREE.ConeGeometry(0.78, 0.55, 4);
  function house(x, z, w, h, d, body, rot = 0) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(bodyGeo, body);
    b.scale.set(w, h, d); b.position.y = h / 2;
    const r = new THREE.Mesh(roofGeo, roofMat);
    r.scale.set(w * 1.15, h * 1.15, d * 1.15);
    r.rotation.y = Math.PI / 4; r.position.y = h + h * 0.3;
    g.add(b, r); g.position.set(x, 0, z); g.rotation.y = rot;
    village.add(g);
  }
  house(-15, -11.5, 3.2, 2.0, 2.6, brownMat, 0.3);
  house(-19, -15.5, 3.8, 2.3, 3.0, whiteMat, -0.2);
  house(14.5, -12.5, 3.4, 2.1, 2.8, brownMat, -0.35);
  house(19, -16.5, 4.0, 2.4, 3.1, whiteMat, 0.15);
  house(-12, -19, 3.0, 1.9, 2.5, whiteMat, 0.5);
  house(11, -20, 3.1, 2.0, 2.6, brownMat, -0.5);
  house(-22, -9.5, 2.8, 1.8, 2.4, brownMat, 0.7);
  house(22, -10, 2.9, 1.9, 2.5, whiteMat, -0.6);

  // Gereja putih menara lancip — landmark utama
  const church = new THREE.Group();
  const nave = new THREE.Mesh(bodyGeo, whiteMat);
  nave.scale.set(3.4, 2.6, 5.2); nave.position.y = 1.3;
  const naveRoof = new THREE.Mesh(roofGeo, darkRoofMat);
  naveRoof.scale.set(4.4, 3.4, 6.6); naveRoof.rotation.y = Math.PI / 4;
  naveRoof.position.y = 3.5;
  const tower = new THREE.Mesh(bodyGeo, whiteMat);
  tower.scale.set(1.5, 5.6, 1.5); tower.position.set(0, 2.8, 3.1);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.6, 4), darkRoofMat);
  spire.rotation.y = Math.PI / 4; spire.position.set(0, 7.4, 3.1);
  const crossV = new THREE.Mesh(bodyGeo, darkRoofMat);
  crossV.scale.set(0.09, 0.85, 0.09); crossV.position.set(0, 9.55, 3.1);
  const crossH = new THREE.Mesh(bodyGeo, darkRoofMat);
  crossH.scale.set(0.55, 0.09, 0.09); crossH.position.set(0, 9.6, 3.1);
  const winMat = flat(0xfbbf24, 0.4);
  [-1.2, 0, 1.2].forEach((dz) => {
    const win = new THREE.Mesh(bodyGeo, winMat);
    win.scale.set(0.06, 1.1, 0.55); win.position.set(1.72, 1.5, dz);
    church.add(win);
  });
  church.add(nave, naveRoof, tower, spire, crossV, crossH);
  church.position.set(-6.2, 0, -15.5); // v1.4.1 menara tidak terpotong frame portrait
  church.scale.setScalar(0.8);
  church.rotation.y = 0.45;
  village.add(church);

  // Sungai kecil berkelok dari lembah ke dekat stasiun (tekstur mengalir)
  const riverCanvas = document.createElement('canvas');
  riverCanvas.width = 64; riverCanvas.height = 64;
  const rctx = riverCanvas.getContext('2d');
  rctx.fillStyle = '#0284c7'; rctx.fillRect(0, 0, 64, 64);
  // v1.4.1 garis arus bergelombang + buih tepi agar terbaca sungai
  rctx.strokeStyle = 'rgba(255,255,255,0.75)'; rctx.lineWidth = 3;
  for (const y0 of [10, 30, 50]) {
    rctx.beginPath();
    for (let x = 0; x <= 64; x += 4) rctx.lineTo(x, y0 + Math.sin(x / 7) * 3);
    rctx.stroke();
  }
  rctx.fillStyle = 'rgba(186,230,253,0.9)';
  rctx.fillRect(0, 0, 4, 64); rctx.fillRect(60, 0, 4, 64);
  const riverTex = new THREE.CanvasTexture(riverCanvas);
  riverTex.wrapS = riverTex.wrapT = THREE.RepeatWrapping;
  riverTex.repeat.set(1, 3);
  riverTex.colorSpace = THREE.SRGBColorSpace;
  const riverMat = new THREE.MeshStandardMaterial({
    map: riverTex, roughness: 0.25, metalness: 0.1, envMapIntensity: 0.9
  });
  const riverSegGeo = new THREE.BoxGeometry(1.9, 0.06, 4.8); // v1.4.1 sungai lebih lebar, terbaca sungai bukan papan
  [[-3.5, -19, 0.25], [-4.6, -14.8, -0.2], [-3.4, -10.6, 0.3], [-4.8, -6.6, -0.35], [-6.4, -3, -0.7]]
    .forEach(([x, z, rot]) => {
      const seg = new THREE.Mesh(riverSegGeo, riverMat);
      seg.position.set(x, 0.04, z); seg.rotation.y = rot;
      village.add(seg);
    });

  // Jalan setapak dari plaza menuju desa + pagar kayu di sisinya
  const pathSegGeo = new THREE.BoxGeometry(1.5, 0.05, 4.4);
  [[5.5, -4.5, 0.5], [7.6, -8.2, 0.35], [9.2, -12, 0.2]].forEach(([x, z, rot]) => {
    const p = new THREE.Mesh(pathSegGeo, pathMat);
    p.position.set(x, 0.03, z); p.rotation.y = rot;
    village.add(p);
  });
  const postGeo = new THREE.BoxGeometry(0.14, 0.85, 0.14);
  const fencePosts = new THREE.InstancedMesh(postGeo, woodMat, 14);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    dummy.position.set(6.6 + t * 3.6, 0.42, -3.2 - t * 9.4);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    fencePosts.setMatrixAt(i, dummy.matrix);
  }
  village.add(fencePosts);
  [0.78, 0.42].forEach((y) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 10.4), woodMat);
    rail.position.set(8.4, y, -7.9);
    rail.rotation.y = Math.atan2(3.6, 9.4);
    village.add(rail);
  });

  // Pohon bulat desa (instancing, satu geometri + satu material)
  const roundTrees = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1.05, 8, 7), flat(0x22c55e, 0.85), 16);
  const treeSpots = [
    [-11, -6], [-15.5, -10], [-8.5, -12.5], [-19, -16], [-12.5, -19],
    [11.5, -6.5], [15, -11.5], [8.8, -14.5], [19.5, -17], [12.8, -20],
    [-22, -11], [22.5, -12], [-6, -21], [5.5, -20.5], [-17.5, -20], [17, -21]
  ];
  treeSpots.forEach(([x, z], i) => {
    const s = 0.9 + (i % 4) * 0.22;
    dummy.position.set(x, 1.5 * s, z);
    dummy.scale.set(s, s * 1.15, s);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.updateMatrix();
    roundTrees.setMatrixAt(i, dummy.matrix);
  });
  dummy.scale.set(1, 1, 1);
  village.add(roundTrees);

  envGroup.add(village);

  scene.add(envGroup);

  return {
    envGroup,
    plaza,
    update(elapsed, dt) {
      riverTex.offset.y -= dt * 0.55; // air sungai mengalir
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
 * v1.5.1 Ruang loket realistis: Amel melayani DI DALAM ruangan berdinding,
 * terlihat lewat jendela kaca loket menghadap antrean penumpang (+Z).
 * Front wall z=0,95, counter shelf z=1,14, Amel di (0,0,-0,1).
 * Kaca depan + kaca samping kanan agar terlihat dari kamera portrait diagonal.
 */
function buildTicketOffice(level, group) {
  const styles = {
    0: { wall: 0xd9b380, trim: 0x92400e, roof: 0x78350f, signBg: '#78350f', signFg: '#fde047' },
    1: { wall: 0xfef3c7, trim: 0x0f766e, roof: 0xef4444, signBg: '#0f766e', signFg: '#fef08a' },
    4: { wall: 0xfef3c7, trim: 0xb91c1c, roof: 0x991b1b, signBg: '#991b1b', signFg: '#fef08a' },
    5: { wall: 0xf1f5f9, trim: 0x2563eb, roof: 0x1d4ed8, signBg: '#1d4ed8', signFg: '#fef08a' },
    6: { wall: 0xf8fafc, trim: 0xd97706, roof: 0xb45309, signBg: '#b45309', signFg: '#fef08a' },
    7: { wall: 0xe2e8f0, trim: 0x06b6d4, roof: 0x0f172a, signBg: '#0f172a', signFg: '#22d3ee' }
  };
  const st = styles[level] || styles[1];
  const wallMat = mat(st.wall, 0.78);
  const trimMat = mat(st.trim, 0.55, level >= 7 ? 0.5 : 0.15,
    level >= 7 ? 0x06b6d4 : 0x000000, level >= 7 ? 0.35 : 0);
  const roofMat = mat(st.roof, 0.6);
  const woodMat = mat(0xb45309, 0.8);
  const creamMat = mat(0xfff7ed, 0.65);
  const glassMat = new THREE.MeshStandardMaterial({
    color: level >= 7 ? 0x7dd3fc : 0xbfe8ff, roughness: 0.08, metalness: 0.1,
    transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, // v1.6 kaca lebih jernih
    envMapIntensity: 1.1
  });
  const booth = new THREE.Group();
  const add = (mesh, x, y, z, type = 'booth') => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.interactType = type;
    booth.add(mesh); return mesh;
  };
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

  // Lantai ruangan + dinding belakang (poster jadwal & jam di dalam)
  add(box(3.7, 0.12, 2.7, mat(0x78716c, 0.9)), 0, 0.06, -0.2);
  add(box(3.4, 2.77, 0.14, wallMat), 0, 1.385, -1.35);
  const poster = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.52, 0.05),
    new THREE.MeshStandardMaterial({
      map: makeSignTexture('JADWAL', 'LEMBAH AWAN • DANAU CERMIN', '#164e63', '#a5f3fc'), roughness: 0.6
    }));
  add(poster, -0.72, 1.86, -1.26);
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 18), creamMat);
  clock.rotation.x = Math.PI / 2; add(clock, 1.05, 2.1, -1.26);
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 20), trimMat);
  add(clockRim, 1.05, 2.1, -1.22);
  // Rak tiket di dinding belakang kanan
  add(box(1.05, 0.07, 0.3, woodMat), 0.95, 1.42, -1.16);
  [0xf472b6, 0xfacc15, 0x38bdf8, 0x4ade80].forEach((c, i) =>
    add(box(0.17, 0.26, 0.2, mat(c, 0.7)), 0.62 + i * 0.23, 1.59, -1.16));

  // Dinding kiri solid + pintu petugas + jendela kecil
  add(box(0.14, 2.77, 2.3, wallMat), -1.7, 1.385, -0.2);
  add(box(0.06, 1.92, 0.82, trimMat), -1.79, 0.96, -0.72);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), mat(0xfacc15, 0.3, 0.7));
  add(knob, -1.84, 0.98, -0.42);
  const staffSign = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.72),
    new THREE.MeshStandardMaterial({
      map: makeSignTexture('PETUGAS', '', '#334155', '#ffffff'), roughness: 0.6
    }));
  add(staffSign, -1.83, 1.68, -0.72);
  const sideWinL = box(0.05, 0.8, 0.85, glassMat);
  sideWinL.castShadow = false; sideWinL.renderOrder = 5;
  add(sideWinL, -1.7, 1.72, 0.42, 'keeper');
  add(box(0.09, 0.9, 0.08, trimMat), -1.7, 1.72, -0.02);
  add(box(0.09, 0.9, 0.08, trimMat), -1.7, 1.72, 0.86);

  // Dinding kanan: panel bawah/atas + kaca besar (kamera diagonal melihat Amel)
  add(box(0.14, 1.02, 2.3, wallMat), 1.7, 0.51, -0.2);
  add(box(0.14, 0.62, 2.3, wallMat), 1.7, 2.46, -0.2);
  add(box(0.16, 1.13, 0.16, trimMat), 1.7, 1.585, -1.27);
  add(box(0.16, 1.13, 0.16, trimMat), 1.7, 1.585, 0.87);
  const sideGlass = box(0.04, 1.13, 1.98, glassMat);
  sideGlass.castShadow = false; sideGlass.renderOrder = 5;
  add(sideGlass, 1.7, 1.585, -0.2, 'keeper');

  // Dinding depan: panel bawah, header, pilar, jendela kaca loket lebar
  add(box(3.4, 0.78, 0.14, trimMat), 0, 0.39, 0.95); // v1.6 panel bawah lebih rendah, jendela lebih besar
  add(box(3.4, 0.12, 0.16, creamMat), 0, 0.78, 0.95);
  add(box(3.4, 0.34, 0.14, wallMat), 0, 2.6, 0.95); // v1.6 header tipis
  [-1.58, 1.58].forEach((x) => add(box(0.26, 2.77, 0.18, trimMat), x, 1.385, 0.95));
  const frontGlass = box(3.05, 1.62, 0.04, glassMat); // v1.6 kaca loket besar
  frontGlass.castShadow = false; frontGlass.renderOrder = 5;
  add(frontGlass, 0, 1.62, 0.95, 'keeper');
  [-1.02, 1.02].forEach((x) => add(box(0.06, 1.62, 0.06, trimMat), x, 1.62, 0.95)); // v1.6 mullion ke tepi
  add(box(3.05, 0.06, 0.06, trimMat), 0, 2.42, 0.95);
  const shine = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.05),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, depthWrite: false }));
  shine.rotation.z = 0.5; shine.renderOrder = 6;
  add(shine, 1.02, 1.58, 0.98, 'keeper').castShadow = false;
  // Lubang bicara (speaker grille) + nampan slot tiket di kaca
  const grille = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 18),
    mat(0x334155, 0.4, 0.6));
  add(grille, 1.08, 1.42, 0.99);
  add(box(0.62, 0.05, 0.3, mat(0x64748b, 0.35, 0.7)), 0, 1.05, 1.02);
  // Papan BUKA menggantung di kaca
  const openSign = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.3, 0.04),
    new THREE.MeshStandardMaterial({
      map: makeSignTexture('BUKA', '', '#15803d', '#ffffff'), roughness: 0.55
    }));
  add(openSign, -1.12, 1.86, 0.99);

  // Counter shelf luar (penumpang) + meja kerja dalam (Amel)
  add(box(3.25, 0.09, 0.44, creamMat), 0, 1.045, 1.16);
  [-1.35, 1.35].forEach((x) => add(box(0.09, 0.32, 0.09, trimMat), x, 0.86, 1.28));
  add(box(2.7, 0.08, 0.58, woodMat), 0, 1.0, 0.6);
  add(box(2.7, 0.85, 0.08, trimMat), 0, 0.55, 0.86);
  // Di meja Amel: buku tiket, tumpukan tiket, bantalan stempel, monitor
  add(box(0.42, 0.05, 0.3, mat(0x2563eb, 0.7)), -0.48, 1.07, 0.58);
  add(box(0.34, 0.09, 0.24, mat(0xfef08a, 0.7)), 0.52, 1.09, 0.6);
  add(box(0.3, 0.04, 0.22, mat(0xef4444, 0.65)), 0.12, 1.06, 0.66);
  add(box(0.62, 0.42, 0.05, mat(0x111827, 0.45)), -1.08, 1.32, 0.52);
  add(box(0.09, 0.22, 0.09, mat(0x374151, 0.5)), -1.08, 1.1, 0.52);
  add(box(0.5, 0.03, 0.18, mat(0xe5e7eb, 0.6)), -1.08, 1.06, 0.72);
  // Kursi petugas di belakang Amel
  add(box(0.52, 0.08, 0.48, mat(0x7c2d12, 0.8)), 0, 0.52, -0.62);
  add(box(0.52, 0.62, 0.08, mat(0x7c2d12, 0.8)), 0, 0.9, -0.86);
  [-0.2, 0.2].forEach((x) => add(box(0.07, 0.52, 0.07, woodMat), x, 0.26, -0.62));

  // Atap ruangan + genteng + talang + fascia papan LOKET + lampu plafon dalam
  const roof = add(box(3.85, 0.16, 2.6, roofMat), 0, 2.85, -0.34);
  roof.castShadow = false; // jangan gelapkan interior loket
  add(box(4.02, 0.14, 2.74, roofMat), 0, 2.98, -0.34); // lapisan genteng atas
  add(box(4.04, 0.08, 0.12, mat(0x94a3b8, 0.35, 0.78)), 0, 2.8, 1.02); // talang depan
  add(box(3.85, 0.12, 0.14, trimMat), 0, 2.74, 0.98);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.58, 0.09),
    new THREE.MeshStandardMaterial({
      map: makeSignTexture('LOKET', 'AMEL • TIKET & CURHAT', st.signBg, st.signFg),
      roughness: 0.55
    }));
  add(sign, 0, 2.46, 1.05);
  const lampDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.07, 14),
    mat(0xfef08a, 0.3, 0.1, 0xfde047, 0.95));
  add(lampDisc, 0, 2.72, -0.1);
  const interiorLight = new THREE.PointLight(0xffe6b8, 26, 9, 1.7); // v1.6 interior lebih terang
  interiorLight.position.set(0, 2.3, 0.45);
  booth.add(interiorLight);

  group.add(booth);
  return booth;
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
    ledger.position.set(x - 1.15, y + 0.02, z);
    ledger.userData.interactType = 'booth';
    group.add(ledger);
  };

  // === LEVEL 0: TANAH KOSONG ===
  if (level === 0) {
    // v1.5.1 ruang loket kayu sederhana, Amel di dalam
    buildTicketOffice(level, group);

    // Papan kayu miring "CALON STASIUN DODO"
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.2, 8), mat(0x78350f, 0.9));
    pole.position.set(-2.7, 1.1, 0.7);
    pole.castShadow = true;
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.72, 0.09),
      new THREE.MeshStandardMaterial({
        map: makeSignTexture('SOBULJOU', 'CALON STASIUN • TANAH KOSONG', '#78350f', '#fde047'),
        roughness: 0.75
      })
    );
    signBoard.position.set(-2.7, 1.95, 0.76);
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

    addInteractiveBellAndStamp(0.68, 1.09, 1.16);
  }

  // === LEVEL 1-3: RUANG LOKET BERDINDING (v1.5.1) ===
  if (level >= 1 && level < 4) {
    buildTicketOffice(level, group);
    addInteractiveBellAndStamp(0.68, 1.09, 1.16);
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
    safetyLine.position.set(0, 0.37, -4.55); // v1.5 garis kuning desain Shin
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

    // Bantalan rel kayu/beton (InstancedMesh: 1 draw call untuk semua 59 bantalan)
    const sleeperMat = level >= 7 ? mat(0x0f172a, 0.5) : mat(0x451a03, 0.9);
    const sleeperGeo = new THREE.BoxGeometry(0.28, 0.12, 2.0);
    const sleeperCount = 59;
    const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
    const sm = new THREE.Matrix4();
    let si = 0;
    for (let x = -32; x <= 32 && si < sleeperCount; x += 1.1) {
      sm.makeTranslation(x, 0.14, -5.8);
      sleepers.setMatrixAt(si++, sm);
    }
    sleepers.count = si;
    group.add(sleepers);

    // Sepasang rel baja mengkilap / rel neon maglev
    const railMat =
      level >= 7
        ? mat(0x38bdf8, 0.16, 0.94, 0x0ea5e9, 0.75)
        : mat(0xdbe4ee, 0.16, 0.96);
    const railGeo = new THREE.BoxGeometry(72, 0.14, 0.13);
    const railFront = new THREE.Mesh(railGeo, railMat);
    railFront.position.set(0, 0.25, -5.25);
    const railBack = new THREE.Mesh(railGeo, railMat);
    railBack.position.set(0, 0.25, -6.35);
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

    // v1.5.1 ruang loket modern di tengah, Amel di dalam di balik kaca
    buildTicketOffice(level, group);

    // Sayap bangunan kiri & kanan (memberi ruang terbuka di tengah untuk Amel & penumpang)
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
      6: ['SOBULJOU NEGERI AWAN', 'KOTA JAMUR • DESA SALJU • PINUS BIRU', '#b45309'],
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

    addInteractiveBellAndStamp(0.68, 1.09, 1.16);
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
    // v1.5 pintu/kursi/boarding tersinkron penumpang
    this.doors = []; // {id, carX, leaves:[mesh,mesh], open:0}
    this.doorTarget = 0;
    this.passengersWaiting = 0;
    this.canDepart = null; // () => bool dari GameEngine
    this.onBoardingStart = null;
    this.onDeparted = null;
    this._departedFired = false;
    this.boardingElapsed = 0;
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
    windowMat.transparent = true; windowMat.opacity = 0.26; windowMat.depthWrite = false; // v1.5.2 kaca lebih jernih: penumpang duduk terbaca jelas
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

    // 2 Gerbong Penumpang (v1.5: 2 pintu geser + 4 kursi per gerbong)
    this.doors = [];
    [-1.4, -7.0].forEach((cx, carIdx) => {
      const car = new THREE.Group();
      car.position.set(cx, 0, 0);

      const cChassis = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.3, 1.7), darkMat);
      cChassis.position.y = 0.4;
      // v1.5.2 badan gerbong berongga: panel bawah + panel atas/atap + dinding
      // ujung + dinding belakang saja. Dulu kotak solid menelan penumpang
      // duduk sehingga tidak terlihat dari peron (catatan Shin).
      const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.62, 1.62), bodyMat);
      lowerPanel.position.y = 0.84; lowerPanel.castShadow = true;
      const upperPanel = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.3, 1.62), bodyMat);
      upperPanel.position.y = 1.82; upperPanel.castShadow = true;
      const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.12, 1.78), accentMat);
      roofPanel.position.y = 2.02;
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.38, 0.1), mat(0x334155, 0.9));
      backWall.position.set(0, 1.22, -0.76);
      car.add(lowerPanel, upperPanel, roofPanel, backWall);
      [-2.36, 2.36].forEach((ex) => {
        const endWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.38, 1.62), bodyMat);
        endWall.position.set(ex, 1.22, 0); car.add(endWall);
      });
      // Pilar jendela sisi peron di antara kursi/pintu
      [-2.3, -1.08, 0, 1.08, 2.3].forEach((px) => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.08), bodyMat);
        pillar.position.set(px, 1.42, 0.8); car.add(pillar);
      });

      const cStripe = new THREE.Mesh(new THREE.BoxGeometry(4.86, 0.2, 1.66), accentMat);
      cStripe.position.y = 0.95;

      const winStrip = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.64, 0.05), windowMat);
      winStrip.position.set(0, 1.4, 0.81);
      const winStripBack = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.55, 0.05), windowMat);
      winStripBack.position.set(0, 1.42, -0.81);

      car.add(cChassis, cStripe, winStrip, winStripBack);
      // Lantai interior + lampu plafon hangat agar penumpang duduk terbaca
      const floor = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, 1.5), mat(0x475569, 0.9));
      floor.position.y = 0.58; car.add(floor);
      const cabinLight = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.05, 0.3),
        mat(0xfef3c7, 0.3, 0.1, 0xfde68a, 1.2));
      cabinLight.position.set(0, 1.66, 0.1); car.add(cabinLight);
      const seatMat = mat(0x0f766e, 0.8);
      [-1.6, -0.55, 0.55, 1.6].forEach((sx) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.58), seatMat);
        seat.position.set(sx, 0.8, 0.38);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.72, 0.12), seatMat);
        back.position.set(sx, 1.16, 0.1);
        car.add(seat, back);
      });
      // Pintu geser sisi peron (+z lokal): lubang gelap + 2 daun geser
      [-1.6, 1.6].forEach((dx, doorIdx) => {
        const hole = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.3, 0.06), mat(0x0b1120, 0.95));
        hole.position.set(dx, 1.18, 0.82);
        car.add(hole);
        const leaves = [-1, 1].map((side) => {
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.3, 0.07), accentMat);
          leaf.position.set(dx + side * 0.23, 1.18, 0.86);
          leaf.userData.baseX = dx + side * 0.23;
          leaf.userData.side = side;
          car.add(leaf);
          return leaf;
        });
        this.doors.push({ id: carIdx * 2 + doorIdx, carX: cx, doorX: cx + dx, leaves, open: 0 });
      });
      // Bogie + roda baja menapak di atas rel (y=0.32 lokal ~ permukaan rel)
      const bogieMat = mat(0x1e293b, 0.55, 0.72);
      const wheelMat = mat(0x64748b, 0.28, 0.9);
      const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.1, 14);
      [-1.55, 1.55].forEach((bx) => {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 1.28), bogieMat);
        frame.position.set(bx, 0.38, 0);
        car.add(frame);
        [-0.36, 0.36].forEach((wx) => {
          [-0.56, 0.56].forEach((wz) => {
            const w = new THREE.Mesh(wheelGeo, wheelMat);
            w.rotation.x = Math.PI / 2;
            w.position.set(bx + wx, 0.26, wz);
            car.add(w);
          });
        });
      });
      this.group.add(car);
    });

    this.group.traverse((o) => {
      o.userData.interactType = 'train';
    });
  }

  openDoors() { this.doorTarget = 1; }
  closeDoors() { this.doorTarget = 0; }
  get doorsOpen() { return this.doors.length > 0 && this.doors.every((d) => d.open > 0.85); } // v1.6 ambang pintu lebih longgar
  get doorsClosed() { return this.doors.every((d) => d.open < 0.05); }
  // Pintu dunia: gerbong depan x -3,0/0,2 ; belakang -8,6/-5,4 ; ambang z -5,0
  getDoorWorldPosition(doorId) {
    const d = this.doors[doorId] || this.doors[0];
    return { x: this.group.position.x + (d ? d.doorX : 0), z: -5.0 };
  }
  // Posisi lokal kursi di train.group (penumpang di-attach saat naik)
  getSeatLocalPosition(seatId) {
    const carX = seatId < 4 ? -1.4 : -7.0;
    const sx = [-1.6, -0.55, 0.55, 1.6][seatId % 4];
    return { x: carX + sx, y: 0.34, z: 0.4 }; // v1.5.2 kepala penumpang sejajar kaca jendela
  }

  triggerArrival() {
    if (!this.visible) return;
    if (this.state === 'IDLE') {
      this.group.position.x = -38;
      this.state = 'ARRIVING';
      this.speed = 15;
    } else if (this.state === 'BOARDING' || this.state === 'DOORS_CLOSING') {
      // v1.5 kereta tidak berangkat paksa saat penumpang naik; klakson saja
      if (this.onHornCallback) this.onHornCallback();
    }
  }

  update(dt, elapsed) {
    if (!this.visible) return { statusText: 'Bangun Rel (Lv.3) untuk Kereta' };

    // Efek melayang halus jika Maglev
    this.group.position.y = this.currentTier === 2 ? 0.45 + Math.sin(elapsed * 4) * 0.08 : 0.26;

    // Animasi daun pintu geser
    for (const d of this.doors) {
      d.open += Math.sign(this.doorTarget - d.open) * Math.min(Math.abs(this.doorTarget - d.open), dt * 2.6); // v1.6 pintu membuka lebih cepat
      for (const leaf of d.leaves) leaf.position.x = leaf.userData.baseX + leaf.userData.side * d.open * 0.44;
    }
    if (this.state === 'IDLE') {
      // Otomatis memanggil kereta; lebih cepat bila penumpang bertiket menunggu
      this.boardTimer += dt;
      if (this.boardTimer > (this.passengersWaiting > 0 ? 1.2 : 4.5)) {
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
        this.boardingElapsed = 0;
        this._departedFired = false;
        this.openDoors();
        if (this.onHornCallback) this.onHornCallback();
        if (this.onBoardingStart) this.onBoardingStart();
      }
      return { statusText: 'Kereta tiba di peron!' };
    }

    if (this.state === 'BOARDING') {
      this.boardingElapsed += dt;
      // Berangkat hanya setelah semua berkursi naik (canDepart), min 3d, maks 30d
      const ready = this.canDepart ? this.canDepart() : true;
      if (this.boardingElapsed > 3 && (ready || this.boardingElapsed > 30)) { // v1.5.2 cap 30d: HP lambat tidak memaksa berangkat
        this.state = 'DOORS_CLOSING';
        this.closeDoors();
      }
      return { statusText: this.passengersWaiting > 0 ? 'Penumpang naik kereta...' : 'Pintu kereta terbuka' };
    }

    if (this.state === 'DOORS_CLOSING') {
      if (this.doorsClosed) {
        this.state = 'DEPARTING';
        this.speed = 1.5;
        if (this.onHornCallback) this.onHornCallback();
      }
      return { statusText: 'Pintu ditutup, kereta siap berangkat' };
    }

    if (this.state === 'DEPARTING') {
      this.speed = Math.min(24, this.speed + dt * 9.5);
      this.group.position.x += this.speed * dt;
      if (this.group.position.x > 18 && !this._departedFired) {
        this._departedFired = true;
        if (this.onDeparted) this.onDeparted();
      }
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


/**
 * v1.5 Scaffold + material + modul tahap pembangunan tukang.
 * setStage(progress): 0..1 menampilkan fondasi/rangka/dinding/finishing.
 */
export function buildConstructionSite() {
  const group = new THREE.Group();
  const wood = mat(0xb45309, 0.85), poleM = mat(0xf97316, 0.45, 0.35), // v1.5.2 scaffold oranye mencolok
    stone = mat(0x78716c, 0.95), wallM = mat(0xfef3c7, 0.8), roofM = mat(0xdc2626, 0.6);
  const stages = [[], [], [], []];
  const add = (stage, mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.visible = false; group.add(mesh); stages[stage].push(mesh); return mesh; };
  // Fondasi: batu + tiang sudut
  [[-2.6,-1.2],[2.6,-1.2],[-2.6,1.2],[2.6,1.2],[0,-1.3],[0,1.3]].forEach(([x,z]) =>
    add(0, new THREE.Mesh(new THREE.BoxGeometry(0.7,0.45,0.7), stone), x, 0.22, z));
  // Scaffold dua sisi
  [-3.1, 3.1].forEach((x) => [-1.3, 0, 1.3].forEach((z) =>
    add(0, new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,3.6,8), poleM), x, 1.8, z)));
  [-3.1, 3.1].forEach((x) => [1.6, 3.1].forEach((y) => {
    add(0, new THREE.Mesh(new THREE.BoxGeometry(0.1,0.1,2.9), poleM), x, y, 0);
    // Papan platform scaffold tempat tukang bekerja
    add(0, new THREE.Mesh(new THREE.BoxGeometry(0.55,0.08,2.9), wood), x, y + 0.08, 0);
  }));
  // Palang depan-belakang + brace diagonal + jaring pengaman oranye transparan
  [-1.35, 1.35].forEach((z) => [1.6, 3.1].forEach((y) =>
    add(0, new THREE.Mesh(new THREE.BoxGeometry(6.3,0.1,0.1), poleM), 0, y, z)));
  [-3.1, 3.1].forEach((x) => {
    const brace = add(0, new THREE.Mesh(new THREE.BoxGeometry(0.08,3.6,0.08), poleM), x, 1.8, 0);
    brace.rotation.x = 0.62;
    const net = add(0, new THREE.Mesh(new THREE.BoxGeometry(0.03,1.5,2.7),
      new THREE.MeshStandardMaterial({ color: 0xfb923c, transparent: true, opacity: 0.32, depthWrite: false })), x, 2.35, 0);
  });
  // Rangka: tiang + balok atap
  [[-2.6,-1.2],[2.6,-1.2],[-2.6,1.2],[2.6,1.2]].forEach(([x,z]) =>
    add(1, new THREE.Mesh(new THREE.BoxGeometry(0.18,3.0,0.18), wood), x, 1.5, z));
  [-1.2, 1.2].forEach((z) => add(1, new THREE.Mesh(new THREE.BoxGeometry(5.6,0.18,0.18), wood), 0, 3.05, z));
  // Dinding + atap panel
  add(2, new THREE.Mesh(new THREE.BoxGeometry(5.4,2.2,0.14), wallM), 0, 1.5, -1.25);
  [-2.65, 2.65].forEach((x) => add(2, new THREE.Mesh(new THREE.BoxGeometry(0.14,2.2,2.5), wallM), x, 1.5, 0));
  const roof = add(2, new THREE.Mesh(new THREE.BoxGeometry(5.9,0.14,3.1), roofM), 0, 3.35, 0);
  roof.rotation.x = 0.08;
  // Finishing: papan nama + lampu
  const sign = add(3, new THREE.Mesh(new THREE.BoxGeometry(2.4,0.55,0.08),
    new THREE.MeshStandardMaterial({ map: makeSignTexture('SOBULJOU','SEGERA DIBUKA','#0f766e','#fef08a'), roughness: 0.6 })), 0, 2.75, 1.35);
  [-2.2, 2.2].forEach((x) => add(3, new THREE.Mesh(new THREE.SphereGeometry(0.17,10,10),
    mat(0xfef08a,0.2,0.1,0xfde047,0.9)), x, 2.35, 1.35));
  // Tumpukan material (selalu tampil selama konstruksi)
  const pile = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.9,0.08,0.3), wood);
    plank.position.set(4.3, 0.1 + i * 0.1, 1.9 + (i % 2) * 0.12);
    plank.rotation.y = 0.25;
    pile.add(plank);
  }
  group.add(pile);
  return {
    group,
    setProgress(progress) {
      const bounds = [0, 0.25, 0.55, 0.8];
      stages.forEach((meshes, i) => meshes.forEach((m) => { m.visible = progress >= bounds[i]; }));
    }
  };
}
