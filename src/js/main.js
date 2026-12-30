"use strict";

// DOM references, event registration and startup in execution order.

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const mobileTouch = document.querySelector("#mobileTouch");
const touchLayoutElements = [...mobileTouch.querySelectorAll("[data-touch-layout]")];
const touchStick = document.querySelector("#touchStick");
const touchStickKnob = document.querySelector("#touchStickKnob");
const touchSkillButton = document.querySelector("#touchSkill");
const touchHealButton = document.querySelector('[data-touch-action="heal"]');
const touchFireButton = document.querySelector('[data-touch-action="fire"]');
const touchParryButton = document.querySelector('[data-touch-action="parry"]');
const touchReloadButton = document.querySelector('[data-touch-action="reload"]');
const touchGrenadeButton = document.querySelector('[data-touch-action="grenade"]');
const touchWeaponButton = mobileTouch.querySelector('[data-touch-action="weapon"]');
const touchMapButton = mobileTouch.querySelector('[data-touch-action="map"]');
const touchInteractButton = document.querySelector('[data-touch-action="interact"]');
const touchPauseButton = document.querySelector("#touchPause");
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
const titlePlayerBadge = document.querySelector("#titlePlayerBadge");
const playerNameInput = document.querySelector("#playerName");
const playerPresetSelect = document.querySelector("#playerPresetSelect");
const savePlayerPresetButton = document.querySelector("#savePlayerPresetButton");
const playerPresetStatus = document.querySelector("#playerPresetStatus");
const sfxVolumeInput = document.querySelector("#sfxVolume");
const sfxVolumeValue = document.querySelector("#sfxVolumeValue");
const playerCountSelect = document.querySelector("#playerCount");
const control1Select = document.querySelector("#control1");
const control2Select = document.querySelector("#control2");
const languageSelect = document.querySelector("#languageSelect");
const controllerStatus = document.querySelector("#controllerStatus");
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
const rankingPartySelect = document.querySelector("#rankingParty");
const rankingPlayerSelect = document.querySelector("#rankingPlayer");
const rankingRaceVersion = document.querySelector("#rankingRaceVersion");
const rankingStatus = document.querySelector("#rankingStatus");
const rankingList = document.querySelector("#rankingList");
const rankingCloseButton = document.querySelector("#rankingClose");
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
const expConfig = document.querySelector("#expConfig");
let expBindings = cleanExpBindings();
bindVolumeField(sfxVolumeValue,sfxVolumeInput);

sfxVolumeInput.addEventListener("input", () => {
  audioState.volume = clamp(Number(sfxVolumeInput.value) / 100, 0, 1);
  applySfxVolume();
  saveSfxVolume();
});
loadSfxVolume();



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
    if ((action === "map")) return;
    if ((action === "interact")) {
      const p = touchPlayer();
      revivePress = !!p && !p.dead && !!expAlly(p);
      if (!revivePress) return;
      p.expeditionInteractDown = true;
    }
    event.preventDefault();
    if ((action === "weapon")) {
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
    if ((button.hidden || !mobileTouchInputActive())) return;
    const p = touchPlayer();
    if (!p || p.dead) return;
    if (action === "map") openExpMap(p);
    else if ((!event.detail || !revivePress) && !expAlly(p)) interactExpSite(p);
  });
});

touchPauseButton.addEventListener("click", (event) => {
  if (touchPauseButton.hidden || !mobileTouchInputActive()) return;
  event.preventDefault();
  expMenu.openedBy = touchPlayer()?.id;
  expMenu.openedWith = "touch";
  pauseGame();
});
gameOverContinueButton.addEventListener("click", () => {
  startGame();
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

initializeLanguage();
refreshProfileSettings();
setupTitleDialogs();
setupTitleLaunch();
refreshTitleStarts();
expTestLab.initialize();

languageSelect.addEventListener("change", () => {
  currentLanguage = saveLanguagePreference(languageSelect.value);
  applyLanguage();
  refreshTitleStarts();
});
playerNameInput.addEventListener("change", () => {
  const name = getPlayerDisplayName();
  if (Object.hasOwn(playerPresets, name)) loadPlayerPreset(name);
  else {
    activePresetName = "";
    refreshPlayerPresetOptions();
    playerPresetStatus.textContent = expText(`「${name}」の保存設定はありません。現在の設定を保存できます。`,
      `No preset for ${name}. You can save the current controls.`);
  }
});
playerPresetSelect.addEventListener("change", () => {
  if (!playerPresetSelect.value) {
    activePresetName = "";
    playerPresetStatus.textContent = expText("名前を入力すると新しい操作設定を保存できます。",
      "Enter a player name to save a new preset.");
    return;
  }
  loadPlayerPreset(playerPresetSelect.value);
});
savePlayerPresetButton.addEventListener("click", saveCurrentPlayerPreset);
document.querySelector("#playerTwoName").addEventListener("change", event => {
  const input = event.target;
  input.value = normalizePlayerName(input.value || "P2");
  try { profileStorage.setItem(profileP2NameKey,input.value); }
  catch { playerPresetStatus.textContent = profileStorageError(); }
});
enemyCodexButton.addEventListener("click", () => {
  renderEnemyCodex();
  menu.classList.add("hidden");
  enemyCodexPanel.classList.remove("hidden");
});
enemyCodexCloseButton.addEventListener("click", closeEnemyCodex);
enemyCodexPanel.addEventListener("click", event=>{if (event.target===enemyCodexPanel) closeEnemyCodex();});
rankingButton.addEventListener("click", openRankingPanel);
rankingPanel.addEventListener("click", event=>{if (event.target===rankingPanel) closeRankingPanel();});
rankingPartySelect.addEventListener("change", renderRankingPanel);
rankingPlayerSelect.addEventListener("change", renderRankingPanel);
rankingRaceVersion.addEventListener("change", renderRankingPanel);
rankingCloseButton.addEventListener("click", closeRankingPanel);

fullscreenButton.addEventListener("click", toggleFullscreen);
expFullscreenEnter.addEventListener("click",toggleFullscreen);
expFullscreenExit.addEventListener("click",toggleFullscreen);
document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("webkitfullscreenchange", updateFullscreenButton);

window.addEventListener("keydown", (event) => {
  if ((game.state === "playing")) {
    if (!event.ctrlKey && !event.metaKey) event.preventDefault();
    if (!event.repeat) pressExpInput(event.code);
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
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => {
  keys.clear();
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
  pressExpInput(code);
  if (event.button !== 0 || game.state !== "playing" || game.expedition?.victory > 0) return;
  const player = game.players[0];
  if (!player || player.controlType !== "keyboard" || player.dead || !keyboardAutoAimActive(player)) return;
  const target = aimTargetAtPointer(player, event, AUTO_AIM_RANGE);
  player.autoAimSelection = target === player.autoAimSelection ? null : target;
});
window.addEventListener("mouseup", (event) => {
  keys.delete("Mouse" + event.button);
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
window.addEventListener("gamepadconnected", (event) => {
  game.gamepads.set(event.gamepad.index, true);
});
window.addEventListener("gamepaddisconnected", (event) => {
  game.gamepads.delete(event.gamepad.index);
});

window.addEventListener("pagehide", () => {
  if (game.expedition && true) saveExpRun();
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
  if (titleGuide.open) {
    const bindings = expKeys(expMenu.keyboardOwner);
    if (["Escape", bindings.back, bindings.cancel, bindings.pause, bindings.confirm].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) titleGuide.close();
    }
    return;
  }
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
  const owners = expMenu.store === "cards" ? [expMenu.keyboardOwner] :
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
  cancelExpeditionTouches();
  resetExpInput();
  expAtlas?.cancelDrag?.();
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
    cancelExpeditionTouches();
    resetExpInput();
    expAtlas?.cancelDrag?.();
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
setupProfileDialog();
requestAnimationFrame(frame);
