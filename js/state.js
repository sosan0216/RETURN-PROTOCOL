"use strict";

// Shared session, input and camera state.

const expMenu = { town: null, page: 0, player: 0, slot: 0, detail: "", pads: new Map(), held: new Set() };

let obstacles = MAPS[0].obstacles;
const walkabilityCache = new Map();
const enemySeparationBuckets = new Map();

const keys = new Set();
const mouse = { x: 0, y: 0, down: false, rightDown: false };
const mobileTouchState = {
  movePointerId: null, moveX: 0, moveY: 0, actions: new Set(), buttonPointers: new Map()
};
const touchDevice = navigator.maxTouchPoints > 0
  || window.matchMedia?.("(pointer: coarse)").matches;
const touchPortrait = window.matchMedia("(orientation: portrait) and (pointer: coarse)");
const game = {
  state: "menu",
  mode: "campaign",
  players: [],
  enemies: [],
  bullets: [],
  beams: [],
  particles: [],
  damageNumbers: [],
  expedition: null,
  wave: 0,
  score: 0,
  deaths: 0,
  rankingResultRecorded: false,
  mapIndex: 0,
  shopOffers: [],
  shopSelection: { 1: 0, 2: 0 },
  duelRewardOffers: [],
  duelRewardSelection: 0,
  duelLoserId: null,
  duelWinnerId: null,
  duelWins: { 1: 0, 2: 0 },
  endlessDeaths: 0,
  rangeShopOffers: [],
  rangeShopSelection: { 1: 0, 2: 0 },
  rangeShopReturnState: "playing",
  wavePause: 0,
  lastTime: 0,
  camera: { x: WORLD.width / 2, y: WORLD.height / 2 },
  gamepads: new Map()
};
let nextPlayerShotId = 1;
let keyBindings = JSON.parse(JSON.stringify(DEFAULT_KEY_BINDINGS));
let gamepadBindings = JSON.parse(JSON.stringify(DEFAULT_GAMEPAD_BINDINGS));
let autoAimModes;
let touchLayout = JSON.parse(JSON.stringify(DEFAULT_TOUCH_LAYOUT));
const expInputs = { player: 1, device: "keyboard", capture: null, pads: new Set() };
let playerPresets = Object.create(null);
let activePresetName = "";
let currentLanguage = "ja";
let keyCapture = null;
let gamepadCapture = null;
let touchLayoutDrag = null;
let checkpointState = null;
let checkpointSaveIssue = "";

let viewWidth = window.innerWidth;
let viewHeight = window.innerHeight;
let scale = 1;
const touchBossBias = {x:0,y:0};
let mouseWorld = { x: WORLD.width / 2, y: WORLD.height / 2 };
let lastControllerStatusUpdate = 0;

// A visible but unfocused window still receives animation frames.
let expeditionBlurred=false;
