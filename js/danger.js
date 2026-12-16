// Monsters fight back: rocks and fireballs fly at your head. Dodge them or swat them with a hand.
import * as THREE from 'three';
import {MONSTERS} from './sim.js?v=1797442835';
import {M} from './models.js?v=1797442835';

const ROCK=new THREE.IcosahedronGeometry(1,0), FIRE=new THREE.IcosahedronGeometry(1,1);
const fireMat=new THREE.MeshBasicMaterial({color:0xff7a1a}), glowMat=new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.5,depthWrite:false});

export class Danger {
  constructor(scene){
    this.scene=scene; this.shots=[]; this.hp=100; this.out=0; this.flash=0;
    // a red glow around your view when you are hit
    this.glow=new THREE.Mesh(new THREE.SphereGeometry(.25,16,10),new THREE.MeshBasicMaterial({color:0xff2020,transparent:true,opacity:0,side:THREE.BackSide,depthTest:false}));
    this.glow.renderOrder=30; scene.add(this.glow);
  }
  clear(){ for(const s of this.shots) this.scene.remove(s.mesh); this.shots=[]; this.hp=100; this.out=0; }
  // head: where you are; hands: positions that can block; worldOf(actor): where a monster is
  update(dt,sim,head,hands,worldOf,scale,emit){
    this.glow.position.copy(head); this.flash=Math.max(0,this.flash-dt*1.5); this.glow.material.opacity=this.flash*.55;
    if(this.out>0){ this.out-=dt; if(this.out<=0){ this.hp=100; emit('wakeup'); } }
    else this.hp=Math.min(100,this.hp+dt*2);
    const angry=sim.monsters().filter(a=>!a.dead&&!a.held&&a.state!=='thrown');
    for(const a of angry){
      const spec=MONSTERS[a.kind]; a.aimCool=(a.aimCool??(2+Math.random()*4))-dt;
      if(a.aimCool>0||this.shots.length>=5||this.out>0) continue;
      const from=worldOf(a); if(!from) continue; from.y+=(spec.fly?2.6:1.2)*scale;
      const dist=from.distanceTo(head); if(dist>4) continue;
      a.aimCool=spec.fly?5+Math.random()*3:7+Math.random()*6;
      const fire=spec.fly, T=THREE.MathUtils.clamp(dist/.9,.9,2.2);   // slow enough to dodge
      const size=(fire?.03:.018)*Math.max(1,scale/.05*.4);
      const mesh=new THREE.Mesh(fire?FIRE:ROCK,fire?fireMat:M.rock); mesh.scale.setScalar(size); mesh.position.copy(from);
      if(fire){ const g=new THREE.Mesh(FIRE,glowMat); g.scale.setScalar(1.7); mesh.add(g); }
      this.scene.add(mesh);
      // aim at where your head is now; rocks arc, fire flies straight
      const v=head.clone().sub(from).divideScalar(T); if(!fire) v.y+=.5*1.2*T;
      this.shots.push({mesh,v,fire,life:T+1.5,size,grav:fire?0:1.2,dmg:fire?22:14});
      emit('incoming',{kind:a.kind});
    }
    for(let i=this.shots.length-1;i>=0;i--){
      const s=this.shots[i]; s.v.y-=s.grav*dt; s.mesh.position.addScaledVector(s.v,dt); s.mesh.rotation.x+=dt*5; s.life-=dt;
      const p=s.mesh.position;
      if(hands.some(h=>h.distanceTo(p)<.09+s.size)){ emit('block',{at:p.clone(),fire:s.fire}); this.kill(i); continue; }
      if(p.distanceTo(head)<.13+s.size){ this.hit(s.dmg,emit,s.fire); this.kill(i); continue; }
      if(s.life<=0||p.y<0) this.kill(i);
    }
  }
  hit(n,emit,fire){
    if(this.out>0) return; this.hp-=n; this.flash=1; emit('playerhit',{fire});
    if(this.hp<=0){ this.hp=0; this.out=5; this.flash=1.6; emit('knockout'); }
  }
  kill(i){ this.scene.remove(this.shots[i].mesh); this.shots.splice(i,1); }
}
