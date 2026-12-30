// Teks bicara lancar ala kasir live: kalimat utuh, nama wajar,
// rupiah dibaca kata, tanpa emoji/simbol yang membuat TTS tersendat.
const ONES=['nol','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas'];
export function numberWordsId(n){
  n=Math.max(0,Math.floor(Number(n)||0));
  if(n<12)return ONES[n];
  if(n<20)return `${numberWordsId(n-10)} belas`;
  if(n<100)return `${numberWordsId(Math.floor(n/10))} puluh${n%10?' '+numberWordsId(n%10):''}`;
  if(n<200)return `seratus${n%100?' '+numberWordsId(n%100):''}`;
  if(n<1000)return `${numberWordsId(Math.floor(n/100))} ratus${n%100?' '+numberWordsId(n%100):''}`;
  if(n<2000)return `seribu${n%1000?' '+numberWordsId(n%1000):''}`;
  if(n<1e6)return `${numberWordsId(Math.floor(n/1000))} ribu${n%1000?' '+numberWordsId(n%1000):''}`;
  if(n<1e9)return `${numberWordsId(Math.floor(n/1e6))} juta${n%1e6?' '+numberWordsId(n%1e6):''}`;
  return String(n);
}
export function rupiahWords(amount){return `${numberWordsId(amount)} rupiah`;}
export function cleanUsernameForSpeech(username){
  let s=String(username||'penonton').replace(/^@+/,'');
  s=s.replace(/[._-]+/g,' ').replace(/\d+/g,' ');
  s=s.replace(/[^\p{L}\s']/gu,' ').replace(/\s+/g,' ').trim();
  const words=s.split(' ').filter(w=>w.length>1||/[a-z]/i.test(w)).slice(0,3);
  s=words.join(' ');
  if(!s||s.length<2)return 'Kak';
  return s.replace(/\b\w/g,c=>c.toUpperCase());
}
export function prepareSpeechText(text){
  let s=String(text||'');
  s=s.replace(/Rp\s?([\d.]+)/gi,(_,num)=>rupiahWords(num.replace(/\./g,'')));
  s=s.replace(/@([\p{L}\p{N}._-]+)/gu,(_,u)=>cleanUsernameForSpeech(u));
  s=s.replace(/!(\p{L}+)/gu,'$1');
  s=s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}️]/gu,' ');
  s=s.replace(/[*_#~`|<>\\^=+]/g,' ');
  s=s.replace(/\s*([,.!?;:])\s*/g,'$1 ');
  s=s.replace(/\s+/g,' ').trim();
  if(s&&!/[.!?]$/.test(s))s+='.';
  return s;
}
export function splitSentences(text){
  const s=prepareSpeechText(text);
  if(!s)return [];
  const parts=s.match(/[^.!?]+[.!?]+/g)||[s];
  const out=[];
  for(const p of parts){
    const t=p.trim(); if(!t)continue;
    if(t.length<=110){out.push(t);continue;}
    // Kalimat sangat panjang dipecah di koma/kata sambung, bukan tengah kata.
    let rest=t;
    while(rest.length>110){
      let cut=rest.lastIndexOf(',',110);
      if(cut<50)cut=rest.lastIndexOf(' ',110);
      if(cut<30)break;
      out.push(rest.slice(0,cut+1).trim()); rest=rest.slice(cut+1).trim();
    }
    if(rest)out.push(rest);
  }
  return out;
}
export function fluentExcerpt(text,maxChars=120){
  const s=String(text||'').replace(/\s+/g,' ').trim();
  if(s.length<=maxChars)return s;
  const cut=s.lastIndexOf(' ',maxChars);
  return (cut>40?s.slice(0,cut):s.slice(0,maxChars)).trim()+'.';
}
export function receiptSpeech({handle,destinationName,fareAmount,points,returning}={}){
  const name=cleanUsernameForSpeech(handle);
  const greet=returning?`Selamat datang kembali, Kak ${name}!`:`Halo Kak ${name}, selamat datang!`;
  const dest=destinationName?` Tiket ke ${destinationName} sudah Amel stempel.`:' Tiketnya sudah Amel stempel.';
  const fare=fareAmount?` Totalnya ${rupiahWords(fareAmount)}.`:'';
  const pts=points?` Poin setia Kakak sekarang ${numberWordsId(points)}.`:'';
  return greet+dest+fare+pts+' Silakan menunggu di peron aman ya.';
}
export function vipSpeech(username){return `Jalur VIP prioritas! Kak ${cleanUsernameForSpeech(username)} melompat antrean loket. Terima kasih ya!`;}
export function spamSpeech(username){return `Kak ${cleanUsernameForSpeech(username)}, antre satu-satu ya. Semua kebagian tiket, sabar sebentar.`;}
export const SPEECH_PROFILES={
  amel:{pitch:1.12,rate:1.08},
  inoo:{pitch:1.22,rate:1.12},
  announcer:{pitch:1.02,rate:1.0}
};
