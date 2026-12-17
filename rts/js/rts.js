// Tabletop Tactics: the battle rules, with no graphics so they can be tested alone.
// Units live on a grid of cells; positions are in cell units. Side 0 is you (near edge), side 1 the enemy.
// Each unit is a regiment: men soldiers sharing one pool of health. Fewer men means less damage.
export const KINDS={
  spearmen:{side:0,cost:10,men:12,each:8,dmg:12,range:1.4,cool:1,speed:1.5,sight:5,size:.62,label:'Spearmen'},
  knights:{side:0,cost:13,men:6,each:15,dmg:16,range:1.4,cool:1.1,speed:2.7,sight:5,size:.62,cavalry:true,label:'Knights'},
  archers:{side:0,cost:10,men:10,each:5,dmg:7,range:10,cool:1.5,speed:1.5,sight:10.5,size:.6,ranged:true,label:'Archers'},
  goblins:{side:1,cost:8,men:14,each:5,dmg:11,range:1.4,cool:.8,speed:2.1,sight:5,size:.62,label:'Goblins'},
  orcs:{side:1,cost:13,men:6,each:22,dmg:17,range:1.4,cool:1.4,speed:1.3,sight:5,size:.66,splash:true,label:'Orc brutes'},
  skeletons:{side:1,cost:10,men:10,each:5,dmg:7,range:10,cool:1.5,speed:1.4,sight:10.5,size:.6,ranged:true,label:'Skeleton archers'},
  troll:{side:1,cost:20,men:1,each:220,dmg:26,range:1.6,cool:1.8,speed:1.1,sight:5,size:.8,splash:true,giant:true,label:'Troll'},
  dragon:{side:1,cost:26,men:1,each:190,dmg:28,range:3.5,cool:2.2,speed:2.4,sight:8,size:.9,fire:true,fly:true,giant:true,label:'Dragon'}
};
for(const k of Object.values(KINDS)) k.hp=k.men*k.each;
export const menLeft=u=>Math.max(0,Math.ceil(u.hp/KINDS[u.kind].each-1e-6));
// strategies the general can follow
export const PLANS={
  balanced:{flag:[1,1.2,1],defend:1,aggression:1,focus:.8,spread:.5,wait:.9,reach:2,retreat:.2,kite:true,flank:false},
  center:{flag:[.9,1.7,.9],defend:1,aggression:1.1,focus:1,spread:.3,wait:1,reach:2,retreat:.15,kite:true,flank:false},
  flank:{flag:[1.4,.7,1.4],defend:.8,aggression:1,focus:.6,spread:.4,wait:.8,reach:2.5,retreat:.2,kite:true,flank:true},
  turtle:{flag:[.8,1,.8],defend:2,aggression:.8,focus:1,spread:.6,wait:1.4,reach:1,retreat:.3,kite:true,flank:false},
  rush:{flag:[1,1,1],defend:.4,aggression:1.6,focus:.4,spread:.3,wait:.3,reach:4,retreat:.05,kite:false,flank:false}
};
// the mixes the enemy general draws its strategy from, found by playing every strategy against every other
// (Nash equilibrium of the tournament); easy uses the two weakest strategies on purpose
export const ENEMY_MIX=[{turtle:.6,balanced:.4},{center:.5,flank:.5},{center:.5,flank:.5}];
export const DIFFICULTY=['Easy','Normal','Hard'];
const SQUADS=[[['spearmen',1],['archers',1]],[['knights',1],['spearmen',1]],[['archers',1],['spearmen',1]]];
const ENEMY_SQUADS=[[['goblins',2]],[['orcs',1],['skeletons',1]],[['dragon',1]],[['goblins',1],['troll',1]],[['orcs',1],['goblins',1]]];
export const START_TICKETS=500, REINFORCE=40, VOLLEY_COOL=15, CHARGE_COOL=18;
const D8=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.41],[-1,1,1.41],[1,-1,1.41],[-1,-1,1.41]];

export class Battle {
  constructor(cols=32,rows=20,rand=Math.random,level=1){
    this.plans=['balanced','balanced']; this.replanIn=0; this.skill=[2,[1,2,2][level]??2];
    Object.assign(this,{cols,rows,rand,level,units:[],shots:[],events:[],nextId:1,time:0,tickets:[START_TICKETS,START_TICKETS],reinforceIn:REINFORCE,over:null,aiIn:0,drainIn:3,squad:[0,0]});
    const n=cols*rows; this.water=new Uint8Array(n); this.bridge=new Uint8Array(n); this.forest=new Uint8Array(n); this.rock=new Uint8Array(n);
    this.makeMap();
  }
  emit(type,d={}){ this.events.push({type,...d}); }
  inside(x,y){ return x>=0&&y>=0&&x<this.cols&&y<this.rows; }
  idx(x,y){ return y*this.cols+x; }
  cell(x,y){ return [Math.round(x),Math.round(y)]; }
  walkable(x,y){ if(!this.inside(x,y)) return false; const i=this.idx(x,y); return !this.rock[i]&&(!this.water[i]||this.bridge[i]); }
  // ground height between cell centres
  heightAt(x,y){ const C=this.cols,R=this.rows; x=Math.max(0,Math.min(C-1,x)); y=Math.max(0,Math.min(R-1,y)); const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(C-1,x0+1),y1=Math.min(R-1,y0+1),fx=x-x0,fy=y-y0, H=this.height;
    if(!H) return 0; return (H[y0*C+x0]*(1-fx)+H[y0*C+x1]*fx)*(1-fy)+(H[y1*C+x0]*(1-fx)+H[y1*C+x1]*fx)*fy; }
  rise(u,t){ return this.heightAt(u.x,u.y)-this.heightAt(t.x,t.y); }
  inForest(u){ const [x,y]=this.cell(u.x,u.y); return this.inside(x,y)&&!!this.forest[this.idx(x,y)]; }

  // the same map seen from either side: whatever is placed is copied to the opposite point
  makeMap(){
    const C=this.cols,R=this.rows,mirror=(x,y)=>[C-1-x,R-1-y],r=this.rand;
    const riverTop=x=>Math.floor(R/2)-1+Math.round(Math.sin((x-(C-1)/2)*.33)*1.4);
    for(let x=0;x<C;x++){ const y=riverTop(x); this.water[this.idx(x,y)]=1; this.water[this.idx(...mirror(x,y))]=1; }
    // fill any gaps so the river has no holes
    for(let x=0;x<C;x++){ const ys=[...Array(R).keys()].filter(y=>this.water[this.idx(x,y)]); for(let y=Math.min(...ys);y<=Math.max(...ys);y++) this.water[this.idx(x,y)]=1; }
    this.flags=[];
    for(const fx of [Math.round(C*.17),Math.floor((C-1)/2),C-1-Math.round(C*.17)]){
      const ys=[...Array(R).keys()].filter(y=>this.water[this.idx(fx,y)]);
      for(const y of ys) this.bridge[this.idx(fx,y)]=1;
      if(fx===Math.floor((C-1)/2)) for(const y of ys) this.bridge[this.idx(fx+1,y)]=1;   // the middle bridge is wider
      this.flags.push({x:fx+(fx===Math.floor((C-1)/2)?.5:0),y:(Math.min(...ys)+Math.max(...ys))/2,owner:-1,progress:0,id:this.flags.length});
    }
    this.flags.sort((a,b)=>a.x-b.x); this.flags.forEach((f,i)=>f.id=i);
    const near=(x,y,d)=>this.flags.some(f=>Math.hypot(f.x-x,f.y-y)<d);
    const freeHalf=(x,y)=>y<Math.floor(R/2)-3&&y>2&&!this.water[this.idx(x,y)]&&!near(x,y,3.5);
    for(let p=0;p<Math.round(C*R/70);p++){ // forest patches on the enemy half, mirrored
      let cx=Math.floor(r()*C),cy=Math.floor(r()*R/2); const size=4+Math.floor(r()*6);
      for(let k=0;k<size;k++){ const x=cx+Math.round((r()-.5)*4),y=cy+Math.round((r()-.5)*3); if(this.inside(x,y)&&freeHalf(x,y)){ this.forest[this.idx(x,y)]=1; this.forest[this.idx(...mirror(x,y))]=1; } }
    }
    for(let k=0;k<Math.round(C*R/70);k++){ const x=Math.floor(r()*C),y=Math.floor(r()*R/2); if(this.inside(x,y)&&freeHalf(x,y)&&!this.forest[this.idx(x,y)]&&Math.abs(x-C/2)>2){ this.rock[this.idx(x,y)]=1; this.rock[this.idx(...mirror(x,y))]=1; } }
    this.bases=[{x:(C-1)/2,y:R-2.9},{x:(C-1)/2,y:1.9}];
    // gentle hills, mirrored like everything else, flat by the river and around the camps
    this.height=new Float32Array(C*R);
    const bumps=[]; for(let k=0;k<5;k++){ const cx=3+r()*(C-6), cy=2.5+r()*(R/2-5); bumps.push([cx,cy,2.4+r()*2.6,.6+r()*.6]); bumps.push([C-1-cx,R-1-cy,...bumps[bumps.length-1].slice(2)]); }
    const river=[]; for(let y=0;y<R;y++) for(let x=0;x<C;x++) if(this.water[this.idx(x,y)]) river.push([x,y]);
    const smooth=(a,b,v)=>{ const t=Math.max(0,Math.min(1,(v-a)/(b-a))); return t*t*(3-2*t); };
    for(let y=0;y<R;y++) for(let x=0;x<C;x++){ let h=0; for(const [cx,cy,rad,top] of bumps){ const d=Math.hypot(x-cx,y-cy)/rad; h+=top*Math.exp(-d*d*1.6); }
      const dr=Math.min(...river.map(([rx,ry])=>Math.hypot(rx-x,ry-y))), db=Math.min(...this.bases.map(b=>Math.hypot(b.x-x,(b.y-y)*1.4)));
      const de=Math.min(x,y,C-1-x,R-1-y);
      this.height[this.idx(x,y)]=Math.min(1.3,h)*smooth(1.2,4.5,dr)*smooth(3,6,db)*smooth(0,2.5,de); }
    for(const b of this.bases) for(let dx=-3;dx<=3;dx++) for(let dy=-2;dy<=2;dy++){ const x=Math.round(b.x+dx),y=Math.round(b.y+dy); if(this.inside(x,y)){ const i=this.idx(x,y); this.forest[i]=this.rock[i]=0; } }
  }

  spawn(kind,x,y){
    const k=KINDS[kind], u={id:this.nextId++,kind,side:k.side,x,y,hp:k.hp,max:k.hp,men:k.men,cool:.3,path:[],order:null,target:null,state:'idle',heading:k.side?0:Math.PI,hold:false,charge:0,chargeCool:0,volleyCool:0,repath:0};
    this.units.push(u); this.emit('spawn',{x,y,side:u.side}); return u;
  }
  squadAt(side,list){
    const b=this.bases[side], out=[]; let n=0;
    for(const [kind,count] of list) for(let i=0;i<count;i++,n++){ const x=b.x+((n%5)-2)*1.3, y=b.y+(side?1:-1)*Math.floor(n/5)*1.3; out.push(this.spawn(kind,x,y)); }
    return out;
  }
  setup(){
    this.squadAt(0,[['spearmen',3],['knights',2],['archers',3]]);
    const extra=this.level>1?[['goblins',1]]:[];
    if(!this.fixedPlans) this.plans[1]=this.pickPlan();
    this.squadAt(1,[['goblins',3],['orcs',2],['skeletons',2],['troll',1],...extra]);
    this.emit('start'); return this;
  }
  alive(side){ return this.units.filter(u=>!u.dead&&(side===undefined||u.side===side)); }
  byId(id){ return this.units.find(u=>u.id===id&&!u.dead); }

  // ---- pathfinding: A* over cells, forest costs more ----
  findPath(u,tx,ty){
    if(KINDS[u.kind]?.fly) return [[Math.max(0,Math.min(this.cols-1,tx)),Math.max(0,Math.min(this.rows-1,ty))]];
    const [sx,sy]=this.cell(u.x,u.y); let [gx,gy]=this.cell(tx,ty);
    if(!this.walkable(gx,gy)){ // nearest walkable cell to the goal
      let best=null,bd=1e9; for(let y=gy-3;y<=gy+3;y++) for(let x=gx-3;x<=gx+3;x++) if(this.walkable(x,y)){ const d=Math.hypot(x-tx,y-ty); if(d<bd){bd=d;best=[x,y];} }
      if(!best) return []; [gx,gy]=best;
    }
    const C=this.cols,start=this.idx(Math.max(0,Math.min(C-1,sx)),Math.max(0,Math.min(this.rows-1,sy))),goal=this.idx(gx,gy);
    const g=new Map([[start,0]]),prev=new Map(),open=[[Math.hypot(gx-sx,gy-sy),start]],done=new Set();
    while(open.length){
      let bi=0; for(let i=1;i<open.length;i++) if(open[i][0]<open[bi][0]) bi=i;
      const [,cur]=open.splice(bi,1)[0]; if(cur===goal) break; if(done.has(cur)) continue; done.add(cur);
      const x=cur%C,y=(cur/C)|0;
      for(const [dx,dy,c] of D8){ const nx=x+dx,ny=y+dy; if(!this.walkable(nx,ny)) continue;
        if(dx&&dy&&(!this.walkable(x+dx,y)||!this.walkable(x,y+dy))) continue; // no cutting corners
        const n=this.idx(nx,ny), cost=g.get(cur)+c*(this.forest[n]?2.2:1);
        if(cost<(g.get(n)??1e9)){ g.set(n,cost); prev.set(n,cur); open.push([cost+Math.hypot(gx-nx,gy-ny),n]); } }
    }
    if(!prev.has(goal)&&goal!==start) return [];
    const path=[]; for(let c=goal;c!==start;c=prev.get(c)) path.unshift([c%C,(c/C)|0]);
    if(path.length) path[path.length-1]=[tx,ty].every(Number.isFinite)&&this.walkable(...this.cell(tx,ty))?[tx,ty]:path[path.length-1];
    return path;
  }

  // ---- orders from the player ----
  // spread the group around the point, facing the direction they are going
  move(ids,tx,ty){
    const us=ids.map(id=>this.byId(id)).filter(Boolean); if(!us.length) return;
    const cx=us.reduce((s,u)=>s+u.x,0)/us.length, cy=us.reduce((s,u)=>s+u.y,0)/us.length;
    let fx=tx-cx,fy=ty-cy; const fl=Math.hypot(fx,fy)||1; fx/=fl; fy/=fl; const rx=-fy,ry=fx;
    const width=Math.ceil(Math.sqrt(us.length*2)), slots=[], gap=1.35;
    // ranged units in the back row
    us.sort((a,b)=>(KINDS[a.kind].ranged?1:0)-(KINDS[b.kind].ranged?1:0));
    us.forEach((u,i)=>{ const row=Math.floor(i/width), col=i%width-(Math.min(width,us.length-row*width)-1)/2;
      let x=tx+rx*col*gap-fx*row*gap, y=ty+ry*col*gap-fy*row*gap; slots.push([x,y]); });
    for(const [i,u] of us.entries()){ const [x,y]=slots[i]; u.order={type:'move',x,y}; u.target=null; u.path=this.findPath(u,x,y); u.state='walk'; }
    this.emit('order',{x:tx,y:ty,kind:'move'});
  }
  attack(ids,targetId){
    const t=this.byId(targetId); if(!t) return;
    for(const id of ids){ const u=this.byId(id); if(!u||u.side===t.side) continue; u.order={type:'attack',id:t.id}; u.target=t.id; u.repath=0; }
    this.emit('order',{x:t.x,y:t.y,kind:'attack'});
  }
  stop(ids){ for(const id of ids){ const u=this.byId(id); if(u){ u.order=null; u.target=null; u.path=[]; u.state='idle'; } } }
  toggleHold(ids){ const us=ids.map(id=>this.byId(id)).filter(Boolean); const on=!us.every(u=>u.hold); for(const u of us){ u.hold=on; if(on){ u.path=[]; u.order=null; } } return on; }
  charge(ids){ let n=0; for(const id of ids){ const u=this.byId(id); if(u&&!KINDS[u.kind].ranged&&u.chargeCool<=0&&!KINDS[u.kind].giant){ u.charge=4; u.chargeCool=CHARGE_COOL; n++; this.emit('charge',{x:u.x,y:u.y}); } } return n; }
  volley(ids,x,y){
    let n=0;
    for(const id of ids){ const u=this.byId(id); if(!u||!KINDS[u.kind].ranged||u.volleyCool>0) continue;
      if(Math.hypot(u.x-x,u.y-y)>13) continue; u.volleyCool=VOLLEY_COOL; n++; this.face(u,x,y);
      for(let k=0;k<3;k++){ const ax=x+[-.9,.9,0][k], ay=y+[.5,.5,-.8][k]; this.shots.push({from:u.id,side:u.side,x:u.x,y:u.y,tx:ax,ty:ay,t:0,dur:.9+k*.12,area:1.4,dmg:8*menLeft(u)/KINDS[u.kind].men}); this.emit('arrow',{x:u.x,y:u.y,tx:ax,ty:ay,dur:.9+k*.12,volley:true,n:menLeft(u),from:u.id}); } }
    return n;
  }

  // ---- fighting ----
  face(u,x,y){ u.heading=Math.atan2(x-u.x,y-u.y); }
  dist(a,b){ return Math.hypot(a.x-b.x,a.y-b.y); }
  nearestEnemy(u,range){ let best=null,bd=range; for(const o of this.units){ if(o.dead||o.side===u.side) continue; const d=this.dist(u,o); if(d<bd){ bd=d; best=o; } } return best; }
  damage(t,n,from){
    if(t.dead) return;
    if(from&&this.stats){ const k=from.kind; this.stats[k]=(this.stats[k]||0)+Math.min(n,t.hp); }
    const was=menLeft(t); t.hp-=n; t.hitBy=from?.id; this.emit('hit',{x:t.x,y:t.y,side:t.side,id:t.id}); t.men=menLeft(t); if(t.men<was) this.emit('fall',{id:t.id,n:was-t.men});
    // a unit that is hit with nothing to do fights back
    if(from&&!t.target&&!t.order&&!t.hold&&!from.dead) t.target=from.id;
    if(t.hp<=0){ t.dead=true; t.state='dead'; t.removeIn=2.2; t.path=[]; this.tickets[t.side]=Math.max(0,this.tickets[t.side]-(KINDS[t.kind].giant?15:8)); this.emit('death',{x:t.x,y:t.y,side:t.side,kind:t.kind}); }
  }
  // the rock-paper-scissors of the battlefield
  bonus(u,t){
    const a=KINDS[u.kind], b=KINDS[t.kind]; let m=1;
    if(u.kind==='spearmen'&&(b.cavalry||b.giant)) m*=2.2;
    if(a.cavalry&&b.ranged) m*=1.8;
    if(u.kind==='goblins'&&b.ranged) m*=1.5;
    if(u.kind==='orcs'&&!b.ranged&&!b.giant) m*=1.1;
    if(a.ranged&&b.fly) m*=3.4;
    if(a.ranged&&!b.ranged&&!b.cavalry&&!b.fly&&b.speed<1.6) m*=1.3;   // slow foot soldiers are easy to hit
    if(!a.ranged&&!a.fire&&b.fly) m*=.25;      // swords barely reach a dragon
    if(a.giant&&!b.giant) m*=1.15;
    if(a.ranged&&this.dist(u,t)<1.6) m*=.5;     // archers are poor in a brawl
    const up=this.rise(u,t);
    if(a.ranged) m*=1+Math.max(-.3,Math.min(.4,up*.5));          // shooting down a hill hits harder
    else if(!b.fly) m*=1+Math.max(-.35,Math.min(.25,up*.45));    // fighting uphill is hard
    // a regiment hit from the side or the back cannot defend itself
    if(!a.ranged&&!b.giant){ const ang=Math.atan2(u.x-t.x,u.y-t.y)-t.heading, off=Math.abs(Math.atan2(Math.sin(ang),Math.cos(ang)));
      const sneak=u.kind==='goblins'?1.25:1;   // goblins are at their worst, and best, behind you
      if(off>2.2) m*=1.7*sneak; else if(off>1.15) m*=1.35*sneak; }
    return m;
  }
  // how far a regiment can strike, counting the width of both formations
  reach(u,t){ const k=KINDS[u.kind]; return k.range+(k.ranged?Math.max(-1,Math.min(2,this.rise(u,t)*2.5)):k.size+KINDS[t.kind].size-1.05); }
  power(u){ const k=KINDS[u.kind]; return k.dmg*Math.pow(Math.max(.15,u.hp/u.max),.6)*(u.side===1?[.75,1,1.08][this.level]:1); }
  pickPlan(){ const mix=ENEMY_MIX[this.level]; let r=this.rand(); for(const [p,w] of Object.entries(mix)){ if((r-=w)<=0) return p; } return Object.keys(mix)[0]; }
  strike(u,t){
    const k=KINDS[u.kind]; this.face(u,t.x,t.y);
    if(k.ranged){ const d=this.dist(u,t), dur=.25+d*.07; this.shots.push({from:u.id,side:u.side,target:t.id,x:u.x,y:u.y,tx:t.x,ty:t.y,t:0,dur,dmg:this.power(u)*this.bonus(u,t)}); this.emit('arrow',{x:u.x,y:u.y,tx:t.x,ty:t.y,dur,n:menLeft(u),from:u.id}); return; }
    if(k.fire){ this.emit('fire',{x:u.x,y:u.y,tx:t.x,ty:t.y,from:u.id}); for(const o of this.units) if(!o.dead&&o.side!==u.side&&this.dist(o,t)<1.5) this.damage(o,this.power(u)*(o===t?1:.6)*(KINDS[o.kind].fly?.3:1),u); return; }
    let dmg=this.power(u)*this.bonus(u,t);
    if(k.cavalry&&u.charge>0){ u.charge=0;
      // spearmen brace: a charge into pikes hurts the riders instead
      if(t.kind==='spearmen'&&menLeft(t)>3){ this.damage(u,this.power(t)*1.2,t); this.emit('impact',{x:t.x,y:t.y,braced:true}); }
      else { dmg*=2.4; this.emit('impact',{x:t.x,y:t.y}); } }
    this.damage(t,dmg,u); this.emit('swing',{x:t.x,y:t.y});
    if(k.splash) for(const o of this.units) if(o!==t&&!o.dead&&o.side!==u.side&&!KINDS[o.kind].fly&&this.dist(o,t)<1.2) this.damage(o,dmg*.4,u);
  }
  updateShots(dt){
    for(let i=this.shots.length-1;i>=0;i--){ const s=this.shots[i]; s.t+=dt; if(s.t<s.dur) continue; this.shots.splice(i,1);
      const from=this.units.find(u=>u.id===s.from);
      if(s.area){ for(const o of this.units) if(!o.dead&&o.side!==s.side&&Math.hypot(o.x-s.tx,o.y-s.ty)<s.area) this.damage(o,s.dmg*(this.inForest(o)?.5:1),from); this.emit('thunk',{x:s.tx,y:s.ty}); continue; }
      const t=this.byId(s.target); if(!t){ this.emit('thunk',{x:s.tx,y:s.ty}); continue; }
      // trees catch half the arrows
      // trees soak up half of every volley; a flying target is hard to hit
      if(this.inForest(t)) this.emit('thunk',{x:t.x,y:t.y,tree:true});
      this.damage(t,s.dmg*(this.inForest(t)?.5:1)*(KINDS[t.kind].fly?.7:1),from);
    }
  }

  // ---- moving ----
  speedAt(u){ const k=KINDS[u.kind]; return k.speed*(this.inForest(u)?.6:1)*(u.charge>0?1.9:1); }
  walkFly(u,dt,tx,ty){ const dx=tx-u.x,dy=ty-u.y,d=Math.hypot(dx,dy),s=this.speedAt(u)*dt; if(d>.01) u.heading=Math.atan2(dx,dy); if(d<=s){u.x=tx;u.y=ty;return true;} u.x+=dx/d*s; u.y+=dy/d*s; return false; }
  walk(u,dt){
    if(KINDS[u.kind].fly){ if(!u.path.length) return true; const [tx,ty]=u.path[u.path.length-1]; if(this.walkFly(u,dt,tx,ty)) u.path=[]; return !u.path.length; }
    if(!u.path.length) return true;
    const [tx,ty]=u.path[0], dx=tx-u.x, dy=ty-u.y, d=Math.hypot(dx,dy), s=this.speedAt(u)*dt;
    if(d>.01) u.heading=Math.atan2(dx,dy);
    if(d<=s||(u.path.length>1&&d<.35)){ if(d<=s){ u.x=tx; u.y=ty; } u.path.shift(); }
    else { u.x+=dx/d*s; u.y+=dy/d*s; }
    return !u.path.length;
  }
  separate(){
    const al=this.alive();
    for(let i=0;i<al.length;i++) for(let j=i+1;j<al.length;j++){
      const a=al[i],b=al[j]; if(KINDS[a.kind].fly||KINDS[b.kind].fly) continue; const dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy), min=KINDS[a.kind].size+KINDS[b.kind].size;
      if(d>=min||d===0) continue; const push=(min-d)/2, nx=dx/d, ny=dy/d;
      for(const [u,s] of [[a,-1],[b,1]]){ const x=u.x+nx*push*s, y=u.y+ny*push*s; if(this.walkable(...this.cell(x,y))){ u.x=x; u.y=y; } }
    }
  }
  unit(u,dt){
    const k=KINDS[u.kind];
    u.cool-=dt; u.charge=Math.max(0,u.charge-dt); u.chargeCool=Math.max(0,u.chargeCool-dt); u.volleyCool=Math.max(0,u.volleyCool-dt); u.repath-=dt;
    let t=u.target&&this.byId(u.target);
    if(u.target&&!t){ u.target=null; if(u.order?.type==='attack') u.order=null; }
    // idle, holding or finished units pick fights within sight; units on the march do not
    if(!t&&u.order?.type!=='move'){ const e=this.nearestEnemy(u,u.hold?k.range+1:k.sight); if(e){ t=e; u.target=e.id; } }
    if(t){
      const d=this.dist(u,t);
      if(d<=this.reach(u,t)){ u.path=[]; u.state='fight'; this.face(u,t.x,t.y); if(u.cool<=0){ u.cool=k.cool; this.strike(u,t); } return; }
      if(u.hold){ u.target=null; u.state='idle'; return; }
      if(u.repath<=0||!u.path.length){ u.repath=.6; u.path=this.findPath(u,t.x,t.y); }
      u.state='walk'; this.walk(u,dt);
      if(!u.path.length) u.path=this.findPath(u,t.x,t.y);
      return;
    }
    if(u.path.length){ u.state='walk'; if(this.walk(u,dt)){ u.state='idle'; if(u.order?.type==='move') u.order=null; } return; }
    u.state='idle';
  }

  // ---- flags and tickets ----
  updateFlags(dt){
    for(const f of this.flags){
      const n=[0,0]; for(const u of this.alive()) if(!KINDS[u.kind].fly&&Math.hypot(u.x-f.x,u.y-f.y)<2.6) n[u.side]++;
      f.contested=n[0]>0&&n[1]>0;
      if(f.contested||(!n[0]&&!n[1])) continue;
      const side=n[0]?0:1, dir=side?1:-1, before=f.owner;
      f.progress=Math.max(-1,Math.min(1,f.progress+dir*dt*.22*Math.min(3,n[side])));
      if(f.progress===dir) f.owner=side; else if(Math.sign(f.progress)!==dir&&f.owner!==-1&&f.owner!==side&&Math.abs(f.progress)<.01) f.owner=-1;
      if(f.owner===side&&before!==side) this.emit('capture',{x:f.x,y:f.y,side,flag:f.id});
      if(f.owner!==side&&before!==-1&&f.owner===-1) this.emit('neutral',{x:f.x,y:f.y});
    }
    this.drainIn-=dt;
    if(this.drainIn<=0){ this.drainIn=3; const held=[0,1].map(s=>this.flags.filter(f=>f.owner===s).length);
      if(held[0]!==held[1]){ const loser=held[0]>held[1]?1:0; this.tickets[loser]=Math.max(0,this.tickets[loser]-Math.abs(held[0]-held[1])*2); } }
  }
  reinforce(){
    for(const side of [0,1]){
      if(this.tickets[side]<15) continue;
      const list=side?ENEMY_SQUADS:SQUADS, sq=list[this.squad[side]++%list.length];
      if(side&&sq[0][0]==='dragon'&&this.units.some(u=>u.kind==='dragon')) continue;
      const units=this.squadAt(side,this.level>1&&side?[...sq,['goblins',1]]:sq);
      this.emit('reinforce',{side,n:units.length});
      if(side===0) for(const u of units){ u.order={type:'move',x:u.x,y:u.y-3}; u.path=this.findPath(u,u.x,u.y-3); }
    }
  }

  // ---- the general: plays either side with one of several strategies ----
  // home: own base; ahead: which way is forward (enemy side is up for side 0)
  strength(list){ return list.reduce((s,u)=>s+this.power(u)*Math.sqrt(u.hp)*(KINDS[u.kind].ranged?.8:1),0); }
  // the clumsiest commander: send everybody to the nearest flag it does not hold, fight whatever is there
  novice(side){ const mine=this.alive(side); if(!mine.length) return; const c=mine.reduce((p,u)=>[p[0]+u.x/mine.length,p[1]+u.y/mine.length],[0,0]);
    const goal=this.flags.filter(f=>f.owner!==side).sort((a,b)=>Math.hypot(a.x-c[0],a.y-c[1])-Math.hypot(b.x-c[0],b.y-c[1]))[0]||this.flags[1];
    for(const u of mine){ if(u.target&&this.byId(u.target)) continue; if(u.path.length&&u.goal===goal.id) continue; u.goal=goal.id; u.order=null; u.path=this.findPath(u,goal.x,goal.y); } }
  // a good place to stand near a spot: higher ground for archers, without wandering far
  vantage(u,x,y){ const k=KINDS[u.kind], w=k.ranged?1.2:.35; let best=[x,y],bs=-1e9;
    for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1.5,1.5],[-1.5,1.5],[1.5,-1.5],[-1.5,-1.5],[2,0],[-2,0]]){ const px=x+dx,py=y+dy; if(!this.walkable(...this.cell(px,py))) continue;
      const sc=this.heightAt(px,py)*w-Math.hypot(dx,dy)*.08+(this.inForest({x:px,y:py})&&k.ranged?-.3:0); if(sc>bs){ bs=sc; best=[px,py]; } } return best; }
  ai(side){
    const skill=this.skill[side];
    if(skill<=0) return this.novice(side);
    const base=PLANS[this.plans?.[side]||'balanced'], plan=skill>=2?base:{...base,kite:false,focus:0,retreat:0,reach:1}, mine=this.alive(side), foes=this.alive(1-side), home=this.bases[side], fwd=side?1:-1;
    if(!mine.length) return;
    const near=(p,list,r)=>list.filter(u=>Math.hypot(u.x-p.x,u.y-p.y)<r);
    // which flags matter: unowned or enemy flags to take, own flags under threat to defend
    const flagScore=f=>{ const mineHere=f.owner===side, threat=near(f,foes,5).length;
      return (plan.flag[f.id]??1)*((mineHere?0:3)+(f.contested?2:0)+(mineHere&&threat?2.5*plan.defend:0)); };
    const want=new Map(this.flags.map(f=>[f.id,0]));
    const order=[...mine].sort((a,b)=>(KINDS[b.kind].speed)-(KINDS[a.kind].speed));
    for(const u of order){
      const k=KINDS[u.kind];
      const cur=u.target&&this.byId(u.target);
      // ranged units step back when melee gets close
      if(k.ranged){ const m=foes.find(e=>!KINDS[e.kind].ranged&&!KINDS[e.kind].fly&&this.dist(u,e)<2.2);
        if(m&&plan.kite){ const dx=u.x-m.x, dy=u.y-m.y, d=Math.hypot(dx,dy)||1, x=u.x+dx/d*2.5, y=u.y+dy/d*2.5;
          if(this.walkable(...this.cell(x,y))){ u.target=null; u.order={type:'move',x,y}; u.path=this.findPath(u,x,y); continue; } } }
      // wounded regiments fall back to rejoin later
      if(u.hp<u.max*plan.retreat&&near(u,foes,4).length&&!k.giant){ u.target=null; u.order={type:'move',x:home.x,y:home.y+fwd*2}; u.path=this.findPath(u,home.x,home.y+fwd*2); continue; }
      if(cur&&this.dist(u,cur)<k.range+1.5) continue;
      // pick the juiciest fight in reach: good matchups, weak targets, enemies friends are already hitting
      let best=null,bs=0;
      for(const e of foes){ const d=this.dist(u,e); if(d>k.sight+plan.reach) continue;
        const focus=mine.filter(m=>m.target===e.id).length;
        const s=this.bonus(u,e)*2+(1-e.hp/e.max)*1.5+focus*plan.focus-d*.25-(this.bonus(e,u)>1.3?1.2:0);
        if(s>bs){ bs=s; best=e; } }
      if(best&&skill>=2&&!k.ranged&&!KINDS[best.kind].giant&&!KINDS[best.kind].fly){
        const busy=best.state==='fight'&&best.target&&this.byId(best.target)?.side===side&&best.target!==u.id;
        if(busy&&this.dist(u,best)>this.reach(u,best)+.3){ const bx=best.x-Math.sin(best.heading)*1.3, by=best.y-Math.cos(best.heading)*1.3;
          if(this.walkable(...this.cell(bx,by))&&Math.hypot(u.x-bx,u.y-by)>.6){ if(u.flank!==best.id||!u.path.length){ u.flank=best.id; u.target=null; u.order={type:'move',x:bx,y:by}; u.path=this.findPath(u,bx,by); } continue; } }
        if(u.flank===best.id){ u.flank=null; u.order={type:'attack',id:best.id}; u.target=best.id; continue; } }
      if(best){ const local=this.strength(near(best,mine,4)), enemy=this.strength(near(best,foes,4));
        if(local*plan.aggression>=enemy*.8||this.dist(u,best)<k.range+.5){ if(u.target!==best.id){ u.order={type:'attack',id:best.id}; u.target=best.id; u.repath=0; } continue; } }
      // otherwise go where the plan wants, in strength
      let goal=null,gs=-1e9;
      for(const f of this.flags){ const s=flagScore(f)-this.dist(u,f)/9-want.get(f.id)*plan.spread+(k.speed>2&&plan.flank&&f.id!==1?1:0); if(s>gs){ gs=s; goal=f; } }
      // nothing to capture: march on the enemy's main body together
      if(!goal||gs<.5&&foes.length){ if(!foes.length) continue; const c=foes.reduce((p,e)=>[p[0]+e.x/foes.length,p[1]+e.y/foes.length],[0,0]);
        const tx=c[0]+((u.id*37)%5-2)*.6, ty=c[1]-fwd*(k.ranged?4:0); if(u.order?.type==='move'&&Math.hypot(u.order.x-tx,u.order.y-ty)<2&&u.path.length) continue;
        u.target=null; u.order=null; u.path=this.findPath(u,tx,ty); u.state='walk'; continue; }
      want.set(goal.id,want.get(goal.id)+1);
      // stage behind the flag until enough friends have arrived
      const ready=this.strength(near(goal,mine,4))>=this.strength(near(goal,foes,5))*plan.wait;
      const back=(k.ranged?3.4:.6)+(ready?0:2.5); let x=goal.x+((u.id*37)%7-3)*.45, y=goal.y-fwd*back+((u.id*13)%3-1)*.4;
      if(skill>=2) [x,y]=this.vantage(u,x,y);
      if(u.order?.type==='move'&&Math.hypot(u.order.x-x,u.order.y-y)<1.8&&u.path.length) continue;
      if(Math.hypot(u.x-x,u.y-y)<1.2) continue;
      u.target=null; u.order=null; u.path=this.findPath(u,x,y); u.state='walk';
      // knights charge when they are about to hit
    }
    if(skill<2) return;
    for(const u of mine) if(KINDS[u.kind].cavalry&&u.chargeCool<=0){ const t=u.target&&this.byId(u.target); if(t&&this.dist(u,t)<3&&t.kind!=='spearmen') this.charge([u.id]); }
    for(const u of mine) if(KINDS[u.kind].ranged&&u.volleyCool<=0){ const g=foes.filter(e=>this.dist(u,e)<10&&!KINDS[e.kind].fly); if(g.length>=2){ const c=g.reduce((p,e)=>[p[0]+e.x/g.length,p[1]+e.y/g.length],[0,0]); this.volley([u.id],...c); } }
  }

  update(dt){
    if(this.over) return;
    this.time+=dt;
    // the general rethinks its strategy every two minutes
    if(!this.fixedPlans&&(this.replanIn+=dt)>120){ this.replanIn=0; this.plans[1]=this.pickPlan(); }
    if((this.aiIn-=dt)<=0){ this.aiIn=this.level>1?.8:1.2; this.ai(1); if(this.autoPlayer) this.ai(0); }
    for(const u of [...this.units]){ if(u.dead){ if((u.removeIn-=dt)<=0) this.units.splice(this.units.indexOf(u),1); continue; } this.unit(u,dt); }
    this.separate(); this.updateShots(dt); this.updateFlags(dt);
    if((this.reinforceIn-=dt)<=0){ this.reinforceIn=REINFORCE; this.reinforce(); }
    for(const side of [0,1]){
      const out=this.tickets[side]<=0||(!this.alive(side).length&&this.tickets[side]<15);
      if(out){ this.over={winner:1-side}; this.emit(side?'victory':'defeat'); return; }
    }
  }
}
