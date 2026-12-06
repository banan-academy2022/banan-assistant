function h(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function put(p,...k){k.forEach(x=>x&&p.appendChild(x));return p}
let SEED=OPTS.seed||0;function rnd(){if(!SEED)return Math.random();SEED=(SEED*1103515245+12345)%2147483648;return SEED/2147483648}
function shuf(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const ORD=["الأول","الثاني","الثالث","الرابع","الخامس","السادس","السابع","الثامن","التاسع","العاشر"];
const LET=["أ","ب","ج","د","هـ","و","ز","ح","ط","ي"];
let AC=null;function ac(){try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==="suspended")AC.resume()}catch(e){}return AC}
function tone(f,d,type,v,delay){const a=ac();if(!a||window.MUTE)return;const t=a.currentTime+(delay||0),o=a.createOscillator(),g=a.createGain();o.type=type||"sine";o.frequency.value=f;g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(v||.25,t+.02);g.gain.exponentialRampToValueAtTime(0.0001,t+d);o.connect(g).connect(a.destination);o.start(t);o.stop(t+d+.05)}
const SND={ok(){tone(660,.18,"triangle",.3);tone(990,.3,"triangle",.3,.12)},no(){tone(220,.25,"square",.12);tone(165,.3,"square",.1,.15)},tap(){tone(880,.06,"sine",.12)},up(){[523,659,784,1047].forEach((f,i)=>tone(f,.25,"triangle",.28,i*.12))},win(){[523,659,784,1047,1319].forEach((f,i)=>tone(f,.35,"triangle",.3,i*.14))}};
