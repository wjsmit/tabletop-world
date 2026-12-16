// Defend the realm: waves of monsters, a castle to protect, and powers thrown by hand.
import {Sim, MONSTERS, VILLAGERS, SOLID} from './sim.js?v=1797442504';

export const LAST_WAVE=10;
export const WAVES=[
  {goblin:4},{goblin:4,skeleton:3},{troll:1,goblin:4},{zombie:5,skeleton:4},{dragon:1,goblin:3},
  {yeti:2,goblin:5},{troll:2,skeleton:5},{wyvern:2,zombie:6},{troll:2,yeti:2,goblin:6},{dragon:2,troll:2,wyvern:1,skeleton:4}];
export const COST={boulder:12,lightning:22,rain:20,heal:30};
const P=Sim.prototype, G=14;

P.startBattle=function(){
  this.actors=this.actors.filter(a=>!MONSTERS[a.kind]); this.raids=false;
  let keep=this.findKeep();
  if(!keep){
    const cx=this.cols*.32, cy=this.rows*.5; let best=null,bd=1e9;
    this.cells.forEach((o,i)=>{const x=i%this.cols,y=(i/this.cols)|0; if(o||this.water[i]||x<1||y<1||x>=this.cols-1||y>=this.rows-1) return; const d=Math.hypot(x-cx,y-cy); if(d<bd){bd=d;best=[x,y];}});
    if(!best){best=[Math.floor(cx),Math.floor(cy)]; this.erase(...best); this.erase(...best);}
    this.place('keep',...best); keep=this.findKeep();
  }
  keep.o.level=1; keep.o.hp=keep.o.max=220; delete keep.o.burn;
  this.battle={wave:1,phase:'prepare',timer:30,queue:[],gap:0,mana:100,max:100,score:0};
  const near=(kind,n)=>{for(let i=0;i<n;i++){const a=this.spawn(kind,keep.x,keep.y); if(a) this.drop(a,keep.x,keep.y+1);}};
  near('guard',2); near('knight',1);
  this.emit('banner',{text:'Defend the castle!',sub:'The first attack comes in 30 seconds'});
};
P.endBattle=function(){ this.battle=null; this.actors=this.actors.filter(a=>!MONSTERS[a.kind]); this.shots=[]; this.each((o,x,y)=>{if(o.type==='keep') this.set(x,y,null);}); };
P.findKeep=function(){ const i=this.cells.findIndex(o=>o?.type==='keep'); return i<0?null:{o:this.cells[i],x:i%this.cols,y:(i/this.cols)|0}; };
P.launchWave=function(){
  const b=this.battle; if(!b||b.phase!=='prepare') return;
  b.queue=Object.entries(WAVES[b.wave-1]).flatMap(([k,n])=>Array(n).fill(k)); b.phase='fight'; b.gap=0;
  const boss=b.queue.includes('dragon');
  this.emit('banner',{text:boss?`Night ${b.wave}: DRAGON!`:`Night ${b.wave}`,sub:'Grab them and throw them!'}); this.emit('raid');
};
P.spend=function(what){
  const b=this.battle; if(!b) return true;
  if(b.mana<COST[what]){this.emit('nomana'); return false;} b.mana-=COST[what]; return true;
};
P.heal=function(){
  if(!this.spend('heal')) return;
  this.each((o,x,y)=>{ if(o.type==='keep'){o.hp=Math.min(o.max,o.hp+70); this.emit('built',{x,y});} delete o.burn; });
  for(const a of this.actors) if(VILLAGERS[a.kind]) a.hp=VILLAGERS[a.kind].hp||8;
};

// ---- things flying through the air ----
P.throwBoulder=function(x,y,h,vx,vy,vh){ (this.shots||(this.shots=[])).push({id:this.nextId++,x,y,h,vx,vy,vh,hit:new Set()}); };
P.fling=function(a,h,vx,vy,vh){ a.held=false; a.path=[]; a.job=null; a.state='thrown'; a.h=h; a.v=[vx,vy,vh]; };
P.blast=function(x,y,h,radius,power){
  for(const a of [...this.actors]){
    if(!MONSTERS[a.kind]||a.dead) continue;
    const ah=a.h??(MONSTERS[a.kind].fly?3.2:.5);
    if(Math.hypot(a.x-x,a.y-y,(ah-h)*.7)<radius) this.hurt(a,power);
  }
};
P.flyThrown=function(a,dt){
  a.v[2]-=G*dt; a.x+=a.v[0]*dt; a.y+=a.v[1]*dt; a.h+=a.v[2]*dt;
  if(a.h>0) return;
  const speed=Math.hypot(...a.v), x=Math.round(a.x), y=Math.round(a.y);
  delete a.h;
  if(!this.inside(x,y)){ this.emit('splash',{x:a.x,y:a.y}); this.emit('death',{x:a.x,y:a.y,kind:a.kind}); if(MONSTERS[a.kind]) this.score(a); else this.emit('spawn',{x:0,y:0}); if(MONSTERS[a.kind]) this.remove(a); else this.drop(a,x,y); return; }
  const wet=this.isWater(x,y)&&this.at(x,y)?.type!=='bridge';
  this.emit(wet?'splash':'thud',{x:a.x,y:a.y});
  const v=a.v; delete a.v;
  if(MONSTERS[a.kind]){
    if(speed>4||wet){ this.hurt(a,(speed>4?speed*2.2:0)+(wet?18:0)); this.blast(x,y,0,1.3,speed); }
    if(a.dead) return;
  }
  const hp=a.hp; this.drop(a,x,y); a.hp=hp;
};
P.flyShots=function(dt){
  for(let i=(this.shots?.length||0)-1;i>=0;i--){
    const s=this.shots[i]; s.vh-=G*dt; s.x+=s.vx*dt; s.y+=s.vy*dt; s.h+=s.vh*dt;
    // direct hits, including dragons in the air
    for(const a of [...this.actors]){ if(!MONSTERS[a.kind]||a.dead||s.hit.has(a.id)) continue; if(Math.hypot(a.x-s.x,a.y-s.y,((MONSTERS[a.kind].fly?3.2:.7)-s.h)*.7)<1){s.hit.add(a.id); this.hurt(a,16);} }
    if(s.h<=0||s.h>30){ this.emit(this.isWater(Math.round(s.x),Math.round(s.y))?'splash':'thud',{x:s.x,y:s.y}); this.blast(s.x,s.y,0,1.5,14); this.shots.splice(i,1); }
  }
};
P.score=function(a){ if(this.battle&&!a.scored){a.scored=true; this.battle.score+=Math.round(MONSTERS[a.kind].hp); this.battle.mana=Math.min(this.battle.max,this.battle.mana+4);} };

P.updateBattle=function(dt){
  this.flyShots(dt);
  // towers and the castle shoot by themselves
  this.each((o,x,y)=>{
    if(!(o.type==='keep'||(o.type==='tower'&&o.have>=o.need))) return;
    o.cool=(o.cool||0)-dt; if(o.cool>0) return;
    const t=this.nearest({x,y},this.monsters(),o.type==='keep'?4.5:5); if(!t) return;
    o.cool=o.type==='keep'?1.6/(o.level||1):1.3; this.emit('arrow',{x,y,tx:t.x,ty:t.y}); this.hurt(t,2);
  });
  const b=this.battle; if(!b) return;
  for(const a of this.actors) if(a.dead&&MONSTERS[a.kind]) this.score(a);
  if(b.phase==='won'||b.phase==='lost') return;
  b.mana=Math.min(b.max,b.mana+dt*3.5);
  const keep=this.findKeep();
  if(!keep){ b.phase='lost'; this.emit('banner',{text:'The castle has fallen',sub:`Night ${b.wave} · score ${b.score} · try again from the Battle tab`,long:true}); this.emit('defeat'); return; }
  if(b.phase==='prepare'){ b.timer-=dt; if(b.timer<=0) this.launchWave(); return; }
  b.gap-=dt;
  if(b.queue.length&&b.gap<=0){ const k=b.queue.shift(), a=this.spawn(k,...this.edge()); if(!a) b.queue.unshift(k); else a.hp=a.max=Math.round(a.hp*(1+.12*(b.wave-1))); b.gap=1.1; }
  if(!b.queue.length&&!this.monsters().length){
    if(b.wave>=LAST_WAVE){ b.phase='won'; this.emit('banner',{text:'VICTORY!',sub:`The realm is safe · score ${b.score}`,long:true}); this.emit('built',{x:keep.x,y:keep.y}); return; }
    b.wave++; b.phase='prepare'; b.timer=25; b.max+=8; b.mana=b.max;
    const level=b.wave>6?3:b.wave>3?2:1;
    if(level>keep.o.level){ keep.o.level=level; keep.o.max=220+(level-1)*90; this.emit('banner',{text:'Your castle grows!',sub:`A new knight joins · night ${b.wave} in 25 seconds`}); }
    else this.emit('banner',{text:'Attack beaten!',sub:`Night ${b.wave} in 25 seconds`});
    keep.o.hp=Math.min(keep.o.max,keep.o.hp+60);
    const a=this.spawn(level>keep.o.level?'knight':'guard',keep.x,keep.y); if(a) this.drop(a,keep.x,keep.y+1);
  }
};
