import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { create, add, step, W, TICKS } from './docs/sim.js';

const port = Number(process.env.PORT ?? 4177);
const types = {'/':'text/html','/index.html':'text/html','/style.css':'text/css','/game.js':'text/javascript','/sim.js':'text/javascript','/config.js':'text/javascript','/gravity-rift.zip':'application/zip'};
const server = http.createServer(async (req,res)=>{
  const path = req.url?.split('?')[0];
  if (path==='/health') return res.writeHead(200).end('ok');
  if (!Object.hasOwn(types,path) || !['GET','HEAD'].includes(req.method)) return res.writeHead(404).end();
  try {
    const file = path==='/' ? 'index.html' : path.slice(1);
    const data = await readFile(new URL('./docs/'+file,import.meta.url));
    const zip = path.endsWith('.zip');
    res.writeHead(200,{
      'Content-Type':types[path]+(zip?'':'; charset=utf-8'),
      'X-Content-Type-Options':'nosniff',
      ...(zip ? {'Content-Disposition':'attachment; filename="gravity-rift.zip"'} : {})
    });
    res.end(req.method==='HEAD'?undefined:data);
  } catch {res.writeHead(404).end();}
});

const rooms = new Map();
const ws = new WebSocketServer({noServer:true,maxPayload:1024});
server.on('upgrade',(req,socket,head)=>{
  if (req.url!=='/play' || ws.clients.size>=128 || (process.env.ALLOWED_ORIGIN && req.headers.origin!==process.env.ALLOWED_ORIGIN)) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;
  }
  ws.handleUpgrade(req,socket,head,c=>ws.emit('connection',c));
});
const send = (c,data)=>{
  if (c.readyState===WebSocket.OPEN && c.bufferedAmount<65536) c.send(JSON.stringify(data));
};
ws.on('connection',c=>{
  let room, player, key, messages=0, windowStart=Date.now();
  c.alive=true;
  const deadline=setTimeout(()=>c.close(1008,'Inscription requise'),5000);
  c.on('error',()=>c.terminate());
  c.on('pong',()=>{c.alive=true;});
  c.on('message',(raw,binary)=>{
    const now=Date.now();
    if (now-windowStart>=1000) {messages=0;windowStart=now;}
    if (++messages>90 || binary) return c.close(1008,'Messages invalides');
    let m;
    try {m=JSON.parse(raw);} catch {return;}
    if (!m || typeof m!=='object') return;
    if (!player && m.t==='join') {
      key=String(m.room??'').trim().toUpperCase();
      if (!/^[A-Z0-9-]{2,20}$/.test(key)) return c.close(1008,'Code de salon invalide');
      room=rooms.get(key);
      if (!room) {room={state:create(),clients:new Set()};rooms.set(key,room);}
      if (room.clients.size>=8) {room=null;return c.close(1008,'Salon complet');}
      const name=typeof m.name==='string'?Array.from(m.name.trim().replace(/\p{C}/gu,'')).slice(0,20).join(''):'';
      player=add(room.state,randomUUID(),name||'Pilote');
      room.clients.add(c);
      clearTimeout(deadline);
      send(c,{t:'ready',id:player.id,room:key});
    }
    if (player && m.t==='input' && Number.isFinite(m.x) && Number.isFinite(m.y)) {
      player.input={l:m.l===true,r:m.r===true,j:m.j===true,g:m.g===true,x:Math.max(0,Math.min(W,m.x)),retry:m.retry===true,y:Math.max(player.y-800,Math.min(player.y+800,m.y))};
    }
  });
  c.once('close',()=>{
    clearTimeout(deadline);
    if (!room || !player) return;
    room.clients.delete(c);
    room.state.players=room.state.players.filter(p=>p!==player);
    if (!room.clients.size) rooms.delete(key);
  });
});
setInterval(()=>{
  for (const {state,clients} of rooms.values()) {
    step(state);
    if (state.tick%3===0) {
      const snapshot={...state,players:state.players.map(({id,name,x,y,color,hook,gripLeft,spentAnchor,spentUntil,face,score,record,bestY,fragile,breakAt,dead,lava})=>({id,name,x,y,color,hook,gripLeft,spentAnchor,spentUntil,face,score,record,bestY,fragile,breakAt,dead,lava}))};
      for (const c of clients) send(c,{t:'state',s:snapshot});
    }
  }
},1000/TICKS);
setInterval(()=>{
  for (const c of ws.clients) {
    if (!c.alive) c.terminate();
    else {c.alive=false;c.ping();}
  }
},15000);
server.listen(port,'0.0.0.0',()=>console.log('Gravity Rift écoute sur le port '+port));
