# SOBULJOU STATION: THE LIVE SIMULATOR

Game simulasi stasiun kereta 3D (Three.js) gaya TikTok LIVE. Penjaga loketnya Amel, stasiunnya bernama Sobuljou. Mulai dari tanah
kosong level 0 dengan modal Rp 0, layani komentar penumpang unik, ambil
keputusan lucu, dan bangun stasiun impian sampai era futuristik.

![Screenshot portrait](screenshots/portrait.png)
![Screenshot landscape](screenshots/landscape.png)


## Perubahan v1.4.0 — Nama Fantasi, Warga Sobuljou, Suara Amel

- **Nama tempat fantasi** sesuai desain final Shin, nyambung desa lembah
  Sobuljou: Bandung→Lembah Awan, Yogyakarta→Bukit Lonceng,
  Surabaya→Pelabuhan Langit, Bali→Danau Cermin, Turki→Kota Jamur,
  Jepang→Desa Salju Abadi, plus Hutan Pinus Biru, Air Terjun Pelangi,
  Sungai Bintang, Taman Kunang-Kunang, Kampung Pelangi, dan Puncak
  Bintang. `destinationId` stabil (mis. `lembah-awan`), id lama, level,
  dan harga tetap sama (save aman); komentar penonton yang menyebut nama
  kota lama tetap dikenali dan diarahkan ke padanan fantasinya.
- **Semua jawaban menyesuaikan**: permintaan penumpang, balasan terima/
  tolak, penjawab host, pengumuman, dan teks level kini menyebut Sobuljou
  dan penjaga loket Amel, bukan Stasiun Dodo/Mas Dodo.
- **Warga Sobuljou**: penumpang live yang sudah dilayani menetap di desa
  (bangku taman, taman bunga, jalan setapak, tepi sungai, pagar kayu,
  depan rumah desa, plaza) lengkap nameplate nama penonton dan sesekali
  melambai. Maksimal 12 tampil agar ringan (model penumpang dipakai ulang/
  pooling, tanpa bayangan tambahan); daftar warga tersimpan offline maks
  100 nama (username sama tidak dobel). Di pengaturan ada daftar warga
  dengan **Pin** (selalu tampil), hapus per warga, dan tombol
  **Hapus Warga Sobuljou** untuk reset; progres
  stasiun tidak ikut terhapus.
- **Suara Amel baru**: 101 frasa host diregenerasi lokal dengan
  ZONOS3-Mini memakai embedding suara perempuan bawaan repo (bukan clone
  suara Mas lagi, bukan ElevenLabs berbayar), EQ jernih + loudnorm -16
  LUFS. Nama penonton dinamis tetap fallback TTS id-ID perangkat.
- APK versionCode 5 / versionName 1.4, package dan keystore sama,
  menimpa v1.3.1/v1.2 tanpa uninstall, save lama aman.

## Perubahan v1.3.1 — Badge LIVE + Desa Lembah Sobuljou

- **Badge HUD menjadi "LIVE" saja** dengan titik merah berdenyut (sebelumnya
  "Mas Dodo LIVE"), sesuai komentar pengguna pada screenshot v1.3.
- **Lingkungan desa lembah** dari referensi Vinxi: gereja putih menara
  lancip sebagai landmark, rumah cokelat/putih beratap merah, sungai kecil
  mengalir, gunung bersalju, lereng hijau, pagar kayu, jalan setapak, dan
  pohon bulat. Adaptasi ringan HP kentang: low-poly flat-shading, geometri
  dan material bersama, instancing untuk pagar/pohon, tanpa bayangan
  dinamis di desa (jauh dari kamera).
- Karakter Amel, nama SOBULJOU, combo, suara host, dan save lama tidak
  berubah. APK versionCode 4 / versionName 1.3.1, package dan keystore sama,
  menimpa v1.3/v1.2 tanpa uninstall.

## Perubahan v1.3.0 — Amel Jaga Loket Sobuljou

- **Karakter utama memakai avatar Amel**: model 3D low-poly dari primitif
  Three.js — rambut hitam diikat ke belakang (cepol + helai samping),
  gaun hijau zaitun motif daun hitam-putih (tekstur prosedural canvas),
  ekspresi serius/fokus (alis berkerut), badge nama, stempel tiket tetap
  di tangan. Animasi idle, jalan (rok bergoyang), bicara, stempel, dan
  melambai (ketuk Amel di layar).
- **Nama stasiun SOBULJOU**: papan nama semua level (tanah kosong sampai
  galaksi), judul layar awal, dan label penjaga loket. Nama aplikasi di
  launcher Android menjadi **SOBULJOU**; package name tetap
  `com.example.mygame` dan keystore sama, jadi APK menimpa v1.2 tanpa
  uninstall dan save aman. Suara host Amel perempuan.
- **Tampilan APK sesuai genre**: ikon launcher (semua densitas + adaptif)
  menampilkan Amel gaun daun di depan papan SOBULJOU dan kereta merah di
  atas rel; splash portrait/landscape dengan komposisi yang sama.
  Aset di `assets/branding/`, dibuat `tools/make_branding.py`.
- **Combo Sobuljou**: melayani penumpang beruntun dalam 12 detik memberi
  bonus uang bertingkat mulai combo x3 (+10%, maks +50%) dengan toast
  🔥 Combo dan Amel melambai di combo x5. Combo tidak disimpan, format
  save lama tidak berubah.
- **Polish HDR**: exposure 1,22 dan bayangan 2048px di kualitas tinggi.

## Cara main

- **Android:** download APK dari halaman
  [Releases](https://github.com/alfian-cr/dodo-station/releases), lalu install.
- **Browser:** jalankan server lokal lalu buka alamatnya:

  ```bash
  npm install
  npm start
  ```

  Atau sajikan folder ini dengan static server apa pun, misalnya
  `python3 -m http.server 8000`, lalu buka `http://localhost:8000`.

Di dalam game: ketuk **MULAI JAGA LOKET**, layani penumpang yang datang,
ketuk bel loket, koin melayang, atau kereta untuk interaksi 3D, kumpulkan
uang, lalu naikkan level stasiunmu.

## Perubahan v1.2.0 — Suara Host (sejarah)

Suara host sebelumnya hilang karena setting TTS bawaan mati (`tts: false`)
dan jalur ElevenLabs/Gemini butuh backend + API key yang tidak ada di APK.

- **101 frasa host direkam clone suara Mas sendiri** (ZONOS3-Mini lokal,
  EQ jernih + loudnorm -16 LUFS) sebagai file `assets/voice/*.mp3` tertanam
  di aplikasi — jalan offline: sapaan, balasan terima/tolak tiket semua
  destinasi, naik level, terima kasih gift, pengumuman, misi, dan jawaban
  pertanyaan penonton.
- **Penjawab lokal Bahasa Indonesia** (`src/audio/hostBrain.js`): paham
  pertanyaan harga tiket, jadwal, gift, level, uang, misi, pujian, sapaan,
  dan konteks stasiun; jawaban tampil di chat dan disuarakan clone Mas.
  Kalimat dinamis (nama/nominal) memakai fallback TTS id-ID Android/browser.
  Gemini tetap opsional hanya dengan API key pengguna sendiri.
- Setting suara default ON; save lama dimigrasi sekali agar suara kembali.
- APK v1.2 ditandatangani keystore yang sama dengan v1.1, bisa langsung
  menimpa instalasi lama tanpa uninstall (save aman).

## Perubahan versi HDR (v1.1.0)

Pengembangan dari APK awal, fokus tampilan lebih proporsional dan model
karakter lebih HDR:

- **Proporsi karakter** diperbaiki: tinggi ±1,74 unit (sebelumnya ±1,94
  berkepala besar), kepala 0,46, kaki lebih panjang, sol sepatu persis
  menyentuh tanah, skala masuk akal terhadap loket, papan stasiun, dan kereta.
- **Kamera adaptif:** FOV portrait 40°, landscape 32°, posisi lebih dekat,
  target setinggi karakter. Canvas resize menjaga aspect ratio tanpa distorsi.
- **HUD responsif:** `100dvh`, safe-area atas/bawah, panel chat dibatasi di
  layar kecil dan landscape pendek, tombol minimal 44px.
- **Render HDR:** ACES filmic tone mapping, exposure 1,18, output sRGB,
  antialias, bayangan lembut PCFSoft.
- **Pencahayaan 3 titik:** matahari hangat, hemisphere langit/rumput,
  rim light biru, dan fill light hangat supaya wajah tidak gelap.
- **Detail karakter baru:** hidung, telinga, alis, pipi merona, kerah putih,
  sabuk + gesper emas, kancing; topi dinas, rambut, hijab, dan kacamata
  disesuaikan ke kepala baru.
- **Offline:** Three.js dibundle lokal di `vendor/`, game tidak lagi
  bergantung CDN. Ukuran APK turun dari 11 MB menjadi 5 MB.
- Gameplay dan format save tidak diubah.

## Cara build APK (Capacitor)

Sumber web di repo ini adalah isi folder `www`/`public` aplikasi Capacitor.

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "DODO STATION" com.dodostation.game --web-dir=.
npx cap add android
npx cap sync android
npx cap open android
```

Lalu build APK dari Android Studio (Build > Build APK), atau lewat Gradle:

```bash
cd android
./gradlew assembleDebug
```

APK hasil ada di `android/app/build/outputs/apk/debug/`.

## Catatan install

APK di Release ditandatangani kunci debug baru, berbeda dari APK lama.
**Uninstall dulu game lama** sebelum install versi ini, kalau tidak Android
akan menolak karena tanda tangan berbeda. Data save lama kemungkinan ikut
hilang saat uninstall.


## Perubahan v1.4.1 — Perbaikan temuan verifikasi Shin
- Framing portrait: kamera mundur/FOV 46, Amel di depan-samping loket,
  chat bisa ciut (portrait mulai ciut), menara gereja utuh, gunung salju
  terlihat, sungai lebih lebar dengan arus bergelombang.
- Papan level 6 jadi nama fantasi; request Desa Salju Abadi/Hutan Pinus
  Biru tidak tertukar lagi.
- Profil suara `amel`, fallback TTS perempuan id-ID.
- Suara Amel diregenerasi ArboTTS Nina v3 (Apache-2.0, perempuan
  Bahasa Indonesia; AmericanFemale terdengar Inggris), loudnorm -16 LUFS.
  Belum final sebelum lolos dengar pemilik.
- Build release debuggable=false, ikon adaptif safe zone 66%,
  server/tests/file pengembangan dikeluarkan dari APK.
  usesCleartextTraffic tetap true untuk WS lokal 127.0.0.1 LIVE.
