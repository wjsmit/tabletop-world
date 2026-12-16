// Draws the simulation on the board. One board unit = one grid cell.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {M, TEX, scenery, mountain, cloud, boulder} from './models.js?v=1797449492';
import {Scenery} from './landscape.js?v=1797449492';
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js';
import {TREES, VILLAGERS, ANIMALS, MONSTERS} from './sim.js?v=1797449492';

const ACTORS={woodcutter:['worker',.85],builder:['worker',.85],farmer:['hooded_adventurer',.85],guard:['adventurer',.9],knight:['rogue',.95],king:['monarch',1.05],
  troll:['orc_brute',1.8],yeti:['yeti',1.7],goblin:['goblin',.75],skeleton:['skeleton',.95],zombie:['zombie',.95],dragon:['dragon',2.4],wyvern:['wyvern',1.9],
  deer:['deer',.95],stag:['stag',1.15],fox:['fox',.6],wolf:['wolf',.7],dog:['shiba',.55],husky:['husky',.65],cat:['cat',.45],frog:['frog',.3],bee:['bee',.45],fish:['fish',.22],crab:['crab',.35]};
const box=(w,h,d,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y+h/2,z);o.receiveShadow=true;return o;};
const hash=n=>{const v=Math.sin(n*127.1)*43758.5453; return v-Math.floor(v);};
// a tuft of five blades, scattered over the grass
const TUFT=mergeGeometries([0,1,2,3,4].map(i=>new THREE.ConeGeometry(.018,.13+i%3*.03,3).translate(0,.06,0).rotateZ((i-2)*.22).rotateY(i*1.3).translate(Math.cos(i*2.5)*.035,0,Math.sin(i*2.5)*.035)));
const tuftMat=new THREE.MeshLambertMaterial({color:0x7fc24e});

export class View {
  constructor(scene){
    this.board=new THREE.Group(); scene.add(this.board);
    this.things=new THREE.Group(); this.actors=new THREE.Group(); this.base=new THREE.Group(); this.fx=new THREE.Group();
    this.board.add(this.base,this.things,this.actors,this.fx);
    this.templates={}; this.cells=new Map(); this.live=new Map(); this.particles=[]; this.falling=[]; this.grass=true;
    this.pGeo=new THREE.BoxGeometry(1,1,1); this.pMats={};
    this.land=new Scenery(this); this.board.add(this.land.group); this.balls=new Map(); this.bars=new Map(); this.barGeo=new THREE.PlaneGeometry(1,.13);
    this.shadowMat=new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.22,depthWrite:false});
    this.shadowGeo=new THREE.CircleGeometry(.3,12).rotateX(-Math.PI/2);
    this.waterTex=TEX.water;
  }
  async load(progress){
    const loader=new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const files=[...new Set(Object.values(ACTORS).map(v=>v[0]))]; const raw={}; let done=0;
    await Promise.all(files.map(async f=>{ try{raw[f]=await loader.loadAsync(`assets/models/${f}.glb`);}catch(e){console.warn('model failed',f,e);} progress?.(++done,files.length); }));
    const make=(file,h)=>{
      const gltf=raw[file];
      if(!gltf){const g=new THREE.Group();g.add(box(.3,h,.3,M.rock));return {scene:g,clips:[]};}
      const model=cloneSkinned(gltf.scene); model.updateMatrixWorld(true);
      const b=new THREE.Box3().setFromObject(model), s=b.getSize(new THREE.Vector3()), c=b.getCenter(new THREE.Vector3());
      const k=h/s.y; model.traverse(o=>{if(o.isMesh)o.castShadow=true;});
      const inner=new THREE.Group(); inner.add(model); inner.scale.setScalar(k); inner.position.set(-c.x*k,-b.min.y*k,-c.z*k);
      const g=new THREE.Group(); g.add(inner); return {scene:g,clips:gltf.animations};
    };
    for(const [k,[f,h]] of Object.entries(ACTORS)) this.templates[k]=make(f,h);
  }
  pos(x,y,sim,out=new THREE.Vector3()){return out.set(x-sim.cols/2+.5,0,y-sim.rows/2+.5);}

  rebuildBase(sim){
    this.base.clear(); this.cells.clear(); this.things.clear(); this.actors.clear(); this.live.clear(); this.fx.clear(); this.particles=[]; this.falling=[]; this.balls.clear(); this.bars.clear(); this.land.build(sim);
    TEX.grass.repeat.set(sim.cols/4,sim.rows/4);
    const soil=M.soil, top=M.grass; this.slab=box(sim.cols,.3,sim.rows,[soil,soil,top,soil,soil,soil],0,-.3,0); this.base.add(this.slab);
    const W=sim.cols/2,H=sim.rows/2;
    for(const [w,d,x,z] of [[sim.cols+.4,.2,0,-H-.1],[sim.cols+.4,.2,0,H+.1],[.2,sim.rows,-W-.1,0],[.2,sim.rows,W+.1,0]]) this.base.add(box(w,.36,d,M.plank,x,-.3,z));
    this.waterGroup=new THREE.Group(); this.base.add(this.waterGroup); this.waterKey=''; this.slab.visible=this.grass;
    this.tufts=new THREE.InstancedMesh(TUFT,tuftMat,sim.cols*sim.rows*3); this.tufts.receiveShadow=true; this.tufts.frustumCulled=false; this.base.add(this.tufts); this.tuftKey='';
    this.cursor=new THREE.Mesh(new THREE.PlaneGeometry(.95,.95).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.45,depthWrite:false}));
    this.cursor.position.y=.06; this.cursor.visible=false; this.base.add(this.cursor);
  }
  burst(x,y,z,color,n=6,speed=1.5,size=.09,life=.7,gravity=4){
    const m=this.pMats[color]||(this.pMats[color]=new THREE.MeshBasicMaterial({color}));
    for(let i=0;i<n&&this.particles.length<350;i++){
      const p=new THREE.Mesh(this.pGeo,m); p.position.set(x,y,z); p.scale.setScalar(size); this.fx.add(p);
      this.particles.push({p,v:new THREE.Vector3((Math.random()-.5)*speed,Math.random()*speed,(Math.random()-.5)*speed),life:life*(.6+Math.random()*.8),g:gravity,size});
    }
  }
  shot(a,b,color,n,dur,size){
    const m=this.pMats[color]||(this.pMats[color]=new THREE.MeshBasicMaterial({color}));
    for(let i=0;i<n;i++){const p=new THREE.Mesh(this.pGeo,m); p.scale.setScalar(size); p.position.copy(a); this.fx.add(p);
      const d=dur*(1+i*.06); const jitter=new THREE.Vector3((Math.random()-.5)*.6,0,(Math.random()-.5)*.6).multiplyScalar(n>1?1:0);
      this.particles.push({p,v:b.clone().add(jitter).sub(a).divideScalar(d),life:d,g:0,size});}
  }
  effect(e,sim){
    const p=e.x!==undefined?this.pos(e.x,e.y,sim):null;
    if(e.type==='chop'||e.type==='build'||e.type==='chips') this.burst(p.x,.5,p.z,0xc79a5b,4);
    else if(e.type==='saw') this.burst(p.x,.45,p.z,0xf0d9a0,5);
    else if(e.type==='place'||e.type==='spawn') this.burst(p.x,.2,p.z,0xffffff,6,1.2,.07,.5);
    else if(e.type==='poof') this.burst(p.x,.4,p.z,0x999999,14,2,.14);
    else if(e.type==='collapse'){ this.burst(p.x,.5,p.z,0x9a9a9a,e.big?40:16,e.big?3.5:2,.18,1,5); this.burst(p.x,.3,p.z,0x8a5a2c,e.big?16:6,3,.14,.9,8); if(e.big) this.burst(p.x,.8,p.z,0xd8d2c4,18,1.2,.35,1.6,-.6); }
    else if(e.type==='stomp') this.burst(p.x,.05,p.z,0xb59b73,16,3,.12,.5,8);
    else if(e.type==='built'||e.type==='harvest') this.burst(p.x,1.4,p.z,0xffe066,20,2.5,.09,1.1);
    else if(e.type==='hit') this.burst(p.x,.7,p.z,0xff4444,4);
    else if(e.type==='thud'){this.burst(p.x,.15,p.z,0x9b7b55,18,3.5,.16,.7,7); this.burst(p.x,.1,p.z,0xcfc3a5,10,2,.2,.5,1);}
    else if(e.type==='splash') this.burst(p.x,.1,p.z,0x9fd8ff,26,4,.13,.8,9);
    else if(e.type==='death'){this.burst(p.x,.8,p.z,0xffe066,14,2.5,.11,.9,1);}
    else if(e.type==='arrow') this.shot(p.setY(.8),this.pos(e.tx,e.ty,sim).setY(3.6),0x3a2a1a,1,.35,.1);
    else if(e.type==='fire') this.shot(p.setY(3.8),this.pos(e.tx,e.ty,sim).setY(.4),0xff7a1a,22,.55,.22);
    else if(e.type==='fell'){{const o=scenery({type:e.tree},e.y*sim.cols+e.x); o.position.copy(p); this.fx.add(o); this.falling.push({o,t:0,dir:Math.random()*6.28});}}
    else if(e.type==='lightning'){
      const pts=[]; for(let i=0;i<=7;i++) pts.push(new THREE.Vector3(p.x+(i&&i<7?(Math.random()-.5)*.8:0),7-i,p.z+(i&&i<7?(Math.random()-.5)*.8:0)));
      const bolt=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xfff7a0})); this.fx.add(bolt);
      this.particles.push({p:bolt,v:new THREE.Vector3(),life:.25,g:0,size:1}); this.burst(p.x,.3,p.z,0xfff7a0,18,3);
    }
  }
  drawWater(sim){
    this.waterGroup.clear(); const flat=this.tile||(this.tile=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2)), bank=this.bank||(this.bank=new THREE.BoxGeometry(1,.06,.14));
    const pebble=this.pebble||(this.pebble=new THREE.IcosahedronGeometry(.07,0));
    sim.water.forEach((w,i)=>{ if(!w) return; const x=i%sim.cols,y=(i/sim.cols)|0, m=new THREE.Mesh(flat,M.water); this.pos(x,y,sim,m.position).y=.015; m.receiveShadow=true; this.waterGroup.add(m);
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ if(!sim.inside(x+dx,y+dy)||sim.isWater(x+dx,y+dy)) continue;
        const b=new THREE.Mesh(bank,M.sand); this.pos(x+dx*.46,y+dy*.46,sim,b.position).y=.015; if(dx) b.rotation.y=Math.PI/2; this.waterGroup.add(b);
        const n=i*4+dx+dy*2+3; if(hash(n)<.6){const r=new THREE.Mesh(pebble,M.rock); const along=hash(n+.5)-.5; this.pos(x+dx*.5+(dy?along:0),y+dy*.5+(dx?along:0),sim,r.position).y=.05; r.scale.set(1+hash(n+1),.7,1+hash(n+2)); r.castShadow=true; this.waterGroup.add(r);} } });
  }
  drawTufts(sim){
    const d=new THREE.Object3D(); let count=0;
    for(let i=0;i<sim.cols*sim.rows*3;i++){ const x=hash(i+1)*sim.cols-.5, y=hash(i+7001)*sim.rows-.5, cx=Math.round(x), cy=Math.round(y), o=sim.at(cx,cy);
      if(sim.isWater(cx,cy)||(o&&['house','sawmill','farm','tower','tent','campfire','bridge'].includes(o.type))) continue;
      this.pos(x,y,sim,d.position); d.scale.setScalar(.6+hash(i+99)*.9); d.rotation.y=hash(i+3)*6.28; d.updateMatrix(); this.tufts.setMatrixAt(count++,d.matrix); }
    this.tufts.count=count; this.tufts.visible=this.grass; this.tufts.instanceMatrix.needsUpdate=true;
  }
  // falling streaks under dark clouds, only above the table
  storm(sim,dt){
    if(!this.rainLines){ const n=500, g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*6),3));
      this.rainLines=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xaee0ff,transparent:true,opacity:.75})); this.rainLines.frustumCulled=false; this.rainDrops=[...Array(n)].map(()=>[0,-1,0]); this.fx.add(this.rainLines);
      const c=new THREE.Group(); for(let i=0;i<6;i++){ const m=cloud(i*5+2); m.traverse(o=>{ if(o.isMesh){ o.material=o.material.clone(); o.material.color.setHex(0x59606b); } }); m.position.set((i%3-1)*sim.cols*.25,5.6+(i%2)*.4,((i>>1)%2-.5)*sim.rows*.45); m.scale.setScalar(1.6); c.add(m); } this.rainClouds=c; this.fx.add(c); }
    if(this.rainLines.parent!==this.fx){ this.fx.add(this.rainLines,this.rainClouds); }
    const on=sim.rain>0; this.rainLines.visible=this.rainClouds.visible=on||this.rainFade>0; this.rainFade=on?1:Math.max(0,(this.rainFade||0)-dt);
    if(!this.rainLines.visible) return;
    const p=this.rainLines.geometry.attributes.position.array;
    this.rainDrops.forEach((d,i)=>{ d[1]-=dt*12; if(d[1]<0){ if(!on){ d[1]=-1; } else { d[0]=(Math.random()-.5)*sim.cols*.92; d[2]=(Math.random()-.5)*sim.rows*.9; d[1]=5.4*Math.random()+.1; } }
      const y=d[1]<0?-99:d[1]; p.set([d[0],y,d[2],d[0],y+.35,d[2]],i*6); });
    this.rainLines.geometry.attributes.position.needsUpdate=true; this.rainClouds.position.x=Math.sin(performance.now()/4000)*.5;
    if(on&&Math.random()<dt*25) this.burst((Math.random()-.5)*sim.cols,.03,(Math.random()-.5)*sim.rows,0xd6efff,3,.8,.05,.25,6);
  }
  healthBar(key,x,h,z,frac,width,seen){
    let bar=this.bars.get(key);
    if(!bar){const g=new THREE.Group(), back=new THREE.Mesh(this.barGeo,new THREE.MeshBasicMaterial({color:0x220000,depthTest:false})), fill=new THREE.Mesh(this.barGeo,new THREE.MeshBasicMaterial({color:0x55e05a,depthTest:false}));
      back.renderOrder=5; fill.renderOrder=6; g.add(back,fill); this.fx.add(g); bar={g,fill}; this.bars.set(key,bar);}
    seen.add(key); bar.g.position.set(x,h,z); bar.g.scale.setScalar(width); const f=Math.max(0,Math.min(1,frac)); bar.fill.scale.x=f||.001; bar.fill.position.x=-(1-f)/2; bar.fill.material.color.setHSL(f*.33,.8,.5);
    if(this.camera) bar.g.quaternion.copy(this.board.quaternion).invert().multiply(this.camera.quaternion);
  }
  syncBattle(sim,dt){
    const seen=new Set();
    for(const a of sim.actors){const spec=MONSTERS[a.kind]; if(!spec||a.dead) continue; const v=this.live.get(a.id); if(!v) continue; const p=v.root.position;
      this.healthBar('a'+a.id,p.x,p.y+(a.kind==='dragon'?3:2.1),p.z,a.hp/(a.max||spec.hp),a.kind==='dragon'||a.kind==='troll'?1.3:.7,seen);}
    const keep=sim.findKeep?.(); if(keep&&sim.battle){const p=this.pos(keep.x,keep.y,sim); this.healthBar('keep',p.x,3.3,p.z,keep.o.hp/keep.o.max,2,seen);}
    for(const [k,bar] of this.bars) if(!seen.has(k)){this.fx.remove(bar.g); this.bars.delete(k);}
    const balls=new Set();
    for(const s of sim.shots||[]){balls.add(s.id); let m=this.balls.get(s.id); if(!m){m=boulder(); this.fx.add(m); this.balls.set(s.id,m);} this.pos(s.x,s.y,sim,m.position).y=s.h; m.rotation.x+=dt*6; m.rotation.z+=dt*4;}
    for(const [id,m] of this.balls) if(!balls.has(id)){this.fx.remove(m); this.balls.delete(id);}
  }
  clip(clips,names){ for(const n of names){ const c=clips.find(c=>c.name.split('|').pop().replace(/^(Man|Frog|Skeleton|Dragon|Triceratops)_/,'')===n); if(c) return c; } return null; }
  actorView(a){
    const t=this.templates[a.kind], root=new THREE.Group(), model=cloneSkinned(t.scene); if(VILLAGERS[a.kind]||ANIMALS[a.kind]) model.scale.setScalar(1.3); root.add(model);
    model.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});
    if(!ANIMALS[a.kind]?.fly&&!ANIMALS[a.kind]?.swim){const s=new THREE.Mesh(this.shadowGeo,this.shadowMat); s.position.y=.015; if(MONSTERS[a.kind]) s.scale.setScalar(2); root.add(s); root.userData.shadow=s;}
    const v={root,model,mixer:t.clips.length?new THREE.AnimationMixer(model):null,clips:t.clips,anim:'',carry:null};
    this.actors.add(root); return v;
  }
  animate(v,a){
    let want=a.dead?'die':a.held?'idle':a.state==='walk'?'walk':a.state==='flee'?'run':a.state==='work'?'work':a.state==='fight'?'fight':'idle';
    if(want===v.anim||!v.mixer) return;
    const fly=['Flying','Fast_Flying','Flying_Idle'];
    const names={die:['Death'],walk:[...fly,'Walk','Running','Run','Jump'],run:[...fly,'Gallop','Run','Running','Walk','Jump'],
      work:['SwordSlash','Dagger_Attack','Punch','Interact','Idle'],fight:['SwordSlash','Dagger_Attack','Sword_Slash','Attack','Punch','Bite_Front','Headbutt'],idle:['Idle',...fly,'Walk']}[want];
    const c=this.clip(v.clips,names); v.anim=want; if(!c) return;
    const act=v.mixer.clipAction(c); v.mixer.stopAllAction(); act.reset();
    if(want==='die'){act.setLoop(THREE.LoopOnce); act.clampWhenFinished=true;}
    act.play(); act.time=want==='die'?0:Math.random()*c.duration;
  }
  sync(sim,dt,time){
    const wk=sim.water.join('');
    if(wk!==this.waterKey){this.waterKey=wk; this.drawWater(sim);}
    let ground=wk; for(const o of sim.cells) ground+=o&&['house','sawmill','farm','tower','tent','campfire','bridge'].includes(o.type)?'1':'0';
    if(ground!==this.tuftKey){this.tuftKey=ground; this.drawTufts(sim);}
    this.waterTex.offset.x=(time*.12)%1;
    for(let i=0;i<sim.cells.length;i++){
      const o=sim.cells[i]; let v=this.cells.get(i);
      const key=o?`${o.type}:${o.have||0}:${o.rot||0}:${o.color||0}:${o.level||0}`:'';
      if(v&&v.key!==key){this.things.remove(v.g); this.cells.delete(i); v=null;}
      if(!o) continue;
      if(!v){const g=scenery(o,i); if(o.type==='house') g.scale.setScalar(1.18); if(o.type==='keep') g.scale.setScalar(1.5); if(o.type==='tower') g.scale.setScalar(1.2); this.pos(i%sim.cols,(i/sim.cols)|0,sim,g.position); if(!TREES.includes(o.type)) g.rotation.y=(o.rot||0)*Math.PI/2; this.things.add(g); v={g,key}; this.cells.set(i,v);}
      if(TREES.includes(o.type)) v.g.scale.setScalar(.35+.65*o.grow);
      if(o.type==='farm'){const c=v.g.getObjectByName('crop'); c.scale.y=.1+.9*o.grow; c.material=o.grow>=1?M.straw:M.shoot;}
      if(o.type==='sawmill'){const s=v.g.getObjectByName('saw'); if(sim.villagers().some(a=>a.job?.name==='saw'&&a.state==='work'&&a.job.o===o)) s.rotation.y+=dt*14;}
      const p=v.g.position;
      if(o.burn&&Math.random()<dt*14) this.burst(p.x+(Math.random()-.5)*.6,.4+Math.random(),p.z+(Math.random()-.5)*.6,Math.random()<.6?0xff7a1a:0xffd23f,1,.6,.17,.6,-2);
      if(o.type==='campfire'&&Math.random()<dt*7) this.burst(p.x,.25,p.z,0xff9a2a,1,.3,.09,.6,-1.5);
      if(o.type==='house'&&o.have>=o.need&&sim.night&&Math.random()<dt*1.2) this.burst(p.x+.22,1.35,p.z-.12,0xcccccc,1,.2,.11,1.8,-.5);
    }
    M.window.emissive.setHex(sim.night?0xffc04d:0x000000);
    const seen=new Set();
    for(const a of sim.actors){
      seen.add(a.id); let v=this.live.get(a.id); if(!v){v=this.actorView(a); this.live.set(a.id,v);}
      const spec=ANIMALS[a.kind]||MONSTERS[a.kind];
      v.root.visible=!(a.state==='sleep');
      this.pos(a.x,a.y,sim,v.root.position);
      let h=0; if(spec?.fly) h=(MONSTERS[a.kind]?3.2:1)+Math.sin(time*3+a.id)*.15; if(spec?.swim) h=.06+Math.max(0,Math.sin(time*1.5+a.id)-.8)*2;
      if(a.held) h=a.holdH??2.2; if(a.state==='thrown'){h=a.h; v.model.rotation.x+=dt*9;} else v.model.rotation.x=0; if(!v.mixer&&(a.state==='walk')) h+=Math.abs(Math.sin(time*9+a.id))*.06;
      v.root.position.y=h; if(v.root.userData.shadow) v.root.userData.shadow.position.y=.015-h;
      let d=a.heading-v.root.rotation.y; d=Math.atan2(Math.sin(d),Math.cos(d)); v.root.rotation.y+=d*Math.min(1,dt*10);
      this.animate(v,a); v.mixer?.update(dt);
      if(v.carryKind!==a.carry){ if(v.carry) v.root.remove(v.carry); v.carry=null; v.carryKind=a.carry;
        if(a.carry){v.carry=a.carry==='log'?scenery({type:'log'}):box(.8,.07,.18,M.plank); v.carry.scale.multiplyScalar(.75); v.carry.position.y=.95; v.root.add(v.carry);} }
    }
    for(const [id,v] of this.live) if(!seen.has(id)){this.actors.remove(v.root); this.live.delete(id);}
    this.syncBattle(sim,dt);
    this.land.update(sim,dt,time);
    this.storm(sim,dt);
    for(let i=this.particles.length-1;i>=0;i--){const q=this.particles[i]; q.life-=dt; if(q.life<=0){this.fx.remove(q.p); this.particles.splice(i,1); continue;} q.v.y-=q.g*dt; q.p.position.addScaledVector(q.v,dt); if(q.g>0&&q.p.position.y<0&&Math.abs(q.p.position.x)<sim.cols/2&&Math.abs(q.p.position.z)<sim.rows/2){q.p.position.y=0; q.v.set(0,0,0);}}
    for(let i=this.falling.length-1;i>=0;i--){const f=this.falling[i]; f.t+=dt; const k=Math.min(1,f.t/1.1); f.o.rotation.set(Math.cos(f.dir)*k*k*1.5,0,Math.sin(f.dir)*k*k*1.5); if(f.t>1.5){this.fx.remove(f.o); this.falling.splice(i,1);}}
  }
}
