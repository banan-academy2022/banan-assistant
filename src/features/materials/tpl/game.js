(function(){
const D=DATA;const N=x=>Number(x).toLocaleString("ar-EG");
const root=document.getElementById("app");root.className="scr";
// ===== المحتوى =====
let levels=(D.levels||[]).filter(l=>l.questions&&l.questions.length);
if(!levels.length&&D.sections){const qs=[];D.sections.forEach(s=>(s.items||[]).forEach(it=>{if(s.type==="mcq"&&it.options)qs.push({type:"mcq",q:it.q,options:it.options,answer:it.answer});else if(s.type==="tf")qs.push({type:"tf",q:it.q,answer:!!it.answer})}));if(qs.length)levels=[{name:"الأسئلة",questions:qs}]}
const validQ=q=>q&&q.q&&(q.type==="tf"||(q.type==="order"&&Array.isArray(q.items)&&q.items.length>=3)||((q.type==="mcq"||q.type==="fill")&&Array.isArray(q.options)&&q.options.length>=2&&q.options[q.answer]!=null));
levels.forEach(l=>l.questions=l.questions.filter(validQ));levels=levels.filter(l=>l.questions.length);
levels.forEach((l,i)=>l.questions.forEach(q=>q.lv=i));
const allQ=levels.flatMap(l=>l.questions);
const mcq=allQ.filter(q=>(q.type==="mcq"||q.type==="fill")&&q.options&&q.options.length>=3);
let pairs=(D.pairs||[]).filter(p=>p&&p.a&&p.b);
if(pairs.length<3)pairs=mcq.filter(q=>q.q.length<40).map(q=>({a:q.q,b:q.options[q.answer]}));
const pw=D.password&&D.password.word?String(D.password.word).replace(/\s+/g,""):"";
const mis=(D.misconceptions||[]).filter(m=>m&&m.s);
const TEAMS=[{n:"الفريق الأخضر",c:"g"},{n:"الفريق الذهبي",c:"y"},{n:"الفريق الأزرق",c:"b"},{n:"الفريق البنفسجي",c:"p"}];
const CHEER=["أحسنت! 🌟","رائع!","ممتاز!","بطل!","إجابة صحيحة!"];

// ===== كتالوج الألعاب: لكل لعبة الأنماط المناسبة لها =====
const GAMES=[
 {id:"quiz",i:"❓",t:"أسئلة وأجوبة",s:"مستويات متدرجة أو سباق بالدور",m:["solo","teams"],ok:()=>allQ.length>=3},
 {id:"millionaire",i:"💰",t:"من سيربح المليون؟",s:"سلّم جوائز ووسائل مساعدة",m:["solo"],ok:()=>mcq.length>=5},
 {id:"island",i:"🏝️",t:"جزيرة النجاة",s:"ست محطات حتى قارب النجاة",m:["solo","teams"],ok:()=>allQ.length>=6},
 {id:"password",i:"🔐",t:"كلمة المرور",s:"كل إجابة تكشف حرفًا",m:["solo","teams"],ok:()=>pw.length>=3&&allQ.length>=pw.length},
 {id:"mission",i:"🕵️",t:"العملية السرية",s:"خمسة ملفات ورمز سري",m:["solo","teams"],ok:()=>allQ.length>=5},
 {id:"restaurant",i:"🍽️",t:"مطعم المعرفة",s:"مقبلات وطبق رئيسي وحلوى",m:["teams","solo"],ok:()=>levels.length>=2&&allQ.length>=6},
 {id:"boxes",i:"🎁",t:"الصندوق الغامض",s:"أسئلة ومفاجآت",m:["teams"],ok:()=>allQ.length>=6},
 {id:"snakes",i:"🎲",t:"سلّم وثعبان",s:"أجب ثم ارمِ النرد",m:["teams"],ok:()=>allQ.length>=6},
 {id:"memory",i:"🃏",t:"بطاقات الذاكرة",s:"اقلب وطابق",m:["solo","teams"],ok:()=>pairs.length>=3},
 {id:"misc",i:"🔍",t:"اكتشف الخطأ",s:"صحيحة أم خاطئة؟ وصحّحها",m:["solo","teams"],ok:()=>mis.length>=3},
].filter(g=>g.ok());
const START=GAMES.find(x=>x.id===D.startGame);
const S={play:START?START.m[0]:"solo",teams:2,game:START?START.id:"quiz",level:levels.length>1?"all":0,timer:0,pick:!START};
const THEME={steps:"🧩 حلّ المسائل خطوة بخطوة",shapes:"🔍 محقق الأشكال",divide:"🍪 قسّم بالتساوي",garden:"🌷 حديقة الضرب",shop:"🛒 متجر الجمع والطرح",train:"🚂 قطار الأعداد"}[D.theme]||"";

// ===== أدوات =====
let music=null,playing=false;
const snd=h("button","snd","🔊 الصوت");document.body.appendChild(snd);
snd.onclick=()=>{window.MUTE=!window.MUTE;snd.textContent=window.MUTE?"🔈 بلا صوت":"🔊 الصوت";if(window.MUTE)stopMusic();else if(playing)startMusic()};
function startMusic(){stopMusic();const n=[523,587,659,784,880,784,659,587];let i=0;music=setInterval(()=>{tone(n[i++%n.length],.28,"sine",.04)},420)}
function stopMusic(){if(music)clearInterval(music);music=null}
let tm=null;function stopTimer(){if(tm)clearInterval(tm);tm=null}
function clear(){root.innerHTML="";stopTimer()}
function optionsOf(q){return q.type==="tf"?[{t:"صح",ok:q.answer===true},{t:"خطأ",ok:q.answer===false}]:shuf((q.options||[]).map((t,i)=>({t,ok:i===q.answer})))}
function starsEl(r){const s=h("div","stars");const n=r>=.9?3:r>=.6?2:r>0?1:0;for(let i=0;i<3;i++)s.appendChild(h("span",i<n?"":"off","★"));return s}
function goBtn(t,fn,cls){const b=h("button",cls||"go",t);b.onclick=()=>{SND.tap();fn()};return b}
function timerBar(onEnd){if(!S.timer)return null;const w=h("div","tbar"),i=h("i");w.appendChild(i);let left=S.timer*10;i.style.width="100%";
  tm=setInterval(()=>{left--;i.style.width=(left/(S.timer*10)*100)+"%";if(left<=30)i.classList.add("low");if(left<=0){stopTimer();onEnd()}},100);return w}
function mkTeams(){return S.play==="teams"?TEAMS.slice(0,S.teams).map(t=>({...t,s:0})):null}
function board(teams,turn){const r=h("div","score");r.style.gridTemplateColumns="repeat("+teams.length+",minmax(0,1fr))";
  teams.forEach((t,i)=>{const d=h("div","sc "+t.c+(i===turn?" on":""));put(d,h("b","",t.n.replace("الفريق ","")),h("strong","",N(t.s)));r.appendChild(d)});return r}
function winnerTitle(teams){const top=Math.max(...teams.map(t=>t.s)),w=teams.filter(t=>t.s===top);return w.length>1?"تعادل! 🤝":"فاز "+w[0].n+"! 🏆"}
function pool(){return S.level==="all"||levels.length<2?allQ:levels[S.level].questions}
/* سؤال واحد على الشاشة: top عناصر فوق السؤال، cb(ok) بعد الإجابة. opts.remove لإزالة خيارات خاطئة */
function ask(q,top,cb,o={}){clear();
  const qq=h("div","q",q.type==="fill"?String(q.q).replace(/_{2,}|\.{3,}|…/g," ____ "):q.q),ans=h("div","ans"),ch=h("div","cheer",o.label||"");let opts=q.type==="order"?[]:optionsOf(q);let locked=false;
  if(q.type==="fill")qq.prepend(h("small","qt","أكمل الفراغ"));if(q.type==="order")qq.prepend(h("small","qt","رتّب بالترتيب الصحيح"));
  const finish=(ok,b)=>{if(locked)return;locked=true;stopTimer();
    if(ok){b.classList.add("ok");SND.ok();ch.textContent=CHEER[Math.floor(Math.random()*5)]}
    else{if(b)b.classList.add("no");SND.no();ch.textContent=q.type==="order"?"هذا هو الترتيب الصحيح":b?"ليست صحيحة — الصحيحة مظلّلة":"انتهى الوقت ⏰";[...ans.children].forEach((x,k)=>{if(opts[k]&&opts[k].ok)x.classList.add("ok")})}
    ans.querySelectorAll("button").forEach(x=>x.disabled=true);
    if(q.explain){root.appendChild(h("div","fix",q.explain));root.appendChild(goBtn("التالي",()=>cb(ok)))}else setTimeout(()=>cb(ok),ok?1100:1900)};
  if(q.type==="order"){ans.className="ord";const slots=h("div","slots");const picked=[];const items=shuf(q.items.map((t,i)=>({t,i})));
    const pool=h("div","ans");
    const draw=()=>{slots.innerHTML="";q.items.forEach((_,k)=>{const p=picked[k];const sl=h("button","slot"+(p?" on":""),p?N(k+1)+". "+p.t:N(k+1));if(p&&!locked)sl.onclick=()=>{SND.tap();picked.splice(k,1);draw()};slots.appendChild(sl)});
      pool.innerHTML="";items.forEach(it=>{if(picked.includes(it))return;const b=h("button","a",it.t);b.onclick=()=>{if(locked)return;SND.tap();picked.push(it);draw();if(picked.length===items.length){const ok=picked.every((p,k)=>p.i===k);
        if(!ok){picked.length=0;q.items.forEach((t,k)=>picked.push({t,i:k}));draw()}slots.classList.add(ok?"good":"bad");finish(ok,ok?slots:null)}};pool.appendChild(b)})};
    draw();put(ans,slots,pool)}
  else opts.forEach(op=>{const b=h("button","a",op.t);b.onclick=()=>finish(op.ok,b);ans.appendChild(b)});
  const stage=q.stage?h("div","stage",q.stage):null;
  let hint=null;if(q.hint){hint=h("button","lf","💡 تلميح");hint.onclick=()=>{SND.tap();hint.replaceWith(h("div","hint",q.hint))}}
  put(root,...(top||[]),o.noTimer?null:timerBar(()=>finish(false,null)),stage,qq,ans,hint,ch);
  return {hide(n){let c=0;[...ans.children].forEach((x,k)=>{if(!opts[k].ok&&c<n){x.disabled=true;x.classList.add("gone");c++}})},ans,opts}
}
function endScreen(title,extra){clear();playing=false;stopMusic();SND.win();put(root,h("h1","big",title),...(extra||[]));
  root.appendChild(goBtn("العب مرة أخرى",()=>{SND.up();playing=true;startMusic();run()}));
  root.appendChild(goBtn("لعبة أو إعدادات أخرى",()=>setup(0),"link"))}

// ===== معالج الإعداد =====
const steps=[
 {k:"play",t:"كيف ستلعبون؟",when:()=>S.pick||START.m.length>1,o:()=>[{v:"solo",t:"فردي",s:"طالب واحد أو الصف معًا"},{v:"teams",t:"مجموعات",s:"فرق تتنافس بالدور"}].filter(o=>S.pick||START.m.includes(o.v))},
 {k:"teams",t:"كم فريقًا؟",when:()=>S.play==="teams",o:()=>[2,3,4].map(n=>({v:n,t:N(n)+" فرق",s:TEAMS.slice(0,n).map(x=>x.n.replace("الفريق ","")).join(" · ")}))},
 {k:"game",t:"اختر اللعبة",when:()=>S.pick,o:()=>GAMES.filter(g=>g.m.includes(S.play)).map(g=>({v:g.id,t:g.i+" "+g.t,s:g.s}))},
 {k:"level",t:"اختر المستوى",when:()=>levels.length>1&&["quiz","island","mission","snakes","boxes"].includes(S.game),o:()=>[...levels.map((l,i)=>({v:i,t:l.name,s:N(l.questions.length)+" أسئلة"})),{v:"all",t:"كل المستويات",s:S.game==="quiz"&&S.play==="solo"?"تُفتح بالتدريج بالنجوم":"من السهل إلى الصعب"}]},
 {k:"timer",t:"وقت كل سؤال",when:()=>!["memory","millionaire"].includes(S.game),o:()=>[{v:0,t:"بدون وقت",s:"على مهل"},{v:15,t:N(15)+" ثانية",s:"سريع"},{v:30,t:N(30)+" ثانية",s:"متوسط"}]},
];
function setup(i){
  const list=steps.filter(s=>!s.when||s.when());
  if(i>=list.length)return ready();
  const st=list[i],opts=st.o();clear();
  if(st.k==="game"&&!opts.some(o=>o.v===S.game))S.game=opts[0]&&opts[0].v;
  const dots=h("div","dots");list.forEach((_,k)=>dots.appendChild(h("span",k<=i?"on":"")));
  put(root,h("p","sub",(THEME?THEME+" — ":"")+(D.title||"")),h("h1","big",st.t),dots);
  const g=h("div","choices"+(opts.length>4?" many":""));
  opts.forEach(o=>{const b=h("button","ch"+(S[st.k]===o.v?" sel":""));put(b,h("b","",o.t),o.s?h("small","",o.s):null);b.onclick=()=>{ac();SND.tap();S[st.k]=o.v;setup(i+1)};g.appendChild(b)});
  root.appendChild(g);
  if(i>0)root.appendChild(goBtn("رجوع",()=>setup(i-1),"link"))
}
function ready(){clear();const g=GAMES.find(x=>x.id===S.game);
  const sum=[S.play==="solo"?"فردي":N(S.teams)+" فرق",g.t];
  if(levels.length>1&&["quiz","island","mission","snakes","boxes"].includes(S.game))sum.push(S.level==="all"?"كل المستويات":levels[S.level].name);
  if(!["memory","millionaire"].includes(S.game))sum.push(S.timer?N(S.timer)+" ثانية لكل سؤال":"بدون وقت");
  put(root,h("div","gico",g.i),h("h1","big",g.t),THEME?h("p","sum",THEME):null,h("p","sub",D.title||""),h("p","sum",sum.join(" · ")));
  root.appendChild(goBtn("ابدأ اللعب",()=>{SND.up();playing=true;startMusic();run()}));
  root.appendChild(goBtn("تغيير الإعدادات",()=>{S.pick=true;setup(0)},"link"))
}
function run(){({quiz,millionaire,island,password,mission,restaurant,boxes,snakes,memory,misc})[S.game]()}

// ===== ١. أسئلة وأجوبة =====
function quiz(){const teams=mkTeams();
  if(teams){const per=Math.max(2,Math.floor(Math.min(pool().length,16)/teams.length));const qs=shuf(pool()).slice(0,per*teams.length);let Q=0,turn=0;
    const next=()=>{const t=teams[turn];ask(qs[Q],[board(teams,turn),h("p","sub","سؤال "+N(Q+1)+" من "+N(qs.length))],ok=>{if(ok)t.s++;Q++;turn=(turn+1)%teams.length;Q<qs.length?next():endScreen(winnerTitle(teams),[board(teams,-1)])},{label:"دور "+t.n})};return next()}
  const chain=S.level==="all"&&levels.length>1;let L=chain?0:(levels.length>1?S.level:0);
  const lvl=()=>{const qs=shuf(levels[L].questions);let Q=0,sc=0;clear();
    put(root,h("h1","big",levels[L].name),h("p","sub",chain?"المستوى "+N(L+1)+" من "+N(levels.length)+" — تحتاج نجمتين لفتح التالي":N(qs.length)+" أسئلة"));
    const step=()=>ask(qs[Q],[h("div","hud",null),progress(Q,qs.length)],ok=>{if(ok)sc++;Q++;Q<qs.length?step():done()});
    const done=()=>{const r=sc/qs.length,pass=r>=.6,last=!chain||L>=levels.length-1;
      if(pass&&last)return endScreen("أحسنت! 🎉",[starsEl(r),h("p","sub","أجبت "+N(sc)+" من "+N(qs.length))]);
      clear();pass?SND.up():SND.no();put(root,h("h1","big",pass?"انفتح المستوى التالي!":"حاول مرة أخرى 💪"),starsEl(r),h("p","sub","أجبت "+N(sc)+" من "+N(qs.length)));
      root.appendChild(goBtn(pass?"المستوى التالي":"أعد المستوى",()=>{if(pass)L++;lvl()}))};
    root.appendChild(goBtn("هيا!",step))};
  lvl()}
function progress(i,n){const pr=h("div","prog"),bar=h("i");bar.style.width=(i/n*100)+"%";pr.appendChild(bar);return pr}

// ===== ٢. من سيربح المليون؟ =====
function millionaire(){
  const qs=[...mcq].sort((a,b)=>(a.lv||0)-(b.lv||0)).slice(0,10);const n=qs.length;
  const prizes=Array.from({length:n},(_,i)=>Math.round(1000000*Math.pow(2,i-n+1)/100)*100||100);prizes[n-1]=1000000;
  const safe=Math.floor(n/2)-1;let Q=0;const used={half:0,aud:0,hint:0};
  const ladder=()=>{const l=h("div","ladder");prizes.slice().reverse().forEach((p,ri)=>{const i=n-1-ri;l.appendChild(h("span",(i===Q?"cur ":"")+(i===safe?"safe ":"")+(i<Q?"done":""),N(p)))});return l};
  const step=()=>{const q=qs[Q];let ui;
    const life=h("div","life");
    const lb=(k,t,fn)=>{const b=h("button","lf",t);b.disabled=!!used[k];b.onclick=()=>{used[k]=1;b.disabled=true;SND.tap();fn()};life.appendChild(b)};
    lb("half","٥٠:٥٠",()=>ui.hide(Math.max(0,ui.opts.length-2)));
    lb("aud","👥 الجمهور",()=>{const w=h("div","aud");ui.opts.forEach(o=>{const v=o.ok?50+Math.floor(Math.random()*30):Math.floor(Math.random()*20);const r=h("div","abar");const f=h("i");f.style.height=v+"%";put(r,f,h("small","",o.t));w.appendChild(r)});root.insertBefore(w,ui.ans)});
    lb("hint","💡 تلميح المعلمة",()=>ui.hide(1));
    ui=ask(q,[ladder(),life],ok=>{if(!ok){const won=Q>safe?prizes[safe]:0;return endScreen("انتهت اللعبة",[h("p","sub","ربحت "+N(won)+" نقطة"+(Q>safe?" (نقطة الأمان)":"")),starsEl(Q/n)])}
      Q++;Q<n?step():endScreen("🏆 ربحت المليون!",[starsEl(1)])},{noTimer:true,label:"سؤال "+N(Q+1)+" — على "+N(prizes[Q])+" نقطة"})};
  step()}

// ===== ٣. جزيرة النجاة =====
function island(){const teams=mkTeams();const ST=6;const P=teams?teams.map(()=>0):[0];let turn=0;const qs=shuf(pool());let qi=0;
  const map=()=>{const m=h("div","isl");for(let i=0;i<=ST;i++){const c=h("div","st"+(i===ST?" goal":""),i===ST?"⛵":N(i+1));
      (teams||[{c:"g",n:""}]).forEach((t,k)=>{if(P[k]===i){const tok=h("span","tok "+t.c);c.appendChild(tok)}});m.appendChild(c)}return m};
  const step=()=>{const k=teams?turn:0;const q=qs[qi++%qs.length];
    ask(q,[teams?board(teams.map((t,j)=>({...t,s:P[j]})),turn):null,map()],ok=>{
      if(ok){P[k]++;SND.up()}
      if(P[k]>=ST)return endScreen((teams?teams[k].n+" وصل":"وصلت")+" إلى قارب النجاة! ⛵",[map()]);
      if(teams)turn=(turn+1)%teams.length;step()},{label:(teams?"دور "+teams[k].n+" — ":"")+"المحطة "+N(P[k]+1)+" من "+N(ST)})};
  step()}

// ===== ٤. كلمة المرور =====
function password(){const teams=mkTeams();const W=[...pw];const shown=W.map(()=>false);let turn=0,qi=0,tries=0;const qs=shuf(allQ);
  const word=()=>{const w=h("div","pw");W.forEach((c,i)=>w.appendChild(h("span",shown[i]?"on":"",shown[i]?c:"؟")));return w};
  const guessUI=(after)=>{const box=h("div","guess");const inp=document.createElement("input");inp.placeholder="اكتبوا كلمة المرور";const b=h("button","go","تحقّق");
    b.onclick=()=>{const g=inp.value.replace(/\s+/g,"");if(!g)return;tries++;if(g===pw){if(teams)teams[turn].s+=3;finish(true)}else{SND.no();inp.value="";b.textContent=tries>=2?"انتهت المحاولات":"حاول مرة أخرى";if(tries>=2){b.disabled=true;setTimeout(after,1200)}}};
    put(box,inp,b);return box};
  const finish=win=>endScreen(win?"🔓 كلمة المرور: "+pw:"كلمة المرور كانت: "+pw,[D.password.meaning?h("p","sub",D.password.meaning):null,teams?board(teams,-1):null,teams?h("p","sub",winnerTitle(teams)):null]);
  const step=()=>{if(shown.every(Boolean))return finish(true);const t=teams?teams[turn]:null;
    ask(qs[qi++%qs.length],[teams?board(teams,turn):null,word()],ok=>{
      if(ok){const hid=shown.map((s,i)=>s?-1:i).filter(i=>i>=0);shown[hid[Math.floor(Math.random()*hid.length)]]=true;if(t)t.s++}
      const cnt=shown.filter(Boolean).length;
      if(cnt>=Math.min(3,W.length-1)&&tries<2&&!shown.every(Boolean)){clear();put(root,teams?board(teams,turn):null,word(),h("p","sub","تعرفون الكلمة؟ "+(teams?t.n+": ":"")+"لديكم محاولتان"),guessUI(()=>{if(teams)turn=(turn+1)%teams.length;step()}));root.appendChild(goBtn("ليس بعد — سؤال آخر",()=>{if(teams)turn=(turn+1)%teams.length;step()},"link"));return}
      if(teams)turn=(turn+1)%teams.length;step()},{label:t?"دور "+t.n:""})};
  step()}

// ===== ٥. العملية السرية =====
function mission(){const teams=mkTeams();const code=Array.from({length:5},()=>Math.floor(Math.random()*10));const open=[false,false,false,false,false];let turn=0;const qs=shuf(pool());let qi=0;
  const files=()=>{const f=h("div","files");open.forEach((o,i)=>{const b=h("button","file"+(o?" open":""));put(b,h("b","",o?"🔓":"📁"),h("small","",o?"الرمز: "+N(code[i]):"الملف "+N(i+1)));if(!o)b.onclick=()=>{SND.tap();solve(i)};f.appendChild(b)});return f};
  const home=()=>{clear();put(root,teams?board(teams,turn):null,h("h1","big","🕵️ العملية السرية"),h("p","sub",open.every(Boolean)?"":"افتحوا الملفات الخمسة لتكشفوا الرمز السري"+(teams?" — دور "+teams[turn].n:"")),files(),h("div","pw",null));
    const c=root.lastChild;code.forEach((d,i)=>c.appendChild(h("span",open[i]?"on":"",open[i]?N(d):"؟")));
    if(open.every(Boolean))setTimeout(()=>endScreen("تمت المهمة بنجاح! الرمز: "+code.map(N).join(""),[teams?board(teams,-1):null,teams?h("p","sub",winnerTitle(teams)):null]),900)};
  const solve=i=>{ask(qs[qi++%qs.length],[teams?board(teams,turn):null,h("p","sub","الملف "+N(i+1))],ok=>{if(ok){open[i]=true;if(teams)teams[turn].s++}if(teams)turn=(turn+1)%teams.length;home()})};
  home()}

// ===== ٦. مطعم المعرفة =====
function restaurant(){const teams=mkTeams();const L3=[0,Math.min(1,levels.length-1),levels.length-1];
  const secs=[{t:"🥗 المقبلات",p:1},{t:"🍲 الطبق الرئيسي",p:2},{t:"🍰 الحلوى",p:3}].map((s,i)=>({...s,items:shuf(levels[L3[i]].questions).slice(0,4).map(q=>({q,done:false}))}));
  let turn=0,solo=0;
  const menu=()=>{clear();put(root,teams?board(teams,turn):h("p","sum","نقاطك: "+N(solo)),h("h1","big","قائمة مطعم المعرفة"),teams?h("p","sub","دور "+teams[turn].n+" — اختاروا طبقًا"):null);
    const m=h("div","menu");secs.forEach(s=>{const col=h("div","msec");col.appendChild(h("h3","",s.t+" · "+N(s.p)+" نقطة"));
      s.items.forEach((it,k)=>{const b=h("button","dish"+(it.done?" done":""),it.done?"✓":"طبق "+N(k+1));if(!it.done)b.onclick=()=>{SND.tap();order(s,it)};col.appendChild(b)});m.appendChild(col)});
    root.appendChild(m);if(secs.every(s=>s.items.every(i=>i.done)))setTimeout(()=>endScreen(teams?winnerTitle(teams):"نقاطك: "+N(solo),[teams?board(teams,-1):null]),700)};
  const order=(s,it)=>{ask(it.q,[teams?board(teams,turn):null,h("p","sub",s.t)],ok=>{it.done=true;if(ok){if(teams)teams[turn].s+=s.p;else solo+=s.p}if(teams)turn=(turn+1)%teams.length;menu()})};
  menu()}

// ===== ٧. الصندوق الغامض =====
function boxes(){const teams=mkTeams()||[{n:"الصف",c:"g",s:0}];const SUR=["⭐ نقاط مضاعفة","💡 تلميح","🔄 تبديل السؤال","⏭️ خسارة دور","🎉 نقطة هدية","⭐ نقاط مضاعفة","💡 تلميح","🎉 نقطة هدية"];
  const bx=shuf(SUR).slice(0,8).map(s=>({s,open:false}));let turn=0;const qs=shuf(pool());let qi=0;
  const grid=()=>{clear();put(root,board(teams,turn),h("h1","big","🎁 الصندوق الغامض"),h("p","sub","دور "+teams[turn].n+" — اختاروا صندوقًا"));
    const g=h("div","boxes");bx.forEach(b=>{const e=h("button","box"+(b.open?" open":""),b.open?b.s.split(" ")[0]:"🎁");if(!b.open)e.onclick=()=>{SND.tap();pick(b)};g.appendChild(e)});root.appendChild(g);
    if(bx.every(b=>b.open))setTimeout(()=>endScreen(teams.length>1?winnerTitle(teams):"النقاط: "+N(teams[0].s),[board(teams,-1)]),700)};
  const nextTurn=()=>{turn=(turn+1)%teams.length;grid()};
  const pick=b=>{b.open=true;const t=teams[turn];clear();put(root,board(teams,turn),h("div","gico","🎁"),h("h1","big",b.s));
    if(b.s.includes("خسارة"))return root.appendChild(goBtn("التالي",nextTurn));
    if(b.s.includes("هدية")){t.s++;return root.appendChild(goBtn("التالي",nextTurn))}
    root.appendChild(goBtn("إلى السؤال",()=>{let q=qs[qi++%qs.length];
      const ui=ask(q,[board(teams,turn),h("p","sub",b.s)],ok=>{if(ok)t.s+=b.s.includes("مضاعفة")?2:1;nextTurn()});
      if(b.s.includes("تلميح"))ui.hide(1);
      if(b.s.includes("تبديل")){const sw=goBtn("بدّلوا السؤال",()=>{q=qs[qi++%qs.length];const u2=ask(q,[board(teams,turn)],ok=>{if(ok)t.s++;nextTurn()});},"link");root.appendChild(sw)}}))};
  grid()}

// ===== ٨. سلّم وثعبان =====
function snakes(){const teams=mkTeams()||[{n:"أنت",c:"g",s:0}];const END=20;const pos=teams.map(()=>0);const LAD={3:9,8:14,12:17},SNK={11:4,16:7,19:13};let turn=0;const qs=shuf(pool());let qi=0;
  const brd=()=>{const b=h("div","snk");for(let r=3;r>=0;r--){const row=[];for(let c=0;c<5;c++){const n=r*5+c+1;row.push(n)}if(r%2)row.reverse();row.forEach(n=>{const cell=h("div","cell"+(LAD[n]?" lad":"")+(SNK[n]?" sn":"")+(n===END?" end":""));
      put(cell,h("small","",N(n)),LAD[n]?h("i","","🪜"+N(LAD[n])):null,SNK[n]?h("i","","🐍"+N(SNK[n])):null);teams.forEach((t,k)=>{if(pos[k]===n)cell.appendChild(h("span","tok "+t.c))});b.appendChild(cell)})}return b};
  const step=()=>{const t=teams[turn];
    ask(qs[qi++%qs.length],[board(teams.map((x,k)=>({...x,s:pos[k]})),turn),brd()],ok=>{
      if(!ok){turn=(turn+1)%teams.length;return step()}
      clear();put(root,board(teams.map((x,k)=>({...x,s:pos[k]})),turn),h("h1","big","🎲 ارمِ النرد"));
      root.appendChild(goBtn("ارمِ",()=>{const d=1+Math.floor(Math.random()*6);let p=Math.min(END,pos[turn]+d);let msg="النرد: "+N(d);
        if(LAD[p]){msg+=" — 🪜 صعدتم!";p=LAD[p]}else if(SNK[p]){msg+=" — 🐍 نزلتم!";p=SNK[p]}pos[turn]=p;SND.up();
        clear();put(root,h("h1","big",msg),brd());if(p>=END)return setTimeout(()=>endScreen("فاز "+t.n+"! 🏆",[brd()]),900);
        root.appendChild(goBtn("التالي",()=>{turn=(turn+1)%teams.length;step()}))}))},{label:"دور "+t.n+" — أجيبوا لترموا النرد"})};
  step()}

// ===== ٩. بطاقات الذاكرة =====
function memory(){const teams=mkTeams();clear();
  const ps=shuf(pairs).slice(0,8),cards=shuf(ps.flatMap((p,i)=>[{t:p.a,i,s:"a"},{t:p.b,i,s:"b"}]));
  let open=[],found=0,moves=0,busy=false,turn=0;
  const info=h("div"),grid=h("div","mgrid");grid.style.gridTemplateColumns="repeat("+(cards.length<=6?3:4)+",minmax(0,1fr))";
  const head=()=>{info.innerHTML="";info.appendChild(teams?board(teams,turn):h("p","sub","المحاولات: "+N(moves)))};head();
  cards.forEach(c=>{const b=h("button","mc "+c.s);put(b,h("span","front","؟"),h("span","back",c.t));
    b.onclick=()=>{if(busy||b.classList.contains("open"))return;SND.tap();b.classList.add("open");open.push([b,c]);
      if(open.length===2){moves++;const[[b1,c1],[b2,c2]]=open;
        if(c1.i===c2.i&&c1.s!==c2.s){SND.ok();b1.classList.add("done");b2.classList.add("done");open=[];found++;if(teams)teams[turn].s++;head();
          if(found===ps.length)setTimeout(()=>teams?endScreen(winnerTitle(teams),[board(teams,-1)]):endScreen("طابقت كل البطاقات! 🎉",[starsEl(moves<=ps.length*1.5?1:moves<=ps.length*2.2?.7:.3),h("p","sub","عدد المحاولات: "+N(moves))]),700)}
        else{busy=true;SND.no();setTimeout(()=>{b1.classList.remove("open");b2.classList.remove("open");open=[];busy=false;if(teams)turn=(turn+1)%teams.length;head()},1100)}}};
    grid.appendChild(b)});
  put(root,info,grid)}

// ===== ١٠. اكتشف الخطأ =====
function misc(){const teams=mkTeams();const ms=shuf(mis);let i=0,turn=0,sc=0;
  const step=()=>{const m=ms[i],t=teams?teams[turn]:null;clear();
    put(root,teams?board(teams,turn):progress(i,ms.length),h("p","sub",t?"دور "+t.n:"عبارة "+N(i+1)+" من "+N(ms.length)),h("div","q",m.s));
    const a=h("div","ans");let locked=false;
    [["✔️ صحيحة",true],["❌ خاطئة",false]].forEach(([lab,v])=>{const b=h("button","a",lab);b.onclick=()=>{if(locked)return;locked=true;[...a.children].forEach(x=>x.disabled=true);const ok=v===!!m.correct;
      b.classList.add(ok?"ok":"no");ok?SND.ok():SND.no();if(ok){if(t)t.s++;else sc++}
      const f=h("div","fix");f.textContent=(m.correct?"العبارة صحيحة. ":"التصحيح: ")+(m.fix||"");root.appendChild(f);
      root.appendChild(goBtn(i+1<ms.length?"التالي":"النتيجة",()=>{i++;if(teams)turn=(turn+1)%teams.length;i<ms.length?step():endScreen(teams?winnerTitle(teams):"أحسنت!",[teams?board(teams,-1):starsEl(sc/ms.length),teams?null:h("p","sub","صحيح "+N(sc)+" من "+N(ms.length))])}))};a.appendChild(b)});
    root.appendChild(a)};
  step()}

if(!GAMES.length)root.textContent="لا توجد أسئلة كافية للعبة.";else setup(0);
})();
