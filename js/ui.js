"use strict";

// Title, settings, general dialogs, fullscreen, and ranking presentation.

function t(key, values = {}) {
  const template = TRANSLATIONS[currentLanguage]?.[key] ?? TRANSLATIONS.ja[key] ?? key;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => String(values[name] ?? ""));
}

function applyLanguage() {
  document.documentElement.lang = currentLanguage;
  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll("[data-i18n-placeholder]")) {
    element.placeholder = t(element.dataset.i18nPlaceholder);
  }
  for (const element of document.querySelectorAll("[data-i18n-aria-label]")) {
    element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
  }
  languageSelect.value = currentLanguage;
  syncTitlePlayerBadge();
  normalTouchSizeSync?.();
  updateFullscreenButton();
  if (game.mode === "expedition" && game.state === "lost" && !game.expedition?.race) renderExpeditionDefeatHint();
}

function initializeLanguage() {
  currentLanguage = loadLanguagePreference();
  applyLanguage();
}

function getPlayerDisplayName() {
  const name = normalizePlayerName(playerNameInput.value);
  playerNameInput.value = name;
  syncTitlePlayerBadge();
  try { localStorage.setItem(PLAYER_NAME_STORAGE_KEY, name); } catch {}
  return name;
}

function initializePlayerDisplayName() {
  try {
    playerNameInput.value = normalizePlayerName(localStorage.getItem(PLAYER_NAME_STORAGE_KEY));
  } catch {
    playerNameInput.value = "プレイヤー";
  }
}

function refreshPlayerPresetOptions(selectedName = "") {
  playerPresetSelect.replaceChildren();
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "名前を選択";
  playerPresetSelect.append(blank);
  for (const name of Object.keys(playerPresets).sort((a, b) => a.localeCompare(b, "ja"))) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    playerPresetSelect.append(option);
  }
  playerPresetSelect.value = Object.hasOwn(playerPresets, selectedName) ? selectedName : "";
}

function appendRankingDetailLine(parent, label, value) {
  const line = document.createElement("p");
  const title = document.createElement("strong");
  title.textContent = `${label}: `;
  line.append(title, document.createTextNode(value));
  parent.append(line);
}

function createRankingEntryElement(entry, rank) {
  const article = document.createElement("article");
  article.className = "ranking-entry";
  const summary = document.createElement("button");
  summary.className = "ranking-entry-summary";
  summary.type = "button";
  summary.setAttribute("aria-expanded", "false");
  const summaryValues = [
    entry.playerName || "プレイヤー",
    `#${rank}`,
    `SCORE ${entry.score}`,
    entry.wave === null ? "階層 —" : entry.mode === "endless"
      ? `LOOP ${endlessLoopForWave(entry.wave)} / WAVE ${endlessWaveInCycle(entry.wave)}`
      : `階層 ${entry.wave}`,
    `死亡 ${entry.deaths}回`,
    new Date(entry.completedAt).toLocaleString()
  ];
  for (const value of summaryValues) {
    const item = document.createElement("span");
    item.textContent = value;
    summary.append(item);
  }
  const details = document.createElement("div");
  details.className = "ranking-entry-details hidden";
  for (const player of entry.players) {
    const playerTitle = document.createElement("p");
    const playerLabel = document.createElement("strong");
    playerLabel.textContent = `P${player.id}`;
    playerTitle.append(playerLabel);
    details.append(playerTitle);
    const upgrades = Object.entries(UPGRADE_ITEMS).map(([itemId, item]) => {
      const level = Number.isSafeInteger(player.upgrades?.[itemId]) ? player.upgrades[itemId] : 0;
      return `${item.name} Lv${level}`;
    }).join(" / ");
    appendRankingDetailLine(details, "強化", upgrades);
    appendRankingDetailLine(details, "パッシブ", player.passiveSkill && PASSIVE_SKILLS[player.passiveSkill]
      ? PASSIVE_SKILLS[player.passiveSkill].name : "なし");
    appendRankingDetailLine(details, "アクティブ", player.activeSkill && ACTIVE_SKILLS[player.activeSkill]
      ? ACTIVE_SKILLS[player.activeSkill].name : "なし");
  }
  const toggleDetails = () => {
    details.classList.toggle("hidden");
    summary.setAttribute("aria-expanded", String(!details.classList.contains("hidden")));
  };
  let lastTouchTap = 0;
  let ignoreTouchDblClickUntil = 0;
  summary.addEventListener("dblclick", () => {
    if (performance.now() < ignoreTouchDblClickUntil) return;
    toggleDetails();
  });
  summary.addEventListener("click", (event) => {
    if (event.detail === 0) toggleDetails();
  });
  summary.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "touch") return;
    const now = performance.now();
    if (lastTouchTap > 0 && now - lastTouchTap < 400) {
      toggleDetails();
      ignoreTouchDblClickUntil = now + 400;
    }
    lastTouchTap = now;
  });
  article.append(summary, details);
  return article;
}
function renderRaceRows(rows,version){
  rankingStatus.textContent=expText("ルール v"+version+"の上位50件。選択するとボス通過タイムを表示します。",
    "Top 50 finishes for rules v"+version+". Select a run for boss splits.");
  const filter=rankingPlayerSelect.value;
  const labels={east:"BASTION",west:"PHANTOM",south:"OVERSEER",north:"NEXUS"};
  rows.forEach((r,i)=>{
    if(filter&&!r.names.includes(filter))return;
    const article=expElement(rankingList,"article","ranking-entry");
    const summary=expElement(article,"button","ranking-entry-summary");
    summary.type="button";
    for(const item of [r.names.join(" / "),"#"+(i+1),raceClock(r.ms),r.count+"P",
      expText("死亡 ","Deaths ")+r.deaths,new Date(r.date).toLocaleString(currentLanguage==="ja"?"ja-JP":"en-GB")]){
      expElement(summary,"span","",item);
    }
    const details=expElement(article,"div","ranking-entry-details hidden");
    for(const split of r.splits)expElement(details,"p","",(labels[split.id]||split.id)+"　"+raceClock(split.ms));
    summary.setAttribute("aria-expanded","false");
    summary.onclick=()=>summary.setAttribute("aria-expanded",String(!details.classList.toggle("hidden")));
  });
  if(!rankingList.childElementCount)expElement(rankingList,"p","ranking-empty",expText("まだクリア記録がありません。","No finishes yet."));
}

function renderRankingPanel() {
  rankingList.replaceChildren();
  const mode = rankingModeSelect.value;
  const selectedName = rankingPlayerSelect.value;
  const raceMode = mode==="race1" || mode==="race2";
  rankingRaceFilter.classList.toggle("hidden", !raceMode);
  let version = RACE_RULE_VERSION;
  if (raceMode) {
    version = Number(rankingRaceVersion.value) || RACE_RULE_VERSION;
    rankingRaceLabel.textContent = expText("ルール","Rules");
    rankingRaceVersion.replaceChildren();
    for (let v = RACE_RULE_VERSION; v >= LEGACY_RACE_RULE_VERSION; v--) {
      const label = v === RACE_RULE_VERSION ? expText("（現行）", " (Current)") : expText("（旧記録）", " (Legacy)");
      rankingRaceVersion.add(new Option("v" + v + label, v));
    }
    rankingRaceVersion.value = String(version);
  }
  const race = raceMode ? fastestRuns(raceRows(Number(mode.at(-1)),version)) : null;
  const names = [...new Set(race?race.flatMap(r=>r.names):loadAllRankingEntries().map((entry) => entry.playerName || "プレイヤー"))]
    .sort((a, b) => a.localeCompare(b, "ja"));
  rankingPlayerSelect.replaceChildren();
  const allPlayers = document.createElement("option");
  allPlayers.value = "";
  allPlayers.textContent = expText("すべてのプレイヤー","All players");
  rankingPlayerSelect.append(allPlayers);
  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    rankingPlayerSelect.append(option);
  }
  rankingPlayerSelect.value = names.includes(selectedName) ? selectedName : "";
  if(race)return renderRaceRows(race,version);
  const entries = loadRankingEntries(mode).filter((entry) =>
    !rankingPlayerSelect.value || (entry.playerName || "プレイヤー") === rankingPlayerSelect.value
  );
  rankingStatus.textContent = "このブラウザーに保存された全プレイヤーの上位記録です。記録をダブルクリックすると強化内容を表示します。";
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "ranking-empty";
    empty.textContent = "このモードの記録はまだありません。";
    rankingList.append(empty);
    return;
  }
  entries.forEach((entry, index) => rankingList.append(createRankingEntryElement(entry, index + 1)));
}

function updateGameOverPanel() {
  const visible = !game.expedition?.lab && (game.state === "won" || (game.state === "lost" && !game.expedition?.race));
  const wasHidden = gameOverPanel.classList.contains("hidden");
  gameOverPanel.classList.toggle("hidden", !visible);
  renderExpeditionDefeatHint();
  if (!visible) return;
  if (wasHidden) {
    playSfx(game.state === "won" ? "win" : "lose");
    recordFinishedRun();
    gameOverContinueButton.focus();
  }
  gameOverEyebrow.textContent = game.state === "won" ? t("gameOver.runComplete") : t("gameOver.runEnded");
  gameOverTitle.textContent = game.state === "won"
    ? game.mode === "duel" ? t("gameOver.duelWinner", { player: game.duelWinnerId }) : t("gameOver.sectorClear")
    : t("gameOver.lost");
  if (game.state === "won" && game.mode === "duel") {
    gameOverMessage.textContent = t("gameOver.duelRounds", { p1: game.duelWins[1], p2: game.duelWins[2], target: DUEL_WINS_TO_WIN });
  } else if (game.state === "won") {
    gameOverMessage.textContent = t("gameOver.wavesWon", { waves: finalWaveForMode(game.mode), score: game.score });
  } else if (game.mode === "endless") {
    gameOverMessage.textContent = game.endlessDeaths >= 3
      ? t("gameOver.endlessOut", { score: game.score })
      : t("gameOver.lives", { lives: Math.max(0, 3 - game.endlessDeaths), score: game.score });
  } else {
    gameOverMessage.textContent = t("gameOver.score", { score: game.score });
  }
  gameOverContinueButton.textContent = game.state === "lost" && checkpointState
    ? t("gameOver.checkpointRetry") : t("gameOver.playAgain");
  if (game.mode === "expedition" && game.state === "lost") {
    const destination = expeditionRoom(expRespawnPoint().roomId);
    gameOverMessage.textContent = expText("復活地点　", "Respawn · ") + t(destination.nameKey)+(game.expedition.race?" · "+raceClock(raceTime(game.expedition.race)):"");
    gameOverContinueButton.textContent = expText("前の部屋で復活", "Respawn in previous room");
  }
  gameOverMenuButton.textContent = t("gameOver.return");
}

function setCheckpointSaveStatus(message) {
  checkpointSaveStatus.textContent = message;
  const resumableMode = ["campaign", "endless"].includes(gameModeSelect.value);
  checkpointSaveStatus.classList.toggle("hidden", !resumableMode || !message);
}

function checkpointModeName(mode) {
  return mode === "campaign" ? "キャンペーン" : "エンドレス";
}

function updateCheckpointStartOptions() {
  const mode = gameModeSelect.value;
  const loadFiles = document.querySelector("#expLoadFiles");
  loadFiles.classList.toggle("hidden", mode !== "expedition");
  loadFiles.textContent = expText("ロード（保存データ選択）","Load · Select save");
  loadFiles.onclick = () => openExpFiles("load");
  const resumableMode = ["campaign", "endless"].includes(mode);
  if (mode === "expedition") return showExpSave();
  checkpointStartModeSelect.querySelectorAll("[data-run]").forEach(o=>o.remove());
  checkpointStartModeSelect.options[0].textContent=t("option.start.new");
  const previousChoice = checkpointStartModeSelect.value;
  checkpointStartModeLabel.classList.toggle("hidden", !resumableMode);
  if (!resumableMode) {
    checkpointStartModeSelect.value = "new";
    checkpointContinueOption.disabled = true;
    checkpointContinueOption.textContent = t("option.start.unavailable");
    setCheckpointSaveStatus("");
    return;
  }
  const save = readCheckpoint(mode);
  checkpointContinueOption.disabled = !save;
  checkpointContinueOption.textContent = save
    ? mode === "endless"
      ? t("checkpoint.endlessContinue", { loop: endlessLoopForWave(save.wave + 1), wave: endlessWaveInCycle(save.wave + 1) })
      : save.wave >= MAX_WAVE ? t("checkpoint.result")
        : t("checkpoint.waveContinue", { wave: save.wave + 1 })
    : t("option.start.unavailable");
  checkpointStartModeSelect.value = previousChoice === "continue" && save ? "continue" : "new";
  const nextWaveStatus = mode === "endless"
    ? t("checkpoint.statusEndless", { loop: endlessLoopForWave(save ? save.wave + 1 : 1), wave: endlessWaveInCycle(save ? save.wave + 1 : 1) })
    : save && save.wave >= MAX_WAVE ? t("checkpoint.waveResult")
      : t("checkpoint.statusWave", { wave: save ? save.wave + 1 : 1 });
  setCheckpointSaveStatus(checkpointSaveIssue || (save
    ? t("checkpoint.saved", { next: nextWaveStatus })
    : t("checkpoint.reached")));
}

function updateModeOptions() {
  updateCheckpointStartOptions();
  const isDuel = gameModeSelect.value === "duel";
  playerCountSelect.disabled = isDuel;
  if (isDuel) playerCountSelect.value = "2";
  playerCountSelect.options[1].textContent = t(isDuel ? "option.duelTwo" : "option.coopTwo");
  control2Label.classList.toggle("hidden", !isDuel && playerCountSelect.value !== "2");
  startButton.textContent = gameModeSelect.value === "expedition" ? t("button.start.expedition")
    : gameModeSelect.value === "range" ? t("start.range")
    : isDuel ? t("start.duel")
      : gameModeSelect.value === "shield" ? t("start.shield")
        : gameModeSelect.value === "endless" ? t("start.endless") : t("start.campaign");
  rangeTargetPresetLabel.classList.toggle("hidden", gameModeSelect.value !== "range");
  syncTitleModeCards();
}

function syncTitlePlayerBadge() {
  const name = normalizePlayerName(playerNameInput.value);
  titlePlayerBadge.textContent = name;
  titlePlayerBadge.title = t("title.settings")+" · "+name;
  titlePlayerBadge.setAttribute("aria-label",titlePlayerBadge.title);
}

function syncTitleModeCards() {
  for (const option of gameModeSelect.options) {
    let card = titleModeGrid.querySelector('[data-title-mode="'+option.value+'"]');
    if (!card) {
      card = expElement(titleModeGrid,"button","");
      card.type = "button";
      card.dataset.titleMode = option.value;
      card.onclick=()=>{
        gameModeSelect.value = option.value;
        gameModeSelect.dispatchEvent(new Event("change",{bubbles:true}));
      };
    }
    card.textContent = option.textContent;
    card.setAttribute("aria-pressed",String(option.selected));
  }
  titleModeRules.textContent = t("title.rule."+gameModeSelect.value);
}
function restoreTitleMode() {
  try {
    const saved = localStorage.getItem(TITLE_MODE_KEY);
    if ([...gameModeSelect.options].some(option=>option.value===saved)) {
      gameModeSelect.value = saved;
      gameModeSelect.dataset.previous = saved;
    }
  } catch {}
}

function showTitleSettingsTab(tab) {
  const focused = document.activeElement;
  closeNormalConfig();
  titleSettings.dataset.tab = tab;
  titleSettings.querySelector("#titleControlScope").hidden = tab === "general";
  for (const button of titleSettings.querySelectorAll("[data-title-tab]"))
    button.setAttribute("aria-pressed",String(button.dataset.titleTab===tab));
  for (const pane of titleSettings.querySelectorAll("[data-title-pane]")) {
    pane.hidden = pane.dataset.titlePane!==tab;
    pane.classList.toggle("title-config-inline",tab!=="general" && bindingScope.value==="normal" && !pane.hidden);
  }
  const toggle = {keys:keyConfigToggle,pad:gamepadConfigToggle,touch:touchConfigToggle}[tab];
  if (toggle && bindingScope.value==="normal") {
    toggle.click();
    if (titleSettings.contains(focused) && focused.getClientRects().length) focused.focus({preventScroll:true});
  }
}

function activeTitleDialog() {
  return titleSettings.open ? titleSettings : titleGuide.open ? titleGuide : null;
}

function controlHelpLine(mode, id, device, actions) {
  const expedition = mode === "expedition";
  const pad = device === "gamepad";
  const bindings = expedition ? (pad ? expPad(id) : expKeys(id))
    : (pad ? getPlayerGamepadBindings(id) : getPlayerKeyBindings(id));
  return actions.filter(action => mode !== "shield" || !["fire", "parry"].includes(action)).map(action => {
    const key = action === "autoAim" && !pad && !expedition ? "aim" : action;
    const label = action === "pause" ? t("controls.pause") : inputActionLabel(key, pad ? GAMEPAD_ACTIONS : KEY_ACTIONS);
    const values = [bindings[key] ?? (action === "pause" && !pad ? "Escape" : null)];
    if (!pad && id === 1) {
      if (action === "fire" && legacyMouseFallback(bindings, "Mouse0")) values.unshift("Mouse0");
      if (action === "autoAim" && legacyMouseFallback(bindings, "Mouse2")) values.unshift("Mouse2");
    }
    return label + " " + [...new Set(values)].map(expBindingLabel).join(" / ");
  }).join(" · ");
}

function updateTitleControlGuide() {
  const mode = gameModeSelect.value;
  const expedition = mode === "expedition";
  const actions = ["fire", "autoAim", "parry", "skill", "heal", "interact", expedition ? "grenade" : "vault", "pause"];
  if (expedition) actions.push("reload", "weaponPrev", "weaponNext", "map");
  const ids = playerCountSelect.value === "2" ? [1, 2] : [1];
  const keyboard = id => expedition ? expKeys(id) : getPlayerKeyBindings(id);
  const move = id => {
    const bindings = keyboard(id);
    const keys = ["up", "left", "down", "right"].map(action => expBindingLabel(bindings[action])).join(" / ");
    const aim = id === 1 ? expText("マウス", "Mouse") : ["aimUp", "aimLeft", "aimDown", "aimRight"]
      .map(action => formatKeyCode(bindings[action])).join(" / ");
    return expText("移動 ", "Move ") + keys + " · " + expText("照準 ", "Aim ") + aim;
  };
  document.getElementById("guideKeyboard").textContent = ids.map(id =>
    "P" + id + " " + move(id) + " · " + controlHelpLine(mode, id, "keyboard", actions)
      + "\n" + expAimHelp("keyboard", id)).join("\n");
  const padLines = ids.map(id => controlHelpLine(mode, id, "gamepad", actions));
  document.getElementById("guideGamepad").textContent = t("menu.controls.4") + "\n" +
    (new Set(padLines).size === 1 ? padLines[0] : padLines.map((line, index) => "P" + ids[index] + " " + line).join("\n"))
    + "\n" + ids.map(id => (ids.length > 1 ? "P" + id + " · " : "") + expAimHelp("gamepad", id)).join("\n");
}

function setupTitleDialogs() {
  let opener;
  const open = (dialog,button) => {
    opener = button;
    if (dialog===titleSettings) showTitleSettingsTab("general");
    else if (dialog===titleGuide) updateTitleControlGuide();
    dialog.showModal();
  };
  const settingsButton = document.querySelector("#titleSettingsOpen");
  const guideButton = document.querySelector("#titleGuideOpen");
  for (const button of [settingsButton,titlePlayerBadge]) button.addEventListener("click",()=>open(titleSettings,button));
  guideButton.addEventListener("click",()=>open(titleGuide,guideButton));
  for (const dialog of [titleSettings,titleGuide]) {
    dialog.querySelector("[data-title-close]").addEventListener("click",()=>dialog.close());
    dialog.addEventListener("click",event=>{if (event.target===dialog) dialog.close();});
    dialog.addEventListener("close",()=>{
      if (dialog===titleSettings) closeNormalConfig();
      opener?.focus({preventScroll:true});
    });
  }
  for (const button of titleSettings.querySelectorAll("[data-title-tab]"))
    button.addEventListener("click",()=>showTitleSettingsTab(button.dataset.titleTab));
  bindingScope.addEventListener("change",()=>{
    if (titleSettings.open) showTitleSettingsTab(titleSettings.dataset.tab);
  });
  playerNameInput.addEventListener("input",syncTitlePlayerBadge);
  syncTitlePlayerBadge();
}

function openRankingPanel() {
  playSfx("ui");
  renderRankingPanel();
  menu.classList.add("hidden");
  rankingPanel.classList.remove("hidden");
  rankingCloseButton.focus();
}

function closeRankingPanel() {
  playSfx("ui");
  rankingPanel.classList.add("hidden");
  menu.classList.remove("hidden");
  rankingButton.focus();
}

function updateFullscreenButton() {
  const active = !!(document.fullscreenElement || document.webkitFullscreenElement);
  fullscreenButton.textContent = t(active ? "button.fullscreenExit" : "button.fullscreen");
  expFullscreenEnter.disabled = expFullscreenEnter.hidden = active;
  expFullscreenExit.disabled = expFullscreenExit.hidden = !active;
}

async function toggleFullscreen() {
  fullscreenStatus.classList.add("hidden");
  expFullscreenStatus.hidden = true;
  const report = message => {
    if (game.state === "expeditionLoadout") {
      expFullscreenStatus.textContent = message;
      expFullscreenStatus.hidden = false;
    } else {
      fullscreenStatus.textContent = message;
      fullscreenStatus.classList.remove("hidden");
    }
  };
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      try { screen.orientation?.unlock?.(); } catch {}
    } else {
      const root = document.documentElement;
      if (root.requestFullscreen) await root.requestFullscreen();
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
      else {
        report(/iPhone|iPod/.test(navigator.userAgent)
          ? expText("iPhone Safariでは、共有メニューの「ホーム画面に追加」からアプリ表示で開けます。",
            "On iPhone Safari, use Add to Home Screen in the Share menu to open the game as an app.")
          : expText("このブラウザーは全画面表示に対応していません。","Fullscreen is unavailable in this browser."));
        return;
      }
      try { await screen.orientation?.lock?.("landscape"); } catch {}
    }
  } catch {
    report(expText("全画面の切り替えができませんでした。","Could not switch fullscreen mode."));
  }
  updateFullscreenButton();
}
