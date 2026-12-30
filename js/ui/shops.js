"use strict";

// Shop menus, skill tree, duel rewards and upgrade charts.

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
  resolveExpHint(player, "tree");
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
        if (!heal) unlockExpeditionGrenades();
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
