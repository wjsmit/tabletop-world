const NAMES=['hit','impact','kill','big_kill','boss','coin','confirm','level_up','ui','shoot','land','gem','downed'];
const EVENTS={chop:['impact',.35],build:['hit',.25],saw:['hit',.2],fell:['land',.7],planks:['coin',.2],built:['level_up',.6],harvest:['gem',.3],place:['confirm',.4],spawn:['confirm',.4],poof:['land',.4],collapse:['big_kill',.6],arrow:['shoot',.3],fire:['boss',.6],raid:['boss',.8],death:['downed',.5],lightning:['big_kill',.9],select:['ui',.35],order:['confirm',.35],swing:['hit',.18],capture:['level_up',.6],lost:['downed',.6],reinforce:['coin',.5],charge:['boss',.5],victory:['level_up',1],thud:['big_kill',.55],stomp:['land',.5],playerhit:['impact',1],block:['coin',.6],incoming:['shoot',.45],splash:['land',.6],nomana:['ui',.5],defeat:['downed',1]};
export class Sound {
  constructor(base=""){this.on=true; this.buf={}; this.last={}; this.base=base;}
  start(){ // must follow a tap, or the browser stays silent
    if(this.ctx){this.ctx.resume(); return;}
    this.ctx=new AudioContext();
    for(const n of NAMES) fetch(`${this.base}assets/sounds/${n}.ogg`).then(r=>r.arrayBuffer()).then(b=>this.ctx.decodeAudioData(b)).then(b=>this.buf[n]=b).catch(()=>{});
    this.music=new Audio(`${this.base}assets/sounds/battle_theme_a.mp3`); this.music.loop=true; this.music.volume=.25;
  }
  play(type){
    const e=EVENTS[type]; if(!this.on||!e||!this.ctx) return; const [n,v]=e, now=this.ctx.currentTime;
    if(!this.buf[n]||now-(this.last[n]||0)<.18) return; this.last[n]=now;
    const s=this.ctx.createBufferSource(), g=this.ctx.createGain(); s.buffer=this.buf[n]; g.gain.value=v; s.connect(g).connect(this.ctx.destination); s.start();
  }
  battle(active){ if(!this.music) return; if(active&&this.on){ if(this.music.paused) this.music.play().catch(()=>{}); } else if(!this.music.paused) this.music.pause(); }
}
