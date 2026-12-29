"use strict";

const touchDisplayKey = "returnProtocol.touchButtonDisplay";
const touchDisplayOptions = {
  both: ["アイコン＋文字", "Icons and labels"],
  icon: ["アイコンのみ", "Icons only"],
  text: ["文字のみ", "Labels only"]
};
let touchButtonDisplay = "both";
try {
  const savedDisplay = localStorage.getItem(touchDisplayKey);
  if (Object.hasOwn(touchDisplayOptions,savedDisplay)) touchButtonDisplay = savedDisplay;
} catch {}

const touchLabels = {
  stick:["移動","Move"], fire:["射撃","Fire"],
  parry:["パリィ","Parry"], skill:["スキル","Skill"], grenade:["グレネード","Grenade"],
  heal:["回復","Heal"], reload:["装填","Reload"], weapon:["武器切替","Swap"],
  interact:["操作","Use"], map:["地図","Map"], pause:["メニュー","Menu"],
  vault:["壁越え","Vault"], shop:["ショップ","Shop"]
};
const touchIconPaths = {
  fire:"M12 2V6M12 18V22M2 12H6M18 12H22M18 12A6 6 0 1 1 6 12A6 6 0 1 1 18 12Z",
  parry:"M12 2L21 6V12Q19 19 12 22Q5 19 3 12V6Z",
  skill:"M13 2L5 14H11L10 22L19 10H13Z",
  grenade:EXP_SKILLS.grenadeDamage.icon,
  heal:EXP_SKILLS.healing.icon,
  reload:"M20 9A8 8 0 1 0 20 16M20 3V9H14",
  weapon:"M3 8H20L16 4M21 16H4L8 20",
  interact:"M7 13V7Q7 4 10 5V11V4Q11 2 13 4V10V5Q15 3 16 6V11V8Q19 6 20 9V15L17 21H10L4 14Q3 11 5 11Z",
  map:"M3 6L9 3L15 6L21 3V18L15 21L9 18L3 21ZM9 3V18M15 6V21",
  pause:"M8 5V19M16 5V19",
  vault:"M3 19H11V14H21M8 10L15 3L20 8M15 3V11",
  shop:"M4 9H20L18 4H6ZM6 9V20H18V9M10 20V14H14V20"
};
const touchIconShapes = Object.fromEntries(Object.entries(touchIconPaths).map(([key,path])=>[key,new Path2D(path)]));
const touchButtonParts = new WeakMap();

function layoutUsesStandardFire(position) {
  return !position || position.standardFire === true;
}

function touchLabel(key) {
  return expText(...touchLabels[key]);
}

function paintTouchButton(button, key, { label = touchLabel(key), badge = "", weapon, description = label } = {}) {
  let parts = touchButtonParts.get(button);
  if (!parts) {
    const icon = document.createElement("canvas");
    icon.className = "touch-button-icon";
    icon.setAttribute("aria-hidden","true");
    icon.width = icon.height = 72;
    const caption = document.createElement("span");
    caption.className = "touch-button-label";
    const state = document.createElement("small");
    state.className = "touch-button-badge";
    button.replaceChildren(icon,caption,state);
    parts = {icon,caption,state};
    touchButtonParts.set(button,parts);
  }
  button.dataset.touchDisplay = touchButtonDisplay;
  if (parts.caption.textContent !== label) parts.caption.textContent = label;
  if (parts.state.textContent !== badge) parts.state.textContent = badge;
  const fullLabel = badge ? description + " · " + badge : description;
  if (button.title !== fullLabel) {
    button.title = fullLabel;
    button.setAttribute("aria-label", fullLabel);
  }
  if (parts.key === key && parts.weapon === weapon) return;
  Object.assign(parts,{key,weapon});
  const c = parts.icon.getContext("2d");
  c.clearRect(0,0,72,72);
  if (weapon) {
    drawExpeditionWeaponIcon(c,weapon,36,36,67);
  } else {
    c.save();
    c.scale(3,3);
    c.lineWidth = key === "pause" ? 3.6 : 1.8;
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = "#e0fbff";
    c.fillStyle = "#79d6ec55";
    if (["parry","skill","grenade","heal"].includes(key)) c.fill(touchIconShapes[key]);
    c.stroke(touchIconShapes[key]);
    c.restore();
  }
}

function touchCooldown(button, remaining, total) {
  const value = Math.round(clamp(remaining / Math.max(.001,total),0,1)*100);
  if (button.dataset.cooldown === String(value)) return;
  button.dataset.cooldown = value;
  button.style.setProperty("--touch-cooldown",value+"%");
}

function updateTouchButtonPresentation(player, expedition, state) {
  const practice = player.expTraining;
  const loadout = expedition && expeditionCombatLoadout(player);
  const next = loadout?.slots[1 - loadout.activeSlot];
  const dual = expedition && expeditionCards.skillStatus(player).dual;
  const skillRemaining = practice?.kind === "skill" ? Math.max(0,practice.readyAt-expedition.seconds) : player.activeCooldown;
  const skillTotal = practice?.kind === "skill" ? 3 : dual?.total || (expedition ? expSkillCooldown(player) : 10);
  const grenadeBadge = practice?.kind === "grenade" ? Number(!!state?.grenade).toString()
    : loadout && (loadout.grenades + "/" + expeditionCards.supplyCapacity(player,"grenade"));
  const settings = {
    fire: player.upgrades.beam > 0 ? {label:expText("ビーム","Beam")} : {},
    heal: {badge: expedition ? player.healCharges + "/" + expeditionCards.supplyCapacity(player,"heal") : "×"+player.healCharges},
    grenade: {badge:grenadeBadge || "", label:practice?.kind === "grenade" ? expText("練習弾","Practice") : touchLabel("grenade")},
    weapon: {weapon:next, badge:next ? "" : expText("空き","Empty"),
      description:next ? touchLabel("weapon") + " · " + t(EXPEDITION_WEAPONS[next].nameKey) : expText("切替先の武器が未装備","No weapon in the other slot")},
    interact: {label:expTouchInteractLabel(player,state?.site,state?.ally)}
  };
  for (const button of touchLayoutElements) {
    const key = button.dataset.touchLayout;
    if (!button.hidden && key !== "stick") paintTouchButton(button,key,settings[key]);
  }
  touchCooldown(touchParryButton,player.parryLock,.48*(expeditionCards.parryModifiers(player)?.cooldown ?? 1));
  touchCooldown(touchSkillButton,skillRemaining,skillTotal);
}

function renderTouchDisplayPicker(parent, refresh) {
  const row = expElement(parent,"label","touch-display-picker");
  expElement(row,"span","",expText("タッチボタンの表示","Touch button display"));
  const select = expElement(row,"select","");
  for (const [value,label] of Object.entries(touchDisplayOptions)) expElement(select,"option","",expText(...label)).value=value;
  select.value = touchButtonDisplay;
  select.onchange = () => {
    touchButtonDisplay = select.value;
    try { localStorage.setItem(touchDisplayKey,touchButtonDisplay); } catch {}
    refresh();
  };
}

function paintTouchPreview(stage) {
  for (const item of stage.querySelectorAll("[data-layout-key]")) {
    const key = item.dataset.layoutKey;
    if (key === "stick") item.textContent = touchLabel(key);
    else paintTouchButton(item,key,key === "weapon" ? {weapon:"pistol"} : {});
  }
}

function expeditionTouchHudBounds(width,height) {
  const hud = [{x:0,y:0,width,height:68},{x:0,y:height-61,width,height:61}];
  const room = expeditionRoom();
  if (room?.walls || room?.id === "home") {
    const span = Math.min(480,width*.56);
    hud.push({x:(width-span)/2,y:86,width:span,height:room.walls ? 114 : 60});
  }
  const partner = game.players.find(p=>p !== touchPlayer() && p.controlType !== "touch");
  if (partner) {
    const side = Math.min(270,width*.5);
    hud.push({x:partner.id === 1 ? 0 : width-side,y:Math.max(68,height-191),width:side,height:123});
  }
  return hud;
}
