export const W=1200, H=650, R=15, TICKS=60, START_Y=530, ROW_HEIGHT=108;
const colors=['#bfff65','#ac9dff','#ff9b72','#63e5fb','#ffd86b','#fb8fc8'];
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
export const blank=()=>({l:false,r:false,j:false,g:false,retry:false,x:600,y:340});
export const altitude=y=>Math.max(0,Math.floor((START_Y-y)/10));
export const collapseDelay=row=>Math.max(24,44-Math.floor(row/2));
export const rowAt=y=>Math.max(0,Math.floor((545-y)/ROW_HEIGHT));

function random(seed,row,salt) {
  let n=Math.imul(row+1,0x9e3779b1)^Math.imul(seed+salt,0x85ebca6b);
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}

export function terrain(seed,index,tick) {
  if(index===0) return {y:545,x:600,w:650,anchorX:600,anchorY:453,kind:'safe'};
  const y=545-index*ROW_HEIGHT;
  const difficulty=Math.min(1,index/48);
  const phase=random(seed,0,1)*Math.PI*2;
  const lane=600+(Math.sin(index*.24+phase)-Math.sin(phase)*Math.exp(-index*.25))*280
    + Math.sin(index*.62)*38;
  const roll=random(seed,index,2);
  const kind=index>=4 && roll<.22+difficulty*.16?'moving':index>=3 && roll>.72-difficulty*.08?'fragile':'safe';
  const x=lane+(kind==='moving'?Math.sin(tick*(.022+difficulty*.014)+index)* (34+difficulty*25):0);
  const w=Math.round(175-difficulty*94-random(seed,index,5)*20);
  let laser;
  const laserSpacing=4;
  if(index>=5 && (index+seed%laserSpacing)%laserSpacing===0) {
    const cycle=172;
    const phase=(tick+(index*37)%cycle)%cycle;
    const opening=clamp(lane+(random(seed,index,6)-.5)*(82+difficulty*80)+Math.sin(tick*.025+index)*difficulty*42,136,W-136);
    const halfGap=99-difficulty*43;
    laser={y:y+54,left:opening-halfGap,right:opening+halfGap,
      state:phase<62+difficulty*29?'active':phase>=cycle-34?'warning':'idle'};
  }
  let drone;
  if(index>=4 && (!laser || index>=18) && random(seed,index,3)<.43+difficulty*.36) {
    const side=random(seed,index,4)<.5?-1:1;
    const orbit=70+difficulty*96;
    drone={x:lane+side*155+Math.sin(tick*(.029+difficulty*.032)+index)*orbit,y:y-62,r:14};
  }
  const grip=index>=8 && (index+seed%3)%3===0 ? Math.round(69-difficulty*23) : 0;
  return {x,y,w,kind,anchorX:lane,anchorY:y-55,drone,laser,grip};
}

export function cameraTop(p) {
  return Math.min(0,(p?.bestY??START_Y)-H*.54);
}

export function create(seed=Math.floor(Math.random()*0x100000000)) {
  return {seed,players:[],tick:0};
}

export function add(s,id,name,bot=false) {
  const seat=Array.from({length:16},(_,i)=>i).find(i=>!s.players.some(p=>p.seat===i));
  const p={id,name,bot,seat,color:colors[seat%colors.length],input:blank(),record:0};
  reset(p,s.tick);
  s.players.push(p);
  return p;
}

function reset(p,tick) {
  Object.assign(p,{
    x:600+(p.seat%8-3.5)*34,y:START_Y,vx:0,vy:0,bestY:START_Y,score:0,
    hook:-1,gripLeft:0,spentAnchor:-1,spentUntil:0,ground:0,fragile:-1,breakAt:0,dead:'',born:tick,lava:660,
    jumped:false,grabbed:false,face:1
  });
}

function botInput(s,p) {
  if(p.dead) return {...blank(),retry:s.tick-p.died>65};
  const next=terrain(s.seed,rowAt(p.bestY+R)+1,s.tick);
  const dx=next.x-p.x;
  const range=Math.hypot(next.anchorX-p.x,next.anchorY-p.y);
  const g=range<300 && next.anchorY<p.y-38;
  return {l:dx<-16,r:dx>16,j:p.ground>=0&&!p.jumped,g,x:next.anchorX,y:next.anchorY};
}

function advance(p,s) {
  const i=p.bot?botInput(s,p):p.input;
  if(p.dead) {
    if(i.retry) reset(p,s.tick);
    return;
  }
  const grounded=p.ground>=0;
  if(grounded && p.ground===p.fragile && s.tick>=p.breakAt) p.ground=-1;
  else if(grounded && p.ground>0 && terrain(s.seed,p.ground,s.tick).kind==='moving') {
    p.x+=terrain(s.seed,p.ground,s.tick).x-terrain(s.seed,p.ground,s.tick-1).x;
  }
  const onPlatform=p.ground>=0;
  const dx=+i.r-+i.l;
  if(dx) p.face=dx;
  p.vx=(p.vx+dx*(onPlatform ? .86 : .54))*(onPlatform&&!dx ? .78 : .977);
  if(i.j&&!p.jumped&&onPlatform) p.vy=-12.7;
  p.jumped=i.j;
  const row=rowAt(p.y);
  if(i.g&&!p.grabbed) {
    let best=86;
    for(let n=Math.max(0,row-3);n<=row+4;n++) {
      if(n===p.spentAnchor && s.tick<p.spentUntil) continue;
      const {anchorX:x,anchorY:y,grip}=terrain(s.seed,n,s.tick);
      const d=Math.hypot(x-i.x,y-i.y);
      if(d<best&&Math.hypot(x-p.x,y-p.y)<335) {p.hook=n;p.gripLeft=grip;best=d;}
    }
  }
  if(!i.g) p.hook=-1;
  if(p.hook>=0 && p.gripLeft>0 && --p.gripLeft===0) {
    p.spentAnchor=p.hook;
    p.spentUntil=s.tick+114;
    p.hook=-1;
  }
  p.grabbed=i.g;
  p.vy+=.56;
  if(p.hook>=0) {
    const {anchorX:x,anchorY:y}=terrain(s.seed,p.hook,s.tick);
    const ax=x-p.x,ay=y-p.y,d=Math.hypot(ax,ay);
    const force=clamp((d-12)*.032,0,1.9);
    if(d>0) {p.vx+=ax/d*force;p.vy+=ay/d*force;}
  }
  const oldX=p.x;
  p.x=clamp(p.x+clamp(p.vx,-17,17),R,W-R);
  const previous=p.y;
  p.y+=clamp(p.vy,-19,20);
  p.ground=-1;
  for(let n=Math.max(0,row-1);n<=row+2;n++) {
    const tile=terrain(s.seed,n,s.tick);
    if(tile.drone && Math.hypot(tile.drone.x-p.x,tile.drone.y-p.y)<tile.drone.r+R-2) {
      p.dead='Un drone a stoppé ton ascension.';
    }
    const laser=tile.laser;
    if(laser?.state==='active' && Math.min(previous,p.y)-R<=laser.y && Math.max(previous,p.y)+R>=laser.y) {
      const travel=p.y-previous;
      const at=travel ? clamp((laser.y-previous)/travel,0,1) : 1;
      const crossX=oldX+(p.x-oldX)*at;
      if(crossX-R<laser.left || crossX+R>laser.right) p.dead='Un laser a stoppé ton ascension.';
    }
    const intact=n!==p.fragile||s.tick<p.breakAt;
    if(intact&&p.vy>=0&&previous+R<=tile.y&&p.y+R>=tile.y&&Math.abs(p.x-tile.x)<tile.w/2+R) {
      p.y=tile.y-R;p.vy=0;p.ground=n;
      if(tile.kind==='fragile'&&p.fragile!==n) {p.fragile=n;p.breakAt=s.tick+collapseDelay(n);}
    }
  }
  p.bestY=Math.min(p.bestY,p.y);
  p.score=altitude(p.bestY);
  p.record=Math.max(p.record,p.score);
  p.lava=Math.min(p.lava,p.bestY+H*.46);
  if(s.tick-p.born>2.65*TICKS) p.lava-=.63+Math.min(1.65,p.score/335);
  if(p.y+R>=p.lava && !p.dead) p.dead='L’onde a rattrapé ton pilote.';
  if(p.dead) {p.hook=-1;p.died=s.tick;}
}

export function step(s) {
  s.tick++;
  for(const p of s.players) advance(p,s);
}
