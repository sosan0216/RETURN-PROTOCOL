"use strict";

// Shared session, input and camera state.

const expMenu = { town: null, page: 0, player: 0, slot: 0, detail: "", pads: new Map(), held: new Set() };

let obstacles = [];
const walkabilityCache = new Map();
const enemySeparationBuckets = new Map();

const keys = new Set();
const mouse = { x: 0, y: 0 };
const mobileTouchState = {
  movePointerId: null, moveX: 0, moveY: 0, actions: new Set(), buttonPointers: new Map()
};
const touchDevice = navigator.maxTouchPoints > 0
  || window.matchMedia?.("(pointer: coarse)").matches;
const touchPortrait = window.matchMedia("(orientation: portrait) and (pointer: coarse)");
const game = {
  state: "menu",
  mode: "expedition",
  players: [],
  enemies: [],
  bullets: [],
  particles: [],
  damageNumbers: [],
  expedition: null,
  score: 0,
  deaths: 0,
  lastTime: 0,
  camera: { x: WORLD.width / 2, y: WORLD.height / 2 },
  gamepads: new Map()
};
let autoAimModes;
const expInputs = { player: 1, device: "keyboard", capture: null, pads: new Set() };
let playerPresets = Object.create(null);
let activePresetName = "";
let currentLanguage = "ja";
let viewWidth = window.innerWidth;
let viewHeight = window.innerHeight;
let scale = 1;
const touchBossBias = {x:0,y:0};
let mouseWorld = { x: WORLD.width / 2, y: WORLD.height / 2 };
let lastControllerStatusUpdate = 0;

// A visible but unfocused window still receives animation frames.
let expeditionBlurred=false;
