// The control panel: a flat canvas you point at.
import * as THREE from 'three';
const TABS={
  Battle:[['!start','⚔ Start battle'],['!wave','🌙 Attack now'],['!heal','💚 Heal (30)'],['!end','🏳 End battle'],['!fightback','🎯 Attack me: ON'],['wall','🧱 Wall'],['tower','🗼 Archer tower'],['+guard','🛡 Guard'],['+knight','⚔ Knight']],
  Nature:[['oak','🌳 Oak'],['pine','🌲 Pine'],['autumn','🍂 Autumn'],['palm','🌴 Palm'],['fat','🌳 Round'],['tall','🌲 Tall pine'],['bush','🌿 Bush'],['flower','🌺 Flower'],['mushroom','🍄 Mushroom'],['cactus','🌵 Cactus'],['rock','🪨 Rock'],['log','🪵 Log'],['water','💧 River (drag)']],
  Village:[['house','🏠 House site'],['sawmill','🪚 Woodshop'],['farm','🌾 Farm'],['tower','🗼 Tower site'],['bridge','🌉 Bridge'],['fence','🚧 Fence'],['tent','⛺ Tent'],['campfire','🔥 Campfire'],['barrel','🛢 Barrel'],['chest','🧰 Chest'],['obelisk','🗿 Obelisk'],['column','🏛 Column']],
  People:[['+woodcutter','🪓 Woodcutter'],['+builder','🔨 Builder'],['+farmer','👩‍🌾 Farmer'],['+guard','🛡 Guard'],['+knight','⚔ Knight'],['+king','👑 King']],
  Animals:[['+deer','🦌 Deer'],['+stag','🦌 Stag'],['+fox','🦊 Fox'],['+wolf','🐺 Wolf'],['+dog','🐕 Dog'],['+husky','🐕 Husky'],['+cat','🐈 Cat'],['+frog','🐸 Frog'],['+bee','🐝 Bee'],['+fish','🐟 Fish (water)'],['+crab','🦀 Crab']],
  Monsters:[['+troll','👹 Troll'],['+yeti','❄ Yeti'],['+goblin','👺 Goblin'],['+skeleton','💀 Skeleton'],['+zombie','🧟 Zombie'],['+dragon','🐉 Dragon'],['+wyvern','🐲 Wyvern'],['!raids','⚔ Raids']],
  World:[['!move','📐 Move to table'],['!speed','⏩ Speed'],['!pause','⏸ Pause'],['!auto','🏗 Auto-build'],['!sound','🔊 Sound'],['!shrink','🔍 Shrink me'],['!grass','🟩 Grass'],['!shadows','🌓 Shadows'],['!new','🌍 New village'],['!empty','⬜ Empty land']]
};
const POWERS=[['hand','✋ Grab'],['boulder','🪨 Boulder'],['lightning','⚡ Zap'],['!rain','🌧 Rain'],['turn','🔄 Turn'],['erase','❌ Delete']];
export class Menu {
  constructor(){
    this.tab='Battle'; this.tool='hand'; this.status=''; this.labels={};
    this.canvas=document.createElement('canvas'); this.canvas.width=1024; this.canvas.height=640;
    this.tex=new THREE.CanvasTexture(this.canvas); this.tex.colorSpace=THREE.SRGBColorSpace; this.tex.anisotropy=4;
    this.mesh=new THREE.Mesh(new THREE.PlaneGeometry(.56,.35),new THREE.MeshBasicMaterial({map:this.tex})); this.draw();
  }
  buttons(){
    const out=Object.keys(TABS).map((t,i)=>({id:'tab:'+t,label:t,x:8+i*145,y:8,w:139,h:74,on:t===this.tab}));
    TABS[this.tab].forEach(([id,label],i)=>out.push({id,label:this.labels[id]||label,x:8+(i%4)*254,y:96+Math.floor(i/4)*98,w:246,h:90,on:id===this.tool}));
    POWERS.forEach(([id,label],i)=>out.push({id,label,x:8+i*169,y:500,w:163,h:84,on:id===this.tool,power:true}));
    return out;
  }
  draw(){
    const g=this.canvas.getContext('2d'); g.fillStyle='#14202e'; g.fillRect(0,0,1024,640); g.textAlign='center'; g.textBaseline='middle';
    for(const b of this.buttons()){g.fillStyle=b.on?'#ffd54a':b.power?'#4a3b63':'#2d4a66'; g.beginPath(); g.roundRect(b.x,b.y,b.w,b.h,14); g.fill(); g.fillStyle=b.on?'#000':'#fff'; g.font=`${b.id.startsWith('tab:')?25:28}px sans-serif`; g.fillText(b.label,b.x+b.w/2,b.y+b.h/2,b.w-12);}
    g.fillStyle='#bfe3ff'; g.font='28px sans-serif'; g.fillText(this.status,512,615,1000); this.tex.needsUpdate=true;
  }
  setStatus(s){if(s!==this.status){this.status=s; this.draw();}}
  press(uv){ // returns the id of the button under a hit
    const x=uv.x*1024, y=(1-uv.y)*640, b=this.buttons().find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h); if(!b) return null;
    if(b.id.startsWith('tab:')) this.tab=b.id.slice(4); else if(!b.id.startsWith('!')) this.tool=b.id;
    this.draw(); return b.id;
  }
}
