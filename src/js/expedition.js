"use strict";

const expHintActions = ["move", "fire", "parry", "autoAim", "heal", "skill", "grenade", "weapon", "tree"];
const expTravelGuideKey = "rp.expedition.fastTravelGuide";
function loadExpHintsEnabled() {
  try { return profileStorage.getItem(expHintsPreference) !== "off"; }
  catch { return true; }
}
let expHintsEnabled = loadExpHintsEnabled();

function expeditionPlayerUsesTouch(player) {
  return player.controlType === "touch" || (player === touchPlayer() && mobileTouchInputActive());
}

function resolveExpHint(player, action) {
  const seen = game.expedition?.story.actionHints?.[player.id - 1];
  if (!seen) return;
  for (const hint of game.expedition.actionHintQueue) {
    if (hint.player !== player) continue;
    const index = hint.actions.indexOf(action);
    if (index >= 0) hint.actions.splice(index, 1);
  }
  if (!seen.includes(action)) seen.push(action);
}

function queueExpHint(player, ...actions) {
  const state = game.expedition;
  const seen = state.story.actionHints?.[player.id - 1];
  if (!seen) return;
  const fresh = actions.filter(action => !seen.includes(action));
  if (!fresh.length) return;
  seen.push(...fresh);
  const pending = fresh.filter(action => action !== "autoAim" || !expeditionPlayerUsesTouch(player));
  if (expHintsEnabled && pending.length) state.actionHintQueue.push({player, actions:pending, time:7});
}

function updateExpHints(dt) {
  const state = game.expedition;
  const queue = state.actionHintQueue;
  if (!queue) return;
  if (state.story.actionHints) {
    const room = expeditionRoom();
    // Surface combat excludes the underground practice rooms and their targets.
    const surfaceCombat = !room.walls && state.combatLocked && game.enemies.some(enemy => enemy.hp > 0);
    for (const player of game.players) {
      if (player.dead || player.expTraining) continue;
      const seen = state.story.actionHints[player.id - 1];
      if (surfaceCombat && !(seen.includes("parry") && seen.includes("autoAim"))) queueExpHint(player, "parry", "autoAim");
      if (!room.training && player.hp <= player.maxHp * .5 && !seen.includes("heal")) queueExpHint(player, "heal");
    }
  }
  if (queue[0]) queue[0].time -= dt;
  while (queue.length && (!queue[0].actions.length || queue[0].time <= 0 || queue[0].player.dead)) queue.shift();
}

function confirmExpTravelGuide(state) {
  if (state.race || state.lab || state.travelGuideSeen) return;
  state.travelGuideSeen = true;
  try { profileStorage.setItem(expTravelGuideKey, "1"); } catch {}
}

function finishExpTravel(id, entry) {
  if (!enterExpeditionRoom(id, entry)) return false;
  const state = game.expedition;
  confirmExpTravelGuide(state);
  const queue = state.actionHintQueue;
  const index = queue?.findIndex(hint => hint.actions.includes("travel"));
  if (index >= 0) queue.splice(index, 1);
  return true;
}

function queueExpTravelHint(state) {
  const player = game.players[0];
  if (!expHintsEnabled || state.travelGuideSeen || state.race || state.lab || state.combatLocked || !player || player.dead) return;
  confirmExpTravelGuide(state);
  (state.actionHintQueue ??= []).unshift({player, actions:["travel"], time:7});
}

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

function expSkillDuration(player, skill = player.activeSkill) {
  if (skill === "autoParry") return expAutoParryDuration(player);
  if (skill === "armor") return armorDuration(player);
  if (skill === "dodge") return .25 * expFactor(player, "duration");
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
    const firstSkill = !expeditionTrainingAvailable("evade");
    const firstForPlayer = progress.unlocked.length === 0;
    progress.unlocked.push(id);
    if (firstSkill) notifyExpeditionTraining("evade");
    if (firstForPlayer) queueExpHint(player, "skill");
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
  if (!game.expedition || game.expedition.race || expeditionRoom()?.walls) return [];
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
    grantExpPoints(player, 1);
  }
  if (progress.level === before) return;
  achievements.playerProgress(progress);
  player.expLevelFlash = 2;
  burst(player.x, player.y, "#79d6ec", 24);
}

function grantExpPoints(player, amount) {
  player.expeditionProgress.skillPoints += amount;
  if (amount > 0) queueExpHint(player, "tree");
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
  try{if(profileStorage.getItem(EXP_SAVE_KEY+".clear"))return true}catch{}
  if(!expSlotKeys.some((_,i)=>readExpRun(i).data?.shared.story.complete))return false;
  rememberClear();return true;
}
function rememberClear(){
  try{profileStorage.setItem(EXP_SAVE_KEY+".clear","1")}catch{}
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

function expeditionExitOpen(room, direction) {
  if (!room || game.expedition.combatLocked || !room.exits[direction]
    || dodgeTutorialPlayers().length) return false;
  const {gate,roomId}=room.exits[direction];
  if (!expeditionTrainingAvailable(roomId)) return false;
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
    && expeditionTrainingAvailable(point.roomId)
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

function startExpedition(saved,destination=null,lab=null,run="normal") {
  discardExpMap();
  game.expedition = createExpeditionState();
  const s = game.expedition;
  const homeStart = !saved && !lab && run !== "race";
  if (lab) s.lab = lab;
  if (saved) {
    for (const k of expSharedFields) s[k] = saved.shared[k];
    s.grenadesUnlocked = !!s.grenadesUnlocked || savedGrenadeStock(saved);
  } else {
    s.initialCount = game.players.length;
    s.rewards = assignExpRewards(true);
    if (homeStart) {
      s.currentRoomId = "home";
      s.entryId = "door";
      s.ownedWeapons = [EXP_WEAPON_SOURCES.initial];
      s.story.homeStart = true;
      s.story.actionHints = [[], []];
    } else {
      s.currentRoomId = "ladder";
      s.entryId = "surface";
    }
  }
  s.autoSlot=destination??saved?.autoSlot??0;
  if(saved?.race)s.race=saved.race;
  if(!saved&&run==="hard")s.run.base="hard";
  if(!saved&&run==="race")startRace(s);
  if (s.race) delete s.cards;
  else s.cards = expeditionCards.restore(s);
  if (!s.race && !lab) {
    try { s.travelGuideSeen = profileStorage.getItem(expTravelGuideKey) === "1"; } catch {}
    // The old in-map explanation covered the same action. Honor it across save slots.
    if (!s.travelGuideSeen && (s.story.mapGuideSeen ||
      expSlotKeys.some((_, slot) => readExpRun(slot).data?.shared.story.mapGuideSeen))) confirmExpTravelGuide(s);
  }
  if (!s.race && !lab && Array.isArray(s.story.actionHints)) {
    s.story.actionHints = [0, 1].map(index => {
      const seen = s.story.actionHints[index];
      return Array.isArray(seen) ? expHintActions.filter(action => seen.includes(action)) : [];
    });
    s.actionHintQueue = [];
  } else delete s.story.actionHints;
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
  const survivingPlayer = game.players.some(p => saved?.players[p.id - 1]?.hp !== 0);
  for (const p of game.players) {
    const prior = saved?.players[p.id - 1];
    p.expName = prior?.name ?? (p.id === 1 ? normalizePlayerName(playerNameInput.value) : loadProfileP2Name());
    p.expeditionProgress = prior?.progress ?? createExpProgress();
    delete p.expeditionProgress.dodgeRequired;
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
    if (!prior && !l.slots.some(Boolean) && l.owned.includes(EXP_WEAPON_SOURCES.initial)) {
      l.slots[0]=EXP_WEAPON_SOURCES.initial;
      l.activeSlot=0;
    }
    if (!l.slots[l.activeSlot] && l.slots[1-l.activeSlot]) l.activeSlot=1-l.activeSlot;
    p.expLevelFlash = 0;
  }
  resetExpInput();
  enterExpeditionRoom(s.currentRoomId, s.entryId, { restoring: true });
  if (homeStart) for (const player of game.players) queueExpHint(player, "move", "fire");
  if (suppliesTrimmed && !s.race && !s.lab) fieldNotice(expText(
    "所持上限を超えた消耗品を整理しました。", "Supplies above the carry limits were removed."));
  if(s.race&&!saved)s.race.start=performance.now();
}

function createExpeditionLoadout() {
  return { owned: [], slots: [null, null], activeSlot: 0,
    ammo: {}, reloads: Object.create(null), cooldowns: Object.create(null), firingWeapon: null, grenades: 0 };
}

function expeditionWeaponId(player) {
  const loadout = expeditionCombatLoadout(player);
  return loadout?.slots[loadout.activeSlot] ?? null;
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
  return expeditionCombatLoadout(player).ammo[id] ?? expeditionWeapon(player, id).magazine;
}

function equipExpeditionWeapon(player, slot, id) {
  const loadout = player.expeditionLoadout;
  if (!game.expedition || game.expedition.combatLocked || player.dead || !loadout || slot < 0 || slot > 1) return false;
  if (id && (!loadout.owned.includes(id) || loadout.slots[1 - slot] === id)) return false;
  loadout.slots[slot] = id || null;
  if (!loadout.slots[loadout.activeSlot] && loadout.slots[1-loadout.activeSlot]) loadout.activeSlot = 1-loadout.activeSlot;
  if (loadout.slots.every(Boolean)) queueExpHint(player, "weapon");
  return true;
}

function switchExpeditionWeapon(player, targetSlot) {
  const loadout = expeditionCombatLoadout(player);
  if (player.dead || !loadout?.slots[targetSlot] || targetSlot === loadout.activeSlot) return false;
  const previous = loadout.slots[loadout.activeSlot];
  loadout.activeSlot = targetSlot;
  resolveExpHint(player, "weapon");
  if (!player.expTraining && previous && previous !== loadout.slots[targetSlot]) expeditionCards.weaponSwitched(player);
  playSfx("grenadeRoll", player.id);
  return true;
}

function beginExpeditionReload(player) {
  if (game.expedition?.lab && expTestLab.assist("reload")) return false;
  const id = expeditionWeaponId(player);
  const weapon = expeditionWeapon(player);
  const loadout = expeditionCombatLoadout(player);
  if (!weapon || weapon.magazine === null || loadout.reloads[id] > 0
    || expeditionAmmo(player, id) >= weapon.magazine) return false;
  loadout.reloads[id] = weapon.reload;
  playSfx("reload", player.id);
  return true;
}

function updateExpeditionWeaponState(player, dt, fire) {
  const loadout = expeditionCombatLoadout(player);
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
  if (!player.expTraining && reloadBeforeShot >= 0) expeditionCards.reloadCompleted(player, reloadBeforeShot);
  if (firingId && wait <= dt + 1e-9) fireExpeditionWeapon(player, shotDelay, dt);
  if (!player.expTraining && reloadAfterShot >= 0) expeditionCards.reloadCompleted(player, reloadAfterShot);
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
      if (grenade.training && owner?.expTraining?.kind === "grenade") owner.expTraining.complete = true;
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
  if ((!s) || (s.race && (s.race.ruleVersion ?? LEGACY_RACE_RULE_VERSION) < 9)
    || player.expTraining || s.victory || player.dead || game.state !== "playing") return;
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
  const id = expeditionWeaponId(player), weapon = expeditionWeapon(player, id, undefined, shotDelay), loadout = expeditionCombatLoadout(player);
  const practiceOwner = player.expTraining ? player.id : undefined;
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
  resolveExpHint(player, "fire");
  const shotDamage = weapon.damage * (practiceOwner ? 1 : expeditionCards.weaponAttackMultiplier(player, lastShot, shotDelay));
  const chainAttack = practiceOwner ? null : expeditionCards.beginChainAttack(player);
  loadout.cooldowns[id] = weapon.interval - timeAfterShot;
  player.facing = player.aimAngle;
  if (id === "sword") {
    const color = player.id === 1 ? "#72e6d0" : "#6eafff";
    game.expedition.meleeEffects.push({ owner: player.id, practiceOwner, angle: player.aimAngle,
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
  const shot = practiceOwner ? null : expeditionCards.shotProfile(player, id, shotDelay);
  const createBullet = (angle, burstIndex, damage = shotDamage, attack = chainAttack) => ({
    x: player.x + Math.cos(angle) * 20, y: player.y + Math.sin(angle) * 20,
    vx: Math.cos(angle) * weapon.speed, vy: Math.sin(angle) * weapon.speed,
    speed: weapon.speed, turnRate: 0, radius: weapon.radius, owner: "player", ownerPlayerId: player.id, practiceOwner,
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
  const practice = player.expTraining;
  const training = practice?.kind === "grenade";
  const unlimited = game.expedition?.lab && expTestLab.assist("grenades");
  if (!loadout || player.dead) return false;
  if (training) {
    if (game.expedition.grenades.some(grenade => grenade.training && grenade.ownerPlayerId === player.id)) return false;
  } else {
    if (practice || !game.expedition?.grenadesUnlocked || (!unlimited && loadout.grenades<=0)) return false;
    if (!unlimited) loadout.grenades--;
    resolveExpHint(player, "grenade");
    saveExpRun();
  }
  if (training) resolveExpHint(player, "grenade");
  const profile = training ? {radius:EXPEDITION_GRENADE.radius,damage:EXPEDITION_GRENADE.damage}
    : expeditionCards.grenadeProfile(player, EXPEDITION_GRENADE.radius, EXPEDITION_GRENADE.damage + expBonus(player, "grenadeDamage"));
  if (game.expedition.lab && profile.gravity) expTestLab.activate(player, "gravity");
  game.expedition.grenades.push({
    x: player.x, y: player.y, fuse: EXPEDITION_GRENADE.fuse, bounce: 0,
    vx: Math.cos(player.aimAngle), vy: Math.sin(player.aimAngle), ownerPlayerId: player.id, training,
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
function expMapUnlocked() {
  return !game.expedition.lab;
}

function expeditionTrainingAvailable(id, s = game.expedition) {
  if (!s || s.race || s.lab) return true;
  return expeditionTrainingUnlocked(id, s);
}

function expeditionTrainingUnlocked(id, s = game.expedition) {
  if (id === "throw") return !!s?.grenadesUnlocked;
  if (id === "evade") return game.players.some(p => p.expeditionProgress?.unlocked?.length)
    || !!s?.absentPartner?.progress?.unlocked?.length;
  return true;
}

function expeditionTrainingCount() {
  // Only the four lessons and WARDEN count, including completed training.
  return ["arms", "guard", "warden", "throw", "evade"].filter(id => expeditionTrainingUnlocked(id)).length;
}

function expeditionTrainingRequirement(id) {
  return id === "throw" ? expText("グレネード機能の解放が必要", "Unlock grenades to enter")
    : expText("スキルの解放が必要", "Unlock a skill to enter");
}

function notifyExpeditionTraining(id) {
  const s = game.expedition;
  if (!s.race && !s.lab) s.trainingNotice = {id, until: s.seconds + 3};
}

function unlockExpeditionGrenades() {
  const s = game.expedition;
  if (!s.grenadesUnlocked) {
    notifyExpeditionTraining("throw");
    for (const player of game.players) queueExpHint(player, "grenade");
  }
  s.grenadesUnlocked = true;
}

function trainingTravelAllowed(id) {
  const s = game.expedition;
  if (dodgeTutorialPlayers().length || !expeditionTrainingAvailable(id)) return false;
  if (["north_core","north_prep","north_boss"].includes(id) && !s.openLocks.includes("dual")) return false;
  if (expeditionRoom(id)?.route === "north" && !s.finalUnlocked) return false;
  return true;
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
  const boss=createExpeditionEnemy("shotgunBoss",800,310,0,1);
  const hp=Math.ceil((game.players.length===1 ? 18 : 30)*s.scale.boss-1e-8);
  Object.assign(boss,{type:"boss",variant:"shotgun",bossId:"tutorial",hp,maxHp:hp,
    fire:2.7,fireCooldown:2.6,bossPauseTimer:0});
  game.enemies.push(boss);
}

function trainingItem() {
  const s = game.expedition;
  if (s.currentRoomId === "ladder" && !s.ownedWeapons.includes("pistol")) return {kind:"pistol",x:800,y:682};
  if (s.currentRoomId === "warden" && s.bosses.includes("tutorial") && !s.ownedWeapons.includes("shotgun")) {
    return {kind:"shotgun",x:800,y:500};
  }
}

function collectTrainingItem(p,item) {
  if (!item || Math.hypot(item.x-p.x,item.y-p.y)>58) return;
  const s = game.expedition;
  if (item.kind === "shotgun") {
    grantSharedWeapon(EXP_WEAPON_SOURCES.bossRewards.tutorial);
    s.story.shotgun = true;
    if (!s.story.tutorialDone) s.story.tutorial = Math.max(s.story.tutorial, 15);
  } else {
    grantSharedWeapon(EXP_WEAPON_SOURCES.initial);
    for (const player of game.players) {
      if (!player.expeditionLoadout.slots.some(Boolean)) player.expeditionLoadout.slots[player.expeditionLoadout.activeSlot] = EXP_WEAPON_SOURCES.initial;
    }
  }
  saveExpRun();
}

function returnFromUnderground() {
  const s = game.expedition;
  if (!s.story.tutorialDone && s.story.shotgun && s.bosses.includes("tutorial")) {
    s.story.tutorialDone = true;
    s.story.tutorial = 16;
  }
  return enterExpeditionRoom("home", "stairs");
}

function expeditionCombatLoadout(player) {
  return player.expTraining?.loadout ?? player.expeditionLoadout;
}

function toggleExpeditionTraining(player, kind) {
  if (player.expTraining) return stopExpeditionTraining(player);
  const real = player.expeditionLoadout;
  const loadout = {...createExpeditionLoadout(), owned:real.owned, slots:[...real.slots], activeSlot:real.activeSlot};
  if (!loadout.slots[loadout.activeSlot]) loadout.slots[loadout.activeSlot] = EXP_WEAPON_SOURCES.initial;
  player.expTraining = {kind, loadout, complete:false, readyAt:0};
  if (!game.enemies.some(enemy => enemy.training)) {
    const targets = kind === "shooting" ? [[650,340],[800,270],[950,340]]
      : kind === "grenade" ? [[745,390],[800,350],[855,390]] : kind === "parry" ? [[800,365]] : [];
    for (const [x,y] of targets) game.enemies.push({type:"target", training:true, trainingShooter:kind === "parry",
      x,y,radius:26,hp:Infinity,maxHp:Infinity,color:"#ffcf79"});
  }
}

function stopExpeditionTraining(player) {
  const training = player.expTraining;
  if (!training) return;
  delete player.expTraining;
  if (training.skillEffects) {
    const elapsed = game.expedition.seconds - training.skillEffects.start;
    for (const field of ["activeParryTimer","armorPulse","invulnerable"]) {
      player[field] = Math.max(0, training.skillEffects[field] - elapsed);
    }
  }
  game.bullets = game.bullets.filter(bullet => bullet.practiceOwner !== player.id);
  game.expedition.grenades = game.expedition.grenades.filter(grenade => !(grenade.training && grenade.ownerPlayerId === player.id));
  game.expedition.meleeEffects = game.expedition.meleeEffects.filter(effect => effect.practiceOwner !== player.id);
  if (!game.players.some(p => p.expTraining)) {
    game.enemies = game.enemies.filter(enemy => !enemy.training);
    if (expeditionRoom()?.training) {
      game.damageNumbers = [];
      game.particles = [];
    }
  }
  for (const field of ["aimTarget","autoAimTarget","touchTarget","autoAimSelection"]) {
    if (player[field]?.training) player[field] = null;
  }
}

function updateExpeditionTraining(dt) {
  const s = game.expedition;
  const shooter = expeditionRoom()?.training === "parry" ? game.enemies.find(enemy => enemy.trainingShooter) : null;
  for (const p of game.players) {
    const practice = p.expTraining;
    if (!practice) continue;
    if (p.dead) {
      stopExpeditionTraining(p);
      continue;
    }
    const skill = practice.kind === "skill" ? p.activeSkill : null;
    if (practice.kind !== "parry" && skill !== "autoParry" && skill !== "armor") continue;
    let shot = practice.shot;
    if (!shot && (practice.nextShotAt ?? 0) <= s.seconds) {
      if (practice.kind === "parry") {
        if (!shooter || !canMoveDirect(shooter.x,shooter.y,p.x,p.y,8)) continue;
        const dx = p.x-shooter.x, dy = p.y-shooter.y;
        const distance = Math.hypot(dx,dy);
        if (distance < shooter.radius+p.radius+16) continue;
        const speed = 220;
        shot = practice.shot = {x:shooter.x, y:shooter.y, vx:dx/distance*speed, vy:dy/distance*speed,
          owner:"enemy",color:"#ff807b",radius:8,training:true,life:distance/speed+.3,source:shooter};
      } else {
        const direction = p.y >= 190 ? 1 : -1;
        shot = practice.shot = {x:p.x,y:p.y-direction*150,vx:0,vy:direction*180,owner:"enemy",
          color:"#ff807b",radius:8,training:true,life:1.15};
      }
    }
    if (!shot) continue;
    shot.life -= dt;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    const distance = Math.hypot(shot.x-p.x, shot.y-p.y);
    if (shot.owner === "enemy" && skill === "armor" && p.armorPulse > 0 && distance <= armorRadius(p)) {
      shot.life = 0;
    } else if (shot.owner === "enemy" && distance <= p.radius + 17) {
      if (p.parryTimer > 0 || (skill === "autoParry" && p.activeParryTimer > 0)) {
        reflectBullet(shot,p);
        practice.complete = true;
        shot.life = .28;
      } else shot.life = 0;
    }
    if (shot.life <= 0) {
      practice.shot = null;
      practice.nextShotAt = s.seconds + .45;
    }
  }
}

function travelExpRoom(id) {
  const s = game.expedition, room = expeditionRoom(id);
  if (!room || !s?.roomStates[id]?.visited || s.combatLocked || expAtlas?.owner !== 1) return false;
  const entry = (id === "hub" || id === "home") ? "warp" : s.roomStates[id].entryId || Object.keys(room.entries)[0];
  if (!trainingTravelAllowed(id)) return false;
  if(!s.race&&hiddenEncounter(id)&&!s.story.duelAccepted){
    closeExpMap();fieldPrompt({roomId:id,entryId:entry},finishExpTravel);return false;
  }
  return finishExpTravel(id, entry);
}


// Both choices use the existing pause input routing and held-button suppression.
function bossLoot(id){
  return EXP_WEAPON_SOURCES.bossRewards[id] || game.expedition.rewards.bosses[id];
}
function hiddenEncounter(id){
  if (id !== "warden") return false;
  const s=game.expedition;
  // The existing arena needs to grant the first WARDEN reward before queuing REVENANT.
  if (!s.ownedWeapons.includes(EXP_WEAPON_SOURCES.bossRewards.tutorial)) return false;
  return s.rematch==="hidden" || (s.story.complete && s.story.hiddenUnlocked && !s.story.hiddenDefeated);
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
      s.grenades=[];s.meleeEffects=[];game.bullets=[];game.particles=[];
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
  const sites = expeditionRoom()?.sites;
  if (p.expTraining) return sites?.find(site => site.kind === "training");
  return sites?.find(site => site.position && site.kind !== "warp" && (site.kind !== "training" || !game.expedition.race) && !expTaken(site)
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
  if (site.kind === "training") return toggleExpeditionTraining(p, expeditionRoom().training);
  if(site.kind==="rematch")return chooseRematch(p,site);
  if (site.to) {
    if (dodgeTutorialPlayers().length) return;
    if (p.id===1) {
      if (site.id === "return-home") return returnFromUnderground();
      enterExpeditionRoom(site.to,site.entry);
    }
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
  if (s.combatLocked || s.victory) return false;
  const sites = expeditionRoom().sites || [];
  for (const p of game.players) {
    if (p.dead) continue;
    collectTrainingItem(p,trainingItem());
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
  if (r.grenade) unlockExpeditionGrenades();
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
  if (action === "reload") beginExpeditionReload(player);
  else if (action === "grenade") useExpeditionGrenade(player);
  else if (action === "weaponPrev" || action === "weaponNext") switchExpeditionWeapon(player, action === "weaponPrev" ? 0 : 1);
  else if (action === "weapon") switchExpeditionWeapon(player, 1 - expeditionCombatLoadout(player).activeSlot);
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
      const enemy = createExpeditionEnemy(type, position.x, position.y, difficulty, waveScale, stage);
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
  if (!expeditionTrainingAvailable(roomId)) {
    if (!restoring) return false;
    roomId = "fork";
    entryId = "south";
  }
  const room = expeditionRoom(roomId);
  if (!room || !game.expedition || !Object.hasOwn(room.entries, entryId)) return false;
  // A continuous walk through a door keeps its stick; menu, load and retry still reset it.
  resetExpeditionTouchInput(!restoring && mobileTouchInputActive());
  const s = game.expedition;
  if (roomId !== s.currentRoomId && s.actionHintQueue) s.actionHintQueue.length = 0;
  for (const player of game.players) {
    stopExpeditionTraining(player);
  }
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
  if (room.kind === "boss" && !s.confirmedBosses.includes(room.route)) s.confirmedBosses.push(room.route);
  if (room.route) assignExpeditionTier(room.route);
  obstacles = room.labWalls || room.walls || room.solids || room.terrain;
  walkabilityCache.clear();
  game.players.forEach((player, index) => Object.assign(player, safeExpeditionEntry(room, entryId, index)));
  game.expedition.transitionLock = 0.36;
  // Cleared records route progress. Only the current visit controls the doors.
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
  if (room.id === "warden" && !hiddenEncounter(roomId) && !s.bosses.includes("tutorial")
    && (!s.story.tutorialDone || repeatWarden(s) || !s.ownedWeapons.includes("shotgun"))) spawnWarden();
  game.expedition.combatLocked = game.enemies.some(e=>e.type!=="target")
    || (!s.safeVisit && !roomState.swept && !!roomState.survivors);
  if(s.combatLocked)markCombatSupplies(s,restoring);
  else s.combatSupplies=null;
  recordExpeditionEncounters(game.enemies,s.bosses);
  // Commit the transition (including first discovery), before the first combat tick.
  if (!s.lab) saveExpRun();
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
    if (room.id === "hub" && player.id === 1 && contact === "north"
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
