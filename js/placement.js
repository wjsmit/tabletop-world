// Fit the board to a real surface.
import * as THREE from 'three';
const UP=new THREE.Vector3(0,1,0);
// three touches: near-left corner, near-right corner, anywhere on the far edge
export function fromCorners(a,b,c){
  const right=b.clone().sub(a).setY(0), width=right.length(); if(width<.25) return null; right.normalize();
  const back=new THREE.Vector3().crossVectors(right,UP); // towards the viewer
  let depth=-c.clone().sub(a).dot(back); if(depth<0){back.negate(); depth=-depth;} if(depth<.15) return null;
  const y=(a.y+b.y+c.y)/3;
  const center=a.clone().addScaledVector(right,width/2).addScaledVector(back,-depth/2).setY(y);
  return {center,width,depth,yaw:Math.atan2(back.x,back.z)};
}
// a detected plane: polygon points in the plane's own x/z, plus its pose matrix
export function fromPlane(polygon,matrix,viewer){
  const xs=polygon.map(p=>p.x), zs=polygon.map(p=>p.z);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const center=new THREE.Vector3((minX+maxX)/2,0,(minZ+maxZ)/2).applyMatrix4(matrix);
  const ax=new THREE.Vector3(1,0,0).transformDirection(matrix).setY(0).normalize(), az=new THREE.Vector3(0,0,1).transformDirection(matrix).setY(0).normalize();
  const sx=maxX-minX, sz=maxZ-minZ, to=viewer.clone().sub(center).setY(0);
  // face the side the player is standing at
  const sides=[[az,sx,sz],[az.clone().negate(),sx,sz],[ax,sz,sx],[ax.clone().negate(),sz,sx]];
  const reach=s=>to.dot(s[0])-s[2]/2;
  const [dir,width,depth]=sides.sort((p,q)=>reach(q)-reach(p))[0];
  return {center,width,depth,yaw:Math.atan2(dir.x,dir.z)};
}
export function gridFor(width,depth){
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  return [clamp(Math.round(width/.05),14,30),clamp(Math.round(depth/.05),10,22)];
}
