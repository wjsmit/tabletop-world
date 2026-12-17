import * as THREE from 'three';
import {XRHandModelFactory} from 'three/addons/webxr/XRHandModelFactory.js';
import {Battle, KINDS, DIFFICULTY, menLeft} from './rts.js?v=1797488402';
import {Army} from './army.js?v=1797488402';
import {World} from './world.js?v=1797488402';
import {fromCorners, fromPlane} from '../../js/placement.js?v=1797488402';
import {Sound} from '../../js/audio.js?v=1797488402';

// Some headsets throw when room surfaces are read without permission; three.js reads them every frame.
if(globalThis.XRFrame){ const d=Object.getOwnPropertyDescriptor(XRFrame.prototype,'detectedPlanes');
  if(d?.get) Object.defineProperty(XRFrame.prototype,'detectedPlanes',{configurable:true,get(){ try{ return d.get.call(this); }catch(e){ return undefined; } }}); }

const $=id=>document.getElementById(id), COLS=32, ROWS=20, BLUE=0x2f5fb8, RED=0xc0392b;
const scene=new THREE.Scene(), SKY=new THREE.Color(0xa9cfe8);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.02,80);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
renderer.setSize(innerWidth,innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.xr.enabled=true; renderer.xr.setFoveation(1);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate=false; document.body.append(renderer.domElement);
const hemi=new THREE.HemisphereLight(0xeaf4ff,0x6b5a48,1.7), sun=new THREE.DirectionalLight(0xffe2b8,2.2); scene.add(hemi,sun,sun.target);
sun.castShadow=true; sun.shadow.mapSize.set(2048,2048); sun.shadow.bias=-.0003; sun.shadow.normalBias=.003;
const floor=new THREE.Mesh(new THREE.CircleGeometry(6,48).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial({color:0x6f6a62})); scene.add(floor);
const legs=new THREE.Group(); scene.add(legs);
const board=new THREE.Group(); scene.add(board);
const world=new World(board), army=new Army(board), fx=new THREE.Group(); board.add(fx);
const sound=new Sound('../');
let battle, started=false, paused=false, speed=1, level=+(localStorage.getItem('rts-level')??1), soundOn=true;
let surface={center:new THREE.Vector3(0,.75,-.62),width:1.15,depth:.72,yaw:0}, ar=false, zoom=1;

// ---------------- particles and arrows, each drawn as one batch ----------------
const PCAP=900, parts=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xffffff}),PCAP); parts.count=0; parts.frustumCulled=false; fx.add(parts);
parts.setColorAt(0,new THREE.Color()); const P=[];
function burst(x,y,z,color,n=6,spd=1.5,size=.06,life=.6,grav=4){ const c=new THREE.Color(color);
  for(let i=0;i<n&&P.length<PCAP;i++) P.push({p:new THREE.Vector3(x,y,z),v:new THREE.Vector3((Math.random()-.5)*spd,Math.random()*spd,(Math.random()-.5)*spd),life:life*(.6+Math.random()*.8),max:life,size:size*(.6+Math.random()*.8),grav,c}); }
const arrowGeo=(()=>{ const s=new THREE.BoxGeometry(.006,.006,.13).toNonIndexed(), f=new THREE.BoxGeometry(.02,.002,.025).translate(0,0,-.055).toNonIndexed(); s.deleteAttribute('uv'); f.deleteAttribute('uv'); const g=new THREE.BufferGeometry();
  const a=new Float32Array([...s.attributes.position.array,...f.attributes.position.array]), n=new Float32Array([...s.attributes.normal.array,...f.attributes.normal.array]); g.setAttribute('position',new THREE.BufferAttribute(a,3)); g.setAttribute('normal',new THREE.BufferAttribute(n,3)); return g; })();
const ACAP=600, arrows=new THREE.InstancedMesh(arrowGeo,new THREE.MeshLambertMaterial({color:0x3a2a1a}),ACAP); arrows.count=0; arrows.frustumCulled=false; fx.add(arrows); const A=[];
const tmpM=new THREE.Matrix4(), tmpQ=new THREE.Quaternion(), tmpV=new THREE.Vector3(), tmpW=new THREE.Vector3(), tmpS=new THREE.Vector3(1,1,1), FWD=new THREE.Vector3(0,0,1);
function shootArrows(e){
  const n=Math.min(e.volley?4:8,Math.max(1,Math.ceil((e.n||3)*.6))), from=world.pos(e.x,e.y,battle), to=world.pos(e.tx,e.ty,battle), d=from.distanceTo(to);
  for(let i=0;i<n&&A.length<ACAP;i++) A.push({a:from.clone().add(new THREE.Vector3((Math.random()-.5)*.4,.22,(Math.random()-.5)*.4)),b:to.clone().add(new THREE.Vector3((Math.random()-.5)*.6,.05,(Math.random()-.5)*.6)),h:.4+d*(e.volley?.22:.12),t:-Math.random()*.15,dur:e.dur*(.9+Math.random()*.2)});
}
const arrowAt=(r,t,out)=>out.lerpVectors(r.a,r.b,t).setY(r.a.y+(r.b.y-r.a.y)*t+4*r.h*t*(1-t));
function updateFx(dt){
  let n=0;
  for(let i=P.length-1;i>=0;i--){ const q=P[i]; q.life-=dt; if(q.life<=0){ P.splice(i,1); continue; } q.v.y-=q.grav*dt; q.p.addScaledVector(q.v,dt); if(q.grav>0){ const g=battle.heightAt(q.p.x+COLS/2-.5,q.p.z+ROWS/2-.5); if(q.p.y<g){ q.p.y=g; q.v.multiplyScalar(.3); } } }
  for(const q of P){ const s=q.size*Math.min(1,q.life/q.max*2); tmpS.setScalar(s); tmpM.compose(q.p,tmpQ.identity(),tmpS); parts.setMatrixAt(n,tmpM); parts.setColorAt(n,q.c); n++; }
  parts.count=n; parts.instanceMatrix.needsUpdate=true; if(parts.instanceColor) parts.instanceColor.needsUpdate=true;
  n=0;
  for(let i=A.length-1;i>=0;i--){ const r=A[i]; r.t+=dt/r.dur; if(r.t>=1){ A.splice(i,1); if(Math.random()<.4) burst(r.b.x,r.b.y,r.b.z,0x9b7b55,2,.6,.03,.3); continue; } }
  for(const r of A){ if(r.t<0) continue; arrowAt(r,r.t,tmpV); arrowAt(r,Math.min(1,r.t+.02),tmpW); tmpW.sub(tmpV).normalize(); tmpQ.setFromUnitVectors(FWD,tmpW); tmpS.setScalar(1); tmpM.compose(tmpV,tmpQ,tmpS); arrows.setMatrixAt(n++,tmpM); }
  arrows.count=n; arrows.instanceMatrix.needsUpdate=true;
}

// ---------------- banners, health bars and selection rings ----------------
const EMBLEM={spearmen:'⚔',knights:'♞',archers:'➶',goblins:'☠',orcs:'✪',skeletons:'☠',troll:'⛰',dragon:'🜂'};
const flagTex={};
function emblem(kind){ if(flagTex[kind]) return flagTex[kind]; const side=KINDS[kind].side, c=document.createElement('canvas'); c.width=128; c.height=96; const g=c.getContext('2d');
  g.fillStyle=side?'#a02a24':'#2f5fb8'; g.fillRect(0,0,128,96); g.fillStyle=side?'#2b0d0b':'#e8b93a'; g.fillRect(0,0,128,10); g.fillRect(0,86,128,10);
  g.fillStyle='#fff'; g.font='bold 56px serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(EMBLEM[kind],64,50);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return flagTex[kind]=t; }
const poleGeo=new THREE.CylinderGeometry(.008,.008,.62,4).translate(0,.31,0), clothGeo=new THREE.PlaneGeometry(.22,.16).translate(.11,0,0), barGeo=new THREE.PlaneGeometry(.3,.035);
const ringGeo=new THREE.RingGeometry(.62,.7,40).rotateX(-Math.PI/2), poleMat=new THREE.MeshLambertMaterial({color:0x4a3220});
const marks=new Map(), selected=new Set();
function mark(u){
  let m=marks.get(u.id); if(m) return m; const g=new THREE.Group(), giant=KINDS[u.kind].giant;
  const pole=new THREE.Mesh(poleGeo,poleMat); const cloth=new THREE.Mesh(clothGeo,new THREE.MeshLambertMaterial({map:emblem(u.kind),side:THREE.DoubleSide})); cloth.position.y=.53;
  const flag=new THREE.Group(); flag.add(pole,cloth); flag.position.y=giant?(KINDS[u.kind].fly?1.5:.95):.12; flag.scale.setScalar(giant?1.2:1); g.add(flag);
  const back=new THREE.Mesh(barGeo,new THREE.MeshBasicMaterial({color:0x220000,depthTest:false})), fill=new THREE.Mesh(barGeo,new THREE.MeshBasicMaterial({color:0x55e05a,depthTest:false})); back.renderOrder=5; fill.renderOrder=6;
  const bar=new THREE.Group(); bar.add(back,fill); bar.position.y=flag.position.y+.74; g.add(bar);
  const ring=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:0xffe066,transparent:true,opacity:.9,depthWrite:false})); ring.position.y=.02; ring.scale.setScalar(KINDS[u.kind].size/.62); g.add(ring);
  board.add(g); m={g,flag,cloth,fill,bar,ring}; marks.set(u.id,m); return m;
}
function updateMarks(time,cam){
  const seen=new Set(), invBoard=board.quaternion.clone().invert();
  for(const u of battle.units){ if(u.dead) continue; seen.add(u.id); const m=mark(u); world.pos(u.x,u.y,battle,m.g.position);
    m.cloth.rotation.y=Math.sin(time*3+u.id)*.3; const f=Math.max(0,u.hp/u.max); m.fill.scale.x=f||.001; m.fill.position.x=-(1-f)*.15; m.fill.material.color.setHSL(f*.33,.85,.5);
    m.bar.quaternion.copy(invBoard).multiply(cam.quaternion); m.ring.position.y=0; m.ring.visible=selected.has(u.id)||hover===u.id; m.ring.material.color.setHex(selected.has(u.id)?0xffe066:u.side?0xff6655:0xffffff);
    m.ring.material.opacity=selected.has(u.id)?.9:.45; }
  for(const [id,m] of marks) if(!seen.has(id)){ board.remove(m.g); marks.delete(id); selected.delete(id); }
}

// ---------------- the command panel ----------------
const panel=(()=>{ const c=document.createElement('canvas'); c.width=1024; c.height=700; const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(.56,.383),new THREE.MeshBasicMaterial({map:t})); scene.add(m); m.c=c; m.t=t; return m; })();
let volleyMode=false;
function buttons(){
  const B=(id,label,col,row,on=false,wide=1)=>({id,label,x:8+col*254,y:200+row*96,w:246*wide+(wide-1)*8,h:86,on});
  return [B('all','👥 All troops',0,0),B('sel:spearmen','⚔ Spearmen',1,0),B('sel:knights','♞ Knights',2,0),B('sel:archers','➶ Archers',3,0),
    B('stop','✋ Stop',0,1),B('hold','🛡 Hold',1,1),B('charge','🐎 Charge',2,1),B('volley','🏹 Volley',3,1,volleyMode),
    B('start',!started?'▶ START BATTLE':paused?'▶ Resume':'⏸ Pause',0,2,!started),B('speed',`⏩ Speed ${speed}x`,1,2),B('zoom',zoom>1?'🔭 Zoom out':'🔍 Zoom in',2,2),B('level',`🎚 ${DIFFICULTY[level]}`,3,2),
    B('new','🔄 New battle',0,3),B('table','📐 Move table',1,3),B('sound',`🔊 Sound ${soundOn?'on':'off'}`,2,3),B('village','🏰 Village game',3,3)];
}
let confirmNew=false;
function drawPanel(){
  const g=panel.c.getContext('2d'); g.fillStyle='#14202e'; g.fillRect(0,0,1024,700); g.textAlign='center'; g.textBaseline='middle';
  // tickets
  const T=battle.tickets, S=battle.constructor.START||500;
  for(const [i,col,name] of [[0,'#3f7fe0','You'],[1,'#d0463a','Enemy']]){ const y=18+i*44; g.fillStyle='#22303f'; g.fillRect(150,y,560,32); g.fillStyle=col; g.fillRect(150,y,560*Math.min(1,T[i]/500),32);
    g.fillStyle='#fff'; g.font='bold 26px sans-serif'; g.textAlign='right'; g.fillText(name,138,y+17); g.textAlign='left'; g.fillText(String(Math.ceil(T[i])),160,y+17); g.textAlign='center'; }
  battle.flags.forEach((f,i)=>{ const x=790+i*76, y=60; g.fillStyle=f.owner<0?'#e8e4da':f.owner?'#d0463a':'#3f7fe0'; g.beginPath(); g.arc(x,y,28,0,7); g.fill(); if(f.contested){ g.strokeStyle='#ffd54a'; g.lineWidth=5; g.stroke(); } g.fillStyle='#000'; g.font='bold 26px sans-serif'; g.fillText('ABC'[i],x,y+1); });
  // what is selected
  const counts={}; for(const id of selected){ const u=battle.byId(id); if(u) counts[u.kind]=(counts[u.kind]||0)+1; }
  const sel=Object.entries(counts).map(([k,n])=>`${n} ${KINDS[k].label}`).join(', ');
  g.fillStyle='#bfe3ff'; g.font='30px sans-serif'; g.fillText(battle.over?(battle.over.winner===0?'🏆 VICTORY!':'💀 DEFEAT'):volleyMode?'Point where the arrows should fall':sel?`Selected: ${sel}`:['Tap your soldiers, or drag a box around them','Tip: attack from the side or back for far more damage','Tip: archers on a hill shoot farther and harder','Tip: never charge knights into spearmen'][Math.floor(Date.now()/6000)%4],512,140,1000);
  for(const b of buttons()){ g.fillStyle=b.on?'#ffd54a':b.id.startsWith('sel:')||b.id==='all'?'#2d4a66':'#33415a'; if(b.id==='new'&&confirmNew) g.fillStyle='#b5432f'; g.beginPath(); g.roundRect(b.x,b.y,b.w,b.h,14); g.fill();
    g.fillStyle=b.on?'#000':'#fff'; g.font='30px sans-serif'; g.fillText(b.id==='new'&&confirmNew?'Tap again':b.label,b.x+b.w/2,b.y+b.h/2,b.w-14); }
  panel.t.needsUpdate=true;
}
function press(uv){ const x=uv.x*1024, y=(1-uv.y)*700, b=buttons().find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h); if(b) command(b.id); }
const mine=()=>battle.alive(0).map(u=>u.id), chosen=()=>[...selected].filter(id=>battle.byId(id));
function command(id){
  sound.start(); sound.play('select');
  if(id==='all'){ selected.clear(); for(const i of mine()) selected.add(i); }
  if(id.startsWith('sel:')){ selected.clear(); for(const u of battle.alive(0)) if(u.kind===id.slice(4)) selected.add(u.id); }
  if(id==='stop') battle.stop(chosen());
  if(id==='hold'){ const on=battle.toggleHold(chosen()); say(on?'Holding ground':'Free to move','',1.5); }
  if(id==='charge'){ const n=battle.charge(chosen()); say(n?'CHARGE!':'Nobody can charge yet',n?'':'Select knights or infantry; it takes time to recover',2); }
  if(id==='volley'){ volleyMode=!volleyMode; if(volleyMode&&!chosen().some(i=>KINDS[battle.byId(i).kind].ranged)){ for(const u of battle.alive(0)) if(KINDS[u.kind].ranged) selected.add(u.id); } }
  if(id==='start'){ if(!started){ started=true; say('To battle!','Pin them with spearmen, hit them from behind. Archers love high ground',5); } else paused=!paused; }
  if(id==='speed') speed=speed===1?2:speed===2?3:1;
  if(id==='zoom') setZoom(zoom>1?1:2.6);
  if(id==='level'){ level=(level+1)%3; localStorage.setItem('rts-level',level); battle.level=level; if(!started) newBattle(); }
  if(id==='new'){ if(confirmNew||!started||battle.over){ confirmNew=false; newBattle(); } else { confirmNew=true; setTimeout(()=>{confirmNew=false; drawPanel();},3500); } }
  if(id==='table'&&renderer.xr.isPresenting&&ar) startPlacing();
  if(id==='sound'){ soundOn=!soundOn; sound.on=soundOn; }
  if(id==='village'){ renderer.xr.getSession()?.end(); location.href='../'; }
  drawPanel();
}

// ---------------- big messages ----------------
const notice=(()=>{ const c=document.createElement('canvas'); c.width=1024; c.height=256; const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(.7,.175),new THREE.MeshBasicMaterial({map:t,transparent:true,depthTest:false})); m.renderOrder=20; m.visible=false; scene.add(m); m.c=c; m.t=t; return m; })();
function say(text,sub='',seconds=3){ const g=notice.c.getContext('2d'); g.clearRect(0,0,1024,256); g.fillStyle='#14202ee6'; g.beginPath(); g.roundRect(0,0,1024,256,40); g.fill(); g.textAlign='center';
  g.fillStyle='#ffd54a'; g.font='bold 84px serif'; g.fillText(text,512,120,980); g.fillStyle='#fff'; g.font='38px sans-serif'; g.fillText(sub,512,200,980); notice.t.needsUpdate=true; notice.left=seconds; notice.visible=true; placeNotice(); }
function placeNotice(){ const cam=renderer.xr.isPresenting?renderer.xr.getCamera():camera, head=cam.getWorldPosition(new THREE.Vector3()), f=new THREE.Vector3(0,0,-1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  notice.position.copy(head).addScaledVector(f,1.05); notice.position.y=head.y+.12; notice.lookAt(head); }

// ---------------- laying the battle on the table ----------------
function layout(){
  const k=Math.min(surface.width/COLS,surface.depth/ROWS)*zoom;
  board.scale.setScalar(k); board.rotation.y=surface.yaw;
  board.position.copy(surface.center); board.position.y+=.3*k/zoom+.003;
  if(zoom>1){ // keep the chosen spot where it was on the table
    const f=zoomFocus.clone().multiplyScalar(k-k/zoom).applyAxisAngle(THREE.Object3D.DEFAULT_UP,surface.yaw); board.position.sub(f); }
  const near=new THREE.Vector3(Math.sin(surface.yaw),0,Math.cos(surface.yaw)), k1=k/zoom;
  panel.position.copy(surface.center).addScaledVector(near,ROWS*k1/2+.17); panel.position.y-=.05; panel.rotation.set(-.8,surface.yaw,0,'YXZ');
  const r=Math.hypot(COLS,ROWS)*k/2+.05; sun.target.position.copy(board.position); sun.position.copy(board.position).add(new THREE.Vector3(-r*.7,r*1.5,r*.5)); sun.target.updateMatrixWorld();
  Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.01,far:r*4}); sun.shadow.camera.updateProjectionMatrix();
  legs.clear(); if(!ar){ const w=COLS*k1,d=ROWS*k1,h=surface.center.y, m=new THREE.MeshLambertMaterial({color:0x5a3a22});
    for(const x of [-1,1]) for(const z of [-1,1]){ const l=new THREE.Mesh(new THREE.BoxGeometry(.06,h,.06),m); l.position.set(x*(w/2-.05),h/2,z*(d/2-.05)).applyAxisAngle(THREE.Object3D.DEFAULT_UP,surface.yaw).add(new THREE.Vector3(surface.center.x,0,surface.center.z)); legs.add(l); } }
  renderer.shadowMap.needsUpdate=true;
}
let zoomFocus=new THREE.Vector3();
function setZoom(z){ if(z>1){ const ids=chosen(); const list=ids.length?ids.map(i=>battle.byId(i)):battle.alive(0); const c=list.reduce((p,u)=>p.add(world.pos(u.x,u.y,battle)),new THREE.Vector3()).divideScalar(Math.max(1,list.length)); zoomFocus.copy(c); }
  zoom=z; layout(); world.setClouds(z===1); }

let placing=false, corners=[], dots=[], planeMeshes=new Map(), planesOK=true, seen=0, scanned=false;
const chooser=(()=>{ const c=document.createElement('canvas'); c.width=1024; c.height=512; const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(.6,.3),new THREE.MeshBasicMaterial({map:t,depthTest:false})); m.renderOrder=10; m.visible=false; scene.add(m);
  m.say=step=>{ const g=c.getContext('2d'); g.fillStyle='#14202e'; g.fillRect(0,0,1024,512); g.fillStyle='#fff'; g.textAlign='center'; g.font='bold 48px serif'; g.fillText('Choose your battle table',512,62);
    g.font='32px sans-serif'; g.fillText('Point at a highlighted surface and pull the trigger / pinch',512,128); g.fillStyle='#ffd54a'; g.fillText('Or touch with grip (or pinch) three times:',512,198);
    ['1. near LEFT corner','2. near RIGHT corner','3. anywhere on the FAR edge'].forEach((s,i)=>{ g.fillStyle=i===step?'#ffd54a':'#8899aa'; g.fillText((i<step?'✓ ':'')+s,512,250+i*44); });
    g.fillStyle='#2d4a66'; g.fillRect(262,400,500,84); g.fillStyle='#fff'; g.font='34px sans-serif'; g.fillText('Float a table in front of me',512,454); t.needsUpdate=true; };
  return m; })();
const headPos=()=>renderer.xr.isPresenting?renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()):camera.position.clone();
function startPlacing(){ setZoom(1); placing=true; seen=0; corners=[]; board.visible=panel.visible=legs.visible=false; chooser.say(0); chooser.visible=true; chooserDue=2; }
let chooserDue=0;
function finishPlacing(s){ if(s) surface=s; placing=false; chooser.visible=false; board.visible=panel.visible=legs.visible=true; for(const m of planeMeshes.values()) scene.remove(m); planeMeshes.clear(); for(const d of dots) scene.remove(d); dots=[]; layout(); sound.play('order');
  if(!started) say('Tabletop Tactics','Press START BATTLE on the panel when you are ready',5); }
function floating(){ const cam=renderer.xr.getCamera(), head=headPos(), f=new THREE.Vector3(0,0,-1).applyQuaternion(cam.quaternion).setY(0).normalize();
  return {center:head.clone().addScaledVector(f,.7).setY(Math.max(.55,head.y-.75)),width:1.15,depth:.72,yaw:Math.atan2(-f.x,-f.z)}; }
function corner(p){ if(corners.length&&corners[corners.length-1].distanceTo(p)<.1) return; corners.push(p.clone());
  const d=new THREE.Mesh(new THREE.SphereGeometry(.015),new THREE.MeshBasicMaterial({color:0xffd54a})); d.position.copy(p); scene.add(d); dots.push(d);
  if(corners.length===3){ const s=fromCorners(...corners); if(s) return finishPlacing(s); corners=[]; for(const x of dots) scene.remove(x); dots=[]; } chooser.say(corners.length); }
function updatePlanes(frame){
  if(!planesOK) return; let found; try{ found=frame.detectedPlanes; }catch(e){ planesOK=false; return; } if(!found) return;
  const ref=renderer.xr.getReferenceSpace();
  for(const plane of found){ if(plane.orientation!=='horizontal') continue; const pose=frame.getPose(plane.planeSpace,ref); if(!pose) continue; const y=pose.transform.position.y; if(y<.2||y>1.3) continue;
    let m=planeMeshes.get(plane); if(!m){ const shape=new THREE.Shape(plane.polygon.map(p=>new THREE.Vector2(p.x,p.z)));
      m=new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:/table|bed|desk/.test(plane.semanticLabel||'')?0x39d98a:0x4aa8ff,transparent:true,opacity:.4,side:THREE.DoubleSide,depthWrite:false}));
      m.matrixAutoUpdate=false; m.userData.plane=plane; scene.add(m); planeMeshes.set(plane,m); }
    m.matrix.fromArray(pose.transform.matrix); m.matrixWorldNeedsUpdate=true; } }

// ---------------- pointing, selecting and ordering ----------------
const ray=new THREE.Raycaster(), groundPlane=new THREE.Plane(); let hover=null;
function pointed(){
  scene.updateMatrixWorld();
  if(panel.visible){ const h=ray.intersectObject(panel)[0]; if(h) return {uv:h.uv}; }
  const k=board.scale.x; let unit=null,best=1e9;
  for(const u of battle.alive()){ const giant=KINDS[u.kind].giant, p=board.localToWorld(world.pos(u.x,u.y,battle).add(new THREE.Vector3(0,giant?(KINDS[u.kind].fly?1.2:.4):.15,0)));
    const d=ray.ray.distanceToPoint(p), lim=KINDS[u.kind].size*k*(giant?1.4:1.1); if(d<lim&&d<best){ best=d; unit=u; } }
  groundPlane.setFromNormalAndCoplanarPoint(THREE.Object3D.DEFAULT_UP,board.position);
  const p=ray.ray.intersectPlane(groundPlane,new THREE.Vector3()); let x,y;
  if(p){ board.worldToLocal(p); x=p.x+COLS/2-.5; y=p.z+ROWS/2-.5;
    for(let i=0;i<3;i++){ const h=battle.heightAt(x,y), q=board.localToWorld(new THREE.Vector3(0,h,0)); groundPlane.setFromNormalAndCoplanarPoint(THREE.Object3D.DEFAULT_UP,q); const r=ray.ray.intersectPlane(groundPlane,new THREE.Vector3()); if(!r) break; board.worldToLocal(r); x=r.x+COLS/2-.5; y=r.z+ROWS/2-.5; } if(x<-.5||y<-.5||x>COLS-.5||y>ROWS-.5) x=y=undefined; }
  return {unit,x,y};
}
// a box dragged across the table selects everything of yours inside it
const boxLine=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([0,1,2,3].map(()=>new THREE.Vector3())),new THREE.LineBasicMaterial({color:0xffe066})); boxLine.visible=false; board.add(boxLine);
function showBox(a,b){ const pts=[[a.x,a.y],[b.x,a.y],[b.x,b.y],[a.x,b.y]].map(([x,y])=>world.pos(x,y,battle).add(new THREE.Vector3(0,.25,0))); boxLine.geometry.setFromPoints(pts); boxLine.visible=true; }
function boxSelect(a,b){ const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y);
  selected.clear(); for(const u of battle.alive(0)) if(u.x>=x0-.3&&u.x<=x1+.3&&u.y>=y0-.3&&u.y<=y1+.3) selected.add(u.id); sound.play('select'); }
function marker(x,y,color){ const m=new THREE.Mesh(new THREE.RingGeometry(.3,.4,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false})); world.pos(x,y,battle,m.position).y+=.04; fx.add(m); markers.push({m,t:0}); }
const markers=[];
function click(t){
  if(!t) return;
  if(t.uv) return press(t.uv);
  if(battle.over) return;
  if(volleyMode&&t.x!==undefined){ const ids=chosen().filter(i=>KINDS[battle.byId(i).kind].ranged); const n=battle.volley(ids,t.x,t.y); volleyMode=false; drawPanel();
    say(n?'Loose!':'Not ready',n?'':'Archers need to be within range and rested',1.5); if(n) marker(t.x,t.y,0xff9a2a); return; }
  if(t.unit&&t.unit.side===0){ if(selected.has(t.unit.id)) selected.delete(t.unit.id); else selected.add(t.unit.id); sound.play('select'); drawPanel(); return; }
  if(t.unit&&t.unit.side===1&&selected.size){ battle.attack(chosen(),t.unit.id); marker(t.unit.x,t.unit.y,0xff4444); sound.play('order'); return; }
  if(t.x!==undefined&&selected.size){ battle.move(chosen(),t.x,t.y); marker(t.x,t.y,0xffe066); }
}
function pressStart(c){ const t=pointed(); c.down={t,start:t.x!==undefined&&!t.uv&&!t.unit?{x:t.x,y:t.y}:null,drag:false}; if(t.uv) click(t); }
function pressMove(c){ const d=c.down; if(!d||!d.start) return; const t=pointed(); if(t.x===undefined) return; if(Math.hypot(t.x-d.start.x,t.y-d.start.y)>1.2) d.drag=true; if(d.drag){ d.end={x:t.x,y:t.y}; showBox(d.start,d.end); } }
function pressEnd(c){ const d=c.down; c.down=null; boxLine.visible=false; if(!d||d.t.uv) return; if(d.drag&&d.end){ boxSelect(d.start,d.end); drawPanel(); return; } click(pointed()); }

const handFactory=new XRHandModelFactory();
const controllers=[0,1].map(n=>{
  const c=renderer.xr.getController(n), s=c.userData;
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-1)]),new THREE.LineBasicMaterial({color:0xffe27a})); c.add(line); s.line=line;
  const dot=new THREE.Mesh(new THREE.SphereGeometry(.006,8,6),new THREE.MeshBasicMaterial({color:0xffe27a})); dot.position.z=-1; line.add(dot);
  const hand=renderer.xr.getHand(n), model=handFactory.createHandModel(hand,'spheres'); hand.add(model); scene.add(hand); s.handModel=model;
  c.addEventListener('connected',e=>s.source=e.data); c.addEventListener('disconnected',()=>{ s.source=null; s.down=null; });
  const tip=()=>{ const j=hand.joints?.['index-finger-tip']; return s.source?.hand&&j?j.getWorldPosition(new THREE.Vector3()):new THREE.Vector3().setFromMatrixPosition(c.matrixWorld); };
  c.addEventListener('selectstart',()=>{ sound.start(); aim(c);
    if(placing){ scene.updateMatrixWorld(); const b=ray.intersectObject(chooser)[0]; if(b&&b.uv.y<.22&&b.uv.x>.25&&b.uv.x<.75) return finishPlacing(floating());
      const h=ray.intersectObjects([...planeMeshes.values()])[0]; if(h){ const f=fromPlane(h.object.userData.plane.polygon,h.object.matrix,headPos()); if(f.width>.3&&f.depth>.2) return finishPlacing(f); } return corner(tip()); }
    pressStart(s); });
  c.addEventListener('selectend',()=>{ if(placing) return; aim(c); pressEnd(s); });
  c.addEventListener('squeezestart',()=>{ aim(c); if(placing) return corner(tip()); selected.clear(); volleyMode=false; drawPanel(); sound.play('select'); });
  scene.add(c); return c;
});
function aim(c){ ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0,0,-1).transformDirection(c.matrixWorld); }

// mouse, for trying it on a screen: left button selects, drags a box and gives orders; right button orders
const mouse=new THREE.Vector2(), mouseState={};
const fromMouse=e=>{ mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2); ray.setFromCamera(mouse,camera); };
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
renderer.domElement.addEventListener('pointerdown',e=>{ if(renderer.xr.isPresenting) return; sound.start(); fromMouse(e);
  if(e.button===2){ const t=pointed(); if(t.unit?.side===1&&selected.size){ battle.attack(chosen(),t.unit.id); marker(t.unit.x,t.unit.y,0xff4444); } else if(t.x!==undefined&&selected.size){ battle.move(chosen(),t.x,t.y); marker(t.x,t.y,0xffe066); } return; }
  pressStart(mouseState); });
renderer.domElement.addEventListener('pointermove',e=>{ if(renderer.xr.isPresenting) return; fromMouse(e); hover=pointed().unit?.id??null; pressMove(mouseState); });
addEventListener('pointerup',e=>{ if(renderer.xr.isPresenting||e.button===2) return; fromMouse(e); pressEnd(mouseState); });

// ---------------- what happens in the battle shows up as effects and sound ----------------
const lastSay={};
function react(e){
  const p=e.x!==undefined?world.pos(e.x,e.y,battle):null;
  if(e.type==='arrow'){ shootArrows(e); sound.play('arrow'); }
  else if(e.type==='hit'){ if(Math.random()<.35) burst(p.x,p.y+.15,p.z,0xd0d6dc,3,1.2,.025,.3,3); }
  else if(e.type==='swing') sound.play('swing');
  else if(e.type==='impact'){ burst(p.x,p.y+.1,p.z,0xb59b73,26,3,.08,.7,6); sound.play(e.braced?'thud':'charge'); if(e.braced) say('The spears held!','Knights charging into spearmen get hurt',2); }
  else if(e.type==='fall') burst(p?.x??0,.05,p?.z??0,0x8a7a5a,0,1,.05,.4);
  else if(e.type==='fire'){ const a=world.pos(e.x,e.y,battle).add(new THREE.Vector3(0,1.25,0)), b=world.pos(e.tx,e.ty,battle); for(let i=0;i<26;i++){ const t=i/26; burst(a.x+(b.x-a.x)*t,a.y*(1-t)+.1,a.z+(b.z-a.z)*t,Math.random()<.5?0xff7a1a:0xffd23f,1,.4,.09+t*.08,.5+t*.4,-.5); } burst(b.x,b.y+.1,b.z,0xff5a1a,20,2,.1,.8,-1); sound.play('fire'); }
  else if(e.type==='death'){ burst(p.x,p.y+.2,p.z,e.side?0xd0463a:0x3f7fe0,24,2.2,.06,.9,2); sound.play('death');
    if(e.side===0) say('Regiment lost',`${KINDS[e.kind].label} have fallen`,2); }
  else if(e.type==='capture'){ const f=battle.flags[e.flag]; const q=world.pos(f.x,f.y,battle); burst(q.x,1.4,q.z,e.side?0xd0463a:0xffe066,40,2.5,.07,1.2,1.5);
    sound.play(e.side?'lost':'capture'); say(e.side?`The enemy took flag ${'ABC'[e.flag]}`:`Flag ${'ABC'[e.flag]} is ours!`,e.side?'Win it back before your army drains away':'Hold more flags than the enemy to drain their army',2.5); }
  else if(e.type==='reinforce'){ sound.play('reinforce'); if(e.side===0) say('Reinforcements!','Fresh regiments have arrived at your camp',2.5); }
  else if(e.type==='thunk'&&e.tree) burst(p.x,p.y+.4,p.z,0x4f9a3a,4,1,.04,.4);
  else if(e.type==='victory'){ say('VICTORY!','The field is yours. Press New battle to play again',10); sound.play('victory'); }
  else if(e.type==='defeat'){ say('DEFEAT','Your army is spent. Press New battle to try again',10); sound.play('defeat'); }
}
let dragonSeen=new Set();
function dust(dt){ for(const u of battle.units){ if(u.dead||u.state!=='walk'||KINDS[u.kind].fly) continue; if(Math.random()<dt*(KINDS[u.kind].cavalry?9:4)){ const p=world.pos(u.x,u.y,battle), h=u.heading; burst(p.x-Math.sin(h)*.4+(Math.random()-.5)*.5,p.y+.02,p.z-Math.cos(h)*.4+(Math.random()-.5)*.5,0xcbb994,1,.25,.12,.9,-.15); } }
  for(const u of battle.units) if(u.kind==='dragon'&&!dragonSeen.has(u.id)&&!u.dead){ dragonSeen.add(u.id); say('A DRAGON!','Only archers can bring it down',3.5); sound.play('charge'); } }

// ---------------- the game ----------------
function newBattle(){
  battle=new Battle(COLS,ROWS,Math.random,level).setup(); battle.events.length=0; started=false; paused=false; selected.clear(); volleyMode=false; dragonSeen=new Set();
  for(const m of marks.values()) board.remove(m.g); marks.clear(); army.clear(); P.length=0; A.length=0; for(const m of markers) fx.remove(m.m); markers.length=0;
  world.build(battle); setZoom(1); drawPanel(); renderer.shadowMap.needsUpdate=true;
}
async function startXR(mode){
  sound.start();
  const session=await navigator.xr.requestSession(mode,{requiredFeatures:['local-floor'],optionalFeatures:['hand-tracking','plane-detection']});
  ar=mode==='immersive-ar'; planesOK=!session.enabledFeatures||session.enabledFeatures.includes('plane-detection'); scanned=false;
  scene.background=ar?null:SKY; floor.visible=!ar; for(const c of controllers) c.userData.handModel.visible=!ar;
  session.addEventListener('end',()=>{ placing=false; chooser.visible=false; board.visible=panel.visible=legs.visible=true; ar=false; floor.visible=true; scene.background=SKY; desktop(); $('ui').hidden=false; });
  await renderer.xr.setSession(session); $('ui').hidden=true;
  if(ar) startPlacing(); else { surface={center:new THREE.Vector3(0,.8,-.6),width:1.15,depth:.72,yaw:0}; layout(); if(!started) say('Tabletop Tactics','Press START BATTLE on the panel when you are ready',5); }
}
function desktop(){ surface={center:new THREE.Vector3(0,.75,-.62),width:1.15,depth:.72,yaw:0}; scene.background=SKY; camera.position.set(0,1.45,.32); camera.lookAt(0,.72,-.52); layout(); }

let last=0, frames=0, lastError='';
function frame(time,xrFrame){
  try{ step(time,xrFrame); }catch(e){ const msg=String(e?.message||e); if(msg!==lastError){ lastError=msg; console.error(e); $('status').textContent='Error: '+msg; } }
  try{ renderer.render(scene,camera); }catch(e){ console.error(e); }
}
function step(time,xrFrame){
  const dt=Math.max(0,Math.min((time-last)/1000,.05))||0; last=time; const t=time/1000;
  if(placing&&xrFrame){ updatePlanes(xrFrame);
    if(chooserDue>0&&--chooserDue===0||chooser.position.distanceTo(headPos())>2){ const h=headPos(), f=new THREE.Vector3(0,0,-1).applyQuaternion(renderer.xr.getCamera().quaternion).setY(0).normalize(); chooser.position.copy(h).addScaledVector(f,.8); chooser.position.y-=.12; chooser.lookAt(h); }
    seen+=dt; const s=renderer.xr.getSession(); if(!scanned&&!corners.length&&seen>4&&!planeMeshes.size&&s?.initiateRoomCapture){ scanned=true; s.initiateRoomCapture().catch(()=>{}); } }
  const run=started&&!paused&&!placing&&!battle.over;
  if(run) for(let i=0;i<speed;i++){ battle.update(dt); for(const e of battle.events) react(e); battle.events.length=0; }
  const gdt=run?dt*speed:0;
  army.update(battle,gdt,t); world.update(battle,dt,t); if(run) dust(gdt); updateFx(dt);
  for(let i=markers.length-1;i>=0;i--){ const k=markers[i]; k.t+=dt; k.m.scale.setScalar(1+k.t*2); k.m.material.opacity=1-k.t/.7; if(k.t>.7){ fx.remove(k.m); markers.splice(i,1); } }
  const cam=renderer.xr.isPresenting?renderer.xr.getCamera():camera; updateMarks(t,cam);
  for(const c of controllers){ const s=c.userData.source; c.userData.line.visible=!!s; if(!s) continue; aim(c);
    if(!placing){ const p=pointed(); if(!p.uv) hover=p.unit?.id??hover; c.userData.line.scale.z=p.uv?.6:1.5; pressMove(c.userData);
      const g=s.gamepad; if(g&&s.handedness==='right'){ const y=g.axes[3]||0; if(Math.abs(y)>.5){ surface.center.y=THREE.MathUtils.clamp(surface.center.y-y*.25*dt,.2,1.4); layout(); } } } }
  if(notice.visible&&(notice.left-=dt)<=0) notice.visible=false;
  if((frames%15)===0) drawPanel();
  sound.battle(started&&!battle.over&&!paused);
  renderer.shadowMap.needsUpdate=(++frames%2===0);
}
addEventListener('resize',()=>{ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); });

$('status').textContent='Loading…';
army.loadGiants('../').then(()=>{
  newBattle(); desktop(); renderer.setAnimationLoop(frame); $('status').textContent='Ready';
  for(const [id,mode] of [['ar','immersive-ar'],['vr','immersive-vr']]){ const b=$(id); b.onclick=()=>startXR(mode).catch(e=>$('status').textContent=e.message); navigator.xr?.isSessionSupported(mode).then(ok=>b.hidden=!ok); }
  $('start').onclick=()=>command('start');
  window.game={get battle(){return battle},army,world,board,camera,scene,renderer,controllers,command,selected,get placing(){return placing},get started(){return started},get frames(){return frames},say,layout,setZoom,ready:true};
});
