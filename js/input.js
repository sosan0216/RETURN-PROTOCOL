"use strict";

// Keyboard, gamepad, touch input and binding configuration.

let normalTouchSizeSync = null;
let touchLayoutVisibility = "";
const AUTO_AIM_RANGE = 650;
const expKeys = id => expBindings.keyboard["p" + id];
const expPad = id => expBindings.gamepad["p" + id];

// Pause is available in both contexts. A combat action and a menu action may share a button.
function expConflict(bindings, action, value, sharedKeyboard = false) {
  return Object.keys(bindings).find(other => {
    if (bindings[other] !== value) return false;
    if (other === action) return sharedKeyboard && !expMenuCommands[action];
    return action === "pause" || other === "pause" || !!expMenuCommands[action] === !!expMenuCommands[other];
  });
}

function cleanExpBindings(saved) {
  const clean = copyKeyBindings(expDefaults);
  for (const p of ["p1", "p2"]) {
    const type = saved?.controlTypes?.[p];
    if (["keyboard", "gamepad", "touch"].includes(type)) clean.controlTypes[p] = type;
    for (const device of ["keyboard", "gamepad"]) {
      const bindings = clean[device][p];
      for (const action of Object.keys(bindings)) {
        const value = saved?.[device]?.[p]?.[action];
        if (device === "keyboard" ? typeof value === "string" && /^[a-zA-Z0-9]{1,40}$/.test(value)
          : Number.isInteger(value) && value >= 0 && value < 32) bindings[action] = value;
      }
      // Preserve older keyboard presets that already use the new assist key.
      if (device==="keyboard" && !saved?.keyboard?.[p]?.autoAim) {
        const used = new Set();
        for (const id of ["p1","p2"]) {
          const layout = {...clean.keyboard[id], ...saved?.keyboard?.[id]};
          for (const [action,key] of Object.entries(layout)) {
            if (id!==p || action!=="autoAim") used.add(key);
          }
        }
        bindings.autoAim = [bindings.autoAim, ...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ",letter=>"Key"+letter),
          ...Array.from("0123456789",digit=>"Digit"+digit)].find(key=>!used.has(key)) || bindings.autoAim;
      }
      if (Object.keys(bindings).some(a => expConflict(bindings, a, bindings[a])))
        clean[device][p] = { ...expDefaults[device][p] };
    }
    for (const key of Object.keys(expTouchDefaults)) {
      const layout = saved?.touch?.[p];
      const pos = key === "weapon" ? [layout?.weapon, layout?.weaponPrev, layout?.weaponNext]
        .find(item => Number.isFinite(item?.x) && Number.isFinite(item?.y)) : layout?.[key];
      if (Number.isFinite(pos?.x) && Number.isFinite(pos?.y))
        clean.touch[p][key] = { x: clamp(pos.x, 0, 1), y: clamp(pos.y, 0, 1), size: touchSizePercent(pos) };
      else clean.touch[p][key].size = touchSizePercent(expTouchDefaults[key]);
    }
    clean.touch[p].fire.showButton=saved?.touch?.[p]?.fire?.showButton===true;
    clean.touch[p].reload.showButton=saved?.touch?.[p]?.reload?.showButton===true;
  }
  if (clean.controlTypes.p1 === "touch" && clean.controlTypes.p2 === "touch") clean.controlTypes.p2 = "keyboard";
  return clean;
}

function touchPlayer() {
  if (game.mode === "expedition") return game.players.find(p => p.controlType === "touch") || game.players[0];
  return game.players[0];
}

function mobileTouchPlayer() {
  const player = touchPlayer();
  const touchSelected = player?.controlType === "touch";
  const gamepadFallback = touchDevice && player?.controlType === "gamepad"
    && !readGamepad(player.gamepadSlot, player.id);
  return touchSelected || gamepadFallback ? player : null;
}

function mobileTouchInputActive() {
  return !!mobileTouchPlayer() && game.state === "playing" && !touchPortrait.matches;
}

function expActionState(p) {
  const s = game.expedition;
  const step = trainingStep(p);
  const weaponId = expeditionWeaponId(p);
  const weapon = EXPEDITION_WEAPONS[weaponId];
  const playable = game.state === "playing" && !p.dead && !s.victory;
  const free = playable && !s.drill;
  const practiceHeal = practicingHeal(p);
  const needsHeal = p.hp < p.maxHp && (p.healCharges > 0 || practiceHeal || (s.lab && expTestLab.assist("healing")));
  const site = free && !s.combatLocked && nearExpSite(p);
  const ally = free && expAlly(p);
  const needsReload = !!weapon && weapon.magazine !== null && !p.expeditionLoadout.reloads[weaponId]
    && expeditionAmmo(p) < expeditionWeapon(p,weaponId).magazine;
  const doingAimLesson = !s.story.tutorialDone && s.currentRoomId === "start"
    && step === 1 && s.story.orientation[p.id-1] === "assist";
  const doingFireLesson = !s.story.tutorialDone && s.currentRoomId === "arms" && step === 7;
  const equipping = !s.story.tutorialDone && s.currentRoomId === "arms" && (step === 3 || step === 4);
  const doingMapLesson = !s.story.gate && s.currentRoomId === "evade";
  const dodgeLesson = free && !s.combatLocked && dodgeTutorialPlayers().length > 0;
  return {
    skill: free && !!p.activeSkill && expeditionCards.skillReady(p) && (s.story.tutorialDone || step >= 13),
    grenade: free && s.grenadesUnlocked && (p.expeditionLoadout.grenades > 0 || (s.lab && expTestLab.assist("grenades"))),
    heal: free && needsHeal,
    reload: free && needsReload,
    fire: free && !!weapon && (s.story.tutorialDone || step >= 7),
    autoAim: free && (!!weapon || doingAimLesson),
    parry: playable && (!s.drill || s.drill.p === p && !s.drill.success),
    map: free && expMapUnlocked(),
    weapon: free && p.expeditionLoadout.slots.every(Boolean),
    interact: ally || site,
    pause: !s.victory && (s.ownedWeapons.length > 0 || dodgeLesson),
    cues: {
      heal: needsHeal,
      reload: needsReload && expeditionAmmo(p) === 0,
      fire: doingFireLesson,
      autoAim: doingAimLesson,
      parry: playable && expParryCue(p),
      map: doingMapLesson && p.id === 1,
      interact: !!(ally || site),
      pause: equipping || dodgeLesson
    },
    ally, site
  };
}

function updateMobileTouchUI() {
  const player = mobileTouchPlayer();
  const visible = !!player && game.state === "playing";
  const layoutChanged = visible && !mobileTouch.classList.contains("is-active");
  mobileTouch.classList.toggle("exp-touch", game.mode === "expedition");
  mobileTouch.classList.toggle("is-active", visible);
  expMenuOpen.hidden = visible || game.mode !== "expedition" || game.state !== "playing";
  if (!expMenuOpen.hidden) {
    const label = expBindingLabel(expKeys(game.players.find(p => p.controlType === "keyboard")?.id || 1).pause) + "　MENU";
    if (expMenuOpen.textContent !== label) expMenuOpen.textContent = label;
  }
  rangeShopOpenButton.classList.toggle("mobile-hidden", visible && game.mode === "range");
  if (!visible || touchPortrait.matches) resetMobileTouchInput();
  const expedition = game.mode === "expedition" ? game.expedition : null;
  updateExpMinimap(expedition,visible);
  const layout=expedition?expBindings.touch["p"+(player?.id||1)]:touchLayout;
  const state = visible && expedition ? expActionState(player) : null;
  touchFireButton.hidden = !player || game.mode === "shield" || !layout.fire.showButton || !!(expedition && !state?.fire);
  touchParryButton.hidden = !player || game.mode === "shield" || !!(expedition && !state?.parry);
  touchVaultButton.hidden = !player || game.mode === "expedition";
  touchReloadButton.hidden = !state?.reload || !layout.reload.showButton;
  touchGrenadeButton.hidden = !state?.grenade;
  touchWeaponButton.hidden = !state?.weapon;
  touchMapButton.hidden = !state?.map;
  touchPauseButton.hidden = !!expedition && !state?.pause;
  touchInteractButton.hidden = !state?.interact;
  const interactLabel = state?.ally ? expText("蘇生","Revive") : state?.site?.kind === "npc" ? expText("話す","Talk") : "USE";
  if (touchInteractButton.textContent !== interactLabel) {
    touchInteractButton.textContent = interactLabel;
    touchInteractButton.setAttribute("aria-label", interactLabel);
  }
  touchRangeShopButton.hidden = !player || game.mode !== "range";
  touchHealButton.hidden = !player || (player.healCharges <= 0 && !practicingHeal(player))
    || !!(expedition && (player.dead || expedition.victory || expedition.drill));
  touchSkillButton.hidden = !player || (expedition ? !state?.skill : !player.activeSkill);
  for (const [button, pointerId] of mobileTouchState.buttonPointers) {
    if (button.hidden || button.disabled) finishTouchButton(button, pointerId);
  }
  for (const button of [touchHealButton,touchReloadButton,touchFireButton,touchParryButton,touchMapButton,touchInteractButton,touchPauseButton]) {
    const action = button.dataset.touchLayout;
    button.classList.toggle("is-cued", !button.hidden && !!state?.cues[action]);
  }
  touchHealCount.textContent = player && practicingHeal(player) ? "+1"
    : !player ? "×0"
    : expedition ? player.healCharges + "/" + expeditionCards.supplyCapacity(player, "heal") : `×${player.healCharges}`;
  const skillLabels = { autoParry: "AUTO", dodge: "DODGE", armor: "ARMOR" };
  touchSkillButton.textContent = skillLabels[player?.activeSkill] || "SKILL";
  touchFireButton.textContent = player?.upgrades.beam > 0 ? "BEAM" : "FIRE";
  if (player?.expeditionLoadout) {
    touchGrenadeButton.textContent = `G${player.expeditionLoadout.grenades}/${expeditionCards.supplyCapacity(player, "grenade")}`;
  }
  const layoutVisibility = touchLayoutElements.map(element => element.hidden ? "0" : "1").join("");
  if (visible && (layoutChanged || layoutVisibility !== touchLayoutVisibility)) applyMobileTouchLayout();
  touchSkillButton.title = player?.activeSkill
    ? (game.mode === "expedition" ? expText(...EXP_ACTIVES[player.activeSkill].name) : ACTIVE_SKILLS[player.activeSkill].name) : "スキル未装備";
}

function getPlayerKeyBindings(playerId) {
  return keyBindings[`p${playerId}`] || DEFAULT_KEY_BINDINGS[`p${playerId}`];
}

function getPlayerGamepadBindings(playerId) {
  return gamepadBindings[`p${playerId}`] || DEFAULT_GAMEPAD_BINDINGS[`p${playerId}`];
}

function inputActionLabel(action, actions) {
  const item = actions.find((candidate) => candidate.id === action);
  if (action === "interact") return expText("インタラクト・購入", "Interact / buy");
  const expAction = action === "aim" ? "autoAim" : action;
  if (item?.labelKey) return t(item.labelKey);
  if (expLabels[expAction]) return expActionName(expAction);
  const labels = {
    vault: ["壁越え", "Vault"], rangeShop: ["射撃場ショップ", "Shooting Range shop"],
    sell: ["射撃場で売却", "Sell in Shooting Range"]
  };
  return labels[action] ? expText(...labels[action]) : item?.label || action;
}

function gamepadButtonLabel(index) {
  const direction = ["↑","↓","←","→"][index-12];
  if (direction) return expText("十字キー","D-pad ") + direction;
  return ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Back", "Start", "L3", "R3"][index]
    || `Button ${index + 1}`;
}

function formatKeyCode(code) {
  if (!code) return "—";
  if (code.startsWith("Mouse")) return expBindingLabel(code);
  const labels = {
    Space: "Space", ShiftLeft: expText("左Shift","Left Shift"), ShiftRight: expText("右Shift","Right Shift"),
    ControlLeft: expText("左Ctrl","Left Ctrl"), ControlRight: expText("右Ctrl","Right Ctrl"),
    AltLeft: expText("左Alt","Left Alt"), AltRight: expText("右Alt","Right Alt"),
    ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
    Enter: "Enter", NumpadEnter: "Num Enter", Escape: "Esc", Tab: "Tab"
  };
  if (labels[code]) return labels[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  return code;
}

function autoAimUsesToggle(player) {
  return autoAimModes[player.controlType]?.[player.id - 1] === "toggle";
}

function autoAimModePicker(parent, modes, device, id, onChange) {
  const row = expElement(parent, "div", "key-config-row");
  const label = expElement(row, "span", "", expText("自動照準の操作", "Auto aim activation"));
  const updateLabel = () => {
    const toggle = modes[device][id - 1] === "toggle";
    button.textContent = toggle ? expText("切り替え", "Toggle") : expText("長押し", "Hold");
    button.setAttribute("aria-label", "P" + id + " · " + label.textContent + " · " + button.textContent);
  };
  const button = expButton(row, "", () => {
    modes[device][id - 1] = modes[device][id - 1] === "hold" ? "toggle" : "hold";
    if (modes === autoAimModes) {
      saveAutoAimModes();
      updateActivePlayerPreset();
    }
    updateLabel();
    onChange?.();
  }, "secondary-button");
  button.dataset.aimMode = device + "-" + id;
  updateLabel();
}

function renderKeyConfig() {
  keyConfigPlayers.replaceChildren();
  for (const playerId of [1, 2]) {
    const section = document.createElement("section");
    section.className = "key-config-player";
    const heading = document.createElement("h3");
    heading.textContent = `P${playerId}`;
    section.append(heading);
    autoAimModePicker(section, autoAimModes, "keyboard", playerId);
    for (const action of KEY_ACTIONS) {
      if (expOnlyActions.includes(action.id) || (playerId === 1 && action.id.startsWith("aim") && action.id !== "aim")) continue;
      const row = document.createElement("label");
      row.className = "key-config-row";
      const title = document.createElement("span");
      title.textContent = inputActionLabel(action.id, KEY_ACTIONS);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = formatKeyCode(getPlayerKeyBindings(playerId)[action.id]);
      button.addEventListener("click", () => beginKeyCapture(playerId, action.id, button));
      row.append(title, button);
      section.append(row);
    }
    addStandardReset(section, () => {
      keyCapture = null;
      keyBindings[`p${playerId}`] = copyKeyBindings(DEFAULT_KEY_BINDINGS[`p${playerId}`]);
      autoAimModes.keyboard[playerId - 1] = "hold";
      saveAutoAimModes();
      renderKeyConfig();
      keyConfigStatus.textContent = t("controls.resetDone");
    });
    keyConfigPlayers.append(section);
  }
}

function renderGamepadConfig() {
  gamepadConfigPlayers.replaceChildren();
  for (const playerId of [1, 2]) {
    const section = document.createElement("section");
    section.className = "key-config-player";
    const heading = document.createElement("h3");
    heading.textContent = `P${playerId}`;
    section.append(heading);
    autoAimModePicker(section, autoAimModes, "gamepad", playerId);
    for (const action of GAMEPAD_ACTIONS) {
      if (expOnlyActions.includes(action.id)) continue;
      const row = document.createElement("div");
      row.className = "key-config-row";
      const title = document.createElement("span");
      title.textContent = inputActionLabel(action.id, GAMEPAD_ACTIONS);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = gamepadButtonLabel(getPlayerGamepadBindings(playerId)[action.id]);
      button.addEventListener("click", () => beginGamepadCapture(playerId, action.id, button));
      row.append(title, button);
      section.append(row);
    }
    addStandardReset(section, () => {
      gamepadCapture = null;
      gamepadBindings[`p${playerId}`] = copyKeyBindings(DEFAULT_GAMEPAD_BINDINGS[`p${playerId}`]);
      autoAimModes.gamepad[playerId - 1] = "hold";
      saveAutoAimModes();
      renderGamepadConfig();
      gamepadConfigStatus.textContent = t("controls.resetDone");
    });
    gamepadConfigPlayers.append(section);
  }
}

function addStandardReset(section, reset) {
  const button = expButton(section, t("controls.reset"), () => {
    if (!confirm(t("controls.resetConfirm"))) return;
    reset();
    updateActivePlayerPreset();
  }, "secondary-button");
  button.type = "button";
}

function beginGamepadCapture(playerId, action, button) {
  keyCapture = null;
  gamepadCapture = { playerId, action, button, armed: false, previous: new Set() };
  button.textContent = expText("入力待ち…", "Waiting for input…");
  gamepadConfigStatus.textContent = `P${playerId} · ${inputActionLabel(action, GAMEPAD_ACTIONS)} · ` +
    expText("ボタンをいったん離してから、割り当てるボタンを押してください。", "Release held buttons, then press the button to assign.");
}

function cancelGamepadCapture(message = expText("割り当てをキャンセルしました。","Assignment canceled.")) {
  gamepadCapture = null;
  gamepadConfigStatus.textContent = message;
  renderGamepadConfig();
}

function pollGamepadCapture() {
  if (!gamepadCapture) return false;
  const pads = getConnectedGamepads();
  if (!pads.length) {
    gamepadConfigStatus.textContent = expText("コントローラーを接続し、ボタンを押してください。","Connect a controller and press a button.");
    return true;
  }
  const pressed = new Set();
  pads.forEach((pad, padIndex) => {
    (pad.buttons || []).forEach((button, buttonIndex) => {
      if (button && (button.pressed || button.value > 0.5)) pressed.add(`${padIndex}:${buttonIndex}`);
    });
  });
  if (!gamepadCapture.armed) {
    gamepadCapture.previous = pressed;
    if (pressed.size === 0) {
      gamepadCapture.armed = true;
      gamepadConfigStatus.textContent = expText("割り当てるボタンを押してください。","Press the button to assign.");
    }
    return true;
  }
  for (const key of pressed) {
    if (gamepadCapture.previous.has(key)) continue;
    const button = Number(key.split(":")[1]);
    const { playerId, action } = gamepadCapture;
    getPlayerGamepadBindings(playerId)[action] = button;
    gamepadCapture = null;
    renderGamepadConfig();
    gamepadConfigStatus.textContent = `P${playerId}: ${inputActionLabel(action, GAMEPAD_ACTIONS)} → ${gamepadButtonLabel(button)}`;
    updateActivePlayerPreset();
    return true;
  }
  gamepadCapture.previous = pressed;
  return true;
}

function beginKeyCapture(playerId, action, button) {
  gamepadCapture = null;
  keyCapture = { playerId, action, button };
  button.textContent = expText("入力待ち…", "Waiting for input…");
  keyConfigStatus.textContent = `P${playerId} · ${inputActionLabel(action, KEY_ACTIONS)} · ` +
    expText("割り当てるキーを押してください。Escで取消。","Press the key to assign. Esc cancels.");
  button.focus();
}

function completeKeyCapture(event) {
  if (!keyCapture) return false;
  if (menu.classList.contains("hidden") || keyConfigPanel.classList.contains("hidden")) {
    keyCapture = null;
    return false;
  }
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.code === "Escape") {
    keyCapture = null;
    renderKeyConfig();
    keyConfigStatus.textContent = expText("キー変更を取り消しました。","Key assignment canceled.");
    return true;
  }
  if (!event.code || event.code === "Unidentified") return true;
  return assignStandardKey(event.code);
}

function assignStandardKey(code) {
  const { playerId, action } = keyCapture;
  const bindings = getPlayerKeyBindings(playerId);
  const usable = item => !expOnlyActions.includes(item.id);
  const conflict = KEY_ACTIONS.find(item => usable(item) && item.id !== action && bindings[item.id] === code);
  if (conflict) {
    keyConfigStatus.textContent = expText("使用中の入力 ", "Already assigned: ") + inputActionLabel(conflict.id, KEY_ACTIONS);
    return true;
  }
  const other = playerId === 1 ? 2 : 1;
  if (playerCountSelect.value === "2" && Object.values(normalDevices).every(type => type === "keyboard")
    && KEY_ACTIONS.some(item => usable(item) && getPlayerKeyBindings(other)[item.id] === code)) {
    keyConfigStatus.textContent = expText("入力は既に使用中です。", "Input already used by ") + " P" + other;
    return true;
  }
  bindings[action] = code;
  keyCapture = null;
  renderKeyConfig();
  keyConfigStatus.textContent = `P${playerId}: ${inputActionLabel(action, KEY_ACTIONS)} → ${formatKeyCode(code)}`;
  updateActivePlayerPreset();
  return true;
}

function labelBindingScope() {
  bindingScope.options[0].textContent = expText("操作設定　／　通常モード", "Controls / Standard");
  bindingScope.options[1].textContent = expText("操作設定　／　EXPEDITION", "Controls / EXPEDITION");
}

function closeNormalConfig() {
  keyCapture = gamepadCapture = touchLayoutDrag = null;
  for (const [panel, toggle] of [[keyConfigPanel, keyConfigToggle], [gamepadConfigPanel, gamepadConfigToggle], [touchConfigPanel, touchConfigToggle]]) {
    panel.classList.add("hidden");
    toggle.setAttribute("aria-expanded", "false");
  }
  renderKeyConfig();
  renderGamepadConfig();
}
function showModeDevices() {
  const expedition = gameModeSelect.value === "expedition";
  const devices = expedition ? expBindings.controlTypes : normalDevices;
  const touch = control2Select.querySelector('[value="touch"]');
  touch.hidden = touch.disabled = !expedition;
  control1Select.value = devices.p1;
  control2Select.value = devices.p2;
  labelBindingScope();
  const scope = expedition ? "expedition" : "normal";
  if (bindingScope.value !== scope) {
    bindingScope.value = scope;
    closeNormalConfig();
  }
}

function expBindingLabel(value) {
  if (typeof value === "number") return gamepadButtonLabel(value);
  if (!value) return "—";
  const mouseNames = expText(["左クリック","中央クリック","右クリック","マウス4","マウス5"],
    ["Left click","Middle click","Right click","Mouse 4","Mouse 5"]);
  if (value.startsWith("Mouse")) return mouseNames[Number(value.slice(5))] || value;
  return formatKeyCode(value);
}

function expDeviceName(device) {
  return { keyboard: expText("キー・マウス","Keys & mouse"), gamepad: expText("コントローラー","Gamepad"),
    touch: expText("タッチ配置","Touch layout") }[device];
}

function expAimHelp(device, id, aimModes = autoAimModes) {
  if (device === "touch") return expText("スティックで移動。照準が合うと自動射撃。敵をタップして照準を固定。同じ敵か空白をタップで自動照準に戻ります。W ⇄ で武器切替。ボタンをドラッグして配置します。", "Move with the stick. Fire automatically on target. Tap an enemy to lock on. Tap it again or tap empty ground for auto aim. W ⇄ switches weapons. Drag buttons to position them.");
  const manual = device === "gamepad" ? expText("左スティックで移動、右スティックで照準。", "Move with the left stick and aim with the right stick.")
    : id === 1 ? expText("マウスで照準。", "Aim with the mouse.") : expText("照準は4方向のキーで操作。","Use the four aim keys.");
  const activation = aimModes[device]?.[id - 1] === "toggle"
    ? expText(" 照準補助を押すたびにオン・オフ。", " Press Aim assist to toggle it.")
    : expText(" 照準補助を長押しすると近くの敵を狙います。", " Hold Aim assist to lock onto a nearby enemy.");
  const selection = device === "gamepad" ? expText(" 自動照準中は右スティックで敵を選択。", " Flick the right stick to select a target.")
    : id === 1 ? expText(" 自動照準中は敵をクリックして選択。", " Click an enemy to select it while auto aim is active.")
      : expText(" 自動照準中は照準キーで敵を選択。", " Use the aim keys to select a target while auto aim is active.");
  return manual + activation + selection;
}

function openExpConfig(device, player = 1, focusAction = null) {
  resetExpInput();
  Object.assign(expInputs, { player, device, draft: copyKeyBindings(expBindings), aimModes: cleanAutoAimModes(autoAimModes), capture: null });
  expConfig.showModal();
  renderExpConfig(focusAction);
  pollExpConfig(true);
}

function finishExpConfig(save) {
  if (save) {
    const name = getPlayerDisplayName();
    const previous = playerPresets[name];
    playerPresets[name] = currentPreset(expInputs.draft, expInputs.aimModes);
    if (!persistPlayerPresets()) {
      if (previous) playerPresets[name] = previous;
      else delete playerPresets[name];
      expConfig.querySelector(".binding-status").textContent = expText("保存できません。空き容量をご確認ください。","Could not save. Check browser storage.");
      return;
    }
    expBindings = expInputs.draft;
    for (const p of game.players) {
      if (expInputs.aimModes[p.controlType]?.[p.id - 1] !== autoAimModes[p.controlType]?.[p.id - 1]) {
        p.autoAimLatched = false;
        p.autoAimSelection = null;
      }
    }
    autoAimModes = expInputs.aimModes;
    saveAutoAimModes();
    renderKeyConfig();
    renderGamepadConfig();
    applyMobileTouchLayout();
    activePresetName = name;
    refreshPlayerPresetOptions(name);
    playerPresetStatus.textContent = name + expText(" のEXPEDITION設定を保存しました。"," · EXPEDITION controls saved.");
  }
  expInputs.capture = null;
  expConfig.close();
  resetExpInput();
  if (game.state === "expeditionLoadout") {
    renderExpeditionLoadout();
    pollExpMenuPads(true);
  } else {
    // A held confirmation must not reopen the title screen editor.
    const pad = readGamepad(0, 1);
    if (pad) game.gamepads.set("menu-confirm-" + pad.index, pad.confirm);
  }
}

function expTouchEditor(list, positions) {
  const toggle=expButton(list,"",()=>{
    positions.fire.showButton=!positions.fire.showButton;
    stage.querySelector('[data-layout-key="fire"]').hidden=!positions.fire.showButton;
    showFireOption(toggle,positions);
    placeTouchPreview(stage, positions, true);
  },"exp-action");
  showFireOption(toggle,positions);
  const reload = expButton(list, "", () => {
    positions.reload.showButton = !positions.reload.showButton;
    stage.querySelector('[data-layout-key="reload"]').hidden = !positions.reload.showButton;
    showReload();
    placeTouchPreview(stage, positions, true);
  }, "exp-action");
  function showReload() {
    const on = positions.reload.showButton;
    reload.textContent = expText("リロードボタン","Reload button") + "  " +
      (on ? expText("表示","Shown") : expText("非表示","Hidden"));
    reload.setAttribute("aria-pressed", String(on));
  }
  showReload();
  const stage = expElement(list, "div", "touch-preview-stage");
  const labels = { stick: "MOVE", pause: "Ⅱ", weapon: "W ⇄", interact: "USE", grenade: "G" };
  for (const [key, pos] of Object.entries(positions)) {
    const item = expElement(stage, "div", "touch-preview-object", labels[key] || key.toUpperCase());
    item.dataset.layoutKey = key;
    if(key==="fire" || key==="reload")item.hidden=!pos.showButton;
    item.onpointerdown = event => {
      event.preventDefault();
      item.setPointerCapture(event.pointerId);
    };
    item.onpointermove = event => {
      if (!item.hasPointerCapture(event.pointerId)) return;
      const rect = stage.getBoundingClientRect();
      pos.x = clamp((event.clientX - rect.left - item.offsetWidth / 2) / Math.max(1, stage.clientWidth - item.offsetWidth), 0, 1);
      pos.y = clamp((event.clientY - rect.top - item.offsetHeight / 2) / Math.max(1, stage.clientHeight - item.offsetHeight), 0, 1);
      placeTouchPreview(stage, positions, true, item);
    };
  }
  placeTouchPreview(stage, positions, true);
  addTouchSizeEditor(stage,()=>positions,()=>placeTouchPreview(stage, positions, true));
}

function renderExpConfig(focusAction, message = "") {
  const { player, device, draft } = expInputs;
  const p = "p" + player;
  const bindings = draft[device][p];
  expInputs.capture = null;
  const scroll = focusAction ? expConfig.querySelector(".binding-list")?.scrollTop : 0;
  expConfig.replaceChildren();
  expElement(expConfig, "h2", "", "EXPEDITION　/　" + expText("操作設定","Controls") + "　·　" + getPlayerDisplayName()).id = "expConfigTitle";
  const tabs = expElement(expConfig, "div", "exp-row");
  for (const id of [1, 2]) {
    expButton(tabs, "P" + id, () => { expInputs.player = id; renderExpConfig(); }, "exp-nav").setAttribute("aria-pressed", id === player);
  }
  const devices = expElement(expConfig, "div", "exp-row");
  for (const kind of ["keyboard","gamepad","touch"]) {
    expButton(devices, expDeviceName(kind), () => { expInputs.device = kind; renderExpConfig(); }, "").setAttribute("aria-pressed", device === kind);
  }
  const list = expElement(expConfig, "div", "binding-list");
  const note = expElement(list, "div", "binding-note");
  const updateNote = () => {
    note.textContent = expAimHelp(device, player, expInputs.aimModes) + " "
      + expText("※ 施設の近くでインタラクト。仲間のそばで3秒長押しすると蘇生。マップから探索済みの部屋へ移動できます。","* Interact near sites. Hold for 3s near a downed ally to revive. Travel via the map.");
  };
  updateNote();
  if (device !== "touch") autoAimModePicker(list, expInputs.aimModes, device, player, updateNote);
  if (device === "touch") expTouchEditor(list, bindings);
  else for (const menuGroup of [false, true]) {
    expElement(list, "h3", "", menuGroup ? expText("メニュー","Menu") : expText("移動・戦闘","Movement & combat"));
    const group = expElement(list, "div", "binding-group");
    for (const [action, value] of Object.entries(bindings)) {
      if (!!expMenuCommands[action] !== menuGroup) continue;
      const button = expButton(group, expActionName(action), () => {
        expInputs.capture = action;
        const status = expConfig.querySelector(".binding-status");
        status.textContent = expActionName(action) + "　" + (device === "gamepad"
          ? expText("パッドのボタンを押してください","Press a gamepad button")
          : menuGroup ? expText("キーを押してください","Press a key")
            : expText("キーまたはマウスボタンを押してください","Press a key or mouse button"));
        expConfig.querySelector(".binding-cancel").textContent = expText("割当を中止","Stop capture");
        expConfig.querySelectorAll("button:not(.binding-cancel)").forEach(b => b.disabled = true);
        button.setAttribute("aria-pressed", true);
      }, "");
      button.dataset.action = action;
      expElement(button, "strong", "", expBindingLabel(value));
    }
  }
  const status = expElement(expConfig, "div", "binding-status", message);
  status.setAttribute("role", "status");
  const foot = expElement(expConfig, "div", "exp-row");
  expButton(foot, expText("この設定を初期化","Reset this tab"), () => {
    draft[device][p] = copyKeyBindings(expDefaults[device][p]);
    if (device !== "touch") expInputs.aimModes[device][player - 1] = "hold";
    renderExpConfig(null, expText("初期値に戻しました。保存すると反映されます。","Defaults restored. Save to apply."));
  }, "");
  expButton(foot, expText("キャンセル","Cancel"), cancelExpEdit, "binding-cancel");
  expButton(foot, expText("保存して適用","Save & apply"), () => finishExpConfig(true), "binding-save");
  list.scrollTop = scroll || 0;
  const target = focusAction && expConfig.querySelector('[data-action="' + focusAction + '"]');
  (target || devices.querySelector('[aria-pressed=true]')).focus({ preventScroll: true });
  if (target) target.scrollIntoView({ block: "nearest" });
}

function cancelExpEdit() {
  if (expInputs.capture) renderExpConfig(expInputs.capture);
  else finishExpConfig(false);
}

function assignExpInput(value) {
  const { capture, draft, device, player } = expInputs;
  const bindings = draft[device]["p" + player];
  const conflict = expConflict(bindings, capture, value);
  if (conflict) {
    renderExpConfig(capture, expBindingLabel(value) + expText(" は「"," is assigned to “") + expActionName(conflict)
      + expText("」で使用中です。別の入力を選んでください。","”. Choose another input."));
    return;
  }
  if (device === "keyboard" && playerCountSelect.value === "2" &&
    Object.values(draft.controlTypes).every(type => type === "keyboard")) {
    const other = player === 1 ? 2 : 1;
    const shared = expConflict(draft.keyboard["p" + other], capture, value, true);
    if (shared) {
      renderExpConfig(capture, "P" + other + " · " + expActionName(shared) + expText(" で使用中です。"," already uses this key."));
      return;
    }
  }
  bindings[capture] = value;
  renderExpConfig(capture);
}

function moveExpConfigFocus(delta) {
  const buttons = [...expConfig.querySelectorAll("button:enabled")];
  const i = buttons.indexOf(document.activeElement);
  buttons[(i + delta + buttons.length) % buttons.length]?.focus();
}

function pollExpConfig(seed = false) {
  const down = new Set();
  let command;
  for (const [index, pad] of getConnectedGamepads().entries()) {
    const owner = game.players.find(p => p.gamepadSlot === index);
    const bindings = expPad(owner?.id || 1);
    if (!expInputs.capture) {
      const [x, y] = pad.axes;
      const direction = x < -0.6 ? "left" : x > 0.6 ? "right" : y < -0.6 ? "up" : y > 0.6 ? "down" : null;
      if (direction) {
        const key = pad.index + "-" + direction;
        down.add(key);
        if (!seed && !expInputs.pads.has(key)) command ??= direction;
      }
    }
    pad.buttons.forEach((button, i) => {
      if (!button.pressed && button.value <= 0.2) return;
      const key = pad.index + "-" + i;
      down.add(key);
      if (expInputs.pads.has(key) || seed || command !== undefined) return;
      if (expInputs.capture && expInputs.device === "gamepad" && i < 32) command = i;
      else command = expMenuCommands[Object.keys(expMenuCommands).find(a => bindings[a] === i)];
    });
  }
  expInputs.pads = down;
  if (typeof command === "number") assignExpInput(command);
  else if (command === "back") cancelExpEdit();
  else if (!expInputs.capture && command === "confirm") document.activeElement?.click();
  else if (["up","left","down","right"].includes(command)) moveExpConfigFocus(["up","left"].includes(command) ? -1 : 1);
}

function touchSizePercent(position) {
  return Number.isFinite(position?.size) ? clamp(Math.round(position.size),75,145) : 100;
}

function touchControlSize(key,position,expedition,preview=false) {
  const shortSide = Math.min(viewWidth,viewHeight);
  const scale = touchSizePercent(position)/100 * (preview ? .76 : 1);
  const diameter = key === "stick" ? clamp(shortSide*.25,expedition ? 88 : 132,expedition ? 142 : 180)
    : key === "fire" ? (expedition ? clamp(shortSide*.18,64,92) : 90)
    : expedition ? clamp(shortSide*.14,55,66) : 64;
  const width = Math.round((key === "shop" ? 95 : diameter)*scale);
  const height = Math.round((key === "shop" ? 56 : diameter)*scale);
  return {width,height};
}

function placeTouchPreview(stage, positions, sharedGeometry, dragged = null) {
  const width = stage.clientWidth, height = stage.clientHeight;
  if (!width || !height) return;
  const items = [...stage.querySelectorAll("[data-layout-key]:not([hidden])")];
  if (items.includes(dragged)) items.unshift(...items.splice(items.indexOf(dragged), 1));
  layoutTouchControls(items, positions, width, height, sharedGeometry, true);
}

function addTouchSizeEditor(stage,getPositions,onResize,onSave) {
  const row = expElement(stage.parentNode,"div","touch-size-editor");
  stage.before(row);
  const label = expElement(row,"label","",expText("ボタンの大きさ","Button size"));
  const select = expElement(row,"select","");
  select.setAttribute("aria-label",expText("サイズを変更するボタン","Button to resize"));
  const range = expElement(row,"input","");
  range.type="range";
  range.min=75; range.max=145; range.step=1;
  range.setAttribute("aria-label",label.textContent);
  const value = expElement(row,"output","");
  const items = [...stage.querySelectorAll("[data-layout-key]")];
  for (const item of items) expElement(select,"option","",item.textContent).value=item.dataset.layoutKey;
  const sync = () => {
    label.textContent=expText("ボタンの大きさ","Button size");
    range.setAttribute("aria-label",label.textContent);
    select.setAttribute("aria-label",expText("サイズを変更するボタン","Button to resize"));
    range.value=touchSizePercent(getPositions()[select.value]);
    value.value=range.value+"%";
    for(const item of items) item.classList.toggle("is-selected",item.dataset.layoutKey===select.value);
  };
  select.onchange=sync;
  range.oninput=()=>{
    getPositions()[select.value].size=Number(range.value);
    sync();
    onResize();
  };
  if (onSave) range.onchange=onSave;
  stage.addEventListener("pointerdown",event=>{
    const item=event.target.closest("[data-layout-key]");
    if (!item) return;
    select.value=item.dataset.layoutKey;
    sync();
  });
  if (getPositions().parry) select.value="parry";
  sync();
  return sync;
}

function applyMobileTouchLayout() {
  const expedition = game.mode === "expedition";
  const positions = expedition ? expBindings.touch["p" + (touchPlayer()?.id || 1)] : touchLayout;
  const sharedGeometry = expedition || !positions.legacyPlacement;
  layoutTouchControls(touchLayoutElements.filter(element => !element.hidden), positions, viewWidth, viewHeight, sharedGeometry);
  touchLayoutVisibility = touchLayoutElements.map(element => element.hidden ? "0" : "1").join("");
}

function layoutTouchControls(elements, positions, surfaceWidth, surfaceHeight, sharedGeometry, preview = false) {
  const inputs = elements.map(element => {
    const key = element.dataset.touchLayout || element.dataset.layoutKey;
    const position = positions[key];
    return position && { element, key, position, ...touchControlSize(key, position, sharedGeometry, preview) };
  }).filter(Boolean);
  const inset = sharedGeometry && !preview ? 70 : 0;
  // Keep the saved positions and sizes intact. Scale the displayed controls only when they cannot fit.
  const scales = [1, .92, .84, .76, .68, .60, .52, .44];
  for (const scale of scales) {
    const placed = [];
    for (const input of inputs) {
      const width = Math.min(surfaceWidth, Math.round(input.width * scale));
      const height = Math.min(surfaceHeight, Math.round(input.height * scale));
      const x = clamp(input.position.x, 0, 1) * Math.max(0, surfaceWidth - width);
      const maxY = Math.max(0, surfaceHeight - height - inset - (inset ? 60 : 0));
      const y = clamp(inset + clamp(input.position.y, 0, 1) * maxY, 0, Math.max(0, surfaceHeight - height));
      const rect = nearestTouchPosition(x, y, width, height, placed, surfaceWidth, surfaceHeight);
      if (!rect) break;
      placed.push(rect);
    }
    if (placed.length !== inputs.length) continue;
    for (const [index, input] of inputs.entries()) {
      const { x, y, width, height } = placed[index];
      const fontSize = Math.max(9, Math.round(height * (input.key === "pause" ? .38 : input.key === "stick" ? .11 : .23)));
      Object.assign(input.element.style, { left: x + "px", top: y + "px", right: "auto", bottom: "auto",
        width: width + "px", height: height + "px", minHeight: "0", maxWidth: "none", fontSize: fontSize + "px" });
    }
    return;
  }
}

function nearestTouchPosition(x, y, width, height, placed, surfaceWidth = viewWidth, surfaceHeight = viewHeight) {
  const maxX = Math.max(0, surfaceWidth - width), maxY = Math.max(0, surfaceHeight - height);
  const gap = 4;
  const xs = [x, 0, maxX], ys = [y, 0, maxY];
  for (const rect of placed) {
    xs.push(rect.x - width - gap, rect.x + rect.width + gap);
    ys.push(rect.y - height - gap, rect.y + rect.height + gap);
  }
  let best = null;
  let distance = Infinity;
  for (const left of xs) {
    if (left < 0 || left > maxX) continue;
    for (const top of ys) {
      if (top < 0 || top > maxY) continue;
      const delta = (left - x) ** 2 + (top - y) ** 2;
      if (delta >= distance || placed.some(rect => left < rect.x + rect.width + gap && left + width + gap > rect.x
        && top < rect.y + rect.height + gap && top + height + gap > rect.y)) continue;
      best = { x: left, y: top, width, height };
      distance = delta;
    }
  }
  return best;
}

function showFireOption(button,layout){
  const on=!!layout.fire.showButton;
  button.textContent=expText("自動射撃 ・ FIREボタン","Auto-fire · FIRE button")+"  "+(on?expText("表示","Shown"):expText("非表示","Hidden"));
  button.setAttribute("aria-pressed",String(on));
}
function renderTouchPreview(dragged = null) {
  const mode = game.state === "menu" ? gameModeSelect.value : game.mode;
  showFireOption(document.getElementById("normalFireToggle"),touchLayout);
  normalTouchSizeSync?.();
  touchConfigStage.querySelector('[data-layout-key="fire"]').hidden=mode === "shield" || !touchLayout.fire.showButton;
  touchConfigStage.querySelector('[data-layout-key="parry"]').hidden=mode === "shield";
  touchConfigStage.querySelector('[data-layout-key="shop"]').hidden=mode !== "range";
  placeTouchPreview(touchConfigStage, touchLayout, !touchLayout.legacyPlacement, dragged);
}

function resetTouchStick() {
  const pointerId = mobileTouchState.movePointerId;
  mobileTouchState.movePointerId = null;
  mobileTouchState.moveX = 0;
  mobileTouchState.moveY = 0;
  touchStickKnob.style.setProperty("--stick-x", "0px");
  touchStickKnob.style.setProperty("--stick-y", "0px");
  releaseTouchCapture(touchStick,pointerId);
}

function releaseTouchCapture(element,pointerId) {
  if (pointerId == null) return;
  try {
    if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
  } catch {}
}

const touchActionLatches = {
  heal: "touchHealDown", parry: "touchParryDown", vault: "touchVaultDown", skill: "skillKeyDown",
  reload: "expeditionReloadDown", grenade: "expeditionGrenadeDown", interact: "expeditionInteractDown"
};

function resetMobileTouchInput(keepStick = false) {
  if (!keepStick && mobileTouchState.movePointerId !== null) resetTouchStick();
  mobileTouchState.actions.clear();
  const player = mobileTouchPlayer();
  if (player) {
    for (const latch of Object.values(touchActionLatches)) player[latch] = false;
  }
  if (!mobileTouchState.buttonPointers.size) return;
  const pointers = [...mobileTouchState.buttonPointers];
  mobileTouchState.buttonPointers.clear();
  for (const [button,pointerId] of pointers) {
    button.classList.remove("is-pressed");
    releaseTouchCapture(button,pointerId);
  }
}

function updateTouchStick(event) {
  if (mobileTouchState.movePointerId !== event.pointerId) return;
  const rect = touchStick.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const maxDistance = Math.max(1, rect.width * 0.34);
  const deltaX = event.clientX - centerX;
  const deltaY = event.clientY - centerY;
  const distance = Math.hypot(deltaX, deltaY);
  const deadZone = .12;
  const amount = clamp((distance / maxDistance - deadZone) / (1 - deadZone), 0, 1);
  const direction = normalize(deltaX,deltaY);
  const knobDistance = Math.min(distance,maxDistance);
  const knobX = direction.x * knobDistance;
  const knobY = direction.y * knobDistance;
  mobileTouchState.moveX = direction.x * amount;
  mobileTouchState.moveY = direction.y * amount;
  touchStickKnob.style.setProperty("--stick-x", `${knobX}px`);
  touchStickKnob.style.setProperty("--stick-y", `${knobY}px`);
}
function finishTouchStick(event) {
  if (mobileTouchState.movePointerId === event.pointerId) resetTouchStick();
}

function finishTouchButton(button,pointerId) {
  if (mobileTouchState.buttonPointers.get(button) !== pointerId) return;
  mobileTouchState.buttonPointers.delete(button);
  const action = button.dataset.touchAction;
  mobileTouchState.actions.delete(action);
  const player = mobileTouchPlayer();
  if (player && touchActionLatches[action]) player[touchActionLatches[action]] = false;
  button.classList.remove("is-pressed");
  releaseTouchCapture(button, pointerId);
}

function finishTouchPointer(event) {
  finishTouchStick(event);
  for (const [button,pointerId] of mobileTouchState.buttonPointers) {
    if (pointerId === event.pointerId) finishTouchButton(button,pointerId);
  }
}

let expeditionTouchEpoch = 0;
let expeditionMousePressedAt = -Infinity;
const expeditionTouchPresses = new Map();
const expeditionTouchReleases = new Map();

function expeditionTouchSurface() {
  return expFiles ?? expAtlas ?? (expConfig.open ? expConfig : game.state);
}

function beginExpeditionTouch(event) {
  if (event.pointerType !== "touch") {
    expeditionMousePressedAt = performance.now();
    return;
  }
  if (game.mode !== "expedition") return;
  expeditionTouchReleases.delete(event.pointerId);
  expeditionTouchPresses.set(event.pointerId, { epoch: expeditionTouchEpoch, surface: expeditionTouchSurface(),
    x: event.clientX, y: event.clientY });
}

function endExpeditionTouch(event) {
  const press = expeditionTouchPresses.get(event.pointerId);
  if (!press) return;
  expeditionTouchPresses.delete(event.pointerId);
  if (expeditionTouchReleases.size >= 8) expeditionTouchReleases.delete(expeditionTouchReleases.keys().next().value);
  expeditionTouchReleases.set(event.pointerId, { ...press, x: event.clientX, y: event.clientY,
    cancelled: event.type === "pointercancel", time: performance.now() });
}

function cancelExpeditionTouches() {
  for (const [pointerId, press] of expeditionTouchPresses) {
    endExpeditionTouch({ pointerId, type: "pointercancel", clientX: press.x, clientY: press.y });
  }
}

function blockStaleExpeditionTouchClick(event) {
  if (game.mode !== "expedition" || !event.detail || (event.pointerType && event.pointerType !== "touch")) return;
  const now = performance.now();
  for (const [id, release] of expeditionTouchReleases) {
    if (now - release.time > 700) expeditionTouchReleases.delete(id);
  }
  let id = event.pointerId;
  let press = expeditionTouchReleases.get(id) ?? expeditionTouchPresses.get(id);
  if (!press && !event.pointerType && event.sourceCapabilities?.firesTouchEvents !== false) {
    // Some browsers dispatch a MouseEvent for touch clicks and omit the pointer ID.
    for (const [pointerId, release] of expeditionTouchReleases) {
      if (release.time >= expeditionMousePressedAt && Math.hypot(release.x - event.clientX, release.y - event.clientY) <= 18) {
        id = pointerId;
        press = release;
      }
    }
  }
  if (!press) return;
  expeditionTouchReleases.delete(id);
  if (!press.cancelled && press.epoch === expeditionTouchEpoch && press.surface === expeditionTouchSurface()) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}
const finishTouchLayoutDrag = (event) => {
  if (!touchLayoutDrag || touchLayoutDrag.pointerId !== event.pointerId) return;
  touchLayoutDrag = null;
  updateActivePlayerPreset();
  touchConfigStatus.textContent = "配置を更新しました。ゲーム画面にも反映されています。";
};
function pressExpInput(code) {
  const player = game.players.find(p => p.controlType === "keyboard" && expKeys(p.id).pause === code);
  if (player || (!game.players.some(p => p.controlType === "keyboard") && expKeys(1).pause === code)) {
    expMenu.openedBy = player?.id;
    pauseGame();
    return;
  }
  if (keys.has(code)) return;
  const drill=game.expedition.drill;
  if (drill) {
    if (drill.p.controlType==="keyboard" && code===expKeys(drill.p.id)[drill.action]) drill.tap=true;
    return;
  }
  for (const p of game.players) {
    if (p.dead || p.controlType !== "keyboard") continue;
    const bindings = expKeys(p.id);
    if (bindings.map === code) return openExpMap(p);
    if (bindings.interact === code) {
      interactExpSite(p);
      if (game.state !== "playing") return;
      p.expeditionInteractDown = true;
    }
  }
  keys.add(code);
  for (const p of game.players) {
    if (p.controlType !== "keyboard" || p.dead) continue;
    pressKeyboardAutoAim(p, code);
    if (expKeys(p.id).parry === code) triggerParry(p);
  }
}
function validTouchTarget(p,e){
  return e!==p && !e.dead && e.hp>0 &&
    Math.abs(e.x-game.camera.x)*scale<=viewWidth/2+e.radius*scale &&
    Math.abs(e.y-game.camera.y)*scale<=viewHeight/2+e.radius*scale;
}

function aimTargetAtPointer(player, event, range = Infinity) {
  // Use CSS pixels consistently with the touch target picker.
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left - rect.width / 2, y = event.clientY - rect.top - rect.height / 2;
  const zoomX = scale * rect.width / viewWidth, zoomY = scale * rect.height / viewHeight;
  let best = null, score = Infinity;
  for (const target of game.mode === "duel" ? game.players : game.enemies) {
    if (!validTouchTarget(player, target) || Math.hypot(target.x - player.x, target.y - player.y) >= range) continue;
    const distance = Math.hypot(x - (target.x - game.camera.x) * zoomX, y - (target.y - game.camera.y) * zoomY);
    const radius = target.radius * zoomX;
    if (distance > Math.max(23, radius + 6)) continue;
    const priority = distance + (distance > radius ? 1000 : 0);
    if (priority < score) { best = target; score = priority; }
  }
  return best;
}

function keyboardAutoAimBinding(player, code) {
  if (game.mode === "expedition") return code === expKeys(player.id).autoAim;
  const bindings = getPlayerKeyBindings(player.id);
  return code === bindings.aim || (code === "Mouse2" && player.id === 1 && legacyMouseFallback(bindings, code));
}

function keyboardAutoAimActive(player) {
  if (autoAimUsesToggle(player)) return player.autoAimLatched;
  if (game.mode === "expedition") return keys.has(expKeys(player.id).autoAim);
  return keys.has(getPlayerKeyBindings(player.id).aim)
    || (mouse.rightDown && keyboardAutoAimBinding(player, "Mouse2"));
}

function pressKeyboardAutoAim(player, code) {
  if (!autoAimUsesToggle(player) || !keyboardAutoAimBinding(player, code)) return;
  player.autoAimLatched = !player.autoAimLatched;
  if (!player.autoAimLatched) player.autoAimSelection = null;
}

function resetExpeditionTouchInput(keepStick = false) {
  expeditionTouchEpoch++;
  resetMobileTouchInput(keepStick);
}

function resetExpInput() {
  for (const p of game.players) {
    p.reviveTime = 0;
    p.expeditionInteractDown = false;
    if (p.expeditionLoadout) p.expeditionLoadout.firingWeapon = null;
  }
  keys.clear();
  mouse.down = mouse.rightDown = false;
  resetExpeditionTouchInput();
}

function resetStandardGameplayInput() {
  keys.clear();
  mouse.down = mouse.rightDown = false;
  resetMobileTouchInput();
  expMenu.held.clear();
  for (const pad of getConnectedGamepads()) {
    pad.buttons.forEach((button, index) => {
      if (button.pressed || button.value > .2) expMenu.held.add(pad.index + "-" + index);
    });
  }
}

function legacyMouseFallback(bindings, input) {
  return bindings.legacyMouse && ![bindings.fire, bindings.parry, bindings.aim].includes(input);
}

function standardRangeInteract(bindings, input, pad = false) {
  const gameplay = pad ? ["fire", "autoAim", "heal", "skill", "parry", "vault", "pause"]
    : ["up", "down", "left", "right", "aimUp", "aimDown", "aimLeft", "aimRight", "fire", "aim", "heal", "skill", "parry", "vault"];
  if (!pad && ["Mouse0", "Mouse2"].includes(input) && legacyMouseFallback(bindings, input)) return false;
  return !gameplay.some(action => bindings[action] === input);
}

function standardRangeKeys() {
  const bindings = game.players.filter(p => p.controlType === "keyboard" && !p.dead)
    .map(p => getPlayerKeyBindings(p.id));
  return [...new Set([...bindings.map(map => map.interact), "KeyB"])]
    .filter(input => input && !input.startsWith("Mouse") && bindings.every(map => standardRangeInteract(map, input)));
}

function pressStandardInput(code) {
  if (keys.has(code)) return;
  const players = game.players.filter(p => p.controlType === "keyboard" && !p.dead);
  if (game.mode === "range" && standardRangeKeys().includes(code)) {
    openRangeShop();
    return;
  }
  keys.add(code);
  for (const player of players) {
    pressKeyboardAutoAim(player, code);
    if (getPlayerKeyBindings(player.id).parry === code) triggerParry(player);
  }
}

function standardShopKeys(id) {
  const left = id === 1 ? ["ArrowLeft", "ArrowUp"] : ["KeyJ"];
  const right = id === 1 ? ["ArrowRight", "ArrowDown"] : ["KeyL"];
  const confirm = id === 1 ? "Enter" : "NumpadEnter";
  const interact = getPlayerKeyBindings(id).interact;
  // Keep existing shop shortcuts when an imported interact binding overlaps one of them.
  const reserved = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyJ", "KeyL", "Enter", "NumpadEnter", "Escape"];
  return { left, right, confirm, alias: interact && !interact.startsWith("Mouse") && !reserved.includes(interact) ? interact : null };
}

function handleStandardShopKey(event) {
  const state = game.state;
  const {code, shiftKey} = event;
  if (code === "Escape") {
    if (state === "shop") continueFromShop();
    else if (state === "rangeShop") closeRangeShop();
    else returnToMenu();
    return true;
  }
  const players = state === "duelReward" ? game.players.filter(p => p.id === game.duelLoserId) : game.players;
  for (const player of players) {
    const id = player.id;
    const {left, right, confirm, alias} = standardShopKeys(id);
    const delta = left.includes(code) ? -1 : right.includes(code) ? 1 : 0;
    const accepted = code === confirm || (player.controlType === "keyboard" && code === alias);
    if (!delta && !accepted) continue;
    if (state === "shop") {
      if (delta) setShopSelection(id, game.shopSelection[id] + delta);
      else buyShopOffer(game.shopSelection[id], id);
    } else if (state === "rangeShop") {
      if (delta) setRangeShopSelection(id, game.rangeShopSelection[id] + delta);
      else if (shiftKey && code === confirm) sellRangeItem(game.rangeShopSelection[id], id);
      else buyRangeItem(game.rangeShopSelection[id], id);
    } else if (delta) setDuelRewardSelection(game.duelRewardSelection + delta);
    else chooseDuelReward(game.duelRewardSelection);
    return true;
  }
  return false;
}

function getConnectedGamepads() {
  if (!navigator.getGamepads) return [];
  try {
    return Array.from(navigator.getGamepads())
      .filter((candidate) => candidate && candidate.connected !== false);
  } catch {
    return [];
  }
}

function updateControllerStatus(time) {
  if (time - lastControllerStatusUpdate < 500) return;
  lastControllerStatusUpdate = time;
  const pads = getConnectedGamepads();
  controllerStatus.textContent = !navigator.getGamepads
    ? expText("このブラウザーはゲームパッド入力に対応していません。", "This browser does not support gamepad input.")
    : pads.length
      ? expText("ゲームパッド検出: ", "Gamepads detected: ") + pads.length + " (" + (pads[0].mapping || expText("標準外", "non-standard")) + ")"
      : expText("ゲームパッド未検出。接続してボタンを押してください。", "No gamepad detected. Connect one and press a button.");
}

function readGamepad(playerIndex, playerId = 1) {
  const connectedPads = getConnectedGamepads();
  const pad = connectedPads[playerIndex];
  if (!pad) return null;
  const expedition = game.mode === "expedition" && (game.state === "playing" || game.state === "expeditionLoadout" || game.state === "achievements");
  const bindings = expedition ? expPad(playerId) : getPlayerGamepadBindings(playerId);
  const axis = (value) => Math.abs(value) < 0.16 ? 0 : value;
  const suppressAxes = expedition && game.state === "playing" && (expCardShopSuppressAxes(pad) || achievements.suppressAxes(pad));
  const axes = suppressAxes ? [] : pad.axes;
  const pressed = (action, analog = false) => {
    const button = pad.buttons[bindings[action]];
    if (game.state === "playing" && expMenu.held.size) {
      const key = pad.index + "-" + bindings[action];
      if (expMenu.held.has(key)) {
        if (button?.pressed || button?.value > 0.2) return false;
        expMenu.held.delete(key);
      }
    }
    return !!button && (button.pressed || analog && button.value > 0.2);
  };
  return {
    index: pad.index,
    moveX: axis(axes[0] || 0),
    moveY: axis(axes[1] || 0),
    aimX: axis(axes[2] || 0),
    aimY: axis(axes[3] || 0),
    heal: pressed("heal"),
    prevPage: pressed("prevPage"), nextPage: pressed("nextPage"), cancel: pressed("cancel"),
    reload: pressed("reload"),
    grenade: pressed("grenade"),
    interact: pressed("interact"),
    weaponPrev: pressed("weaponPrev"),
    weaponNext: pressed("weaponNext"),
    map: pressed("map"),
    confirm: pressed("confirm"),
    sell: pressed("sell"),
    skill: pressed("skill"),
    rangeShop: pressed("rangeShop"),
    pause: pressed("pause"),
    back: pressed("back"),
    fire: pressed("fire", true),
    autoAim: pressed("autoAim", true),
    parry: pressed("parry"),
    vault: pressed("vault"),
    menuUp: pressed("menuUp") || (axes[1] || 0) < -0.6,
    menuDown: pressed("menuDown") || (axes[1] || 0) > 0.6,
    shopLeft: pressed("shopLeft") || (axes[0] || 0) < -0.6,
    shopRight: pressed("shopRight") || (axes[0] || 0) > 0.6,
  };
}

function gamepadMenuControls() {
  const codexOpen = !enemyCodexPanel.classList.contains("hidden");
  const rankingOpen = !rankingPanel.classList.contains("hidden");
  const root = achievements.isOpen() ? document.getElementById("achievementsDialog")
    : codexOpen ? enemyCodexPanel
    : rankingOpen ? rankingPanel
    : game.state === "menu" ? activeTitleDialog() || menu
      : game.state === "paused" ? pausePanel
        : ["won", "lost"].includes(game.state) ? gameOverPanel : null;
  if (!root) return [];
  return Array.from(root.querySelectorAll("button:not([disabled]), select:not([disabled]), input.volume-slider:not([disabled])"))
    .filter((element) => !element.closest(".hidden") && element.getClientRects().length > 0);
}

function moveGamepadMenuFocus(delta) {
  const controls = gamepadMenuControls();
  if (!controls.length) return;
  const currentIndex = controls.indexOf(document.activeElement);
  const nextIndex = currentIndex < 0
    ? delta > 0 ? 0 : controls.length - 1
    : (currentIndex + delta + controls.length) % controls.length;
  document.querySelectorAll(".gamepad-focus").forEach((element) => element.classList.remove("gamepad-focus"));
  controls[nextIndex].focus();
  controls[nextIndex].classList.add("gamepad-focus");
}

function adjustMenuControl(delta) {
  const control=document.activeElement;
  if(control instanceof HTMLSelectElement) changeSelectWithGamepad(control,delta);
  else if(control?.matches("input.volume-slider") && gamepadMenuControls().includes(control)){
    control.value=Number(control.value)+5*delta;
    control.dispatchEvent(new Event("input"));
  } else moveGamepadMenuFocus(delta);
}

function changeSelectWithGamepad(select, delta) {
  const optionCount = select.options.length;
  if (!optionCount) return;
  let nextIndex = select.selectedIndex;
  for (let attempts = 0; attempts < optionCount; attempts++) {
    nextIndex = (nextIndex + delta + optionCount) % optionCount;
    if (!select.options[nextIndex].disabled) {
      select.selectedIndex = nextIndex;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
  }
}

function activateGamepadMenuSelection() {
  const controls = gamepadMenuControls();
  if (game.state === "menu" && !controls.includes(document.activeElement) && controls[0] === languageSelect) {
    return moveGamepadMenuFocus(1);
  }
  const selected = controls.includes(document.activeElement) ? document.activeElement : controls[0];
  if (!selected) return;
  selected.classList.add("gamepad-focus");
  if (selected instanceof HTMLSelectElement) changeSelectWithGamepad(selected, 1);
  else selected.click();
}

function updateGamepadMenuInput() {
  if (achievements.isOpen()) return achievements.pollPads();
  if (expFiles) return pollExpFiles();
  if (expConfig.open) return pollExpConfig();
  if (game.state === "expeditionLoadout") return pollExpMenuPads();
  if (gamepadCapture) {
    if (menu.classList.contains("hidden") || gamepadConfigPanel.classList.contains("hidden")) {
      cancelGamepadCapture();
    } else {
      pollGamepadCapture();
      return;
    }
  }
  const menuPadActive = game.state === "menu" || game.state === "paused"
    || game.state === "won" || game.state === "lost"
    || !enemyCodexPanel.classList.contains("hidden");
  if (menuPadActive) {
    const owner = game.state === "menu" ? null : game.players.find(player => player.controlType === "gamepad");
    const pad = readGamepad(owner?.gamepadSlot ?? 0, owner?.id ?? 1);
    if (pad) {
      const wasUp = game.gamepads.get(`menu-up-${pad.index}`) || false;
      const wasDown = game.gamepads.get(`menu-down-${pad.index}`) || false;
      const wasLeft = game.gamepads.get(`menu-left-${pad.index}`) || false;
      const wasRight = game.gamepads.get(`menu-right-${pad.index}`) || false;
      const wasConfirm = game.gamepads.get(`menu-confirm-${pad.index}`) || false;
      const wasBack = game.gamepads.get(`menu-back-${pad.index}`) || false;
      if (pad.menuUp && !wasUp) moveGamepadMenuFocus(-1);
      if (pad.menuDown && !wasDown) moveGamepadMenuFocus(1);
      if (pad.shopLeft && !wasLeft) {
        adjustMenuControl(-1);
      }
      if (pad.shopRight && !wasRight) {
        adjustMenuControl(1);
      }
      if (pad.confirm && !wasConfirm) activateGamepadMenuSelection();
      if (pad.back && !wasBack) {
        if (!enemyCodexPanel.classList.contains("hidden")) closeEnemyCodex();
        else if (!rankingPanel.classList.contains("hidden")) closeRankingPanel();
        else if (activeTitleDialog()) activeTitleDialog().close();
        else if (game.state === "paused" || game.state === "won" || game.state === "lost") returnToMenu();
      }
      game.gamepads.set(`menu-up-${pad.index}`, pad.menuUp);
      game.gamepads.set(`menu-down-${pad.index}`, pad.menuDown);
      game.gamepads.set(`menu-left-${pad.index}`, pad.shopLeft);
      game.gamepads.set(`menu-right-${pad.index}`, pad.shopRight);
      game.gamepads.set(`menu-confirm-${pad.index}`, pad.confirm);
      game.gamepads.set(`menu-back-${pad.index}`, pad.back);
    }
  }

  for (const player of game.players) {
    if (player.controlType !== "gamepad") continue;
    const pad = readGamepad(player.gamepadSlot, player.id);
    if (!pad) continue;
    const wasPaused = game.gamepads.get(`pause-${pad.index}`) || false;
    const wasRangeShop = game.gamepads.get(`range-shop-${pad.index}`) || false;
    const wasBack = game.gamepads.get(`back-${pad.index}`) || false;
    if (pad.pause && !wasPaused) {
      if (game.state === "playing") {
        if (game.mode === "expedition") expMenu.openedBy = player.id;
        pauseGame();
      }
      else if (game.state === "paused") resumeGame();
    }
    const rangeInteract = game.mode === "range" && pad.interact &&
      standardRangeInteract(getPlayerGamepadBindings(player.id),getPlayerGamepadBindings(player.id).interact,true);
    const wasRangeInteract = game.gamepads.get(`range-interact-${pad.index}`) || false;
    if ((pad.rangeShop && !wasRangeShop) || (rangeInteract && !wasRangeInteract && game.state === "playing")) {
      if (game.mode === "range" && (game.state === "playing" || game.state === "paused")) {
        game.gamepads.set(`range-interact-${pad.index}`, rangeInteract);
        game.gamepads.set(`range-shop-${pad.index}`, pad.rangeShop);
        openRangeShop();
        return;
      }
      else if (game.state === "rangeShop") closeRangeShop();
      else if (game.state === "paused") returnToMenu();
    }
    if (pad.back && !wasBack) {
      if (game.state === "paused") returnToMenu();
      else if (game.state === "rangeShop") closeRangeShop();
      else if (game.state === "shop") continueFromShop();
      else if (game.state === "duelReward") returnToMenu();
    }
    game.gamepads.set(`pause-${pad.index}`, pad.pause);
    game.gamepads.set(`range-shop-${pad.index}`, pad.rangeShop);
    game.gamepads.set(`range-interact-${pad.index}`, rangeInteract);
    game.gamepads.set(`back-${pad.index}`, pad.back);
  }
}

function touchCanFire(player){
  const target=player.autoAimTarget;
  if(!target || game.mode==="shield" || !hasClearShot(player,target))return false;
  if(game.mode!=="expedition")return true;
  const s=game.expedition;
  if(s.victory>0||s.drill||target.state==="intro")return false;
  if(target.training && (s.currentRoomId!=="arms"||trainingStep(player)!==7))return false;
  const weapon=expeditionWeapon(player);
  if(!weapon)return false;
  const reach=weapon.range??weapon.speed*weapon.life;
  return Math.hypot(target.x-player.x,target.y-player.y)<=reach+target.radius;
}

function playerInput(player, dt) {
  if (player.dead) {player.touchTarget=null;return}
  let moveX = 0, moveY = 0, fire = false;
  let padVaultDown = false;
  const expeditionActions = { reload: false, grenade: false, interact: false, weaponPrev: false, weaponNext: false, map: false };
  const pad = player.controlType === "gamepad" ? readGamepad(player.gamepadSlot, player.id) : null;
  const touchInput = player === touchPlayer() && mobileTouchInputActive();
  let skillDown = false;
  if (pad) {
    moveX = pad.moveX;
    moveY = pad.moveY;
    fire = game.mode !== "shield" && pad.fire;
    const wasHealing = game.gamepads.get(`heal-${pad.index}`) || false;
    if (pad.heal && !wasHealing) useHealing(player);
    game.gamepads.set(`heal-${pad.index}`, pad.heal);
    const wasPressed = game.gamepads.get(`parry-${pad.index}`) || false;
    if (pad.parry && !wasPressed) triggerParry(player);
    game.gamepads.set(`parry-${pad.index}`, pad.parry);
    skillDown = pad.skill;
    padVaultDown = pad.vault;
    expeditionActions.reload = pad.reload;
    expeditionActions.grenade = pad.grenade;
    expeditionActions.interact = pad.interact;
    expeditionActions.weaponPrev = pad.weaponPrev;
    expeditionActions.weaponNext = pad.weaponNext;
    expeditionActions.map = pad.map;
  }

  if (player.controlType === "keyboard") {
    const bindings = game.mode === "expedition" ? expKeys(player.id) : getPlayerKeyBindings(player.id);
    const healDown = keys.has(bindings.heal);
    if (healDown && !player.healKeyDown) useHealing(player);
    player.healKeyDown = healDown;
    skillDown = keys.has(bindings.skill);
    moveX = (keys.has(bindings.right) ? 1 : 0) - (keys.has(bindings.left) ? 1 : 0);
    moveY = (keys.has(bindings.down) ? 1 : 0) - (keys.has(bindings.up) ? 1 : 0);
    fire = game.mode !== "shield"
      && ((game.mode !== "expedition" && player.id === 1 && legacyMouseFallback(bindings,"Mouse0") && mouse.down) || keys.has(bindings.fire));
    expeditionActions.reload = keys.has(bindings.reload);
    expeditionActions.grenade = keys.has(bindings.grenade);
    expeditionActions.interact = keys.has(bindings.interact);
    expeditionActions.weaponPrev = keys.has(bindings.weaponPrev);
    expeditionActions.weaponNext = keys.has(bindings.weaponNext);
    expeditionActions.map = keys.has(bindings.map);
  }

  if (touchInput) {
    moveX = mobileTouchState.moveX;
    moveY = mobileTouchState.moveY;
    fire = game.mode !== "shield" && mobileTouchState.actions.has("fire");
    skillDown = mobileTouchState.actions.has("skill");
    const healDown = mobileTouchState.actions.has("heal");
    if (healDown && !player.touchHealDown) useHealing(player);
    player.touchHealDown = healDown;
    const parryDown = mobileTouchState.actions.has("parry");
    if (parryDown && !player.touchParryDown) triggerParry(player);
    player.touchParryDown = parryDown;
    expeditionActions.reload = mobileTouchState.actions.has("reload");
    expeditionActions.grenade = mobileTouchState.actions.has("grenade");
    expeditionActions.interact = mobileTouchState.actions.has("interact");
    expeditionActions.weapon = mobileTouchState.actions.has("weapon");
    expeditionActions.map = mobileTouchState.actions.has("map");
    const vaultDown = mobileTouchState.actions.has("vault");
    if (game.mode !== "expedition" && vaultDown && !player.touchVaultDown) {
      attemptWallVault(player, normalize(moveX, moveY));
    }
    player.touchVaultDown = vaultDown;
  } else {
    player.touchHealDown = false;
    player.touchParryDown = false;
    player.touchVaultDown = false;
  }

  if (game.mode === "expedition") {
    for (const [action, pressed] of Object.entries(expeditionActions)) handleExpeditionAction(player, action, pressed);
    if (game.state !== "playing") return;
  }

  const direction = normalize(moveX, moveY);
  const beforeSkillX = player.x, beforeSkillY = player.y;
  if (skillDown && !player.skillKeyDown) activateSkill(player, direction);
  player.skillKeyDown = skillDown;
  const vaultKey = getPlayerKeyBindings(player.id).vault;
  const keyVaultDown = game.mode !== "expedition"
    && player.controlType === "keyboard" && keys.has(vaultKey);
  if (keyVaultDown && !player.vaultKeyDown) attemptWallVault(player, direction);
  player.vaultKeyDown = keyVaultDown;
  if (game.mode !== "expedition" && pad && padVaultDown) {
    const wasPressed = game.gamepads.get(`vault-${pad.index}`) || false;
    if (!wasPressed) attemptWallVault(player, direction);
    game.gamepads.set(`vault-${pad.index}`, true);
  } else if (pad) {
    game.gamepads.set(`vault-${pad.index}`, false);
  }
  const move = touchInput ? {x:moveX,y:moveY} : direction;
  const x = player.x, y = player.y;
  const speed = game.mode === "expedition" ? expeditionCards.movementSpeed(player) : player.speed;
  moveEntity(player, move.x * speed * dt, move.y * speed * dt, player.radius);
  if (game.mode === "expedition") {
    expeditionCards.trackMotion(player, dt, Math.hypot(moveX, moveY), Math.hypot(player.x - x, player.y - y),
      x !== beforeSkillX || y !== beforeSkillY);
  }

  player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  player.beamDamageCooldown = Math.max(0, player.beamDamageCooldown - dt);
  player.parryTimer = Math.max(0, player.parryTimer - dt);
  player.parryLock = Math.max(0, player.parryLock - dt);
  player.invulnerable = Math.max(0, player.invulnerable - dt);
  if (game.mode === "expedition") expeditionCards.updateSkillCooldown(player, dt);
  else player.activeCooldown = Math.max(0, player.activeCooldown - dt);
  player.activeParryTimer = Math.max(0, player.activeParryTimer - dt);
  if (game.mode !== "expedition") player.armorPulse = Math.max(0, player.armorPulse - dt);
  player.vaultCooldown = Math.max(0, player.vaultCooldown - dt);
  player.vaultTimer = Math.max(0, player.vaultTimer - dt);
  updatePlayerAim(player, pad);
  if(touchInput&&touchCanFire(player))fire=true;
  player.facing = player.aimAngle;
  if (game.mode === "expedition") {
    trainingMove(player,pad,dt);
    updateExpeditionWeaponState(player, dt, fire);
  } else if (game.mode === "shield") {
    player.beamHeat = 0;
    player.beamOverheat = 0;
  } else if (player.upgrades.beam > 0) {
    updateBeamHeat(player, dt, fire);
    if (fire && player.beamOverheat <= 0) fireBeam(player, player.aimTarget);
    else player.beamDamageCooldown = 0;
  } else if (fire && player.fireCooldown <= 0) {
    firePlayer(player, player.aimTarget);
  }
}
