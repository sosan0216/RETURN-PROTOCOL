"use strict";

// Enemy codex, encounter tracking and attack previews.

const EXP_CODEX_KEY = "returnProtocol.enemyCodex.expedition";
let expCodexSeen;

function expeditionCodexSeen() {
  if (expCodexSeen) return expCodexSeen;
  let seen;
  try { seen = JSON.parse(localStorage.getItem(EXP_CODEX_KEY)); } catch {}
  return expCodexSeen = new Set(Array.isArray(seen) ? seen.filter(id=>typeof id==="string") : []);
}

function recordExpeditionEncounters(enemies, defeated = []) {
  if (game.expedition?.lab) return;
  const seen = expeditionCodexSeen();
  const count = seen.size;
  for (const id of defeated) if (Object.hasOwn(EXP_CODEX_BOSSES,id)) seen.add("boss-"+id);
  for (const enemy of enemies) {
    if (enemy.hp<=0) continue;
    if (enemy.bossId) seen.add("boss-"+enemy.bossId);
    else if (enemy.leader && Object.hasOwn(EXP_CODEX_UNITS,enemy.role)) seen.add("unit-"+enemy.role);
    else {
      const id = enemy.reinforced && enemy.type==="tracker" ? "reinforcedTracker" : enemy.type;
      if (Object.hasOwn(EXP_REWARDS,id)) seen.add(id);
    }
  }
  if (seen.size!==count) try { localStorage.setItem(EXP_CODEX_KEY,JSON.stringify([...seen])); } catch {}
}

let activeCodexDemo = null;

function stopCodexDemo() {
  if (!activeCodexDemo) return;
  activeCodexDemo.button.textContent = expText("▶ 攻撃パターンを再生","▶ Play attack preview");
  activeCodexDemo.button.setAttribute("aria-pressed","false");
  activeCodexDemo = null;
}

function createCodexDemo(parent,id,color) {
  const figure = expElement(parent,"figure","codex-demo");
  const canvas = expElement(figure,"canvas","");
  canvas.width = 360; canvas.height = 160;
  canvas.setAttribute("aria-hidden","true");
  const caption = expElement(figure,"figcaption","");
  const button = expElement(figure,"button","",expText("▶ 攻撃パターンを再生","▶ Play attack preview"));
  button.type = "button";
  button.setAttribute("aria-pressed","false");
  const demo = {id,color,canvas,caption,button,patterns:CODEX_PATTERNS[id],elapsed:0};
  button.onclick=()=>{
    if (activeCodexDemo===demo) return stopCodexDemo();
    stopCodexDemo();
    activeCodexDemo = demo;
    demo.start = performance.now()-demo.elapsed;
    button.textContent = expText("Ⅱ 一時停止","Ⅱ Pause preview");
    button.setAttribute("aria-pressed","true");
  };
  paintCodexDemo(demo,0);
  return demo;
}

function paintCodexDemo(demo,elapsed) {
  const g = demo.canvas.getContext("2d");
  const phaseSeconds = 3.2;
  const pattern = demo.patterns[Math.floor(elapsed / (phaseSeconds*1000)) % demo.patterns.length];
  const time = elapsed / 1000 % phaseSeconds;
  const labels = {
    rush:["接近","Approach"],shot:["直進弾","Straight shot"],homing:["追尾弾","Homing shot"],split:["分裂","Split"],
    charge:["予告後に突進","Telegraphed charge"],fan:["扇状射撃","Spread volley"],shield:["正面防御","Frontal shield"],
    repair:["回復支援","Repair support"],ring:["全方位弾","Radial volley"],delay:["時間差射撃","Delayed shot"],
    wall:["壁で分裂する弾","Wall split"],beam:["反射ビーム","Ricochet beam"],strike:["範囲攻撃","Area strike"],
    blink:["幻影と転移","Echoes and teleport"],slash:["扇状の斬撃","Wide slash"]
  };
  if (demo.pattern!==pattern) {
    demo.caption.textContent = expText("代表パターン · ","Representative attack · ")+expText(...labels[pattern]);
    demo.pattern = pattern;
  }
  demo.elapsed = elapsed;
  const red = "#ff8491", accent = "#ffe09b", ally = "#75ead6";
  const disk = (x,y,r,color)=>{
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  };
  const line = (points,color,width=2)=>{
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(...points[0]);
    for(const point of points.slice(1)) g.lineTo(...point);
    g.stroke();
  };
  const volley = (x,y,age,count,angle=0,step=0,speed=205)=>{
    if(age<0) return;
    for(let i=0;i<count;i++){
      const a=angle+(i-(count-1)/2)*step;
      disk(x+Math.cos(a)*age*speed,y+Math.sin(a)*age*speed,4,accent);
    }
  };
  g.fillStyle="#091523";g.fillRect(0,0,360,160);
  g.strokeStyle="#172a3d";g.lineWidth=1;g.beginPath();
  for(let x=0;x<360;x+=24){g.moveTo(x,0);g.lineTo(x,160);}
  for(let y=0;y<160;y+=24){g.moveTo(0,y);g.lineTo(360,y);}
  g.stroke();
  const playerY=pattern==="homing" ? 80+Math.sin((time-.55)*2)*32 : 80;
  const enemyX=pattern==="rush" ? 65+Math.min(time*80,218)
    : pattern==="charge" ? 65+clamp((time-.62)*340,0,215)
    : pattern==="blink" && time>=.95 ? 133 : 65;
  const enemyY=pattern==="blink" && time>=.95 ? 113 : 80;
  g.fillStyle=ally;g.beginPath();g.moveTo(283,playerY);g.lineTo(302,playerY-8);g.lineTo(302,playerY+8);g.closePath();g.fill();
  if(pattern!=="split"||time<.75)disk(enemyX,enemyY,demo.id.startsWith("boss-")||demo.id.endsWith("Boss") ? 17 : 12,demo.color);
  if (pattern==="shot") volley(78,80,time-.5,1);
  else if (pattern==="fan") {
    const count = demo.id==="boss-tutorial" || demo.id==="shotgunBoss" || demo.id==="boss-east" ? 7 : ENEMY_CONFIG.spreader.pellets;
    volley(79,80,time-.65,count,0,.14);
  } else if (pattern==="homing" && time>=.58) {
    const x=75+(time-.58)*155;
    for(let i=3;i>=0;i--){
      const tailX=x-i*9, curve=clamp((tailX-75)/210,0,1);
      disk(tailX,110-32*curve+(playerY-78)*curve**2,5-i,accent);
    }
  } else if (pattern==="split" && time>=.75) {
    const travel=Math.min(135,(time-.75)*(demo.id==="enhancedSplitter"?72:56));
    for(const offset of [-1,1]) disk(65+travel,80+offset*travel/3,8,demo.color);
  } else if (pattern==="charge" && time<.62) {
    line([[82,80],[290,80]],red,3);
  } else if (pattern==="shield") {
    const turn = demo.id === "shielder" && time<1.22 ? Math.sin(time*2)*.26 : 0;
    g.strokeStyle="#78dfff";g.lineWidth=5;g.globalAlpha=.8+.2*Math.sin(time*5);
    g.beginPath();g.arc(enemyX,80,22,-.85+turn,.85+turn);g.stroke();g.globalAlpha=1;
    if (demo.id==="shielder") volley(88,80,time-1.22,1);
  } else if (pattern==="repair") {
    disk(154,76,13,demo.color);
    line([[80,80],[142,76]],ally,3);
    g.fillStyle="#32495c";g.fillRect(136,52,38,4);
    g.fillStyle=ally;g.fillRect(136,52,Math.min(38,11+time*12),4);
  } else if (pattern==="ring") {
    if(time<.55)disk(enemyX,80,21,red);
    else volley(enemyX,80,time-.55,8,0,Math.PI/4,118);
  } else if (pattern==="delay") {
    disk(105+Math.max(0,time-.3-ENEMY_CONFIG.delayed.stationaryTime)*200,80,5,time<1.3?red:accent);
  } else if (pattern==="wall") {
    g.fillStyle="#38516c";g.fillRect(242,12,8,136);
    if(time<1.12)disk(80+time*145,80,6,accent);
    else volley(241,80,time-1.12,12,Math.PI,Math.PI/6,92);
  } else if (pattern==="beam") {
    const path=[[77,80],[160,14],[235,145],[320,69]];
    line(path,time>.65&&time<2.3?"#72edfc":"#476e96",time>.65&&time<2.3?8:2);
  } else if (pattern==="strike" || pattern==="slash") {
    const ringX=pattern==="slash"?125:290;
    g.fillStyle=time<1.15?"#ff596840":"#ff59689a";
    g.beginPath();g.arc(ringX,80,pattern==="slash"?64:29,pattern==="slash"?-.62:0,pattern==="slash"?.62:Math.PI*2);
    if(pattern==="slash")g.lineTo(ringX,80);
    g.fill();
  } else if (pattern==="blink") {
    disk(time<.95?133:65,time<.95?113:80,11,"#5d8ea288");
    volley(141,110,time-1.15,3,-.18,.19);
  }
}

function updateCodexDemo(time) {
  if (activeCodexDemo) paintCodexDemo(activeCodexDemo,Math.max(0,time-activeCodexDemo.start));
}

function renderCodexCard(list,id,name,color,icon,stats,traits,tactics,location,reward) {
  const card = expElement(list,"article","enemy-codex-entry");
  card.style.setProperty("--enemy-color",color);
  const button = expElement(card,"button","");
  button.type = "button";
  button.setAttribute("aria-expanded","false");
  button.setAttribute("aria-controls","codex-"+id);
  expElement(button,"span","enemy-codex-icon "+icon).setAttribute("aria-hidden","true");
  const heading = expElement(button,"span","");
  expElement(heading,"strong","",name);
  if (stats) expElement(heading,"p","",stats);
  const details = expElement(card,"dl","enemy-codex-details");
  details.id = "codex-"+id;
  details.hidden = true;
  const entryId = id.replace(/^(normal|exp)-/,"");
  for (const [label,value] of [
    [expText("特徴","Traits"),traits],[expText("攻略法","Tactics"),tactics],
    [expText("弱点","Weaknesses"),expText(...CODEX_WEAKNESSES[entryId])],
    [expText("出現場所","Location"),location],[expText("報酬","Rewards"),reward]
  ]) {
    expElement(details,"dt","",label);
    expElement(details,"dd","",value);
  }
  let demo;
  button.onclick=()=>{
    details.hidden = !details.hidden;
    button.setAttribute("aria-expanded",String(!details.hidden));
    if (!details.hidden && !demo) demo = createCodexDemo(details,entryId,color);
    if (details.hidden && activeCodexDemo===demo) stopCodexDemo();
  };
}

function renderEnemyCodex() {
  stopCodexDemo();
  enemyCodexList.replaceChildren();
  const seen = expeditionCodexSeen();
  expElement(enemyCodexList,"h2","","EXPEDITION");
  const expedition = expElement(enemyCodexList,"div","enemy-codex-list");
  expElement(enemyCodexList,"h2","",expText("通常モード","Standard modes"));
  const standard = expElement(enemyCodexList,"div","enemy-codex-list");
  const regionName = {
    east:expText("東方面","East"),west:expText("西方面","West"),south:expText("南方面","South"),north:expText("北方面","North")
  };
  for (const [id,enemy] of Object.entries(ENEMY_ARCHETYPES)) {
    const [name,behavior,tacticsJa,tacticsEn] = CODEX_TACTICS[id];
    const split = id === "splitter" || id === "enhancedSplitter";
    const traits = expText(enemy.behavior,behavior) + (id==="shielder"
      ? " "+expText("シールド耐久：","Shield durability: ")+ENEMY_CONFIG.shield.durability : "");
    const tactics = expText(tacticsJa,tacticsEn);
    const wave = NORMAL_CODEX_BOSS_WAVES[id];
    const modes = expText("キャンペーン・エンドレス","Campaign and Endless") +
      ((wave && wave <= REFLECT_SURVIVAL_MAX_WAVE) || SHIELD_CODEX_ENEMIES.includes(id)
        ? expText("・リフレクト・サバイバル"," and Reflect Survival") : "");
    const hp = expText(enemy.hpDescription,split
      ? (id==="enhancedSplitter" ? "8 / 4 / 1" : "6 / 3 / 1") : String(enemy.hp));
    const stats = "HP "+hp+" / "+expText("移動速度 ","Speed ")+enemy.speed;
    renderCodexCard(standard,"normal-"+id,expText(enemy.name,name),enemy.color,enemy.type,stats,traits,tactics,
      modes+(wave ? " · WAVE "+wave : ""),
      expText("基本スコア ","Base score ")+(wave ? 500 : ENEMY_REWARD[id]));
    if (!seen.has(id) || !Object.hasOwn(EXP_REWARDS,id)) continue;
    const [xp,coins] = EXP_REWARDS[id];
    const regions = Object.keys(regionName).filter(route=>["runner","shooter"].includes(id)
      || !REGION_ROSTERS[route].allowed || REGION_ROSTERS[route].allowed.includes(id));
    renderCodexCard(expedition,"exp-"+id,expText(enemy.name,name),enemy.color,enemy.type,
      expText("基本HP ","Base HP ")+(split ? hp : enemy.hp),traits,tactics,regions.map(route=>regionName[route]).join(" / "),
      coins+" C · "+xp+" EXP"+(split ? expText("（分裂した個体ごと）"," per split enemy") : ""));
  }
  const [bossXp,bossCoins] = EXP_REWARDS.runner;
  for (const [id,[ja,en,traitsJa,traitsEn,tacticsJa,tacticsEn]] of Object.entries(EXP_CODEX_BOSSES)) {
    if (!seen.has("boss-"+id)) continue;
    const fixedWeapon = EXP_WEAPON_SOURCES.bossRewards[id];
    const loot = fixedWeapon ? t(EXPEDITION_WEAPONS[fixedWeapon].nameKey)
      : expText("方面ボス報酬の武器1種","One regional boss reward weapon");
    const color = id==="tutorial" ? ENEMY_ARCHETYPES.shotgunBoss.color : REGION_BOSSES[id].color;
    const hp = id==="tutorial" ? expText("HP ソロ18 / 協力30","HP 18 solo / 30 co-op")
      : expText("基本HP ","Base HP ")+REGION_BOSSES[id].hp;
    renderCodexCard(expedition,"boss-"+id,OUTROS[id][0],color,"boss",hp,expText(traitsJa,traitsEn),
      expText(tacticsJa,tacticsEn),expText(ja,en),
      expText("初回：","First victory: ")+bossCoins+" C · "+bossXp+" EXP · "+loot+
        expText("。再戦：方面に応じたコインと経験値。"," · Rematch: coins and XP based on the area."));
  }
  for (const [id,[ja,en,color,traitsJa,traitsEn,tacticsJa,tacticsEn]] of Object.entries(EXP_CODEX_UNITS)) {
    if (!seen.has("unit-"+id)) continue;
    renderCodexCard(expedition,"unit-"+id,expText(ja,en),color,"",null,expText(traitsJa,traitsEn),
      expText(tacticsJa,tacticsEn),id==="echo" ? expText("西・北方面のボス戦","West and north boss encounters")
        : expText("南・北方面のボス戦","South and north boss encounters"),
      expText("報酬なし","No reward"));
  }
  if (!expedition.childElementCount) expElement(expedition,"p","intro",expText(
    "EXPEDITIONで敵に遭遇すると、ここに登録されます。","Enemies appear here after you encounter them in EXPEDITION."));
}

function closeEnemyCodex() {
  stopCodexDemo();
  enemyCodexPanel.classList.add("hidden");
  menu.classList.remove("hidden");
  enemyCodexButton.focus();
}
