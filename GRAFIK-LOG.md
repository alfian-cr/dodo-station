Mulai upgrade grafik dari v2.3.0 (Tanggal: 2026-12-30)
Branch: grafik-antigravity-v230
File diubah: src/game/GameEngine.js, src/scene/v2Graphics.js, src/scene/stationBuilder.js, src/scene/characterBuilder.js
P1 (13fbdeb): ACES tone mapping, exposure 1.08, fog 0.0095, hemi/sun/rim/fill, bayangan lembut.
P2 (be6a91f): Tekstur PBR canvas <=256px bersama (map+bump+roughness) tanah/aspal/paving/ballast.
P3 (af65f04): Vegetasi alpha-card instanced (rumput, semak, bunga, daun berlapis) + angin GPU.
P4 (e0ffb14): Genteng/talang loket, rel baja mengkilap, bogie/roda kereta, angkot kuning + pelat/spion/velg.
P5 (819b099): Petugas perempuan (rambut/rok/bulu mata), name-tag MANG, bayangan kontak dinamis.
P6 (352791b): Preset low/med/high, auto-quality FPS <24, instancing 59 bantalan rel (-58 draw call).
Batas jujur: gaya semi-realistis; node_modules tidak ada (test ws dilewati, screenshot dilewati), FPS Oppo A78 5G asli belum terukur.
