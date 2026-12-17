// The soldiers. Every figure is built from simple solids in the same style as the village,
// and all soldiers of a kind are drawn together (instancing), so hundreds stay smooth in a headset.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js';
import {KINDS} from './rts.js?v=1797488402';
import {M} from '../../js/models.js?v=1797488402';

const lam=c=>new THREE.MeshLambertMaterial({color:c});
const C={blue:lam(0x2f5fb8),blueDark:lam(0x1f3f80),red:lam(0xa02a24),redDark:lam(0x5a1512),skin:lam(0xf0c8a0),goblin:lam(0x86c040),orc:lam(0x5d8a3a),bone:lam(0xe9e3cf),
  steel:lam(0xc9d0d8),dark:lam(0x3c3f46),leather:lam(0x7a5230),wood:lam(0x8a5a2c),gold:lam(0xe8b93a),horse:lam(0x8a5a3a),mane:lam(0x2b1d14),cloth:lam(0x5b6e3a),black:lam(0x222222),eye:new THREE.MeshBasicMaterial({color:0xff5a2a})};

// small helpers that make a solid and move it into place
const box=(w,h,d,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>new THREE.BoxGeometry(w,h,d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
const cyl=(rt,rb,h,x=0,y=0,z=0,seg=6,rx=0,rz=0)=>new THREE.CylinderGeometry(rt,rb,h,seg).rotateX(rx).rotateZ(rz).translate(x,y,z);
const ball=(r,x=0,y=0,z=0,sx=1,sy=1,sz=1)=>new THREE.IcosahedronGeometry(r,1).scale(sx,sy,sz).translate(x,y,z);
const cone=(r,h,x=0,y=0,z=0,seg=6,rx=0,rz=0)=>new THREE.ConeGeometry(r,h,seg).rotateX(rx).rotateZ(rz).translate(x,y,z);
const bow=(x,y,z)=>new THREE.TorusGeometry(.075,.006,4,10,Math.PI*1.1).rotateZ(-Math.PI*.55).rotateY(Math.PI/2).translate(x,y,z);
const clean=g=>{ const n=g.index?g.toNonIndexed():g; for(const k of Object.keys(n.attributes)) if(k!=='position'&&k!=='normal') n.deleteAttribute(k); return n; };

// a figure is a list of [moving part, material, geometry]; moving parts swing around their pivots
const PIVOTS={legL:[-.024,.11,0],legR:[.024,.11,0],arm:[.062,.2,0],bowArm:[-.062,.2,0],hFL:[-.038,.14,.09],hFR:[.038,.14,.09],hBL:[-.038,.14,-.09],hBR:[.038,.14,-.09],lance:[.07,.31,0]};
const legs=(m,boot=C.leather)=>[['legL',m,box(.034,.09,.04,0,-.035,0)],['legR',m,box(.034,.09,.04,0,-.035,0)],['legL',boot,box(.038,.03,.05,0,-.095,.006)],['legR',boot,box(.038,.03,.05,0,-.095,.006)]];
function figure(kind){
  const P=[];
  if(kind==='spearmen'){
    P.push(...legs(C.blueDark),
      [0,C.blue,box(.1,.11,.065,0,.165,0)],[0,C.steel,box(.104,.04,.07,0,.2,0)],[0,C.leather,box(.104,.016,.068,0,.118,0)],[0,C.skin,ball(.034,0,.255,0)],
      [0,C.steel,cyl(.03,.042,.035,0,.283,0,8)],[0,C.steel,cyl(.055,.055,.004,0,.268,0,10)],
      [0,C.blue,cyl(.056,.056,.012,-.066,.17,.012,10,0,Math.PI/2)],[0,C.gold,ball(.012,-.074,.17,.012)],
      ['arm',C.blue,box(.026,.08,.028,0,-.04,0)],['arm',C.wood,cyl(.005,.005,.5,0,.12,.02,4)],['arm',C.steel,cone(.012,.05,0,.395,.02,4)]);
  } else if(kind==='archers'){
    P.push(...legs(C.leather),
      [0,C.cloth,box(.095,.11,.06,0,.165,0)],[0,C.blue,box(.1,.05,.066,0,.19,0)],[0,C.leather,box(.1,.015,.064,0,.118,0)],[0,C.skin,ball(.033,0,.252,0)],
      [0,C.cloth,cone(.045,.075,0,.29,-.005,7)],[0,C.leather,cyl(.016,.016,.11,.03,.2,-.04,6,.35)],
      ['bowArm',C.cloth,box(.026,.08,.028,0,-.04,0)],['bowArm',C.wood,bow(0,-.06,.03)],['arm',C.cloth,box(.026,.08,.028,0,-.04,0)]);
  } else if(kind==='knights'){
    // horse
    P.push([0,C.horse,box(.09,.095,.25,0,.185,0)],[0,C.horse,box(.05,.11,.06,0,.26,.13,-.5)],[0,C.horse,box(.045,.045,.1,0,.305,.18,.2)],[0,C.mane,box(.012,.09,.05,0,.285,.115,-.5)],
      [0,C.mane,box(.02,.08,.02,0,.17,-.13,.6)],[0,C.blue,box(.098,.07,.2,0,.16,-.005)],[0,C.gold,box(.1,.012,.204,0,.125,-.005)],
      ['hFL',C.horse,box(.026,.12,.03,0,-.06,0)],['hFR',C.horse,box(.026,.12,.03,0,-.06,0)],['hBL',C.horse,box(.026,.12,.03,0,-.06,0)],['hBR',C.horse,box(.026,.12,.03,0,-.06,0)],
      ['hFL',C.dark,box(.03,.02,.034,0,-.125,0)],['hFR',C.dark,box(.03,.02,.034,0,-.125,0)],['hBL',C.dark,box(.03,.02,.034,0,-.125,0)],['hBR',C.dark,box(.03,.02,.034,0,-.125,0)],
    // rider
      [0,C.steel,box(.08,.1,.06,0,.29,-.01)],[0,C.blue,box(.084,.06,.064,0,.27,-.01)],[0,C.steel,box(.05,.055,.05,0,.37,-.01)],[0,C.black,box(.052,.008,.052,0,.375,.0)],[0,C.red,box(.008,.03,.04,0,.41,-.01)],
      [0,C.blue,box(.012,.09,.065,-.055,.29,0)],[0,C.gold,box(.014,.02,.02,-.062,.3,0)],
      ['lance',C.wood,cyl(.006,.004,.5,0,.1,.08,4,1.2)],['lance',C.steel,cone(.01,.04,0,.19,.32,4,1.2)],['lance',C.blue,box(.003,.03,.04,0,.17,.27,1.2)]);
  } else if(kind==='goblins'){
    P.push(...legs(C.goblin,C.leather),
      [0,C.leather,box(.085,.09,.055,0,.155,0)],[0,C.goblin,ball(.038,0,.24,0,1.1,.95,1)],[0,C.goblin,cone(.012,.05,-.045,.25,0,4,0,1.3)],[0,C.goblin,cone(.012,.05,.045,.25,0,4,0,-1.3)],
      [0,C.eye,ball(.007,-.014,.245,.033)],[0,C.eye,ball(.007,.014,.245,.033)],[0,C.red,box(.09,.02,.058,0,.13,0)],
      ['arm',C.goblin,box(.022,.07,.024,0,-.035,0)],['arm',C.dark,box(.01,.09,.02,0,-.1,.02)],['arm',C.leather,box(.012,.025,.012,0,-.06,.02)]);
  } else if(kind==='orcs'){
    P.push(...legs(C.dark,C.black),
      [0,C.orc,box(.11,.11,.075,0,.17,0)],[0,C.dark,box(.115,.05,.08,0,.2,0)],[0,C.red,box(.06,.06,.081,0,.15,.002)],[0,C.orc,ball(.036,0,.255,.005)],[0,C.dark,cyl(.034,.04,.035,0,.28,0,8)],
      [0,C.bone,cone(.01,.05,-.035,.31,0,5,0,.6)],[0,C.bone,cone(.01,.05,.035,.31,0,5,0,-.6)],[0,C.dark,box(.05,.03,.11,-.07,.215,0)],[0,C.dark,box(.05,.03,.11,.07,.215,0)],
      ['arm',C.orc,box(.03,.08,.03,0,-.04,0)],['arm',C.wood,cyl(.006,.006,.2,0,-.03,.03,4)],['arm',C.steel,box(.008,.06,.06,0,.06,.06)]);
  } else if(kind==='skeletons'){
    P.push(...legs(C.bone,C.bone),
      [0,C.bone,box(.08,.1,.05,0,.165,0)],[0,C.dark,box(.084,.012,.052,0,.18,0)],[0,C.dark,box(.084,.012,.052,0,.15,0)],[0,C.bone,ball(.034,0,.25,0)],
      [0,C.black,ball(.009,-.013,.252,.03)],[0,C.black,ball(.009,.013,.252,.03)],[0,C.redDark,box(.09,.05,.04,0,.135,-.03)],
      ['bowArm',C.bone,box(.018,.08,.02,0,-.04,0)],['bowArm',C.dark,bow(0,-.06,.03)],['arm',C.bone,box(.018,.08,.02,0,-.04,0)]);
  }
  // fuse parts that move together and share a material
  const groups=new Map();
  for(const [pivot,mat,g] of P){ const key=`${pivot}|${mat.uuid}`; if(!groups.has(key)) groups.set(key,{pivot,mat,list:[]}); groups.get(key).list.push(clean(g)); }
  return [...groups.values()].map(g=>({pivot:g.pivot||null,mat:g.mat,geo:mergeGeometries(g.list)}));
}

const SCALE={spearmen:1,archers:1,knights:1,goblins:.82,orcs:1.28,skeletons:1};
const SPACING={spearmen:.17,archers:.18,knights:.26,goblins:.16,orcs:.22,skeletons:.18};
const GIANTS={troll:['orc_brute',.95],dragon:['dragon',1.7]};

export class Army {
  constructor(board){
    this.board=board; this.group=new THREE.Group(); board.add(this.group);
    this.kinds={}; this.regs=new Map(); this.corpses=[]; this.giants=new Map(); this.templates={};
    this.m=new THREE.Matrix4(); this.p=new THREE.Matrix4(); this.q=new THREE.Quaternion(); this.v=new THREE.Vector3(); this.s=new THREE.Vector3(); this.e=new THREE.Euler();
    for(const kind of Object.keys(SCALE)){
      const parts=figure(kind), cap=KINDS[kind].men*22+140;
      const meshes=parts.map(p=>{ const m=new THREE.InstancedMesh(p.geo,p.mat,cap); m.count=0; m.castShadow=true; m.frustumCulled=false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); return {...p,mesh:m}; });
      this.kinds[kind]={parts:meshes,cap};
    }
  }
  async loadGiants(base){
    const loader=new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    for(const [kind,[file,h]] of Object.entries(GIANTS)){
      try{ const g=await loader.loadAsync(`${base}assets/models/${file}.glb`); g.scene.updateMatrixWorld(true);
        const b=new THREE.Box3().setFromObject(g.scene), s=b.getSize(new THREE.Vector3()), c=b.getCenter(new THREE.Vector3()), k=h/s.y;
        this.templates[kind]={scene:g.scene,clips:g.animations,k,off:new THREE.Vector3(-c.x*k,-b.min.y*k,-c.z*k)}; }catch(e){ console.warn('giant',kind,e); }
    }
  }
  pos(x,y,sim,out=new THREE.Vector3()){ return out.set(x-sim.cols/2+.5,sim.heightAt?sim.heightAt(x,y):0,y-sim.rows/2+.5); }
  ground(sim,px,pz){ return sim.heightAt?sim.heightAt(px+sim.cols/2-.5,pz+sim.rows/2-.5):0; }

  // a regiment's soldiers stand in ranks around its centre, facing where it is going
  slots(n,kind){
    const sp=SPACING[kind], per=Math.max(1,Math.ceil(Math.sqrt(n*(kind==='knights'?.8:1.7)))), out=[];
    for(let i=0;i<n;i++){ const r=Math.floor(i/per), inRow=Math.min(per,n-r*per), c=i%per; out.push([(c-(inRow-1)/2)*sp,(r-(Math.ceil(n/per)-1)/2)*sp*(kind==='knights'?1.2:1)]); }
    return out;
  }
  reg(u,sim){
    let r=this.regs.get(u.id); if(r) return r;
    const n=KINDS[u.kind].men, p=this.pos(u.x,u.y,sim);
    r={kind:u.kind,soldiers:[...Array(n)].map((_,i)=>({x:p.x+(Math.random()-.5)*.3,z:p.z+(Math.random()-.5)*.3,phase:Math.random()*6,jx:(Math.random()-.5)*.035,jz:(Math.random()-.5)*.035,lunge:Math.random()*6,slot:i,h:u.heading}))};
    this.regs.set(u.id,r); return r;
  }
  giant(u){
    let g=this.giants.get(u.id); if(g) return g; const t=this.templates[u.kind]; if(!t) return null;
    const root=new THREE.Group(), model=cloneSkinned(t.scene); model.scale.setScalar(t.k); model.position.copy(t.off); root.add(model);
    model.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.frustumCulled=false; } });
    const mixer=new THREE.AnimationMixer(model); g={root,mixer,clips:t.clips,anim:''}; this.group.add(root); this.giants.set(u.id,g); return g;
  }
  play(g,want){
    if(g.anim===want) return; g.anim=want;
    const names={walk:['Flying','Walk','Run'],fight:['Attack','Punch','Headbutt','Flying'],idle:['Flying_Idle','Idle','Flying'],die:['Death']}[want];
    let c=null; for(const n of names){ c=g.clips.find(c=>c.name.split('|').pop().replace(/^(Dragon|Man)_/,'')===n); if(c) break; }
    if(!c) return; g.mixer.stopAllAction(); const a=g.mixer.clipAction(c); a.reset(); if(want==='die'){ a.setLoop(THREE.LoopOnce); a.clampWhenFinished=true; } a.play();
  }

  update(sim,dt,time){
    const seen=new Set(), lists={}; for(const k in this.kinds) lists[k]=[];
    for(const u of sim.units){
      const k=KINDS[u.kind];
      if(k.giant){ seen.add(u.id); const g=this.giant(u); if(!g) continue; this.pos(u.x,u.y,sim,g.root.position); g.root.position.y=(k.fly?1.15+Math.sin(time*2+u.id)*.08:0)+this.ground(sim,g.root.position.x,g.root.position.z);
        let d=u.heading-g.root.rotation.y; d=Math.atan2(Math.sin(d),Math.cos(d)); g.root.rotation.y+=d*Math.min(1,dt*6);
        this.play(g,u.dead?'die':u.state==='fight'?'fight':u.state==='walk'?'walk':'idle'); g.mixer.update(dt);
        if(u.dead&&k.fly) g.root.position.y=Math.max(this.ground(sim,g.root.position.x,g.root.position.z),g.root.position.y-(2.2-u.removeIn)*.6);
        continue; }
      if(u.dead&&!this.regs.has(u.id)) continue;
      seen.add(u.id); const r=this.reg(u,sim), live=r.soldiers;
      // soldiers fall as the regiment loses men; the front rank goes first
      const want=u.dead?0:u.men;
      while(live.length>want){ const s=live.splice(Math.floor(Math.random()*Math.min(live.length,4)),1)[0]; this.corpses.push({kind:r.kind,x:s.x,z:s.z,y:this.ground(sim,s.x,s.z),h:s.h,t:0,side:Math.random()<.5?1:-1}); }
      const c=this.pos(u.x,u.y,sim), h=u.heading, fx=Math.sin(h), fz=Math.cos(h), slots=this.slots(live.length,r.kind), moving=u.state==='walk', fighting=u.state==='fight';
      const sp=KINDS[u.kind].speed;
      live.forEach((s,i)=>{
        const [ox,oz]=slots[i]; let tx=c.x+fz*ox-fx*oz+s.jx, tz=c.z-fx*ox-fz*oz+s.jz;
        // the front rank presses forward in a fight
        if(fighting&&oz<=slots[0][1]+.01){ const l=(Math.sin(time*5+s.lunge)+1)*.03; tx+=fx*l; tz+=fz*l; }
        const dx=tx-s.x, dz=tz-s.z, dist=Math.hypot(dx,dz), step=Math.min(dist,(sp*1.25+dist*2)*dt);
        if(dist>.001){ s.x+=dx/dist*step; s.z+=dz/dist*step; }
        const walking=moving||dist>.03; s.phase+=dt*(walking?sp*9:0);
        let dh=h-s.h; dh=Math.atan2(Math.sin(dh),Math.cos(dh)); s.h+=dh*Math.min(1,dt*8);
        lists[r.kind].push({x:s.x,z:s.z,y:this.ground(sim,s.x,s.z),h:s.h,walk:walking?Math.sin(s.phase):0,fight:fighting?Math.sin(time*7+s.lunge):null,bob:walking?Math.abs(Math.cos(s.phase))*.012:0,fall:0});
      });
      if(u.dead&&!live.length) this.regs.delete(u.id);
    }
    for(const [id,r] of this.regs) if(!seen.has(id)){ for(const s of r.soldiers) this.corpses.push({kind:r.kind,x:s.x,z:s.z,y:this.ground(sim,s.x,s.z),h:s.h,t:0,side:1}); this.regs.delete(id); }
    for(const [id,g] of this.giants) if(!sim.units.some(u=>u.id===id)){ this.group.remove(g.root); this.giants.delete(id); }
    // the fallen lie on the field for a while, then sink away
    for(let i=this.corpses.length-1;i>=0;i--){ const c=this.corpses[i]; c.t+=dt; if(c.t>40||this.corpses.length-i>260){ this.corpses.splice(i,1); continue; }
      lists[c.kind].push({x:c.x,z:c.z,y:c.y||0,h:c.h,walk:0,fight:null,bob:c.t>38?-(c.t-38)*.05:0,fall:Math.min(1,c.t*2.5)*c.side}); }
    for(const [kind,list] of Object.entries(lists)) this.draw(kind,list);
  }
  draw(kind,list){
    const K=this.kinds[kind], n=Math.min(list.length,K.cap), sc=SCALE[kind], m=this.m, p=this.p, q=this.q, v=this.v, s=this.s.setScalar(sc), e=this.e;
    for(const part of K.parts){
      const mesh=part.mesh, piv=part.pivot&&PIVOTS[part.pivot];
      for(let i=0;i<n;i++){ const o=list[i];
        e.set(0,o.h,o.fall*Math.PI/2*.98,'YXZ'); q.setFromEuler(e); v.set(o.x,(o.y||0)+o.bob+(o.fall?Math.abs(o.fall)*.03:0),o.z); m.compose(v,q,s);
        if(piv){ let a=0;
          if(part.pivot==='legL'||part.pivot==='hFL'||part.pivot==='hBR') a=o.walk*.7;
          else if(part.pivot==='legR'||part.pivot==='hFR'||part.pivot==='hBL') a=-o.walk*.7;
          else if(part.pivot==='arm') a=o.fight!==null?-.6-o.fight*.9:o.walk*.35;
          else if(part.pivot==='bowArm') a=o.fight!==null?-1.45:-.1;
          else if(part.pivot==='lance') a=o.fight!==null?-.35+o.fight*.25:0;
          p.makeRotationX(a).setPosition(piv[0],piv[1],piv[2]); m.multiply(p); }
        mesh.setMatrixAt(i,m); }
      mesh.count=n; mesh.instanceMatrix.needsUpdate=true;
    }
  }
  // the soldiers' centre, for pointing at a regiment
  center(u,sim){ const p=this.pos(u.x,u.y,sim); return p; }
  clear(){ this.regs.clear(); this.corpses=[]; for(const g of this.giants.values()) this.group.remove(g.root); this.giants.clear(); }
}
