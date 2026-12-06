(function(){
const D=DATA;document.getElementById("app").remove();
const deck=h("div","deck"),slides=D.slides||[];
slides.forEach((s,i)=>{
  const sl=h("section","sl"),c=h("div","card"+(s.kind==="title"?" t1":""));
  const names={concept:"فكرة",words:"صندوق الكلمات",example:"مثال",check:"تحقّق من فهمك",summary:"الخلاصة",fusha:"لغتي الفصحى"};
  if(names[s.kind])c.appendChild(h("span","chip",names[s.kind]));
  if(s.heading)c.appendChild(h("h2","",s.heading));
  if(s.body)c.appendChild(h("p","",s.body));
  if(s.points&&s.points.length){const u=h("ul");s.points.forEach(p=>u.appendChild(h("li","",p)));c.appendChild(u)}
  if(s.words&&s.words.length){const g=h("div","words");s.words.forEach(w=>{const b=h("button","w",w.w);const m=h("small","","اضغط لترى المعنى");b.appendChild(m);b.onclick=()=>{SND.tap();b.classList.toggle("open");m.textContent=b.classList.contains("open")?w.m:"اضغط لترى المعنى"};g.appendChild(b)});c.appendChild(g)}
  if(s.kind==="check"&&s.options){const g=h("div","opts"),fb=h("div","fb");let done=false;
    s.options.forEach((o,k)=>{const b=h("button","op",o);b.onclick=()=>{if(done)return;if(k===s.answer){done=true;b.classList.add("ok");SND.ok();fb.textContent=["أحسنت!","رائع!","إجابة صحيحة، بارك الله فيك!"][Math.floor(Math.random()*3)]}else{b.classList.add("no");SND.no();fb.textContent="حاول مرة أخرى"}};g.appendChild(b)});
    c.appendChild(g);c.appendChild(fb)}
  sl.appendChild(c);deck.appendChild(sl)});
document.body.appendChild(deck);
const nav=h("div","nav"),nx=h("button","","‹"),pv=h("button","","›"),ct=h("span"),fs=h("button","fs","ملء الشاشة");
nx.setAttribute("aria-label","التالي");pv.setAttribute("aria-label","السابق");
put(nav,pv,ct,nx,fs);document.body.appendChild(nav);
let cur=0;const all=[...deck.children];
function go(i){cur=Math.max(0,Math.min(all.length-1,i));all[cur].scrollIntoView({behavior:"smooth",inline:"start",block:"nearest"});ct.textContent=(cur+1)+" / "+all.length}
nx.onclick=()=>{SND.tap();go(cur+1)};pv.onclick=()=>{SND.tap();go(cur-1)};
fs.onclick=()=>{try{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()}catch(e){}};
document.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key===" ")go(cur+1);if(e.key==="ArrowRight")go(cur-1)});
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting&&e.intersectionRatio>.6){cur=all.indexOf(e.target);ct.textContent=(cur+1)+" / "+all.length}}),{root:deck,threshold:[.6]});
all.forEach(s=>io.observe(s));ct.textContent="1 / "+all.length;
})();
