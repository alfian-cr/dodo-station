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
    // Dasi kuning & badge nama Mas Dodo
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
    // Stempel tiket di tangan kanan Mas Dodo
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
    // Kumis ramah Mas Dodo + Topi Dinas Stasiun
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

/**
 * Menggerakkan animasi karakter berdasarkan state saat ini.
 */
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
}
