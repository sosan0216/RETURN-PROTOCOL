"use strict";

const titleUtility = document.getElementById("titleUtility");
const titleMenuOpen = document.getElementById("titleMenuOpen");
const titleLaunchDialog = document.getElementById("titleLaunch");
const titleStartButtons = [...document.querySelectorAll("[data-title-start]")];
const titleSaveOrder = [0,1,4,2,5,3];
const titleStartNames = {
  continue:["つづきから","Continue"], new:["ニューゲーム","New Game"], load:["ロード","Load"],
  plus:["NEW GAME＋","NEW GAME+"], race:["TIME ATTACK","TIME ATTACK"]
};
let titleLaunch = null;

function refreshTitleLabels() {
  const label = expText("メニュー","Menu");
  titleMenuOpen.setAttribute("aria-label",label);
  document.getElementById("titleUtilityHeading").textContent = label;
  for (const button of titleStartButtons) button.textContent = expText(...titleStartNames[button.dataset.titleStart]);
}

function titleSaveRecords() {
  return titleSaveOrder.map(slot=>({slot,...readExpRun(slot)}));
}

function latestTitleSave(records) {
  return records.filter(record=>record.data).sort((a,b)=>(b.data.savedAt ?? 0)-(a.data.savedAt ?? 0))[0];
}

function refreshTitleStarts() {
  const records = titleSaveRecords();
  const allowed = { continue:!!latestTitleSave(records),
    plus:records.some(record=>record.data?.shared.story.complete), race:runUnlocked() };
  for (const button of titleStartButtons) button.disabled = allowed[button.dataset.titleStart] === false;
  const plus = document.getElementById("titlePlusRequirement");
  const race = document.getElementById("titleRaceRequirement");
  plus.textContent = expText("本編をクリアしたセーブデータが必要です。","Requires a cleared story save.");
  race.textContent = expText("本編クリアで解放","Unlocks after clearing the story.");
  plus.hidden = allowed.plus;
  race.hidden = allowed.race;
}

function setupTitleLaunch() {
  titleMenuOpen.onclick = () => {
    titleUtility.showModal();
    titleMenuOpen.setAttribute("aria-expanded","true");
  };
  document.getElementById("titleUtilityClose").onclick = () => titleUtility.close();
  titleUtility.addEventListener("click",event=>{ if (event.target === titleUtility) titleUtility.close(); });
  titleUtility.addEventListener("close",()=>{
    titleMenuOpen.setAttribute("aria-expanded","false");
    if (!menu.classList.contains("hidden") && !activeTitleDialog() && !achievements.isOpen()) titleMenuOpen.focus();
  });
  for (const button of [enemyCodexButton,rankingButton]) button.addEventListener("click",()=>titleUtility.close(),true);
  for (const button of titleStartButtons) button.onclick = () => openTitleLaunch(button.dataset.titleStart,button);
  titleLaunchDialog.addEventListener("cancel",event=>{ event.preventDefault(); backTitleLaunch(); });
  titleLaunchDialog.addEventListener("close",()=>{
    if (titleLaunchDialog.open) return;
    const opener = titleLaunch?.opener;
    titleLaunch = null;
    if (game.state === "menu") {
      refreshTitleStarts();
      (opener?.disabled ? titleMenuOpen : opener)?.focus();
    }
  });
  window.addEventListener("storage",event=>{
    if (game.state === "menu" && (event.key === null || expSlotKeys.some(key=>event.key === profileKey(key))
      || event.key === profileKey(EXP_SAVE_KEY + ".clear"))) refreshTitleStarts();
  });
  menu.addEventListener("keydown",event=>{
    if (!["ArrowUp","ArrowDown"].includes(event.key) || !event.target.matches("button") ||
      ![null,titleUtility,titleLaunchDialog,profileDialog].includes(activeTitleDialog())) return;
    event.preventDefault();
    moveGamepadMenuFocus(event.key === "ArrowUp" ? -1 : 1);
  });
}

function openTitleLaunch(mode, opener) {
  const records = titleSaveRecords();
  const source = mode === "continue" ? latestTitleSave(records) : null;
  if (mode === "continue" && !source || mode === "race" && !runUnlocked()
    || mode === "plus" && !records.some(record=>record.data?.shared.story.complete)) return refreshTitleStarts();
  titleLaunch = {mode,opener,records};
  document.querySelector(".gamepad-focus")?.classList.remove("gamepad-focus");
  selectTitleSource(source);
  renderTitleLaunch();
  titleLaunchDialog.showModal();
  focusTitleLaunch();
}

function selectTitleSource(source) {
  const f = titleLaunch, saved = source?.data;
  f.source = source;
  f.page = ["load","plus"].includes(f.mode) && !saved ? "files" : "setup";
  f.count = saved?.count ?? Number(playerCountSelect.value);
  f.devices = [0,1].map(index=>{
    const type = saved?.players[index]?.controlType;
    return ["touch","gamepad","keyboard"].includes(type) ? type : expBindings.controlTypes["p"+(index+1)];
  });
  if (f.devices.every(type=>type==="touch")) f.devices[1] = "keyboard";
  f.base = saved?.shared.run.base ?? "normal";
  const targets = launchAutoSlots(f);
  f.destination = targets.find(slot=>!f.records.find(record=>record.slot===slot)?.exists) ?? targets[0];
}

function launchAutoSlots(f) {
  return autoSlots.filter(slot=>f.mode !== "plus" || slot !== f.source?.slot);
}

function backTitleLaunch() {
  const f = titleLaunch;
  if (!f) return;
  if (f.page === "confirm") f.page = "setup";
  else if (f.page === "setup" && ["load","plus"].includes(f.mode)) selectTitleSource(null);
  else return titleLaunchDialog.close();
  renderTitleLaunch();
  focusTitleLaunch();
}

function focusTitleLaunch() {
  (titleLaunchDialog.querySelector(".launch-fields select:enabled, .launch-file-list button:enabled, .launch-footer button")
    || titleLaunchDialog.querySelector("button")).focus();
}

function titleLauncherSelect(parent, label, values, selected, change) {
  const field = expElement(parent,"label","");
  expElement(field,"span","",label);
  const select = expElement(field,"select","");
  for (const [value,text] of values) select.add(new Option(text,value));
  select.value = selected;
  select.addEventListener("change",()=>change(select.value));
  return select;
}

function renderTitleLaunch(message = "") {
  const f = titleLaunch;
  titleLaunchDialog.replaceChildren();
  const content = expElement(titleLaunchDialog,"div","title-dialog-content");
  const header = expElement(content,"header","title-dialog-head");
  expElement(header,"h2","",expText(...titleStartNames[f.mode])).id = "titleLaunchHeading";
  expButton(header,expText("戻る","Back"),backTitleLaunch,"secondary-button");
  if (f.page === "files") return renderTitleFiles(content);
  if (f.source) {
    const info = expElement(content,"div","launch-summary");
    const {slot,data} = f.source;
    expElement(info,"strong","",slotLabel(slot) + " · " + runLabel(data.shared));
    expElement(info,"span","",data.players.slice(0,data.count).map(player=>player.name+" Lv."+player.progress.level).join(" / "));
    if (f.mode === "plus") {
      const loop = data.shared.run.loop;
      expElement(info,"span","",expText("周回 ","Cycle ") + (loop ? "NG+"+loop : "0") + " → NG+"+(loop+1));
    }
  }
  if (f.page === "confirm") {
    expElement(content,"p","launch-info",f.confirm.message).setAttribute("role","status");
    const footer = expElement(content,"div","launch-footer");
    expButton(footer,expText("キャンセル","Cancel"),backTitleLaunch,"secondary-button");
    expButton(footer,expText("確定して開始","Confirm and start"),()=>startTitleRun(f.confirm));
    return;
  }
  const fields = expElement(content,"div","launch-fields");
  titleLauncherSelect(fields,t("label.playerCount"),[["1",t("option.playerOne")],["2",t("option.coopTwo")]],String(f.count),value=>{
    f.count = Number(value);
    syncParty();
  });
  const options = [["keyboard",t("option.keyboardMouse")],["gamepad",t("option.gamepad")],["touch",t("option.touch")]];
  const devices = [0,1].map(index=>titleLauncherSelect(fields,t(index ? "label.controlP2":"label.controlP1"),
    index ? [["keyboard",t("option.keyboard")],...options.slice(1)] : options,f.devices[index],value=>{
      f.devices[index] = value;
      if (f.devices.every(type=>type==="touch")) {
        f.devices[1-index] = "keyboard";
        devices[1-index].value = "keyboard";
      }
    }));
  function syncParty() { devices[1].parentElement.hidden = f.count !== 2; }
  syncParty();
  if (["new","plus"].includes(f.mode)) {
    const values = f.mode === "plus" ? [[f.base,f.base.toUpperCase()]] : [["normal","NORMAL"],["hard","HARD"]];
    const base = titleLauncherSelect(fields,expText("難易度","Difficulty"),values,f.base,value=>{ f.base = value; });
    base.disabled = f.mode === "plus";
    titleLauncherSelect(fields,expText("自動保存先","Autosave slot"),launchAutoSlots(f).map(slot=>{
      const record = f.records.find(row=>row.slot===slot);
      return [String(slot),slotLabel(slot) + " · " + (record.data ? runLabel(record.data.shared) : record.error || expText("空き","Empty"))];
    }),String(f.destination),value=>{ f.destination = Number(value); });
  }
  if (f.mode === "plus") expElement(content,"p","launch-info",expText(
    "難易度は引き継ぎ元と同じです。レベル・武器強化・コイン・カード強化を引き継ぎます。剣と探索進行はリセットし、ボス報酬カードは再解放が必要です。引き継ぎ元の枠は保持します。",
    "Difficulty carries over with levels, weapon upgrades, coins and card upgrades. The Sword and exploration reset, and boss cards must be unlocked again. The source slot is preserved."));
  if (f.mode === "race") expElement(content,"p","launch-info","v"+RACE_RULE_VERSION+" · "+expText("専用の初期装備で開始します。通常セーブは使用しません。","Starts with the race loadout and uses no story save."));
  if (message) expElement(content,"p","launch-info",message).setAttribute("role","alert");
  const footer = expElement(content,"div","launch-footer");
  const start = ["continue","load"].includes(f.mode) ? expText("ロード開始","Load Game") : expText("ゲーム開始","Start Game");
  expButton(footer,start,()=>startTitleRun());
}

function renderTitleFiles(content) {
  const f = titleLaunch;
  if (f.mode === "plus") expElement(content,"p","launch-info",expText("引き継ぎ元のクリア済みセーブを選んでください。","Choose a cleared story save."));
  const list = expElement(content,"div","launch-file-list");
  for (const record of f.records) {
    const {slot,data,error} = record;
    const card = expButton(list,"",()=>{
      selectTitleSource(record);
      renderTitleLaunch();
      focusTitleLaunch();
    },"file-card");
    card.disabled = !data || (f.mode === "plus" && !data.shared.story.complete);
    expElement(card,"strong","",slotLabel(slot) + (data ? " · "+runLabel(data.shared) : ""));
    expElement(card,"div","file-info",data ? data.players.slice(0,data.count).map(p=>p.name+" Lv."+p.progress.level).join(" / ")
      : error || expText("空き","Empty"));
    if (data) expElement(card,"div","file-info",t(expeditionRoom(data.shared.currentRoomId).nameKey)
      + (data.savedAt ? " · "+new Date(data.savedAt).toLocaleString(currentLanguage === "ja" ? "ja-JP" : "en-GB") : ""));
  }
}

function startTitleRun(confirmation) {
  const f = titleLaunch, plus = f.mode === "plus", race = f.mode === "race";
  try { requireLiveProfile(); }
  catch {
    renderTitleLaunch(profileStorageError());
    return focusTitleLaunch();
  }
  if (race && !runUnlocked()) return;
  const source = f.source && readExpRun(f.source.slot);
  const target = plus || f.mode === "new" ? f.destination : f.source?.data.autoSlot;
  const dest = race ? {} : readExpRun(target);
  const status = record=>JSON.stringify([record?.exists,record?.error,record?.data?.savedAt]);
  if ((f.source && (!source.data || plus && !source.data.shared.story.complete || status(source)!==status(f.source)))
    || dest.unavailable || (plus && f.source.slot === target)) {
    f.page = "setup";
    renderTitleLaunch(dest.error || expText("セーブの状態が変わりました。戻って選び直してください。","The save has changed. Go back and select it again."));
    return focusTitleLaunch();
  }
  const overwrite = !race && dest.exists && f.source?.slot !== target;
  if (overwrite && confirmation?.version !== status(dest)) {
    f.confirm = {version:status(dest),message:slotLabel(target) + expText(" のセーブを上書きしますか？"," contains a save. Overwrite it?")};
    f.page = "confirm";
    renderTitleLaunch();
    return focusTitleLaunch();
  }
  const save = plus ? nextCycle(source.data,f.count) : source?.data ?? null;
  playerCountSelect.value = String(f.count);
  [control1Select.value,control2Select.value] = f.devices;
  titleLaunchDialog.close();
  startGame(save,race ? null : target,null,race ? "race" : f.base);
  expMenu.held.clear();
  for (const pad of getConnectedGamepads()) pad.buttons.forEach((button,index)=>{
    if (button.pressed || button.value>.2) expMenu.held.add(pad.index+"-"+index);
  });
}
