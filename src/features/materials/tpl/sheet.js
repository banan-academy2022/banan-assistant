(function(){
const D=DATA,app=document.getElementById("app");
const isExam=OPTS.kind==="exam"||OPTS.kind==="quiz",isB=OPTS.version==="B";
// مادة إنجليزية: كل شيء بالإنجليزية ومن اليسار لليمين (يُعرف من lang أو من غلبة الحروف اللاتينية في الأسئلة)
const _txt=JSON.stringify([D.title,D.sections]);const EN=D.lang==="en"||((_txt.match(/[A-Za-z]/g)||[]).length>2*((_txt.match(/[\u0600-\u06FF]/g)||[]).length));
if(EN){document.documentElement.dir="ltr";document.documentElement.lang="en";document.body.classList.add("en")}
const T=EN?{quiz:"Quiz",exam:"Exam",ws:"Worksheet",form:" — Form ",A:"A",B:"B",name:"Name: ",cls:"Class: ",subj:"Subject: ",date:"Date: ",time:"Time: ",mark:"Mark: ",words:"Word Box",q:"Question ",marks:(n)=>"("+n+(+n===1?" mark)":" marks)"),t:"True",f:"False",order:"Put the words in order",pick:"Find in the text",or:" or ",key:"Answer Key — ",print:"Print"}
:{quiz:"كويز",exam:"امتحان",ws:"ورقة عمل",form:" — نموذج ",A:"أ",B:"ب",name:"اسم الطالب: ",cls:"الصف: ",subj:"المادة: ",date:"التاريخ: ",time:"الزمن: ",mark:"العلامة: ",words:"صندوق الكلمات",q:"السؤال ",marks:(n)=>"("+n+(+n>10||+n<3?" علامة)":" علامات)"),t:"صح",f:"خطأ",order:"رتّب الكلمات",pick:"استخرج من النص",or:" أو ",key:"مفتاح الإجابة — ",print:"طباعة"};
const ORDX=EN?["One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten"]:ORD,LETX=EN?["a","b","c","d","e","f","g","h","i","j"]:LET;
const EXAM=EN?{daily:"Daily Exam",twoMonth:"Midterm Exam",final:"Final Exam"}:{daily:"امتحان يومي",twoMonth:"امتحان الشهرين",final:"الامتحان النهائي"};
const pg=put(document.body.appendChild(h("div","page")));
const hd=h("div","hd"),r1=h("div","r1");
let brand;if(OPTS.logo){brand=h("img","logo");brand.src=OPTS.logo;brand.alt="أكاديمية بنان الإبداعية"}else brand=h("span","ac","أكاديمية بنان الإبداعية");
const label=(OPTS.kind==="quiz"?T.quiz:isExam?(EXAM[D.examType]||T.exam):T.ws)+(OPTS.version?T.form+(isB?T.B:T.A):"");
put(r1,brand,h("span","kd",label));
const total=(D.sections||[]).reduce((s,x)=>s+(+x.marks||0),0);
const meta=h("div","meta");
const m=[[T.name,""],[T.cls,EN&&/[\u0600-\u06FF]/.test(D.grade||"")?"":(D.grade||"")],[T.subj,EN?"English":(D.subject||"")],[T.date,""]];
if(isExam){m.push([T.time,EN&&/[\u0600-\u06FF]/.test(D.duration||"")?"":(D.duration||"")]);m.push([T.mark,"…… / "+(total||"")])}
m.forEach(([a,b])=>meta.appendChild(h("span","",a+b)));
put(hd,r1,h("h1","",D.title||""),meta);pg.appendChild(hd);
if(D.wordBox&&D.wordBox.length){const b=h("div","box");b.appendChild(h("b","",T.words));const w=h("div","ws");D.wordBox.forEach(x=>w.appendChild(h("span","","• "+x)));b.appendChild(w);pg.appendChild(b)}
if(D.instructions){const b=h("div","box");b.textContent=D.instructions;pg.appendChild(b)}
if(D.passage&&D.passage.text){const b=h("div","psg");if(D.passage.title)b.appendChild(h("h3","",D.passage.title));String(D.passage.text).split(/\n+/).filter(Boolean).forEach(x=>b.appendChild(h("p","",x)));pg.appendChild(b)}
// النموذج (ب): نفس الأسئلة بترتيب مختلف وخيارات مبدّلة
const prep=(s)=>{
  if(!isB)return s;
  if(s.type==="match")return s;
  const items=shuf(s.items||[]).map(it=>{
    if(s.type!=="mcq"||!it.options)return it;
    const o=shuf(it.options.map((t,i)=>({t,i})));
    return {...it,options:o.map(x=>x.t),answer:o.findIndex(x=>x.i===it.answer)};
  });
  return {...s,items};
};
const keys=[];
(D.sections||[]).map(prep).forEach((s,si)=>{
  const sec=h("div","sec"),t=h("h2");
  put(t,h("span","",(EN&&/^Question/i.test(s.title||"")?"":T.q+(ORDX[si]||si+1)+": ")+(s.title||"")),isExam&&s.marks?h("span","",T.marks(s.marks)):null);
  sec.appendChild(t);if(s.instructions)sec.appendChild(h("p","ins",s.instructions));
  const kl=[];
  if(s.type==="match"){
    const pairs=s.pairs||[],bs=shuf(pairs.map((p,i)=>({t:p.b,i}))),g=h("div","match");
    pairs.forEach((p,i)=>{g.appendChild(h("div","",(i+1)+". "+p.a));g.appendChild(h("div","","("+LETX[i]+") "+bs[i].t+"   (   )"))});
    pairs.forEach((p,i)=>{const L=bs.findIndex(x=>x.i===i);kl.push((i+1)+(EN?" → ":" ← ")+LETX[L])});
    sec.appendChild(g);
  }else{
    const ol=h("ol","items");
    (s.items||[]).forEach((it,ii)=>{
      const li=h("li");
      if(it.img&&/^https:\/\//.test(it.img)&&!(ii>0&&(s.items[ii-1]||{}).img===it.img)){const im=document.createElement("img");im.src=it.img;im.className="qimg";im.alt="";li.appendChild(im)}
      if(s.type==="mcq"){li.appendChild(h("div","",it.q));const o=h("div","ops");(it.options||[]).forEach((x,k)=>{const sp=h("span","",x);sp.dataset.l=LETX[k];o.appendChild(sp)});li.appendChild(o);kl.push((ii+1)+") "+LETX[it.answer]+" — "+(it.options||[])[it.answer])}
      else if(s.type==="tf"){li.appendChild(h("span","",it.q));li.appendChild(h("span","tf","(      )"));kl.push((ii+1)+") "+(it.answer?T.t:T.f)+(it.fix?" — "+it.fix:""))}
      else if(s.type==="fill"){li.appendChild(h("span","",it.q));kl.push((ii+1)+") "+it.answer)}
      else if(s.type==="dict"){li.appendChild(h("div","ln"));kl.push((ii+1)+") "+(it.answer||""))}
      else if(s.type==="order"){const w=[].concat(it.items||[]);const sh=w.slice().reverse();if(sh.length>2)sh.push(sh.shift());li.appendChild(h("span","",(it.q||T.order)+":  "+sh.join("  /  ")));li.appendChild(h("div","ln"));kl.push((ii+1)+") "+w.join(" "))}
      else if(s.type==="pick"){li.appendChild(h("span","",(EN?it.q.replace(/^(tap|click)( in the text)? on/i,T.pick):it.q.replace(/^اضغط (في النص )?على/,T.pick))+" "));li.appendChild(h("span","",".................."));kl.push((ii+1)+") "+[].concat(it.answer||[]).join(T.or))}
      else{li.appendChild(h("div","",it.q));for(let k=0;k<(it.lines||2);k++)li.appendChild(h("div","ln"));kl.push((ii+1)+") "+(it.answer||""))}
      ol.appendChild(li)});
    sec.appendChild(ol);
  }
  keys.push([T.q+(ORDX[si]||si+1),kl]);pg.appendChild(sec);
});
if(OPTS.key){const k=h("div","key");k.appendChild(h("h2","",T.key+label));keys.forEach(([a,l])=>{const p=h("p");put(p,h("b","",a+": "),h("span","",l.join("   •   ")));k.appendChild(p)});pg.appendChild(k)}
if(!OPTS.preview){const b=h("button","pr",T.print);b.onclick=()=>window.print();document.body.appendChild(b)}
app.remove();
})();
