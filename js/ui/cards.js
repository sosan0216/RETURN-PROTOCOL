"use strict";

const expCardSetNames = { basic: "BASIC", bastion: "BASTION", phantom: "PHANTOM", overseer: "OVERSEER" };
const expCardBossSets = { east: "bastion", west: "phantom", south: "overseer" };
const expCardColors = { attack: "#ffb48c", defense: "#a9c7ff", parry: "#8af2d5", support: "#c8eda2", special: "#d6baff" };
const expCardCategories = {
  attack: ["攻撃", "Attack"], defense: ["防御", "Defense"], parry: ["パリィ", "Parry"],
  support: ["支援", "Support"], special: ["特殊", "Special"]
};
const expCardGlyphs = {
  blade: "M4 20 20 4l-2 8-8 5m-5-3 5 5M4 20l-1 1",
  shield: "M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6zM8 12l3 3 5-6",
  speed: "M3 6h10m-7 6h11M3 18h10m2-14 6 8-6 8",
  eye: "M2 12q10-13 20 0-10 13-20 0zM12 8a4 4 0 1 0 .01 0",
  pierce: "M2 12h19m-6-5 6 5-6 5M7 4v4m0 8v4m5-16v4m0 8v4",
  bounce: "M3 19 10 8l7 8 4-5M3 6h18m-6 8 2 2 3 1",
  wave: "M12 9a3 3 0 1 0 .01 0M12 5a7 7 0 1 0 .01 0M12 2a10 10 0 1 0 .01 0",
  reload: "M19 8a8 8 0 1 0 1 7m0-12v6h-6M9 11l3-3v9",
  boot: "M4 4h7v8l8 3 2 5H4v-6l2-2zM8 7h3m-3 3h3",
  clock: "M12 4a8 8 0 1 0 .01 0M12 7v5l4 2M10 2h4",
  barrel: "M4 9h15l2 3-2 3H4zM8 15l-2 5h5l2-5M3 5h9",
  burst: "M12 9v-6m0 12v6M9 12H3m12 0h6M6 6l3 3m6 6 3 3m-3-9 3-3m-9 9-3 3",
  charge: "M13 2 5 13h6l-1 9 9-13h-6z",
  bullet: "M9 8l3-5 3 5v12H9zM9 15h6M5 20h14",
  impact: "M12 3l2 6 6-2-3 5 4 4-6-1-3 6-2-6-6 1 4-4-4-5 6 2z",
  turret: "M4 19h16M8 19l2-6m6 6-2-6M3 9h17v4H3zm13-4h5v4",
  cell: "M8 3h8v3h3v15H5V6h3zM8 14h8m-4-4v8",
  split: "M3 12h8l8-7m-8 7 8 7m-5-14h6v6m-6 8h6v-6",
  aim: "M12 2v6m0 8v6M2 12h6m8 0h6M12 6a6 6 0 1 0 .01 0",
  twin: "M3 8h17m-5-4 5 4-5 4M3 16h17m-5-4 5 4-5 4",
  return: "M3 9h13a5 5 0 0 1 0 10h-6m4-4-4 4 4 4M8 5 3 9l5 4",
  pulse: "M2 13h5l3-7 4 13 3-6h5",
  swap: "M3 7h17m-4-4 4 4-4 4m4 6H3m4-4-4 4 4 4",
  flame: "M12 2c1 6 7 7 7 13a7 7 0 0 1-14 0c0-4 4-6 4-9 2 2 1 4 3 5z",
  echo: "M8 7a5 5 0 1 0 0 10m3-14a9 9 0 0 0 0 18m5-15a6 6 0 1 1 0 12",
  dual: "M3 8h7v11H3zm11-3h7v11h-7zM5 5h3m8-3h3",
  grenade: "M9 5h6v4h3l2 4-2 7H6l-2-7 2-4h3zM11 5l4-3m-6 12h6",
  gravity: "M4 5a8 8 0 0 1 14 8 5 5 0 1 1-8-5 3 3 0 0 1 4 4M3 19h5l-3-4",
  drone: "M4 9h16v9H4zM2 5h6m8 0h6M5 5v4m14-4v4M9 13h1m4 0h1",
  orbit: "M5 16a9 7-30 1 0 14-8 9 7-30 1 0-14 8M12 11a2 2 0 1 0 .01 0M5 14a2 2 0 1 0 .01 0",
  cross: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5z",
  chain: "M2 7h5l3-4 3 8 4-4h5M2 17h5l3-4 3 8 4-4h5",
  pack: "M7 7V5q5-5 10 0v2M4 7h16v14H4zm8 3v8m-4-4h8",
  recycle: "M4 11a8 8 0 0 1 13-5l3 3m0-5v5h-5m5 4a8 8 0 0 1-13 5l-3-3m0 5v-5h5",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v10H5zm7 4v3",
  crate: "M3 7h18v13H3zM3 11h18M9 5h6m-3 9v4m-2-2h4"
};

// One visual and one bilingual detail entry per fixed card ID. Short descriptions come from the card catalog.
const expCardPresentation = {
  berserker: ["attack", "blade", "最大HPの変更時は現在HPの割合を維持。", "Changing max HP preserves your current HP percentage."],
  "heavy-armor": ["defense", "shield", "被ダメージ補正は加算。合計軽減の上限は75%。", "Damage reduction adds with other modifiers and caps at 75%."],
  overclock: ["attack", "speed", "銃の毎秒発射数が増加。バースト内の間隔にも適用。剣は対象外。", "Raises firearm shots per second and speeds up rounds within a burst. Excludes the Sword."],
  "precision-shot": ["attack", "eye", "通常弾とレーザーが対象。剣・ロケット爆発・反射弾は対象外。", "Affects standard bullets and Laser shots. Excludes sword strikes, rocket blasts and reflected shots."],
  piercing: ["special", "pierce", "敵だけを貫通。固有貫通がある銃は多い方を使用。", "Pierces enemies only. Uses the higher of the card and weapon's native pierce counts."],
  ricochet: ["special", "bounce", "壁・障害物で反射。弾の寿命は延長されない。", "Bounces off walls and obstacles without extending projectile life."],
  shockwave: ["parry", "wave", "基礎威力0.75、半径88に適用。衝撃波の再発動間隔は手動0.48秒、自動・剣0.75秒。", "Boosts a base wave of 0.75 damage and radius 88. Wave interval: 0.48s manual, 0.75s auto or sword."],
  "tactical-reload": ["attack", "reload", "手動・自動リロードの完了時に残り時間を更新。剣は対象外。", "A completed manual or auto reload refreshes the buff. Excludes the Sword."],
  "run-and-gun": ["attack", "boot", "自力で2秒間移動すると最大。壁に向けた入力や強制移動は対象外。", "Reaches full power after 2s of movement. Walking into a wall and forced movement do not count."],
  reset: ["support", "clock", "本人の撃破で進行中のCTだけを短縮。追加攻撃による撃破も対象。", "Your kills shorten the current cooldown only, including kills from bonus attacks."],
  "frenzied-berserker": ["attack", "blade", "最大HPの変更時は現在HPの割合を維持。", "Changing max HP preserves your current HP percentage."],
  fortress: ["defense", "shield", "被ダメージ補正は加算。合計軽減の上限は75%。", "Damage reduction adds with other modifiers and caps at 75%."],
  "heavy-cannon": ["attack", "barrel", "通常弾とレーザーが対象。剣・ロケット爆発・反射弾は対象外。", "Affects standard bullets and Laser shots. Excludes sword strikes, rocket blasts and reflected shots."],
  "grand-shock": ["parry", "wave", "手動パリィのCT、自動パリィの補正後スキルCT、剣の衝撃波再発動間隔に適用。剣の斬撃・反射は通常どおり。", "The penalty affects manual parry cooldown, Auto Parry skill cooldown after skill modifiers, and the sword wave interval. Sword strikes and reflections keep their normal timing."],
  "reflect-burst": ["parry", "burst", "反撃弾1発の基本威力0.75。再発動間隔0.75秒、弾薬不要。", "Base damage 0.75 per countershot. Interval 0.75s. Uses no ammo."],
  "counter-charge": ["parry", "charge", "散弾・バーストは1射で消費し、装填や切替では保持。チャージは重複しない。", "Applies once per shotgun shot or burst. Reloading and swapping retain the charge. Charges do not stack."],
  "last-bullet": ["attack", "bullet", "最後の弾を使い切る射撃グループに適用。レーザー・ロケットも対象、剣は対象外。", "Applies to the shot group that empties a magazine. Includes Laser and Rocket Launcher, excludes Sword."],
  impact: ["special", "impact", "爆発半径45。直撃した敵は除外。1射1回、再発動間隔0.18秒。", "Blast radius 45. Excludes the direct target. Once per shot, with a 0.18s interval."],
  "stationary-turret": ["attack", "turret", "2秒間静止すると最大。移動で蓄積を解除し、剣には連射補正を適用しない。", "Reaches full power after 2s still. Moving clears it. The fire-rate bonus excludes Sword."],
  "shield-generator": ["defense", "cell", "戦闘中だけ充填。次の被ダメージを1回無効化。被弾・消費・部屋移動で充填がリセット。", "Charges only in combat. Blocks one damaging hit. Taking a hit, consuming the shield or changing rooms resets the charge."],
  "limit-break": ["attack", "speed", "銃の連射・バースト間隔に適用。剣は対象外。", "Affects firearm cadence and rounds within a burst. Excludes Sword."],
  "high-piercing": ["special", "pierce", "スナイパーの固有貫通とカードの貫通回数のうち多い方を使う。", "Uses the higher of the card and sniper's native pierce counts."],
  "multi-ricochet": ["special", "bounce", "壁・障害物で反射する。反射で弾の寿命は延長されない。", "Bounces off walls and obstacles without extending projectile life."],
  split: ["special", "split", "0.8秒間隔で左右に2発。追加弾は再分裂しない。", "Adds two angled bullets every 0.8s. Extra bullets cannot split again."],
  homing: ["special", "aim", "半径240の前方で選択中の敵を優先し、次に照準に近い敵を追尾。壁越しや背後は狙わない。ロケットも対象。", "Within 240, prefers the selected enemy ahead, then targets near the aim line. Ignores enemies behind walls or behind the shot. Includes rockets."],
  "twin-shot": ["special", "twin", "弾薬は通常と同じ。散弾は同一敵への多段命中で減衰する。", "Uses normal ammo. Repeated shotgun hits on the same target use damage falloff."],
  boomerang: ["special", "return", "画面外でも飛行し、往路では反射を優先。復路は壁を通過し、同じ敵への命中は片道1回まで。", "Keeps flying off-screen. Outbound ricochets take priority. The return passes through walls and can hit each enemy once per leg."],
  adrenaline: ["parry", "pulse", "再びパリィに成功すると3秒に更新。剣には連射補正を適用しない。", "Another parry refreshes the 3s buff. The fire-rate bonus excludes Sword."],
  "quick-swap": ["attack", "swap", "強化攻撃を使用した時点からCTが始まる。切り替えを繰り返しても強化は蓄積しない。", "Cooldown starts when you use the boosted attack. Repeated swaps do not stack the boost."],
  "speed-demon": ["attack", "boot", "自力で2秒間移動すると最大。静止中のペナルティは即時。", "Reaches full power after 2s of movement. The stationary penalty applies immediately."],
  "over-reset": ["support", "clock", "本人の撃破で充填中のCTを短縮。基本CTの増加はスキルツリー補正後に適用。", "Your kills shorten only the cooldown currently in progress. The cooldown penalty applies after skill tree modifiers."],
  afterburner: ["attack", "flame", "スキルの正常終了から5秒。死亡・部屋移動による強制終了では発動しない。", "Lasts 5s after a skill ends normally. Death or changing rooms does not trigger it."],
  echo: ["special", "echo", "発動地点付近に3秒間出現し、各残像が最大6発射撃する。プレイヤーより近い残像は通常敵の囮になる。ボスは対象外。再発動で置き換わり、弾薬は不要。", "Afterimages last 3s and fire up to six shots each. Nearby regular enemies may target an afterimage that is closer than a player. Excludes bosses. Recasting replaces them. Uses no ammo."],
  "dual-skill": ["support", "dual", "1回分ずつ充填。効果中は再使用不可。装備だけではストックを補充しない。", "Recharges one stock at a time. Cannot reactivate an active skill. Equipping it grants no free stock."],
  cluster: ["special", "grenade", "小爆発は半径45、本体の35%の威力。同じ敵への追加命中は最大1回。", "Each extra blast has radius 45 and deals 35% of main blast damage, with at most one bonus hit per enemy."],
  gravity: ["special", "gravity", "爆発前0.45秒、最大170単位/秒で引き寄せる。壁越しとボスは対象外。", "Pulls non-boss enemies for 0.45s before detonation at up to 170 units per second. Walls block the pull."],
  drone: ["special", "drone", "範囲260の敵を探索して射撃。弾薬不要。", "Searches for enemies within 260. Uses no ammo."],
  orbital: ["special", "orbit", "等間隔に配置され、1.5秒で1周。各球が敵ごとに0.75秒間隔で再命中。壁越しは不可。", "Evenly spaced orbs complete one orbit per 1.5s. Each orb can hit each enemy once per 0.75s. Walls block hits."],
  "recovery-parry": ["parry", "cross", "再発動間隔5秒。回復アイテム不要。", "Triggers once every 5s. Uses no medkit."],
  "chain-lightning": ["special", "chain", "通常攻撃1回につき抽選1回。起点の実ダメージの40%を追加対象に1回ずつ適用。成功から0.5秒CT。", "One roll per normal attack. Each chained target takes 40% of the damage actually dealt to the first target. Cooldown 0.5s on success."],
  "medical-pouch": ["support", "pack", "上限3個。装備では補充されない。上限が下がると超過分を失う。", "Capacity 3. Equipping adds no stock. Items above a reduced limit are lost."],
  medic: ["support", "cross", "回復アイテムだけが対象。回復量スキルと加算する。", "Medkits only. Adds to the healing skill bonus."],
  "large-backpack": ["support", "pack", "上限4個。装備では補充されない。上限が下がると超過分を失う。", "Capacity 4. Equipping adds no stock. Items above a reduced limit are lost."],
  "emergency-treatment": ["defense", "pulse", "正常に回復アイテムを使うと残り時間を更新。リサイクルで消費しなかった場合も発動。", "A successful medkit use refreshes the timer, including when Recycle keeps the item."],
  "high-medic": ["support", "cross", "回復アイテムだけが対象。回復量スキルと加算。最大HP変更時は現在HP割合を維持。", "Medkits only. Adds to the healing skill bonus. Max HP changes preserve your health percentage."],
  recycle: ["support", "recycle", "正常な回復1回につき1抽選。残数が0なら使用不可。", "One roll per successful medkit use. You need at least one medkit to use it."],
  unyielding: ["defense", "flame", "被弾直前の内部HPで判定。軽減は他のカードと加算し、合計75%が上限。", "Checks exact HP before the hit. Adds to other damage reduction, capped at 75%."],
  "quick-charge": ["support", "charge", "上限3個。装備では補充されない。上限が下がると超過分を失う。", "Capacity 3. Equipping adds no stock. Items above a reduced limit are lost."],
  "power-grenade": ["attack", "grenade", "威力スキル後に補正。クラスターは強化後の威力を基準にする。", "Applies after the grenade damage skill. Cluster's bonus blasts scale from that result."],
  demolisher: ["attack", "grenade", "上限2個、クイックチャージ併用で3個。クラスターは強化後の威力を使い、小爆発の半径は同じ。", "Capacity 2, or 3 with Quick Charge. Cluster uses the boosted damage and keeps its usual radius."],
  "wide-blast": ["special", "wave", "本体とクラスターの爆発半径に適用。グラビティの吸引範囲は装備中の段階に従う。", "Increases the radius of the main and Cluster blasts. Gravity's pull radius follows its own card level."],
  "grenade-supply": ["support", "crate", "報酬対象の撃破1回につき本人だけが抽選。上限以上では補充しない。", "Only the credited player rolls once per eligible kill. Requires room in their grenade stock."]
};

const expCardPaths = new Map();
const expCardById = new Map(expeditionCards.cards.map(card => [card.id, card]));
function drawExpCardIcon(ctx, id, x, y, size) {
  const [category, glyph] = expCardPresentation[id] || ["defense", "lock"];
  const color = expCardColors[category];
  if (!expCardPaths.has(glyph)) expCardPaths.set(glyph, new Path2D(expCardGlyphs[glyph]));
  const card = expCardById.get(id);
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 28, size / 28);
  ctx.fillStyle = "#101923";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.roundRect(1, 1, 26, 26, 4); ctx.fill(); ctx.stroke();
  ctx.translate(2, 2);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.stroke(expCardPaths.get(glyph));
  if (card && card.setId !== "basic") {
    ctx.fillStyle = "#101923"; ctx.fillRect(16, 0, 8, 7);
    ctx.fillStyle = color; ctx.font = "bold 6px sans-serif"; ctx.textAlign = "center";
    ctx.textBaseline = "middle"; ctx.fillText({bastion:"B", phantom:"P", overseer:"O"}[card.setId], 20, 3.5);
  }
  ctx.restore();
}

function expCardIcon(parent, id) {
  const canvas = expElement(parent, "canvas", "exp-card-icon");
  canvas.width = canvas.height = 64;
  canvas.setAttribute("aria-hidden", "true");
  drawExpCardIcon(canvas.getContext("2d"), id, 32, 32, 62);
}

function expCardSummary(card) {
  return expText(...card.description);
}

function expCardForPlayer(id, playerId) {
  const level = expeditionCards.appliedLevel(game.expedition.cards, playerId, id);
  return expeditionCards.cardDefinitionAtLevel(id, level);
}

function expCardLevelLabel(card) {
  return card.level === undefined ? "" : " · Lv." + card.level;
}

function expCardIssueLabel(issue) {
  return expText(...({
    "locked-card": ["未解放", "Locked"],
    "duplicate-card": ["もう一方の枠に装備済み", "Equipped in the other slot"],
    "same-family": ["もう一方のカードと同系統", "Same family as the other card"],
    "shop-required": ["このプレイヤーは現在変更できません", "This player cannot change cards now"],
    "invalid-slot": ["装備枠を選択してください", "Select an equipment slot"],
    "invalid-level": ["購入済みの段階を選択してください", "Choose a purchased level"],
    "insufficient-coins": ["コインが足りません", "Not enough coins"],
    "max-level": ["最大強化済み", "Max level purchased"],
    "stale-upgrade": ["条件が変わりました。内容を確認し直してください。", "The terms changed. Review the upgrade again."],
    "unknown-card": ["カードを選択してください", "Select a card"]
  }[issue] || ["装備可能", "Can equip"]));
}

const expCardShopSuppressedPads = new Set();
let expCardShop = null;

const expCardShopLessons = [
  ["カード装備枠", "Equipment slots",
    "1人につき2枚まで装備できます。協力プレイでは、上部のP1・P2を選んで個別に装備します。",
    "Equip up to two cards per player. In co-op, select P1 or P2 at the top to edit their own slots."],
  ["カード一覧", "Card collection",
    "初期カード13枚はすべて無料です。カードごとの効果とデメリットを確認しましょう。東・西・南のボスを倒すと、それぞれ13枚が解放されます。",
    "All 13 BASIC cards are free. Check their benefits and trade-offs. Each east, west or south boss unlocks 13 more."],
  ["カードの装備と解除", "Equipping and removing cards",
    "枠とカードを選び、「装備する」で確定します。同じカードや同系統のカードは同時に装備できません。「強化・段階」でコインを使って強化し、購入済みの段階には無料で切り替えられます。",
    "Choose a slot and a card, then select Equip. Duplicate cards and cards from the same family cannot be worn together. Open Upgrades to buy levels with coins or switch between purchased levels for free."]
];

function initializeExpCardGuide(state, saved) {
  const panel = expeditionLoadoutPanel;
  if (expMenu.town === "cardGuide") {
    expMenu.town = null;
    panel.classList.remove("town-panel");
    panel.removeAttribute("aria-label");
    panel.setAttribute("aria-labelledby", "expeditionLoadoutTitle");
  }
  if (state.race) return;
  if (state.run.loop > 0) state.story.cardGuide = { town: "off", shopDone: true };
  else state.story.cardGuide ??= {
    town: saved ? "off" : "pending",
    shopDone: !!saved?.shared.cards?.loadouts?.some(slots => slots.some(Boolean))
  };
}

function showExpCardShopMarker(state) {
  const guide = state.story.cardGuide;
  return !state.race && !state.run.loop && guide?.town === "done" && !guide.shopDone;
}

function openExpCardTownGuide() {
  openExpeditionLoadout(false, true);
  if (game.state !== "expeditionLoadout") return;
  expMenu.town = "cardGuide";
  const root = expeditionLoadoutPlayers, panel = expeditionLoadoutPanel;
  root.replaceChildren();
  root.scrollTop = 0;
  panel.classList.remove("hidden", "card-shop", "in-store");
  panel.classList.add("town-panel");
  const title = expText("街のカードショップ", "The town's Card Shop");
  panel.removeAttribute("aria-labelledby");
  panel.setAttribute("aria-label", title);
  expElement(root, "div", "town-title exp-tutorial-copy", title);
  expElement(root, "div", "town-copy exp-tutorial-copy", expText(
    "街にはカードショップがあります。カードを装備することで、戦闘スタイルを大きく変えることができます。探索に出る前に立ち寄ってみましょう。",
    "There's a Card Shop in town. Equipping cards can change how you fight. Stop by before heading out to explore."));
  const row = expElement(root, "div", "exp-row");
  const next = expButton(row, expText("街へ進む", "Continue"), closeExpeditionLoadout, "exp-action exp-accent exp-tutorial-glow");
  next.dataset.expCardGuideAction = "";
  focusExpButton(next, true);
  pollExpMenuPads(true);
}

function finishExpCardTownGuide() {
  game.expedition.story.cardGuide.town = "done";
  saveExpRun();
  suppressExpCardGuideAxes();
}

function expCardGuideIsOpen() {
  return game.state === "expeditionLoadout" && (expMenu.town === "cardGuide"
    || (expMenu.store === "cards" && expCardShop?.guidePage != null));
}

function navigateExpCardGuide(command) {
  if (["resume", "close", "back"].includes(command)) return closeExpeditionLoadout();
  if (command === "prev" || command === "next") return;
  const buttons = Array.from(expeditionLoadoutPanel.querySelectorAll("[data-exp-card-guide-action]"));
  const current = document.activeElement;
  if (command === "confirm") {
    const button = buttons.includes(current) || (current === expMenuClose && !expMenuClose.hidden)
      ? current : buttons[0];
    return button?.click();
  }
  const i = buttons.indexOf(current);
  const step = command === "up" || command === "left" ? -1 : 1;
  focusExpButton(buttons[i < 0 ? 0 : (i + step + buttons.length) % buttons.length], true);
}

function resetExpCardShop(owner) {
  const guidePage = game.expedition.story.cardGuide?.shopDone === false ? 0 : null;
  expCardShop = { player: owner.id, slot: 0, set: "basic", selected: null, message: "", controller: expMenu.padOwner, guidePage };
}

function suppressExpCardGuideAxes() {
  for (const pad of getConnectedGamepads()) {
    if (pad.axes.some(value => Math.abs(value) >= .16)) expCardShopSuppressedPads.add(pad.index);
  }
}

function finishExpCardShopGuide() {
  expCardShop.guidePage = null;
  game.expedition.story.cardGuide.shopDone = true;
  saveExpRun();
}

function closeExpCardShop() {
  if (expCardShop?.guidePage != null) finishExpCardShopGuide();
  suppressExpCardGuideAxes();
  expCardShop = null;
  expMenu.store = null;
}

function expCardShopSuppressAxes(pad) {
  if (!expCardShopSuppressedPads.has(pad.index)) return false;
  if (pad.axes.every(value => Math.abs(value) < .16)) expCardShopSuppressedPads.delete(pad.index);
  return expCardShopSuppressedPads.has(pad.index);
}

function selectExpCardSet(setId) {
  if (expCardShop.set === setId) return;
  Object.assign(expCardShop, { set: setId, selected: null, message: "" });
  renderExpCardShop("set-" + setId, true);
}

function expSupplyLossText({kind, before, after, lost}) {
  if (kind === "skill") return expText(
    "スキルストック上限 " + before + " → " + after + "。現在のストックを" + lost + "回分失います。",
    "Skill stock limit " + before + " → " + after + ". Current charges lost: " + lost + ".");
  const name = kind === "heal" ? expText("回復アイテム", "Medkits") : expText("グレネード", "Grenades");
  return name + expText("の所持上限 " + before + "個 → " + after + "個。現在の在庫を" + lost + "個失います。",
    " capacity " + before + " → " + after + ". Items lost from current stock: " + lost + ".");
}

function equipExpCardSelection(id, acceptLoss = false, focused = document.activeElement?.dataset.cardFocus) {
  const shop = expCardShop;
  const issue = expeditionCards.setSlot(shop.player, shop.slot, id, acceptLoss);
  if (issue === "supply-loss") {
    const owner = game.players.find(p => p.id === shop.player);
    const slots = game.expedition.cards.loadouts[shop.player - 1];
    const next = [...slots];
    next[shop.slot] = id;
    shop.pendingSupply = { id, focused, losses: expeditionCards.supplyLosses(slots, next,
      owner.healCharges, owner.expeditionLoadout.grenades, game.expedition.cards, shop.player) };
    return renderExpCardShop();
  }
  shop.message = issue ? expCardIssueLabel(issue)
    : id === null ? expText("装備を解除しました", "Card removed") : expText("装備しました", "Card equipped");
  if (!issue) playSfx("ui");
  renderExpCardShop(focused);
}

function resolveExpCardSupply(confirmed) {
  const pending = expCardShop?.pendingSupply;
  if (!pending) return;
  expCardShop.pendingSupply = null;
  if (confirmed) equipExpCardSelection(pending.id, true, pending.focused);
  else renderExpCardShop(pending.focused);
}

function expCardShopButton(parent, key, label, action, css = "") {
  const el = expButton(parent, label, action, css);
  el.dataset.cardFocus = key;
  return el;
}

function renderExpCardParty(parent, shop) {
  if (game.players.length < 2) return;
  const players = expElement(parent, "div", "exp-card-party");
  for (const p of game.players) {
    expCardShopButton(players, "p" + p.id, "P" + p.id, () => {
      Object.assign(shop, { player: p.id, previewLevel: null, message: "" });
      renderExpCardShop("p" + p.id);
    }).setAttribute("aria-pressed", shop.player === p.id);
  }
}

function leaveExpCardUpgrade() {
  const shop = expCardShop;
  shop.upgrade = false;
  shop.previewLevel = null;
  shop.message = "";
  renderExpCardShop("upgrade");
  expeditionLoadoutPlayers.scrollTop = shop.collectionScroll;
}

function renderExpUpgradeComparison(parent, id, from, to, beforeLabel, afterLabel) {
  const comparison = expElement(parent, "div", "exp-card-comparison");
  function column(level, label) {
    const block = expElement(comparison, "section", "exp-card-detail");
    expElement(block, "strong", "", label + " · Lv." + level);
    expElement(block, "p", "", expCardSummary(expeditionCards.cardDefinitionAtLevel(id, level)));
  }
  column(from, beforeLabel);
  if (from !== to) column(to, afterLabel);
}

function renderExpCardUpgrade(root, footer, shop, state, focusKey) {
  const selected = expeditionCards.cardDefinitionAtLevel(shop.selected, 0);
  const { id, maxLevel } = selected;
  const pending = shop.pendingUpgrade;
  const playerId = pending?.playerId ?? shop.player;
  const purchased = expeditionCards.purchasedLevel(state, id);
  const applied = expeditionCards.appliedLevel(state, playerId, id);
  const equipped = state.loadouts[playerId - 1].includes(id);
  const appliedLabel = equipped ? expText("適用中", "Applied") : expText("適用予定", "Set for equip");
  const money = amount => amount / 100 + " C";
  const backHint = expMenu.device === "gamepad" ? " · " + expBindingLabel(expPad(shop.controller).cancel) : "";

  if (pending) {
    const { quote, level, losses } = pending;
    expElement(root, "h3", "exp-card-upgrade-heading", quote
      ? expText("強化購入の確認", "Confirm upgrade purchase") : expText("段階変更の確認", "Confirm level change"));
    const balance = game.expedition.wallet.hundredths;
    expElement(root, "p", "exp-card-upgrade-status", "P" + playerId + " · " + expText(...selected.name));
    if (quote) {
      expElement(root, "p", "exp-card-upgrade-status", expText("購入済み ", "Purchased ")
        + "Lv." + purchased + " → Lv." + level);
      expElement(root, "p", "exp-card-upgrade-price", expText("支払額 ", "Price ") + money(quote.price)
        + expText(" · 購入後の残高 ", " · Balance after purchase ") + money(balance - quote.price));
    }
    renderExpUpgradeComparison(root, id, applied, level, appliedLabel, expText("変更後", "After change"));
    for (const loss of losses) expElement(root, "p", "exp-card-loss", expSupplyLossText(loss));
    const actions = expElement(footer, "div", "exp-row exp-card-upgrade-actions");
    const cancel = expCardShopButton(actions, "cancel-upgrade", expText("キャンセル", "Cancel") + backHint,
      () => resolveExpCardUpgrade(false, pending));
    expCardShopButton(actions, "confirm-upgrade", quote ? expText("購入する", "Buy") : expText("変更する", "Apply change"),
      () => resolveExpCardUpgrade(true, pending), "exp-action exp-accent");
    root.scrollTop = 0;
    focusExpButton(cancel, true);
    return;
  }

  const header = expElement(root, "div", "exp-row exp-card-header");
  const heading = expElement(header, "div", "exp-card-tile-heading");
  expCardIcon(heading, id);
  expElement(heading, "strong", "", expText(...selected.name) + " · P" + playerId);
  renderExpCardParty(header, shop);
  expElement(root, "p", "exp-card-upgrade-status", expText("購入済み ", "Purchased ") + "Lv." + purchased
    + " · " + appliedLabel + " Lv." + applied + expText(" · 最大 ", " · Max ") + "Lv." + maxLevel
    + expText(" · 残高 ", " · Balance ") + money(game.expedition.wallet.hundredths));
  const level = shop.previewLevel ?? applied;
  const stages = expElement(root, "div", "exp-row exp-card-stages");
  for (let n = 0; n <= maxLevel; n++) {
    const stage = expCardShopButton(stages, "level-" + n, "", () => {
      Object.assign(shop, { previewLevel: n, message: "" });
      renderExpCardShop("level-" + n);
    });
    stage.setAttribute("aria-pressed", n === level);
    stage.dataset.levelStatus = n === applied ? "applied" : n <= purchased ? "purchased" : "locked";
    expElement(stage, "strong", "", "Lv." + n);
    expElement(stage, "small", "", n === applied ? appliedLabel : n <= purchased
      ? expText("購入済み", "Purchased") : expText("未購入", "Unpurchased"));
  }
  renderExpUpgradeComparison(root, id, applied, level, level === applied ? appliedLabel
    : expText("現在", "Current"), expText("プレビュー", "Preview"));
  expElement(root, "p", "exp-card-upgrade-status", expText(...expCardPresentation[id].slice(2)));
  const quote = expeditionCards.quoteUpgrade(playerId, id);
  const change = expeditionCards.previewUpgradeSwitch(playerId, id, level);
  if (quote.level !== undefined) expElement(root, "p", "exp-card-upgrade-price",
    expText("次の強化 ", "Next upgrade ") + "Lv." + quote.level + " · " + money(quote.price));
  if (quote.issue) expElement(root, "p", "exp-card-upgrade-status", expCardIssueLabel(quote.issue));
  if (shop.message) expElement(root, "p", "exp-accent", shop.message).setAttribute("role", "status");

  const actions = expElement(footer, "div", "exp-row exp-card-upgrade-actions");
  if (quote.issue !== "max-level") {
    const buy = expCardShopButton(actions, "buy-level", expText("購入", "Buy") + (quote.level ? " Lv." + quote.level
      + " · " + money(quote.price) : ""),
      () => requestExpCardUpgrade(quote));
    buy.disabled = !!quote.issue;
  }
  const apply = expCardShopButton(actions, "apply-level", expText("適用（無料）", "Apply (free)"), () => requestExpCardUpgrade());
  apply.disabled = applied === level || !!change.issue;
  expCardShopButton(actions, "back-upgrade", expText("カード一覧へ", "Back to collection") + backHint, leaveExpCardUpgrade);
  const focused = [...expeditionLoadoutPanel.querySelectorAll("button[data-card-focus]:enabled")]
    .find(el => el.dataset.cardFocus === focusKey) || stages.querySelector('[aria-pressed="true"]');
  focusExpButton(focused, expMenu.device === "gamepad");
}

function requestExpCardUpgrade(quote) {
  const shop = expCardShop;
  if (!shop?.upgrade || shop.pendingUpgrade) return;
  const { player, selected } = shop;
  const level = quote?.level ?? shop.previewLevel;
  const change = quote ?? expeditionCards.previewUpgradeSwitch(player, selected, level);
  if (change.issue || (quote && (quote.playerId !== player || quote.id !== selected))) return;
  if (quote || change.losses.length) {
    shop.pendingUpgrade = { playerId: player, id: selected, quote, level, losses: change.losses };
    shop.upgradeScroll = expeditionLoadoutPlayers.scrollTop;
    renderExpCardShop();
  } else applyExpCardUpgrade(player, selected, level);
}

function applyExpCardUpgrade(player, id, level, losses) {
  const issue = expeditionCards.switchUpgradeLevel(player, id, level, losses);
  expCardShop.message = issue ? expCardIssueLabel(issue === "upgrade-loss" ? "stale-upgrade" : issue)
    : expText("適用段階を変更しました", "Applied level changed");
  renderExpCardShop("level-" + level);
}

function resolveExpCardUpgrade(confirmed, expected = expCardShop?.pendingUpgrade) {
  const shop = expCardShop;
  const pending = shop?.pendingUpgrade;
  if (!pending || pending !== expected) return;
  shop.pendingUpgrade = null;
  expeditionLoadoutPlayers.scrollTop = shop.upgradeScroll;
  const { playerId, id, quote, level, losses } = pending;
  if (!confirmed) return renderExpCardShop(quote ? "buy-level" : "apply-level");
  if (playerId !== shop.player || id !== shop.selected) return renderExpCardShop();
  if (!quote) return applyExpCardUpgrade(playerId, id, level, losses);
  const purchased = expeditionCards.purchaseUpgrade(quote);
  shop.message = purchased ? expText("強化を購入しました", "Upgrade purchased") : expCardIssueLabel("stale-upgrade");
  if (purchased) {
    shop.previewLevel = level;
    playSfx("ui");
  }
  renderExpCardShop("level-" + level);
}

function renderExpCardShop(focusKey, scrollToTabs = false) {
  const shop = expCardShop;
  if (!shop) return;
  const state = game.expedition.cards;
  const root = expeditionLoadoutPlayers;
  const panel = expeditionLoadoutPanel;
  const previousScroll = root.scrollTop;
  panel.classList.add("card-shop");
  const total = expeditionCards.available(state).length + " / " + expeditionCards.cards.length;
  const unlocked = state.unlockedSets.includes(shop.set);
  const selected = unlocked ? expCardForPlayer(shop.selected, shop.player) : null;
  const upgradeView = !!shop.upgrade && !!selected && shop.guidePage == null;
  panel.querySelector(".exp-title small").textContent = upgradeView ? expText("カードショップ", "CARD SHOP")
    : expText("カードショップ · 解放済み ", "CARD SHOP · Unlocked ") + total;
  panel.querySelector("#expeditionLoadoutTitle").textContent = upgradeView
    ? expText("カード強化", "CARD UPGRADES") : "CARD COLLECTION";
  panel.querySelector(".exp-title").disabled = true;
  renderExpMenuClose();
  const footer = panel.querySelector(".exp-foot");
  footer.replaceChildren();
  root.replaceChildren();
  if (upgradeView) {
    renderExpCardUpgrade(root, footer, shop, state, focusKey);
    return;
  }
  const button = expCardShopButton;
  if (shop.pendingSupply) {
    const preview = expElement(root, "section", "exp-card-detail");
    expElement(preview, "strong", "", expText("消耗品を失います。変更しますか？", "This change removes supplies. Continue?"));
    for (const loss of shop.pendingSupply.losses) expElement(preview, "p", "", expSupplyLossText(loss));
    const row = expElement(root, "div", "exp-row exp-card-actions");
    const cancel = button(row, "cancel-loss", expText("キャンセル", "Cancel"), () => resolveExpCardSupply(false));
    button(row, "confirm-loss", expText("変更する", "Apply change"), () => resolveExpCardSupply(true));
    focusExpButton(cancel, true);
    return;
  }
  const slots = state.loadouts[shop.player - 1];
  const header = expElement(root, "div", "exp-row exp-card-header");
  expElement(header, "small", "exp-card-flag", expText("装備・解除は無料", "Free to equip and unequip"));
  renderExpCardParty(header, shop);
  const slotRow = expElement(root, "div", "exp-row exp-card-slots");
  slots.forEach((id, i) => {
    const slot = button(slotRow, "slot-" + i, "", () => {
      Object.assign(shop, { slot: i, message: "" });
      renderExpCardShop("slot-" + i);
    }, "exp-card-slot");
    slot.setAttribute("aria-pressed", shop.slot === i);
    renderExpCardSlot(slot, id, i, shop.player);
  });
  const tabs = expElement(root, "div", "exp-row exp-card-tabs");
  for (const setId of expeditionCards.sets) {
    const locked = !state.unlockedSets.includes(setId);
    button(tabs, "set-" + setId, (locked ? "🔒 " : "") + expCardSetNames[setId],
      () => selectExpCardSet(setId)).setAttribute("aria-pressed", shop.set === setId);
  }
  const members = expeditionCards.cards.filter(card => card.setId === shop.set);
  if (!unlocked) expElement(root, "p", "exp-card-hint",
    expText(expCardSetNames[shop.set] + " を撃破すると解放", "Defeat " + expCardSetNames[shop.set] + " to unlock this set"));
  const body = expElement(root, "div", "exp-card-body");
  const grid = expElement(body, "div", "exp-card-grid");
  for (const card of members) {
    if (!unlocked) {
      const locked = expElement(grid, "div", "exp-card-locked");
      expCardIcon(locked, null);
      expElement(locked, "span", "", expText("未解放", "Locked"));
      continue;
    }
    const tile = button(grid, card.id, "", () => {
      Object.assign(shop, { selected: card.id, message: "" });
      renderExpCardShop(card.id);
    }, "exp-card-tile");
    tile.setAttribute("aria-pressed", shop.selected === card.id);
    const heading = expElement(tile, "span", "exp-card-tile-heading");
    expCardIcon(heading, card.id);
    const labels = expElement(heading, "span", "");
    const applied = expCardForPlayer(card.id, shop.player);
    expElement(labels, "strong", "", expText(...card.name));
    const category = expCardPresentation[card.id][0];
    const categoryLabel = expElement(labels, "small", "exp-card-category", expText(...expCardCategories[category]));
    categoryLabel.style.color = expCardColors[category];
    expElement(tile, "span", "exp-card-short", expCardSummary(applied));
    const issue = expeditionCards.slotIssue(state, shop.player, shop.slot, card.id);
    const equipped = slots.indexOf(card.id);
    const purchased = expeditionCards.purchasedLevel(state, card.id);
    expElement(tile, "small", "exp-card-level", expText("購入済 ", "Owned ") + "Lv." + purchased
      + (purchased === card.maxLevel ? expText(" · 最大", " · MAX") : "")
      + (equipped >= 0 ? expText(" · 適用 ", " · Applied ") + "Lv." + applied.level : ""));
    expElement(tile, "small", "exp-card-flag", equipped >= 0
      ? expText("装備中 · 枠 ", "Equipped · Slot ") + (equipped + 1) + (issue ? " · " + expCardIssueLabel(issue) : "")
      : expCardIssueLabel(issue));
  }
  const detail = expElement(body, "section", "exp-card-detail");
  if (selected) {
    expElement(detail, "strong", "", expText(...selected.name) + expCardLevelLabel(selected));
    expElement(detail, "p", "", expCardSummary(selected));
    expElement(detail, "p", "", expText(...expCardPresentation[selected.id].slice(2)));
    if (selected.projectile) {
      const compatible = EXPEDITION_WEAPON_IDS.filter(id => expeditionCards.projectileAllowed(selected.id, id));
      const excluded = EXPEDITION_WEAPON_IDS.filter(id => !compatible.includes(id)).map(id => t(EXPEDITION_WEAPONS[id].nameKey));
      if (selected.id === "homing") {
        expElement(detail, "p", "", expText("剣を除く全銃に対応。", "Works with all firearms. Excludes the Sword."));
      } else if (excluded.length) {
        expElement(detail, "p", "", expText("対象外 · ", "Excludes · ") + excluded.join(" / "));
      }
    }
  } else {
    expElement(detail, "p", "", expText("装備枠を指定し、カードを選択してください。", "Choose an equipment slot and a card."));
  }
  const owner = game.players.find(p => p.id === shop.player);
  const issue = owner?.dead ? "shop-required" : selected && expeditionCards.slotIssue(state, shop.player, shop.slot, selected.id);
  if (issue) expElement(detail, "p", "exp-card-flag", expCardIssueLabel(issue));
  if (shop.message) expElement(detail, "p", "exp-accent", shop.message).setAttribute("role", "status");
  const actions = expElement(footer, "div", "exp-row exp-card-actions exp-card-collection-actions");
  const equip = button(actions, "equip", expText("装備する", "Equip"), () => equipExpCardSelection(selected.id));
  equip.disabled = !selected || !!issue || slots[shop.slot] === selected.id;
  button(actions, "remove", expText("装備解除", "Unequip"), () => equipExpCardSelection(null)).disabled
    = !slots[shop.slot] || !!owner?.dead;
  button(actions, "upgrade", expText("強化・段階", "Upgrades"), () => {
    Object.assign(shop, { upgrade: true, previewLevel: null, collectionScroll: root.scrollTop, message: "" });
    root.scrollTop = 0;
    renderExpCardShop();
  }).disabled = !selected;
  button(actions, "close", expText("閉じる", "Close"), closeExpeditionLoadout);
  if (shop.guidePage != null) {
    for (const region of [header, slotRow, tabs, body]) region.inert = true;
    actions.remove();
    renderExpCardShopGuide(footer, [slotRow, grid, equip][shop.guidePage]);
    return;
  }
  const kb = expKeys(expMenu.keyboardOwner), pad = expPad(shop.controller);
  const keysFor = (bindings, ...ids) => ids.map(id => expBindingLabel(bindings[id])).join("/");
  const hint = expText("セット ", "Sets ") + keysFor(kb, "prevPage", "nextPage") + " · " + keysFor(pad, "prevPage", "nextPage")
    + expText("　決定 ", " · Confirm ") + keysFor(kb, "confirm") + "/" + keysFor(pad, "confirm")
    + expText("　戻る ", " · Back ") + keysFor(kb, "pause") + "/" + keysFor(pad, "cancel");
  expElement(footer, "small", "exp-card-guide", hint + expText(
    "　対象変更と装備解除は画面のボタンを選択", " · Select the on-screen player and Unequip buttons"));
  expElement(footer, "small", "exp-card-guide", expText("選択移動 ", "Move selection ") +
    keysFor(kb, "menuUp", "menuDown", "shopLeft", "shopRight") + " · "
    + keysFor(pad, "menuUp", "menuDown", "shopLeft", "shopRight") + expText(" または左スティック", " or left stick"));
  root.scrollTop = previousScroll;
  const focused = [...panel.querySelectorAll("button[data-card-focus]:enabled")].find(el => el.dataset.cardFocus === focusKey)
    || slotRow.querySelector('[aria-pressed="true"]');
  if (scrollToTabs) tabs.scrollIntoView({block:"start"});
  focusExpButton(focused, expMenu.device === "gamepad");
}

function renderExpCardShopGuide(footer, highlight) {
  const page = expCardShop.guidePage;
  const [jaTitle, enTitle, jaCopy, enCopy] = expCardShopLessons[page];
  highlight.classList.add("exp-card-guide-highlight", "exp-tutorial-glow");
  const guide = expElement(footer, "section", "exp-card-walkthrough");
  const copy = expElement(guide, "div", "exp-tutorial-copy");
  expElement(copy, "strong", "", (page + 1) + " / " + expCardShopLessons.length + " · " + expText(jaTitle, enTitle));
  expElement(copy, "p", "", expText(jaCopy, enCopy)).setAttribute("aria-live", "polite");
  const controls = expElement(guide, "div", "exp-card-guide-controls");
  const last = page === expCardShopLessons.length - 1;
  if (last) controls.append(highlight);
  const finish = () => {
    finishExpCardShopGuide();
    resetExpInput();
    pollExpMenuPads(true);
    expeditionLoadoutPlayers.scrollTop = 0;
    renderExpCardShop();
  };
  const change = delta => {
    expCardShop.guidePage += delta;
    renderExpCardShop();
  };
  const action = (label, fn, css = "") => {
    const el = expButton(controls, label, fn, css);
    el.dataset.expCardGuideAction = "";
    return el;
  };
  if (page) action(expText("前へ", "Previous"), () => change(-1));
  const next = action(last ? expText("カードショップへ", "Open collection") : expText("次へ", "Next"),
    last ? finish : () => change(1), "exp-action exp-accent exp-tutorial-glow");
  action(expText("説明をスキップ", "Skip guide"), finish);
  expeditionLoadoutPlayers.scrollTop = 0;
  if (page === 1) highlight.scrollIntoView({block:"start"});
  if (page === 0) highlight.scrollIntoView({block:"nearest"});
  focusExpButton(next, true);
}

function renderExpCardSlot(parent, id, index, playerId) {
  const heading = expElement(parent, "span", "exp-card-tile-heading");
  if (id) expCardIcon(heading, id);
  const text = expElement(heading, "span", "");
  expElement(text, "small", "exp-card-flag", expText("枠 ", "Slot ") + (index + 1));
  const card = expCardForPlayer(id, playerId);
  expElement(text, "strong", "", card ? expText(...card.name) + expCardLevelLabel(card) : expText("未装備", "Empty"));
  if (card) expElement(parent, "span", "exp-card-short", expCardSummary(card));
}

function renderEquippedExpCards(root, player) {
  const state = game.expedition.cards;
  if (!state) return;
  const row = expElement(root, "div", "exp-row exp-card-read-toggle");
  const preview = expElement(root, "div", "exp-card-slots exp-card-read");
  preview.hidden = true;
  const slots = state.loadouts[player.id - 1];
  const label = expText("カード装備", "Equipped cards") + " · " + slots.filter(Boolean).length + "/2";
  const toggle = expButton(row, label, () => {
    preview.hidden = !preview.hidden;
    toggle.setAttribute("aria-expanded", !preview.hidden);
  }, "exp-nav");
  toggle.setAttribute("aria-expanded", "false");
  slots.forEach((id, i) => renderExpCardSlot(expElement(preview, "div", "exp-card-slot"), id, i, player.id));
  expElement(preview, "p", "exp-card-hint", expText("変更は中央街のカードショップで行えます。", "Change cards at the Card Shop in the central hub."));
}

function navigateExpCardShop(command) {
  const shop = expCardShop;
  if (!shop) return;
  if (shop.pendingUpgrade) {
    if (["resume", "close", "back"].includes(command)) return resolveExpCardUpgrade(false);
    if (command === "prev" || command === "next") return;
  } else if (shop.upgrade) {
    if (["close", "back"].includes(command)) return leaveExpCardUpgrade();
    if (command === "prev" || command === "next") return;
  }
  if (shop.pendingSupply) {
    if (["resume", "close", "back"].includes(command)) return resolveExpCardSupply(false);
    if (command === "prev" || command === "next") return;
  }
  if (!shop.pendingUpgrade && (command === "resume" || command === "close" || command === "back")) return closeExpeditionLoadout();
  if (command === "prev" || command === "next") {
    const sets = expeditionCards.sets;
    const index = (sets.indexOf(shop.set) + (command === "prev" ? -1 : 1) + sets.length) % sets.length;
    return selectExpCardSet(sets[index]);
  }
  const current = document.activeElement;
  if (command === "confirm") {
    if (current?.classList.contains("exp-card-tile") && current.dataset.cardFocus === shop.selected) {
      expeditionLoadoutPanel.querySelector('button[data-card-focus="equip"]:enabled')?.click();
    } else if (expeditionLoadoutPanel.contains(current)) current?.click();
    return;
  }
  const grid = [...expeditionLoadoutPlayers.querySelectorAll(".exp-card-tile")];
  const columnCount = grid.length ? getComputedStyle(grid[0].parentElement).gridTemplateColumns.split(" ").length : 1;
  const rows = [];
  for (const node of expeditionLoadoutPanel.querySelectorAll(".exp-row, .exp-card-grid")) {
    const buttons = [...node.querySelectorAll("button[data-card-focus]:enabled")];
    const stride = node.classList.contains("exp-card-grid") ? columnCount : buttons.length;
    if (!stride) continue;
    for (let i = 0; i < buttons.length; i += stride) rows.push(buttons.slice(i, i + stride));
  }
  if (!rows.length) return;
  const y = rows.findIndex(row => row.includes(current));
  if (y < 0) return focusExpButton(rows[0][0], true);
  const row = rows[y], x = row.indexOf(current);
  const delta = command === "up" || command === "left" ? -1 : 1;
  if (command === "left" || command === "right") return focusExpButton(row[(x + delta + row.length) % row.length], true);
  const next = rows[(y + delta + rows.length) % rows.length];
  focusExpButton(next[Math.min(x, next.length - 1)], true);
}

const expCardNotice = document.querySelector("#expCardSetNotice");
function queueExpCardSetNotice(bossId) {
  const setId = expCardBossSets[bossId];
  if (setId) (game.expedition.cardSetNotices ??= []).push({ setId, remaining: 3, started: false });
}

function updateExpCardSetNotice(dt) {
  const state = game.expedition;
  const queue = state?.cardSetNotices;
  if (game.mode !== "expedition" || game.state !== "playing" || state?.race || state?.victory || !queue?.length
    || document.querySelector("#achievementToast.is-visible")) {
    expCardNotice.hidden = true;
    return;
  }
  const entry = queue[0];
  if (!entry.started) {
    const count = expeditionCards.cards.filter(card => card.setId === entry.setId).length;
    expCardNotice.replaceChildren();
    expElement(expCardNotice, "small", "", expText("カードセット解放", "CARD SET UNLOCKED"));
    expElement(expCardNotice, "strong", "", expCardSetNames[entry.setId]);
    expElement(expCardNotice, "span", "", expText(`新しいカード${count}枚が解放されました`, `${count} new cards unlocked`));
    entry.started = true;
    playSfx("ui");
  }
  expCardNotice.hidden = false;
  entry.remaining -= dt;
  if (entry.remaining <= 0) {
    queue.shift();
    expCardNotice.hidden = true;
  }
}
