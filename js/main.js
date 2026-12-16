import * as THREE from 'three';
import {XRHandModelFactory} from 'three/addons/webxr/XRHandModelFactory.js';
import {Sim, TREES, VILLAGERS, MONSTERS} from './sim.js';
import {View} from './view.js';
import {TEX} from './models.js';
import {Menu} from './menu.js';
import {Sound} from './audio.js';
import {fromCorners, fromPlane, gridFor} from './placement.js';

const KEY='tabletop-v2', $=id=>document.getElementById(id);
const scene=new THREE.Scene(), DAYSKY=new THREE.Color(0xbfe0f5), NIGHTSKY=new THREE.Color(0x1b2745);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.02,60);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
renderer.setSize(innerWidth,innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.xr.enabled=true; renderer.xr.setFoveation(1); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate=false; document.body.append(renderer.domElement);
const hemi=new THREE.HemisphereLight(0xeaf4ff,0x6b5a48,1.8), sun=new THREE.DirectionalLight(0xffe9c4,2); scene.add(hemi,sun,sun.target);
sun.castShadow=true; sun.shadow.mapSize.set(1024,1024); sun.shadow.bias=-.0004; sun.shadow.normalBias=.004;
const floor=new THREE.Mesh(new THREE.CircleGeometry(5,48).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial({color:0x6f756c})); scene.add(floor);
const legs=new THREE.Group(); scene.add(legs);
const view=new View(scene), menu=new Menu(), sound=new Sound();
scene.add(menu.mesh);

let sim, fresh=false, speed=1, paused=false, confirmNew=null;
let surface={center:new THREE.Vector3(0,.75,-.65),width:1.1,depth:.72,yaw:0};
function newSim(starter=true){const [c,r]=gridFor(surface.width,surface.depth); sim=new Sim(c,r); if(starter) sim.starter();}
function save(){ if(sim&&!fresh) try{localStorage.setItem(KEY,sim.save())}catch(e){} }
function restore(){
  try{const s=localStorage.getItem(KEY); if(s) sim=Sim.load(s);}catch(e){console.warn(e)}
  if(!sim){ newSim(); fresh=true; }
}
// put the board and menu on the chosen surface
function layout(){
  const k=Math.min(surface.width/sim.cols,surface.depth/sim.rows);
  view.board.position.copy(surface.center); view.board.position.y+=.3*k+.003; view.board.rotation.y=surface.yaw; view.board.scale.setScalar(k);
  const near=new THREE.Vector3(Math.sin(surface.yaw),0,Math.cos(surface.yaw));
  menu.mesh.position.copy(surface.center).addScaledVector(near,sim.rows*k/2+.16); menu.mesh.position.y-=.06;
  menu.mesh.rotation.set(-.75,surface.yaw,0,'YXZ');
  // keep the shadow map tight around the board
  const r=Math.hypot(sim.cols,sim.rows)*k/2+.05; sun.target.position.copy(surface.center); sun.position.copy(surface.center).add(new THREE.Vector3(r*.9,r*1.6,r*.6)); sun.target.updateMatrixWorld();
  Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.01,far:r*4}); sun.shadow.camera.updateProjectionMatrix();
  legs.clear();
  if(!ar){ const w=sim.cols*k,d=sim.rows*k,h=surface.center.y; const m=new THREE.MeshLambertMaterial({map:TEX.plank,color:0xb08a68});
    for(const x of [-1,1]) for(const z of [-1,1]){const l=new THREE.Mesh(new THREE.BoxGeometry(.05,h,.05),m); l.position.set(x*(w/2-.04),h/2,z*(d/2-.04)).applyAxisAngle(THREE.Object3D.DEFAULT_UP,surface.yaw).add(new THREE.Vector3(surface.center.x,0,surface.center.z)); legs.add(l);} }
}
function rebuild(){ view.rebuildBase(sim); layout(); }

// ---- finding your table or bed ----
let ar=false, placing=false, corners=[], planeMeshes=new Map();
const banner=(()=>{const c=document.createElement('canvas'); c.width=1024;c.height=512; const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(.6,.3),new THREE.MeshBasicMaterial({map:t,depthTest:false})); m.renderOrder=10; m.visible=false; scene.add(m);
  m.say=step=>{const g=c.getContext('2d'); g.fillStyle='#14202e'; g.fillRect(0,0,1024,512); g.fillStyle='#fff'; g.textAlign='center'; g.font='bold 48px sans-serif'; g.fillText('Choose your table or bed',512,62);
    g.font='32px sans-serif'; g.fillText('Point at a highlighted surface and pull the trigger / pinch',512,128);
    g.fillStyle='#ffd54a'; g.fillText('Or mark it yourself: touch with grip (or pinch) three times',512,198);
    ['1. near LEFT corner','2. near RIGHT corner','3. anywhere on the FAR edge'].forEach((s,i)=>{g.fillStyle=i===step?'#ffd54a':'#8899aa'; g.fillText((i<step?'✓ ':'')+s,512,250+i*44);});
    g.fillStyle='#2d4a66'; g.fillRect(262,400,500,84); g.fillStyle='#fff'; g.font='34px sans-serif'; g.fillText('Float a table in front of me',512,454); t.needsUpdate=true;};
  return m;})();
const headPos=()=>renderer.xr.isPresenting?renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()):camera.position.clone();
let bannerDue=0;
function startPlacing(){ placing=true; seen=0; corners=[]; view.board.visible=menu.mesh.visible=false; legs.visible=false; banner.say(0); banner.visible=true; bannerDue=20; }
function finishPlacing(s){
  if(s) surface=s; placing=false; banner.visible=false; view.board.visible=menu.mesh.visible=true; legs.visible=true; clearPlanes();
  for(const d of dots) scene.remove(d); dots.length=0;
  if(fresh){ newSim(); fresh=false; } // a first village is sized to the surface
  rebuild(); save(); sound.play('spawn');
}
function floating(){
  const head=headPos(), f=new THREE.Vector3(0,0,-1).applyQuaternion((renderer.xr.isPresenting?renderer.xr.getCamera():camera).quaternion).setY(0).normalize();
  return {center:head.clone().addScaledVector(f,.65).setY(Math.max(.55,head.y-.75)),width:1,depth:.66,yaw:Math.atan2(-f.x,-f.z)};
}
const dots=[];
function corner(p){
  if(corners.length&&corners[corners.length-1].distanceTo(p)<.1) return;
  corners.push(p.clone()); const d=new THREE.Mesh(new THREE.SphereGeometry(.015),new THREE.MeshBasicMaterial({color:0xffd54a})); d.position.copy(p); scene.add(d); dots.push(d);
  if(corners.length===3){ const s=fromCorners(...corners); if(s) return finishPlacing(s); corners=[]; for(const x of dots) scene.remove(x); dots.length=0; }
  banner.say(corners.length); sound.play('place');
}
function clearPlanes(){for(const m of planeMeshes.values()) scene.remove(m); planeMeshes.clear();}
function updatePlanes(frame){
  const ref=renderer.xr.getReferenceSpace(), found=frame.detectedPlanes||new Set();
  for(const plane of found){
    if(plane.orientation!=='horizontal') continue; const pose=frame.getPose(plane.planeSpace,ref); if(!pose) continue;
    const y=pose.transform.position.y; if(y<.2||y>1.3) continue;
    let m=planeMeshes.get(plane);
    if(!m){const shape=new THREE.Shape(plane.polygon.map(p=>new THREE.Vector2(p.x,p.z)));
      const good=/table|bed|desk|couch/.test(plane.semanticLabel||'');
      m=new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:good?0x39d98a:0x4aa8ff,transparent:true,opacity:.4,side:THREE.DoubleSide,depthWrite:false}));
      m.matrixAutoUpdate=false; m.userData.plane=plane; scene.add(m); planeMeshes.set(plane,m);}
    m.matrix.fromArray(pose.transform.matrix); m.matrixWorldNeedsUpdate=true;
  }
}

// ---- pointing and acting ----
const ray=new THREE.Raycaster(), ground=new THREE.Plane(), tmp=new THREE.Vector3();
function aim(c){ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0,0,-1).transformDirection(c.matrixWorld);}
function pointed(){
  scene.updateMatrixWorld();
  if(menu.mesh.visible){const h=ray.intersectObject(menu.mesh)[0]; if(h) return {uv:h.uv};}
  const b=view.board; ground.setFromNormalAndCoplanarPoint(THREE.Object3D.DEFAULT_UP,b.position);
  // creatures first, so they can be grabbed
  let actor=null,best=1e9;
  for(const a of sim.actors){const v=view.live.get(a.id); if(!v||!v.root.visible) continue; v.root.getWorldPosition(tmp); tmp.y+=.45*b.scale.x; const d=ray.ray.distanceToPoint(tmp); if(d<.75*b.scale.x&&d<best){best=d; actor=a;}}
  // tall pieces next, then the ground
  let cell=null; const hit=ray.intersectObjects(view.things.children,true)[0];
  if(hit){let o=hit.object; while(o.parent!==view.things) o=o.parent; cell=[Math.round(o.position.x+sim.cols/2-.5),Math.round(o.position.z+sim.rows/2-.5)];}
  const p=ray.ray.intersectPlane(ground,new THREE.Vector3());
  if(p){b.worldToLocal(p); const x=Math.floor(p.x+sim.cols/2), y=Math.floor(p.z+sim.rows/2); if(sim.inside(x,y)) return {actor,cell:cell||[x,y],ground:[x,y],fx:p.x+sim.cols/2-.5,fy:p.z+sim.rows/2-.5};}
  return actor||cell?{actor,cell,ground:cell}:null;
}
let turn=0;
function command(id){
  sound.play('place');
  if(id.startsWith('tab:')) return;
  if(id==='!rain') sim.makeRain();
  if(id==='!raids'){sim.raids=!sim.raids; sim.raidIn=8; menu.labels['!raids']=`⚔ Raids: ${sim.raids?'ON':'off'}`;}
  if(id==='!move'&&renderer.xr.isPresenting&&ar) startPlacing();
  if(id==='!speed'){speed=speed===1?3:1; menu.labels['!speed']=`⏩ Speed: ${speed}x`;}
  if(id==='!pause'){paused=!paused; menu.labels['!pause']=paused?'▶ Resume':'⏸ Pause';}
  if(id==='!auto'){sim.autoBuild=!sim.autoBuild; menu.labels['!auto']=`🏗 Auto-build: ${sim.autoBuild?'ON':'off'}`;}
  if(id==='!sound'){sound.on=!sound.on; menu.labels['!sound']=`🔊 Sound: ${sound.on?'ON':'off'}`;}
  if(id==='!grass'){view.grass=!view.grass; view.slab.visible=view.tufts.visible=view.grass;}
  if(id==='!shadows'){sun.castShadow=!sun.castShadow; menu.labels['!shadows']=`🌓 Shadows: ${sun.castShadow?'ON':'off'}`;}
  if(id==='!new'||id==='!empty'){ // ask twice before wiping a world
    if(confirmNew!==id){confirmNew=id; menu.labels[id]='Tap again to wipe'; setTimeout(()=>{if(confirmNew===id){confirmNew=null; delete menu.labels[id]; menu.draw();}},4000);}
    else{confirmNew=null; delete menu.labels[id]; newSim(id==='!new'); rebuild(); save();}
  }
  menu.draw();
}
const PAINT=new Set(['water','erase','fence']);
function use(t,first){
  const tool=menu.tool;
  if(tool==='hand') return;
  if(tool.startsWith('+')){ if(first&&t.ground){const kind=tool.slice(1); const a=sim.spawn(kind,...t.ground); if(a&&!MONSTERS[kind]?.fly&&kind!=='bee'&&kind!=='fish') sim.drop(a,...t.ground);} return; }
  if(!t.cell) return;
  if(tool==='erase'){ if(t.actor) sim.remove(t.actor); else sim.erase(...t.cell); return; }
  if(tool==='lightning'){ if(first) sim.lightning(...(t.actor?[Math.round(t.actor.x),Math.round(t.actor.y)]:t.cell)); return; }
  if(tool==='turn'){ const o=sim.at(...t.cell); if(first&&o&&!TREES.includes(o.type)){o.rot=((o.rot||0)+1)%4; sim.dirty=true;} return; }
  if(sim.place(tool,...t.ground)){ const o=sim.at(...t.ground); if(o&&!TREES.includes(o.type)) o.rot=turn; }
}

const hands=new XRHandModelFactory(), handModels=[];
const controllers=[0,1].map(n=>{
  const c=renderer.xr.getController(n), state=c.userData;
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-1)]),new THREE.LineBasicMaterial({transparent:true,opacity:.6})); c.add(line); state.line=line;
  const hand=renderer.xr.getHand(n), model=hands.createHandModel(hand,'spheres'); hand.add(model); scene.add(hand); handModels.push(model);
  c.addEventListener('connected',e=>state.source=e.data);
  c.addEventListener('disconnected',()=>{state.source=null; release(c);});
  const tip=()=>{const j=hand.joints?.['index-finger-tip']; if(state.source?.hand&&j) return j.getWorldPosition(new THREE.Vector3()); return new THREE.Vector3().setFromMatrixPosition(c.matrixWorld);};
  c.addEventListener('selectstart',()=>{
    sound.start(); aim(c);
    if(placing){
      scene.updateMatrixWorld();
      const b=ray.intersectObject(banner)[0]; if(b&&b.uv.y<.22&&b.uv.x>.25&&b.uv.x<.75) return finishPlacing(floating());
      const h=ray.intersectObjects([...planeMeshes.values()])[0];
      if(h){const plane=h.object.userData.plane, s=fromPlane(plane.polygon,h.object.matrix,headPos()); if(s.width>.25&&s.depth>.15) return finishPlacing(s);}
      return corner(tip());
    }
    const t=pointed(); if(!t) return;
    if(t.uv){const id=menu.press(t.uv); if(id) command(id); return;}
    if(menu.tool==='hand'&&t.actor) return grab(c,t.actor);
    state.painting=true; state.last=String(t.ground); use(t,true);
  });
  c.addEventListener('selectend',()=>{state.painting=false; release(c);});
  c.addEventListener('squeezestart',()=>{
    aim(c); if(placing) return corner(tip());
    const t=pointed(); if(!t||t.uv) return;
    if(t.actor) grab(c,t.actor); else if(t.cell) sim.erase(...t.cell);
  });
  c.addEventListener('squeezeend',()=>release(c));
  scene.add(c); return c;
});
function grab(c,a){ if(a.dead) return; a.held=true; c.userData.held=a; }
function release(c){ const a=c.userData.held; if(!a) return; c.userData.held=null; sim.drop(a,a.x,a.y); sound.play('place'); }

// mouse or touch, for trying it on a screen
const mouse=new THREE.Vector2(); let mouseHeld=false;
const fromMouse=e=>{mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2); ray.setFromCamera(mouse,camera);};
renderer.domElement.addEventListener('pointerdown',e=>{if(renderer.xr.isPresenting||!sim)return; sound.start(); fromMouse(e); const t=pointed(); if(!t)return; if(t.uv){const id=menu.press(t.uv); if(id) command(id); return;} mouseHeld=true; use(t,true);});
renderer.domElement.addEventListener('pointermove',e=>{if(!mouseHeld||!PAINT.has(menu.tool))return; fromMouse(e); const t=pointed(); if(t&&!t.uv) use(t,false);});
addEventListener('pointerup',()=>mouseHeld=false);

// ---- sessions ----
async function start(mode){
  sound.start();
  const session=await navigator.xr.requestSession(mode,{requiredFeatures:['local-floor'],optionalFeatures:['hand-tracking','plane-detection']});
  ar=mode==='immersive-ar'; scene.background=ar?null:DAYSKY; floor.visible=!ar; for(const m of handModels) m.visible=!ar;
  session.addEventListener('end',()=>{save(); placing=false; banner.visible=false; view.board.visible=menu.mesh.visible=legs.visible=true; clearPlanes(); ar=false; floor.visible=true; desktop(); $('ui').hidden=false;});
  await renderer.xr.setSession(session); $('ui').hidden=true;
  if(ar){ startPlacing(); session.requested=performance.now(); } else { surface={center:new THREE.Vector3(0,.78,-.65),width:1.1,depth:.72,yaw:0}; if(fresh){newSim(); fresh=false;} rebuild(); }
}
function desktop(){
  surface={center:new THREE.Vector3(0,.75,-.65),width:1.1,depth:.72,yaw:0}; scene.background=DAYSKY;
  camera.position.set(0,1.55,.42); camera.lookAt(0,.72,-.47); if(sim) rebuild();
}

let last=0, frames=0, saveIn=5, statusIn=0, flick=false, scanned=false, seen=0;
function frame(time,xrFrame){
  const dt=Math.min((time-last)/1000,.05)||0; last=time;
  if(placing&&xrFrame){
    updatePlanes(xrFrame);
    if(bannerDue>0&&--bannerDue===0){const h=headPos(), f=new THREE.Vector3(0,0,-1).applyQuaternion(renderer.xr.getCamera().quaternion).setY(0).normalize(); banner.position.copy(h).addScaledVector(f,.8); banner.position.y-=.12; banner.lookAt(h);}
    // with no room scan there are no surfaces to show, so offer to make one, once
    seen+=dt; const s=renderer.xr.getSession(); if(!scanned&&!corners.length&&seen>4&&!planeMeshes.size&&s.initiateRoomCapture){scanned=true; s.initiateRoomCapture().catch(()=>{});}
  }
  if(!placing&&!paused) for(let i=0;i<speed;i++) sim.update(dt);
  for(const c of controllers){
    const s=c.userData.source; c.userData.line.visible=!!s; if(!s) continue;
    aim(c); if(placing) continue;
    const g=s.gamepad;
    if(g&&s.handedness==='right'){
      const x=g.axes[2]||0,y=g.axes[3]||0;
      if(Math.abs(x)>.7&&!flick){turn=(turn+(x>0?3:1))%4; flick=true;} else if(Math.abs(x)<.3) flick=false;
      if(Math.abs(y)>.5&&Math.abs(y)>Math.abs(x)){surface.center.y=THREE.MathUtils.clamp(surface.center.y-y*.25*dt,.2,1.4); layout();}
    }
    const t=pointed();
    if(c.userData.held&&t?.fx!==undefined){const a=c.userData.held; a.x=t.fx; a.y=t.fy;}
    c.userData.line.scale.z=t?.uv?.6:1;
    if(t&&!t.uv&&t.ground){view.cursor.visible=true; view.pos(...t.ground,sim,tmp); view.cursor.position.set(tmp.x,.06,tmp.z);}
    if(c.userData.painting&&t&&!t.uv&&PAINT.has(menu.tool)&&String(t.ground)!==c.userData.last){c.userData.last=String(t.ground); use(t,false);}
  }
  view.sync(sim,paused?0:dt*speed,time/1000);
  view.cursor.visible&&=controllers.some(c=>c.userData.source);
  for(const e of sim.events){view.effect(e,sim); sound.play(e.type);} sim.events.length=0;
  // day and night
  const k=sim.night?1:0; hemi.intensity+=((k?.9:1.8)-hemi.intensity)*dt; sun.intensity+=((k?.45:2)-sun.intensity)*dt;
  if(!ar) scene.background=(scene.background||DAYSKY).clone().lerp(k?NIGHTSKY:DAYSKY,Math.min(1,dt));
  sound.battle(sim.raids&&sim.monsters().length>0);
  if((statusIn-=dt)<=0){statusIn=.5; menu.setStatus(`👥 ${sim.villagers().length}   🪵 planks ${sim.stock.planks}   🌾 food ${sim.stock.food}   ${sim.night?'🌙 night':'☀ day'}${sim.monsters().length?'   ⚠ monsters!':''}`);}
  if((saveIn-=dt)<=0){saveIn=5; save();}
  renderer.shadowMap.needsUpdate=(++frames%3===0||frames<10);
  renderer.render(scene,camera);
}
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight);});
addEventListener('pagehide',save);

view.load((n,all)=>$('status').textContent=n<all?`Loading ${n} of ${all}…`:'Ready').then(()=>{
  restore(); menu.labels['!raids']=`⚔ Raids: ${sim.raids?'ON':'off'}`; menu.draw(); desktop(); renderer.setAnimationLoop(frame);
  for(const [id,mode] of [['ar','immersive-ar'],['vr','immersive-vr']]){const b=$(id); b.onclick=()=>start(mode).catch(e=>$('status').textContent=e.message); navigator.xr?.isSessionSupported(mode).then(ok=>b.hidden=!ok);}
  window.game={get sim(){return sim},view,menu,camera,scene,renderer,controllers,get placing(){return placing},get surface(){return surface},ready:true};
});
