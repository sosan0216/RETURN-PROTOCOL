"use strict";

const profileDialog = document.getElementById("profileDialog");
const profileMenuOpen = document.getElementById("profileMenuOpen");
let profilePage = "list";
let profileEditorTarget = null;
let profileImportAfterCreate = false;

function loadProfileP2Name() {
  try { return normalizePlayerName(profileStorage.getItem(profileP2NameKey) || "P2"); }
  catch { return "P2"; }
}

function refreshProfileSettings() {
  resetExpInput();
  expCodexSeen = undefined;
  touchButtonDisplay = loadTouchButtonDisplay();
  expHintsEnabled = loadExpHintsEnabled();
  expBindings = loadActiveControls();
  autoAimModes = loadAutoAimModes();
  activePresetName = "";
  playerPresets = loadPlayerPresets();
  initializePlayerDisplayName();
  document.getElementById("playerTwoName").value = loadProfileP2Name();
  playerPresetStatus.textContent = "";
  const name = normalizePlayerName(playerNameInput.value);
  if (Object.hasOwn(playerPresets,name)) loadPlayerPreset(name);
  else refreshPlayerPresetOptions();
  playerCountSelect.value = "1";
  control1Select.value = expBindings.controlTypes.p1;
  control2Select.value = expBindings.controlTypes.p2;
  applyMobileTouchLayout();
  refreshProfileBadge();
  refreshTitleStarts();
}

function refreshProfileBadge() {
  const name = activeProfile()?.name || "";
  profileMenuOpen.querySelector(".profile-name").textContent = name;
  profileMenuOpen.setAttribute("aria-label",expText("プロフィール切り替え", "Switch profile") + " · " + name);
  profileMenuOpen.title = profileMenuOpen.getAttribute("aria-label");
}

function profileStorageError() {
  return expText("保存できませんでした。ブラウザーの空き容量と保存設定を確認してください。",
    "Could not save. Check browser storage and available space.");
}

function profileChange(action) {
  if (game.state !== "menu") return;
  try {
    action();
  } catch {
    renderProfileDialog(profileStorageError());
  }
}

function switchTitleProfile(id) {
  const registry = storedProfiles();
  if (!registry?.entries.some(p => p.id === id) || !achievements.flush()) throw Error("Profile switch failed");
  putProfileRegistry({...registry,activeId:id});
  activeProfileId = id;
  achievements.useProfile();
  refreshProfileSettings();
}

function commitProfileName(value) {
  if (game.state !== "menu") return;
  if (!value.trim()) {
    renderProfileDialog(expText("プロフィール名を入力してください。", "Enter a profile name."),value);
    return;
  }
  const name = normalizePlayerName(value).normalize("NFC");
  profileChange(() => {
    const registry = storedProfiles();
    const target = profileEditorTarget;
    if (!registry || (target && !registry.entries.some(p => p.id === target))) throw Error("Profile unavailable");
    if (registry.entries.some(p => p.id !== target && p.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      renderProfileDialog(expText("同じ名前のプロフィールがあります。", "A profile with this name already exists."),value);
      return;
    }
    if (target) {
      putProfileRegistry({...registry, entries:registry.entries.map(p => p.id === target ? {...p,name} : p)});
      refreshProfileBadge();
      profilePage = "list";
      renderProfileDialog();
      return;
    }
    const id = newProfileId();
    if (!achievements.flush()) throw Error("Could not save achievements");
    putProfileRegistry({...registry,activeId:id,entries:[...registry.entries,{id,name}]});
    activeProfileId = id;
    achievements.useProfile();
    refreshProfileSettings();
    if (profileImportAfterCreate) {
      profilePage = "import";
      completeProfileImport(id);
    } else {
      profilePage = "list";
      renderProfileDialog();
    }
  });
}

function completeProfileImport(id) {
  profileChange(() => {
    if (!achievements.flush()) throw Error("Could not save achievements");
    importLegacyProfile(id);
    achievements.useProfile();
    refreshProfileSettings();
    profilePage = "list";
    renderProfileDialog(expText("以前のデータを引き継ぎました。元データは復元用に保持されています。",
      "Previous data imported. The original data is kept for recovery."));
  });
}

function deleteTitleProfile(id) {
  profileChange(() => {
    const registry = storedProfiles();
    if (!registry?.entries.some(p => p.id === id)) throw Error("Profile unavailable");
    const keys = storageKeysWithPrefix(profileKey("",id));
    const entries = registry.entries.filter(p => p.id !== id);
    if (!entries.length) entries.push({id:newProfileId(),name:expText("プレイヤー","Player")});
    const wasActive = id === activeProfileId;
    const nextId = entries.some(p => p.id === activeProfileId) ? activeProfileId : entries[0].id;
    putProfileRegistry({...registry,entries,activeId:nextId});
    activeProfileId = nextId;
    if (wasActive) {
      achievements.useProfile();
      refreshProfileSettings();
    }
    for (const key of keys) localStorage.removeItem(key);
    profilePage = "list";
    renderProfileDialog();
  });
}

function openProfileEditor(id = null, importing = false) {
  profileEditorTarget = id;
  profileImportAfterCreate = importing;
  profilePage = "name";
  renderProfileDialog();
}

function renderProfileNameEditor(root, value) {
  const input = expElement(expElement(root,"label","profile-name-edit",expText("プロフィール名","Profile name")),"input","");
  input.type = "text";
  input.maxLength = 32;
  input.value = value ?? profileRegistry.entries.find(p => p.id === profileEditorTarget)?.name ?? "";
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) {
      event.preventDefault();
      commitProfileName(input.value);
    }
  });
  expButton(root,expText("保存","Save"),()=>commitProfileName(input.value),"exp-action");
  const keyboard = expElement(root,"div","profile-keyboard");
  let kana = false;
  const paintKeys = () => {
    keyboard.replaceChildren();
    const mode = expButton(keyboard,kana ? "ABC" : "かな",()=>{
      kana = !kana;
      paintKeys();
      keyboard.firstElementChild.focus();
    },"secondary-button");
    mode.setAttribute("aria-label", expText("文字の種類を切り替え","Switch alphabet"));
    const chars = kana ? "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん"
      : "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    for (const char of chars) expButton(keyboard,char,()=>{
      if (Array.from(input.value).length < 16) input.value += char;
    },"secondary-button");
    expButton(keyboard,expText("空白","Space"),()=>{if (Array.from(input.value).length < 16) input.value += " ";},"secondary-button");
    expButton(keyboard,"⌫",()=>{input.value = Array.from(input.value).slice(0,-1).join("");},"secondary-button")
      .setAttribute("aria-label",expText("一文字削除", "Delete character"));
  };
  paintKeys();
}

function backProfileDialog() {
  if (profilePage === "list") return profileDialog.close();
  profilePage = profilePage === "name" && profileImportAfterCreate ? "import" : "list";
  renderProfileDialog();
}

function renderProfileDialog(message = "", draft) {
  profileDialog.replaceChildren();
  const content = expElement(profileDialog,"div","title-dialog-content");
  const header = expElement(content,"header","title-dialog-head");
  expElement(header,"h2","",profilePage === "name" ? expText("プロフィール名","Profile name")
    : profilePage === "import" ? expText("以前のデータを引き継ぐ","Import previous data")
    : profilePage === "delete" ? expText("プロフィール削除","Delete profile") : expText("プロフィール","Profiles")).id = "profileDialogHeading";
  expButton(header,profilePage === "list" ? t("title.close") : expText("戻る","Back"),backProfileDialog,"secondary-button");
  if (message) expElement(content,"p","launch-info",message).setAttribute("role","status");
  if (profilePage === "name") {
    renderProfileNameEditor(content,draft);
  } else if (profilePage === "delete") {
    const profile = profileRegistry.entries.find(p => p.id === profileEditorTarget);
    expElement(content,"strong","",profile.name);
    expElement(content,"p","launch-info",expText(
      "このプロフィールの自動・手動セーブ全6枠、操作設定、実績と進捗、個人設定、自己ベストを削除します。共有ランキングと旧版の復元用データは残ります。",
      "Delete this profile's six save slots, controls, achievements and progress, personal settings, and personal bests. Shared leaderboard records and recovery data from older versions will remain."));
    expButton(content,expText("キャンセル","Cancel"),backProfileDialog,"secondary-button");
    expButton(content,expText("削除する","Delete profile"),()=>deleteTitleProfile(profile.id),"exp-action profile-delete");
  } else if (profilePage === "import") {
    expElement(content,"p","launch-info",expText(
      "引き継ぎ先として空のプロフィールを選ぶか、新しく作成してください。元のセーブや設定は復元用に残します。",
      "Choose an empty profile or create one to receive your previous data. The original saves and settings are kept for recovery."));
    for (const profile of profileRegistry.entries) {
      let eligible = false;
      try { eligible = emptyProfile(profile.id); } catch {}
      const button = expButton(content,profile.name + (eligible ? "" : expText("（データあり）"," (Contains data)")),
        ()=>completeProfileImport(profile.id),"secondary-button");
      button.disabled = !eligible;
    }
    expButton(content,expText("新規プロフィールを作成して引き継ぐ","Create a profile and import"),()=>openProfileEditor(null,true));
  } else {
    const list = expElement(content,"div","profile-list");
    for (const profile of profileRegistry.entries) {
      const row = expElement(list,"div","profile-row");
      const name = expButton(row,profile.name + (profile.id === activeProfileId ? expText("（使用中）"," (Active)") : ""),()=>{
        profileChange(()=>{ switchTitleProfile(profile.id); profileDialog.close(); });
      },"secondary-button");
      name.setAttribute("aria-pressed",String(profile.id === activeProfileId));
      expButton(row,expText("名前変更","Rename"),()=>openProfileEditor(profile.id),"secondary-button");
      expButton(row,expText("削除","Delete"),()=>{
        profileEditorTarget = profile.id;
        profilePage = "delete";
        renderProfileDialog();
      },"secondary-button");
    }
    expButton(content,expText("新規プロフィール","New profile"),()=>openProfileEditor());
    if (legacyProfilePending()) expButton(content,expText("以前のデータを引き継ぐ","Import previous data"),()=>{
      profilePage = "import";
      renderProfileDialog();
    },"secondary-button");
  }
  header.querySelector("button").focus();
}

function setupProfileDialog() {
  profileMenuOpen.onclick = () => {
    if (game.state !== "menu" || activeTitleDialog()) return;
    profilePage = "list";
    profileDialog.showModal();
    renderProfileDialog(profileStartupError ? profileStorageError() : "");
  };
  profileDialog.addEventListener("close",()=>profileMenuOpen.focus());
  profileDialog.addEventListener("cancel",event=>{event.preventDefault();backProfileDialog();});
  refreshProfileBadge();
  if (profileStartupError || legacyProfilePending()) {
    profilePage = profileStartupError ? "list" : "import";
    profileDialog.showModal();
    renderProfileDialog(profileStartupError ? profileStorageError() : "");
  }
}
