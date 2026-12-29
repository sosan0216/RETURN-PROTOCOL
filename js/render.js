"use strict";

// Canvas rendering, HUD, camera framing and visual caches.

const weaponPaths = new Map();
function drawExpeditionWeaponIcon(c, id, x, y, size, alpha = 1, held = false) {
  if (!expeditionArt[id]) return;
  const accent = expeditionArt[id][0];
  if (!weaponPaths.has(id)) weaponPaths.set(id, expeditionArt[id].slice(1).map(d => new Path2D(d)));
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  if (id === "sword" && !held) c.rotate(-0.33);
  c.scale(size / 120, size / 120);
  c.translate(-60, -30);
  const metal = c.createLinearGradient(0, 6, 0, 51);
  metal.addColorStop(0, "#f1faff");
  metal.addColorStop(1, "#829aad");
  const fills = ["#506679", metal, "#132331", accent];
  c.lineJoin = "round";
  weaponPaths.get(id).forEach((path, i) => {
    c.lineWidth = i ? 1 : 2;
    c.strokeStyle = i ? "#203242" : "#aec7d6";
    if (i < 3) c.stroke(path);
    else { c.shadowColor = accent; c.shadowBlur = size * 0.035; }
    c.fillStyle = fills[i];
    c.fill(path);
  });
  c.restore();
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewWidth = window.innerWidth;
  viewHeight = window.innerHeight;
  canvas.width = Math.round(viewWidth * dpr);
  canvas.height = Math.round(viewHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  applyMobileTouchLayout();
  renderTouchPreview();
}

function drawExpeditionGrenades() {
  if (!game.expedition?.grenades.length) return;
  for (const grenade of game.expedition.grenades) {
    const color = grenade.ownerPlayerId === 1 ? "#72e6d0" : "#6eafff";
    ctx.save();
    ctx.translate(grenade.x, grenade.y);
    const warning = grenade.fuse < 0.36;
    if (grenade.gravity && grenade.fuse <= grenade.gravity.duration) {
      ctx.strokeStyle = "#a6aaff99";
      ctx.setLineDash([7, 6]);
      ctx.beginPath(); ctx.arc(0, 0, grenade.gravity.radius, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = warning ? "#ffac70" : color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 16, -Math.PI / 2, Math.PI * (2 * grenade.fuse / EXPEDITION_GRENADE.fuse - 0.5));
    ctx.stroke();
    if (warning || grenade.bounce > 0) {
      ctx.save();
      ctx.globalAlpha = warning ? 0.35 + 0.25 * Math.sin(grenade.fuse * 44) : grenade.bounce * 5;
      ctx.beginPath();
      ctx.arc(0, 0, warning ? (grenade.radius ?? EXPEDITION_GRENADE.radius) : 32 - grenade.bounce * 150, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#ff885522";
      ctx.fill();
      ctx.restore();
    }
    ctx.rotate(grenade.angle);
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#152735";
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, EXPEDITION_GRENADE.rollRadius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#d9fff8";
    ctx.fillRect(-2, -8, 4, 16);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawExpeditionEchoes() {
  for (const player of game.players) {
    const echoes = expeditionCards.echoActors(player);
    if (!echoes) continue;
    for (const echo of echoes) {
      ctx.save();
      ctx.translate(echo.x, echo.y);
      ctx.rotate(echo.facing);
      ctx.globalAlpha *= .65;
      drawPilot(ctx, expPilotColor(player), player.radius, player.id, true);
      ctx.restore();
    }
  }
}

function drawExpeditionPassiveCards() {
  if (game.expedition.victory) return;
  ctx.save();
  for (const player of game.players) {
    const state = expeditionCards.passiveActors(player);
    if (!state) continue;
    const color = player.id === 1 ? "#9cf4cb" : "#98c5ff";
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    if (expeditionCards.shieldStatus(player)?.ready) {
      ctx.globalAlpha = .75;
      ctx.beginPath(); ctx.arc(player.x, player.y, player.radius + 7, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const { drone, orbitals } = state;
    if (drone) {
      ctx.fillStyle = "#142b35";
      ctx.fillRect(drone.x - 7, drone.y - 5, 14, 10);
      ctx.strokeRect(drone.x - 7, drone.y - 5, 14, 10);
      ctx.fillStyle = color;
      ctx.fillRect(drone.x - 2, drone.y - 1, 4, 2);
    }
    if (orbitals) {
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      for (const orbital of orbitals) {
        ctx.beginPath(); ctx.arc(orbital.x, orbital.y, 6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}

function drawExpeditionParryShockwaves() {
  const waves = game.expedition?.parryShockwaves;
  if (!waves?.length) return;
  const spec = EXPEDITION_PARRY_SHOCKWAVE;
  ctx.save();
  for (const wave of waves) {
    const fade = clamp(wave.life / spec.duration, 0, 1);
    const radius = wave.radius * (1 - .75 * fade * fade);
    if (wave.grandShock) {
      drawGrandShockwave(wave, radius, fade);
      continue;
    }
    ctx.strokeStyle = wave.playerId === 1 ? "#8fffe9" : "#b4d9ff";
    ctx.lineWidth = 2 + 3 * fade;
    ctx.globalAlpha = .82 * fade;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = .42 * fade;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, radius * .78, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGrandShockwave(wave, radius, fade) {
  const level = wave.grandShock;
  const color = wave.playerId === 1 ? "#ffe0a3" : "#c6ceff";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.globalAlpha = .24 * fade;
  ctx.beginPath();
  ctx.arc(wave.x, wave.y, wave.radius - .5, 0, 2 * Math.PI);
  ctx.stroke();

  ctx.lineWidth = 5 + level + 3 * fade;
  ctx.globalAlpha = .76 * fade;
  ctx.beginPath();
  ctx.arc(wave.x, wave.y, Math.min(radius, wave.radius - ctx.lineWidth / 2), 0, 2 * Math.PI);
  ctx.stroke();

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const count = 6 + level * 3;
  const travel = 1 - fade;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = .56 * fade;
  ctx.beginPath();
  for (let index = 0; index < count; index++) {
    const angle = 2 * Math.PI * index / count + wave.playerId * .19;
    const end = (wave.radius - 1) * (.28 + .72 * travel) * (index % 2 ? .90 : 1);
    const start = Math.max(0, end - 5 - level * 2);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    ctx.moveTo(wave.x + dx * start, wave.y + dy * start);
    ctx.lineTo(wave.x + dx * end, wave.y + dy * end);
  }
  ctx.stroke();
}

function drawExpeditionMeleeEffects() {
  for (const fx of game.expedition?.meleeEffects || []) {
    const p = game.players.find(player => player.id === fx.owner);
    if (!p || p.dead || expeditionWeaponId(p) !== "sword") continue;
    const age = fx.maxLife - fx.life;
    const sweep = time => {
      const u = clamp((time - 0.045) / 0.19, 0, 1);
      return fx.angle + fx.arc * (u * u * (3 - 2 * u) - 0.5);
    };
    const end = sweep(age);
    const recover = clamp((age - 0.235) / 0.095, 0, 1);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.shadowColor = fx.color;
    ctx.shadowBlur = 10;
    for (let i = 0; i < 18; i++) {
      const a = sweep(age - (i + 1) * 0.006);
      const b = sweep(age - i * 0.006);
      if (a === b) continue;
      ctx.globalAlpha = (1 - i / 18) * (1 - recover);
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 4 + 18 * (1 - i / 18);
      ctx.beginPath(); ctx.arc(0, 0, fx.range - 11, a, b + 0.003); ctx.stroke();
      ctx.strokeStyle = "#ecffff";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, fx.range - 2, a, b + 0.003); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    const delta = p.facing - end;
    ctx.rotate(end + recover * Math.atan2(Math.sin(delta), Math.cos(delta)));
    const reach = 44 + (fx.range - 44) * Math.min(1, age / 0.045, 1 - recover);
    drawExpeditionWeaponIcon(ctx, "sword", (reach + 10) / 2, 0, reach - 10, 1, true);
    ctx.restore();
  }
}

function expPilotColor(p) {
  return p.expeditionProgress?.color || (p.id===1?"#72e6d0":"#6eafff");
}

// +X is forward, matching the held weapon. Paths are cached in 15-unit pilot space.
const pilotArmor = [
  ["M-13 -8L-8 -11H7L16 -7L18 -4V4L16 7L7 11H-8L-13 8L-11 0Z", "#243649"],
  ["M-10 -8L-13 -10L-11 -15L-6 -17H5L10 -13L7 -9Z", "#3e566b"],
  ["M-10 8L-13 10L-11 15L-6 17H5L10 13L7 9Z", "#2e455b"]
].map(([path, fill]) => [new Path2D(path), fill]);
const pilotFacets = [
  ["M-11 -14L-6 -16H4L8 -13H-5L-8 -11Z", "#7b95a8"],
  ["M-10 10H7L9 13L4 15H-6Z", "#587387"],
  ["M-11 -7L-6 -9H7L12 -6L7 -3L-6 -4Z", "#547086"],
  ["M-9 5L6 4L12 6L7 9H-7Z", "#172635"],
  ["M7 -4L13 -7L16 -5V5L13 7L7 4Z", "#0b1b29"],
  ["M-8 -5L-4 -7H3L8 -3V3L3 7H-4L-8 5Z", "#091723"],
  ["M-6 -3L-3 -5H2L5 -2V2L2 5H-3L-6 3Z", null],
  ["M13 -5L15 -4V4L13 5Z M-9 -13H-4L-2 -11H-9Z M-9 11H-2L-4 13H-9Z", null],
  ["M-3 -2H2V2H-3Z", "#effbff"]
].map(([path, fill]) => [new Path2D(path), fill]);

function drawPilot(c, color, radius, id, echo = false) {
  c.save();
  c.scale(radius / 15, radius / 15);
  c.lineJoin = "round";
  c.lineWidth = 2;
  c.strokeStyle = "#08111b";
  for (const [path, fill] of pilotArmor) {
    c.stroke(path);
    c.fillStyle = fill;
    c.fill(path);
  }
  for (const [path, fill] of pilotFacets) {
    c.fillStyle = fill ?? color;
    c.fill(path);
  }
  // Rear marks distinguish partners even when they choose the same mirror color.
  c.fillStyle = "#a0b5c5";
  if (id === 2) {
    c.fillRect(-10, -4.5, 2, 3);
    c.fillRect(-10, 1.5, 2, 3);
  } else c.fillRect(-10, -1.5, 2, 3);
  if (echo) {
    c.lineWidth = 1.5;
    c.strokeStyle = id === 1 ? "#dac2ff" : "#94b4ff";
    c.setLineDash([4, 3]);
    for (const [path] of pilotArmor) c.stroke(path);
  }
  c.restore();
}
function drawCollapse(s){
  const {actor:b,color,id,parts,total}=s.outro;
  const age=total-s.victory,progress=clamp((age-.16)/(s.finale?1.9:1.05),0,1);
  if(progress>=1)return;
  ctx.save();
  ctx.globalAlpha=1-progress;
  if(b.regional)drawRegional(b);
  else{
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(b.x,b.y,b.radius,0,7);ctx.fill();
  }
  ctx.translate(b.x,b.y);ctx.strokeStyle=color;ctx.fillStyle=color;
  for(let i=0;i<parts;i++){
    const a=i*Math.PI*2/parts,k=clamp(progress*1.6-i/parts*.6,0,1);
    ctx.save();ctx.rotate(a);ctx.translate((b.radius||30)+k*(id==="west"?210:115),0);
    ctx.rotate(k*3);ctx.lineWidth=3;
    if(id==="south"){
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-90*k,0);ctx.stroke();
      ctx.strokeRect(-10,-10,20,20);
    }else if(id==="east"||id==="north"){
      ctx.fillStyle="#262639";ctx.fillRect(-9,-15,18,30);ctx.strokeRect(-9,-15,18,30);
    }else if(id==="west"){
      ctx.beginPath();ctx.moveTo(25,0);ctx.lineTo(-24,19);ctx.lineTo(-8,0);ctx.lineTo(-24,-19);ctx.closePath();ctx.stroke();
    }else ctx.fillRect(0,-2,id==="hidden"?3:26,4);
    ctx.restore();
  }
  ctx.lineWidth=2;
  for(let i=0;i<3;i++){
    ctx.beginPath();ctx.arc(0,0,Math.max(0,progress*240-i*28),0,7);ctx.stroke();
  }
  ctx.restore();
}
function drawVictory(left){
  const s=game.expedition,{id,name,total,color,skip}=s.outro;
  const age=total-left,main=id==="north",legend=id==="hidden",race=s.race;
  const w=Math.min(550,viewWidth*.92),h=Math.min(1,viewHeight/370);
  const fade=(from,d=.45)=>clamp((age-from)/d,0,1)*Math.min(1,left*3);
  ctx.save();
  ctx.globalAlpha=fade(legend?0:main?1.35:.18,main?.85:1);
  ctx.fillStyle=main?"#04060a":legend?"#04060adf":"#04060a55";
  ctx.fillRect(0,0,viewWidth,viewHeight);
  ctx.translate(viewWidth/2,viewHeight*.48);
  ctx.scale(1,h);
  ctx.textAlign="center";ctx.textBaseline="middle";
  function line(text,y,size,delay,ink="#effaff"){
    ctx.globalAlpha=fade(delay);ctx.fillStyle=ink;ctx.font="bold "+size+"px Segoe UI,sans-serif";
    ctx.fillText(text,0,y+10*(1-fade(delay)),w-20);
  }
  const reveal=main?2.25:legend?1.3:.45;
  const span=w*.48*fade(reveal,.6);
  ctx.globalAlpha=fade(reveal);
  ctx.fillStyle="#101923e8";ctx.fillRect(-w/2,main?-129:-51,w,main?267:102);
  ctx.fillStyle=color;ctx.fillRect(-span,main?-129:-51,2*span,2);
  if(main){
    line("R E T U R N   /   P R O T O C O L",-96,18,2.25,color);
    line("EXPEDITION COMPLETE",-54,34,2.85);
    const time=race?raceClock(race.finish):raceClock(Math.floor(s.seconds*1000));
    const pct=Math.round(100*EXPEDITION_ROOMS.filter(r=>s.roomStates[r.id].visited).length/EXPEDITION_ROOMS.length);
    line(time+"    ·    "+(race?"TIME ATTACK v"+race.ruleVersion+" / NORMAL":runLabel(s))+"    /    "+expText("周回 ","Cycle ")+(s.run.loop+1),-10,18,3.4,color);
    line(game.players.map(p=>"P"+p.id+" Lv."+p.expeditionProgress.level).join("   /   ")+"     "+expText("探索 ","MAP ")+pct+"%",24,16,3.6);
    line("BOSS × "+s.bosses.length+"     "+expText("死亡 ","DEATHS ")+s.run.deaths,50,16,3.8);
    if(race){
      const delta=race.diff==null?"":(race.diff===0?" ±":race.diff>0?" +":" −")+raceClock(Math.abs(race.diff));
      line(race.invalid?expText("開発機能使用・記録対象外","DEV · UNRANKED"):race.error?expSaveError():
        (race.best?"✦ NEW PERSONAL BEST ✦":"VS BEST")+delta,87,race.best?23:17,4.1,"#ffdc82");
      line(race.splits.slice(0,-1).map(x=>x.id.toUpperCase()+" "+raceClock(x.ms)).join("   "),117,12,4.3,color);
    }else if(s.freshUnlock)line("UNLOCKED   /   NEW GAME+   ·   TIME ATTACK",98,18,4.1,"#ffdc82");
  }else{
    line(s.northNotice?expText("北門解放","NORTH GATE UNLOCKED"):name,-19,15,reveal,color);
    line(legend?"LEGEND CONQUERED":"BOSS DEFEATED",16,30,reveal+.18);
    if(legend){
      ctx.globalAlpha=fade(1.7);drawExpeditionWeaponIcon(ctx,"sword",0,99,145);
      ctx.fillStyle="#ff9da8";
      for(let i=0;i<25;i++)ctx.fillRect(Math.sin(i*7)*88,140-(age*32+i*13)%78,2,3);
    }
  }
  ctx.restore();
  if(age<.82){
    ctx.save();ctx.globalAlpha=1-age/.82;ctx.fillStyle=color;
    const width=Math.min(480,viewWidth*.68)*(1-age/.82);
    ctx.fillRect((viewWidth-width)/2,90,width,4);ctx.restore();
  }
  if(skip){
    ctx.save();ctx.fillStyle="#eaffff";ctx.textAlign="center";ctx.font="bold 13px Segoe UI,sans-serif";
    ctx.fillText(expText("Enter / A / タップ  › スキップ","Enter / A / Tap  › Skip"),viewWidth/2,viewHeight-22);
    ctx.restore();
  }
}


function drawRegional(e){
  const b=e.leader||e,c=e.color,warn=b.state==="warn";
  function panel(points,fill,edge=c){
    ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);ctx.closePath();
    ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=edge;ctx.lineWidth=1.6;ctx.stroke();
  }
  function ring(x,y,r,color,width=2,start=0,end=Math.PI*2){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.arc(x,y,r,start,end);ctx.stroke();
  }
  function core(r){
    ctx.shadowColor=c;ctx.shadowBlur=16;
    ring(0,0,r,c,5);ring(0,0,r*.56,"#efffff",r);
    ctx.shadowBlur=0;
  }
  ctx.save();ctx.translate(e.x,e.y);
  if(e.leader && e.role!=="echo"){
    const x=b.x-e.x,y=b.y-e.y;
    ctx.strokeStyle=c+"91";ctx.setLineDash([6,7]);ctx.lineDashOffset=-b.clock*38;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(x,y);ctx.stroke();ctx.setLineDash([]);
    const u=b.clock%1;ring(x*u,y*u,3,c,3);
    panel([[-17,-10],[0,-19],[17,-10],[17,10],[0,19],[-17,10]],"#101e2a");
    ctx.fillStyle=c;
    if(warn&&b.attack==="bloom"&&e.role!=="gun"){
      ctx.save();ctx.rotate(b.angle);ctx.fillStyle="#ff907fa8";ctx.fillRect(20,-1,260,2);ctx.restore();
    }
    if(e.role==="repair"){ctx.fillRect(-3,-11,6,22);ctx.fillRect(-11,-3,22,6)}
    if(e.role==="guard")panel([[-10,-9],[10,-9],[8,4],[0,12],[-8,4]],"#3568a0");
    if(e.role==="gun"){
      ctx.rotate(e.angle);panel([[15,0],[-9,-11],[-5,0],[-9,11]],c);
      if(e.fireIn<.56)ctx.fillRect(16,-1,260,2);
    }
    ctx.restore();return;
  }
  if(b.bossId==="hidden"||b.bossId==="north"){
    const duel=b.bossId==="hidden",ghost=!!e.leader;
    if(!ghost){
      for(const t of b.trail){
        ctx.save();ctx.translate(t.x-b.x,t.y-b.y);ctx.globalAlpha=t.life*1.8;ctx.rotate(b.angle);
        panel([[-b.radius,-b.radius*.72],[b.radius,0],[-b.radius,b.radius*.72],[-b.radius*.5,0]],c);
        ctx.restore();
      }
      if(b.destination)ring(b.destination.x-b.x,b.destination.y-b.y,54+b.time*48,c,5);
      if(b.state==="shift"||b.state==="intro"){
        for(let i=0;i<3;i++)ring(0,0,b.radius+b.time*(50+40*i),c,3,b.clock+i*2,b.clock+i*2+1.7);
      }
      if((warn||b.flash>0)&&b.attack==="nova")for(const m of b.marks){
        const x=m.x-b.x,y=m.y-b.y;
        ctx.fillStyle=warn?"#ff254531":"#ff557eab";ctx.beginPath();ctx.arc(x,y,m.r,0,7);ctx.fill();
        ring(x,y,m.r,"#ff4768",4);if(warn)ring(x,y,m.r*b.time/b.duration,"#fff",2);
      }
    }
    ctx.rotate(e.angle);
    if(warn&&!b.destination&&b.attack!=="nova"){
      if(["wave","spin","link","bloom"].includes(b.attack))ring(0,0,e.radius+24+58*b.time,c,3);
      else if(b.attack==="slash"||b.attack==="lunge"){
        const progress=clamp(1-b.time/b.duration,0,1);
        const edge=b.time<=.12?"#ffffff":"#78efff";
        ctx.save();
        ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.fillStyle="#76ebff20";
        if(b.attack==="slash"){
          const arc=Math.acos(.32);
          const sector=r=>{
            ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,-arc,arc);ctx.closePath();
          };
          sector(140);ctx.fill();ctx.stroke();
          ctx.fillStyle="#55e6ff66";sector(140*progress);ctx.fill();
          ring(0,0,140*progress,edge,4,-arc,arc);
        }else{
          ctx.beginPath();ctx.roundRect(-54,-54,b.lane+108,108,54);ctx.fill();ctx.stroke();ctx.clip();
          const front=-54+(b.lane+108)*progress;
          ctx.fillStyle="#55e6ff66";ctx.fillRect(-54,-54,front+54,108);
          ctx.fillStyle=edge;ctx.fillRect(front-3,-54,4,108);
          for(let x=66;x<b.lane;x+=82){
            ctx.beginPath();ctx.moveTo(x,-12);ctx.lineTo(x+12,0);ctx.lineTo(x,12);ctx.stroke();
          }
        }
        ctx.restore();
      }else if(b.attack==="wall"){
        const mid=b.cycle%2?66:-66;
        ctx.strokeStyle=c;
        for(const sign of [-1,1])ctx.strokeRect(60,mid+sign*52,430,sign*80);
      }else{
        const half=b.attack==="fan"?.8:.55;
        const rays=b.attack==="blade"?Array.from({length:b.phase===2?7:5},(_,i)=>(i-b.phase-1)*b.cfg.bladeStep):[-half,0,half];
        for(const a of rays){
          ctx.save();ctx.rotate(a);ctx.fillStyle=c+"88";ctx.fillRect(20,-1,550,2);ctx.restore();
        }
      }
    }
    if(duel){
      const bodyScale = e.radius / 21;
      ctx.save();ctx.scale(bodyScale,bodyScale);
      panel([[-27,-16],[-9,-11],[7,-21],[17,-9],[16,10],[1,20],[-13,12],[-32,19],[-17,0]],"#100e1c");
      panel([[-9,-10],[8,-13],[18,0],[8,13],[-9,10]],"#3a2335");
      ctx.fillStyle="#ff4163";ctx.fillRect(7,-9,5,18);
      ctx.restore();
      if(b.state==="lunge")ring(0,0,48,"#ff718a",11,-1.6,1.6);
      if(b.flash>0&&b.attack==="slash")ring(0,0,126,b.phase===2?"#ff275d":"#ff7393",b.flash*56,-1.25,1.25);
      ctx.scale(bodyScale,bodyScale);
      ctx.translate(8,14);ctx.rotate(b.attack==="slash"&&b.flash>0?1.1-b.flash*9:-1);
      panel([[-10,-2],[3,-3],[10,-6],[69,0],[12,4],[3,2],[-10,2]],"#ffb7c0");
    }else{
      if(b.phase===4&&b.attack==="fan"&&warn){
        ctx.strokeStyle="#ff956a";for(const side of [-1,1])ctx.strokeRect(55,side*95,450,side*60);
      }
      if(b.phase===1&&b.state!=="open")ring(0,0,68,c,6,-1.24,1.24);
      if(b.phase===3&&linkedUnits(b).some(u=>u.role==="guard"))ring(0,0,70,"#7fc4ff",3);
      ctx.rotate(b.clock*(b.phase===4?1.65:.42)-e.angle);
      const gap=b.state==="open"?13:b.phase===4?9+(b.state==="shift"?b.time*38:0):0;
      for(let i=0;i<8;i++){
        ctx.rotate(Math.PI/4);ctx.save();ctx.translate(gap,0);
        panel([[21,-8],[45,-16],[56,0],[41,16],[22,8]],"#251d41");
        panel([[30,-6],[44,-10],[49,0],[38,6]],i%2?"#634782":"#312345");
        if(b.phase===4)panel([[58,-7],[85,0],[58,7]],"#ffb7fc");
        ctx.restore();
      }
      ring(0,0,31,c,2);
      if(!ghost)core(b.state==="open"?27:20+Math.sin(b.clock*6)*2);
    }
    ctx.restore();return;
  }
  if(e.regional){
    for(const t of b.trail){
      ctx.save();ctx.globalAlpha=t.life*1.5;ctx.translate(t.x-e.x,t.y-e.y);ctx.rotate(e.angle);
      panel([[30,0],[-23,-18],[-9,0],[-23,18]],"#72dcef66");ctx.restore();
    }
    if(b.destination){
      const x=b.destination.x-b.x,y=b.destination.y-b.y;
      ring(x,y,32,c,3);ring(x,y,35+b.time*58,c,2);
      ctx.fillStyle="#c2fbff";ctx.fillRect(x-46,y-1,92,2);ctx.fillRect(x-1,y-46,2,92);
    }
    if(b.state==="shift")ring(0,0,e.radius+(1.4-b.time)*130,c,4);
  }
  ctx.rotate(e.angle);
  if(warn && !b.destination){
    ctx.save();ctx.strokeStyle="#ff907fbd";ctx.lineWidth=2;ctx.setLineDash([12,8]);
    if(b.phase===2&&(b.style||b.bossId)==="east"){
      if(b.attack==="fan")ring(0,0,b.radius+24+b.time*60,"#ffad98",3);
      else{
        const half=b.attack==="wall"?.33:(4+b.rank)*.17;
        for(const a of [-half,0,half]){
          ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(540*Math.cos(a),540*Math.sin(a));ctx.stroke();
        }
      }
    }
    if(b.attack==="wall"){
      const mid=b.cycle%2?66:-66;
      for(const sign of [-1,1])ctx.strokeRect(60,mid+sign*52,410,sign*(b.cfg.wall+b.rank+(b.phase===2?2:0))*20);
    }else if(b.attack==="wave" || (b.style||b.bossId)==="south"){
      ring(0,0,b.radius+24+b.time*60,"#ffad98",3);
    }else{
      const limit=b.attack==="fan"?(3+b.rank+(b.phase===2?1:0))*.17:(b.phase===2?.44:.22);
      for(const a of [-limit,0,limit]){
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(650*Math.cos(a),650*Math.sin(a));ctx.stroke();
      }
    }
    ctx.restore();
  }
  if((b.style||b.bossId)==="east"){
    const open=b.state==="open";
    panel([[-55,-29],[-24,-50],[33,-39],[53,0],[33,39],[-24,50],[-55,29]],"#192334");
    for(const side of [-1,1]){
      ctx.save();ctx.scale(1,side);ctx.translate(0,open?14:0);
      panel([[-45,17],[32,9],[51,29],[29,54],[-34,49],[-55,30]],"#555665");
      panel([[-38,23],[25,19],[36,29],[22,39],[-31,37]],"#272936","#afa69a");
      for(let x=-23;x<13;x+=11){ctx.fillStyle=c;ctx.fillRect(x,26,6,6)}
      ctx.restore();
    }
    if(!open){ring(0,0,67,"#ff9d4555",14,-1.24,1.24);ring(0,0,68,c,4,-1.24,1.24)}
    core(open?23:9);
  }else if((b.style||b.bossId)==="west"){
    for(const sign of [-1,1]){
      panel([[32,0],[-31,sign*26],[-17,sign*5],[-25,0]],"#16324e");
      panel([[19,sign*4],[-25,sign*22],[-11,sign*9]],"#96dcef");
    }
    if(e.regional)core(9);else ring(0,0,6,"#437498");
  }else{
    ctx.rotate(b.clock*.45-e.angle);
    for(let i=0;i<6;i++){
      ctx.rotate(Math.PI/3);
      panel([[14,-7],[35,-20],[49,-8],[41,11],[25,15]],"#21493e");
      panel([[26,-6],[42,-9],[36,4]],"#99e696");
    }
    core(19);
    if(linkedUnits(b).some(u=>u.role==="guard"))ring(0,0,54,"#7cbcff",3);
  }
  ctx.restore();
}

function drawRegionHud(){
  if(expeditionRoom()?.kind!=="boss"&&!hiddenEncounter(expeditionRoom()?.id))return;
  const b=game.enemies.find(e=>e.regional&&e.hp>0);
  if(!b)return;
  const w=Math.min(480,viewWidth*.68),name=b.bossId==="hidden"?"REVENANT":TOWN_GUIDES[b.bossId].boss;
  const cues={lunge:["突進斬り・パリィ可","LUNGE · PARRY"],spin:["螺旋放射","SPIRAL"],nova:["離脱！","EVADE"],slash:["斬撃・パリィ可","SLASH · PARRY"],blade:["飛刃・パリィ可","BLADE · PARRY"],fan:["扇状射撃","FAN"],wave:["衝撃波","SHOCKWAVE"],wall:["移動障壁","BARRIER"],
    blink:["転移","BLINK"],cross:["一斉射撃","CROSSFIRE"],link:["召喚","SUMMON"],bloom:["連携射撃","LINK FIRE"]};
  const cue=b.state==="open"?expText("コア露出","CORE OPEN"):b.state==="warn"?expText(...cues[b.attack]):"";
  ctx.save();ctx.translate(viewWidth/2,70);
  ctx.fillStyle="#101923ed";ctx.fillRect(-w/2,0,w,30);
  ctx.fillStyle="#405365";ctx.fillRect(-w/2+6,20,w-12,5);
  ctx.fillStyle=b.color;ctx.fillRect(-w/2+6,20,(w-12)*b.hp/b.maxHp,5);
  ctx.textAlign="center";ctx.font="bold 13px Segoe UI,sans-serif";
  ctx.fillText(name+"   /   PHASE "+b.phase+"    "+Math.ceil(b.hp)+" / "+b.maxHp+"    "+cue,0,15,w-10);
  if(b.state==="intro"||b.state==="shift"){
    ctx.translate(0,Math.max(60,viewHeight*.21-45));
    ctx.globalAlpha=Math.min(1,b.time*3);
    ctx.fillStyle="#101923e0";ctx.fillRect(-w/2,-25,w,51);
    ctx.fillStyle=b.color;ctx.fillRect(-w/2,-25,w,2);
    ctx.font="bold 24px Segoe UI,sans-serif";
    const shift={east:["装甲過負荷","ARMOR OVERLOAD"],west:["多重投影","MULTI-PROJECTION"],south:["群体同期","SWARM SYNC"]};
    ctx.fillText(b.state==="intro"?name:"PHASE  0"+b.phase+"   /   "+(b.phase===4?expText("中枢覚醒","AWAKENING"):b.bossId==="hidden"?expText("紅蓮連斬","CRIMSON FURY"):expText(...shift[b.style||b.bossId])),0,8,w-16);
  }
  ctx.restore();
}

function drawExpSites() {
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "bold 16px Segoe UI, sans-serif";
  const sites=expeditionRoom().sites||[],arena=rematchSite();
  for (const site of arena?[...sites,arena]:sites) {
    if (!site.position || expTaken(site) || (site.kind === "training" && game.expedition.race)) continue;
    const [x,y] = site.position;
    const active = site.kind === "warp" || site.kind==="rematch";
    const color = active ? "#79D6EC"
      : site.storeId ? "#a7f5ca" : "#ffd386";
    ctx.save();
    ctx.translate(x,y);
    ctx.strokeStyle = color;
    ctx.fillStyle = "#101923";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0,0,29,0,Math.PI*2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = color;
    if (site.kind === "training") {
      ctx.strokeRect(-14,-16,28,25);
      ctx.fillRect(-9,-10,18,3); ctx.fillRect(-9,-3,10,3);
      ctx.fillRect(-11,15,22,3);
    } else if (site.id === "return-home") {
      ctx.fillRect(-11,-17,3,34); ctx.fillRect(8,-17,3,34);
      for (let y=-13; y<=13; y+=8) ctx.fillRect(-9,y,18,3);
    } else if(site.kind==="rematch"){
      ctx.beginPath();ctx.arc(0,0,15,-1.4,3.6);ctx.stroke();
      ctx.beginPath();ctx.moveTo(-21,-3);ctx.lineTo(-11,-14);ctx.lineTo(-6,1);ctx.fill();
      ctx.beginPath();ctx.arc(0,0,35,performance.now()/600,performance.now()/600+4.3);ctx.stroke();
    }else if (site.storeId==="field") {
      const r=expeditionRoom().route;
      const accent={east:"#ffaf57",west:"#bef4ff",south:"#97dc85",north:"#cd96ff"}[r];
      ctx.fillStyle="#101a26";ctx.fillRect(-55,-49,110,82);
      ctx.fillStyle=accent;ctx.fillRect(-59,-53,118,9);ctx.fillRect(-41,-33,50,43);
      ctx.fillStyle="#164146";ctx.fillRect(-21,-26,10,29);ctx.fillRect(-31,-16,30,9);
      ctx.fillStyle=accent;for(let i=0;i<4;i++)ctx.fillRect(22,-30+i*11,20,5);
      if (r==="west") {ctx.fillStyle="#fff";ctx.fillRect(-60,-61,90,12);}
      if (r==="south") {ctx.fillStyle="#559249";for(let i=0;i<5;i++)ctx.fillRect(-50+i*9,-56,6,9+i*4);}
      if (r==="east") for(let i=0;i<6;i++)ctx.fillRect(-50+i*18,17,11,8);
      if (r==="north")ctx.strokeRect(-64,-60,128,94);
    } else if(site.reward?.boss){
      ctx.strokeStyle="#ffdc83";
      ctx.beginPath();ctx.arc(0,0,36+Math.sin(performance.now()/220)*5,0,Math.PI*2);ctx.stroke();
      drawExpeditionWeaponIcon(ctx,bossLoot(site.reward.boss),0,0,54);
    } else if (site.kind==="gate" || site.lock) {
      ctx.strokeRect(-13,-3,26,18);ctx.beginPath();ctx.arc(0,-3,9,Math.PI,2*Math.PI);ctx.stroke();ctx.fillRect(-2,2,4,8);
    } else if (site.kind==="key") {
      ctx.fillRect(-14,-2,30,6);ctx.fillRect(6,0,5,10);ctx.strokeRect(-18,-10,13,16);
    } else if (site.kind === "warp") {
      ctx.rotate(Math.PI/4);
      ctx.strokeRect(-12,-12,24,24);
      ctx.fillRect(-7,-7,14,14);
      ctx.rotate(-Math.PI/4);
    } else if (site.kind === "chest") {
      ctx.strokeRect(-16,-10,32,22);
      ctx.fillRect(-16,-3,32,3); ctx.fillRect(-4,-5,8,9);
    } else if (site.storeId === "weapons") drawExpeditionWeaponIcon(ctx,"assault",0,0,48);
    else {
      ctx.fillRect(-13,-3,26,6);
      ctx.fillRect(-3,-13,6,26);
      if (site.kind === "pickup") ctx.strokeRect(-16,-16,32,32);
    }
    ctx.fillStyle = "#101923ee";
    ctx.fillRect(-78,34,156,25);
    ctx.fillStyle = color;
    ctx.fillText(expSiteLabel(site),0,52,150);
    ctx.restore();
  }
  for (const p of game.players) {
    if (!p.dead) continue;
    const helper = game.players.find(q => !q.dead && expAlly(q) === p);
    ctx.fillStyle = "#ff8792";
    ctx.fillRect(p.x-14,p.y-4,28,8);
    ctx.fillRect(p.x-4,p.y-14,8,28);
    ctx.fillStyle = "#101923";
    ctx.fillRect(p.x-72,p.y-58,144,32);
    ctx.fillStyle = "#fff";
    ctx.fillText(helper ? expText("長押しで蘇生 3秒","Hold USE · 3s") : "P" + p.id + " DOWN",p.x,p.y-40,138);
    ctx.fillStyle = "#79D6EC";
    ctx.fillRect(p.x-70,p.y-33,140*(helper?.reviveTime || 0)/3,5);
  }
  ctx.restore();
}

function formatDamageAmount(amount) {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2).replace(/\.?0+$/, "");
}

function recordDamageNumber(enemy, damage, shotId = null) {
  if (!(damage > 0)) return;
  const recent = game.damageNumbers.find((entry) => entry.target === enemy
    && (shotId === null
      ? entry.shotId === null && entry.maxLife - entry.life <= 0.12
      : entry.shotId === shotId));
  if (recent) {
    recent.totalDamage += damage;
    recent.text = `-${formatDamageAmount(recent.totalDamage)}`;
    recent.x = enemy.x;
    recent.y = enemy.y - enemy.radius - 8;
    return;
  }
  game.damageNumbers.push({
    target: enemy,
    shotId,
    totalDamage: damage,
    x: enemy.x + (Math.random() - 0.5) * 12,
    y: enemy.y - enemy.radius - 8,
    text: `-${formatDamageAmount(damage)}`,
    life: 0.85,
    maxLife: 0.85
  });
}

function drawReflectedBeam(segments, parryHit, width) {
  const hitSegment = segments[parryHit.segmentIndex];
  game.beams.push({
    x1: parryHit.point.x, y1: parryHit.point.y,
    x2: hitSegment.x1, y2: hitSegment.y1,
    color: "#fff08a", width
  });
  for (let index = parryHit.segmentIndex - 1; index >= 0; index--) {
    const segment = segments[index];
    game.beams.push({ x1: segment.x2, y1: segment.y2, x2: segment.x1, y2: segment.y1, color: "#fff08a", width });
  }
}

function cameraTransform(dt=1/60) {
  const touch = mobileTouchInputActive() ? touchPlayer() : null;
  const boss = touch && !touch.dead && game.enemies.find(e => e.type === "boss" && e.hp > 0 && !e.leader);
  if (boss) frameTouchBoss(boss,touch,dt);
  else {
    touchBossBias.x = touchBossBias.y = 0;
    framePlayers();
  }
  mouseWorld = {
    x: (mouse.x - viewWidth / 2) / scale + game.camera.x,
    y: (mouse.y - viewHeight / 2) / scale + game.camera.y
  };
}

function touchBossHudTop(boss) {
  return Math.min(boss.regional ? 108 : game.mode==="expedition" ? 78 : 160,viewHeight*.45);
}

function touchHudSafePoint(x,y,padding,hudTop) {
  const left = padding, right = viewWidth-padding;
  const top = hudTop+padding, bottom = viewHeight-padding;
  x = clamp(x,left,right);
  y = clamp(y,top,bottom);
  // Layout already assigns pixel bounds, including touch controls resized in a preset.
  const blockers = touchLayoutElements.filter(el=>!el.hidden && !el.classList.contains("mobile-hidden") && el.style.width)
    .map(({style})=>{
      const x = parseFloat(style.left), y = parseFloat(style.top);
      return {left:x-padding,right:x+parseFloat(style.width)+padding,
        top:y-padding,bottom:y+parseFloat(style.height)+padding};
    });
  const free = (x,y) => !blockers.some(r=>x>r.left && x<r.right && y>r.top && y<r.bottom);
  if (free(x,y)) return {x,y};
  const xs = [x], ys = [y];
  for (const r of blockers) {
    xs.push(clamp(r.left,left,right),clamp(r.right,left,right));
    ys.push(clamp(r.top,top,bottom),clamp(r.bottom,top,bottom));
  }
  let point = {x,y}, best = Infinity;
  for (const cx of xs) for (const cy of ys) {
    const distance = (cx-x)**2+(cy-y)**2;
    if (distance < best && free(cx,cy)) {
      point = {x:cx,y:cy};
      best = distance;
    }
  }
  return point;
}

function frameTouchBoss(boss,player,dt) {
  scale = Math.min(viewWidth/920,viewHeight/620,1.15);
  const shiftX = clamp((boss.x-player.x)*scale*.2,-viewWidth*.09,viewWidth*.09);
  const shiftY = clamp((boss.y-player.y)*scale*.2,-viewHeight*.08,viewHeight*.08);
  const follow = 1-Math.exp(-8*dt);
  touchBossBias.x += (shiftX-touchBossBias.x)*follow;
  touchBossBias.y += (shiftY-touchBossBias.y)*follow;
  const halfW = viewWidth/2, halfH = viewHeight/2;
  const point = touchHudSafePoint(halfW-touchBossBias.x,halfH-touchBossBias.y,
    player.radius*scale+8,touchBossHudTop(boss));
  game.camera.x = player.x+(halfW-point.x)/scale;
  game.camera.y = player.y+(halfH-point.y)/scale;
}

function framePlayers() {
  const active = game.players.filter((p) => !p.dead);
  const focusX = active.length ? active.reduce((sum, p) => sum + p.x, 0) / active.length : WORLD.width / 2;
  const focusY = active.length ? active.reduce((sum, p) => sum + p.y, 0) / active.length : WORLD.height / 2;
  const room = game.mode === "expedition" ? expeditionRoom() : null;
  const underground = room?.walls;
  const inset = underground ? Math.min(mobileTouchInputActive()?132:84+active.length*24,viewHeight*.39) : 0;
  const tutorial = underground && !game.expedition.race && (!game.expedition.story.tutorialDone
    || (room.id === "ladder" && !game.expedition.roomStates.home.visited));
  const gameplayHeight = viewHeight - inset;
  const settlement = room?.solids;
  const baseScale = settlement ? Math.min(viewWidth/(room.id==="home"?1020:1310),viewHeight/(room.id==="hub"?1000:920),1.2)
    : tutorial ? Math.min(viewWidth / 850, gameplayHeight / 780, 1.15)
    : underground ? Math.min(viewWidth / 1100, gameplayHeight / 1000, 1.15)
    : Math.min(viewWidth / 920, viewHeight / 620, 1.15);
  let targetScale = baseScale;
  if (active.length > 1) {
    const edgePadding = Math.min(96, Math.min(viewWidth, viewHeight) * 0.12);
    const playerSpanX = Math.abs(active[0].x - active[1].x) + active[0].radius + active[1].radius;
    const playerSpanY = Math.abs(active[0].y - active[1].y) + active[0].radius + active[1].radius;
    targetScale = Math.min(
      baseScale,
      (viewWidth - edgePadding * 2) / Math.max(1, playerSpanX),
      ((tutorial ? gameplayHeight : viewHeight) - edgePadding * 2) / Math.max(1, playerSpanY)
    );
  }
  scale = targetScale < scale ? targetScale : scale + (targetScale - scale) * 0.12;
  const halfW = viewWidth / scale / 2;
  const halfH = (tutorial ? gameplayHeight : viewHeight) / scale / 2;
  game.camera.x = halfW >= WORLD.width / 2 ? WORLD.width / 2 : clamp(focusX, halfW, WORLD.width - halfW);
  game.camera.y = halfH >= WORLD.height / 2 ? WORLD.height / 2 : clamp(focusY, halfH, WORLD.height - halfH);
  if (settlement) {
    if (room.id==="home") {
      game.camera.x=800;game.camera.y=470;
    } else {
      // Allow extra space beyond the boundary at the north and south gates.
      const margin=Math.min(75,viewHeight*.19);
      const minY=halfH-margin/scale,maxY=1000-halfH+margin/scale;
      game.camera.y=minY>maxY?500:clamp(focusY-margin*.46/scale,minY,maxY);
    }
  }
  game.camera.y -= inset/(2*scale);
}

// Screen-space storefront backdrop. Shopping never changes the current room.
function drawStoreInterior(store) {
  const armory=store==="weapons" || (store==="field" && expMenu.page===1), light=armory?"#ffb469":"#7aebcb";
  const w=viewWidth,h=viewHeight, bay=Math.min(w*.25,Math.max(74,(w-560)/2,w*.16));
  ctx.save();
  const box=(x,y,a,b,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,a,b)};
  box(0,0,w,h,armory?"#2d2a30":"#173037");
  const shade=ctx.createLinearGradient(0,0,0,h);
  shade.addColorStop(0,"#030913d9");shade.addColorStop(.35,"#30405222");shade.addColorStop(1,"#060d19");
  box(0,0,w,h,shade);
  for(let x=0;x<w;x+=60) box(x,0,2,h,"#0b142077");
  box(0,h*.78,w,h*.22,"#273440");
  for(let y=.79;y<1;y+=.046) box(0,y*h,w,2,"#131c29");
  for(const side of [0,1]){
    ctx.save();
    ctx.translate(side?w-bay:0,0);
    const x=bay*.1,b=bay*.8;
    box(x,0,b,h*.76,"#0b131e");
    box(x+5,h*.15,b-10,h*.6,armory?"#302d34":"#203e43");
    box(x,0,b,h*.025,light);
    ctx.textAlign="center";ctx.font="bold "+Math.min(23,b*.17)+"px monospace";ctx.fillStyle=light;
    ctx.fillText(armory?(side?"MODS":"ARMS"):(side?"GEAR":"MED +"),bay/2,h*.107);
    for(let i=0;i<3;i++){
      const y=h*(.16+i*.19);
      box(x+6,y,b-12,3,light);
      const glow=ctx.createLinearGradient(0,y,0,y+h*.17);
      glow.addColorStop(0,light+"44");glow.addColorStop(1,light+"00");
      box(x+6,y+3,b-12,h*.17,glow);
      box(x,y+h*.17,b,h*.02,"#0c1420");
      if(armory) {
        // Display examples are workshop props, independent of the sale catalog.
        if(!side || i===1) drawExpeditionWeaponIcon(ctx,side?"assault":["pistol","assault","shotgun"][i],bay*.5,y+h*.09,Math.min(b*.83,h*.28));
        else {
          for(let j=0;j<3;j++){
            const a=x+b*(.14+j*.27);
            box(a,y+h*.06,b*.18,h*.11,"#182332");box(a+2,y+h*.07,b*.18-4,h*.05,"#617488");
            box(a+3,y+h*.13,b*.18-6,3,light);
          }
        }
      } else {
        for(let j=0;j<3;j++){
          const cx=x+b*(.22+j*.28),sy=y+h*.158,k=Math.min(b*.2,h*.085);
          ctx.save();ctx.translate(cx,sy);ctx.scale(k,k);
          if(side){
            box(-.35,-1.1,.7,1.1,"#14222a");box(-.18,-1.29,.36,.21,"#a2baca");
            box(-.31,-.94,.62,.72,"#678275");box(-.31,-.79,.62,.14,"#edd388");
          }else{
            box(-.36,-1.18,.72,1.18,"#bccfd2");box(-.26,-1.34,.52,.18,"#598294");
            box(-.36,-.92,.72,.64,"#eff6ef");box(-.08,-.85,.16,.5,"#d85766");box(-.25,-.68,.5,.16,"#d85766");
          }
          ctx.restore();
        }
      }
    }
    box(0,h*.76,bay,h*.04,"#617381");box(0,h*.8,bay,h*.12,"#142230");
    box(x,h*.81,b,h*.007,light);
    for(let i=0;i<5;i++) box(x,h*(.84+i*.013),b,2,"#314150");
    ctx.restore();
  }
  ctx.restore();
}

function draw(dt) {
  ctx.clearRect(0, 0, viewWidth, viewHeight);
  if (game.state==="expeditionLoadout" && expMenu.store && expMenu.store !== "cards") return drawStoreInterior(expMenu.store);
  cameraTransform(dt);
  ctx.save();
  ctx.translate(viewWidth / 2, viewHeight / 2);
  ctx.scale(scale, scale);
  ctx.translate(-game.camera.x, -game.camera.y);
  drawMap();
  drawExpeditionGrenades();
  drawAirstrikeWarnings();
  drawBeams();
  drawBullets();
  drawEnemies();
  if (game.expedition) drawExpeditionEchoes();
  if(game.expedition?.victory)drawCollapse(game.expedition);
  drawPlayers();
  if (game.expedition) drawExpeditionPassiveCards();
  drawTouchLock();
  drawExpeditionParryShockwaves();
  drawExpeditionMeleeEffects();
  drawParticles();
  drawDamageNumbers();
  ctx.restore();
  drawOffscreenEnemyIndicators();
  drawHud();
  if (game.expedition?.victory>0 && game.state==="playing")drawVictory(game.expedition.victory);
  else if (game.expedition && game.state === "playing") {drawTrainingGuide();drawRegionHud();drawDodgeTutorial()}
}

function drawOffscreenEnemyIndicators() {
  if (game.state === "menu") return;
  const touch = mobileTouchInputActive();
  const centerX = viewWidth / 2;
  const centerY = viewHeight / 2;
  const margin = 52;
  for (const enemy of game.enemies) {
    const screenX = centerX + (enemy.x - game.camera.x) * scale;
    const screenY = centerY + (enemy.y - game.camera.y) * scale;
    const insideViewport = screenX >= 0 && screenX <= viewWidth && screenY >= 0 && screenY <= viewHeight;
    const touchBoss = touch && enemy.type === "boss" && !enemy.leader && enemy.hp > 0;
    const hiddenByHud = touchBoss ? screenY < touchBossHudTop(enemy)
      : game.mode === "expedition" ? screenY < 70 : screenY >= 16 && screenY <= 180;
    if (insideViewport && !hiddenByHud) continue;

    const dx = screenX - centerX;
    const dy = screenY - centerY;
    const tx = dx === 0 ? Infinity : (centerX - margin) / Math.abs(dx);
    const ty = dy === 0 ? Infinity : (centerY - margin) / Math.abs(dy);
    const edgeT = Math.min(tx, ty);
    let x = clamp(centerX + dx * edgeT, margin, viewWidth - margin);
    let y = clamp(centerY + dy * edgeT, margin, viewHeight - margin);
    if (touchBoss) ({x,y} = touchHudSafePoint(x,y,24,touchBossHudTop(enemy)));
    else if (x < 435 && y < 235) y = 250;

    const color = enemy.type === "boss"
      ? enemy.variant === "chaos" ? "#d875ff" : enemy.variant === "airstrikeArmor" ? "#ff5968" : enemy.variant === "armorSplitter" ? "#ffad62" : enemy.variant === "mirror" ? "#ffe078" : enemy.variant === "beam" ? "#5ae6ff" : enemy.variant === "splitter" ? "#c08cff" : "#ff496f"
      : enemy.type === "target" ? "#ffd36e" : enemy.color || "#ff7189";
    const angle = Math.atan2(dy, dx);
    const size = enemy.type === "boss" ? 14 : 10;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = "#07101ddd";
    ctx.beginPath();
    ctx.arc(0, 0, size + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(size + 4, 0);
    ctx.lineTo(-size, -size);
    ctx.lineTo(-size + 4, 0);
    ctx.lineTo(-size, size);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const player = nearestPlayer(enemy.x, enemy.y);
    if (player) {
      const distance = Math.round(Math.hypot(enemy.x - player.x, enemy.y - player.y));
      ctx.fillStyle = "#eaf2fc";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.textAlign = x < centerX ? "left" : "right";
      ctx.fillText(`${distance}`, x + (x < centerX ? 17 : -17), y + 4);
    }
  }
  ctx.textAlign = "left";
}

// Town scenery uses world coordinates shared with TOWN_SOLIDS and HOME_SOLIDS.
function drawSettlement(room) {
  ctx.save();
  const box=(x,y,w,h,c,r=0)=>{
    ctx.fillStyle=c;
    if (!r) return ctx.fillRect(x,y,w,h);
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  };
  const poly=(c,...pts)=>{
    ctx.fillStyle=c;ctx.beginPath();
    for (let i=0;i<pts.length;i+=2) ctx.lineTo(pts[i],pts[i+1]);
    ctx.closePath();ctx.fill();
  };
  const disk=(x,y,r,c)=>{
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  };
  const text=(str,x,y,c,size=18)=>{
    ctx.font="bold "+size+"px Segoe UI,sans-serif";ctx.textAlign="center";ctx.fillStyle=c;ctx.fillText(str,x,y);
  };
  const glow=(x,y,r,c)=>{
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,c+"55");g.addColorStop(1,c+"00");disk(x,y,r,g);
  };
  function windowPane(x,y,w,h,c) {
    box(x-4,y-4,w+8,h+9,"#101f2d",3);
    box(x,y,w,h,c);box(x,y,w,6,"#ffffff45");
    box(x+w/2-2,y,4,h,"#364355");box(x,y+h*.57,w,3,"#364355");
    box(x-6,y+h+3,w+12,4,"#8195a2");
  }
  function plant(x,y,k) {
    ctx.save();ctx.translate(x,y);ctx.scale(k,k);
    box(-34,-19,68,42,"#12212a",10);box(-32,-22,64,39,"#647881",9);
    disk(0,-6,27,"#243b41");
    for (const [dx,dy,r,c] of [[0,-24,31,"#194743"],[-16,-26,19,"#27645a"],[14,-38,22,"#307c69"],[-7,-47,17,"#469481"],[-11,-54,8,"#75b98e"]]) disk(dx,dy,r,c);
    ctx.restore();
  }
  function building(b) {
    const {x,y,w,h,color}=b,L=-w/2,R=w/2;
    ctx.save();ctx.translate(x,y);
    box(L+8,-h+12,w,h+6,"#060f1999",10);
    box(L,-h,w,h,"#12212d",8);
    box(L+5,-112,w-10,100,"#496174",4);
    box(L+13,-98,w-26,81,"#35495a");
    for (const dx of [L+9,R-20,-48,37]) {
      box(dx,-107,11,99,"#728299");box(dx,-45,11,34,"#26394b");
    }
    for(const dx of [L+29,R-80]) windowPane(dx,-74,51,37,b.storeId?"#abdae2":"#efba79");
    box(-34,-84,68,84,"#101c2a",4);
    for (const dx of [-29,2]) {
      box(dx,-75,27,69,"#597082",2);box(dx+4,-67,19,28,"#132633");box(dx+5,-65,17,23,color+"77");
    }
    box(-33,-84,66,4,color);box(-5,-38,10,6,color);
    box(-47,0,94,14,"#6d8796",3);box(-54,12,108,9,"#3f5666",2);
    poly("#101e2b",L-12,-97,L+12,-h,R-12,-h,R+12,-97);
    poly("#354f66",L-7,-105,L+16,-h+4,R-16,-h+4,R+7,-105);
    for(let i=1;i<=4;i++)box(L+20,-h+6+i*12,w-40,3,"#243d50");
    for(let i=L+35;i<R-10;i+=36)box(i,-h+4,3,h-111,"#546d7d");
    box(L-9,-105,w+18,6,color);
    box(R-67,-h-12,34,30,"#293d51");box(R-71,-h-16,42,8,"#7c94a2");
    const label=b.id==="residence"?expText("住宅","RESIDENCE"):expSiteLabel(b);
    box(-78,-128,156,34,"#091820",6);box(-72,-125,144,2,color);
    text(label,0,-103,color,19);
    glow(0,-77,78,color);
    if(b.storeId==="weapons") drawExpeditionWeaponIcon(ctx,"assault",L+37,-133,49);
    if(b.storeId==="items"){box(L+32,-150,10,32,color);box(L+21,-139,32,10,color)}
    if(b.storeId==="cards") {
      drawExpCardIcon(ctx,"power-grenade",L+24,-135,25);
      drawExpCardIcon(ctx,"medic",R-29,-135,25);
    }
    if(b.id==="home")poly(color,-13,-144,0,-157,13,-144,9,-144,9,-134,-9,-134,-9,-144);
    ctx.restore();
  }
  function citizen(dir,g) {
    const [x,y]=g.pos;
    ctx.save();ctx.translate(x,y);
    disk(2,6,19,"#0a151f88");
    for (const sx of [-10,2]) box(sx,3,8,12,"#101622",3);
    box(-16,-14,32,19,g.color,5);box(-9,-14,18,20,"#273e51",3);
    box(-13,-34,26,23,"#14202e",7);box(-10,-29,20,10,g.color,4);
    if(dir==="east")box(-19,-18,12,18,"#d78b47",3);
    if(dir==="north")box(-3,-45,6,15,g.color,2);
    if(dir==="south")box(-18,-35,36,6,g.color,2);
    if(dir==="west")poly(g.color,-16,-13,-34,0,-17,-4,1,-8);
    box(-49,-69,98,24,"#0c1a26ed",5);
    text(expText(...g.name)+"  ·  "+dir[0].toUpperCase(),0,-51,g.color,16);
    ctx.restore();
  }
  if (room.id==="hub") {
    box(0,0,1600,1000,"#0e1a24");
    box(36,36,1528,928,"#415667",18);
    box(43,43,1514,914,"#1e333b",16);
    for(let x=50;x<1550;x+=60)for(let y=50;y<950;y+=60)box(x,y,58,58,"#233942");
    for (const [x,y,w,h] of [[42,420,1516,160],[720,42,160,916],[442,330,106,530],[1052,330,106,530],[496,802,610,58]]) {
      box(x,y,w,h,"#415766");box(x+6,y+6,w-12,h-12,"#2c4050");
    }
    for(let x=70;x<1540;x+=50)box(x,498,25,4,"#7f9eaa");
    for(let y=70;y<940;y+=50)box(798,y,4,25,"#7f9eaa");
    for(const [r,c] of [[171,"#172933"],[164,"#627c88"],[158,"#314855"],[126,"#425d6a"],[121,"#263e4c"],[72,"#162c3a"],[64,"#66bfcb"],[61,"#203747"]]) disk(800,500,r,c);
    for(let i=0;i<24;i++){
      ctx.save();ctx.translate(800,500);ctx.rotate(i*Math.PI/12);
      box(-3,131,6,i%6?10:24,i%6?"#5e8391":"#9cefef");ctx.restore();
    }
    poly("#77d9de",800,463,837,500,800,537,763,500);
    poly("#17313d",800,474,826,500,800,526,774,500);
    glow(800,500,102,"#76e8ee");
    for(const b of TOWN_BUILDINGS)building(b.id==="residence"
      ? {...b,id:"cards",storeId:"cards",color:"#79d6ec"} : b);
    for(const [x,y] of TOWN_TREES)plant(x,y,1);
    for(const [x,y] of TOWN_LIGHTS) {
      disk(x,y,10,"#101b23");box(x-4,y-52,8,52,"#66818a");
      box(x-12,y-63,24,20,"#172938",5);box(x-8,y-59,16,12,"#ffe4ab",3);
      glow(x,y-52,68,"#ffce79");
    }
    for(const [dir,g] of Object.entries(TOWN_GUIDES)) citizen(dir,g);
    drawExpeditionDoors();
  } else {
    box(0,0,1600,1000,"#080f18");
    box(400,196,800,584,"#263846",15);
    box(426,298,748,457,"#443944");
    for(let i=0;i<19;i++)for(let j=0;j<7;j++){
      const x=426+j*130-(i%2)*65;
      if (x<1174) box(Math.max(426,x),298+i*24,Math.min(1174,x+129)-Math.max(x,426),23,["#69534e","#705a50","#64514e"][(i+j)%3]);
    }
    box(420,216,760,77,"#384d5d");box(420,292,760,7,"#1e2935");
    windowPane(734,225,132,52,"#87bbd2");
    box(674,438,262,186,"#203444",12);box(683,447,244,168,"#5f9a9d",9);box(688,452,234,158,"#315961",7);
    poly("#579397",804,477,868,530,804,583,740,530);
    poly("#315961",804,491,851,530,804,569,757,530);
    // Quilt, pillows and a wall-mounted reading light.
    box(480,510,150,196,"#322935",10);box(487,521,136,169,"#ecdeca",10);
    box(494,529,122,38,"#fffaef",12);box(484,579,142,114,"#47798f",7);
    box(484,572,142,20,"#98cccf",4);box(491,671,128,6,"#72a2af");
    for(let i=0;i<3;i++)box(515+i*38,598,2,66,"#628ea0");
    box(548,531,5,34,"#d4c0b0");
    box(440,537,12,53,"#253847",5);
    poly("#ffd795",446,549,462,539,462,582,446,572);
    glow(466,561,87,"#ffb452");
    box(683,308,218,50,"#352f38",6);box(683,299,218,42,"#a27a58",6);
    for(let i=0;i<6;i++)box(701+i*11,304,9,25,["#6cc2ce","#bf7165","#475670"][i%3]);
    box(802,305,42,28,"#dfd0ae");box(822,305,2,28,"#ad976b");
    disk(875,319,10,"#423439");disk(875,319,7,"#ffd895");glow(875,319,110,"#ffd895");
    plant(1108,675,1);plant(490,336,.68);
    box(990,217,100,131,"#1b2834",18);box(996,223,88,117,"#d1b686",14);
    box(1002,229,76,104,"#8fc2d6",10);
    poly("#d7f7ff99",1004,298,1054,231,1074,231,1004,323);
    poly("#d7f7ff77",1036,330,1076,274,1076,290,1048,330);
    box(517,315,82,92,"#23202a",6);box(522,319,72,83,"#060b13");
    for(const x of [530,579])box(x,310,7,97,"#d4af7e");
    for(let y=321;y<402;y+=16)box(534,y,48,5,"#eac38a");
    box(738,683,124,72,"#182433",6);box(745,689,110,66,"#935f43");
    box(752,696,96,44,"#664337");disk(834,719,6,"#f3cf89");
    box(736,752,128,5,"#91e7e1");glow(800,749,82,"#91e7e1");
    for (const site of HOME_SITES) {
      const [x,y]=site.position,ty=site.id==="exit"?664:435;
      if (site.kind === "trophy") {
        achievements.drawTrophy(ctx,x,y);
        text(expSiteLabel(site),x,y+28,"#b1f1ee",16);
        continue;
      }
      const label=expSiteLabel(site);
      ctx.font="bold 17px Segoe UI,sans-serif";
      const width=Math.max(136,ctx.measureText(label).width+20);
      box(x-width/2,ty-21,width,29,"#11202bed",5);text(label,x,ty,"#b1f1ee",17);
    }
  }
  if (game.state==="playing" && !game.expedition.combatLocked && !game.expedition.victory) {
    for (const site of room.sites) {
      const near=game.players.filter(p=>!p.dead && !expAlly(p) && nearExpSite(p)===site);
      if (!near.length) continue;
      const labels=near.map(p=>(game.players.length>1?"P"+p.id+" · ":"")+expInteractPrompt(p,site));
      const [x,y]=site.position;
      const ty=y-(site.kind==="npc"?88:site.id==="stairs"?38:site.id==="exit"?96:54);
      ctx.font="bold 17px Segoe UI,sans-serif";
      const width=Math.max(...labels.map(label=>ctx.measureText(label).width))+28;
      box(x-width/2,ty-19,width,8+20*labels.length,"#90e9f6",6);
      labels.forEach((label,index)=>text(label,x,ty+1+20*index,"#0b2132",17));
    }
  }
  ctx.restore();
}

      // Only the current survey sheet is rasterized. Doors and loot stay live.
let surveySheet;
function drawField(r) {
  if (surveySheet?.id!==r.id) {
    const canvas=surveySheet?.canvas||document.createElement("canvas");
    canvas.width=1600;canvas.height=1000;
    paintSurvey(canvas.getContext("2d"),r);
    surveySheet={id:r.id,canvas};
  }
  ctx.drawImage(surveySheet.canvas,0,0);
  drawExpeditionDoors();
  drawExpSites();
}
function paintSurvey(c,r) {
  const ice=r.route==="west", garden=r.route==="south", core=r.route==="north";
  const accent=ice?"#9bddf1":garden?"#badb85":core?"#ac9aff":"#f4ad57";
  let seed=r.id.split("").reduce((n,l)=>n*31+l.charCodeAt(0),1)>>>0;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function path(points,color,width=0){
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
    if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  }
  function ring(x,y,a,b,color,width=0){
    c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);
    if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  }
  box(0,0,1600,1000,ice?["#354654","#435a69","#566d80"][r.depth]:garden?"#243837":core?"#171c30":"#302f31");
  for(let x=0;x<1600;x+=100)for(let y=0;y<1000;y+=100){
    box(x+1,y+1,98,98,rand()<.45?"#ffffff06":"#0000000b");
    if(core)path([[x+8,y+6],[x+82,y+6],[x+94,y+18],[x+94,y+86]],"#4d5073",2);
  }
  // Only the original municipal approaches have asphalt on both sides of a seam.
  const paved = new Set(["hub","east_path","east_branch","west_path","south_path","north_gate"]);
  for(const [d,exit] of Object.entries(r.exits)){
    if(!exit.road)continue;
    const [,,dx,dy]=FIELD_PORTS[d],len=dx?800:500;
    c.save();c.translate(800,500);c.rotate(Math.atan2(dy,dx));
    if(paved.has(exit.roomId) && (exit.roomId==="hub" || r.id==="east_path" || r.id==="east_branch")){
      box(0,-92,len,184,"#415766");box(0,-80,len,160,"#2c4050");
      for(let x=105;x<len;x+=70)box(x,-2,36,4,"#7f9eaa");
      for(const y of [-74,74])box(0,y,len,3,"#607784");
    }else if(ice || garden){
      // Shallow winding trail, merging into undisturbed snow or leaf litter.
      const color=ice?"#a7c9dc":"#988568";
      for(let x=0;x<len;x+=18){
        const y=Math.sin(Math.PI*x/len)*Math.sin(x/120+dx-dy)*37;
        ring(x,y,48,52+rand()*29,color+"12");
        if(rand()<.75)ring(x,y+rand()*28-14,7,3,color+"65");
        for(const side of [-1,1])ring(x,y+side*(44+rand()*41),5+rand()*11,4,ice?"#c7dfea50":"#708e4560");
      }
    }else if(core){
      for(let x=0;x<len;x+=64){
        box(x,-79,60,158,"#303951");
        box(x+4,-70,52,140,"#222a40");
        for(const y of [-76,73])box(x,y,40,3,accent);
      }
    }else if(["east_lift","east_mill","east_belt"].includes(r.id) &&
             ["east_lift","east_mill","east_belt"].includes(exit.roomId)){
      for(let x=0;x<len;x+=42)box(x,-54,10,108,"#1c242a");
      for(const y of [-36,36])box(0,y,len,5,"#65656a");
    }else{
      box(0,-70,len,140,"#414044");
      for(let x=12;x<len;x+=56)
        for(const y of [-66,61])box(x,y,32,5,"#d5a059");
    }
    c.restore();
  }
  for(let i=0;i<110+(ice||garden?r.depth*95:0);i++){
    const x=rand()*1600,y=rand()*1000;
    if(ice){
      const span=22+rand()*100;
      path([[x-span,y+4],[x-span*.3,y-7],[x+rand()*span,y-11],[x+span,y-5],[x+19,y+5],[x-19,y+9]],"#c8ebff13");
      for(let j=0;j<6;j++)box(x+rand()*span,y+rand()*14,rand()*5,2,"#c8ebff35");
    }
    else if(garden){
      path([[x,y],[x-13,y+25],[x-10,y+36],[x-23,y+56]],"#12232185",2);
      for(let j=0;j<9;j++)ring(x+rand()*34,y+rand()*18,rand()*8,3,"#74955052");
    }else box(x,y,rand()*26,2,"#080f195c");
  }
  if(core){
    // Conduits converge on the core as the access road gives way to service decks.
    const bands=5-r.grid[1]*2;
    for(let i=0;i<bands;i++){
      const x=60+i*12;
      for(const edge of [x,1600-x])path([[edge,70],[edge,265],[edge+(edge<800?100:-100),365]],i%3?"#394169":accent,3);
    }
    if(r.grid[1]<=-3)for(const radius of [168,192,216]){
      const points=Array.from({length:9},(_,i)=>[800+radius*Math.cos(Math.PI*i/4),500+radius*Math.sin(Math.PI*i/4)]);
      path(points,"#8881cf88",3);
    }
  }
  if(r.kind==="boss"){
    c.save();c.translate(800,500);
    for(let i=0;i<12;i++){
      c.rotate(Math.PI/6);
      if(garden)ring(0,178,48,142,"#607a5366",9);
      else if(ice)path([[-42,170],[0,320],[42,170],[0,211]],"#93d4ed55");
      else if(core)path([[-70,270],[0,238],[70,270]],accent,4);
      else for(let j=0;j<4;j++)box(-34,175+j*30,68,15,"#c5894980");
    }
    for(const radius of [114,120,326])ring(0,0,radius,radius,accent,2);
    c.restore();
  }
  for(const {type,x,y,w,h} of r.terrain){
    c.save();c.translate(x,y);
    box(3,7,w,h,"#060c1466");
    box(0,0,w,h,"#0e1923");
    box(2,2,w-4,h-10,ice?"#7791a1":garden?"#586557":"#535762");
    box(4,4,w-8,h-15,"#27323c");
    if(["rock","drift","tree"].includes(type)){
      const tree=type==="tree";
      c.beginPath();c.rect(0,0,w,h);c.clip();
      for(let row=0,j=0;j<h+24;j+=38+rand()*19,row++)for(let i=row%2?-26:0;i<w;i+=40+rand()*14){
        const t=rand()*31;
        if(tree){
          ring(i+19,j+21,41,37,"#122b26");ring(i+18,j+13,31,24,"#345442");
          ring(i+15,j+5,19,14,"#537450");
          path([[i+20,j+31],[i+19,j+12],[i+7,j],[i+23,j+10],[i+40,j+1],[i+26,j+15]],"#222f28");
        }else{
          const height=rand()*23,rock=type==="rock";
          path([[i-8,j+31],[i+t,j-7],[i+55,j],[i+61,j+42],[i+18,j+57]],rock?"#374a5b":"#86a5ba");
          path([[i-5,j+24],[i+t,j-6],[i+56,j],[i+43,j+height],[i+t,j+height+10]],rock?"#94b3c4":"#b2ccdc");
          path([[i+t,j-6],[i+56,j],[i+43,j+height]],"#daecf280");
          path([[i+t,j+height+10],[i+43,j+height],[i+30,j+49]],"#152f454d");
        }
      }
    }else if(type==="pit"||type==="pool"){
      box(9,9,w-18,h-18,type==="pool"?"#17535b":"#060c11");
      for(let k=14;k<w-16;k+=24)box(k,4,12,5,accent);
      if(type==="pool")for(let a=1;a<=3;a++)ring(w/2,h/2,w*a/9,h*a/9,"#63a8aa",2);
    }else if(["office","lab","ruin"].includes(type)){
      box(5,h*.62,w-10,h*.32,"#485058");
      for(let k=10;k<w-24;k+=31)box(k,h*.68,20,h*.17,k%2?accent:"#142733");
      box(0,h*.58,w,5,"#101d23");
      box(9,8,w-18,h*.48,ice?"#99b7c6":"#626467");
      if(type==="ruin"){
        path([[w*.3,0],[w*.58,h*.26],[w*.44,h*.47],[w*.8,h*.63],[w,0]],"#17252a");
        for(let i=0;i<23;i++)ring(rand()*w,rand()*h*.52,7,5,garden?"#46633c":"#474347");
      }else for(let k=15;k<w*.4;k+=7)box(k,13,4,h*.27,"#243849");
    }else{
      let a=w,b=h;
      if(h>w){c.translate(w,0);c.rotate(Math.PI/2);a=h;b=w}
      if(type==="rover"){
        // Stranded crawler: tracks, reinforced windscreen, cargo bed and snow cap.
        for(let k=5;k<a-9;k+=17)for(const y of [3,b-23])box(k,y,11,20,"#57616b");
        box(7,20,a-14,b-40,"#ae7040");box(28,34,a*.49,b-68,"#384951");
        for(let k=35;k<a*.5;k+=28)box(k,35,6,b-70,"#5b7484");
        path([[a-88,32],[a-41,42],[a-41,b-42],[a-88,b-32]],"#203f54");
        box(a-80,44,6,b-88,"#99deea");
        for(const y of [31,b-56])box(a-15,y,8,25,"#fff1ad");
        path([[0,b],[0,50],[83,73],[163,b-36],[228,b-40],[290,b]],"#aec6d5");
      }else if(type==="machine"){
        for(let k=b*.5;k<=a-b*.45;k+=b){
          for(const [scale,color] of [[.44,"#677482"],[.4,"#13212f"],[.29,"#495760"],[.17,accent]])
            ring(k,b/2,b*scale,b*scale,color);
        }
      }else if(type==="pipe"||type==="rail"){
        for(const y of [b*.26,b*.72]){
          box(0,y-b*.16,a,b*.32,"#617485");box(0,y-b*.1,a,3,"#aebec6");
        }
        for(let k=6;k<a-7;k+=44)box(k,0,7,b,"#373c45");
      }else{
        box(6,6,a-12,b-15,type==="cargo"?"#985335":core?"#3b4265":"#51636e");
        for(let k=11;k<a-14;k+=14)box(k,9,7,b-23,"#101d296e");
        box(9,b*.5-4,a-18,8,"#152530");box(10,b*.5-2,a*.34,4,accent);
        if(type==="gate")path([[a*.34,6],[a*.5,b-10],[a*.66,6]],accent,5);
      }
    }
    c.restore();
  }
  for(const [x,y,w,h] of [[0,0,1600,34],[0,966,1600,34],[0,0,34,1000],[1566,0,34,1000]])box(x,y,w,h,"#101923");
}

function drawMap() {
  if (game.mode==="expedition" && expeditionRoom()?.terrain) return drawField(expeditionRoom());
  surveySheet=null;
  if (game.mode==="expedition" && expeditionRoom()?.solids) return drawSettlement(expeditionRoom());
  const theme = game.expedition && expeditionRoom()?.walls ? UNDER_THEME : MAPS[game.mapIndex].theme;
  ctx.fillStyle = theme.floor;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.strokeStyle = theme.grid;
  ctx.lineWidth = 1;
  for (let x = 50; x < WORLD.width; x += 50) {
    ctx.beginPath(); ctx.moveTo(x, 40); ctx.lineTo(x, WORLD.height - 40); ctx.stroke();
  }
  for (let y = 50; y < WORLD.height; y += 50) {
    ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(WORLD.width - 40, y); ctx.stroke();
  }
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 8;
  ctx.strokeRect(38, 38, WORLD.width - 76, WORLD.height - 76);
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.innerBorder;
  ctx.strokeRect(52, 52, WORLD.width - 104, WORLD.height - 104);
  for (const rect of obstacles) {
    ctx.fillStyle = theme.shadow;
    ctx.fillRect(rect.x + 5, rect.y + 7, rect.w, rect.h);
    ctx.fillStyle = theme.wall;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.fillStyle = theme.highlight;
    ctx.fillRect(rect.x + 3, rect.y + 3, rect.w - 6, Math.min(5, rect.h - 6));
    ctx.strokeStyle = theme.wallStroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);
  }
  if (game.mode === "expedition" && game.expedition) {
    drawExpeditionDoors();
    drawExpSites();
    if(hiddenEncounter(expeditionRoom().id)){
      ctx.save();ctx.fillStyle="#b6042519";ctx.fillRect(0,0,1600,1000);
      ctx.strokeStyle="#f4385266";ctx.lineWidth=4;
      for(const r of [235,244,355]){ctx.beginPath();ctx.arc(800,500,r,0,7);ctx.stroke()}
      ctx.restore();
    }
    drawTrainingFloor();
  }
  ctx.fillStyle = theme.accent;
  ctx.beginPath(); ctx.arc(800, 500, 48, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = theme.accentStroke;
  ctx.beginPath(); ctx.arc(800, 500, 48, 0, Math.PI * 2); ctx.stroke();
  ctx.save();
  ctx.fillStyle = theme.wallStroke;
  ctx.font = "800 16px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  if (theme!==UNDER_THEME) ctx.fillText(game.mode === "expedition" ? t(expeditionRoom()?.nameKey || "modeLabel.expedition")
    : MAPS[game.mapIndex].name, WORLD.width / 2, 75);
  ctx.restore();
}

let expTouchGuidePlacement = {};

function expeditionGuidePlacement(width, height, top) {
  if (!mobileTouchInputActive()) return {x:(viewWidth-width)/2, y:top, width};
  const controls = touchLayoutElements.filter(el => !el.hidden && el.style.width);
  const bounds = controls.map(({style}) => ({
    x:parseFloat(style.left), y:parseFloat(style.top), width:parseFloat(style.width), height:parseFloat(style.height)
  }));
  const key = JSON.stringify([viewWidth,viewHeight,width,height,top,bounds]);
  if (expTouchGuidePlacement.key === key) return expTouchGuidePlacement.rect;
  // Reserve the progress HUD and the strip used for weapon status.
  const reserved = [...bounds,{x:0,y:0,width:viewWidth,height:top-4},
    {x:0,y:viewHeight-62,width:viewWidth,height:62}];
  let rect;
  for (const factor of [1,.85,.7,.55]) {
    const span = Math.round(width*factor);
    rect = nearestTouchPosition((viewWidth-span)/2,top,span,height,reserved,viewWidth,viewHeight);
    if (rect) break;
  }
  rect ??= {x:(viewWidth-width)/2,y:top,width};
  expTouchGuidePlacement = {key,rect};
  return rect;
}

function drawTrainingGuide() {
  const room = expeditionRoom();
  if (!room?.walls || (game.expedition.race && room.training)) return;
  const rows = game.players.flatMap(p => {
    const hint = lessonHint(p);
    if (!hint || p.dead) return [];
    const label = game.players.length > 1 ? "P" + p.id + " · " : "";
    const status = p.expTraining && (p.expTraining.complete ? expText("成功・繰り返し可", "Success · Repeat anytime")
      : expText("練習中", "In practice"));
    const touch = p.controlType === "touch" || (p === touchPlayer() && mobileTouchInputActive());
    const end = touch ? expText("終了","End") : trainingKey(p,"interact");
    const aim = p.expTraining?.kind === "shooting" ? [shootingAutoAimHint(p)] : [];
    return [label + hint, ...aim, ...(status ? [status + " · " + end + expText(" で中断", " to stop")] : [])];
  });
  if (!rows.length) return;
  const touch = mobileTouchInputActive();
  const height = 16*rows.length+10;
  const {x,y,width} = expeditionGuidePlacement(Math.min(viewWidth-16,touch ? viewWidth*.72 : 640), height, touch ? 90 : 70);
  ctx.save();
  ctx.translate(x,y);
  ctx.fillStyle="#070d13ec";
  ctx.fillRect(0,0,width,height);
  ctx.fillStyle="#79d6ec";
  ctx.fillRect(0,0,3,height);
  ctx.font="bold 13px Segoe UI,sans-serif";
  ctx.textAlign="center";
  rows.forEach((text,i) => ctx.fillText(text,width/2,16+i*16,width-14));
  ctx.restore();
}

function drawDodgeTutorial() {
  const state = game.expedition;
  if (state.combatLocked || state.victory) return;
  const pending = dodgeTutorialPlayers();
  if (!pending.length) return;

  const menuKeys = pending.map(p => trainingKey(p, "pause"));
  const menuKey = menuKeys.every(key => key === menuKeys[0])
    ? menuKeys[0]
    : pending.map((p, i) => `P${p.id} ${menuKeys[i]}`).join(" / ");
  const playerLabel = game.players.length > 1 ? pending.map(p => `P${p.id}`).join(" / ") + " · " : "";
  const landscapeTouch = mobileTouchInputActive() && viewWidth > viewHeight;
  const width = Math.min(590, landscapeTouch ? viewWidth * 0.60 : viewWidth - 24);
  const titleSize = Math.min(34, Math.floor(width / 14));
  const textSize = Math.min(22, Math.floor(width / 20));
  const padding = Math.min(22, Math.floor(width / 30));
  const titleLine = titleSize + 6;
  const textLine = textSize + 10;
  const height = padding * 2 + titleLine + 2 * textLine;

  ctx.save();
  ctx.translate((viewWidth - width) / 2, (viewHeight - height) / 2);
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 12);
  ctx.fillStyle = "#08141ff5";
  ctx.fill();
  ctx.strokeStyle = "#70dfec";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${titleSize}px Segoe UI,sans-serif`;
  ctx.fillStyle = "#a4f5ff";
  ctx.fillText(playerLabel + expText("回避を解放しよう", "Unlock Dodge"), width / 2, padding + titleLine / 2, width - 2 * padding);
  ctx.font = `${textSize}px Segoe UI,sans-serif`;
  ctx.fillStyle = "#f2fbff";
  ctx.fillText(expText(`${menuKey} でメニューを開く`, `Open the menu with ${menuKey}`), width / 2, padding + titleLine + textLine / 2, width - 2 * padding);
  ctx.fillStyle = "#ffe0a0";
  ctx.fillText(expText("スキルツリー → 回避（1 SP）", "Skill Tree → Dodge (1 SP)"), width / 2, padding + titleLine + textLine * 1.5, width - 2 * padding);
  ctx.restore();
}

function drawTrainingFloor() {
  const item=trainingItem(),room=expeditionRoom();
  if (!room.walls && !item) return;
  ctx.save();
  const ring=(x,y,r,color)=>{
    ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();
  };
  if (room.walls) {
    // Recessed edge lights and floor seams, drawn without per-frame shadows.
    const edge = room.bossId ? 72 : 378;
    for (const x of [edge,1600-edge]) {
      ctx.fillStyle="#192128";
      ctx.fillRect(x-4,100,8,800);
      for (let y=120;y<900;y+=150) {
        ctx.fillStyle="#69d8ef13";ctx.fillRect(x-13,y-8,26,68);
        ctx.fillStyle=hiddenEncounter(room.id)?"#c52e49":"#5594a6";ctx.fillRect(x-2,y,4,52);
      }
    }
    ctx.strokeStyle="#25313a";ctx.lineWidth=2;
    for (const x of [702,898]) {
      ctx.beginPath();ctx.moveTo(x,96);ctx.lineTo(x,904);ctx.stroke();
    }
    ctx.fillStyle="#457889";
    for (const r of room.walls) ctx.fillRect(r.x+9,r.y+8,Math.min(74,r.w-18),3);
  }
  if (item) {
    const {x,y,kind}=item;
    ring(x,y,46,"#fdd47d");
    drawExpeditionWeaponIcon(ctx,kind,x,y,81);
    ctx.textAlign="center";ctx.font="bold 23px Segoe UI,sans-serif";ctx.fillStyle="#ffe5a7";
    ctx.fillText(t(EXPEDITION_WEAPONS[kind].nameKey),x,y+68);
  }
  for (const player of game.players) {
    const shot = player.expTraining?.shot;
    if (!shot) continue;
    ctx.beginPath(); ctx.arc(shot.x,shot.y,shot.radius,0,Math.PI*2);
    ctx.fillStyle=shot.color; ctx.fill();
    if (shot.owner==="enemy" && expParryCue(player)) ring(shot.x,shot.y,17,"#ffe480");
  }
  const boss=game.enemies.find(e=>e.bossId==="tutorial");
  if (boss && boss.fireCooldown<=.85) {
    const target=game.players.find(p=>p.id===boss.targetPlayerId&&!p.dead)||game.players.find(p=>!p.dead);
    if (target) {
      const aim=Math.atan2(target.y-boss.y,target.x-boss.x);
      ctx.strokeStyle="#ff676799";ctx.lineWidth=3;
      for(let i=-3;i<=3;i++){
        const a=aim+i*.85/6;
        ctx.beginPath();ctx.moveTo(boss.x,boss.y);ctx.lineTo(boss.x+Math.cos(a)*650,boss.y+Math.sin(a)*650);ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function drawExpeditionDoors() {
  const room = expeditionRoom();
  if (!room) return;
  const doors = {
    north: { x1: 760, y1: 43, x2: 840, y2: 43, tx: 800, ty: 85 },
    east: { x1: 1557, y1: 460, x2: 1557, y2: 540, tx: 1500, ty: 490 },
    south: { x1: 760, y1: 957, x2: 840, y2: 957, tx: 800, ty: 930 },
    west: { x1: 43, y1: 460, x2: 43, y2: 540, tx: 100, ty: 490 }
  };
  ctx.save();
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.font = "800 11px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  for (const [direction, door] of Object.entries(doors)) {
    if (!room.exits[direction]) continue;
    const open = expeditionExitOpen(room, direction);
    ctx.strokeStyle = open ? "#72e6d0" : "#ff6076";
    ctx.beginPath(); ctx.moveTo(door.x1, door.y1); ctx.lineTo(door.x2, door.y2); ctx.stroke();
    ctx.fillStyle = open ? "#b9fff1" : "#ffd1d8";
    if (room.walls || room.solids || room.terrain) ctx.font="bold 19px Segoe UI,sans-serif";
    const target = room.exits[direction].roomId;
    const locked = !expeditionTrainingAvailable(target);
    const nearby = locked && game.players.some(p => !p.dead && Math.hypot(p.x-door.tx,p.y-door.ty)<180);
    const guidance = locked ? nearby ? expeditionTrainingRequirement(target) : expText("未解放","LOCKED")
      : expeditionDoorGuide(game.expedition,room,direction);
    if (guidance) {
      const labelWidth = ctx.measureText(guidance).width + 14;
      ctx.fillStyle = "#101923f2";
      ctx.fillRect(door.tx-labelWidth/2,door.ty-19,labelWidth,26);
      ctx.fillStyle = "#ffe0a0";
      ctx.fillText(guidance,door.tx,door.ty);
    } else if(open || !room.exits[direction].gate) ctx.fillText(t(open ? "exp.door.open" : "exp.door.sealed"), door.tx, door.ty);
  }
  ctx.restore();
}

function drawTouchLock(){
  const p=touchPlayer(),e=p?.touchTarget;
  if(!e||p.dead||!validTouchTarget(p,e))return;
  const r=Math.max(e.radius*scale+10,19);
  ctx.save();ctx.translate(e.x,e.y);ctx.scale(1/scale,1/scale);
  ctx.beginPath();
  for(let i=0;i<4;i++){
    ctx.moveTo(r-10,r);ctx.lineTo(r,r);ctx.lineTo(r,r-10);ctx.rotate(Math.PI/2);
  }
  ctx.strokeStyle="#071826";ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle="#79faff";ctx.lineWidth=2.5;ctx.stroke();
  ctx.restore();
}

function drawPlayers() {
  for (const player of game.players) {
    if (player.dead) continue;
    const color = game.mode==="expedition" ? expPilotColor(player) : player.id===1 ? "#72e6d0" : "#6eafff";
    const aimDistance = player.autoAimTarget
      ? Math.min(430, Math.hypot(player.autoAimTarget.x - player.x, player.autoAimTarget.y - player.y))
      : 175;
    const aimEndX = player.x + Math.cos(player.aimAngle) * aimDistance;
    const aimEndY = player.y + Math.sin(player.aimAngle) * aimDistance;
    ctx.save();
    ctx.globalAlpha = player.autoAimTarget ? 0.82 : 0.48;
    ctx.strokeStyle = player.autoAimTarget ? "#fff08a" : color;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(player.x + Math.cos(player.aimAngle) * 21, player.y + Math.sin(player.aimAngle) * 21);
    ctx.lineTo(aimEndX, aimEndY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(aimEndX, aimEndY, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (player.parryTimer > 0) {
      const progress = 1 - player.parryTimer / PARRY_WINDOW;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 24 + progress * 32, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,240,138,${0.9 - progress * 0.55})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    if (player.vaultTimer > 0) {
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius + 10 + (0.2 - player.vaultTimer) * 55, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(114,230,208,${player.vaultTimer / 0.2})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (player.activeParryTimer > 0) {
      ctx.beginPath();
      ctx.arc(player.x, player.y, 30 + (3 - player.activeParryTimer) * 3, 0, Math.PI * 2);
      ctx.strokeStyle = "#fff08a";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    if (player.armorPulse > 0) {
      const fade = player.armorPulse / armorDuration(player);
      const radius = armorRadius(player) * (game.mode === "expedition" ? 1 : 1 - fade);
      ctx.beginPath();
      ctx.arc(player.x, player.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(143,233,255,${fade})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (player.invulnerable > 0 && Math.floor(performance.now() / 90) % 2 === 0) continue;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.facing);
    if (game.mode === "shield") {
      const shieldWidth = player.shieldWidth + Math.min(player.upgrades.spread, 2) * 5;
      ctx.fillStyle = "#d7f4ff";
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(player.radius + 4, -shieldWidth);
      ctx.lineTo(player.radius + 15, -shieldWidth * 0.72);
      ctx.lineTo(player.radius + 15, shieldWidth * 0.72);
      ctx.lineTo(player.radius + 4, shieldWidth);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    drawPilot(ctx,color,player.radius,player.id);
    if (game.mode === "expedition" && player.expeditionLoadout) {
      const weaponId = expeditionWeaponId(player);
      if (weaponId !== "sword" || !game.expedition?.meleeEffects.some(fx => fx.owner === player.id))
        drawExpeditionWeaponIcon(ctx, weaponId, player.radius + 12, 0, 34, 0.95, true);
    }
    ctx.restore();
  }
}

function drawEnemies() {
  for (const enemy of game.enemies) {
    if(enemy.regional||enemy.leader){if(enemy.hp>0)drawRegional(enemy);continue}
    if (enemy.trainingShooter) {
      ctx.save();
      ctx.translate(enemy.x,enemy.y);
      ctx.fillStyle="#282630";
      ctx.strokeStyle="#ff8c7b";
      ctx.lineWidth=3;
      ctx.beginPath();
      ctx.roundRect(-23,-22,46,44,6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle="#ff8c7b";
      ctx.fillRect(-12,-4,24,8);
      ctx.fillStyle="#fff1df";
      ctx.fillRect(-4,-3,8,6);
      ctx.font="bold 17px Segoe UI,sans-serif";
      ctx.textAlign="center";
      ctx.fillText(expText("練習用の敵","PARRY TARGET"),0,-36);
      ctx.restore();
      continue;
    }
    if (enemy.type === "target") {
      ctx.save();
      if (enemy.hp <= 0) ctx.globalAlpha = 0.4;
      ctx.strokeStyle = "#ffd36e";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius * 0.12, 0, Math.PI * 2);
      ctx.fillStyle = "#fff1c2";
      ctx.fill();
      ctx.fillStyle = "#fff1c2";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      if (enemy.training) ctx.font="bold 20px Segoe UI,sans-serif";
      ctx.fillText(enemy.training ? expText("練習標的","TRAINING") : enemy.targetName, enemy.x, enemy.y - enemy.radius - 25);
      if (!enemy.training) ctx.fillText(Number.isFinite(enemy.hp) ? `${enemy.hp}/${enemy.maxHp} HP` : "∞ HP", enemy.x, enemy.y - enemy.radius - 11);
      if (Number.isFinite(enemy.maxHp)) {
        const barWidth = 48;
        const barX = enemy.x - barWidth / 2;
        const barY = enemy.y + enemy.radius + 7;
        ctx.fillStyle = "#263443";
        ctx.fillRect(barX, barY, barWidth, 4);
        ctx.fillStyle = "#72e6d0";
        ctx.fillRect(barX, barY, barWidth * enemy.hp / enemy.maxHp, 4);
      }
      ctx.restore();
      continue;
    }
    if (enemy.type === "healer") {
      ctx.save();
      ctx.globalAlpha = 0.11;
      ctx.fillStyle = enemy.color;
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, ENEMY_CONFIG.healer.range, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = enemy.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, ENEMY_CONFIG.healer.range, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    if (enemy.type === "boss") {
      const splitter = enemy.variant === "splitter";
      const beamBoss = enemy.variant === "beam";
      const mirrorBoss = enemy.variant === "mirror";
      const armorSplitterBoss = enemy.variant === "armorSplitter";
      const airstrikeBoss = enemy.variant === "airstrikeArmor";
      const chaosBoss = enemy.variant === "chaos";
      ctx.strokeStyle = (armorSplitterBoss || airstrikeBoss || chaosBoss) && enemy.armorPulse > 0
        ? "#fff0a8"
        : (mirrorBoss || chaosBoss) && enemy.activeParryTimer > 0
        ? "#fff08a"
        : airstrikeBoss ? "#ffb3bb" : armorSplitterBoss ? "#ffd0a3" : chaosBoss ? "#f0c8ff"
          : mirrorBoss ? "#fff0a8" : beamBoss ? "#b5f8ff" : splitter ? "#e2bdff" : "#ffb2c2";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.save();
      ctx.fillStyle = airstrikeBoss ? "#ffe0e3" : armorSplitterBoss ? "#fff0e0" : chaosBoss ? "#f7eaff"
        : mirrorBoss ? "#fff4c8" : beamBoss ? "#e0fbff" : splitter ? "#f1e6ff" : "#ffe6ec";
      ctx.font = "800 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        airstrikeBoss ? "AIRSTRIKE ARMOR BOSS"
          : armorSplitterBoss ? "ARMOR SPLITTER BOSS"
          : mirrorBoss ? `P${enemy.mirrorSourcePlayerId} MIRROR BOSS`
          : chaosBoss ? `CHAOS: ${CHAOS_BOSS_ATTACK_LABELS[enemy.lastChaosAttack] || "RANDOM ATTACK"}`
          : beamBoss ? "RICOCHET BEAM BOSS" : splitter ? "SPLITTER BOSS" : "SHOTGUN BOSS",
        enemy.x, enemy.y - enemy.radius - 24
      );
      ctx.restore();
    }
    if (enemy.type === "charger" && enemy.chargeState === "windup") {
      ctx.save();
      const pulse = 0.45 + (Math.sin(performance.now() / 55) + 1) * 0.22;
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = "#fff1bd";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius + 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = enemy.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(enemy.x, enemy.y);
      ctx.lineTo(enemy.x + enemy.chargeDirX * 68, enemy.y + enemy.chargeDirY * 68);
      ctx.stroke();
      ctx.restore();
    } else if (enemy.type === "charger" && enemy.chargeState === "dashing") {
      ctx.save();
      ctx.strokeStyle = `${enemy.color}bb`;
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(enemy.x - enemy.chargeDirX * 40, enemy.y - enemy.chargeDirY * 40);
      ctx.lineTo(enemy.x, enemy.y);
      ctx.stroke();
      ctx.restore();
    }
    if (enemy.type === "counter" && enemy.counterWindup > 0
      && Math.floor(performance.now() / 70) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if ((enemy.variant === "armorSplitter" || enemy.variant === "airstrikeArmor" || enemy.variant === "chaos")
      && enemy.armorPulse > 0) {
      ctx.beginPath();
      const pulseDuration = enemy.variant === "armorSplitter"
        || enemy.variant === "chaos" && enemy.lastChaosAttack === "armor" ? 0.4 : 0.55;
      ctx.arc(enemy.x, enemy.y, 135 * (1 - enemy.armorPulse / pulseDuration), 0, Math.PI * 2);
      ctx.strokeStyle = enemy.variant === "airstrikeArmor"
        ? `rgba(255,89,104,${enemy.armorPulse / pulseDuration})`
        : `rgba(255,173,98,${enemy.armorPulse / pulseDuration})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (enemy.type === "tracker") {
      ctx.strokeStyle = "#d9c2ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (game.players.some((player) => player.autoAimTarget === enemy)) {
      ctx.strokeStyle = "#fff08a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#070b12";
    ctx.beginPath(); ctx.ellipse(enemy.x, enemy.y + 5, enemy.radius + 5, enemy.radius * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = enemy.color;
    ctx.beginPath(); ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2); ctx.fill();
    if (enemy.type === "counter" && enemy.counterWindup > 0) {
      ctx.save();
      ctx.globalAlpha = Math.floor(performance.now() / 70) % 2 === 0 ? 1 : 0.3;
      ctx.strokeStyle = "#fff0fa";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, enemy.radius + 9, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    if (enemy.type === "shielder" && enemy.shieldHp > 0) {
      ctx.save();
      ctx.strokeStyle = enemy.shieldLockTimer > 0 ? "#fff0a3" : "#a9f0ff";
      ctx.lineWidth = enemy.shieldLockTimer > 0 ? 9 : 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius + 5,
        enemy.shieldAngle - ENEMY_CONFIG.shield.arc / 2,
        enemy.shieldAngle + ENEMY_CONFIG.shield.arc / 2);
      ctx.stroke();
      ctx.restore();
    }
    if (enemy.type === "splitter" || enemy.type === "enhancedSplitter") {
      for (let mark = 0; mark < enemy.splitRemaining; mark++) {
        ctx.fillStyle = enemy.type === "enhancedSplitter" ? "#fff0b6" : "#f7d9ff";
        ctx.beginPath();
        ctx.arc(enemy.x - (enemy.splitRemaining - 1) * 4 + mark * 8,
          enemy.y - enemy.radius - 8, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (enemy.type === "healer") {
      ctx.fillStyle = "#eafff1";
      ctx.fillRect(enemy.x - 2, enemy.y - 8, 4, 16);
      ctx.fillRect(enemy.x - 8, enemy.y - 2, 16, 4);
    } else if (enemy.type === "charger") {
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(Math.atan2(enemy.chargeDirY || 0, enemy.chargeDirX || 1));
      ctx.fillStyle = "#fff0df";
      ctx.beginPath(); ctx.moveTo(enemy.radius * 0.72, 0);
      ctx.lineTo(-enemy.radius * 0.45, -6); ctx.lineTo(-enemy.radius * 0.45, 6);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (enemy.type === "spreader") {
      ctx.strokeStyle = "#fff0ba";
      ctx.lineWidth = 2;
      for (const offset of [-6, 0, 6]) {
        ctx.beginPath(); ctx.moveTo(enemy.x + offset, enemy.y - 5);
        ctx.lineTo(enemy.x + offset * 1.5, enemy.y + 5); ctx.stroke();
      }
    } else if (enemy.type === "counter" && enemy.counterCooldown <= 0) {
      ctx.strokeStyle = "#ffd3f0";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, enemy.radius + 3, 0, Math.PI * 2); ctx.stroke();
    } else if (enemy.type === "delayed") {
      ctx.strokeStyle = "#edf0ff";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, 5, 0, Math.PI * 2); ctx.stroke();
    } else if (enemy.type === "comboShooter" && enemy.comboCurrentPattern) {
      ctx.save();
      ctx.fillStyle = "#fff";
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(enemy.comboCurrentPattern === "spread" ? "S" : enemy.comboCurrentPattern === "homing" ? "H" : "N",
        enemy.x, enemy.y + 3);
      ctx.restore();
    }
    ctx.fillStyle = "#17202a";
    ctx.beginPath(); ctx.arc(enemy.x + 4, enemy.y - 3, 4, 0, Math.PI * 2); ctx.fill();
    if (enemy.hp < enemy.maxHp || enemy.maxHp > 1) {
      const barWidth = enemy.type === "boss" ? 110 : enemy.radius * 2;
      const barHeight = enemy.type === "boss" ? 6 : 4;
      const barX = enemy.x - barWidth / 2;
      const barY = enemy.y - enemy.radius - 11;
      ctx.fillStyle = "#263443";
      ctx.fillRect(barX, barY, barWidth, barHeight);
      ctx.fillStyle = "#ff7589";
      ctx.fillRect(barX, barY, barWidth * enemy.hp / enemy.maxHp, barHeight);
    }
    if (enemy.variant === "beam"
      || enemy.variant === "mirror" && enemy.mirrorUpgrades.beam > 0
      || enemy.variant === "chaos" && (enemy.chaosAttack === "beam" || enemy.chaosAttack === "mirrorBeam")) {
      const heatWidth = 90;
      const heatX = enemy.x - heatWidth / 2;
      const heatY = enemy.y + enemy.radius + 10;
      ctx.fillStyle = "#263443";
      ctx.fillRect(heatX, heatY, heatWidth, 5);
      ctx.fillStyle = enemy.beamOverheat > 0 ? "#ff6076"
        : enemy.variant === "mirror" ? "#ffe078" : enemy.variant === "chaos" ? "#d875ff" : "#5ae6ff";
      ctx.fillRect(heatX, heatY, heatWidth * (enemy.beamHeat / BEAM_HEAT_CAPACITY), 5);
      ctx.fillStyle = "#eaf2fc";
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        enemy.beamOverheat > 0 ? `OVERHEAT ${enemy.beamOverheat.toFixed(1)}s` : `HEAT ${enemy.beamHeat.toFixed(1)}/${BEAM_HEAT_CAPACITY}s`,
        enemy.x, heatY + 17
      );
      ctx.textAlign = "left";
    }
  }
}

function drawAirstrikeWarnings() {
  for (const enemy of game.enemies) {
    if (enemy.variant !== "airstrikeArmor" && enemy.variant !== "chaos") continue;
    for (const strike of enemy.airstrikes) {
      ctx.save();
      if (strike.detonated) {
        const progress = strike.timeLeft / 0.25;
        ctx.fillStyle = `rgba(255,45,65,${progress * 0.32})`;
        ctx.strokeStyle = `rgba(255,100,110,${progress})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(strike.x, strike.y, strike.radius * (1.15 - progress * 0.15), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const progress = 1 - strike.timeLeft / strike.duration;
        const pulse = Math.sin(performance.now() / 65) * 3;
        ctx.fillStyle = "rgba(255,35,55,0.2)";
        ctx.strokeStyle = "#ff354f";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(strike.x, strike.y, strike.radius + pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = "#ffe7a3";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(
          strike.x, strike.y, strike.radius * 0.78,
          -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress
        );
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "800 16px Segoe UI, sans-serif";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#4a0710";
        ctx.strokeText(`空爆 ${Math.max(0, strike.timeLeft).toFixed(1)}s`, strike.x, strike.y);
        ctx.fillStyle = "#fff5ed";
        ctx.fillText(`空爆 ${Math.max(0, strike.timeLeft).toFixed(1)}s`, strike.x, strike.y);
      }
      ctx.restore();
    }
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

function drawBullets() {
  for (const bullet of game.bullets) {
    if ((bullet.parryBurst || bullet.cardShot && bullet.launchDelay <= 0) && Number.isFinite(bullet.previousX)) {
      const dx = bullet.previousX - bullet.x, dy = bullet.previousY - bullet.y;
      const length = Math.hypot(dx, dy);
      if (length > 1) {
        const trail = Math.min(length, 24) / length;
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = bullet.color;
        ctx.lineWidth = Math.max(2, bullet.radius * .9);
        ctx.beginPath(); ctx.moveTo(bullet.x + dx * trail, bullet.y + dy * trail);
        ctx.lineTo(bullet.x, bullet.y); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    if (bullet.launchDelay > 0) {
      ctx.globalAlpha = Math.floor(performance.now() / 90) % 2 === 0 ? 0.95 : 0.28;
      ctx.strokeStyle = "#e9edff";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(bullet.x, bullet.y, bullet.radius + 3, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.shadowBlur = bullet.owner === "player" ? 12 : 7;
    ctx.shadowColor = bullet.color;
    ctx.fillStyle = bullet.color;
    if(bullet.regionShape==="blade"){
      ctx.save();ctx.translate(bullet.x,bullet.y);ctx.rotate(Math.atan2(bullet.vy,bullet.vx));
      ctx.strokeStyle="#ffb7cf";ctx.lineWidth=5;ctx.beginPath();ctx.arc(-16,0,22,-1,1);ctx.stroke();ctx.restore();
    }else if(bullet.owner==="enemy" && ["wall","wave"].includes(bullet.regionShape)){
      ctx.save();ctx.translate(bullet.x,bullet.y);ctx.rotate(Math.atan2(bullet.vy,bullet.vx));
      ctx.fillRect(-7,-10,14,20);ctx.fillStyle="#fff3b4";ctx.fillRect(2,-10,3,20);ctx.restore();
    }else{ctx.beginPath();ctx.arc(bullet.x,bullet.y,bullet.radius,0,Math.PI*2);ctx.fill()}
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}

function drawBeams() {
  for (const beam of game.beams) {
    ctx.save();
    ctx.strokeStyle = beam.color;
    ctx.shadowBlur = 18;
    ctx.shadowColor = beam.color;
    ctx.lineWidth = beam.width || 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(beam.x1, beam.y1);
    ctx.lineTo(beam.x2, beam.y2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles() {
  for (const particle of game.particles) {
    if (particle.chainPoints) {
      const points = particle.chainPoints;
      const first = points[0];
      ctx.save();
      ctx.globalAlpha = particle.life / particle.maxLife;
      ctx.strokeStyle = "#a9c8ff";
      ctx.shadowColor = "#96abff";
      ctx.shadowBlur = 9;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(first.x, first.y);
      for (let i = 1; i < points.length; i++) {
        const previous = points[i - 1], point = points[i];
        ctx.lineTo((previous.x + point.x) / 2 - (point.y - previous.y) * .12,
          (previous.y + point.y) / 2 + (point.x - previous.x) * .12);
        ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
      ctx.restore();
    } else if (particle.impactRadius) {
      const fade = particle.life / particle.maxLife;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = "#82eaff38";
      ctx.strokeStyle = "#a3efff";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(particle.x, particle.y, particle.impactRadius * (1 - .65 * fade), 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (particle.blastRadius) {
      const fade = particle.life / particle.maxLife;
      const radius = particle.fixedRadius ? particle.blastRadius : particle.blastRadius * (1 - 0.8 * fade ** 4);
      ctx.save();
      ctx.translate(particle.x, particle.y);
      ctx.globalAlpha = fade;
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      glow.addColorStop(0, "#fffbd5");
      glow.addColorStop(0.35, "#ffb347c0");
      glow.addColorStop(0.85, "#ff69282a");
      glow.addColorStop(1, "#ffab5655");
      ctx.fillStyle = glow;
      ctx.strokeStyle = "#ffe6a1";
      ctx.shadowColor = "#ff852e";
      ctx.shadowBlur = 12;
      ctx.lineWidth = 1 + fade * 4;
      ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (particle.pickup) {
      ctx.fillStyle = "#72e6d0";
      ctx.beginPath(); ctx.arc(particle.x, particle.y, 9 + Math.sin(performance.now() / 130) * 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#10221f";
      ctx.fillRect(particle.x - 2, particle.y - 6, 4, 12);
      ctx.fillRect(particle.x - 6, particle.y - 2, 12, 4);
    } else {
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.beginPath(); ctx.arc(particle.x, particle.y, 3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawDamageNumbers() {
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "800 17px Segoe UI, sans-serif";
  for (const damageNumber of game.damageNumbers) {
    ctx.globalAlpha = Math.max(0, damageNumber.life / damageNumber.maxLife);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#101820";
    ctx.strokeText(damageNumber.text, damageNumber.x, damageNumber.y);
    ctx.fillStyle = "#fff1c2";
    ctx.fillText(damageNumber.text, damageNumber.x, damageNumber.y);
  }
  ctx.restore();
}

function drawExpeditionWeaponHud(controlsHeights) {
  const players = game.players.filter((player) => player.expeditionLoadout);
  if (!players.length) return;
  const underground=!!expeditionRoom()?.walls;
  const cardWidth = Math.min(underground || expeditionRoom()?.solids ? Math.max(142,viewWidth*.25) : 300, 300, Math.max(108, (viewWidth - 38) / players.length));
  const compact = !!expeditionRoom()?.solids || mobileTouch.classList.contains("is-active");
  const cardHeight = compact ? 50 : 78;
  players.forEach((player) => {
    const loadout = expeditionCombatLoadout(player);
    if (underground && !loadout.owned.length) return;
    const weaponId = expeditionWeaponId(player);
    const weapon = expeditionWeapon(player);
    const grenadeCapacity = expeditionCards.supplyCapacity(player, "grenade");
    const nextId = loadout.slots[(loadout.activeSlot + 1) % 2];
    const bottom = controlsHeights[player.id - 1] ?? 0;
    const top = Math.max(70, viewHeight - cardHeight - Math.max(compact ? 5 : 44, bottom));
    const x = player.id === 1 ? 14 : Math.max(14, viewWidth - cardWidth - 14);
    ctx.fillStyle = "#07111ddd";
    ctx.fillRect(x, top, cardWidth, cardHeight);
    ctx.strokeStyle = player.id === 1 ? "#72e6d088" : "#6eafff88";
    ctx.strokeRect(x, top, cardWidth, cardHeight);
    game.expedition.cards?.loadouts[player.id - 1].forEach((id, slot) => {
      if (id) drawExpCardIcon(ctx, id, x + 11 + 20 * slot, top - 11, 17);
    });
    if (compact) {
      drawExpeditionWeaponIcon(ctx, weaponId, x + 32, top + 24, 54);
      drawExpeditionWeaponIcon(ctx, nextId, x + cardWidth - 25, top + 23, 36, 0.72);
      ctx.textAlign = "left";
      ctx.fillStyle = "#dff5ff";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      const width = cardWidth - 110;
      ctx.fillText("P" + player.id + "  " + t(weapon?.nameKey || "exp.loadout.empty"), x + 62, top + 18, width);
      const ammo = !weapon ? "—" : weapon.magazine === null ? "∞" : expeditionAmmo(player) + "/" + weapon.magazine;
      ctx.fillText(ammo + (game.expedition.grenadesUnlocked ? "    G " + loadout.grenades + "/" + grenadeCapacity : ""), x + 62, top + 35, width);
      if (loadout.reloads[weaponId] && weapon?.reload) {
        ctx.fillStyle = "#ffcf79";
        ctx.fillRect(x + 62, top + 41, width * clamp(1 - loadout.reloads[weaponId] / weapon.reload, 0, 1), 3);
      }
      return;
    }
    const iconSize = clamp(cardWidth * 0.27, 38, 74);
    drawExpeditionWeaponIcon(ctx, weaponId, x + 6 + iconSize / 2, top + 26, iconSize);
    ctx.textAlign = "left";
    ctx.font = "700 12px Segoe UI, sans-serif";
    ctx.fillStyle = player.id === 1 ? "#72e6d0" : "#6eafff";
    const ammoText = !weapon ? "—" : weapon.magazine === null ? "∞" : `${expeditionAmmo(player, weaponId)}/${weapon.magazine}`;
    const textX = x + iconSize + 12;
    const textWidth = cardWidth - iconSize - 20;
    ctx.fillText(`P${player.id}  ${weapon ? t(weapon.nameKey) : t("exp.loadout.empty")}`, textX, top + 21, textWidth);
    ctx.fillStyle = "#f1f6fc";
    ctx.font = "800 13px Segoe UI, sans-serif";
    const grenadeText = game.expedition.grenadesUnlocked ? "  " + t("exp.hud.grenade", {
      count: loadout.grenades, capacity: grenadeCapacity }) : "";
    ctx.fillText(ammoText + grenadeText, textX, top + 39, textWidth);
    if (loadout.reloads[weaponId] && weapon) {
      const ratio = 1 - loadout.reloads[weaponId] / Math.max(0.01, weapon.reload);
      const barWidth = textWidth;
      ctx.fillStyle = "#253542"; ctx.fillRect(textX, top + 47, barWidth, 5);
      ctx.fillStyle = "#f0b85b"; ctx.fillRect(textX, top + 47, barWidth * clamp(ratio, 0, 1), 5);
      ctx.fillStyle = "#f0d39a";
      ctx.font = "9px Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(`${t("exp.hud.reload")} ${Math.round(clamp(ratio, 0, 1) * 100)}%`, x + cardWidth - 8, top + 68, textWidth * 0.5);
      ctx.textAlign = "left";
    }
    drawExpeditionWeaponIcon(ctx, nextId, x + 25, top + 64, 40, 0.84);
    ctx.fillStyle = "#dce8f2";
    ctx.font = "10px Segoe UI, sans-serif";
    ctx.fillText(nextId ? (loadout.reloads[nextId] ? "↻ " : "") + t(EXPEDITION_WEAPONS[nextId].nameKey) : t("exp.loadout.empty"), x + 50, top + 68,
      cardWidth - 62 - (loadout.reloads[weaponId] ? textWidth * 0.5 : 0));
  });
}

function drawExpeditionControls() {
  const heights = [];
  if (game.state !== "playing" || game.expedition.victory || showExpeditionStartGuide()) return heights;
  const touch = mobileTouchInputActive() ? touchPlayer() : null;
  const players = game.players.filter(p => p.controlType !== "touch" && p !== touch && !p.dead);
  if (!players.length) return heights;
  const width = Math.min(258, players.length === 2 ? (viewWidth - 32) / 2 : viewWidth - 24);
  const column = (width-16)/2;
  ctx.save();
  ctx.textBaseline = "middle";
  for (const p of players) {
    const state = expActionState(p);
    const controls = [
      ["skill",expText("スキル","Skill"),"skill"],
      ["grenade",t("action.grenade"),"grenade"],
      ["heal",expText("回復","Heal"),"heal"],
      ["reload",t("action.reload"),"reload"],
      ["fire",expText("射撃","Fire"),"fire"],
      ["autoAim",expText("自動照準","Auto aim"),"autoAim"],
      ["parry",expText("パリィ","Parry"),"parry"],
      ["map",expText("マップ","Map"),"map"],
      ["weapon",expText("武器切替","Switch weapon"),expeditionCombatLoadout(p).activeSlot ? "weaponPrev" : "weaponNext"],
      ["interact",state.ally ? expText("蘇生","Revive") : state.site?.kind === "npc" ? expText("話す","Talk")
        : state.site?.kind === "training" ? p.expTraining ? expText("訓練終了","End practice") : expText("訓練開始","Practice")
        : expText("使う","Use"),"interact"],
      ["pause",expText("メニュー","Menu"),"pause"]
    ].filter(([action])=>state[action]);
    if (!controls.length) continue;
    const height = 24 + Math.ceil(controls.length/2)*20;
    const x = p.id === 1 ? 12 : viewWidth - 12 - width;
    const y = viewHeight - 10 - height;
    heights[p.id - 1] = height + 16;
    ctx.fillStyle = "#0b1723ee";
    ctx.fillRect(x,y,width,height);
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillStyle = p.id === 1 ? "#8debd7" : "#94c7ff";
    ctx.fillText("P"+p.id+"  ·  "+expDeviceName(p.controlType),x+8,y+10,width-16);
    const bindings = expBindings[p.controlType]["p"+p.id];
    controls.forEach(([action,label,binding],i)=>{
      const left = x+8+(i%2)*column;
      const top = y+20+Math.floor(i/2)*20;
      const key = expBindingLabel(bindings[binding]);
      const keyWidth = Math.min(column*.49,Math.max(22,ctx.measureText(key).width+8));
      const cue = state.cues[action];
      ctx.fillStyle = cue ? "#755525" : "#20364a";
      ctx.fillRect(left,top,keyWidth,17);
      if (cue) {
        ctx.strokeStyle = "#ffe079";
        ctx.strokeRect(left,top,keyWidth,17);
      }
      ctx.fillStyle = cue ? "#fff5cb" : "#f0f5fb";
      ctx.textAlign = "center";
      ctx.fillText(key,left+keyWidth/2,top+8.5,keyWidth-5);
      ctx.textAlign = "left";
      ctx.fillText(label,left+keyWidth+5,top+8.5,column-keyWidth-8);
    });
  }
  ctx.restore();
  return heights;
}

function showExpeditionStartGuide() {
  return game.state === "playing" && game.expedition.currentRoomId === "home"
    && game.players.some(p => !p.dead && (p.expStartGuide?.move || p.expStartGuide?.fire));
}

function drawExpeditionTrainingNotice() {
  const state = game.expedition;
  if (!(state.trainingNotice?.until > state.seconds)) return;
  const name = t(expeditionRoom(state.trainingNotice.id).nameKey);
  const label = expText(name + "が利用可能になりました", name + " is now open");
  const {x,y,width} = expeditionGuidePlacement(Math.min(viewWidth-16,400),30,76);
  ctx.save();
  ctx.fillStyle = "#101923ed";
  ctx.fillRect(x,y,width,30);
  ctx.textAlign = "center";
  ctx.font = "bold 13px Segoe UI,sans-serif";
  ctx.fillStyle = "#a4f7ec";
  ctx.fillText(label,x+width/2,y+20,width-16);
  ctx.restore();
}

function drawExpeditionStartGuide() {
  if (!showExpeditionStartGuide()) return;
  const pending = game.players.filter(p => !p.dead && (p.expStartGuide?.move || p.expStartGuide?.fire));
  const height = pending.length * 23 + 8;
  const {x,y,width} = expeditionGuidePlacement(Math.min(viewWidth - 16,480),height,Math.max(94,viewHeight*.24));
  ctx.fillStyle = "#101923ed";
  ctx.fillRect(x, y, width, height);
  ctx.font = "bold 13px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  for (const [index, p] of pending.entries()) {
    const touch = p.controlType === "touch" || (mobileTouchInputActive() && p === touchPlayer());
    const move = !touch && p.controlType === "keyboard"
      ? ["up","left","down","right"].map(action => expBindingLabel(expKeys(p.id)[action])).join(" / ")
      : expText("左スティック", "Left stick");
    const fire = touch ? expText("敵を狙うと自動射撃", "Aim at an enemy to auto-fire")
      : expText("射撃 ", "Fire ") + trainingKey(p, "fire");
    ctx.fillStyle = expPilotColor(p);
    const hints = [];
    if (p.expStartGuide.move) hints.push(expText("移動 ", "Move ") + move);
    if (p.expStartGuide.fire) hints.push(fire);
    ctx.fillText((game.players.length > 1 ? "P" + p.id + "  ·  " : "") + hints.join("     /     "),
      x + width / 2, y + 20 + 23 * index, width - 18);
  }
}

function drawExpProgressHud() {
  const state = game.expedition;
  const touch = mobileTouch.classList.contains("is-active");
  const room = expeditionRoom();
  const guide = touch && room.walls;
  const width = guide ? viewWidth*.5-8 : Math.min(820, viewWidth - (touch ? 12 : 136));
  const x = guide ? 6 : touch ? (viewWidth - width) / 2 : 10;
  const levelUp = game.players.filter(p => p.expLevelFlash > 0);
  let status = state.combatLocked ? t("exp.combat") : state.messageTimer > 0 ? t(state.message) : "";
  if (game.state === "playing" && !state.combatLocked && !state.victory) {
    for (const p of game.players) {
      const site = !p.dead && nearExpSite(p);
      if (!site || expAlly(p)) continue;
      const prompt = (game.players.length > 1 ? "P"+p.id+" · " : "") + expInteractPrompt(p,site);
      status = width < 580 ? prompt : prompt + " · " + expSiteLabel(site);
      break;
    }
  }
  if (levelUp.length) status = levelUp.map(p => "P" + p.id + "   Lv." + p.expeditionProgress.level).join("  ") + "  LEVEL UP";
  if (state.notice && state.messageTimer > 0) status = state.notice;
  if (state.saveFailed) status = expSaveError();
  ctx.save();
  ctx.translate(x, 4);
  ctx.fillStyle = "#101923ea";
  ctx.fillRect(0, 0, width, 62);
  ctx.textAlign = "left";
  ctx.font = "bold 12px Segoe UI, sans-serif";
  ctx.fillStyle = "#79D6EC";
  const tier = state.routeTiers[room.route];
  const phase = tier ? expText(["序盤","中盤","終盤","最終"], ["Early","Middle","Late","Final"])[EXP_ROUTE_TIERS.indexOf(tier)] : "";
  ctx.fillText([t(room.nameKey), phase, room.extraEnemies ? expText("強敵","Elite") : state.race?"":state.run.loop||state.run.base==="hard"?runLabel(state):game.score].filter(value => value !== "").join(" · "), 8, 15, width * .33);
  ctx.textAlign = "center";
  ctx.fillStyle = levelUp.length ? "#ffe08a" : state.combatLocked ? "#ff93a1" : "#e3f4fc";
  if(state.race){
    ctx.fillStyle=state.race.invalid?"#ff977d":"#79D6EC";
    ctx.fillText((state.race.invalid?"DEV ":"")+"v"+state.race.ruleVersion+" · "+raceClock(raceTime(state.race)),width*.54,15,width*.37);
    if(status&&!state.combatLocked){
      ctx.fillStyle="#101923ed";ctx.fillRect(0,62,width,20);ctx.fillStyle="#e3f4fc";
      ctx.fillText(status,width/2,76,width-12);
    }
  }else ctx.fillText(status, width * .54, 15, width * .37);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffce80";
  ctx.fillText("COIN  " + state.wallet.hundredths / 100, width - 8, 15, width * .24);
  const span = width / game.players.length;
  const skillStatuses = game.players.map(player => expeditionCards.skillStatus(player));
  const shieldStatuses = game.players.map(player => expeditionCards.shieldStatus(player));
  const cardStatuses = game.players.map((player, index) => {
    const parry = expeditionCards.parryStatus(player);
    const weapon = expeditionCards.weaponStatus(player);
    const labels = [];
    if (parry.charged) labels.push(expText("✦ チャージ準備完了", "✦ Charge ready"));
    if (parry.adrenaline) labels.push(expText("アドレナリン ", "Adrenaline ") + parry.adrenaline.toFixed(1) + "s");
    if (weapon?.tactical) labels.push(expText("装填強化 ", "Tactical ") + weapon.tactical.toFixed(1) + "s");
    if (weapon?.last) labels.push(expText("最終弾 ×", "Last shot ×") + weapon.lastMultiplier);
    if (weapon?.swapCharged) labels.push(expText("切替強化 ×2", "Swap shot ×2"));
    else if (weapon?.swapCooldown > 1e-9) labels.push(expText("切替CT ", "Swap CD ") + weapon.swapCooldown.toFixed(1) + "s");
    else if (weapon?.swapReady) labels.push(expText("切替で強化", "Swap to charge"));
    const { afterburner } = skillStatuses[index];
    if (afterburner > 1e-9) labels.push(expText("アフターバーナー ", "Afterburner ") + afterburner.toFixed(1) + "s");
    const shield = shieldStatuses[index];
    if (shield) labels.push(shield.ready ? expText("シールド準備完了", "Shield ready")
      : expText("シールド充填 ", "Shield charging ") + shield.charge.toFixed(1) + "/" + shield.total + "s");
    const supply = expeditionCards.supplyStatus(player);
    if (supply.emergency) labels.push(expText("緊急処置 ", "Emergency Treatment ") + supply.emergency.toFixed(1) + "s");
    if (supply.unyielding) labels.push(expText("不屈", "Unyielding"));
    if (supply.recycled) labels.push(expText("リサイクル · 消費なし", "Recycle · Medkit kept"));
    if (supply.grenadeSupplied) labels.push(expText("グレネード補充 ＋1", "Grenade supplied +1"));
    return labels.join(" · ");
  });
  const statusHeight = cardStatuses.some(Boolean) ? 20 : 0;
  if (statusHeight) {
    ctx.fillStyle = "#101923ed";
    ctx.fillRect(0, 62, width, statusHeight);
  }
  game.players.forEach((p, i) => {
    const data = p.expeditionProgress;
    const left = span * i + 8;
    const dual = skillStatuses[i].dual;
    const active = dual ? expText("スキル ", "Skill ") + dual.stock + "/" + dual.capacity
      + (dual.remaining > 0 ? " · " + dual.remaining.toFixed(1) + "s" : "")
      : !p.activeSkill ? "" : p.activeCooldown > 0 ? p.activeCooldown.toFixed(1) + "s" : EXP_ACTIVES[p.activeSkill].label + " ✓";
    ctx.textAlign = "left";
    ctx.fillStyle = p.dead ? "#ff8792" : i ? "#93c4ff" : "#87efdb";
    ctx.fillText("P" + p.id + "   Lv." + data.level + "   HP " + formatDamageAmount(Math.max(0,p.hp)) + "/" + formatDamageAmount(p.maxHp) +
      "   HEAL " + p.healCharges + "/" + expeditionCards.supplyCapacity(p, "heal") + "   " + (p.dead ? "DOWN" : active), left, 34, span - 16);
    if (dual) {
      const bar = Math.min(72, span * .26);
      const right = left + span - 16 - bar;
      ctx.fillStyle = "#405365";
      ctx.fillRect(right, 39, bar, 3);
      ctx.fillStyle = "#b5a4ff";
      ctx.fillRect(right, 39, bar * clamp(1 - dual.remaining / dual.total, 0, 1), 3);
    }
    const required = expRequired(data.level);
    ctx.font = "bold 10px Segoe UI, sans-serif";
    ctx.fillStyle = "#dceaf2";
    ctx.fillText("EXP " + data.xp + "/" + required + "   " + data.skillPoints + " SP", left, 53, Math.min(120,span * .47));
    const offset = Math.min(126, span * .5);
    ctx.fillStyle = "#405365";
    ctx.fillRect(left + offset, 47, span - offset - 16, 5);
    ctx.fillStyle = "#79D6EC";
    ctx.fillRect(left + offset, 47, (span - offset - 16) * data.xp / required, 5);
    if (cardStatuses[i]) {
      ctx.fillStyle = "#ffda99";
      ctx.fillText(cardStatuses[i], left, 76, span - 16);
    }
    ctx.font = "bold 12px Segoe UI, sans-serif";
  });
  if (game.state==="playing" && !state.combatLocked && !state.victory && !dodgeTutorialPlayers().length) {
    const advice = northRouteAdvice(state,room) || firstTripAdvice(state,room);
    if (advice) {
      ctx.fillStyle = "#101923ed";
      ctx.fillRect(0,62+statusHeight,width,22);
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffe0a0";
      ctx.fillText(advice,width/2,77+statusHeight,width-16);
    }
  }
  ctx.restore();
}

function drawHud() {
  if (game.state === "menu") return;
  ctx.save();
  if (game.mode === "expedition" && game.expedition) {
    if (expMenu.town) { ctx.restore(); return; }
    drawExpProgressHud();
    drawExpeditionWeaponHud(drawExpeditionControls());
    if (game.state === "playing") {
      drawExpeditionStartGuide();
      drawExpeditionTrainingNotice();
    }
    if (game.state === "playing" && game.players.filter(p => p.controlType === "gamepad").length > getConnectedGamepads().length) {
      ctx.fillStyle = "#ffb36b";
      ctx.font = "12px Segoe UI, sans-serif";
      ctx.fillText("GAMEPAD NOT DETECTED", 12, 83);
    }
    ctx.restore();
    return;
  }
  ctx.fillStyle = "#72e6d0";
  ctx.font = "800 14px Segoe UI, sans-serif";
  const displayWave = Math.max(1, game.wave);
  const modeLabel = game.mode === "expedition"
    ? `${t("modeLabel.expedition")} / ${t(expeditionRoom()?.nameKey || "modeLabel.expedition")}`
    : game.mode === "range" ? t("modeLabel.range")
    : game.mode === "duel" ? t("modeLabel.duel")
      : game.mode === "shield" ? `${t("modeLabel.shield")} / ${t("hud.wave", { wave: Math.min(displayWave, REFLECT_SURVIVAL_MAX_WAVE), max: REFLECT_SURVIVAL_MAX_WAVE })}`
        : game.mode === "endless"
          ? `${t("modeLabel.endless")} LOOP ${endlessLoopForWave(displayWave)} / ${t("checkpoint.statusWave", { wave: endlessWaveInCycle(displayWave) })} / DEATHS ${game.endlessDeaths}/3`
          : t("hud.wave", { wave: Math.min(game.wave || 1, MAX_WAVE), max: MAX_WAVE });
  ctx.fillText(modeLabel, 30, 40);
  ctx.fillStyle = "#eaf2fc";
  ctx.font = "700 13px Segoe UI, sans-serif";
  const scoreLabel = game.mode === "duel"
    ? `P1 ${game.duelWins[1]} - ${game.duelWins[2]} P2 / ${DUEL_WINS_TO_WIN}`
    : `SCORE ${game.score}`;
  ctx.textAlign = "right";
  ctx.fillText(scoreLabel, viewWidth - 30, 40);
  ctx.textAlign = "left";
  const sideBySide = game.players.length === 2;
  const columnWidth = sideBySide ? (viewWidth - 72) / 2 : viewWidth - 60;
  game.players.forEach((player, index) => {
    const x = sideBySide ? 24 + index * Math.max(320, viewWidth * 0.34) : 30;
    const y = 68;
    ctx.font = "700 13px Segoe UI, sans-serif";
    ctx.fillStyle = player.id === 1 ? "#72e6d0" : "#6eafff";
    ctx.fillText(`P${player.id}`, x, y);
    for (let heart = 0; heart < player.maxHp; heart++) {
      ctx.fillStyle = !player.dead && heart < player.hp ? "#ff6076" : "#394552";
      ctx.fillText("♥", x + 30 + heart * 17, y);
    }
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillStyle = "#ffd879";
    ctx.fillText(`COIN ${player.coins}`, x + 92, y);
    ctx.fillStyle = "#cbd8e8";
    ctx.fillText(`HEAL ×${player.healCharges}  SHIELD ×${player.shields}`, x + 168, y);
    if (player.dead) {
      ctx.fillStyle = "#ff8292";
      ctx.fillText("DOWN", x + 280, y);
    }
    ctx.fillStyle = "#aebdd0";
    ctx.font = "10px Segoe UI, sans-serif";
    const passiveLabel = player.passiveSkill ? `PASSIVE ${PASSIVE_SKILLS[player.passiveSkill].name}` : "PASSIVE -";
    ctx.fillText(
      `DMG ${upgradeLevelLabel(player, "damage")}  RATE ${upgradeLevelLabel(player, "fireRate")}  SPREAD ${upgradeLevelLabel(player, "spread")} (${1 + player.upgrades.spread * 2})  HOME ${upgradeLevelLabel(player, "homing")}`,
      x, y + 18
    );
    ctx.fillText(
      `BEAM ${upgradeLevelLabel(player, "beam")}  RICOCHET ${upgradeLevelLabel(player, "ricochet")}  PIERCE ${upgradeLevelLabel(player, "piercing")}`,
      x, y + 32
    );
    ctx.fillText(passiveLabel, x, y + 46);
    const activeLabel = player.activeParryTimer > 0
      ? `AUTO PARRY ${player.activeParryTimer.toFixed(1)}s`
      : `SKILL ${player.activeSkill ? ACTIVE_SKILLS[player.activeSkill].name : "未装備"}`;
    ctx.fillStyle = player.id === 1 ? "#72e6d0" : "#6eafff";
    ctx.fillText(activeLabel, x, y + 63);
    const gaugeX = x;
    const gaugeY = y + 72;
    const gaugeWidth = Math.max(40, Math.min(132, columnWidth - 48));
    const gaugeHeight = 8;
    ctx.fillStyle = "#273747";
    ctx.fillRect(gaugeX, gaugeY, gaugeWidth, gaugeHeight);
    if (player.activeSkill) {
      ctx.fillStyle = player.activeCooldown > 0 ? "#f0b85b" : "#72e6d0";
      ctx.fillRect(gaugeX, gaugeY, gaugeWidth * (player.activeCooldown / 10), gaugeHeight);
      ctx.strokeStyle = "#71869a";
      ctx.strokeRect(gaugeX, gaugeY, gaugeWidth, gaugeHeight);
      ctx.fillStyle = "#eaf2fc";
      ctx.fillText(
        player.activeCooldown > 0 ? `${player.activeCooldown.toFixed(1)}s` : "READY",
        gaugeX + gaugeWidth + 8, y + 80
      );
    } else {
      ctx.fillStyle = "#8290a1";
      ctx.fillText("-", gaugeX + gaugeWidth + 8, y + 80);
    }
    const beamGaugeY = y + 91;
    ctx.fillStyle = "#273747";
    ctx.fillRect(gaugeX, beamGaugeY, gaugeWidth, 6);
    if (player.upgrades.beam > 0 && game.mode !== "shield") {
      ctx.fillStyle = player.beamOverheat > 0 ? "#ff6076" : "#5ae6ff";
      ctx.fillRect(gaugeX, beamGaugeY, gaugeWidth * (player.beamHeat / PLAYER_BEAM_HEAT_CAPACITY), 6);
      ctx.strokeStyle = "#71869a";
      ctx.strokeRect(gaugeX, beamGaugeY, gaugeWidth, 6);
      ctx.fillStyle = "#eaf2fc";
      ctx.fillText(
        player.beamOverheat > 0
          ? `OVERHEAT ${player.beamOverheat.toFixed(1)}s`
          : `BEAM HEAT ${player.beamHeat.toFixed(1)}/${PLAYER_BEAM_HEAT_CAPACITY}s`,
        gaugeX + gaugeWidth + 8, y + 99
      );
    } else {
      ctx.fillStyle = "#8290a1";
      ctx.fillText("-", gaugeX + gaugeWidth + 8, y + 99);
    }
    const usingTouch = player === touchPlayer() && mobileTouch.classList.contains("is-active");
    if (game.state === "playing" && player.controlType !== "touch" && !usingTouch) {
      const actions = ["fire", "autoAim", "parry", "vault", "heal"];
      if (player.activeSkill) actions.push("skill");
      actions.push("pause");
      const controls = controlHelpLine(game.mode, player.id, player.controlType, actions);
      ctx.fillStyle = "#eaf2fccc";
      ctx.fillText(controls, x, y + 115, Math.max(1, Math.min(columnWidth, viewWidth - x - 12)));
    }
  });
  const livingBoss = game.enemies.find((enemy) => enemy.type === "boss" && enemy.hp > 0);
  if (livingBoss) {
    const barWidth = Math.max(1, Math.min(460, viewWidth - 40));
    const barX = (viewWidth - barWidth) / 2;
    const barY = viewHeight - 32;
    const ratio = clamp(livingBoss.hp / livingBoss.maxHp, 0, 1);
    ctx.textAlign = "center";
    ctx.font = "800 12px Segoe UI, sans-serif";
    ctx.fillStyle = "#fff0df";
    ctx.fillText(`BOSS HP  ${formatDamageAmount(Math.max(0, livingBoss.hp))} / ${formatDamageAmount(livingBoss.maxHp)}`,
      viewWidth / 2, barY - 7);
    ctx.fillStyle = "#17212b";
    ctx.fillRect(barX, barY, barWidth, 10);
    ctx.fillStyle = ratio > 0.55 ? "#ff6575" : ratio > 0.25 ? "#ff9b62" : "#ffd166";
    ctx.fillRect(barX + 1, barY + 1, Math.max(0, (barWidth - 2) * ratio), 8);
    ctx.strokeStyle = "#ffe6d0aa";
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barWidth, 10);
  }
  if (game.state === "playing") {
    ctx.fillStyle = "#eaf2fccc";
    ctx.font = "12px Segoe UI, sans-serif";
    ctx.textAlign = "right";
    const gamepadPlayers = game.players.filter((player) => player.controlType === "gamepad").length;
    if (gamepadPlayers > getConnectedGamepads().length) {
      ctx.fillStyle = "#ffb36b";
      ctx.fillText("GAMEPAD NOT DETECTED", viewWidth - 20, 48);
    }
    if (game.wavePause > 0 && game.wave > 0) {
      ctx.textAlign = "center";
      ctx.font = "800 24px Segoe UI, sans-serif";
      ctx.fillStyle = "#eaf2fc";
      ctx.fillText(game.mode !== "endless" && game.wave >= finalWaveForMode(game.mode) && game.enemies.length === 0
        ? "SECTOR CLEAR" : `WAVE ${game.wave} CLEAR`, viewWidth / 2, 72);
    }
  }
  ctx.restore();
}
