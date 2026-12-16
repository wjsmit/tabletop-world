// Draws the simulation on the board. One board unit = one grid cell.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js';
import {TREES, VILLAGERS, ANIMALS, MONSTERS} from './sim.js';

// key: [file, height, max width]
const STATIC={oak:['tree_oak',2.2,1.3],pine:['tree_pine',2.5,1.2],autumn:['tree_autumn',2,1.2],palm:['tree_palm',2.3,1.6],fat:['tree_fat',1.8,1.3],tall:['tree_pine_tall',2.9,1.2],
  rock:['rock_large',.65,.9],bush:['bush',.55,.85],flower:['flower_red',.45,.6],mushroom:['mushroom_red',.45,.6],cactus:['cactus',.9,.8],log:['log',.35,.85],stump:['stump',.3,.6],
  tent:['tent',1.1,1.1],campfire:['campfire',.35,.75],barrel:['barrel',.55,.55],chest:['chest',.5,.7],fence:['fence',.55,1],obelisk:['obelisk',1.8,.8],column:['column',1.4,.8]};
const ACTORS={woodcutter:['worker',.85],builder:['worker',.85],farmer:['hooded_adventurer',.85],guard:['adventurer',.9],knight:['rogue',.95],king:['monarch',1.05],
  troll:['orc_brute',1.8],yeti:['yeti',1.7],goblin:['goblin',.75],skeleton:['skeleton',.95],zombie:['zombie',.95],dragon:['dragon',2.4],wyvern:['wyvern',1.9],
  deer:['deer',.95],stag:['stag',1.15],fox:['fox',.6],wolf:['wolf',.7],dog:['shiba',.55],husky:['husky',.65],cat:['cat',.45],frog:['frog',.3],bee:['bee',.45],fish:['fish',.22],crab:['crab',.35]};
const lam=(c,extra={})=>new THREE.MeshLambertMaterial({color:c,...extra});
const M={wood:lam(0x9a6b3f),dark:lam(0x5b3a1e),stone:lam(0x9aa0a6),wall:lam(0xe4cfa4),grass:lam(0x6aa84f),soil:lam(0x7a5230),wheat:lam(0xe8c74a),green:lam(0x7fbf4d),steel:lam(0xd0d6dc),
  roofs:[lam(0xb5432f),lam(0x2f6fb5),lam(0x7a3fa0),lam(0x3f8a5a)],window:new THREE.MeshLambertMaterial({color:0x88bbdd,emissive:0x000000})};
const BOX=new THREE.BoxGeometry(1,1,1);
// all sixteen wheat stalks as one shape, so a field costs a single draw
const CROP=mergeGeometries([...Array(16)].map((_,n)=>new THREE.ConeGeometry(.055,.35,5).translate(-.33+(n%4)*.22,.175,-.33+(n>>2)*.22)));
function box(w,h,d,m,x=0,y=0,z=0){const o=new THREE.Mesh(BOX,m);o.scale.set(w,h,d);o.position.set(x,y+h/2,z);return o;}
function cone(r,h,m,x=0,y=0,z=0,seg=4){const o=new THREE.Mesh(new THREE.ConeGeometry(r,h,seg),m);o.position.set(x,y+h/2,z);if(seg===4)o.rotation.y=Math.PI/4;return o;}

export class View {
  constructor(scene){
    this.board=new THREE.Group(); scene.add(this.board);
    this.things=new THREE.Group(); this.actors=new THREE.Group(); this.base=new THREE.Group(); this.fx=new THREE.Group();
    this.board.add(this.base,this.things,this.actors,this.fx);
    this.templates={}; this.cells=new Map(); this.live=new Map(); this.particles=[]; this.falling=[]; this.grass=true;
    this.pGeo=new THREE.BoxGeometry(1,1,1); this.pMats={};
    this.shadowMat=new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.22,depthWrite:false});
    this.shadowGeo=new THREE.CircleGeometry(.3,12).rotateX(-Math.PI/2);
    const c=document.createElement('canvas'); c.width=c.height=64; const g=c.getContext('2d');
    g.fillStyle='#3b8fd4';g.fillRect(0,0,64,64); g.strokeStyle='#9fd4f5';g.lineWidth=3;
    for(const y of [14,44]){g.beginPath();g.moveTo(0,y);g.quadraticCurveTo(16,y-9,32,y);g.quadraticCurveTo(48,y+9,64,y);g.stroke();}
    this.waterTex=new THREE.CanvasTexture(c); this.waterTex.wrapS=this.waterTex.wrapT=THREE.RepeatWrapping; this.waterTex.colorSpace=THREE.SRGBColorSpace;
    this.waterMat=new THREE.MeshLambertMaterial({map:this.waterTex});
  }
  async load(progress){
    const loader=new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const files=[...new Set([...Object.values(STATIC),...Object.values(ACTORS)].map(v=>v[0]))]; const raw={}; let done=0;
    await Promise.all(files.map(async f=>{ try{raw[f]=await loader.loadAsync(`assets/models/${f}.glb`);}catch(e){console.warn('model failed',f,e);} progress?.(++done,files.length); }));
    const make=(file,h,w)=>{
      const gltf=raw[file];
      if(!gltf){const g=new THREE.Group();g.add(box(.3,h,.3,M.stone));return {scene:g,clips:[]};}
      const model=cloneSkinned(gltf.scene); model.updateMatrixWorld(true);
      const b=new THREE.Box3().setFromObject(model), s=b.getSize(new THREE.Vector3()), c=b.getCenter(new THREE.Vector3());
      let k=h/s.y; if(w) k=Math.min(k,w/Math.max(s.x,s.z));
      const inner=new THREE.Group(); inner.add(model); inner.scale.setScalar(k); inner.position.set(-c.x*k,-b.min.y*k,-c.z*k);
      const g=new THREE.Group(); g.add(inner); return {scene:g,clips:gltf.animations};
    };
    for(const [k,[f,h,w]] of Object.entries(STATIC)) this.templates[k]=make(f,h,w);
    for(const [k,[f,h]] of Object.entries(ACTORS)) this.templates[k]=make(f,h);
  }
  pos(x,y,sim,out=new THREE.Vector3()){return out.set(x-sim.cols/2+.5,0,y-sim.rows/2+.5);}

  rebuildBase(sim){
    this.base.clear(); this.cells.clear(); this.things.clear(); this.actors.clear(); this.live.clear(); this.fx.clear(); this.particles=[]; this.falling=[];
    this.slab=box(sim.cols,.3,sim.rows,M.grass,0,-.3,0); this.base.add(this.slab);
    const W=sim.cols/2,H=sim.rows/2;
    for(const [w,d,x,z] of [[sim.cols+.4,.2,0,-H-.1],[sim.cols+.4,.2,0,H+.1],[.2,sim.rows,-W-.1,0],[.2,sim.rows,W+.1,0]]) this.base.add(box(w,.36,d,M.wood,x,-.3,z));
    this.waterGroup=new THREE.Group(); this.base.add(this.waterGroup); this.waterKey=''; this.slab.visible=this.grass;
    this.cursor=new THREE.Mesh(new THREE.PlaneGeometry(.95,.95).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.45,depthWrite:false}));
    this.cursor.position.y=.06; this.cursor.visible=false; this.base.add(this.cursor);
  }
  building(o){
    const g=new THREE.Group();
    if(o.type==='house'){
      const f=o.have/o.need; g.add(box(.9,.08,.9,M.stone));
      if(o.have===0) for(const x of [-.4,.4]) for(const z of [-.4,.4]) g.add(box(.07,.35,.07,M.dark,x,0,z));
      else g.add(box(.78,.7*Math.min(1,f*1.6),.7,M.wall,0,.08,0));
      if(o.have>=2) g.add(box(.2,.36,.04,M.dark,0,.08,.36),box(.17,.17,.03,M.window,-.24,.38,.36),box(.17,.17,.03,M.window,.24,.38,.36));
      if(o.have>=o.need) g.add(cone(.68,.55,M.roofs[o.color||0],0,.78,0),box(.12,.4,.12,M.stone,.22,.9,-.12));
    } else if(o.type==='tower'){
      const f=o.have/o.need, h=.3+1.5*f; g.add(box(.7,h,.7,M.stone));
      if(o.have>=o.need){g.add(box(.9,.16,.9,M.stone,0,h,0),cone(.62,.6,M.roofs[1],0,h+.16,0),box(.16,.2,.03,M.window,0,1.2,.36),box(.2,.36,.04,M.dark,0,0,.36));}
    } else if(o.type==='sawmill'){
      g.add(box(.95,.06,.95,M.dark)); for(const x of [-.42,.42]) for(const z of [-.38,.3]) g.add(box(.08,.75,.08,M.wood,x,.06,z));
      const roof=box(1.08,.1,.9,M.roofs[0],0,.8,-.04); roof.rotation.x=.18; g.add(roof,box(.55,.28,.35,M.wood,0,.06,0));
      const saw=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.03,14),M.steel); saw.rotation.x=Math.PI/2; saw.position.set(0,.4,0); saw.name='saw'; g.add(saw);
      for(let i=0;i<3;i++) g.add(box(.5,.05,.12,M.wall,.1,.06+i*.055,.38));
    } else if(o.type==='farm'){
      g.add(box(.96,.06,.96,M.soil)); const crop=new THREE.Mesh(CROP,M.wheat); crop.name='crop';
      crop.position.y=.06; g.add(crop);
    } else if(o.type==='bridge'){
      for(let i=0;i<5;i++) g.add(box(1.02,.07,.17,M.wood,0,.02,-.4+i*.2));
      for(const z of [-.46,.46]) g.add(box(1,.05,.05,M.dark,0,.3,z),box(.06,.28,.06,M.dark,-.4,.06,z),box(.06,.28,.06,M.dark,.4,.06,z));
    } else { const t=this.templates[o.type]; if(t) g.add(t.scene.clone()); }
    return g;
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
    else if(e.type==='poof'||e.type==='collapse') this.burst(p.x,.4,p.z,0x999999,14,2,.14);
    else if(e.type==='built'||e.type==='harvest') this.burst(p.x,1.4,p.z,0xffe066,20,2.5,.09,1.1);
    else if(e.type==='hit') this.burst(p.x,.7,p.z,0xff4444,4);
    else if(e.type==='arrow') this.shot(p.setY(.8),this.pos(e.tx,e.ty,sim).setY(3.6),0x3a2a1a,1,.35,.1);
    else if(e.type==='fire') this.shot(p.setY(3.8),this.pos(e.tx,e.ty,sim).setY(.4),0xff7a1a,22,.55,.22);
    else if(e.type==='fell'){const t=this.templates[e.tree]; if(t){const o=t.scene.clone(); o.position.copy(p); this.fx.add(o); this.falling.push({o,t:0,dir:Math.random()*6.28});}}
    else if(e.type==='lightning'){
      const pts=[]; for(let i=0;i<=7;i++) pts.push(new THREE.Vector3(p.x+(i&&i<7?(Math.random()-.5)*.8:0),7-i,p.z+(i&&i<7?(Math.random()-.5)*.8:0)));
      const bolt=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xfff7a0})); this.fx.add(bolt);
      this.particles.push({p:bolt,v:new THREE.Vector3(),life:.25,g:0,size:1}); this.burst(p.x,.3,p.z,0xfff7a0,18,3);
    }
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
    if(wk!==this.waterKey){this.waterKey=wk; this.waterGroup.clear(); sim.water.forEach((w,i)=>{if(!w)return; const m=new THREE.Mesh(this.tile||(this.tile=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2)),this.waterMat); this.pos(i%sim.cols,(i/sim.cols)|0,sim,m.position).y=.02; this.waterGroup.add(m);});}
    this.waterTex.offset.x=(time*.12)%1;
    for(let i=0;i<sim.cells.length;i++){
      const o=sim.cells[i]; let v=this.cells.get(i);
      const key=o?`${o.type}:${o.have||0}:${o.rot||0}:${o.color||0}`:'';
      if(v&&v.key!==key){this.things.remove(v.g); this.cells.delete(i); v=null;}
      if(!o) continue;
      if(!v){const g=this.building(o); this.pos(i%sim.cols,(i/sim.cols)|0,sim,g.position); if(!TREES.includes(o.type)) g.rotation.y=(o.rot||0)*Math.PI/2; this.things.add(g); v={g,key}; this.cells.set(i,v);}
      if(TREES.includes(o.type)) v.g.scale.setScalar(.35+.65*o.grow);
      if(o.type==='farm'){const c=v.g.getObjectByName('crop'); c.scale.y=.1+.9*o.grow; c.material=o.grow>=1?M.wheat:M.green;}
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
      if(a.held) h=2.2; if(!v.mixer&&(a.state==='walk')) h+=Math.abs(Math.sin(time*9+a.id))*.06;
      v.root.position.y=h; if(v.root.userData.shadow) v.root.userData.shadow.position.y=.015-h;
      let d=a.heading-v.root.rotation.y; d=Math.atan2(Math.sin(d),Math.cos(d)); v.root.rotation.y+=d*Math.min(1,dt*10);
      this.animate(v,a); v.mixer?.update(dt);
      if(v.carryKind!==a.carry){ if(v.carry) v.root.remove(v.carry); v.carry=null; v.carryKind=a.carry;
        if(a.carry){v.carry=a.carry==='log'?this.templates.log.scene.clone():box(.8,.07,.18,M.wall); v.carry.scale.multiplyScalar(.75); v.carry.position.y=.95; v.root.add(v.carry);} }
    }
    for(const [id,v] of this.live) if(!seen.has(id)){this.actors.remove(v.root); this.live.delete(id);}
    if(sim.rain) for(let i=0;i<4;i++) this.burst((Math.random()-.5)*sim.cols,5,(Math.random()-.5)*sim.rows,0x7ec8ff,1,0,.07,.8,14);
    for(let i=this.particles.length-1;i>=0;i--){const q=this.particles[i]; q.life-=dt; if(q.life<=0){this.fx.remove(q.p); this.particles.splice(i,1); continue;} q.v.y-=q.g*dt; q.p.position.addScaledVector(q.v,dt); if(q.g>0&&q.p.position.y<0){q.p.position.y=0; q.v.set(0,0,0);}}
    for(let i=this.falling.length-1;i>=0;i--){const f=this.falling[i]; f.t+=dt; const k=Math.min(1,f.t/1.1); f.o.rotation.set(Math.cos(f.dir)*k*k*1.5,0,Math.sin(f.dir)*k*k*1.5); if(f.t>1.5){this.fx.remove(f.o); this.falling.splice(i,1);}}
  }
}
