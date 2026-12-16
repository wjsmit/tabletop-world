// Everything around the board: the dragon's mountain, clouds, waterfalls and fireflies.
import * as THREE from 'three';
import {mountain, cloud} from './models.js?v=1797442504';

export class Scenery {
  constructor(view){ this.view=view; this.group=new THREE.Group(); this.clouds=[]; this.falls=[]; }
  build(sim){
    this.group.clear(); this.clouds=[];
    const m=mountain(); this.peak=m; m.position.set(sim.cols*.28,-.2,-sim.rows/2-2.3); this.group.add(m);
    for(let i=0;i<4;i++){const c=cloud(i*3+1); c.position.set((i/4-.4)*sim.cols,5.2+(i%2)*.8,-sim.rows/2+(i*3.7)%sim.rows*.6); c.scale.setScalar(.8+(i%3)*.2); this.group.add(c); this.clouds.push(c);}
    const n=50, g=new THREE.BufferGeometry(), p=new Float32Array(n*3);
    for(let i=0;i<n;i++){p[i*3]=(Math.random()-.5)*sim.cols; p[i*3+1]=.3+Math.random()*2; p[i*3+2]=(Math.random()-.5)*sim.rows;}
    g.setAttribute('position',new THREE.BufferAttribute(p,3));
    this.flies=new THREE.Points(g,new THREE.PointsMaterial({color:0xfff27a,size:.012,transparent:true,depthWrite:false})); this.group.add(this.flies);
  }
  // in mixed reality only the table is drawn, so the mountain beyond it is hidden
  offTable(show){ if(this.peak) this.peak.visible=show; }
  update(sim,dt,time){
    for(const c of this.clouds){c.position.x+=dt*.25; if(c.position.x>sim.cols/2+2) c.position.x=-sim.cols/2-2;}
    if(this.flies){this.flies.visible=sim.night; this.flies.position.y=Math.sin(time*.8)*.25; this.flies.position.x=Math.sin(time*.3)*.5; this.flies.material.opacity=.6+.4*Math.sin(time*5);}
    // where the river reaches the edge of the table, it pours over
    for(let i=0;i<sim.water.length;i++){ if(!sim.water[i]) continue; const x=i%sim.cols,y=(i/sim.cols)|0;
      for(const [edge,dx,dz] of [[x===0,-.55,0],[x===sim.cols-1,.55,0],[y===0,0,-.55],[y===sim.rows-1,0,.55]]) if(edge&&Math.random()<dt*14){
        const p=this.view.pos(x,y,sim); this.view.burst(p.x+dx+(dz?Math.random()-.5:0),0,p.z+dz+(dx?Math.random()-.5:0),Math.random()<.7?0x6fc3f5:0xe8f7ff,1,.15,.13,.75,9); } }
  }
}
