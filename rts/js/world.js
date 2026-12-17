// The battlefield: ground, river, stone bridges, forests, the two castles and the capture flags.
// Everything that never moves is fused into a few meshes so it costs almost nothing to draw.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {M, TEX, scenery, kit, cloud} from '../../js/models.js?v=1797488402';

const hash=n=>{ const v=Math.sin(n*127.1+31.7)*43758.5453; return v-Math.floor(v); };
const darkStone=new THREE.MeshLambertMaterial({map:TEX.stone,color:0x6b6270}), redRoof=new THREE.MeshLambertMaterial({map:TEX.roof_red}), blueRoof=new THREE.MeshLambertMaterial({map:TEX.roof_blue});
const fire=new THREE.MeshBasicMaterial({color:0xffa030});

// gather meshes into one per material, baked in place
function fuse(groups){
  const buckets=new Map();
  for(const g of groups){ g.updateMatrixWorld(true); g.traverse(o=>{ if(!o.isMesh) return; const geo=o.geometry.clone().applyMatrix4(o.matrixWorld); const n=geo.index?geo.toNonIndexed():geo;
    for(const k of Object.keys(n.attributes)) if(!['position','normal','uv'].includes(k)) n.deleteAttribute(k);
    if(!n.attributes.uv) n.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n.attributes.position.count*2),2));
    if(!buckets.has(o.material)) buckets.set(o.material,[]); buckets.get(o.material).push(n); }); }
  const out=new THREE.Group();
  for(const [mat,list] of buckets){ const m=new THREE.Mesh(mergeGeometries(list),mat); m.castShadow=m.receiveShadow=true; out.add(m); }
  return out;
}
function castle(enemy){
  const k=kit(), S=enemy?darkStone:M.stone, roof=enemy?redRoof:blueRoof;
  // curtain wall along the board edge with a gatehouse in the middle
  for(const x of [-2.4,-1.2,1.2,2.4]){ k.box(S,1.25,.55,.32,x,0,0); for(let i=-2;i<=2;i++) k.box(S,.16,.12,.34,x+i*.25,.55,0); }
  for(const x of [-3.1,3.1]){ k.cyl(S,.36,.42,.95,x,0,0,10).cyl(S,.42,.38,.1,x,.95,0,10); for(let i=0;i<8;i++) k.box(S,.14,.14,.1,x+Math.sin(i*.785)*.38,1.05,Math.cos(i*.785)*.38,0,i*.785,0);
    if(enemy) for(let i=0;i<5;i++) k.cone(M.iron,.04,.28,x+Math.sin(i*1.26)*.3,1.05,Math.cos(i*1.26)*.3,4); else k.cone(roof,.46,.7,x,1.05,0,10); }
  k.box(S,1.2,.85,.6,0,0,0).box(M.darkwood,.42,.45,.04,0,0,enemy?.31:-.31); for(let i=-2;i<=2;i++) k.box(S,.18,.14,.62,i*.24,.85,0);
  k.box(S,1.6,1.25,1,0,0,enemy?-.9:.9);       // keep
  for(let i=-3;i<=3;i++) k.box(S,.16,.15,.14,i*.22,1.25,enemy?-.38:.38);
  if(enemy){ k.cone(M.iron,.3,.9,0,1.25,-.9,5).blob(M.white,.12,.1,.12,-.4,1.3,-.5,3,.1); k.cyl(M.iron,.1,.13,.2,-.55,.55,-.3,8); k.cyl(M.iron,.1,.13,.2,.55,.55,-.3,8); }
  else k.add(roof,new THREE.ConeGeometry(.85,.8,4),0,1.65,.9,0,Math.PI/4,0,2);
  const g=k.build();
  // banners on poles
  const flagMat=enemy?new THREE.MeshLambertMaterial({color:0xa02a24,side:THREE.DoubleSide}):new THREE.MeshLambertMaterial({color:0x2f5fb8,side:THREE.DoubleSide});
  for(const x of [-3.1,3.1,0]){ const pole=new THREE.Mesh(new THREE.CylinderGeometry(.015,.015,.6,5),M.darkwood); pole.position.set(x,(x?1.7:2.3)-.05,x?0:(enemy?-.9:.9)); g.add(pole);
    const cloth=new THREE.Mesh(new THREE.PlaneGeometry(.32,.2),flagMat); cloth.position.set(x+.17,pole.position.y+.18,pole.position.z); cloth.name='banner'; g.add(cloth); }
  if(enemy) for(const x of [-.55,.55]){ const f=new THREE.Mesh(new THREE.ConeGeometry(.07,.2,6),fire); f.position.set(x,.8,-.3); f.name='flame'; g.add(f); }
  return g;
}
function stoneBridge(w){
  const k=kit();
  k.box(M.stone,w,.12,1.02,0,.12,0); for(const x of [-w/2+.06,w/2-.06]) k.box(M.stone,.1,.16,1.02,x,.24,0);
  k.add(M.stone,new THREE.CylinderGeometry(.5,.5,w-.1,12,1,true,Math.PI/2,Math.PI),0,-.28,0,0,0,Math.PI/2,1.6);
  for(const z of [-.47,.47]) k.box(M.stone,w+.1,.34,.1,0,-.1,z);
  return k.build();
}

export class World {
  constructor(board){ this.board=board; this.group=new THREE.Group(); board.add(this.group); this.flags=[]; this.waterTex=TEX.water; }
  pos(x,y,b,out=new THREE.Vector3()){ return out.set(x-b.cols/2+.5,b.heightAt?b.heightAt(x,y):0,y-b.rows/2+.5); }
  build(b){
    this.group.clear(); this.flags=[]; const C=b.cols,R=b.rows, statics=[];
    TEX.grass.repeat.set(C/4,R/4);
    const soil=M.soil, slab=new THREE.Mesh(new THREE.BoxGeometry(C,.3,R),soil); slab.position.y=-.151; slab.receiveShadow=true; this.group.add(slab);
    // the grass follows the hills
    const land=new THREE.PlaneGeometry(C,R,C*3,R*3).rotateX(-Math.PI/2), lp=land.attributes.position;
    for(let i=0;i<lp.count;i++) lp.setY(i,b.heightAt(lp.getX(i)+C/2-.5,lp.getZ(i)+R/2-.5));
    // lighter on the crests, darker in the hollows, so the high ground stands out
    const col=new Float32Array(lp.count*3), low=new THREE.Color(0x6f9450), high=new THREE.Color(0xffefb0), c=new THREE.Color();
    for(let i=0;i<lp.count;i++){ const t=Math.min(1,lp.getY(i)/1.1); c.copy(low).lerp(high,t).multiplyScalar(.82+.18*(1-t)+t*.18); col.set([c.r+.12*(1-t),c.g+.12*(1-t),c.b],i*3); }
    land.setAttribute('color',new THREE.BufferAttribute(col,3));
    land.computeVertexNormals(); const ground=new THREE.Mesh(land,new THREE.MeshLambertMaterial({map:TEX.grass,vertexColors:true})); ground.receiveShadow=true; this.group.add(ground);
    for(const [w,d,x,z] of [[C+.4,.2,0,-R/2-.1],[C+.4,.2,0,R/2+.1],[.2,R,-C/2-.1,0],[.2,R,C/2+.1,0]]){ const e=new THREE.Mesh(new THREE.BoxGeometry(w,.4,d),M.plank); e.position.set(x,-.13,z); e.receiveShadow=true; this.group.add(e); }
    // river: sunk a little below the grass with sandy banks
    const tile=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2), water=[], banks=[];
    for(let y=0;y<R;y++) for(let x=0;x<C;x++){ const i=y*C+x; if(!b.water[i]) continue; water.push(tile.clone().translate(x-C/2+.5,.012,y-R/2+.5));
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ if(!b.inside(x+dx,y+dy)||b.water[(y+dy)*C+x+dx]) continue;
        banks.push(new THREE.BoxGeometry(dx?.16:1,.04,dx?1:.16).toNonIndexed().translate(x-C/2+.5+dx*.46,.012,y-R/2+.5+dy*.46)); } }
    const wm=new THREE.Mesh(mergeGeometries(water),M.water); wm.receiveShadow=true; this.group.add(wm);
    if(banks.length){ const bk=new THREE.Mesh(mergeGeometries(banks.map(g=>{ g.deleteAttribute('uv'); g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2)); return g; })),M.sand); bk.receiveShadow=true; this.group.add(bk); }
    // stone bridges, one per flag
    for(const f of b.flags){ const cells=[]; for(let y=0;y<R;y++) for(let x=0;x<C;x++) if(b.bridge[y*C+x]&&Math.abs(x-f.x)<1.1) cells.push([x,y]);
      const xs=cells.map(c=>c[0]), ys=cells.map(c=>c[1]), w=Math.max(...xs)-Math.min(...xs)+1, len=Math.max(...ys)-Math.min(...ys)+1;
      const br=stoneBridge(w); br.scale.set(1,1,len+.6); br.position.set((Math.min(...xs)+Math.max(...xs))/2-C/2+.5,.02,(Math.min(...ys)+Math.max(...ys))/2-R/2+.5); br.rotation.y=0; statics.push(br); }
    // forests: two or three trees per wooded cell, and boulders
    for(let y=0;y<R;y++) for(let x=0;x<C;x++){ const i=y*C+x;
      if(b.forest[i]){ const n=2+(hash(i)>.5?1:0); for(let t=0;t<n;t++){ const kind=hash(i*3+t)<.55?'pine':hash(i*5+t)<.5?'oak':'autumn', tr=scenery({type:kind},i+t);
          tr.scale.setScalar(.42+hash(i+t*9)*.2); this.pos(x+(hash(i*7+t)-.5)*.7,y+(hash(i*11+t)-.5)*.7,b,tr.position); statics.push(tr); } }
      if(b.rock[i]){ const r=scenery({type:'rock'},i); r.scale.setScalar(1.3); this.pos(x,y,b,r.position); statics.push(r); }
      // scattered bushes and flowers on open grass
      else if(!b.forest[i]&&!b.water[i]&&hash(i*13)<.05){ const r=scenery({type:hash(i)<.6?'bush':'flower'},i); r.scale.setScalar(.6); this.pos(x+(hash(i)-.5)*.6,y+(hash(i*2)-.5)*.6,b,r.position); statics.push(r); }
    }
    // dirt roads from each camp to the bridges
    const road=new THREE.MeshLambertMaterial({map:TEX.sand,color:0xd8c29a}), roadGeo=[];
    for(const b0 of b.bases) for(const f of b.flags){ const n=24; for(let s=0;s<=n;s++){ const t=s/n, bend=Math.sin(t*Math.PI)*(f.x-b0.x)*.12;
        const x=b0.x+(f.x-b0.x)*t+bend*.3, y=b0.y+(f.y-b0.y+(b0.y>f.y?1.3:-1.3))*t; const cx=Math.round(x), cy=Math.round(y); if(!b.inside(cx,cy)||b.water[cy*C+cx]||b.forest[cy*C+cx]) continue;
        const g=new THREE.CircleGeometry(.3,8).rotateX(-Math.PI/2).translate(x-C/2+.5,b.heightAt(x,y)+.012+s*.00001,y-R/2+.5); roadGeo.push(g); } }
    if(roadGeo.length){ const rm=new THREE.Mesh(mergeGeometries(roadGeo),road); rm.receiveShadow=true; this.group.add(rm); }
    // farm fields beside each castle
    for(const [side,b0] of b.bases.entries()) for(const dx of [-8.5,-6.5,6.5,8.5]){ const x=Math.round(b0.x+dx), y=Math.round(b0.y+(side?-.5:.5)); if(!b.inside(x,y)) continue; const f=scenery({type:'farm'},x); this.pos(x,y,b,f.position); f.scale.setScalar(.95); statics.push(f); }
    // camps by each castle
    for(const [side,b0] of b.bases.entries()) for(const dx of [-4.3,4.3]){ const t=scenery({type:'tent'}); t.scale.setScalar(.8); this.pos(b0.x+dx,b0.y+(side?.6:-.6),b,t.position); t.rotation.y=side?0:Math.PI; statics.push(t);
      const c=scenery({type:'campfire'}); c.scale.setScalar(.7); this.pos(b0.x+dx*.75,b0.y+(side?1:-1)*.2,b,c.position); statics.push(c); }
    this.group.add(fuse(statics));
    // castles sit on the board edges, behind each camp
    this.castles=[castle(false),castle(true)];
    this.castles[0].position.set(0,0,R/2-1.4); this.castles[1].position.set(0,0,-R/2+1.4); this.castles[1].rotation.y=0;
    for(const c of this.castles){ c.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } }); this.group.add(c); }
    // capture flags with a ring that fills as the flag is taken
    for(const f of b.flags){ const g=new THREE.Group(); this.pos(f.x,f.y,b,g.position); g.position.y+=.18;
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,1.5,6),M.darkwood); pole.position.y=.75; g.add(pole);
      const top=new THREE.Mesh(new THREE.IcosahedronGeometry(.06,1),M.gold); top.position.y=1.52; g.add(top);
      const clothGeo=new THREE.PlaneGeometry(.55,.36,8,3); clothGeo.translate(.275,0,0);
      const cloth=new THREE.Mesh(clothGeo,new THREE.MeshLambertMaterial({color:0xf2efe6,side:THREE.DoubleSide})); cloth.position.y=1.28; g.add(cloth);
      const ring=new THREE.Mesh(new THREE.RingGeometry(2.3,2.45,48),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.35,depthWrite:false})); ring.rotation.x=-Math.PI/2; ring.position.y=-.1; g.add(ring);
      const fill=new THREE.Mesh(new THREE.RingGeometry(2.3,2.45,48,1,0,.01),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false})); fill.rotation.x=-Math.PI/2; fill.position.y=-.09; g.add(fill);
      this.group.add(g); this.flags.push({g,cloth,base:clothGeo.attributes.position.array.slice(),fill,ring,last:null}); }
    // clouds drifting high over the field
    this.clouds=[]; for(let i=0;i<5;i++){ const c=cloud(i*4+1); c.position.set((hash(i)-.5)*C,6+hash(i*3)*1.5,(hash(i*7)-.5)*R*.8); c.scale.setScalar(1.3+hash(i*5)); this.group.add(c); this.clouds.push(c); }
  }
  update(b,dt,time){
    TEX.water.offset.x=(time*.05)%1;
    const COLORS=[0x2f5fb8,0xa02a24];
    for(const [i,f] of b.flags.entries()){ const v=this.flags[i]; if(!v) continue;
      // the cloth waves; it takes the colour of whoever holds the flag
      const p=v.cloth.geometry.attributes.position, a=p.array;
      for(let j=0;j<p.count;j++){ const x=v.base[j*3]; a[j*3+2]=Math.sin(time*4-x*7+i)*.05*(x/.55); a[j*3+1]=v.base[j*3+1]-x*x*.15; } p.needsUpdate=true; v.cloth.geometry.computeVertexNormals();
      v.cloth.material.color.setHex(f.owner<0?0xf2efe6:COLORS[f.owner]);
      const prog=Math.abs(f.progress); if(Math.abs(prog-(v.last??-1))>.005){ v.last=prog; v.fill.geometry.dispose(); v.fill.geometry=new THREE.RingGeometry(2.3,2.45,48,1,Math.PI/2,Math.max(.01,prog*Math.PI*2)); }
      v.fill.material.color.setHex(f.progress<0?COLORS[0]:f.progress>0?COLORS[1]:0xffffff);
      v.ring.material.opacity=f.contested?.35+.3*Math.sin(time*8):.3; }
    for(const c of this.castles||[]) c.traverse(o=>{ if(o.name==='banner') o.rotation.y=Math.sin(time*2+o.position.x)*.25; if(o.name==='flame') o.scale.set(1,.8+Math.sin(time*13+o.position.x*9)*.25,1); });
    for(const c of this.clouds||[]){ c.position.x+=dt*.2; if(c.position.x>b.cols/2+3) c.position.x=-b.cols/2-3; }
  }
  setClouds(show){ for(const c of this.clouds||[]) c.visible=show; }
}
