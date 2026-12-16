// All scenery is built here from simple solids and the shared textures. One unit = one grid cell.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {makeTextures} from './textures.js?v=1797449492';

const T=makeTextures(), V=new THREE.Vector3();
const mat=(map,color=0xffffff,extra={})=>new THREE.MeshLambertMaterial({map,color,...extra});
const flat=color=>new THREE.MeshLambertMaterial({color});
export const M={leaf:mat(T.leaf,0xffffff,{flatShading:true}),leafDark:mat(T.leaf,0xb9d8b0,{flatShading:true}),autumn:mat(T.autumn,0xffffff,{flatShading:true}),pine:mat(T.pine,0xffffff,{flatShading:true}),
  bark:mat(T.bark),plank:mat(T.plank),darkwood:mat(T.plank,0x8a6a50),stone:mat(T.stone),plaster:mat(T.plaster),straw:mat(T.straw),shoot:mat(T.straw,0x9adf6a),canvas:mat(T.canvas),rock:mat(T.rock,0xffffff,{flatShading:true}),
  grass:mat(T.grass),soil:mat(T.soil),sand:mat(T.sand),water:mat(T.water),red:flat(0xd8352e),white:flat(0xfaf6ee),yellow:flat(0xffd23f),pink:flat(0xf277a8),cactus:mat(T.leaf,0xa9e2b4,{flatShading:true}),
  iron:flat(0x4b5058),steel:flat(0xd0d6dc),gold:flat(0xe8b93a),window:new THREE.MeshLambertMaterial({color:0x8fc7e8,emissive:0})};
export const TEX=T;
const ROOFS=['red','blue','purple','green'].map(n=>mat(T['roof_'+n]));

// Lay the texture flat on each face at the same size everywhere, so nothing looks stretched.
function project(g,scale){
  const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
  for(let i=0;i<p.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));
    const u=ax>=ay&&ax>=az?p.getZ(i):p.getX(i), v=ay>ax&&ay>=az?p.getZ(i):p.getY(i); uv.setXY(i,u*scale,v*scale);}
}
// collects parts and fuses everything sharing a material into one mesh
class Kit{
  constructor(){this.parts=new Map();}
  add(material,geo,x=0,y=0,z=0,rx=0,ry=0,rz=0,scale=1.6){
    const g=geo.index?geo.toNonIndexed():geo; project(g,scale);
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz))); g.translate(x,y,z);
    if(!this.parts.has(material)) this.parts.set(material,[]); this.parts.get(material).push(g); return this;
  }
  box(m,w,h,d,x=0,y=0,z=0,rx=0,ry=0,rz=0){return this.add(m,new THREE.BoxGeometry(w,h,d),x,y+h/2,z,rx,ry,rz);}
  cyl(m,rt,rb,h,x=0,y=0,z=0,seg=8,rx=0,ry=0,rz=0){return this.add(m,new THREE.CylinderGeometry(rt,rb,h,seg),x,y+h/2,z,rx,ry,rz);}
  cone(m,r,h,x=0,y=0,z=0,seg=8,ry=0){return this.add(m,new THREE.ConeGeometry(r,h,seg),x,y+h/2,z,0,ry,0);}
  // a lumpy ball, for leaves and boulders
  blob(m,rx,ry,rz,x,y,z,seed=1,rough=.22,detail=1){
    const g=new THREE.IcosahedronGeometry(1,detail), p=g.attributes.position;
    for(let i=0;i<p.count;i++){V.fromBufferAttribute(p,i); const k=1+rough*Math.sin(V.x*5.1+seed*3)*Math.sin(V.y*4.3+seed*5)*2+rough*.6*Math.sin(V.z*7.7+seed); V.multiplyScalar(k); p.setXYZ(i,V.x*rx,V.y*ry,V.z*rz);}
    g.computeVertexNormals(); return this.add(m,g,x,y,z,0,0,0,1.3);
  }
  build(){
    const group=new THREE.Group();
    for(const [material,list] of this.parts){const mesh=new THREE.Mesh(mergeGeometries(list),material); mesh.castShadow=mesh.receiveShadow=true; group.add(mesh); list.forEach(g=>g.dispose());}
    return group;
  }
}
export const kit=()=>new Kit();

function tree(kind,v){
  const k=kit(), s=v*2+1, o=(v-1)*.09;
  if(kind==='pine'||kind==='tall'){
    const tall=kind==='tall'?1.2:1; k.cyl(M.bark,.09,.15,.7*tall,0,0,0,7);
    const tiers=kind==='tall'?5:4;
    for(let i=0;i<tiers;i++){const r=(.62-i*.1)*(kind==='tall'?.92:1); k.cone(M.pine,r,.72,0,(.42+i*.38)*tall,0,9,i*.7+v); }
  } else if(kind==='palm'){
    let x=0,y=0; for(let i=0;i<6;i++){k.cyl(M.bark,.085-i*.005,.11-i*.005,.34,x,y,0,7,0,0,-(.04+i*.035)); x+=.012+i*.014+o*.05; y+=.31;}
    for(let i=0;i<7;i++){const a=i*.9+v; for(let j=0;j<3;j++){const r=.22+j*.26; k.add(M.leaf,new THREE.BoxGeometry(.34,.045,.24-j*.06),x+Math.cos(a)*r,y+.1-j*j*.09,Math.sin(a)*r,0,-a,-.1-j*.3);}}
    for(let i=0;i<3;i++) k.blob(M.darkwood,.1,.11,.1,x+Math.cos(i*2.1)*.11,y-.06,Math.sin(i*2.1)*.11,i,.05);
  } else {
    const m=kind==='autumn'?M.autumn:M.leaf, wide=kind==='fat'?1.18:1, h=kind==='fat'?.55:.9;
    k.cyl(M.bark,.1,.17,h+.2,0,0,0,8);
    for(const [a,len] of [[.7,.5],[-.8,.42]]) k.cyl(M.bark,.04,.07,len,-Math.sin(a)*len/2,h-.05,0,6,0,0,a);
    for(let i=0;i<4;i++){const a=i*1.57+v; k.cyl(M.bark,.01,.09,.26,Math.cos(a)*.14,-.03,Math.sin(a)*.14,5,Math.sin(a)*1.1,0,-Math.cos(a)*1.1);}
    k.blob(m,.55*wide,.5,.55*wide,o,h+.62,0,s).blob(m,.38*wide,.34,.38*wide,.36*wide,h+.38,.12,s+1).blob(m,.4*wide,.36,.4*wide,-.36*wide,h+.45,-.1,s+2).blob(M.leafDark===m?m:m,.33*wide,.3,.33*wide,.02,h+.4,.38*wide,s+3).blob(m,.32,.3,.32,-.05,h+1.02,-.04,s+4);
  }
  return k.build();
}

function house(o,color){
  const k=kit(), f=o.have/o.need;
  k.box(M.stone,.92,.14,.86);
  if(o.have===0){ for(const x of [-.4,.4]) for(const z of [-.36,.36]) k.box(M.darkwood,.08,.45,.08,x,.14,z); k.box(M.plank,.5,.06,.3,.05,.14,.05,0,.5,0).box(M.plank,.5,.06,.12,.02,.2,.12,0,-.2,0); return k.build(); }
  const h=.56*Math.min(1,f*2);
  k.box(M.plaster,.76,h,.68,0,.14,0);
  for(const x of [-.38,.38]) for(const z of [-.34,.34]) k.box(M.darkwood,.08,h,.08,x,.14,z);
  k.box(M.darkwood,.82,.07,.74,0,.14+h-.035,0);
  if(o.have>=2){
    k.box(M.darkwood,.26,.4,.05,-.1,.14,.35).box(M.plank,.19,.36,.05,-.1,.14,.365).box(M.gold,.03,.03,.03,-.05,.3,.4);
    for(const [x,z,ry] of [[.2,.35,0],[.385,0,1.57],[-.385,0,1.57]]){ k.add(M.darkwood,new THREE.BoxGeometry(.22,.22,.035),x,.47,z,0,ry,0); k.add(M.window,new THREE.BoxGeometry(.15,.15,.045),x,.47,z,0,ry,0); k.add(M.darkwood,new THREE.BoxGeometry(.02,.16,.055),x,.47,z,0,ry,0); }
    k.box(M.darkwood,.04,.3,.02,.3,.28,.345,0,0,-.5);
  }
  if(o.have>=3){ // gable ends and rafters
    const tri=new THREE.Shape([new THREE.Vector2(-.38,0),new THREE.Vector2(.38,0),new THREE.Vector2(0,.4)]);
    k.add(M.plaster,new THREE.ExtrudeGeometry(tri,{depth:.68,bevelEnabled:false}),0,.7,-.34);
    for(const s of [-1,1]) for(const z of [-.36,0,.36]) k.add(M.darkwood,new THREE.BoxGeometry(.6,.045,.05),s*.21,.9,z,0,0,-s*.81);
  }
  if(o.have>=o.need){
    const roof=ROOFS[color||0];
    for(const s of [-1,1]) k.add(roof,new THREE.BoxGeometry(.66,.07,.88),s*.225,.93,0,0,0,-s*.81,2);
    k.box(M.darkwood,.08,.07,.92,0,1.13,0).box(M.stone,.15,.48,.15,.22,.86,-.18).box(M.iron,.19,.05,.19,.22,1.34,-.18);
    k.blob(M.leaf,.1,.09,.1,.38,.2,.38,3).blob(M.red,.035,.035,.035,.4,.3,.4,1,0);
  }
  return k.build();
}
function tower(o){
  const k=kit(), f=o.have/o.need;
  k.cyl(M.stone,.4,.46,.2,0,0,0,10);
  if(o.have===0){ for(let i=0;i<4;i++) k.box(M.darkwood,.06,.6,.06,Math.cos(i*1.57+.78)*.32,.2,Math.sin(i*1.57+.78)*.32); return k.build(); }
  k.cyl(M.stone,.29,.35,1.3*f,0,.2,0,10);
  if(f>=1){
    k.cyl(M.stone,.4,.34,.14,0,1.5,0,10);
    for(let i=0;i<8;i++) k.box(M.stone,.13,.13,.09,Math.sin(i*.785)*.35,1.64,Math.cos(i*.785)*.35,0,i*.785,0);
    k.cone(ROOFS[1],.34,.6,0,1.72,0,10).cyl(M.darkwood,.012,.012,.3,0,2.28,0,5).box(M.red,.2,.11,.015,.11,2.45,0);
    k.box(M.darkwood,.2,.36,.06,0,.2,.33).box(M.window,.11,.16,.08,0,1.05,.28);
  }
  return k.build();
}
function sawmill(){
  const k=kit();
  k.box(M.stone,.96,.07,.92);
  for(const x of [-.42,.42]) for(const z of [-.38,.3]) k.box(M.darkwood,.09,.72,.09,x,.07,z);
  k.box(M.plank,.9,.5,.06,0,.07,-.4);
  for(const s of [-1,1]) k.add(ROOFS[0],new THREE.BoxGeometry(1.1,.07,.56),0,.94,-.04+s*.22,s*.5,0,0,2);
  k.box(M.darkwood,1.12,.06,.07,0,1.04,-.04);
  k.box(M.plank,.56,.07,.32,-.06,.3,.02); for(const x of [-.28,.16]) k.box(M.darkwood,.07,.24,.28,x,.07,.02);
  k.cyl(M.bark,.09,.09,.42,-.14,.385,.02,9,0,0,1.57);
  for(let i=0;i<3;i++) k.box(M.plank,.56,.05,.13,.16,.07+i*.055,.38,0,i*.07,0);
  for(const [y,z] of [[.07,-.02],[.07,.14],[.21,.06]]) k.cyl(M.bark,.075,.075,.3,.36,y,z,8,1.57,0,0);
  const g=k.build();
  const saw=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.025,11),M.steel); saw.rotation.x=Math.PI/2; saw.position.set(.1,.45,.02); saw.name='saw'; g.add(saw);
  return g;
}
const CROP=(()=>{const k=kit(); for(let n=0;n<16;n++){const x=-.33+(n%4)*.22,z=-.33+(n>>2)*.22; for(const [dx,dz,l] of [[0,0,0],[.04,.02,.3],[-.035,.025,-.3]]){k.cyl(M.straw,.008,.012,.26,x+dx,0,z+dz,4,0,0,l); k.blob(M.straw,.028,.07,.028,x+dx-Math.sin(l)*.14,.28,z+dz,n,0,0);}} return k.build().children[0].geometry;})();
function farm(){
  const k=kit(); k.box(M.soil,.98,.05,.98); for(let i=0;i<4;i++) k.box(M.soil,.94,.045,.1,0,.045,-.33+i*.22);
  const g=k.build(); const crop=new THREE.Mesh(CROP,M.straw); crop.name='crop'; crop.position.y=.07; crop.castShadow=true; g.add(crop); return g;
}
function bridge(){
  const k=kit(); for(let i=0;i<7;i++) k.box(M.plank,1.02,.07,.13,0,.05,-.42+i*.14);
  for(const z of [-.47,.47]){ for(const x of [-.44,0,.44]) k.box(M.darkwood,.07,.34,.07,x,.05,z); k.box(M.darkwood,1.04,.05,.05,0,.36,z); }
  return k.build();
}
const PROPS={
  rock:v=>kit().blob(M.rock,.36,.29,.3,-.04,.2,0,v+2,.2).blob(M.rock,.18,.15,.18,.29,.09,.17,v+5,.2).blob(M.rock,.12,.1,.12,-.28,.06,.2,v+8,.2),
  bush:v=>kit().blob(M.leaf,.27,.23,.27,0,.2,0,v+1).blob(M.leaf,.19,.17,.19,.22,.14,.08,v+2).blob(M.leaf,.18,.16,.18,-.21,.14,-.05,v+3).blob(M.red,.04,.04,.04,.1,.38,.14,1,0).blob(M.red,.035,.035,.035,-.16,.27,.1,1,0).blob(M.red,.035,.035,.035,.27,.24,.18,1,0),
  flower:v=>{const k=kit(); for(let i=0;i<6;i++){const x=Math.cos(i*2.4+v)*(.08+i*.045),z=Math.sin(i*2.4+v)*(.08+i*.045),h=.17+(i%3)*.06,m=[M.pink,M.yellow,M.white,M.red][(i+v)%4];
    k.cyl(M.leafDark,.012,.014,h,x,0,z,4); for(let p=0;p<5;p++) k.blob(m,.038,.018,.038,x+Math.cos(p*1.26)*.045,h,z+Math.sin(p*1.26)*.045,p,0,0); k.blob(M.gold,.028,.028,.028,x,h+.012,z,1,0,0);} return k;},
  mushroom:v=>{const k=kit(); for(const [x,z,s] of [[0,0,1],[.24,.12,.6],[-.18,.17,.45]]){k.cyl(M.white,.055*s,.085*s,.26*s,x,0,z,8); k.blob(M.red,.19*s,.12*s,.19*s,x,.29*s,z,v,0,1); for(let i=0;i<5;i++) k.blob(M.white,.03*s,.02*s,.03*s,x+Math.cos(i*1.26+v)*.11*s,.375*s,z+Math.sin(i*1.26+v)*.11*s,1,0,0);} return k;},
  cactus:v=>{const k=kit().cyl(M.cactus,.11,.13,.8,0,0,0,9).blob(M.cactus,.11,.09,.11,0,.8,0,1,0); for(const [s,y] of [[1,.3],[-1,.45]]){k.cyl(M.cactus,.065,.065,.2,s*.17,y,0,8,0,0,1.57); k.cyl(M.cactus,.065,.07,.28,s*.26,y+.1,0,8).blob(M.cactus,.065,.055,.065,s*.26,y+.38,0,1,0);} return k.blob(M.pink,.05,.04,.05,0,.9,0,v,0);},
  log:()=>kit().cyl(M.bark,.13,.13,.7,0,.01,0,9,0,0,1.57).cyl(M.plank,.1,.1,.72,0,.04,0,9,0,0,1.57).cyl(M.bark,.05,.06,.18,.1,.18,0,6,0,0,-.5),
  stump:()=>{const k=kit().cyl(M.bark,.15,.2,.24,0,0,0,9).cyl(M.plank,.135,.135,.02,0,.232,0,9); for(let i=0;i<4;i++) k.cyl(M.bark,.01,.08,.24,Math.cos(i*1.6)*.2,-.02,Math.sin(i*1.6)*.2,5,Math.sin(i*1.6)*1.2,0,-Math.cos(i*1.6)*1.2); return k;},
  tent:()=>{const k=kit(); for(const s of [-1,1]) k.add(M.canvas,new THREE.BoxGeometry(.78,.04,.9),s*.22,.3,0,0,0,-s*.95,2); k.cyl(M.darkwood,.025,.025,.7,0,0,.44,6).cyl(M.darkwood,.025,.025,.7,0,0,-.44,6).box(M.darkwood,.04,.04,.98,0,.62,0).box(M.soil,.7,.02,.8); return k;},
  campfire:()=>{const k=kit(); for(let i=0;i<9;i++) k.blob(M.rock,.07,.055,.07,Math.cos(i*.698)*.26,.045,Math.sin(i*.698)*.26,i,.15); for(let i=0;i<4;i++) k.cyl(M.bark,.035,.045,.34,Math.cos(i*1.57)*.08,0,Math.sin(i*1.57)*.08,6,-Math.sin(i*1.57)*.6,0,Math.cos(i*1.57)*.6); return k.cone(M.yellow,.07,.2,0,.06,0,6);},
  barrel:()=>{const k=kit().cyl(M.plank,.17,.2,.24,0,0,0,11).cyl(M.plank,.2,.17,.24,0,.24,0,11).cyl(M.darkwood,.15,.15,.02,0,.475,0,11); for(const [y,r] of [[.07,.193],[.23,.206],[.39,.193]]) k.cyl(M.iron,r,r,.035,0,y,0,11); return k;},
  chest:()=>kit().box(M.plank,.48,.24,.32).add(M.darkwood,new THREE.CylinderGeometry(.16,.16,.48,10,1,false,0,Math.PI),0,.24,0,0,0,Math.PI/2).box(M.gold,.06,.42,.34,-.15,0,0).box(M.gold,.06,.42,.34,.15,0,0).box(M.gold,.08,.1,.04,0,.18,.17),
  fence:()=>{const k=kit(); for(const x of [-.46,0,.46]) k.box(M.darkwood,.09,.46,.09,x,0,0).cone(M.darkwood,.064,.09,x,.46,0,4,.78); for(const y of [.14,.32]) k.box(M.plank,1,.07,.045,0,y,0); return k;},
  rubble:v=>{const k=kit(); for(let i=0;i<7;i++) k.blob(i%3?M.stone:M.plaster,.12+.05*(i%3),.07+.03*(i%2),.12,Math.cos(i*2.3+v)*.28,.04,Math.sin(i*2.3+v)*.28,i+v,.2); for(let i=0;i<3;i++) k.box(M.darkwood,.5,.05,.07,Math.cos(i*2.1)*.1,.08+i*.03,Math.sin(i*2.1)*.1,0,i*1.1+v,.25); return k;},
  wall:()=>{const k=kit().box(M.stone,1.02,.52,.34); for(const x of [-.34,0,.34]) k.box(M.stone,.22,.15,.36,x,.52,0); return k;},
  obelisk:()=>kit().box(M.stone,.6,.14,.6).box(M.stone,.44,.12,.44,0,.14,0).cyl(M.rock,.11,.18,1.3,0,.26,0,4,0,.78,0).cone(M.gold,.11,.2,0,1.56,0,4,.78),
  column:()=>kit().box(M.stone,.46,.12,.46).cyl(M.plaster,.13,.15,1,0,.12,0,12).box(M.stone,.4,.11,.4,0,1.12,0).blob(M.leaf,.1,.07,.1,.14,.14,.14,2)
};
function keep(level){
  const k=kit(), h=.55+level*.2;
  k.box(M.stone,1.04,.14,1.04).box(M.stone,.6,h,.6,0,.14,0).box(M.darkwood,.22,.34,.05,0,.14,.31);
  k.box(M.window,.1,.14,.03,-.18,h-.1,.31).box(M.window,.1,.14,.03,.18,h-.1,.31);
  for(const x of [-.38,.38]) for(const z of [-.38,.38]){ const th=h+(z<0?.34:.12)+level*.05; k.cyl(M.stone,.15,.18,th,x,.14,z,9).cyl(M.stone,.19,.17,.08,x,.14+th,z,9);
    if(level>1) k.cone(ROOFS[level>2?2:0],.21,.36,x,.22+th,z,9).cyl(M.darkwood,.008,.008,.18,x,.56+th,z,4).box(M.red,.13,.08,.01,x+.07,.65+th,z); }
  k.box(M.stone,.66,.1,.66,0,.14+h,0); for(const x of [-.27,0,.27]) for(const z of [-.29,.29]) k.box(M.stone,.12,.11,.09,x,.24+h,z);
  if(level>2) k.cyl(M.stone,.16,.18,.4,0,.24+h,0,9).cone(ROOFS[1],.25,.55,0,.64+h,0,9).blob(M.gold,.06,.06,.06,0,1.24+h,0,1,0);
  return k.build();
}
// the dragon's mountain, which floats beyond the far edge of the table
export function mountain(){
  const k=kit();
  k.blob(M.rock,2.6,1.3,1.7,0,0,0,2,.16).cone(M.rock,2.1,3.6,-.3,.4,0,9).cone(M.rock,1.3,2.4,1.5,.3,.3,8).cone(M.rock,.9,1.7,-1.9,.3,.4,7);
  k.cone(M.white,.62,1.1,-.3,2.93,0,9).cone(M.white,.36,.68,1.5,2.04,.3,8).blob(M.iron,.5,.55,.3,.1,.85,1.45,1,.05);
  k.blob(M.gold,.12,.09,.12,.35,.55,1.6,2,0).blob(M.gold,.09,.07,.09,.05,.5,1.7,3,0);
  return k.build();
}
export function cloud(seed){ const k=kit(); k.blob(M.white,.7,.35,.45,0,0,0,seed,.08).blob(M.white,.45,.3,.35,.6,-.06,.05,seed+1,.08).blob(M.white,.4,.25,.3,-.6,-.08,0,seed+2,.08); const g=k.build(); g.children.forEach(m=>{m.castShadow=m.receiveShadow=false;}); return g; }
export const boulder=()=>cached('boulder',()=>kit().blob(M.rock,.32,.3,.32,0,0,0,4,.2).build());
const cache=new Map();
const cached=(key,make)=>{let g=cache.get(key); if(!g) cache.set(key,g=make()); return g.clone();};
export const TREE_KINDS=['oak','pine','autumn','palm','fat','tall'];
// o is the simulation's object, n its cell number (used to vary shapes a little)
export function scenery(o,n=0){
  const t=o.type, v=((n*7+(n>>3))%3+3)%3;
  if(TREE_KINDS.includes(t)) return cached(`${t}:${v}`,()=>tree(t,v));
  if(t==='house') return cached(`house:${o.have}:${o.color||0}`,()=>house(o,o.color));
  if(t==='keep') return cached(`keep:${o.level}`,()=>keep(o.level||1));
  if(t==='tower') return cached(`tower:${o.have}`,()=>tower(o));
  if(t==='sawmill') return cached(t,sawmill);
  if(t==='farm') return cached(t,farm);
  if(t==='bridge') return cached(t,bridge);
  return cached(`${t}:${v}`,()=>PROPS[t]?PROPS[t](v).build():new THREE.Group());
}
