"use strict";

// Weapon stats, upgrade tables, reward sources and icon paths.

const BEAM_HEAT_CAPACITY = 4;
const BEAM_OVERHEAT_DURATION = 5;
const PLAYER_BEAM_HEAT_CAPACITY = 8;
const PLAYER_BEAM_OVERHEAT_DURATION = 3;
const PLAYER_SHOT_HIT_DAMAGE_MULTIPLIERS = [1, 0.5, 0.25];

const EXPEDITION_WEAPONS = {
  pistol: { nameKey: "weapon.pistol", magazine: 12, reload: 1.05, interval: 0.28, damage: 1.15, speed: 520, radius: 4, life: 1.55, upgrades: ["damage", "reloadSpeed", "magazine"] },
  shotgun: { nameKey: "weapon.shotgun", magazine: 6, reload: 1.45, interval: 0.68, damage: 0.86, speed: 470, radius: 4, life: 1.3, pellets: 3, spread: 0.6, upgrades: ["damage", "reloadSpeed", "pellets"] },
  smg: { nameKey: "weapon.smg", magazine: 30, reload: 1.45, interval: 0.095, damage: 0.65, speed: 510, radius: 3, life: 1.5, upgrades: ["damage", "reloadSpeed", "magazine"] },
  assault: { nameKey: "weapon.assault", magazine: 24, reload: 1.55, interval: 0.17, damage: 0.95, speed: 560, radius: 4, life: 1.55, upgrades: ["damage", "reloadSpeed", "magazine"] },
  burst: { nameKey: "weapon.burst", magazine: 18, reload: 1.55, interval: 0.46, damage: 0.99, speed: 570, radius: 4, life: 1.5, burstCount: 3, burstSpacing: 0.065, upgrades: ["damage", "reloadSpeed", "burstCount"] },
  revolver: { nameKey: "weapon.revolver", magazine: 6, reload: 1.35, interval: 0.46, damage: 3.00, speed: 640, radius: 5, life: 1.6, upgrades: ["damage", "reloadSpeed", "capacity"] },
  sniper: { nameKey: "weapon.sniper", magazine: 5, reload: 1.8, interval: 0.82, damage: 5.80, speed: 900, radius: 5, life: 1.8, pierces: 2, upgrades: ["damage", "reloadSpeed", "pierce"] },
  lmg: { nameKey: "weapon.lmg", magazine: 60, reload: 2.5, interval: 0.105, damage: 0.74, speed: 520, radius: 3, life: 1.55, upgrades: ["damage", "reloadSpeed", "magazine"] },
  laser: { nameKey: "weapon.laser", magazine: 36, reload: 1.7, interval: 0.085, damage: 0.74, speed: 1350, radius: 3, life: 1.1, color: "#74eaff", upgrades: ["damage", "reloadSpeed", "energy"] },
  rocket: { nameKey: "weapon.rocket", magazine: 3, reload: 2.1, interval: 0.8, damage: 5.60, speed: 330, radius: 9, life: 2.2, splashRadius: 92, upgrades: ["damage", "reloadSpeed", "blastRadius"] },
  sword: { nameKey: "weapon.sword", magazine: null, reload: 0, interval: 0.34, damage: 10.8, range: 108, arc: 1.25, upgrades: ["damage", "range", "cooldown"] }
};
const EXPEDITION_WEAPON_IDS = Object.keys(EXPEDITION_WEAPONS);
const EXPEDITION_GRENADE = { capacity: 2, damage: 5.5, range: 330, radius: 110, rollSpeed: 370, rollRadius: 10, fuse: 1.24 };

// Shared 120 × 60 vector artwork. Layers: chassis, plating, inset, luminous trim.
const expeditionArt = {
  pistol: ["#79d6ec", "M19 15L25 9H92L101 16V30L61 32Q50 34 49 42L45 56H23L31 30H19Z",
    "M20 24V15L26 10H92L98 16H53L46 24ZM32 32H47L41 51H27Z",
    "M56 17H99V25H51ZM24 14H29L25 21H20ZM34 14H39L35 21H30Z", "M59 19H90V22H56ZM32 36H43L41 40H31Z"],
  shotgun: ["#ffbf78", "M3 25L33 19L40 12H83L86 16H117V31H88L82 38H61L57 33H45L39 51H25L30 33L4 44Z",
    "M4 25L33 20L26 31L4 40ZM40 13H82L75 25H33ZM88 17H116V21H86Z",
    "M58 26H95L88 35H55ZM29 47L34 34H39L35 47Z", "M43 16H72L68 20H40ZM61 28H66L63 33H58ZM70 28H75L72 33H67ZM79 28H84L81 33H76Z"],
  smg: ["#69f5c2", "M10 16H29L34 8H71L80 14H98V19H111V30H94L88 36H69L73 56H59L52 34H41L37 48H22L28 30H10Z",
    "M12 18H30L26 25H12ZM36 10H70L76 16H52L45 27H29ZM58 35H66L70 52H63Z",
    "M54 17H97L87 29H48ZM100 21H110V27H100Z", "M57 19H86L83 23H54ZM33 30H43L41 34H32Z"],
  assault: ["#96dab0", "M2 20H28L36 14H44L48 7H62L66 14H92L97 20H118V28H94L85 33H69Q71 43 79 50L65 55L54 33H44L38 49H25L31 31H21L3 41Z",
    "M4 22H26L18 29L5 36ZM36 15H65L57 26H28ZM70 16H91L95 22H66ZM58 34H66L74 49L67 51Z",
    "M42 18H57L53 22H38ZM61 25H92L84 30H58Z", "M49 9H60L62 13H47ZM68 25H88L82 28H66Z"],
  burst: ["#c7a0ff", "M3 17L14 10H46L53 5H76L84 15H100L104 20H118V29H99L86 37H69L64 51H49L53 36H37L28 47H15L18 35H4Z",
    "M5 18L15 12H44L37 23H5ZM53 7H75L80 14H45ZM44 17H97L90 26H37Z",
    "M10 26H31L26 33H10ZM58 28H90L82 34H61Z", "M49 18H56L51 24H44ZM60 18H67L62 24H55ZM71 18H78L73 24H66Z"],
  revolver: ["#ffa477", "M12 16L23 10H34Q45 1 57 12H109V27L98 32H57Q52 39 38 36Q28 39 31 55H10Q10 40 21 30Z",
    "M58 14H107V21H59ZM44 9A13 13 0 1 0 44.1 9ZM13 52Q14 37 25 32L32 36Q24 41 26 52Z",
    "M44 13A9 9 0 1 0 44.1 13ZM61 23H103L96 28H61Z", "M44 17A5 5 0 1 0 44.1 17ZM65 24H94L89 27H65Z"],
  sniper: ["#a3ceff", "M2 24L23 19H44V14H32V6L60 7L69 3V17L60 14H55V19H82L87 23H117V30H78L73 34H63L60 44H47V33H36L30 46H18L23 31L3 40Z",
    "M4 25L23 21L14 31L4 36ZM27 21H80L72 28H22ZM34 8H60L67 5V11H34ZM85 24H116V26H85Z",
    "M42 23H66L62 27H38ZM104 22H117V32H104Z", "M63 7L68 5V15L63 13ZM31 29H57L52 32H28Z"],
  lmg: ["#efdb85", "M2 17H30L36 11H46L49 5H72L77 12H95L101 17H118V31H99L93 36H73V51L67 56H40V34H33L28 48H16L22 32L3 39Z",
    "M4 19H27L19 29L4 35ZM36 13H91L97 19H65L59 27H28ZM42 35H69V48L64 53H42Z",
    "M47 37H65V47L61 50H47ZM68 21H99L92 31H62ZM50 8H71V12H50Z", "M37 17H60L56 22H33ZM71 23H76L73 29H68ZM80 23H85L82 29H77ZM89 23H94L91 29H86Z"],
  laser: ["#62edff", "M4 25Q15 7 51 7L75 11L86 7H114L104 19L78 23L72 27L103 30L112 40H80L69 35H47L37 52H21L26 35Q10 36 4 25Z",
    "M6 25Q20 6 53 10L65 15L34 18L24 28ZM74 17L87 9H110L102 16ZM74 31L101 33L107 38H81Z",
    "M33 24Q49 8 68 23Q52 41 33 24Z", "M39 24Q51 14 63 23Q51 34 39 24ZM67 23L116 24L68 27Z"],
  rocket: ["#ff8876", "M3 7L21 13H46L52 5H68L74 12H96L104 7H116V41H105L96 36H75V48H64L61 36H43L36 54H22L28 36H21L3 42Z",
    "M5 10L18 15V31L5 37ZM23 15H94L99 21H23ZM104 11H113V34H104Z",
    "M31 23H93V32H31ZM48 14H57V34H48ZM81 14H89V34H81Z", "M8 15L14 18V29L8 32ZM60 25H77L72 30H60ZM106 14H111V32H106Z"],
  sword: ["#89fff1", "M2 26H26L21 14L34 19L40 23H96L119 30L97 38H39L25 47L27 34H2Z",
    "M34 25H96L116 30H43ZM5 28H24V32H5ZM25 18L35 23L31 39L28 42L30 27Z",
    "M39 30H104L91 34H41Z", "M36 34H95L117 30L96 37H35ZM30 25L37 29L31 34Z"]
};
const EXP_MODS = {
  damage: { name: ["威力","Damage"], step: 25, percent: true },
  reloadSpeed: { name: ["装填時間","Reload time"], step: -10, percent: true },
  magazine: { name: ["弾倉","Magazine"], step: 4 },
  capacity: { name: ["装弾数","Capacity"], step: 2 },
  energy: { name: ["エネルギー","Energy"], step: 10 },
  pellets: { name: ["散弾数","Pellets"], step: 2 },
  burstCount: { name: ["バースト弾数","Burst size"], step: 1 },
  pierce: { name: ["貫通対象","Targets"], step: 2 },
  blastRadius: { name: ["爆発半径","Blast radius"], step: 20 },
  range: { name: ["射程","Reach"], step: 8 },
  cooldown: { name: ["攻撃間隔","Attack interval"], step: -8, percent: true }
};
// Each price list is also the level cap for that weapon and modification.
const EXP_MOD_PRICES = {
  pistol:   { damage: [8,15,23], reloadSpeed: [8,15], magazine: [9,15] },
  shotgun:  { damage: [12,23], reloadSpeed: [11,15], pellets: [23,38] },
  smg:      { damage: [11,18,27], reloadSpeed: [9,15], magazine: [8,12,15] },
  assault:  { damage: [12,23,30], reloadSpeed: [12,18], magazine: [9,15,23] },
  burst:    { damage: [12,23], reloadSpeed: [12,18], burstCount: [27,42] },
  revolver: { damage: [12,23,33], reloadSpeed: [11,15], capacity: [15,23] },
  sniper:   { damage: [10,30,45], reloadSpeed: [15,23], pierce: [27,38] },
  lmg:      { damage: [10,23,38], reloadSpeed: [12,23,30], magazine: [8,12,15,23] },
  laser:    { damage: [10,30,45], reloadSpeed: [15,23], energy: [23,30] },
  rocket:   { damage: [10,30,45], reloadSpeed: [15,23], blastRadius: [30,45] },
  sword:    { damage: [30,45], range: [30], cooldown: [23,38] }
};
const EXP_WEAPON_SOURCES = {
  initial: "pistol",
  shops: { weapons: { assault: 50 } },
  bossRewards: { tutorial: "shotgun", north: "laser", hidden: "sword" },
  pools: { exploration: ["smg", "revolver", "burst"], bosses: ["sniper", "lmg", "rocket"] }
};
const DUPLICATE_VALUE={pistol:15,shotgun:35,assault:45,smg:55,revolver:60,burst:65,sniper:85,lmg:90,rocket:95,laser:125,sword:160};
