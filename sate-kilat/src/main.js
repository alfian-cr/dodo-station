// YONO BAKUL SATE — simulator jualan sate, bukan live.
// Yono jaga gerobak, yang beli orang-orang kampung Sobuljou.
// Grafis/karakter sama seperti SOBULJOU (Three.js low-poly + characterBuilder).
import * as THREE from 'three';
import { createYonoCharacter, createPassengerCharacter, createOfficerCharacter, updateCharacterAnimation } from './characterBuilder.js';

const $ = (s) => document.querySelector(s);
const fmt = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID');
const BUMBU = { kecap: '🟤 Kecap', pedas: '🌶️ Pedas', kacang: '🥜 Kacang' };
// Orang-orang kampung Sobuljou yang beli sate Yono
const WARGA = ['Bu RT Sari','Pak Kades Haji Udin','Mbah Wiryo','Bu Guru Ani','Pak Tani Slamet','Neng Rina','Kang Dedi','Bu Warung Imah','Pak Hansip Jono','Mbak Tini','Mas Budi Ojek','Bu Bidan Lestari','Pak Guru Darma','Nyai Rohimah','Kang Asep','Dek Putri'];
const SAVE_KEY = 'sobuljou-sate-kilat-v1';

const state = {
  started: false, money: 20000, level: 1, served: 0, servedThisLevel: 0,
  plate: 0, bumbu: 'kecap', combo: 0, stock: 30, priceAdjust: 0, dayT: 0.32,
  upgrades: { grill: 0, fan: 0, cart: 0, price: 0 },
  customers: [], slots: [], spawnTimer: 0,
};
try {
  const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
  if (s) Object.assign(state, s, { started: false, customers: [], slots: [], plate: 0, combo: 0, spawnTimer: 0 });
} catch (e) { /* abaikan */ }
function save() {
  const { money, level, served, servedThisLevel, upgrades, stock, priceAdjust } = state;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ money, level, served, servedThisLevel, upgrades, stock, priceAdjust })); } catch (e) {}
}
const grillSize = () => 6 + state.upgrades.grill * 2;
const cookTime = () => Math.max(2.2, 4.2 - state.upgrades.fan * 0.5); // detik sampai emas
const patienceMax = () => Math.max(16, 34 + state.upgrades.cart * 7 - state.priceAdjust / 250);
const pricePerSkewer = () => Math.max(1000, 2000 + state.upgrades.price * 500 + state.priceAdjust);
const targetLevel = () => 6 + state.level * 2;

// ---------- Audio sederhana ----------
let AC = null;
function beep(freq, dur = 0.12, type = 'sine', vol = 0.15) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
  } catch (e) {}
}
const snd = {
  put: () => beep(220, 0.15, 'triangle'),
  golden: () => { beep(880, 0.1); setTimeout(() => beep(1320, 0.12), 70); },
  serve: () => { [660, 880, 1100].forEach((f, i) => setTimeout(() => beep(f, 0.12), i * 80)); },
  angry: () => beep(160, 0.3, 'sawtooth', 0.08),
  burnt: () => beep(110, 0.25, 'square', 0.06),
};

// ---------- Scene 3D (gaya SOBULJOU) ----------
const container = $('#canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
container.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 30, 70);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
function layout() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h); camera.aspect = w / h;
  const portrait = h > w;
  camera.position.set(0, portrait ? 5.4 : 4.6, portrait ? 11.8 : 10.5);
  camera.lookAt(0, 1.1, 0); camera.updateProjectionMatrix();
}
addEventListener('resize', layout); layout();

scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x4d7c0f, 1.15));
const sun = new THREE.DirectionalLight(0xfff2cc, 2.2);
sun.position.set(8, 14, 6); sun.castShadow = true;
sun.shadow.camera.left = -12; sun.shadow.camera.right = 12;
sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -12;
scene.add(sun);

const mat = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r, envMapIntensity: 0.65 });
function box(w, h, d, c, x, y, z, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
// Tanah kampung + jalan
const ground = new THREE.Mesh(new THREE.CircleGeometry(34, 40), mat(0x65a30d, 1));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
box(4.4, 0.04, 26, 0xd6c39a, 0, 0.02, 4); // jalan tanah depan gerobak
// Gunung + rumah kampung + pohon (latar desa lembah Sobuljou)
[[-16, -20, 9], [14, -22, 11], [0, -27, 13]].forEach(([x, z, s]) => {
  const m = new THREE.Mesh(new THREE.ConeGeometry(s * 0.7, s, 7), mat(0x4d7c0f, 1));
  m.position.set(x, s / 2 - 0.5, z); scene.add(m);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(s * 0.24, s * 0.32, 7), mat(0xffffff, 0.9));
  cap.position.set(x, s - 0.5 - s * 0.14, z); scene.add(cap);
});
function house(x, z, wall, roof) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  box(2.2, 1.6, 1.8, wall, 0, 0.8, 0, g);
  const r = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.1, 4), mat(roof));
  r.position.y = 2.15; r.rotation.y = Math.PI / 4; r.castShadow = true; g.add(r);
  box(0.5, 0.9, 0.06, 0x451a03, 0, 0.45, 0.93, g);
  return g;
}
house(-6.5, -5, 0xfef3c7, 0xb91c1c); house(6.8, -5.5, 0xffffff, 0x92400e);
house(-8.5, -1, 0xfde68a, 0x7c2d12); house(8.8, -0.5, 0xe0f2fe, 0x991b1b);
// Gereja putih kecil ciri desa Sobuljou
(() => { const g = house(0, -9, 0xffffff, 0x991b1b); box(0.7, 2.6, 0.7, 0xffffff, 0, 2.4, 0, g);
  const sp = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.4, 4), mat(0x991b1b));
  sp.position.y = 4.4; sp.rotation.y = Math.PI / 4; g.add(sp); })();
function tree(x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.1, 7), mat(0x713f12));
  trunk.position.y = 0.55; trunk.castShadow = true; g.add(trunk);
  [[0, 1.7, 0, 0.85], [0.45, 1.35, 0.2, 0.6], [-0.45, 1.4, -0.15, 0.62]].forEach(([a, b, c, r]) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat(0x16a34a, 0.95));
    leaf.position.set(a, b, c); leaf.castShadow = true; g.add(leaf);
  });
}
tree(-4.6, -2.5, 1.2); tree(4.8, -2.2, 1.05); tree(-6, 2.5, 0.9); tree(6.2, 2.8, 1.15); tree(3.4, -6, 1.3);

// ---------- Gerobak sate Yono ----------
const cart = new THREE.Group(); cart.position.set(0, 0, -0.6); scene.add(cart);
box(3.4, 0.18, 1.5, 0x92400e, 0, 1.02, 0, cart);            // meja gerobak
box(3.2, 0.85, 1.3, 0x16a34a, 0, 0.55, 0, cart);            // badan gerobak hijau
box(3.3, 0.34, 0.06, 0xfef3c7, 0, 0.62, 0.68, cart);        // papan nama depan
[-1.35, 1.35].forEach((x) => {
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 18), mat(0x292524));
  wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.42, 0); wheel.castShadow = true; cart.add(wheel);
  box(0.09, 2.5, 0.09, 0x713f12, x, 2.2, -0.6, cart);       // tiang atap
  box(0.09, 2.5, 0.09, 0x713f12, x, 2.2, 0.6, cart);
});
const roof = box(3.9, 0.1, 2.1, 0xdc2626, 0, 3.5, 0, cart); roof.rotation.z = 0.03;
box(3.9, 0.16, 0.08, 0xfacc15, 0, 3.38, 1.02, cart);        // lis atap kuning
// Panggangan arang menyala
const grillBox = box(2.5, 0.22, 0.85, 0x44403c, 0, 1.22, 0.28, cart);
const coals = [];
for (let i = 0; i < 22; i++) {
  const c = new THREE.Mesh(new THREE.SphereGeometry(0.07 + Math.random() * 0.05, 7, 6),
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, emissive: 0xea580c, emissiveIntensity: 1.4, roughness: 1 }));
  c.position.set(-1.1 + Math.random() * 2.2, 1.35, 0.28 + (Math.random() - 0.5) * 0.6);
  cart.add(c); coals.push(c);
}
// Tusuk sate 3D di panggangan (maks 10 slot)
const skewerMeshes = [];
for (let i = 0; i < 10; i++) {
  const g = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.85, 5), mat(0xd6a35c));
  stick.rotation.x = Math.PI / 2; g.add(stick);
  const meatMat = new THREE.MeshStandardMaterial({ color: 0xf2b8a0, roughness: 0.7 });
  for (let j = 0; j < 4; j++) {
    const meat = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.15), meatMat);
    meat.position.set(0, 0.02, -0.24 + j * 0.16); meat.castShadow = true; g.add(meat);
  }
  g.position.set(-1.08 + i * 0.24, 1.46, 0.28);
  g.visible = false; cart.add(g);
  skewerMeshes.push({ group: g, meatMat });
}
// Asap panggangan
const smokes = [];
for (let i = 0; i < 16; i++) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
  s.position.set((Math.random() - 0.5) * 2, 1.6 + Math.random() * 1.6, -0.3);
  scene.add(s); smokes.push(s);
}
// Lampu gantung gerobak
[-1.2, 0, 1.2].forEach((x) => {
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 2 }));
  bulb.position.set(x, 3.2, 0.95); cart.add(bulb);
});

// Papan nama warung + pagar kayu + lampu jalan + bangku pelanggan
(() => {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 160;
  const g = cv.getContext('2d');
  g.fillStyle = '#fef3c7'; g.fillRect(0,0,1024,160);
  g.strokeStyle = '#b91c1c'; g.lineWidth = 14; g.strokeRect(8,8,1008,144);
  g.fillStyle = '#b91c1c'; g.font = '900 84px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('🍢 YONO BAKUL SATE 🍢', 512, 84);
  const tex = new THREE.CanvasTexture(cv);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.55),
    new THREE.MeshBasicMaterial({ map: tex }));
  sign.position.set(0, 3.02, 1.06); cart.add(sign);
})();
for (let x = -7; x <= 7; x += 1.4) { if (Math.abs(x) < 2.6) continue; box(0.09, 0.75, 0.09, 0x92400e, x, 0.37, 4.6); }
box(14.5, 0.09, 0.06, 0xb45309, 0, 0.62, 4.6);
window.__streetLamps = [];
[-4.2, 4.2].forEach((x) => {
  box(0.09, 2.7, 0.09, 0x44403c, x, 1.35, 3.4);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 0.25 }));
  lamp.position.set(x, 2.82, 3.4); scene.add(lamp); window.__streetLamps.push(lamp);
});
[[-3.3, 1.6], [3.3, 1.6]].forEach(([x, z]) => {
  box(1.5, 0.09, 0.55, 0x92400e, x, 0.5, z);
  box(0.09, 0.5, 0.09, 0x713f12, x - 0.6, 0.25, z); box(0.09, 0.5, 0.09, 0x713f12, x + 0.6, 0.25, z);
});
for (let i = 0; i < 26; i++) {
  const bush = new THREE.Mesh(new THREE.SphereGeometry(0.22 + Math.random() * 0.25, 8, 7), mat(0x15803d, 1));
  const a = Math.random() * Math.PI * 2, r = 5.5 + Math.random() * 6;
  bush.position.set(Math.cos(a) * r, 0.22, Math.sin(a) * r - 1);
  bush.castShadow = true; scene.add(bush);
}
// Yono penjaga gerobak + petugas lingkaran bantu-bantu di samping
const yono = createYonoCharacter();
yono.root.position.set(0, 0, -1.8); yono.root.scale.setScalar(1.18); yono.state = 'idle'; scene.add(yono.root);
const helpers = ['shin', 'wulan', 'inoo'].map((role, i) => {
  const h = createOfficerCharacter(role);
  h.root.position.set([-3.1, 3.1, 4.0][i], 0, [-2.2, -2.2, -3.4][i]); h.root.scale.setScalar(0.92);
  h.root.rotation.y = [0.5, -0.5, -0.7][i]; h.state = 'idle'; scene.add(h.root);
  return h;
});

// ---------- Gameplay ----------
const custSpots = [-1.9, 0, 1.9];
let toastTimer = null;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.style.opacity = 0, 1900);
}
function refreshHUD() {
  $('#pill-money').textContent = '💰 ' + fmt(state.money);
  $('#pill-level').textContent = '⭐ Lv.' + state.level;
  $('#pill-target').textContent = `🎯 ${state.servedThisLevel}/${targetLevel()}`;
  const st=$('#pill-stock'); if(st) st.textContent='🥩 Stok '+state.stock;
  const ck=$('#pill-clock'); if(ck) ck.textContent = dayLabel();
  $('#plate-label').textContent = `🍽️ Piring: ${state.plate} tusuk ${BUMBU[state.bumbu]}`;
  document.querySelectorAll('.bumbu').forEach((b) => b.classList.toggle('active', b.dataset.bumbu === state.bumbu));
}
function buildGrillUI() {
  const grill = $('#grill'); grill.innerHTML = '';
  state.slots = Array.from({ length: grillSize() }, (_, i) => state.slots[i] || null);
  state.slots.forEach((_, i) => {
    const b = document.createElement('button');
    b.className = 'slot'; b.dataset.i = i;
    b.innerHTML = '<div class="skewer">🍢</div><div class="st">kosong</div><div class="bar"><i style="width:0%"></i></div>';
    b.onclick = () => tapSlot(i);
    grill.appendChild(b);
  });
}
function tapSlot(i) {
  if (!state.started) return;
  const slot = state.slots[i];
  if (!slot) {
    if (state.stock <= 0) { toast('🥩 Stok daging habis! Belanja dulu di Upgrade'); snd.angry(); return; }
    state.stock--;
    state.slots[i] = { t: 0 };
    snd.put(); yono.state = 'wave'; setTimeout(() => yono.state = 'idle', 700);
  } else {
    const p = slot.t / cookTime();
    if (p >= 1 && p < 1.55) { state.plate++; toast('✨ Sate emas masuk piring!'); snd.golden(); }
    else if (p >= 1.55) { toast('😖 Gosong, dibuang.'); snd.burnt(); state.combo = 0; }
    else { toast('Masih mentah, tunggu emasnya!'); return; }
    state.slots[i] = null;
  }
  refreshHUD(); save();
}
function spawnCustomer() {
  const used = state.customers.map((c) => c.spot);
  const spot = custSpots.findIndex((_, i) => !used.includes(i));
  if (spot < 0) return;
  const name = WARGA[Math.floor(Math.random() * WARGA.length)];
  const count = [3, 5, 5, 8, 10][Math.floor(Math.random() * Math.min(5, 2 + state.level))];
  const bumbu = Object.keys(BUMBU)[Math.floor(Math.random() * (state.level >= 2 ? 3 : 2))];
  const char = createPassengerCharacter();
  char.root.position.set(custSpots[spot] + (Math.random() > 0.5 ? 7 : -7), 0, 2.6);
  char.root.rotation.y = Math.PI; char.state = 'walk'; scene.add(char.root);
  const el = document.createElement('button');
  el.className = 'cust';
  el.innerHTML = `<div class="name">${name}</div><div class="order">🍢×${count}</div><div>${BUMBU[bumbu]}</div><div class="patience"><i style="width:100%"></i></div><div class="serve"></div>`;
  const cust = { name, count, bumbu, spot, char, el, patience: patienceMax(), arrived: false, leaving: false };
  el.onclick = () => serve(cust);
  $('#customers').appendChild(el);
  state.customers.push(cust);
}
function removeCustomer(cust, happy) {
  cust.leaving = true; cust.char.state = happy ? 'wave' : 'sad';
  cust.el.remove();
  setTimeout(() => { cust.char.state = 'walk'; }, 600);
}
function serve(cust) {
  if (!state.started || cust.leaving) return;
  if (state.plate < cust.count) { toast(`${cust.name} pesan ${cust.count} tusuk, piring baru ${state.plate}`); return; }
  if (state.bumbu !== cust.bumbu) { toast(`Bumbunya salah! ${cust.name} mau ${BUMBU[cust.bumbu]}`); snd.angry(); return; }
  state.plate -= cust.count;
  const tip = Math.round((cust.patience / patienceMax()) * 3000) + state.combo * 500;
  const pay = cust.count * pricePerSkewer() + tip;
  state.money += pay; state.combo++; state.served++; state.servedThisLevel++;
  snd.serve(); toast(`💰 ${cust.name} bayar ${fmt(pay)}${tip > 0 ? ' (tip ' + fmt(tip) + ')' : ''}`);
  yono.state = 'wave'; setTimeout(() => yono.state = 'idle', 900);
  removeCustomer(cust, true);
  if (state.servedThisLevel >= targetLevel()) levelUp();
  refreshHUD(); save();
}
function levelUp() {
  state.level++; state.servedThisLevel = 0;
  const bonus = 10000 * state.level; state.money += bonus;
  $('#levelup-title').textContent = `⭐ Level ${state.level}!`;
  $('#levelup-text').textContent = `Gerobak Yono makin laris di kampung! Bonus ${fmt(bonus)}. Orang kampung pesan makin banyak, jangan sampai gosong ya.`;
  $('#levelup').classList.remove('hidden');
  snd.serve();
}
$('#btn-levelup-ok').onclick = () => $('#levelup').classList.add('hidden');
document.querySelectorAll('.bumbu').forEach((b) => b.onclick = () => { state.bumbu = b.dataset.bumbu; refreshHUD(); });

// ---------- Upgrade ----------
const UPGRADES = [
  { key: 'grill', icon: '🔥', name: 'Panggangan Lebih Lebar', desc: '+2 slot sate', base: 25000, max: 2 },
  { key: 'fan', icon: '🪭', name: 'Kipas Yono Makin Kencang', desc: 'Sate lebih cepat emas', base: 20000, max: 4 },
  { key: 'cart', icon: '🛺', name: 'Gerobak Makin Nyaman', desc: 'Warga lebih sabar menunggu', base: 18000, max: 4 },
  { key: 'price', icon: '💸', name: 'Harga Naik', desc: '+Rp500 per tusuk', base: 30000, max: 5 },
];
function renderShop() {
  const list = $('#shop-list'); list.innerHTML = '';
  const mkRow = (html, btnText, disabled, fn) => {
    const div = document.createElement('div'); div.className = 'shop-item';
    div.innerHTML = `<div>${html}</div>`;
    const btn = document.createElement('button'); btn.textContent = btnText; btn.disabled = disabled;
    btn.onclick = fn; div.appendChild(btn); list.appendChild(div);
  };
  mkRow(`<b>🥩 Belanja Stok Daging</b><small>Stok sekarang ${state.stock} tusuk • +20 tusuk</small>`,
    fmt(16000), state.money < 16000,
    () => { state.money -= 16000; state.stock += 20; snd.serve(); toast('🥩 Stok +20 tusuk'); renderShop(); refreshHUD(); save(); });
  mkRow(`<b>🏷️ Harga Jual</b><small>${fmt(pricePerSkewer())} per tusuk • harga tinggi = tip lebih kecil, warga kurang sabar</small>`,
    '− Rp500', state.priceAdjust <= -1000,
    () => { state.priceAdjust -= 500; renderShop(); refreshHUD(); save(); });
  mkRow(`<b>🏷️ Naikkan Harga</b><small>Sekarang ${fmt(pricePerSkewer())} per tusuk</small>`,
    '+ Rp500', state.priceAdjust >= 3000,
    () => { state.priceAdjust += 500; renderShop(); refreshHUD(); save(); });
  UPGRADES.forEach((u) => {
    const lv = state.upgrades[u.key];
    const cost = u.base * (lv + 1);
    const div = document.createElement('div'); div.className = 'shop-item';
    div.innerHTML = `<div><b>${u.icon} ${u.name} ${lv ? 'Lv.' + lv : ''}</b><small>${u.desc}</small></div>`;
    const btn = document.createElement('button');
    btn.textContent = lv >= u.max ? 'MAX' : fmt(cost);
    btn.disabled = lv >= u.max || state.money < cost;
    btn.onclick = () => {
      state.money -= cost; state.upgrades[u.key]++;
      if (u.key === 'grill') buildGrillUI();
      snd.serve(); toast(`${u.icon} ${u.name} naik!`); renderShop(); refreshHUD(); save();
    };
    div.appendChild(btn); list.appendChild(div);
  });
}
$('#btn-shop').onclick = () => { renderShop(); $('#shop').classList.remove('hidden'); };
$('#btn-close-shop').onclick = () => $('#shop').classList.add('hidden');

// ---------- Mulai ----------
if (state.served > 0 || state.level > 1) {
  const ci = $('#continue-info');
  ci.textContent = `Progres tersimpan: Lv.${state.level} • ${fmt(state.money)} • ${state.served} warga terlayani`;
  ci.classList.remove('hidden');
}
$('#btn-start').onclick = () => {
  state.started = true;
  $('#start-overlay').classList.add('hidden');
  $('#hud').classList.remove('hidden');
  buildGrillUI(); refreshHUD();
  spawnCustomer(); setTimeout(spawnCustomer, 1500); setTimeout(spawnCustomer, 3200);
  toast('🍢 Yono siap! Warga kampung mulai datang');
  snd.serve();
};

// ---------- Loop ----------
function dayLabel(){ const t=state.dayT%1; return t<0.22?'🌅 Pagi':t<0.45?'☀️ Siang':t<0.58?'🌇 Senja':'🌙 Malam'; }
const SKY = [[0,0x1e3a5f],[0.18,0xfda4af],[0.3,0x87ceeb],[0.48,0x7dd3fc],[0.58,0xfb923c],[0.68,0x1e293b],[1,0x1e3a5f]];
function skyColor(t){
  for(let i=0;i<SKY.length-1;i++){ const [t0,c0]=SKY[i],[t1,c1]=SKY[i+1];
    if(t>=t0&&t<=t1){ return new THREE.Color(c0).lerp(new THREE.Color(c1),(t-t0)/Math.max(0.001,t1-t0)); } }
  return new THREE.Color(0x87ceeb);
}
const clock = new THREE.Clock();
let elapsed = 0;
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05); elapsed += dt;
  // Arang berdenyut + asap naik
  coals.forEach((c, i) => c.material.emissiveIntensity = 1.1 + Math.sin(elapsed * 6 + i) * 0.55);
  smokes.forEach((s, i) => {
    s.position.y += dt * 0.55; s.position.x += Math.sin(elapsed + i) * dt * 0.25;
    s.material.opacity = Math.max(0, 0.35 - (s.position.y - 1.6) * 0.18);
    if (s.position.y > 3.6) { s.position.y = 1.6; s.position.x = (Math.random() - 0.5) * 2; }
  });
  updateCharacterAnimation(yono, dt, elapsed);
  helpers.forEach((h) => updateCharacterAnimation(h, dt, elapsed));

  if (state.started) {
    // Slot panggangan
    document.querySelectorAll('.slot').forEach((el, i) => {
      const slot = state.slots[i];
      const mesh = skewerMeshes[i];
      if (!slot) {
        el.className = 'slot'; el.querySelector('.st').textContent = 'kosong';
        el.querySelector('.bar i').style.width = '0%';
        if (mesh) mesh.group.visible = false;
        return;
      }
      slot.t += dt;
      const p = slot.t / cookTime();
      const stage = p < 1 ? 'cooking' : p < 1.55 ? 'golden' : 'burnt';
      if (stage === 'golden' && !slot.dinged) { slot.dinged = true; snd.golden(); }
      el.className = 'slot ' + stage;
      el.querySelector('.st').textContent = stage === 'cooking' ? 'memanggang…' : stage === 'golden' ? '✨ EMAS! angkat' : '😖 gosong';
      el.querySelector('.bar i').style.width = Math.min(100, p * 100) + '%';
      el.querySelector('.bar i').style.background = stage === 'golden' ? '#facc15' : stage === 'burnt' ? '#dc2626' : '#f59e0b';
      if (mesh) {
        mesh.group.visible = true;
        mesh.meatMat.color.set(stage === 'cooking' ? 0xe08a5a : stage === 'golden' ? 0xb45309 : 0x292524);
        mesh.group.rotation.z = Math.sin(elapsed * 3 + i) * 0.04;
      }
    });
    // Pelanggan warga kampung
    state.spawnTimer -= dt;
    if (state.customers.filter((c) => !c.leaving).length < 3 && state.spawnTimer <= 0) {
      spawnCustomer(); state.spawnTimer = Math.max(2.5, 6 - state.level * 0.4);
    }
    state.customers = state.customers.filter((cust) => {
      const targetX = custSpots[cust.spot];
      if (!cust.arrived) {
        const dx = targetX - cust.char.root.position.x;
        cust.char.root.position.x += Math.sign(dx) * dt * 2.2;
        cust.char.root.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
        if (Math.abs(dx) < 0.15) { cust.arrived = true; cust.char.state = 'idle'; cust.char.root.rotation.y = Math.PI; }
      } else if (cust.leaving) {
        cust.char.root.position.x += dt * 2.6;
        cust.char.root.rotation.y = Math.PI / 2;
        if (cust.char.root.position.x > 9) { scene.remove(cust.char.root); return false; }
      } else {
        cust.patience -= dt;
        const ratio = Math.max(0, cust.patience / patienceMax());
        cust.el.querySelector('.patience i').style.width = ratio * 100 + '%';
        cust.el.querySelector('.patience i').style.background = ratio > 0.45 ? '#22c55e' : ratio > 0.2 ? '#f59e0b' : '#dc2626';
        const canServe = state.plate >= cust.count && state.bumbu === cust.bumbu;
        cust.el.classList.toggle('ready', canServe);
        cust.el.classList.toggle('angry', ratio <= 0.2);
        cust.el.querySelector('.serve').textContent = canServe ? '👆 ketuk buat sajikan!' : '';
        if (cust.patience <= 0) {
          toast(`😤 ${cust.name} pergi, kelamaan nunggu!`);
          snd.angry(); state.combo = 0; removeCustomer(cust, false);
        }
      }
      updateCharacterAnimation(cust.char, dt, elapsed);
      return true;
    });
  }
  // Siklus siang-malam lingkungan kampung (2 menit sehari)
  state.dayT = (state.dayT + dt / 120) % 1;
  const sky = skyColor(state.dayT);
  scene.background.copy(sky); scene.fog.color.copy(sky);
  const dayAmt = Math.max(0.12, Math.sin(Math.min(1, Math.max(0, (state.dayT - 0.15) / 0.5)) * Math.PI));
  sun.intensity = 0.35 + dayAmt * 1.9;
  sun.position.x = -10 + state.dayT * 20;
  (window.__streetLamps || []).forEach((l) => l.material.emissiveIntensity = dayAmt < 0.45 ? 2.4 : 0.25);
  if (state.started && Math.floor(elapsed * 2) !== Math.floor((elapsed - dt) * 2)) refreshHUD();
  renderer.render(scene, camera);
}
tick();
// Hook tes otomatis
window.__sate = { state, tapSlot, serve, spawnCustomer };
