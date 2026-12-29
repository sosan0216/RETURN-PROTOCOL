"use strict";

// Local storage, player presets, checkpoints, Expedition slots and time attack records.

const CAMPAIGN_SAVE_KEY = "return-protocol.campaign-checkpoint";
const ENDLESS_SAVE_KEY = "return-protocol.endless-checkpoint";
const PLAYER_NAME_STORAGE_KEY = "return-protocol.player-name";
const PLAYER_PRESETS_STORAGE_KEY = "return-protocol.player-presets.v1";
const RANKINGS_STORAGE_KEY = "return-protocol.local-rankings.v1";
const RANKING_LIMIT_PER_MODE = 50;
const LANGUAGE_STORAGE_KEY = "return-protocol.language.v1";
const CHECKPOINT_SAVE_VERSION = 1;

function normalizePlayerName(value) {
  const cleaned = String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(cleaned).slice(0, 16).join("") || "プレイヤー";
}

function normalizeLanguage(value) {
  return value === "en" ? "en" : "ja";
}

function loadLanguagePreference(storage = localStorage) {
  try { return normalizeLanguage(storage.getItem(LANGUAGE_STORAGE_KEY)); }
  catch { return "ja"; }
}

function saveLanguagePreference(value, storage = localStorage) {
  const language = normalizeLanguage(value);
  try { storage.setItem(LANGUAGE_STORAGE_KEY, language); } catch {}
  return language;
}

function copyKeyBindings(source = keyBindings) {
  return JSON.parse(JSON.stringify(source));
}

const AUTO_AIM_MODES_KEY = "returnProtocol.autoAimModes";

function cleanAutoAimModes(saved) {
  return Object.fromEntries(["keyboard", "gamepad"].map(device => [device,
    [0, 1].map(i => saved?.[device]?.[i] === "toggle" ? "toggle" : "hold")]));
}

function loadAutoAimModes() {
  try { return cleanAutoAimModes(JSON.parse(localStorage.getItem(AUTO_AIM_MODES_KEY))); }
  catch { return cleanAutoAimModes(); }
}

function saveAutoAimModes() {
  try { localStorage.setItem(AUTO_AIM_MODES_KEY, JSON.stringify(autoAimModes)); } catch {}
}

function cleanPlayerPreset(value) {
  const cleaned = {
    autoAimModes: cleanAutoAimModes(value?.autoAimModes),
    expedition: cleanExpBindings(value?.expedition),
    keyBindings: copyKeyBindings(DEFAULT_KEY_BINDINGS),
    gamepadBindings: JSON.parse(JSON.stringify(DEFAULT_GAMEPAD_BINDINGS)),
    controlTypes: { p1: "keyboard", p2: "keyboard" },
    touchLayout: JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT))
  };
  if (!value || typeof value !== "object") return cleaned;
  if (["keyboard", "gamepad", "touch"].includes(value.controlTypes?.p1)) {
    cleaned.controlTypes.p1 = value.controlTypes.p1;
  }
  if (["keyboard", "gamepad"].includes(value.controlTypes?.p2)) {
    cleaned.controlTypes.p2 = value.controlTypes.p2;
  }
  for (const playerKey of ["p1", "p2"]) {
    for (const action of KEY_ACTIONS) {
      const code = value.keyBindings?.[playerKey]?.[action.id];
      if (typeof code === "string" && code.length > 0 && code.length <= 40) {
        cleaned.keyBindings[playerKey][action.id] = code;
      }
    }
    for (const action of GAMEPAD_ACTIONS) {
      const button = value.gamepadBindings?.[playerKey]?.[action.id];
      if (Number.isSafeInteger(button) && button >= 0 && button <= 31) {
        cleaned.gamepadBindings[playerKey][action.id] = button;
      }
    }
  }
  const oldKeys = value.keyBindings?.p1;
  cleaned.keyBindings.p1.legacyMouse = !!oldKeys && (oldKeys.legacyMouse ?? oldKeys.fire !== "Mouse0") === true;
  const oldTouch = value.touchLayout;
  cleaned.touchLayout.legacyPlacement = !!oldTouch && (oldTouch.legacyPlacement ?? !oldTouch.map) === true;
  for (const [key, fallback] of Object.entries(DEFAULT_TOUCH_LAYOUT).filter(([, position]) => typeof position === "object")) {
    const position = value.touchLayout?.[key];
    if (Number.isFinite(position?.x) && Number.isFinite(position?.y)) {
      cleaned.touchLayout[key] = {
        x: clamp(position.x, 0, 1),
        y: clamp(position.y, 0, 1)
      };
    } else {
      cleaned.touchLayout[key] = { ...fallback };
    }
    cleaned.touchLayout[key].size = touchSizePercent(Number.isFinite(position?.size) ? position : fallback);
  }
  cleaned.touchLayout.fire.showButton=value.touchLayout?.fire?.showButton===true;
  cleaned.touchLayout.fire.standardFire=layoutUsesStandardFire(value.touchLayout?.fire);
  return cleaned;
}

function loadPlayerPresets() {
  try {
    const saved = JSON.parse(localStorage.getItem(PLAYER_PRESETS_STORAGE_KEY) || "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return Object.create(null);
    return Object.assign(Object.create(null), Object.fromEntries(Object.entries(saved).slice(0, 100).map(([name, value]) => [
      normalizePlayerName(name), cleanPlayerPreset(value)
    ])));
  } catch {
    return Object.create(null);
  }
}

function persistPlayerPresets() {
  try {
    localStorage.setItem(PLAYER_PRESETS_STORAGE_KEY, JSON.stringify(playerPresets));
    return true;
  } catch {
    playerPresetStatus.textContent = "保存容量が足りず、プリセットを保存できませんでした。";
    keyConfigStatus.textContent = "保存容量が足りず、プリセットを保存できませんでした。";
    return false;
  }
}

function currentPreset(expedition = expBindings, aimModes = autoAimModes) {
  return copyKeyBindings({ keyBindings, gamepadBindings, touchLayout,
    controlTypes: normalDevices, expedition, autoAimModes: aimModes });
}

function updateActivePlayerPreset() {
  if (!activePresetName || !Object.hasOwn(playerPresets, activePresetName)) return;
  playerPresets[activePresetName] = currentPreset();
  persistPlayerPresets();
}

function saveCurrentPlayerPreset() {
  const name = getPlayerDisplayName();
  playerPresets[name] = currentPreset();
  activePresetName = name;
  if (!persistPlayerPresets()) return;
  refreshPlayerPresetOptions(name);
  playerPresetStatus.textContent = `「${name}」の操作方法、キー、コントローラー、スマホ配置を保存しました。`;
  keyConfigStatus.textContent = `「${name}」のキーとスマホ配置を保存しました。`;
  gamepadConfigStatus.textContent = `「${name}」のコントローラー設定を含むプリセットを保存しました。`;
  touchConfigStatus.textContent = `「${name}」のキーとスマホ配置を保存しました。`;
}

function loadPlayerPreset(name) {
  const preset = playerPresets[name];
  if (!preset) return false;
  const clean = cleanPlayerPreset(preset);
  keyBindings = clean.keyBindings;
  gamepadBindings = clean.gamepadBindings;
  autoAimModes = clean.autoAimModes;
  touchLayout = clean.touchLayout;
  normalDevices = clean.controlTypes;
  expBindings = clean.expedition;
  showModeDevices();
  updateModeOptions();
  activePresetName = name;
  playerNameInput.value = name;
  syncTitlePlayerBadge();
  try { localStorage.setItem(PLAYER_NAME_STORAGE_KEY, name); } catch {}
  refreshPlayerPresetOptions(name);
  renderKeyConfig();
  renderGamepadConfig();
  renderTouchPreview();
  applyMobileTouchLayout();
  keyConfigStatus.textContent = `「${name}」のキーとスマホ配置を読み込みました。`;
  gamepadConfigStatus.textContent = `「${name}」のコントローラー設定を読み込みました。`;
  touchConfigStatus.textContent = `「${name}」のキーとスマホ配置を読み込みました。`;
  playerPresetStatus.textContent = `「${name}」の操作方法、キー、コントローラー、スマホ配置を呼び出しました。`;
  return true;
}

function rankEntryOrder(a, b) {
  return b.score - a.score
    || (b.wave ?? -1) - (a.wave ?? -1)
    || a.deaths - b.deaths
    || a.completedAt.localeCompare(b.completedAt);
}

function isValidRankingEntry(entry) {
  return !!entry && entry.schemaVersion === 1
    && typeof entry.id === "string"
    && (entry.playerName === undefined || typeof entry.playerName === "string")
    && Object.prototype.hasOwnProperty.call(RANKING_MODE_LABELS, entry.mode)
    && Number.isSafeInteger(entry.score) && entry.score >= 0
    && (entry.wave === null || Number.isSafeInteger(entry.wave) && entry.wave >= 0)
    && Number.isSafeInteger(entry.deaths) && entry.deaths >= 0
    && typeof entry.completedAt === "string" && Number.isFinite(Date.parse(entry.completedAt))
    && Array.isArray(entry.players) && entry.players.length > 0 && entry.players.length <= 2
    && entry.players.every((player) => player && [1, 2].includes(player.id)
      && player.upgrades && typeof player.upgrades === "object");
}

function loadRankingEntries(mode) {
  try {
    const saved = JSON.parse(localStorage.getItem(RANKINGS_STORAGE_KEY) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((entry) => isValidRankingEntry(entry) && entry.mode === mode)
      .sort(rankEntryOrder).slice(0, RANKING_LIMIT_PER_MODE);
  } catch {
    return [];
  }
}

function loadAllRankingEntries() {
  try {
    const saved = JSON.parse(localStorage.getItem(RANKINGS_STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter(isValidRankingEntry) : [];
  } catch {
    return [];
  }
}

function submitRankingResult(result) {
  try {
    const saved = JSON.parse(localStorage.getItem(RANKINGS_STORAGE_KEY) || "[]");
    const allEntries = Array.isArray(saved) ? saved.filter((entry) =>
      isValidRankingEntry(entry)
    ) : [];
    const modeEntries = [...allEntries.filter((entry) => entry.mode === result.mode), result]
      .sort(rankEntryOrder).slice(0, RANKING_LIMIT_PER_MODE);
    const otherModes = allEntries.filter((entry) => entry.mode !== result.mode);
    localStorage.setItem(RANKINGS_STORAGE_KEY, JSON.stringify([...otherModes, ...modeEntries]));
    return true;
  } catch {
    return false;
  }
}

function snapshotRunPlayer(player) {
  return {
    id: player.id,
    upgrades: Object.fromEntries(Object.keys(UPGRADE_ITEMS).map((itemId) => [
      itemId, Number.isSafeInteger(player.upgrades[itemId]) ? player.upgrades[itemId] : 0
    ])),
    passiveSkill: player.passiveSkill,
    activeSkill: player.activeSkill
  };
}

function recordFinishedRun() {
  if (game.expedition?.lab || game.rankingResultRecorded
    || !Object.prototype.hasOwnProperty.call(RANKING_MODE_LABELS, game.mode)) return;
  game.rankingResultRecorded = true;
  const result = {
    schemaVersion: 1,
    id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    mode: game.mode,
    playerName: getPlayerDisplayName(),
    score: Math.max(0, Math.floor(game.score)),
    wave: ["duel", "range"].includes(game.mode) ? null : game.wave,
    deaths: game.deaths,
    completedAt: new Date().toISOString(),
    players: game.players.map(snapshotRunPlayer)
  };
  if (!submitRankingResult(result)) {
    rankingStatus.textContent = "保存容量が足りず、今回の記録を保存できませんでした。";
  }
}

function raceRows(count,version=RACE_RULE_VERSION){
  let rows=[];
  try{
    const stored=JSON.parse(localStorage.getItem(bestKey(count,version)+".history")||"[]");
    if(Array.isArray(stored))rows=stored;
  }catch{}
  // Include the pre-leaderboard PB once, even before another run is completed.
  const best=bestRace(count,version);
  if(best&&!rows.some(r=>r?.date===best.date&&r.ms===best.ms))rows.push(best);
  return rows.filter(r=>r?.count===count&&(r.ruleVersion??LEGACY_RACE_RULE_VERSION)===version&&Number.isSafeInteger(r.ms)&&r.ms>=0
    &&Array.isArray(r.names)&&r.names.every(n=>typeof n==="string")&&Array.isArray(r.splits)
    &&r.splits.every(x=>x&&Number.isSafeInteger(x.ms)&&typeof x.id==="string")
    &&Number.isFinite(Date.parse(r.date)));
}
function fastestRuns(rows){
  return rows.sort((a,b)=>a.ms-b.ms||a.deaths-b.deaths||Date.parse(a.date)-Date.parse(b.date))
    .slice(0,RANKING_LIMIT_PER_MODE);
}

function checkpointStorageKey(mode) {
  if (mode === "campaign") return CAMPAIGN_SAVE_KEY;
  if (mode === "endless") return ENDLESS_SAVE_KEY;
  return null;
}

function isValidCheckpoint(save, mode) {
  const validWave = Number.isSafeInteger(save?.wave)
    && (mode === "endless" && save.wave === 0 || save.wave >= 3 && save.wave % 3 === 0);
  if (!save || save.version !== CHECKPOINT_SAVE_VERSION || save.mode !== mode
    || !validWave
    || !Number.isSafeInteger(save.score) || save.score < 0 || !Array.isArray(save.players)
    || save.deaths !== undefined && (!Number.isSafeInteger(save.deaths) || save.deaths < 0)
    || save.players.length < 1 || save.players.length > 2
    || mode === "endless" && save.endlessDeaths !== undefined
      && (!Number.isSafeInteger(save.endlessDeaths) || save.endlessDeaths < 0 || save.endlessDeaths > 2)) return false;
  const playerIds = new Set();
  for (const player of save.players) {
    if (!player || ![1, 2].includes(player.id) || playerIds.has(player.id)
      || !["keyboard", "gamepad", "touch"].includes(player.controlType)
      || player.controlType === "touch" && player.id !== 1
      || !(player.gamepadSlot === null || Number.isSafeInteger(player.gamepadSlot) && player.gamepadSlot >= 0)
      || !Number.isSafeInteger(player.healCharges) || player.healCharges < 0 || player.healCharges > 2
      || !Number.isSafeInteger(player.shields) || player.shields < 0
      || !Number.isSafeInteger(player.coins) || player.coins < 0
      || !player.upgrades || typeof player.upgrades !== "object"
      || !player.shopPurchases || typeof player.shopPurchases !== "object"
      || Array.isArray(player.shopPurchases)
      || !(player.passiveSkill === null || Object.prototype.hasOwnProperty.call(PASSIVE_SKILLS, player.passiveSkill))
      || !(player.activeSkill === null || Object.prototype.hasOwnProperty.call(ACTIVE_SKILLS, player.activeSkill))) return false;
    if (!Object.keys(UPGRADE_ITEMS).every((key) =>
      Number.isSafeInteger(player.upgrades[key]) && player.upgrades[key] >= 0
    )) return false;
    if (!Object.values(player.shopPurchases).every((count) =>
      Number.isSafeInteger(count) && count >= 0
    )) return false;
    playerIds.add(player.id);
  }
  return playerIds.has(1);
}

function readCheckpoint(mode) {
  const key = checkpointStorageKey(mode);
  if (!key) return null;
  checkpointSaveIssue = "";
  try {
    const serialized = localStorage.getItem(key);
    if (!serialized) return null;
    const save = JSON.parse(serialized);
    if (!isValidCheckpoint(save, mode)) {
      checkpointSaveIssue = `${checkpointModeName(mode)}のセーブデータが破損しているため、読み込めません。`;
      return null;
    }
    return save;
  } catch (error) {
    checkpointSaveIssue = `${checkpointModeName(mode)}のセーブデータを読み込めません: ${error.message}`;
    return null;
  }
}

const TITLE_MODE_KEY = "rp.title.mode";

function saveCheckpoint() {
  checkpointState = {
    version: CHECKPOINT_SAVE_VERSION,
    mode: game.mode,
    wave: game.wave,
    score: game.score,
    deaths: game.deaths,
    endlessDeaths: game.mode === "endless" ? game.endlessDeaths : 0,
    players: game.players.map((player) => ({
      id: player.id,
      controlType: player.controlType,
      gamepadSlot: player.gamepadSlot,
      healCharges: player.healCharges,
      shields: player.shields,
      coins: player.coins,
      upgrades: { ...player.upgrades },
      shopPurchases: { ...player.shopPurchases },
      passiveSkill: player.passiveSkill,
      activeSkill: player.activeSkill
    }))
  };
  const key = checkpointStorageKey(game.mode);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(checkpointState));
  } catch (error) {
    checkpointSaveIssue = `${checkpointModeName(game.mode)}のチェックポイントを保存できません: ${error.message}`;
    setCheckpointSaveStatus(checkpointSaveIssue);
    if (game.state === "shop" && !shopMessage.textContent.includes(checkpointSaveIssue)) {
      shopMessage.textContent += ` ${checkpointSaveIssue}`;
    }
    return;
  }
  checkpointSaveIssue = "";
  updateCheckpointStartOptions();
  const nextWaveStatus = game.mode === "endless"
    ? `LOOP ${endlessLoopForWave(game.wave + 1)} / WAVE ${endlessWaveInCycle(game.wave + 1)}`
    : game.wave >= MAX_WAVE ? "クリア結果" : `WAVE ${game.wave + 1}`;
  setCheckpointSaveStatus(`チェックポイントを自動保存しました。${nextWaveStatus}から再開できます。`);
  const savedMessage = "チェックポイントを自動保存しました。";
  if (game.state === "shop" && !shopMessage.textContent.includes(savedMessage)) {
    shopMessage.textContent += ` ${savedMessage}`;
  }
}

function saveEndlessDeathCount() {
  if (game.mode !== "endless" || !checkpointState) return;
  checkpointState.endlessDeaths = game.endlessDeaths;
  checkpointState.deaths = game.deaths;
  try {
    localStorage.setItem(checkpointStorageKey("endless"), JSON.stringify(checkpointState));
  } catch (error) {
    checkpointSaveIssue = `エンドレスの復活回数を保存できません: ${error.message}`;
    setCheckpointSaveStatus(checkpointSaveIssue);
  }
}

function saveCampaignDeathCount() {
  if (game.mode !== "campaign" || !checkpointState) return;
  checkpointState.deaths = game.deaths;
  try {
    localStorage.setItem(checkpointStorageKey("campaign"), JSON.stringify(checkpointState));
  } catch (error) {
    checkpointSaveIssue = `繧ｭ繝｣繝ｳ繝壹・繝ｳ縺ｮ豁ｻ莠｡蝗樊焚繧剃ｿ晏ｭ倥〒縺阪∪縺帙ｓ: ${error.message}`;
    setCheckpointSaveStatus(checkpointSaveIssue);
  }
}
function raceClock(ms){
  const pad=n=>String(Math.floor(n)).padStart(2,"0");
  return [pad(ms/3600000),pad(ms/60000%60),pad(ms/1000%60)].join(":")+"."+String(Math.floor(ms%1000)).padStart(3,"0");
}
function raceTime(r){return r.finish??Math.floor(performance.now()-r.start)}
const LEGACY_RACE_RULE_VERSION = 1;
const RACE_RULE_VERSION = 9;
function bestKey(count,version=RACE_RULE_VERSION){
  const prefix = EXP_SAVE_KEY+".best";
  return prefix+(version===LEGACY_RACE_RULE_VERSION?"":".v"+version)+"."+count;
}
function bestRace(count,version=RACE_RULE_VERSION){
  try{
    const record=JSON.parse(localStorage.getItem(bestKey(count,version)));
    if(record?.count===count&&(record.ruleVersion??LEGACY_RACE_RULE_VERSION)===version
      &&Number.isSafeInteger(record.ms)&&record.ms>=0)return record;
  }catch{}
}
function recordSplit(s,id){
  const r=s.race;
  if(s.lab||!r||r.finish!=null||![...EXP_REGIONS,"north"].includes(id))return;
  const ms=raceTime(r);
  r.splits.push({id,ms});
  if(id!=="north")return;
  r.finish=ms;
  if(r.invalid)return;
  const count=game.players.length,version=r.ruleVersion,previous=bestRace(count,version);
  if(previous)r.diff=ms-previous.ms;
  const record={ms,count,ruleVersion:version,date:new Date().toISOString(),names:game.players.map(p=>p.expName),
    order:r.splits.map(split=>split.id),splits:r.splits,deaths:s.run.deaths};
  try{
    const history=fastestRuns([...raceRows(count,version),record]);
    localStorage.setItem(bestKey(count,version)+".history",JSON.stringify(history));
  }catch{r.error=true}
  if(previous&&r.diff>=0)return;
  try{localStorage.setItem(bestKey(count,version),JSON.stringify(record));r.best=true}catch{r.error=true}
}

// Only durable fields cross the checkpoint boundary. Never serialize live entities.
const EXP_SAVE_KEY = "returnProtocol.expedition";
const EXP_SAVE_VERSION = 11;
// Preserve the original AUTO and MANUAL keys. Slot identity belongs to the
// storage location, not the snapshot (including imported legacy saves).
const expSlotKeys = [EXP_SAVE_KEY, ...[1,2,3].map(i => EXP_SAVE_KEY + ".manual." + i),
  EXP_SAVE_KEY+".auto.2",EXP_SAVE_KEY+".auto.3"];
const autoSlots=[0,4,5];
const autoFor=slot=>autoSlots.includes(slot)?slot:autoSlots[slot-1];
const slotLabel=slot=>autoSlots.includes(slot)?"AUTO 0"+(autoSlots.indexOf(slot)+1):"MANUAL 0"+slot;
function latestAuto(){
  return autoSlots.map(slot=>readExpRun(slot)).filter(r=>r.data)
    .sort((a,b)=>b.data.savedAt-a.data.savedAt)[0] || readExpRun(0);
}
const expMigrations = {
  10(data) {
    for (const visit of Object.values(data.shared.roomStates)) {
      if (visit.survivors) visit.legacyLineup = visit.regional ? "regional" : "checkpoint";
      delete visit.regional;
    }
    return {...data,version:11};
  },
  9(data){data.shared.run={base:"normal",loop:0,deaths:0};return {...data,version:10}},
  8(data){
    const s=data.shared;
    // Preserve passage for parties already beyond the old junction.
    if(["north_core","north_prep","north_boss"].some(id=>s.roomStates[id]?.visited)){
      s.fieldKeys.push("armor","power");s.openLocks.push("dual");
    }
    for(const [id,entry] of Object.entries({north_cache:"east",north_grid:"south",north_core:"south"})){
      const v=s.roomStates[id];
      if(v?.entryId)v.entryId=entry;
      if(s.currentRoomId===id)s.entryId=entry;
      if(s.retreat?.roomId===id)s.retreat.entryId=entry;
    }
    return {...data,version:9};
  },
  7(data){
    const s=data.shared;
    // Development victories granted the weapon immediately.
    for(const id of EXP_REGIONS)if(s.bosses.includes(id)&&!s.chests.includes("boss-"+id))s.chests.push("boss-"+id);
    return {...data,version:8};
  },
  6(data) {
    const s=data.shared;
    for (const r of FIELD_ROOMS) s.roomStates[r.id] ??= {visited:false,cleared:false};
    // Reconcile north access from the recorded victories when the run loads.
    s.fieldKeys=[];s.openLocks=s.chests.includes("sample-smg")?["works"]:[];
    s.confirmedBosses=[];
    return {...data,version:7};
  },
  5(data) {
    // Keep every previously owned weapon, including a partner's stored inventory.
    const shared=data.shared;
    const weapons=new Set();
    for (const {loadout:l} of data.players) {
      if (!Array.isArray(l.owned) || new Set(l.owned).size!==l.owned.length) throw Error("Invalid weapon list");
      for (const id of l.owned) {
        if (!EXPEDITION_WEAPON_IDS.includes(id)) throw Error("Unknown weapon");
        weapons.add(id);
      }
    }
    shared.ownedWeapons=[...weapons];
    for (const {loadout:l,progress} of data.players) {
      for (const id of weapons) {
        if (!l.owned.includes(id) && id!=="sword")
          l.ammo[id]=expeditionWeapon({expeditionProgress:progress},id,shared.weaponUpgrades).magazine;
      }
      delete l.owned;
    }
    return {...data,version:6};
  },
  4(data) {
    // Merge per stat, including a saved partner who is currently absent.
    const shared = data.shared.weaponUpgrades = {};
    for (const {loadout} of data.players) {
      if (!validWeaponLevels(loadout.upgrades)) throw Error("Invalid weapon levels");
      for (const [id,stats] of Object.entries(loadout.upgrades)) {
        if (!loadout.owned.includes(id)) throw Error("Unknown weapon");
        const levels = shared[id] ??= {};
        for (const [stat,level] of Object.entries(stats)) levels[stat] = Math.max(levels[stat] || 0,level);
      }
      delete loadout.upgrades;
    }
    return {...data,version:5};
  },
  3(data) {
    data.shared.roomStates.home={visited:false,cleared:false};
    return {...data,version:4};
  },
  2(data) {
    for (const room of UNDERGROUND) data.shared.roomStates[room.id] = {visited:false,cleared:false};
    Object.assign(data.shared.story,{tutorial:16, lessons:[13,13], tutorialDone:true, gate:true, shotgun:false, legacy:true});
    return {...data,version:3};
  },
  1(data) {
    // Legacy test cache awarded the SMG in the east. Migration never rolls new loot.
    const s = data.shared;
    s.rewards = assignExpRewards(false);
    s.initialCount = data.count;
    delete s.warps;
    if (s.currentRoomId === "north_gate" && s.entryId === "warp") s.entryId = "south";
    return { ...data, version: 2, savedAt: null };
  }
};
const expSharedFields = ["combatSupplies","run","fieldKeys","openLocks","confirmedBosses","grenadesUnlocked","wallet", "ownedWeapons", "weaponUpgrades", "routeOrder", "routeTiers", "finalUnlocked", "roomStates",
  "initialCount", "rewards", "currentRoomId", "entryId", "retreat", "safeVisit", "bosses", "chests", "pickups", "story", "seconds", "cards"];
const expSaveError = () => expText("保存できません。ブラウザーの設定・空き容量を確認してください。", "Cannot save. Check storage permissions and space.");

function expSnapshot() {
  const s = game.expedition;
  const shared = Object.fromEntries(expSharedFields.map(k => [k, s[k]]));
  if (game.state === "lost") {
    const { roomId, entryId } = expRespawnPoint();
    Object.assign(shared, { currentRoomId: roomId, entryId, safeVisit: true, retreat: null });
  }
  return { version: EXP_SAVE_VERSION, count: game.players.length, savedAt: Date.now(),
    shared,
    players: game.players.map(p => {
      const { slots, activeSlot, ammo, grenades } = p.expeditionLoadout;
      // A wipe still respawns with the existing recovery rules.
      const hp = !s.race && game.state !== "lost" ? (p.dead ? 0 : Math.max(0, p.hp)) : undefined;
      return { id: p.id, name: p.expName, progress: p.expeditionProgress, healCharges: p.healCharges, hp,
        loadout: { slots, activeSlot, ammo, grenades }, skillCharge: expeditionCards.skillChargeSnapshot(p) };
    }).concat(s.absentPartner ? [s.absentPartner] : []) };
}

function saveExpRun() {
  if (!game.expedition || game.mode !== "expedition") return false;
  if(game.expedition.race||game.expedition.lab||game.expedition.testGrants)return false;
  game.expedition.saveFailed = !writeExpSlot(game.expedition.autoSlot);
  return !game.expedition.saveFailed;
}

function writeExpSlot(slot) {
  if (!expSlotKeys[slot] || !game.expedition || game.expedition.race || game.expedition.lab || game.expedition.testGrants
    || (!autoSlots.includes(slot) && game.expedition.combatLocked)) return false;
  try {
    localStorage.setItem(expSlotKeys[slot], JSON.stringify(expSnapshot()));
    return true;
  } catch { return false; }
}

function validWeaponLevels(levels) {
  const record = v => v && typeof v === "object" && !Array.isArray(v);
  return record(levels) && Object.entries(levels).every(([id,stats]) =>
    Object.hasOwn(EXP_MOD_PRICES,id) && record(stats) && Object.entries(stats).every(([stat,n]) =>
      Object.hasOwn(EXP_MOD_PRICES[id],stat) && Number.isSafeInteger(n) && n>=0 && n<=EXP_MOD_PRICES[id][stat].length));
}

function validExpSave(data) {
  const n = v => Number.isSafeInteger(v) && v >= 0;
  const flag = v => typeof v === "boolean";
  const ids = a => Array.isArray(a) && a.every(id => typeof id === "string") && new Set(a).size === a.length;
  const obj = v => v && typeof v === "object" && !Array.isArray(v);
  const s = data.shared;
  if (![1,2].includes(data.count) || !Array.isArray(data.players) || data.players.length < data.count || data.players.length > 2
    || ![1,2].includes(s.initialCount) || data.players.length < s.initialCount
    || (data.savedAt !== null && (!n(data.savedAt) || data.savedAt > 8640000000000000))
    || !Object.entries(EXP_WEAPON_SOURCES.pools).every(([group,pool]) => {
      const assigned = EXP_REGIONS.map(r => s.rewards[group][r]);
      return ids(assigned) && assigned.every(k => pool.includes(k));
    })
    || (s.combatSupplies!=null && (!Array.isArray(s.combatSupplies)||s.combatSupplies.length>2||
      !s.combatSupplies.every(v=>expeditionCards.validSupplyCount(v?.heal, "heal")
        && expeditionCards.validSupplyCount(v?.grenades, "grenade"))))
    || (s.grenadesUnlocked !== undefined && !flag(s.grenadesUnlocked))
    || !["normal","hard"].includes(s.run?.base) || !n(s.run.loop) || !n(s.run.deaths)
    || !n(s.wallet.hundredths) || !Number.isFinite(s.seconds) || s.seconds < 0 || !flag(s.finalUnlocked)
    || !ids(s.routeOrder) || s.routeOrder.length > 3 || s.routeTiers.north !== "final"
    || s.routeOrder.some(r => !["east","west","south"].includes(r))
    || ["east","west","south"].some(r => s.routeTiers[r] !== (EXP_ROUTE_TIERS[s.routeOrder.indexOf(r)] ?? null))
    || !s.roomStates[s.currentRoomId]?.visited
    || typeof s.entryId !== "string" || !Object.hasOwn(expeditionRoom(s.currentRoomId).entries, s.entryId)
    || (s.safeVisit != null && !flag(s.safeVisit))
    || (s.retreat != null && (!s.roomStates[s.retreat.roomId]?.visited
      || !Object.hasOwn(expeditionRoom(s.retreat.roomId).entries, s.retreat.entryId)))
    || ![s.fieldKeys,s.openLocks].every(list=>ids(list)&&list.every(k=>Object.hasOwn(FIELD_KEYS,k)))
    || !ids(s.confirmedBosses) || !s.confirmedBosses.every(k=>Object.hasOwn(TOWN_GUIDES,k))
    || ![s.chests,s.pickups,s.bosses].every(ids) || !n(s.story.tutorial) || !Array.isArray(s.story.lessons) || s.story.lessons.length !== 2
    || (s.story.homeStart !== undefined && !flag(s.story.homeStart))
    || (s.story.mapGuideSeen !== undefined && !flag(s.story.mapGuideSeen))
    || (s.story.spGuide !== undefined && !["pending","dodgePending","shown"].includes(s.story.spGuide))
    || (s.story.cardGuide !== undefined && (!obj(s.story.cardGuide)
      || !["pending","showing","done","off"].includes(s.story.cardGuide.town) || !flag(s.story.cardGuide.shopDone)))
    || (s.story.firstTrip !== undefined && !["explore","return","prepare","depart","done"].includes(s.story.firstTrip))
    || (s.story.orientation !== undefined && (!Array.isArray(s.story.orientation) || s.story.orientation.length!==2
      || !s.story.orientation.every(v=>["aim","assist","heal"].includes(v))))
    || !s.story.lessons.every(v => n(v) && v<=13) || !flag(s.story.gate) || !flag(s.story.tutorialDone) || !flag(s.story.shotgun)
    || ![s.story.complete,s.story.hiddenUnlocked,s.story.hiddenDefeated].every(flag)
    || !obj(s.roomStates) || EXPEDITION_ROOMS.some(r => {
      const state = s.roomStates[r.id];
      return (state.legacyLineup != null && (!["regional","checkpoint"].includes(state.legacyLineup) || !state.survivors))
        || (state.swept != null && !flag(state.swept))
        || (state.survivors != null && (!obj(state.survivors) || Object.values(state.survivors).some(list =>
          !Array.isArray(list) || list.length > 4 || list.some(stage => ![0,1].includes(stage)))))
        || (state.entryId != null && !Object.hasOwn(r.entries, state.entryId)) || !flag(state.visited) || !flag(state.cleared) || (state.cleared && !state.visited)
        || (state.visited && r.route && !s.routeTiers[r.route]);
    })) return false;
  if (!expeditionCards.validSave(s.cards) || !validWeaponLevels(s.weaponUpgrades) || !ids(s.ownedWeapons)
    || !s.ownedWeapons.every(id=>EXPEDITION_WEAPON_IDS.includes(id))
    || (!s.ownedWeapons.includes("pistol") && (s.ownedWeapons.length || s.story.lessons.some(step=>step>=3)))) return false;
  return data.players.every(({ id, name, progress: p, healCharges, loadout: l, skillCharge, hp }, i) =>
    id === i + 1 && typeof name === "string" && expeditionCards.validSupplyCount(healCharges, "heal")
    && (hp === undefined || (Number.isFinite(hp) && hp >= 0))
    && expeditionCards.validSkillCharge(skillCharge, s.cards?.loadouts[i], s.cards, i + 1)
    && (p.color===undefined || (typeof p.color==="string" && /^#[0-9a-f]{6}$/i.test(p.color)))
    && n(p.level) && p.level > 0 && n(p.xp) && p.xp < expRequired(p.level) && n(p.skillPoints)
    && ((p.unlocked === undefined && p.equipped === undefined) ||
      (ids(p.unlocked) && (p.equipped === null || p.unlocked.includes(p.equipped))
        && p.unlocked.every(k => Object.hasOwn(EXP_ACTIVES,k))))
    && (p.dodgeRequired === undefined || (p.dodgeRequired === true
      && p.skillPoints >= EXP_ACTIVES.dodge.cost && Array.isArray(p.unlocked) && !p.unlocked.includes("dodge")))
    && obj(p.skills) && Object.entries(EXP_SKILLS).every(([k,v]) =>
      (k === "grenadeDamage" && !Object.hasOwn(p.skills, k)) || (n(p.skills[k]) && p.skills[k] <= v.max))
    && Array.isArray(l.slots) && l.slots.length === 2 && l.slots.every(k => k === null || s.ownedWeapons.includes(k))
    && [0,1].includes(l.activeSlot) && expeditionCards.validSupplyCount(l.grenades, "grenade")
    && obj(l.ammo) && s.ownedWeapons.every(k => k === "sword" || (n(l.ammo[k])
      && l.ammo[k] <= expeditionWeapon({ expeditionProgress: p }, k, s.weaponUpgrades).magazine)));
}

function readExpRun(slot = 0) {
  let raw;
  try { raw = localStorage.getItem(expSlotKeys[slot]); }
  catch { return { error: expSaveError(), unavailable: true }; }
  if (raw === null) return {};
  try {
    let data = JSON.parse(raw);
    while (Number.isInteger(data.version) && data.version < EXP_SAVE_VERSION && expMigrations[data.version]) {
      const old = data.version;
      data = expMigrations[old](data);
      if (data.version !== old + 1) throw Error();
    }
    if (data.version !== EXP_SAVE_VERSION) return { exists: true, error: expText("未対応のセーブ形式", "Unsupported save version") };
    migrateExpUnderground(data.shared);
    const priorCards = data.shared.cards;
    if (priorCards !== undefined) {
      data.shared.cards = expeditionCards.restore(data.shared);
      for (const [i, p] of data.players.entries()) {
        p.skillCharge = expeditionCards.reconcileSavedSkillCharge(p.skillCharge, data.shared.cards.loadouts[i], data.shared.cards, i + 1);
      }
    }
    if (validExpSave(data)) {
      for (const { progress } of data.players) progress.skills.grenadeDamage ??= 0;
      return { exists:true, data:{...data,autoSlot:autoFor(slot)} };
    }
  } catch {}
  return { exists: true, error: expText("セーブデータが破損しています。", "Damaged save data.") };
}

function migrateExpUnderground(shared) {
  const rooms = shared.roomStates;
  const oldStart = rooms.start;
  if (oldStart?.visited) {
    rooms.ladder = {...rooms.ladder, visited:true, cleared:!!(rooms.ladder?.cleared || oldStart.cleared)};
  }
  delete rooms.start;
  const undergroundEntry = (room, entry) => Object.hasOwn(room.entries, entry) ? entry
    : room.id === "ladder" ? "surface" : Object.keys(room.entries)[0];
  for (const room of UNDERGROUND) {
    const state = rooms[room.id] ??= {visited:false, cleared:false};
    if (state.entryId != null) state.entryId = undergroundEntry(room, state.entryId);
  }
  const movePoint = point => {
    if (point.roomId === "start") {
      point.roomId = "ladder";
      point.entryId = "surface";
    }
    const room = expeditionRoom(point.roomId);
    if (room?.walls) point.entryId = undergroundEntry(room, point.entryId);
  };
  const current = {roomId:shared.currentRoomId, entryId:shared.entryId};
  movePoint(current);
  shared.currentRoomId = current.roomId;
  shared.entryId = current.entryId;
  if (shared.retreat) movePoint(shared.retreat);
}
