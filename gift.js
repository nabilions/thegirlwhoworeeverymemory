const $=s=>document.querySelector(s), id=s=>$('#'+s)
const [hero,stage,reader,pages,covers,pos]=['hero','stage','reader','pages','covers','pos'].map(id)
const spine=id("spine-template").innerHTML
let front="./front.png",back="./back.png",pdf,n=1,scrolling=false,zoom=1,io,edition={},progress='memory-book-v2',busy=false
const img=(url,c)=>'<img src="'+url+'" alt="'+c+'" class="'+c+'">'
const book=()=>'<div class="book">'+img(front,'front')+spine+img(back,'back')+'<div class="edge"></div><div class="top"></div></div>'
hero.innerHTML=book()
document.querySelectorAll('.exit').forEach(b=>b.onclick=()=>b.closest('dialog').close())
function preview(i){
 document.querySelectorAll('#tabs button').forEach((b,j)=>b.classList.toggle('on',i===j))
 stage.innerHTML=['<div class="scene">'+book()+'</div>',img(front,'front'),spine,img(back,'back'),'<div class="wrap">'+img(back,'back')+spine+img(front,'front')+'</div>'][i]
 id('hint').textContent=i?'':'Drag to rotate'
 let start,angle=-23
 stage.onpointerdown=e=>{if(i)return;e.preventDefault();stage.setPointerCapture(e.pointerId);start=e.clientX-angle*2}
 stage.onpointermove=e=>{if(!i&&stage.hasPointerCapture(e.pointerId)){angle=(e.clientX-start)/2;$('#stage .book').style.transform='rotateX(4deg) rotateY('+angle+'deg)'}}
}
document.querySelectorAll('#tabs button').forEach((b,j)=>b.onclick=()=>preview(j))
id('gallery').onclick=()=>{preview(0);covers.showModal()}
async function engine(){const lib=await import('./pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.min.mjs',import.meta.url).href;return lib}
async function load(){
 const lib=await engine()
 const parts=await Promise.all(Array.from({length:6},(_,i)=>fetch('./read-0'+i).then(r=>{if(!r.ok)throw new Error('Missing book asset');return r.arrayBuffer()})))
 const data={data:new Uint8Array(await new Blob(parts).arrayBuffer())}
 pdf=await lib.getDocument({...data,isEvalSupported:false}).promise
 pos.max=pdf.numPages;id('count').textContent='/ '+pdf.numPages
}
async function draw(i,width){
 const c=document.createElement('canvas'),ctx=c.getContext('2d')
 if(i===1||i===pdf.numPages){
 const a=new Image();a.src=i===1?front:back;await a.decode();c.width=a.width;c.height=a.height;ctx.drawImage(a,0,0);return c}
 const page=await pdf.getPage(i),viewport=page.getViewport({scale:width/page.getViewport({scale:1}).width})
 c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height)
 await page.render({canvasContext:ctx,viewport}).promise
 return c
}
const ready=(async()=>{
 try{n=Number(localStorage.getItem(progress))||1}catch{}
 if(n>1)id('open').textContent='Continue reading  ⟶'
})()
async function drawCover(i){let save=edition;edition={};try{return await draw(i,850)}finally{edition=save}}
const format=id('format'),motion=id('motion'),curtain=id('curtain')
const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
format.value=innerWidth<760?'single':'pair'
try{const prefs=JSON.parse(localStorage.getItem('memory-layout'));if(prefs){format.value=prefs[0];motion.value=prefs[1]}}catch{}
const pair=()=>format.value==='pair',focusMode=()=>format.value==='focus'
const align=i=>!pair()||i===1||i===pdf.numPages?i:i-i%2
const after=i=>i===1||!pair()?i+1:Math.min(i+2,pdf.numPages)
const target=d=>d===1?after(align(n)):align(align(n)-1)
let width,drag,turn,resize,run=0,flipID=0,focusFull=false
const cache=new Map()
function render(i,w){
 const resolution=Math.min(2050,Math.ceil(w*Math.max(2,devicePixelRatio))),key=i+'-'+resolution
 if(!cache.has(key)){
 cache.set(key,draw(i,resolution).catch(e=>{cache.delete(key);throw e}))
 if(cache.size>7)cache.delete(cache.keys().next().value)
 }
 return cache.get(key)
}
function mark(i){
 pos.value=n=i
 id('prev').disabled=align(n)===1
 id('next').disabled=align(n)===pdf.numPages
 try{localStorage.setItem(progress,n)}catch{}
}
function leaf(i){
 const el=document.createElement('div');el.className='leaf';el.dataset.i=i
 el.style.width=width+'px';el.style.height=width*(i===1||i===pdf.numPages?1.595:1.419)+'px'
 return el
}
async function paint(el){
 if(el.childElementCount||el.pending)return
 el.pending=true
 try{
 const c=await render(+el.dataset.i,width)
 if(el.isConnected&&el.visible){const copy=c.cloneNode();copy.getContext('2d').drawImage(c,0,0);el.replaceChildren(copy)}
 }catch{el.textContent='Tap to retry';el.onclick=()=>{el.textContent='';paint(el)}}
 finally{el.pending=false}
}
function spread(i){
 const row=document.createElement('div');row.className='row';row.id='r'+i;row.append(leaf(i))
 if(pair()&&i!==1&&i+1<pdf.numPages)row.append(leaf(i+1))
 return row
}
function showRow(row){
 for(const el of row.children){el.visible=true;paint(el)}
}
function preload(){
 if(scrolling||!reader.open||!pdf)return
 for(const d of [1,-1]){
 const i=target(d)
 if(i<1||i>pdf.numPages||i===align(n))continue
 render(i,width).catch(()=>{})
 if(pair()&&i!==1&&i+1<pdf.numPages)render(i+1,width).catch(()=>{})
 }
}
function stopTurn(){
 flipID++;drag=null
 if(turn){turn.old.remove();turn.sheet.remove();turn=null}
}
function layout(i=n){
 if(!reader.open||!pdf||busy)return
 stopTurn();io?.disconnect();pages.replaceChildren()
 scrolling=motion.value==='scroll'
 pages.classList.toggle('vertical',scrolling)
 pages.style.overflow=scrolling||zoom>1?'auto':'hidden'
 pages.style.touchAction=zoom>1?'auto':'pan-y pinch-zoom'
 mark(Math.max(1,Math.min(pdf.numPages,Math.round(i)||1)))
 const gap=focusMode()?5:26
 width=Math.min((pages.clientWidth-gap)/(pair()?2:1),scrolling?(focusMode()?930:660):(pages.clientHeight-gap)/((align(n)===1||align(n)===pdf.numPages)?1.595:1.419))*zoom
 if(scrolling){
 io=new IntersectionObserver(entries=>{for(const {target:t,isIntersecting:v} of entries){
 t.visible=v;if(v)paint(t);else t.replaceChildren()
 }},{root:pages,rootMargin:'60% 0px'})
 for(let j=1;j<=pdf.numPages;){
 const row=spread(j);pages.append(row)
 for(const el of row.children)io.observe(el)
 j+=row.childElementCount
 }
 pages.scrollTop=id('r'+align(n)).offsetTop-(focusMode()?2:12)
 }else{
 const row=spread(align(n));pages.append(row);showRow(row);pages.scrollTop=0;preload()
 }
 pages.scrollLeft=0
}
pages.onscroll=()=>{
 if(!scrolling||!reader.open||busy||!pages.firstElementChild)return
 const y=pages.scrollTop+Math.min(pages.clientHeight*.48,width*.65)
 const row=Array.from(pages.children).find(r=>r.offsetTop+r.offsetHeight>y)||pages.lastElementChild
 const i=pages.scrollHeight-pages.clientHeight-pages.scrollTop<2?pdf.numPages:+row.id.slice(1)
 if(i&&i!==align(n))mark(i)
}
function begin(d){
 if(turn||busy||scrolling||zoom>1||reduced()||!pdf)return
 const i=target(d)
 if(i<1||i>pdf.numPages||i===align(n))return
 const old=pages.firstElementChild,row=spread(i)
 const moving=d>0?old.lastElementChild:old.firstElementChild
 const rect=moving.getBoundingClientRect(),bounds=pages.getBoundingClientRect(),box=old.getBoundingClientRect()
 const two=old.children.length===2&&row.children.length===2
 const sheet=document.createElement('div');sheet.className='turning'
 Object.assign(sheet.style,{left:rect.left-bounds.left+'px',top:rect.top-bounds.top+'px',width:rect.width+'px',height:rect.height+'px',transformOrigin:d>0?'left center':'right center'})
 sheet.style.setProperty('--angle',d>0?'90deg':'270deg')
 Object.assign(old.style,{position:'absolute',left:box.left-bounds.left+'px',top:box.top-bounds.top+'px',margin:'0',zIndex:1,boxShadow:'none',background:'none'})
 old.insertBefore(document.createElement('div'),moving).style.cssText='width:'+rect.width+'px;height:'+rect.height+'px'
 sheet.append(moving)
 if(two){
 const reverse=leaf(d>0?i:i+1);reverse.style.transform='rotateY(180deg)';sheet.append(reverse)
 }
 pages.prepend(row);pages.append(sheet);showRow(row);showRow(sheet)
 turn={old,sheet,row,d,i,two,p:0}
 fold(0)
}
function fold(p){
 const {sheet,old,d,two}=turn
 turn.p=p
 const angle=p*(two?180:105)
 sheet.style.transform='perspective('+Math.max(1250,width*5.5)+'px) rotateY('+(-d*angle)+'deg)'
 sheet.style.setProperty('--shade',Math.sin(p*Math.PI))
 old.style.opacity=two?1:Math.max(0,1-p*2)
}
function finish(commit){
 if(!turn)return
 const t=turn,seq=++flipID,from=t.p,start=performance.now(),end=commit?1:0
 const duration=Math.max(130,Math.abs(end-from)*(t.two?570:430))
 function frame(now){
 if(seq!==flipID)return
 const f=Math.min(1,(now-start)/duration)
 fold(from+(end-from)*(.5-.5*Math.cos(Math.PI*f)))
 if(f<1)return requestAnimationFrame(frame)
 if(commit){const cover=[1,pdf.numPages].some(i=>i===n||i===t.i);mark(t.i);stopTurn();if(cover)layout();else preload()}else layout()
 }
 requestAnimationFrame(frame)
}
function go(d){
 if(!pdf||busy||turn)return
 const i=target(d)
 if(i<1||i>pdf.numPages||i===align(n))return
 if(scrolling){id('r'+i).scrollIntoView({block:'start',behavior:reduced()?'instant':'smooth'});return}
 begin(d)
 if(turn)finish(true);else layout(i)
}
id('next').onclick=()=>go(1);id('prev').onclick=()=>go(-1)
pos.onchange=()=>layout(+pos.value);pos.onkeydown=e=>{if(e.key==='Enter')pos.blur()}
function display(choose=false){
 reader.classList.toggle('focus',focusMode())
 reader.classList.toggle('quiet',focusMode())
 if(choose&&focusMode()&&document.fullscreenEnabled&&!document.fullscreenElement){
 focusFull=true;document.documentElement.requestFullscreen().catch(()=>focusFull=false)
 }else if(!focusMode()&&focusFull){focusFull=false;if(document.fullscreenElement)document.exitFullscreen()}
}
format.onchange=motion.onchange=e=>{
 try{localStorage.setItem('memory-layout',JSON.stringify([format.value,motion.value]))}catch{}
 zoom=1;display(e.target===format);layout()
}
id('reveal').onclick=()=>reader.classList.remove('quiet')
for(let d of [-1,1])id(d<0?'less':'more').onclick=()=>{zoom=Math.min(3,Math.max(.75,zoom+d*.25));layout()}
if(!document.fullscreenEnabled)id('full').hidden=true
id('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{})
pages.onpointerdown=e=>{
 if(busy||turn||!e.isPrimary||e.button!==0||!pdf)return
 drag={x:e.clientX,y:e.clientY,time:performance.now(),id:e.pointerId}
 if(!scrolling&&zoom<=1)pages.setPointerCapture(e.pointerId)
}
pages.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||scrolling||zoom>1)return
 const dx=drag.x-e.clientX
 if(Math.abs(dx)>8&&!turn)begin(Math.sign(dx))
 if(turn)fold(Math.min(.99,Math.max(0,dx*turn.d/width)))
}
pages.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return
 const dx=drag.x-e.clientX,dy=Math.abs(drag.y-e.clientY),elapsed=performance.now()-drag.time;drag=null
 const commit=Math.abs(dx)>Math.min(width*.25,100)||(elapsed<420&&Math.abs(dx)>30)
 if(turn){finish(commit&&dx*turn.d>0);return}
 if(!scrolling&&zoom<=1&&commit){go(Math.sign(dx));return}
 if(dy<8&&Math.abs(dx)<8){
 if(focusMode())reader.classList.toggle('quiet')
 else if(!scrolling&&zoom<=1){if(e.clientX<innerWidth*.24)go(-1);if(e.clientX>innerWidth*.76)go(1)}
 }
}
pages.onpointercancel=()=>{if(drag&&turn)finish(false);drag=null}
document.onkeydown=e=>{if(reader.open&&!e.target.matches('input,select')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();go(e.key==='ArrowRight'?1:-1)}}
window.onresize=()=>{clearTimeout(resize);resize=setTimeout(()=>layout(),120)}
reader.onclose=()=>{
 run++;busy=false;stopTurn();io?.disconnect();pages.replaceChildren();curtain.hidden=true
 if(document.fullscreenElement)document.exitFullscreen();focusFull=false
 if(n>1)id('open').textContent='Continue reading  ⟶'
}
let loading
hero.onclick=id('open').onclick=async()=>{
 if(busy||reader.open)return
 const seq=++run
 busy=true;reader.showModal();display(true);id('lid').src=front;curtain.hidden=false
 try{
 const delay=new Promise(r=>setTimeout(r,reduced()?0:1230))
 await Promise.all([delay,ready.then(()=>pdf||(loading??=load().finally(()=>loading=null)))])
 if(seq!==run)return
 busy=false;layout()
 const anim=curtain.animate([{opacity:1},{opacity:0}],{duration:reduced()?0:300})
 await anim.finished
 if(seq===run)curtain.hidden=true
 }catch{if(seq===run){busy=false;curtain.hidden=true;pages.innerHTML='<p>Couldn’t open the book. Go home and try again.</p>'}}
}
hero.onkeydown=e=>{if(e.key==='Enter')hero.click()}
