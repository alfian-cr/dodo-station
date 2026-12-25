# SOBULJOU Overlay Web (generik, bukan khusus TikFinity)

Versi web SOBULJOU v1.7.4 untuk ditempel sebagai **Overlay URL / Browser Source**
di OBS, LIVE Studio, atau aplikasi streaming Android yang punya fitur overlay URL.

## Link overlay (tempel ini)
- Simulasi otomatis: `index.html?overlay=1&clean=1`
- Tanpa simulasi: `index.html?overlay=1&clean=1&sim=0`
- Event websocket umum: `index.html?overlay=1&clean=1&sim=0&ws=wss://HOST/events?room=main`
- TikFinity Desktop (PC yang sama): `index.html?overlay=1&clean=1&sim=0&tikfinity=1`
- Backend SOBULJOU lama: `index.html?overlay=1&clean=1&sim=0&server=wss://HOST/ws`
- Tes event contoh: tambah `&test=1`
- Lainnya: `transparent=1` latar transparan, `auto=0` keputusan manual.

Ukuran browser source disarankan portrait 720x1280 (atau 390x844).

## Event masuk
Overlay menerima JSON lewat WebSocket (`?ws=`) dalam bentuk umum:
- Chat: `{"event":"chat","data":{"uniqueId":"nama","comment":"mau ke Danau Cermin"}}`
- Gift: `{"event":"gift","data":{"uniqueId":"nama","giftName":"Mawar","diamondCount":1,"repeatCount":3}}`
- Like: `{"event":"like","data":{"likeCount":25}}`
Juga menerima protokol SOBULJOU (`tiktok_chat`/`tiktok_gift`/`tiktok_like`) dan postMessage.

## Webhook (TikFinity Actions, IFTTT, dll)
Halaman statis tidak bisa menerima POST webhook langsung. Pakai relay gratis di
folder `relay/` (Cloudflare Workers): deploy sekali, lalu
- Webhook URL: `https://sobuljou-relay.<subdomain>.workers.dev/webhook?room=main&token=RAHASIA`
- Overlay: `?ws=wss://sobuljou-relay.<subdomain>.workers.dev/events?room=main`
Deploy: `cd relay && npx wrangler secret put WEBHOOK_TOKEN && npx wrangler deploy`

## Batas jujur
- Tanpa sumber event, yang jalan mode simulasi komentar bawaan.
- TikFinity versi web tidak mengirim event ke overlay ini; yang bisa adalah
  TikFinity Desktop (Event API ws://127.0.0.1:21213, PC yang sama) atau webhook
  TikFinity Actions lewat relay di atas.
- Suara di browser biasa mungkin butuh satu ketukan dulu (kebijakan autoplay);
  di OBS Browser Source umumnya langsung bunyi.
