// Pure game simulation: no graphics, so it can be tested on its own. Units are grid cells.
export const TREES = ['oak','pine','autumn','palm','fat','tall'];
export const SOLID = new Set([...TREES,'rock','house','sawmill','tower','fence','tent','chest','barrel','obelisk','column','cactus','campfire','keep','wall']);
const BUILDINGS = new Set(['house','sawmill','tower','tent','farm','bridge','fence','barrel','chest','keep','wall']);
export const VILLAGERS = {woodcutter:{speed:1.3}, builder:{speed:1.3}, farmer:{speed:1.1}, guard:{speed:1.5,hp:14,dmg:3}, knight:{speed:1.5,hp:18,dmg:4}, king:{speed:.7}};
export const ANIMALS = {deer:{speed:1.1,prey:true}, stag:{speed:1.1,prey:true}, fox:{speed:1.4}, wolf:{speed:1.6,hunter:true}, dog:{speed:1.6}, husky:{speed:1.6}, cat:{speed:1}, frog:{speed:.7}, bee:{speed:1,fly:true}, fish:{speed:.8,swim:true}, crab:{speed:.6}};
export const MONSTERS = {troll:{speed:.6,hp:40,dmg:6}, yeti:{speed:.7,hp:34,dmg:5}, goblin:{speed:1.4,hp:8,dmg:2}, skeleton:{speed:.9,hp:10,dmg:2}, zombie:{speed:.5,hp:14,dmg:2}, dragon:{speed:2.2,hp:60,fly:true}, wyvern:{speed:2.6,hp:35,fly:true}};
export const DAY = 240;
// what monsters will smash: anything standing except bridges, rubble, stumps, rocks and empty building sites
const SPARE = new Set(['bridge','rubble','stump','rock']);
export const smashable = o => !!o && !SPARE.has(o.type) && !(o.need&&o.have===0);
const HP = {oak:6,pine:6,autumn:6,palm:6,fat:7,tall:7,farm:5,keep:220, wall:45, house:30, sawmill:40, tower:45, tent:12, farm:8, bridge:20, fence:10};
const HOUSE_PLANKS = 4, TOWER_PLANKS = 6, MAX_ACTORS = 40;

export class Sim {
  constructor(cols=20, rows=14, rand=Math.random) {
    this.cols=cols; this.rows=rows; this.rand=rand;
    this.water=new Array(cols*rows).fill(0); this.cells=new Array(cols*rows).fill(null);
    this.actors=[]; this.stock={logs:0,planks:2,food:0}; this.time=DAY*.2; this.nextId=1;
    this.raids=false; this.autoBuild=true; this.raidIn=90; this.rain=0; this.events=[];
  }
  emit(type,data={}) { this.events.push({type,...data}); }
  inside(x,y) { return x>=0&&y>=0&&x<this.cols&&y<this.rows; }
  at(x,y) { return this.inside(x,y)?this.cells[y*this.cols+x]:null; }
  isWater(x,y) { return this.inside(x,y)&&!!this.water[y*this.cols+x]; }
  set(x,y,obj) { this.cells[y*this.cols+x]=obj; this.dirty=true; }
  each(fn) { this.cells.forEach((o,i)=>o&&fn(o,i%this.cols,(i/this.cols)|0)); }
  get night() { const t=(this.time%DAY)/DAY; return t>.72||t<.04; }
  villagers() { return this.actors.filter(a=>VILLAGERS[a.kind]); }
  monsters() { return this.actors.filter(a=>MONSTERS[a.kind]); }

  // ---- player actions ----
  place(type,x,y) {
    if(!this.inside(x,y)) return false;
    const i=y*this.cols+x;
    if(type==='water') { if(this.cells[i]) return false; this.water[i]=1; this.dirty=true; return true; }
    if(type==='bridge') { if(!this.water[i]||this.cells[i]) return false; }
    else if(this.water[i]||this.cells[i]) return false;
    const o={type,hp:HP[type]||6};
    if(type==='keep') { o.level=1; o.max=o.hp; }
    if(TREES.includes(type)) o.grow=1;
    if(type==='house') { o.need=HOUSE_PLANKS; o.have=0; o.color=Math.floor(this.rand()*4); }
    if(type==='tower') { o.need=TOWER_PLANKS; o.have=0; }
    if(type==='farm') o.grow=0;
    this.set(x,y,o); this.emit('place',{x,y}); return true;
  }
  erase(x,y) {
    if(!this.inside(x,y)) return false;
    const i=y*this.cols+x;
    if(this.cells[i]) { this.cells[i]=null; }
    else if(this.water[i]) this.water[i]=0;
    else return false;
    this.dirty=true; this.emit('poof',{x,y}); return true;
  }
  spawn(kind,x,y) {
    if(this.actors.length>=MAX_ACTORS) return null;
    const spec=VILLAGERS[kind]||ANIMALS[kind]||MONSTERS[kind]; if(!spec) return null;
    if(spec.swim&&!this.isWater(Math.round(x),Math.round(y))) return null;
    const a={id:this.nextId++,kind,x,y,hp:spec.hp||8,state:'idle',t:0,path:[],carry:null,life:0,heading:0};
    this.actors.push(a); this.dirty=true; this.emit('spawn',{x,y,kind}); return a;
  }
  remove(a) { const i=this.actors.indexOf(a); if(i>=0) this.actors.splice(i,1); this.dirty=true; }
  lightning(x,y) {
    this.emit('lightning',{x,y});
    for(const a of [...this.actors]) if(MONSTERS[a.kind]&&Math.hypot(a.x-x,a.y-y)<1.5) this.hurt(a,25);
    const o=this.at(x,y); if(o&&(TREES.includes(o.type)||BUILDINGS.has(o.type))) this.ignite(o);
  }
  makeRain() { this.rain=20; this.emit('rain'); }
  ignite(o) { if(o.type==='keep') { o.hp-=18; if(o.hp<=0) { const i=this.cells.indexOf(o); this.cells[i]=null; this.emit('collapse',{x:i%this.cols,y:(i/this.cols)|0}); } return; } if(!o.burn&&o.type!=='bridge') { o.burn=12; this.dirty=true; } }
  hurt(a,n) {
    a.hp-=n; this.emit('hit',{x:a.x,y:a.y});
    if(a.hp<=0&&!a.dead) { a.dead=true; a.state='dead'; a.t=1.5; a.path=[]; a.carry=null; this.emit('death',{x:a.x,y:a.y,kind:a.kind}); }
  }
  damage(x,y,n) {
    const o=this.at(x,y); if(!o) return;
    o.hp-=n; this.emit('chips',{x,y});
    if(o.hp<=0) this.wreck(o,x,y);
  }
  wreck(o,x,y) {
    if(TREES.includes(o.type)) { this.set(x,y,{type:'stump',hp:4,regrow:45,was:o.type}); this.emit('fell',{x,y,tree:o.type}); return; }
    this.emit('collapse',{x,y,big:o.type==='house'||o.type==='tower'||o.type==='sawmill'||o.type==='keep'});
    // villagers rebuild houses and towers on the ruins later
    this.set(x,y,o.type==='keep'?null:{type:'rubble',hp:99,regrow:o.need?40:25,was:o.need?o.type:null,color:o.color});
  }

  // ---- movement ----
  blocked(x,y,a) {
    if(!this.inside(x,y)) return true;
    const i=y*this.cols+x, o=this.cells[i];
    // attackers wade rivers and push through woods; only buildings and walls stop them
    if(a&&MONSTERS[a.kind]&&this.battle) return !!o&&o.type!=='bridge'&&BUILDINGS.has(o.type);
    if(a&&ANIMALS[a.kind]?.swim) return !this.water[i];
    if(this.water[i]) return !(o&&o.type==='bridge');
    return !!o&&SOLID.has(o.type);
  }
  // breadth-first search to the nearest cell that satisfies goal()
  search(a,goal,max=2000) {
    const sx=Math.round(a.x), sy=Math.round(a.y), start=sy*this.cols+sx, prev=new Map([[start,-1]]), q=[start];
    for(let h=0;h<q.length&&h<max;h++) {
      const i=q[h], x=i%this.cols, y=(i/this.cols)|0;
      if(goal(x,y)) { const path=[]; for(let c=i;c!==start;c=prev.get(c)) path.unshift([c%this.cols,(c/this.cols)|0]); return {path,x,y}; }
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx=x+dx, ny=y+dy, n=ny*this.cols+nx;
        if(!prev.has(n)&&!this.blocked(nx,ny,a)) { prev.set(n,i); q.push(n); }
      }
    }
    return null;
  }
  // path to a cell next to an object that matches
  seek(a,match) {
    let target=null;
    const r=this.search(a,(x,y)=>[[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>{ const o=this.at(x+dx,y+dy); if(o&&match(o,x+dx,y+dy)) { target={x:x+dx,y:y+dy,o}; return true; } return false; }));
    if(!r) return null;
    a.path=r.path; return target;
  }
  wander(a,r=4) {
    const tx=Math.round(a.x+(this.rand()*2-1)*r), ty=Math.round(a.y+(this.rand()*2-1)*r);
    const res=this.search(a,(x,y)=>x===tx&&y===ty,200); if(res) a.path=res.path;
  }
  step(a,dt,speed) {
    if(!a.path.length) return true;
    const [tx,ty]=a.path[0];
    if(this.blocked(tx,ty,a)&&a.path.length>1) { a.path=[]; a.state='idle'; return true; }
    const dx=tx-a.x, dy=ty-a.y, d=Math.hypot(dx,dy), s=speed*dt;
    if(d>0) a.heading=Math.atan2(dx,dy);
    if(d<=s) { a.x=tx; a.y=ty; a.path.shift(); } else { a.x+=dx/d*s; a.y+=dy/d*s; }
    return !a.path.length;
  }
  face(a,x,y) { a.heading=Math.atan2(x-a.x,y-a.y); }
  nearest(a,list,range=99) {
    let best=null, bd=range;
    for(const b of list) { const d=Math.hypot(a.x-b.x,a.y-b.y); if(b!==a&&!b.dead&&d<bd) { best=b; bd=d; } }
    return best;
  }

  // ---- behaviour ----
  villager(a,dt) {
    const spec=VILLAGERS[a.kind];
    const threat=this.nearest(a,this.monsters(),a.kind==='guard'||a.kind==='knight'?14:3.5);
    if(a.kind==='guard'||a.kind==='knight') {
      if(threat) {
        const fly=MONSTERS[threat.kind].fly, d=Math.hypot(a.x-threat.x,a.y-threat.y);
        if(d<(fly?6:1.3)) { a.path=[]; a.state='fight'; this.face(a,threat.x,threat.y); a.t-=dt; if(a.t<=0) { a.t=1; if(fly) this.emit('arrow',{x:a.x,y:a.y,tx:threat.x,ty:threat.y}); this.hurt(threat,spec.dmg); } return; }
        a.state='walk';
        if(!a.path.length||this.rand()<dt) { const r=this.search(a,(x,y)=>Math.hypot(x-threat.x,y-threat.y)<(fly?5:1.2)); if(r) a.path=r.path; }
        this.step(a,dt,spec.speed); return;
      }
    } else if(threat&&!MONSTERS[threat.kind].fly&&a.state!=='flee') {
      a.state='flee'; a.carry=null; a.job=null;
      const r=this.search(a,(x,y)=>Math.hypot(x-threat.x,y-threat.y)>6,300); if(r) a.path=r.path;
    }
    if(a.state==='flee') { if(this.step(a,dt,spec.speed*1.4)) a.state='idle'; return; }
    if(this.night&&spec.speed&&a.kind!=='guard'&&a.kind!=='knight') {
      if(a.state==='sleep') return;
      if(a.state!=='gohome') { a.state='gohome'; a.job=null; if(!this.seek(a,o=>(o.type==='house'&&o.have>=o.need)||o.type==='tent'||o.type==='campfire')) a.path=[]; }
      if(this.step(a,dt,spec.speed)) a.state='sleep';
      return;
    }
    if(a.state==='sleep'||a.state==='gohome') a.state='idle';
    if(a.state==='walk') { if(this.step(a,dt,spec.speed)) a.state=a.job?'work':'idle'; return; }
    if(a.state==='work') return this.work(a,dt);
    a.t-=dt; if(a.t>0) return;
    this.think(a);
  }
  go(a,job,match) {
    const target=this.seek(a,match); if(!target) return false;
    a.job={name:job,x:target.x,y:target.y,o:target.o}; a.state='walk'; a.t=job==='chop'?4:job==='saw'?3:job==='build'?2.5:2;
    return true;
  }
  think(a) {
    const mill=o=>o.type==='sawmill', site=o=>(o.type==='house'||o.type==='tower')&&o.have<o.need;
    if(a.carry==='log'&&this.go(a,'saw',mill)) return;
    if(a.carry==='plank'&&this.go(a,'build',site)) return;
    if(a.kind==='woodcutter'&&!a.carry&&this.stock.planks<20&&this.go(a,'chop',o=>TREES.includes(o.type)&&o.grow>=1&&!o.burn)) return;
    if(a.kind==='builder') {
      let sites=0; this.each(o=>{ if(site(o)) sites++; });
      if(!sites&&this.autoBuild&&this.stock.planks>=HOUSE_PLANKS) this.plan(a);
      if(this.stock.planks>0&&this.go(a,'fetch',mill)) return;
    }
    if(a.kind==='farmer'&&this.go(a,'harvest',o=>o.type==='farm'&&o.grow>=1)) return;
    a.job=null; this.wander(a); a.state='walk'; a.t=1+this.rand()*3;
  }
  // the village picks a spot for a new house beside an existing one
  plan(a) {
    let houses=0; this.each(o=>{ if(o.type==='house') houses++; });
    if(houses>=10) return;
    const free=(x,y)=>this.inside(x,y)&&!this.at(x,y)&&!this.isWater(x,y)&&![[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>this.at(x+dx,y+dy));
    const r=this.search(a,(x,y)=>free(x,y)&&(x!==Math.round(a.x)||y!==Math.round(a.y))&&[[2,0],[-2,0],[0,2],[0,-2]].some(([dx,dy])=>['house','sawmill'].includes(this.at(x+dx,y+dy)?.type)));
    if(r) this.place('house',r.x,r.y);
  }
  work(a,dt) {
    const j=a.job; if(!j||this.at(j.x,j.y)!==j.o) { a.job=null; a.state='idle'; a.t=0; return; }
    this.face(a,j.x,j.y); a.t-=dt;
    if((j.name==='chop'||j.name==='build'||j.name==='saw')&&Math.floor(a.t*2)!==Math.floor((a.t+dt)*2)) this.emit(j.name,{x:j.x,y:j.y});
    if(a.t>0) return;
    const o=j.o;
    if(j.name==='chop') { this.set(j.x,j.y,{type:'stump',hp:4,regrow:35,was:o.type}); this.emit('fell',{x:j.x,y:j.y,tree:o.type}); a.carry='log'; }
    if(j.name==='saw'&&a.carry==='log') { a.carry=null; this.stock.planks+=2; this.emit('planks',{x:j.x,y:j.y}); }
    if(j.name==='fetch'&&this.stock.planks>0) { this.stock.planks--; a.carry='plank'; }
    if(j.name==='build'&&a.carry==='plank'&&o.have<o.need) {
      a.carry=null; o.have++; o.hp=HP[o.type]; this.dirty=true;
      if(o.have>=o.need) { this.emit('built',{x:j.x,y:j.y,what:o.type}); if(o.type==='house'&&this.villagers().length<14) { const kinds=['woodcutter','farmer','guard','builder','woodcutter','knight']; this.spawn(kinds[this.villagers().length%kinds.length],a.x,a.y); } }
    }
    if(j.name==='harvest'&&o.grow>=1) { o.grow=0; this.stock.food+=3; this.dirty=true; this.emit('harvest',{x:j.x,y:j.y}); }
    a.job=null; a.state='idle'; a.t=.3;
  }
  animal(a,dt) {
    const spec=ANIMALS[a.kind];
    if(spec.fly) { a.t-=dt; if(a.t<=0) { a.t=2+this.rand()*3; a.path=[[Math.floor(this.rand()*this.cols),Math.floor(this.rand()*this.rows)]]; } this.flyStep(a,dt,spec.speed); a.state='walk'; return; }
    if(spec.prey) {
      const wolf=this.nearest(a,this.actors.filter(b=>b.kind==='wolf'||MONSTERS[b.kind]),3);
      if(wolf&&a.state!=='flee') { const r=this.search(a,(x,y)=>Math.hypot(x-wolf.x,y-wolf.y)>5,300); if(r) { a.path=r.path; a.state='flee'; } }
    }
    if(spec.hunter) { const prey=this.nearest(a,this.actors.filter(b=>ANIMALS[b.kind]?.prey),4); if(prey&&this.rand()<dt) { const r=this.search(a,(x,y)=>Math.hypot(x-prey.x,y-prey.y)<1.2,200); if(r) { a.path=r.path; a.state='walk'; } } }
    if(a.kind==='dog'||a.kind==='husky') { const pal=this.nearest(a,this.villagers()); if(pal&&Math.hypot(pal.x-a.x,pal.y-a.y)>2.5&&this.rand()<dt) { const r=this.search(a,(x,y)=>Math.hypot(x-pal.x,y-pal.y)<1.5,300); if(r) { a.path=r.path; a.state='walk'; } } }
    if(a.state==='walk'||a.state==='flee') { if(this.step(a,dt,spec.speed*(a.state==='flee'?1.5:1))) { a.state='idle'; a.t=1+this.rand()*4; } return; }
    a.t-=dt; if(a.t<=0) { this.wander(a); a.state='walk'; }
  }
  flyStep(a,dt,speed) {
    if(!a.path.length) return true;
    const [tx,ty]=a.path[0], dx=tx-a.x, dy=ty-a.y, d=Math.hypot(dx,dy), s=speed*dt;
    if(d>.01) a.heading=Math.atan2(dx,dy);
    if(d<=s) { a.x=tx; a.y=ty; a.path=[]; return true; }
    a.x+=dx/d*s; a.y+=dy/d*s; return false;
  }
  monster(a,dt) {
    const spec=MONSTERS[a.kind]; a.life+=dt;
    const war=this.battle?.phase==='fight', leaving=!war&&a.life>(spec.fly?45:90);
    if(spec.fly) {
      if(leaving) { a.state='walk'; if(!a.path.length) a.path=[[a.x<this.cols/2?-8:this.cols+8,a.y]]; if(this.flyStep(a,dt,spec.speed)) this.remove(a); return; }
      if(!a.path.length) {
        const targets=[]; this.each((o,x,y)=>{ if((o.type==='house'||o.type==='sawmill'||o.type==='tent'||o.type==='tower'||o.type==='farm'||TREES.includes(o.type))&&!o.burn) targets.push([x,y]); });
        const keep=war&&this.findKeep(); if(keep) for(let i=0;i<targets.length/3+1;i++) targets.push([keep.x,keep.y]);
        a.aim=targets.length&&this.rand()<(war?.9:.7)?targets[Math.floor(this.rand()*targets.length)]:null;
        a.path=[a.aim||[this.rand()*this.cols,this.rand()*this.rows]];
      }
      a.state='walk';
      if(this.flyStep(a,dt,spec.speed)&&a.aim) { const [x,y]=a.aim, o=this.at(x,y); this.emit('fire',{x:a.x,y:a.y,tx:x,ty:y,id:a.id}); if(o) this.ignite(o); for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const n=this.at(x+dx,y+dy); if(n&&this.rand()<.35&&smashable(n)) this.ignite(n); } a.aim=null; }
      return;
    }
    if(leaving) { this.emit('poof',{x:a.x,y:a.y}); this.remove(a); return; }
    const foe=this.nearest(a,this.villagers().filter(v=>v.state!=='sleep'),1.3);
    a.t-=dt;
    if(foe) { a.path=[]; a.state='fight'; this.face(a,foe.x,foe.y); if(a.t<=0) { a.t=1.5; if(foe.kind==='guard'||foe.kind==='knight') this.hurt(foe,spec.dmg); else this.hurt(foe,1); } return; }
    if(a.path.length) { a.state='walk'; this.step(a,dt,spec.speed*(war&&this.isWater(Math.round(a.x),Math.round(a.y))?.5:1)); return; }
    const x=Math.round(a.x), y=Math.round(a.y);
    const around=[[0,0],[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>[x+dx,y+dy]).filter(([nx,ny])=>smashable(this.at(nx,ny)));
    // in a battle they head for the castle but flatten anything in reach on the way
    const next=around.find(([nx,ny])=>this.at(nx,ny).type==='keep')||around.find(([nx,ny])=>BUILDINGS.has(this.at(nx,ny).type))||(this.rand()<.6||!war?around[0]:null);
    if(next) { a.state='fight'; this.face(a,...next); if(a.t<=0) { a.t=1.5; const o=this.at(...next); this.damage(...next,spec.dmg*(war&&o.type==='keep'?2.5:1));
      if(spec.hp>=30) { this.emit('stomp',{x:a.x,y:a.y}); for(const [dx,dy] of [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]]) if(smashable(this.at(x+dx,y+dy))&&this.at(x+dx,y+dy).type!=='keep') this.damage(x+dx,y+dy,spec.dmg*.5); } } return; }
    if(!(war&&this.seek(a,o=>o.type==='keep'))&&!this.seek(a,o=>BUILDINGS.has(o.type)&&o.type!=='bridge'&&!(o.need&&o.have===0))&&!this.seek(a,smashable)) this.wander(a);
    a.state=a.path.length?'walk':'idle';
  }
  edge(a) {
    for(let n=0;n<40;n++) {
      const side=Math.floor(this.rand()*4), x=side<2?Math.floor(this.rand()*this.cols):side===2?0:this.cols-1, y=side<2?(side?this.rows-1:0):Math.floor(this.rand()*this.rows);
      if(!this.blocked(x,y,a)) return [x,y];
    }
    return [0,0];
  }
  raid() {
    const kinds=['goblin','goblin','skeleton','troll','yeti','dragon','wyvern','zombie'];
    const k=kinds[Math.floor(this.rand()*kinds.length)], n=k==='goblin'||k==='skeleton'?3:1;
    for(let i=0;i<n;i++) this.spawn(k,...this.edge());
    this.emit('raid',{kind:k});
  }

  update(dt) {
    this.time+=dt; this.rain=Math.max(0,this.rain-dt);
    if(this.raids) { this.raidIn-=dt; if(this.raidIn<=0) { this.raidIn=80+this.rand()*80; if(!this.monsters().length) this.raid(); } }
    const boost=this.rain?3:1;
    // newcomers move in if the village has nearly died out and it is calm
    if(this.villagers().length<3&&!this.monsters().length&&this.rand()<dt/20) { let home=null; this.each((o,x,y)=>{ if(o.type==='house'&&o.have>=o.need) home=[x,y]; }); if(home) { const a=this.spawn(this.rand()<.5?'woodcutter':'builder',...home); if(a) this.drop(a,...home); } }
    this.each((o,x,y)=>{
      if(o.burn) {
        if(this.rain) { delete o.burn; this.dirty=true; return; }
        o.burn-=dt;
        if(this.rand()<dt*.05) { const n=this.at(x+(this.rand()<.5?1:-1),y); if(n&&TREES.includes(n.type)) this.ignite(n); }
        if(o.burn<=0) { delete o.burn; this.wreck(o,x,y); }
        return;
      }
      if(o.type==='rubble'&&(o.regrow-=dt)<=0) { this.set(x,y,null); if(o.was) { this.place(o.was,x,y); const n=this.at(x,y); if(n&&o.color!==undefined) n.color=o.color; } return; }
      if(o.type==='stump'&&(o.regrow-=dt*boost)<=0) this.set(x,y,{type:o.was,hp:6,grow:.2});
      else if(TREES.includes(o.type)&&o.grow<1) o.grow=Math.min(1,o.grow+dt*boost/50);
      else if(o.type==='farm'&&o.grow<1) o.grow=Math.min(1,o.grow+dt*boost/40);
    });
    for(const a of [...this.actors]) {
      if(a.held) continue;
      if(a.state==='thrown') { this.flyThrown(a,dt); continue; }
      if(a.dead) { a.t-=dt; if(a.t<=0) this.remove(a); continue; }
      if(VILLAGERS[a.kind]) this.villager(a,dt); else if(ANIMALS[a.kind]) this.animal(a,dt); else this.monster(a,dt);
    }
    this.updateBattle?.(dt);
  }
  drop(a,x,y) {
    delete a.h; a.held=false; a.path=[]; a.job=null; a.state='idle'; a.t=.5;
    a.x=Math.max(0,Math.min(this.cols-1,Math.round(x))); a.y=Math.max(0,Math.min(this.rows-1,Math.round(y)));
    const spec=VILLAGERS[a.kind]||ANIMALS[a.kind]||MONSTERS[a.kind];
    if(!spec.fly&&this.blocked(a.x,a.y,a)) {
      let best=null,bd=1e9;
      for(let cy=0;cy<this.rows;cy++) for(let cx=0;cx<this.cols;cx++) if(!this.blocked(cx,cy,a)) { const d=Math.hypot(cx-a.x,cy-a.y); if(d<bd) { bd=d; best=[cx,cy]; } }
      if(best) [a.x,a.y]=best;
    }
  }

  // a ready-made starting village with a river
  starter() {
    const W=this.cols,H=this.rows, rx=Math.floor(W*.68);
    for(let y=0;y<H;y++) { const x=rx+Math.round(Math.sin(y*.55)*1.3); this.place('water',x,y); this.place('water',x+1,y); }
    const by=Math.floor(H/2), bx=rx+Math.round(Math.sin(by*.55)*1.3);
    this.place('bridge',bx,by); this.place('bridge',bx+1,by);
    const cx=Math.floor(W*.32), cy=Math.floor(H*.5);
    const put=(t,x,y)=>this.place(t,x,y);
    for(const [t,dx,dy] of [['house',-2,-2],['house',2,-2],['sawmill',0,2],['campfire',0,0],['farm',-3,2],['farm',-4,2],['farm',-3,3],['farm',-4,3],['barrel',1,3],['tent',-3,0]]) put(t,cx+dx,cy+dy);
    this.each(o=>{ if(o.type==='house') o.have=o.need; });
    let trees=Math.min(45,Math.floor(W*H*.11));
    for(let n=0;n<W*H*4&&trees>0;n++) { const x=Math.floor(this.rand()*W), y=Math.floor(this.rand()*H); if(Math.abs(x-cx)<5&&Math.abs(y-cy)<4) continue; if(put(TREES[Math.floor(this.rand()*3)],x,y)) trees--; }
    for(const t of ['rock','rock','bush','bush','bush','flower','flower','flower','mushroom']) for(let n=0;n<20;n++) if(put(t,Math.floor(this.rand()*W),Math.floor(this.rand()*H))) break;
    for(const [k,dx,dy] of [['woodcutter',-1,0],['woodcutter',1,0],['builder',0,-1],['farmer',-2,1],['guard',1,-1],['dog',0,1]]) this.spawn(k,cx+dx,cy+dy);
    for(const k of ['deer','stag','deer']) this.spawn(k,...this.edge());
    this.spawn('fish',rx+Math.round(Math.sin(2*.55)*1.3),2); this.spawn('bee',cx,1);
    this.events.length=0;
  }
  save() { return JSON.stringify({v:2,cols:this.cols,rows:this.rows,water:this.water,cells:this.cells,stock:this.stock,time:this.time,raids:this.raids,autoBuild:this.autoBuild,battle:this.battle||null,actors:this.actors.filter(a=>!a.dead&&!(this.battle&&MONSTERS[a.kind])).map(a=>[a.kind,+a.x.toFixed(2),+a.y.toFixed(2),a.hp])}); }
  static load(json) {
    const d=JSON.parse(json); if(d.v!==2) return null;
    const s=new Sim(d.cols,d.rows);
    Object.assign(s,{water:d.water,cells:d.cells,stock:d.stock,time:d.time,raids:d.raids,autoBuild:d.autoBuild});
    for(const [k,x,y,hp] of d.actors) { const a={id:s.nextId++,kind:k,x,y,hp,state:'idle',t:s.rand(),path:[],carry:null,life:0,heading:0}; s.actors.push(a); }
    if(d.battle) { s.battle=d.battle; if(s.battle.phase==='fight') { s.battle.phase='prepare'; s.battle.timer=20; s.battle.queue=[]; } }
    return s;
  }
}
