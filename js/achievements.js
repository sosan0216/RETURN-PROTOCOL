"use strict";

const achievements = (() => {
  const storageKey = "return-protocol.achievements.v1";
  const bronze = "bronze", silver = "silver", gold = "gold", platinum = "platinum";
  const ranks = {
    bronze: ["ブロンズ", "Bronze", "#e4a779"],
    silver: ["シルバー", "Silver", "#c1d7e7"],
    gold: ["ゴールド", "Gold", "#ffd774"],
    platinum: ["プラチナ", "Platinum", "#b0fff5"]
  };
  const regions = { east: "bastion", west: "phantom", south: "overseer" };
  const fieldChests = new Set(FIELD_ROOMS.flatMap(room =>
    room.sites.filter(site => site.kind === "chest" && site.reward).map(site => site.id)));
  const skillLevels = Object.values(EXP_SKILLS).reduce((sum, skill) => sum + skill.max, 0);
  const definitions = [
    ["tutorial", bronze, "⚑", "旅の始まり", "The Journey Begins", "初めてWARDENを撃破する", "Defeat WARDEN for the first time"],
    ["bastion", bronze, "▣", "鉄壁の崩壊", "The Iron Wall Falls", "BASTIONを撃破する", "Defeat BASTION"],
    ["phantom", bronze, "◇", "幻影を見破る者", "Through the Illusion", "PHANTOMを撃破する", "Defeat PHANTOM"],
    ["overseer", bronze, "✾", "支配の終焉", "End of Dominion", "OVERSEERを撃破する", "Defeat OVERSEER"],
    ["north-unlock", bronze, "⇧", "最後の扉", "The Final Gate", "北エリアを解放する", "Unlock the north region"],
    ["normal-clear", silver, "↶", "帰還者", "Returner", "NORMALで本編をクリアする", "Clear the main story on NORMAL"],
    ["hard-clear", gold, "⬢", "不屈の精神", "Unbroken Spirit", "HARDで本編をクリアする", "Clear the main story on HARD"],
    ["cycle-one", silver, "↻", "終わらない旅", "The Endless Journey", "NG+1をクリアする", "Clear NG+1", "cycle", 1],
    ["cycle-three", silver, "Ⅲ", "繰り返される運命", "Fate Repeats", "NG+3をクリアする", "Clear NG+3", "cycle", 3],
    ["cycle-seven", gold, "Ⅶ", "限界の先へ", "Beyond the Limit", "NG+7をクリアする", "Clear NG+7", "cycle", 7],
    ["revenant", gold, "⚔", "忘れられた伝説", "Forgotten Legend", "REVENANTを撃破する", "Defeat REVENANT", null, null, true],
    ["hidden-room", silver, "▽", "再び地下へ", "Back Underground", "解放後に隠しボス部屋に到達する", "Reach the hidden boss arena after unlocking it", null, null, true],
    ["all-rooms", silver, "▦", "完全踏破", "Complete Survey", "同じ攻略データで全{rooms}探索エリアを訪れる", "Visit all {rooms} field areas in one save", "rooms", FIELD_ROOMS.length],
    ["all-chests", silver, "▤", "トレジャーハンター", "Treasure Hunter", "同じ攻略データで探索エリアの全宝箱を開ける", "Open every field chest in one save", "chests", fieldChests.size],
    ["hard-cycle-seven", gold, "✸", "極限への挑戦", "The Ultimate Challenge", "HARDのNG+7をクリアする", "Clear NG+7 on HARD", "hardCycle", 7],
    ["first-mod", bronze, "＋", "武装開始", "Arming Up", "初めて武器を強化する", "Upgrade an Expedition weapon"],
    ["level-ten", bronze, "Ⅹ", "成長の証", "Proof of Growth", "レベル10に到達する", "Reach level 10", "level", 10],
    ["level-thirty", silver, "▲", "熟練者", "Veteran", "レベル30に到達する", "Reach level 30", "level", 30],
    ["max-skills", gold, "✦", "究極の成長", "Peak Development", "1人のプレイヤーで全スキルを最大まで強化する", "Max out every skill upgrade on one player", "skills", skillLevels],
    ["all-weapons", silver, "⋈", "完全武装", "Fully Armed", "同じ攻略データで全{weapons}種類の武器を入手する", "Obtain all {weapons} weapons in one save", "weapons", EXPEDITION_WEAPON_IDS.length],
    ["one-max-weapon", silver, "◆", "愛用の一品", "A Trusted Weapon", "いずれかの武器を最大まで強化する", "Max out any Expedition weapon", "maxWeapons", 1],
    ["wealth", silver, "◉", "大富豪", "Tycoon", "所持コインが1000枚に到達する", "Hold 1,000 coins", "coins", 1000],
    ["all-max-weapons", gold, "❖", "武器を極めし者", "Arsenal Master", "同じ攻略データで全{weapons}種類の武器を最大まで強化する", "Max out all {weapons} weapons in one save", "maxWeapons", EXPEDITION_WEAPON_IDS.length],
    ["parry-hundred", bronze, "↩", "反撃の始まり", "First Counteroffensive", "累計100回パリィする", "Parry 100 times", "parries", 100],
    ["parry-thousand", silver, "⟲", "パリィマスター", "Parry Master", "累計1000回パリィする", "Parry 1,000 times", "parries", 1000],
    ["kills-thousand", silver, "⊕", "戦闘の達人", "Combat Expert", "累計1000体の敵を撃破する", "Defeat 1,000 enemies", "kills", 1000],
    ["kills-ten-thousand", gold, "✹", "百戦錬磨", "Battle Tested", "累計10000体の敵を撃破する", "Defeat 10,000 enemies", "kills", 10000],
    ["flawless-region", gold, "◎", "完璧な戦い", "Flawless Battle", "BASTION・PHANTOM・OVERSEERのいずれかを、味方全員がノーダメージで撃破する", "Defeat BASTION, PHANTOM or OVERSEER without any player taking damage"],
    ["one-hp-boss", silver, "♡", "危機一髪", "Close Call", "生存者の残りHPが1以下の状態でボスを撃破する", "Defeat a boss with a surviving player at 1 HP or less"],
    ["coop-clear", silver, "∞", "相棒", "Partners", "2人協力でEXPEDITIONをクリアする", "Clear EXPEDITION in two-player co-op"],
    ["revive", bronze, "✚", "まだ終わっていない", "Not Over Yet", "協力プレイでインタラクトして仲間を蘇生する", "Revive a partner by interacting in co-op"],
    ["campaign-clear", silver, "⚐", "作戦完了", "Mission Complete", "{campaign}をクリアする", "Clear {campaign}"],
    ["endless-one", bronze, "Ⅰ", "終わりなき戦場", "Endless Battlefield", "{endless}の1周目をクリアする", "Clear the first loop of {endless}", "endlessLoops", 1],
    ["endless-three", gold, "≋", "永遠の戦士", "Eternal Warrior", "{endless}の3周目をクリアする", "Clear the third loop of {endless}", "endlessLoops", 3],
    ["shield-boss", bronze, "⬡", "盾こそ武器", "The Shield Is the Weapon", "{shield}で初めてボスを撃破する", "Defeat a boss in {shield}"],
    ["shield-clear", gold, "⬟", "反射の極意", "Master of Reflection", "{shield}をクリアする", "Clear {shield}"],
    ["duel-win", bronze, "⚒", "決闘者", "Duelist", "{duel}で初めて勝利する", "Win a match in {duel}"],
    ["duel-sweep", bronze, "≡", "圧倒的勝利", "Clean Sweep", "{duel}で3対0の勝利を収める", "Win 3–0 in {duel}"],
    ["range-upgrade", bronze, "⊙", "準備万端", "Ready for Anything", "{range}で初めて強化を購入する", "Buy an upgrade in {range}"],
    ["protocol", platinum, "★", "RETURN PROTOCOL", "RETURN PROTOCOL", "ほかの{others}個の実績をすべて解除する", "Unlock all other {others} achievements", "completion"],
    ["revenant-cycle-seven", gold, "✷", "伝説を超えし者", "Beyond the Legend", "NG+7以上でREVENANTを撃破する", "Defeat REVENANT in NG+7 or higher", null, null, true]
  ].map(([id, rank, icon, ja, en, conditionJa, conditionEn, metric, goal, hidden]) =>
    ({ id, rank, icon, title: [ja, en], condition: [conditionJa, conditionEn], metric, goal, hidden }));
  const byId = new Map(definitions.map(entry => [entry.id, entry]));
  const byMetric = new Map();
  for (const entry of definitions) {
    if (!entry.goal) continue;
    if (!byMetric.has(entry.metric)) byMetric.set(entry.metric, []);
    byMetric.get(entry.metric).push(entry);
  }
  const killedEnemies = new WeakSet();
  const reflectedShots = new WeakSet();
  const beamAttempts = new WeakMap();
  const dialog = document.getElementById("achievementsDialog");
  const toast = document.getElementById("achievementToast");
  const list = document.getElementById("achievementList");
  const queue = [];
  const pending = { unlocked: {}, progress: {}, counts: {} };
  let data = read();
  let saveTimer = 0;
  let retroCount = null;
  let toastTimer = 0;
  let encounter = null;
  let filter = "all";
  let expanded = null;
  let homeOpen = false;
  let opener = null;
  let padButtons = new Map();
  const heldAxes = new Set();

  function read() {
    const result = { unlocked: {}, progress: {} };
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) || "{}");
      for (const entry of definitions) {
        const timestamp = value?.unlocked?.[entry.id];
        if (Number.isFinite(timestamp) && timestamp > 0 && timestamp <= 8640000000000000) {
          result.unlocked[entry.id] = timestamp;
        }
      }
      for (const metric of byMetric.keys()) {
        const amount = value?.progress?.[metric];
        if (Number.isSafeInteger(amount) && amount >= 0) result.progress[metric] = amount;
      }
    } catch {}
    return result;
  }

  function scheduleSave() {
    if (!saveTimer) saveTimer = setTimeout(flush, 1600);
  }

  function merge(saved) {
    const unlocked = { ...saved.unlocked };
    for (const [id, time] of Object.entries(pending.unlocked)) {
      unlocked[id] = Math.min(time, unlocked[id] ?? time);
    }
    const progress = { ...saved.progress };
    for (const [metric, value] of Object.entries(pending.progress)) progress[metric] = Math.max(value, progress[metric] || 0);
    for (const [metric, amount] of Object.entries(pending.counts)) progress[metric] = (progress[metric] || 0) + amount;
    return { unlocked, progress };
  }

  function flush() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (!Object.values(pending).some(values => Object.keys(values).length)) return;
    data = merge(read());
    for (const metric of Object.keys(pending.counts)) checkMetric(metric);
    checkPlatinum();
    try {
      localStorage.setItem(storageKey, JSON.stringify(data));
      pending.unlocked = {};
      pending.progress = {};
      pending.counts = {};
      clearTimeout(saveTimer);
      saveTimer = 0;
    } catch {
      clearTimeout(saveTimer);
      saveTimer = 0;
    }
  }

  function checkPlatinum() {
    if (!data.unlocked.protocol && Object.keys(data.unlocked).length === definitions.length - 1) unlock("protocol");
  }

  function unlock(id) {
    if (!byId.has(id) || data.unlocked[id]) return;
    pending.unlocked[id] = data.unlocked[id] = Date.now();
    scheduleSave();
    if (retroCount !== null) retroCount++;
    else {
      queue.push(byId.get(id));
      showToast();
    }
    checkPlatinum();
  }

  function checkMetric(metric) {
    for (const entry of byMetric.get(metric)) {
      if (data.progress[metric] >= entry.goal) unlock(entry.id);
    }
  }

  function count(metric) {
    pending.counts[metric] = (pending.counts[metric] || 0) + 1;
    data.progress[metric] = (data.progress[metric] || 0) + 1;
    checkMetric(metric);
    scheduleSave();
  }

  function highWater(metric, value) {
    if (value <= (data.progress[metric] || 0)) return;
    pending.progress[metric] = data.progress[metric] = value;
    checkMetric(metric);
    scheduleSave();
  }

  function eligible() {
    const state = game.expedition;
    return game.mode !== "expedition" || (!EXP_DEV && !state?.lab && !state?.race?.invalid && !state?.story.achievementIneligible);
  }

  function playerProgress(progress) {
    if (!eligible()) return;
    highWater("level", progress.level);
    highWater("skills", Object.keys(EXP_SKILLS).reduce((sum, id) => sum + (progress.skills[id] || 0), 0));
  }

  function wallet(shared) {
    if (eligible()) highWater("coins", Math.floor(shared.wallet.hundredths / 100));
  }

  function weapons(shared) {
    if (eligible()) highWater("weapons", shared.ownedWeapons.length);
  }

  function mods(shared) {
    if (!eligible()) return;
    const levels = shared.weaponUpgrades;
    if (Object.values(levels).some(stats => Object.values(stats).some(level => level > 0))) unlock("first-mod");
    highWater("maxWeapons", EXPEDITION_WEAPON_IDS.filter(id =>
      Object.entries(EXP_MOD_PRICES[id]).every(([stat, prices]) => levels[id]?.[stat] >= prices.length)).length);
  }

  function chests(shared) {
    if (eligible()) highWater("chests", shared.chests.filter(id => fieldChests.has(id)).length);
  }

  function rooms(shared) {
    if (eligible()) highWater("rooms", FIELD_ROOMS.filter(room => shared.roomStates[room.id]?.visited).length);
  }

  function storyClear(run, countPlayers) {
    unlock(run.base === "hard" ? "hard-clear" : "normal-clear");
    highWater("cycle", run.loop);
    if (run.base === "hard") highWater("hardCycle", run.loop);
    if (countPlayers === 2) unlock("coop-clear");
  }

  function hiddenVictory(run) {
    unlock("hidden-room");
    unlock("revenant");
    if (run.loop >= 7) unlock("revenant-cycle-seven");
  }

  function enemyDefeated(enemy) {
    if (!eligible() || enemy.training || enemy.type === "target" || killedEnemies.has(enemy)) return;
    killedEnemies.add(enemy);
    count("kills");
    if (enemy.type !== "boss") return;
    if (game.players.some(player => !player.dead && player.hp > 0 && player.hp <= 1)) unlock("one-hp-boss");
    if (game.mode === "shield") unlock("shield-boss");
    if (game.mode !== "expedition") return;
    const id = enemy.bossId;
    const shared = game.expedition;
    if (id === "tutorial" && !shared.rematch && !shared.bosses.includes(id)) {
      unlock("tutorial");
    } else if (Object.hasOwn(regions, id)) {
      unlock(regions[id]);
      if (encounter?.enemy === enemy && !encounter.damaged) unlock("flawless-region");
    } else if (id === "north") {
      storyClear(shared.run, game.players.length);
    } else if (id === "hidden") hiddenVictory(shared.run);
  }

  function parry(projectile) {
    if (!eligible() || projectile?.training) return;
    if (projectile) {
      if (reflectedShots.has(projectile)) return;
      reflectedShots.add(projectile);
    }
    count("parries");
  }

  function startBeam(enemy) {
    beamAttempts.set(enemy, {});
  }

  function parryBeam(enemy, player) {
    const attempt = beamAttempts.get(enemy);
    if (attempt) {
      parry(attempt);
      if (game.expedition?.lab && player) expTestLab.parry(player, attempt);
    }
  }

  function bossEncounter(enemy, restoring) {
    encounter = eligible() && Object.hasOwn(regions, enemy.bossId) && !restoring
      ? { enemy, damaged: game.players.some(player => player.dead) } : null;
  }

  function markDamage() {
    if (encounter) encounter.damaged = true;
  }

  function waveClear(mode, wave) {
    if (mode === "endless") highWater("endlessLoops", Math.floor(wave / MAX_WAVE));
  }

  function modeClear(mode, loserScore) {
    if (mode === "campaign") unlock("campaign-clear");
    if (mode === "shield") unlock("shield-clear");
    if (mode === "duel") {
      unlock("duel-win");
      if (loserScore === 0) unlock("duel-sweep");
    }
  }

  function award(id) {
    if (eligible()) unlock(id);
  }

  function inspectSave(shared, players) {
    if (EXP_DEV || shared.story.achievementIneligible) return;
    if (shared.bosses.includes("tutorial")) unlock("tutorial");
    for (const [route, id] of Object.entries(regions)) {
      if (shared.bosses.includes(route)) unlock(id);
    }
    if (shared.finalUnlocked || Object.keys(regions).every(route => shared.bosses.includes(route))) unlock("north-unlock");
    // Old clears record the difficulty, but the last-loaded party size can change after the win.
    if (shared.story.complete) storyClear(shared.run, null);
    if (shared.story.hiddenDefeated || shared.bosses.includes("hidden")) hiddenVictory(shared.run);
    else if (shared.story.hiddenUnlocked && shared.story.duelAccepted) unlock("hidden-room");
    rooms(shared);
    chests(shared);
    weapons(shared);
    mods(shared);
    wallet(shared);
    for (const { progress } of players) playerProgress(progress);
  }

  function retroactive() {
    retroCount = 0;
    for (const [index] of expSlotKeys.entries()) {
      const saved = readExpRun(index).data;
      if (saved) inspectSave(saved.shared, saved.players);
    }
    if (readCheckpoint("campaign")?.wave === MAX_WAVE) unlock("campaign-clear");
    waveClear("endless", readCheckpoint("endless")?.wave || 0);
    for (const entry of loadAllRankingEntries()) {
      if (entry.mode === "endless" && entry.wave > 0) waveClear("endless", entry.wave - 1);
      if (entry.mode === "shield" && entry.wave > 3) unlock("shield-boss");
    }
    checkPlatinum();
    const restored = retroCount;
    retroCount = null;
    if (restored) {
      queue.push({ restored });
      showToast();
    }
  }

  function title(entry) {
    return expText(...entry.title);
  }

  function condition(entry) {
    const values = { rooms: FIELD_ROOMS.length, weapons: EXPEDITION_WEAPON_IDS.length, others: definitions.length - 1 };
    return expText(...entry.condition).replace(/\{(\w+)\}/g, (_, key) => values[key] ?? t("option.mode." + key));
  }

  function rankText(rank) {
    return expText(...ranks[rank]);
  }

  function showToast() {
    if (toastTimer || !queue.length) return;
    const entry = queue.shift();
    toast.replaceChildren();
    toast.dataset.rank = entry.rank || bronze;
    expElement(toast, "small", "", expText("実績解除", "Achievement unlocked"));
    if (entry.restored) {
      expElement(toast, "strong", "", expText("既存記録から " + entry.restored + " 個解除", entry.restored + " unlocked from existing records"));
    } else {
      expElement(toast, "strong", "", entry.icon + "  " + title(entry));
      expElement(toast, "small", "", rankText(entry.rank));
      playSfx("achievement");
    }
    toast.classList.add("is-visible");
    toastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
      toastTimer = setTimeout(() => {
        toast.replaceChildren();
        toastTimer = 0;
        showToast();
      }, 320);
    }, 2800);
  }

  function renderList(focusId) {
    list.replaceChildren();
    for (const entry of definitions) {
      const timestamp = data.unlocked[entry.id];
      if ((filter === "unlocked" && !timestamp) || (filter === "locked" && timestamp)) continue;
      const row = expElement(list, "article", "achievement-row");
      const open = expanded === entry.id;
      const revealed = !!timestamp || open && !entry.hidden;
      if (revealed) row.dataset.rank = entry.rank;
      const button = expButton(row, "", () => {
        expanded = open ? null : entry.id;
        renderList(entry.id);
      }, "achievement-entry");
      button.dataset.achievement = entry.id;
      button.setAttribute("aria-expanded", open);
      const icon = expElement(button, "span", "achievement-icon", revealed ? entry.icon : "🔒");
      icon.setAttribute("aria-hidden", "true");
      const description = expElement(button, "span", "achievement-copy");
      expElement(description, "strong", "", revealed ? title(entry) : "？？？");
      if (!revealed && !entry.hidden) {
        expElement(description, "small", "achievement-spoiler achievement-spoiler-mouse",
          expText("クリックしてネタバレを表示する", "Click to reveal spoilers"));
        expElement(description, "small", "achievement-spoiler achievement-spoiler-focus",
          expText("決定してネタバレを表示する", "Press confirm to reveal spoilers"));
        expElement(description, "small", "achievement-spoiler achievement-spoiler-touch",
          expText("タップしてネタバレを表示する", "Tap to reveal spoilers"));
      }
      if (revealed) expElement(description, "small", "", condition(entry));
      if (revealed) expElement(button, "small", "achievement-rank", rankText(entry.rank));
      if (open) {
        const detail = expElement(row, "div", "achievement-detail");
        if (timestamp) {
          const date = new Date(timestamp).toLocaleString(expText("ja-JP", "en-GB"));
          detail.textContent = expText("解除日時 ", "Unlocked ") + date;
        } else if (entry.hidden) {
          detail.textContent = expText("隠し実績です", "This is a hidden achievement.");
        } else {
          const total = entry.goal ?? (entry.metric === "completion" ? definitions.length - 1 : 1);
          const amount = entry.metric === "completion" ? Object.keys(data.unlocked).length : data.progress[entry.metric] || 0;
          detail.textContent = expText("進捗 ", "Progress ") + Math.min(amount, total).toLocaleString() + " / " + total.toLocaleString();
        }
      }
      if (focusId === entry.id) button.focus({ preventScroll: true });
    }
    if (!list.childElementCount) expElement(list, "p", "", expText("該当する実績はありません", "No achievements match this filter"));
    if (focusId) document.activeElement?.scrollIntoView({ block: "nearest" });
  }

  function render() {
    const total = definitions.length;
    const unlocked = Object.keys(data.unlocked).length;
    const rate = Math.floor(unlocked * 100 / total);
    document.getElementById("achievementHeading").textContent = expText("実績", "Achievements");
    document.getElementById("achievementClose").textContent = expText("戻る", "Back");
    document.getElementById("achievementTotal").textContent = expText("解除 ", "Unlocked ") + unlocked + " / " + total + " · " + rate + "%";
    const bar = document.getElementById("achievementProgress");
    bar.max = total;
    bar.value = unlocked;
    const totals = document.getElementById("achievementRanks");
    totals.replaceChildren();
    for (const rank of Object.keys(ranks)) {
      const entries = definitions.filter(entry => entry.rank === rank);
      const count = entries.filter(entry => data.unlocked[entry.id]).length;
      const label = expElement(totals, "span", "", rankText(rank) + " " + count + " / " + entries.length);
      label.dataset.rank = rank;
    }
    for (const [id, label] of Object.entries({
      all: expText("すべて", "All"), unlocked: expText("解除済み", "Unlocked"), locked: expText("未解除", "Locked")
    })) {
      const button = dialog.querySelector('[data-achievement-filter="' + id + '"]');
      button.textContent = label;
      button.setAttribute("aria-pressed", String(filter === id));
    }
    renderList();
  }

  function open(player) {
    if (dialog.open || (player ? game.state !== "playing" : game.state !== "menu")) return;
    homeOpen = !!player;
    opener = document.activeElement;
    resetExpInput();
    if (homeOpen) {
      expMenu.padOwner = player.id;
      game.state = "achievements";
      updateMobileTouchUI();
    }
    expanded = null;
    filter = "all";
    render();
    dialog.showModal();
    list.scrollTop = 0;
    document.getElementById("achievementClose").focus();
    padButtons = new Map();
    pollPads(true);
  }

  function restoreAfterClose() {
    if (!opener) return;
    const previousFocus = opener;
    opener = null;
    dialog.querySelector(".gamepad-focus")?.classList.remove("gamepad-focus");
    resetExpInput();
    if (homeOpen) {
      expMenu.held.clear();
      heldAxes.clear();
      for (const pad of getConnectedGamepads()) {
        pad.buttons.forEach((button, i) => {
          if (button.pressed || button.value > 0.2) expMenu.held.add(pad.index + "-" + i);
        });
        if (pad.axes.some(value => Math.abs(value) >= 0.16)) heldAxes.add(pad.index);
      }
      game.state = "playing";
      homeOpen = false;
      updateMobileTouchUI();
    } else {
      if (previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
      const pad = readGamepad(0, 1);
      if (pad) {
        for (const [key, pressed] of Object.entries({ up: pad.menuUp, down: pad.menuDown, left: pad.shopLeft,
          right: pad.shopRight, confirm: pad.confirm, back: pad.back })) {
          game.gamepads.set("menu-" + key + "-" + pad.index, pressed);
        }
      }
    }
  }

  function close() {
    if (!dialog.open) return;
    dialog.close();
    restoreAfterClose();
  }

  function pollPads(seed = false) {
    for (const [index, raw] of getConnectedGamepads().entries()) {
      const player = homeOpen && game.players.find(member => member.gamepadSlot === index);
      const pad = readGamepad(index, player?.id || 1);
      if (!pad) continue;
      const inputs = { back: pad.back || pad.cancel, confirm: pad.confirm,
        prev: pad.menuUp || pad.shopLeft, next: pad.menuDown || pad.shopRight };
      const previous = padButtons.get(raw.index) || {};
      padButtons.set(raw.index, inputs);
      if (seed) continue;
      const command = Object.keys(inputs).find(key => inputs[key] && !previous[key]);
      if (command === "back") return close();
      if (command === "confirm") return activateGamepadMenuSelection();
      if (command) {
        moveGamepadMenuFocus(command === "prev" ? -1 : 1);
        document.activeElement?.scrollIntoView({ block: "nearest" });
        return;
      }
    }
  }

  function suppressAxes(pad) {
    if (!heldAxes.has(pad.index)) return false;
    if (pad.axes.some(value => Math.abs(value) >= 0.16)) return true;
    heldAxes.delete(pad.index);
    return false;
  }

  function trophyRank() {
    const count = Object.keys(data.unlocked).length;
    return count === definitions.length ? platinum : count >= 20 ? gold : count >= 10 ? silver : bronze;
  }

  function drawTrophy(ctx, x, y) {
    const rank = trophyRank();
    const color = ranks[rank][2];
    ctx.save();
    ctx.translate(x,y);
    ctx.fillStyle = "#172630";
    ctx.fillRect(-27,-8,54,17);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 3;
    if (rank === platinum) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 7 + Math.sin(performance.now() / 500) * 3;
    }
    ctx.strokeRect(-21,-8,42,11);
    ctx.fillRect(-3,-25,6,17);
    ctx.beginPath();
    ctx.moveTo(-15,-47);
    ctx.lineTo(15,-47);
    ctx.quadraticCurveTo(13,-23,0,-22);
    ctx.quadraticCurveTo(-13,-23,-15,-47);
    ctx.fill();
    for (const side of [-1,1]) {
      ctx.beginPath();
      ctx.moveTo(side*14,-43);
      ctx.quadraticCurveTo(side*34,-47,side*10,-29);
      ctx.stroke();
    }
    ctx.restore();
  }

  function initialize() {
    document.getElementById("achievementOpen").addEventListener("click", () => open());
    document.getElementById("achievementClose").addEventListener("click", close);
    dialog.addEventListener("close", () => { if (!dialog.open) restoreAfterClose(); });
    dialog.addEventListener("cancel", event => { event.preventDefault(); close(); });
    dialog.addEventListener("click", event => { if (event.target === dialog) close(); });
    dialog.querySelectorAll("[data-achievement-filter]").forEach(button => button.addEventListener("click", () => {
      filter = button.dataset.achievementFilter;
      expanded = null;
      render();
      list.scrollTop = 0;
    }));
    // Leave native Tab, Space and Enter handling on the modal controls.
    dialog.addEventListener("keydown", event => {
      if (["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        moveGamepadMenuFocus(event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1);
        document.activeElement?.scrollIntoView({ block: "nearest" });
      }
      event.stopPropagation();
    });
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
    window.addEventListener("storage", event => {
      if (event.key !== storageKey) return;
      data = merge(read());
      checkPlatinum();
      if (dialog.open) render();
    });
    retroactive();
  }

  return { initialize, isOpen: () => dialog.open, open, pollPads, suppressAxes, drawTrophy,
    award, playerProgress, wallet, weapons, mods, chests, rooms, enemyDefeated, parry, startBeam, parryBeam,
    bossEncounter, markDamage, modeClear, waveClear };
})();
