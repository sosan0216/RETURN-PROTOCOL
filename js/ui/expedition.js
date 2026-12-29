"use strict";

// Expedition menus, file dialogs, map, town and contextual guidance.

function expPartyInfo(data) {
  return expText("初回開始 " + data.shared.initialCount + "人", "Started with " + data.shared.initialCount + "P");
}

let expFiles = null;
function closeExpFiles() {
  const f = expFiles;
  f.root.close();
  f.root.remove();
  expFiles = null;
  if (f.title) updateModeOptions();
  else pollExpMenuPads(true);
}

function expFileCommand(cmd) {
  const f = expFiles;
  if (cmd === "back" || cmd === "resume") {
    if (f.pending) renderExpFiles();
    else if (f.source) {f.source=null;f.mode="plus";renderExpFiles()}
    else closeExpFiles();
  } else if (cmd === "confirm") {
    if (f.root.contains(document.activeElement)) document.activeElement.click();
  } else {
    const buttons = [...f.root.querySelectorAll("button:enabled")];
    const step = ["up","left","reverse"].includes(cmd) ? -1 : 1;
    buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length].focus();
  }
}

function pollExpFiles(seed = false) {
  const f = expFiles;
  for (const [i, raw] of getConnectedGamepads().entries()) {
    const owner = game.players.find(p => p.gamepadSlot === i);
    const pad = readGamepad(i,owner?.id || 1);
    if (!pad) continue;
    const inputs = { back: pad.back || pad.cancel, confirm: pad.confirm, up: pad.menuUp,
      down: pad.menuDown, left: pad.shopLeft, right: pad.shopRight };
    const prior = f.pads.get(raw.index) || {};
    f.pads.set(raw.index,inputs);
    const cmd = Object.keys(inputs).find(k => inputs[k] && !prior[k]);
    if (!seed && cmd) return expFileCommand(cmd);
  }
}

function openExpFiles(mode) {
  if (game.expedition?.lab) return;
  const title = game.state === "menu";
  if (expFiles || game.expedition?.race || (title ? !["load","plus","start"].includes(mode) : !game.expedition || game.expedition.combatLocked)) return;
  const root = expElement(document.body,"dialog","exp-window exp-files");
  root.setAttribute("aria-labelledby","expFileTitle");
  expFiles = { root, mode, title, count: title ? Number(playerCountSelect.value) : game.players.length, pads: new Map() };
  root.oncancel = e => { e.preventDefault(); expFileCommand("back"); };
  root.showModal();
  renderExpFiles();
  pollExpFiles(true);
}

function expFileConfirm(label, fn) {
  const f = expFiles;
  f.pending = true;
  f.root.replaceChildren();
  expElement(f.root,"strong","file-heading",label).id = "expFileTitle";
  const row = expElement(f.root,"div","file-line");
  expButton(row,expText("キャンセル","Cancel"),() => renderExpFiles()).focus();
  expButton(row,expText("決定","Confirm"),fn);
}

function useExpFile(slot, action, label) {
  const f = expFiles;
  if (!f || (!f.title && game.expedition.combatLocked)) return;
  const record = readExpRun(slot);
  if (record.unavailable) return renderExpFiles(record.error);
  if (action === "delete") {
    if (!record.exists) return;
    return expFileConfirm(label + expText(" を削除しますか？ 元に戻せません。"," · Delete permanently?"), () => {
      try { localStorage.removeItem(expSlotKeys[slot]); }
      catch { return renderExpFiles(expSaveError()); }
      renderExpFiles(expText("削除しました","Deleted"));
    });
  }
  if(action==="plus"){
    if(!record.data?.shared.story.complete)return;
    f.source={data:record.data,label,slot};f.mode="start";
    return renderExpFiles();
  }
  if(action==="load"||action==="start"){
    const starting=action==="start",target=autoFor(slot);
    if(starting&&(!f.title||!autoSlots.includes(slot)||f.source?.slot===slot))return;
    if(!starting&&!record.data)return renderExpFiles(record.error);
    const launch=()=>{
      if(expFiles!==f)return;
      closeExpFiles();
      playerCountSelect.value=String(f.count);
      updateModeOptions();
      const data=f.source?nextCycle(f.source.data,f.count):starting?null:record.data;
      startGame(data,target);
      expMenu.held.clear();
      for(const pad of getConnectedGamepads())pad.buttons.forEach((b,i)=>{
        if(b.pressed||b.value>.2)expMenu.held.add(pad.index+"-"+i);
      });
    };
    const auto=slotLabel(target);
    if(f.source){
      return expFileConfirm(f.source.label+" → "+auto+" / NG+"+(f.source.data.shared.run.loop+1)+expText(
        "　名前・色・装備・強化・育成・コイン・消耗品を引き継ぎます。剣は未所持に戻り、装備枠から外れます。剣の強化段階は引き継ぎます。カードは初期セットのみ解放・装備を引き継ぎ、ボス報酬カードは装備から外れます。探索・鍵・報酬・ボス・時間をリセットします。選択した自動枠に保存します。手動枠は残ります。",
        " · Keep names, colors, gear, upgrades, levels, skills, coins and supplies. The Sword is removed from your inventory and loadout. Its upgrade levels carry over. Only BASIC cards stay unlocked and equipped. Boss reward cards are unequipped. Reset exploration, keys, loot, bosses and time. Write the chosen AUTO only.")
        +(record.exists?expText(" 上書きしますか？"," Overwrite?"):expText(" 開始しますか？"," Start?")),launch);
    }
    if(starting&&record.exists)return expFileConfirm(auto+expText(" を上書きして開始しますか？ 手動枠は残ります。"," · Overwrite and start? Manual slots stay intact."),launch);
    if(!starting&&(!f.title||(slot!==target&&readExpRun(target).exists))){
      return expFileConfirm(label+expText(" をロードして現在の進行と "," · Load and replace current progress and ")+auto+expText(" を置き換えますか？","?"),launch);
    }
    return launch();
  }
  if (autoSlots.includes(slot) || f.title) return;
  const save = () => {
    if (!writeExpSlot(slot)) return renderExpFiles(expSaveError());
    game.expedition.autoSlot=autoFor(slot);
    if (action === "exit") {
      closeExpFiles();
      returnToMenu();
    } else renderExpFiles(label + expText(" に保存しました"," saved"));
  };
  if(autoFor(slot)!==game.expedition.autoSlot){
    return expFileConfirm(label+expText(" に保存し、今後の自動保存先を "," · Save here and switch future autosaves to ")+slotLabel(autoFor(slot))+
      expText(" に変更しますか？ 各枠の既存データは保存時に上書きされます。","? Existing data in each slot will be replaced when saved."),save);
  }
  if (record.exists) expFileConfirm(label + expText(" を上書きしますか？"," · Overwrite this slot?"),save);
  else save();
}

function renderExpFiles(message = "") {
  const f = expFiles, root = f.root;
  f.pending = false;
  root.replaceChildren();
  const plus=f.mode==="plus",starting=f.mode==="start",loading = f.mode === "load"||plus;
  const head = expElement(root,"div","file-line");
  expElement(head,"strong","file-heading","EXPEDITION　/　" + (starting?expText("新規保存先","New save slot"):plus?"NEW GAME+":loading ? expText("ロード","Load") :
    f.mode === "exit" ? expText("セーブしてタイトルへ","Save & quit") : expText("セーブ","Save"))).id = "expFileTitle";
  expButton(head,expText("戻る","Back"),()=>expFileCommand("back"));
  if (loading) {
    const row = expElement(root,"div","file-line");
    expElement(row,"span","",expText("再開する人数","Resume with"));
    for (const count of [1,2]) {
      const b = expButton(row,count + expText("人","P"),() => {
        f.count = count;
        [...row.querySelectorAll("button")].forEach((btn,i) => btn.setAttribute("aria-pressed",i+1 === count));
      });
      b.setAttribute("aria-pressed",f.count === count);
    }
  }
  const list = expElement(root,"div","file-list");
  const slots=starting?autoSlots:loading?[0,1,4,2,5,3]:[1,2,3];
  slots.forEach(i => {
    const { data, exists, error, unavailable } = readExpRun(i);
    const label=slotLabel(i);
    const row = expElement(list,"div","file-row");
    const card = expButton(row,"",() => useExpFile(i,f.mode,label),"file-card");
    card.disabled = !!unavailable || (plus&&!data?.shared.story.complete) || (loading && !data)
      || (starting && f.source?.slot === i);
    const line = expElement(card,"div","file-line");
    expElement(line,"strong","",label+(data?" · "+runLabel(data.shared)+(data.shared.story.complete?" ✓":""):""));
    if (data) {
      const s = data.shared;
      const date = data.savedAt === null ? "—" : new Date(data.savedAt).toLocaleString(currentLanguage === "ja" ? "ja-JP" : "en-GB");
      expElement(line,"span","",date);
      const names = data.players.slice(0,data.shared.initialCount).map(p => p.name + " Lv." + p.progress.level).join(" / ");
      expElement(card,"div","",names + "　·　" + expPartyInfo(data));
      const rate = Math.round(EXPEDITION_ROOMS.filter(r => s.roomStates[r.id].visited).length * 100 / EXPEDITION_ROOMS.length);
      const time = [Math.floor(s.seconds/3600), Math.floor(s.seconds/60)%60, Math.floor(s.seconds%60)].map(n=>String(n).padStart(2,"0")).join(":");
      expElement(card,"div","file-info",t(expeditionRoom(s.currentRoomId).nameKey) + "　·　" + time +
        expText("　·　探索率 ","　·　Explored ") + rate + "%");
    } else expElement(line,"span","",error || "EMPTY");
    if(starting){
      const manual=autoSlots.indexOf(i)+1,paired=readExpRun(manual);
      expElement(card,"div","file-info",slotLabel(manual)+" · "+
        (paired.data?paired.data.players[0].name+" Lv."+paired.data.players[0].progress.level:paired.error||"EMPTY"));
    }
    if (!plus && !starting && exists) expButton(row,expText("削除","Delete"),() => useExpFile(i,"delete",label),"file-delete");
  });
  const source=f.source?.label||(checkpointStartModeSelect.value==="hard"?"HARD":"NORMAL");
  const status = expElement(root,"div","file-status",message || (starting?source+(f.source
    ? expText(" → 別の自動保存先を選択。引き継ぎ元は保持されます。"," → Choose another AUTO slot. The source save stays intact.")
    : expText(" → 自動保存先を選択。手動枠は残ります。"," → Choose AUTO. Manual slots stay intact.")):plus?expText("✓ クリア済みの枠を選択","Select a cleared slot ✓"):loading ?
    expText("再開する人数とデータを選択","Choose party size and save") :
    expText("手動セーブ先を選択 · 自動保存先 ","Choose manual slot · Active ")+slotLabel(game.expedition.autoSlot)));
  status.setAttribute("role","status");
  const paired=!starting&&!loading?list.querySelectorAll(".file-card")[autoSlots.indexOf(game.expedition.autoSlot)]:null;
  (paired||list.querySelector(".file-card:enabled")||head.querySelector("button")).focus();
}

function showExpSave() {
  const { data, error } = latestAuto();
  checkpointStartModeLabel.classList.remove("hidden");
  runOptions();
  checkpointContinueOption.disabled = !data;
  checkpointContinueOption.textContent = data ? expText("続きから","Continue")+" · "+slotLabel(data.autoSlot) : t("option.start.unavailable");
  if (!data && checkpointStartModeSelect.value==="continue") checkpointStartModeSelect.value = "new";
  let info = error || expText("新しい探索を開始します", "Start a new expedition");
  if (data) {
    const s = data.shared;
    const visited = Object.values(s.roomStates).filter(v => v.visited).length;
    info = data.players.slice(0,data.shared.initialCount).map(p => p.name + " Lv." + p.progress.level).join(" / ") + " · "
      + Math.floor(s.seconds / 60) + ":" + String(Math.floor(s.seconds % 60)).padStart(2,"0")
      + " · " + visited + expText("部屋探索", " rooms visited") + " · " + t(expeditionRoom(s.currentRoomId).nameKey);
    info += " · " + expPartyInfo(data);
  }
  const mode=checkpointStartModeSelect.value;
  if(data)info=runLabel(data.shared)+" · "+info;
  if(mode==="race"){
    info="v"+RACE_RULE_VERSION+" · "+[1,2].map(n=>{
      const best=bestRace(n);
      return n+"P BEST "+(best?raceClock(best.ms):"—");
    }).join("  /  ")+expText(" · セーブなし"," · No saves");
  }
  if(mode==="new"&&data)info="NORMAL · "+expText("オートセーブ：","Auto: ")+info;
  if(mode==="plus")info=expText("開始ボタンでクリア済みデータを選択","Press Start to select a cleared slot");
  if(mode==="hard")info=expText("敵HP ×1.6　ボスHP ×1.5　敵数 ×1.3　攻撃頻度 ×1.2","HP ×1.6 · Boss ×1.5 · Count ×1.3 · Rate ×1.2");
  checkpointSaveStatus.textContent = info;
  checkpointSaveStatus.classList.remove("hidden");
}

function expElement(parent, tag, className, label = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = label;
  parent.append(node);
  return node;
}

function expButton(row, label, click, style = "exp-action") {
  const button = expElement(row, "button", style, label);
  button.onclick = click;
  return button;
}

function focusExpButton(button, highlight = false) {
  expeditionLoadoutPanel.querySelector(".pad-focus")?.classList.remove("pad-focus");
  if (!button) return;
  button.focus({ preventScroll: true });
  button.classList.toggle("pad-focus", highlight);
  button.scrollIntoView({ block: "nearest" });
}

function setupExpTutorialSpotlight() {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.id = "expTutorialSpotlight";
  svg.setAttribute("aria-hidden", "true");
  svg.style.display = "none";
  svg.innerHTML = '<defs><mask id="expTutorialMask"><rect width="100%" height="100%" fill="white"/><g fill="black"/></mask></defs>'
    + '<rect width="100%" height="100%" fill="#020609" opacity=".72" mask="url(#expTutorialMask)"/><g class="exp-tutorial-arrows"/>';
  document.body.append(svg);
  const holes = svg.querySelector("mask g");
  const arrows = svg.querySelector(".exp-tutorial-arrows");
  const prompt = expElement(document.body, "div", "exp-tutorial-next");
  prompt.hidden = true;
  prompt.setAttribute("role", "status");
  let frame = null;

  function showNextButton(root, atlas, roomMarker, regions) {
    const focused = document.activeElement;
    const buttons = [...root.querySelectorAll("button.exp-tutorial-glow:enabled")].filter(button =>
      !button.closest("[inert]") && button.getClientRects().length && getComputedStyle(button).visibility === "visible");
    const pageButton = buttons.find(button => button.matches(".exp-nav[data-step]"));
    const button = pageButton || (buttons.includes(focused) ? focused : buttons[0]);
    if (!button && !roomMarker) return;
    const pad = expMenu.device === "gamepad";
    const keys = pad ? expPad(atlas?.owner ?? expMenu.padOwner) : expKeys(atlas?.owner ?? expMenu.keyboardOwner);
    const name = roomMarker ? t(expeditionRoom(atlas.guideTarget).nameKey) : button === expMenuClose
      ? expText("メニューを閉じる", "Close menu")
      : pageButton ? root.querySelector(".exp-dots .exp-tutorial-glow").getAttribute("aria-label")
      : (button.dataset.tutorialLabel || button.getAttribute("aria-label") || button.querySelector("strong")?.textContent || button.textContent).trim();
    let control = "";
    if (expMenu.device !== "touch") {
      if (roomMarker && pad) control = expText("左スティックで選択 → ", "Select with left stick → ") + expBindingLabel(keys.confirm);
      else if (pageButton) control = expBindingLabel(keys[pageButton.dataset.step === "1" ? "nextPage" : "prevPage"]);
      else if (button === expMenuClose) control = expBindingLabel(pad ? keys.cancel : keys.pause);
      else if (!roomMarker && button === focused) control = expBindingLabel(keys.confirm);
      else if (!roomMarker && pad) control = expText("方向入力で選択 → ", "Select with direction → ") + expBindingLabel(keys.confirm);
      else if (!roomMarker) control = "Tab → " + expBindingLabel(keys.confirm);
    }
    const label = expText("次：", "Next: ") + name + (control ? "  [" + control + "]" : "");
    if (prompt.textContent !== label) prompt.textContent = label;
    prompt.hidden = false;
    const {width, height} = prompt.getBoundingClientRect();
    const bounds = (button ?? atlas.canvas).getBoundingClientRect();
    const center = (bounds.left + bounds.right - width)/2;
    const candidates = [[center, bounds.top-height-9], [center, bounds.bottom+9],
      [8, 8], [svg.clientWidth-width-8, 8],
      [8, svg.clientHeight-height-8], [svg.clientWidth-width-8, svg.clientHeight-height-8]];
    const position = candidates.map(([x,y]) => [clamp(x, 4, svg.clientWidth-width-4), clamp(y, 4, svg.clientHeight-height-4)])
      .find(([x,y]) => regions.every(region => x+width < region.left || x > region.right
        || y+height < region.top || y > region.bottom));
    if (!position) {
      prompt.hidden = true;
      return;
    }
    prompt.style.left = position[0] + "px";
    prompt.style.top = position[1] + "px";
  }

  function addTarget(targets, bounds, clip) {
    const left = Math.max(3, bounds.left - 3, clip?.left ?? 0);
    const top = Math.max(3, bounds.top - 3, clip?.top ?? 0);
    const right = Math.min(svg.clientWidth - 3, bounds.right + 3, clip?.right ?? Infinity);
    const bottom = Math.min(svg.clientHeight - 3, bounds.bottom + 3, clip?.bottom ?? Infinity);
    if (right - left >= 8 && bottom - top >= 8) targets.push({left, top, right, bottom});
  }

  function drawArrow(target, targets) {
    const {left, top, right, bottom} = target;
    const x = (left + right) / 2;
    const y = (top + bottom) / 2;
    const candidates = [[x,top-6,90,top], [right+6,y,180,svg.clientWidth-right],
      [left-6,y,0,left], [x,bottom+6,-90,svg.clientHeight-bottom]];
    const arrow = candidates.find(([ax, ay, angle, space]) => {
      if (space < 32) return false;
      const horizontal = angle % 180 === 0;
      const dx = horizontal ? (angle === 0 ? -24 : 24) : 0;
      const dy = horizontal ? 0 : (angle === 90 ? -24 : 24);
      const marginX = horizontal ? 1 : 11, marginY = horizontal ? 11 : 1;
      return targets.every(other => other === target
        || Math.max(ax, ax + dx) + marginX < other.left
        || Math.min(ax, ax + dx) - marginX > other.right
        || Math.max(ay, ay + dy) + marginY < other.top
        || Math.min(ay, ay + dy) - marginY > other.bottom);
    });
    if (!arrow) return;
    const [ax, ay, angle] = arrow;
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", "M 0 0 L -11 -9 V -4 H -24 V 4 H -11 V 9 Z");
    path.setAttribute("transform", `translate(${ax} ${ay}) rotate(${angle})`);
    arrows.append(path);
  }

  const update = () => {
    frame = null;
    const atlas = expAtlas;
    const root = atlas?.root ?? expeditionLoadoutPanel;
    const elements = root.querySelectorAll(".exp-tutorial-glow, .exp-tutorial-copy");
    const roomMarker = atlas && !atlas.target && atlas.rooms.get(atlas.guideTarget);
    prompt.hidden = true;
    if (game.state !== "expeditionLoadout" || (!root.querySelector(".exp-tutorial-glow") && !roomMarker) || !root.getClientRects().length) {
      svg.style.display = "none";
      return;
    }
    svg.style.display = "";
    const targets = [];
    const copy = [];
    const clip = (atlas?.root ?? expeditionLoadoutPlayers).getBoundingClientRect();
    for (const element of elements) {
      if (!element.getClientRects().length || getComputedStyle(element).visibility !== "visible") continue;
      const regions = element.classList.contains("exp-tutorial-copy") ? copy : targets;
      addTarget(regions, element.getBoundingClientRect(), atlas || expeditionLoadoutPlayers.contains(element) ? clip : null);
    }
    if (roomMarker) {
      const canvas = atlas.canvas.getBoundingClientRect();
      const x = canvas.left + canvas.width/2 + (roomMarker[0] - atlas.x)*atlas.zoom;
      const y = canvas.top + canvas.height/2 + (roomMarker[1] - atlas.y)*atlas.zoom;
      const rx = 75*atlas.zoom, ry = 39*atlas.zoom;
      addTarget(targets, {left:x-rx, right:x+rx, top:y-ry, bottom:y+ry}, {
        left: Math.max(canvas.left, clip.left), right: Math.min(canvas.right, clip.right),
        top: Math.max(canvas.top, clip.top), bottom: Math.min(canvas.bottom, clip.bottom)
      });
    }
    holes.replaceChildren();
    arrows.replaceChildren();
    const visibleRegions = [...targets, ...copy];
    for (const target of visibleRegions) {
      const hole = document.createElementNS(svgNS, "rect");
      hole.setAttribute("x", target.left);
      hole.setAttribute("y", target.top);
      hole.setAttribute("width", target.right - target.left);
      hole.setAttribute("height", target.bottom - target.top);
      hole.setAttribute("rx", 6);
      holes.append(hole);
    }
    for (const target of targets) drawArrow(target, visibleRegions);
    if (targets.length) {
      const indicators = [...arrows.children].map(arrow => arrow.getBoundingClientRect());
      showNextButton(root, atlas, roomMarker, [...visibleRegions, ...indicators]);
    } else svg.style.display = "none";
  };
  const refresh = () => {
    if (frame === null) frame = requestAnimationFrame(update);
  };
  const mutations = new MutationObserver(refresh);
  mutations.observe(expeditionLoadoutPanel, {subtree:true, childList:true, attributes:true, attributeFilter:["class","hidden"]});
  document.addEventListener("focusin", refresh);
  window.addEventListener("scroll", refresh, {capture:true, passive:true});
  window.addEventListener("resize", refresh);
  return refresh;
}

function expWeaponImage(button, id) {
  const image = expElement(button, "canvas", "");
  image.width = 600;
  image.height = 300;
  drawExpeditionWeaponIcon(image.getContext("2d"), id, 300, 150, 560);
  expElement(button, "strong", "", t(id ? EXPEDITION_WEAPONS[id].nameKey : "exp.loadout.empty"));
}

function expWeaponDamageText(weapon) {
  const count = weapon.pellets ?? weapon.burstCount ?? 1;
  const damage = Number(weapon.damage.toFixed(4));
  return t("exp.weapon.damage", { value: count > 1 ? damage + " × " + count : damage });
}

function renderExpWeaponStats(root, weapon) {
  const stats = [expWeaponDamageText(weapon),
    t("exp.weapon.interval", { value: Number(weapon.interval.toFixed(4)) })];
  if (weapon.magazine !== null) {
    stats.push(t("exp.weapon.magazine", { value: weapon.magazine }),
      t("exp.weapon.reload", { value: Number(weapon.reload.toFixed(4)) }));
  }
  const detail = weapon.pellets ? t("exp.weapon.scatter", { count: weapon.pellets, spread: weapon.spread })
    : weapon.burstCount ? t("exp.weapon.burst", { count: weapon.burstCount, spacing: weapon.burstSpacing })
    : weapon.pierces ? t("exp.weapon.pierce", { count: weapon.pierces })
    : weapon.splashRadius ? t("exp.weapon.blast", { radius: weapon.splashRadius })
    : weapon.range ? t("exp.weapon.blade", { range: weapon.range }) : t(weapon.nameKey + ".detail");
  expElement(root, "small", "exp-line", stats.join(" · "));
  expElement(root, "small", "exp-line", detail);
}

function renderExpEquipment(root, player) {
  const data = player.expeditionLoadout;
  const pistolLesson = !game.expedition.story.tutorialDone && game.expedition.currentRoomId === "arms" && trainingStep(player) === 4;
  const needsTrainingSlot = expMenu.trainingSlotOwner !== player.id || expMenu.slot !== 0;
  if (pistolLesson) expElement(root,"div","xp-heading exp-tutorial-copy",expText("WEAPON 01 を選択 → 下のピストルを装備","Select WEAPON 01 → Equip the pistol below"));
  const locked = player.dead || game.expedition.combatLocked || trainingStep(player)<4 || (trainingStep(player)<9 && (game.expedition.currentRoomId!=="arms" || expMenu.slot!==0));
  const slots = expElement(root, "div", "exp-row");
  data.slots.forEach((id, i) => {
    const selected = i === expMenu.slot;
    const button = expButton(slots, "", () => {
      expMenu.slot = i;
      if (pistolLesson && i === 0) expMenu.trainingSlotOwner = player.id;
      renderExpeditionLoadout();
      const first = root.querySelector(".exp-card[aria-disabled=false]");
      if (first) focusExpButton(first, true);
    }, "exp-slot");
    button.setAttribute("aria-pressed", selected);
    if (pistolLesson && needsTrainingSlot && i === 0) {
      button.classList.add("exp-tutorial-glow");
      button.dataset.tutorialLabel = "WEAPON 01";
    }
    const weapon = expeditionWeapon(player, id);
    const magazine = weapon?.magazine;
    const ammo = !id ? "" : magazine ? expeditionAmmo(player, id) + "/" + magazine : "∞";
    expElement(button, "small", "", "WEAPON 0" + (i + 1) + "　" + ammo);
    expWeaponImage(button, id);
    if (weapon) renderExpWeaponStats(button, weapon);
    expElement(button, "small", selected ? "exp-accent" : "", selected ? expText("選択中", "Selected")
      : id ? expText("装備済み", "Equipped") : expText("空き枠", "Available"));
  });
  const progress = player.expeditionProgress;
  const stats = expElement(root, "div", "exp-line exp-stats");
  expElement(stats, "span", "", "Lv. " + progress.level + "　HP " + formatDamageAmount(Math.max(0, player.hp)) + "/" + formatDamageAmount(player.maxHp)
    + "　EXP " + progress.xp + "/" + expRequired(progress.level));
  const grenades = game.expedition.grenadesUnlocked ? t("exp.loadout.grenades", {
    count: data.grenades, capacity: expeditionCards.supplyCapacity(player, "grenade") }) + "　" : "";
  expElement(stats, "span", "", grenades + "HEAL " + player.healCharges + "/" + expeditionCards.supplyCapacity(player, "heal"));
  expElement(stats, "span", "", "COIN " + game.expedition.wallet.hundredths / 100 + "　SP " + progress.skillPoints);
  expElement(root, "div", "exp-line exp-caption", t("exp.loadout.owned") + "  —  " +
    (player.dead ? expText("ダウン中","Downed") : game.expedition.combatLocked ? t("exp.loadout.needClear") : expText("武器枠を選択してから装備する武器を選択", "Select a slot, then a weapon")));
  let row;
  data.owned.forEach((id, i) => {
    if (i % 3 === 0) row = expElement(root, "div", "exp-row");
    row.style.gridTemplateColumns = "repeat(3, minmax(0, 1fr))";
    const slot = data.slots.indexOf(id);
    const button = expButton(row, "", () => {
      if (locked || slot !== -1) return;
      if (equipExpeditionWeapon(player, expMenu.slot, id)) renderExpeditionLoadout();
    }, "exp-card");
    expWeaponImage(button, id);
    expElement(button, "small", "exp-line", expWeaponDamageText(expeditionWeapon(player, id)));
    button.setAttribute("aria-disabled", locked || slot !== -1);
    if (pistolLesson && !needsTrainingSlot && id === "pistol" && !locked && slot === -1) button.classList.add("exp-tutorial-glow");
    if (slot !== -1) {
      button.classList.add("exp-equipped");
      expElement(button, "small", "", expText("装備中 ", "Equipped ") + (slot + 1));
    }
  });
  if (locked || trainingStep(player)<9) return;
  const tools = expElement(root, "div", "exp-row");
  if (data.slots[expMenu.slot]) expButton(tools, expText("選択枠を外す", "Unequip selected slot"), () => {
    if (equipExpeditionWeapon(player, expMenu.slot, null)) renderExpeditionLoadout();
  }, "exp-tool");
  renderExpDev(root, player);
}

function renderExpDev(root, player) {
  if (!EXP_DEV || expeditionRoom()?.id !== "hub" || game.expedition.combatLocked) return;
  if(game.expedition.race)expElement(root,"div","xp-heading",expText("開発機能を使うと記録対象外になります","Test grants invalidate this run"));
  expElement(root, "div", "xp-heading", "DEV　/　" + expText("開発用テスト","Test grants") + "　·　P" + player.id);
  const row = expElement(root, "div", "exp-row");
  const grant = (name, apply) => expButton(row, name, () => {
    if (!row.isConnected || !EXP_DEV || game.expedition.combatLocked) return;
    markExpeditionTestGrants();
    apply();
    renderExpeditionLoadout();
  }, "exp-tool");
  grant("+100 EXP", () => awardExp(player, 100));
  grant("+10 SP", () => grantExpPoints(player, 10));
  grant("+250 COIN", () => game.expedition.wallet.hundredths += 25000);
  expButton(expElement(root, "div", "exp-row"), t("exp.test.grant") + "　/　ALL", grantExpeditionTestWeapons, "exp-tool");
}

function renderExpSystem(root) {
  const action = (label, click) => expButton(expElement(root, "div", "exp-row"), label, click);
  const detail = name => { expMenu.detail = name; renderExpeditionLoadout(); };
  if (!expMenu.detail) {
    action(expText("ゲームに戻る", "Resume"), closeExpeditionLoadout);
    action(expText("設定", "Settings"), () => detail("settings"));
    action(expText("操作方法", "Controls"), () => detail("controls"));
    if(game.expedition.race){
      action(expText("タイムアタックを終了","Exit Time Attack"),returnToMenu);return;
    }
    const locked = game.expedition.combatLocked;
    const testGrants = game.expedition.testGrants;
    if (locked) expElement(root,"div","xp-heading",expText("戦闘中は手動セーブ・ロード不可","Finish combat to save or load"));
    if (testGrants) expElement(root,"div","xp-heading",expText("開発用の付与を使ったため、この探索は保存されません","Test grants were used. This run will not be saved."));
    for (const [mode, label] of [["save",expText("セーブ","Save")],["load",expText("ロード","Load")],
      ["exit",expText("セーブしてタイトルへ戻る","Save and return to title")]]) {
      action(label,() => openExpFiles(mode)).disabled = locked || (testGrants && mode !== "load");
    }
    action(testGrants ? expText("保存せずタイトルへ戻る", "Return to title without saving")
      : expText("タイトル画面へ戻る（オートセーブ）", "Return to title (autosave)"), returnToMenu);
    return;
  }
  if (expMenu.detail === "settings") {
    action(expText("言語　日本語", "Language　English"), () => {
      currentLanguage = saveLanguagePreference(expText("en", "ja"));
      applyLanguage();
      renderExpeditionLoadout();
    });
    for(const [input,label] of [[sfxVolumeInput,"label.sfxVolume"],[bgmInput,"label.expMusic"]]){
      const row=expElement(root,"div","exp-row");
      row.classList.add("volume-row");
      const name=expElement(row,"label","exp-line",t(label));
      const control=expElement(row,"span","volume-control");
      const field=expElement(control,"input","");
      field.id="edit-"+input.id;
      name.htmlFor=field.id;
      bindVolumeField(field,input);
      control.append("%");
      const adjust=delta=>{
        input.value=Number(input.value)+delta;
        input.dispatchEvent(new Event("input"));
      };
      expButton(row,"−",()=>adjust(-5));
      expButton(row,"+",()=>adjust(5));
    }
  } else {
    for (const kind of ["keyboard", "gamepad", "touch"]) {
      action(expDeviceName(kind) + "　›", () => openExpConfig(kind, expMenu.player + 1));
    }
    for (const p of game.players) {
      const device = p.controlType;
      expElement(root, "div", "exp-skill", "P" + p.id + "　" + expDeviceName(device) + "　" + expAimHelp(device, p.id));
      if (device === "touch") continue;
      const bindings = expBindings[device]["p" + p.id];
      for (const [id, value] of Object.entries(bindings)) {
        const line = expButton(expElement(root, "div", "exp-row"), expActionName(id),
          () => openExpConfig(device, p.id, id), "exp-binding");
        expElement(line, "strong", "exp-accent", expBindingLabel(value));
      }
    }
    expElement(root, "div", "exp-skill", expText("※ 施設の近くでインタラクト。仲間のそばで3秒長押しすると蘇生。マップから探索済みの部屋へ移動できます。", "* Interact near sites. Hold for 3s near a downed ally to revive. Travel via the map."));
  }
  action(t("button.back"), () => detail(""));
}

function changeExpPage(step) {
  const count = expMenu.store ? expStorePages().length : 3;
  expMenu.page = (expMenu.page + step + count) % count;
  expMenu.detail = "";
  expMenu.selection = expMenu.receipt = null;
  renderExpeditionLoadout();
}

function renderExpeditionLoadout(firstSpGuide = false) {
  if (!game.expedition) return;
  if (expMenu.store === "cards") return renderExpCardShop();
  const root = expeditionLoadoutPlayers;
  const page = expMenu.page;
  const names = expMenu.store ? expStorePages() : expText(["装備・ステータス", "スキルツリー", "システム"], ["Equipment & Stats", "Skill Tree", "System"]);
  const panel = expeditionLoadoutPanel;
  const pending = dodgeTutorialPlayers();
  const guideDodge = !expMenu.store && !game.expedition.combatLocked && pending.length > 0;
  const guidePistol = !expMenu.store && page === 0 && game.expedition.currentRoomId === "arms"
    && !game.expedition.story.tutorialDone;
  expMenuClose.classList.remove("exp-tutorial-glow");
  panel.querySelector(".exp-title").disabled = false;
  panel.querySelector(".exp-title small").textContent = expMenu.store ? expSiteLabel({storeId: expMenu.store}) : "EXPEDITION MENU";
  panel.querySelector("#expeditionLoadoutTitle").textContent = (page + 1) + " / " + names.length + "　" + names[page];
  panel.querySelectorAll("[data-step]").forEach(button => {
    button.onclick = () => changeExpPage(Number(button.dataset.step));
  });
  panel.querySelectorAll(".exp-dots button").forEach((button, i) => {
    button.classList.toggle("exp-tutorial-glow", i === 1 && page !== 1 && guideDodge);
    button.style.display = i < names.length ? "" : "none";
    if (i >= names.length) return;
    button.title = names[i];
    button.setAttribute("aria-label", names[i]);
    button.setAttribute("aria-current", i === page);
    button.onclick = () => changeExpPage(i - page);
  });
  const kb = expKeys(expMenu.keyboardOwner);
  const pad = expPad(expMenu.padOwner);
  renderExpMenuClose();
  const pair = bindings => [bindings.prevPage, bindings.nextPage].map(expBindingLabel).join(" / ");
  panel.querySelector('.exp-nav[data-step="-1"]').textContent = "‹ " + expBindingLabel(pad.prevPage);
  panel.querySelector('.exp-nav[data-step="1"]').textContent = expBindingLabel(pad.nextPage) + " ›";
  panel.querySelector(".exp-foot").textContent = pair(kb) + "・" + pair(pad) + expText(" — ページ切り替え", " — Change page");
  panel.querySelectorAll(".exp-nav[data-step]").forEach(b => b.style.visibility = names.length > 1 ? "" : "hidden");
  panel.querySelectorAll(".exp-nav[data-step]").forEach(button => {
    button.classList.toggle("exp-tutorial-glow", guideDodge && page !== 1 && Number(button.dataset.step) === 1 - page);
  });
  if (names.length === 1) panel.querySelector(".exp-foot").textContent = expText("消耗品を選択", "Choose supplies");
  root.replaceChildren();
  root.scrollTop = 0;
  if (firstSpGuide === true) return renderFirstSpGuide(root);
  const player = game.players[expMenu.player];
  if (guidePistol && game.players.every(p => trainingStep(p) === 7)) {
    expMenuClose.classList.add("exp-tutorial-glow");
  }
  if (guideDodge
    && (page !== 1 || !player.expeditionProgress.dodgeRequired)) {
    const names = pending.map(p => "P" + p.id).join(" / ");
    const hint = page === 1
      ? expText("回避が未解放のプレイヤーを選んでください。", "Select the player who still needs to unlock Dodge.")
      : expText("スキルツリーのページに切り替えてください。", "Switch to the Skill Tree page.");
    expElement(root, "div", "xp-heading exp-accent exp-tutorial-copy", names + " · " + hint);
  }
  if (!expMenu.store && page !== 2 && game.players.length > 1) {
    const row = expElement(root, "div", "exp-row");
    game.players.forEach((p, i) => {
      const button = expButton(row, "P" + p.id, () => {
        expMenu.player = i;
        expMenu.slot = p.expeditionLoadout.activeSlot;
        renderExpeditionLoadout();
      }, "exp-nav");
      button.setAttribute("aria-pressed", i === expMenu.player);
      if (page === 1 && guideDodge && !pending.includes(player) && pending.includes(p)) button.classList.add("exp-tutorial-glow");
      if (guidePistol && trainingStep(player) === 7 && trainingStep(p) === 4) button.classList.add("exp-tutorial-glow");
    });
  }
  if (expMenu.store) renderExpStore(root, player);
  else [renderExpEquipment, renderExpSkills, renderExpSystem][page](root, player);
  if (!expMenu.store && page === 0) renderEquippedExpCards(root, player);
  if (page === 1 && guideDodge) {
    focusExpButton(root.querySelector('button.exp-tutorial-glow')
      || root.querySelector('.exp-nav[aria-pressed="true"]')
      || panel.querySelector('.exp-dots button[aria-current="true"]'));
    return;
  }
  if (guideDodge) return focusExpButton(panel.querySelector(".exp-dots .exp-tutorial-glow"));
  const preferred = expMenu.store ? ".xp-offer" : ".exp-slot[aria-pressed=true], .xp-node[aria-pressed=true], .exp-action";
  focusExpButton(root.querySelector("button.exp-tutorial-glow") || root.querySelector(preferred)
    || root.querySelector("button") || panel.querySelector(".exp-title"));
}

function renderExpMenuClose() {
  const isShop = !!expMenu.store;
  const isCardUpgrade = expMenu.store === "cards" && expCardShop?.upgrade;
  const isPad = expMenu.device === "gamepad" && !isCardUpgrade;
  expMenuClose.hidden = !!expMenu.town;
  expMenuClose.classList.toggle("is-pad",isPad);
  const [cancel,start] = [expPad(expMenu.padOwner).cancel,expPad(expMenu.padOwner).pause].map(expBindingLabel);
  const label = isShop ? (isPad ? expText(cancel+"で閉じる",cancel+" to close")
    : expText("ショップを閉じる","Close shop"))
    : isPad ? expText(cancel+"ボタン / "+start+"ボタンで閉じる",cancel+" / "+start+" to close")
      : expText("メニューを閉じる","Close menu");
  expMenuClose.textContent = isPad ? (isShop ? "× " + label : label) : "×";
  expMenuClose.setAttribute("aria-label",label);
}

function navigateExpMenu(command) {
  if (expCardGuideIsOpen()) return navigateExpCardGuide(command);
  if (expMenu.store === "cards") return navigateExpCardShop(command);
  const root = expeditionLoadoutPlayers;
  const current = document.activeElement;
  if (expMenu.town && (command==="prev" || command==="next")) return;
  if (command === "prev" || command === "next") return changeExpPage(command === "prev" ? -1 : 1);
  if (command === "resume" || command === "close") return closeExpeditionLoadout();
  if (command === "back") return expMenu.detail ? changeExpPage(0) : closeExpeditionLoadout();
  if (command === "confirm") {
    if (expeditionLoadoutPanel.contains(current)) current.click();
    return;
  }
  const rows = [...root.querySelectorAll(".exp-row")].map(row =>
    [...row.querySelectorAll("button:enabled")]).filter(row => row.length);
  const y = rows.findIndex(row => row.includes(current));
  const step = command === "up" || command === "left" ? -1 : 1;
  if (!rows.length) return;
  if (y < 0) return focusExpButton(rows[0][0], true);
  const row = rows[y], x = row.indexOf(current);
  if (command === "left" || command === "right") {
    focusExpButton(row[(x + step + row.length) % row.length], true);
  } else {
    const next = rows[(y + step + rows.length) % rows.length];
    focusExpButton(next[Math.min(x, next.length - 1)], true);
  }
}

function showFirstSpGuide() {
  const s = game.expedition;
  if (s.race || game.state !== "playing" || s.victory>0 || s.combatLocked || s.drill) return;
  if (s.story.spGuide !== "pending" || dodgeTutorialPlayers().length) return;
  const owner = game.players.find(p => !p.dead && p.expeditionProgress.skillPoints > 0);
  if (!owner) return;
  openExpeditionLoadout(false, false, owner);
  s.story.spGuide = "shown";
  saveExpRun();
}

function renderFirstSpGuide(root) {
  expElement(root, "div", "xp-heading exp-accent exp-tutorial-copy", expText("スキルポイントを獲得！", "Skill points earned!"));
  expElement(root, "div", "exp-line exp-tutorial-copy", game.players.map(p =>
    "P" + p.id + "　" + p.expeditionProgress.skillPoints + " SP").join("　 /　 "));
  expElement(root, "div", "exp-skill exp-tutorial-copy", expText(
    "レベルが上がるたびに1 SPを獲得します。戦闘が終わったら、メニューの「スキルツリー」で最大HPなどを強化したり、新しいスキルを解放したりできます。",
    "Each level gives you 1 SP. Outside combat, open Skill Tree in the menu to upgrade stats such as max HP or unlock new skills."));
  expElement(root, "div", "exp-skill exp-tutorial-copy", expText(
    "使わなかったSPは残ります。今は温存して、あとで好きな強化を選べます。",
    "Unspent SP stays with you. You can save it for later and choose an upgrade when you're ready."));
  if (game.players.length > 1) expElement(root, "div", "exp-skill exp-tutorial-copy", expText(
    "SPはプレイヤーごとに管理されます。P1・P2を選んで強化できます。",
    "Each player has their own SP. Select P1 or P2 before upgrading."));
  const row = expElement(root, "div", "exp-row");
  const later = expButton(row, expText("今は使わずに戻る","Keep SP and resume"),
    closeExpeditionLoadout, "exp-action exp-accent");
  expButton(row, expText("スキルツリーを見る","View skill tree"), renderExpeditionLoadout, "exp-action exp-tutorial-glow");
  focusExpButton(later, true);
}

function openExpeditionLoadout(shop = false, customPanel = false, guideOwner = null) {
  if (game.expedition?.lab) return expTestLab.open();
  if (!game.expedition || game.expedition.victory>0 || game.state !== "playing") return;
  if (shop && (game.expedition.combatLocked || (shop === "cards"
    ? game.expedition.race || game.expedition.currentRoomId !== "hub"
    : !EXP_STORES[shop]))) return;
  resetExpInput();
  game.state = "expeditionLoadout";
  mobileTouch.classList.remove("is-active");
  expMinimap.hidden = true;
  expFullscreenStatus.hidden = true;
  if (!guideOwner && !shop && !customPanel && game.expedition.currentRoomId==="arms") for (const p of game.players) advanceLesson(p,3);
  const owner = guideOwner || game.players.find(p => p.id === expMenu.openedBy) || game.players[0];
  Object.assign(expMenu, { page: guideOwner ? 1 : 0, player: owner.id - 1, slot: owner.expeditionLoadout.activeSlot, detail: "",
    device: expMenu.openedWith || owner.controlType, openedWith: null,
    store: shop || null, selection: null, receipt: null, skill: "hp", modWeapon: expeditionWeaponId(owner), trainingSlotOwner: null,
    keyboardOwner: owner.controlType === "keyboard" ? owner.id : game.players.find(p => p.controlType === "keyboard")?.id || 1,
    padOwner: owner.controlType === "gamepad" ? owner.id : game.players.find(p => p.controlType === "gamepad")?.id || 1,
    openedBy: null });
  if (shop === "cards") resetExpCardShop(owner);
  expMenu.pads.clear();
  pollExpMenuPads(true);
  if (customPanel) return;
  expeditionLoadoutPanel.classList.toggle("in-store",!!shop);
  expeditionLoadoutPanel.classList.remove("hidden");
  renderExpeditionLoadout(!!guideOwner);
}

function closeExpeditionLoadout() {
  if (game.state !== "expeditionLoadout") return;
  discardExpMap();
  if (expMenu.town === "cardGuide") finishExpCardTownGuide();
  if (expMenu.store === "cards") closeExpCardShop();
  expeditionLoadoutPanel.classList.remove("in-store", "card-shop");
  expMenuClose.classList.remove("exp-tutorial-glow");
  if (expMenu.town) {
    expMenu.town=null;
    expeditionLoadoutPanel.classList.remove("town-panel","npc","mirror");
    expeditionLoadoutPanel.removeAttribute("aria-label");
    expeditionLoadoutPanel.setAttribute("aria-labelledby","expeditionLoadoutTitle");
  }
  resetExpInput();
  expMenu.held.clear();
  for (const pad of getConnectedGamepads()) {
    pad.buttons.forEach((button, i) => {
      if (button.pressed || button.value > 0.2) expMenu.held.add(pad.index + "-" + i);
    });
  }
  expeditionLoadoutPanel.classList.add("hidden");
  game.state = "playing";
  updateMobileTouchUI();
  playSfx("resume");
}

function pollExpMenuPads(seed = false) {
  for (const [index, raw] of getConnectedGamepads().entries()) {
    const owner = game.players.find(p => p.gamepadSlot === index);
    if (expAtlas && owner?.id !== expAtlas.owner) continue;
    if (expMenu.store === "cards" || expMenu.town === "cardGuide" ? owner?.id !== expMenu.padOwner
      : (expMenu.store || expMenu.town) && owner !== game.players[expMenu.player]) continue;
    const pad = readGamepad(index, owner?.id || 1);
    if (!pad) continue;
    const closeOnCancel = !expAtlas && !expMenu.store && !expMenu.town;
    const inputs = { resume: pad.pause, close: closeOnCancel && pad.cancel,
      back: pad.back || !closeOnCancel && pad.cancel,
      prev: pad.prevPage, next: pad.nextPage, confirm: pad.confirm,
      up: pad.menuUp, down: pad.menuDown, left: pad.shopLeft, right: pad.shopRight };
    if (expAtlas && (pad.moveX || pad.moveY)) {
      for (const cmd of ["up","down","left","right"]) inputs[cmd] = false;
      if (!expAtlas.waitForNeutral) {
        expMenu.device = "gamepad";
        expAtlas.x += pad.moveX * 5 / expAtlas.zoom;
        expAtlas.y += pad.moveY * 5 / expAtlas.zoom;
        expAtlas.aimAtCenter();
        paintExpMap();
      }
    } else if (expAtlas) expAtlas.waitForNeutral = false;
    const old = expMenu.pads.get(raw.index) || {};
    expMenu.pads.set(raw.index, inputs);
    if (seed) continue;
    const command = Object.keys(inputs).find(key => inputs[key] && !old[key]);
    if (command) {
      expMenu.padOwner = owner?.id || 1;
      expMenu.device = "gamepad";
      if (expAtlas) {
        refreshExpTutorialSpotlight();
        return expAtlas.command(command);
      }
      renderExpMenuClose();
      navigateExpMenu(command);
      if (game.state !== "expeditionLoadout") return;
    }
  }
}

function townDialogue(site) {
  const s=game.expedition, g=TOWN_GUIDES[site.id];
  const defeated=id=>s.bosses.includes(id)||s.bosses.includes(id.toLowerCase());
  if (s.story.hiddenDefeated || defeated("hidden") || defeated("REVENANT"))
    return [expText(...({
      east:["本当に伝説の剣士を倒したのか。今度は君の話が噂になるぞ。","You beat the legendary swordsman. Now people will tell your story."],
      west:["地下の赤い光が消えたね。無事でよかった。","The red light below is gone. I’m glad you made it back."],
      south:["あの場所で二度も強敵に勝つなんてね。最初の一戦を覚えてる？","Two victories in the same arena. Remember your first fight there?"],
      north:["昨夜から足元の振動が止まってる。街もやっと眠れそうだ。","The ground stopped shaking last night. The city can finally sleep."]
    })[site.id])];
  const lines=s.story.complete || defeated("north") || defeated("NEXUS") ? g.final
    : defeated(site.id) || defeated(g.boss) ? g.after : g.before;
  return lines.filter((_,i)=>i%2===(currentLanguage==="ja"?0:1));
}

function openTownPanel(player,site) {
  expMenu.openedBy=player.id;
  openExpeditionLoadout(false,true);
  expMenu.town=site.kind;
  const panel=expeditionLoadoutPanel, root=expeditionLoadoutPlayers;
  panel.classList.add("town-panel",site.kind);
  panel.classList.remove("hidden");
  root.replaceChildren();
  root.scrollTop=0;
  const title=expElement(root,"div","town-title",expSiteLabel(site));
  panel.setAttribute("aria-label",title.textContent);
  panel.removeAttribute("aria-labelledby");
  if (site.kind==="npc") {
    const guide=TOWN_GUIDES[site.id], lines=townDialogue(site);
    title.style.color=guide.color;
    const body=expElement(root,"div","town-copy");
    const row=expElement(root,"div","exp-row");
    let index=0;
    const next=expButton(row,"",()=>{
      if (++index>=lines.length) return closeExpeditionLoadout();
      show();
    },"exp-action exp-accent");
    expButton(row,expText("会話を終了","End conversation"),closeExpeditionLoadout,"exp-action");
    function show() {
      title.textContent=expSiteLabel(site)+"    /    "+(index+1)+" · "+lines.length;
      body.textContent=lines[index];
      next.textContent=index+1<lines.length?expText("次へ　›","Next　›"):expText("閉じる","Close");
      focusExpButton(next,true);
    }
    show();
    return;
  }
  title.textContent="P"+player.id+"   /   "+expText("鏡　パイロットカラー","Mirror · Pilot color");
  const preview=expElement(root,"canvas","town-preview");
  preview.width=480;preview.height=100;
  const palette=["#72e6d0","#6eafff","#ff778e","#ffc36b","#d3f082","#cb9dff","#f6fbff","#ff9ae1"];
  let color=expPilotColor(player);
  const buttons=[],channels=[];
  function paint() {
    const c=preview.getContext("2d");
    c.fillStyle="#192936";c.fillRect(0,0,480,100);
    c.save();c.translate(158,50);c.scale(2.2,2.2);
    drawPilot(c,color,player.radius);
    drawExpeditionWeaponIcon(c,expeditionWeaponId(player),player.radius+12,0,34,.95,true);
    c.restore();
    c.fillStyle="#f3fbff";c.font="bold 23px monospace";c.fillText(color.toUpperCase(),285,58);
    buttons.forEach((b,i)=>b.setAttribute("aria-pressed",palette[i]===color));
    channels.forEach((label,i)=>label.textContent="RGB"[i]+"  "+parseInt(color.slice(i*2+1,i*2+3),16));
  }
  const swatches=expElement(root,"div","exp-row");
  palette.forEach(hex=>{
    const b=expButton(swatches,"",()=>{color=hex;paint()},"town-swatch");
    b.setAttribute("aria-label",hex);
    b.style.background=hex;
    buttons.push(b);
  });
  for (let i=0;i<3;i++) {
    const row=expElement(root,"div","exp-row town-rgb");
    const adjust=delta=>{
      const start=i*2+1, value=parseInt(color.slice(start,start+2),16);
      color=color.slice(0,start)+clamp(value+delta,0,255).toString(16).padStart(2,"0")+color.slice(start+2);
      paint();
    };
    expButton(row,"−16",()=>adjust(-16),"exp-tool");
    expButton(row,"−1",()=>adjust(-1),"exp-tool");
    channels.push(expElement(row,"strong",""));
    expButton(row,"+1",()=>adjust(1),"exp-tool");
    expButton(row,"+16",()=>adjust(16),"exp-tool");
  }
  const row=expElement(root,"div","exp-row");
  expButton(row,expText("確定","Apply"),()=>{
    player.expeditionProgress.color=color;
    saveExpRun();
    closeExpeditionLoadout();
  },"exp-action exp-accent");
  expButton(row,expText("キャンセル","Cancel"),closeExpeditionLoadout,"exp-action");
  paint();
  focusExpButton(buttons[Math.max(0,palette.indexOf(color))],true);
}

function fieldNotice(text) {
  const s=game.expedition;
  s.notice=text;s.messageTimer=3;
}

function firstTripStage(s) {
  return !s.race && !s.run.loop && s.story.tutorialDone ? s.story.firstTrip : null;
}

function markFirstTripPrepared() {
  const s = game.expedition;
  if (s.currentRoomId === "hub" && firstTripStage(s) === "prepare") s.story.firstTrip = "depart";
}

function firstTripUpgradeTip(s) {
  for (const p of game.players) {
    const equipped = expeditionWeaponId(p);
    const weapon = equipped || (s.ownedWeapons.includes("pistol") ? "pistol" : null);
    const level = s.weaponUpgrades[weapon]?.damage || 0;
    const cost = EXP_STORES.weapons.mods[weapon]?.damage?.[level];
    if (cost !== undefined && expPrice(p,cost) <= s.wallet.hundredths) {
      const name = t(EXPEDITION_WEAPONS[weapon].nameKey);
      const price = formatDamageAmount(expPrice(p,cost)/100);
      return expText(`武器屋で${name}の威力 +${EXP_MODS.damage.step}%（${price} C）`,
        `Armory: ${name} damage +${EXP_MODS.damage.step}% (${price} C)`);
    }
  }
  for (const p of game.players) {
    const progress = p.expeditionProgress;
    const prefix = game.players.length>1 ? "P"+p.id+" · " : "";
    if (!progress.unlocked.includes("dodge") && progress.skillPoints>=EXP_ACTIVES.dodge.cost)
      return prefix+expText("スキルツリーで回避を解放（1 SP）","Skill Tree: unlock Dodge (1 SP)");
    if (progress.skillPoints>=EXP_SKILLS.hp.cost && progress.skills.hp<EXP_SKILLS.hp.max)
      return prefix+expText("スキルツリーで最大HP +1（1 SP）","Skill Tree: +1 max HP (1 SP)");
  }
  return expText("街でHPが回復。次の部屋へ進もう","Town restored your HP. Head out to the next room.");
}

function firstTripAdvice(s,room) {
  if (room.id === "hub" && expCardShopVisitRequired(s)) return expText("カードショップに行こう", "Visit the Card Shop");
  const stage = firstTripStage(s);
  if (stage==="explore" && room.id==="home") return expText("最初の探索：南の扉から中央街へ","First expedition: take the south door to town");
  if (stage==="explore" && room.id==="hub") return expText("東・西・南の好きな方面で、戦闘部屋を1つ攻略","Choose east, west, or south and clear one combat room");
  if (stage==="prepare" && room.id==="hub") return firstTripUpgradeTip(s);
  if (stage==="depart" && room.id==="hub") return expText("準備完了。次の部屋で強化を試そう","Ready to head out. Try your upgrade in the next room.");
  return "";
}

function northRouteAdvice(s,room) {
  if (s.race || s.openLocks.includes("dual")) return "";
  const defense = s.fieldKeys.includes("armor"), power = s.fieldKeys.includes("power");
  if (room.id==="north_gate") return expText("警備管制路から左右に分かれ、認証を2つ集めよう","Collect two IDs from the branches off Patrol Lane");
  if (room.id==="north_final") {
    if (defense && power) return expText("認証2 / 2。中央の北扉へ進もう","2 / 2 IDs. Take the central north door.");
    return (defense ? "✓ " : "← ")+keyLabel("armor")+"   /   "+(power ? "✓ " : "→ ")+keyLabel("power");
  }
  if (room.id==="north_cache") return defense ? expText("防衛認証を回収済み。東の扉で警備管制路へ","Defense ID collected. Take the east door back to Patrol Lane.")
    : expText("左側の宝箱から防衛認証を回収","Collect the Defense ID from the chest on the left");
  if (room.id==="north_scan") return power ? expText("電源認証を回収済み。西の扉で警備管制路へ","Power ID collected. Take the west door back to Patrol Lane.")
    : expText("北の扉から配電格子へ。奥に電源認証","Take the north door to Power Grid for the Power ID");
  if (room.id==="north_grid") return power ? expText("電源認証を回収済み。南の扉で走査回廊へ","Power ID collected. Take the south door back to Scan Gallery.")
    : expText("奥の宝箱から電源認証を回収","Collect the Power ID from the chest ahead");
  return "";
}

function expeditionDoorGuide(s,room,direction) {
  if (s.combatLocked || s.victory) return "";
  if (room.id==="hub" && firstTripStage(s)==="explore") {
    if (expCardShopVisitRequired(s)) return "";
    return {
      west:expText("← 西方面","← West"),
      east:expText("東方面 →","East →"),
      south:expText("↓ 南方面","↓ South")
    }[direction] || "";
  }
  if (s.race || room.id!=="north_final" || s.openLocks.includes("dual")) return "";
  const keys = {west:"armor",east:"power"};
  if (keys[direction]) {
    const key = keys[direction];
    return (s.fieldKeys.includes(key) ? "✓ " : direction==="west" ? "← " : "→ ")+keyLabel(key);
  }
  if (direction==="north") return s.fieldKeys.includes("armor") && s.fieldKeys.includes("power")
    ? expText("↑ 中枢へ","↑ Core") : expText("認証2つで解放","Requires both IDs");
  return "";
}

const expDefeatHints = {
  cards: ["カードの空き枠", "Empty card slots",
    "街のカードショップで、解放済みのカードを無料で装備できます。",
    "Visit the Card Shop in town to equip unlocked cards for free."],
  build: ["カードの組み合わせ", "Card combinations",
    "カードショップでは組み合わせを無料で変えられます。武器や立ち回りに合う効果を試してみましょう。",
    "Change your cards for free at the Card Shop. Try effects that complement your weapons or tactics."],
  upgrade: ["装備武器の強化", "Upgrade your weapon",
    "街の武器屋で、装備中の武器に残っている強化を確認してみましょう。",
    "Check the armory in town for upgrades still available for your equipped weapons."],
  switch: ["所持武器を試す", "Try another weapon",
    "所持している別の武器を試してみましょう。敵との距離や部屋の広さで使い分けられます。",
    "Try another weapon you own. Different weapons suit different distances and room layouts."],
  skills: ["未使用のスキルポイント", "Unspent skill points",
    "安全な場所でメニューのスキルツリーを開き、使えるSPで次の強化やスキルを選んでみましょう。",
    "Open the skill tree somewhere safe and use your spare SP on an upgrade or skill."],
  heal: ["回復アイテムの補充", "Restock medkits",
    "回復アイテムが空なら、道具屋や補給端末で補充しておくと次の戦いに備えられます。",
    "If you're out of medkits, look for a supply shop or station before your next fight."],
  grenade: ["グレネードの補充", "Restock grenades",
    "グレネードが空なら、道具屋や補給端末で補充しておくと、敵が集まった場面に備えられます。",
    "If you're out of grenades, restock at a supply shop or station to prepare for groups of enemies."],
  health: ["最大HPとカード効果", "Max HP and card effects",
    "最大HPを減らすカードを外すと耐久力を確保できます。今の組み合わせと別の構成を比べてみましょう。",
    "Removing a card that lowers max HP gives you more room to take hits. Try comparing it with a different build."],
  regroup: ["街で装備を見直す", "Regroup in town",
    "同じ部屋に何度か挑んだときは、街で装備や補給を見直してから戻る手もあります。",
    "After a few attempts at the same room, consider heading to town to adjust your equipment and restock."],
  boss: ["攻撃後の隙を狙う", "Look for an opening",
    "ボスの攻撃の合図と、攻撃後に動きが止まるタイミングを観察してみましょう。",
    "Watch for the boss's attack cues and the pauses after attacks before committing to a counterattack."],
  coop: ["協力時の役割分担", "Share roles in co-op",
    "武器やカードの役割を分けてみましょう。片方が距離を保つと、もう片方も動く余地を作れます。",
    "Try complementary weapons and cards. One player can keep their distance to give the other room to move."],
  aim: ["照準を合わせる", "Line up your shot",
    "敵の動きを見ながら照準を合わせ、狙いが定まってから撃ってみましょう。",
    "Watch how the enemy moves and line up your aim before firing."],
  parry: ["パリィのタイミング", "Time your parry",
    "弾の動きを見て、自分に届く直前にパリィを合わせてみましょう。",
    "Watch the incoming shot and try to parry just before it reaches you."],
  move: ["動ける場所を確保", "Keep space to move",
    "壁際に追い込まれそうなときは、早めに広い場所へ移動できると立て直しやすくなります。",
    "When you're getting pinned against a wall, move toward open space early to give yourself room to recover."],
  watch: ["相手の動きを見る", "Watch the enemy",
    "相手と少し距離を取り、攻撃の合図を見てから動いてみましょう。",
    "Give yourself some distance and watch for the enemy's attack cue before moving."]
};

function selectExpeditionDefeatHint(state) {
  const previous = state.defeatHint;
  const roomId = state.currentRoomId;
  const streak = previous?.roomId === roomId ? previous.streak + 1 : 1;
  const players = game.players;
  const candidates = [];
  if (!state.story.tutorialDone) {
    const step = trainingMin();
    if (step >= 11) candidates.push("parry");
    if (step >= 5) candidates.push("aim");
  } else {
    const available = expeditionCards.available(state.cards);
    const fullLoadouts = players.map(p => state.cards?.loadouts[p.id - 1] ?? []);
    const equippedCards = fullLoadouts.flat().filter(Boolean);
    if (streak >= 3) candidates.push("regroup");
    if (fullLoadouts.some((slots, i) => slots.some((id, slot) => !id && available.some(card =>
      !expeditionCards.slotIssue(state.cards, players[i].id, slot, card.id))))) candidates.push("cards");
    if (players.some(({ expeditionProgress: progress }) => progress.dodgeRequired
      ? progress.skillPoints >= EXP_ACTIVES.dodge.cost
      : Object.entries(EXP_SKILLS).some(([id, skill]) => progress.skillPoints >= skill.cost && (progress.skills[id] ?? 0) < skill.max)
        || Object.entries(EXP_ACTIVES).some(([id, skill]) => progress.skillPoints >= skill.cost && !progress.unlocked.includes(id)))) {
      candidates.push("skills");
    }
    if (streak === 2) candidates.push("regroup");
    if (available.some(card => equippedCards.includes(card.id) && card.effects?.stats?.maxHp < 0)) candidates.push("health");
    if (players.some(p => p.healCharges === 0)) candidates.push("heal");
    if (state.grenadesUnlocked && players.some(p => p.expeditionLoadout.grenades === 0)) candidates.push("grenade");
    if (state.rematch || game.enemies.some(enemy => enemy.bossId && enemy.hp > 0)) candidates.push("boss");
    if (players.some(p => p.expeditionLoadout.slots.some(id => id && Object.entries(EXP_MOD_PRICES[id] ?? {})
      .some(([stat, prices]) => (state.weaponUpgrades[id]?.[stat] ?? 0) < prices.length)))) candidates.push("upgrade");
    if (players.some(p => state.ownedWeapons.some(id => id !== expeditionWeaponId(p)))) candidates.push("switch");
    if (equippedCards.length) candidates.push("build");
    if (players.length > 1) candidates.push("coop");
  }
  candidates.push("move", "watch");
  state.defeatHint = { roomId, streak, id: candidates.find(id => id !== previous?.id) };
}

function renderExpeditionDefeatHint() {
  const s = game.expedition;
  const tip = game.mode === "expedition" && game.state === "lost" && !s?.race && expDefeatHints[s?.defeatHint?.id];
  expDefeatTip.toggleAttribute("hidden", !tip);
  if (!tip) return;
  const version = s.defeatHint.id + "-" + currentLanguage;
  if (expDefeatTip.dataset.version === version) return;
  expDefeatTip.dataset.version = version;
  const [jaTitle, enTitle, jaBody, enBody] = tip;
  expDefeatTip.querySelector("strong").textContent = expText(jaTitle, enTitle);
  expDefeatTip.querySelector("p").textContent = expText(jaBody, enBody);
}

function keyLabel(id) { return expText(...FIELD_KEYS[id]); }
function fieldPrompt(destination) {
  expMenu.openedBy=1;
  openExpeditionLoadout(false,true);
  expMenu.town="threshold";
  const root=expeditionLoadoutPlayers, panel=expeditionLoadoutPanel;
  root.replaceChildren();
  panel.classList.add("town-panel");
  panel.classList.remove("hidden");
  const title=hiddenEncounter(destination.roomId)?expText("赤い残光が揺れている。挑戦しますか？","A crimson echo stirs. Accept the duel?"):expText("この先はボス部屋です","Boss chamber ahead");
  panel.removeAttribute("aria-labelledby");panel.setAttribute("aria-label",title);
  expElement(root,"div","town-title",title);
  expElement(root,"div","town-copy",
    expText("装備や消耗品の準備はできていますか？　このまま進みますか？","Check your gear and supplies. Are you ready to enter?"));
  const row=expElement(root,"div","exp-row");
  const back=expButton(row,expText("引き返す","Go back"),closeExpeditionLoadout);
  expButton(row,expText("進む","Enter"),()=>{
    if (!row.isConnected || game.state!=="expeditionLoadout" || expMenu.town!=="threshold") return;
    closeExpeditionLoadout();
    enterExpeditionRoom(destination.roomId,destination.entryId);
  },"exp-action exp-accent");
  focusExpButton(back,true);
}

function expSiteLabel(site) {
  if(site.kind==="rematch")return expText("ボス再戦","Boss rematch");
  if(site.kind==="trophy")return t("button.achievements");
  if (site.kind==="npc") return expText(...TOWN_GUIDES[site.id].name);
  if (site.id==="home") return expText("自宅","Home");
  if (site.id==="exit") return expText("街へ","City");
  if (site.id==="stairs") return expText("地下へ","Underground");
  if (site.id==="mirror") return expText("鏡・カラー変更","Mirror · Color");
  if (site.reward?.boss) return expText("討伐報酬","Boss reward");
  if (site.reward?.key) return keyLabel(site.reward.key);
  if (site.lock && !game.expedition.openLocks.includes(site.lock)) return "× "+keyLabel(site.lock);
  if (site.storeId==="field") return expText("補給端末","Supply station");
  if (site.storeId==="cards") return expText("カードショップ","Card Shop");
  if (site.storeId) return site.storeId === "weapons" ? expText("武器屋","Armory") : expText("道具屋","Supplies");
  if (site.kind === "warp") return expText("帰還地点","Hub arrival");
  if (site.kind === "pickup") return "EXP +1 Lv";
  return expText("宝箱","Cache");
}

function rematchRewardLabel({coins,xp}) {
  return "+"+formatDamageAmount(coins/100)+" C · +"+xp+" EXP";
}
let expAtlas = null;

function exploredPositions(s) {
  // Keep both discovered floors selectable without exposing the surface in advance.
  const positions = new Map();
  if (s.roomStates.hub.visited) positions.set("hub",[0,0]);
  // Legacy saves can contain discoveries beyond a newly inserted junction.
  for (const r of FIELD_ROOMS) if (s.roomStates[r.id].visited)
    positions.set(r.id,[218*r.grid[0],144*r.grid[1]]);
  if (s.roomStates.home.visited) positions.set("home",[-436,432]);
  if (s.roomStates.ladder.visited) positions.set("ladder",[-654,576]);
  else if (expeditionRoom()?.walls) positions.set(s.currentRoomId,[0,0]);
  for (const [id, [x,y]] of positions) {
    for (const [dir,exit] of Object.entries(expeditionRoom(id).exits)) {
      if (!s.roomStates[exit.roomId].visited || positions.has(exit.roomId)) continue;
      const [dx,dy] = expDirections[dir];
      const shaft = (id==="ready" && dir==="north") || (id==="warden" && dir==="south");
      positions.set(exit.roomId, [x + dx*218,y + dy*(shaft?432:144)]);
    }
  }
  return positions;
}

let minimapState = null, minimapKey = "";
function updateExpMinimap(s,touchVisible) {
  expMinimap.hidden = !s || touchVisible || game.state !== "playing"
    || !!(s.victory || s.drill) || !expMapUnlocked();
  if (expMinimap.hidden) return;
  const bindings = game.players.filter(p=>!p.dead && p.controlType!=="touch")
    .map(p=>expBindingLabel((p.controlType==="gamepad" ? expPad(p.id) : expKeys(p.id)).map));
  const keys = [...new Set(bindings)].join(" / ");
  const key = [s.currentRoomId,viewWidth,viewHeight,currentLanguage,keys].join(":");
  if (s === minimapState && key === minimapKey) return;
  minimapState = s;
  minimapKey = key;
  const label = expText("探索マップを開く","Open expedition map") + " · " + keys;
  expMinimapOpen.textContent = keys;
  expMinimapOpen.title = label;
  expMinimapOpen.setAttribute("aria-label",label);
  const positions = exploredPositions(s);
  const current = positions.get(s.currentRoomId);
  const w = expMinimapCanvas.clientWidth, h = expMinimapCanvas.clientHeight;
  const ratio = Math.min(window.devicePixelRatio || 1,2);
  expMinimapCanvas.width = Math.round(w*ratio);
  expMinimapCanvas.height = Math.round(h*ratio);
  if (!current) return;
  const g = expMinimapCanvas.getContext("2d");
  g.setTransform(ratio,0,0,ratio,w*ratio/2,h*ratio/2);
  const zoom = Math.min(w/760,h/500);
  const points = new Map([...positions].map(([id,[x,y]])=>[id,[(x-current[0])*zoom,(y-current[1])*zoom]]));
  g.strokeStyle = "#718da1";
  g.lineWidth = 1.5;
  g.beginPath();
  for (const [id,[x,y]] of points) {
    for (const {roomId} of Object.values(expeditionRoom(id).exits)) {
      const neighbor = points.get(roomId);
      if (!neighbor) continue;
      g.moveTo(x,y);
      g.lineTo(...neighbor);
    }
  }
  g.stroke();
  for (const [id,[x,y]] of points) {
    if (x < -w/2-6 || x > w/2+6 || y < -h/2-6 || y > h/2+6) continue;
    const here = id === s.currentRoomId;
    g.fillStyle = here ? "#a5f6ed" : expeditionRoom(id).bossId ? "#c17e82" : "#7493a8";
    g.fillRect(x-(here?7:5),y-(here?5:4),here?14:10,here?10:8);
  }
}

function paintExpMap() {
  const a = expAtlas;
  if (!a) return;
  if (a.guideTarget) refreshExpTutorialSpotlight();
  const s = game.expedition, c = a.canvas, w = c.clientWidth, h = c.clientHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  c.width = w*ratio; c.height = h*ratio;
  const g = c.getContext("2d");
  g.scale(ratio,ratio);
  g.translate(w/2,h/2);
  g.scale(a.zoom,a.zoom);
  g.translate(-a.x,-a.y);
  const left = a.x-w/(2*a.zoom), top = a.y-h/(2*a.zoom);
  g.fillStyle = "#162433";
  for (let x = Math.floor(left/24)*24; x < 2*a.x-left; x+=24) g.fillRect(x,top,1,h/a.zoom);
  for (let y = Math.floor(top/24)*24; y < 2*a.y-top; y+=24) g.fillRect(left,y,w/a.zoom,1);
  g.textAlign = "center";
  g.font = "bold 14px Segoe UI,sans-serif";
  for (const [id,[x,y]] of a.rooms) {
    const room = expeditionRoom(id);
    for (const [dir,exit] of Object.entries(room.exits)) {
      const [dx,dy] = expDirections[dir];
      const known = a.rooms.get(exit.roomId);
      const lock = (exit.gate && !s.openLocks.includes(exit.gate)) || lessonLocked(room,dir) || (room.id === "hub" && dir === "north" && !s.finalUnlocked)
        || (id === s.currentRoomId && s.combatLocked);
      g.strokeStyle = lock ? "#ff8792" : "#7494a9";
      g.lineWidth = 3;
      g.setLineDash(known ? [] : [5,5]);
      g.beginPath(); g.moveTo(x,y); g.lineTo(...(known || [x+dx*104,y+dy*68])); g.stroke();
      if (lock) {
        g.fillStyle = "#ff8792";
        g.fillText("×",x+dx*91+dy*12,y+dy*55+dx*14+4);
      }
    }
  }
  // Building doors and ladders are interactions, not cardinal exits.
  for (const [from,to] of [["hub","home"],["home","ladder"]]) {
    const a1=a.rooms.get(from),a2=a.rooms.get(to);
    if (!a1 && !a2) continue;
    g.strokeStyle="#79d6ec";g.lineWidth=2;g.setLineDash(a1 && a2 ? [] : [4,6]);
    const [x,y]=a1||a2;
    g.beginPath();g.moveTo(x,y);
    if (a1 && a2) {
      if (from==="hub") {g.lineTo(-109,90);g.lineTo(-109,350);}
      g.lineTo(...a2);
    } else g.lineTo(x+(a1?98:-98),y+(a1?68:-68));
    g.stroke();
  }
  g.setLineDash([]);
  const respawn = s.combatLocked ? expRespawnPoint() : { roomId: s.currentRoomId, entryId: s.entryId };
  for (const [id,[x,y]] of a.rooms) {
    const room = expeditionRoom(id), here = id === s.currentRoomId;
    g.fillStyle = here ? "#204154" : "#192936";
    const guided = a.guideTarget === id && !a.target;
    g.strokeStyle = guided ? "#a2f4ff" : id === (a.hover || a.target) ? "#ffce80" : here ? "#79D6EC" : "#405365";
    g.lineWidth = guided ? 4 : here ? 3 : 2;
    g.beginPath(); g.roundRect(x-75,y-39,150,78,8); g.fill(); g.stroke();
    if(room.bossId && (room.terrain||!s.story.legacy)){
      // Keep the inner focus/current-room stroke independent from the boss border.
      g.strokeStyle="#ff6484";g.lineWidth=3;
      g.beginPath();g.roundRect(x-80,y-44,160,88,11);g.stroke();
    }
    g.fillStyle = here ? "#79D6EC" : "#e2ecf2";
    g.fillText((here ? "● " : "") + t(room.nameKey) + (s.roomStates[id].cleared ? " ✓" : ""),x,y-9,140);
    const symbols = [];
    for (const site of room.sites || []) {
      if (s.race && site.storeId === "cards") continue;
      if (!site.position) continue;
      if (site.kind === "warp") symbols.push("◆");
      if (site.storeId) symbols.push(site.storeId === "items" ? "+" : "⚒");
      if(site.id==="boss-repeat"&&!s.run.loop)continue;
      if(site.reward?.boss && !s.bosses.includes(site.reward.boss))continue;
      if (site.kind === "chest") symbols.push(expTaken(site) ? "☑" : site.lock && !s.openLocks.includes(site.lock) ? "× "+keyLabel(site.lock) : "▣");
      if (site.kind==="gate" && !expTaken(site)) symbols.push("× "+keyLabel(site.lock));
      if (site.kind==="key" && !expTaken(site)) symbols.push(keyLabel(site.reward.key));
      if (site.kind === "pickup" && !expTaken(site)) symbols.push("EXP");
    }
    if (id==="home") symbols.push(expText("鏡","Mirror"));
    if (["ladder","home"].includes(id) && a.rooms.has("ladder") && a.rooms.has("home")) symbols.push(id==="home" ? "⇩" : "⇧");
    if (room.bossId && (room.terrain || !s.story.legacy)) symbols.push(s.bosses.includes(room.bossId) ? "BOSS ✓" : "BOSS");
    g.fillStyle = "#79D6EC";
    g.fillText(symbols.join("   "),x,y+19,138);
    if (id === respawn.roomId) {
      const [dx,dy] = expDirections[respawn.entryId] || [0,1];
      g.fillStyle = "#ffce80";
      g.fillText("✚",x+dx*65,y+dy*30+5);
    }
  }
  if (a.aiming) {
    g.translate(a.x,a.y);
    g.scale(1/a.zoom,1/a.zoom);
    g.strokeStyle = a.hover ? "#ffce80" : "#79D6EC";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0,0,6,0,Math.PI*2);
    g.moveTo(-12,0); g.lineTo(-4,0); g.moveTo(4,0); g.lineTo(12,0);
    g.moveTo(0,-12); g.lineTo(0,-4); g.moveTo(0,4); g.lineTo(0,12);
    g.stroke();
  }
}

function focusExpMap(id) {
  const a = expAtlas;
  [a.x,a.y] = a.rooms.get(id);
  paintExpMap();
}

function chooseExpTravel(id) {
  const a = expAtlas, s = game.expedition;
  const target = expeditionRoom(id);
  if (!a || !target || !a.rooms.has(id) || !trainingTravelAllowed(id) || s.combatLocked || a.owner !== 1) return;
  a.aiming = false;
  a.hover = null;
  a.target = id;
  focusExpMap(id);
  a.prompt.textContent = t(target.nameKey) + expText("へ移動しますか？", " · Travel here?");
  a.go.disabled = false;
  a.go.classList.toggle("exp-tutorial-glow", a.guideTarget === id);
  a.go.focus({preventScroll:true});
}

function discardExpMap() {
  if (!expAtlas) return;
  expAtlas.dispose?.();
  expAtlas.root.remove();
  expAtlas = null;
  refreshExpTutorialSpotlight();
}

function closeExpMap() {
  discardExpMap();
  closeExpeditionLoadout();
}

function openExpMap(player) {
  if (expAtlas || player.dead || game.expedition?.victory>0 || game.expedition?.drill || game.state !== "playing" || !expMapUnlocked()) return;
  expMenu.openedBy = player.id;
  openExpeditionLoadout(false, true);
  const s = game.expedition;
  const root = expElement(document.body,"section","");
  root.id = "expAtlas";
  root.setAttribute("role","dialog");
  root.setAttribute("aria-modal","true");
  root.addEventListener("pointerdown", event => {
    expMenu.device = event.pointerType === "touch" ? "touch" : "keyboard";
    refreshExpTutorialSpotlight();
  });
  const a = expAtlas = { root, owner: player.id, rooms: exploredPositions(s), zoom: 1, x:0, y:0 };
  const guideTravel = !s.story.gate && trainingTravelAllowed("fork");
  const bar = expElement(root,"div","atlas-bar");
  expElement(bar,"strong","",expText("探索マップ","EXPEDITION MAP") + "  /  P" + player.id);
  const zoom = factor => { a.zoom = Math.max(.5,Math.min(2,a.zoom*factor)); paintExpMap(); };
  expButton(bar,"−",() => zoom(.8));
  expButton(bar,"+",() => zoom(1.25));
  const center = expButton(bar,expText("◎ 現在地","◎ Center"),() => focusExpMap(s.currentRoomId));
  expButton(bar,expText("閉じる","Close"),closeExpMap);
  const canvas = a.canvas = expElement(root,"canvas","");
  expElement(root,"div","atlas-key",expText(
    "● 現在地　✚ 復活地点　✓ 攻略済　┄ 未探索　× 封鎖　◆ 帰還地点　⚒ 武器屋　+ 道具屋　▣ 宝箱　☑ 取得済",
    "● Here   ✚ Respawn   ✓ Cleared   ┄ Unknown   × Locked   ◆ Hub arrival   ⚒ Armory   + Supplies   ▣ Cache   ☑ Taken"));
  const routeAdvice = northRouteAdvice(s,expeditionRoom());
  if (routeAdvice) expElement(root,"div","atlas-key",routeAdvice);
  const dodgePending = !s.combatLocked && dodgeTutorialPlayers().length > 0;
  const canTravel = !s.combatLocked && a.owner === 1 && !dodgePending;
  a.guideTarget = guideTravel && canTravel ? "fork" : null;
  const cycle = step => {
    const ids = [...a.rooms.keys()].filter(trainingTravelAllowed);
    if (!ids.length) return;
    chooseExpTravel(ids[(ids.indexOf(a.target || s.currentRoomId) + step + ids.length) % ids.length]);
  };
  const choice = expElement(root,"div","atlas-bar atlas-choice");
  if (canTravel) expButton(choice,"‹",() => cycle(-1));
  a.prompt = expElement(choice,"span","exp-tutorial-copy",dodgePending ? expText("スキルツリーで回避を解放すると移動できます","Unlock Dodge in the Skill Tree to travel")
    : canTravel && !s.story.gate ? (guideTravel ? expText("分岐地点を選択","Select Junction") : expText("訓練中は移動不可","Travel locked during training")) : canTravel ? expText("移動先を選択","Select destination")
    : s.combatLocked ? expText("戦闘中は移動不可","Travel locked in combat")
    : expText("移動操作はP1のみ","Only P1 can initiate travel"));
  if (canTravel) expButton(choice,"›",() => cycle(1));
  a.go = expButton(choice,expText("移動する","Travel"),() => {
    if (!a.target || a.owner !== 1 || expAtlas !== a) return;
    if (travelExpRoom(a.target)) closeExpMap();
  });
  a.go.disabled = true;
  a.aimAtCenter = () => {
    if (!canTravel) return;
    a.aiming = true;
    a.target = null;
    a.go.disabled = true;
    a.go.classList.remove("exp-tutorial-glow");
    a.hover = [...a.rooms].find(([id, [x,y]]) => trainingTravelAllowed(id) && Math.abs(x-a.x)<75 && Math.abs(y-a.y)<39)?.[0];
    a.prompt.textContent = a.hover ? t(expeditionRoom(a.hover).nameKey) + "  ·  " +
      expBindingLabel(expPad(a.owner).confirm) + expText(" 選択"," Select") :
      expText("部屋を中央に合わせる","Center a room");
  };
  expElement(root,"div","atlas-key exp-tutorial-copy",expText("Lスティックで中央に合わせて決定　ドラッグ・矢印で移動　タップ / Tab・十字で選択",
    "Center with left stick and confirm · Drag / arrows to pan · Tap / Tab / D-pad"));
  a.zoom = Math.min(1,Math.max(.65,canvas.clientWidth/640));
  focusExpMap(guideTravel ? "fork" : s.currentRoomId);
  center.focus({preventScroll:true});
  let drag;
  const dragEvents = new AbortController();
  a.cancelDrag = (pointerId = drag?.pointerId) => {
    if (!drag || drag.pointerId !== pointerId) return;
    drag = null;
    releaseTouchCapture(canvas, pointerId);
  };
  a.dispose = () => {
    a.cancelDrag();
    dragEvents.abort();
  };
  canvas.onpointerdown = e => {
    if (drag || e.button !== 0) return;
    drag = { pointerId:e.pointerId,x:e.clientX,y:e.clientY,cx:a.x,cy:a.y };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  };
  window.addEventListener("pointermove", e => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    a.x = drag.cx-(e.clientX-drag.x)/a.zoom;
    a.y = drag.cy-(e.clientY-drag.y)/a.zoom;
    if (a.aiming) a.aimAtCenter();
    paintExpMap();
  }, { signal: dragEvents.signal });
  canvas.onlostpointercapture = e => a.cancelDrag(e.pointerId);
  window.addEventListener("pointercancel", e => a.cancelDrag(e.pointerId), { signal: dragEvents.signal });
  window.addEventListener("pointerup", e => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    const tap = Math.hypot(e.clientX-drag.x,e.clientY-drag.y) < 6;
    a.cancelDrag(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    if (!tap || e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
    const x = a.x + (e.clientX-rect.left-rect.width/2)/a.zoom, y = a.y + (e.clientY-rect.top-rect.height/2)/a.zoom;
    for (const [id,[cx,cy]] of a.rooms) {
      if (Math.abs(x-cx)<75 && Math.abs(y-cy)<39) chooseExpTravel(id);
    }
  }, { signal: dragEvents.signal });
  canvas.onwheel = e => { e.preventDefault(); zoom(e.deltaY > 0 ? .8 : 1.25); };
  a.command = (cmd, keyboard = false) => {
    if (cmd === "back" || cmd === "resume") return closeExpMap();
    if (cmd === "prev" || cmd === "next") return zoom(cmd === "next" ? 1.25 : .8);
    if (cmd === "confirm") {
      if (a.aiming && !keyboard) {
        if (a.hover) {
          a.waitForNeutral = true;
          chooseExpTravel(a.hover);
        }
        return;
      }
      if (root.contains(document.activeElement)) document.activeElement.click();
      return;
    }
    if (canTravel && !keyboard && (cmd === "left" || cmd === "right")) return cycle(cmd === "left" ? -1 : 1);
    if (keyboard && ["left","right","up","down"].includes(cmd)) {
      a.x += (cmd === "left" ? -40 : cmd === "right" ? 40 : 0)/a.zoom;
      a.y += (cmd === "up" ? -40 : cmd === "down" ? 40 : 0)/a.zoom;
      if (a.aiming) a.aimAtCenter();
      return paintExpMap();
    }
    if (a.aiming) {
      a.aiming = false;
      a.hover = null;
      a.prompt.textContent = expText("移動先を選択","Select destination");
      paintExpMap();
    }
    const buttons = [...root.querySelectorAll("button:enabled")];
    const step = ["left","up","reverse"].includes(cmd) ? -1 : 1;
    buttons[(buttons.indexOf(document.activeElement)+buttons.length+step)%buttons.length].focus();
  };
}

function trainingKey(p,action) {
  if (p.controlType==="touch" || (p===touchPlayer() && mobileTouchInputActive())) {
    return ({pause:"Ⅱ",interact:"USE",weaponPrev:"W ⇄",weaponNext:"W ⇄",fire:"FIRE",
      reload:"RELOAD",grenade:"G",parry:"PARRY",skill:"DODGE",map:"MAP",heal:"HEAL"})[action];
  }
  return expBindingLabel(expBindings[p.controlType]["p"+p.id][action]);
}

function lessonHint(p) {
  const s=game.expedition, id=s.currentRoomId, step=trainingStep(p);
  const key=a=>trainingKey(p,a), tr=expText;
  if (s.story.tutorialDone) {
    if (id==="ladder") return tr("P1が梯子に近づくと自宅へ","P1 approaches the ladder to go home");
    return "";
  }
  if (s.drill) {
    const d=s.drill;
    if (p!==d.p) return tr("仲間の訓練中","Partner training");
    if (d.success) return tr("反射成功！","Reflected!");
    return d.shot.y>=566 ? key("parry")+tr("  今、パリィ！","  PARRY NOW") : tr("弾が迫るまで待つ","Wait for the incoming shot");
  }
  const range=TRAINING_STEPS[id];
  if (range && step>=range[1] && trainingMin()<range[1]) return tr("完了　仲間を待つ","Done · wait for partner");
  if (id==="start" && step===0) return (p.controlType==="keyboard" && !(p===touchPlayer() && mobileTouchInputActive())?["up","left","down","right"].map(key).join(" "):tr("左スティック","Left stick"))+tr("  移動する","  Move");
  if (id==="start" && step===1) {
    if (practicingHeal(p)) return key("heal")+tr("  HPを回復（練習用・消費なし）","  Restore HP · free practice");
    if (s.story.orientation[p.id-1]==="assist") {
      if (p===touchPlayer() && mobileTouchInputActive()) return tr("的に近づき、自動照準を維持","Approach target · keep auto aim locked");
      return key("autoAim")+(autoAimUsesToggle(p) ? tr(" を押して照準補助をオン","  Press to enable aim assist")
        : tr(" 長押し　的に近づき照準補助","  Hold near target for aim assist"));
    }
    if (p.autoAimHeld && !(p===touchPlayer() && mobileTouchInputActive())) return key("autoAim")
      +(autoAimUsesToggle(p) ? tr(" をもう一度押して手動照準","  Press again to aim manually")
        : tr(" を離して手動照準","  Release to aim manually"));
    const binding=p===touchPlayer() && mobileTouchInputActive()?tr("近づくと自動照準","Approach for auto aim"):p.controlType==="keyboard" ? p.id===1?tr("マウス","Mouse"):["aimUp","aimLeft","aimDown","aimRight"].map(key).join(" ")
      :p.controlType==="touch"?tr("近づくと自動照準","Approach for auto aim"):tr("右スティック","Right stick");
    return binding+tr("  黄色の的を狙う","  Aim at the yellow target");
  }
  if (id==="arms" && step<9) {
    if (step===2) return tr("ピストルに近づくと自動取得","Walk over the pistol to pick it up");
    if (step===3) return key("pause")+tr("  装備メニューを開く","  Open equipment");
    if (step===4) return key("pause")+tr("  ピストルを武器枠1に装備","  Equip pistol in slot 1");
    if (!expeditionAmmo(p,"pistol")) return tr("弾切れ時は射撃入力で自動装填","Fire with an empty magazine to auto-reload");
    if (p===touchPlayer() && mobileTouchInputActive()) return tr("黄色の的を狙うと自動射撃","Aim at the yellow target to auto-fire");
    return key("fire")+tr("  黄色の的を撃つ","  Shoot the yellow target");
  }
  if (id==="fork") return s.story.gate?tr("← 西の隔壁が開いた","← West door unlocked"):tr("↑ 北の訓練通路へ","↑ Go north to the training passage");
  if (id==="throw") return tr("↑ パリィ訓練へ。グレネードは購入・取得で解放","↑ Parry training. Buy or collect a grenade to unlock it");
  if (drillCandidate()) return drillCandidate()===p ? tr("水色の円に入る","Stand inside the cyan ring"):tr("順番を待つ","Wait your turn");
  if (id==="evade" && !s.story.gate) return p.id===1 ? key("map")+tr("  マップで分岐地点へ移動","  Travel to Junction on the map"):tr("P1がマップで移動","P1 initiates travel");
  if (id==="ready") return !expeditionWeaponId(p) ? (p.expeditionLoadout.slots.some(Boolean) ? key(p.expeditionLoadout.activeSlot===0?"weaponNext":"weaponPrev")+tr("  装備した武器に切替","  Switch to equipped weapon") : key("pause")+tr("  武器を装備","  Equip a weapon")):
    tr("HP回復　↑ ボス戦へ・手動保存可","HP restored · Save or go north to fight");
  if (id==="warden") return !s.bosses.includes("tutorial")?tr("赤い射線を避けて攻撃","Avoid red firing lines and shoot"):
    !s.story.shotgun?tr("中央のショットガンに近づくと自動取得","Walk over the shotgun at the center to collect it"):
    key("pause")+tr("  武器枠2に装備・切替可　↑ 梯子へ","  Equip slot 2 to switch · ↑ Ladder");
  if (id==="ladder") return tr("P1が梯子に近づくと自宅へ","P1 approaches the ladder to go home");
  return tr("完了　↑ 北の出口へ","Complete · ↑ North exit");
}
