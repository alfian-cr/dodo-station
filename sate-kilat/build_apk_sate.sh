#!/bin/bash
# Build YONO BAKUL SATE v1.0: varian simulator sate, package terpisah
# com.yono.bakulsate (tidak menimpa SOBULJOU), sign keystore sama.
set -euo pipefail
cd ~/workspace/my-game
export JAVA_HOME="$PWD/build-tools/jdk-17.0.21.1+2-jre"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$PWD/build-tools/android-14"
WORK=/tmp/yono-sate-apk
rm -rf "$WORK" && mkdir -p "$WORK/unpacked"
cd "$WORK/unpacked"
unzip -q ~/workspace/my-game/My_Game_HDR.apk
rm -rf assets/public && mkdir -p assets/public
rsync -a --exclude README.md ~/workspace/my-game/dodo-station-repo/sate-kilat/ assets/public/
python3 - <<'PY'
import json,pathlib
p=pathlib.Path('assets/capacitor.config.json'); c=json.loads(p.read_text())
c['appId']='com.yono.bakulsate'; c['appName']='Yono Bakul Sate'
p.write_text(json.dumps(c,indent='\t'))
PY
# ikon sate: gerobak sederhana di atas hijau (semua densitas)
python3 - <<'PY'
from PIL import Image, ImageDraw
import pathlib
def make_icon(size):
    img = Image.new("RGBA", (size, size), (20, 83, 45, 255))
    d = ImageDraw.Draw(img)
    s = size / 1024
    d.rectangle([120*s, 300*s, 904*s, 420*s], fill=(220, 38, 38, 255))      # atap
    d.rectangle([180*s, 560*s, 844*s, 800*s], fill=(22, 163, 74, 255))      # gerobak
    d.rectangle([180*s, 500*s, 844*s, 570*s], fill=(68, 64, 60, 255))       # panggangan
    for i in range(5):                                                        # tusuk sate
        x = (280 + i * 120) * s
        d.line([x, 640*s, x, 400*s], fill=(214, 163, 92, 255), width=max(2,int(14*s)))
        for j in range(3):
            y = (430 + j * 62) * s
            d.rounded_rectangle([x-42*s, y, x+42*s, y+52*s], radius=18*s, fill=(180, 83, 9, 255))
    for x in (280, 744):
        d.ellipse([(x-70)*s, 760*s, (x+70)*s, 900*s], fill=(41, 37, 36, 255))
    return img
icon = make_icon(1024)
dens = {'mdpi':(48,108),'hdpi':(72,162),'xhdpi':(96,216),'xxhdpi':(144,324),'xxxhdpi':(192,432)}
for name,(isz,fsz) in dens.items():
    folder = pathlib.Path(f"res/mipmap-{name}-v4")
    icon.resize((isz,isz), Image.LANCZOS).save(folder/"ic_launcher.png")
    safe = Image.new("RGBA",(1024,1024),(0,0,0,0))
    safe.alpha_composite(icon.resize((676,676), Image.LANCZOS),(174,174))
    safe.resize((fsz,fsz), Image.LANCZOS).save(folder/"ic_launcher_foreground.png")
    rnd = safe.resize((isz,isz), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L",(isz,isz),0); ImageDraw.Draw(mask).ellipse([0,0,isz,isz],fill=255)
    rnd.putalpha(mask); rnd.save(folder/"ic_launcher_round.png")
print("ikon sate dibuat")
PY
python3 ~/workspace/my-game/tools/patch_apk_sate.py "$WORK/unpacked"
rm -rf META-INF/*.SF META-INF/*.RSA META-INF/*.DSA META-INF/MANIFEST.MF
zip -qr -X ../unsigned.apk . -x 'resources.arsc' -x 'lib/*'
zip -q -0 -X ../unsigned.apk resources.arsc
if [ -d lib ]; then find lib -type f | while read -r f; do zip -q -0 -X ../unsigned.apk "$f"; done; fi
cd "$WORK"
"$BT/zipalign" -f -p 4 unsigned.apk aligned.apk
"$BT/apksigner" sign --ks ~/workspace/my-game/debug.keystore \
  --ks-pass pass:android --key-pass pass:android \
  --out ~/workspace/my-game/Yono_Bakul_Sate_v1.0.apk aligned.apk
"$BT/apksigner" verify --verbose ~/workspace/my-game/Yono_Bakul_Sate_v1.0.apk | head -4
"$BT/aapt" dump badging ~/workspace/my-game/Yono_Bakul_Sate_v1.0.apk | grep -E "^package|application-label:|launchable" | head -5
ls -lh ~/workspace/my-game/Yono_Bakul_Sate_v1.0.apk
sha256sum ~/workspace/my-game/Yono_Bakul_Sate_v1.0.apk
