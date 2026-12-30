import { AudioQueueManager } from '../src/audio/audioQueue.js';
import { vipJumpQueue, createVipFairness, createGiftGuard, cleanHandle } from '../src/game/liveSystems.js';
// fake sound: each utterance 30ms simulated
const sound={cancelCurrentVoice(){},isVoiceActive:()=>false,playStationChime(){},
 speakPromise:()=>new Promise(r=>setTimeout(r,30)),
 speakSegmentsPromise:()=>new Promise(r=>setTimeout(r,30)),
 playVoiceFilePromise:()=>new Promise(r=>setTimeout(r,30)),
 playVoiceAudioPromise:()=>new Promise(r=>setTimeout(r,30))};
const q=new AudioQueueManager(sound,{maxQueueSize:8,maxAgeMs:25000,gapMs:5});
let played=[]; const orig=sound.speakPromise;
sound.speakPromise=(text)=>{played.push(text);return new Promise(r=>setTimeout(r,20));};
// 100 comments groups + interleaved urgent receipts
let groupsAccepted=0;
for(let i=0;i<100;i++){
  const user=i%7===0?`@user_${i}999999999999`:`@penonton${i}`;
  const gid=q.enqueueGroup([
    {kind:'inoo_read',profile:'inoo',priority:96,text:`Komentar ${i} dari ${user}`,dedupKey:`r${i}`,dedupWindowMs:25000},
    {kind:'amel_reply',profile:'amel',priority:95,text:`Jawaban ${i}`}]);
  if(gid)groupsAccepted++;
  if(i%10===0)q.enqueue({kind:'receipt',priority:93,text:`Struk ${i}`,dedupKey:`s${i}`});
  if(i%25===0)await new Promise(r=>setTimeout(r,60));
}
await new Promise(r=>setTimeout(r,2500));
const waits=q.timingLog.map(t=>t.waitMs);
console.log(JSON.stringify({groupsAccepted,playedCount:played.length,queueLeft:q.getQueueSize(),
 maxWaitMs:Math.max(...waits,0),avgWaitMs:Math.round(waits.reduce((a,b)=>a+b,0)/Math.max(1,waits.length)),
 drops:q.dropLog.reduce((m,d)=>(m[d.reason]=(m[d.reason]||0)+1,m),{}),
 groupInterleave:(()=>{let bad=0;for(let i=0;i<played.length;i++){const m=played[i].match(/^Komentar (\d+)/);if(m&&played[i+1]!==`Jawaban ${m[1]}`)bad++;}return bad;})()},null,1));
// VIP fairness sim: 100 queue, 30 gift attempts
const fair=createVipFairness(); const guard=createGiftGuard();
let passengers=Array.from({length:100},(_,i)=>({phase:i===0?'AT_COUNTER':'WAITING',req:{handle:`@u${i}`},queuedAt:Date.now()-(i<5?60000:1000)}));
let vipMoved=0,vipDenied={},dupBlocked=0,servedVip=0,servedReg=0;
for(let i=0;i<30;i++){
  const sender=`@u${50+i}`;
  if(!guard.accept(`gift-${i}`))dupBlocked++;
  if(!guard.accept(`gift-${i}`))dupBlocked++; // replay
  const chk=fair.check(sender);
  if(!chk.ok){vipDenied[chk.reason]=(vipDenied[chk.reason]||0)+1;continue;}
  const r=vipJumpQueue(passengers,sender,{});
  if(r.moved){fair.record(sender);vipMoved++;}
  // serve front two regulars between VIPs
  for(let s=0;s<2;s++){const front=passengers.shift();if(front){front.vip?servedVip++:servedReg++;fair.noteServed(Boolean(front.vip));}}
}
console.log(JSON.stringify({vipMoved,vipDenied,dupBlocked,servedVip,servedReg,
 ratioRegPerVip:servedVip?+(servedReg/servedVip).toFixed(2):null,
 agedProtected:passengers.slice(0,6).map(p=>p.req.handle)},null,1));
