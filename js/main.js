"use strict";

// DOM references, event registration and startup in execution order.

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const mobileTouch = document.querySelector("#mobileTouch");
const touchLayoutElements = [...mobileTouch.querySelectorAll("[data-touch-layout]")];
const touchStick = document.querySelector("#touchStick");
const touchStickKnob = document.querySelector("#touchStickKnob");
const touchSkillButton = document.querySelector("#touchSkill");
const touchHealCount = document.querySelector("#touchHealCount");
const touchVaultButton = document.querySelector('[data-touch-action="vault"]');
const touchHealButton = document.querySelector('[data-touch-action="heal"]');
const touchFireButton = document.querySelector('[data-touch-action="fire"]');
const touchParryButton = document.querySelector('[data-touch-action="parry"]');
const touchReloadButton = document.querySelector('[data-touch-action="reload"]');
const touchGrenadeButton = document.querySelector('[data-touch-action="grenade"]');
const touchWeaponButton = mobileTouch.querySelector('[data-touch-action="weapon"]');
const touchMapButton = mobileTouch.querySelector('[data-touch-action="map"]');
const touchInteractButton = document.querySelector('[data-touch-action="interact"]');
const touchPauseButton = document.querySelector("#touchPause");
const touchRangeShopButton = document.querySelector("#touchRangeShop");
const gameOverPanel = document.querySelector("#gameOverPanel");
const gameOverEyebrow = document.querySelector("#gameOverEyebrow");
const gameOverTitle = document.querySelector("#gameOverTitle");
const gameOverMessage = document.querySelector("#gameOverMessage");
const expDefeatTip = document.querySelector("#expDefeatTip");
const gameOverContinueButton = document.querySelector("#gameOverContinueButton");
const gameOverMenuButton = document.querySelector("#gameOverMenuButton");
const menu = document.querySelector("#menu");
const titleSettings = document.querySelector("#titleSettings");
const titleGuide = document.querySelector("#titleGuide");
const titleModeGrid = document.querySelector("#titleModeGrid");
const titleModeRules = document.querySelector("#titleModeRules");
const titlePlayerBadge = document.querySelector("#titlePlayerBadge");
const playerNameInput = document.querySelector("#playerName");
const playerPresetSelect = document.querySelector("#playerPresetSelect");
const savePlayerPresetButton = document.querySelector("#savePlayerPresetButton");
const playerPresetStatus = document.querySelector("#playerPresetStatus");
const keyConfigToggle = document.querySelector("#keyConfigToggle");
const keyConfigPanel = document.querySelector("#keyConfigPanel");
const keyConfigPlayers = document.querySelector("#keyConfigPlayers");
const keyConfigStatus = document.querySelector("#keyConfigStatus");
const gamepadConfigToggle = document.querySelector("#gamepadConfigToggle");
const gamepadConfigPanel = document.querySelector("#gamepadConfigPanel");
const gamepadConfigPlayers = document.querySelector("#gamepadConfigPlayers");
const gamepadConfigStatus = document.querySelector("#gamepadConfigStatus");
const gamepadConfigCancelButton = document.querySelector("#gamepadConfigCancel");
const touchConfigToggle = document.querySelector("#touchConfigToggle");
const touchConfigPanel = document.querySelector("#touchConfigPanel");
const touchConfigStage = document.querySelector("#touchPreviewStage");
const touchConfigStatus = document.querySelector("#touchConfigStatus");
const sfxVolumeInput = document.querySelector("#sfxVolume");
const sfxVolumeValue = document.querySelector("#sfxVolumeValue");
const playerCountSelect = document.querySelector("#playerCount");
const control1Select = document.querySelector("#control1");
const control2Select = document.querySelector("#control2");
const control2Label = document.querySelector("#control2Label");
const gameModeSelect = document.querySelector("#gameMode");
const languageSelect = document.querySelector("#languageSelect");
const checkpointStartModeLabel = document.querySelector("#checkpointStartModeLabel");
const checkpointStartModeSelect = document.querySelector("#checkpointStartMode");
const checkpointContinueOption = checkpointStartModeSelect.querySelector('option[value="continue"]');
const checkpointSaveStatus = document.querySelector("#checkpointSaveStatus");
const rangeTargetPresetLabel = document.querySelector("#rangeTargetPresetLabel");
const rangeTargetPresetSelect = document.querySelector("#rangeTargetPreset");
const controllerStatus = document.querySelector("#controllerStatus");
const startButton = document.querySelector("#start");
const fullscreenButton = document.querySelector("#fullscreenButton");
const fullscreenStatus = document.querySelector("#fullscreenStatus");
const expFullscreenEnter = document.querySelector("#expFullscreenEnter");
const expFullscreenExit = document.querySelector("#expFullscreenExit");
const expFullscreenStatus = document.querySelector("#expFullscreenStatus");
const enemyCodexButton = document.querySelector("#enemyCodexButton");
const enemyCodexPanel = document.querySelector("#enemyCodexPanel");
const enemyCodexList = document.querySelector("#enemyCodexList");
const enemyCodexCloseButton = document.querySelector("#enemyCodexClose");
const rankingButton = document.querySelector("#rankingButton");
const rankingPanel = document.querySelector("#rankingPanel");
const rankingModeSelect = document.querySelector("#rankingMode");
const rankingPlayerSelect = document.querySelector("#rankingPlayer");
const rankingRaceFilter = document.querySelector("#rankingRaceFilter");
const rankingRaceVersion = document.querySelector("#rankingRaceVersion");
const rankingRaceLabel = document.querySelector("#rankingRaceLabel");
const rankingStatus = document.querySelector("#rankingStatus");
const rankingList = document.querySelector("#rankingList");
const rankingCloseButton = document.querySelector("#rankingClose");
const shopPanel = document.querySelector("#shopPanel");
const shopEyebrow = document.querySelector("#shopEyebrow");
const shopTitle = document.querySelector("#shopTitle");
const shopMessage = document.querySelector("#shopMessage");
const shopBalance = document.querySelector("#shopBalance");
const shopOffersElement = document.querySelector("#shopOffers");
const shopContinueButton = document.querySelector("#shopContinue");
const duelRewardPanel = document.querySelector("#duelRewardPanel");
const duelRewardMessage = document.querySelector("#duelRewardMessage");
const duelRewardList = document.querySelector("#duelRewardList");
const duelRewardTip = document.querySelector("#duelRewardTip");
const pausePanel = document.querySelector("#pausePanel");
const resumeButton = document.querySelector("#resumeButton");
const returnToMenuButton = document.querySelector("#returnToMenuButton");
const pausedRangeShopButton = document.querySelector("#pausedRangeShopButton");
const expeditionLoadoutPanel = document.querySelector("#expeditionLoadoutPanel");
const expMenuOpen = document.querySelector("#expMenuOpen");
const expMinimap = document.querySelector("#expMinimap");
const expMinimapCanvas = expMinimap.querySelector("canvas");
const expMinimapOpen = document.querySelector("#expMinimapOpen");
expMinimapOpen.addEventListener("click",()=>{
  const player = game.players.find(p=>!p.dead);
  if (!expMinimap.hidden && player) openExpMap(player);
});
const expMenuClose = document.querySelector("#expMenuClose");
expMenuOpen.addEventListener("click", () => {
  expMenu.openedWith = "keyboard";
  pauseGame();
});
expMenuClose.addEventListener("click",closeExpeditionLoadout);
expeditionLoadoutPanel.addEventListener("pointerdown",event=>{
  if (game.state !== "expeditionLoadout" || expMenu.store || expMenu.town || event.target === expMenuClose) return;
  expMenu.device = event.pointerType === "touch" ? "touch" : "keyboard";
  renderExpMenuClose();
});
const expeditionLoadoutPlayers = document.querySelector("#expeditionLoadoutPlayers");
const refreshExpTutorialSpotlight = setupExpTutorialSpotlight();
const rangeShopOpenButton = document.querySelector("#rangeShopOpen");
const rangeShopPanel = document.querySelector("#rangeShopPanel");
const rangeShopBalance = document.querySelector("#rangeShopBalance");
const rangeShopItems = document.querySelector("#rangeShopItems");
const rangeShopCloseButton = document.querySelector("#rangeShopClose");
const bindingScope = document.querySelector("#bindingScope");
const expConfig = document.querySelector("#expConfig");
let expBindings = cleanExpBindings();
let normalDevices = { p1: control1Select.value, p2: control2Select.value };
bindVolumeField(sfxVolumeValue,sfxVolumeInput);

sfxVolumeInput.addEventListener("input", () => {
  audioState.volume = clamp(Number(sfxVolumeInput.value) / 100, 0, 1);
  applySfxVolume();
  saveSfxVolume();
});
loadSfxVolume();

bindingScope.addEventListener("change", closeNormalConfig);

expConfig.oncancel = event => { event.preventDefault(); cancelExpEdit(); };
expConfig.oncontextmenu = event => event.preventDefault();
expConfig.addEventListener("mousedown", event => {
  if (!expInputs.capture || expInputs.device !== "keyboard" || event.target.closest(".binding-cancel")) return;
  event.preventDefault();
  if (expMenuCommands[expInputs.capture]) {
    renderExpConfig(expInputs.capture, expText("メニュー操作にはキーボードを指定してください。","Use a keyboard key for menu commands."));
  } else assignExpInput("Mouse" + event.button);
}, true);

window.addEventListener("keydown", event => {
  if (!expConfig.open) return;
  event.stopImmediatePropagation();
  if (!expInputs.capture && event.target?.matches?.(".touch-size-editor select, .touch-size-editor input") &&
    (event.code.startsWith("Arrow") || ["Home","End","PageUp","PageDown"].includes(event.code))) return;
  if (!expInputs.capture && ["Tab","Enter","Space"].includes(event.code)) return;
  event.preventDefault();
  if (event.repeat) return;
  if (event.code === "Escape" && (expInputs.device === "gamepad" || expInputs.capture !== "pause")) return cancelExpEdit();
  if (expInputs.capture) {
    if (expInputs.device === "keyboard" && event.code && event.code !== "Tab") assignExpInput(event.code);
  } else if (event.code.startsWith("Arrow")) moveExpConfigFocus(["ArrowUp","ArrowLeft"].includes(event.code) ? -1 : 1);
}, true);
document.getElementById("normalFireToggle").onclick=()=>{
  touchLayout.fire.showButton=!touchLayout.fire.showButton;
  renderTouchPreview();
  updateActivePlayerPreset();
};
document.getElementById("normalTouchReset").onclick=()=>{
  if (!confirm(t("controls.resetConfirm"))) return;
  touchLayout = copyKeyBindings(DEFAULT_TOUCH_LAYOUT);
  renderTouchPreview();
  applyMobileTouchLayout();
  touchConfigStatus.textContent = t("controls.resetDone");
  updateActivePlayerPreset();
};
keyConfigPanel.addEventListener("mousedown", event => {
  if (keyCapture?.button !== event.target || keyCapture.playerId !== 1 || !["fire","parry","aim"].includes(keyCapture.action)) return;
  event.preventDefault();
  assignStandardKey("Mouse" + event.button);
});
keyConfigPanel.addEventListener("contextmenu", event => {
  if (event.target.closest(".key-config-row")) event.preventDefault();
});

touchStick.addEventListener("pointerdown", (event) => {
  if (!mobileTouchInputActive() || mobileTouchState.movePointerId !== null) return;
  event.preventDefault();
  mobileTouchState.movePointerId = event.pointerId;
  try { touchStick.setPointerCapture(event.pointerId); } catch {}
  updateTouchStick(event);
});
touchStick.addEventListener("lostpointercapture",finishTouchStick);
window.addEventListener("pointerdown", beginExpeditionTouch, true);
window.addEventListener("click", blockStaleExpeditionTouchClick, true);

mobileTouch.querySelectorAll("[data-touch-action]").forEach((button) => {
  const action = button.dataset.touchAction;
  let revivePress = false;
  button.addEventListener("pointerdown", (event) => {
    if (button.hidden || button.disabled || !mobileTouchInputActive() || mobileTouchState.buttonPointers.has(button)) return;
    const drill=game.expedition?.drill;
    if (drill) {
      event.preventDefault();
      if (action===drill.action && touchPlayer()===drill.p) drill.tap=true;
      return;
    }
    if (game.mode === "expedition" && action === "map") return;
    if (game.mode === "expedition" && action === "interact") {
      const p = touchPlayer();
      revivePress = !!p && !p.dead && !!expAlly(p);
      if (!revivePress) return;
      p.expeditionInteractDown = true;
    }
    event.preventDefault();
    if (game.mode === "expedition" && action === "weapon") {
      const p = touchPlayer();
      if (p && !p.dead) {
        handleExpeditionAction(p, action, true);
        handleExpeditionAction(p, action, false);
      }
      return;
    }
    mobileTouchState.buttonPointers.set(button,event.pointerId);
    mobileTouchState.actions.add(action);
    button.classList.add("is-pressed");
    try { button.setPointerCapture(event.pointerId); } catch {}
  });
  button.addEventListener("lostpointercapture",event=>finishTouchButton(button,event.pointerId));
  if (action === "map" || action === "interact") button.addEventListener("click",event=>{
    if (button.hidden || !mobileTouchInputActive() || game.mode !== "expedition") return;
    const p = touchPlayer();
    if (!p || p.dead) return;
    if (action === "map") openExpMap(p);
    else if ((!event.detail || !revivePress) && !expAlly(p)) interactExpSite(p);
  });
});

touchPauseButton.addEventListener("click", (event) => {
  if (touchPauseButton.hidden || !mobileTouchInputActive()) return;
  event.preventDefault();
  if (game.mode === "expedition") {
    expMenu.openedBy = touchPlayer()?.id;
    expMenu.openedWith = "touch";
  }
  pauseGame();
});
touchRangeShopButton.addEventListener("click", (event) => {
  if (!mobileTouchInputActive() || game.mode !== "range") return;
  event.preventDefault();
  openRangeShop();
});
gameOverContinueButton.addEventListener("click", () => {
  if (game.state === "lost" && checkpointState) restartFromCheckpoint();
  else startGame();
});
gameOverMenuButton.addEventListener("click", returnToMenu);
window.addEventListener("pointermove", updateTouchStick);
for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, event => {
  endExpeditionTouch(event);
  finishTouchPointer(event);
}, true);
window.addEventListener("touchcancel", () => {
  cancelExpeditionTouches();
  resetMobileTouchInput();
  expAtlas?.cancelDrag?.();
}, true);
window.addEventListener("blur",() => resetMobileTouchInput());
touchPortrait.addEventListener("change",()=>{
  resetMobileTouchInput();
  updateMobileTouchUI();
});

window.addEventListener("resize", resize);
resize();

playerCountSelect.addEventListener("change", () => {
  control2Label.classList.toggle("hidden", playerCountSelect.value !== "2");
});
for (const select of [control1Select, control2Select]) {
  select.addEventListener("change", () => {
    const devices = gameModeSelect.value === "expedition" ? expBindings.controlTypes : normalDevices;
    const id = select === control1Select ? "p1" : "p2";
    devices[id] = select.value;
    if (select.value === "touch") {
      const other = id === "p1" ? "p2" : "p1";
      if (devices[other] === "touch") devices[other] = "keyboard";
    }
    showModeDevices();
    updateActivePlayerPreset();
  });
}

TARGET_HP_PRESETS.forEach((preset) => {
  const option = document.createElement("option");
  option.value = preset.id;
  option.textContent = preset.label;
  rangeTargetPresetSelect.append(option);
});
initializeLanguage();
initializePlayerDisplayName();
autoAimModes = loadAutoAimModes();
playerPresets = loadPlayerPresets();
refreshPlayerPresetOptions();
const initialPlayerName = normalizePlayerName(playerNameInput.value);
if (Object.hasOwn(playerPresets, initialPlayerName)) loadPlayerPreset(initialPlayerName);
showModeDevices();
renderKeyConfig();
renderGamepadConfig();
renderTouchPreview();
updateModeOptions();
setupTitleDialogs();
expTestLab.initialize();

checkpointStartModeSelect.addEventListener("change", () => {
  if (gameModeSelect.value === "expedition") updateModeOptions();
});
gameModeSelect.addEventListener("change", () => {
  try { localStorage.setItem(TITLE_MODE_KEY,gameModeSelect.value); } catch {}
  if (gameModeSelect.value === "expedition" || gameModeSelect.dataset.previous === "expedition") checkpointStartModeSelect.value = "new";
  gameModeSelect.dataset.previous = gameModeSelect.value;
  showModeDevices();
  updateModeOptions();
});
languageSelect.addEventListener("change", () => {
  currentLanguage = saveLanguagePreference(languageSelect.value);
  applyLanguage();
  labelBindingScope();
  updateModeOptions();
  renderKeyConfig();
  renderGamepadConfig();
  renderTouchPreview();
  updateRangeShopButton();
});
playerNameInput.addEventListener("change", () => {
  const name = getPlayerDisplayName();
  if (Object.hasOwn(playerPresets, name)) loadPlayerPreset(name);
  else {
    activePresetName = "";
    refreshPlayerPresetOptions();
    playerPresetStatus.textContent = `「${name}」の保存設定はありません。現在の設定を保存できます。`;
  }
});
playerPresetSelect.addEventListener("change", () => {
  if (!playerPresetSelect.value) {
    activePresetName = "";
    playerPresetStatus.textContent = "新しい名前の設定を作る場合は、名前を入力して保存してください。";
    return;
  }
  loadPlayerPreset(playerPresetSelect.value);
});
savePlayerPresetButton.addEventListener("click", saveCurrentPlayerPreset);
keyConfigToggle.addEventListener("click", () => {
  if (bindingScope.value === "expedition") return openExpConfig("keyboard");
  const open = keyConfigPanel.classList.toggle("hidden");
  keyConfigToggle.setAttribute("aria-expanded", String(!open));
  if (!open) keyConfigPlayers.querySelector("button")?.focus();
});
gamepadConfigToggle.addEventListener("click", () => {
  if (bindingScope.value === "expedition") return openExpConfig("gamepad");
  const open = gamepadConfigPanel.classList.toggle("hidden");
  gamepadConfigToggle.setAttribute("aria-expanded", String(!open));
  if (open) cancelGamepadCapture();
  else gamepadConfigPlayers.querySelector("button")?.focus();
});
gamepadConfigCancelButton.addEventListener("click", () => cancelGamepadCapture());
touchConfigToggle.addEventListener("click", () => {
  if (bindingScope.value === "expedition") return openExpConfig("touch");
  const open = touchConfigPanel.classList.toggle("hidden");
  touchConfigToggle.setAttribute("aria-expanded", String(!open));
  if (!open) {
    normalTouchSizeSync ??= addTouchSizeEditor(touchConfigStage,()=>touchLayout,()=>{
      renderTouchPreview();
      applyMobileTouchLayout();
    },updateActivePlayerPreset);
    renderTouchPreview();
  }
});
touchConfigStage.addEventListener("pointerdown", (event) => {
  const object = event.target.closest("[data-layout-key]");
  if (!object) return;
  event.preventDefault();
  touchLayoutDrag = { key: object.dataset.layoutKey, pointerId: event.pointerId, object };
  object.setPointerCapture(event.pointerId);
});
touchConfigStage.addEventListener("pointermove", (event) => {
  if (!touchLayoutDrag || touchLayoutDrag.pointerId !== event.pointerId) return;
  event.preventDefault();
  const rect = touchConfigStage.getBoundingClientRect();
  const object = touchLayoutDrag.object;
  const maxX = Math.max(1, rect.width - object.offsetWidth);
  const maxY = Math.max(1, rect.height - object.offsetHeight);
  touchLayout[touchLayoutDrag.key] = {
    ...touchLayout[touchLayoutDrag.key],
    x: clamp(event.clientX - rect.left - object.offsetWidth / 2, 0, maxX) / maxX,
    y: clamp(event.clientY - rect.top - object.offsetHeight / 2, 0, maxY) / maxY
  };
  renderTouchPreview(object);
  applyMobileTouchLayout();
});
touchConfigStage.addEventListener("pointerup", finishTouchLayoutDrag);
touchConfigStage.addEventListener("pointercancel", finishTouchLayoutDrag);
enemyCodexButton.addEventListener("click", () => {
  renderEnemyCodex();
  menu.classList.add("hidden");
  enemyCodexPanel.classList.remove("hidden");
});
enemyCodexCloseButton.addEventListener("click", closeEnemyCodex);
enemyCodexPanel.addEventListener("click", event=>{if (event.target===enemyCodexPanel) closeEnemyCodex();});
rankingButton.addEventListener("click", openRankingPanel);
rankingPanel.addEventListener("click", event=>{if (event.target===rankingPanel) closeRankingPanel();});
rankingModeSelect.addEventListener("change", renderRankingPanel);
rankingPlayerSelect.addEventListener("change", renderRankingPanel);
rankingRaceVersion.addEventListener("change", renderRankingPanel);
rankingCloseButton.addEventListener("click", closeRankingPanel);

rangeShopItems.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-range-index][data-range-player][data-range-action]");
  if (!button) return;
  const index = Number(button.dataset.rangeIndex);
  const playerId = Number(button.dataset.rangePlayer);
  setRangeShopSelection(playerId, index);
  if (button.dataset.rangeAction === "buy") buyRangeItem(index, playerId);
  else sellRangeItem(index, playerId);
});
rangeShopOpenButton.addEventListener("click", openRangeShop);
rangeShopCloseButton.addEventListener("click", closeRangeShop);
pausedRangeShopButton.addEventListener("click", openRangeShop);
resumeButton.addEventListener("click", resumeGame);
returnToMenuButton.addEventListener("click", returnToMenu);

shopOffersElement.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-shop-index][data-shop-player]");
  if (button) {
    const index = Number(button.dataset.shopIndex);
    const playerId = Number(button.dataset.shopPlayer);
    setShopSelection(playerId, index);
    buyShopOffer(index, playerId);
  }
});
shopContinueButton.addEventListener("click", continueFromShop);
duelRewardList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-duel-reward-choice]");
  if (button) chooseDuelReward(Number(button.dataset.duelRewardChoice));
});

fullscreenButton.addEventListener("click", toggleFullscreen);
expFullscreenEnter.addEventListener("click",toggleFullscreen);
expFullscreenExit.addEventListener("click",toggleFullscreen);
document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("webkitfullscreenchange", updateFullscreenButton);
startButton.addEventListener("click", () => startGame());

window.addEventListener("keydown", (event) => {
  if (game.mode === "expedition" && game.state === "playing") {
    if (!event.ctrlKey && !event.metaKey) event.preventDefault();
    if (!event.repeat) pressExpInput(event.code);
    return;
  }
  if (completeKeyCapture(event)) return;
  if (gamepadCapture && event.code === "Escape") {
    event.preventDefault();
    cancelGamepadCapture();
    return;
  }
  if (activeTitleDialog()) return;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();
  if (["shop", "rangeShop", "duelReward"].includes(game.state)) {
    if (!event.repeat && handleStandardShopKey(event)) event.preventDefault();
    return;
  }
  if (!event.repeat) {
    if (event.code === "Escape" && !enemyCodexPanel.classList.contains("hidden")) {
      closeEnemyCodex();
      return;
    }
    if (event.code === "Escape" && !rankingPanel.classList.contains("hidden")) {
      closeRankingPanel();
      return;
    }
    if (event.code === "Escape" && ["playing", "paused"].includes(game.state)) {
      if (game.state === "playing") pauseGame();
      else resumeGame();
      return;
    }
    if (game.state === "playing") pressStandardInput(event.code);
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => {
  keys.clear();
  mouse.down = false;
  mouse.rightDown = false;
});
canvas.addEventListener("pointerdown",event=>{
  if(event.pointerType!=="touch" || !mobileTouchInputActive())return;
  event.preventDefault();
  const p=touchPlayer();
  if(!p||p.dead||game.expedition?.victory>0)return;
  const best = aimTargetAtPointer(p, event);
  p.touchTarget=best===p.touchTarget?null:best;
});
canvas.addEventListener("pointermove", (event) => {
  if(event.pointerType==="touch"&&mobileTouchInputActive())return;
  mouse.x = event.clientX;
  mouse.y = event.clientY;
});
canvas.addEventListener("mousedown", (event) => {
  if (game.state !== "playing" || event.sourceCapabilities?.firesTouchEvents) return;
  event.preventDefault();
  const code = "Mouse" + event.button;
  if (game.mode === "expedition") pressExpInput(code);
  else {
    pressStandardInput(code);
    if (event.button === 0) mouse.down = true;
    if (event.button === 2) mouse.rightDown = true;
  }
  if (event.button !== 0 || game.state !== "playing" || game.expedition?.victory > 0) return;
  const player = game.players[0];
  if (!player || player.controlType !== "keyboard" || player.dead || !keyboardAutoAimActive(player)) return;
  const target = aimTargetAtPointer(player, event, AUTO_AIM_RANGE);
  player.autoAimSelection = target === player.autoAimSelection ? null : target;
});
window.addEventListener("mouseup", (event) => {
  keys.delete("Mouse" + event.button);
  if (event.button === 0) mouse.down = false;
  if (event.button === 2) mouse.rightDown = false;
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
window.addEventListener("gamepadconnected", (event) => {
  game.gamepads.set(event.gamepad.index, true);
});
window.addEventListener("gamepaddisconnected", (event) => {
  game.gamepads.delete(event.gamepad.index);
});

window.addEventListener("pagehide", () => {
  if (game.expedition && game.mode === "expedition") saveExpRun();
});

window.addEventListener("keydown", event => {
  if(event.target?.matches?.("input.volume-value") && event.code!=="Tab"){
    event.stopImmediatePropagation();
    if(["Enter","NumpadEnter","Escape"].includes(event.code)){
      event.preventDefault();
      event.target.blur();
    }
    return;
  }
  if (expFiles) {
    event.stopImmediatePropagation();
    event.preventDefault();
    const bindings = expKeys(expFiles.title ? 1 : expMenu.keyboardOwner);
    const action = Object.keys(expMenuCommands).find(k => bindings[k] === event.code);
    const cmd = event.code === "Tab" ? (event.shiftKey ? "reverse" : "tab") :
      expMenuCommands[action] || ({ Escape:"back", Enter:"confirm", ArrowUp:"up", ArrowDown:"down" })[event.code];
    if (cmd && !event.repeat) expFileCommand(cmd);
    return;
  }
  if (game.state !== "expeditionLoadout") return;
  event.stopImmediatePropagation();
  if (expAtlas) {
    expMenu.device = "keyboard";
    refreshExpTutorialSpotlight();
    event.preventDefault();
    const bindings = expKeys(expAtlas.owner);
    const action = Object.keys(expMenuCommands).find(k => bindings[k] === event.code);
    const cmd = event.code === "Tab" ? (event.shiftKey ? "reverse" : "tab")
      : event.code === bindings.map ? "resume" : expMenuCommands[action];
    if (cmd && (!event.repeat || ["left","right","up","down"].includes(cmd))) expAtlas.command(cmd, true);
    return;
  }
  const owners = expMenu.store === "cards" || expMenu.town === "cardGuide" ? [expMenu.keyboardOwner] :
    (expMenu.store || expMenu.town) ? [game.players[expMenu.player].id] :
    [expMenu.keyboardOwner, ...game.players.filter(p => p.controlType === "keyboard").map(p => p.id)];
  const owner = owners.find(id => (expMenu.store && expKeys(id).interact === event.code)
    || Object.keys(expMenuCommands).some(a => expKeys(id)[a] === event.code));
  const action = owner && (Object.keys(expMenuCommands).find(a => expKeys(owner)[a] === event.code)
    || (expMenu.store && expKeys(owner).interact === event.code ? "confirm" : null));
  if (owner) expMenu.keyboardOwner = owner;
  if (owner || event.code === "Tab") {
    expMenu.device = "keyboard";
    renderExpMenuClose();
  }
  if (event.code === "Tab") {
    event.preventDefault();
    const buttons = [...(expMenu.town ? expeditionLoadoutPlayers : expeditionLoadoutPanel).querySelectorAll("button:enabled,input.volume-value")];
    if (expMenu.store === "cards") {
      const visible = buttons.filter(button => button.getClientRects().length && !button.closest("[inert]")
        && (!expCardShop?.pendingUpgrade || ["cancel-upgrade", "confirm-upgrade"].includes(button.dataset.cardFocus)));
      const index = visible.indexOf(document.activeElement);
      focusExpButton(visible[(index < 0 ? (event.shiftKey ? visible.length - 1 : 0)
        : (index + (event.shiftKey ? -1 : 1) + visible.length) % visible.length)], true);
      return;
    }
    const index = buttons.indexOf(document.activeElement);
    focusExpButton(buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length], true);
  } else {
    event.preventDefault();
    if (action && (!event.repeat || event.code.startsWith("Arrow"))) navigateExpMenu(expMenuCommands[action]);
  }
}, true);
window.addEventListener("keydown",e=>{
  if(game.expedition?.victory&&e.code==="Enter"){
    e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)skipOutro();
  }
},true);
window.addEventListener("pointerdown",e=>{
  if(!game.expedition?.victory)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.clientY>innerHeight*.78)skipOutro();
},true);
window.addEventListener("resize",paintExpMap);
window.addEventListener("blur",()=>{
  expeditionBlurred=true;
  if(game.mode==="expedition") {
    cancelExpeditionTouches();
    resetExpInput();
    expAtlas?.cancelDrag?.();
  }
});
function restoreExpeditionFocus() {
  if (document.hidden) return;
  expeditionBlurred = false;
  updateMobileTouchUI();
}
window.addEventListener("focus",restoreExpeditionFocus);
window.addEventListener("pageshow",restoreExpeditionFocus);
document.addEventListener("visibilitychange",()=>{
  if (document.hidden) {
    if(game.mode==="expedition") {
      cancelExpeditionTouches();
      resetExpInput();
      expAtlas?.cancelDrag?.();
    }
  } else restoreExpeditionFocus();
});
for (const event of ["pointerdown","keydown"]) window.addEventListener(event,()=>{
  // Touch browsers can deliver new input without sending a matching window focus event.
  if (!document.hidden) expeditionBlurred=false;
},true);

window.addEventListener("keydown", (event) => {
  if (event.code === "Escape" && (game.state === "won" || game.state === "lost")) returnToMenu();
});

const bgmInput=document.getElementById("expMusicVolume");
const bgm=new Audio();
bgm.loop=true;
bindVolumeField(document.getElementById("expMusicValue"),bgmInput);
try { bgmInput.value=localStorage.getItem("rp.expedition.music")??"30"; } catch {}
musicVolume();
bgmInput.addEventListener("input",()=>{
  musicVolume();
  try {localStorage.setItem("rp.expedition.music",bgmInput.value)} catch {}
});
for(const event of ["pointerdown","keydown","touchend"])
  window.addEventListener(event,()=>{if(bgmBlocked)playFieldMusic()},{capture:true});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden)bgm.pause();
  else if(bgmTrack)playFieldMusic();
});
bgm.addEventListener("error",()=>{
  if(Object.values(bossMusic).includes(bgmTrack)&&bgm.currentSrc.endsWith("/"+bgmTrack+".wav")){
    unavailableBossTracks.add(bgmTrack);syncFieldMusic();
  }
});

achievements.initialize();
restoreTitleMode();
showModeDevices();
updateModeOptions();
requestAnimationFrame(frame);
