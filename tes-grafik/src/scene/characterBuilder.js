import * as THREE from 'three';

const SKIN_TONES = [0xf5cfa0, 0xe8b482, 0xd19462, 0xf9dfc2, 0xb87a4b];
const SHIRT_COLORS = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xec4899, 0x8b5cf6, 0x06b6d4, 0xf97316];
const PANTS_COLORS = [0x1e293b, 0x334155, 0x3f3f46, 0x1e3a8a, 0x451a03];
const HAIR_COLORS = [0x18181b, 0x3f2e21, 0x713f12, 0x52525b];

function makeMat(color, roughness = 0.72, metalness = 0.05) {
  // envMapIntensity memberi kilau HDR lembut pada material standar
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.65 });
}

// Geometri dasar dipakai ulang agar performa Android optimal
const SHARED = {
  // Proporsi manusia stylized: total tinggi ±1,74 unit (1 unit = 1 m),
  // kepala ±0,46 (rasio kepala:badan wajar, tidak chibi berlebihan)
  headGeo: new THREE.BoxGeometry(0.46, 0.46, 0.44),
  eyeGeo: new THREE.SphereGeometry(0.048, 10, 10),
  mouthGeo: new THREE.BoxGeometry(0.15, 0.05, 0.04),
  torsoGeo: new THREE.BoxGeometry(0.54, 0.66, 0.32),
  armGeo: new THREE.BoxGeometry(0.16, 0.58, 0.16),
  legGeo: new THREE.BoxGeometry(0.2, 0.64, 0.2),
  shoeGeo: new THREE.BoxGeometry(0.22, 0.11, 0.31),
  shadowGeo: new THREE.CircleGeometry(0.42, 16)
};

function buildBaseCharacter({
  skinColor,
  shirtColor,
  pantsColor,
  hairColor,
  isKeeper = false,
  accessory = 'none'
}) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Shadow blob lembut di tanah (hemat shadow map untuk banyak NPC)
  const blobMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.22,
    depthWrite: false
  });
  const blobShadow = new THREE.Mesh(SHARED.shadowGeo, blobMat);
  blobShadow.rotation.x = -Math.PI / 2;
  blobShadow.position.y = 0.02;
  root.add(blobShadow);

  const skinMat = makeMat(skinColor, 0.78);
  const shirtMat = makeMat(shirtColor, 0.7);
  const pantsMat = makeMat(pantsColor, 0.8);
  const darkMat = makeMat(0x111827, 0.6);
  const whiteMat = makeMat(0xffffff, 0.5);

  // Legs
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.14, 0.7, 0);
  const leftLeg = new THREE.Mesh(SHARED.legGeo, pantsMat);
  leftLeg.position.y = -0.32;
  leftLeg.castShadow = true;
  const leftShoe = new THREE.Mesh(SHARED.shoeGeo, darkMat);
  leftShoe.position.set(0, -0.645, 0.045); // sol menyentuh tanah y=0
  leftLegPivot.add(leftLeg, leftShoe);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.14, 0.7, 0);
  const rightLeg = new THREE.Mesh(SHARED.legGeo, pantsMat);
  rightLeg.position.y = -0.32;
  rightLeg.castShadow = true;
  const rightShoe = new THREE.Mesh(SHARED.shoeGeo, darkMat);
  rightShoe.position.set(0, -0.645, 0.045);
  rightLegPivot.add(rightLeg, rightShoe);

  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Torso
  const torso = new THREE.Mesh(SHARED.torsoGeo, shirtMat);
  torso.position.y = 1.02;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  if (isKeeper) {
    // Dasi kuning & badge nama Amel
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.04), makeMat(0xfacc15, 0.5));
    tie.position.set(0, 0.98, 0.19);
    bodyPivot.add(tie);

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.03), makeMat(0xfef08a, 0.4, 0.3));
    badge.position.set(0.16, 1.12, 0.19);
    bodyPivot.add(badge);
  }

  // Arms
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.37, 1.3, 0);
  const leftArm = new THREE.Mesh(SHARED.armGeo, shirtMat);
  leftArm.position.y = -0.26;
  leftArm.castShadow = true;
  const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), skinMat);
  leftHand.position.y = -0.6;
  leftArmPivot.add(leftArm, leftHand);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.37, 1.3, 0);
  const rightArm = new THREE.Mesh(SHARED.armGeo, shirtMat);
  rightArm.position.y = -0.26;
  rightArm.castShadow = true;
  const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), skinMat);
  rightHand.position.y = -0.6;
  rightArmPivot.add(rightArm, rightHand);

  if (isKeeper) {
    // Stempel tiket di tangan kanan Amel
    const stampHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.14, 8), makeMat(0xd97706, 0.5));
    stampHandle.position.set(0, -0.58, 0.08);
    stampHandle.rotation.x = Math.PI / 2;
    const stampBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), makeMat(0xef4444, 0.5));
    stampBase.position.set(0, -0.58, 0.16);
    rightArmPivot.add(stampHandle, stampBase);
  }

  bodyPivot.add(leftArmPivot, rightArmPivot);

  // Head & Face
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.37, 0);

  const head = new THREE.Mesh(SHARED.headGeo, skinMat);
  head.position.y = 0.23;
  head.castShadow = true;
  headPivot.add(head);

  // Eyes
  const leftEyeBg = new THREE.Mesh(SHARED.eyeGeo, whiteMat);
  leftEyeBg.position.set(-0.105, 0.27, 0.215);
  const rightEyeBg = new THREE.Mesh(SHARED.eyeGeo, whiteMat);
  rightEyeBg.position.set(0.105, 0.27, 0.215);

  const pupilGeo = new THREE.SphereGeometry(0.032, 6, 6);
  const leftPupil = new THREE.Mesh(pupilGeo, darkMat);
  leftPupil.position.set(-0.105, 0.27, 0.255);
  const rightPupil = new THREE.Mesh(pupilGeo, darkMat);
  rightPupil.position.set(0.105, 0.27, 0.255);

  // Mouth (animated when talking)
  const mouth = new THREE.Mesh(SHARED.mouthGeo, makeMat(0x991b1b, 0.6));
  mouth.position.set(0, 0.1, 0.215);


  // Detail wajah HDR: hidung, telinga, alis, pipi merona
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.05), skinMat);
  nose.position.set(0, 0.19, 0.235);
  const earGeo = new THREE.BoxGeometry(0.05, 0.11, 0.09);
  const earL = new THREE.Mesh(earGeo, skinMat); earL.position.set(-0.255, 0.23, 0);
  const earR = new THREE.Mesh(earGeo, skinMat); earR.position.set(0.255, 0.23, 0);
  const browGeo = new THREE.BoxGeometry(0.11, 0.025, 0.03);
  const browMat = makeMat(hairColor, 0.85);
  const browL = new THREE.Mesh(browGeo, browMat); browL.position.set(-0.105, 0.36, 0.225);
  const browR = new THREE.Mesh(browGeo, browMat); browR.position.set(0.105, 0.36, 0.225);
  const cheekMat = makeMat(0xf9a8a8, 0.9);
  const cheekGeo = new THREE.BoxGeometry(0.09, 0.05, 0.02);
  const cheekL = new THREE.Mesh(cheekGeo, cheekMat); cheekL.position.set(-0.16, 0.14, 0.225);
  const cheekR = new THREE.Mesh(cheekGeo, cheekMat); cheekR.position.set(0.16, 0.14, 0.225);
  headPivot.add(nose, earL, earR, browL, browR, cheekL, cheekR);

  // Detail pakaian: kerah, sabuk, kancing, manset lengan, sol sepatu terang
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.36), makeMat(0xf8fafc, 0.65));
  collar.position.y = 1.36;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.34), makeMat(0x292524, 0.55, 0.15));
  belt.position.y = 0.72;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.03), makeMat(0xfacc15, 0.3, 0.7));
  buckle.position.set(0, 0.72, 0.18);
  bodyPivot.add(collar, belt, buckle);
  for (let i = 0; i < 3; i++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), makeMat(0xf8fafc, 0.35, 0.3));
    btn.position.set(0, 1.22 - i * 0.16, 0.17);
    bodyPivot.add(btn);
  }

  headPivot.add(leftEyeBg, rightEyeBg, leftPupil, rightPupil, mouth);

  if (isKeeper) {
    // Kumis ramah Amel + Topi Dinas Stasiun
    const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.06), makeMat(0x1f2937, 0.8));
    mustache.position.set(0, 0.16, 0.23);
    headPivot.add(mustache);

    const capBase = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.26, 0.14, 14), makeMat(0x0f766e, 0.6));
    capBase.position.y = 0.5;
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.09, 14), makeMat(0x115e59, 0.6));
    capTop.position.y = 0.59;
    const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.22), darkMat);
    capVisor.position.set(0, 0.45, 0.22);
    const capEmblem = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.04), makeMat(0xfacc15, 0.3, 0.5));
    capEmblem.position.set(0, 0.54, 0.26);
    headPivot.add(capBase, capTop, capVisor, capEmblem);
  } else {
    // Rambut atau topi penumpang
    const hairMat = makeMat(hairColor, 0.85);
    if (accessory === 'hijab') {
      const hijabColor = SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)];
      const hijabMat = makeMat(hijabColor, 0.78);
      const hijabWrap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 0.46), hijabMat);
      hijabWrap.position.set(0, 0.26, -0.04);
      headPivot.add(hijabWrap);
    } else {
      const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.48), hairMat);
      hairTop.position.set(0, 0.47, -0.01);
      const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.12), hairMat);
      hairBack.position.set(0, 0.28, -0.2);
      headPivot.add(hairTop, hairBack);

      if (accessory === 'cap') {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.48), makeMat(0x2563eb, 0.6));
        cap.position.set(0, 0.53, 0);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.22), makeMat(0x1d4ed8, 0.6));
        visor.position.set(0, 0.47, 0.27);
        headPivot.add(cap, visor);
      } else if (accessory === 'glasses') {
        const glassMat = makeMat(0x0f172a, 0.3, 0.5);
        const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.04), glassMat);
        frameL.position.set(-0.105, 0.27, 0.24);
        const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.04), glassMat);
        frameR.position.set(0.105, 0.27, 0.24);
        headPivot.add(frameL, frameR);
      }
    }

    if (accessory === 'backpack') {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.22), makeMat(0xb45309, 0.75));
      pack.position.set(0, 0.98, -0.27);
      pack.castShadow = true;
      bodyPivot.add(pack);
    } else if (accessory === 'suitcase') {
      const caseGroup = new THREE.Group();
      const caseBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.34), makeMat(0x0284c7, 0.6));
      caseBody.position.set(0.54, 0.26, 0.06);
      caseBody.castShadow = true;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.14), darkMat);
      handle.position.set(0.54, 0.54, 0.06);
      caseGroup.add(caseBody, handle);
      bodyPivot.add(caseGroup);
    }
  }

  bodyPivot.add(headPivot);

  return {
    root,
    bodyPivot,
    headPivot,
    mouth,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    shirtMat,
    blobShadow,
    state: 'idle',
    animTimer: 0,
    seed: Math.random() * 10
  };
}


// ===== v1.3: Karakter utama Amel (avatar pemilik) =====
// Rambut hitam diikat ke belakang, gaun hijau zaitun motif daun hitam-putih,
// ekspresi serius/fokus. Dibangun dari primitif Three.js, tekstur daun
// prosedural via canvas (offline, tanpa aset eksternal).
let _leafTexture = null;
function makeLeafDressTexture() {
  if (_leafTexture) return _leafTexture;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#77813a'; // hijau zaitun gaun avatar
  g.fillRect(0, 0, 256, 256);
  const leaf = (x, y, len, ang, color) => {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, -len / 2);
    g.quadraticCurveTo(len * 0.32, 0, 0, len / 2);
    g.quadraticCurveTo(-len * 0.32, 0, 0, -len / 2);
    g.fill();
    g.strokeStyle = 'rgba(60,64,32,0.55)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -len / 2); g.lineTo(0, len / 2); g.stroke();
    g.restore();
  };
  // Motif daun hitam & krem berselang seperti gaun avatar
  const spots = [
    [30,40,64,-0.6,'#1c1f16'],[95,25,52,0.5,'#f3ecd8'],[165,45,70,-0.4,'#f3ecd8'],
    [228,30,54,0.7,'#1c1f16'],[55,115,72,0.4,'#f3ecd8'],[130,105,58,-0.7,'#1c1f16'],
    [205,120,66,0.3,'#f3ecd8'],[25,195,56,0.6,'#1c1f16'],[100,185,74,-0.5,'#f3ecd8'],
    [175,200,60,0.65,'#1c1f16'],[238,190,64,-0.35,'#f3ecd8'],[65,248,50,-0.6,'#1c1f16'],
    [150,252,56,0.45,'#1c1f16'],[222,250,48,-0.55,'#f3ecd8']
  ];
  spots.forEach(([x,y,l,a,col]) => leaf(x,y,l,a,col));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _leafTexture = tex;
  return tex;
}

function buildAmelCharacter() {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const blobShadow = new THREE.Mesh(SHARED.shadowGeo, new THREE.MeshBasicMaterial({
    color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false
  }));
  blobShadow.rotation.x = -Math.PI / 2;
  blobShadow.position.y = 0.02;
  root.add(blobShadow);

  const skinMat = makeMat(0xf6d7bd, 0.75);
  const hairMat = makeMat(0x14151a, 0.82);
  const oliveMat = makeMat(0x77813a, 0.68);
  const darkMat = makeMat(0x111827, 0.6);
  const whiteMat = makeMat(0xffffff, 0.5);
  const dressMat = new THREE.MeshStandardMaterial({
    map: makeLeafDressTexture(), roughness: 0.72, metalness: 0.04, envMapIntensity: 0.65
  });

  // Kaki (kulit, di bawah rok gaun midi) + kaki telanjang seperti avatar
  const mkLeg = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.13 * side, 0.64, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.56, 0.16), skinMat);
    leg.position.y = -0.28; leg.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.07, 0.27), skinMat);
    foot.position.set(0, -0.605, 0.05);
    pivot.add(leg, foot);
    bodyPivot.add(pivot);
    return pivot;
  };
  const leftLegPivot = mkLeg(-1);
  const rightLegPivot = mkLeg(1);

  // Rok gaun midi motif daun (kerucut terbuka, bergoyang saat jalan/idle)
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27, 0.47, 0.58, 18, 1, true), dressMat
  );
  skirt.position.y = 0.74;
  skirt.castShadow = true;
  bodyPivot.add(skirt);
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.022, 8, 24), oliveMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.455;
  bodyPivot.add(hem);

  // Pinggang smocked + bodice gaun
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.28, 0.13, 16), oliveMat);
  waist.position.y = 1.06; waist.scale.z = 0.78;
  const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.27, 0.34, 16), oliveMat);
  bodice.position.y = 1.26; bodice.scale.z = 0.74; bodice.castShadow = true;
  bodyPivot.add(waist, bodice);
  // Leher V: panel kulit segitiga sederhana + tali spaghetti
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.05), skinMat);
  chest.position.set(0, 1.38, 0.145); chest.rotation.x = 0.18;
  bodyPivot.add(chest);
  [-1, 1].forEach((side) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.2, 0.035), oliveMat);
    strap.position.set(0.17 * side, 1.47, 0.02);
    bodyPivot.add(strap);
  });
  // Badge nama AMEL
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, 0.03), makeMat(0xfef08a, 0.4, 0.3));
  badge.position.set(0.15, 1.3, 0.185);
  bodyPivot.add(badge);

  // Lengan kulit ramping
  const mkArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.3 * side, 1.4, 0);
    pivot.rotation.z = 0.1 * side;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.12), skinMat);
    arm.position.y = -0.24; arm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.12), skinMat);
    hand.position.y = -0.55;
    pivot.add(arm, hand);
    bodyPivot.add(pivot);
    return pivot;
  };
  const leftArmPivot = mkArm(-1);
  const rightArmPivot = mkArm(1);
  // Stempel tiket tetap di tangan kanan (gameplay loket)
  const stampHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.14, 8), makeMat(0xd97706, 0.5));
  stampHandle.position.set(0, -0.53, 0.08);
  stampHandle.rotation.x = Math.PI / 2;
  const stampBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), makeMat(0xef4444, 0.5));
  stampBase.position.set(0, -0.53, 0.16);
  rightArmPivot.add(stampHandle, stampBase);

  // Kepala + wajah serius/fokus
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.48, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), skinMat);
  head.scale.set(0.92, 1.06, 0.96);
  head.position.y = 0.2; head.castShadow = true;
  headPivot.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.042, 10, 10);
  [-1, 1].forEach((side) => {
    const eyeBg = new THREE.Mesh(eyeGeo, whiteMat);
    eyeBg.position.set(0.09 * side, 0.24, 0.2);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), darkMat);
    pupil.position.set(0.09 * side, 0.24, 0.235);
    // Alis berkerut serius (miring ke tengah)
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.03), hairMat);
    brow.position.set(0.09 * side, 0.325, 0.21);
    brow.rotation.z = -0.38 * side;
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.02), makeMat(0xf9a8a8, 0.9));
    cheek.position.set(0.14 * side, 0.12, 0.2);
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.08), skinMat);
    ear.position.set(0.225 * side, 0.2, 0);
    headPivot.add(eyeBg, pupil, brow, cheek, ear);
  });
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.045), skinMat);
  nose.position.set(0, 0.16, 0.225);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.035), makeMat(0xb4535a, 0.6));
  mouth.position.set(0, 0.055, 0.21);
  headPivot.add(nose, mouth);

  // Rambut hitam diikat ke belakang: mahkota, panel belakang, cepol, helai samping
  const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 12), hairMat);
  hairTop.scale.set(0.95, 1.02, 0.98);
  hairTop.position.set(0, 0.27, -0.045);
  hairTop.castShadow = true;
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 0.13), hairMat);
  hairBack.position.set(0, 0.08, -0.19);
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), hairMat);
  bun.position.set(0, 0.38, -0.24);
  headPivot.add(hairTop, hairBack, bun);
  [-1, 1].forEach((side) => {
    const strand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.3, 0.06), hairMat);
    strand.position.set(0.21 * side, 0.12, 0.1);
    strand.rotation.z = 0.08 * side;
    headPivot.add(strand);
  });

  bodyPivot.add(headPivot);

  return {
    root, bodyPivot, headPivot, mouth,
    leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot,
    skirt, hem, isAmel: true,
    state: 'idle', animTimer: 0, seed: Math.random() * 10
  };
}

export function createKeeperCharacter() {
  // v1.3: penjaga loket Sobuljou adalah Amel (avatar pemilik)
  const keeper = buildAmelCharacter();
  keeper.root.userData.interactType = 'keeper';
  keeper.root.traverse((obj) => {
    obj.userData.interactType = 'keeper';
  });
  return keeper;
}

// v1.5 Tukang Sobuljou: helm kuning, rompi oranye, celana cokelat, papan kayu.
export function createBuilderCharacter() {
  const b = buildBaseCharacter({
    skinColor: 0xd19462, shirtColor: 0xf97316, pantsColor: 0x713f12,
    hairColor: 0x18181b, isKeeper: false, accessory: 'none'
  });
  const helmetMat = makeMat(0xfacc15, 0.45);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), helmetMat);
  dome.position.y = 0.42; dome.castShadow = true;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.045, 16), helmetMat);
  brim.position.y = 0.42;
  b.headPivot.add(dome, brim);
  // Rompi keselamatan garis reflektif
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.34), makeMat(0xfde047, 0.5));
  stripe.position.y = 1.05;
  b.bodyPivot.add(stripe);
  // Papan kayu di bahu (tampil saat state carry)
  const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.24), makeMat(0xb45309, 0.85));
  plank.position.set(0.25, 1.52, -0.1); plank.rotation.z = 0.1;
  plank.visible = false;
  b.bodyPivot.add(plank);
  b.plank = plank;
  // Palu di tangan kanan (tampil saat hammer)
  const hammer = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), makeMat(0x92400e, 0.8));
  const headM = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.09), makeMat(0x64748b, 0.4, 0.6));
  headM.position.y = 0.24;
  hammer.add(handle, headM);
  hammer.position.set(0, -0.62, 0.1); hammer.rotation.x = Math.PI / 2.4;
  hammer.visible = false;
  b.rightArmPivot.add(hammer);
  b.hammer = hammer;
  b.isBuilder = true;
  return b;
}

// v1.5 Petugas lingkaran Sobuljou: Shin sinyal, Wulan informasi, Inoo kepala stasiun.
const OFFICER_STYLES = {
  shin: { shirt: 0x2563eb, pants: 0x1e293b, cap: 0x1d4ed8 },
  wulan: { shirt: 0xec4899, pants: 0x334155, cap: 0xdb2777 },
  inoo: { shirt: 0x7c3aed, pants: 0x1e293b, cap: 0x5b21b6 }
};
export function createOfficerCharacter(role) {
  const st = OFFICER_STYLES[role] || OFFICER_STYLES.shin;
  const hairCol = role === 'wulan' ? 0x2d1b12 : (role === 'ratna' ? 0x1e1b24 : 0x18181b);
  const o = buildBaseCharacter({
    skinColor: 0xf5cfa0, shirtColor: st.shirt, pantsColor: st.pants,
    hairColor: hairCol, isKeeper: false, accessory: 'none'
  });
  // Rambut perempuan rapi di bawah topi dinas (ponytail + sisi wajah)
  const hairMat = makeMat(hairCol, 0.85);
  const ponytail = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 5, 10), hairMat);
  ponytail.position.set(0, 0.16, -0.27); ponytail.rotation.x = 0.28;
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.14), hairMat);
  sideL.position.set(-0.23, 0.16, 0.04);
  const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.14), hairMat);
  sideR.position.set(0.23, 0.16, 0.04);
  // Pita/alis/bulu mata tipis agar ekspresi wajah jelas
  const lashMat = makeMat(0x0f172a, 0.7);
  [-0.105, 0.105].forEach((ex) => {
    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.02), lashMat);
    lash.position.set(ex, 0.295, 0.23);
    o.headPivot.add(lash);
  });
  // Topi dinas + badge emas + rambut
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.27, 0.15, 14), makeMat(st.cap, 0.6));
  cap.position.y = 0.5;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.22), makeMat(0x111827, 0.5));
  visor.position.set(0, 0.44, 0.24);
  o.headPivot.add(cap, visor, ponytail, sideL, sideR);
  // Seragam perempuan: rok dinas + lis bawah + badge emas
  const skirtMat = makeMat(st.pants, 0.75);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 0.36, 12), skirtMat);
  skirt.position.set(0, 0.64, 0); skirt.castShadow = true;
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.365, 0.37, 0.05, 12), makeMat(st.cap, 0.6));
  hem.position.set(0, 0.48, 0);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.03), makeMat(0xfef08a, 0.4, 0.3));
  badge.position.set(0.16, 1.12, 0.19);
  o.bodyPivot.add(skirt, hem, badge);
  o.skirt = skirt;
  o.hem = hem;
  o.props = {};
  const addProp = (name, obj, parent = o.rightArmPivot) => {
    obj.visible = false; parent.add(obj); o.props[name] = obj;
  };
  if (role === 'shin') {
    // Bendera hijau sinyal
    const flag = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 6), makeMat(0x92400e, 0.8));
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.03), makeMat(0x22c55e, 0.7));
    cloth.position.set(0.27, 0.28, 0);
    flag.add(pole, cloth); flag.position.set(0, -0.55, 0.08);
    addProp('flag', flag);
    // Sapu cleaning service + confetti
    const broom = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 6), makeMat(0xb45309, 0.8));
    stick.rotation.z = 0.5;
    const brush = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.1), makeMat(0xfacc15, 0.85));
    brush.position.set(0.3, -0.58, 0);
    broom.add(stick, brush); broom.position.set(0, -0.6, 0.15);
    addProp('sweep', broom);
  } else if (role === 'wulan') {
    // Papan tujuan kecil
    const board = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.05), makeMat(0x0f766e, 0.6));
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 4), makeMat(0xfef08a, 0.5));
    arrow.rotation.z = -Math.PI / 2; arrow.position.set(0.12, 0, 0.05);
    board.add(panel, arrow); board.position.set(0.15, -0.75, 0.22);
    addProp('point', board);
    // Balon kereta (badan + cerobong + roda)
    const balloon = new THREE.Group();
    const bodyB = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.34, 4, 10), makeMat(0xef4444, 0.45));
    bodyB.rotation.z = Math.PI / 2;
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.18, 8), makeMat(0x38bdf8, 0.45));
    chimney.position.set(0.22, 0.16, 0);
    balloon.add(bodyB, chimney);
    [-0.16, 0.16].forEach((x) => {
      const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), makeMat(0xfacc15, 0.45));
      wheel.position.set(x, -0.15, 0); balloon.add(wheel);
    });
    balloon.position.set(0, -0.85, 0.2);
    addProp('balloon', balloon);
  } else {
    // Buku jadwal + stempel cap
    const book = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.38), makeMat(0x5b21b6, 0.6));
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.34), makeMat(0xffffff, 0.7));
    pages.position.y = 0.05;
    book.add(cover, pages); book.position.set(-0.1, -0.72, 0.22);
    addProp('schedule', book, o.leftArmPivot);
    // Peluit
    const whistle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.07), makeMat(0xfacc15, 0.35, 0.5));
    whistle.position.set(0, 0.02, 0.3);
    addProp('whistle', whistle, o.headPivot);
    // Koper raksasa lost and found
    const suitcase = new THREE.Group();
    const caseBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.95, 0.72), makeMat(0xb45309, 0.7));
    caseBody.position.y = -0.15;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.3), makeMat(0x451a03, 0.6));
    handle.position.y = 0.45;
    const sticker = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.3), makeMat(0xf472b6, 0.6));
    sticker.position.y = 0.05;
    suitcase.add(caseBody, handle, sticker);
    suitcase.position.set(0.42, -0.35, 0.1);
    addProp('lostfound', suitcase, o.bodyPivot);
  }
  o.isOfficer = role;
  return o;
}

// v1.6.2 prop hukuman lucu untuk penumpang yang ditolak, tampil selama
// fase PUNISHED: sapu cleaning service, balon badut, koper raksasa.
export function attachPunishmentProp(char, state) {
  if (!char || char.props?.[state]) return;
  char.props = char.props || {};
  let prop = null;
  if (state === 'sweep') {
    prop = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 6), makeMat(0xb45309, 0.8));
    stick.rotation.z = 0.5;
    const brush = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.1), makeMat(0xfacc15, 0.85));
    brush.position.set(0.3, -0.58, 0);
    prop.add(stick, brush); prop.position.set(0, -0.6, 0.15);
    char.rightArmPivot.add(prop);
  } else if (state === 'balloon') {
    prop = new THREE.Group();
    const bodyB = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.34, 4, 10), makeMat(0xef4444, 0.45));
    bodyB.rotation.z = Math.PI / 2;
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.18, 8), makeMat(0x38bdf8, 0.45));
    chimney.position.set(0.22, 0.16, 0);
    prop.add(bodyB, chimney);
    [-0.16, 0.16].forEach((x) => {
      const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), makeMat(0xfacc15, 0.45));
      wheel.position.set(x, -0.15, 0); prop.add(wheel);
    });
    prop.position.set(0, -0.85, 0.2);
    char.rightArmPivot.add(prop);
  } else if (state === 'lostfound') {
    prop = new THREE.Group();
    const caseBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.95, 0.72), makeMat(0xb45309, 0.7));
    caseBody.position.y = -0.15;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.3), makeMat(0x451a03, 0.6));
    handle.position.y = 0.45;
    const sticker = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.3), makeMat(0xf472b6, 0.6));
    sticker.position.y = 0.05;
    prop.add(caseBody, handle, sticker);
    prop.position.set(0.42, -0.35, 0.1);
    char.bodyPivot.add(prop);
  }
  if (prop) { prop.visible = false; char.props[state] = prop; }
}

// v1.7 prop gorengan (bakwan di kertas) tampil saat state snack
export function attachGorenganProp(char) {
  if (!char || char.props?.snack) return;
  char.props = char.props || {};
  const prop = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.3, 8), makeMat(0xf5e6c8, 0.9));
  paper.rotation.x = Math.PI;
  prop.add(paper);
  [[-0.07, 0.16, 0], [0.08, 0.18, 0.03], [0, 0.24, -0.04]].forEach(([x, y, z]) => {
    const fritter = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 7), makeMat(0xd97706, 0.85));
    fritter.scale.y = 0.65; fritter.position.set(x, y, z);
    prop.add(fritter);
  });
  prop.position.set(0, -0.88, 0.22);
  prop.visible = false;
  char.rightArmPivot.add(prop);
  char.props.snack = prop;
}

export function createPassengerCharacter() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const accessories = ['none', 'cap', 'hijab', 'glasses', 'backpack', 'suitcase'];
  const passenger = buildBaseCharacter({
    skinColor: pick(SKIN_TONES),
    shirtColor: pick(SHIRT_COLORS),
    pantsColor: pick(PANTS_COLORS),
    hairColor: pick(HAIR_COLORS),
    isKeeper: false,
    accessory: pick(accessories)
  });
  passenger.root.traverse((obj) => {
    obj.userData.interactType = 'passenger';
  });
  return passenger;
}

// v2.0.0 Mang Angkot: NPC pelanggan singgah. Pembeda: topi cokelat,
// kemeja kotak-kotak (garis prosedural), handuk kecil di leher, kunci kontak
// di tangan. Bukan petugas, bukan sopir yang bisa dimainkan.
export function createMangAngkotCharacter() {
  const m = buildBaseCharacter({
    skinColor: 0xd19462, shirtColor: 0x0ea5e9, pantsColor: 0x44403c,
    hairColor: 0x18181b, isKeeper: false, accessory: 'none'
  });
  const garisMat = makeMat(0xf8fafc, 0.7);
  [-0.16, 0, 0.16].forEach((x) => {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.66, 0.02), garisMat);
    v.position.set(x, 1.02, 0.17); m.bodyPivot.add(v);
  });
  [0.86, 1.02, 1.18].forEach((y) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.045, 0.02), garisMat);
    h.position.set(0, y, 0.17); m.bodyPivot.add(h);
  });
  const topiMat = makeMat(0x92400e, 0.75);
  const topi = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.28, 0.16, 14), topiMat);
  topi.position.y = 0.52; topi.castShadow = true;
  const lidah = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.24), topiMat);
  lidah.position.set(0, 0.46, 0.26);
  m.headPivot.add(topi, lidah);
  const kumis = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), makeMat(0x292524, 0.85));
  kumis.position.set(0, 0.16, 0.23);
  m.headPivot.add(kumis);
  const handukMat = makeMat(0xfacc15, 0.9);
  [-0.14, 0.14].forEach((x) => {
    const ujung = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42, 0.03), handukMat);
    ujung.position.set(x, 1.12, 0.185); ujung.rotation.z = x < 0 ? 0.08 : -0.08;
    m.bodyPivot.add(ujung);
  });
  const lingkar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 16), handukMat);
  lingkar.position.set(0, 1.34, 0.02); lingkar.rotation.x = Math.PI / 2.3;
  m.bodyPivot.add(lingkar);
  // Name-tag kecil terbaca di dada Mang Angkot
  const ntCanvas = document.createElement('canvas'); ntCanvas.width = 128; ntCanvas.height = 48;
  const ntc = ntCanvas.getContext('2d');
  ntc.fillStyle = '#fef08a'; ntc.fillRect(0, 0, 128, 48);
  ntc.strokeStyle = '#92400e'; ntc.lineWidth = 4; ntc.strokeRect(2, 2, 124, 44);
  ntc.fillStyle = '#1c1917'; ntc.font = 'bold 26px sans-serif'; ntc.textAlign = 'center';
  ntc.fillText('MANG', 64, 33);
  const nameTag = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.09, 0.025),
    new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(ntCanvas), roughness: 0.45 })
  );
  nameTag.position.set(-0.15, 1.15, 0.21);
  m.bodyPivot.add(nameTag);
  const kunci = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 14), makeMat(0xd6d3d1, 0.3, 0.8));
  const batang = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.02), makeMat(0xa8a29e, 0.3, 0.8));
  batang.position.y = -0.12;
  kunci.add(ring, batang);
  kunci.position.set(0, -0.66, 0.08);
  m.rightArmPivot.add(kunci);
  m.isMangAngkot = true;
  m.root.traverse((obj) => { obj.userData.interactType = 'mangAngkot'; });
  return m;
}

/**
 * Menggerakkan animasi karakter berdasarkan state saat ini.
 */
function swingArm(t) { return Math.sin(t * 5) * 0.4; }

export function updateCharacterAnimation(charObj, dt, elapsed) {
  if (!charObj) return;
  charObj.animTimer += dt;
  const t = elapsed + charObj.seed;

  // Reset default rotasi/posisi secara halus
  let targetBodyY = 0;
  let targetHeadX = 0;
  let targetHeadY = 0;
  let targetLeftArmX = 0;
  let targetRightArmX = 0;
  let targetLeftLegX = 0;
  let targetRightLegX = 0;
  let targetRightArmZ = charObj.isAmel ? 0.1 : 0;
  let skirtSway = 0;
  let mouthScaleY = 1;

  switch (charObj.state) {
    case 'walk': {
      const speed = 9.5;
      const swing = Math.sin(t * speed) * 0.65;
      targetLeftLegX = swing;
      targetRightLegX = -swing;
      targetLeftArmX = -swing * 0.65;
      targetRightArmX = swing * 0.65;
      targetBodyY = Math.abs(Math.sin(t * speed)) * 0.08;
      skirtSway = Math.sin(t * speed) * 0.09;
      targetHeadX = Math.sin(t * speed * 2) * 0.04;
      break;
    }
    case 'talk': {
      targetBodyY = Math.sin(t * 3) * 0.025;
      targetHeadY = Math.sin(t * 4.5) * 0.14;
      targetHeadX = Math.sin(t * 6) * 0.08;
      targetRightArmX = -0.75 + Math.sin(t * 9) * 0.35;
      targetLeftArmX = -0.3 + Math.cos(t * 7) * 0.2;
      mouthScaleY = 1 + Math.abs(Math.sin(t * 18)) * 2.2;
      break;
    }
    case 'stamp': {
      const wave = Math.sin(charObj.animTimer * 14);
      targetRightArmX = -1.35 + wave * 0.65;
      targetHeadX = 0.12;
      mouthScaleY = 1.6;
      break;
    }
    case 'happy': {
      targetBodyY = Math.abs(Math.sin(t * 10)) * 0.22;
      targetLeftArmX = -2.6 + Math.sin(t * 12) * 0.25;
      targetRightArmX = -2.6 - Math.sin(t * 12) * 0.25;
      targetHeadX = -0.1;
      mouthScaleY = 2.0;
      break;
    }
    case 'sad': {
      targetHeadX = 0.32;
      targetHeadY = Math.sin(t * 5) * 0.18;
      targetLeftArmX = 0.15;
      targetRightArmX = 0.15;
      targetBodyY = -0.04;
      break;
    }
    case 'wave': {
      targetRightArmX = -2.5 + Math.sin(t * 12) * 0.45;
      targetRightArmZ = 0.55 + Math.sin(t * 12) * 0.3;
      targetHeadY = Math.sin(t * 4) * 0.15;
      mouthScaleY = 1.6;
      break;
    }
    case 'sit': { // v1.5 duduk di kursi kereta
      targetBodyY = -0.34;
      targetLeftLegX = -1.45; targetRightLegX = -1.45;
      targetLeftArmX = -0.35; targetRightArmX = -0.35;
      targetHeadY = Math.sin(t * 1.3) * 0.12;
      break;
    }
    case 'carry': { // tukang membawa papan
      const swing = Math.sin(t * 8) * 0.5;
      targetLeftLegX = swing; targetRightLegX = -swing;
      targetLeftArmX = -2.4; targetRightArmX = -2.4;
      targetBodyY = Math.abs(Math.sin(t * 8)) * 0.06;
      break;
    }
    case 'hammer': {
      targetRightArmX = -1.5 + Math.sin(t * 11) * 0.75;
      targetLeftArmX = -0.5;
      targetHeadX = 0.18;
      targetBodyY = Math.sin(t * 11) * 0.03;
      break;
    }
    case 'saw': {
      targetRightArmX = -0.9 + Math.sin(t * 7) * 0.45;
      targetLeftArmX = -0.9 - Math.sin(t * 7) * 0.2;
      targetHeadX = 0.22;
      break;
    }
    case 'paint': {
      targetRightArmX = -1.7 + Math.sin(t * 5) * 0.5;
      targetLeftArmX = -0.2;
      targetHeadX = -0.08;
      break;
    }
    case 'flag': { // Shin angkat bendera hijau
      targetRightArmX = -2.7 + Math.sin(t * 8) * 0.4;
      targetRightArmZ = 0.5;
      targetBodyY = Math.abs(Math.sin(t * 6)) * 0.08;
      mouthScaleY = 1.8;
      break;
    }
    case 'sweep': { // Shin menyapu confetti
      targetRightArmX = -0.8 + Math.sin(t * 6) * 0.5;
      targetLeftArmX = -0.8 - Math.sin(t * 6) * 0.5;
      targetHeadX = 0.3;
      break;
    }
    case 'point': { // Wulan tunjuk papan tujuan
      targetRightArmX = -1.55;
      targetLeftArmX = -0.4;
      targetHeadY = Math.sin(t * 3) * 0.1;
      mouthScaleY = 1.7;
      break;
    }
    case 'balloon': { // Wulan badut balon kereta
      targetRightArmX = -1.1 + Math.sin(t * 10) * 0.45;
      targetLeftArmX = -1.1 - Math.sin(t * 10) * 0.45;
      targetBodyY = Math.abs(Math.sin(t * 8)) * 0.14;
      mouthScaleY = 2.1;
      break;
    }
    case 'schedule': { // Inoo cap jadwal
      targetRightArmX = -1.2 + Math.sin(t * 9) * 0.55;
      targetLeftArmX = -0.85;
      targetHeadX = 0.2;
      break;
    }
    case 'whistle': { // Inoo tiup peluit
      targetRightArmX = -2.2;
      targetLeftArmX = -0.3;
      targetHeadX = -0.08;
      mouthScaleY = 0.5;
      break;
    }
    case 'lostfound': { // Inoo bawa koper raksasa
      targetRightArmX = 0.25;
      targetLeftArmX = -swingArm(t);
      targetBodyY = Math.abs(Math.sin(t * 5)) * 0.04;
      targetHeadX = 0.14;
      break;
    }
    case 'shake': { // Amel geleng + tunjuk papan lain (ramah)
      targetHeadY = Math.sin(t * 9) * 0.42;
      targetRightArmX = -1.5;
      targetLeftArmX = -0.3;
      mouthScaleY = 1.4;
      break;
    }
    case 'snack': { // v1.7 istirahat gorengan: tangan ke mulut bergantian, badan santai goyang
      targetRightArmX = -2.05 + Math.sin(t * 3.2) * 0.35;
      targetLeftArmX = -0.55 + Math.cos(t * 2.4) * 0.15;
      targetBodyY = Math.abs(Math.sin(t * 2.4)) * 0.05;
      targetHeadX = 0.08 + Math.sin(t * 3.2) * 0.06;
      targetHeadY = Math.sin(t * 1.6) * 0.12;
      mouthScaleY = 1 + Math.abs(Math.sin(t * 6.4)) * 1.3; // mengunyah
      break;
    }
    case 'dance': { // gift joget: badan goyang, tangan bergantian ke atas
      targetBodyY = Math.abs(Math.sin(t * 9)) * 0.16;
      targetLeftArmX = -2.4 + Math.sin(t * 9) * 0.7;
      targetRightArmX = -2.4 - Math.sin(t * 9) * 0.7;
      targetLeftLegX = Math.sin(t * 9) * 0.35;
      targetRightLegX = -Math.sin(t * 9) * 0.35;
      targetHeadY = Math.sin(t * 4.5) * 0.3;
      skirtSway = Math.sin(t * 9) * 0.12;
      mouthScaleY = 2.0;
      break;
    }
    case 'idle':
    default: {
      targetBodyY = Math.sin(t * 2.2) * 0.02;
      targetHeadY = Math.sin(t * 1.1) * 0.08;
      targetLeftArmX = Math.sin(t * 2.2) * 0.05;
      targetRightArmX = -Math.sin(t * 2.2) * 0.05;
      skirtSway = Math.sin(t * 2.2) * 0.025;
      break;
    }
  }

  if (charObj.props) {
    for (const [name, obj] of Object.entries(charObj.props)) obj.visible = charObj.state === name;
  }
  if (charObj.plank) charObj.plank.visible = charObj.state === 'carry';
  if (charObj.hammer) charObj.hammer.visible = charObj.state === 'hammer';
  const lerp = Math.min(1, dt * 12);
  charObj.bodyPivot.position.y += (targetBodyY - charObj.bodyPivot.position.y) * lerp;
  charObj.headPivot.rotation.x += (targetHeadX - charObj.headPivot.rotation.x) * lerp;
  charObj.headPivot.rotation.y += (targetHeadY - charObj.headPivot.rotation.y) * lerp;
  charObj.leftArmPivot.rotation.x += (targetLeftArmX - charObj.leftArmPivot.rotation.x) * lerp;
  charObj.rightArmPivot.rotation.x += (targetRightArmX - charObj.rightArmPivot.rotation.x) * lerp;
  charObj.leftLegPivot.rotation.x += (targetLeftLegX - charObj.leftLegPivot.rotation.x) * lerp;
  charObj.rightLegPivot.rotation.x += (targetRightLegX - charObj.rightLegPivot.rotation.x) * lerp;
  charObj.mouth.scale.y += (mouthScaleY - charObj.mouth.scale.y) * lerp;
  charObj.rightArmPivot.rotation.z += (targetRightArmZ - charObj.rightArmPivot.rotation.z) * lerp;
  if (charObj.skirt) {
    charObj.skirt.rotation.z += (skirtSway - charObj.skirt.rotation.z) * lerp;
    if (charObj.hem) charObj.hem.rotation.z = charObj.skirt.rotation.z;
  }
  if (charObj.blobShadow) {
    const lift = Math.max(0, charObj.bodyPivot.position.y);
    const stride = Math.abs(charObj.leftLegPivot.rotation.x - charObj.rightLegPivot.rotation.x);
    const sx = 1 + stride * 0.14 - Math.min(0.25, lift * 0.65);
    const sy = 1 - Math.min(0.22, lift * 0.55);
    charObj.blobShadow.scale.set(sx, sy, 1);
    if (charObj.blobShadow.material) {
      charObj.blobShadow.material.opacity = Math.max(0.14, 0.34 - lift * 0.5);
    }
  }
}
