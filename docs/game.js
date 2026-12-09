import {W,H,R,TICKS,ROW_HEIGHT,create,add,step,blank,terrain,rowAt,cameraTop,collapseDelay} from './sim.js';
import {SERVER_URL} from './config.js';

const $ = s=>document.querySelector(s);
const cv=$('canvas'), ctx=cv.getContext('2d');
const room=$('#room'), endpoint=$('#endpoint'), feedback=$('#feedback'), practice=$('#practice');
const query=new URLSearchParams(location.search);
const sameHost=location.protocol==='https:'?'wss:':'ws:';
const fallback=location.hostname.endsWith('.github.io')?'':sameHost+'//'+location.host+'/play';
endpoint.value=query.get('server')||SERVER_URL||fallback;
if (/^[a-z0-9-]{2,20}$/i.test(query.get('room')||'')) room.value=query.get('room');
let mode='menu', state=create(14), socket, playerId, input=blank(), connectedRoom, connectedUrl, previous, received=0;
let top=0, pointer=null, rankingKey='', retryUntil=0, personalBest=0;
try {personalBest=Number(localStorage.getItem('gravity-rift-altitude'))||0;} catch {}
const scoreText=$('#score').firstChild, recordText=$('#record').firstChild;
const cover=$('#cover'), coverTitle=$('#coverTitle').firstChild, coverText=$('#coverText').firstChild;
const practiceText=practice.lastChild;
const menuTitle='Jusqu’où monteras-tu ?';
const menuText='Évite les lasers et lâche les prises orange avant qu’elles cèdent.';
const practiceLabel='Lancer l’ascension';

const keyMap={q:'l',a:'l',arrowleft:'l',d:'r',arrowright:'r',' ':'j',z:'j',w:'j',arrowup:'j'};

function activate(next) {
  mode=next;
  $('#status').textContent=next==='online'?'Salon '+connectedRoom:'Mode entraînement';
  $('#arenaMode').textContent=next==='online'?'SALON '+connectedRoom:'ENTRAÎNEMENT';
  $('#cover').hidden=next!=='menu';
  $('#invite').hidden=next!=='online';
  $('.touch').classList.toggle('active',next!=='menu');
  $('#join').disabled=false;
  if (next!=='menu' && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  top=0; pointer=null; retryUntil=0;
}
function closeConnection() {
  const old=socket;socket=null;
  old?.close();
}
function toMenu() {
  closeConnection();
  input=blank();previous=null;
  state=create(14);
  playerId=null;
  activate('menu');
}
function startPractice() {
  closeConnection();
  feedback.textContent='';
  input=blank();previous=null;
  state=create();
  playerId='local';
  add(state,playerId,$('#name').value.trim()||'Pilote');
  add(state,'bot1','Nova',true);
  add(state,'bot2','Pixel',true);
  activate('practice');
}
function retry() {
  if(mode==='menu') startPractice();
  else retryUntil=performance.now()+240;
}
practice.onclick=retry;
$('#lobby').onsubmit=e=>{
  e.preventDefault();
  let url;
  try {
    url=new URL(endpoint.value.trim()||SERVER_URL||fallback);
    if (!['ws:','wss:'].includes(url.protocol) || url.username || url.password) throw Error();
    if (location.protocol==='https:' && url.protocol!=='wss:') {
      feedback.textContent='Une page HTTPS exige une adresse wss://.';return;
    }
  } catch {
    feedback.textContent='Renseigne l’adresse WebSocket du serveur.';
    endpoint.closest('details').open=true; return;
  }
  closeConnection();
  if (mode==='online') toMenu();
  let client;
  try {client=new WebSocket(url);} catch {feedback.textContent='Adresse WebSocket invalide.';return;}
  socket=client;
  $('#join').disabled=true;
  feedback.textContent='Connexion au salon…';
  const timer=setTimeout(()=>{if(socket===client && mode!=='online') client.close();},6500);
  client.onopen=()=>client.send(JSON.stringify({t:'join',name:$('#name').value,room:room.value}));
  client.onmessage=e=>{
    if(socket!==client) return;
    let m;
    try {m=JSON.parse(e.data);} catch {return;}
    if(m.t==='ready') {
      clearTimeout(timer);
      playerId=m.id;connectedRoom=m.room;connectedUrl=url.href;input=blank();previous=null;state=create();
      endpoint.value=url.href;
      feedback.textContent='Connecté au salon '+m.room+'.';
      activate('online');
    }
    if(m.t==='state' && mode==='online' && Array.isArray(m.s?.players) && Number.isInteger(m.s.seed)) {
      previous=state;state=m.s;received=performance.now();
    }
  };
  client.onclose=e=>{
    clearTimeout(timer);
    if(socket!==client) return;
    socket=null;
    if(mode==='online') toMenu();
    $('#join').disabled=false;
    feedback.textContent=e.reason || 'Connexion fermée. Vérifie que le serveur répond.';
  };
};
$('#invite').onclick=async()=>{
  const url=new URL(location.href);
  url.searchParams.set('room',connectedRoom);
  url.searchParams.set('server',connectedUrl);
  try {await navigator.clipboard.writeText(url.href); feedback.textContent='Lien d’invitation copié.';}
  catch {feedback.textContent=url.href;}
};

window.addEventListener('keydown',e=>{
  if (e.key==='Escape') {toMenu();feedback.textContent='';return;}
  if (mode==='menu' || /^(INPUT|BUTTON|SUMMARY|TEXTAREA)$/.test(e.target.tagName)) return;
  if(e.key.toLowerCase()==='r' && state.players.some(p=>p.id===playerId&&p.dead)) {retry();return;}
  const k=keyMap[e.key.toLowerCase()];
  if(k){e.preventDefault();input[k]=true;}
});
window.addEventListener('keyup',e=>{
  const k=keyMap[e.key.toLowerCase()];
  if(k) input[k]=false;
});
window.addEventListener('blur',()=>{input=blank();pointer=null;});
function aim(e) {
  const b=cv.getBoundingClientRect();
  pointer={x:(e.clientX-b.left)*W/b.width,y:(e.clientY-b.top)*H/b.height};
}
cv.addEventListener('pointermove',aim);
cv.addEventListener('pointerdown',e=>{
  if(mode==='menu'||e.button!==0) return;
  if(document.activeElement instanceof HTMLElement) document.activeElement.blur();
  cv.setPointerCapture(e.pointerId);aim(e);input.g=true;
});
for(const evt of ['pointerup','pointercancel','lostpointercapture']) cv.addEventListener(evt,()=>{input.g=false;});
for(const b of document.querySelectorAll('.touch button')) {
  const key=b.dataset.key;
  b.addEventListener('pointerdown',e=>{b.setPointerCapture(e.pointerId);input[key]=true;});
  for(const evt of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(evt,()=>{input[key]=false;});
}
setInterval(()=>{
  if(pointer) {input.x=pointer.x;input.y=pointer.y+top;}
  input.retry=performance.now()<retryUntil;
  if(mode==='practice') {
    state.players[0].input=input;
    step(state);
  }
  if(mode==='online' && socket?.readyState===WebSocket.OPEN && socket.bufferedAmount<8192) {
    socket.send(JSON.stringify({t:'input',...input}));
  }
},1000/TICKS);

const scenery=document.createElement('canvas');
scenery.width=W;scenery.height=H;
const bg=scenery.getContext('2d');
const sky=bg.createLinearGradient(0,0,0,H);
sky.addColorStop(0,'#1c1732');sky.addColorStop(.5,'#262145');sky.addColorStop(1,'#11101f');
bg.fillStyle=sky;bg.fillRect(0,0,W,H);
const glow=bg.createRadialGradient(600,280,10,600,280,630);
glow.addColorStop(0,'#7355a455');glow.addColorStop(1,'#22173500');
bg.fillStyle=glow;bg.fillRect(0,0,W,H);
for(let i=0;i<116;i++){
  const x=(i*173.83)%W,y=(i*237.57)%H;
  bg.fillStyle=i%8===0?'#d5bbff8a':'#ab99d550';bg.fillRect(x,y,i%9===0?2:1,i%9===0?2:1);
}
bg.strokeStyle='#c1a8ff18';
for(let x=0;x<W;x+=40){bg.beginPath();bg.moveTo(x,0);bg.lineTo(x,H);bg.stroke();}
for(let y=0;y<H;y+=40){bg.beginPath();bg.moveTo(0,y);bg.lineTo(W,y);bg.stroke();}
for(const [fill,offset] of [['#352a51',0],['#251e38',90]]) {
  bg.fillStyle=fill;bg.beginPath();bg.moveTo(0,H);
  for(let x=0;x<=W;x+=40) bg.lineTo(x,360+offset+Math.sin(x*.012+offset)*72+Math.cos(x*.023)*48);
  bg.lineTo(W,H);bg.fill();
}
function diamond(x,y,r,color) {
  ctx.fillStyle=color;
  ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r*.75,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r*.75,y);ctx.closePath();ctx.fill();
}
function circle(x,y,r) {ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);}
function drawLevel(local) {
  const tiles=[];
  for(let n=rowAt(top+H);n<=rowAt(top)+2;n++) {
    const tile=terrain(state.seed,n,state.tick);
    tiles.push({n,...tile});
  }
  let nearest=-1,distance=86;
  if(local&&!local.dead&&pointer) for(const t of tiles) {
    if(t.n===local.spentAnchor && state.tick<local.spentUntil) continue;
    const d=Math.hypot(t.anchorX-pointer.x,t.anchorY-(pointer.y+top));
    if(d<distance&&Math.hypot(t.anchorX-local.x,t.anchorY-local.y)<335) {nearest=t.n;distance=d;}
  }
  for(const t of tiles) {
    const {n,x,y,w,kind,drone,anchorX,anchorY,laser,grip}=t;
    const breaking=local?.fragile===n;
    if(!breaking||local.breakAt>state.tick){
      const left=x-w/2;
      ctx.fillStyle='#100d21';ctx.fillRect(left+4,y+5,w,17);
      ctx.fillStyle=kind==='fragile'?'#683e58':kind==='moving'?'#25445a':'#473563';
      ctx.fillRect(left,y,w,17);
      ctx.fillStyle=kind==='fragile'?'#ff9b94':kind==='moving'?'#6cddf4':'#ab8ae7';
      ctx.fillRect(left,y,w,3);
      if(kind==='fragile') for(let k=left+14;k<left+w-7;k+=22) {
        ctx.beginPath();ctx.moveTo(k,y+2);ctx.lineTo(k-4,y+8);ctx.lineTo(k+3,y+14);
        ctx.strokeStyle='#2e1934';ctx.lineWidth=2;ctx.stroke();
      }
      if(breaking) {
        ctx.fillStyle='#ffcb9c';ctx.fillRect(left,y-5,w*(local.breakAt-state.tick)/collapseDelay(n),2);
      }
    }
    if(laser) {
      const active=laser.state==='active';
      const warning=laser.state==='warning';
      ctx.fillStyle=active?'#ff536f':warning?'#ffb069':'#94658b';
      if(active){ctx.shadowBlur=15;ctx.shadowColor='#ff4269';}
      if(active||warning) {
        ctx.fillRect(0,laser.y-(active?2:1),laser.left,active?4:2);
        ctx.fillRect(laser.right,laser.y-(active?2:1),W-laser.right,active?4:2);
      }
      ctx.fillRect(0,laser.y-7,18,14);ctx.fillRect(W-18,laser.y-7,18,14);
      ctx.shadowBlur=0;
      if(active||warning) {
        ctx.strokeStyle=active?'#b9ff9a':'#ffe6b0';
        ctx.lineWidth=2;
        for(const x of [laser.left,laser.right]) {
          ctx.beginPath();ctx.moveTo(x,laser.y-10);ctx.lineTo(x,laser.y+10);ctx.stroke();
        }
      }
    }
    const selected=n===nearest;
    const spent=n===local?.spentAnchor && state.tick<local.spentUntil;
    const color=spent?'#756275':selected?'#c8fa73':grip?'#ffb16b':'#b49dff';
    circle(anchorX,anchorY,selected?13:9);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
    diamond(anchorX,anchorY,5,color);
    if(grip && n===local?.hook && local.gripLeft>0) {
      ctx.beginPath();ctx.arc(anchorX,anchorY,17,-Math.PI/2,-Math.PI/2+Math.PI*2*local.gripLeft/grip);
      ctx.strokeStyle='#ffb16b';ctx.lineWidth=3;ctx.stroke();
    }
    if(drone) {
      const {x:dx,y:dy,r}=drone;
      ctx.shadowBlur=16;ctx.shadowColor='#ff6680';
      circle(dx,dy,r);ctx.fillStyle='#fa6988';ctx.fill();ctx.shadowBlur=0;
      ctx.fillStyle='#471c3c';ctx.fillRect(dx-10,dy-4,20,8);
      ctx.fillStyle='#ffd2bc';ctx.fillRect(dx-4,dy-2,8,4);
    }
    if(n>0&&n%5===0) {
      ctx.fillStyle='#d9c6ffa8';ctx.font='bold 15px monospace';ctx.textAlign='left';
      ctx.fillText(Math.floor(n*ROW_HEIGHT/10)+' m',26,y-10);
      ctx.fillStyle='#c1a8ff2b';ctx.fillRect(22,y,W-44,1);
    }
  }
  const lava=local?.lava??635;
  if(lava<top+H) {
    const wave=ctx.createLinearGradient(0,lava,0,lava+70);
    wave.addColorStop(0,'#ff738c');wave.addColorStop(.08,'#9b3658');wave.addColorStop(1,'#371d3e');
    ctx.fillStyle=wave;ctx.fillRect(0,lava,W,top+H-lava);
  }
}

function paint(ms) {
  requestAnimationFrame(paint);
  const local=state.players.find(p=>p.id===playerId);
  const oldLocal=previous?.players.find(p=>p.id===playerId);
  const target=cameraTop(local);
  top=target>top+180?target:top+(target-top)*.22;
  ctx.drawImage(scenery,0,0);
  ctx.save();ctx.translate(0,-top);
  drawLevel(local);
  for(const p of state.players) {
    const old=p===local?oldLocal:previous?.players.find(o=>o.id===p.id);
    const t=Math.max(0,Math.min(1,(ms-received)/50));
    const blend=old&&!old.dead&&!p.dead&&Math.hypot(old.x-p.x,old.y-p.y)<100;
    const x=blend?old.x+(p.x-old.x)*t:p.x;
    const y=blend?old.y+(p.y-old.y)*t:p.y;
    if(p.dead||y<top-50||y>top+H+50) continue;
    if(p.hook>=0) {
      const {anchorX,anchorY}=terrain(state.seed,p.hook,state.tick);
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(anchorX,anchorY);ctx.strokeStyle=p.color;ctx.lineWidth=2;ctx.stroke();
    }
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle='#141221';ctx.beginPath();ctx.roundRect(-R-2,-R-2,34,35,11);ctx.fill();
    ctx.fillStyle=p.color;ctx.beginPath();ctx.roundRect(-R,-R,30,30,10);ctx.fill();
    ctx.fillStyle='#292141';ctx.beginPath();ctx.roundRect(-10+p.face*2,-5,20,11,5);ctx.fill();
    ctx.fillStyle='#f9f8ff';ctx.fillRect(-6+p.face*3,-2,4,4);ctx.fillRect(2+p.face*3,-2,4,4);
    if(p===local) {circle(0,0,20);ctx.strokeStyle=p.color;ctx.lineWidth=1.5;ctx.stroke();}
    ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='600 13px system-ui';ctx.fillText(p.name,0,-24,145);
    ctx.restore();
  }
  ctx.restore();
  if(mode==='practice'&&local?.record>personalBest) {
    personalBest=local.record;
    try {localStorage.setItem('gravity-rift-altitude',String(personalBest));} catch {}
  }
  const score=local?.score??0;
  const record=mode==='online'?(local?.record??0):personalBest;
  setText(scoreText,score+' m');
  setText(recordText,record+' m');
  const dead=!!local?.dead;
  const hideCover=mode!=='menu'&&!dead;
  if(cover.hidden!==hideCover) cover.hidden=hideCover;
  setText(coverTitle,dead?'Fin de l’ascension':menuTitle);
  setText(coverText,dead?local.dead+' Altitude maximale '+score+' m.':menuText);
  setText(practiceText,dead?' Repartir du sol':' '+practiceLabel);
  if(!dead&&mode!=='menu'&&document.activeElement===practice) practice.blur();
  renderRanking(mode==='menu'?[]:state.players);
}
function setText(node,value) {
  if(node.nodeValue!==value) node.nodeValue=value;
}
function renderRanking(players) {
  const key=JSON.stringify(players.map(p=>[p.id,p.record,p.name,p.dead]));
  if(key===rankingKey) return;
  rankingKey=key;
  const count=players.filter(p=>!p.dead).length;
  $('#pilotCount').textContent=count?count+' pilote'+(count>1?'s':'')+' en ascension':'Aucun pilote en piste';
  const rows=[...players].sort((a,b)=>b.record-a.record).map(p=>{
    const li=document.createElement('li'),dot=document.createElement('i'),name=document.createElement('span'),score=document.createElement('strong');
    dot.style.backgroundColor=p.color;name.textContent=p.name+(p.id===playerId?' (toi)':'');score.textContent=p.record+' m';
    li.append(dot,name,score);return li;
  });
  $('#ranking').replaceChildren(...rows);
}
requestAnimationFrame(paint);

fetch('./gravity-rift.zip',{method:'HEAD'}).then(response=>{
  if(response.ok && response.headers.get('content-type')==='application/zip') $('#source').hidden=false;
}).catch(()=>{});
