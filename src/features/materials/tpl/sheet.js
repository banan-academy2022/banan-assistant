(function(){
const D=DATA,app=document.getElementById("app");
const isExam=OPTS.kind==="exam"||OPTS.kind==="quiz",isB=OPTS.version==="B";
const EXAM={daily:"امتحان يومي",twoMonth:"امتحان الشهرين",final:"الامتحان النهائي"};
const pg=put(document.body.appendChild(h("div","page")));
const hd=h("div","hd"),r1=h("div","r1");
let brand;if(OPTS.logo){brand=h("img","logo");brand.src=OPTS.logo;brand.alt="أكاديمية بنان الإبداعية"}else brand=h("span","ac","أكاديمية بنان الإبداعية");
const label=(OPTS.kind==="quiz"?"كويز":isExam?(EXAM[D.examType]||"امتحان"):"ورقة عمل")+(OPTS.version?" — نموذج "+(isB?"ب":"أ"):"");
put(r1,brand,h("span","kd",label));
const total=(D.sections||[]).reduce((s,x)=>s+(+x.marks||0),0);
const meta=h("div","meta");
const m=[["اسم الطالب: ",""],["الصف: ",D.grade||""],["المادة: ",D.subject||""],["التاريخ: ",""]];
if(isExam){m.push(["الزمن: ",D.duration||""]);m.push(["العلامة: ","…… / "+(total||"")])}
m.forEach(([a,b])=>meta.appendChild(h("span","",a+b)));
put(hd,r1,h("h1","",D.title||""),meta);pg.appendChild(hd);
if(D.wordBox&&D.wordBox.length){const b=h("div","box");b.appendChild(h("b","","صندوق الكلمات"));const w=h("div","ws");D.wordBox.forEach(x=>w.appendChild(h("span","","• "+x)));b.appendChild(w);pg.appendChild(b)}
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
  put(t,h("span","","السؤال "+(ORD[si]||si+1)+": "+(s.title||"")),isExam&&s.marks?h("span","","("+s.marks+(+s.marks>10||+s.marks<3?" علامة)":" علامات)")):null);
  sec.appendChild(t);if(s.instructions)sec.appendChild(h("p","ins",s.instructions));
  const kl=[];
  if(s.type==="match"){
    const pairs=s.pairs||[],bs=shuf(pairs.map((p,i)=>({t:p.b,i}))),g=h("div","match");
    pairs.forEach((p,i)=>{g.appendChild(h("div","",(i+1)+". "+p.a));g.appendChild(h("div","","("+LET[i]+") "+bs[i].t+"   (   )"))});
    pairs.forEach((p,i)=>{const L=bs.findIndex(x=>x.i===i);kl.push((i+1)+" ← "+LET[L])});
    sec.appendChild(g);
  }else{
    const ol=h("ol","items");
    (s.items||[]).forEach((it,ii)=>{
      const li=h("li");
      if(it.img&&/^https:\/\//.test(it.img)&&!(ii>0&&(s.items[ii-1]||{}).img===it.img)){const im=document.createElement("img");im.src=it.img;im.className="qimg";im.alt="";li.appendChild(im)}
      if(s.type==="mcq"){li.appendChild(h("div","",it.q));const o=h("div","ops");(it.options||[]).forEach((x,k)=>{const sp=h("span","",x);sp.dataset.l=LET[k];o.appendChild(sp)});li.appendChild(o);kl.push((ii+1)+") "+LET[it.answer]+" — "+(it.options||[])[it.answer])}
      else if(s.type==="tf"){li.appendChild(h("span","",it.q));li.appendChild(h("span","tf","(      )"));kl.push((ii+1)+") "+(it.answer?"صح":"خطأ")+(it.fix?" — "+it.fix:""))}
      else if(s.type==="fill"){li.appendChild(h("span","",it.q));kl.push((ii+1)+") "+it.answer)}
      else if(s.type==="dict"){li.appendChild(h("div","ln"));kl.push((ii+1)+") "+(it.answer||""))}
      else if(s.type==="order"){const w=[].concat(it.items||[]);const sh=w.slice().reverse();if(sh.length>2)sh.push(sh.shift());li.appendChild(h("span","",(it.q||"رتّب الكلمات")+":  "+sh.join("  /  ")));li.appendChild(h("div","ln"));kl.push((ii+1)+") "+w.join(" "))}
      else if(s.type==="pick"){li.appendChild(h("span","",it.q.replace(/^اضغط (في النص )?على/,"استخرج من النص")+" "));li.appendChild(h("span","",".................."));kl.push((ii+1)+") "+[].concat(it.answer||[]).join(" أو "))}
      else{li.appendChild(h("div","",it.q));for(let k=0;k<(it.lines||2);k++)li.appendChild(h("div","ln"));kl.push((ii+1)+") "+(it.answer||""))}
      ol.appendChild(li)});
    sec.appendChild(ol);
  }
  keys.push(["السؤال "+(ORD[si]||si+1),kl]);pg.appendChild(sec);
});
if(OPTS.key){const k=h("div","key");k.appendChild(h("h2","","مفتاح الإجابة — "+label));keys.forEach(([a,l])=>{const p=h("p");put(p,h("b","",a+": "),h("span","",l.join("   •   ")));k.appendChild(p)});pg.appendChild(k)}
if(!OPTS.preview){const b=h("button","pr","طباعة");b.onclick=()=>window.print();document.body.appendChild(b)}
app.remove();
})();
