(function(){
const D=DATA;const N=x=>Number(x).toLocaleString("ar-EG");const root=document.getElementById("app");root.className="scr";
// ===== تجهيز الأسئلة =====
let levels=(D.levels||[]).filter(l=>l.questions&&l.questions.length);
if(!levels.length&&D.sections){const qs=[];D.sections.forEach(s=>(s.items||[]).forEach(it=>{if(s.type==="mcq"&&it.options)qs.push({type:"mcq",q:it.q,options:it.options,answer:it.answer});else if(s.type==="tf")qs.push({type:"tf",q:it.q,answer:!!it.answer})}));if(qs.length)levels=[{name:"الأسئلة",questions:qs}]}
const allQ=levels.flatMap(l=>l.questions);
let pairs=(D.pairs||[]).filter(p=>p&&p.a&&p.b);
if(pairs.length<3)pairs=allQ.filter(q=>q.type==="mcq"&&q.q.length<40).map(q=>({a:q.q,b:q.options[q.answer]}));
const TEAMS=[{n:"الفريق الأخضر",c:"g"},{n:"الفريق الذهبي",c:"y"},{n:"الفريق الأزرق",c:"b"},{n:"الفريق البنفسجي",c:"p"}];
const CHEER=["أحسنت! 🌟","رائع!","ممتاز!","بطل!","إجابة صحيحة!"];
// الإعدادات التي يختارها المعلم قبل اللعب
const S={level:levels.length>1?"all":0,play:"solo",teams:2,game:"quiz",timer:0};

// ===== الصوت =====
let music=null;
const snd=h("button","snd","🔊 الصوت");document.body.appendChild(snd);
snd.onclick=()=>{window.MUTE=!window.MUTE;snd.textContent=window.MUTE?"🔈 بلا صوت":"🔊 الصوت";if(window.MUTE)stopMusic();else if(playing)startMusic()};
let playing=false;
function startMusic(){stopMusic();const n=[523,587,659,784,880,784,659,587];let i=0;music=setInterval(()=>{tone(n[i++%n.length],.28,"sine",.04)},420)}
function stopMusic(){if(music)clearInterval(music);music=null}
function clear(){root.innerHTML="";stopTimer()}
function optionsOf(q){return q.type==="tf"?[{t:"صح",ok:q.answer===true},{t:"خطأ",ok:q.answer===false}]:shuf((q.options||[]).map((t,i)=>({t,ok:i===q.answer})))}
function starsEl(r){const s=h("div","stars");const n=r>=.9?3:r>=.6?2:r>0?1:0;for(let i=0;i<3;i++)s.appendChild(h("span",i<n?"":"off","★"));return s}
function goBtn(t,fn){const b=h("button","go",t);b.onclick=()=>{SND.tap();fn()};return b}

// ===== المؤقت =====
let tm=null;
function stopTimer(){if(tm)clearInterval(tm);tm=null}
function timerBar(onEnd){if(!S.timer)return null;const w=h("div","tbar"),i=h("i");w.appendChild(i);let left=S.timer*10;i.style.width="100%";
  tm=setInterval(()=>{left--;i.style.width=(left/(S.timer*10)*100)+"%";if(left<=30)i.classList.add("low");if(left<=0){stopTimer();onEnd()}},100);return w}

// ===== معالج الإعداد: خطوة بخطوة =====
const steps=[];
if(levels.length>1)steps.push({k:"level",t:"اختر المستوى",o:[...levels.map((l,i)=>({v:i,t:l.name,s:N(l.questions.length)+" أسئلة"})),{v:"all",t:"كل المستويات بالتدريج",s:"تفتح المستويات بالنجوم"}]});
steps.push({k:"play",t:"كيف ستلعبون؟",o:[{v:"solo",t:"فردي",s:"طالب واحد أو الصف معًا"},{v:"teams",t:"مجموعات",s:"فرق تتنافس بالدور"}]});
steps.push({k:"teams",t:"كم فريقًا؟",when:()=>S.play==="teams",o:[2,3,4].map(n=>({v:n,t:N(n)+" فرق",s:TEAMS.slice(0,n).map(x=>x.n.replace("الفريق ","")).join(" · ")}))});
if(pairs.length>=3)steps.push({k:"game",t:"نوع اللعبة",o:[{v:"quiz",t:"أسئلة وأجوبة",s:"اختيار من متعدد وصح أو خطأ"},{v:"memory",t:"بطاقات الذاكرة",s:"اقلب وطابق"}]});
steps.push({k:"timer",t:"وقت كل سؤال",when:()=>S.game==="quiz",o:[{v:0,t:"بدون وقت",s:"براحتكم"},{v:15,t:"١٥ ثانية",s:"سريع"},{v:30,t:"٣٠ ثانية",s:"متوسط"}]});
function setup(i){
  const list=steps.filter(s=>!s.when||s.when());
  if(i>=list.length)return ready();
  const st=list[i];clear();
  const dots=h("div","dots");list.forEach((_,k)=>dots.appendChild(h("span",k<=i?"on":"")));
  put(root,h("p","sub",D.title||""),h("h1","big",st.t),dots);
  const g=h("div","choices");
  st.o.forEach(o=>{const b=h("button","ch"+(S[st.k]===o.v?" sel":""));put(b,h("b","",o.t),o.s?h("small","",o.s):null);b.onclick=()=>{ac();SND.tap();S[st.k]=o.v;setup(i+1)};g.appendChild(b)});
  root.appendChild(g);
  if(i>0){const back=h("button","link","رجوع");back.onclick=()=>{SND.tap();setup(i-1)};root.appendChild(back)}
}
function ready(){clear();
  const sum=[];if(levels.length>1)sum.push(S.level==="all"?"كل المستويات":levels[S.level].name);
  sum.push(S.play==="solo"?"فردي":N(S.teams)+" فرق");sum.push(S.game==="memory"?"بطاقات الذاكرة":"أسئلة");if(S.game==="quiz")sum.push(S.timer?N(S.timer)+" ثانية لكل سؤال":"بدون وقت");
  put(root,h("h1","big",D.title||"لعبة"),h("p","sub",D.intro||"هيا نبدأ!"),h("p","sum",sum.join(" · ")));
  root.appendChild(goBtn("ابدأ اللعب",()=>{SND.up();playing=true;startMusic();start()}));
  const ch=h("button","link","تغيير الإعدادات");ch.onclick=()=>{SND.tap();setup(0)};root.appendChild(ch)
}
function start(){
  const teams=S.play==="teams"?TEAMS.slice(0,S.teams).map(t=>({...t,s:0})):null;
  if(S.game==="memory")return memory(teams);
  if(S.level==="all"&&!teams)return solo(0,true);
  const qs=S.level==="all"?allQ:levels[S.level].questions;
  teams?teamQuiz(teams,qs):solo(S.level,false)
}
function endScreen(title,extra){clear();playing=false;stopMusic();SND.win();put(root,h("h1","big",title),...extra);
  root.appendChild(goBtn("العب مرة أخرى",()=>{SND.up();playing=true;startMusic();start()}));
  const ch=h("button","link","إعدادات جديدة");ch.onclick=()=>{SND.tap();setup(0)};root.appendChild(ch)}

// ===== فردي =====
function solo(L,chain){
  let Q=0,lvl=0,qs=shuf(levels[L].questions);
  function intro(){clear();put(root,h("h1","big",levels[L].name),h("p","sub",chain&&levels.length>1?"المستوى "+N(L+1)+" من "+N(levels.length)+" — تحتاج نجمتين لفتح التالي":N(qs.length)+" أسئلة"));root.appendChild(goBtn("هيا!",ask))}
  function ask(){clear();const q=qs[Q];
    const hud=h("div","hud");put(hud,h("span","pill",levels[L].name),h("span","pill","⭐ "+N(lvl)));
    const pr=h("div","prog"),bar=h("i");bar.style.width=(Q/qs.length*100)+"%";pr.appendChild(bar);
    const qq=h("div","q",q.q),ans=h("div","ans"),ch=h("div","cheer");const opts=optionsOf(q);let locked=false;
    const finish=(ok,b)=>{if(locked)return;locked=true;stopTimer();
      if(ok){b.classList.add("ok");SND.ok();lvl++;ch.textContent=CHEER[Math.floor(Math.random()*5)]}
      else{if(b)b.classList.add("no");SND.no();ch.textContent=b?"لا بأس، الإجابة الصحيحة مظلّلة":"انتهى الوقت ⏰";[...ans.children].forEach((x,k)=>{if(opts[k].ok)x.classList.add("ok")})}
      setTimeout(()=>{Q++;Q<qs.length?ask():done()},ok?1100:2000)};
    opts.forEach(o=>{const b=h("button","a",o.t);b.onclick=()=>finish(o.ok,b);ans.appendChild(b)});
    put(root,hud,pr,timerBar(()=>finish(false,null)),qq,ans,ch)}
  function done(){const r=lvl/qs.length,passed=r>=.6,last=!chain||L>=levels.length-1;
    if(passed&&last)return endScreen("أحسنت! 🎉",[starsEl(r),h("p","sub","أجبت "+N(lvl)+" من "+N(qs.length))]);
    clear();passed?SND.up():SND.no();
    put(root,h("h1","big",passed?"انفتح المستوى التالي!":"حاول مرة أخرى 💪"),starsEl(r),h("p","sub","أجبت "+N(lvl)+" من "+N(qs.length)));
    root.appendChild(goBtn(passed?"المستوى التالي":"أعد المستوى",()=>passed?solo(L+1,true):solo(L,chain)))}
  intro()
}

// ===== مجموعات: أسئلة بالدور =====
function board(teams,turn){const r=h("div","score");r.style.gridTemplateColumns="repeat("+teams.length+",minmax(0,1fr))";
  teams.forEach((t,i)=>{const d=h("div","sc "+t.c+(i===turn?" on":""));put(d,h("b","",t.n.replace("الفريق ","")),h("strong","",N(t.s)));r.appendChild(d)});return r}
function teamQuiz(teams,pool){
  const per=Math.max(2,Math.floor(Math.min(pool.length,16)/teams.length));
  const qs=shuf(pool).slice(0,per*teams.length);let Q=0,turn=0;
  function ask(){clear();const q=qs[Q],t=teams[turn];
    const qq=h("div","q",q.q),ans=h("div","ans"),ch=h("div","cheer","دور "+t.n);const opts=optionsOf(q);let locked=false;
    const finish=(ok,b)=>{if(locked)return;locked=true;stopTimer();
      if(ok){b.classList.add("ok");SND.ok();t.s++;ch.textContent="نقطة لـ"+t.n+"! 🎉"}
      else{if(b)b.classList.add("no");SND.no();ch.textContent=b?"ليست صحيحة":"انتهى الوقت ⏰";[...ans.children].forEach((x,k)=>{if(opts[k].ok)x.classList.add("ok")})}
      setTimeout(()=>{Q++;turn=(turn+1)%teams.length;Q<qs.length?ask():done()},ok?1300:2000)};
    opts.forEach(o=>{const b=h("button","a",o.t);b.onclick=()=>finish(o.ok,b);ans.appendChild(b)});
    put(root,board(teams,turn),h("p","sub","سؤال "+N(Q+1)+" من "+N(qs.length)),timerBar(()=>finish(false,null)),qq,ans,ch)}
  function done(){const top=Math.max(...teams.map(t=>t.s)),w=teams.filter(t=>t.s===top);
    endScreen(w.length>1?"تعادل! 🤝":"فاز "+w[0].n+"! 🏆",[board(teams,-1)])}
  if(qs.length<teams.length){root.textContent="لا توجد أسئلة كافية.";return}
  ask()
}

// ===== بطاقات الذاكرة (فردي أو بالدور) =====
function memory(teams){clear();
  const ps=shuf(pairs).slice(0,8),cards=shuf(ps.flatMap((p,i)=>[{t:p.a,i,s:"a"},{t:p.b,i,s:"b"}]));
  let open=[],found=0,moves=0,busy=false,turn=0;
  const info=h("div"),grid=h("div","mgrid");grid.style.gridTemplateColumns="repeat("+(cards.length<=6?3:4)+",minmax(0,1fr))";
  const head=()=>{info.innerHTML="";if(teams)info.appendChild(board(teams,turn));else info.appendChild(h("p","sub","المحاولات: "+N(moves)))};head();
  cards.forEach(c=>{const b=h("button","mc "+c.s);put(b,h("span","front","؟"),h("span","back",c.t));
    b.onclick=()=>{if(busy||b.classList.contains("open"))return;SND.tap();b.classList.add("open");open.push([b,c]);
      if(open.length===2){moves++;const[[b1,c1],[b2,c2]]=open;
        if(c1.i===c2.i&&c1.s!==c2.s){SND.ok();b1.classList.add("done");b2.classList.add("done");open=[];found++;if(teams)teams[turn].s++;head();
          if(found===ps.length)setTimeout(()=>teams?endScreen((()=>{const top=Math.max(...teams.map(t=>t.s)),w=teams.filter(t=>t.s===top);return w.length>1?"تعادل! 🤝":"فاز "+w[0].n+"! 🏆"})(),[board(teams,-1)]):endScreen("طابقت كل البطاقات! 🎉",[starsEl(moves<=ps.length*1.5?1:moves<=ps.length*2.2?.7:.3),h("p","sub","عدد المحاولات: "+N(moves))]),700)}
        else{busy=true;SND.no();setTimeout(()=>{b1.classList.remove("open");b2.classList.remove("open");open=[];busy=false;if(teams)turn=(turn+1)%teams.length;head()},1100)}}};
    grid.appendChild(b)});
  put(root,info,grid)
}

if(!allQ.length&&pairs.length<3)root.textContent="لا توجد أسئلة.";else setup(0);
})();
