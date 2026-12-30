"use strict";

// World, difficulty and default input configuration.

const WORLD = { width: 1600, height: 1000 };
const expMenuCommands = { pause: "resume", prevPage: "prev", nextPage: "next", confirm: "confirm",
  back: "back", cancel: "back", menuUp: "up", menuDown: "down", shopLeft: "left", shopRight: "right" };
const expLabels = {
  up: ["移動 ↑","Move ↑"], down: ["移動 ↓","Move ↓"], left: ["移動 ←","Move ←"], right: ["移動 →","Move →"],
  aimUp: ["照準 ↑","Aim ↑"], aimDown: ["照準 ↓","Aim ↓"], aimLeft: ["照準 ←","Aim ←"], aimRight: ["照準 →","Aim →"],
  fire: ["攻撃","Attack"], parry: ["パリィ","Parry"], skill: ["スキル","Skill"], autoAim: ["照準補助","Aim assist"],
  weaponPrev: ["武器1","Weapon 1"], weaponNext: ["武器2","Weapon 2"], grenade: ["グレネード","Grenade"],
  interact: ["インタラクト・蘇生 ※","Interact / revive *"], map: ["マップ ※","Map *"], reload: ["リロード","Reload"],
  heal: ["回復","Heal"], pause: ["メニュー開閉","Toggle menu"], prevPage: ["前のページ","Previous page"],
  nextPage: ["次のページ","Next page"], confirm: ["決定","Confirm"], back: ["戻る","Back"], cancel: ["戻る（予備）","Back (alternate)"],
  menuUp: ["選択 ↑","Select ↑"], menuDown: ["選択 ↓","Select ↓"], shopLeft: ["選択 ←","Select ←"], shopRight: ["選択 →","Select →"]
};
const expKeyMenu = { pause: "Escape", prevPage: "KeyQ", nextPage: "KeyE", confirm: "Enter", back: "Backspace",
  menuUp: "ArrowUp", menuDown: "ArrowDown", shopLeft: "ArrowLeft", shopRight: "ArrowRight" };
const expPadDefaults = { fire: 7, autoAim: 6, parry: 4, grenade: 5, reload: 2, interact: 0, skill: 3,
  weaponPrev: 14, weaponNext: 15, map: 12, heal: 13, pause: 9, prevPage: 4, nextPage: 5,
  confirm: 0, back: 8, cancel: 1, menuUp: 12, menuDown: 13, shopLeft: 14, shopRight: 15 };
const expTouchDefaults = {
  stick: { x: .04, y: .93, size: 110 }, map: { x: .025, y: .05 }, pause: { x: .94, y: .025 },
  weapon: { x: .733, y: .38 }, grenade: { x: .853, y: .32, size: 120 }, heal: { x: .968, y: .50 },
  interact: { x: .647, y: .94, size: 120 }, parry: { x: .786, y: .97, size: 125 },
  skill: { x: .905, y: .98, size: 125 }, reload: { x: .59, y: .44 },
  fire: { x: .50, y: .94, size: 125, standardFire: true }
};
const expDefaults = {
  keyboard: {
    p1: { up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", fire: "Mouse0", parry: "Mouse2",
      grenade: "KeyG", reload: "KeyR", interact: "KeyF", skill: "Space", weaponPrev: "Digit1",
      weaponNext: "Digit2", map: "KeyM", heal: "KeyH", autoAim: "ShiftLeft", ...expKeyMenu },
    p2: { up: "ArrowUp", left: "ArrowLeft", down: "ArrowDown", right: "ArrowRight",
      aimUp: "KeyI", aimLeft: "KeyJ", aimDown: "KeyK", aimRight: "KeyL", fire: "Enter", parry: "Numpad0",
      grenade: "NumpadAdd", reload: "NumpadMultiply", interact: "NumpadEnter", skill: "ShiftRight",
      weaponPrev: "Numpad4", weaponNext: "Numpad6", map: "NumpadDecimal", heal: "Numpad1", autoAim: "ControlRight", ...expKeyMenu }
  },
  gamepad: { p1: expPadDefaults, p2: expPadDefaults },
  touch: { p1: expTouchDefaults, p2: expTouchDefaults },
  controlTypes: { p1: "keyboard", p2: "keyboard" }
};
const NAV_CELL = 32;
const NAV_COLS = Math.ceil(WORLD.width / NAV_CELL);
const NAV_ROWS = Math.ceil(WORLD.height / NAV_CELL);
const ENEMY_SEPARATION_CELL = 192;

const CONTACT_PARRY_DAMAGE = 2;
const CONTACT_PARRY_KNOCKBACK = 22;
const EXPEDITION_PARRY_SHOCKWAVE = {
  radius: 88, damage: .75, knockback: 22, duration: .26, manualInterval: .48, assistedInterval: .75
};
const PARRY_WINDOW = .22;
const PARRY_PROJECTILE_PADDING = 16;

// PHASE 3. All prices and percentages below are base values, independent of current stats.
const EXP_DEV = false;

const RUN_SCALE = {
  normal:[1,1,1,1], hard:[1.6,1.5,1.3,1.2],
  // HP, boss HP, population, attack rate. Additive from NG+1 through NG+7.
  plus:[1.25,1.35,1.1,1.1], step:[.35/6,.075,.025,.025], cap:7
};
