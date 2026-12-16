// Small hand-painted textures drawn in code, so every model shares one style.
import * as THREE from 'three';
let seed=11; export const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
function paint(base,draw){
  const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d'); g.fillStyle=base; g.fillRect(0,0,128,128); draw(g);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; return t;
}
// draw something, repeated across the edges so the texture tiles without seams
const tiled=(g,x,y,fn)=>{for(const dx of [-128,0,128]) for(const dy of [-128,0,128]) fn(x+dx,y+dy);};
const dabs=(g,n,colors,rx,ry,angle)=>{for(let i=0;i<n;i++){const x=rnd()*128,y=rnd()*128,col=colors[Math.floor(rnd()*colors.length)],a=angle??rnd()*3.14,s=.6+rnd()*.8;
  tiled(g,x,y,(px,py)=>{g.fillStyle=col;g.beginPath();g.ellipse(px,py,rx*s,ry*s,a,0,6.29);g.fill();});}};
const leaves=(base,light,dark)=>paint(base,g=>{dabs(g,140,[dark],9,5);dabs(g,170,[base,light],8,4.5);dabs(g,60,[light],5,2.5);});
const strokes=(g,n,colors,len,width,slant=.1)=>{g.lineWidth=width;g.lineCap='round';for(let i=0;i<n;i++){const x=rnd()*128,y=rnd()*128,l=len*(.5+rnd()),dx=(rnd()-.5)*slant*l,col=colors[Math.floor(rnd()*colors.length)];
  tiled(g,x,y,(px,py)=>{g.strokeStyle=col;g.beginPath();g.moveTo(px,py);g.lineTo(px+dx,py+l);g.stroke();});}};
const courses=(g,rows,perRow,colors,gap,round)=>{const h=128/rows,w=128/perRow; for(let r=0;r<rows;r++) for(let i=0;i<=perRow;i++){const x=i*w-(r%2)*w/2,y=r*h; g.fillStyle=colors[(i*7+r*3)%perRow%colors.length]; g.beginPath(); g.roundRect(x+gap/2,y+gap/2,w-gap,h-gap,round); g.fill();}};
export function makeTextures(){
  return {
    leaf:leaves('#4f9a3a','#85c24f','#2f6b2c'), autumn:leaves('#cf7b2a','#f0b43c','#97461f'), pine:leaves('#2f6d4a','#4e9a66','#1d4634'),
    bark:paint('#7a5232',g=>{strokes(g,160,['#5a3a22','#8f6540','#4a2f1c'],26,3.5);}),
    plank:paint('#a8743f',g=>{strokes(g,110,['#97652f','#bb8650','#8a5a2c'],34,2);g.fillStyle='#5f3d1f';for(let x=0;x<128;x+=32)g.fillRect(x,0,3,128);dabs(g,5,['#6d4522'],3,5,0);}),
    stone:paint('#6f7278',g=>{courses(g,5,4,['#a4a8ae','#93979e','#b3b5b8','#9c9a94'],5,9);dabs(g,90,['#ffffff22','#00000022'],3,2);}),
    plaster:paint('#ead9b0',g=>{dabs(g,500,['#dfcb9c','#f3e6c4','#e4d2a6'],5,3);}),
    ...Object.fromEntries([['red','#8f3426','#c44d36','#b0412d'],['blue','#23486f','#3b77ad','#2f6495'],['purple','#4d2b63','#8550a3','#73428f'],['green','#2a5a38','#48975c','#3a7f4c']].map(([n,edge,a,b])=>
      ['roof_'+n,paint(edge,g=>{courses(g,7,7,[a,b,a],2,7);g.fillStyle='#00000030';for(let y=0;y<128;y+=128/7)g.fillRect(0,y,128,3);})])),
    straw:paint('#d8b24c',g=>{strokes(g,260,['#f0d273','#b98f32','#e3c15c'],20,2,.5);}),
    canvas:paint('#c8503c',g=>{g.fillStyle='#eadfc4';for(let x=0;x<128;x+=32)g.fillRect(x,0,14,128);strokes(g,120,['#00000018','#ffffff18'],14,1.5);}),
    rock:paint('#8d9096',g=>{dabs(g,220,['#7b7e85','#a3a6ab','#989089'],8,5);strokes(g,14,['#5f6268'],22,1.5,1.5);}),
    grass:paint('#6fae46',g=>{dabs(g,120,['#66a23f','#7cbb4f','#77b24a'],13,9);strokes(g,420,['#568f35','#8ccb58','#669f3f','#a0d466'],6,1.6,.7);dabs(g,9,['#f4ee9a','#ffffff'],1.3,1.3);}),
    soil:paint('#7b5231',g=>{dabs(g,260,['#674228','#8d6440','#5a3921'],5,3.5);}),
    sand:paint('#d9c489',g=>{dabs(g,400,['#c7b074','#e8d6a0','#b9a46c'],2.5,2);}),
    water:paint('#3b8fd4',g=>{dabs(g,40,['#3486c9','#45a0e0'],18,7,0);g.strokeStyle='#bfe6ff';g.lineWidth=2.5;g.lineCap='round';for(let i=0;i<22;i++){const x=rnd()*128,y=rnd()*128;tiled(g,x,y,(px,py)=>{g.beginPath();g.moveTo(px,py);g.quadraticCurveTo(px+8,py-5,px+17,py);g.stroke();});}})
  };
}
