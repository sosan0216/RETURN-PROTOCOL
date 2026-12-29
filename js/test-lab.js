"use strict";

// The lab owns only session settings and measurement. Combat runs through EXPEDITION.
const expTestLab = (() => {
  const title = document.querySelector("#expTestLabOpen");
  const panel = document.querySelector("#expTestLab");
  const hud = document.querySelector("#expTestLabHud");
  const bossIds = Object.keys(OUTROS);
  const enemyIds = Object.keys(EXP_REWARDS);
  const allCards = [...expeditionCards.sets];
  const assistNames = {
    invincible: ["無敵", "Invincible"], healing: ["回復無限", "Unlimited medkits"],
    grenades: ["グレネード無限", "Unlimited grenades"], reload: ["リロード不要", "No reload"],
    cooldown: ["スキルCTなし", "No skill cooldown"]
  };
  const fields = {
    open: { names: ["開けた部屋", "Open arena"], walls: [], y: 690, mapIndex: 0 },
    cover: { names: ["遮蔽物のある部屋", "Cover arena"], walls: [
      {x:530,y:390,w:35,h:200}, {x:975,y:390,w:35,h:200},
      {x:710,y:270,w:180,h:35}, {x:350,y:630,w:150,h:32}, {x:1100,y:630,w:150,h:32}
    ], y: 690, mapIndex: 1 },
    boss: { names: ["ボス戦用の部屋", "Boss arena"], walls: [
      {x:352,y:430,w:46,h:155}, {x:1202,y:430,w:46,h:155}
    ], y: 735, mapIndex: 2 }
  };
  const makePlayer = () => ({ weapons: ["pistol", null], level: 1, skill: "dodge", skills: {},
    hp: null, heal: 2, grenades: 2 });
  let settings = {
    partySize: 1, devices: ["keyboard", "keyboard"],
    field: "open", encounter: "dummy", enemies: ["runner", "shooter"], count: 1, hp: 1000,
    difficulty: 1, base: "normal", loop: 0, order: 0, assists: {},
    cards: expeditionCards.restore({ cards: { cycleScoped: true, unlockedSets: allCards } }),
    players: [makePlayer(), makePlayer()], upgrades: {}
  };
  let playerIndex = 0, upgradeWeapon = "pistol", upgradeCard = "berserker";
  let section = "combat", padInput = new Set(), pendingSupply = null;
  const session = () => game.expedition?.lab;
  const tracked = () => game.state === "playing" ? session() : null;
  const modName = id => expText(...EXP_MODS[id].name);
  const weaponName = id => id ? t(EXPEDITION_WEAPONS[id].nameKey) : expText("未装備", "Empty");
  const enemyName = id => expText(ENEMY_ARCHETYPES[id].name, CODEX_TACTICS[id][0]);
  const message = pair => expText(...pair);

  function emptyMetrics() {
    return { seconds: 0, fps: 0, objects: 0, peak: 0, players: {}, seenParries: new WeakSet() };
  }

  function row(m, id) {
    return m.players[id ?? "unassigned"] ??= { damage: 0, maxHit: 0, normal: 0, card: 0, grenade: 0,
      parryDamage: 0, unclassified: 0, taken: 0, healed: 0, kills: 0, parries: 0, activations: {} };
  }

  function snapshot() {
    const config = copyKeyBindings(settings);
    const state = createExpeditionState();
    startAtHome(state);
    state.currentRoomId = "test-lab";
    state.entryId = "arena";
    state.roomStates["test-lab"] = { visited: false, cleared: false };
    state.story.cardGuide = { town: "off", shopDone: true };
    state.story.firstTrip = "done";
    state.story.achievementIneligible = true;
    state.ownedWeapons = [...EXPEDITION_WEAPON_IDS];
    state.weaponUpgrades = config.upgrades;
    state.cards = config.cards;
    state.grenadesUnlocked = true;
    state.run = { base: config.base, loop: config.loop, deaths: 0 };
    for (const route of EXP_REGIONS) state.routeTiers[route] = EXP_ROUTE_TIERS[config.order];
    const count = config.partySize;
    state.initialCount = count;
    const players = config.players.slice(0, count).map((p, i) => {
      const progress = createExpProgress();
      Object.assign(progress, { level: p.level, unlocked: Object.keys(EXP_ACTIVES), equipped: p.skill });
      Object.assign(progress.skills, p.skills);
      const ammo = {};
      for (const id of EXPEDITION_WEAPON_IDS) {
        const capacity = expeditionWeapon({ expeditionProgress: progress }, id, state.weaponUpgrades).magazine;
        if (capacity !== null) ammo[id] = capacity;
      }
      return { id: i + 1, name: "P" + (i + 1), progress, hp: p.hp ?? undefined, healCharges: p.heal,
        loadout: { slots: p.weapons, activeSlot: 0, ammo, grenades: p.grenades } };
    });
    const field = fields[config.field];
    const lab = { settings: config, metrics: emptyMetrics(), result: "",
      room: { id: "test-lab", nameKey: "EXPEDITION TEST LAB", kind: "lab", mapIndex: field.mapIndex,
        entries: { arena: {x:800,y:field.y} }, exits: {}, labWalls: field.walls } };
    return { saved: { shared: Object.fromEntries(expSharedFields.map(k => [k, state[k]])), players, count }, lab };
  }

  function spawn(lab) {
    const { encounter, enemies, difficulty, count, hp } = lab.settings;
    if (encounter === "tutorial") spawnWarden();
    else if (bossIds.includes(encounter)) spawnRegionBoss({ route: encounter });
    else {
      const kinds = encounter === "mixed" ? enemies : [encounter === "dummy" ? "runner" : encounter];
      const total = encounter === "dummy" ? count : expeditionScaledEnemyCount(count);
      const placed = [];
      for (let i = 0; i < total; i++) {
        const type = kinds[i % kinds.length];
        const point = expeditionEnemyPosition(i, ENEMY_ARCHETYPES[type].radius, placed);
        if (!point) break;
        const enemy = createWaveEnemy(type, point.x, point.y, difficulty, 1 + difficulty * 3, true);
        if (enemy.splitRemaining != null) enemy.expDifficulty = difficulty;
        if (encounter === "dummy") Object.assign(enemy, { labDummy: true, hp, maxHp: hp, speed: 0 });
        placed.push({ ...point, radius: enemy.radius });
        game.enemies.push(enemy);
      }
    }
    game.expedition.combatLocked = game.enemies.length > 0;
    lab.spawned = game.enemies.length;
    for (const p of game.players) {
      row(lab.metrics, p.id);
      fillSkill(p);
    }
  }

  function fillSkill(player) {
    const dual = expeditionCards.equippedCardDefinition(player, "dual-skill");
    if (dual) expeditionCards.restoreSkillCharge(player, { stock: dual.skill.capacity, remaining: 0, total: expSkillCooldown(player) });
  }

  function resetPlayers() {
    const s = game.expedition;
    const defaults = s.lab.settings.players;
    const previous = game.players;
    game.players = previous.map(old => {
      const p = createPlayer(old.id, old.x, old.y, old.controlType, old.gamepadSlot);
      const config = defaults[p.id - 1];
      p.expName = old.expName;
      p.expeditionProgress = old.expeditionProgress;
      p.activeSkill = p.expeditionProgress.equipped;
      p.expeditionLoadout.owned = s.ownedWeapons;
      p.expeditionLoadout.slots = [...config.weapons];
      p.expeditionLoadout.activeSlot = config.weapons[0] ? 0 : 1;
      p.healCharges = config.heal;
      p.expeditionLoadout.grenades = config.grenades;
      p.maxHp = expeditionCards.maxHp(p);
      p.hp = Math.min(config.hp ?? p.maxHp, p.maxHp);
      p.expLevelFlash = 0;
      return p;
    });
    for (const p of game.players) fillSkill(p);
    for (const p of game.players) expeditionCards.clampPlayerSupplies(p);
    game.bullets = [];
    game.beams = [];
    game.particles = [];
    Object.assign(s, { grenades: [], meleeEffects: [], parryShockwaves: [], parryShockwaveReadyAt:[0,0] });
    if (s.lab.result === "defeat" && game.enemies.some(e => e.hp > 0)) s.lab.result = "";
    render();
  }

  function start(config) {
    if (!EXP_DEV || (!session() && game.state !== "menu")) return;
    if (config) settings = copyKeyBindings(config);
    const { saved, lab } = snapshot();
    panel.close();
    startGame(saved, null, lab);
    resetExpInput();
    blockHeldPads();
    paint();
  }

  function blockHeldPads() {
    expMenu.held.clear();
    for (const pad of getConnectedGamepads()) pad.buttons.forEach((b, i) => {
      if (b.pressed || b.value > .2) expMenu.held.add(pad.index + "-" + i);
    });
  }

  function open(result = "") {
    if (!EXP_DEV || (!session() && game.state !== "menu")) return;
    if (session()) {
      if (result) session().result = result;
      resetExpInput();
      game.state = "expeditionLab";
      updateMobileTouchUI();
    } else {
      settings.partySize = Number(playerCountSelect.value);
      settings.devices = [control1Select.value, control2Select.value];
    }
    section = session() && result ? "results" : "combat";
    render();
    if (!panel.open) panel.showModal();
    poll(true);
    paint();
  }

  function close() {
    if (pendingSupply) {
      pendingSupply = null;
      render();
      return;
    }
    panel.close();
    if (!session()) return;
    if (session().result) returnToMenu();
    else {
      resetExpInput();
      blockHeldPads();
      game.state = "playing";
      updateMobileTouchUI();
    }
    paint();
  }

  function resetStats() {
    if (!session()) return;
    const seen = session().metrics.seenParries;
    session().metrics = emptyMetrics();
    session().metrics.seenParries = seen;
    for (const p of game.players) row(session().metrics, p.id);
    render();
    paint();
  }

  function clearEnemies() {
    game.enemies = [];
    game.bullets = [];
    game.beams = [];
    game.particles = [];
    Object.assign(game.expedition, { grenades: [], meleeEffects: [], parryShockwaves: [], combatLocked: false });
    session().metrics.objects = 0;
    session().result = "cleared";
    open("cleared");
  }

  function tick(dt) {
    const lab = tracked();
    if (!lab) return;
    lab.metrics.seconds += dt;
  }

  function finishFrame(ms) {
    const lab = session();
    if (!lab) return;
    const m = lab.metrics, s = game.expedition;
    if (game.state === "playing") {
      if (ms > 0) {
        const fps = 1000 / ms;
        m.fps = m.fps ? m.fps * .85 + fps * .15 : fps;
      }
      m.objects = game.bullets.length + game.beams.length + s.grenades.length + s.meleeEffects.length + s.parryShockwaves.length;
      for (const p of game.players) {
        const actors = expeditionCards.passiveActors(p);
        m.objects += Number(!!actors?.drone) + (actors?.orbitals?.length ?? 0) + (expeditionCards.echoActors(p)?.length ?? 0);
      }
      m.peak = Math.max(m.peak, m.objects);
      if (!game.enemies.some(e => e.hp > 0)) open("victory");
    } else if (game.state === "lost") open("defeat");
    paint();
  }

  function damage(amount, source, ownerId, killed, category) {
    const lab = tracked();
    if (!lab || amount <= 0) return;
    const id = ownerId ?? source?.ownerPlayerId ?? game.players.find(p => p === source)?.id;
    const m = row(lab.metrics, id);
    let kind = category ?? source?.labDamage;
    if (!kind) {
      if (source?.parryBurst || source?.echoOwner || source?.droneOwner || source?.cardShot?.returning) kind = "card";
      else if (source?.reflected) kind = "parryDamage";
      else if (game.players.includes(source) || source?.owner === "player") kind = "normal";
      else kind = "unclassified";
    }
    m.damage += amount;
    m[kind] += amount;
    m.maxHit = Math.max(m.maxHit, amount);
    if (killed) m.kills++;
  }

  function health(player, kind, amount) {
    const lab = tracked();
    if (lab && amount > 0) row(lab.metrics, player.id)[kind] += amount;
  }

  function parry(player, projectile) {
    const lab = tracked();
    if (!lab || (projectile && lab.metrics.seenParries.has(projectile))) return;
    if (projectile) lab.metrics.seenParries.add(projectile);
    row(lab.metrics, player.id).parries++;
  }

  function activate(player, id) {
    const lab = tracked();
    if (!lab) return;
    const activations = row(lab.metrics, player.id).activations;
    activations[id] = (activations[id] || 0) + 1;
  }

  function select(parent, label, options, value, apply, rerender = false) {
    const field = expElement(parent, "label", "exp-lab-field");
    expElement(field, "span", "", label);
    const input = expElement(field, "select", "");
    for (const [id, name] of options) input.add(new Option(name, id));
    input.value = value ?? "";
    input.onchange = () => {
      apply(input.value);
      if (rerender) {
        const index = Array.from(panel.querySelectorAll("select")).indexOf(input);
        const scroll = panel.querySelector(".exp-lab-body").scrollTop;
        render();
        panel.querySelector(".exp-lab-body").scrollTop = scroll;
        panel.querySelectorAll("select")[index]?.focus({preventScroll:true});
      }
    };
    return input;
  }

  function numeric(parent, label, value, min, max, apply, step = 1, optional = false) {
    const field = expElement(parent, "label", "exp-lab-field");
    expElement(field, "span", "", label);
    const input = expElement(field, "input", "");
    Object.assign(input, { type: "number", min, max, value: value ?? "", step });
    input.onchange = () => {
      const result = input.value === "" && optional ? null : clamp(
        Number.isFinite(input.valueAsNumber) ? (step === 1 ? Math.round(input.valueAsNumber) : input.valueAsNumber) : min, min, max);
      input.value = result ?? "";
      apply(result);
    };
    return input;
  }

  const numberOptions = (min, max) => Array.from({length:max-min+1}, (_, i) => [i+min,i+min]);

  function renderCombat(body) {
    const grid = expElement(body, "div", "exp-lab-grid");
    select(grid, expText("プレイ人数", "Players"), [[1,"1P"],[2,"2P"]], settings.partySize,
      value => {
        settings.partySize = Number(value);
        if (settings.partySize === 2 && settings.devices.every(id => id === "touch")) settings.devices[1] = "keyboard";
      }, true);
    for (let i = 0; i < settings.partySize; i++) {
      const devices = ["keyboard","gamepad","touch"].filter(id =>
        id !== "touch" || settings.partySize === 1 || settings.devices[1-i] !== "touch");
      select(grid, "P"+(i+1)+" · "+expText("入力", "Input"), devices.map(id => [id,expDeviceName(id)]),
        settings.devices[i], value => { settings.devices[i] = value; }, true);
    }
    select(grid, expText("フィールド", "Arena"), Object.entries(fields).map(([id, field]) => [id, message(field.names)]),
      settings.field, value => { settings.field = value; });
    select(grid, expText("敵編成", "Encounter"), [["dummy", expText("固定標的", "Fixed targets")],
      ["mixed", expText("複数種類の通常敵", "Mixed enemies")], ...enemyIds.map(id => [id, enemyName(id)]),
      ...bossIds.map(id => [id, OUTROS[id][0]])],
      settings.encounter, value => { settings.encounter = value; }, true);
    if (!bossIds.includes(settings.encounter)) {
      numeric(grid, expText("基準出現数", "Base enemy count"), settings.count, 1, 40, value => { settings.count = value; });
      select(grid, expText("難易度段階", "Encounter tier"), numberOptions(1,7), settings.difficulty,
        value => { settings.difficulty = Number(value); });
    }
    if (settings.encounter === "mixed") {
      expElement(body, "h3", "", expText("出現させる敵（複数選択）", "Include enemies"));
      const list = expElement(body, "div", "exp-lab-checks");
      for (const id of enemyIds) check(list, enemyName(id), settings.enemies.includes(id), button => {
        const enabled = button.getAttribute("aria-pressed") === "true";
        if (enabled && settings.enemies.length === 1) return;
        settings.enemies = enabled ? settings.enemies.filter(type => type !== id) : [...settings.enemies,id];
        button.setAttribute("aria-pressed", !enabled);
      });
    }
    if (settings.encounter === "dummy") numeric(grid, expText("標的のHP", "Target HP"), settings.hp,
      .01, 1e9, value => { settings.hp = value; }, .01);
    select(grid, expText("難易度", "Difficulty"), [["normal","NORMAL"],["hard","HARD"]], settings.base, value => { settings.base = value; });
    select(grid, "NG+", numberOptions(0,7), settings.loop, value => { settings.loop = Number(value); });
    if (EXP_REGIONS.includes(settings.encounter)) select(grid, expText("方面ボスの攻略順", "Regional boss order"),
      [[0,"1"],[1,"2"],[2,"3"]], settings.order, value => { settings.order = Number(value); });
    expElement(body, "h3", "", expText("検証用の補助", "Test assists"));
    const assists = expElement(body, "div", "exp-lab-checks");
    for (const [key,names] of Object.entries(assistNames)) check(assists, message(names), !!settings.assists[key], button => {
      settings.assists[key] = !settings.assists[key];
      button.setAttribute("aria-pressed", settings.assists[key]);
    });
  }

  function check(parent, label, selected, fn) {
    const button = expButton(parent, label, () => fn(button), "");
    button.setAttribute("aria-pressed", selected);
  }

  function renderPlayer(body) {
    const p = settings.players[playerIndex];
    const slots = settings.cards.loadouts[playerIndex];
    const party = expElement(body, "div", "exp-lab-checks");
    const count = settings.partySize;
    for (let i = 0; i < count; i++) check(party, "P"+(i+1), i === playerIndex, () => { playerIndex = i; render(); });
    const grid = expElement(body, "div", "exp-lab-grid");
    for (let i = 0; i < 2; i++) {
      select(grid, expText("武器 ", "Weapon ") + (i+1), [["",weaponName(null)], ...EXPEDITION_WEAPON_IDS.map(id => [id,weaponName(id)])],
        p.weapons[i], value => { p.weapons[i] = value || null; });
      const options = [["",weaponName(null)], ...expeditionCards.cards.map(card => [card.id,message(card.name)])];
      const choice = select(grid, expText("カード枠 ", "Card slot ") + (i+1), options,
        slots[i], value => {
          const id = value || null;
          if (expeditionCards.slotIssue(settings.cards, playerIndex + 1, i, id)) return;
          const next = [...slots];
          next[i] = id;
          const losses = expeditionCards.supplyLosses(slots, next, p.heal, p.grenades, settings.cards, playerIndex + 1);
          const apply = () => {
            slots[i] = id;
            const stock = expeditionCards.limitedSupplies(next, p.heal, p.grenades, settings.cards, playerIndex + 1);
            Object.assign(p, stock);
          };
          if (losses.length) pendingSupply = { losses, apply };
          else apply();
        }, true);
      for (const opt of choice.options) {
        if (!opt.value) continue;
        const issue = expeditionCards.slotIssue(settings.cards, playerIndex + 1, i, opt.value);
        if (issue) { opt.disabled = true; opt.textContent += " · " + expCardIssueLabel(issue); }
      }
    }
    numeric(grid, expText("レベル", "Level"), p.level, 1, 999, v => { p.level = v; });
    numeric(grid, expText("現在HP（空欄で最大）", "Current HP (blank = full)"), p.hp, .01, 999,
      v => { p.hp = v; }, .01, true);
    for (const [kind, key, name] of [["heal", "heal", expText("回復アイテム", "Medkits")],
      ["grenade", "grenades", expText("グレネード", "Grenades")]]) {
      const limit = expeditionCards.supplyCapacityForSlots(slots, kind, settings.cards, playerIndex + 1);
      const input = numeric(grid, name, p[key], 0, limit, value => { p[key] = value; });
      expElement(input.parentElement, "small", "", expText("所持上限 ", "Carry limit ") + limit);
    }
    select(grid, expText("アクティブスキル", "Active skill"), [["",weaponName(null)],
      ...Object.entries(EXP_ACTIVES).map(([id,skill]) => [id,message(skill.name)])],
      p.skill, value => { p.skill = value || null; });
    for (const [id,skill] of Object.entries(EXP_SKILLS)) select(grid, message(skill.name),
      numberOptions(0,skill.max), p.skills[id] ?? 0, value => { p.skills[id] = Number(value); });
  }

  function renderUpgrades(body) {
    const grid = expElement(body, "div", "exp-lab-grid");
    select(grid, expText("強化対象（P1・P2共通）", "Upgrade weapon (shared)"),
      EXPEDITION_WEAPON_IDS.map(id => [id,weaponName(id)]), upgradeWeapon, value => { upgradeWeapon = value; }, true);
    const upgrades = settings.upgrades[upgradeWeapon] ??= {};
    for (const [id,prices] of Object.entries(EXP_MOD_PRICES[upgradeWeapon]))
      select(grid, modName(id), numberOptions(0,prices.length), upgrades[id] ?? 0, value => { upgrades[id] = Number(value); });
  }

  function renderCardUpgrades(body) {
    const grid = expElement(body, "div", "exp-lab-grid");
    const cards = settings.cards;
    const card = expeditionCards.cardDefinitionAtLevel(upgradeCard, 0);
    const purchased = expeditionCards.purchasedLevel(cards, card.id);
    const levels = max => numberOptions(0, max).map(([id]) => [id, "Lv." + id]);
    select(grid, expText("カード", "Card"), expeditionCards.cards.map(entry => [entry.id, message(entry.name)]),
      card.id, id => { upgradeCard = id; }, true);
    select(grid, expText("購入済み段階（共有）", "Purchased level (shared)"), levels(card.maxLevel), purchased,
      value => expeditionCards.setLabPurchasedLevel(cards, card.id, Number(value)), true);
    for (const id of [1, 2]) {
      select(grid, "P" + id + expText("の適用段階", " applied level"), levels(purchased),
        expeditionCards.appliedLevel(cards, id, card.id),
        value => expeditionCards.setLabAppliedLevel(cards, id, card.id, Number(value)), true);
    }
    if (card.level === undefined) {
      expElement(body, "p", "", expText("このカードは段階を記録できます。戦闘性能は変わりません。",
        "Levels can be recorded for this card. They currently have no effect on combat."));
      return;
    }
    for (let level = 0; level <= card.maxLevel; level++) {
      const definition = expeditionCards.cardDefinitionAtLevel(card.id, level);
      const applied = [1, 2].filter(id => expeditionCards.appliedLevel(cards, id, card.id) === level)
        .map(id => "P" + id).join(" / ");
      expElement(body, "p", "", "Lv." + level + (applied ? " (" + applied + ")" : "") + " · " + expCardSummary(definition));
    }
    expElement(body, "small", "", expText(...expCardPresentation[card.id].slice(2)));
  }

  function report() {
    const lab = session(), m = lab.metrics;
    const players = Object.fromEntries(Object.entries(m.players).map(([id, data]) =>
      [id, { ...data, dps: m.seconds > 0 ? data.damage / m.seconds : 0 }]));
    const cards = lab.settings.cards;
    const equippedCardLevels = cards.loadouts.slice(0, game.players.length).map((slots, i) =>
      slots.map(id => id === null ? null : { id, level: expeditionCards.appliedLevel(cards, i + 1, id) }));
    return { settings: lab.settings, equippedCardLevels, partySize: game.players.length,
      result: lab.result || "stopped", enemiesSpawned: lab.spawned,
      simulatedSeconds: m.seconds, fps: m.fps, activeObjects: m.objects, peakObjects: m.peak, players };
  }

  function renderResults(body) {
    const data = report();
    expElement(body, "p", "", expText("補助 ", "Assists ") + assistText(data.settings.assists));
    expElement(body, "p", "", expText("初期出現数 ", "Initial enemies ") + data.enemiesSpawned);
    expElement(body, "p", "", data.simulatedSeconds.toFixed(2)+" s · "+data.fps.toFixed(0)+" FPS · "
      +expText("弾・攻撃オブジェクト ", "Attack objects ")+data.activeObjects+" / "+data.peakObjects+" "+expText("最大","peak"));
    for (const [id,m] of Object.entries(data.players)) {
      expElement(body, "h3", "", id === "unassigned" ? expText("所有者不明", "Unassigned") : "P"+id);
      expElement(body, "p", "", expText("与ダメージ ", "Damage ") + m.damage.toFixed(2) + " · "
        + m.dps.toFixed(2) + " DPS · " + expText("最大単発 ", "Max hit ") + m.maxHit.toFixed(2));
      expElement(body, "p", "", [
        [expText("通常", "Normal"),m.normal], [expText("カード追加", "Card extra"),m.card],
        [expText("グレネード", "Grenade"),m.grenade], [expText("パリィ由来", "Parry"),m.parryDamage],
        [expText("分類なし", "Unclassified"),m.unclassified], [expText("被ダメージ", "Taken"),m.taken],
        [expText("回復", "Healed"),m.healed], [expText("撃破", "Kills"),m.kills], [expText("パリィ成功", "Parries"),m.parries]
      ].map(([label,value]) => label+" "+Number(value.toFixed(2))).join(" · "));
      expElement(body, "p", "", expText("計測対象のカード発動 ", "Instrumented card activations ")
        + (Object.entries(m.activations).map(([card,n]) =>
          message(expeditionCards.cards.find(c => c.id === card).name) + " ×" + n).join(" · ") || "—"));
    }
    expElement(body, "small", "", expText("常時補正と未計測のカード効果は発動回数の対象外です。経過時間は戦闘の進行時間です。",
      "Activation counts exclude passive stat bonuses and uninstrumented effects. Elapsed time is simulation time."));
    const status = expElement(body, "p", "", "");
    expButton(body, expText("設定と結果をコピー", "Copy settings and results"), async () => {
      const text = JSON.stringify(data, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = expText("コピーしました", "Copied");
      } catch {
        const area = expElement(body, "textarea", "");
        area.readOnly = true;
        area.value = text;
        area.setAttribute("aria-label", expText("コピー用JSON", "JSON to copy"));
        area.focus();
        area.select();
      }
    }, "");
  }

  function assistText(flags) {
    return Object.keys(assistNames).filter(id => flags[id]).map(id => message(assistNames[id])).join(", ")
      || expText("なし", "Off");
  }

  function render() {
    panel.replaceChildren();
    const lab = session(), count = settings.partySize;
    playerIndex = Math.min(playerIndex, count - 1);
    expElement(panel, "h2", "", "EXPEDITION TEST LAB").id = "expTestLabTitle";
    if (pendingSupply) {
      const body = expElement(panel, "div", "exp-lab-body");
      expElement(body, "strong", "", expText("消耗品を失います。変更しますか？", "This change removes supplies. Continue?"));
      for (const loss of pendingSupply.losses) expElement(body, "p", "", expSupplyLossText(loss));
      const row = expElement(panel, "div", "exp-lab-checks exp-lab-footer");
      expButton(row, expText("キャンセル", "Cancel"), close, "").focus();
      expButton(row, expText("変更する", "Apply change"), () => {
        const { apply } = pendingSupply;
        pendingSupply = null;
        apply();
        render();
      }, "");
      return;
    }
    const tabs = expElement(panel, "div", "exp-lab-checks");
    for (const [id, label] of Object.entries({ combat: ["戦闘","Combat"], player: ["プレイヤー","Players"],
      upgrades: ["武器強化","Weapon upgrades"], cardUpgrades: ["カード強化","Card upgrades"],
      ...(lab && { results: ["結果","Results"] }) })) {
      check(tabs, message(label), section === id, () => { section = id; render(); panel.querySelector("[aria-pressed=true]")?.focus(); });
    }
    const body = expElement(panel, "div", "exp-lab-body");
    ({ combat: renderCombat, player: renderPlayer, upgrades: renderUpgrades, cardUpgrades: renderCardUpgrades,
      results: renderResults })[section](body);
    const foot = expElement(panel, "div", "exp-lab-checks exp-lab-footer");
    expButton(foot, expText("設定で検証開始", "Start with settings"), () => start(), "");
    if (lab) {
      if (!lab.result) expButton(foot, expText("戦闘再開", "Resume"), close, "");
      expButton(foot, expText("同条件で再挑戦", "Retry same setup"), () => start(lab.settings), "");
      expButton(foot, expText("測定値リセット", "Reset metrics"), resetStats, "");
      expButton(foot, expText("敵の全消去", "Clear enemies"), clearEnemies, "");
      expButton(foot, expText("プレイヤー初期化", "Reset players"), resetPlayers, "");
    }
    expButton(foot, expText("タイトルへ戻る", "Return to title"), () => {
      panel.close();
      if (session()) returnToMenu();
      paint();
    }, "");
    expElement(panel, "small", "", expText("パッドでは上下で移動、左右で設定値を変更、決定でボタンを実行。",
      "Gamepad: up/down to focus, left/right to change values, confirm to activate buttons."));
  }

  function paint() {
    const lab = tracked();
    hud.hidden = !lab;
    if (!lab) return;
    const m = lab.metrics;
    const damage = Object.values(m.players).reduce((sum,p) => sum+p.damage,0);
    const output = hud.querySelector("output");
    const text = m.seconds.toFixed(1)+" s · "
      +(m.seconds ? damage/m.seconds : 0).toFixed(1)+" DPS · "+m.fps.toFixed(0)+" FPS · "
      +expText("補助 ", "Assists ")+assistText(lab.settings.assists);
    if (output.textContent !== text) output.textContent = text;
  }

  function poll(seed = false) {
    if (!panel.open) return;
    const pad = getConnectedGamepads()[0];
    if (!pad) return;
    const owner = game.players.find(p => p.controlType === "gamepad" && p.gamepadSlot === 0);
    const bindings = expPad(owner?.id ?? 1);
    const down = new Set(pad.buttons.flatMap((b,i) => b.pressed || b.value > .2 ? [i] : []));
    const [x,y] = pad.axes;
    if (x < -.6) down.add("left");
    if (x > .6) down.add("right");
    if (y < -.6) down.add("up");
    if (y > .6) down.add("down");
    const press = i => !seed && down.has(i) && !padInput.has(i);
    if (press(bindings.cancel) || press(bindings.back) || press(bindings.pause)) close();
    else {
      const items = [...panel.querySelectorAll("button:not(:disabled), select, input, textarea")];
      const focus = document.activeElement;
      if (press(bindings.confirm)) {
        if (focus.tagName === "BUTTON") focus.click();
        else if (focus.tagName === "SELECT" || focus.tagName === "INPUT") focus.reportValidity();
        else items[0]?.focus();
      } else if (press("up") || press("down") || press(bindings.menuUp) || press(bindings.menuDown)) {
        const index = items.indexOf(focus);
        const delta = press("up") || press(bindings.menuUp) ? -1 : 1;
        items[index < 0 ? 0 : (index + delta + items.length) % items.length]?.focus();
      } else if (press("left") || press("right") || press(bindings.shopLeft) || press(bindings.shopRight)) {
        const delta = press("left") || press(bindings.shopLeft) ? -1 : 1;
        if (focus.tagName === "SELECT") {
          const options = Array.from(focus.options).filter(o => !o.disabled);
          const index = options.indexOf(focus.selectedOptions[0]);
          if (options.length) focus.value = options[(index + delta + options.length) % options.length].value;
          focus.dispatchEvent(new Event("change"));
        } else if (focus.type === "number") {
          if (delta < 0) focus.stepDown();
          else focus.stepUp();
          focus.dispatchEvent(new Event("change"));
        }
      }
    }
    padInput = down;
  }

  function initialize() {
    title.hidden = !EXP_DEV;
    title.onclick = () => open();
    hud.querySelector("button").onclick = () => open();
    panel.oncancel = event => { event.preventDefault(); close(); };
    panel.onkeydown = event => {
      if (event.key === "Escape") { event.preventDefault(); close(); }
      event.stopPropagation();
    };
  }

  return { initialize, spawn, open, poll, tick, finishFrame, damage, health, parry, activate,
    isOpen: () => panel.open, assist: key => !!session()?.settings.assists[key],
    leaving: () => { pendingSupply = null; panel.close(); hud.hidden = true; } };
})();
