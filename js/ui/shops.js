"use strict";

// Shop menus, skill tree, duel rewards and upgrade charts.

function updateRangeShopButton() {
  const visible = game.mode === "range" && game.state === "playing";
  rangeShopOpenButton.classList.toggle("hidden", !visible);
  pausedRangeShopButton.classList.toggle("hidden", game.mode !== "range");
  if (visible) {
    const player = game.players[0];
    const pad = player?.controlType === "gamepad";
    const bindings = pad ? getPlayerGamepadBindings(1) : getPlayerKeyBindings(1);
    const shortcuts = pad
      ? [...new Set([bindings.interact, bindings.rangeShop].filter((input, index) => index || standardRangeInteract(bindings, input, true)))]
      : standardRangeKeys();
    rangeShopOpenButton.textContent = t("controls.rangeShop") + (shortcuts.length ? " (" + shortcuts.map(expBindingLabel).join(" / ") + ")" : "");
  }
}

function standardShopHint(player, range = false) {
  const id = player.id;
  if (player.controlType === "touch") return "P" + id + " " + t("controls.shopTouch");
  if (player.controlType === "gamepad") {
    const bindings = getPlayerGamepadBindings(id);
    const keys = [bindings.menuUp, bindings.menuDown, bindings.shopLeft, bindings.shopRight].map(expBindingLabel).join(" / ");
    const sell = range ? " · " + t("controls.sell", { key: expBindingLabel(bindings.sell) }) : "";
    return "P" + id + " " + t("controls.shopKeys", { select: keys, confirm: expBindingLabel(bindings.confirm) }) + sell;
  }
  const keys = standardShopKeys(id);
  const confirm = [keys.alias, keys.confirm].filter(Boolean).map(expBindingLabel).join(" / ");
  const sell = range ? " · " + t("controls.sell", { key: "Shift + " + expBindingLabel(keys.confirm) }) : "";
  return "P" + id + " " + t("controls.shopKeys", { select: [keys.left[0], keys.right[0]].map(expBindingLabel).join(" / "), confirm }) + sell;
}

function pollStandardShopPad(player, context, move, confirm, sell) {
  if (player.controlType !== "gamepad") return;
  const pad = readGamepad(player.gamepadSlot, player.id);
  if (!pad) return;
  const inputs = { left: pad.shopLeft || pad.menuUp, right: pad.shopRight || pad.menuDown,
    confirm: pad.confirm, sell: pad.sell };
  const pressed = {};
  for (const [name, held] of Object.entries(inputs)) {
    const key = context + "-" + name + "-" + pad.index;
    pressed[name] = held && !game.gamepads.get(key);
    game.gamepads.set(key, held);
  }
  if (pressed.left) move?.(-1);
  if (pressed.right) move?.(1);
  if (pressed.confirm) confirm?.();
  if (pressed.sell) sell?.();
}

function setShopSelection(playerId, index) {
  if (!game.shopOffers.length) return;
  game.shopSelection[playerId] = (index + game.shopOffers.length) % game.shopOffers.length;
  shopOffersElement.querySelectorAll(".shop-item").forEach((card, cardIndex) => {
    if (playerId === 1) card.classList.toggle("is-selected-p1", cardIndex === game.shopSelection[1]);
    if (playerId === 2) card.classList.toggle("is-selected-p2", cardIndex === game.shopSelection[2]);
  });
}

function upgradeMaxLabel(itemId) {
  return `Lv ${upgradeMaxLevel(itemId)}`;
}

function upgradeLevelLabel(player, itemId) {
  return `${player.upgrades[itemId]}/${upgradeMaxLevel(itemId)}`;
}

function upgradeMaxLevel(itemId, mode = game.mode) {
  const maxLevel = MAX_UPGRADE_LEVELS[itemId];
  if (Number.isFinite(maxLevel)) return maxLevel;
  if (mode !== "endless") return 10;
  const completedThreeLoopSets = Math.floor(game.wave / (MAX_WAVE * 3));
  return 30 + completedThreeLoopSets * 10;
}

function isUpgradeMaxed(player, itemId) {
  return player.upgrades[itemId] >= upgradeMaxLevel(itemId);
}

function standardUpgradeStats(player,offer) {
  if (offer.type === "passive" && player.passiveSkill !== offer.skillId) {
    return [[expText("WAVEごとの追加コイン","Extra coins per wave"),0,1," C"]];
  }
  if (offer.type !== "upgrade" || isUpgradeMaxed(player,offer.itemId)) return [];
  const id = offer.itemId, level = player.upgrades[id], next = level+1;
  const shield = game.mode === "shield";
  const beam = player.upgrades.beam;
  switch (id) {
    case "damage": {
      const multiplier = shield ? 2 : 1;
      return [[expText("1ヒットのダメージ","Damage per hit"),multiplier*basePlayerShotDamage(level),multiplier*basePlayerShotDamage(next),""]];
    }
    case "fireRate":
      if (shield) return [[expText("反射弾の速度","Reflected shot speed"),590*Math.pow(1.15,level),590*Math.pow(1.15,next),""]];
      if (beam) return [[expText("ビーム命中間隔","Beam hit interval"),playerBeamInterval(beam,level),playerBeamInterval(beam,next)," s"]];
      return [[expText("発射間隔","Shot interval"),playerShotInterval(level),playerShotInterval(next)," s"]];
    case "spread": {
      const stats = [[expText("同時発射数","Shots per volley"),spreadPattern(level).pelletCount,spreadPattern(next).pelletCount,""]];
      if (shield && level<2) stats.push([expText("盾の幅","Shield width"),2*(player.shieldWidth+level*5),2*(player.shieldWidth+next*5),""]);
      return stats;
    }
    case "homing":
      if (beam && !shield) return [[expText("ビーム照準補助（0＝オフ / 1＝オン）","Beam aim assist (0 off / 1 on)"),Number(level>0),1,""]];
      return [[expText("追尾の旋回速度","Homing turn rate"),level*.8,next*.8," rad/s"]];
    case "beam":
      if (shield) return [[expText("反射ビームのダメージ","Reflected beam damage"),3+level*.5,3+next*.5,""]];
      return [[expText("ビーム命中間隔","Beam hit interval"),level ? playerBeamInterval(level,player.upgrades.fireRate) : null,
        playerBeamInterval(next,player.upgrades.fireRate)," s"]];
    case "ricochet": return [[expText("最大跳弾回数","Wall bounces"),level,next,""]];
    case "piercing": return [[expText("最大命中数","Targets per shot"),1+level,1+next,""]];
  }
  return [];
}

function renderUpgradeCharts(parent,stats,prefix="") {
  for (const [name,current,next,unit] of stats) {
    const chart = expElement(parent,"div","upgrade-chart");
    expElement(chart,"strong","",prefix+name);
    const max = Math.max(current ?? 0,next,1e-8);
    for (const [value,after] of [[current,false],[next,true]]) {
      const row = expElement(chart,"div","upgrade-chart-row"+(after?" upgrade-chart-next":""));
      expElement(row,"span","",after ? expText("強化後","After") : expText("現在","Now"));
      const track = expElement(row,"div","upgrade-chart-track");
      track.setAttribute("aria-hidden","true");
      expElement(track,"span","").style.width = (value ?? 0) / max * 100 + "%";
      const delta = current===null ? 0 : Number((next-current).toFixed(3));
      const difference = after && delta ? " ("+(delta>0?"+":"")+delta+unit+")" : "";
      expElement(row,"span","",value===null ? expText("未解放","Locked") : Number(value.toFixed(3))+unit+difference);
    }
  }
}

function renderStandardUpgradePreviews(root,offers) {
  for (const preview of root.querySelectorAll("[data-upgrade-preview]")) {
    preview.replaceChildren();
    const offer = offers[Number(preview.dataset.upgradePreview)];
    for (const player of game.players)
      renderUpgradeCharts(preview,standardUpgradeStats(player,offer),game.players.length>1 ? "P"+player.id+" · " : "");
  }
}

function upgradeOffer(itemId) {
  const item = UPGRADE_ITEMS[itemId];
  const description = game.mode === "shield" ? SHIELD_UPGRADE_DESCRIPTIONS[itemId] : item.description;
  return {
    type: "upgrade", itemId,
    ...item, description: `${description} 最大: ${upgradeMaxLabel(itemId)}。`
  };
}

function createShopOffers(player = null) {
  const upgradeIds = Object.keys(UPGRADE_ITEMS).filter((itemId) =>
    !player || !isUpgradeMaxed(player, itemId)
  );
  for (let i = upgradeIds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [upgradeIds[i], upgradeIds[j]] = [upgradeIds[j], upgradeIds[i]];
  }
  const activeIds = Object.keys(ACTIVE_SKILLS).filter((skillId) =>
    (game.mode !== "shield" || skillId === "dodge")
    && (!player || player.activeSkill !== skillId)
  );
  const activeSkillId = activeIds.length
    ? activeIds[Math.floor(Math.random() * activeIds.length)]
    : null;
  const offers = [
    {
      type: "heal", price: 2, name: "回復アイテム",
      description: "所持数+1（最大2）。2個所持中に購入するとシールド+1（1回攻撃を防ぐ）。使用時HP全回復。"
    },
    ...upgradeIds.slice(0, player && player.passiveSkill === "coinCollector" ? 3 : 2)
      .map((itemId) => upgradeOffer(itemId)),
    ...(player && player.passiveSkill === "coinCollector" ? [] : [
      { type: "passive", skillId: "coinCollector", ...PASSIVE_SKILLS.coinCollector }
    ]),
    ...(activeSkillId ? [{ type: "active", skillId: activeSkillId, ...ACTIVE_SKILLS[activeSkillId] }] : [])
  ];
  for (const itemId of upgradeIds) {
    if (offers.length >= 5) break;
    if (!offers.some((offer) => offer.type === "upgrade" && offer.itemId === itemId)) {
      offers.push(upgradeOffer(itemId));
    }
  }
  return offers;
}

function offerPurchaseKey(offer) {
  if (offer.type === "upgrade") return `upgrade:${offer.itemId}`;
  if (offer.type === "passive") return `passive:${offer.skillId}`;
  if (offer.type === "active") return `active:${offer.skillId}`;
  return offer.type;
}

function offerPrice(player, offer) {
  const purchaseCount = player.shopPurchases[offerPurchaseKey(offer)] || 0;
  return offer.price + Math.floor(purchaseCount / 2);
}

function playerCanBuyOffer(player, offer) {
  if (player.coins < offerPrice(player, offer)) return false;
  if (offer.type === "upgrade" && isUpgradeMaxed(player, offer.itemId)) return false;
  if (offer.type === "passive" && player.passiveSkill === offer.skillId) return false;
  if (offer.type === "active" && player.activeSkill === offer.skillId) return false;
  return true;
}

function shopUnavailableReason(player, offer) {
  if (offer.type === "upgrade" && isUpgradeMaxed(player, offer.itemId)) return "MAX";
  if (offer.type === "passive" && player.passiveSkill === offer.skillId) return "装備中";
  if (offer.type === "active" && player.activeSkill === offer.skillId) return "装備中";
  if (player.coins < offerPrice(player, offer)) return `コイン不足 (${player.coins}/${offerPrice(player, offer)}C)`;
  return "";
}

function updateShopButtons() {
  renderStandardUpgradePreviews(shopOffersElement,game.shopOffers);
  shopBalance.textContent = game.players.map((player) => `P${player.id}: ${player.coins} COINS`).join("　");
  const healStock = shopOffersElement.querySelector("[data-heal-stock]");
  if (healStock) {
    healStock.textContent = `所持数: ${game.players.map((player) => `P${player.id} ${player.healCharges}/2 + シールド${player.shields}`).join(" / ")}`;
  }
  shopOffersElement.querySelectorAll("[data-upgrade-status]").forEach((status) => {
    const itemId = status.dataset.upgradeStatus;
    status.textContent = game.players.map((player) =>
      `P${player.id} Lv ${upgradeLevelLabel(player, itemId)}`
    ).join(" / ");
  });
  shopOffersElement.querySelectorAll("button[data-shop-index]").forEach((button) => {
    const offer = game.shopOffers[Number(button.dataset.shopIndex)];
    const player = game.players.find((candidate) => candidate.id === Number(button.dataset.shopPlayer));
    const canBuy = player && playerCanBuyOffer(player, offer);
    const price = player ? offerPrice(player, offer) : offer.price;
    button.disabled = !canBuy;
    button.textContent = canBuy
      ? `P${button.dataset.shopPlayer} 購入 (${price}C)`
      : `P${button.dataset.shopPlayer} ${player ? shopUnavailableReason(player, offer) : "購入不可"}`;
  });
}

function buyShopOffer(index, playerId) {
  const offer = game.shopOffers[index];
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!offer || !player || !playerCanBuyOffer(player, offer)) return;
  playSfx("buy", playerId);
  const purchaseKey = offerPurchaseKey(offer);
  player.coins -= offerPrice(player, offer);
  player.shopPurchases[purchaseKey] = (player.shopPurchases[purchaseKey] || 0) + 1;
  applyShopOffer(player, offer);
  if (["campaign", "endless"].includes(game.mode)) saveCheckpoint();
  updateShopButtons();
}

function applyShopOffer(player, offer) {
  if (offer.type === "heal") {
    addHealStock(player);
  } else if (offer.type === "upgrade") {
    player.upgrades[offer.itemId] = Math.min(
      upgradeMaxLevel(offer.itemId), player.upgrades[offer.itemId] + 1
    );
  } else if (offer.type === "passive") {
    player.passiveSkill = offer.skillId;
  } else if (offer.type === "active") {
    player.activeSkill = offer.skillId;
    player.activeCooldown = 0;
  }
}

function openDuelReward(loser, winner) {
  playSfx("wave");
  game.duelLoserId = loser.id;
  game.duelWinnerId = winner.id;
  game.duelRewardOffers = createShopOffers(loser);
  game.duelRewardSelection = 0;
  game.state = "duelReward";
  game.bullets = [];
  game.beams = [];
  game.gamepads.clear();
  duelRewardMessage.textContent = `P${winner.id}の勝利！ P${loser.id}は能力を1つ無料で選び、再戦します。`;
  duelRewardTip.textContent = standardShopHint(loser);
  pollStandardShopPad(loser, "duel");
  duelRewardList.innerHTML = game.duelRewardOffers.map((offer, index) => {
    const title = offer.type === "upgrade" ? UPGRADE_ITEMS[offer.itemId].name
      : offer.type === "passive" ? `パッシブ: ${offer.name}`
        : offer.type === "active" ? `アクティブ: ${offer.name}` : offer.name;
    return `<button class="duel-reward-choice" type="button" data-duel-reward-choice="${index}">
            <strong>${title}</strong><span>${offer.description}</span><small>無料で獲得</small>
          </button>`;
  }).join("");
  duelRewardPanel.classList.remove("hidden");
  setDuelRewardSelection(0);
}

function setDuelRewardSelection(index) {
  if (!game.duelRewardOffers.length) return;
  game.duelRewardSelection = (index + game.duelRewardOffers.length) % game.duelRewardOffers.length;
  duelRewardList.querySelectorAll(".duel-reward-choice").forEach((button, buttonIndex) => {
    button.classList.toggle("is-selected-p1", buttonIndex === game.duelRewardSelection && game.duelLoserId === 1);
    button.classList.toggle("is-selected-p2", buttonIndex === game.duelRewardSelection && game.duelLoserId === 2);
  });
}

function chooseDuelReward(index) {
  if (game.state !== "duelReward") return;
  const offer = game.duelRewardOffers[index];
  const loser = game.players.find((player) => player.id === game.duelLoserId);
  if (!offer || !loser) return;
  playSfx("buy", loser.id);
  applyShopOffer(loser, offer);
  const spawnPoints = { 1: [390, 420], 2: [1210, 420] };
  for (const player of game.players) {
    const [x, y] = spawnPoints[player.id];
    player.x = x;
    player.y = y;
    player.dead = false;
    player.hp = player.maxHp;
    player.invulnerable = 1.2;
    player.facing = player.id === 1 ? 0 : Math.PI;
    player.aimAngle = player.facing;
    player.fireCooldown = 0;
    player.beamDamageCooldown = 0;
    player.beamHeat = 0;
    player.beamOverheat = 0;
    player.parryTimer = 0;
    player.parryLock = 0;
    player.activeParryTimer = 0;
    player.activeCooldown = 0;
    player.armorPulse = 0;
    player.vaultCooldown = 0;
    player.vaultTimer = 0;
  }
  game.bullets = [];
  game.beams = [];
  game.particles = [];
  game.damageNumbers = [];
  game.enemies = [];
  game.state = "playing";
  game.gamepads.clear();
  resetStandardGameplayInput();
  duelRewardPanel.classList.add("hidden");
  updateRangeShopButton();
}

function continueFromShop() {
  if (game.state !== "shop") return;
  playSfx("ui");
  if (game.wave % 3 === 0) saveCheckpoint();
  shopPanel.classList.add("hidden");
  if (game.mode !== "endless" && game.wave >= finalWaveForMode(game.mode)) {
    achievements.modeClear(game.mode);
    game.state = "won";
    return;
  }
  game.state = "playing";
  game.wavePause = 0.6;
  resetStandardGameplayInput();
}

function openShop() {
  playSfx("boss");
  if (game.mode === "endless") game.endlessDeaths = 0;
  reviveDeadPlayersAtCheckpoint();
  game.shopOffers = createShopOffers();
  const isEndless = game.mode === "endless";
  const cycleWave = isEndless ? endlessWaveInCycle(game.wave) : game.wave;
  const loop = isEndless ? endlessLoopForWave(game.wave) : 1;
  shopEyebrow.textContent = isEndless ? "ENDLESS CHECKPOINT" : "BOSS DEFEATED / CHECKPOINT";
  shopTitle.textContent = isEndless
    ? `LOOP ${loop} / WAVE ${cycleWave} CHECKPOINT`
    : `WAVE ${game.wave} CHECKPOINT`;
  shopMessage.textContent = game.players.map(player => standardShopHint(player)).join("　·　");
  shopContinueButton.textContent = !isEndless && game.wave >= finalWaveForMode(game.mode)
    ? "リザルトへ"
    : isEndless
      ? `次のWAVEへ (LOOP ${endlessLoopForWave(game.wave + 1)} / WAVE ${endlessWaveInCycle(game.wave + 1)})`
      : `次のWAVEへ (${game.wave + 1}/${finalWaveForMode(game.mode)})`;
  shopOffersElement.innerHTML = game.shopOffers.map((offer, index) => {
    const title = offer.type === "passive" ? `パッシブ: ${offer.name}`
      : offer.type === "active" ? `アクティブ: ${offer.name}` : offer.name;
    const stockDisplay = offer.type === "heal" ? '<span class="shop-stock" data-heal-stock></span>' : "";
    const upgradeStatus = offer.type === "upgrade"
      ? `<span class="shop-stock" data-upgrade-status="${offer.itemId}"></span>`
      : "";
    const playerButtons = game.players.map((player) =>
      `<button class="shop-purchase${player.id === 2 ? " p2" : ""}" type="button" data-shop-index="${index}" data-shop-player="${player.id}">P${player.id} 購入 (${offer.price}C)</button>`
    ).join("");
    return `<article class="shop-item" data-shop-card="${index}">
            <strong>${title}</strong>
            <span class="shop-price">初回価格: ${offer.price} コイン</span>
            <span>${offer.description}</span>
            ${stockDisplay}
            ${upgradeStatus}
            <div class="upgrade-preview" data-upgrade-preview="${index}"></div>
            ${playerButtons}
          </article>`;
  }).join("");
  shopPanel.classList.remove("hidden");
  game.state = "shop";
  if (["campaign", "endless"].includes(game.mode)) saveCheckpoint();
  game.shopSelection = { 1: 0, 2: 0 };
  updateShopButtons();
  for (const player of game.players) setShopSelection(player.id, 0);
  for (const player of game.players) pollStandardShopPad(player, "shop");
}

function openRangeShop() {
  if (game.mode !== "range" || !["playing", "paused"].includes(game.state)) return;
  playSfx("ui");
  game.rangeShopReturnState = game.state;
  game.rangeShopOffers = [
    { type: "heal", key: "heal", price: 2, name: "回復アイテム", description: "所持数+1（最大2）。2個所持中に購入するとシールド+1（1回攻撃を防ぐ）。使用時HP全回復。" },
    ...Object.keys(UPGRADE_ITEMS).map((itemId) => ({
      ...upgradeOffer(itemId), key: `upgrade:${itemId}`
    })),
    ...Object.entries(PASSIVE_SKILLS).map(([skillId, skill]) => ({
      type: "passive", skillId, key: `passive:${skillId}`, ...skill
    })),
    ...Object.entries(ACTIVE_SKILLS).map(([skillId, skill]) => ({
      type: "active", skillId, key: `active:${skillId}`, ...skill
    }))
  ];
  game.rangeShopSelection = { 1: 0, 2: 0 };
  rangeShopPanel.classList.remove("hidden");
  pausePanel.classList.add("hidden");
  game.state = "rangeShop";
  for (const player of game.players) pollStandardShopPad(player, "range");
  document.getElementById("rangeShopTip").textContent = game.players.map(player => standardShopHint(player, true)).join("　·　");
  renderRangeShop();
  updateRangeShopButton();
}

function closeRangeShop() {
  if (game.state !== "rangeShop") return;
  playSfx("ui");
  rangeShopPanel.classList.add("hidden");
  game.state = game.rangeShopReturnState;
  resetStandardGameplayInput();
  if (game.state === "paused") pausePanel.classList.remove("hidden");
  updateRangeShopButton();
}

function rangeItemStatus(player, offer) {
  if (offer.type === "heal") return `所持数 ${player.healCharges}/2 + シールド${player.shields}`;
  if (offer.type === "upgrade") return `Lv ${upgradeLevelLabel(player, offer.itemId)}`;
  if (offer.type === "passive") return player.passiveSkill === offer.skillId ? "装備中" : "未装備";
  return player.activeSkill === offer.skillId ? "装備中" : "未装備";
}

function rangeCanBuy(player, offer) {
  if (offer.type === "heal") return true;
  if (offer.type === "upgrade") return !isUpgradeMaxed(player, offer.itemId);
  if (offer.type === "passive") return player.passiveSkill !== offer.skillId;
  if (offer.type === "active") return player.activeSkill !== offer.skillId;
  return true;
}

function rangeCanSell(player, offer) {
  if (offer.type === "heal") return player.healCharges > 0 || player.shields > 0;
  if (offer.type === "upgrade") return player.upgrades[offer.itemId] > 0;
  if (offer.type === "passive") return player.passiveSkill === offer.skillId;
  return player.activeSkill === offer.skillId;
}

function renderRangeShop() {
  rangeShopBalance.textContent = game.players.map((player) => `P${player.id}: ${player.coins} COINS`).join("　");
  rangeShopItems.innerHTML = game.rangeShopOffers.map((offer, index) => {
    const playerStatus = game.players
      .map((player) => `P${player.id} ${rangeItemStatus(player, offer)}`)
      .join(" / ");
    const playerButtons = game.players.map((player) => {
      const p2 = player.id === 2 ? " p2" : "";
      return `<button class="range-buy${p2}" type="button" data-range-index="${index}" data-range-player="${player.id}" data-range-action="buy" ${rangeCanBuy(player, offer) ? "" : "disabled"}>P${player.id} 購入</button>
              <button class="sell-button${p2}" type="button" data-range-index="${index}" data-range-player="${player.id}" data-range-action="sell" ${rangeCanSell(player, offer) ? "" : "disabled"}>売却 +${offer.price}C</button>`;
    }).join("");
    return `<article class="range-shop-item" data-range-card="${index}">
            <div><strong>${offer.name}</strong><small>${offer.description}<br><span class="shop-stock">${playerStatus}</span></small>
            <div class="upgrade-preview" data-upgrade-preview="${index}"></div></div>
            <div class="range-shop-actions">${playerButtons}</div>
          </article>`;
  }).join("");
  renderStandardUpgradePreviews(rangeShopItems,game.rangeShopOffers);
  for (const player of game.players) setRangeShopSelection(player.id, game.rangeShopSelection[player.id]);
}

function setRangeShopSelection(playerId, index) {
  if (!game.rangeShopOffers.length) return;
  game.rangeShopSelection[playerId] = (index + game.rangeShopOffers.length) % game.rangeShopOffers.length;
  rangeShopItems.querySelectorAll(".range-shop-item").forEach((card, cardIndex) => {
    if (playerId === 1) card.classList.toggle("is-selected-p1", cardIndex === game.rangeShopSelection[1]);
    if (playerId === 2) card.classList.toggle("is-selected-p2", cardIndex === game.rangeShopSelection[2]);
  });
}

function buyRangeItem(index, playerId) {
  const offer = game.rangeShopOffers[index];
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!offer || !player || !rangeCanBuy(player, offer)) return;
  playSfx("buy", playerId);
  if (offer.type === "heal") {
    addHealStock(player);
  } else if (offer.type === "upgrade") {
    player.upgrades[offer.itemId]++;
    achievements.award("range-upgrade");
  } else if (offer.type === "passive") {
    player.passiveSkill = offer.skillId;
  } else if (offer.type === "active") {
    player.activeSkill = offer.skillId;
    player.activeCooldown = 0;
    player.activeParryTimer = 0;
    player.armorPulse = 0;
  }
  renderRangeShop();
}

function sellRangeItem(index, playerId) {
  const offer = game.rangeShopOffers[index];
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!offer || !player || !rangeCanSell(player, offer)) return;
  playSfx("sell", playerId);
  if (offer.type === "heal") {
    if (player.shields > 0) player.shields--;
    else player.healCharges--;
  } else if (offer.type === "upgrade") {
    player.upgrades[offer.itemId]--;
    if (offer.itemId === "beam" && player.upgrades.beam === 0) {
      player.beamDamageCooldown = 0;
      player.beamHeat = 0;
      player.beamOverheat = 0;
    }
  } else if (offer.type === "passive") {
    player.passiveSkill = null;
  } else if (offer.type === "active") {
    player.activeSkill = null;
    player.activeCooldown = 0;
    player.activeParryTimer = 0;
    player.armorPulse = 0;
  }
  player.coins += offer.price;
  renderRangeShop();
}

function updateRangeShopInput() {
  for (const player of game.players) {
    const id = player.id;
    pollStandardShopPad(player, "range",
      delta => setRangeShopSelection(id, game.rangeShopSelection[id] + delta),
      () => buyRangeItem(game.rangeShopSelection[id], id),
      () => sellRangeItem(game.rangeShopSelection[id], id));
  }
}

function expMeter(parent, value, max) {
  const meter = expElement(parent, "div", "xp-track");
  expElement(meter, "div", "").style.width = value * 100 / max + "%";
}

function expeditionSkillPreview(player,id) {
  const progress = player.expeditionProgress;
  const upgraded = {...player,expeditionProgress:{...progress,skills:{...progress.skills,[id]:progress.skills[id]+1}}};
  const chart = (value,unit,label=expText(...EXP_SKILLS[id].name)) => [[label,value(player),value(upgraded),unit]];
  switch (id) {
    case "hp": return chart(expeditionCards.maxHp," HP");
    case "healing": return chart(p=>3*expeditionCards.itemHealingFactor(p)," HP");
    case "parry": return chart(p=>CONTACT_PARRY_DAMAGE*expFactor(p,id),"");
    case "grenadeDamage": return chart(p=>expeditionCards.grenadeProfile(p, EXPEDITION_GRENADE.radius,
      EXPEDITION_GRENADE.damage + expBonus(p,id)).damage,"");
    case "income": return chart(p=>expFactor(p,id),"×");
    case "discount": return chart(p=>100+expBonus(p,id),"%",expText("支払率","Price multiplier"));
    case "cooldown": return chart(expSkillCooldown," s");
    case "duration":
      if (player.activeSkill==="autoParry") return chart(expAutoParryDuration," s");
      if (player.activeSkill==="armor") return chart(armorDuration," s");
      if (player.activeSkill==="dodge") return chart(p=>.25*expFactor(p,id)," s",expText("回避の無敵時間","Dodge invulnerability"));
      break;
    case "range":
      if (player.activeSkill==="armor") return chart(armorRadius,"");
      if (player.activeSkill==="dodge") return chart(p=>120*expFactor(p,id),"",expText("回避距離","Dodge distance"));
      break;
    case "reload": {
      const weapon = expeditionWeapon(player);
      if (weapon && weapon.magazine!==null) return chart(p=>expeditionWeapon(p).reload," s");
      break;
    }
  }
  return chart(p=>100+expBonus(p,id),"%");
}

function renderExpSkills(root, player) {
  const progress = player.expeditionProgress;
  const locked = player.dead || game.expedition.combatLocked;
  const header = expElement(root, "div", "exp-line xp-head");
  expElement(header, "strong", "", "P" + player.id + "　Lv. " + progress.level);
  const gauge = expElement(header, "div", "xp-gauge", "EXP　" + progress.xp + " / " + expRequired(progress.level));
  expMeter(gauge, progress.xp, expRequired(progress.level));
  expElement(header, "strong", "exp-accent", progress.skillPoints + " SP");
  if (progress.dodgeRequired) expElement(root, "p", "exp-skill exp-accent exp-tutorial-copy", expText(
    "アクティブスキルの「回避」を選び、最初の1 SPで解放＆装備してください。",
    "Select Dodge under Active Skill and spend your first SP to unlock and equip it."));
  expElement(root, "div", "xp-heading", expText("アクティブスキル","Active skill") +
    "　/　" + expText("再使用 ","Cooldown ") + expSkillCooldown(player).toFixed(1) + "s");
  const activeRow = expElement(root, "div", "exp-row");
  for (const [id, skill] of Object.entries(EXP_ACTIVES)) {
    const equipped = player.activeSkill === id;
    const owned = progress.unlocked.includes(id);
    const short = !owned && progress.skillPoints < skill.cost;
    const button = expButton(activeRow, "", () => {
      if (!button.isConnected || !equipExpActive(player,id)) return;
      renderExpeditionLoadout();
      focusExpButton(root.querySelector(".xp-active[aria-pressed=true]"),true);
    }, "xp-active" + (progress.dodgeRequired && id === "dodge" ? " exp-accent" : ""));
    button.setAttribute("aria-pressed",equipped);
    button.disabled = locked || short || (!!progress.dodgeRequired && id !== "dodge");
    if (!button.disabled && progress.dodgeRequired && id === "dodge") button.classList.add("exp-tutorial-glow");
    expElement(button,"strong","",expText(...skill.name));
    expElement(button,"small",equipped ? "exp-accent" : "",equipped ? expText("装備中","Equipped")
      : owned ? expText("装備","Equip") : expText("解放＆装備 ","Unlock & equip ") + skill.cost + " SP");
  }
  expElement(root,"div","exp-skill",expText("弾丸アーマーは18方向に射撃し、発動中は周囲の敵弾を消します。オートパリィは効果終了から次の発動まで最低1.5秒空きます。",
    "Armor fires 18 shots and clears nearby bullets while active. Auto Parry has at least 1.5s of downtime after its effect ends."));
  const groups = expText(["生存能力","戦闘能力","経済能力"], ["Survival","Combat","Economy"]);
  groups.forEach((name, group) => {
    expElement(root, "div", "xp-heading", name);
    let row;
    Object.entries(EXP_SKILLS).filter(([, skill]) => skill.group === group).forEach(([id, skill], index) => {
      if (index % 3 === 0) row = expElement(root, "div", "exp-row");
      const level = progress.skills[id];
      const maxed = level >= skill.max;
      const ready = !locked && !maxed && !progress.dodgeRequired && progress.skillPoints >= skill.cost;
      const card = expButton(row, "", () => {
        expMenu.skill = id;
        renderExpeditionLoadout();
        focusExpButton(root.querySelector(".xp-upgrade:enabled") || root.querySelector(".xp-node[aria-pressed=true]"), true);
        root.querySelector(".xp-detail").scrollIntoView({ block: "nearest" });
      }, "xp-node " + (maxed ? "xp-max" : ready ? "xp-ready" : "xp-blocked"));
      card.setAttribute("aria-pressed", id === expMenu.skill);
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("viewBox", "0 0 24 24");
      const path = document.createElementNS(icon.namespaceURI, "path");
      path.setAttribute("d", skill.icon);
      icon.append(path);
      card.append(icon);
      expElement(card, "strong", "", expText(...skill.name));
      expElement(card, "small", "", "Lv. " + level + " / " + skill.max + (maxed ? "　MAX" : ready ? "　＋" : ""));
      expMeter(card, level, skill.max);
    });
  });
  const id = expMenu.skill;
  const skill = EXP_SKILLS[id];
  const level = progress.skills[id];
  const detail = expElement(root, "div", "xp-detail");
  const line = expElement(detail, "div", "exp-line");
  expElement(line, "strong", "", expText(...skill.name));
  if (level === skill.max) expElement(line,"span","exp-accent","MAX");
  else renderUpgradeCharts(detail,expeditionSkillPreview(player,id));
  const reason = level === skill.max ? expText("最大強化済み","Fully upgraded") :
    player.dead ? expText("ダウン中","Downed") :
    locked ? expText("戦闘中は強化できません","Locked during combat") :
    progress.dodgeRequired ? expText("最初に回避を解放","Unlock Dodge first") :
    progress.skillPoints < skill.cost ? expText("SP不足","Insufficient SP") : "";
  const button = expButton(expElement(detail, "div", "exp-row"), (reason || expText("強化する","Upgrade")) + "　/　" + skill.cost + " SP", () => {
    if (button.isConnected && improveExpSkill(player, id)) renderExpeditionLoadout();
  }, "xp-upgrade");
  button.disabled = !!reason;
}

function expStoreOffers(store, page, player) {
  const loadout = player.expeditionLoadout;
  page = store.pages[page];
  if (page === 0) return Object.entries(store.supplies).map(([key, price]) => {
    const heal = key === "heal";
    const recipients = game.players.filter(p=>canAddExpSupply(p, key));
    const unlock = !heal && !game.expedition.grenadesUnlocked;
    return { key, price, name: heal ? expText("回復アイテム","Medkit") : t("action.grenade"),
      note: (unlock ? expText("購入すると全員に解放　","Buy to unlock for the party · ") : "") +
        game.players.map(p=>"P"+p.id+" "+expSupplyCount(p, key)+"/"+expeditionCards.supplyCapacity(p, key)).join("　"),
      blocked: unlock || recipients.length ? "" : "MAX",
      apply: () => {
        if (!heal) game.expedition.grenadesUnlocked = true;
        for (const p of recipients) {
          if (heal) p.healCharges++;
          else p.expeditionLoadout.grenades++;
        }
      } };
  }).concat(store===EXP_STORES.items ? [{
    key:"transit",name:keyLabel("transit"),price:27,
    note:expText("認証保管庫用・共通","Shared vault access"),
    blocked:game.expedition.fieldKeys.includes("transit")?expText("購入済","Owned"):"",
    apply:()=>game.expedition.fieldKeys.push("transit")
  }] : []);
  if (page === 1) return Object.entries(store.weapons).slice(0, 2).map(([key, price]) => ({
    key, price, name: t(EXPEDITION_WEAPONS[key].nameKey), weapon: key,
    blocked: loadout.owned.includes(key) ? expText("所持済み","Owned") : "",
    apply: () => grantSharedWeapon(key)
  }));
  const id = expMenu.modWeapon;
  if (!loadout.owned.includes(id)) return [];
  return Object.entries(store.mods[id] || {}).map(([stat, prices]) => {
    const effect = EXP_MODS[stat];
    const level = game.expedition.weaponUpgrades[id]?.[stat] || 0;
    const value = (effect.step > 0 ? "+" : "") + effect.step + (effect.percent ? "%" : "");
    let note = "Lv. " + level + " / " + prices.length;
    if (stat === "burstCount" && level < prices.length) {
      const current = expeditionWeapon(player, id).burstCount;
      note += " · " + t("exp.weapon.burstUpgrade", { current, next: current + effect.step });
    }
    return { key: id + "-" + stat, price: prices[level], name: expText(...effect.name) + " " + value,
      mod: {id,stat},
      note, blocked: level >= prices.length ? "MAX" : "",
      apply: () => {
        const levels = game.expedition.weaponUpgrades[id] ??= {};
        levels[stat] = level + 1;
      } };
  });
}

function expeditionWeaponUpgradePreview(player,{id,stat}) {
  const upgrades = game.expedition.weaponUpgrades;
  const current = expeditionWeapon(player,id,upgrades);
  const levels = upgrades[id] || {};
  const upgraded = expeditionWeapon(player,id,{...upgrades,[id]:{...levels,[stat]:(levels[stat]||0)+1}});
  const fields = {
    reloadSpeed:"reload", cooldown:"interval", capacity:"magazine", energy:"magazine",
    pierce:"pierces", blastRadius:"splashRadius"
  };
  const field = fields[stat] || stat;
  const unit = field==="reload" || field==="interval" ? " s" : "";
  const name = stat==="pierce" ? expText("貫通回数","Pierces") : expText(...EXP_MODS[stat].name);
  return [[name,current[field],upgraded[field],unit]];
}

// Hundredths keep fractional rewards and discounts exact.
function expPrice(player, price) {
  return price * (100 + expBonus(player, "discount"));
}

function purchaseExpOffer(player, key, quote) {
  const state = game.expedition;
  if (game.state !== "expeditionLoadout" || !state || state.combatLocked || player.dead
    || nearExpSite(player)?.storeId !== expMenu.store || game.players[expMenu.player] !== player
    || expMenu.selection !== key) return false;
  const store = EXP_STORES[expMenu.store];
  const offer = expStoreOffers(store, expMenu.page, player).find(item => item.key === key);
  if (!offer || offer.blocked) return false;
  const price = expPrice(player, offer.price);
  if (quote !== price || state.wallet.hundredths < price) return false;
  // Invalidate before applying, so repeated input cannot spend the same confirmation twice.
  expMenu.selection = null;
  state.wallet.hundredths -= price;
  offer.apply();
  if (offer.mod) achievements.mods(state);
  if (expMenu.store === "weapons") markFirstTripPrepared();
  saveExpRun();
  expMenu.receipt = expText("購入完了　","Purchased　") + offer.name + "　−" + price / 100 + " C";
  return true;
}

function renderExpStore(root, player) {
  const store = EXP_STORES[expMenu.store];
  const balance = game.expedition.wallet.hundredths;
  const head = expElement(root, "div", "exp-line xp-head");
  const upgrading = store.pages[expMenu.page] === 2;
  expElement(head, "strong", "", expText("購入者 ","Buyer ") + "P" + player.id);
  expElement(head, "strong", "exp-accent", expText("共有 ","Shared ") + balance / 100 + " C");
  expElement(head, "span", "", expText("割引 ","Discount ") + Math.abs(expBonus(player, "discount")) + "%");
  const bindings = expMenu.device === "gamepad" ? expPad(expMenu.padOwner) : expKeys(expMenu.keyboardOwner);
  const confirmKeys = [bindings.confirm];
  if (expMenu.device === "keyboard" && !Object.keys(expMenuCommands).some(action => bindings[action] === bindings.interact)) {
    confirmKeys.unshift(bindings.interact);
  }
  expElement(root, "div", "exp-line", expMenu.device === "touch" ? t("controls.shopTouch")
    : t("controls.shopKeys", { select: ["menuUp","menuDown","shopLeft","shopRight"].map(action=>expBindingLabel(bindings[action])).join(" / "),
      confirm: confirmKeys.map(expBindingLabel).join(" / ") }));
  const tabs = expElement(root, "div", "exp-row");
  expStorePages().forEach((label, i) => {
    expButton(tabs, label, () => changeExpPage(i - expMenu.page), "exp-tool").setAttribute("aria-pressed", i === expMenu.page);
  });
  expElement(root,"div","xp-heading exp-accent",upgrading
    ? expText("武器強化は全員に適用されます","Weapon upgrades apply to all players")
    : store.pages[expMenu.page]===1 ? expText("購入した武器は全員が装備できます","Everyone can equip purchased weapons")
    : expText("1回の購入で空きのある全員に1個ずつ補充・使用は個別","One purchase gives each player with space one item. Use is individual."));
  if (upgrading) {
    const owned = player.expeditionLoadout.owned.filter(id => store.mods[id]);
    if (!owned.includes(expMenu.modWeapon)) expMenu.modWeapon = owned[0];
    const weapons = expElement(root, "div", "exp-row xp-switch");
    const cycle = delta => {
      expMenu.modWeapon = owned[(owned.indexOf(expMenu.modWeapon) + delta + owned.length) % owned.length];
      expMenu.selection = expMenu.receipt = null;
      renderExpeditionLoadout();
      focusExpButton(root.querySelector(delta < 0 ? ".xp-switch button:first-child" : ".xp-switch button:last-child"), true);
    };
    expButton(weapons, "‹", () => cycle(-1), "exp-nav");
    const item = expButton(weapons, "", () => cycle(1), "exp-card");
    expWeaponImage(item, expMenu.modWeapon);
    expButton(weapons, "›", () => cycle(1), "exp-nav");
    const weapon = expeditionWeapon(player, expMenu.modWeapon);
    if (weapon) renderExpWeaponStats(expElement(root, "div", "xp-heading"), weapon);
  }
  let row;
  const offers = expStoreOffers(store, expMenu.page, player);
  offers.forEach((offer, i) => {
    if (i % 3 === 0) row = expElement(root, "div", "exp-row");
    const selected = expMenu.selection === offer.key;
    const card = expButton(row, "", () => {
      expMenu.selection = offer.key;
      expMenu.receipt = null;
      renderExpeditionLoadout();
      focusExpButton(root.querySelector(".xp-buy:enabled") || root.querySelector(".xp-offer[aria-pressed=true]"), true);
      root.querySelector(".xp-buy").scrollIntoView({ block: "nearest" });
    }, "exp-card xp-offer");
    card.setAttribute("aria-pressed", selected);
    if (offer.weapon) {
      expWeaponImage(card, offer.weapon);
      renderExpWeaponStats(card, expeditionWeapon(player, offer.weapon));
    } else {
      expElement(card, "strong", "", offer.name);
      expElement(card, "small", "", offer.note);
    }
    const cost = expPrice(player, offer.price ?? 0);
    expElement(card, "span", offer.blocked ? "xp-muted" : cost > balance ? "xp-short" : "exp-accent",
      offer.blocked || cost / 100 + " C");
  });
  const chosen = offers.find(item => item.key === expMenu.selection);
  if (chosen) {
    const price = expPrice(player, chosen.price ?? 0);
    const reason = chosen.blocked || (balance < price ? expText("コイン不足","Insufficient coins") : "");
    const label = reason || expText("購入 ","Buy ") + chosen.name + "　/　" + price / 100 + " C";
    if (chosen.mod && !chosen.blocked) {
      const players = chosen.mod.stat==="reloadSpeed" ? game.players : [player];
      for (const p of players) renderUpgradeCharts(root,expeditionWeaponUpgradePreview(p,chosen.mod),
        players.length>1 ? "P"+p.id+" · " : "");
    }
    const buy = expButton(expElement(root, "div", "exp-row"), label, () => {
      if (buy.isConnected && purchaseExpOffer(player, chosen.key, price)) renderExpeditionLoadout();
    }, "xp-buy");
    buy.disabled = !!reason;
  } else expElement(root, "div", "xp-heading", expMenu.receipt || expText("商品を選んで購入を確定してください","Select an item, then confirm your purchase"));
  expButton(expElement(root, "div", "exp-row"), expText("ショップを閉じる","Leave shop"), closeExpeditionLoadout, "exp-tool");
}

function expStorePages() {
  const names = expText(["消耗品","武器","武器別強化"], ["Supplies","Weapons","Upgrades"]);
  return EXP_STORES[expMenu.store].pages.map(i => names[i]);
}

function updateShopInput() {
  for (const player of game.players) {
    const id = player.id;
    pollStandardShopPad(player, "shop",
      delta => setShopSelection(id, game.shopSelection[id] + delta),
      () => buyShopOffer(game.shopSelection[id], id));
  }
}

function updateDuelRewardInput() {
  const player = game.players.find((candidate) => candidate.id === game.duelLoserId);
  if (!player) return;
  pollStandardShopPad(player, "duel", delta => setDuelRewardSelection(game.duelRewardSelection + delta),
    () => chooseDuelReward(game.duelRewardSelection));
}
