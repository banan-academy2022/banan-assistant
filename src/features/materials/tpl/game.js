(function(){
const D=DATA;const root=document.getElementById("app");root.className="scr";
const MODE=OPTS.mode||"levels";
// الأسئلة: من المستويات (لعبة) أو من أقسام الكويز
let levels=(D.levels||[]).filter(l=>l.questions&&l.questions.length);
if(!levels.length&&D.sections){const qs=[];D.sections.forEach(s=>(s.items||[]).forEach(it=>{if(s.type==="mcq"&&it.options)qs.push({type:"mcq",q:it.q,options:it.options,answer:it.answer});else if(s.type==="tf")qs.push({type:"tf",q:it.q,answer:!!it.answer})}));if(qs.length)levels=[{name:"الكويز",questions:qs}]}
const allQ=levels.flatMap(l=>l.questions);
let music=null;
const snd=h("button","snd","🔊 الصوت");document.body.appendChild(snd);
snd.onclick=()=>{window.MUTE=!window.MUTE;snd.textContent=window.MUTE?"🔈 بلا صوت":"🔊 الصوت";if(window.MUTE)stopMusic();else if(MODE!=="memory")startMusic()};
function startMusic(){stopMusic();const n=[523,587,659,784,880,784,659,587];let i=0;music=setInterval(()=>{tone(n[i++%n.length],.28,"sine",.04)},420)}
function stopMusic(){if(music)clearInterval(music);music=null}
function clear(){root.innerHTML=""}
const CHEER=["أحسنت! 🌟","رائع!","ممتاز!","بطل!","إجابة صحيحة!"];
function optionsOf(q){return q.type==="tf"?[{t:"صح",ok:q.answer===true},{t:"خطأ",ok:q.answer===false}]:shuf((q.options||[]).map((t,i)=>({t,ok:i===q.answer})))}
function starsEl(r){const s=h("div","stars");const n=r>=.9?3:r>=.6?2:r>0?1:0;for(let i=0;i<3;i++)s.appendChild(h("span",i<n?"":"off","★"));return s}

/* ===== المستويات المتدرجة ===== */
function levelsGame(){
  let L=0,Q=0,score=0,lvl=0,qs=[];
  function start(){clear();put(root,h("h1","big",D.title||"لعبة"),h("p","sub",D.intro||"أجب عن الأسئلة واجمع النجوم!"));
    if(levels.length>1)root.appendChild(h("p","sub","المستويات: "+levels.map(l=>l.name).join(" ← ")));
    const b=h("button","go","ابدأ اللعب");b.onclick=()=>{ac();SND.up();startMusic();L=0;score=0;level()};root.appendChild(b)}
  function level(){Q=0;lvl=0;qs=shuf(levels[L].questions);clear();
    put(root,h("h1","big",levels[L].name),h("p","sub",levels.length>1?"المستوى "+(L+1)+" من "+levels.length+" — تحتاج نجمتين لفتح المستوى التالي":qs.length+" أسئلة"));
    const b=h("button","go","هيا!");b.onclick=()=>{SND.tap();ask()};root.appendChild(b)}
  function ask(){clear();const q=qs[Q];
    const hud=h("div","hud");put(hud,h("span","pill",levels[L].name),h("span","pill","⭐ "+score));
    const pr=h("div","prog"),bar=h("i");bar.style.width=(Q/qs.length*100)+"%";pr.appendChild(bar);
    const qq=h("div","q",q.q),ans=h("div","ans"),ch=h("div","cheer");const opts=optionsOf(q);let locked=false;
    opts.forEach(o=>{const b=h("button","a",o.t);b.onclick=()=>{if(locked)return;locked=true;
      if(o.ok){b.classList.add("ok");SND.ok();score++;lvl++;ch.textContent=CHEER[Math.floor(Math.random()*5)]}
      else{b.classList.add("no");SND.no();ch.textContent="لا بأس، الإجابة الصحيحة مظلّلة";[...ans.children].forEach((x,k)=>{if(opts[k].ok)x.classList.add("ok")})}
      setTimeout(()=>{Q++;Q<qs.length?ask():done()},o.ok?1100:2000)};ans.appendChild(b)});
    put(root,hud,pr,qq,ans,ch)}
  function done(){clear();const r=lvl/qs.length,passed=r>=.6,last=L>=levels.length-1;
    if(passed&&last){SND.win();stopMusic()}else if(passed)SND.up();else SND.no();
    const title=!passed?"حاول مرة أخرى 💪":last?"أنهيت اللعبة! 🎉":"أحسنت! انفتح المستوى التالي";
    put(root,h("h1","big",title),starsEl(r),h("p","sub","أجبت "+lvl+" من "+qs.length+(passed&&last?" — مجموع النجوم: "+score:"")));
    const b=h("button","go",!passed?"أعد المستوى":last?"العب مرة أخرى":"المستوى التالي");
    b.onclick=()=>{SND.tap();if(!passed)level();else if(last)start();else{L++;level()}};root.appendChild(b)}
  start();
}

/* ===== سباق الفريقين ===== */
function raceGame(){
  const T=[{n:"الفريق الأخضر",c:"g",s:0},{n:"الفريق الذهبي",c:"y",s:0}];
  let qs=[],Q=0,turn=0;
  function start(){clear();T.forEach(t=>t.s=0);
    put(root,h("h1","big","سباق الفريقين"),h("p","sub",D.title||""),h("p","sub","يتناوب الفريقان على الأسئلة. الإجابة الصحيحة = نقطة."));
    const row=h("div","teams");T.forEach(t=>row.appendChild(h("div","team "+t.c,t.n)));root.appendChild(row);
    const b=h("button","go","ابدأ السباق");b.onclick=()=>{ac();SND.up();startMusic();qs=shuf(allQ).slice(0,Math.min(12,allQ.length-allQ.length%2||allQ.length));Q=0;turn=0;ask()};root.appendChild(b)}
  function board(){const r=h("div","score");T.forEach((t,i)=>{const d=h("div","sc "+t.c+(i===turn?" on":""));put(d,h("b","",t.n),h("strong","",String(t.s)));r.appendChild(d)});return r}
  function ask(){clear();const q=qs[Q],t=T[turn];
    const qq=h("div","q",q.q),ans=h("div","ans"),ch=h("div","cheer","دور "+t.n);const opts=optionsOf(q);let locked=false;
    opts.forEach(o=>{const b=h("button","a",o.t);b.onclick=()=>{if(locked)return;locked=true;
      if(o.ok){b.classList.add("ok");SND.ok();t.s++;ch.textContent="نقطة لـ"+t.n+"! 🎉"}
      else{b.classList.add("no");SND.no();ch.textContent="ليست صحيحة";[...ans.children].forEach((x,k)=>{if(opts[k].ok)x.classList.add("ok")})}
      setTimeout(()=>{Q++;turn=1-turn;Q<qs.length?ask():done()},o.ok?1300:2000)};ans.appendChild(b)});
    put(root,board(),h("p","sub","سؤال "+(Q+1)+" من "+qs.length),qq,ans,ch)}
  function done(){clear();SND.win();stopMusic();
    const w=T[0].s===T[1].s?null:T[0].s>T[1].s?T[0]:T[1];
    put(root,h("h1","big",w?"فاز "+w.n+"! 🏆":"تعادل! 🤝"),board());
    const b=h("button","go","سباق جديد");b.onclick=()=>{SND.tap();start()};root.appendChild(b)}
  if(allQ.length<2){root.textContent="لا توجد أسئلة كافية للسباق.";return}
  start();
}

/* ===== بطاقات الذاكرة ===== */
function memoryGame(){
  let pairs=(D.pairs||[]).filter(p=>p&&p.a&&p.b);
  if(pairs.length<3)pairs=allQ.filter(q=>q.type==="mcq"&&q.q.length<40).map(q=>({a:q.q,b:q.options[q.answer]}));
  pairs=shuf(pairs).slice(0,8);
  if(pairs.length<3){root.textContent="لا توجد أزواج كافية لبطاقات الذاكرة.";return}
  function start(){clear();
    put(root,h("h1","big","بطاقات الذاكرة"),h("p","sub",D.title||""),h("p","sub","اقلب بطاقتين، وطابق كل كلمة بما يناسبها."));
    const b=h("button","go","ابدأ");b.onclick=()=>{ac();SND.up();play()};root.appendChild(b)}
  function play(){clear();
    const cards=shuf(pairs.flatMap((p,i)=>[{t:p.a,i,s:"a"},{t:p.b,i,s:"b"}]));
    let open=[],found=0,moves=0,busy=false;
    const info=h("p","sub","المحاولات: 0"),grid=h("div","mgrid");
    grid.style.gridTemplateColumns="repeat("+(cards.length<=6?3:4)+",minmax(0,1fr))";
    cards.forEach(c=>{const b=h("button","mc "+c.s);const f=h("span","front","؟"),bk=h("span","back",c.t);put(b,f,bk);
      b.onclick=()=>{if(busy||b.classList.contains("open"))return;SND.tap();b.classList.add("open");open.push([b,c]);
        if(open.length===2){moves++;info.textContent="المحاولات: "+moves;const[[b1,c1],[b2,c2]]=open;
          if(c1.i===c2.i&&c1.s!==c2.s){SND.ok();b1.classList.add("done");b2.classList.add("done");open=[];found++;
            if(found===pairs.length)setTimeout(done.bind(null,moves),700)}
          else{busy=true;SND.no();setTimeout(()=>{b1.classList.remove("open");b2.classList.remove("open");open=[];busy=false},1100)}}};
      grid.appendChild(b)});
    put(root,info,grid)}
  function done(moves){clear();SND.win();
    put(root,h("h1","big","أحسنت! طابقت كل البطاقات 🎉"),starsEl(moves<=pairs.length*1.5?1:moves<=pairs.length*2.2?.7:.3),h("p","sub","عدد المحاولات: "+moves));
    const b=h("button","go","العب مرة أخرى");b.onclick=()=>{SND.tap();play()};root.appendChild(b)}
  start();
}

if(MODE==="race")raceGame();else if(MODE==="memory")memoryGame();
else if(!levels.length)root.textContent="لا توجد أسئلة.";else levelsGame();
})();
