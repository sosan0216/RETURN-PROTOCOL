"use strict";

// Enemy and boss definitions, rewards and codex data.

const BOSS_MOVE = {
  shotgun: { pauseAfterShot: 0.38, retreatDistance: 148, retreatFactor: 0.55 },

};
const ENEMY_ARCHETYPES = {
  runner: {
    name: "ランナー", type: "runner", hp: 2, speed: 91, radius: 13, color: "#ff5f78", fire: 0,
    behavior: "プレイヤーへ素早く接近し、接触攻撃を行う。射撃はしない。",
    hpDescription: "2"
  },
  shooter: {
    name: "シューター", type: "shooter", hp: 3, speed: 67, radius: 15, color: "#ff9d57", fire: 1.65,
    behavior: "距離を保ちながら通常弾を撃つ。",
    hpDescription: "3"
  },
  tracker: {
    name: "ホーミング敵", type: "tracker", hp: 5, speed: 48, radius: 16, color: "#b78cff", fire: 3.8,
    behavior: "距離を保ち、プレイヤーを追尾する弾を撃つ。",
    hpDescription: "5"
  },
  reinforcedTracker: {
    name: "強化ホーミング敵", type: "tracker", reinforced: true,
    hp: 7, speed: 47, radius: 20, color: "#b78cff", fire: 4.5,
    behavior: "ホーミング敵の強化型。HPが多く、追尾弾を撃つ。",
    hpDescription: "7"
  },
  splitter: {
    name: "分裂型", type: "splitter", hp: 6, speed: 39, radius: 24, color: "#f04452", fire: 0,
    behavior: "近接し、撃破されると中型・小型へ最大2回分裂する。",
    hpDescription: "大型6 / 中型3 / 小型1"
  },
  charger: {
    name: "突進型", type: "charger", hp: 5, speed: 63, radius: 17, color: "#ff754f", fire: 0,
    behavior: "予備動作後、進行方向を保って突進する。",
    hpDescription: "5"
  },
  spreader: {
    name: "拡散射撃型", type: "spreader", hp: 4, speed: 48, radius: 17, color: "#ffc857", fire: 3.4,
    behavior: "中距離を保ち、扇状に5発を発射する。",
    hpDescription: "4"
  },
  shielder: {
    name: "シールド型", type: "shielder", hp: 7, speed: 43, radius: 19, color: "#61d9ff", fire: 3.1,
    behavior: "正面射撃を防ぐ。攻撃後2.5秒はシールド方向が固定される。",
    hpDescription: "7"
  },
  healer: {
    name: "回復支援型", type: "healer", hp: 4, speed: 45, radius: 16, color: "#7ff0b0", fire: 0,
    behavior: "味方の近くに移動し、範囲内の雑魚敵を継続回復する。",
    hpDescription: "4"
  },
  counter: {
    name: "反撃型", type: "counter", hp: 6, speed: 58, radius: 17, color: "#ff5fbd", fire: 2.4,
    behavior: "一定ダメージを受けると点滅し、全方向へ反撃弾を放つ。",
    hpDescription: "6"
  },
  delayed: {
    name: "時間差射撃型", type: "delayed", hp: 4, speed: 46, radius: 16, color: "#91a7ff", fire: 2.8,
    behavior: "静止した予告弾が1秒後、発射時の方向へ進む。",
    hpDescription: "4"
  },
  enhancedSplitter: {
    name: "強化分裂型", type: "enhancedSplitter", hp: 8, speed: 51, radius: 25, color: "#c91f3a", fire: 0,
    behavior: "機敏な分裂型。大型から分裂する確率が高い。",
    hpDescription: "大型8 / 中型4 / 小型1"
  },
  comboShooter: {
    name: "複合射撃型", type: "comboShooter", hp: 6, speed: 44, radius: 18, color: "#f28cff", fire: 2.6,
    behavior: "通常・拡散・ホーミング射撃を交互に切り替える。",
    hpDescription: "6"
  },
  shotgunBoss: {
    name: "ショットガンボス", type: "boss", hp: 48, speed: 38, radius: 36, color: "#f04f78", fire: 2.5,
    behavior: "広がる複数の弾をまとめて発射する。",
    hpDescription: "18 / 30"
  },

};
const ENEMY_CONFIG = {
  split: { maxChildren: 2, largeChance: 0.25, enhancedLargeChance: 0.7,
    maxAlive: 12, childRewardRatio: 0.5,
    stages: [
      { remaining: 2, hp: 6, speed: 39, radius: 24 },
      { remaining: 1, hp: 3, speed: 58, radius: 18 },
      { remaining: 0, hp: 1, speed: 88, radius: 12 }
    ] },
  charger: { triggerDistance: 270, windup: 0.62, speed: 340, duration: 0.52, recovery: 0.72, cooldown: 2.9 },
  spreader: { pellets: 5, spreadAngle: 0.7, speed: 245, distance: 305, interval: 3.4 },
  shield: { arc: 1.42, lockTime: 2.5, attackInterval: 3.15, durability: 7 },
  healer: { range: 250, healPerSecond: 0.03, tick: 0.5, maxAlive: 2, supportDistance: 170 },
  counter: { damageFraction: 0.25, windup: 0.5, pellets: 8, speed: 255, cooldown: 2.4 },
  delayed: { stationaryTime: 1, interval: 2.8, speed: 270 },
  combo: { interval: 2.6, spreadPellets: 5, spreadAngle: 0.62, speed: 250 },
  encounters: [
    { established: ["runner", "shooter"], newcomers: [], maxByType: {} },
    { established: ["runner", "shooter"], newcomers: ["tracker"], maxByType: {} },
    { established: ["shooter", "tracker"], newcomers: ["splitter"], maxByType: { splitter: 3 } },
    { established: ["splitter"], newcomers: ["charger", "spreader"], maxByType: { splitter: 3, charger: 5, spreader: 5 } },
    { established: ["charger", "reinforcedTracker"], newcomers: ["shielder", "healer"],
      maxByType: { charger: 5, shielder: 5, healer: 2 } },
    { established: ["shielder", "healer"], newcomers: ["counter", "delayed"],
      maxByType: { shielder: 5, healer: 2, counter: 5, delayed: 6 } },
    { established: ["counter", "delayed"], newcomers: ["enhancedSplitter", "comboShooter"],
      maxByType: { counter: 5, delayed: 6, enhancedSplitter: 3, comboShooter: 5 } }
  ],
  newcomerRateStart: 0.12,
  newcomerRateEnd: 0.48
};
const ENEMY_REWARD = {
  runner: 40, splitter: 40, enhancedSplitter: 50, shooter: 65, tracker: 80,
  reinforcedTracker: 100, spreader: 70, charger: 65, shielder: 75, healer: 75,
  counter: 75, delayed: 65, comboShooter: 85
};
const CODEX_TACTICS = {
  runner: ["Runner","Closes quickly and damages on contact.","距離を取りながら撃つ。追い詰められたら接触直前にパリィ。","Shoot while keeping your distance. Parry just before contact if cornered."],
  shooter: ["Shooter","Fires straight shots from a distance.","横に動いて射線を外し、次弾までに反撃。","Sidestep its shots and fire back between rounds."],
  tracker: ["Homing shooter","Fires projectiles that follow the player.","遮蔽物で追尾弾を止めるか、引きつけて反射。","Lead homing shots into cover or parry as they close in."],
  reinforcedTracker: ["Reinforced homing shooter","A tougher homing shooter.","追尾弾の回避経路を先に確保し、射線が通るときに集中攻撃。","Keep an escape route for homing shots, then focus fire when you have a clear lane."],
  splitter: ["Splitter","Splits into smaller, faster enemies on defeat, up to twice.","壁際で包囲されないようにし、分裂した小型から処理。","Stay out of corners and clear the small split enemies first."],
  charger: ["Charger","Telegraphs a dash that follows a straight line.","突進の予備動作を見たら横へ避け、停止中に攻撃。","Dodge sideways on the windup and attack during recovery."],
  spreader: ["Spread shooter","Fires a five-shot fan from mid-range.","離れて弾の間隔を広げるか、扇の外側へ回る。","Back up to widen the gaps or move around the edge of the fan."],
  shielder: ["Shield unit","Blocks frontal fire and holds its shield direction after attacking.","射撃後に横や背後へ回る。正面からなら盾を先に壊す。","Flank after it shoots, or break the shield before firing from the front."],
  healer: ["Healer","Continuously heals nearby regular enemies.","長期戦を避けるため、護衛より先に回復役を倒す。","Take out the healer before its escorts to stop the healing."],
  counter: ["Counter unit","Flashes before returning a radial volley after taking damage.","点滅したら遮蔽物へ退くか、反撃弾にパリィを合わせる。","Take cover at the flash or time a parry for the retaliation."],
  delayed: ["Delayed-fire unit","Leaves a stationary warning shot that launches after one second.","予告弾から伸びる射線を離れ、発射前に別の位置へ移動。","Step out of the warning projectile's lane before it launches."],
  enhancedSplitter: ["Enhanced splitter","A faster splitter that starts large more often.","正面に固まった分裂個体をまとめて攻撃し、横からの接近に注意。","Hit clustered split enemies together and watch the flanks."],
  comboShooter: ["Combo shooter","Alternates between straight, spread, and homing shots.","弾の種類を見て、拡散には距離、追尾には遮蔽物を使う。","Read the volley: distance helps against spread, cover helps against homing."],

};
const EXP_CODEX_BOSSES = {
  tutorial: ["地下防衛区画","Warden arena","赤い射線に沿って散弾を放つ。","Fires a spread along red warning lines.","予告線の間へ移動。弾が届く直前に反射できる。","Move between the warning lines or parry just before impact."],
  east: ["東方面","East","正面装甲で射撃を軽減し、攻撃後にコアを露出する。","Frontal armor reduces damage. Its core opens after attacks.","横や背後から攻撃し、発光するコアに火力を集中。","Flank its armor and concentrate fire on the glowing core."],
  west: ["西方面","West","転移し、紛らわしい幻影を展開する。","Teleports and creates deceptive echoes.","発光するコアで本体を見分け、転移後の弾に備える。","Identify the real boss by its glowing core and watch for shots after teleporting."],
  south: ["南方面","South","周囲に修理・防御・射撃の支援機を展開する。","Deploys repair, shield, and gun drones.","修理機と防御機を優先して落とし、本体に攻撃を集中。","Clear repair and shield drones before focusing the boss."],
  north: ["北方面・中枢","North · Core","4段階で装甲、幻影、支援機などを使い分ける。","Switches between armor, echoes, support drones, and other attacks across four phases.","各段階の予告に合わせて動き、コアの露出中に攻撃する。","Adapt to each phase's warning cues and attack when the core opens."],
  hidden: ["地下防衛区画","Warden arena","突進斬り、連斬、飛刃、範囲攻撃を繰り出す。","Uses lunging slashes, combos, blade shots, and area attacks.","斬撃はタイミングを合わせてパリィ。赤い範囲はすぐに離れる。","Parry the slashes with precise timing and leave red attack zones early."]
};
const EXP_CODEX_UNITS = {
  echo: ["幻影","Echo","#77ebff","本体に似た姿で狙いを散らす。","Resembles the boss and draws your attention.","コアの光で本体を見分ける。","Identify the boss by its glowing core."],
  repair: ["修理機","Repair drone","#72ffb6","ボスのHPを回復する。","Restores the boss's HP.","回復を止めるために優先して撃破する。","Destroy it early to stop the healing."],
  guard: ["防御機","Shield drone","#7fc4ff","ボスが受けるダメージを軽減する。","Reduces the damage the boss takes.","ボスへの集中攻撃前に撃破する。","Destroy it before focusing fire on the boss."],
  gun: ["射撃機","Gun drone","#ffa577","周囲からプレイヤーを狙って撃つ。","Fires at the player from around the boss.","横からの射線を減らしたいときに撃破する。","Clear it if its fire is cutting off your movement."]
};
const CODEX_WEAKNESSES = {
  runner:["攻撃は接触のみ。距離があれば攻撃できない。","It can only attack on contact."],
  shooter:["弾は直進する。横移動と遮蔽物が有効。","Straight shots are vulnerable to sidesteps and cover."],
  tracker:["追尾弾は壁を通れない。","Homing shots cannot pass through walls."],
  reinforcedTracker:["強化型も、追尾弾は壁を通れない。","Its tougher body does not let its homing shots pass through walls."],
  splitter:["小型はHPが低く、もう分裂しない。","Small splitters have low HP and cannot split again."],
  enhancedSplitter:["分裂直後は密集する。範囲攻撃でまとめて狙える。","Clustered offspring are vulnerable to area attacks."],
  charger:["突進の進行方向は途中で変わらず、終了後は隙ができる。","Its charge cannot turn, and recovery leaves it open."],
  spreader:["射程が離れるほど弾の間隔が広がる。","The gaps between its pellets widen with distance."],
  shielder:["側面と背面は盾で守られていない。","The shield does not cover its sides or back."],
  healer:["単独では味方を回復できず、射撃もしない。","It cannot support allies when isolated and has no ranged attack."],
  counter:["反撃前に点滅し、連続では反撃できない。","The flash gives away the counter, which has a cooldown."],
  delayed:["予告中の弾は静止し、発射後も曲がらない。","Its warning shot stays still, then travels in a straight line."],
  comboShooter:["一度に使う射撃パターンは一つ。次の連射までに隙がある。","It uses one pattern at a time, with time between volleys."],
  "boss-tutorial":["赤い予告線で散弾の方向が分かる。","The red lines reveal the shotgun lanes."],
  "boss-east":["横・背後には正面装甲がなく、露出コアはダメージが増える。","Flanks bypass frontal armor. The exposed core takes extra damage."],
  "boss-west":["本体だけコアが発光し、幻影を見分けられる。","Only the real boss has a glowing core."],
  "boss-south":["防御・回復を支える機体を破壊すると本体を削りやすい。","Destroy its shield and repair drones to wear down the boss."],
  "boss-north":["最終段階でコアが開くとダメージが増える。","Its exposed core takes extra damage in the final phase."],
  "boss-hidden":["斬撃と突進斬りはタイミングを合わせればパリィできる。","Slashes and lunges can be parried with precise timing."],
  "unit-echo":["本体より耐久が低く、コアの光がない。","Echoes are fragile and have no glowing core."],
  "unit-repair":["単独では弾を撃たない。ボスと離れている機体を狙える。","It does not shoot. Target a drone separated from the boss."],
  "unit-guard":["射撃しない。先に倒せばボスの軽減を外せる。","It does not fire. Destroy it to remove its protection."],
  "unit-gun":["発射間隔があり、次の射撃までに攻撃できる。","It leaves an opening between bursts."]
};
const CODEX_PATTERNS = {
  runner:["rush"],shooter:["shot"],tracker:["homing"],reinforcedTracker:["homing"],
  splitter:["split"],enhancedSplitter:["split"],charger:["charge"],spreader:["fan"],
  shielder:["shield"],healer:["repair"],counter:["ring"],delayed:["delay"],
  comboShooter:["shot","fan","homing"],"boss-tutorial":["fan"],"boss-east":["shield","fan"],"boss-west":["blink"],
  "boss-south":["repair","shield","fan"],"boss-north":["shield","blink","repair","ring"],
  "boss-hidden":["charge","slash","strike"],"unit-echo":["blink"],"unit-repair":["repair"],
  "unit-guard":["shield"],"unit-gun":["shot"]
};
// [XP, coins] per defeated actor, including each split child.
const EXP_REWARDS = {
  runner: [10,1], shooter: [14,1], tracker: [16,2], reinforcedTracker: [24,3],
  splitter: [8,1], enhancedSplitter: [12,2], shielder: [22,3], charger: [22,3],
  healer: [24,3], counter: [28,4], spreader: [22,3], delayed: [16,2], comboShooter: [30,4]
};

// A single defeated actor, no combat objects, drives the short exit sequence.
const OUTROS={
  tutorial:["WARDEN","#ffd090",2.7,7],east:["BASTION","#ffad53",2.9,9],
  west:["PHANTOM","#75dcff",2.9,4],south:["OVERSEER","#84ffab",2.9,6],
  north:["NEXUS","#d5a2ff",9,12],hidden:["REVENANT","#ff6484",5.8,8]
};

// Only victory, loot and the route tier survive a regional encounter.
const REGION_BOSSES={
  north:{hp:260,radius:52,color:"#c493ff",period:2.9,warning:.92,speed:245,budget:.055},
  hidden:{hp:350,damage:2,radius:23,color:"#ff4267",period:1.72,warning:.63,speed:445,dash:690,bladeStep:.24},
  east:{hp:90,radius:58,color:"#ffad53",period:3.65,warning:.96,speed:255,
    fan:7,wall:4,ring:18,shield:.32,exposed:1.6,openTime:1.32},
  west:{hp:66,radius:28,color:"#77ebff",period:3.15,warning:.82,speed:320,
    fan:3,images:1,dash:480,blink:3,arrivalDelay:.62},
  south:{hp:80,radius:44,color:"#8fed96",period:3.9,warning:.94,speed:225,
    petals:10,limit:4,repair:2,interval:5,budget:.2,guard:.5,guardHp:5,unitHp:4,gunPeriod:3.6,
    summonEvery:3,respawnDelay:3,
    formations:[["repair","gun","guard","gun"],["guard","gun","gun","repair"]]}
};
const REGION_SCALE=[{hp:1,rate:1},{hp:1.5,rate:1.1},{hp:2.2,rate:1.2}];
