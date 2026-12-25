#!/usr/bin/env python3
"""Patch APK YONO BAKUL SATE: package terpisah com.yono.bakulsate (panjang sama
dengan com.example.mygame, jadi tidak menimpa SOBULJOU utama), label
'Yono Bakul Sate', versionCode 1, debuggable=false. Kelas MainActivity tetap
com.example.mygame.MainActivity sesuai dex basis."""
import struct, sys, pathlib
root = pathlib.Path(sys.argv[1])
OLD_PKG, NEW_PKG = 'com.example.mygame', 'com.yono.bakulsate'
assert len(OLD_PKG) == len(NEW_PKG)

# --- resources.arsc label My Game -> Yono Bakul Sate ---
p = root / "resources.arsc"; d = bytearray(p.read_bytes())
idx = d.find(b"\x07\x07My Game\x00")
if idx >= 0:
    label = b"Yono Bakul Sate"
    pool_off = 12
    typ, hs, pool_size = struct.unpack_from('<HHI', d, pool_off)
    string_count, = struct.unpack_from('<I', d, pool_off + 8)
    strings_start, = struct.unpack_from('<I', d, pool_off + 20)
    rel = idx - (pool_off + strings_start)
    entry = bytes([len(label), len(label)]) + label + b"\x00"
    entry += b"\x00" * (((10 - len(entry)) % 4) + 4)  # delta kelipatan 4 agar tabel resource tetap sejajar
    old_len = 10
    delta = len(entry) - old_len
    new = bytearray(d[:idx] + entry + d[idx + old_len:])
    for i in range(string_count):
        o_off = pool_off + hs + i * 4
        o, = struct.unpack_from('<I', new, o_off)
        if o > rel:
            struct.pack_into('<I', new, o_off, o + delta)
    struct.pack_into('<I', new, pool_off + 4, pool_size + delta)
    table_size, = struct.unpack_from('<I', d, 4)
    struct.pack_into('<I', new, 4, table_size + delta)
    p.write_bytes(new)
    print("arsc label -> Yono Bakul Sate, delta", delta)

# --- AndroidManifest string pool: package + authorities, versionCode, debuggable ---
p = root / "AndroidManifest.xml"; d = bytearray(p.read_bytes())
off = 8; strings = []
while off < len(d):
    typ, hs, sz = struct.unpack_from('<HHI', d, off)
    if sz <= 0: break
    if typ == 0x0001:
        count, = struct.unpack_from('<I', d, off + 8)
        sstart, = struct.unpack_from('<I', d, off + 20)
        for i in range(count):
            o, = struct.unpack_from('<I', d, off + hs + i * 4)
            pos = off + sstart + o
            ln, = struct.unpack_from('<H', d, pos)
            val = d[pos + 2:pos + 2 + ln * 2].decode('utf-16-le', 'replace')
            strings.append(val)
            new_val = None
            if val == OLD_PKG:
                new_val = NEW_PKG
            elif val.startswith(OLD_PKG + '.fileprovider') or val.startswith(OLD_PKG + '.androidx-startup'):
                new_val = NEW_PKG + val[len(OLD_PKG):]
            if new_val:
                assert len(new_val) == len(val)
                d[pos + 2:pos + 2 + ln * 2] = new_val.encode('utf-16-le')
                print("manifest string:", val, "->", new_val)
    elif typ == 0x0102:
        attr_start, attr_size, attr_count = struct.unpack_from('<HHH', d, off + 16 + 8)
        base = off + 16 + attr_start
        for i in range(attr_count):
            a = base + i * attr_size
            ns, name, raw = struct.unpack_from('<III', d, a)
            nm = strings[name] if name < len(strings) else ''
            if nm == 'versionCode':
                struct.pack_into("<I", d, a + 16, 1); print("versionCode -> 1")
            elif nm == 'debuggable':
                struct.pack_into("<I", d, a + 16, 0); print("debuggable -> false")
    off += sz
p.write_bytes(d)
print("patch sate selesai")
