import * as THREE from 'three';
import {XRHandModelFactory} from 'three/addons/webxr/XRHandModelFactory.js';
import {Sim, TREES, VILLAGERS, MONSTERS, DAY} from './sim.js?v=1797449492';
import {LAST_WAVE} from './battle.js?v=1797449492';
import {boulder} from './models.js?v=1797449492';
import {View} from './view.js?v=1797449492';
import {TEX} from './models.js?v=1797449492';
import {Danger} from './danger.js?v=1797449492';
import {Menu} from './menu.js?v=1797449492';
import {Sound} from './audio.js?v=1797449492';
import {fromCorners, fromPlane, gridFor} from './placement.js?v=1797449492';

// Some headsets throw when room surfaces are read without permission, and three.js reads them every frame.
// Turn that into "no surfaces" so the picture never stops.
if(globalThis.XRFrame){ const d=Object.getOwnPropertyDescriptor(XRFrame.prototype,'detectedPlanes');
  if(d?.get) Object.defineProperty(XRFrame.prototype,'detectedPlanes',{configurable:true,get(){ try{ return d.get.call(this); }catch(e){ return undefined; } }}); }
const KEY='tabletop-v2', $=id=>document.getElementById(id);
const scene=new THREE.Scene(), DAYSKY=new THREE.Color(0xbfe0f5), NIGHTSKY=new THREE.Color(0x1b2745);
const skyColor=new THREE.Color(), SKY=[[0,0xf2a86b],[.1,0xbfe0f5],[.58,0xbfe0f5],[.68,0xff9a62],[.76,0x1b2745],[.97,0x1b2745],[1,0xf2a86b]].map(([t,c])=>[t,new THREE.Color(c)]);
const mix=new THREE.Color();
function skyAt(t){ const i=Math.max(1,SKY.findIndex(k=>k[0]>=t)), [a,ca]=SKY[i-1], [b,cb]=SKY[i]; return mix.copy(ca).lerp(cb,(t-a)/(b-a)); }
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.02,60);
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
renderer.setSize(innerWidth,innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.xr.enabled=true; renderer.xr.setFoveation(1); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate=false; document.body.append(renderer.domElement);
const hemi=new THREE.HemisphereLight(0xeaf4ff,0x6b5a48,1.8), sun=new THREE.DirectionalLight(0xffe9c4,2); scene.add(hemi,sun,sun.target);
sun.castShadow=true; sun.shadow.mapSize.set(1024,1024); sun.shadow.bias=-.0004; sun.shadow.normalBias=.004;
const floor=new THREE.Mesh(new THREE.CircleGeometry(5,48).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial({color:0x6f756c})); scene.add(floor);
const legs=new THREE.Group(); scene.add(legs);
// headsets ignore the background colour in mixed reality, so being tiny needs a real sky around you
const dome=new THREE.Mesh(new THREE.SphereGeometry(45,24,12),new THREE.MeshBasicMaterial({side:THREE.BackSide,depthWrite:false})); dome.renderOrder=-1; dome.visible=false; scene.add(dome);
function sea(on){ if(ar) on=false; dome.visible=on; floor.visible=on||!ar; floor.position.y=on?-.45:0; floor.scale.setScalar(on?8:1); floor.material.color.setHex(on?0x2f7fc0:0x6f756c); }
const view=new View(scene), menu=new Menu(), sound=new Sound(); view.camera=camera;
const danger=new Danger(scene); let fightBack=true;

// ---- big messages that float in front of you ----
const notice=(()=>{const c=document.createElement('canvas'); c.width=1024; c.height=256; const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(.7,.175),new THREE.MeshBasicMaterial({map:t,transparent:true,depthTest:false})); m.renderOrder=20; m.visible=false; scene.add(m);
  m.say=(text,sub='',seconds=4)=>{const g=c.getContext('2d'); g.clearRect(0,0,1024,256); g.fillStyle='#14202ee6'; g.beginPath(); g.roundRect(0,0,1024,256,40); g.fill(); g.textAlign='center';
    g.fillStyle='#ffd54a'; g.font='bold 84px sans-serif'; g.fillText(text,512,118,980); g.fillStyle='#fff'; g.font='40px sans-serif'; g.fillText(sub,512,200,980); t.needsUpdate=true; m.left=seconds; m.visible=true;
    const cam=renderer.xr.isPresenting?renderer.xr.getCamera():camera, head=cam.getWorldPosition(new THREE.Vector3()), f=new THREE.Vector3(0,0,-1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    m.position.copy(head).addScaledVector(f,1); m.position.y=head.y-.02; m.lookAt(head);};
  return m;})();
const buzz=(c,strength,ms)=>c.userData.source?.gamepad?.hapticActuators?.[0]?.pulse?.(strength,ms)?.catch?.(()=>{});

// ---- shrinking down to walk among the villagers ----
let small=false; const CELL_BIG=1.4;
function shrink(on){
  small=on; menu.labels['!shrink']=on?'🔭 Grow again':'🔍 Shrink me';
  if(!on){ sea(false); if(ar) scene.background=null; layout(); return; }
  const fire=sim.findKeep?.()||(()=>{const i=sim.cells.findIndex(o=>o?.type==='campfire'); return i<0?{x:sim.cols>>1,y:sim.rows>>1}:{x:i%sim.cols,y:(i/sim.cols)|0};})();
  let spot=[fire.x,fire.y],best=1e9;
  for(let y=0;y<sim.rows;y++) for(let x=0;x<sim.cols;x++){ if(sim.at(x,y)||sim.isWater(x,y)) continue; const d=Math.abs(Math.hypot(x-fire.x,y-fire.y-2)); if(d<best){best=d; spot=[x,y];} }
  const head=headPos(), cam=renderer.xr.isPresenting?renderer.xr.getCamera():camera;
  const f=new THREE.Vector3(0,0,-1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  view.board.scale.setScalar(CELL_BIG); view.board.rotation.y=Math.atan2(-f.x,-f.z);
  const offset=view.pos(...spot,sim).multiplyScalar(CELL_BIG).applyAxisAngle(THREE.Object3D.DEFAULT_UP,view.board.rotation.y);
  view.board.position.set(head.x-offset.x,.002,head.z-offset.z);
  menu.mesh.position.copy(head).addScaledVector(f,.6); menu.mesh.position.y=head.y-.5; menu.mesh.rotation.set(-.75,view.board.rotation.y,0,'YXZ');
  legs.clear(); sea(true); shadowArea(new THREE.Vector3(head.x,0,head.z),10);
  notice.say('You are tiny!',ar?'Left stick walks. Your room stays visible':'Left stick walks. With hands: pinch the ground using Grab',6);
}
// move the world so the player appears to travel
function travel(dx,dz){ view.board.position.x-=dx; view.board.position.z-=dz; }
function followMenu(){ const cam=renderer.xr.getCamera(), head=headPos(), f=new THREE.Vector3(0,0,-1).applyQuaternion(cam.quaternion).setY(0).normalize();
  if(menu.mesh.position.distanceTo(head)>1.3){ menu.mesh.position.copy(head).addScaledVector(f,.6); menu.mesh.position.y=head.y-.5; menu.mesh.rotation.set(-.75,Math.atan2(-f.x,-f.z),0,'YXZ'); } }
function shadowArea(center,r){ sun.target.position.copy(center); sun.position.copy(center).add(new THREE.Vector3(r*.9,r*1.6,r*.6)); sun.target.updateMatrixWorld();
  Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:.01,far:r*4}); sun.shadow.camera.updateProjectionMatrix(); }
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
  shadowArea(surface.center,Math.hypot(sim.cols,sim.rows)*k/2+.05);
  legs.clear();
  if(!ar){ const w=sim.cols*k,d=sim.rows*k,h=surface.center.y; const m=new THREE.MeshLambertMaterial({map:TEX.plank,color:0xb08a68});
    for(const x of [-1,1]) for(const z of [-1,1]){const l=new THREE.Mesh(new THREE.BoxGeometry(.05,h,.05),m); l.position.set(x*(w/2-.04),h/2,z*(d/2-.04)).applyAxisAngle(THREE.Object3D.DEFAULT_UP,surface.yaw).add(new THREE.Vector3(surface.center.x,0,surface.center.z)); legs.add(l);} }
}
function rebuild(){ small=false; delete menu.labels['!shrink']; view.rebuildBase(sim); layout(); sea(false); }

// ---- finding your table or bed ----
let planesOK=true, ar=false, placing=false, corners=[], planeMeshes=new Map();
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
function startPlacing(){ if(small) shrink(false); placing=true; seen=0; corners=[]; view.board.visible=menu.mesh.visible=false; legs.visible=false; banner.say(0); banner.visible=true; bannerDue=2; }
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
  if(!planesOK) return;
  let found; try{ found=frame.detectedPlanes; }catch(e){ planesOK=false; return; }
  const ref=renderer.xr.getReferenceSpace(); if(!found) return;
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
  if(id==='!rain'&&sim.spend('rain')) sim.makeRain();
  if(id==='!start'){ sim.startBattle(); menu.tool='hand'; }
  if(id==='!end'&&sim.battle) sim.endBattle();
  if(id==='!wave'){ if(sim.battle) sim.launchWave(); else notice.say('No battle yet','Press Start battle first',3); }
  if(id==='!heal'){ sim.heal(); danger.hp=100; }
  if(id==='!fightback'){ fightBack=!fightBack; danger.clear(); menu.labels['!fightback']=`🎯 Attack me: ${fightBack?'ON':'off'}`; }
  if(id==='!shrink') shrink(!small);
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
const PAINT=new Set(['water','erase','fence','wall']), LINES=new Set(['wall','fence']);
function spin(o){ o.rot=((o.rot||0)+1)%4; sim.dirty=true; sound.play('place'); }
// walls and fences turn to join up with their neighbours
function lineUp(type,x,y){
  const same=(dx,dy)=>sim.at(x+dx,y+dy)?.type===type, ns=same(0,1)||same(0,-1), ew=same(1,0)||same(-1,0);
  const rot=ns&&!ew?1:ew&&!ns?0:turn%2;
  for(const [dx,dy,r] of [[1,0,0],[-1,0,0],[0,1,1],[0,-1,1]]){ const n=sim.at(x+dx,y+dy); if(n?.type===type&&!(r===1?sim.at(x+dx+1,y+dy)?.type===type||sim.at(x+dx-1,y+dy)?.type===type:sim.at(x+dx,y+dy+1)?.type===type||sim.at(x+dx,y+dy-1)?.type===type)){ n.rot=r; sim.dirty=true; } }
  return rot;
}
function use(t,first){
  const tool=menu.tool;
  if(tool==='hand'||tool==='boulder') return;
  if(tool.startsWith('+')){ if(first&&t.ground){const kind=tool.slice(1); const a=sim.spawn(kind,...t.ground); if(a&&!MONSTERS[kind]?.fly&&kind!=='bee'&&kind!=='fish') sim.drop(a,...t.ground);} return; }
  if(!t.cell) return;
  if(tool==='erase'){ if(t.actor) sim.remove(t.actor); else sim.erase(...t.cell); return; }
  if(tool==='lightning'){ if(first&&sim.spend('lightning')) sim.lightning(...(t.actor?[Math.round(t.actor.x),Math.round(t.actor.y)]:t.cell)); return; }
  if(tool==='turn'){ const o=sim.at(...t.cell); if(first&&o&&!TREES.includes(o.type)) spin(o); return; }
  const here=sim.at(...t.cell);
  // tapping a piece with its own tool turns it
  if(first&&here&&here.type===tool&&!TREES.includes(tool)){ spin(here); return; }
  if(sim.place(tool,...t.ground)){ const o=sim.at(...t.ground); if(o&&!TREES.includes(o.type)) o.rot=LINES.has(tool)?lineUp(tool,...t.ground):turn; }
}

const hands=new XRHandModelFactory(), handModels=[];
const controllers=[0,1].map(n=>{
  const c=renderer.xr.getController(n), state=c.userData;
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-1)]),new THREE.LineBasicMaterial({color:0xffe27a})); c.add(line); state.line=line;
  const dot=new THREE.Mesh(new THREE.SphereGeometry(.006,8,6),new THREE.MeshBasicMaterial({color:0xffe27a})); dot.position.z=-1; line.add(dot);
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
    const t=pointed();
    if(t?.uv){const id=menu.press(t.uv); buzz(c,.4,30); if(id) command(id); return;}
    if(menu.tool==='boulder') return pickUpBoulder(c);
    if(!t) return;
    if(menu.tool==='hand'){ if(t.actor) return grab(c,t.actor); if(small&&t.ground){ const p=view.board.localToWorld(view.pos(...t.ground,sim)), head=headPos(); travel(p.x-head.x,p.z-head.z); } return; }
    state.painting=true; state.last=String(t.ground); use(t,true);
  });
  c.addEventListener('selectend',()=>{state.painting=false; release(c);});
  c.addEventListener('squeezestart',()=>{
    aim(c); if(placing) return corner(tip());
    const t=pointed(); if(t?.uv) return;
    if(t?.actor) grab(c,t.actor); else if(menu.tool==='boulder'||sim.battle) pickUpBoulder(c); else if(t?.cell) sim.erase(...t.cell);
  });
  c.addEventListener('squeezeend',()=>release(c));
  scene.add(c); return c;
});
const G=14;
function grab(c,a){ if(a.dead) return; const v=view.live.get(a.id); const at=v?v.root.getWorldPosition(new THREE.Vector3()):view.board.position;
  c.userData.held={actor:a,dist:Math.max(.12,ray.ray.origin.distanceTo(at)),trail:[]}; a.held=true; delete a.h; buzz(c,.6,50); sound.play('place'); }
function pickUpBoulder(c){ if(!sim.spend('boulder')) return; const m=boulder().clone(); scene.add(m); c.userData.held={rock:m,dist:.14,trail:[]}; buzz(c,.5,40); }
// whatever is held follows the hand, and remembers where it has been
function carry(c,now){
  const h=c.userData.held; if(!h) return; const p=ray.ray.at(h.dist,new THREE.Vector3());
  h.trail.push([now,p]); while(h.trail.length>2&&now-h.trail[0][0]>110) h.trail.shift();
  if(h.rock){ h.rock.position.copy(p); h.rock.scale.setScalar(view.board.scale.x); return; }
  const q=view.board.worldToLocal(p.clone()); h.actor.x=q.x+sim.cols/2-.5; h.actor.y=q.z+sim.rows/2-.5; h.actor.holdH=Math.max(0,q.y-.4);
}
function release(c){
  const h=c.userData.held; if(!h) return; c.userData.held=null; if(h.rock) scene.remove(h.rock);
  if(h.actor&&!sim.actors.includes(h.actor)) return;
  const first=h.trail[0], last=h.trail[h.trail.length-1]; if(!last){ if(h.actor) sim.drop(h.actor,h.actor.x,h.actor.y); return; }
  // hand speed in metres a second, turned into the board's directions
  const v=last[1].clone().sub(first[1]).divideScalar(Math.max(.016,(last[0]-first[0])/1000)).applyQuaternion(view.board.quaternion.clone().invert());
  const speed=v.length(); v.multiplyScalar(8).clampLength(0,17);
  const q=view.board.worldToLocal(last[1].clone()), x=q.x+sim.cols/2-.5, y=q.z+sim.rows/2-.5, height=Math.max(.3,q.y);
  if(h.actor){ if(speed>.45){ sim.fling(h.actor,height,v.x,v.z,v.y); buzz(c,1,70); } else { sim.drop(h.actor,x,y); sound.play('place'); } return; }
  if(speed>.45) sim.throwBoulder(x,y,height,v.x,v.z,v.y);
  else { const t=pointed(); if(t&&!t.uv&&t.fx!==undefined) lob(x,y,height,t.actor?t.actor.x:t.fx,t.actor?t.actor.y:t.fy); else sim.throwBoulder(x,y,height,0,0,0); }
  buzz(c,1,60);
}
// throw so that it lands on the target
function lob(x,y,h,tx,ty,T=.7){ sim.throwBoulder(x,y,h,(tx-x)/T,(ty-y)/T,(.5*G*T*T-h)/T); }

// mouse or touch, for trying it on a screen
const mouse=new THREE.Vector2(); let mouseHeld=false;
const fromMouse=e=>{mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2); ray.setFromCamera(mouse,camera);};
renderer.domElement.addEventListener('pointerdown',e=>{if(renderer.xr.isPresenting||!sim)return; sound.start(); fromMouse(e); const t=pointed(); if(!t)return; if(t.uv){const id=menu.press(t.uv); if(id) command(id); return;} if(menu.tool==='boulder'){ if(t.fx!==undefined&&sim.spend('boulder')) lob(t.fx,sim.rows+1,4,t.actor?t.actor.x:t.fx,t.actor?t.actor.y:t.fy,.9); return; } mouseHeld=true; use(t,true);});
renderer.domElement.addEventListener('pointermove',e=>{if(!mouseHeld||!PAINT.has(menu.tool))return; fromMouse(e); const t=pointed(); if(t&&!t.uv) use(t,false);});
addEventListener('pointerup',()=>mouseHeld=false);

// ---- sessions ----
async function start(mode){
  sound.start();
  const session=await navigator.xr.requestSession(mode,{requiredFeatures:['local-floor'],optionalFeatures:['hand-tracking','plane-detection']});
  planesOK=!session.enabledFeatures||session.enabledFeatures.includes('plane-detection'); scanned=false;
  ar=mode==='immersive-ar'; scene.background=ar?null:DAYSKY; floor.visible=!ar; for(const m of handModels) m.visible=!ar;
  session.addEventListener('end',()=>{danger.clear(); small=false; sea(false); notice.visible=false; for(const c of controllers){ const h=c.userData.held; if(h){ c.userData.held=null; if(h.rock) scene.remove(h.rock); else sim.drop(h.actor,h.actor.x,h.actor.y); } } save(); placing=false; banner.visible=false; view.board.visible=menu.mesh.visible=legs.visible=true; clearPlanes(); ar=false; floor.visible=true; desktop(); $('ui').hidden=false;});
  await renderer.xr.setSession(session); $('ui').hidden=true;
  if(ar){ startPlacing(); } else { surface={center:new THREE.Vector3(0,.78,-.65),width:1.1,depth:.72,yaw:0}; if(fresh){newSim(); fresh=false;} rebuild(); }
}
function desktop(){
  surface={center:new THREE.Vector3(0,.75,-.65),width:1.1,depth:.72,yaw:0}; scene.background=DAYSKY;
  camera.position.set(0,1.55,.42); camera.lookAt(0,.72,-.47); if(sim) rebuild();
}

let last=0, frames=0, saveIn=5, statusIn=0, flick=false, scanned=false, seen=0;
let lastError='';
function frame(time,xrFrame){
  try{ step(time,xrFrame); }
  catch(e){ const msg=String(e?.message||e); if(msg!==lastError){ lastError=msg; console.error(e); $('status').textContent='Error: '+msg; try{ notice.say('Something went wrong',msg.slice(0,90),8); }catch(_){} } }
  try{ renderer.render(scene,camera); }catch(e){ console.error(e); }
}
function step(time,xrFrame){
  const dt=Math.max(0,Math.min((time-last)/1000,.05))||0; last=time;
  if(placing&&xrFrame){
    updatePlanes(xrFrame);
    if(bannerDue>0&&--bannerDue===0||banner.position.distanceTo(headPos())>2){const h=headPos(), f=new THREE.Vector3(0,0,-1).applyQuaternion(renderer.xr.getCamera().quaternion).setY(0).normalize(); banner.position.copy(h).addScaledVector(f,.8); banner.position.y-=.12; banner.lookAt(h);}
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
      if(Math.abs(x)>.7&&!flick){ flick=true;
        if(small){ const head=headPos(), a=(x>0?1:-1)*Math.PI/6, p=view.board.position, o=p.clone().sub(head).applyAxisAngle(THREE.Object3D.DEFAULT_UP,a); p.set(head.x+o.x,p.y,head.z+o.z); view.board.rotation.y+=a; }
        else { const t=pointed(), o=t&&!t.uv&&t.cell&&sim.at(...t.cell); if(o&&!TREES.includes(o.type)) spin(o); else { turn=(turn+(x>0?3:1))%4; notice.say('Next piece turned','Flick at a piece to turn it',1.2); } } } else if(Math.abs(x)<.3) flick=false;
      if(!small&&Math.abs(y)>.5&&Math.abs(y)>Math.abs(x)){surface.center.y=THREE.MathUtils.clamp(surface.center.y-y*.25*dt,.2,1.4); layout();}
    }
    if(g&&small&&s.handedness==='left'){ const x=g.axes[2]||0,y=g.axes[3]||0;
      if(Math.hypot(x,y)>.2){ const f=new THREE.Vector3(0,0,-1).applyQuaternion(renderer.xr.getCamera().quaternion).setY(0).normalize(); travel((-f.z*x-f.x*y)*2.5*dt,(f.x*x-f.z*y)*2.5*dt); } }
    const t=pointed();
    carry(c,time);
    c.userData.line.scale.z=t?.uv?.6:small?5:1;
    if(t&&!t.uv&&t.ground){view.cursor.visible=true; view.pos(...t.ground,sim,tmp); view.cursor.position.set(tmp.x,.06,tmp.z);}
    if(c.userData.painting&&t&&!t.uv&&PAINT.has(menu.tool)&&String(t.ground)!==c.userData.last){c.userData.last=String(t.ground); use(t,false);}
  }
  if(small) followMenu();
  if(notice.visible&&(notice.left-=dt)<=0) notice.visible=false;
  view.camera=renderer.xr.isPresenting?renderer.xr.getCamera():camera;
  if(renderer.xr.isPresenting&&!placing&&fightBack&&!paused){
    const handsAt=[]; for(const [n,c] of controllers.entries()){ if(!c.userData.source) continue; handsAt.push(new THREE.Vector3().setFromMatrixPosition(c.matrixWorld)); const j=renderer.xr.getHand(n).joints?.['middle-finger-metacarpal']; if(j?.visible!==false&&c.userData.source.hand&&j) handsAt.push(j.getWorldPosition(new THREE.Vector3())); }
    danger.update(dt,sim,headPos(),handsAt,a=>{ const v=view.live.get(a.id); return v?v.root.getWorldPosition(new THREE.Vector3()):null; },view.board.scale.x,(type,e={})=>{
      sound.play(type);
      if(type==='playerhit'){ for(const c of controllers) buzz(c,1,180); }
      if(type==='block'){ const c=controllers.reduce((b,c)=>new THREE.Vector3().setFromMatrixPosition(c.matrixWorld).distanceTo(e.at)<new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).distanceTo(e.at)?c:b); buzz(c,.8,60); const q=view.board.worldToLocal(e.at.clone()); view.burst(q.x,q.y,q.z,e.fire?0xff9a2a:0x9a9a9a,14,3,.12,.5,4); if(sim.battle) sim.battle.score+=5; }
      if(type==='knockout'){ notice.say('Knocked out!','The monsters smash your castle while you recover',4); const k=sim.findKeep?.(); if(k){ k.o.hp-=k.o.max*.15; if(k.o.hp<=0) sim.wreck(k.o,k.x,k.y); } }
      if(type==='wakeup') notice.say('Back on your feet!','Swat rocks and fireballs with your hands',2.5);
    });
  } else if(danger.shots.length) danger.clear();
  view.sync(sim,paused?0:dt*speed,time/1000);
  view.cursor.visible&&=controllers.some(c=>c.userData.source);
  for(const e of sim.events){ view.effect(e,sim); sound.play(e.type);
    if(e.type==='banner') notice.say(e.text,e.sub,e.long?12:4);
    if(e.type==='rain') notice.say('Rain!','Puts out fires and makes everything grow',3);
    if(e.type==='nomana') notice.say('Not enough magic','It refills by itself',1.5);
    if(['thud','collapse','lightning'].includes(e.type)) for(const c of controllers) buzz(c,.35,60); }
  sim.events.length=0;
  // day and night
  const k=sim.night?1:0, wet=sim.rain?.55:1; hemi.intensity+=((k?.9:1.8)*wet-hemi.intensity)*dt*2; sun.intensity+=((k?.45:2)*(sim.rain?.25:1)-sun.intensity)*dt*2;
  if(!ar) scene.background=skyColor.copy(skyAt((sim.time%DAY)/DAY)); else scene.background=null;
  view.land.offTable(!ar);
  if(small){ dome.material.color.copy(skyColor); dome.position.copy(headPos()); }
  sound.battle((sim.raids||sim.battle?.phase==='fight')&&sim.monsters().length>0);
  if((statusIn-=dt)<=0){statusIn=.5; const b=sim.battle, k=b&&sim.findKeep();
    const heart=renderer.xr.isPresenting&&fightBack?`❤ ${Math.ceil(danger.hp)}   `:'';
    menu.setStatus(heart+(b?`⚔ Night ${b.wave}/${LAST_WAVE}${b.phase==='prepare'?` in ${Math.ceil(b.timer)}s`:''}   ✨ ${Math.floor(b.mana)}   🏰 ${k?Math.ceil(100*k.o.hp/k.o.max):0}%   🏆 ${b.score}`
      :`👥 ${sim.villagers().length}   🪵 planks ${sim.stock.planks}   🌾 food ${sim.stock.food}   ${sim.night?'🌙 night':'☀ day'}${sim.monsters().length?'   ⚠ monsters!':''}`));}
  if((saveIn-=dt)<=0){saveIn=5; save();}
  renderer.shadowMap.needsUpdate=(++frames%3===0||frames<10);
}
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight);});
addEventListener('pagehide',save);

view.load((n,all)=>$('status').textContent=n<all?`Loading ${n} of ${all}…`:'Ready').then(()=>{
  restore(); menu.labels['!raids']=`⚔ Raids: ${sim.raids?'ON':'off'}`; menu.draw(); desktop(); renderer.setAnimationLoop(frame);
  for(const [id,mode] of [['ar','immersive-ar'],['vr','immersive-vr']]){const b=$(id); b.onclick=()=>start(mode).catch(e=>$('status').textContent=e.message); navigator.xr?.isSessionSupported(mode).then(ok=>b.hidden=!ok);}
  window.game={get sim(){return sim},danger,get frames(){return frames},shrink,command,notice,get small(){return small},view,menu,camera,scene,renderer,controllers,get placing(){return placing},get surface(){return surface},ready:true};
});
