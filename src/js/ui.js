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
  refreshProfileBadge();
  refreshTitleLabels();
  updateFullscreenButton();
  if ((game.state === "lost") && !game.expedition?.race) renderExpeditionDefeatHint();
}

function initializeLanguage() {
  currentLanguage = loadLanguagePreference();
  applyLanguage();
}

function getPlayerDisplayName() {
  const name = normalizePlayerName(playerNameInput.value);
  playerNameInput.value = name;
  syncTitlePlayerBadge();
  try { profileStorage.setItem(PLAYER_NAME_STORAGE_KEY, name); } catch {}
  return name;
}

function initializePlayerDisplayName() {
  try {
    playerNameInput.value = normalizePlayerName(profileStorage.getItem(PLAYER_NAME_STORAGE_KEY) || activeProfile()?.name);
  } catch {
    playerNameInput.value = "プレイヤー";
  }
}

function refreshPlayerPresetOptions(selectedName = "") {
  playerPresetSelect.replaceChildren();
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = t("preset.empty");
  playerPresetSelect.append(blank);
  for (const name of Object.keys(playerPresets).sort((a, b) => a.localeCompare(b, "ja"))) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    playerPresetSelect.append(option);
  }
  playerPresetSelect.value = Object.hasOwn(playerPresets, selectedName) ? selectedName : "";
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
  const version = Number(rankingRaceVersion.value) || RACE_RULE_VERSION;
  const selectedName = rankingPlayerSelect.value;
  rankingRaceVersion.replaceChildren();
  for (let v = RACE_RULE_VERSION; v >= LEGACY_RACE_RULE_VERSION; v--) {
    const label = v === RACE_RULE_VERSION ? expText("（現行）"," (Current)") : expText("（旧記録）"," (Legacy)");
    rankingRaceVersion.add(new Option("v" + v + label,v));
  }
  rankingRaceVersion.value = String(version);
  const count = Number(rankingPartySelect.value);
  const best = bestRace(count,version);
  document.querySelector("#rankingPersonalBest").textContent = activeProfile().name + " · " + expText("自己ベスト ", "Personal best ")
    + (best ? raceClock(best.ms) + (best.names?.length ? " · " + best.names.join(" / ") : "") : "—");
  const rows = fastestRuns(raceRows(count,version));
  const names = [...new Set(rows.flatMap(r=>r.names))].sort((a,b)=>a.localeCompare(b,currentLanguage));
  rankingPlayerSelect.replaceChildren(new Option(expText("すべてのプレイヤー","All players"),""));
  for (const name of names) rankingPlayerSelect.add(new Option(name,name));
  rankingPlayerSelect.value = names.includes(selectedName) ? selectedName : "";
  renderRaceRows(rows,version);
}

function updateGameOverPanel() {
  const visible = game.state === "lost" && !game.expedition?.lab && !game.expedition?.race;
  const wasHidden = gameOverPanel.classList.contains("hidden");
  gameOverPanel.classList.toggle("hidden", !visible);
  renderExpeditionDefeatHint();
  if (!visible) return;
  if (wasHidden) {
    playSfx("lose");
    gameOverContinueButton.focus();
  }
  gameOverEyebrow.textContent = t("gameOver.runEnded");
  gameOverTitle.textContent = t("gameOver.lost");
  gameOverMessage.textContent = expText("復活地点　", "Respawn · ") + t(expeditionRoom(expRespawnPoint().roomId).nameKey);
  gameOverContinueButton.textContent = expText("前の部屋で復活", "Respawn in previous room");
  gameOverMenuButton.textContent = t("gameOver.return");
}

function syncTitlePlayerBadge() {
  const name = normalizePlayerName(playerNameInput.value);
  titlePlayerBadge.textContent = expText("プロフィール","Profile");
  titlePlayerBadge.title = titlePlayerBadge.textContent+" · "+name;
  titlePlayerBadge.setAttribute("aria-label",titlePlayerBadge.title);
}

function showTitleSettingsTab(tab) {
  titleSettings.dataset.tab = tab;
  titleSettings.querySelector(".title-tabs").hidden = tab === "profile";
  titleSettings.querySelector("#titleSettingsHeading").textContent = tab === "profile" ? expText("プロフィール","Profile") : t("title.settings");
  for (const button of titleSettings.querySelectorAll("[data-title-tab]"))
    button.setAttribute("aria-pressed",String(button.dataset.titleTab===tab));
  for (const pane of titleSettings.querySelectorAll("[data-title-pane]")) pane.hidden = pane.dataset.titlePane!==tab;
  if (tab === "profile") achievements.renderProfileTrophy();
}

function activeTitleDialog() {
  return profileDialog.open ? profileDialog : titleSettings.open ? titleSettings : titleGuide.open ? titleGuide
    : titleLaunchDialog.open ? titleLaunchDialog : titleUtility.open ? titleUtility : null;
}

function controlHelpLine(id, device, actions) {
  const bindings = device === "gamepad" ? expPad(id) : expKeys(id);
  return actions.map(action => expActionName(action) + " " + expBindingLabel(bindings[action])).join(" · ");
}

function actionHintsSetting(root) {
  const label = () => expText("追加操作案内", "Contextual control hints") + " · "
    + (expHintsEnabled ? "ON" : "OFF");
  const button = expButton(root, label(), () => {
    expHintsEnabled = !expHintsEnabled;
    if (!expHintsEnabled && game.expedition?.actionHintQueue) game.expedition.actionHintQueue.length = 0;
    try { profileStorage.setItem(expHintsPreference, expHintsEnabled ? "on" : "off"); } catch {}
    button.textContent = label();
    button.setAttribute("aria-pressed", String(expHintsEnabled));
  }, "secondary-button");
  button.setAttribute("aria-pressed", String(expHintsEnabled));
  return button;
}

let controlGuideOpener;

function openControlGuide(button, players = null) {
  controlGuideOpener = button;
  updateTitleControlGuide(players);
  titleGuide.showModal();
}

function updateTitleControlGuide(players = null) {
  const actions = ["fire", "autoAim", "parry", "skill", "heal", "interact", "grenade", "pause"];
  actions.push("reload", "weaponPrev", "weaponNext", "map");
  const ids = playerCountSelect.value === "2" ? [1, 2] : [1];
  const keyboard = expKeys;
  const move = id => {
    const bindings = keyboard(id);
    const keys = ["up", "left", "down", "right"].map(action => expBindingLabel(bindings[action])).join(" / ");
    const aim = id === 1 ? expText("マウス", "Mouse") : ["aimUp", "aimLeft", "aimDown", "aimRight"]
      .map(action => formatKeyCode(bindings[action])).join(" / ");
    return expText("移動 ", "Move ") + keys + " · " + expText("照準 ", "Aim ") + aim;
  };
  const current = document.getElementById("guideCurrent");
  current.hidden = !players;
  for (const id of ["guideKeyboard", "guideGamepad"]) document.getElementById(id).parentElement.hidden = !!players;
  if (players) {
    current.replaceChildren();
    for (const p of players) {
      const device = expeditionPlayerUsesTouch(p) ? "touch" : p.controlType;
      const layout = expBindings.touch["p" + p.id];
      const touchActions = ["fire", "parry", "skill", "heal", "interact", "grenade", "reload", "weapon", "map", "pause"]
        .filter(action => !["fire", "reload"].includes(action) || layout[action].showButton);
      const lines = device === "touch" ? [
        expText("左スティックで移動。敵を狙うと自動射撃。", "Move with the left stick. Aim at an enemy to auto-fire."),
        expText("敵をタップして照準を固定。もう一度タップすると解除。", "Tap an enemy to lock on. Tap it again to release."),
        touchActions.map(touchLabel).join(" · ")
      ] : [
        device === "keyboard" ? move(p.id) : t("menu.controls.4"),
        controlHelpLine(p.id, device, actions.slice(0, 6)),
        controlHelpLine(p.id, device, actions.slice(6)),
        expAimHelp(device, p.id)
      ];
      expElement(current, "strong", "", "P" + p.id + " · " + expDeviceName(device));
      expElement(current, "p", "", lines.join("\n"));
    }
    return;
  }
  document.getElementById("guideKeyboard").textContent = ids.map(id =>
    "P" + id + " " + move(id) + " · " + controlHelpLine(id, "keyboard", actions)
      + "\n" + expAimHelp("keyboard", id)).join("\n");
  const padLines = ids.map(id => controlHelpLine(id, "gamepad", actions));
  document.getElementById("guideGamepad").textContent = t("menu.controls.4") + "\n" +
    (new Set(padLines).size === 1 ? padLines[0] : padLines.map((line, index) => "P" + ids[index] + " " + line).join("\n"))
    + "\n" + ids.map(id => (ids.length > 1 ? "P" + id + " · " : "") + expAimHelp("gamepad", id)).join("\n");
}

function setupTitleDialogs() {
  let opener;
  const hintsRow = titleSettings.querySelector("[data-title-pane='general']");
  const open = (dialog,button) => {
    opener = button;
    showTitleSettingsTab(button===titlePlayerBadge ? "profile" : "general");
    hintsRow.querySelector("button")?.remove();
    actionHintsSetting(hintsRow);
    dialog.showModal();
  };
  const settingsButton = document.querySelector("#titleSettingsOpen");
  const guideButton = document.querySelector("#titleGuideOpen");
  for (const button of [settingsButton,titlePlayerBadge]) button.addEventListener("click",()=>open(titleSettings,button));
  guideButton.addEventListener("click",()=>openControlGuide(guideButton));
  document.body.append(titleGuide);
  for (const dialog of [titleSettings,titleGuide]) {
    dialog.querySelector("[data-title-close]").addEventListener("click",()=>dialog.close());
    dialog.addEventListener("click",event=>{if (event.target===dialog) dialog.close();});
    dialog.addEventListener("close",()=>{
      if (dialog === titleGuide) {
        controlGuideOpener?.focus({preventScroll:true});
        controlGuideOpener = null;
      } else {
        opener?.focus({preventScroll:true});
      }
    });
  }
  for (const button of titleSettings.querySelectorAll("[data-title-tab]")) {
    button.onclick = () => {
      const tab = button.dataset.titleTab;
      if (tab === "general") showTitleSettingsTab(tab);
      else openExpConfig({keys:"keyboard",pad:"gamepad",touch:"touch"}[tab]);
    };
  }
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
  titleMenuOpen.focus();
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
