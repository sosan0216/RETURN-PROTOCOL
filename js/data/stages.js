"use strict";

// Arena layouts, Expedition maps, region survey and encounters.

const MAPS = [
  {
    name: "NEON DEPOT",
    theme: { floor: "#111d2a", grid: "#1a2a3a", border: "#50657a", innerBorder: "#24394c", shadow: "#080e17", wall: "#35485a", highlight: "#52677b", wallStroke: "#71869a", accent: "#72e6d022", accentStroke: "#72e6d055" },
    obstacles: [
  { x: 290, y: 190, w: 170, h: 36 },
  { x: 290, y: 226, w: 36, h: 170 },
  { x: 590, y: 120, w: 42, h: 210 },
  { x: 740, y: 235, w: 130, h: 38 },
  { x: 1030, y: 130, w: 210, h: 40 },
  { x: 1260, y: 210, w: 42, h: 170 },
  { x: 430, y: 470, w: 150, h: 42 },
  { x: 720, y: 430, w: 42, h: 160 },
  { x: 870, y: 500, w: 130, h: 42 },
  { x: 1120, y: 440, w: 42, h: 180 },
  { x: 250, y: 700, w: 42, h: 170 },
  { x: 410, y: 800, w: 220, h: 42 },
  { x: 740, y: 700, w: 110, h: 42 },
  { x: 1010, y: 760, w: 42, h: 150 },
  { x: 1210, y: 700, w: 190, h: 42 }
    ]
  },
  {
    name: "EMBER FOUNDRY",
    theme: { floor: "#241a1b", grid: "#382426", border: "#a15c4d", innerBorder: "#613b38", shadow: "#120d10", wall: "#60433e", highlight: "#916457", wallStroke: "#c48c70", accent: "#ff9d5722", accentStroke: "#ff9d5755" },
    obstacles: [
      { x: 210, y: 160, w: 230, h: 38 }, { x: 210, y: 198, w: 38, h: 165 },
      { x: 535, y: 105, w: 40, h: 190 }, { x: 680, y: 250, w: 185, h: 40 },
      { x: 1000, y: 145, w: 38, h: 195 }, { x: 1190, y: 195, w: 190, h: 38 },
      { x: 395, y: 445, w: 185, h: 40 }, { x: 735, y: 405, w: 40, h: 205 },
      { x: 915, y: 510, w: 175, h: 40 }, { x: 1250, y: 430, w: 40, h: 195 },
      { x: 170, y: 665, w: 40, h: 190 }, { x: 350, y: 800, w: 235, h: 40 },
      { x: 700, y: 700, w: 165, h: 40 }, { x: 1010, y: 765, w: 40, h: 145 },
      { x: 1190, y: 690, w: 220, h: 40 }
    ]
  },
  {
    name: "FROST ARCHIVE",
    theme: { floor: "#17222d", grid: "#263744", border: "#648b9a", innerBorder: "#355664", shadow: "#0a1118", wall: "#3c5963", highlight: "#62838b", wallStroke: "#8cb3b8", accent: "#8fe9ff22", accentStroke: "#8fe9ff55" },
    obstacles: [
      { x: 330, y: 130, w: 40, h: 210 }, { x: 405, y: 175, w: 190, h: 38 },
      { x: 755, y: 105, w: 190, h: 40 }, { x: 1120, y: 135, w: 40, h: 205 },
      { x: 1260, y: 280, w: 170, h: 38 }, { x: 135, y: 430, w: 185, h: 40 },
      { x: 520, y: 390, w: 40, h: 210 }, { x: 670, y: 500, w: 195, h: 40 },
      { x: 965, y: 405, w: 40, h: 190 }, { x: 1110, y: 530, w: 195, h: 40 },
      { x: 250, y: 720, w: 210, h: 40 }, { x: 610, y: 780, w: 40, h: 155 },
      { x: 820, y: 700, w: 200, h: 40 }, { x: 1160, y: 760, w: 40, h: 150 },
      { x: 1280, y: 815, w: 180, h: 38 }
    ]
  }
];
const TOWN_BUILDINGS = [
  {id:"arms",x:495,y:330,w:304,h:183,color:"#f2a662",storeId:"weapons"},
  {id:"supplies",x:1105,y:330,w:304,h:183,color:"#65dfba",storeId:"items"},
  {id:"home",x:495,y:768,w:290,h:174,color:"#7ed7ff",to:"home",entry:"door"},
  {id:"residence",x:1105,y:768,w:286,h:174,color:"#ae97da"}
];
const TOWN_TREES = [[211,240],[1389,240],[210,730],[1390,730],[662,146],[938,854],[122,665],[1478,310]];
const TOWN_LIGHTS = [[330,410],[1270,410],[330,585],[1270,585],[690,298],[910,298],[690,714],[910,714]];
const EXP_HUB_SITES = [
  ...TOWN_BUILDINGS.filter(b=>b.storeId||b.to).map(b=>({...b,kind:b.storeId?"shop":"door",position:[b.x,b.y+18]})),
  ...TOWN_BUILDINGS.filter(b=>b.id==="residence").map(b=>({...b,kind:"shop",storeId:"cards",position:[b.x,b.y+18]})),
  ...Object.entries(TOWN_GUIDES).map(([id,g])=>({id,kind:"npc",position:g.pos})),
  {id:"central",kind:"warp",position:[800,500]}
];
const townRect = (x,y,w,h)=>({x,y,w,h});
const TOWN_SOLIDS = [
  ...TOWN_BUILDINGS.map(b=>townRect(b.x-b.w/2,b.y-b.h,b.w,b.h)),
  ...TOWN_TREES.map(([x,y])=>townRect(x-30,y-21,60,42)),
  ...TOWN_LIGHTS.map(([x,y])=>townRect(x-8,y-6,16,12)),
  ...Object.values(TOWN_GUIDES).map(({pos:[x,y]})=>townRect(x-10,y-10,20,20))
];
const HOME_SITES = [
  {id:"stairs",kind:"door",position:[558,368],to:"ladder",entry:"surface"},
  {id:"exit",kind:"door",position:[800,730],to:"hub",entry:"home"},
  {id:"mirror",kind:"mirror",position:[1040,370]},
  {id:"trophy",kind:"trophy",position:[930,377]}
];
const HOME_SOLIDS = [[0,0,1600,298],[0,755,1600,245],[0,298,426,457],[1174,298,426,457],
  [480,510,150,196],[683,300,218,58],[991,300,98,48],[1070,610,76,97],[475,310,30,38]].map(r=>townRect(...r));
// These rosters identify spawn indices in partially cleared v10 and older encounters.
const LEGACY_REGION_ROSTERS = {
  east: {
    units:["runner","shooter","charger","shooter","shielder","runner","counter","charger","delayed","shooter","shielder","counter"],
    elite:["shielder","charger","counter"]
  },
  west: {
    units:["shooter","tracker","runner","shooter","delayed","tracker","spreader","delayed","reinforcedTracker","shooter","comboShooter","tracker"],
    elite:["reinforcedTracker","delayed","spreader"]
  },
  south: {
    units:["runner","splitter","runner","shooter","spreader","runner","healer","splitter","enhancedSplitter","spreader","healer","runner"],
    elite:["enhancedSplitter","spreader","healer"]
  },
  north: {
    units:["shielder","comboShooter","charger","delayed","healer","counter","reinforcedTracker","spreader","comboShooter","shielder","healer","counter"]
  }
};
const EXP_ENCOUNTERS = {
  1: { hp: 1.0, roster: ["runner","shooter","runner","tracker"] },
  2: { hp: 1.2, roster: ["runner","shooter","splitter","tracker","runner"] },
  3: { hp: 1.4, roster: ["runner","shooter","charger","tracker","spreader","runner"] },
  4: { hp: 1.6, roster: ["charger","shooter","tracker","splitter","runner","healer","shielder"] },
  5: { hp: 1.8, roster: ["shielder","shooter","charger","tracker","spreader","healer","delayed","runner"] },
  6: { hp: 2.0, roster: ["counter","shooter","enhancedSplitter","tracker","spreader",
    "healer","charger","delayed","shielder","runner"] },
  7: { hp: 2.5, roster: ["shielder","tracker","counter","comboShooter","charger","splitter",
    "healer","delayed","enhancedSplitter","spreader","shooter","healer"] }
};
const LEGACY_NORTH_ENCOUNTERS = {
  north_cache: ["shielder","charger","counter","shielder","spreader","reinforcedTracker"],
  north_grid: ["tracker","healer","delayed","reinforcedTracker","spreader","counter"]
};
// Room lists prioritize special enemies as the difficulty increases. Reinforcements use basic troops.
const REGION_ROSTERS = {
  east: {
    allowed: ["shielder","counter","spreader"],
    rooms: {
      east_path:   ["spreader","shielder","counter","spreader"],
      east_branch: ["shielder","spreader","shielder","counter"],
      east_lift:   ["counter","spreader","shielder","spreader"],
      east_scrap:  ["counter","shielder","spreader","shielder","spreader"],
      east_mill:   ["shielder","counter","spreader","shielder"],
      east_crane:  ["spreader","counter","spreader"],
      east_belt:   ["shielder","spreader","shielder"],
      east_forge:  ["counter","shielder","spreader","spreader","shielder"],
      east_watch:  ["shielder","shielder","counter","spreader","spreader"],
      east_cool:   ["spreader","shielder","spreader"]
    }
  },
  west: {
    allowed: ["charger","splitter","delayed","tracker","reinforcedTracker"],
    rooms: {
      west_path:   ["tracker","charger","delayed","splitter","tracker"],
      west_branch: ["delayed","tracker","splitter","delayed","charger"],
      west_pass:   ["charger","delayed","charger","tracker","splitter"],
      west_ridge:  ["tracker","delayed","reinforcedTracker","tracker","charger"],
      west_relay:  ["delayed","tracker","reinforcedTracker","delayed","splitter"],
      west_peak:   ["reinforcedTracker","delayed","charger","tracker","delayed","splitter"],
      west_lab:    ["splitter","delayed","tracker","splitter","reinforcedTracker"],
      west_cryo:   ["delayed","splitter","reinforcedTracker","delayed","tracker"],
      west_ice:    ["charger","tracker","reinforcedTracker","charger","delayed"]
    }
  },
  south: {
    allowed: ["healer","enhancedSplitter","comboShooter"],
    rooms: {
      south_path:   ["comboShooter","enhancedSplitter","healer","comboShooter"],
      south_branch: ["healer","comboShooter","enhancedSplitter","comboShooter"],
      south_plaza:  ["enhancedSplitter","comboShooter","healer","comboShooter"],
      south_flats:  ["comboShooter","healer","comboShooter","enhancedSplitter"],
      south_mill:   ["healer","enhancedSplitter","comboShooter","comboShooter"],
      south_guard:  ["healer","comboShooter","healer","enhancedSplitter","comboShooter","comboShooter"],
      south_school: ["enhancedSplitter","comboShooter","comboShooter","healer"],
      south_grove:  ["enhancedSplitter","healer","comboShooter","comboShooter"],
      south_armory: ["enhancedSplitter","comboShooter","healer","enhancedSplitter","comboShooter","comboShooter"],
      south_garden: ["healer","comboShooter","enhancedSplitter","comboShooter"]
    }
  },
  north: {
    rooms: {
      north_final: ["shielder","tracker","comboShooter","shielder","comboShooter"],
      north_cache: ["shielder","counter","spreader","healer","shielder","spreader"],
      north_scan:  ["charger","splitter","delayed","tracker","delayed"],
      north_grid:  ["reinforcedTracker","tracker","comboShooter","healer","delayed","comboShooter"],
      north_core:  ["enhancedSplitter","shielder","charger","delayed","comboShooter"]
    }
  }
};
const EXP_SPECIAL_CAPS = {
  shielder: 2, counter: 1, spreader: 2, charger: 2, splitter: 2, delayed: 2,
  tracker: 2, reinforcedTracker: 1, healer: 1, enhancedSplitter: 1, comboShooter: 2
};
const EXP_SPECIAL_SLOTS = [0,1,1,2,3,3,4,5];
const EXP_NARROW_EAST_ROOMS = ["east_crane","east_belt","east_cool"];
const EXP_ROUTE_TIERS = ["early", "middle", "late", "final"];
// Underground graph. Door coordinates share the normal transition and safe-entry rules.
const UNDERGROUND = [
  ["ladder","中央通路1","Central Hall 1",[0,0],{north:"fork",west:"arms",east:"guard"},[[520,230,92,135],[988,230,92,135],[520,655,92,135],[988,655,92,135]]],
  ["arms","射撃訓練室","Firing Range",[-1,0],{east:"ladder"},[[410,265,175,54],[1015,265,175,54]],"shooting"],
  ["guard","パリィ訓練室","Parry Range",[1,0],{west:"ladder"},[[450,630,65,220],[1085,630,65,220]],"parry"],
  ["fork","中央通路2","Central Hall 2",[0,-1],{south:"ladder",north:"ready",west:"throw",east:"evade"},[[465,235,135,92],[1000,235,135,92],[465,675,135,92],[1000,675,135,92]]],
  ["throw","グレネード訓練室","Grenade Range",[-1,-1],{east:"fork"},[[410,280,130,125],[1040,280,130,125]],"grenade"],
  ["evade","スキル訓練室","Skill Range",[1,-1],{west:"fork"},[[410,280,90,90],[1100,280,90,90],[410,690,90,90],[1100,690,90,90]],"skill"],
  ["ready","ボス前準備室","Antechamber",[0,-2],{south:"fork",north:"warden"},[[430,325,140,350],[1050,260,160,80]]],
  ["warden","地下防衛区画","Warden Arena",[0,-3],{south:"ready"},[[230,210,100,130],[1270,210,100,130],[230,680,100,110],[1270,680,100,110]]]
].map(([id,ja,en,grid,links,walls,training]) => {
  const nameKey = "exp.under." + id;
  TRANSLATIONS.ja[nameKey] = ja;
  TRANSLATIONS.en[nameKey] = en;
  const reverse = { north:"south",south:"north",east:"west",west:"east" };
  const ports = { north:{x:800,y:112}, south:{x:800,y:888}, east:{x:1488,y:500}, west:{x:112,y:500} };
  const entries = Object.fromEntries(Object.keys(links).map(dir => [dir, ports[dir]]));
  if (id === "ladder") entries.surface = {x:800,y:805};
  let sites = [];
  if (id === "ladder") sites = [{id:"return-home",kind:"door",position:[800,896],to:"home",entry:"stairs"}];
  if (training) sites = [{id:"practice",kind:"training",position:[800,555]}];
  if (id === "warden") sites = [{id:"boss-repeat",kind:"chest",position:[632,500],reward:{boss:"tutorial"}},
    {id:"boss-hidden",kind:"chest",position:[800,500],reward:{boss:"hidden"}}];
  if (id !== "warden") {
    for (const x of [40,1240]) {
      if (links[x===40?"west":"east"]) walls.push([x,40,320,355],[x,605,320,355]);
      else walls.push([x,40,320,920]);
    }
  }
  return { id,nameKey,entries,grid,training,sites,kind:"underground",mapIndex:0,bossId:id==="warden"?"tutorial":null,
    walls:walls.map(([x,y,w,h])=>({x,y,w,h})),
    exits:Object.fromEntries(Object.entries(links).map(([dir,roomId])=>[dir,{roomId,entryId:reverse[dir]}])) };
});
const UNDER_THEME = { floor:"#0b0d10",grid:"#13161a",border:"#505861",innerBorder:"#26313b",
  shadow:"#030406",wall:"#23272c",highlight:"#464f56",wallStroke:"#65737c",accent:"transparent",accentStroke:"transparent" };
const FIELD_PORTS = {
  north:[800,112,0,-1,"south"],south:[800,888,0,1,"north"],
  east:[1488,500,1,0,"west"],west:[112,500,-1,0,"east"]
};
function surveyRegions() {
  const nodes=new Map([["hub",{grid:[0,0]}]]);
  let route;
  function cache(id,x,y,reward,lock=null,kind="chest") {
    return {id,kind,position:[x,y],reward,lock};
  }
  // At each fork only one outbound link carries the road. The same choice
  // is used on the return side, regardless of which room was visited first.
  const roadTo={
    east_path:"east_branch",east_lift:"east_mill",east_mill:"east_belt",east_forge:"east_cool",
    west_path:"west_branch",west_branch:"west_pass",west_relay:"west_lab",west_cryo:"west_ice",
    south_branch:"south_plaza",south_flats:"south_school",south_mill:"south_depot",south_grove:"south_garden",
    north_final:"north_core"
  };
  function link(id,parent,dir,ja,en,depth,kind,objects,sites=[],gate=null,mapDistance=1) {
    const road=!Object.hasOwn(roadTo,parent)||roadTo[parent]===id;
    const from=nodes.get(parent), [x,y,dx,dy,back]=FIELD_PORTS[dir];
    const nameKey="exp.region."+id;
    TRANSLATIONS.ja[nameKey]=ja;TRANSLATIONS.en[nameKey]=en;
    const grid=[from.grid[0]+dx*mapDistance,from.grid[1]+dy*mapDistance];
    const terrain=objects.map(([type,cx,cy,w,h])=>({type,x:cx-w/2,y:cy-h/2,w,h}));
    const room={id,nameKey,kind,route,depth,terrain,sites,grid,mapIndex:0,
      entries:{[back]:{x:FIELD_PORTS[back][0],y:FIELD_PORTS[back][1]}},
      exits:{[back]:{roomId:parent,entryId:dir,road}},unlockAfterRoutes:id==="north_gate"};
    if (parent!=="hub") {
      from.entries[dir]={x,y};
      from.exits[dir]={roomId:id,entryId:back,gate,road};
      if (gate) from.sites.push({id:"door-"+gate,kind:"gate",lock:gate,position:[x,y]});
    }
    if (kind==="prep") sites.push({id:id+"-shop",kind:"shop",storeId:"field",position:[800,455]});
    if (kind==="boss") {
      room.bossId=route;
      sites.push({id:"boss-"+route,kind:"chest",position:[800,500],reward:{boss:route}});
    }
    if (kind==="elite" || kind==="guard") {
      room.extraEnemies=2;
      room.vanguard=kind==="guard"?["shielder","counter","healer"]:["charger","spreader","shielder"];
    }
    nodes.set(id,room);
  }
  // East: cargo sidings -> rolling line -> furnace. Crane office serves the sealed payroll safe.
  route="east";
  link("east_path","hub","east","工業環状道","Freight Ring",0,"combat",[
    ["cargo",365,285,242,100],["cargo",565,725,254,102],["ruin",1180,260,325,154],["pipe",1240,785,345,82]]);
  link("east_rest","east_path","north","旧検量所","Weigh Station",0,"safe",[
    ["office",460,320,354,205],["cargo",1145,370,286,116],["cargo",1145,515,286,116],["pipe",360,762,358,75]],
    [cache("weigh-cash",495,530,{coins:14})]);
  link("east_branch","east_path","east","貨物操車場","Switchyard",0,"combat",[
    ["rail",498,254,520,112],["rail",1030,745,616,114],["cargo",1290,260,205,94],["cargo",310,750,205,96]]);
  link("east_lift","east_branch","east","荷揚げ埠頭","Loading Dock",0,"combat",[
    ["machine",365,280,237,215],["cargo",1150,232,334,115],["cargo",1150,375,334,105],["pit",705,734,720,182]]);
  link("east_scrap","east_lift","east","廃車解体場","Scrapyard",1,"elite",[
    ["ruin",452,280,421,168],["machine",1185,500,284,284],["rail",534,754,604,115]],
    [cache("scrap-spares",878,525,{grenade:1}),cache("scrap-pay",1380,780,{coins:28})]);
  link("east_mill","east_lift","north","圧延工場","Rolling Mill",1,"combat",[
    ["machine",419,500,224,516],["machine",1110,270,348,185],["machine",1110,730,348,185]]);
  link("east_crane","east_mill","north","天井クレーン管理室","Crane Office",1,"combat",[
    ["office",795,250,656,230],["pipe",278,550,110,427],["machine",1220,628,235,230]],
    [cache("crane-key",800,449,{key:"works"})]);
  link("east_belt","east_mill","east","搬送回廊","Transfer Belt",1,"combat",[
    ["machine",791,221,1040,175],["machine",720,774,914,182],["pipe",1270,625,225,82]]);
  link("east_forge","east_belt","east","鋳造分配棟","Casting Hall",1,"combat",[
    ["machine",790,495,380,277],["pipe",350,275,285,100],["pipe",1200,750,308,105]]);
  link("east_watch","east_forge","south","警備詰所","Security Post",2,"elite",[
    ["office",397,335,275,201],["office",1210,335,275,201],["cargo",596,684,224,98],["cargo",1010,684,224,98]]);
  link("east_vault","east_watch","south","封印部品庫","Parts Vault",2,"safe",[
    ["cargo",335,494,165,544],["cargo",1265,494,165,544],["machine",800,776,465,124]],
    [cache("sample-smg",800,525,{exploration:"east"},"works")]);
  link("east_cool","east_forge","north","冷却水路","Cooling Canal",2,"combat",[
    ["pit",420,500,260,660],["pit",1100,745,310,230],["pipe",1100,218,470,118]]);
  link("east_prep","east_cool","east","保全班待機所","Service Bay",2,"prep",[
    ["machine",376,250,310,151],["cargo",1244,780,302,119],["pipe",820,226,278,66]]);
  link("east_boss","east_prep","east","BASTION・高炉","BASTION · Kiln",2,"boss",[
    ["machine",380,213,320,145],["machine",380,787,320,145],["pipe",1290,234,211,93],["pipe",1290,766,211,93]]);
  // West: a buried road leads to the old ridge observatory and a sealed clean room.
  route="west";
  link("west_path","hub","west","峠の料金所","Pass Tollgate",0,"combat",[
    ["office",980,286,265,164],["rock",345,200,306,194],["drift",425,754,461,145],["rock",1250,700,181,159]]);
  link("west_rest","west_path","south","除雪車庫","Snow Shed",0,"safe",[
    ["machine",418,330,253,213],["drift",1070,719,496,175],["rock",1260,304,257,188]],
    [cache("sample-coins",650,390,{coins:50}),cache("sample-level",970,390,{level:true},null,"pickup")]);
  link("west_branch","west_path","west","凍結分岐路","Icy Fork",0,"combat",[
    ["rock",394,286,439,171],["drift",1182,264,324,176],["pit",810,742,572,200]]);
  link("west_pass","west_branch","west","雪崩跡","Avalanche Run",1,"combat",[
    ["drift",846,221,749,224],["rock",392,599,332,324],["rock",1245,725,257,202]]);
  link("west_wreck","west_pass","south","埋没調査車","Buried Rover",1,"safe",[
    ["drift",375,306,375,210],["rover",949,598,371,155],["drift",1010,768,559,151],["rock",1300,257,225,152]],
    [cache("rover-card",968,452,{key:"polar"},null,"key")]);
  link("west_ridge","west_branch","north","風鳴り尾根","Wind Ridge",1,"combat",[
    ["pit",288,510,360,710],["rock",1060,409,277,361],["drift",1297,765,270,146]]);
  link("west_relay","west_ridge","north","通信中継所","Radio Relay",1,"combat",[
    ["lab",1190,477,360,352],["rock",360,216,285,190],["drift",464,760,334,160]]);
  link("west_peak","west_relay","north","星見台","Star Platform",1,"elite",[
    ["pit",801,178,1100,139],["lab",470,546,262,267],["lab",1130,546,262,267]],
    [cache("star-log",800,363,{level:true},null,"pickup")]);
  link("west_lab","west_relay","west","研究棟玄関","Lab Concourse",1,"combat",[
    ["drift",1152,286,444,144],["lab",558,266,415,191],["lab",680,749,500,170]]);
  link("west_cryo","west_lab","west","凍結実験室","Cryogenics",2,"combat",[
    ["lab",363,286,200,202],["lab",807,286,200,202],["lab",1248,286,200,202],["lab",394,710,228,203],["lab",1190,710,228,203]]);
  link("west_archive","west_cryo","south","低温保管庫","Cold Storage",2,"safe",[
    ["lab",440,550,198,487],["lab",1160,550,198,487],["drift",800,780,342,133]],
    [cache("polar-cache",800,535,{exploration:"west"})],"polar");
  link("west_ice","west_cryo","west","氷河観測路","Glacier Walk",2,"combat",[
    ["rock",368,313,352,282],["pit",796,755,926,241],["drift",1270,260,258,210]]);
  link("west_prep","west_ice","north","耐寒シェルター","Thermal Refuge",2,"prep",[
    ["lab",822,222,448,180],["drift",1242,501,244,376],["rock",355,759,249,154]]);
  link("west_boss","west_prep","west","PHANTOM・光学棟","PHANTOM · Optics",2,"boss",[
    ["lab",508,265,130,180],["lab",1092,265,130,180],["lab",508,735,130,180],["lab",1092,735,130,180]]);
  // South: old tram plaza, overgrown terraces and the civic waterworks.
  route="south";
  link("south_path","hub","south","市電通り","Tram Avenue",0,"combat",[
    ["ruin",367,304,365,228],["rail",1080,486,148,450],["tree",1260,761,196,150],["tree",385,751,180,163]]);
  link("south_branch","south_path","south","商店街入口","Market Gate",0,"combat",[
    ["ruin",363,501,390,405],["office",1187,232,353,175],["tree",1046,719,267,205]]);
  link("south_plaza","south_branch","south","噴水広場","Fountain Square",0,"combat",[
    ["pool",800,500,345,290],["tree",353,224,174,139],["tree",1247,767,153,156]]);
  link("south_florist","south_plaza","south","花屋の温室","Glasshouse",1,"safe",[
    ["tree",440,531,177,504],["tree",1150,530,178,495],["ruin",812,775,382,126]],
    [cache("flowers",707,482,{heal:1}),cache("till",951,482,{coins:16})]);
  link("south_flats","south_branch","east","蔦の集合住宅","Ivy Tenements",1,"combat",[
    ["ruin",323,263,350,206],["ruin",856,225,410,152],["ruin",1295,253,249,204],["tree",381,739,386,187],["tree",1187,758,274,157]]);
  link("south_mill","south_flats","east","旧浄水場","Waterworks",1,"combat",[
    ["pool",461,250,292,175],["pool",1139,250,292,175],["pipe",813,763,873,133]]);
  link("south_guard","south_mill","north","水門警備室","Sluice Guard",1,"guard",[
    ["office",804,227,542,203],["pipe",427,567,172,373],["tree",1187,560,205,360]]);
  link("south_depot","south_mill","east","市営倉庫","Civic Depot",1,"safe",[
    ["cargo",614,226,675,137],["ruin",1251,505,258,511],["tree",546,745,306,167]],
    [cache("depot-box",946,493,{coins:42,xp:70},"depot")]);
  link("south_school","south_flats","south","校庭跡","Old Schoolyard",1,"combat",[
    ["ruin",400,462,413,171],["tree",1148,323,316,276],["tree",1214,735,256,148]]);
  link("south_grove","south_school","south","根張りの森","Root Grove",2,"combat",[
    ["tree",336,295,213,204],["tree",550,666,196,296],["tree",1079,753,179,176],["tree",1285,255,261,240]]);
  link("south_armory","south_grove","east","自警団の砦","Watch Fort",2,"elite",[
    ["ruin",739,270,627,154],["ruin",739,730,627,154],["tree",1251,481,184,334]],
    [cache("watch-case",823,490,{exploration:"south"})]);
  link("south_garden","south_grove","south","水没庭園","Sunken Garden",2,"combat",[
    ["pool",1135,501,412,598],["tree",462,280,318,227],["tree",489,754,349,161]]);
  link("south_prep","south_garden","west","緑の救護所","Garden Clinic",2,"prep",[
    ["tree",404,285,283,209],["ruin",1157,231,397,145],["tree",720,758,497,162]]);
  link("south_boss","south_prep","west","OVERSEER・樹冠","OVERSEER · Canopy",2,"boss",[
    ["tree",317,265,205,220],["tree",317,735,205,220],["pool",1175,218,279,118],["pool",1175,782,279,118]]);
  // North: inspection, control loop, then the core. The chip only gates a side cache.
  route="north";
  link("north_gate","hub","north","中央検問所","Checkpoint",0,"safe",[
    ["gate",429,479,427,208],["gate",1171,479,427,208]]);
  // Give both authentication branches a row of clearance above the checkpoint.
  link("north_final","north_gate","north","警備管制路","Patrol Lane",0,"combat",[
    ["gate",398,222,273,184],["gate",398,778,273,184],["server",995,251,605,136],["server",1169,742,333,152]],[],null,2);
  link("north_scan","north_final","east","走査回廊","Scan Gallery",0,"combat",[
    ["server",397,264,376,143],["server",1183,300,284,252],["pit",780,758,874,196]]);
  link("north_grid","north_scan","north","配電格子","Power Grid",0,"combat",[
    ["server",404,258,358,166],["server",1200,258,358,166],["server",448,739,256,178],["server",1152,739,256,178]],
    [cache("power-id",800,300,{key:"power"})]);
  link("north_cache","north_final","west","防衛保全庫","Defense Vault",0,"combat",[
    ["server",827,273,846,167],["server",827,727,846,167]],
    [cache("armor-id",470,500,{key:"armor"}),cache("chip-case",1132,500,{level:true},"transit")]);
  link("north_core","north_final","north","中枢隔壁","Core Bulkhead",0,"combat",[
    ["pit",307,488,258,626],["gate",1147,235,357,182],["gate",516,716,318,166]],[],"dual");
  link("north_prep","north_core","north","最終保守室","Core Service",0,"prep",[
    ["server",377,500,209,512],["server",1223,500,209,512]]);
  link("north_boss","north_prep","north","NEXUS・中枢","NEXUS · Core",0,"boss",[
    ["server",324,265,170,152],["server",1276,265,170,152],["server",324,735,170,152],["server",1276,735,170,152]]);
  nodes.get("north_cache").extraEnemies=2;
  nodes.get("north_grid").extraEnemies=2;
  nodes.delete("hub");
  return [...nodes.values()];
}
const FIELD_ROOMS=surveyRegions();
const EXPEDITION_ROOMS = [
  ...UNDERGROUND,
  { id:"home", nameKey:"exp.room.home", kind:"home", sites:HOME_SITES, solids:HOME_SOLIDS, mapIndex:0,
    entries:{stairs:{x:558,y:464},door:{x:800,y:622},warp:{x:800,y:524}},exits:{} },
  { id: "hub", solids:TOWN_SOLIDS, nameKey: "exp.room.hub", kind: "hub", sites: EXP_HUB_SITES, mapIndex: 0, reward: null,
    entries: { home:{x:495,y:875}, hatch: {x:800,y:410}, warp: { x: 800, y: 500 }, north: { x: 800, y: 112 }, east: { x: 1488, y: 500 }, west: { x: 112, y: 500 }, south: { x: 800, y: 888 } },
    exits: { north: { roomId: "north_gate", entryId: "south" }, east: { roomId: "east_path", entryId: "west" },
      west: { roomId: "west_path", entryId: "east" }, south: { roomId: "south_path", entryId: "north" } } },
  ...FIELD_ROOMS
];
const EXP_REGIONS = ["east", "west", "south"];

// Layout follows actual exit directions. Only traverse links between discovered rooms.
const expDirections = { north: [0,-1], south: [0,1], east: [1,0], west: [-1,0] };
