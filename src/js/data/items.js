"use strict";

// Standard upgrades, Expedition skills, supplies and store stock.

const EXP_SKILLS = {
  hp:       { group: 0, name: ["最大HP","Max HP"], step: 1, max: 10, cost: 1, icon: "M12 21L3 12Q-2 1 9 4L12 7L15 4Q26 1 21 12Z" },
  healing:  { group: 0, name: ["回復量","Healing"], step: 20, max: 5, cost: 1, icon: "M9 3H15V9H21V15H15V21H9V15H3V9H9Z" },
  parry:    { group: 1, name: ["パリィダメージ","Parry damage"], step: 20, max: 5, cost: 1, icon: "M12 2L21 6V12Q19 19 12 22Q5 19 3 12V6ZM8 14L16 8M9 8H16V14" },
  duration: { group: 1, name: ["スキル持続時間","Skill duration"], step: 10, max: 5, cost: 1, icon: "M5 3H19M5 21H19M7 3V8L17 16V21M17 3V8L7 16V21" },
  range:    { group: 1, name: ["スキル効果距離","Skill range"], step: 10, max: 5, cost: 1, icon: "M2 12H22M7 7L2 12L7 17M17 7L22 12L17 17" },
  cooldown: { group: 1, name: ["スキル再使用時間","Skill cooldown"], step: -8, max: 5, cost: 1, icon: "M20 8A9 9 0 1 0 21 14M20 2V8H14M12 7V12L16 15" },
  reload:   { group: 1, name: ["リロード時間","Reload time"], step: -8, max: 5, cost: 1, icon: "M3 12A9 9 0 0 1 18 5L21 8M21 3V8H16M21 12A9 9 0 0 1 6 19L3 16M3 21V16H8" },
  grenadeDamage: { group: 1, name: ["グレネード威力","Grenade damage"], step: 1.5, max: 3, cost: 1, icon: "M8 8H16L19 12V18L16 22H8L5 18V12ZM10 5H15V8H10ZM12 5V2H18V5" },
  income:   { group: 2, name: ["コイン獲得量","Coin gain"], step: 15, max: 10, cost: 1, icon: "M12 2A10 10 0 1 0 12.1 2ZM15 8H9V16H15" },
  discount: { group: 2, name: ["ショップ割引","Shop discount"], step: -5, max: 5, cost: 1, icon: "M3 3H13L22 12L12 22L3 13ZM8 7A1 1 0 1 0 8.1 7Z" }
};

const FIELD_SUPPLIES={heal:8,grenade:12};
const EXP_STORES = {
  field: { pages:[0,2], supplies:FIELD_SUPPLIES, mods:EXP_MOD_PRICES },
  items: { pages: [0], supplies: FIELD_SUPPLIES },
  weapons: { pages: [1, 2], weapons: EXP_WEAPON_SOURCES.shops.weapons, mods: EXP_MOD_PRICES }
};

const EXP_ACTIVES = {
  dodge: { name: ["回避","Dodge"], label: "DODGE", cost: 1 },
  armor: { name: ["弾丸アーマー","Bullet Armor"], label: "ARMOR", cost: 1 },
  autoParry: { name: ["オートパリィ","Auto Parry"], label: "AUTO", cost: 1 }
};

const expRequired = level => 40 + 15 * (level - 1);
