import * as THREE from 'three';

// v2.2.0 Grafik V2 (Blender semi-realistis) diporting teroptimasi ke game.
// GLB V2 mentah 7,2 MB / 1.145 objek TIDAK dimuat apa adanya: akan
// menduplikasi kereta+karakter animasi dan berat di HP. Ciri visual V2
// dibangun ulang prosedural: tekstur PBR canvas bersama (map+bump),
// instancing untuk scatter (rumput/bunga/daun/batu/marka), sky dome
// gradien, jalan aspal+marka+zebra, gunung salju berfaset, detail
// stasiun (jam, lampu, pot, bangku, pagar). Anggaran: 55 draw call
// tambahan, 0 aset eksternal, 0 tekstur >256px.

function rng(seed) { // deterministik: tata letak sama tiap muat
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function canvasTex(size, draw, repeat = 1, srgb = true) {
  const s = Math.min(256, size);
  const c = document.createElement('canvas'); c.width = c.height = s;
  draw(c.getContext('2d'), s);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}
function speckle(ctx, size, colors, n, r, rand) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[(rand() * colors.length) | 0];
    ctx.beginPath();
    ctx.ellipse(rand() * size, rand() * size, r * (0.5 + rand()), r * 0.6, rand() * 3, 0, 7);
    ctx.fill();
  }
}
function makePbrSet(size, repeat, drawColor, drawBump, drawRough) {
  return {
    map: canvasTex(size, drawColor, repeat, true),
    bumpMap: canvasTex(size, drawBump, repeat, false),
    roughnessMap: canvasTex(size, drawRough, repeat, false)
  };
}

export function makeV2Textures() {
  const rand = rng(20261229);
  const grass = makePbrSet(
    256, 26,
    (x, s) => {
      x.fillStyle = '#3f9e4d'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#2f7d3a', '#57b25e', '#6fbf5a', '#2a6b33'], 2600, 3, rand);
      x.strokeStyle = 'rgba(20,80,30,.55)'; x.lineWidth = 1;
      for (let i = 0; i < 700; i++) { const a = rand() * s, b = rand() * s; x.beginPath(); x.moveTo(a, b); x.lineTo(a + rand() * 4 - 2, b - 4 - rand() * 5); x.stroke(); }
    },
    (x, s) => {
      x.fillStyle = '#7a7a7a'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#555555', '#999999', '#b5b5b5', '#404040'], 1600, 2.5, rand);
    },
    (x, s) => {
      x.fillStyle = '#dedede'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#c8c8c8', '#ededed', '#d4d4d4'], 900, 4, rand);
    }
  );
  const asphalt = makePbrSet(
    256, 10,
    (x, s) => {
      x.fillStyle = '#3a3f46'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#2c3036', '#4a5058', '#565d66', '#24282e'], 3200, 2, rand);
    },
    (x, s) => {
      x.fillStyle = '#787878'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#505050', '#969696', '#b0b0b0', '#3d3d3d'], 2200, 1.8, rand);
    },
    (x, s) => {
      x.fillStyle = '#cfcfcf'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#9e9e9e', '#e8e8e8', '#bdbdbd'], 1200, 2.5, rand);
    }
  );
  const paving = makePbrSet(
    256, 8,
    (x, s) => {
      x.fillStyle = '#c9c4bb'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#b8b2a6', '#d8d3c8', '#a89f92'], 1500, 3, rand);
      x.strokeStyle = 'rgba(90,84,74,.8)'; x.lineWidth = 3;
      for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, s); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(s, i * 64); x.stroke(); }
    },
    (x, s) => {
      x.fillStyle = '#b4b4b4'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#9a9a9a', '#c9c9c9'], 900, 2.8, rand);
      x.strokeStyle = '#303030'; x.lineWidth = 4;
      for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, s); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(s, i * 64); x.stroke(); }
    },
    (x, s) => {
      x.fillStyle = '#c2c2c2'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#adadad', '#dcdcdc'], 700, 3.2, rand);
      x.strokeStyle = '#f2f2f2'; x.lineWidth = 4;
      for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, s); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(s, i * 64); x.stroke(); }
    }
  );
  const ballast = makePbrSet(
    256, 18,
    (x, s) => {
      x.fillStyle = '#57534e'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#44403c', '#6b6660', '#7d7871', '#33302c'], 900, 7, rand);
    },
    (x, s) => {
      x.fillStyle = '#505050'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#262626', '#8f8f8f', '#d4d4d4', '#383838'], 900, 6.5, rand);
    },
    (x, s) => {
      x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, s, s);
      speckle(x, s, ['#c4c4c4', '#f7f7f7', '#d1d1d1'], 700, 6, rand);
    }
  );
  return { grass, asphalt, paving, ballast };
}

const std = (o) => new THREE.MeshStandardMaterial({ envMapIntensity: 0.65, ...o });

export function buildV2Graphics(scene, env) {
  const g = new THREE.Group(); g.name = 'v2-graphics';
  const tex = makeV2Textures();
  const rand = rng(1129);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // --- Sky dome gradien (V2: langit sinematik, bukan warna polos) ---
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(85, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x2f7fd0) }, mid: { value: new THREE.Color(0x9fd4f5) }, bot: { value: new THREE.Color(0xeaf6ff) } },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;' +
        'void main(){ float h=normalize(vP).y; vec3 c=h>0.25?mix(mid,top,smoothstep(0.25,0.85,h)):mix(bot,mid,smoothstep(-0.1,0.25,h)); gl_FragColor=vec4(c,1.0); }'
    }));
  g.add(sky);

  // --- Tekstur PBR bersama ke permukaan lama: tanah, plaza ---
  const grassMat = std({ ...tex.grass, bumpScale: 0.55, roughness: 1.0 });
  const pavingMat = std({ ...tex.paving, bumpScale: 0.35, roughness: 1.0 });
  if (env?.envGroup) {
    env.envGroup.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry?.parameters || {};
      if (p.width === 110 && p.height === 110) { // tanah rumput
        o.material = grassMat;
      }
    });
  }
  if (env?.plaza) {
    env.plaza.material = pavingMat;
    env.plaza.userData.v2Paving = true; // warna level tetap diatur buildStationForLevel via material.color (tint)
  }

  // --- Jalan aspal depan + trotoar + marka + zebra cross (V2 tahap 1) ---
  const road = new THREE.Mesh(new THREE.BoxGeometry(44, 0.06, 3.4),
    std({ ...tex.asphalt, bumpScale: 0.4, roughness: 1.0 }));
  road.position.set(0, 0.03, 11.2); road.receiveShadow = true; g.add(road);
  const walkMat = pavingMat;
  [-1, 1].forEach((s) => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(44, 0.1, 0.7), walkMat);
    sw.position.set(0, 0.05, 11.2 + s * 2.05); sw.receiveShadow = true; g.add(sw);
  });
  const markGeo = new THREE.BoxGeometry(1.1, 0.02, 0.16);
  const marks = new THREE.InstancedMesh(markGeo, std({ color: 0xf8fafc, roughness: 0.7 }), 34);
  let mi = 0;
  for (let x = -21; x <= 21 && mi < 26; x += 1.7) { // garis putus tengah, lewati zebra
    if (Math.abs(x) < 2.2) continue;
    dummy.position.set(x, 0.075, 11.2); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    dummy.updateMatrix(); marks.setMatrixAt(mi++, dummy.matrix);
  }
  for (let i = 0; i < 6 && mi < 34; i++) { // zebra cross di depan walkway
    dummy.position.set(-1.25 + i * 0.5, 0.075, 11.2); dummy.rotation.set(0, Math.PI / 2, 0);
    dummy.scale.set(2.6, 1, 2.2); dummy.updateMatrix(); marks.setMatrixAt(mi++, dummy.matrix);
  }
  marks.count = mi; g.add(marks);
  // Tutup got + pembatas jalan (instanced)
  const drains = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 12),
    std({ color: 0x4b5563, roughness: 0.55, metalness: 0.6 }), 8);
  for (let i = 0; i < 8; i++) {
    dummy.position.set(-17.5 + i * 5, 0.075, 9.85); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    dummy.updateMatrix(); drains.setMatrixAt(i, dummy.matrix);
  }
  g.add(drains);

  // --- Ballast bertekstur PBR di bawah rel (menimpa strip polos level>=3) ---
  const ballast = new THREE.Mesh(new THREE.BoxGeometry(72, 0.05, 2.7),
    std({ ...tex.ballast, bumpScale: 0.8, roughness: 1.0 }));
  ballast.position.set(0, 0.13, -5.8); ballast.receiveShadow = true; g.add(ballast);

  // --- Vegetasi alpha-card + instancing + goyangan angin halus (GPU) ---
  const windTime = { value: 0 };
  const makeCardTex = (draw) => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); x.clearRect(0, 0, 128, 128); draw(x, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 2; return t;
  };
  const makeCrossCard = (w, h) => {
    const hw = w * 0.5;
    const pos = new Float32Array([
      -hw, 0, 0,  hw, 0, 0,  hw, h, 0, -hw, h, 0,
      0, 0, -hw,  0, 0, hw,  0, h, hw,  0, h, -hw
    ]);
    const uv = new Float32Array([
      0, 0, 1, 0, 1, 1, 0, 1,
      0, 0, 1, 0, 1, 1, 0, 1
    ]);
    const idx = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  };
  const addWind = (mat, amp = 0.08, freq = 1.8) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uWindTime = windTime;
      sh.vertexShader = 'uniform float uWindTime;\n' + sh.vertexShader;
      sh.vertexShader = sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec3 _wp = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
         float _w = sin(uWindTime * ${freq.toFixed(2)} + _wp.x * 0.7 + _wp.z * 0.55) * ${amp.toFixed(3)};
         transformed.x += _w * transformed.y;
         transformed.z += _w * 0.45 * transformed.y;`
      );
    };
    mat.customProgramCacheKey = () => `v2wind_${amp}_${freq}`;
    return mat;
  };
  const grassCardTex = makeCardTex((x, s) => {
    for (let i = 0; i < 9; i++) {
      const bx = 22 + i * 10 + (rand() - 0.5) * 6;
      const topX = bx + (rand() - 0.5) * 26;
      const topY = 12 + rand() * 44;
      x.strokeStyle = ['#2d7a36', '#469e49', '#67b855', '#35853d'][i % 4];
      x.lineWidth = 6 + rand() * 4; x.lineCap = 'round';
      x.beginPath(); x.moveTo(bx, s);
      x.quadraticCurveTo((bx + topX) * 0.5, s * 0.55, topX, topY);
      x.stroke();
    }
  });
  const bushCardTex = makeCardTex((x, s) => {
    for (let i = 0; i < 22; i++) {
      const a = rand() * Math.PI * 2, r = rand() * 34;
      const cx = s * 0.5 + Math.cos(a) * r, cy = s * 0.56 + Math.sin(a) * r * 0.78;
      x.fillStyle = ['#235d2a', '#2f7a37', '#409644', '#55ad4f'][i % 4];
      x.beginPath(); x.ellipse(cx, cy, 18 + rand() * 12, 13 + rand() * 9, rand() * 3, 0, Math.PI * 2); x.fill();
    }
  });
  const flowerCardTex = makeCardTex((x, s) => {
    x.strokeStyle = '#3b8d3f'; x.lineWidth = 4; x.lineCap = 'round';
    [[44, 62], [64, 34], [86, 56]].forEach(([fx, fy]) => {
      x.beginPath(); x.moveTo(s * 0.5, s); x.quadraticCurveTo(fx, s * 0.78, fx, fy); x.stroke();
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        x.fillStyle = '#ffffff';
        x.beginPath(); x.arc(fx + Math.cos(a) * 8, fy + Math.sin(a) * 8, 6.5, 0, Math.PI * 2); x.fill();
      }
      x.fillStyle = '#facc15';
      x.beginPath(); x.arc(fx, fy, 4.5, 0, Math.PI * 2); x.fill();
    });
  });

  // Zona larangan ketat: plaza, rel/peron, jalan aspal+trotoar, walkway
  const clear = (x, z) =>
    !(Math.abs(x) < 8.8 && z > -4.8 && z < 8.4) &&      // plaza+antre+hukuman
    !(z > -7.8 && z < -3.9) &&                          // rel/peron+buffer
    !(z > 8.6 && z < 14.0) &&                           // jalan aspal+trotoar+buffer
    !(Math.abs(x) < 2.3 && z >= 8.2);                   // walkway
  const scatter = (n, area) => {
    const pts = [];
    let guard = n * 35;
    while (pts.length < n && guard-- > 0) {
      const x = (rand() * 2 - 1) * area, z = -22 + rand() * 38;
      if (clear(x, z)) pts.push([x, z]);
    }
    return pts;
  };
  const tuftMat = addWind(new THREE.MeshStandardMaterial({
    map: grassCardTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.55
  }), 0.14, 1.9);
  const tufts = new THREE.InstancedMesh(makeCrossCard(0.55, 0.52), tuftMat, 360);
  scatter(360, 26).forEach(([x, z], i) => {
    const s = 0.65 + rand() * 0.95;
    dummy.position.set(x, 0, z); dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(s, s * (0.85 + rand() * 0.45), s); dummy.updateMatrix(); tufts.setMatrixAt(i, dummy.matrix);
    tufts.setColorAt(i, color.setHSL(0.32 + rand() * 0.06, 0.25 + rand() * 0.15, 0.8 + rand() * 0.2));
  });
  g.add(tufts);

  const bushMat = addWind(new THREE.MeshStandardMaterial({
    map: bushCardTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.88, envMapIntensity: 0.55
  }), 0.05, 1.35);
  const bushes = new THREE.InstancedMesh(makeCrossCard(1.05, 0.82), bushMat, 48);
  scatter(48, 22).forEach(([x, z], i) => {
    const s = 0.75 + rand() * 0.75;
    dummy.position.set(x, 0, z); dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(s, s * 0.9, s); dummy.updateMatrix(); bushes.setMatrixAt(i, dummy.matrix);
    bushes.setColorAt(i, color.setHSL(0.31 + rand() * 0.06, 0.2 + rand() * 0.12, 0.78 + rand() * 0.22));
  });
  bushes.castShadow = true; g.add(bushes);

  const flowerMat = addWind(new THREE.MeshStandardMaterial({
    map: flowerCardTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.72, envMapIntensity: 0.55
  }), 0.11, 2.1);
  const flowers = new THREE.InstancedMesh(makeCrossCard(0.46, 0.48), flowerMat, 80);
  scatter(80, 20).forEach(([x, z], i) => {
    dummy.position.set(x, 0, z); dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.setScalar(0.75 + rand() * 0.65); dummy.updateMatrix(); flowers.setMatrixAt(i, dummy.matrix);
    flowers.setColorAt(i, color.set([0xf9a8d4, 0xfef08a, 0xffffff, 0xfdba74][i % 4]));
  });
  g.add(flowers);

  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.32, 0),
    std({ color: 0x8a919c, roughness: 0.95, flatShading: true }), 60);
  scatter(60, 28).forEach(([x, z], i) => {
    const s = 0.5 + rand() * 1.6;
    dummy.position.set(x, 0.14 * s, z); dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.scale.set(s, s * 0.7, s); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
  });
  rocks.castShadow = true; g.add(rocks);

  // --- Pohon V2: batang bercabang + kanopi berlapis + kartu daun bergoyang angin (instanced) ---
  const treeSpots = [[-11, 6.5], [11, 6.5], [-12.5, -8.8], [12.5, -8.8], [-9.5, 14.8], [9.5, 14.8], [-17, 2], [17, 2]].filter(([x, z]) => clear(x, z));
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.24, 1.9, 7),
    std({ color: 0x6b4226, roughness: 0.92 }), treeSpots.length * 3);
  const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.82, 1),
    std({ color: 0xffffff, roughness: 0.85, flatShading: true }), treeSpots.length * 7);
  const leafCards = new THREE.InstancedMesh(makeCrossCard(1.35, 1.15), bushMat, treeSpots.length * 5);
  let ti = 0, ci = 0, li = 0;
  treeSpots.forEach(([x, z], t) => {
    dummy.position.set(x, 0.95, z); dummy.rotation.set(0, t, 0); dummy.scale.set(1, 1, 1);
    dummy.updateMatrix(); trunks.setMatrixAt(ti++, dummy.matrix);
    [-0.55, 0.55].forEach((tilt) => { // cabang
      dummy.position.set(x + tilt * 0.7, 2.0, z); dummy.rotation.set(0, t, tilt);
      dummy.scale.set(0.55, 0.7, 0.55); dummy.updateMatrix(); trunks.setMatrixAt(ti++, dummy.matrix);
    });
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + t, r = k === 6 ? 0 : 0.85;
      dummy.position.set(x + Math.cos(a) * r, 2.9 + (k === 6 ? 0.75 : (k % 3) * 0.28), z + Math.sin(a) * r);
      dummy.rotation.set(rand() * 3, rand() * 3, 0); dummy.scale.setScalar(0.75 + rand() * 0.55);
      dummy.updateMatrix(); canopy.setMatrixAt(ci, dummy.matrix);
      canopy.setColorAt(ci++, color.setHSL(0.3 + rand() * 0.07, 0.6, 0.26 + rand() * 0.16));
    }
    for (let k = 0; k < 5; k++) { // lapisan kartu daun alpha-cutout untuk siluet ringan
      const a = (k / 5) * Math.PI * 2 + t * 0.7, r = k === 4 ? 0 : 0.9;
      dummy.position.set(x + Math.cos(a) * r, 2.55 + (k === 4 ? 0.85 : (k % 2) * 0.35), z + Math.sin(a) * r);
      dummy.rotation.set(0, a + rand() * 0.8, 0); dummy.scale.setScalar(0.85 + rand() * 0.35);
      dummy.updateMatrix(); leafCards.setMatrixAt(li, dummy.matrix);
      leafCards.setColorAt(li++, color.setHSL(0.29 + rand() * 0.08, 0.22, 0.8 + rand() * 0.2));
    }
  });
  trunks.castShadow = canopy.castShadow = true;
  g.add(trunks, canopy, leafCards);

  // --- Gunung V2: faset displace + puncak salju + batu lereng ---
  const rockMat = std({ color: 0x7787a3, roughness: 0.95, flatShading: true });
  const snowMat = std({ color: 0xffffff, roughness: 0.55, flatShading: true });
  [[-30, -34, 13, 16], [2, -40, 17, 21], [30, -33, 12, 15]].forEach(([x, z, r, h], mi2) => {
    const geo = new THREE.ConeGeometry(r, h, 9, 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (Math.abs(y) < h / 2 - 0.01) {
        pos.setX(i, pos.getX(i) * (1 + (rand() - 0.5) * 0.22));
        pos.setZ(i, pos.getZ(i) * (1 + (rand() - 0.5) * 0.22));
      }
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, rockMat);
    m.position.set(x, h / 2 - 0.6, z); m.rotation.y = mi2 * 0.8; g.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.4, h * 0.38, 9), snowMat);
    cap.position.set(x, h - h * 0.19 - 0.6, z); cap.rotation.y = mi2 * 0.8; g.add(cap);
  });

  // --- Detail stasiun V2: jam tiang, lampu plaza, pot bunga, bangku, tong ---
  const iron = std({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
  const chrome = std({ color: 0xd7dee8, roughness: 0.22, metalness: 0.9 });
  const clockPost = new THREE.Group(); clockPost.position.set(6.9, 0, 6.4);
  const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.4, 8), iron); cp.position.y = 1.7; cp.castShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.14, 20), iron);
  rim.rotation.x = Math.PI / 2; rim.position.y = 3.55;
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.16, 20), std({ color: 0xffffff, roughness: 0.35 }));
  face.rotation.x = Math.PI / 2; face.position.y = 3.55;
  const hourH = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.03), iron);
  hourH.position.set(0, 3.62, 0.1); hourH.rotation.z = -0.9;
  const minH = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.38, 0.03), iron);
  minH.position.set(0.1, 3.6, 0.1); minH.rotation.z = 1.2;
  clockPost.add(cp, rim, face, hourH, minH); g.add(clockPost);

  const lampGlow = std({ color: 0xfef08a, roughness: 0.25, emissive: 0xfde047, emissiveIntensity: 0.9 });
  [[-7.4, 7.6], [7.4, 7.6], [-7.4, -1.6], [7.4, -1.6]].forEach(([x, z]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.1, 8), iron);
    post.position.set(x, 1.55, z); post.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), iron);
    arm.position.set(x + (x < 0 ? 0.3 : -0.3), 3.12, z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), lampGlow);
    bulb.position.set(x + (x < 0 ? 0.6 : -0.6), 3.0, z);
    g.add(post, arm, bulb);
  });
  const potMat = std({ color: 0xb45309, roughness: 0.85 });
  const leafMat = std({ color: 0x22c55e, roughness: 0.85, flatShading: true });
  [[-3.4, 7.8], [3.4, 7.8], [-6.8, 3.4], [6.8, 3.4]].forEach(([x, z]) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.55, 10), potMat);
    pot.position.set(x, 0.28, z); pot.castShadow = true;
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.48, 1), leafMat);
    bush.position.set(x, 0.85, z); bush.castShadow = true;
    g.add(pot, bush);
  });
  const benchWood = std({ color: 0x9a6b3f, roughness: 0.8 });
  [[-6.6, 6.2, 0.5], [6.6, 6.2, -0.5]].forEach(([x, z, rot]) => {
    const bench = new THREE.Group(); bench.position.set(x, 0, z); bench.rotation.y = rot;
    [0.45, 0.78].forEach((y) => {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.5), benchWood);
      slat.position.y = y; slat.castShadow = true; bench.add(slat);
    });
    [-0.8, 0.8].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.45), iron);
      leg.position.set(lx, 0.22, 0); bench.add(leg);
    });
    g.add(bench);
  });
  [[-2.6, 8.6], [2.6, 8.6]].forEach(([x, z]) => {
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.75, 10),
      std({ color: 0x0f766e, roughness: 0.6, metalness: 0.3 }));
    bin.position.set(x, 0.38, z); bin.castShadow = true;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 10), chrome);
    lid.position.set(x, 0.79, z);
    g.add(bin, lid);
  });

  scene.add(g);
  let drawCalls = 0, instances = 0;
  g.traverse((o) => { if (o.isMesh) { drawCalls++; if (o.isInstancedMesh) instances += o.count; } });
  return { group: g, drawCalls, instances, update(t) { windTime.value = t || 0; } };
}
