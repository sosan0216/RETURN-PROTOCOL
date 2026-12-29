"use strict";

// Standard and Expedition boss behavior and defeat sequences.

function setNexusForm(b){
  b.style=["","east","west","south","north"][b.phase];
  const base=REGION_BOSSES.north;
  b.cfg={...REGION_BOSSES[b.style],period:base.period,limit:3,images:2,fan:b.phase===1?9:4};
  b.color=[null,base.color,"#93c4ff","#c8ffbe","#ff83fa"][b.phase];
  b.rank=b.phase===3?1:0;
  b.repairIn=b.cfg.interval;
}
function advanceFinalPhase(b){
  const nexus=b.bossId==="north",steps=nexus?4:2;
  if(b.phase===steps||b.hp>b.maxHp*(1-b.phase/steps))return false;
  disperseUnits(b);
  game.bullets=game.bullets.filter(v=>v.owner!=="enemy");
  Object.assign(b,{phase:b.phase+1,state:"shift",time:1.4,cycle:0,trail:[],destination:null,planAt:0,attack:null,marks:[],repeat:false,flash:0});
  if(nexus)setNexusForm(b);
  playSfx("phaseShift");burst(b.x,b.y,b.color,b.phase===4?60:32);
  return true;
}

function planRevenantSlash(b,p){
  const dx=p.x-b.x,dy=p.y-b.y,d=Math.hypot(dx,dy);
  b.angle=Math.atan2(dy,dx);
  const v=b.track,fast=b.phase===2;
  if(!v||!hasClearShot(b,p))return;
  const retreat=(dx*v.vx+dy*v.vy)/Math.max(1,d);
  if(d<116&&retreat<65)return;
  // Predict only at wind-up. Never turn after the lane has appeared.
  const delay=Math.max(b.duration,fast?.48:.6);
  const lead=delay+Math.min(.34,d/1000);
  const angle=Math.atan2(dy+v.vy*lead,dx+v.vx*lead);
  const reach=Math.min(fast?760:630,d+p.speed*lead+75);
  let length=0;
  for(let step=8;step<=reach;step+=8){
    if(blocked(b.x+Math.cos(angle)*step,b.y+Math.sin(angle)*step,b.radius))break;
    length=step;
  }
  // At extreme range use the full lane to close distance instead of slashing empty air.
  if(length<Math.max(112,Math.min(d-55,reach-8)))return;
  b.attack="lunge";b.angle=angle;b.lane=length;b.time=b.duration=delay;
}

function advanceLunge(b,dt){
  const step=Math.min(b.lane,dt*(b.phase===2?1320:1110));
  const dx=Math.cos(b.angle),dy=Math.sin(b.angle);
  b.trail.push({x:b.x,y:b.y,life:.19});
  for(let moved=0;moved<step;moved+=8){
    const stride=Math.min(8,step-moved);
    const x=b.x+dx*stride,y=b.y+dy*stride;
    if(blocked(x,y,b.radius)){b.lane=0;break}
    b.x=x;b.y=y;b.lane-=stride;
    for(const q of game.players){
      if(q.dead||b.struck.has(q.id)||Math.hypot(q.x-x,q.y-y)>54||!hasClearShot(b,q))continue;
      if(parryEnemyContact(q,b)){
        b.state="move";b.time=.68;b.cycle++;b.flash=0;return;
      }
      b.struck.add(q.id);hurtPlayer(q,b.cfg.damage);
    }
  }
  if(b.lane>.001)return;
  b.state="move";
  if(--b.combo>0){b.time=.36;b.repeat=true}
  else{b.time=.58/b.rate;b.cycle++}
}

// Cyan arcs and rushes permit contact parries. Red ground marks require evasion.
function runFinalPattern(b,p,dt){
  const c=b.cfg,duel=b.bossId==="hidden",fast=duel&&b.phase===2;
  b.time-=dt;b.clock+=dt;
  b.trail=b.trail.filter(t=>(t.life-=dt)>0);
  b.flash=Math.max(0,(b.flash||0)-dt);
  if(duel){
    const old=b.track,keep=old?.id===p.id&&dt>0&&Math.hypot(p.x-old.x,p.y-old.y)<=dt*300;
    const a=1-Math.exp(-dt*16);
    b.track={id:p.id,x:p.x,y:p.y,
      vx:keep?old.vx*(1-a)+a*(p.x-old.x)/dt:0,
      vy:keep?old.vy*(1-a)+a*(p.y-old.y)/dt:0};
    if(b.state==="lunge")return advanceLunge(b,dt);
  }
  if(b.state==="move"){
    b.angle=Math.atan2(p.y-b.y,p.x-b.x);
    if(!hasClearShot(b,p)){
      if(!b.planAt || b.clock>=b.planAt){
        b.planAt=b.clock+.28;
        b.waypoint=simplifyEnemyPath(findPath(b.x,b.y,b.radius,p),b.x,b.y,b.radius)[0];
      }
      if(b.waypoint){
        const dx=b.waypoint.x-b.x,dy=b.waypoint.y-b.y;
        const scale=Math.min(1,(duel?c.dash:135)*dt/Math.max(1,Math.hypot(dx,dy)));
        moveEntity(b,dx*scale,dy*scale,b.radius);
      }
    }else if(duel&&b.time>.1){
      const d=Math.hypot(p.x-b.x,p.y-b.y);
      const a=b.angle+(d>100?0:(b.cycle%2?1:-1)*1.55);
      if(!b.trail.length||b.trail.at(-1).life<.24)b.trail.push({x:b.x,y:b.y,life:.3});
      moveEntity(b,Math.cos(a)*c.dash*dt*(fast?1.25:1),Math.sin(a)*c.dash*dt*(fast?1.25:1),b.radius);
    }
  }
  if(b.state==="spin"){
    if(b.time<=b.nextShot){
      for(let i=0;i<5;i++)regionShot(b,b.angle+i*Math.PI*2/5,c.speed);
      b.angle+=.21;b.nextShot-=.17;
    }
    if(b.time>0)return;
  }else if(b.time>0)return;
  else if(b.repeat){
    b.repeat=false;b.attack="slash";b.state="warn";b.time=b.duration=fast?.42:.54;
    planRevenantSlash(b,p);return;
  }else if(b.state!=="warn"){
    const sequence=duel?(fast?["blade","slash","nova","blade","slash","slash"]:["blade","slash","nova","slash"]):["spin","nova","fan","wave"];
    b.attack=sequence[b.cycle%sequence.length];
    b.angle=Math.atan2(p.y-b.y,p.x-b.x);
    b.state="warn";b.time=b.attack==="nova"?1.08:c.warning*(fast?.77:1);
    b.duration=b.time;
    b.marks=b.attack==="nova"?game.players.filter(q=>!q.dead).map(q=>({x:q.x,y:q.y,r:duel?(fast?136:120):148})):[];
    b.combo=b.attack==="slash"?(fast?4:2):1;
    if(b.attack==="slash")planRevenantSlash(b,p);
    if(duel&&b.attack==="nova"){
      const v=b.track;
      if(Math.hypot(v.vx,v.vy)>110){
        const x=p.x+v.vx*.93,y=p.y+v.vy*.93;
        if(!blocked(x,y,8))b.marks.push({x,y,r:fast?121:105});
      }
    }
    return;
  }else{
    playSfx("enemyShot");
    if(b.attack==="lunge"){
      b.state="lunge";b.struck=new Set();b.flash=.25;return advanceLunge(b,dt);
    }
    if(b.attack==="spin"){b.state="spin";b.time=b.nextShot=1.22;return}
    b.flash=.25;
    if(b.attack==="nova"){
      for(const m of b.marks){
        burst(m.x,m.y,c.color,22);
        for(const q of game.players)if(Math.hypot(q.x-m.x,q.y-m.y)<m.r)hurtPlayer(q,c.damage);
      }
    }else if(b.attack==="slash"){
      for(const q of game.players){
        if(b.hp<=0)return;
        if(q.dead||Math.hypot(q.x-b.x,q.y-b.y)>140||Math.cos(Math.atan2(q.y-b.y,q.x-b.x)-b.angle)<.32||!hasClearShot(b,q))continue;
        if(parryEnemyContact(q,b)){b.combo=1;break}
        hurtPlayer(q,c.damage);
      }
      if(--b.combo>0){b.state="move";b.time=.36;b.repeat=true;return}
    }else if(b.attack==="blade"){
      const spread=fast?3:2;
      for(let i=-spread;i<=spread;i++)regionShot(b,b.angle+i*c.bladeStep,c.speed,0,"blade",c.damage);
    }else if(b.attack==="fan"){
      regionFan(b,11,.16,c.speed*1.22);
      // Two flanking lanes leave the central dodge route clear.
      for(const side of [-1,1])for(let i=0;i<3;i++)regionShot(b,b.angle,188,side*(105+20*i),"wall");
    }
    else for(let i=0;i<20;i++)regionShot(b,b.angle+i*Math.PI/10,180,0,"wave");
  }
  // The last salvo leaves the core vulnerable during recovery.
  b.cycle++;b.state=!duel&&b.attack==="wave"?"open":"move";
  b.time=Math.max(.26,c.period*(fast?.8:1)/b.rate-b.duration);
}
function beginVictory(enemy){
  const s=game.expedition,id=enemy.bossId;
  for (const player of game.players) expeditionCards.cancelSkillEffects(player);
  game.bullets=[];game.beams=[];s.grenades=[];s.meleeEffects=[];
  if (s.race) {
    s.raceVictoryPending = true;
    return;
  }
  const [name,color,total,parts]=OUTROS[id];
  let skip=false;
  try{skip=!!localStorage.getItem(EXP_SAVE_KEY+".seen."+id)}catch{}
  s.outro={id,name,color,total,parts,skip,actor:{...enemy,trail:[],destination:null,state:"defeat",flash:0},volume:bgm.volume};
  s.victory=s.transitionLock=total;
  resetExpInput();
}

function finishExpeditionVictory(s) {
  if (s.rematch) {
    s.rematch = null;
    fieldNotice(expText("再戦クリア","Rematch complete")+" · "+rematchRewardLabel(s.rematchPayout));
    delete s.rematchPayout;
  } else if (s.finale || REGION_BOSSES[expeditionRoom()?.bossId]) {
    burst(800,500,"#ffdc83",30);
    if (s.race && s.finale === "north") {
      const status = s.race.invalid ? expText("記録対象外","Unranked")
        : s.race.error ? expSaveError() : s.race.best ? expText("自己ベスト更新","New personal best") : "";
      fieldNotice(["NEXUS CLEAR",raceClock(s.race.finish),status].filter(Boolean).join(" · "));
    } else {
      fieldNotice(s.northNotice ? expText("北門解放 ・ 中央に討伐報酬","North gate open · Reward at center")
        : expText("部屋中央に討伐報酬","Reward at chamber center"));
    }
    s.messageTimer=4;s.northNotice=false;
    if(s.finale){playSfx(s.finale==="north"?"complete":"revenantDown");s.finale=null}
  }
}
function skipOutro(){
  const s=game.expedition;
  if(!s?.victory||!s.outro.skip||s.outro.total-s.victory<.4)return;
  if(s.finale==="north"&&s.victory>4.4){s.victory=4.4;return}
  s.victory=.001;
}
function spawnRegionBoss(room, restoring = false){
  const s=game.expedition,id=room.route,base=REGION_BOSSES[id];
  if(!base || (s.bosses.includes(id)&&s.rematch!==id))return;
  const cfg=id==="hidden" && s.run.loop>=RUN_SCALE.cap ? {...base,damage:6} : base;
  const rank=["hidden","north"].includes(id)?0:EXP_ROUTE_TIERS.indexOf(s.routeTiers[id]),scale=REGION_SCALE[rank];
  const hp=Math.ceil(cfg.hp*scale.hp*s.scale.boss*(game.players.length>1?1.5:1)-1e-8);
  game.enemies.push({type:"boss",bossId:id,regional:true,cfg,rank,hp,maxHp:hp,
    x:800,y:500,radius:cfg.radius,color:cfg.color,angle:id==="east"?Math.PI:0,
    state:"intro",time:s.race?0:1.65,phase:1,cycle:0,rate:scale.rate*s.scale.rate,touchCooldown:0,fireCooldown:0,
    trail:[],clock:0,repairLeft:Math.floor(hp*(cfg.budget||0)),repairIn:cfg.interval});
  if(id==="north")setNexusForm(game.enemies.at(-1));
  achievements.bossEncounter(game.enemies.at(-1), restoring);
}
function linkedUnits(b){
  return game.enemies.filter(e=>e.leader===b&&e.hp>0);
}
function regionalDamage(b,amount,source){
  if(b.bossId==="north"&&b.phase===4&&b.state==="open")return amount*1.4;
  if((b.style||b.bossId)==="east"){
    if(b.state==="open")return amount*b.cfg.exposed;
    if(source && Math.cos(Math.atan2(source.y-b.y,source.x-b.x)-b.angle)>.32)
      return amount*b.cfg.shield;
  }
  if((b.style||b.bossId)==="south"&&linkedUnits(b).some(u=>u.role==="guard"))return amount*(1-b.cfg.guard);
  return amount;
}
function regionShot(e,angle,speed,offset=0,shape="orb",damage=1){
  const x=Math.cos(angle),y=Math.sin(angle),r=shape==="orb"?6:10;
  const px=e.x+x*(e.radius+r)-y*offset,py=e.y+y*(e.radius+r)+x*offset;
  if(blocked(px,py,r))return;
  game.bullets.push({owner:"enemy",source:e,x:px,y:py,radius:r,life:5,damage,
    vx:x*speed,vy:y*speed,color:shape==="orb"?"#ff617b":"#ff9548",regionShape:shape});
}
function regionFan(e,n,step,speed){
  for(let i=0;i<n;i++)regionShot(e,e.angle+(i-(n-1)/2)*step,speed);
}
function regionPoint(origin,radius,minDistance,offset,size=34){
  for(let i=0;i<24;i++){
    const a=offset+i*2.4,d=radius+(i%3)*48;
    const x=origin.x+Math.cos(a)*d,y=origin.y+Math.sin(a)*d;
    if(!blocked(x,y,size)&&game.players.every(p=>p.dead||Math.hypot(x-p.x,y-p.y)>minDistance)
      &&game.enemies.every(e=>e.hp<=0||Math.hypot(x-e.x,y-e.y)>e.radius+58))return {x,y};
  }
  return null;
}
function callUnit(b,role,index){
  const point=regionPoint(b,role==="echo"?220:153,132,b.clock+index*2.1,role==="echo"?b.radius:34);
  if(!point)return;
  const hp=role==="echo"?2:role==="guard"?b.cfg.guardHp:b.cfg.unitHp;
  const color={repair:"#72ffb6",guard:"#7fc4ff",gun:"#ffa577",echo:"#77ebff"}[role];
  game.enemies.push({...point,type:"satellite",role,leader:b,hp,maxHp:hp,
    radius:role==="echo"?(b.bossId==="north"?b.radius:28):18,color,angle:b.angle,touchCooldown:0,fireCooldown:0,fireIn:1.8+index*.45});
  recordExpeditionEncounters([game.enemies.at(-1)]);
  burst(point.x,point.y,color,9);
}
function disperseUnits(b){
  for(const u of linkedUnits(b)){u.hp=0;burst(u.x,u.y,u.color,8)}
}
function runUnit(u,dt){
  const b=u.leader;
  if(b.hp<=0){u.hp=0;return}
  if(b.state==="shift"||u.role!=="gun")return;
  const p=nearestPlayer(u.x,u.y);
  if(!p)return;
  u.fireIn-=dt;
  if(u.fireIn>.56)u.angle=Math.atan2(p.y-u.y,p.x-u.x);
  if(u.fireIn<=0){
    regionFan(u,b.phase===2?3:1,.24,245);
    playSfx("enemyShot");u.fireIn=b.cfg.gunPeriod/b.rate;
  }
}
function prepareRegionAttack(b,p){
  const c=b.cfg,second=b.phase===2;
  b.state="warn";b.time=c.warning;
  b.angle=Math.atan2(p.y-b.y,p.x-b.x);
  if((b.style||b.bossId)==="east"){
    b.attack=["fan","wave","wall"][b.cycle%3];
  }else if((b.style||b.bossId)==="west"){
    const blink=b.cycle%Math.max(2,c.blink-b.rank-Number(second))===0;
    if(blink){
      disperseUnits(b);
      for(let i=0;i<c.images+b.rank+Number(second);i++)callUnit(b,"echo",i);
    }
    b.destination=blink?regionPoint(p,300,225,b.clock,b.radius):null;
    b.attack=b.destination?"blink":"cross";
    for(const u of linkedUnits(b))u.angle=Math.atan2(p.y-u.y,p.x-u.x);
  }else{
    const due=b.cycle>=(b.nextLink??0) && b.clock+c.warning>=(b.linkReady??0);
    b.attack=due?"link":"bloom";
  }
}
function fireRegionAttack(b){
  const c=b.cfg,k=b.rank,second=b.phase===2;
  playSfx("enemyShot");
  if((b.style||b.bossId)==="east"){
    if(b.attack==="fan" || (second && b.attack==="wave"))
      regionFan(b,c.fan+2*k+(second?2:0),.17,c.speed);
    if(b.attack==="wave" || (second && b.attack==="fan")){
      const n=c.ring+k*2;
      for(let i=0;i<n;i++)regionShot(b,b.angle+Math.PI*2*(i+.5)/n,157,0,"wave");
    }
    if(b.attack==="wall"){
      const side=b.cycle%2?1:-1;
      for(let i=0;i<c.wall+k+(second?2:0);i++)
        for(const sign of [-1,1])regionShot(b,b.angle,190,side*66+sign*(62+i*20),"wall");
      if(second)regionFan(b,3,.33,c.speed);
    }
    b.state="open";b.time=c.openTime;
  }else if((b.style||b.bossId)==="west"){
    if(b.destination){
      burst(b.x,b.y,c.color,16);Object.assign(b,b.destination);b.destination=null;
      burst(b.x,b.y,c.color,18);
      const p=nearestPlayer(b.x,b.y);
      if(p)b.angle=Math.atan2(p.y-b.y,p.x-b.x);
      b.attack="cross";b.time=c.arrivalDelay;
      return;
    }
    regionFan(b,c.fan+(second?2:0),.22,c.speed);
    for(const u of linkedUnits(b))regionFan(u,second?2:1,.32,c.speed*.76);
  }else{
    if(b.attack==="link" && b.clock<(b.linkReady??0))b.attack="bloom";
    if(b.attack==="link"){
      disperseUnits(b);
      const formation=c.formations[(b.formation??0)%c.formations.length];
      b.formation=(b.formation??0)+1;
      b.nextLink=b.cycle+c.summonEvery;
      formation.slice(0,Math.min(c.limit,2+k+Number(second))).forEach((role,i)=>callUnit(b,role,i));
    }
    const n=c.petals+2*k;
    for(let i=0;i<n;i++){
      const angle=b.angle+2*Math.PI*i/n;
      regionShot(b,angle,c.speed);
      if(second)regionShot(b,angle+.16,c.speed*.74);
    }
    if(b.attack==="bloom")for(const u of linkedUnits(b)){
      if(u.role!=="gun")regionShot(u,b.angle,c.speed);
    }
  }
  b.cycle++;
  // Reserve the next telegraph inside the attack period, including the blink landing.
  const blinkNext=(b.style||b.bossId)==="west" && b.cycle%Math.max(2,c.blink-b.rank-Number(second))===0;
  b.rest=c.period/(b.rate*(second?1.16:1))-c.warning-(b.state==="open"?b.time:0)
    -(blinkNext?c.arrivalDelay:0);
  b.rest=Math.max(.12,b.rest);
  if(b.state!=="open"){b.state="move";b.time=b.rest}
}
function runRegionBoss(b,dt){
  const p=enemyTarget(b,dt);
  if(!p)return;
  if(b.bossId==="hidden"||b.bossId==="north"){
    if(advanceFinalPhase(b))return;
    if(b.bossId==="hidden"||b.phase===4)return runFinalPattern(b,p,dt);
  }
  const c=b.cfg,west=(b.style||b.bossId)==="west";
  b.clock+=dt;b.time-=dt;
  b.trail=b.trail.filter(t=>(t.life-=dt)>0);
  if(!b.style&&b.phase===1&&b.hp<=b.maxHp*.5){
    b.phase=2;b.state="shift";b.time=1.4;b.destination=null;
    if(b.bossId!=="south")b.cycle=0;
    game.bullets=game.bullets.filter(v=>v.owner!=="enemy");
    burst(b.x,b.y,b.color,28);
  }
  if(b.state==="intro"||b.state==="shift"){
    if(b.time<=0)prepareRegionAttack(b,p);
    return;
  }
  if((b.style||b.bossId)==="south"){
    b.repairIn-=dt;
    if(b.repairIn<=0 && b.hp<b.maxHp && b.repairLeft>0 && linkedUnits(b).some(u=>u.role==="repair")){
      const amount=Math.min(c.repair,b.repairLeft,b.maxHp-b.hp);
      b.hp+=amount;b.repairLeft-=amount;b.repairIn=c.interval;burst(b.x,b.y,b.color,10);
    }
  }
  if(b.state==="move"){
    b.angle=Math.atan2(p.y-b.y,p.x-b.x);
    const distance=Math.hypot(p.x-b.x,p.y-b.y);
    if(west){
      const stride=.24+.035*b.rank+.045*(b.phase-1);
      const beat=b.time%(1.14-.1*b.rank-.15*(b.phase-1));
      if(beat<stride){
        if(!b.trail.length || b.trail.at(-1).life<.24)b.trail.push({x:b.x,y:b.y,life:.3});
        const angle=b.angle+(b.cycle%2?1:-1)*(distance>440?.8:1.95);
        moveEntity(b,Math.cos(angle)*c.dash*dt,Math.sin(angle)*c.dash*dt,b.radius);
      }
    }else if(distance>270||!hasClearShot(b,p)){
      // Reuse the navigation grid when a pillar interrupts the approach.
      if(!b.planAt || b.clock>=b.planAt){
        b.planAt=b.clock+.4;
        b.waypoint=canMoveDirect(b.x,b.y,p.x,p.y,b.radius)?null:
          simplifyEnemyPath(findPath(b.x,b.y,b.radius,p),b.x,b.y,b.radius)[0];
      }
      const goal=b.waypoint||p;
      const step=Math.min(((b.style||b.bossId)==="east"?94:72)*dt,Math.hypot(goal.x-b.x,goal.y-b.y));
      const heading=Math.atan2(goal.y-b.y,goal.x-b.x);
      moveEntity(b,Math.cos(heading)*step,Math.sin(heading)*step,b.radius);
    }
    if(b.time<=0)prepareRegionAttack(b,p);
  }else if(b.state==="open"&&b.time<=0){
    b.state="move";b.time=b.rest;
  }else if(b.state==="warn"&&b.time<=0)fireRegionAttack(b);
  if(b.touchCooldown<=0 && Math.hypot(p.x-b.x,p.y-b.y)<p.radius+b.radius){
    if(!parryEnemyContact(p,b))hurtPlayer(p);
    b.touchCooldown=.95;
  }
}

function fireBossSplitShot(enemy, target) {
  playSfx("enemyShot");
  const dir = normalize(target.x - enemy.x, target.y - enemy.y);
  const speed = 255 + waveForAttackSpeed() * 5;
  fireSplitterProjectile(enemy, dir.x, dir.y, speed);
}

function fireBossShotgunSplit(enemy, target) {
  playSfx("enemyShot");
  const baseAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const pelletCount = 7;
  const spread = 0.85;
  const speed = 255 + waveForAttackSpeed() * 5;
  for (let i = 0; i < pelletCount; i++) {
    const angle = baseAngle + (i / (pelletCount - 1) - 0.5) * spread;
    fireSplitterProjectile(enemy, Math.cos(angle), Math.sin(angle), speed);
  }
}

function splitBossBullet(bullet) {
  const pelletCount = 12;
  const speed = 190;
  for (let i = 0; i < pelletCount; i++) {
    const angle = i / pelletCount * Math.PI * 2;
    game.bullets.push({
      x: bullet.x, y: bullet.y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      radius: 5, owner: "enemy", damage: 1, life: 3,
      source: bullet.source, color: "#ff85d5"
    });
  }
  burst(bullet.x, bullet.y, "#e6a2ff", 12);
}

function fireBossShotgun(enemy, target) {
  playSfx("enemyShot");
  const baseAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const pelletCount = 7;
  const spread = 0.85;
  for (let i = 0; i < pelletCount; i++) {
    const angle = baseAngle + (i / (pelletCount - 1) - 0.5) * spread;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const speed = 280;
    game.bullets.push({
      x: enemy.x + dirX * (enemy.radius + 3),
      y: enemy.y + dirY * (enemy.radius + 3),
      vx: dirX * speed, vy: dirY * speed,
      radius: 6, owner: "enemy", damage: 1, life: 3.5,
      source: enemy, color: "#ff718f"
    });
  }
}

function fireAirstrikeBossShotgun(enemy, target) {
  playSfx("enemyShot");
  const baseAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const pelletCount = 3;
  const spacing = 0.13 * 1.2;
  const speed = 245 + waveForAttackSpeed() * 10;
  for (let i = 0; i < pelletCount; i++) {
    const angle = baseAngle + (i - (pelletCount - 1) / 2) * spacing;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    game.bullets.push({
      x: enemy.x + dirX * (enemy.radius + 3),
      y: enemy.y + dirY * (enemy.radius + 3),
      vx: dirX * speed, vy: dirY * speed,
      radius: 6, owner: "enemy", damage: 1, life: 3.5,
      source: enemy, color: "#ff5968"
    });
  }
}

function fireAirstrikeBossArmorBarrage(enemy) {
  playSfx("enemyShot");
  const pelletCount = 24;
  const speed = 420;
  for (let i = 0; i < pelletCount; i++) {
    const angle = i / pelletCount * Math.PI * 2;
    game.bullets.push({
      x: enemy.x + Math.cos(angle) * (enemy.radius + 3),
      y: enemy.y + Math.sin(angle) * (enemy.radius + 3),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 6, owner: "enemy", damage: 1, life: 2,
      source: enemy, color: "#ffad62"
    });
  }
  enemy.armorPulse = 0.55;
  burst(enemy.x, enemy.y, "#ffad62", 20);
}

function fireMirrorBoss(enemy, target) {
  playSfx("enemyShot");
  const upgrades = enemy.mirrorUpgrades;
  const dir = normalize(target.x - enemy.x, target.y - enemy.y);
  const baseAngle = Math.atan2(dir.y, dir.x);
  const { pelletCount, spacing: pelletSpacing } = spreadPattern(upgrades.spread);
  const damage = 1 + upgrades.damage * 0.5;
  const speed = 420;
  for (let i = 0; i < pelletCount; i++) {
    const angle = baseAngle + (i - (pelletCount - 1) / 2) * pelletSpacing;
    game.bullets.push({
      x: enemy.x + Math.cos(angle) * (enemy.radius + 3),
      y: enemy.y + Math.sin(angle) * (enemy.radius + 3),
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      speed, turnRate: upgrades.homing * 1.6,
      radius: 5, owner: "enemy", damage,
      life: upgrades.homing > 0 ? 1.6 + upgrades.homing * 0.12 : 1.4,
      source: enemy, homingTarget: upgrades.homing > 0 ? target : null,
      ricochetsRemaining: upgrades.ricochet,
      piercesRemaining: upgrades.piercing,
      hitPlayers: new Set(), color: "#ffe078"
    });
  }
}

function updateMirrorBossSkill(enemy) {
  if (!enemy.mirrorSkill || enemy.activeCooldown > 0) return;
  if (enemy.mirrorSkill === "autoParry") {
    enemy.activeParryTimer = 3 * MIRROR_ABILITY_SCALE;
    enemy.activeCooldown = 10;
    burst(enemy.x, enemy.y, "#fff08a", 14);
    return;
  }
  if (enemy.mirrorSkill === "armor") {
    const armorRadius = 135 * MIRROR_ABILITY_SCALE;
    const underAttack = game.bullets.some((bullet) =>
      bullet.owner === "player" && Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) <= armorRadius
    );
    if (!underAttack) return;
    enemy.activeCooldown = 10;
    for (const bullet of game.bullets) {
      if (bullet.owner === "player" && Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) <= armorRadius) {
        bullet.life = 0;
      }
    }
    const damage = 1 + enemy.mirrorUpgrades.damage * 0.5;
    const pelletCount = 18 * MIRROR_ABILITY_SCALE;
    for (let i = 0; i < pelletCount; i++) {
      const angle = i / pelletCount * Math.PI * 2;
      const speed = 390;
      game.bullets.push({
        x: enemy.x + Math.cos(angle) * 20, y: enemy.y + Math.sin(angle) * 20,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        radius: 5, owner: "enemy", damage, life: 1.4,
        source: enemy, color: "#8fe9ff"
      });
    }
    enemy.armorPulse = 0.4;
    burst(enemy.x, enemy.y, "#8fe9ff", 18);
    return;
  }
  if (enemy.mirrorSkill === "dodge") {
    const dodgeDistance = 120 * MIRROR_ABILITY_SCALE;
    const threat = game.bullets.find((bullet) =>
      bullet.owner === "player"
      && Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) < enemy.radius + 90 * MIRROR_ABILITY_SCALE
    );
    if (!threat) return;
    const direction = normalize(-threat.vx, -threat.vy);
    let x = enemy.x, y = enemy.y;
    for (let distance = 8; distance <= dodgeDistance; distance += 8) {
      const nextX = enemy.x + direction.x * distance;
      const nextY = enemy.y + direction.y * distance;
      const overlapsPlayer = game.players.some((player) =>
        !player.dead && Math.hypot(player.x - nextX, player.y - nextY) < player.radius + enemy.radius
      );
      if (blocked(nextX, nextY, enemy.radius) || overlapsPlayer) break;
      x = nextX;
      y = nextY;
    }
    if (x === enemy.x && y === enemy.y) return;
    enemy.x = x;
    enemy.y = y;
    enemy.dodgeInvulnerable = 0.25 * MIRROR_ABILITY_SCALE;
    enemy.activeCooldown = 10;
    burst(x, y, "#8fe9ff", 12);
  }
}

function updateArmorSplitterBossSkill(enemy) {
  if (enemy.activeCooldown > 0) return;
  const underAttack = game.bullets.some((bullet) =>
    bullet.owner === "player" && Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) <= 135
  );
  if (!underAttack) return;
  enemy.activeCooldown = 10;
  fireArmorSplitterBossBarrage(enemy);
}

function fireArmorSplitterBossBarrage(enemy) {
  playSfx("enemyShot");
  for (const bullet of game.bullets) {
    if (bullet.owner === "player" && Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) <= 135) {
      bullet.life = 0;
    }
  }
  for (let i = 0; i < 18; i++) {
    const angle = i / 18 * Math.PI * 2;
    const speed = 390;
    game.bullets.push({
      x: enemy.x + Math.cos(angle) * 20,
      y: enemy.y + Math.sin(angle) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 5, owner: "enemy", damage: 1, life: 1.4,
      source: enemy, color: "#ffad62"
    });
  }
  enemy.armorPulse = 0.4;
  burst(enemy.x, enemy.y, "#ffad62", 18);
}

function queueAirstrikeWarnings(enemy) {
  const radius = enemy.radius + 12;
  for (const player of game.players) {
    if (!player.dead) {
      enemy.airstrikes.push({
        x: player.x, y: player.y, radius,
        duration: AIRSTRIKE_WARNING_DURATION,
        timeLeft: AIRSTRIKE_WARNING_DURATION,
        detonated: false
      });
    }
  }
}

function updateAirstrikeWarnings(enemy, dt) {
  const detonations = [];
  for (const strike of enemy.airstrikes) {
    strike.timeLeft -= dt;
    if (!strike.detonated && strike.timeLeft <= 0) {
      playSfx("enemyShot");
      strike.detonated = true;
      strike.timeLeft = 0.25;
      detonations.push(strike);
      burst(strike.x, strike.y, "#ff334f", 24);
    }
  }
  for (const player of game.players) {
    if (!player.dead && detonations.some((strike) =>
      Math.hypot(player.x - strike.x, player.y - strike.y) <= strike.radius + player.radius
    )) {
      hurtPlayer(player);
    }
  }
  enemy.airstrikes = enemy.airstrikes.filter((strike) => strike.timeLeft > 0);
}

function updateAirstrikeBoss(enemy, dt) {
  enemy.airstrikeCooldown -= dt;
  enemy.armorBarrageCooldown -= dt;
  if (enemy.airstrikeCooldown <= 0) {
    queueAirstrikeWarnings(enemy);
    enemy.airstrikeCooldown = AIRSTRIKE_INTERVAL;
  }
  updateAirstrikeWarnings(enemy, dt);

  if (enemy.armorBarrageCooldown <= 0) {
    fireAirstrikeBossArmorBarrage(enemy);
    enemy.armorBarrageCooldown = 8;
  }
}

function fireChaosBossAttack(enemy, target) {
  playSfx("enemyShot");
  const attack = CHAOS_BOSS_ATTACKS[Math.floor(Math.random() * CHAOS_BOSS_ATTACKS.length)];
  enemy.lastChaosAttack = attack;
  if (attack === "shotgun") {
    fireBossShotgun(enemy, target);
  } else if (attack === "splitter") {
    fireBossSplitShot(enemy, target);
  } else if (attack === "beam") {
    enemy.chaosAttack = "beam";
    enemy.beamFiring = false;
    enemy.beamHeat = 0;
    enemy.beamOverheat = 0;
    enemy.beamDamageCooldown = 0;
    enemy.beamParryCooldown = 0;
    enemy.fireCooldown = 0;
    return;
  } else if (attack === "mirror") {
    updateMirrorBossSkill(enemy);
    if (enemy.mirrorUpgrades.beam > 0) {
      enemy.chaosAttack = "mirrorBeam";
      enemy.beamFiring = false;
      enemy.beamHeat = 0;
      enemy.beamOverheat = 0;
      enemy.beamDamageCooldown = 0;
      enemy.beamParryCooldown = 0;
      enemy.fireCooldown = 0;
      return;
    }
    fireMirrorBoss(enemy, target);
  } else if (attack === "armor") {
    fireArmorSplitterBossBarrage(enemy);
  } else if (attack === "splitShotgun") {
    fireBossShotgunSplit(enemy, target);
  } else if (attack === "airstrike") {
    queueAirstrikeWarnings(enemy);
  } else {
    fireAirstrikeBossArmorBarrage(enemy);
  }
  enemy.chaosAttackCooldown = 2 + Math.random() * 0.7;
}

function updateChaosBoss(enemy, target, distance, dt) {
  updateAirstrikeWarnings(enemy, dt);
  if (enemy.chaosAttack === "beam") {
    updateBeamBoss(enemy, target, dt);
    if (!enemy.beamFiring && enemy.beamOverheat <= 0 && enemy.beamHeat <= 0) {
      enemy.chaosAttack = null;
      enemy.chaosAttackCooldown = 1.1 + Math.random() * 0.6;
    }
    return;
  }
  if (enemy.chaosAttack === "mirrorBeam") {
    updateMirrorBossSkill(enemy);
    updateMirrorBeam(enemy, target, dt);
    if (!enemy.beamFiring && enemy.beamOverheat <= 0 && enemy.beamHeat <= 0) {
      enemy.chaosAttack = null;
      enemy.chaosAttackCooldown = 1.1 + Math.random() * 0.6;
    }
    return;
  }
  enemy.chaosAttackCooldown -= dt;
  if (enemy.chaosAttackCooldown <= 0 && distance < 700) {
    fireChaosBossAttack(enemy, target);
  }
}

function updateBeamBoss(enemy, target, dt) {
  enemy.beamDamageCooldown = Math.max(0, enemy.beamDamageCooldown - dt);
  enemy.beamParryCooldown = Math.max(0, enemy.beamParryCooldown - dt);
  if (enemy.beamOverheat > 0) {
    enemy.beamOverheat = Math.max(0, enemy.beamOverheat - dt);
    enemy.beamHeat = Math.max(0, enemy.beamHeat - BEAM_HEAT_CAPACITY / BEAM_OVERHEAT_DURATION * dt);
    if (enemy.beamOverheat === 0) enemy.beamHeat = 0;
    return;
  }
  if (!enemy.beamFiring) {
    enemy.beamHeat = Math.max(0, enemy.beamHeat - 0.35 * dt);
    if (enemy.fireCooldown > 0) return;
    enemy.beamFiring = true;
    achievements.startBeam(enemy);
    playSfx("beam");
  }

  enemy.beamHeat = Math.min(BEAM_HEAT_CAPACITY, enemy.beamHeat + dt);
  const beamWidth = 26;
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const segments = traceBeamSegments(enemy.x, enemy.y, angle, 900, beamWidth, 2);
  for (const segment of segments) {
    game.beams.push({ ...segment, color: "#5ae6ff", width: beamWidth });
  }

  let parryHit = null;
  const hitPlayers = new Set();
  for (let segmentIndex = 0; segmentIndex < segments.length && !parryHit; segmentIndex++) {
    for (const player of game.players) {
      if (player.dead) continue;
      const point = closestPointOnSegment(player.x, player.y, segments[segmentIndex]);
      if (point.distance > player.radius + beamWidth / 2) continue;
      if (player.activeParryTimer > 0 || shieldFacesBeam(player, segments[segmentIndex], beamWidth)) {
        parryHit = { player, point, segmentIndex };
        break;
      }
      hitPlayers.add(player);
    }
  }

  if (parryHit) {
    drawReflectedBeam(segments, parryHit, beamWidth);
    if (enemy.beamParryCooldown <= 0) {
      achievements.parryBeam(enemy, parryHit.player);
      playSfx("parry", parryHit.player.id);
      damageEnemy(enemy, 3 + (game.mode === "shield" ? parryHit.player.upgrades.beam * 0.5 : 0), null, null, parryHit.player.id, "parryDamage");
      burst(parryHit.player.x, parryHit.player.y, "#fff08a", 8);
      enemy.beamParryCooldown = 0.24;
    }
  } else if (enemy.beamDamageCooldown <= 0 && hitPlayers.size > 0) {
    for (const player of hitPlayers) hurtPlayer(player);
    enemy.beamDamageCooldown = 0.28;
  }

  if (enemy.beamHeat >= BEAM_HEAT_CAPACITY) {
    enemy.beamHeat = BEAM_HEAT_CAPACITY;
    enemy.beamFiring = false;
    enemy.beamOverheat = BEAM_OVERHEAT_DURATION;
  }
}

function updateMirrorBeam(enemy, target, dt) {
  const upgrades = enemy.mirrorUpgrades;
  enemy.beamDamageCooldown = Math.max(0, enemy.beamDamageCooldown - dt);
  if (enemy.beamOverheat > 0) {
    enemy.beamOverheat = Math.max(0, enemy.beamOverheat - dt);
    enemy.beamHeat = Math.max(0, enemy.beamHeat - BEAM_HEAT_CAPACITY / BEAM_OVERHEAT_DURATION * dt);
    if (enemy.beamOverheat === 0) enemy.beamHeat = 0;
    return;
  }
  if (!enemy.beamFiring) {
    enemy.beamHeat = Math.max(0, enemy.beamHeat - 0.35 * dt);
    if (enemy.fireCooldown > 0) return;
    enemy.beamFiring = true;
    achievements.startBeam(enemy);
    playSfx("beam");
  }

  enemy.beamHeat = Math.min(BEAM_HEAT_CAPACITY, enemy.beamHeat + dt);
  const beamWidth = 12;
  const baseAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const { pelletCount, spacing: pelletSpacing } = spreadPattern(upgrades.spread);
  const damage = 1 + upgrades.damage * 0.5;
  const hitPlayers = new Set();
  let parryHit = null;
  let parrySegments = null;

  for (let pellet = 0; pellet < pelletCount && !parryHit; pellet++) {
    const angle = baseAngle + (pellet - (pelletCount - 1) / 2) * pelletSpacing;
    const segments = traceBeamSegments(enemy.x, enemy.y, angle, 1000, beamWidth, upgrades.ricochet);
    for (const segment of segments) game.beams.push({ ...segment, color: "#ffe078", width: beamWidth });
    let targetHits = 0;
    for (let segmentIndex = 0; segmentIndex < segments.length && !parryHit; segmentIndex++) {
      const contacts = game.players.map((player) => ({
        player,
        point: closestPointOnSegment(player.x, player.y, segments[segmentIndex])
      }))
        .filter(({ player, point }) =>
          !player.dead && point.distance <= player.radius + beamWidth / 2
        )
        .sort((a, b) => a.point.progress - b.point.progress);
      for (const contact of contacts) {
        if (contact.player.activeParryTimer > 0
          || shieldFacesBeam(contact.player, segments[segmentIndex], beamWidth)) {
          parryHit = { player: contact.player, point: contact.point, segmentIndex };
          parrySegments = segments;
          break;
        }
        if (targetHits >= 1 + upgrades.piercing) break;
        if (!hitPlayers.has(contact.player)) {
          hitPlayers.add(contact.player);
          targetHits++;
        }
      }
    }
  }

  if (parryHit) {
    drawReflectedBeam(parrySegments, parryHit, beamWidth);
    if (enemy.beamParryCooldown <= 0) {
      achievements.parryBeam(enemy, parryHit.player);
      playSfx("parry", parryHit.player.id);
      damageEnemy(enemy, 3 + (game.mode === "shield" ? parryHit.player.upgrades.beam * 0.5 : 0), null, null, parryHit.player.id, "parryDamage");
      enemy.beamParryCooldown = 0.24;
    }
  } else if (hitPlayers.size > 0 && enemy.beamDamageCooldown <= 0) {
    for (const player of hitPlayers) hurtPlayer(player, damage);
    enemy.beamDamageCooldown = Math.max(
      0.08,
      0.24 * Math.pow(0.9, upgrades.beam - 1) * Math.pow(0.85, upgrades.fireRate)
    );
  }

  if (enemy.beamHeat >= BEAM_HEAT_CAPACITY) {
    enemy.beamHeat = BEAM_HEAT_CAPACITY;
    enemy.beamFiring = false;
    enemy.beamOverheat = BEAM_OVERHEAT_DURATION;
  }
}
