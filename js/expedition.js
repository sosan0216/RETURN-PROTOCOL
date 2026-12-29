"use strict";

// Expedition progression, weapons, encounters, rewards and room transitions.

function assignExpRewards(shuffle, random=Math.random) {
  const rewards = {};
  for (const [group, pool] of Object.entries(EXP_WEAPON_SOURCES.pools)) {
    const bag = [...pool];
    if (shuffle) for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    rewards[group] = Object.fromEntries(EXP_REGIONS.map((r,i) => [r,bag[i]]));
  }
  return rewards;
}

function expAutoParryDuration(player) {
  return 3 * expFactor(player, "duration");
}

function expSkillCooldown(player) {
  const cooldown = 5 * expFactor(player, "cooldown");
  const base = player.activeSkill === "autoParry"
    ? Math.max(cooldown, expAutoParryDuration(player) + 1.5) * (expeditionCards.parryModifiers(player)?.cooldown ?? 1)
    : cooldown;
  return base * expeditionCards.skillCooldownMultiplier(player);
}

function expSkillDuration(player) {
  if (player.activeSkill === "autoParry") return expAutoParryDuration(player);
  if (player.activeSkill === "armor") return armorDuration(player);
  if (player.activeSkill === "dodge") return .25 * expFactor(player, "duration");
  return 0;
}

function armorRadius(player) {
  return 135 * expFactor(player, "range");
}

function armorDuration(player) {
  return 0.4 * expFactor(player, "duration");
}

function equipExpActive(player, id) {
  if (!game.expedition || game.expedition.combatLocked || player.dead || !Object.hasOwn(EXP_ACTIVES,id)) return false;
  const progress = player.expeditionProgress;
  if (progress.dodgeRequired && id !== "dodge") return false;
  const changed = player.activeSkill !== id;
  if (!progress.unlocked.includes(id)) {
    const cost = EXP_ACTIVES[id].cost;
    if (progress.skillPoints < cost) return false;
    progress.skillPoints -= cost;
    progress.unlocked.push(id);
  }
  if (player.activeSkill !== id) {
    player.activeParryTimer = 0;
    player.armorPulse = 0;
    expeditionCards.cancelSkillEffects(player);
  }
  player.activeSkill = progress.equipped = id;
  if (id === "dodge" && progress.dodgeRequired) {
    delete progress.dodgeRequired;
    game.expedition.story.spGuide = "shown";
  }
  if (changed) markFirstTripPrepared();
  saveExpRun();
  return true;
}

function createExpProgress() {
  return { level: 1, xp: 0, skillPoints: 0, unlocked: [], equipped: null, skills: Object.fromEntries(Object.keys(EXP_SKILLS).map(id => [id, 0])) };
}

function dodgeTutorialPlayers() {
  if (!game.expedition || game.expedition.race) return [];
  return game.players.filter(p => !p.dead && p.expeditionProgress?.dodgeRequired);
}

function expBonus(player, id) {
  return (player.expeditionProgress?.skills[id] || 0) * EXP_SKILLS[id].step;
}

function expFactor(player, id) {
  return (100 + expBonus(player, id)) / 100;
}
function awardExp(player, amount) {
  const progress = player.expeditionProgress;
  const before = progress.level;
  progress.xp += amount;
  while (progress.xp >= expRequired(progress.level)) {
    progress.xp -= expRequired(progress.level);
    progress.level++;
    if (!game.expedition.race && progress.level === 2 && !progress.unlocked.includes("dodge")) progress.dodgeRequired = true;
    grantExpPoints(player, 1);
  }
  if (progress.level === before) return;
  achievements.playerProgress(progress);
  player.expLevelFlash = 2;
  burst(player.x, player.y, "#79d6ec", 24);
}

function grantExpPoints(player, amount) {
  player.expeditionProgress.skillPoints += amount;
  const story = game.expedition.story;
  if (!story.spGuide) story.spGuide = "pending";
}

function awardExpLevel(player) {
  awardExp(player, expRequired(player.expeditionProgress.level));
}

function rewardExpEnemy(type) {
  const [xp, baseCoins] = EXP_REWARDS[type] || EXP_REWARDS.runner;
  for (const p of game.players) awardExp(p, xp);
  game.expedition.wallet.hundredths += baseCoins * expIncomeRate();
  achievements.wallet(game.expedition);
}

function expIncomeRate() {
  return 100 + Math.max(...game.players.map(p => expBonus(p, "income")));
}

function improveExpSkill(player, id) {
  const skill = EXP_SKILLS[id], progress = player.expeditionProgress;
  if (!game.expedition || game.expedition.combatLocked || player.dead || !skill || progress.skills[id] >= skill.max
    || progress.dodgeRequired || progress.skillPoints < skill.cost) return false;
  progress.skillPoints -= skill.cost;
  progress.skills[id]++;
  if (id === "hp") {
    const previous = player.maxHp;
    player.maxHp = expeditionCards.maxHp(player);
    if (!player.dead) player.hp = Math.min(player.maxHp, player.hp + (player.maxHp - previous));
  }
  markFirstTripPrepared();
  achievements.playerProgress(progress);
  saveExpRun();
  return true;
}

function healExpPlayer(player, base, medkit = false) {
  const before = player.hp;
  const factor = medkit ? expeditionCards.itemHealingFactor(player) : expFactor(player, "healing");
  player.hp = Math.min(player.maxHp, Math.round((player.hp + base * factor) * 100) / 100);
  if (game.expedition?.lab) expTestLab.health(player, "healed", player.hp - before);
}

function expSupplyCount(player, kind) {
  return kind === "heal" ? player.healCharges : player.expeditionLoadout.grenades;
}

function canAddExpSupply(player, kind, amount = 1) {
  return amount === 0 || expSupplyCount(player, kind) + amount <= expeditionCards.supplyCapacity(player, kind);
}
function runScale(run){
  const n=Math.min(run.loop,RUN_SCALE.cap);
  const [hp,boss,count,rate]=RUN_SCALE[run.base].map((v,i)=>{
    const factor=n?RUN_SCALE.plus[i]+(n-1)*RUN_SCALE.step[i]:1;
    return Math.round(v*factor*10000)/10000;
  });
  return {hp,boss,count,rate};
}
function runLabel(s){
  return s.race?"TIME ATTACK":s.run.base.toUpperCase()+(s.run.loop?" · NG+"+s.run.loop:"");
}
function runUnlocked(){
  try{if(localStorage.getItem(EXP_SAVE_KEY+".clear"))return true}catch{}
  if(!expSlotKeys.some((_,i)=>readExpRun(i).data?.shared.story.complete))return false;
  rememberClear();return true;
}
function rememberClear(){
  try{localStorage.setItem(EXP_SAVE_KEY+".clear","1")}catch{}
}
function nextCycle(record,count){
  const old=record.shared,s=createExpeditionState();
  const { wallet, weaponUpgrades, players } = JSON.parse(JSON.stringify({
    wallet: old.wallet, weaponUpgrades: old.weaponUpgrades, players: record.players
  }));
  s.wallet = wallet;
  s.weaponUpgrades = weaponUpgrades;
  s.grenadesUnlocked = old.grenadesUnlocked || savedGrenadeStock(record);
  s.ownedWeapons = old.ownedWeapons.filter(id => id !== "sword");
  s.cards = expeditionCards.nextCycle(old);
  for (const player of players) {
    delete player.hp;
    const { loadout } = player;
    const { activeSlot, slots } = loadout;
    const otherSlot = 1 - activeSlot;
    if (slots[activeSlot] === "sword" && slots[otherSlot] && slots[otherSlot] !== "sword") {
      loadout.activeSlot = otherSlot;
    }
    loadout.slots = slots.map(id => id === "sword" ? null : id);
    player.skillCharge = expeditionCards.skillChargeForSlots(player.skillCharge, s.cards.loadouts[player.id - 1]);
  }
  s.initialCount=count;
  s.run={base:old.run.base,loop:old.run.loop+1,deaths:0};
  if (old.story.achievementIneligible) s.story.achievementIneligible = true;
  s.rewards=assignExpRewards(true);
  startAtHome(s);
  return {shared:s,players,count:record.count};
}
function startAtHome(s){
  Object.assign(s.story,{tutorial:16,lessons:[13,13],gate:true,shotgun:true,tutorialDone:true,spGuide:"shown"});
  s.currentRoomId="home";s.entryId="stairs";
}
function startRace(s){
  startAtHome(s);
  s.race={splits:[],start:performance.now(),ruleVersion:RACE_RULE_VERSION};
  s.bosses.push("tutorial");
  s.ownedWeapons=["pistol","shotgun"];
  // A fixed LCG is local to the two reward bags.
  let seed=56;
  s.rewards=assignExpRewards(true,()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296));
  s.wallet.hundredths=100;
}
function runOptions(){
  const select=checkpointStartModeSelect,unlocked=runUnlocked();
  select.options[0].textContent="NORMAL";
  const lock=unlocked?"":expText("（本編クリアで解放）"," (clear story to unlock)");
  for(const [value,label,locked] of [["hard","HARD",false],["plus","NEW GAME+"+lock,!unlocked],["race","TIME ATTACK"+lock,!unlocked]]){
    let opt=select.querySelector('[value="'+value+'"]');
    if(!opt){
      opt=new Option(label,value);opt.dataset.run="1";select.insertBefore(opt,checkpointContinueOption);
    }
    opt.textContent=label;opt.disabled=locked;
  }
}

function createExpeditionState() {
  return {
    run:{base:"normal",loop:0,deaths:0},fieldKeys:[], openLocks:[], confirmedBosses:[], grenadesUnlocked:false,
    wallet: { hundredths: 0 }, weaponUpgrades: {}, ownedWeapons: [], seconds: 0, routeOrder: [],
    entryId: "warp", bosses: [], chests: [], pickups: [],
    story: { tutorial: 0, lessons:[0,0], gate:false, shotgun:false, tutorialDone:false, complete: false, hiddenUnlocked: false, hiddenDefeated: false,
      firstTrip:"explore" },
    routeTiers: { east: null, west: null, south: null, north: "final" },
    currentRoomId: "hub",
    combatLocked: false,
    finalUnlocked: false,
    transitionLock: 0,
    message: "",
    messageTimer: 0,
    exitContacts: {},
    grenades: [],
    meleeEffects: [],
    parryShockwaves: [],
    parryShockwaveReadyAt: [0, 0],
    roomStates: Object.fromEntries(EXPEDITION_ROOMS.map((room) => [room.id, {
      visited: false, cleared: false
    }]))
  };
}

function expeditionRoom(roomId = game.expedition?.currentRoomId) {
  if (roomId === "test-lab") return game.expedition?.lab?.room ?? null;
  return EXPEDITION_ROOMS.find((room) => room.id === roomId) || null;
}

function expeditionRoutesCleared() {
  return EXP_REGIONS.every(route=>game.expedition.bosses.includes(route));
}

function expCardShopVisitRequired(state) {
  const guide = state.story.cardGuide;
  return !state.race && !state.run.loop && !state.routeOrder.length
    && (guide?.town === "showing" || guide?.town === "done") && !guide.shopDone;
}

function expeditionExitOpen(room, direction) {
  if (!room || game.expedition.combatLocked || !room.exits[direction] || lessonLocked(room,direction)
    || dodgeTutorialPlayers().length) return false;
  if (room.id === "hub" && expCardShopVisitRequired(game.expedition)) return false;
  const {gate,roomId}=room.exits[direction];
  if (gate && !game.expedition.openLocks.includes(gate)) return false;
  const destination = expeditionRoom(roomId);
  return !destination?.unlockAfterRoutes || game.expedition.finalUnlocked || expeditionRoutesCleared();
}

function resetRoomEnemies(visit) {
  delete visit.survivors;
  delete visit.swept;
  delete visit.legacyLineup;
}

function expRespawnPoint() {
  const s = game.expedition;
  // Older saves have only the entrance. Its reverse connection leads to the departure door.
  const point = s.retreat || expeditionRoom().exits[s.entryId];
  if (point && s.roomStates[point.roomId]?.visited
    && Object.hasOwn(expeditionRoom(point.roomId).entries, point.entryId)) return point;
  return { roomId: "hub", entryId: "warp" };
}

// Only a failed encounter rolls back supplies. Reviving a partner is not a wipe.
function markCombatSupplies(s,restoring=false){
  const prior=restoring?s.combatSupplies:null;
  s.combatSupplies=game.players.map((p,i)=>{
    const stock = prior?.[i] ?? {heal:p.healCharges, grenades:p.expeditionLoadout.grenades};
    return expeditionCards.limitedSupplies(s.cards?.loadouts[i], stock.heal, stock.grenades, s.cards, p.id);
  });
  if (s.absentPartner && prior?.[1]) {
    s.combatSupplies.push(expeditionCards.limitedSupplies(s.cards?.loadouts[1], prior[1].heal, prior[1].grenades, s.cards, 2));
  }
}
function restoreCombatSupplies(s){
  game.players.forEach((p,i)=>{
    const stock=s.combatSupplies?.[i];
    if(!stock)return;
    p.healCharges=stock.heal;
    p.expeditionLoadout.grenades=stock.grenades;
    expeditionCards.clampPlayerSupplies(p);
  });
  s.combatSupplies=null;
}

function savedGrenadeStock(saved) {
  return saved.players.some(p => p.loadout.grenades > 0)
    || !!saved.shared.combatSupplies?.some(stock => stock.grenades > 0);
}

function startExpedition(saved,destination=null,lab=null) {
  discardExpMap();
  game.expedition = createExpeditionState();
  const s = game.expedition;
  if (lab) s.lab = lab;
  if (saved) {
    for (const k of expSharedFields) s[k] = saved.shared[k];
    s.grenadesUnlocked = !!s.grenadesUnlocked || savedGrenadeStock(saved);
  } else {
    s.initialCount = game.players.length;
    s.rewards = assignExpRewards(true);
    s.currentRoomId = "start"; s.entryId = "spawn";
  }
  s.autoSlot=destination??saved?.autoSlot??0;
  if(saved?.race)s.race=saved.race;
  if(!saved&&checkpointStartModeSelect.value==="hard")s.run.base="hard";
  if(!saved&&checkpointStartModeSelect.value==="race")startRace(s);
  if (s.race) delete s.cards;
  else s.cards = expeditionCards.restore(s);
  initializeExpCardGuide(s, saved);
  let suppliesTrimmed = false;
  if (game.players.length === 1 && saved?.players[1]) {
    const partner = saved.players[1];
    const stock = expeditionCards.limitedSupplies(s.cards?.loadouts[1], partner.healCharges, partner.loadout.grenades, s.cards, 2);
    suppliesTrimmed = stock.heal < partner.healCharges || stock.grenades < partner.loadout.grenades;
    s.absentPartner = { ...partner, healCharges: stock.heal, loadout: { ...partner.loadout, grenades: stock.grenades },
      skillCharge: expeditionCards.skillChargeForSlots(partner.skillCharge, s.cards?.loadouts[1]) };
  }
  s.scale=runScale(s.run);
  game.deaths=s.run.deaths;
  s.finalUnlocked=expeditionRoutesCleared();
  // Optional in earlier v3 saves. Step 2 and later already cleared the starting room.
  s.story.orientation ??= ["aim","aim"];
  s.story.firstTrip ??= FIELD_ROOMS.some(room=>s.roomStates[room.id]?.cleared) ? "done" : "explore";
  if (s.story.spGuide === "dodgePending") s.story.spGuide = "shown";
  // Older runs that have already earned or spent SP skip the first-time prompt.
  if (!s.story.spGuide && saved?.players.some(({progress:p}) =>
    p.level>1 || p.skillPoints>0 || p.unlocked?.some(id=>id!=="dodge") || Object.values(p.skills).some(Boolean))) {
    s.story.spGuide="shown";
  }
  const survivingPlayer = game.players.some(p => saved?.players[p.id - 1]?.hp !== 0);
  for (const p of game.players) {
    const prior = saved?.players[p.id - 1];
    p.expName = prior?.name ?? (p.id === 1 ? normalizePlayerName(playerNameInput.value) : "P2");
    p.expeditionProgress = prior?.progress ?? createExpProgress();
    p.hp = p.maxHp = expeditionCards.maxHp(p);
    if (!s.race && prior?.hp !== undefined) {
      // A party loaded without a standing ally needs the same minimum HP as a revive.
      p.dead = prior.hp === 0 && survivingPlayer;
      p.hp = prior.hp === 0 && !survivingPlayer ? p.maxHp / 3 : Math.min(prior.hp, p.maxHp);
    }
    if (prior) {
      p.healCharges = prior.healCharges;
      Object.assign(p.expeditionLoadout, prior.loadout);
    }
    if (prior && p.expeditionProgress.unlocked === undefined) {
      p.expeditionProgress.unlocked = ["dodge"];
      p.expeditionProgress.equipped = "dodge";
    }
    p.activeSkill = p.expeditionProgress.equipped;
    expeditionCards.restoreSkillCharge(p, prior?.skillCharge);
    const l = p.expeditionLoadout;
    l.owned = s.ownedWeapons;
    if (!prior) {
      for (const id of l.owned) if (id!=="sword") l.ammo[id]=expeditionWeapon(p,id).magazine;
    }
    if(!saved&&s.race){
      l.slots=["pistol","shotgun"];p.expeditionProgress.xp=10;p.healCharges=1;l.grenades=0;
    }
    suppliesTrimmed = expeditionCards.clampPlayerSupplies(p) || suppliesTrimmed;
    const missedEquipLesson = p.id===2 && saved?.count===1 && trainingStep(p)<5;
    if (p.id === 2 && saved && saved.count === 1) {
      s.story.lessons[1] = Math.max(s.story.lessons[0],s.story.lessons[1]);
    }
    if (trainingStep(p)>=5 && !l.slots.some(Boolean) && (trainingStep(p)<9 || !prior || missedEquipLesson)) {
      l.slots[0]="pistol";
      l.activeSlot=0;
    }
    if (!s.story.tutorialDone && [5,6,7,8].includes(trainingStep(p)) && l.slots[0]==="pistol") l.activeSlot=0;
    if (!l.slots[l.activeSlot] && l.slots[1-l.activeSlot]) l.activeSlot=1-l.activeSlot;
    p.expLevelFlash = 0;
  }
  resetExpInput();
  enterExpeditionRoom(s.currentRoomId, s.entryId, { restoring: true });
  if (suppliesTrimmed && !s.race && !s.lab) fieldNotice(expText(
    "所持上限を超えた消耗品を整理しました。", "Supplies above the carry limits were removed."));
  if(s.race&&!saved)s.race.start=performance.now();
}

function createExpeditionLoadout() {
  return { owned: [], slots: [null, null], activeSlot: 0,
    ammo: {}, reloads: Object.create(null), cooldowns: Object.create(null), firingWeapon: null, grenades: 0 };
}

function expeditionWeaponId(player) {
  return player.expeditionLoadout?.slots[player.expeditionLoadout.activeSlot] || null;
}

function expeditionWeapon(player, id = expeditionWeaponId(player), upgrades = game.expedition?.weaponUpgrades, shotDelay = 0) {
  if (!id) return null;
  const base = EXPEDITION_WEAPONS[id];
  const levels = upgrades?.[id] || {};
  const bonus = stat => (levels[stat] || 0) * EXP_MODS[stat].step;
  const weapon = { ...base, damage: base.damage * (100 + bonus("damage")) / 100,
    interval: base.interval * (100 + bonus("cooldown")) / 100,
    reload: base.reload * (100 + expBonus(player, "reload") + bonus("reloadSpeed")) / 100 };
  if (base.magazine !== null) weapon.magazine += bonus("magazine") + bonus("capacity") + bonus("energy");
  if (base.pellets) weapon.pellets += bonus("pellets");
  if (base.burstCount) weapon.burstCount += bonus("burstCount");
  if (base.pierces) weapon.pierces += bonus("pierce");
  if (base.splashRadius) weapon.splashRadius += bonus("blastRadius");
  if (base.range) weapon.range += bonus("range");
  return expeditionCards.weaponStats(weapon, player, shotDelay);
}

function expeditionAmmo(player, id = expeditionWeaponId(player)) {
  if (!id || EXPEDITION_WEAPONS[id].magazine === null) return Infinity;
  return player.expeditionLoadout.ammo[id] ?? expeditionWeapon(player, id).magazine;
}

function equipExpeditionWeapon(player, slot, id) {
  const loadout = player.expeditionLoadout;
  if (!game.expedition || game.expedition.combatLocked || player.dead || !loadout || slot < 0 || slot > 1) return false;
  if (!game.expedition.story.tutorialDone && trainingStep(player)<9 && (trainingStep(player)<4 || game.expedition.currentRoomId!=="arms" || slot!==0 || id!=="pistol")) return false;
  if (id && (!loadout.owned.includes(id) || loadout.slots[1 - slot] === id)) return false;
  loadout.slots[slot] = id || null;
  if (!loadout.slots[loadout.activeSlot] && loadout.slots[1-loadout.activeSlot]) loadout.activeSlot = 1-loadout.activeSlot;
  if (slot===0 && id==="pistol" && game.expedition.currentRoomId==="arms") advanceLesson(player,4,7);
  return true;
}

function switchExpeditionWeapon(player, targetSlot) {
  const loadout = player.expeditionLoadout;
  if (player.dead || !loadout?.slots[targetSlot] || targetSlot === loadout.activeSlot) return false;
  const previous = loadout.slots[loadout.activeSlot];
  loadout.activeSlot = targetSlot;
  if (previous && previous !== loadout.slots[targetSlot]) expeditionCards.weaponSwitched(player);
  playSfx("grenadeRoll", player.id);
  return true;
}

function beginExpeditionReload(player) {
  if (game.expedition?.lab && expTestLab.assist("reload")) return false;
  const id = expeditionWeaponId(player);
  const weapon = expeditionWeapon(player);
  const loadout = player.expeditionLoadout;
  if (!weapon || weapon.magazine === null || loadout.reloads[id] > 0
    || expeditionAmmo(player, id) >= weapon.magazine) return false;
  loadout.reloads[id] = weapon.reload;
  playSfx("reload", player.id);
  return true;
}

function updateExpeditionWeaponState(player, dt, fire) {
  const loadout = player.expeditionLoadout;
  if (!loadout) return;
  const firingId = fire ? expeditionWeaponId(player) : null;
  // Carry sub-frame time forward only while the same weapon keeps firing.
  const wait = firingId && loadout.firingWeapon === firingId
    ? Math.max(loadout.cooldowns[firingId] || 0, loadout.reloads[firingId] || 0) : dt;
  loadout.firingWeapon = firingId;
  for (const id of Object.keys(loadout.cooldowns)) loadout.cooldowns[id] = Math.max(0, loadout.cooldowns[id] - dt);
  const shotDelay = Math.min(wait, dt);
  let reloadBeforeShot = -1, reloadAfterShot = -1;
  for (const id of Object.keys(loadout.reloads)) {
    const completedAt = clamp(loadout.reloads[id], 0, dt);
    loadout.reloads[id] -= dt;
    if (loadout.reloads[id] > 1e-9) continue;
    loadout.ammo[id] = expeditionWeapon(player, id).magazine;
    delete loadout.reloads[id];
    // An off-slot reload can finish later than this frame's shot.
    if (completedAt <= shotDelay + 1e-9) reloadBeforeShot = Math.max(reloadBeforeShot, completedAt);
    else reloadAfterShot = Math.max(reloadAfterShot, completedAt);
  }
  if (reloadBeforeShot >= 0) expeditionCards.reloadCompleted(player, reloadBeforeShot);
  if (firingId && wait <= dt + 1e-9) fireExpeditionWeapon(player, shotDelay, dt);
  if (reloadAfterShot >= 0) expeditionCards.reloadCompleted(player, reloadAfterShot);
}

function expeditionBlast(player, x, y, radius, damage, targets = game.enemies, chainAttack = null, labDamage = "normal") {
  burst(x, y, player.id === 1 ? "#72e6d0" : "#6eafff", 18);
  for (const enemy of targets) {
    if (enemy.hp > 0 && Math.hypot(enemy.x - x, enemy.y - y) <= radius + enemy.radius) {
      const dealt = damageEnemy(enemy, damage, null, { x, y, ownerPlayerId: player.id, labDamage });
      if (chainAttack) expeditionCards.chainHit(chainAttack, enemy, dealt);
    }
  }
}

function updateExpeditionGrenades(dt) {
  if (!game.expedition?.grenades.length) return;
  const active = [];
  for (const grenade of game.expedition.grenades) {
    const spec = EXPEDITION_GRENADE;
    const beforeFuse = grenade.fuse;
    grenade.fuse -= dt;
    grenade.bounce = Math.max(0, grenade.bounce - dt);
    const travel = Math.min(grenade.remainingDistance, grenade.speed * dt);
    const blocked = (x, y) => x < 42 || y < 42 || x > WORLD.width - 42 || y > WORLD.height - 42
      || obstacles.some(rect => circleRect(x, y, spec.rollRadius, rect));
    // Resolve each axis separately, including diagonal hits on corners.
    for (let left = travel; left > 0; left -= 4) {
      const step = Math.min(left, 4);
      const nx = grenade.x + grenade.vx * step;
      if (blocked(nx, grenade.y)) {
        grenade.vx *= -1;
        grenade.bounce = 0.13;
      } else grenade.x = nx;
      const ny = grenade.y + grenade.vy * step;
      if (blocked(grenade.x, ny)) {
        grenade.vy *= -1;
        grenade.bounce = 0.13;
      } else grenade.y = ny;
    }
    grenade.remainingDistance -= travel;
    grenade.angle += travel / spec.rollRadius * grenade.spin;
    if (grenade.gravity) expeditionCards.pullGrenadeTargets(grenade,
      Math.min(beforeFuse, grenade.gravity.duration) - Math.max(0, grenade.fuse));
    if (grenade.fuse <= 0) {
      const owner = game.players.find((player) => player.id === grenade.ownerPlayerId);
      if (owner) {
        // Snapshot targets before the main hit can spawn children.
        const targets = grenade.cluster ? [...game.enemies] : game.enemies;
        expeditionBlast(owner, grenade.x, grenade.y, grenade.radius ?? spec.radius, grenade.damage, targets, null, "grenade");
        if (grenade.wideRadiusBonus || grenade.demolisherRadiusBonus) game.particles.push({
          x: grenade.x, y: grenade.y, vx: 0, vy: 0, life: 0.26, maxLife: 0.26, blastRadius: grenade.radius, fixedRadius: true
        });
        if (grenade.cluster && !game.expedition.victory) expeditionCards.clusterBlast(owner, grenade, targets);
      }
      playSfx("grenade", grenade.ownerPlayerId);
    } else active.push(grenade);
  }
  game.expedition.grenades = game.expedition.victory ? [] : active;
}

function updateExpeditionMeleeEffects(dt) {
  if (!game.expedition?.meleeEffects.length) return;
  for (const effect of game.expedition.meleeEffects) effect.life -= dt;
  game.expedition.meleeEffects = game.expedition.meleeEffects.filter((effect) => effect.life > 0);
}

function queueExpeditionParryShockwave(player, source) {
  const s = game.expedition;
  if (game.mode !== "expedition" || !s || (s.race && (s.race.ruleVersion ?? LEGACY_RACE_RULE_VERSION) < 9)
    || s.drill || s.victory || player.dead || game.state !== "playing") return;
  const index = player.id - 1;
  if (s.seconds + 1e-9 < s.parryShockwaveReadyAt[index]) return;
  const spec = EXPEDITION_PARRY_SHOCKWAVE;
  const card = expeditionCards.parryModifiers(player);
  const interval = source === "manual" ? spec.manualInterval : spec.assistedInterval;
  const cooldown = source === "sword" ? (card?.cooldown ?? 1) : 1;
  s.parryShockwaveReadyAt[index] = s.seconds + interval * cooldown;
  s.parryShockwaves.push({ x: player.x, y: player.y, playerId: player.id, ownerPlayerId: player.id,
    radius: spec.radius * (card?.waveRadius ?? 1),
    damage: expeditionCards.attackDamage(player, spec.damage * (card?.waveDamage ?? 1)), life: spec.duration, pending: true,
    grandShock: card?.grandShock, labDamage: "parryDamage" });
  if (card?.grandShock) playSfx("grandShockwave", player.id, card.grandShock);
  else playSfx("parryShockwave", player.id);
}

function updateExpeditionParryShockwaves(dt) {
  const s = game.expedition;
  if (game.state === "lost") {
    s.parryShockwaves.length = 0;
    return;
  }
  if (!s.parryShockwaves.length) return;
  const spec = EXPEDITION_PARRY_SHOCKWAVE;
  for (const wave of s.parryShockwaves) {
    if (!wave.pending) {
      wave.life -= dt;
      continue;
    }
    wave.pending = false;
    if (s.victory) continue;
    // Snapshot the targets so split enemies spawned by this hit cannot be hit again by the same wave.
    for (const enemy of [...game.enemies]) {
      if (s.victory) break;
      if (enemy.hp <= 0 || enemy.training || enemy.type === "target") continue;
      const dx = enemy.x - wave.x, dy = enemy.y - wave.y;
      if (Math.hypot(dx, dy) > wave.radius + enemy.radius ||
        !canMoveDirect(wave.x, wave.y, enemy.x, enemy.y, 2)) continue;
      damageEnemy(enemy, wave.damage, null, wave);
      if (enemy.hp <= 0 || enemy.type === "boss" || enemy.bossId) continue;
      const direction = normalize(dx, dy);
      moveEntity(enemy, direction.x * spec.knockback, direction.y * spec.knockback, enemy.radius);
      enemy.pathTimer = 0;
      enemy.pathGoalX = NaN;
      enemy.stuckTimer = 0;
    }
  }
  s.parryShockwaves = s.parryShockwaves.filter(wave => wave.life > 0);
}

function fireExpeditionWeapon(player, shotDelay = 0, dt = 0) {
  const id = expeditionWeaponId(player), weapon = expeditionWeapon(player, id, undefined, shotDelay), loadout = player.expeditionLoadout;
  if (!game.expedition.story.tutorialDone && trainingStep(player)<7) return false;
  if (!weapon || !loadout || player.dead || loadout.reloads[id] > 0) return false;
  if ((loadout.cooldowns[id] || 0) > 1e-9) return false;
  const timeAfterShot = dt - shotDelay;
  let burstCount = weapon.burstCount || 1;
  let lastShot = false;
  if (weapon.magazine !== null) {
    const ammo = expeditionAmmo(player, id);
    if (ammo <= 0) {
      if (beginExpeditionReload(player)) loadout.reloads[id] -= timeAfterShot;
      return false;
    }
    burstCount = Math.min(burstCount, ammo);
    if (!game.expedition.lab || !expTestLab.assist("reload")) loadout.ammo[id] = ammo - burstCount;
    lastShot = ammo === burstCount;
  }
  const shotDamage = weapon.damage * expeditionCards.weaponAttackMultiplier(player, lastShot, shotDelay);
  const chainAttack = expeditionCards.beginChainAttack(player);
  loadout.cooldowns[id] = weapon.interval - timeAfterShot;
  player.facing = player.aimAngle;
  if (id === "sword") {
    const color = player.id === 1 ? "#72e6d0" : "#6eafff";
    game.expedition.meleeEffects.push({ owner: player.id, angle: player.aimAngle,
      range: weapon.range, arc: weapon.arc, life: 0.33, maxLife: 0.33, color });
    for (const enemy of game.enemies) {
      const dx = enemy.x - player.x, dy = enemy.y - player.y;
      const angle = Math.atan2(dy, dx) - player.aimAngle;
      if (enemy.hp <= 0 || Math.hypot(dx, dy) > weapon.range + enemy.radius
        || Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) > weapon.arc / 2
        || !canMoveDirect(player.x, player.y, enemy.x, enemy.y, player.radius)) continue;
      const dealt = damageEnemy(enemy, shotDamage, null, player);
      if (chainAttack) expeditionCards.chainHit(chainAttack, enemy, dealt);
      burst(enemy.x, enemy.y, color, 5);
    }
    playSfx("sword", player.id);
    return true;
  }
  playSfx(id === "laser" ? "beam" : id === "rocket" ? "grenade" : "shot", player.id);
  const pellets = weapon.pellets || 1;
  const spacing = pellets > 1 ? weapon.spread / (pellets - 1) : 0;
  const shot = expeditionCards.shotProfile(player, id, shotDelay);
  const createBullet = (angle, burstIndex, damage = shotDamage, attack = chainAttack) => ({
    x: player.x + Math.cos(angle) * 20, y: player.y + Math.sin(angle) * 20,
    vx: Math.cos(angle) * weapon.speed, vy: Math.sin(angle) * weapon.speed,
    speed: weapon.speed, turnRate: 0, radius: weapon.radius, owner: "player", ownerPlayerId: player.id,
    damage, life: weapon.life, homingTarget: null,
    piercesRemaining: Math.max(0, (weapon.pierces || 0) - 1), ricochetsRemaining: 0, hitEnemies: [],
    color: weapon.color || (player.id === 1 ? "#72e6d0" : "#6eafff"),
    muzzleDistance: 20, splashRadius: weapon.splashRadius || 0,
    launchDelay: shotDelay + burstIndex * (weapon.burstSpacing || 0),
    ...(attack ? { chainAttack: attack } : {})
  });
  for (let burstIndex = 0; burstIndex < burstCount; burstIndex++) {
    for (let pelletIndex = 0; pelletIndex < pellets; pelletIndex++) {
      const angle = player.aimAngle + (pelletIndex - (pellets - 1) / 2) * spacing;
      expeditionCards.spawnProjectiles(shot, player, angle, direction => createBullet(direction, burstIndex));
    }
  }
  if (shot?.split) {
    if (game.expedition.lab) expTestLab.activate(player, "split");
    const angle = shot.effects.split.angle;
    // The weapon's normal pellets and burst rounds carry the modifiers; extra Split rounds use base shot damage.
    const splitBullet = direction => ({ ...createBullet(direction, 0, weapon.damage, null), labDamage: "card" });
    expeditionCards.spawnProjectiles(shot, player, player.aimAngle - angle, splitBullet, true);
    expeditionCards.spawnProjectiles(shot, player, player.aimAngle + angle, splitBullet, true);
  }
  if (game.expedition.lab && shot?.effects.twin) expTestLab.activate(player, "twin-shot");
  return true;
}

function useExpeditionGrenade(player) {
  const loadout = player.expeditionLoadout;
  const unlimited = game.expedition?.lab && expTestLab.assist("grenades");
  if (!game.expedition?.grenadesUnlocked || !loadout || player.dead || (!unlimited && loadout.grenades<=0)) return false;
  if (!unlimited) loadout.grenades--;
  saveExpRun();
  const profile = expeditionCards.grenadeProfile(player, EXPEDITION_GRENADE.radius,
    EXPEDITION_GRENADE.damage + expBonus(player, "grenadeDamage"));
  if (game.expedition.lab && profile.gravity) expTestLab.activate(player, "gravity");
  game.expedition.grenades.push({
    x: player.x, y: player.y, fuse: EXPEDITION_GRENADE.fuse, bounce: 0,
    vx: Math.cos(player.aimAngle), vy: Math.sin(player.aimAngle), ownerPlayerId: player.id,
    ...profile,
    remainingDistance: EXPEDITION_GRENADE.range,
    speed: EXPEDITION_GRENADE.rollSpeed,
    angle: 0, spin: player.id === 1 ? 1 : -1
  });
  playSfx("weaponSwitch", player.id);
  return true;
}

function markExpeditionTestGrants() {
  const s = game.expedition;
  s.testGrants = true;
  s.story.achievementIneligible = true;
  if (s.race) s.race.invalid = true;
}

function grantExpeditionTestWeapons() {
  if (!EXP_DEV || !game.expedition || game.expedition.combatLocked || expeditionRoom()?.id !== "hub") return;
  markExpeditionTestGrants();
  game.expedition.grenadesUnlocked = true;
  for (const id of EXPEDITION_WEAPON_IDS) grantSharedWeapon(id);
  for (const player of game.players) {
    const loadout = player.expeditionLoadout;
    for (const id of loadout.owned) {
      const magazine = expeditionWeapon(player, id).magazine;
      if (magazine !== null) loadout.ammo[id] = magazine;
    }
    loadout.grenades = Math.max(loadout.grenades, expeditionCards.supplyCapacity(player, "grenade"));
  }
  renderExpeditionLoadout();
}
function trainingStep(p) {
  return game.expedition.story.lessons[p.id-1];
}
function trainingMin() {
  return Math.min(...game.players.map(trainingStep));
}
function advanceLesson(p,step,next=step+1) {
  const s = game.expedition;
  if (!s || s.story.tutorialDone || trainingStep(p)!==step) return;
  s.story.lessons[p.id-1]=next;
  s.story.tutorial = Math.max(s.story.tutorial,trainingMin());
  const range = TRAINING_STEPS[s.currentRoomId];
  if (range && trainingMin()>=range[1]) s.roomStates[s.currentRoomId].cleared = true;
  burst(p.x,p.y,"#79D6EC",9);
  saveExpRun();
}

function expMapUnlocked() {
  if (game.expedition.lab) return false;
  const {story} = game.expedition;
  return story.tutorialDone || story.gate || trainingMin()>=13;
}

function lessonLocked(room,dir) {
  const s = game.expedition;
  if (!room.walls || s.story.tutorialDone) return false;
  if (room.id==="fork" && dir==="west") return !s.story.gate;
  if (room.id==="warden" && dir==="north") return !s.story.shotgun || !s.bosses.includes("tutorial");
  if (room.id==="ready" && dir==="north" && !s.bosses.includes("tutorial")) return game.players.some(p=>!expeditionWeaponId(p));
  if (room.id==="evade" && dir==="south" && trainingMin()>=13 && !s.story.gate) return true;
  const range=TRAINING_STEPS[room.id];
  return dir==="north" && range && trainingMin()<range[1];
}

function trainingTravelAllowed(id) {
  const s=game.expedition;
  if (dodgeTutorialPlayers().length) return false;
  if (expeditionRoom(id)?.route && expCardShopVisitRequired(s)) return false;
  if(["north_core","north_prep","north_boss"].includes(id)&&!s.openLocks.includes("dual"))return false;
  if(expeditionRoom(id)?.route==="north"&&!s.finalUnlocked)return false;
  if (id==="warden" && !s.story.tutorialDone && !s.bosses.includes("tutorial") && game.players.some(p=>!expeditionWeaponId(p))) return false;
  return s.story.tutorialDone || s.story.gate || (s.currentRoomId==="evade" && trainingMin()>=13 && id==="fork");
}

function grantSharedWeapon(id) {
  const s=game.expedition;
  if (s.ownedWeapons.includes(id)) return;
  s.ownedWeapons.push(id);
  achievements.weapons(s);
  const magazine=expeditionWeapon(game.players[0],id).magazine;
  if (magazine===null) return;
  for (const p of game.players) p.expeditionLoadout.ammo[id]=magazine;
  if (s.absentPartner) s.absentPartner.loadout.ammo[id]=magazine;
}

function repeatWarden(s){
  // Never put a new encounter between the party and an unclaimed sword.
  return s.run.loop>0 && (!s.story.complete || s.chests.includes("boss-hidden"));
}

function spawnWarden(){
  const s=game.expedition;
  const boss=createWaveEnemy("shotgunBoss",800,310,0,1);
  const hp=Math.ceil((game.players.length===1 ? 18 : 30)*s.scale.boss-1e-8);
  Object.assign(boss,{type:"boss",variant:"shotgun",bossId:"tutorial",hp,maxHp:hp,
    fire:2.7,fireCooldown:2.6,bossPauseTimer:0});
  game.enemies.push(boss);
}

function setupTrainingRoom(room) {
  const s=game.expedition;
  if (!room.walls) return;
  for (const p of game.players) {
    p.lessonOrigin={x:p.x,y:p.y};
    p.assistTime=0;
    if (!p.dead && practicingHeal(p)) p.hp=p.maxHp-1;
    if (!p.dead && room.id==="ready" && !s.story.tutorialDone) p.hp=p.maxHp;
    if (!s.story.tutorialDone) {
      // Preserve the saved lesson numbers while bypassing retired training steps.
      const step = trainingStep(p);
      if (room.id==="arms" && (step===5 || step===6)) s.story.lessons[p.id-1]=7;
      if (room.id==="arms" && step===8) s.story.lessons[p.id-1]=9;
      if (room.id==="throw" && (step===9 || step===10)) s.story.lessons[p.id-1]=11;
      if (room.id==="evade" && step===12) s.story.lessons[p.id-1]=13;
    }
  }
  if (room.bossId==="tutorial" && !s.bosses.includes(room.bossId) && (!s.story.tutorialDone||repeatWarden(s))) {
    spawnWarden();
  }
  if (s.story.tutorialDone) return;
  const range = TRAINING_STEPS[room.id];
  s.story.tutorial = Math.max(s.story.tutorial,trainingMin());
  if (range && trainingMin()>=range[1]) s.roomStates[room.id].cleared=true;
  if (["start","arms"].includes(room.id) && trainingMin()<range[1]) {
    game.enemies.push({type:"target",training:true,x:800,y:340,
      radius:36,hp:Infinity,maxHp:Infinity,color:"#ffcf79",targetName:expText("訓練標的","TRAINING")});
  }
}

function trainingItem() {
  const s=game.expedition,id=s.currentRoomId;
  if (id==="ladder") return {kind:"up",x:800,y:470};
  if (s.story.tutorialDone) return;
  if (id==="arms" && trainingMin()===2) return {kind:"pistol",x:800,y:655};
  if (id==="warden" && s.bosses.includes("tutorial") && !s.story.shotgun) return {kind:"shotgun",x:800,y:500};
}

function collectTrainingItem(p,item) {
  const s=game.expedition;
  if (!item || Math.hypot(item.x-p.x,item.y-p.y)>58) return false;
  if (item.kind==="up") {
    if (p.id!==1 || dodgeTutorialPlayers().length
      || (!s.story.tutorialDone && (!s.story.shotgun || !s.bosses.includes("tutorial")))) return false;
    if (!s.story.tutorialDone) achievements.award("tutorial");
    s.story.tutorialDone=true;
    s.story.tutorial=16;
    return enterExpeditionRoom("home","stairs");
  }
  if (item.kind==="shotgun") {
    grantSharedWeapon(EXP_WEAPON_SOURCES.bossRewards.tutorial);
    s.story.shotgun=true;
    s.story.tutorial=15;
    saveExpRun();
  } else if (item.kind==="pistol") {
    grantSharedWeapon(EXP_WEAPON_SOURCES.initial);
    for (const q of game.players) advanceLesson(q,2);
  }
  return false;
}

function practicingHeal(p) {
  const s=game.expedition;
  return game.mode==="expedition" && s?.currentRoomId==="start" && trainingStep(p)===1
    && s.story.orientation[p.id-1]==="heal";
}
function trainingMove(p,pad,dt) {
  const id=game.expedition.currentRoomId;
  if (id!=="start" || game.expedition.story.tutorialDone) return;
  if (trainingStep(p)===0 && Math.hypot(p.x-p.lessonOrigin.x,p.y-p.lessonOrigin.y)>=42) {
    advanceLesson(p,0);
    return;
  }
  if (trainingStep(p)!==1 || practicingHeal(p)) return;
  const stages=game.expedition.story.orientation;
  if (stages[p.id-1]==="assist") {
    p.assistTime=p.autoAimTarget?.training ? p.assistTime+dt : 0;
    if (p.assistTime>=ASSIST_HOLD_SECONDS) {
      stages[p.id-1]="heal";
      p.hp=p.maxHp-1;
      burst(p.x,p.y,"#ffcf79",8);
      saveExpRun();
    }
    return;
  }
  const aim= Math.atan2(340-p.y,800-p.x);
  const manual = pad ? Math.hypot(pad.aimX,pad.aimY)>.3 : p.controlType==="keyboard" &&
    (p.id===1 || ["aimLeft","aimRight","aimUp","aimDown"].some(k=>keys.has(expKeys(p.id)[k])));
  const touch=p===touchPlayer() && mobileTouchInputActive();
  if (touch || (manual && !p.autoAimHeld && Math.cos(p.aimAngle-aim)>.97)) {
    stages[p.id-1]="assist";
    saveExpRun();
  }
}

function lessonButton(p,action) {
  if (p===touchPlayer() && mobileTouchInputActive()) return mobileTouchState.actions.has(action);
  if (p.controlType==="gamepad") return !!readGamepad(p.gamepadSlot,p.id)?.[action];
  return keys.has(expKeys(p.id)[action]);
}

function drillCandidate() {
  const s=game.expedition;
  if (s.story.tutorialDone || s.currentRoomId!=="guard") return;
  return game.players.find(p=>trainingStep(p)===11);
}

function updateTrainingDrill(dt) {
  const s=game.expedition;
  let d=s.drill;
  if (!d) {
    const p=drillCandidate();
    if (!p || Math.hypot(p.x-800,p.y-600)>58) return false;
    p.x=800;p.y=600;p.facing=p.aimAngle=-Math.PI/2;
    for (const partner of game.players) {
      if (partner!==p && Math.hypot(partner.x-800,partner.y-600)<68) partner.x=690;
    }
    p.parryLock=p.parryTimer=p.activeCooldown=p.invulnerable=0;
    d=s.drill={p,parry:true,action:"parry",delay:.6,held:true,
      shot:{x:800,y:290,vx:0,vy:280,owner:"enemy",radius:8,life:3,color:"#ff807b"}};
    game.bullets=[];
    resetExpInput();
  }
  const {p,shot}=d;
  const down=lessonButton(p,d.action);
  const pressed=(down&&!d.held)||d.tap;
  d.held=down;d.tap=false;
  if (d.success) {
    p.parryTimer=Math.max(0,p.parryTimer-dt);
    d.success-=dt;
    shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;
    if (d.success<=0) {
      s.drill=null;
      p.parryTimer=p.parryLock=p.invulnerable=0;
      resetExpInput();
    }
    return true;
  }
  if (d.delay>0) { d.delay-=dt;return true; }
  if (shot.y>=566) {
    if (!pressed) return true;
    p.parryLock=0;
    triggerParry(p);
    reflectBullet(shot,p);
    advanceLesson(p,11);
    d.success=.85;
    return true;
  }
  shot.y+=shot.vy*dt;
  return true;
}

function travelExpRoom(id) {
  const s = game.expedition, room = expeditionRoom(id);
  if (!room || !s?.roomStates[id]?.visited || s.combatLocked || expAtlas?.owner !== 1) return false;
  const entry = (id === "hub" || id === "home") ? "warp" : s.roomStates[id].entryId || Object.keys(room.entries)[0];
  if (!trainingTravelAllowed(id)) return false;
  if (!s.story.gate && s.currentRoomId==="evade" && id==="fork") {
    s.story.gate=true; s.story.tutorial=14;
  }
  if(!s.race&&hiddenEncounter(id)&&!s.story.duelAccepted){
    closeExpMap();fieldPrompt({roomId:id,entryId:entry});return false;
  }
  return enterExpeditionRoom(id, entry);
}


// Both choices use the existing pause input routing and held-button suppression.
function bossLoot(id){
  return EXP_WEAPON_SOURCES.bossRewards[id] || game.expedition.rewards.bosses[id];
}
function hiddenEncounter(id){
  const s=game.expedition;
  return id==="warden" && (s.rematch==="hidden" || (s.story.complete && s.story.hiddenUnlocked && !s.story.hiddenDefeated));
}

function expTaken(site) {
  const s = game.expedition;
  if(site.reward?.key&&s.fieldKeys.includes(site.reward.key))return true;
  if(site.id==="boss-repeat"&&!s.run.loop)return true;
  if(site.reward?.boss)return s.victory>0||!s.bosses.includes(site.reward.boss)||s.chests.includes(site.id);
  if (site.kind==="gate") return s.openLocks.includes(site.lock);

  return site.kind === "chest" ? s.chests.includes(site.id) : site.kind === "pickup" && s.pickups.includes(site.id);
}

function rematchSite(){
  const s=game.expedition;
  if(!s?.arena || s.combatLocked || s.victory || s.rematch || dodgeTutorialPlayers().length)return;
  if(expeditionRoom().sites.some(site=>site.reward?.boss&&!expTaken(site)))return;
  if(trainingItem()?.kind==="shotgun")return;
  return s.arena;
}

function rematchReward(id) {
  const route = id === "tutorial" ? "east" : id === "hidden" ? "north" : id;
  const tier = id === "tutorial" ? "early" : game.expedition.routeTiers[route];
  const rooms = EXPEDITION_ROOMS.filter(room=>room.route===route && room.kind==="combat" && !room.extraEnemies);
  let totalCoins = 0, totalXp = 0;
  for (const room of rooms) {
    const difficulty = expeditionRoomDifficulty(room,tier);
    const count = expeditionEnemyCount(difficulty,0);
    const special = expeditionSpecialRoster(room,difficulty).slice(0,count);
    const basic = count - special.length;
    totalCoins += basic; // Basic runners and shooters both pay one coin.
    totalXp += Math.ceil(basic / 2) * EXP_REWARDS.runner[0] + Math.floor(basic / 2) * EXP_REWARDS.shooter[0];
    for (const type of special) {
      const [xp,coins] = EXP_REWARDS[type];
      const splits = type === "splitter" ? 3 + 4 * ENEMY_CONFIG.split.largeChance
        : type === "enhancedSplitter" ? 3 + 4 * ENEMY_CONFIG.split.enhancedLargeChance : 1;
      totalCoins += coins * splits;
      totalXp += xp * splits;
    }
  }
  const roomEquivalent = (id === "hidden" ? 3.5 : 3.2) / rooms.length;
  return {
    coins: Math.ceil(totalCoins * roomEquivalent - 1e-8) * expIncomeRate(),
    xp: Math.ceil(totalXp * roomEquivalent - 1e-8)
  };
}

function chooseRematch(player,site){
  expMenu.openedBy=player.id;
  openExpeditionLoadout(false,true);
  expMenu.town="rematch";
  const root=expeditionLoadoutPlayers,panel=expeditionLoadoutPanel;
  root.replaceChildren();
  panel.classList.add("town-panel");
  panel.classList.remove("hidden");
  const title=expText("ボス再戦","Boss rematch");
  panel.removeAttribute("aria-labelledby");panel.setAttribute("aria-label",title);
  expElement(root,"div","town-title",title+"　/　"+runLabel(game.expedition));
  expElement(root,"div","town-copy",expText("勝つと共有コインと全員分の経験値を獲得します。使用した消耗品は戻りません。",
    "Win to earn shared coins and XP for each player. Used supplies stay spent."));
  for(const id of site.choices){
    expButton(expElement(root,"div","exp-row"),OUTROS[id][0]+"　"+rematchRewardLabel(rematchReward(id))+"   ›",()=>{
      if(game.state!=="expeditionLoadout"||expMenu.town!=="rematch"||rematchSite()!==site)return;
      closeExpeditionLoadout();
      const s=game.expedition,room=expeditionRoom();
      markCombatSupplies(s);
      s.rematch=id;
      s.grenades=[];s.meleeEffects=[];game.bullets=[];game.beams=[];game.particles=[];
      game.players.forEach((p,i)=>{
        Object.assign(p,safeExpeditionEntry(room,s.entryId,i));
        p.touchTarget=p.aimTarget=p.autoAimTarget=null;
      });
      if(id==="tutorial")spawnWarden();
      else spawnRegionBoss({route:id});
      s.combatLocked=true;
      s.messageTimer=0;
      syncFieldMusic();
    },"exp-action exp-accent");
  }
  const cancel=expButton(expElement(root,"div","exp-row"),expText("キャンセル","Cancel"),closeExpeditionLoadout);
  focusExpButton(cancel,true);
}

function nearExpSite(p) {
  const arena=rematchSite();
  if(arena&&Math.hypot(p.x-800,p.y-500)<=90)return arena;
  return expeditionRoom()?.sites?.find(site => site.position && site.kind !== "warp" && !expTaken(site)
    && !site.reward && site.kind !== "gate"
    && Math.hypot(p.x - site.position[0], p.y - site.position[1]) <= 90);
}

function expAlly(p) {
  return game.players.find(q => q !== p && q.dead && Math.hypot(q.x - p.x, q.y - p.y) <= 90);
}

function interactExpSite(p) {
  const s = game.expedition, site = nearExpSite(p);
  if (p.dead || s.victory>0 || expAlly(p) || s.combatLocked || game.state !== "playing") return;
  if (!site) return;
  if (site.kind === "trophy") return achievements.open(p);
  if(site.kind==="rematch")return chooseRematch(p,site);
  if (site.to) {
    if (dodgeTutorialPlayers().length) return;
    if (p.id===1) enterExpeditionRoom(site.to,site.entry);
    else { s.message="exp.notice.playerOneLeads";s.messageTimer=1.5; }
    return;
  }
  if (site.kind==="npc" || site.kind==="mirror") return openTownPanel(p,site);
  if (site.storeId) {
    if (site.storeId === "cards" && s.race) return fieldNotice(expText(
      "TIME ATTACKではカードを使用できません。", "Cards are unavailable in TIME ATTACK."));
    expMenu.openedBy = p.id;
    return openExpeditionLoadout(site.storeId);
  }
}

function updateExpeditionPickups() {
  const s = game.expedition;
  if (s.combatLocked || s.victory || s.drill) return false;
  const sites = expeditionRoom().sites || [];
  for (const p of game.players) {
    if (p.dead) continue;
    if (collectTrainingItem(p,trainingItem())) return true;
    for (const site of sites) {
      if ((!site.reward && site.kind!=="gate") || expTaken(site)) continue;
      const [x,y] = site.position;
      const distance = Math.hypot(p.x-x,p.y-y);
      if (site.lock && !s.openLocks.includes(site.lock) && distance<=90) {
        const keys = site.lock==="dual" ? ["armor","power"] : [site.lock];
        if (!keys.every(id=>s.fieldKeys.includes(id))) continue;
        s.openLocks.push(site.lock);
        fieldNotice(expText("解錠 · ","Unlocked · ")+keyLabel(site.lock));
        saveExpRun();
      }
      if (site.reward && distance<=58 && (!site.lock || s.openLocks.includes(site.lock))) collectExpReward(p,site);
    }
  }
  return false;
}

function collectExpReward(p,site) {
  const s = game.expedition;
  let r = site.reward.boss ? {weapon:bossLoot(site.reward.boss)} : site.reward.exploration
    ? { weapon: s.rewards.exploration[site.reward.exploration] } : site.reward;
  if(s.run.loop&&r.weapon&&s.ownedWeapons.includes(r.weapon))r={coins:DUPLICATE_VALUE[r.weapon]};
  const collected = (site.kind === "pickup" || site.kind==="key") ? s.pickups : s.chests;
  if (collected.includes(site.id)) return;
  const l = p.expeditionLoadout;
  if (!canAddExpSupply(p, "heal", r.heal ?? 0) || !canAddExpSupply(p, "grenade", r.grenade ?? 0)) return;
  collected.push(site.id);
  if (r.key && !s.fieldKeys.includes(r.key)) s.fieldKeys.push(r.key);
  s.wallet.hundredths += (r.coins || 0) * 100;
  if (r.weapon) grantSharedWeapon(r.weapon);
  for (const q of game.players) {
    if (r.level) awardExpLevel(q);
    if (r.xp) awardExp(q, r.xp);
  }
  p.healCharges += r.heal || 0;
  l.grenades += r.grenade || 0;
  if (r.grenade) s.grenadesUnlocked = true;
  if (r.coins) achievements.wallet(s);
  if (site.kind === "chest") achievements.chests(s);
  s.notice = expText("取得 · ","Received · ") + [r.key && keyLabel(r.key), r.weapon && t(EXPEDITION_WEAPONS[r.weapon].nameKey),
    r.coins && r.coins + " C", r.level && "+1 Lv", r.xp && r.xp + " EXP",
    r.heal && "+" + r.heal + " HEAL", r.grenade && "+" + r.grenade + " GRENADE"].filter(Boolean).join(" / ");
  s.messageTimer = 2.4;
  burst(...site.position, "#79D6EC", 15);
  saveExpRun();
}

function reviveExpAlly(ally) {
  ally.dead = false;
  ally.hp = ally.maxHp / 3;
  if (game.expedition?.lab) expTestLab.health(ally, "healed", ally.hp);
  ally.invulnerable = 1;
  burst(ally.x, ally.y, "#79D6EC", 20);
}

function updateExpRevive(dt) {
  for (const p of game.players) {
    const ally = !p.dead && p.expeditionInteractDown && expAlly(p);
    p.reviveTime = ally ? (p.reviveTime || 0) + dt : 0;
    if (p.reviveTime < 3 - 1e-8) continue;
    reviveExpAlly(ally);
    achievements.award("revive");
    p.reviveTime = 0;
  }
}

function handleExpeditionAction(player, action, pressed) {
  const stateKey = `expedition${action[0].toUpperCase()}${action.slice(1)}Down`;
  const wasPressed = !!player[stateKey];
  player[stateKey] = pressed;
  if (!pressed || wasPressed) return;
  if (game.expedition.drill) return;
  if (action === "reload") beginExpeditionReload(player);
  else if (action === "grenade") useExpeditionGrenade(player);
  else if (action === "weaponPrev" || action === "weaponNext") switchExpeditionWeapon(player, action === "weaponPrev" ? 0 : 1);
  else if (action === "weapon") switchExpeditionWeapon(player, 1 - player.expeditionLoadout.activeSlot);
  else if (action === "interact") interactExpSite(player);
  else if (action === "map") openExpMap(player);
}

function expeditionEnemyPosition(index, radius, placed) {
  const candidates = [
    [160, 180], [500, 180], [800, 200], [1100, 190],
    [1450, 260], [1450, 500], [1450, 820], [1100, 830],
    [800, 820], [500, 670], [160, 820], [160, 500],
    [500, 350], [1100, 350], [500, 600], [1100, 620]
  ];
  // Both normal candidates and fallback positions must protect every arrival point.
  const safe = (x, y) => !blocked(x, y, radius)
    && game.players.every(p => Math.hypot(p.x - x, p.y - y) >= p.radius + radius + 210)
    && placed.every(e => Math.hypot(e.x - x, e.y - y) >= e.radius + radius + 24);
  for (let offset = 0; offset < candidates.length; offset++) {
    const [baseX, baseY] = candidates[(index + offset) % candidates.length];
    const x = baseX + (Math.random() - 0.5) * 36;
    const y = baseY + (Math.random() - 0.5) * 36;
    if (safe(x,y)) return { x,y };
  }
  // Large co-op groups can exhaust the preferred positions. Spread overflow across the room.
  const cols = Math.floor(WORLD.width / 80);
  const cells = cols * Math.floor(WORLD.height / 80);
  const start = Math.floor(Math.random() * cells);
  for (let i = 0; i < cells; i++) {
    const cell = (start + i) % cells;
    const x = 60 + cell % cols * 80, y = 60 + Math.floor(cell / cols) * 80;
    if (safe(x,y)) return { x,y };
  }
  return null;
}

function assignExpeditionTier(route) {
  const tiers = game.expedition.routeTiers;
  if (!tiers[route]) {
    const assigned = Object.values(tiers);
    game.expedition.routeOrder.push(route);
    tiers[route] = EXP_ROUTE_TIERS.find(tier => !assigned.includes(tier));
  }
  return tiers[route];
}

function expEnemyHp(base, difficulty) {
  // The roster uses tenths. Keep fractional solo HP and round only the final co-op value.
  const scaled = Math.round(base * EXP_ENCOUNTERS[difficulty].hp * 10) / 10 * game.expedition.scale.hp;
  return game.players.length > 1 ? Math.ceil(scaled * 1.25 - 1e-8) : scaled;
}

function expeditionSpecialRoster(room, difficulty) {
  const roster = REGION_ROSTERS[room.route];
  const candidates = room.encounters?.[difficulty] ?? roster.rooms[room.id] ?? [];
  const elite = !!room.extraEnemies;
  const slots = EXP_SPECIAL_SLOTS[difficulty] + Number(elite);
  const caps = elite ? { ...EXP_SPECIAL_CAPS, healer: 2, enhancedSplitter: 2, comboShooter: 3 } : EXP_SPECIAL_CAPS;
  const counts = Object.create(null);
  const selected = [];
  const narrow = EXP_NARROW_EAST_ROOMS.includes(room.id);
  for (const type of candidates) {
    if (!Object.hasOwn(caps, type) || (roster.allowed && !roster.allowed.includes(type))) continue;
    const count = counts[type] || 0;
    if (count >= caps[type]) continue;
    if (narrow && ((type === "counter" && counts.shielder) || (type === "shielder" && counts.counter))) continue;
    if (count === 1 && ((type === "healer" && counts.enhancedSplitter === 2)
      || (type === "enhancedSplitter" && counts.healer === 2))) continue;
    counts[type] = count + 1;
    selected.push(type);
    if (selected.length === slots) break;
  }
  return selected;
}

function legacyExpeditionLineup(room, difficulty, version) {
  const preset = EXP_ENCOUNTERS[difficulty];
  const roster = LEGACY_REGION_ROSTERS[room.route];
  const regional = version === "regional";
  const base = regional ? roster.units.slice(0, preset.roster.length) : preset.roster;
  const leaders = room.vanguard && (regional ? roster.elite : room.vanguard);
  const northOverride = difficulty === 7 && LEGACY_NORTH_ENCOUNTERS[room.id];
  return northOverride || [...(leaders || []), ...base];
}

function expeditionRoomDifficulty(room,tier) {
  return Math.min(7,1+EXP_ROUTE_TIERS.indexOf(tier)*2+room.depth);
}

function expeditionEnemyCount(difficulty,extra) {
  return expeditionScaledEnemyCount(EXP_ENCOUNTERS[difficulty].roster.length+extra);
}

function expeditionScaledEnemyCount(base) {
  return Math.ceil(base
    * (game.players.length>1 ? 1.5 : 1) * game.expedition.scale.count-1e-8);
}

function spawnExpeditionRoom(room) {
  if (!room.route) return;
  const visit = game.expedition.roomStates[room.id];
  if (visit.swept) return;
  const tier = assignExpeditionTier(room.route);
  if (["safe","boss","prep"].includes(room.kind)) return;
  const difficulty = expeditionRoomDifficulty(room,tier);
  const legacy = visit.legacyLineup;
  const lineup = legacy ? legacyExpeditionLineup(room, difficulty, legacy) : expeditionSpecialRoster(room, difficulty);
  // The two northern key rooms only gained their reinforcement slots in v11.
  const extra = legacy && !room.vanguard ? 0 : room.extraEnemies || 0;
  const count = expeditionEnemyCount(difficulty,extra);
  const placed = [];
  const waveScale = 1 + difficulty * 3;
  for (let index = 0; index < count; index++) {
    const type = legacy ? lineup[index % lineup.length]
      : lineup[index] ?? ((index - lineup.length) % 2 ? "shooter" : "runner");
    const archetype = ENEMY_ARCHETYPES[type];
    // A missing record is an untouched spawn. An empty list means the entire group died.
    for (const stage of visit.survivors?.[index] ?? [null]) {
      const position = expeditionEnemyPosition(index, archetype.radius, placed);
      if (!position) return;
      const enemy = createWaveEnemy(type, position.x, position.y, difficulty, waveScale, true, stage);
      enemy.expSpawn = index;
      if (enemy.splitRemaining != null) enemy.expDifficulty = difficulty;
      game.enemies.push(enemy);
      placed.push({ ...position, radius: enemy.radius });
    }
  }
}

function safeExpeditionEntry(room, entryId, playerIndex) {
  const entry = room.entries[entryId];
  const nearbyOffsets = [
    [0, 0], [28, 0], [-28, 0], [0, 28], [0, -28], [28, 28], [28, -28], [-28, 28], [-28, -28],
    [48, 0], [-48, 0], [0, 48], [0, -48], [48, 48], [48, -48], [-48, 48], [-48, -48]
  ];
  const offsets = playerIndex === 0 ? nearbyOffsets : nearbyOffsets.slice(1).concat(nearbyOffsets[0]);
  const placedPlayers = game.players.slice(0, playerIndex);
  const isSafe = (x, y) => !blocked(x, y, game.players[playerIndex].radius)
    && placedPlayers.every((player) => Math.hypot(player.x - x, player.y - y)
      >= player.radius + game.players[playerIndex].radius + 4);
  for (const [dx, dy] of offsets) {
    const x = entry.x + dx;
    const y = entry.y + dy;
    if (isSafe(x, y)) return { x, y };
  }
  for (let distance = 64; distance <= 240; distance += 24) {
    for (let step = 0; step < 24; step++) {
      const angle = step / 24 * Math.PI * 2;
      const x = entry.x + Math.cos(angle) * distance;
      const y = entry.y + Math.sin(angle) * distance;
      if (isSafe(x, y)) return { x, y };
    }
  }
  for (let y = 80; y < WORLD.height - 80; y += 40) {
    for (let x = 80; x < WORLD.width - 80; x += 40) {
      if (isSafe(x, y)) return { x, y };
    }
  }
  throw new Error(`No safe EXPEDITION entry found for ${room.id}:${entryId || "default"}.`);
}

function enterExpeditionRoom(roomId, entryId, { restoring = false } = {}) {
  const room = expeditionRoom(roomId);
  if (!room || !game.expedition || !Object.hasOwn(room.entries, entryId)) return false;
  // A continuous walk through a door keeps its stick; menu, load and retry still reset it.
  resetExpeditionTouchInput(!restoring && mobileTouchInputActive());
  const s = game.expedition;
  const cardGuide = s.story.cardGuide;
  const firstCardShopArrival = !restoring && roomId === "hub" && entryId === "home"
    && s.currentRoomId === "home" && !s.roomStates.hub.visited && s.story.tutorialDone
    && !s.race && !s.run.loop && cardGuide?.town === "pending";
  if (!restoring) {
    // On a non-adjacent jump there is no connecting door. Use the departure room's last entry.
    const previous = expeditionRoom();
    if (previous.id !== roomId) {
      const door = Object.keys(previous.exits).find(dir => previous.exits[dir].roomId === roomId);
      s.retreat = { roomId: previous.id, entryId: door || s.entryId };
    }
    s.safeVisit = false;
  }
  game.enemies = [];
  game.bullets = [];
  game.beams = [];
  game.particles = [];
  game.damageNumbers = [];
  game.expedition.grenades = [];
  game.expedition.meleeEffects = [];
  s.parryShockwaves = [];
  game.expedition.currentRoomId = roomId;
  const firstTrip = firstTripStage(s);
  if (roomId === "hub" && firstTrip === "return") s.story.firstTrip = "prepare";
  if (room.route && (firstTrip === "prepare" || firstTrip === "depart")) s.story.firstTrip = "done";
  game.expedition.entryId = entryId;
  game.expedition.exitContacts = {};
  s.promptContact=null;
  game.expedition.notice = "";
  for (const p of game.players) {
    expeditionCards.resetMotion(p);
    expeditionCards.resetParryEffects(p);
    expeditionCards.resetWeaponEffects(p);
    expeditionCards.cancelSkillEffects(p);
    expeditionCards.clearPassiveEffects(p);
    expeditionCards.clearSupplyEffects(p);
    p.reviveTime = 0;
    p.aimTarget = p.autoAimTarget = p.touchTarget = p.autoAimSelection = null;
  }
  game.expedition.message = "";
  game.expedition.messageTimer = 0;
  if (roomId === "hub") {
    if (!restoring) {
      for (const p of game.players) p.hp=p.maxHp;
      Object.values(s.roomStates).forEach(resetRoomEnemies);
    }
  }
  const roomState = game.expedition.roomStates[roomId];
  const firstVisit = !roomState.visited;
  roomState.visited = true;
  if (room.route && firstVisit) achievements.rooms(s);
  roomState.entryId = entryId;
  // Old defeat saves can have a safe retreat with no swept flag.
  if(s.safeVisit && roomState.cleared)roomState.swept=true;
  setMapForWave(room.mapIndex * 3 + 1);
  if (s.lab) { obstacles = room.labWalls; walkabilityCache.clear(); }
  if (room.kind==="boss" && !s.confirmedBosses.includes(room.route)) s.confirmedBosses.push(room.route);
  if (room.route) assignExpeditionTier(room.route);
  if (room.walls || room.solids || room.terrain) { obstacles = room.walls || room.solids || room.terrain; walkabilityCache.clear(); }
  game.players.forEach((player, index) => Object.assign(player, safeExpeditionEntry(room, entryId, index)));
  game.expedition.transitionLock = 0.36;
  // Cleared records route progress. Only the current visit controls the doors.
  s.drill = null;
  // Freeze eligibility on entry. First victories only unlock the next visit.
  s.rematch=null;
  const choices=(room.id==="warden"?["tutorial","hidden"]:[room.bossId]).filter(id=>id&&s.bosses.includes(id));
  s.arena=choices.length?{kind:"rematch",position:[800,500],choices}:null;
  if (s.lab) expTestLab.spawn(s.lab);
  else if(hiddenEncounter(roomId)){
    s.story.duelAccepted=true;
    achievements.award("hidden-room");
    spawnRegionBoss({route:"hidden"});
  }else if(room.kind==="boss")spawnRegionBoss(room, restoring);
  else if (!s.safeVisit) spawnExpeditionRoom(room);
  setupTrainingRoom(room);
  game.expedition.combatLocked = game.enemies.some(e=>e.type!=="target")
    || (!s.safeVisit && !roomState.swept && !!roomState.survivors);
  if(s.combatLocked)markCombatSupplies(s,restoring);
  else s.combatSupplies=null;
  recordExpeditionEncounters(game.enemies,s.bosses);
  if (firstCardShopArrival) cardGuide.town = "showing";
  // Commit the transition (including first discovery), before the first combat tick.
  if (!s.lab) saveExpRun();
  if (roomId === "hub" && (firstCardShopArrival || restoring) && cardGuide?.town === "showing") openExpCardTownGuide();
  if (game.state === "playing") updateMobileTouchUI();
  return true;
}

function expeditionExitDirection(player) {
  const centerX = WORLD.width / 2;
  const centerY = WORLD.height / 2;
  if (player.x <= 70 && Math.abs(player.y - centerY) <= 90) return "west";
  if (player.x >= WORLD.width - 70 && Math.abs(player.y - centerY) <= 90) return "east";
  if (player.y <= 70 && Math.abs(player.x - centerX) <= 90) return "north";
  if (player.y >= WORLD.height - 70 && Math.abs(player.x - centerX) <= 90) return "south";
  return null;
}

function updateExpeditionTransitions() {
  if (!game.expedition || dodgeTutorialPlayers().length) return;
  const room = expeditionRoom();
  const nextContacts = {};
  for (const player of game.players) {
    if (player.dead) continue;
    const direction = expeditionExitDirection(player);
    const contact = direction && room.exits[direction] ? direction : null;
    nextContacts[player.id] = contact;
    if (!contact || game.expedition.exitContacts?.[player.id] === contact) continue;
    if (game.expedition.combatLocked || game.expedition.transitionLock > 0) continue;
    if (room.id === "hub" && player.id === 1 && contact === "north" && !expCardShopVisitRequired(game.expedition)
      && !expeditionExitOpen(room, contact)) {
      game.expedition.notice = "";
      game.expedition.message = "exp.notice.northLocked";
      game.expedition.messageTimer = 1.8;
    } else if (player.id === 2 && game.players.length > 1 && expeditionExitOpen(room, contact)) {
      game.expedition.notice = "";
      game.expedition.message = "exp.notice.playerOneLeads";
      game.expedition.messageTimer = 1.6;
    }
  }
  game.expedition.exitContacts = nextContacts;
  if (game.expedition.combatLocked || game.expedition.transitionLock > 0) return;
  const leader = game.players.find((player) => player.id === 1 && !player.dead);
  if (!leader) return;
  const direction = expeditionExitDirection(leader);
  if (direction!==game.expedition.promptContact) game.expedition.promptContact=null;
  if (!direction || !room.exits[direction] || !expeditionExitOpen(room, direction)) return;
  const connection = room.exits[direction];
  const target=expeditionRoom(connection.roomId);
  if (!game.expedition.race && ((hiddenEncounter(target.id)&&!game.expedition.story.duelAccepted)
    || (target.kind==="boss" && !game.expedition.confirmedBosses.includes(target.route)))) {
    if (game.expedition.promptContact===direction) return;
    game.expedition.promptContact=direction;
    return fieldPrompt(connection);
  }
  enterExpeditionRoom(connection.roomId, connection.entryId);
}

function updateExpeditionCombatState(dt) {
  if (!game.expedition) return;
  for (const player of game.players) player.expLevelFlash = Math.max(0, player.expLevelFlash - dt);
  game.expedition.messageTimer = Math.max(0, game.expedition.messageTimer - dt);
  game.expedition.transitionLock = Math.max(0, game.expedition.transitionLock - dt);
  if (game.expedition.lab) return;
  if (game.state !== "playing" || !game.expedition.combatLocked || game.enemies.some(e => e.hp > 0)) return;
  // A final projectile can kill the last enemy after updateEnemies has already run.
  game.enemies = [];
  game.bullets = game.bullets.filter(b => b.owner !== "enemy");
  for (const p of game.players) {
    p.reviveTime = 0;
    if (p.dead) reviveExpAlly(p);
  }
  const room = expeditionRoom();
  const roomState = game.expedition.roomStates[room.id];
  roomState.cleared = true;
  roomState.swept = true;
  delete roomState.survivors;
  delete roomState.legacyLineup;
  game.expedition.combatSupplies=null;
  game.expedition.combatLocked = false;
  if (room.kind === "combat" && EXP_REGIONS.includes(room.route) && firstTripStage(game.expedition) === "explore")
    game.expedition.story.firstTrip = "return";
  game.expedition.message = "exp.areaClear";
  game.expedition.messageTimer = 2.2;
  if (room.kind==="guard" && !game.expedition.fieldKeys.includes("depot")) {
    game.expedition.fieldKeys.push("depot");
    fieldNotice(expText("警備隊から回収 · ","Recovered · ")+keyLabel("depot"));
  }
  saveExpRun();
  burst(WORLD.width / 2, WORLD.height / 2, "#72e6d0", 14);
}

function expeditionWallDistance(x, y, dx, dy, radius, travel, contact) {
  const epsilon = 1e-7;
  const min = 34 + radius, right = WORLD.width - min, bottom = WORLD.height - min;
  if (contact) contact.embedded = false;
  if (x < min || y < min || x > right || y > bottom) {
    if (contact) contact.embedded = true;
    return 0;
  }
  const wallX = dx ? ((dx > 0 ? right : min) - x) / dx : Infinity;
  const wallY = dy ? ((dy > 0 ? bottom : min) - y) / dy : Infinity;
  let closest = Math.min(wallX, wallY);
  if (closest > travel) closest = Infinity;
  if (contact && closest < Infinity) {
    contact.nx = wallX <= closest + epsilon ? -Math.sign(dx) : 0;
    contact.ny = wallY <= closest + epsilon ? -Math.sign(dy) : 0;
    contact.multiple = !!(contact.nx && contact.ny);
  }
  for (const rect of obstacles) {
    const hit = rayRectDistance(x, y, dx, dy, rect, radius, 0);
    if (!hit || hit.entry > travel || (contact ? hit.entry > closest + epsilon : hit.entry >= closest)) continue;
    // The padded rectangle's corners are square. Test the rounded corners of the swept circle.
    const entryX = x + dx * hit.entry, entryY = y + dy * hit.entry;
    const cornerX = clamp(entryX, rect.x, rect.x + rect.w);
    const cornerY = clamp(entryY, rect.y, rect.y + rect.h);
    const distance = entryX === cornerX || entryY === cornerY ? hit.entry
      : rayCircleDistance(x, y, dx, dy, cornerX, cornerY, radius);
    if (distance > travel) continue;
    if (contact && distance <= closest + epsilon) {
      const px = x + dx * distance, py = y + dy * distance;
      const nx = px - clamp(px, rect.x, rect.x + rect.w);
      const ny = py - clamp(py, rect.y, rect.y + rect.h);
      const length = Math.hypot(nx, ny);
      if (distance < closest - epsilon) {
        contact.nx = length ? nx / length : 0;
        contact.ny = length ? ny / length : 0;
        contact.embedded = distance === 0 && length < radius - epsilon;
        contact.multiple = false;
      } else if (!length || contact.nx * nx + contact.ny * ny < length * (1 - epsilon)) {
        // Reversing along the incoming path clears a simultaneous hit on different surfaces.
        contact.multiple = true;
      }
    }
    closest = Math.min(closest, distance);
  }
  return closest;
}

function explodeExpeditionRocket(rocket) {
  const { x, y, splashRadius } = rocket;
  rocket.life = 0;
  const owner = game.players.find(player => player.id === rocket.ownerPlayerId);
  if (owner) {
    // Snapshot the blast targets before damage can spawn split children.
    const targets = game.enemies.filter(enemy => {
      const dx = enemy.x - x, dy = enemy.y - y;
      const distance = Math.hypot(dx, dy);
      return enemy.hp > 0 && distance <= splashRadius + enemy.radius
        && (distance === 0 || expeditionWallDistance(x, y, dx / distance, dy / distance, 0, distance) === Infinity);
    });
    expeditionBlast(owner, x, y, splashRadius, rocket.damage, targets, rocket.chainAttack);
  }
  game.particles.push({ x, y, vx: 0, vy: 0, life: 0.36, maxLife: 0.36, blastRadius: splashRadius });
  burst(x, y, "#ffb467", 22);
}

function expeditionBulletHits(bullet, x, y, dx, dy, travel, wall) {
  const hits = [];
  for (const enemy of game.enemies) {
    if (enemy.hp <= 0 || bullet.hitEnemies?.includes(enemy)) continue;
    const distance = rayCircleDistance(x, y, dx, dy, enemy.x, enemy.y, bullet.radius + enemy.radius);
    if (distance <= travel && distance < wall) hits.push({ enemy, distance });
  }
  return hits;
}

function updateExpeditionPlayerBullet(bullet, dt) {
  const speed = Math.hypot(bullet.vx, bullet.vy);
  const dx = speed ? bullet.vx / speed : 0, dy = speed ? bullet.vy / speed : 0;
  // Sweep the muzzle offset as well, so a shot cannot start on the far side of a wall.
  const muzzle = bullet.muzzleDistance || 0;
  const x = bullet.x - dx * muzzle, y = bullet.y - dy * muzzle;
  bullet.muzzleDistance = 0;
  const travelTime = Math.min(dt, bullet.life);
  const travel = muzzle + speed * travelTime;
  const wall = expeditionWallDistance(x, y, dx, dy, bullet.radius, travel);
  const hits = expeditionBulletHits(bullet, x, y, dx, dy, travel, wall);
  bullet.previousX = x;
  bullet.previousY = y;
  const impact = Math.min(wall, travel);
  if (bullet.splashRadius) {
    const stop = hits.reduce((distance, hit) => Math.min(distance, hit.distance), impact);
    bullet.x = x + dx * stop;
    bullet.y = y + dy * stop;
    bullet.life -= travelTime;
    if (hits.length || wall !== Infinity || bullet.life <= 0) explodeExpeditionRocket(bullet);
    return;
  }
  hits.sort((a, b) => a.distance - b.distance);
  for (const { enemy, distance } of hits) {
    if (enemy.hp <= 0) continue;
    bullet.x = x + dx * distance;
    bullet.y = y + dy * distance;
    if (!hitEnemyWithPlayerBullet(bullet, enemy) || game.expedition?.victory) return;
  }
  bullet.x = x + dx * impact;
  bullet.y = y + dy * impact;
  bullet.life = wall === Infinity ? bullet.life - travelTime : 0;
}

function expeditionArmorStops(bullet, dt) {
  return game.players.some(player => {
    if (player.dead || player.armorPulse <= 0) return false;
    const speed = Math.hypot(bullet.vx, bullet.vy);
    const dx = speed ? bullet.vx / speed : 0, dy = speed ? bullet.vy / speed : 0;
    return rayCircleDistance(bullet.x, bullet.y, dx, dy, player.x, player.y, armorRadius(player))
      <= speed * Math.min(dt, player.armorPulse);
  });
}
