(function(){
const D=DATA,F=D.format||"doc",root=document.getElementById("app");
const N=x=>Number(x).toLocaleString("ar-EG");
const B=(D.blocks||[]).filter(Boolean);
const of=t=>B.filter(b=>b.t===t);
const COL=["g","y","b","r","p","t"];
function brand(){if(OPTS.logo){const i=h("img","logo");i.src=OPTS.logo;i.alt="أكاديمية بنان الإبداعية";return i}return h("span","ac","أكاديمية بنان الإبداعية")}
function page(cls){const p=h("div","page "+(cls||""));root.appendChild(p);return p}
function header(p,label,small){const hd=h("div","phd"+(small?" sm":""));put(hd,brand(),h("div","ttl",null),h("span","kd",label));
  put(hd.children[1],h("h1","",D.title||""),D.subtitle?h("p","",D.subtitle):null);p.appendChild(hd);return hd}
function nameLine(p){const m=h("div","nm");put(m,h("span","","الاسم: "),h("span","","الصف: "),h("span","","التاريخ: "));p.appendChild(m)}
/* عنصر عام */
function blk(b,i){const c=COL[(i||0)%COL.length];switch(b.t){
  case "h":return h("h2","bh",b.text||b.title);
  case "p":return h("p","bp",b.text);
  case "list":{const w=h("div","bl");if(b.title)w.appendChild(h("h3","",(b.icon?b.icon+" ":"")+b.title));const u=h("ul");(b.items||[]).forEach(x=>u.appendChild(h("li","",x)));w.appendChild(u);if(b.text)w.appendChild(h("p","",b.text));return w}
  case "box":case "know":{const w=h("div","bx "+(b.t==="know"?"know":c));put(w,h("h3","",(b.icon||(b.t==="know"?"💡":""))+" "+(b.title||(b.t==="know"?"هل تعلم؟":""))),b.text?h("p","",b.text):null);if(b.items){const u=h("ul");b.items.forEach(x=>u.appendChild(h("li","",x)));w.appendChild(u)}return w}
  case "q":{const w=h("div","bq");w.appendChild(h("h3","","✏️ "+(b.title||"أسئلة")));const o=h("ol");(b.items||[]).forEach(x=>{const li=h("li","",x);li.appendChild(h("div","ln"));o.appendChild(li)});w.appendChild(o);return w}
  case "table":{const rows=b.rows||[];if(!rows.length)return null;const w=h("div","bt");if(b.title)w.appendChild(h("h3","",b.title));const t=h("table");rows.forEach((r,k)=>{const tr=h("tr");r.forEach(x=>tr.appendChild(h(k?"td":"th","",x)));t.appendChild(tr)});w.appendChild(t);return w}
  case "step":{const w=h("div","bs");put(w,h("b","",N(b.n||i+1)),h("div","",null));put(w.lastChild,b.title?h("h3","",b.title):null,b.text?h("p","",b.text):null);return w}
  case "quote":return h("blockquote","bqt",b.text);
  default:{const w=h("div","bx "+c);put(w,b.title?h("h3","",(b.icon?b.icon+" ":"")+b.title):null,b.text?h("p","",b.text):null);if(b.items){const u=h("ul");b.items.forEach(x=>u.appendChild(h("li","",x)));w.appendChild(u)}return w}
}}
function flow(p,list){let k=0;list.forEach(b=>{const e=blk(b,k);if(e){p.appendChild(e);if(b.t!=="h"&&b.t!=="p")k++}})}
function answers(){if(!OPTS.key||!(D.answers||[]).length)return;const p=page("keyp");p.appendChild(h("h2","bh","🔑 نموذج الإجابة (للمعلم)"));const o=h("ol","ans");D.answers.forEach(a=>{const li=h("li");put(li,h("b","",a.q||""),h("p","",a.a||""));o.appendChild(li)});p.appendChild(o)}
const LABEL={news:"جريدة تعليمية",bulletin:"نشرة إخبارية",coop:"صحيفة تعاونية",mag:"مجلة تعليمية",fold:"مطوية",cube:"مكعب تعليمي",cmap:"خريطة مفاهيم",mind:"خريطة ذهنية",summary:"ملخص بصري",info:"إنفوجرافيك",cards:"بطاقات تعليمية",comic:"قصة مصوّرة",story:"قصة",lab:"تجربة تعليمية",analogy:"تشبيه",misc:"اكتشف المفاهيم الخاطئة",evidence:"مختبر الأدلة",inquiry:"مهمة استقصائية",snakes:"سلّم وثعبان",board:"لعبة لوحة مسار",classgame:"لعبة صفية",stations:"محطات تعلم"};
const lab=LABEL[F]||"مادة مطبوعة";

/* ===== التخطيطات ===== */
const R={
news(){const p=page("news");const m=h("div","mast");put(m,brand(),h("div","",null),h("div","ed","العدد "+N(1)));put(m.children[1],h("h1","",D.title||lab),h("p","",D.subtitle||"جريدة صف — أكاديمية بنان الإبداعية"));p.appendChild(m);
  const hl=B.find(b=>b.t==="h");if(hl)p.appendChild(h("div","headline",hl.text||hl.title));const cols=h("div","cols");flow(cols,B.filter(b=>b!==hl));p.appendChild(cols)},
mag(){const parts=[];let cur=null;B.forEach(b=>{if(b.t==="h"||!cur){cur={h:b.t==="h"?b:null,items:[]};parts.push(cur);if(b.t==="h")return}cur.items.push(b)});
  const cv=page("cover");put(cv,brand(),h("div","ctit",D.title||lab),h("p","csub",D.subtitle||""),h("div","cnum","العدد "+N(1)+" · "+lab));
  const toc=h("ol","toc");parts.forEach(x=>x.h&&toc.appendChild(h("li","",x.h.text||x.h.title)));cv.appendChild(toc);
  parts.forEach((x,i)=>{const p=page("mpage");const bar=h("div","mbar "+COL[i%6]);put(bar,h("span","",x.h?(x.h.text||x.h.title):""),h("small","",N(i+2)));p.appendChild(bar);flow(p,x.items)})},
fold(){const ps=of("panel").slice(0,6);while(ps.length<6)ps.push({title:"",text:""});
  const face=(b,i,cover)=>{const f=h("div","face"+(cover?" cover":""));if(cover){put(f,brand(),h("h1","",D.title||""),D.subtitle?h("p","",D.subtitle):null,h("div","big",b.icon||"📘"))}else{put(f,h("h3","",(b.icon?b.icon+" ":"")+(b.title||"")),b.text?h("p","",b.text):null);if(b.items){const u=h("ul");b.items.forEach(x=>u.appendChild(h("li","",x)));f.appendChild(u)}}return f};
  const out=page("land");out.appendChild(h("div","tip","الوجه الخارجي — اطبع على وجهين واقلب من الحافة القصيرة، ثم اطوِ على الخطوط"));const r1=h("div","tri");put(r1,face(ps[5],5),face(ps[4],4),face(ps[0],0,true));out.appendChild(r1);
  const inn=page("land");inn.appendChild(h("div","tip","الوجه الداخلي"));const r2=h("div","tri");put(r2,face(ps[1],1),face(ps[2],2),face(ps[3],3));inn.appendChild(r2)},
cube(){const ps=of("panel").slice(0,6);while(ps.length<6)ps.push({title:""});const p=page("");header(p,lab,true);p.appendChild(h("p","tip","قصّ على الخط الخارجي، واطوِ على الخطوط المنقطة، والصق الألسنة."));
  const net=h("div","net");const pos=[[1,2],[2,1],[2,2],[2,3],[2,4],[3,2]];
  ps.forEach((b,i)=>{const f=h("div","cf "+COL[i]);f.style.gridRow=pos[i][0];f.style.gridColumn=pos[i][1];put(f,h("b","",(b.icon||"")+" "+(b.title||"")),b.text?h("p","",b.text):null);if(b.items){const u=h("ul");b.items.slice(0,3).forEach(x=>u.appendChild(h("li","",x)));f.appendChild(u)}net.appendChild(f)});
  [[1,1],[1,3],[3,1],[3,3],[2,5]].forEach(([r,c])=>{const t=h("div","tab");t.style.gridRow=r;t.style.gridColumn=c;net.appendChild(t)});p.appendChild(net)},
map(mind){const p=page(mind?"land":"land");header(p,lab,true);const nodes=of("node").slice(0,8);const wrap=h("div","map"+(mind?" mind":""));const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");wrap.appendChild(svg);
  const c=h("div","center",D.center||D.title);wrap.appendChild(c);const n=nodes.length;
  nodes.forEach((b,i)=>{const a=-Math.PI/2+i*2*Math.PI/n;const e=h("div","node "+COL[i%6]);e.style.left=(50+38*Math.cos(a))+"%";e.style.top=(50+38*Math.sin(a))+"%";
    put(e,h("b","",(b.icon?b.icon+" ":"")+(b.title||"")));if(b.items&&b.items.length){const u=h("ul");b.items.slice(0,4).forEach(x=>u.appendChild(h("li","",x)));e.appendChild(u)}if(b.link&&!mind)e.dataset.link=b.link;wrap.appendChild(e)});
  p.appendChild(wrap);flow(p,B.filter(b=>b.t!=="node"));
  requestAnimationFrame(()=>{const r=wrap.getBoundingClientRect();svg.setAttribute("viewBox","0 0 "+r.width+" "+r.height);const cr=c.getBoundingClientRect(),cx=cr.left-r.left+cr.width/2,cy=cr.top-r.top+cr.height/2;
    wrap.querySelectorAll(".node").forEach((e,i)=>{const er=e.getBoundingClientRect(),x=er.left-r.left+er.width/2,y=er.top-r.top+er.height/2;const col=getComputedStyle(e).borderColor;
      const l=document.createElementNS("http://www.w3.org/2000/svg","path");l.setAttribute("d",mind?`M${cx} ${cy} Q${(cx+x)/2} ${cy} ${x} ${y}`:`M${cx} ${cy} L${x} ${y}`);l.setAttribute("stroke",col);l.setAttribute("stroke-width",mind?"7":"2.5");l.setAttribute("fill","none");l.setAttribute("stroke-linecap","round");svg.appendChild(l);
      if(e.dataset.link){const t=document.createElementNS("http://www.w3.org/2000/svg","text");t.setAttribute("x",(cx+x)/2);t.setAttribute("y",(cy+y)/2-4);t.setAttribute("text-anchor","middle");t.setAttribute("class","lk");t.textContent=e.dataset.link;svg.appendChild(t)}})})},
cards(){const p=page("");header(p,lab,true);const g=h("div","cgrid");const tags=[...new Set(of("card").map(c=>c.tag||""))];
  of("card").forEach((b,i)=>{const c=h("div","card "+COL[Math.max(0,tags.indexOf(b.tag||""))%6]);put(c,h("span","tag",b.tag||""),h("b","",(b.icon?b.icon+" ":"")+(b.title||"")),b.text?h("p","",b.text):null);g.appendChild(c)});p.appendChild(g);flow(p,B.filter(b=>b.t!=="card"))},
comic(){const p=page("");header(p,lab,true);const g=h("div","comic");of("panel").forEach((b,i)=>{const c=h("div","cp");put(c,h("span","no",N(i+1)),h("div","scene",b.text||""));
    (b.items||[]).forEach((x,k)=>{const [who,...rest]=String(x).split(":");const bub=h("div","bub "+(k%2?"l":"r"));put(bub,rest.length?h("b","",who.trim()):null,h("span","",rest.length?rest.join(":").trim():x));c.appendChild(bub)});
    if(b.title)c.appendChild(h("div","cap",b.title));g.appendChild(c)});p.appendChild(g);flow(p,B.filter(b=>b.t!=="panel"))},
board(snakes){const p=page("");header(p,lab,true);const n=snakes?20:25;const LAD={3:9,8:14,12:17},SNK={11:4,16:7,19:13};const sp=snakes?{}:D.special||{};
  const g=h("div","brd"+(snakes?"":" path"));g.style.gridTemplateColumns="repeat(5,1fr)";const rows=n/5;
  for(let r=rows-1;r>=0;r--){const row=[];for(let c=0;c<5;c++)row.push(r*5+c+1);if(r%2)row.reverse();row.forEach(k=>{const cell=h("div","bc "+(k===1?"start":k===n?"end":snakes?(LAD[k]?"lad":SNK[k]?"snk":""):["","q","s","c","h"][k%5]));
    put(cell,h("b","",N(k)),k===1?h("small","","البداية"):k===n?h("small","","🏁 النهاية"):snakes?(LAD[k]?h("small","","🪜 اصعد إلى "+N(LAD[k])):SNK[k]?h("small","","🐍 انزل إلى "+N(SNK[k])):null):h("small","",["","","❓ سؤال","🎁 مفاجأة","🤝 تعاون","💡 تلميح"][k%5]||""));g.appendChild(cell)})}
  p.appendChild(g);const rules=B.find(b=>b.t==="list"&&/قواعد|تعليمات/.test(b.title||""));if(rules)p.appendChild(blk(rules,0));
  const cp=snakes?p:page("");if(!snakes)cp.appendChild(h("h2","bh","✂️ بطاقات اللعب — قصّ على الخطوط"));const cg=h("div","cgrid cut");
  of("card").forEach((b,i)=>{const c=h("div","card "+COL[Math.max(0,["سؤال","مفاجأة","تعاون","تلميح","تأكد","تحد"].findIndex(t=>(b.tag||"").includes(t)))]);put(c,h("span","tag",b.tag||"سؤال"),h("b","",b.title||""),b.text?h("p","",b.text):null);cg.appendChild(c)});cp.appendChild(cg);
  flow(cp,B.filter(b=>b.t!=="card"&&b!==rules))},
summary(){const p=page("sum");header(p,lab,true);const g=h("div","sgrid");let k=0;B.forEach(b=>{const e=blk(b,k++);if(e)g.appendChild(e)});p.appendChild(g)},
info(){const p=page("info");const top=h("div","ihd");put(top,brand(),h("h1","",D.title||""),D.subtitle?h("p","",D.subtitle):null);p.appendChild(top);
  let k=0;B.forEach(b=>{const e=blk(b,k++);if(!e)return;const row=h("div","irow "+COL[(k-1)%6]);put(row,h("span","ic",b.icon||N(k)),e);p.appendChild(row)})},
doc(){const p=page("");header(p,lab);if(["misc","evidence","inquiry","lab","stations","coop","classgame"].includes(F))nameLine(p);flow(p,B)},
};
R.bulletin=R.news;R.coop=R.news;R.cmap=()=>R.map(false);R.mind=()=>R.map(true);R.snakes=()=>R.board(true);R.board_=R.board;
const run={news:R.news,bulletin:R.news,coop:R.news,mag:R.mag,fold:R.fold,cube:R.cube,cmap:R.cmap,mind:R.mind,cards:R.cards,comic:R.comic,snakes:()=>R.board(true),board:()=>R.board(false),summary:R.summary,info:R.info}[F]||R.doc;
run();answers();
if(!OPTS.preview){const b=h("button","pr","طباعة");b.onclick=()=>window.print();document.body.appendChild(b)}
})();
