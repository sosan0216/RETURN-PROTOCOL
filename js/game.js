"use strict";

// Game loop, standard waves, movement, collision, and combat.

function endlessWaveInCycle(wave) {
  return ((wave - 1) % MAX_WAVE) + 1;
}

function endlessLoopForWave(wave) {
  return Math.floor((wave - 1) / MAX_WAVE) + 1;
}

function soloBossHpScale(wave) {
  return wave === 3 ? SOLO_BOSS_HP_SCALE : 0.5;
}

function endlessBossHp(baseHp, wave) {
  const loop = endlessLoopForWave(wave);
  if (loop === 1) return baseHp;
  const firstBossHp = ENEMY_ARCHETYPES.shotgunBoss.hp;
  const lastBossHp = ENEMY_ARCHETYPES.chaosBoss.hp;
  const cycleRise = (lastBossHp - firstBossHp) * ENDLESS_BOSS_CYCLE_PROGRESS;
  const cycleStartHp = lastBossHp + 2 + (loop - 2) * (cycleRise + 2);
  return Math.round(
    cycleStartHp + (baseHp - firstBossHp) * ENDLESS_BOSS_CYCLE_PROGRESS
  );
}

function waveForAttackSpeed() {
  return game.mode === "endless" ? endlessWaveInCycle(game.wave) : game.wave;
}

function startGame(selectedSave = null, destination = null, lab = null) {
  if (lab && (!EXP_DEV || !selectedSave)) return;
  playSfx("ui");
  game.mode = lab ? "expedition" : gameModeSelect.value;
  if (["campaign", "endless"].includes(game.mode)) {
    if (checkpointStartModeSelect.value === "continue") {
      checkpointState = readCheckpoint(game.mode);
      if (!checkpointState) {
        setCheckpointSaveStatus(checkpointSaveIssue || "再開できるチェックポイントがありません。");
        return;
      }
      restartFromCheckpoint();
      startButton.blur();
      return;
    }
    try {
      localStorage.removeItem(checkpointStorageKey(game.mode));
    } catch (error) {
      checkpointSaveIssue = `${checkpointModeName(game.mode)}を新しく開始する前にセーブを消去できません: ${error.message}`;
      setCheckpointSaveStatus(checkpointSaveIssue);
      return;
    }
    checkpointState = null;
    updateCheckpointStartOptions();
  }
  const expeditionStart = game.mode === "expedition";
  let retry = null;
  if (expeditionStart) {
    if (selectedSave) retry = selectedSave;
    else if (game.state === "lost" && game.expedition) retry = {...expSnapshot(),race:game.expedition.race,autoSlot:game.expedition.autoSlot};
    else {
      const mode=checkpointStartModeSelect.value;
      if(["plus","race"].includes(mode)&&!runUnlocked())return;
      if(mode==="plus")return openExpFiles("plus");
      if(mode==="continue"){
        retry=latestAuto().data;
        if(!retry)return updateModeOptions();
      }else if(mode!=="race" && destination===null)return openExpFiles("start");
    }
  }
  const count = lab ? selectedSave.count
    : expeditionStart && game.state === "lost" ? retry.count : Number(playerCountSelect.value);
  let gamepadSlot = 0;
  const control1 = lab?.settings.devices[0] ?? control1Select.value;
  game.players = [
    createPlayer(1, game.mode === "duel" ? 390 : expeditionStart ? 780 : 660,
      game.mode === "duel" ? 420 : expeditionStart ? 500 : 540,
      control1, control1 === "gamepad" ? gamepadSlot++ : null)
  ];
  if (count === 2) {
    const control2 = lab?.settings.devices[1] ?? control2Select.value;
    const [x, y] = game.mode === "duel" ? [1210, 420]
      : expeditionStart ? [820, 500] : [680, 575];
    game.players.push(createPlayer(2, x, y, control2, control2 === "gamepad" ? gamepadSlot++ : null));
  }
  if (game.mode === "duel") game.players.forEach((player) => { player.invulnerable = 1.2; });
  game.enemies = [];
  const defeatHint = expeditionStart && game.state === "lost" && !selectedSave ? game.expedition?.defeatHint : null;
  game.expedition = null;
  if (!expeditionStart) setMapForWave(1);
  if (game.mode === "range") {
    const targetPreset = TARGET_HP_PRESETS.find((preset) => preset.id === rangeTargetPresetSelect.value);
    game.enemies = createRangeTargets(targetPreset || TARGET_HP_PRESETS[0]);
  }
  game.bullets = [];
  game.beams = [];
  game.particles = [];
  game.damageNumbers = [];
  game.score = 0;
  game.deaths = 0;
  game.rankingResultRecorded = false;
  game.endlessDeaths = 0;
  game.duelRewardOffers = [];
  game.duelLoserId = null;
  game.duelWinnerId = null;
  game.duelWins = { 1: 0, 2: 0 };
  checkpointState = null;
  game.shopOffers = [];
  game.wave = 0;
  game.wavePause = expeditionStart || game.mode === "range" || game.mode === "duel" ? 0 : 0.6;
  game.state = "playing";
  game.gamepads.clear();
  shopPanel.classList.add("hidden");
  pausePanel.classList.add("hidden");
  rangeShopPanel.classList.add("hidden");
  duelRewardPanel.classList.add("hidden");
  expeditionLoadoutPanel.classList.add("hidden");
  menu.classList.add("hidden");
  if (expeditionStart) {
    startExpedition(retry, destination, lab);
    if (defeatHint) game.expedition.defeatHint = defeatHint;
  }
  else resetStandardGameplayInput();
  applyMobileTouchLayout();
  updateRangeShopButton();
  if (game.mode === "endless") saveCheckpoint();
  startButton.blur();
}

function createRangeTargets(preset) {
  return [
    { x: 1080, y: 300 },
    { x: 1080, y: 650 },
    { x: 1400, y: 520 },
    { x: 350, y: 560 }
  ].map(({ x, y }) => ({
    x, y, type: "target", targetName: preset.name, hp: preset.hp, maxHp: preset.hp,
    respawnTimer: 0,
    speed: 0, radius: 22, color: "#ffd36e",
    fire: 0, fireCooldown: Infinity, touchCooldown: Infinity
  }));
}

function pauseGame() {
  if (game.state !== "playing") return;
  if (game.expedition?.lab) return expTestLab.open();
  playSfx("pause");
  if (game.mode === "expedition") return openExpeditionLoadout();
  game.state = "paused";
  pausePanel.classList.remove("hidden");
  updateRangeShopButton();
}

function resumeGame() {
  if (game.state !== "paused") return;
  playSfx("resume");
  game.state = "playing";
  pausePanel.classList.add("hidden");
  resetStandardGameplayInput();
  updateRangeShopButton();
}

function returnToMenu() {
  playSfx("ui");
  if (game.mode === "expedition") {
    const lab = game.expedition?.lab;
    if (lab) expTestLab.leaving();
    else if (game.expedition && !game.expedition.race && !game.expedition.testGrants && !saveExpRun()
      && !confirm(expSaveError() + expText(" 保存せず戻りますか？"," Leave without saving?"))) return;
    discardExpMap();
    resetExpInput();
    game.expedition = null;
    applySfxVolume();
    if (!lab) {
      checkpointStartModeSelect.value = "continue";
      updateModeOptions();
    }
    expMenu.held.clear();
    game.enemies = [];
    game.particles = [];
    game.damageNumbers = [];
  }
  game.state = "menu";
  gameOverPanel.classList.add("hidden");
  rankingPanel.classList.add("hidden");
  document.querySelectorAll(".gamepad-focus").forEach((element) => element.classList.remove("gamepad-focus"));
  game.bullets = [];
  game.beams = [];
  game.gamepads.clear();
  // A held across the screen change must not count as another confirm.
  const titlePad = readGamepad(0, 1);
  if (titlePad) game.gamepads.set("menu-confirm-" + titlePad.index, titlePad.confirm);
  keys.clear();
  mouse.down = false;
  mouse.rightDown = false;
  shopPanel.classList.add("hidden");
  pausePanel.classList.add("hidden");
  rangeShopPanel.classList.add("hidden");
  duelRewardPanel.classList.add("hidden");
  expeditionLoadoutPanel.classList.add("hidden");
  rangeShopOpenButton.classList.add("hidden");
  menu.classList.remove("hidden");
}

function restartFromCheckpoint() {
  if (!checkpointState) return startGame();
  game.mode = checkpointState.mode || game.mode;
  game.wave = checkpointState.wave;
  game.deaths = Number.isSafeInteger(checkpointState.deaths)
    ? checkpointState.deaths : checkpointState.endlessDeaths || 0;
  game.rankingResultRecorded = false;
  game.endlessDeaths = game.mode === "endless" ? checkpointState.endlessDeaths || 0 : 0;
  const positions = [[660, 540], [680, 575]];
  game.players = checkpointState.players.map((saved, index) => {
    const [x, y] = positions[index];
    const player = createPlayer(saved.id, x, y, saved.controlType, saved.gamepadSlot);
    player.healCharges = saved.healCharges;
    player.shields = saved.shields;
    player.coins = saved.coins;
    player.upgrades = { ...saved.upgrades };
    for (const itemId of Object.keys(MAX_UPGRADE_LEVELS)) {
      player.upgrades[itemId] = Math.min(player.upgrades[itemId] || 0, upgradeMaxLevel(itemId));
    }
    player.shopPurchases = { ...saved.shopPurchases };
    player.passiveSkill = saved.passiveSkill;
    player.activeSkill = saved.activeSkill;
    return player;
  });
  game.enemies = [];
  game.bullets = [];
  game.beams = [];
  game.particles = [];
  game.damageNumbers = [];
  game.score = checkpointState.score;
  setMapForWave(game.wave + 1);
  game.wavePause = 0.6;
  game.state = "playing";
  resetStandardGameplayInput();
  gameOverPanel.classList.add("hidden");
  game.gamepads.clear();
  shopPanel.classList.add("hidden");
  pausePanel.classList.add("hidden");
  rangeShopPanel.classList.add("hidden");
  duelRewardPanel.classList.add("hidden");
  menu.classList.add("hidden");
  updateRangeShopButton();
}

function createPlayer(id, x, y, controlType, gamepadSlot) {
  return {
    id, x, y, controlType, gamepadSlot, radius: 15, hp: 3, maxHp: 3,
    speed: 235, fireCooldown: 0, beamDamageCooldown: 0, beamHeat: 0, beamOverheat: 0,
    parryTimer: 0, parryLock: 0,
    invulnerable: 0, dead: false, facing: id === 1 ? 0 : Math.PI,
    aimAngle: id === 1 ? 0 : Math.PI, touchTarget:null, aimTarget: null, autoAimHeld: false, autoAimTarget: null,
    autoAimSelection: null, autoAimLatched: false, aimButtonDown: false, aimSelectionDeflected: false,
    vaultCooldown: 0, vaultTimer: 0, vaultKeyDown: false,
    healCharges: 1, shields: 0, healKeyDown: false,
    coins: 0, upgrades: { damage: 0, fireRate: 0, spread: 0, homing: 0, beam: 0, ricochet: 0, piercing: 0 },
    shopPurchases: {},
    shieldWidth: 25,
    passiveSkill: null, activeSkill: null, activeCooldown: 0,
    activeParryTimer: 0, armorPulse: 0, skillKeyDown: false,
    expeditionLoadout: game.mode === "expedition" ? createExpeditionLoadout() : null
  };
}

function useHealing(player) {
  if (player.expTraining) return false;
  const unlimited = game.expedition?.lab && expTestLab.assist("healing");
  if (player.dead || (!unlimited && player.healCharges <= 0) || player.hp >= player.maxHp) return false;
  playSfx("heal", player.id);
  if (game.mode === "expedition") {
    healExpPlayer(player, 3, true);
    if (!expeditionCards.medkitUsed(player) && !unlimited) player.healCharges--;
    saveExpRun();
  } else {
    player.healCharges--;
    player.hp = player.maxHp;
  }
  burst(player.x, player.y, "#72e6d0", 12);
  return true;
}

function addHealStock(player) {
  if (player.healCharges < 2) player.healCharges++;
  else player.shields++;
}

function spreadPattern(level) {
  const pelletCount = 1 + level * 2;
  if (pelletCount <= 1) return { pelletCount, spacing: 0 };
  const spreadLevel = Math.min(level, 2);
  const totalAngle = 0.13 * (1 + spreadLevel * 0.2) * (2 * spreadLevel);
  return { pelletCount, spacing: totalAngle / (pelletCount - 1) };
}

function basePlayerShotDamage(level) {
  return 1 + level * .5;
}

function playerShotInterval(level) {
  return Math.max(.07,.28*Math.pow(.85,level));
}

function playerBeamInterval(beam,fireRate) {
  return Math.max(.08,.24*Math.pow(.9,beam-1)*Math.pow(.85,fireRate));
}

function reviveDeadPlayersAtCheckpoint() {
  for (const player of game.players) {
    if (!player.dead) continue;
    let spawn = null;
    for (let distance = 0; distance <= WORLD.width && !spawn; distance += NAV_CELL) {
      for (let direction = 0; direction < 8; direction++) {
        const angle = direction * Math.PI / 4;
        const x = clamp(WORLD.width / 2 + Math.cos(angle) * distance, 50, WORLD.width - 50);
        const y = clamp(WORLD.height / 2 + Math.sin(angle) * distance, 50, WORLD.height - 50);
        const overlapsPlayer = game.players.some((other) =>
          other !== player && !other.dead
          && Math.hypot(other.x - x, other.y - y) < other.radius + player.radius + 8
        );
        if (!blocked(x, y, player.radius) && !overlapsPlayer) {
          spawn = { x, y };
          break;
        }
      }
    }
    if (!spawn) throw new Error(`Could not find a safe checkpoint spawn for player ${player.id}.`);
    player.x = spawn.x;
    player.y = spawn.y;
    player.dead = false;
    player.hp = player.maxHp;
    player.invulnerable = 1.2;
    player.parryTimer = 0;
    player.parryLock = 0;
    player.activeParryTimer = 0;
    burst(player.x, player.y, player.id === 1 ? "#72e6d0" : "#6eafff", 12);
  }
}

function swordParry(player, target, contact = false) {
  if (game.mode !== "expedition" || !game.expedition?.meleeEffects.length
    || player.dead || expeditionWeaponId(player) !== "sword") return false;
  const dx = target.x - player.x, dy = target.y - player.y;
  const distance = Math.hypot(dx, dy);
  return game.expedition.meleeEffects.find(fx => {
    // Include the initial hit and forward swing, exclude the fading trail.
    if (fx.owner !== player.id || fx.maxLife - fx.life > 0.235) return false;
    if (!contact && distance > fx.range + target.radius) return false;
    const delta = Math.atan2(dy, dx) - fx.angle;
    return Math.cos(delta) >= Math.cos(fx.arc / 2)
      && canMoveDirect(player.x, player.y, target.x, target.y, 2);
  });
}

function parryEnemyContact(player, enemy) {
  if (!player || player.dead) return false;
  const swing = player.parryTimer <= 0 && player.activeParryTimer <= 0 && swordParry(player, enemy, true);
  if (player.parryTimer <= 0 && player.activeParryTimer <= 0 && !swing) return false;
  if (enemy.hp > 0) {
    achievements.parry();
    if (game.expedition?.lab) expTestLab.parry(player);
    queueExpeditionParryShockwave(player, swing ? "sword" : player.parryTimer > 0 ? "manual" : "auto");
    if (!enemy.training) expeditionCards.parrySucceeded(player, swing);
  }
  damageEnemy(enemy, expeditionCards.attackDamage(player, CONTACT_PARRY_DAMAGE * expFactor(player, "parry")), null,
    null, player.id, "parryDamage");
  playSfx("parry", player.id);
  burst(player.x, player.y, "#72e6d0", 8);
  if (enemy.hp > 0) {
    const direction = normalize(enemy.x - player.x, enemy.y - player.y);
    moveEntity(enemy, direction.x * CONTACT_PARRY_KNOCKBACK, direction.y * CONTACT_PARRY_KNOCKBACK, enemy.radius);
    enemy.pathTimer = 0;
    enemy.pathGoalX = NaN;
    enemy.stuckTimer = 0;
  }
  return true;
}

function triggerParry(player) {
  if (!player || player.dead || player.parryLock > 0 || game.state !== "playing" || game.mode === "shield") return;
  player.parryTimer = PARRY_WINDOW;
  player.parryLock = 0.48 * (expeditionCards.parryModifiers(player)?.cooldown ?? 1);
  expeditionCards.parryStarted(player);
  burst(player.x, player.y, "#72e6d0", 5);
}

function expParryCue(player) {
  if (player.parryLock > 0) return false;
  const practice = player.expTraining, practiceShot = practice?.shot;
  if (practiceShot?.owner === "enemy") {
    const speed = Math.hypot(practiceShot.vx,practiceShot.vy);
    if (practice.kind !== "parry") return Math.hypot(practiceShot.x-player.x, practiceShot.y-player.y)
      <= player.radius + 17 + speed*PARRY_WINDOW;
    return rayCircleDistance(practiceShot.x,practiceShot.y,practiceShot.vx/speed,practiceShot.vy/speed,
      player.x,player.y,player.radius+17) <= Math.min(PARRY_WINDOW,practiceShot.life)*speed;
  }
  const incoming = game.bullets.some(b => {
    if (b.owner !== "enemy" || b.life <= 0 || b.hitPlayers?.has(player.id)) return false;
    const speed = Math.hypot(b.vx,b.vy);
    const time = Math.min(PARRY_WINDOW,b.life) - (b.launchDelay || 0);
    if (!speed || time <= 0) return false;
    const dx = b.vx/speed, dy = b.vy/speed;
    const hit = rayCircleDistance(b.x,b.y,dx,dy,player.x,player.y,player.radius+b.radius+PARRY_PROJECTILE_PADDING);
    return hit <= time*speed && hit < expeditionWallDistance(b.x,b.y,dx,dy,b.radius,hit);
  });
  return incoming || game.enemies.some(e => {
    if (e.hp <= 0 || e.type === "target" || e.leader || e.state === "intro" || e.state === "shift") return false;
    const x = player.x-e.x, y = player.y-e.y;
    const distance = Math.hypot(x,y);
    if (e.bossId === "hidden") {
      if (e.state === "warn" && e.attack === "slash" && e.time <= PARRY_WINDOW) {
        return distance <= 140 && Math.cos(Math.atan2(y,x)-e.angle) >= .32 && hasClearShot(e,player);
      }
      if (e.state === "lunge" || (e.state === "warn" && e.attack === "lunge")) {
        const wait = e.state === "warn" ? e.time : 0;
        const travel = Math.min(e.lane,(PARRY_WINDOW-wait)*(e.phase===2 ? 1320 : 1110));
        return travel > 0 && (e.state !== "lunge" || !e.struck?.has(player.id))
          && rayCircleDistance(e.x,e.y,Math.cos(e.angle),Math.sin(e.angle),player.x,player.y,54) <= travel
          && hasClearShot(e,player);
      }
      return false;
    }
    const radius = player.radius+e.radius+(e.regional ? 0 : 2);
    if (e.touchCooldown > PARRY_WINDOW * game.expedition.scale.rate) return false;
    if (distance <= radius) return true;
    const travel = (e.speed || 0) * PARRY_WINDOW;
    return distance <= radius+travel
      && rayCircleDistance(e.x,e.y,e.moveDirX || 0,e.moveDirY || 0,player.x,player.y,radius) <= travel
      && hasClearShot(e,player);
  });
}

function activateSkill(player, movement) {
  if (!player || player.dead || game.state !== "playing") return;
  const practice = player.expTraining;
  const skill = player.activeSkill || (practice?.kind === "skill" ? "dodge" : null);
  if (!skill || (game.mode === "shield" && skill === "armor")) return;
  if (practice) {
    if (practice.kind !== "skill" || practice.readyAt > game.expedition.seconds) return;
    practice.skillEffects ??= {start:game.expedition.seconds, activeParryTimer:player.activeParryTimer,
      armorPulse:player.armorPulse, invulnerable:player.invulnerable};
    practice.readyAt = game.expedition.seconds + 3;
    practice.complete = true;
  } else if (!expeditionCards.skillReady(player)) return;
  playSfx("skill", player.id);
  const duration = game.mode === "expedition" ? expSkillDuration(player, skill) : 0;
  const dual = !practice && game.mode === "expedition" && expeditionCards.skillStarted(player, player.x, player.y, duration);
  if (!practice && !dual) player.activeCooldown = game.mode === "expedition"
    ? (game.expedition.lab && expTestLab.assist("cooldown") ? 0 : expSkillCooldown(player)) : 10;
  if (skill === "autoParry") {
    player.activeParryTimer = duration || expAutoParryDuration(player);
    burst(player.x, player.y, "#fff08a", 14);
  } else if (skill === "dodge") {
    const direction = Math.hypot(movement.x, movement.y) > 0.1
      ? normalize(movement.x, movement.y)
      : { x: Math.cos(player.aimAngle), y: Math.sin(player.aimAngle) };
    let x = player.x, y = player.y;
    const reach = 120 * expFactor(player, "range");
    for (let step = 8; step < reach + 8; step += 8) {
      const distance = Math.min(step, reach);
      const nextX = player.x + direction.x * distance;
      const nextY = player.y + direction.y * distance;
      if (blocked(nextX, nextY, player.radius)) break;
      x = nextX;
      y = nextY;
    }
    player.x = x;
    player.y = y;
    player.invulnerable = Math.max(player.invulnerable, duration || .25 * expFactor(player, "duration"));
    burst(x, y, "#8fe9ff", 12);
  } else if (skill === "armor") {
    const shieldRadius = armorRadius(player);
    for (const bullet of game.bullets) {
      if (bullet.owner === "enemy" && Math.hypot(bullet.x - player.x, bullet.y - player.y) <= shieldRadius) {
        bullet.life = 0;
      }
    }
    const pelletCount = 18;
    const damage = game.mode === "expedition" ? expeditionCards.attackDamage(player, 1.5) : 1 + player.upgrades.damage * 0.5;
    for (let i = 0; i < pelletCount; i++) {
      const angle = i / pelletCount * Math.PI * 2;
      const speed = 390;
      game.bullets.push({
        practiceOwner: practice ? player.id : undefined,
        x: player.x + Math.cos(angle) * 20,
        y: player.y + Math.sin(angle) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 5, owner: "player",
        ownerPlayerId: player.id,
        damage,
        muzzleDistance: game.mode === "expedition" ? 20 : 0,
        life: 1.4, color: player.id === 1 ? "#72e6d0" : "#6eafff"
      });
    }
    player.armorPulse = duration || armorDuration(player);
    burst(player.x, player.y, "#8fe9ff", 18);
  }
  if (dual) saveExpRun();
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalize(x, y) {
  const length = Math.hypot(x, y);
  return length > 0.001 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
}

function circleRect(x, y, radius, rect) {
  const nearestX = clamp(x, rect.x, rect.x + rect.w);
  const nearestY = clamp(y, rect.y, rect.y + rect.h);
  const dx = x - nearestX;
  const dy = y - nearestY;
  return dx * dx + dy * dy < radius * radius;
}

function closestPointOnSegment(x, y, segment) {
  const dx = segment.x2 - segment.x1;
  const dy = segment.y2 - segment.y1;
  const lengthSquared = dx * dx + dy * dy;
  const progress = lengthSquared > 0
    ? clamp(((x - segment.x1) * dx + (y - segment.y1) * dy) / lengthSquared, 0, 1)
    : 0;
  const pointX = segment.x1 + dx * progress;
  const pointY = segment.y1 + dy * progress;
  return { x: pointX, y: pointY, progress, distance: Math.hypot(x - pointX, y - pointY) };
}

function blocked(x, y, radius) {
  if (x - radius < 34 || y - radius < 34 || x + radius > WORLD.width - 34 || y + radius > WORLD.height - 34) return true;
  return obstacles.some((rect) => circleRect(x, y, radius, rect));
}

function canMoveDirect(x1, y1, x2, y2, radius) {
  if (blocked(x2, y2, radius)) return false;
  const deltaX = x2 - x1;
  const deltaY = y2 - y1;
  const distance = Math.hypot(deltaX, deltaY);
  if (distance < 1) return true;
  const dirX = deltaX / distance;
  const dirY = deltaY / distance;
  const step = Math.max(4, Math.min(10, radius * 0.45));
  for (const rect of obstacles) {
    const broadHit = rayRectDistance(x1, y1, dirX, dirY, rect, radius + 1);
    if (!broadHit || broadHit.entry > distance) continue;
    const start = Math.max(0, broadHit.entry - 2);
    const end = Math.min(distance, broadHit.exit + 2);
    for (let along = start; along <= end; along += step) {
      if (circleRect(x1 + dirX * along, y1 + dirY * along, radius, rect)) return false;
    }
    if (circleRect(x2, y2, radius, rect)) return false;
  }
  return true;
}

function moveEntity(entity, dx, dy, radius) {
  if (!blocked(entity.x + dx, entity.y, radius)) entity.x += dx;
  if (!blocked(entity.x, entity.y + dy, radius)) entity.y += dy;
}

function rayRectDistance(x, y, dx, dy, rect, padding, minExit = 0.05) {
  const bounds = [
    [x, dx, rect.x - padding, rect.x + rect.w + padding],
    [y, dy, rect.y - padding, rect.y + rect.h + padding]
  ];
  let entry = -Infinity;
  let exit = Infinity;
  for (const [origin, direction, min, max] of bounds) {
    if (Math.abs(direction) < 0.0001) {
      if (origin < min || origin > max) return null;
      continue;
    }
    let near = (min - origin) / direction;
    let far = (max - origin) / direction;
    if (near > far) [near, far] = [far, near];
    entry = Math.max(entry, near);
    exit = Math.min(exit, far);
    if (entry > exit) return null;
  }
  if (exit <= minExit) return null;
  return { entry: Math.max(0, entry), exit };
}

function hasClearShot(source, target) {
  const deltaX = target.x - source.x;
  const deltaY = target.y - source.y;
  const distance = Math.hypot(deltaX, deltaY);
  const direction = normalize(deltaX, deltaY);
  const startX = source.x + direction.x * (source.radius + 3);
  const startY = source.y + direction.y * (source.radius + 3);
  const shotDistance = distance - source.radius - target.radius - 3;
  if (shotDistance <= 0) return true;
  return !obstacles.some((rect) => {
    const hit = rayRectDistance(startX, startY, direction.x, direction.y, rect, 8);
    return hit && hit.entry < shotDistance;
  });
}

function attemptWallVault(player, movement) {
  if (player.vaultCooldown > 0) return false;
  const direction = Math.hypot(movement.x, movement.y) > 0.1
    ? normalize(movement.x, movement.y)
    : { x: Math.cos(player.aimAngle), y: Math.sin(player.aimAngle) };
  let nearestWall = null;
  for (const rect of obstacles) {
    const hit = rayRectDistance(player.x, player.y, direction.x, direction.y, rect, player.radius + 1);
    if (hit && hit.entry <= 48 && hit.exit <= 280 && (!nearestWall || hit.entry < nearestWall.entry)) {
      nearestWall = hit;
    }
  }
  if (!nearestWall) return false;

  const startX = player.x;
  const startY = player.y;
  for (let clearance = 6; clearance <= 54; clearance += 8) {
    const distance = nearestWall.exit + clearance;
    const x = startX + direction.x * distance;
    const y = startY + direction.y * distance;
    if (blocked(x, y, player.radius)) continue;
    player.x = x;
    player.y = y;
    player.vaultCooldown = 0.9;
    player.vaultTimer = 0.2;
    playSfx("vault", player.id);
    burst(startX, startY, "#72e6d0", 7);
    burst(x, y, "#72e6d0", 10);
    return true;
  }
  return false;
}

function getWalkability(radius) {
  const key = Math.ceil(radius);
  if (walkabilityCache.has(key)) return walkabilityCache.get(key);
  const grid = new Uint8Array(NAV_COLS * NAV_ROWS);
  for (let row = 0; row < NAV_ROWS; row++) {
    for (let col = 0; col < NAV_COLS; col++) {
      const x = col * NAV_CELL + NAV_CELL / 2;
      const y = row * NAV_CELL + NAV_CELL / 2;
      if (!blocked(x, y, radius + 2)) grid[row * NAV_COLS + col] = 1;
    }
  }
  walkabilityCache.set(key, grid);
  return grid;
}

function nearestWalkableCell(grid, col, row) {
  let nearest = -1;
  let nearestDistance = Infinity;
  for (let index = 0; index < grid.length; index++) {
    if (!grid[index]) continue;
    const cellCol = index % NAV_COLS;
    const cellRow = Math.floor(index / NAV_COLS);
    const dx = cellCol - col;
    const dy = cellRow - row;
    const distance = dx * dx + dy * dy;
    if (distance < nearestDistance) {
      nearest = index;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function findPath(startX, startY, radius, goal) {
  const grid = getWalkability(radius);
  const startCol = clamp(Math.floor(startX / NAV_CELL), 0, NAV_COLS - 1);
  const startRow = clamp(Math.floor(startY / NAV_CELL), 0, NAV_ROWS - 1);
  const goalCol = clamp(Math.floor(goal.x / NAV_CELL), 0, NAV_COLS - 1);
  const goalRow = clamp(Math.floor(goal.y / NAV_CELL), 0, NAV_ROWS - 1);
  const start = nearestWalkableCell(grid, startCol, startRow);
  const finish = nearestWalkableCell(grid, goalCol, goalRow);
  if (start < 0 || finish < 0 || start === finish) return [];

  const previous = new Int32Array(grid.length);
  previous.fill(-1);
  const visited = new Uint8Array(grid.length);
  const queue = new Int32Array(grid.length);
  const directions = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1]
  ];
  let head = 0, tail = 0;
  queue[tail++] = start;
  visited[start] = 1;

  while (head < tail && !visited[finish]) {
    const current = queue[head++];
    const col = current % NAV_COLS;
    const row = Math.floor(current / NAV_COLS);
    for (const [dx, dy] of directions) {
      const nextCol = col + dx;
      const nextRow = row + dy;
      if (nextCol < 0 || nextCol >= NAV_COLS || nextRow < 0 || nextRow >= NAV_ROWS) continue;
      const next = nextRow * NAV_COLS + nextCol;
      if (visited[next] || !grid[next]) continue;
      if (dx && dy && (!grid[row * NAV_COLS + nextCol] || !grid[nextRow * NAV_COLS + col])) continue;
      visited[next] = 1;
      previous[next] = current;
      queue[tail++] = next;
    }
  }

  if (!visited[finish]) return [];
  const path = [];
  for (let current = finish; current !== start; current = previous[current]) {
    if (current < 0) return [];
    path.push({
      x: (current % NAV_COLS) * NAV_CELL + NAV_CELL / 2,
      y: Math.floor(current / NAV_COLS) * NAV_CELL + NAV_CELL / 2
    });
  }
  path.reverse();
  return path;
}

function setMapForWave(wave) {
  const mapIndex = Math.floor(Math.max(0, wave - 1) / 3) % MAPS.length;
  if (game.mapIndex === mapIndex && obstacles === MAPS[mapIndex].obstacles) return;
  game.mapIndex = mapIndex;
  obstacles = MAPS[mapIndex].obstacles;
  walkabilityCache.clear();
}

function simplifyEnemyPath(path, startX, startY, radius) {
  if (path.length < 2) return path;
  const simplified = [];
  let anchorX = startX;
  let anchorY = startY;
  let startIndex = 0;
  while (startIndex < path.length) {
    let farthest = startIndex;
    for (let candidate = path.length - 1; candidate > startIndex; candidate--) {
      if (canMoveDirect(anchorX, anchorY, path[candidate].x, path[candidate].y, radius)) {
        farthest = candidate;
        break;
      }
    }
    const waypoint = path[farthest];
    simplified.push(waypoint);
    anchorX = waypoint.x;
    anchorY = waypoint.y;
    startIndex = farthest + 1;
  }
  return simplified;
}

function enemyPathCost(path, startX, startY, goal) {
  let cost = 0;
  let x = startX;
  let y = startY;
  for (const waypoint of path) {
    cost += Math.hypot(waypoint.x - x, waypoint.y - y);
    x = waypoint.x;
    y = waypoint.y;
  }
  return cost + Math.hypot(goal.x - x, goal.y - y);
}

function enemyWaypoint(enemy, goal, dt) {
  if (enemy.recoveryTimer > 0) {
    enemy.recoveryTimer = Math.max(0, enemy.recoveryTimer - dt);
    if (enemy.recoveryTimer > 0 && enemy.recoveryGoal) goal = enemy.recoveryGoal;
    else enemy.recoveryGoal = null;
  }

  if (canMoveDirect(enemy.x, enemy.y, goal.x, goal.y, enemy.radius)) {
    enemy.path = [];
    enemy.pathIndex = 0;
    enemy.pathGoalX = goal.x;
    enemy.pathGoalY = goal.y;
    return goal;
  }

  enemy.pathTimer -= dt;
  while (enemy.pathIndex < enemy.path.length) {
    const current = enemy.path[enemy.pathIndex];
    if (Math.hypot(current.x - enemy.x, current.y - enemy.y) > NAV_CELL * 0.42) break;
    enemy.pathIndex++;
  }
  const hasRoute = enemy.pathIndex < enemy.path.length;
  const nextWaypoint = hasRoute ? enemy.path[enemy.pathIndex] : null;
  const routeBlocked = !!nextWaypoint
    && !canMoveDirect(enemy.x, enemy.y, nextWaypoint.x, nextWaypoint.y, enemy.radius);
  const targetShifted = !Number.isFinite(enemy.pathGoalX) || !Number.isFinite(enemy.pathGoalY)
    || Math.hypot(goal.x - enemy.pathGoalX, goal.y - enemy.pathGoalY) > NAV_CELL * 2.25;
  const shouldRepath = routeBlocked || enemy.pathTimer <= 0 && (!hasRoute || targetShifted);

  if (shouldRepath) {
    const candidate = simplifyEnemyPath(
      findPath(enemy.x, enemy.y, enemy.radius, goal), enemy.x, enemy.y, enemy.radius
    );
    const currentRoute = hasRoute ? enemy.path.slice(enemy.pathIndex) : [];
    const currentCost = hasRoute ? enemyPathCost(currentRoute, enemy.x, enemy.y, goal) : Infinity;
    const candidateCost = candidate.length ? enemyPathCost(candidate, enemy.x, enemy.y, goal) : Infinity;
    const clearlyBetter = candidate.length > 0 && candidateCost + NAV_CELL * 1.5 < currentCost;
    if (routeBlocked || !hasRoute || clearlyBetter) {
      enemy.path = candidate;
      enemy.pathIndex = 0;
    }
    enemy.pathGoalX = goal.x;
    enemy.pathGoalY = goal.y;
    enemy.pathGoalIndex = Math.floor(goal.y / NAV_CELL) * NAV_COLS + Math.floor(goal.x / NAV_CELL);
    enemy.pathTimer = enemy.pathInterval || 0.8;
  }

  while (enemy.pathIndex < enemy.path.length) {
    const waypoint = enemy.path[enemy.pathIndex];
    if (Math.hypot(waypoint.x - enemy.x, waypoint.y - enemy.y) > NAV_CELL * 0.42) return waypoint;
    enemy.pathIndex++;
  }
  return canMoveDirect(enemy.x, enemy.y, goal.x, goal.y, enemy.radius) ? goal : null;
}

function nearestEnemy(x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const enemy of game.enemies) {
    if (enemy.hp <= 0) continue;
    const d = Math.hypot(enemy.x - x, enemy.y - y);
    if (d < bestDistance) { bestDistance = d; best = enemy; }
  }
  return best;
}

function nearestOpponent(player) {
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of game.players) {
    if (candidate.id === player.id || candidate.dead) continue;
    const distance = Math.hypot(candidate.x - player.x, candidate.y - player.y);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

function targetAlongAim(player, angle) {
  if (game.mode !== "duel") return enemyAlongAim(player, angle);
  const target = nearestOpponent(player);
  if (!target) return null;
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const forward = dx * dirX + dy * dirY;
  const crossTrack = Math.abs(dx * dirY - dy * dirX);
  return forward > 0 && forward <= 1200 && crossTrack <= target.radius + 18 ? target : null;
}

function enemyAlongAim(player, angle) {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  let best = null;
  let bestDistance = Infinity;
  for (const enemy of game.enemies) {
    if (enemy.hp <= 0) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const forward = dx * dirX + dy * dirY;
    const crossTrack = Math.abs(dx * dirY - dy * dirX);
    if (forward <= 0 || forward > 800 || crossTrack > enemy.radius + 18) continue;
    if (forward < bestDistance) {
      best = enemy;
      bestDistance = forward;
    }
  }
  return best;
}

function nearestPlayer(x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of game.players) {
    if (player.dead) continue;
    const d = Math.hypot(player.x - x, player.y - y);
    if (d < bestDistance) { bestDistance = d; best = player; }
  }
  return best;
}

function enemyTarget(enemy, dt) {
  const livingTarget = game.players.find((player) => player.id === enemy.targetPlayerId && !player.dead);
  const nearest = nearestPlayer(enemy.x, enemy.y);
  if (!nearest) return null;
  let livingPlayers = 0;
  for (const player of game.players) if (!player.dead) livingPlayers++;
  if (livingPlayers < 2) {
    enemy.targetPlayerId = nearest.id;
    enemy.targetLockTimer = 0.8;
    return nearest;
  }
  if (!livingTarget) {
    const wasAssigned = Number.isSafeInteger(enemy.targetPlayerId);
    enemy.targetPlayerId = nearest.id;
    enemy.targetLockTimer = 1.15 + Math.random() * 0.3;
    if (wasAssigned) {
      enemy.pathTimer = 0;
      enemy.pathGoalX = NaN;
    }
    return nearest;
  }
  enemy.targetLockTimer = Math.max(0, enemy.targetLockTimer - dt);
  if (enemy.targetLockTimer <= 0) {
    if (nearest.id !== livingTarget.id) {
      const currentDistance = Math.hypot(livingTarget.x - enemy.x, livingTarget.y - enemy.y);
      const nearestDistance = Math.hypot(nearest.x - enemy.x, nearest.y - enemy.y);
      const clearlyCloser = nearestDistance + 110 < currentDistance
        && nearestDistance < currentDistance * 0.8;
      if (clearlyCloser) {
        enemy.targetPlayerId = nearest.id;
        enemy.pathTimer = 0;
        enemy.pathGoalX = NaN;
      }
    }
    enemy.targetLockTimer = 0.9 + Math.random() * 0.35;
  }
  return game.players.find((player) => player.id === enemy.targetPlayerId && !player.dead) || nearest;
}

function enemyEchoTarget(enemy, echoes) {
  if (!echoes || enemy.type === "boss" || enemy.bossId || enemy.training || enemy.type === "healer") return null;
  const nearest = nearestPlayer(enemy.x, enemy.y);
  if (!nearest) return null;
  let closest = Math.hypot(nearest.x - enemy.x, nearest.y - enemy.y);
  let target = null;
  for (const echo of echoes) {
    const distance = Math.hypot(echo.x - enemy.x, echo.y - enemy.y);
    if (distance >= closest || distance > echo.lureRange || !hasClearShot(enemy, echo)) continue;
    closest = distance;
    target = echo;
  }
  return target;
}

function bossMovementGoal(enemy, target, distance, dt) {
  const variant = enemy.variant || "shotgun";
  const direct = { x: target.x, y: target.y };
  const away = normalize(enemy.x - target.x, enemy.y - target.y);
  const radialGoal = (range, direction = away) => ({
    x: clamp(target.x + direction.x * range, 55, WORLD.width - 55),
    y: clamp(target.y + direction.y * range, 55, WORLD.height - 55)
  });
  const orbitGoal = (range, angle) => ({
    x: clamp(target.x + Math.cos(angle) * range, 55, WORLD.width - 55),
    y: clamp(target.y + Math.sin(angle) * range, 55, WORLD.height - 55)
  });
  const getOrbit = (key, holdDuration, speed) => {
    enemy[key] = (enemy[key] || Math.random() * holdDuration) - dt;
    if (!Number.isFinite(enemy.orbitAngle)) enemy.orbitAngle = Math.atan2(enemy.y - target.y, enemy.x - target.x);
    if (!Number.isFinite(enemy.orbitDirection)) enemy.orbitDirection = Math.random() < 0.5 ? -1 : 1;
    if (enemy[key] <= 0) {
      enemy.orbitDirection *= -1;
      enemy[key] = holdDuration;
    }
    enemy.orbitAngle += enemy.orbitDirection * speed * dt;
    return orbitGoal(BOSS_MOVE.splitter.orbitDistance, enemy.orbitAngle);
  };

  if (variant === "shotgun") {
    const settings = BOSS_MOVE.shotgun;
    enemy.bossPauseTimer = Math.max(0, (enemy.bossPauseTimer || 0) - dt);
    if (distance < settings.retreatDistance) {
      return { goal: radialGoal(settings.retreatDistance, away), factor: -settings.retreatFactor };
    }
    return { goal: direct, factor: enemy.bossPauseTimer > 0 ? 0 : 1 };
  }
  if (variant === "splitter") {
    const settings = BOSS_MOVE.splitter;
    if (distance > settings.outerDistance) return { goal: direct, factor: 1 };
    if (distance < settings.innerDistance) return { goal: radialGoal(settings.innerDistance), factor: -settings.retreatFactor };
    const goal = getOrbit("orbitDirectionTimer", settings.directionHold, settings.orbitSpeed);
    return { goal, factor: 1, fallback: direct };
  }
  if (variant === "beam") {
    const attacking = enemy.beamFiring
      || enemy.beamOverheat <= 0 && enemy.fireCooldown <= BOSS_MOVE.beam.windupStop;
    enemy.beamMoveGoal = enemy.beamMoveGoal || radialGoal(BOSS_MOVE.beam.holdDistance);
    if (!attacking && (enemy.beamMoveTimer || 0) <= 0) {
      enemy.beamMoveGoal = radialGoal(BOSS_MOVE.beam.moveDistance + Math.random() * BOSS_MOVE.beam.moveDistanceRange);
      enemy.beamMoveTimer = BOSS_MOVE.beam.moveEvery + Math.random() * BOSS_MOVE.beam.moveEveryRange;
    }
    enemy.beamMoveTimer = Math.max(0, (enemy.beamMoveTimer || 0) - dt);
    return { goal: enemy.beamMoveGoal, factor: attacking ? 0 : 1, fallback: direct };
  }
  if (variant === "mirror") {
    if (enemy.mirrorUpgrades?.beam > 0 && (enemy.beamFiring
      || enemy.beamOverheat <= 0 && enemy.fireCooldown <= BOSS_MOVE.beam.windupStop)) {
      return { goal: radialGoal(BOSS_MOVE.beam.holdDistance), factor: 0 };
    }
    const previous = enemy.mirrorFollowSample || { x: target.x, y: target.y };
    const rawVX = (target.x - previous.x) / Math.max(dt, 0.001);
    const rawVY = (target.y - previous.y) / Math.max(dt, 0.001);
    enemy.mirrorFollowVX = (enemy.mirrorFollowVX || 0) * (1 - BOSS_MOVE.mirror.followSmoothing)
      + rawVX * BOSS_MOVE.mirror.followSmoothing;
    enemy.mirrorFollowVY = (enemy.mirrorFollowVY || 0) * (1 - BOSS_MOVE.mirror.followSmoothing)
      + rawVY * BOSS_MOVE.mirror.followSmoothing;
    enemy.mirrorFollowSample = { x: target.x, y: target.y };
    enemy.mirrorRepositionTimer = (enemy.mirrorRepositionTimer ?? 0) - dt;
    if (!Number.isFinite(enemy.mirrorMoveAngle)) {
      enemy.mirrorMoveAngle = Math.atan2(enemy.y - target.y, enemy.x - target.x);
    }
    if (enemy.mirrorRepositionTimer <= 0) {
      const followAngle = Math.hypot(enemy.mirrorFollowVX, enemy.mirrorFollowVY) > BOSS_MOVE.mirror.followSpeedThreshold
        ? Math.atan2(enemy.mirrorFollowVY, enemy.mirrorFollowVX) + Math.PI
        : enemy.mirrorMoveAngle + Math.PI * 0.5;
      enemy.mirrorMoveAngle = followAngle + (enemy.mirrorMoveAngle > followAngle ? -1 : 1)
        * (BOSS_MOVE.mirror.angleOffset + Math.random() * BOSS_MOVE.mirror.angleOffsetRange);
      enemy.mirrorRepositionTimer = BOSS_MOVE.mirror.repositionEvery;
    }
    if (distance < BOSS_MOVE.mirror.retreatDistance) {
      return { goal: radialGoal(BOSS_MOVE.mirror.retreatRange), factor: -BOSS_MOVE.mirror.retreatFactor };
    }
    return { goal: orbitGoal(BOSS_MOVE.mirror.orbitDistance, enemy.mirrorMoveAngle), factor: 1, fallback: direct };
  }
  if (variant === "armorSplitter") {
    const armored = enemy.armorPulse > 0;
    const range = armored ? BOSS_MOVE.armorSplitter.armoredDistance : BOSS_MOVE.armorSplitter.agileDistance;
    if (distance < range - BOSS_MOVE.armorSplitter.innerMargin) {
      return { goal: radialGoal(range), factor: -BOSS_MOVE.armorSplitter.retreatFactor };
    }
    return { goal: direct, factor: armored ? BOSS_MOVE.armorSplitter.armoredSpeed : BOSS_MOVE.armorSplitter.agileSpeed };
  }
  if (variant === "airstrikeArmor") {
    const settings = BOSS_MOVE.airstrike;
    enemy.airstrikeMoveTimer = (enemy.airstrikeMoveTimer ?? 0) - dt;
    if (!Number.isFinite(enemy.airstrikeMoveAngle)) enemy.airstrikeMoveAngle = Math.atan2(enemy.y - target.y, enemy.x - target.x);
    if (enemy.airstrikeMoveTimer <= 0) {
      enemy.airstrikeMoveAngle += Math.PI
        * (settings.directionStep + Math.random() * settings.directionStepRange);
      enemy.airstrikeMoveAngle = Math.atan2(Math.sin(enemy.airstrikeMoveAngle), Math.cos(enemy.airstrikeMoveAngle));
      enemy.airstrikeMoveTimer = settings.repositionEvery;
    }
    const safeGoal = {
      x: clamp(target.x + Math.cos(enemy.airstrikeMoveAngle) * settings.keepDistance,
        settings.edgeMargin, WORLD.width - settings.edgeMargin),
      y: clamp(target.y + Math.sin(enemy.airstrikeMoveAngle) * settings.keepDistance,
        settings.edgeMargin, WORLD.height - settings.edgeMargin)
    };
    const inAttack = enemy.airstrikes.some((strike) => !strike.detonated);
    if (distance < settings.closeDistance) {
      return { goal: radialGoal(settings.retreatRange), factor: -settings.retreatFactor };
    }
    return { goal: safeGoal, factor: inAttack ? 0 : 1, fallback: direct };
  }
  if (variant === "chaos") {
    const settings = BOSS_MOVE.chaos;
    if (enemy.chaosAttack === "beam" || enemy.chaosAttack === "mirrorBeam") {
      enemy.chaosMovePattern = "hold";
      enemy.chaosMoveTimer = Math.max(enemy.chaosMoveTimer || 0, 0.6);
      return { goal: radialGoal(settings.holdDistance), factor: 0 };
    }
    enemy.chaosMoveTimer = (enemy.chaosMoveTimer ?? 0) - dt;
    const attackChanged = enemy.chaosMoveLastAttack !== enemy.lastChaosAttack;
    if (!enemy.chaosMovePattern || enemy.chaosMoveTimer <= 0 || attackChanged) {
      const patterns = ["approach", "orbit", "retreat", "hold"];
      const attackPattern = enemy.lastChaosAttack === "beam"
        ? "hold" : enemy.lastChaosAttack === "mirror" || enemy.lastChaosAttack === "splitter" || enemy.lastChaosAttack === "splitShotgun"
          ? "orbit" : enemy.lastChaosAttack === "airstrike" || enemy.lastChaosAttack === "airstrikeBarrage"
            ? "retreat" : null;
      enemy.chaosMovePattern = attackPattern || (attackChanged
        ? "approach" : patterns[Math.floor(Math.random() * patterns.length)]);
      enemy.chaosMoveLastAttack = enemy.lastChaosAttack;
      enemy.chaosMoveTimer = settings.patternMinDuration
        + Math.random() * (settings.patternMaxDuration - settings.patternMinDuration);
      enemy.chaosOrbitDirection = enemy.chaosOrbitDirection || (Math.random() < 0.5 ? -1 : 1);
      enemy.chaosOrbitAngle = Number.isFinite(enemy.chaosOrbitAngle)
        ? enemy.chaosOrbitAngle : Math.atan2(enemy.y - target.y, enemy.x - target.x);
    }
    if (enemy.chaosMovePattern === "orbit") {
      enemy.chaosOrbitAngle += enemy.chaosOrbitDirection * settings.orbitSpeed * dt;
      return { goal: orbitGoal(settings.orbitDistance, enemy.chaosOrbitAngle), factor: 1, fallback: direct };
    }
    if (enemy.chaosMovePattern === "retreat") {
      return { goal: radialGoal(settings.retreatDistance),
        factor: distance < settings.retreatDistance ? -settings.retreatFactor : settings.retreatRecoverySpeed };
    }
    if (enemy.chaosMovePattern === "hold") return { goal: radialGoal(settings.holdDistance), factor: 0 };
    return { goal: direct, factor: 1 };
  }
  return { goal: direct, factor: 1 };
}

function updateEnemyMoveState(enemy, distance, clearShot, dt) {
  let state = enemy.moveState || "approach";
  if (enemy.type === "boss") {
    if (state === "retreat") {
      if (distance > 265) state = "approach";
    } else if (distance < 188) state = "retreat";
    else state = "approach";
  } else if (["shooter", "tracker", "spreader", "shielder", "delayed", "comboShooter"].includes(enemy.type)) {
    const retreatDistance = enemy.type === "tracker" ? 150
      : enemy.type === "spreader" ? 220 : enemy.type === "shielder" ? 178
        : enemy.type === "delayed" ? 170 : enemy.type === "comboShooter" ? 185 : 125;
    if (state === "retreat") {
      if (distance > retreatDistance + 60) state = "approach";
    } else if (distance < retreatDistance - 12) state = "retreat";
    else state = "approach";
  } else {
    state = "approach";
  }

  if (enemy.type !== "tracker") {
    enemy.blockedShotTimer = clearShot ? 0 : Math.min(0.18, (enemy.blockedShotTimer || 0) + dt);
    if (enemy.blockedShotTimer >= 0.12) state = "approach";
  }
  enemy.moveState = state;
  return state;
}

function healerMovementGoal(enemy, playerTarget, dt) {
  enemy.supportRefreshTimer = (enemy.supportRefreshTimer || 0) - dt;
  if (enemy.supportRefreshTimer <= 0 || !enemy.supportTarget || enemy.supportTarget.hp <= 0
    || enemy.supportTarget.type === "boss") {
    let best = null;
    let bestScore = Infinity;
    for (const ally of game.enemies) {
      if (ally === enemy || ally.hp <= 0 || ally.type === "boss" || ally.type === "target") continue;
      const distance = Math.hypot(ally.x - enemy.x, ally.y - enemy.y);
      const missingRatio = (ally.maxHp - ally.hp) / Math.max(1, ally.maxHp);
      const score = distance / (0.35 + missingRatio);
      if (score < bestScore) { best = ally; bestScore = score; }
    }
    enemy.supportTarget = best;
    enemy.supportRefreshTimer = 0.55;
  }
  if (!enemy.supportTarget) {
    const away = normalize(enemy.x - playerTarget.x, enemy.y - playerTarget.y);
    return {
      x: clamp(playerTarget.x + away.x * 390, 60, WORLD.width - 60),
      y: clamp(playerTarget.y + away.y * 390, 60, WORLD.height - 60)
    };
  }
  const ally = enemy.supportTarget;
  const away = normalize(enemy.x - ally.x, enemy.y - ally.y);
  const distance = Math.hypot(enemy.x - ally.x, enemy.y - ally.y);
  if (distance <= ENEMY_CONFIG.healer.supportDistance) return { x: enemy.x, y: enemy.y };
  return {
    x: clamp(ally.x + away.x * ENEMY_CONFIG.healer.supportDistance, 55, WORLD.width - 55),
    y: clamp(ally.y + away.y * ENEMY_CONFIG.healer.supportDistance, 55, WORLD.height - 55)
  };
}

function updateEnemyHealing(dt) {
  for (const enemy of game.enemies) {
    enemy.healLockTimer = Math.max(0, (enemy.healLockTimer || 0) - dt);
  }
  for (const enemy of game.enemies) {
    if (enemy.type !== "healer" || enemy.hp <= 0) continue;
    enemy.healerTimer -= dt*(game.expedition?.scale.rate??1);
    if (enemy.healerTimer > 0) continue;
    enemy.healerTimer += ENEMY_CONFIG.healer.tick;
    for (const ally of game.enemies) {
      if (ally === enemy || ally.hp <= 0 || ally.type === "boss" || ally.type === "target"
        || ally.hp >= ally.maxHp || ally.healLockTimer > 0) continue;
      if (Math.hypot(ally.x - enemy.x, ally.y - enemy.y) > ENEMY_CONFIG.healer.range) continue;
      const amount = ally.maxHp * ENEMY_CONFIG.healer.healPerSecond * ENEMY_CONFIG.healer.tick;
      ally.hp = Math.min(ally.maxHp, ally.hp + amount);
      ally.healLockTimer = Math.max(0, ENEMY_CONFIG.healer.tick - dt);
    }
  }
}

function updateChargerMovement(enemy, target, distance, dt) {
  enemy.chargeCooldown = Math.max(0, enemy.chargeCooldown - dt*(game.expedition?.scale.rate??1));
  if (enemy.chargeState === "windup") {
    enemy.chargeTimer -= dt;
    if (enemy.chargeTimer <= 0) {
      enemy.chargeState = "dashing";
      enemy.chargeTimer = ENEMY_CONFIG.charger.duration;
    }
    return true;
  }
  if (enemy.chargeState === "dashing") {
    const moveX = enemy.chargeDirX * ENEMY_CONFIG.charger.speed * dt;
    const moveY = enemy.chargeDirY * ENEMY_CONFIG.charger.speed * dt;
    const beforeX = enemy.x;
    const beforeY = enemy.y;
    moveEntity(enemy, moveX, moveY, enemy.radius);
    const moved = Math.hypot(enemy.x - beforeX, enemy.y - beforeY);
    enemy.chargeTimer -= dt;
    if (moved < Math.hypot(moveX, moveY) * 0.55 || enemy.chargeTimer <= 0) {
      enemy.chargeState = "recovery";
      enemy.chargeRecovery = ENEMY_CONFIG.charger.recovery;
      enemy.chargeCooldown = ENEMY_CONFIG.charger.cooldown;
    }
    return true;
  }
  if (enemy.chargeState === "recovery") {
    enemy.chargeRecovery -= dt;
    if (enemy.chargeRecovery <= 0) enemy.chargeState = "approach";
    return true;
  }
  if (enemy.chargeCooldown <= 0 && distance <= ENEMY_CONFIG.charger.triggerDistance) {
    const direction = normalize(target.x - enemy.x, target.y - enemy.y);
    enemy.chargeDirX = direction.x;
    enemy.chargeDirY = direction.y;
    enemy.chargeTimer = ENEMY_CONFIG.charger.windup;
    enemy.chargeState = "windup";
    return true;
  }
  return false;
}

function buildEnemySeparationBuckets() {
  enemySeparationBuckets.clear();
  for (const enemy of game.enemies) {
    if (enemy.hp <= 0 || enemy.type === "target") continue;
    const col = Math.floor(enemy.x / ENEMY_SEPARATION_CELL);
    const row = Math.floor(enemy.y / ENEMY_SEPARATION_CELL);
    const key = row * Math.ceil(WORLD.width / ENEMY_SEPARATION_CELL) + col;
    if (!enemySeparationBuckets.has(key)) enemySeparationBuckets.set(key, []);
    enemySeparationBuckets.get(key).push(enemy);
  }
}

function enemySeparation(enemy) {
  let separationX = 0;
  let separationY = 0;
  let nearby = 0;
  const columns = Math.ceil(WORLD.width / ENEMY_SEPARATION_CELL);
  const centerCol = Math.floor(enemy.x / ENEMY_SEPARATION_CELL);
  const centerRow = Math.floor(enemy.y / ENEMY_SEPARATION_CELL);
  for (let rowOffset = -1; rowOffset <= 1; rowOffset++) {
    for (let colOffset = -1; colOffset <= 1; colOffset++) {
      const key = (centerRow + rowOffset) * columns + centerCol + colOffset;
      const candidates = enemySeparationBuckets.get(key);
      if (!candidates) continue;
      for (const other of candidates) {
        if (other === enemy || other.hp <= 0) continue;
        const deltaX = enemy.x - other.x;
        const deltaY = enemy.y - other.y;
        const minimum = enemy.radius + other.radius + 28;
        const distanceSquared = deltaX * deltaX + deltaY * deltaY;
        if (distanceSquared >= minimum * minimum) continue;
        let directionX = deltaX;
        let directionY = deltaY;
        let distance = Math.sqrt(distanceSquared);
        if (distance < 0.01) {
          const index = Math.max(1, game.enemies.indexOf(enemy) + 1);
          const angle = index * 2.399963;
          directionX = Math.cos(angle);
          directionY = Math.sin(angle);
          distance = 1;
        } else {
          directionX /= distance;
          directionY /= distance;
        }
        const weight = (minimum - distance) / minimum;
        separationX += directionX * weight;
        separationY += directionY * weight;
        if (++nearby >= 5) return { x: separationX, y: separationY };
      }
    }
  }
  return { x: separationX, y: separationY };
}

function startEnemyRecovery(enemy, target) {
  if (enemy.recoveryTimer > 0) return;
  const away = normalize(enemy.x - target.x, enemy.y - target.y);
  const baseAngle = away.x || away.y
    ? Math.atan2(away.y, away.x)
    : ((game.enemies.indexOf(enemy) + 1) * 2.399963);
  const offsets = [Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4, 0];
  for (const distance of [90, 135, 180]) {
    for (const offset of offsets) {
      const angle = baseAngle + offset;
      const x = clamp(enemy.x + Math.cos(angle) * distance, 34 + enemy.radius, WORLD.width - 34 - enemy.radius);
      const y = clamp(enemy.y + Math.sin(angle) * distance, 34 + enemy.radius, WORLD.height - 34 - enemy.radius);
      if (blocked(x, y, enemy.radius)) continue;
      enemy.recoveryGoal = { x, y };
      enemy.recoveryTimer = 0.72;
      enemy.path = [];
      enemy.pathIndex = 0;
      enemy.pathTimer = 0;
      enemy.pathGoalX = NaN;
      enemy.moveDirX = Math.cos(angle);
      enemy.moveDirY = Math.sin(angle);
      enemy.stuckTimer = 0;
      return;
    }
  }
  enemy.pathTimer = 0;
  enemy.pathGoalX = NaN;
  enemy.stuckTimer = 0;
}

function findBossSpawn(radius, preferred) {
  const candidates = [preferred];
  for (let y = 100; y <= WORLD.height - 100; y += 100) {
    for (let x = 100; x <= WORLD.width - 100; x += 100) {
      candidates.push({ x, y });
    }
  }
  const spawn = candidates.find((candidate) => !blocked(candidate.x, candidate.y, radius));
  if (!spawn) throw new Error("Could not find a safe boss spawn.");
  return spawn;
}

function campaignCheckpointForWave(wave) {
  const cycleWave = game.mode === "endless" ? endlessWaveInCycle(wave) : wave;
  return clamp(Math.floor((cycleWave - 1) / 3) + 1, 1, ENEMY_CONFIG.encounters.length);
}

function campaignWaveProgress(wave) {
  const cycleWave = game.mode === "endless" ? endlessWaveInCycle(wave) : wave;
  return ((cycleWave - 1) % 3) / 2;
}

function chooseCampaignEnemyTypes(wave, amount) {
  const encounter = ENEMY_CONFIG.encounters[campaignCheckpointForWave(wave) - 1];
  const progress = campaignWaveProgress(wave);
  const selected = [...encounter.established, ...encounter.newcomers].slice(0, amount);
  const allTypes = [...encounter.established, ...encounter.newcomers];
  const newcomerWeight = ENEMY_CONFIG.newcomerRateStart
    + (ENEMY_CONFIG.newcomerRateEnd - ENEMY_CONFIG.newcomerRateStart) * progress;
  const counts = new Map();
  for (const type of selected) counts.set(type, (counts.get(type) || 0) + 1);
  while (selected.length < amount) {
    let candidates = Math.random() < newcomerWeight && encounter.newcomers.length
      ? encounter.newcomers : encounter.established;
    if (!candidates.length) candidates = allTypes;
    const available = candidates.filter((type) => (counts.get(type) || 0) < (encounter.maxByType[type] || Infinity));
    const fallback = allTypes.filter((type) => (counts.get(type) || 0) < (encounter.maxByType[type] || Infinity));
    candidates = available.length ? available : fallback.length ? fallback : allTypes;
    const type = candidates[Math.floor(Math.random() * candidates.length)];
    selected.push(type);
    counts.set(type, (counts.get(type) || 0) + 1);
  }
  return selected;
}

function chooseShieldSurvivalEnemyTypes(amount) {
  const existing = ["runner", "shooter", "tracker", "reinforcedTracker"];
  const firingSpecials = ["spreader", "shielder", "counter", "delayed", "comboShooter"];
  const progress = clamp((game.wave - 1) / 20, 0, 1);
  const specialWeight = 0.08 + progress * 0.26;
  const selected = [];
  const counts = new Map();
  const caps = { shielder: 4, counter: 4, delayed: 5, comboShooter: 4, spreader: 4 };
  for (let index = 0; index < amount; index++) {
    const pool = Math.random() < specialWeight ? firingSpecials : existing;
    const available = pool.filter((type) => (counts.get(type) || 0) < (caps[type] || Infinity));
    const fallback = [...existing, ...firingSpecials].filter((type) =>
      (counts.get(type) || 0) < (caps[type] || Infinity)
    );
    const candidates = available.length ? available : fallback;
    const type = candidates[Math.floor(Math.random() * candidates.length)];
    selected.push(type);
    counts.set(type, (counts.get(type) || 0) + 1);
  }
  return selected;
}

function splitStageStats(stage, enhanced, difficulty, expedition = false) {
  const factor = enhanced ? 1.25 : 1;
  return {
    hp: expedition ? expEnemyHp(Math.round(stage.hp * factor), difficulty)
      : Math.max(1, Math.round(stage.hp * factor + difficulty * 0.25)),
    speed: stage.speed * factor * (1 + difficulty * 0.025)
  };
}

function createWaveEnemy(type, x, y, checkpointTier, wave, expedition = false, splitStage = null) {
  const archetype = ENEMY_ARCHETYPES[type];
  const runtimeType = type === "reinforcedTracker" ? "tracker" : type;
  const isSplit = type === "splitter" || type === "enhancedSplitter";
  let hp = archetype.hp;
  let speed = archetype.speed;
  let radius = archetype.radius;
  let splitRemaining;
  let splitRewardValue;
  let splitGroupId;
  if (isSplit) {
    const largeChance = type === "enhancedSplitter"
      ? ENEMY_CONFIG.split.enhancedLargeChance : ENEMY_CONFIG.split.largeChance;
    splitRemaining = splitStage ?? (Math.random() < largeChance ? 2 : 1);
    const base = ENEMY_CONFIG.split.stages.find(stage => stage.remaining === splitRemaining);
    ({ hp, speed } = splitStageStats(base, type === "enhancedSplitter", checkpointTier, expedition));
    radius = base.radius + (type === "enhancedSplitter" ? 1 : 0);
    splitRewardValue = ENEMY_REWARD[type];
    splitGroupId = `${wave}-${Math.random().toString(36).slice(2)}`;
  } else {
    hp = !expedition || type === "boss"
      ? (type === "runner" && wave >= 4 ? archetype.lateHp : archetype.hp) + checkpointTier * 0.5
      : expEnemyHp(archetype.hp, checkpointTier);
    speed = archetype.speed * (1 + checkpointTier * 0.03);
    radius = archetype.radius;
  }
  const fire = (archetype.fire || 0) / (1 + checkpointTier * 0.04);
  const fireCooldown = type === "healer" ? 0
    : type === "shielder" ? ENEMY_CONFIG.shield.attackInterval
      : type === "spreader" ? ENEMY_CONFIG.spreader.interval
        : type === "counter" ? ENEMY_CONFIG.counter.cooldown
          : type === "delayed" ? ENEMY_CONFIG.delayed.interval
            : type === "comboShooter" ? ENEMY_CONFIG.combo.interval
              : type === "tracker" || type === "reinforcedTracker"
                ? 1.8 + Math.random() * 1.2 : fire > 0 ? 0.8 + Math.random() * 1.5 : 0;
  return {
    x, y, type: runtimeType, hp, maxHp: hp, speed, radius, color: archetype.color, fire,
    reinforced: type === "reinforcedTracker",
    ...(isSplit ? { splitRemaining, splitRewardValue, splitGroupId, splitDropEligible: true } : {}),
    fireCooldown: fireCooldown / (1 + checkpointTier * 0.04),
    touchCooldown: 0, phase: Math.random() * Math.PI * 2,
    path: [], pathIndex: 0, pathTimer: Math.random() * 0.35,
    pathInterval: 0.68 + Math.random() * 0.42, pathGoalIndex: -1,
    pathGoalX: NaN, pathGoalY: NaN,
    targetPlayerId: null, targetLockTimer: Math.random() * 0.35,
    moveState: "approach", moveDirX: 0, moveDirY: 0,
    blockedShotTimer: 0, stuckTimer: 0, recoveryTimer: 0, recoveryGoal: null,
    shieldAngle: Math.random() * Math.PI * 2, shieldLockTimer: 0,
    shieldHp: type === "shielder" ? ENEMY_CONFIG.shield.durability : 0,
    counterDamage: 0, counterWindup: 0, counterCooldown: 0,
    chargeState: "approach", chargeCooldown: 0, chargeTimer: 0, chargeRecovery: 0,
    healerTimer: Math.random() * ENEMY_CONFIG.healer.tick, healLockTimer: 0,
    comboLastPattern: null, comboCurrentPattern: null
  };
}

function findSplitChildPosition(parent, radius, seed, spawned = []) {
  const minimumDistance = parent.radius + radius + 8;
  for (let ring = 0; ring < 7; ring++) {
    const distance = minimumDistance + ring * 12;
    for (let index = 0; index < 16; index++) {
      const angle = index / 16 * Math.PI * 2 + seed * Math.PI / 8;
      const x = parent.x + Math.cos(angle) * distance;
      const y = parent.y + Math.sin(angle) * distance;
      if (blocked(x, y, radius)) continue;
      if (parent.expDifficulty && game.players.some(p => Math.hypot(p.x - x, p.y - y) < p.radius + radius + 4)) continue;
      const overlapsEnemy = game.enemies.some((enemy) => enemy !== parent && enemy.hp > 0
        && Math.hypot(enemy.x - x, enemy.y - y) < enemy.radius + radius + 4);
      const overlapsChild = spawned.some((enemy) =>
        Math.hypot(enemy.x - x, enemy.y - y) < enemy.radius + radius + 4
      );
      if (!overlapsEnemy && !overlapsChild) return { x, y };
    }
  }
  return null;
}

function spawnSplitterChildren(parent) {
  const aliveSplitters = game.enemies.filter((enemy) => enemy.hp > 0
    && (enemy.type === "splitter" || enemy.type === "enhancedSplitter")).length;
  if (aliveSplitters >= ENEMY_CONFIG.split.maxAlive || parent.splitRemaining <= 0) return 0;
  const childRemaining = parent.splitRemaining - 1;
  const childStats = ENEMY_CONFIG.split.stages.find((stage) => stage.remaining === childRemaining);
  const children = [];
  const childLimit = Math.min(2, ENEMY_CONFIG.split.maxAlive - aliveSplitters);
  for (let index = 0; index < childLimit; index++) {
    const enhanced = parent.type === "enhancedSplitter";
    const radius = childStats.radius + (enhanced ? 1 : 0);
    const position = findSplitChildPosition(parent, parent.expDifficulty ? radius : childStats.radius, index, children);
    if (!position) break;
    // Only expedition parents carry a difficulty. Other modes keep base child stats.
    const { hp, speed } = splitStageStats(childStats, enhanced, parent.expDifficulty ?? 0, !!parent.expDifficulty);
    children.push({
      ...parent, ...position,
      hp, maxHp: hp,
      speed, radius,
      splitRemaining: childRemaining,
      splitRewardValue: parent.splitRewardValue * ENEMY_CONFIG.split.childRewardRatio,
      splitDropEligible: index === 0 && parent.splitDropEligible,
      fireCooldown: 0, touchCooldown: 0,
      path: [], pathIndex: 0, pathTimer: Math.random() * 0.25,
      pathInterval: 0.68 + Math.random() * 0.42,
      targetPlayerId: null, targetLockTimer: Math.random() * 0.3,
      moveState: "approach", moveDirX: 0, moveDirY: 0, stuckTimer: 0,
      recoveryTimer: 0, recoveryGoal: null
    });
  }
  if (children.length === 1) children[0].splitRewardValue = parent.splitRewardValue;
  game.enemies.push(...children);
  return children.length;
}

function waveEnemyCount(mode, wave, waveInCycle, playerCount) {
  let amount = 5 + waveInCycle * 2;
  const firstDifficultyCycle = mode === "campaign"
    || mode === "endless" && endlessLoopForWave(wave) === 1;
  if (firstDifficultyCycle) {
    if (playerCount === 1) amount = Math.floor(amount * 0.7);
    if (waveInCycle % 3 === 0) amount = Math.floor(amount * 0.75);
  }
  return Math.max(1, amount);
}

function spawnWave() {
  game.wave++;
  setMapForWave(game.wave);
  playSfx(game.wave % 3 === 0 ? "boss" : "wave");
  const waveInCycle = game.mode === "endless" ? endlessWaveInCycle(game.wave) : game.wave;
  const checkpointTier = Math.floor(Math.max(0, game.wave - 1) / 3);
  const amount = waveEnemyCount(game.mode, game.wave, waveInCycle, game.players.length);
  const selectedTypes = game.mode === "shield"
    ? chooseShieldSurvivalEnemyTypes(amount) : chooseCampaignEnemyTypes(game.wave, amount);
  for (let i = 0; i < amount; i++) {
    const type = selectedTypes[i];
    const spawnRadius = ENEMY_ARCHETYPES[type].radius;
    const edge = Math.floor(Math.random() * 4);
    let x, y;
    if (edge === 0) { x = 70 + Math.random() * 1460; y = 70; }
    else if (edge === 1) { x = 70 + Math.random() * 1460; y = 930; }
    else if (edge === 2) { x = 70; y = 70 + Math.random() * 860; }
    else { x = 1530; y = 70 + Math.random() * 860; }
    if (blocked(x, y, spawnRadius)) { x = 800 + Math.random() * 100 - 50; y = edge < 2 ? 80 : 920; }
    game.enemies.push(createWaveEnemy(type, x, y, checkpointTier, waveInCycle));
  }
  if (waveInCycle % 3 === 0) {
    const bossArchetype = waveInCycle === 21 ? "chaosBoss"
      : waveInCycle === 18 ? "airstrikeBoss"
      : waveInCycle === 15 ? "armorSplitterBoss"
      : waveInCycle === 12 ? "mirrorBoss"
      : waveInCycle === 9 ? "beamBoss"
        : waveInCycle === 6 ? "splitterBoss" : "shotgunBoss";
    const archetype = ENEMY_ARCHETYPES[bossArchetype];
    const preferredSpawn = waveInCycle === 21
      ? { x: 800, y: 350 }
      : waveInCycle === 9 || waveInCycle === 18 ? { x: 800, y: 300 } : { x: 800, y: 100 };
    const bossSpawn = findBossSpawn(archetype.radius, preferredSpawn);
    const mirrorSourcePlayer = waveInCycle === 12 || waveInCycle === 21
      ? game.players[Math.floor(Math.random() * game.players.length)]
      : null;
    const mirrorUpgrades = mirrorSourcePlayer
      ? Object.fromEntries(Object.entries(mirrorSourcePlayer.upgrades)
        .map(([upgrade, level]) => [upgrade, Math.floor(level * MIRROR_ABILITY_SCALE)]))
      : null;
    const bossBaseHp = game.mode === "endless"
      ? endlessBossHp(archetype.hp, game.wave)
      : archetype.hp;
    const soloScale = game.players.length !== 1 ? 1
      : ["campaign", "endless"].includes(game.mode) ? soloBossHpScale(game.wave)
        : SOLO_BOSS_HP_SCALE;
    const bossHp = Math.round(bossBaseHp * soloScale);
    const boss = {
      ...bossSpawn, type: "boss", variant: archetype.variant,
      hp: bossHp, maxHp: bossHp,
      speed: archetype.speed, radius: archetype.radius, color: archetype.color, fire: archetype.fire,
      fireCooldown: archetype.variant === "beam" ? archetype.fire
        : archetype.variant === "mirror" && mirrorUpgrades.beam > 0 ? 0
          : archetype.variant === "mirror"
            ? Math.max(0.22, archetype.fire * Math.pow(0.9, mirrorUpgrades.fireRate))
              : archetype.variant === "splitter" ? 1.6
                : archetype.variant === "armorSplitter" || archetype.variant === "airstrikeArmor" ? archetype.fire : 1.8,
      beamFiring: false, beamHeat: 0, beamOverheat: 0,
      beamDamageCooldown: 0, beamParryCooldown: 0,
      mirrorUpgrades,
      mirrorSkill: mirrorSourcePlayer ? mirrorSourcePlayer.activeSkill : null,
      mirrorSourcePlayerId: mirrorSourcePlayer ? mirrorSourcePlayer.id : null,
      activeCooldown: 0, activeParryTimer: 0, armorPulse: 0, dodgeInvulnerable: 0,
      airstrikeCooldown: AIRSTRIKE_INTERVAL, airstrikes: [],
      armorBarrageCooldown: 5,
      chaosAttack: null, lastChaosAttack: null,
      chaosAttackCooldown: archetype.variant === "chaos" ? 1.4 : 0,
      touchCooldown: 0, phase: 0,
      path: [], pathIndex: 0, pathTimer: Math.random() * 0.35,
      pathInterval: 0.68 + Math.random() * 0.42, pathGoalIndex: -1,
      pathGoalX: NaN, pathGoalY: NaN,
      targetPlayerId: null, targetLockTimer: Math.random() * 0.35,
      moveState: "approach", moveDirX: 0, moveDirY: 0,
      blockedShotTimer: 0, stuckTimer: 0, recoveryTimer: 0, recoveryGoal: null
    };
    game.enemies.push(boss);
  }
  burst(WORLD.width / 2, WORLD.height / 2, "#72e6d0", 18);
}

function firePlayer(player, target) {
  if (!target || player.fireCooldown > 0 || player.dead) return;
  const dir = normalize(target.x - player.x, target.y - player.y);
  if (!dir.x && !dir.y) return;
  playSfx("shot", player.id);
  const baseAngle = Math.atan2(dir.y, dir.x);
  const { pelletCount, spacing: pelletSpacing } = spreadPattern(player.upgrades.spread);
  const homingLevel = player.upgrades.homing;
  const damage = basePlayerShotDamage(player.upgrades.damage);
  const homingTarget = homingLevel > 0 ? targetAlongAim(player, baseAngle) : null;
  const pelletHomingTargets = Array.from({ length: pelletCount }, (_, index) => {
    const angle = baseAngle + (index - (pelletCount - 1) / 2) * pelletSpacing;
    return homingLevel > 0 ? targetAlongAim(player, angle) : null;
  });
  player.facing = baseAngle;
  const speed = 500;
  const shotId = nextPlayerShotId;
  nextPlayerShotId = nextPlayerShotId >= Number.MAX_SAFE_INTEGER ? 1 : nextPlayerShotId + 1;
  const shotDamageState = { shotId, targetHits: new Map() };
  for (let i = 0; i < pelletCount; i++) {
    const offset = (i - (pelletCount - 1) / 2) * pelletSpacing;
    const angle = baseAngle + offset;
    game.bullets.push({
      x: player.x + Math.cos(angle) * 20, y: player.y + Math.sin(angle) * 20,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      speed, turnRate: homingLevel * 0.8,
      radius: 4, owner: "player", ownerPlayerId: player.id, damage,
      shotId, shotDamageState,
      life: game.mode === "duel" ? 3 : homingLevel > 0 ? 1.6 + homingLevel * 0.12 : 1.4,
      homingTarget: pelletHomingTargets[i] || homingTarget,
      piercesRemaining: player.upgrades.piercing,
      ricochetsRemaining: player.upgrades.ricochet,
      hitEnemies: [],
      color: player.id === 1 ? "#72e6d0" : "#6eafff"
    });
  }
  player.fireCooldown = playerShotInterval(player.upgrades.fireRate);
}

function playerShotDamage(bullet, enemy) {
  if (bullet.owner !== "player" || !bullet.shotDamageState
    || bullet.shotId !== bullet.shotDamageState.shotId) return bullet.damage;
  const state = bullet.shotDamageState;
  const hitCount = state.targetHits.get(enemy) || 0;
  state.targetHits.set(enemy, hitCount + 1);
  const multiplier = PLAYER_SHOT_HIT_DAMAGE_MULTIPLIERS[
    Math.min(hitCount, PLAYER_SHOT_HIT_DAMAGE_MULTIPLIERS.length - 1)
  ];
  return bullet.damage * multiplier;
}

function fireBeam(player, target) {
  if (!target || player.dead) return;
  const aim = normalize(target.x - player.x, target.y - player.y);
  if (!aim.x && !aim.y) return;
  let baseAngle = Math.atan2(aim.y, aim.x);
  const { pelletCount, spacing: pelletSpacing } = spreadPattern(player.upgrades.spread);
  const homingTarget = player.upgrades.homing > 0 ? targetAlongAim(player, baseAngle) : null;
  if (homingTarget) baseAngle = Math.atan2(homingTarget.y - player.y, homingTarget.x - player.x);
  const damage = basePlayerShotDamage(player.upgrades.damage);
  const color = player.id === 1 ? "#72e6d0" : "#6eafff";
  const damagedTargets = new Set();
  const damageNow = player.beamDamageCooldown <= 0;
  if (damageNow) playSfx("beam", player.id);
  player.facing = baseAngle;
  for (let i = 0; i < pelletCount; i++) {
    const offset = (i - (pelletCount - 1) / 2) * pelletSpacing;
    let angle = baseAngle + offset;
    let x = player.x + Math.cos(angle) * 20;
    let y = player.y + Math.sin(angle) * 20;
    let remainingDistance = 1000;
    let ricochets = player.upgrades.ricochet;
    let targetHits = 0;
    const maxTargetHits = 1 + player.upgrades.piercing;

    while (remainingDistance > 1) {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let wallDistance = remainingDistance;
      let wallRect = null;
      let wallAxis = null;
      if (dx > 0) {
        const distance = (WORLD.width - 34 - x) / dx;
        if (distance >= 0 && distance < wallDistance) { wallDistance = distance; wallAxis = "x"; wallRect = null; }
      } else if (dx < 0) {
        const distance = (34 - x) / dx;
        if (distance >= 0 && distance < wallDistance) { wallDistance = distance; wallAxis = "x"; wallRect = null; }
      }
      if (dy > 0) {
        const distance = (WORLD.height - 34 - y) / dy;
        if (distance >= 0 && distance < wallDistance) { wallDistance = distance; wallAxis = "y"; wallRect = null; }
      } else if (dy < 0) {
        const distance = (34 - y) / dy;
        if (distance >= 0 && distance < wallDistance) { wallDistance = distance; wallAxis = "y"; wallRect = null; }
      }
      for (const rect of obstacles) {
        const hit = rayRectDistance(x, y, dx, dy, rect, 4);
        if (hit && hit.entry < wallDistance) {
          wallDistance = hit.entry;
          wallRect = rect;
          wallAxis = null;
        }
      }
      if (wallDistance <= 0) break;

      const endX = x + dx * wallDistance;
      const endY = y + dy * wallDistance;
      const targets = game.mode === "duel"
        ? game.players.filter((candidate) => candidate.id !== player.id && !candidate.dead)
        : game.enemies;
      const candidates = targets.map((target) => {
        const relativeX = target.x - x;
        const relativeY = target.y - y;
        const along = relativeX * dx + relativeY * dy;
        const across = Math.abs(relativeX * dy - relativeY * dx);
        return { target, along, across };
      }).filter(({ target, along, across }) =>
        target.hp > 0 && !damagedTargets.has(target)
        && along >= 0 && along <= wallDistance && across < target.radius + 5
      ).sort((a, b) => a.along - b.along);

      for (const { target } of candidates) {
        if (targetHits >= maxTargetHits) break;
        if ((target.variant === "mirror" || target.variant === "chaos") && target.dodgeInvulnerable > 0) continue;
        if ((target.variant === "mirror" || target.variant === "chaos") && target.activeParryTimer > 0) {
          if (damageNow && target.beamParryCooldown <= 0) {
            game.beams.push({
              x1: target.x, y1: target.y, x2: player.x, y2: player.y,
              color: "#fff08a", width: 8
            });
            hurtPlayer(player, 2);
            target.beamParryCooldown = 0.24;
          }
          break;
        }
        damagedTargets.add(target);
        targetHits++;
        if (damageNow) {
          if (game.mode === "duel") {
            hurtPlayer(target, damage);
            if (game.state !== "playing") return;
          } else {
            damageEnemy(target, damage,null,player);
          }
        }
      }

      game.beams.push({ x1: x, y1: y, x2: endX, y2: endY, color });
      const reachedRangeLimit = wallDistance >= remainingDistance;
      remainingDistance -= wallDistance;
      if (reachedRangeLimit || ricochets <= 0 || (!wallRect && !wallAxis)) break;

      if (wallRect) {
        const xEdgeDistance = Math.min(
          Math.abs(endX - (wallRect.x - 4)),
          Math.abs(endX - (wallRect.x + wallRect.w + 4))
        );
        const yEdgeDistance = Math.min(
          Math.abs(endY - (wallRect.y - 4)),
          Math.abs(endY - (wallRect.y + wallRect.h + 4))
        );
        if (Math.abs(xEdgeDistance - yEdgeDistance) < 2) {
          angle += Math.PI;
        } else if (xEdgeDistance < yEdgeDistance) {
          angle = Math.PI - angle;
        } else {
          angle = -angle;
        }
      } else if (wallAxis === "x") {
        angle = Math.PI - angle;
      } else {
        angle = -angle;
      }
      ricochets--;
      x = endX + Math.cos(angle) * 1.5;
      y = endY + Math.sin(angle) * 1.5;
      remainingDistance -= 1.5;
    }
  }
  if (damageNow) {
    player.beamDamageCooldown = playerBeamInterval(player.upgrades.beam,player.upgrades.fireRate);
  }
}

function fireSplitterProjectile(enemy, dirX, dirY, speed) {
  game.bullets.push({
    x: enemy.x + dirX * (enemy.radius + 3),
    y: enemy.y + dirY * (enemy.radius + 3),
    vx: dirX * speed, vy: dirY * speed,
    radius: 8, owner: "enemy", damage: 1, life: 6,
    source: enemy, splitsOnWall: true, piercePlayers: true, hitPlayers: new Set(), color: "#d38aff"
  });
}

function damageEnemy(enemy, damage, shotId = null, source = null, ownerId = null, labDamage = null) {
  if(enemy.regional){
    damage=regionalDamage(enemy,damage,source);
    const steps=enemy.bossId==="north"?4:enemy.bossId==="hidden"?2:0;
    if(steps){
      if(["intro","shift"].includes(enemy.state))return 0;
      damage=Math.min(damage,Math.max(0,enemy.hp-enemy.maxHp*(1-enemy.phase/steps)));
      if(!damage)return 0;
    }
  }
  if (enemy.hp <= 0) return 0;
  if (enemy.type === "target") {
    if (enemy.training) {
      const player = game.players.find(p => p.id === (source?.ownerPlayerId ?? source?.id ?? ownerId));
      if (player?.expTraining?.kind === "shooting") player.expTraining.complete = true;
    }
    playSfx(enemy.hp <= damage ? "kill" : "hit");
    const dealt = Number.isFinite(enemy.hp) ? Math.min(damage, enemy.hp) : damage;
    enemy.hp = Number.isFinite(enemy.hp) ? Math.max(0, enemy.hp - damage) : enemy.hp;
    recordDamageNumber(enemy, dealt, shotId);
    if (enemy.hp <= 0) {
      enemy.respawnTimer = 0.8;
      burst(enemy.x, enemy.y, enemy.color, 9);
    }
    return dealt;
  }
  const actualDamage = Math.min(enemy.hp, damage);
  enemy.hp -= damage;
  if (game.expedition?.lab) expTestLab.damage(actualDamage, source, ownerId, enemy.hp <= 0, labDamage);
  recordDamageNumber(enemy, actualDamage, shotId);
  if (enemy.hp > 0) {
    if (enemy.type === "counter" && enemy.counterWindup <= 0) {
      enemy.counterDamage += actualDamage;
      if (enemy.counterCooldown <= 0
        && enemy.counterDamage >= enemy.maxHp * ENEMY_CONFIG.counter.damageFraction) {
        enemy.counterDamage = 0;
        enemy.counterWindup = ENEMY_CONFIG.counter.windup;
      }
    }
    playSfx("hit");
    return actualDamage;
  }
  achievements.enemyDefeated(enemy);
  if (game.mode === "expedition") expeditionCards.enemyDefeated(enemy, source, ownerId);
  if(game.expedition && enemy.bossId && !game.expedition.rematch)recordSplit(game.expedition,enemy.bossId);
  playSfx(game.expedition && enemy.bossId==="hidden"?"revenantDown":enemy.type === "boss" ? "bossKill" : "kill");
  if(enemy.bossId && game.expedition?.rematch===enemy.bossId){
    const s=game.expedition;
    expeditionCards.rewardGrenadeSupply(enemy, source, ownerId);
    const reward = s.rematchPayout = rematchReward(enemy.bossId);
    s.wallet.hundredths+=reward.coins;
    achievements.wallet(s);
    for (const p of game.players) awardExp(p,reward.xp);
    disperseUnits(enemy);
    burst(enemy.x,enemy.y,enemy.color,32);
    beginVictory(enemy);
    saveExpRun();
    return actualDamage;
  }
  if(enemy.leader){
    const b=enemy.leader;
    if((b.style||b.bossId)==="south"){
      b.linkReady=b.clock+b.cfg.respawnDelay;
      if(b.state==="warn"&&b.attack==="link")b.attack="bloom";
    }
    burst(enemy.x,enemy.y,enemy.color,9);
    return actualDamage;
  }
  const childrenSpawned = enemy.splitRemaining > 0 ? spawnSplitterChildren(enemy) : 0;
  if (game.expedition?.lab) {
    expeditionCards.rewardGrenadeSupply(enemy, source, ownerId);
    if (enemy.bossId) disperseUnits(enemy);
    burst(enemy.x, enemy.y, enemy.color, enemy.bossId ? 38 : 8);
    return actualDamage;
  }
  const rewardType = enemy.reinforced && enemy.type === "tracker" ? "reinforcedTracker" : enemy.type;
  if (game.mode === "expedition") {
    if (enemy.expSpawn != null) {
      const visit = game.expedition.roomStates[game.expedition.currentRoomId];
      visit.survivors ??= {};
      visit.survivors[enemy.expSpawn] = game.enemies
        .filter(e => e.expSpawn === enemy.expSpawn && e.hp > 0)
        .map(e => e.splitRemaining);
    }
    rewardExpEnemy(rewardType);
    expeditionCards.rewardGrenadeSupply(enemy, source, ownerId);
    if (enemy.bossId && !game.expedition.bosses.includes(enemy.bossId)) {
      game.expedition.bosses.push(enemy.bossId);
      if (!game.expedition.race && expeditionCards.unlockBoss(game.expedition.cards, enemy.bossId))
        queueExpCardSetNotice(enemy.bossId);
      if(enemy.regional){
        const s=game.expedition;
        if(enemy.bossId==="north"){
          if (!s.testGrants) {
            s.freshUnlock = !runUnlocked();
            rememberClear();
          }
          s.story.complete=s.story.hiddenUnlocked=true;
          s.finale="north";
        }else if(enemy.bossId==="hidden"){
          s.story.hiddenDefeated=true;
          s.finale="hidden";
        }
        burst(enemy.x,enemy.y,enemy.color,38);
        disperseUnits(enemy);
        for(const shot of game.bullets)if(shot.owner==="enemy")shot.life=0;
        if(expeditionRoutesCleared()&&!game.expedition.finalUnlocked){
          game.expedition.finalUnlocked=true;
          game.expedition.northNotice=true;
          achievements.award("north-unlock");
        }
      }
      beginVictory(enemy);
      game.expedition.roomStates[game.expedition.currentRoomId].cleared=true;
      saveExpRun();
    }
  }
  const baseReward = enemy.type === "boss" ? 500
    : ENEMY_REWARD[rewardType] ?? (enemy.reinforced ? 100 : enemy.type === "tracker" ? 80 : enemy.type === "shooter" ? 65 : 40);
  if (childrenSpawned === 0) {
    game.score += enemy.splitRewardValue ?? baseReward;
  }
  burst(enemy.x, enemy.y, enemy.color, 9);
  const dropEligible = childrenSpawned === 0
    && (enemy.splitRemaining === undefined || enemy.splitDropEligible);
  if (dropEligible && Math.random() < 0.08 && game.players.some((p) => !p.dead && p.hp < p.maxHp)) {
    game.particles.push({ x: enemy.x, y: enemy.y, life: 10, maxLife: 10, pickup: true });
  }
  return actualDamage;
}

function enemyShieldBlocks(enemy, bullet) {
  if (enemy.shieldHp <= 0) return false;
  const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
  const incomingX = -bullet.vx / speed;
  const incomingY = -bullet.vy / speed;
  const facingX = Math.cos(enemy.shieldAngle);
  const facingY = Math.sin(enemy.shieldAngle);
  return incomingX * facingX + incomingY * facingY >= Math.cos(ENEMY_CONFIG.shield.arc / 2);
}

function fireEnemy(enemy, target) {
  playSfx("enemyShot");
  const dir = normalize(target.x - enemy.x, target.y - enemy.y);
  const speed = 245 + waveForAttackSpeed() * 10;
  game.bullets.push({
    x: enemy.x + dir.x * (enemy.radius + 3), y: enemy.y + dir.y * (enemy.radius + 3),
    vx: dir.x * speed, vy: dir.y * speed,
    radius: 6, owner: "enemy", damage: 1, life: 4, source: enemy, color: "#ff526c"
  });
}

function fireTrackingEnemy(enemy, target) {
  playSfx("enemyShot");
  const dir = normalize(target.x - enemy.x, target.y - enemy.y);
  game.bullets.push({
    x: enemy.x + dir.x * (enemy.radius + 3), y: enemy.y + dir.y * (enemy.radius + 3),
    vx: dir.x * 230, vy: dir.y * 230, speed: 230, turnRate: 2.35,
    radius: 7, owner: "enemy", damage: 1, life: 6,
    source: enemy, homingTarget: target, color: "#c19aff"
  });
}

function fireSpreaderEnemy(enemy, target, pellets = ENEMY_CONFIG.spreader.pellets, spread = ENEMY_CONFIG.spreader.spreadAngle) {
  playSfx("enemyShot");
  const baseAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const speed = ENEMY_CONFIG.spreader.speed;
  for (let index = 0; index < pellets; index++) {
    const offset = pellets <= 1 ? 0 : (index / (pellets - 1) - 0.5) * spread;
    const angle = baseAngle + offset;
    game.bullets.push({
      x: enemy.x + Math.cos(angle) * (enemy.radius + 3),
      y: enemy.y + Math.sin(angle) * (enemy.radius + 3),
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      radius: 5, owner: "enemy", damage: 1, life: 3,
      source: enemy, color: "#ffd36e"
    });
  }
}

function fireCounterBurst(enemy) {
  playSfx("enemyShot");
  for (let index = 0; index < ENEMY_CONFIG.counter.pellets; index++) {
    const angle = index / ENEMY_CONFIG.counter.pellets * Math.PI * 2;
    game.bullets.push({
      x: enemy.x + Math.cos(angle) * (enemy.radius + 3),
      y: enemy.y + Math.sin(angle) * (enemy.radius + 3),
      vx: Math.cos(angle) * ENEMY_CONFIG.counter.speed,
      vy: Math.sin(angle) * ENEMY_CONFIG.counter.speed,
      radius: 5, owner: "enemy", damage: 1, life: 2.3,
      source: enemy, color: "#ff5fbd", parryable: true
    });
  }
}

function fireDelayedEnemy(enemy, target) {
  playSfx("enemyShot");
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  game.bullets.push({
    x: enemy.x + Math.cos(angle) * (enemy.radius + 4),
    y: enemy.y + Math.sin(angle) * (enemy.radius + 4),
    vx: Math.cos(angle) * ENEMY_CONFIG.delayed.speed,
    vy: Math.sin(angle) * ENEMY_CONFIG.delayed.speed,
    radius: 7, owner: "enemy", damage: 1, life: 4,
    source: enemy, color: "#91a7ff", launchDelay: ENEMY_CONFIG.delayed.stationaryTime,
    parryable: true
  });
}

function fireComboEnemy(enemy, target) {
  const patterns = ["normal", "spread", "homing"].filter((pattern) => pattern !== enemy.comboLastPattern);
  const pattern = patterns[Math.floor(Math.random() * patterns.length)];
  enemy.comboLastPattern = pattern;
  enemy.comboCurrentPattern = pattern;
  enemy.color = pattern === "normal" ? "#f28cff" : pattern === "spread" ? "#ffc857" : "#91a7ff";
  if (pattern === "spread") {
    fireSpreaderEnemy(enemy, target, ENEMY_CONFIG.combo.spreadPellets, ENEMY_CONFIG.combo.spreadAngle);
    return;
  }
  playSfx("enemyShot");
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const speed = ENEMY_CONFIG.combo.speed;
  game.bullets.push({
    x: enemy.x + Math.cos(angle) * (enemy.radius + 3),
    y: enemy.y + Math.sin(angle) * (enemy.radius + 3),
    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    speed, turnRate: pattern === "homing" ? 2.1 : 0,
    radius: 6, owner: "enemy", damage: 1, life: 4,
    source: enemy, homingTarget: pattern === "homing" ? target : null,
    color: pattern === "homing" ? "#91a7ff" : "#f28cff", parryable: true
  });
}

function traceBeamSegments(x, y, angle, maxDistance, beamWidth, maxBounces) {
  const padding = beamWidth / 2;
  const minimum = 34 + padding;
  const maximumX = WORLD.width - minimum;
  const maximumY = WORLD.height - minimum;
  let originX = x;
  let originY = y;
  let directionX = Math.cos(angle);
  let directionY = Math.sin(angle);
  let remaining = maxDistance;
  const segments = [];

  while (remaining > 1) {
    let hitDistance = remaining;
    let reflectX = false;
    let reflectY = false;
    let hitObstacle = false;
    for (const rect of obstacles) {
      const hit = rayRectDistance(originX, originY, directionX, directionY, rect, padding);
      if (!hit || hit.entry >= hitDistance) continue;
      hitDistance = hit.entry;
      hitObstacle = true;
      const hitX = originX + directionX * hitDistance;
      const hitY = originY + directionY * hitDistance;
      const xFaceDistance = Math.min(
        Math.abs(hitX - (rect.x - padding)),
        Math.abs(hitX - (rect.x + rect.w + padding))
      );
      const yFaceDistance = Math.min(
        Math.abs(hitY - (rect.y - padding)),
        Math.abs(hitY - (rect.y + rect.h + padding))
      );
      reflectX = xFaceDistance <= yFaceDistance + 0.5;
      reflectY = yFaceDistance <= xFaceDistance + 0.5;
    }
    const boundaryXDistance = directionX > 0
      ? (maximumX - originX) / directionX
      : directionX < 0 ? (minimum - originX) / directionX : Infinity;
    const boundaryYDistance = directionY > 0
      ? (maximumY - originY) / directionY
      : directionY < 0 ? (minimum - originY) / directionY : Infinity;
    if (boundaryXDistance >= 0 && boundaryXDistance < hitDistance) {
      hitDistance = boundaryXDistance;
      reflectX = true;
      reflectY = false;
      hitObstacle = true;
    }
    if (boundaryYDistance >= 0 && boundaryYDistance < hitDistance) {
      hitDistance = boundaryYDistance;
      reflectX = false;
      reflectY = true;
      hitObstacle = true;
    } else if (Math.abs(boundaryXDistance - hitDistance) < 0.5
      && Math.abs(boundaryYDistance - hitDistance) < 0.5) {
      reflectX = true;
      reflectY = true;
    }

    const endX = originX + directionX * hitDistance;
    const endY = originY + directionY * hitDistance;
    segments.push({ x1: originX, y1: originY, x2: endX, y2: endY });
    remaining -= hitDistance;
    if (!hitObstacle || segments.length > maxBounces) break;
    if (reflectX) directionX *= -1;
    if (reflectY) directionY *= -1;
    originX = endX;
    originY = endY;
  }
  return segments;
}

function reflectMirrorBullet(bullet, boss) {
  if (bullet.chainAttack) delete bullet.chainAttack;
  if (bullet.cardShot) {
    delete bullet.cardShot;
    bullet.muzzleDistance = 0;
  }
  delete bullet.shotId;
  delete bullet.shotDamageState;
  const target = nearestPlayer(boss.x, boss.y);
  const dir = target
    ? normalize(target.x - boss.x, target.y - boss.y)
    : normalize(-bullet.vx, -bullet.vy);
  bullet.x = boss.x + dir.x * (boss.radius + bullet.radius + 3);
  bullet.y = boss.y + dir.y * (boss.radius + bullet.radius + 3);
  bullet.vx = dir.x * 590;
  bullet.vy = dir.y * 590;
  bullet.owner = "enemy";
  bullet.damage = 2;
  bullet.life = 1.8;
  bullet.radius = 7;
  bullet.color = "#fff08a";
  bullet.source = boss;
  bullet.homingTarget = null;
  bullet.ricochetsRemaining = 0;
  bullet.piercesRemaining = 0;
  bullet.hitPlayers = new Set();
}

function reflectBullet(bullet, player, fromBlade = false) {
  achievements.parry(bullet);
  if (bullet.owner === "enemy" && !bullet.training) {
    if (game.expedition?.lab) {
      expTestLab.parry(player, bullet);
      bullet.labDamage = "parryDamage";
    }
    queueExpeditionParryShockwave(player, fromBlade ? "sword" : player.parryTimer > 0 ? "manual" : "auto");
    if (!bullet.source?.training) expeditionCards.parrySucceeded(player, fromBlade);
  }
  delete bullet.shotId;
  delete bullet.shotDamageState;
  playSfx("parry", player.id);
  const returnTarget = game.mode === "duel"
    ? game.players.find((candidate) => candidate.id !== player.id && !candidate.dead)
    : bullet.source && bullet.source.hp > 0
      ? bullet.source
      : nearestEnemy(player.x, player.y);
  const origin = fromBlade ? bullet : player;
  let dir = returnTarget && returnTarget.hp > 0
    ? normalize(returnTarget.x - origin.x, returnTarget.y - origin.y)
    : normalize(-bullet.vx, -bullet.vy);
  if (!dir.x && !dir.y) dir = normalize(-bullet.vx, -bullet.vy);
  if (fromBlade) {
    burst(bullet.x, bullet.y, "#adfff5", 8);
  } else {
    const offset = player.radius + bullet.radius + 3;
    bullet.x = player.x + dir.x * offset;
    bullet.y = player.y + dir.y * offset;
    if (game.mode === "expedition") bullet.muzzleDistance = offset;
  }
  const shieldMode = game.mode === "shield";
  const bulletSpeed = shieldMode ? 590 * Math.pow(1.15, player.upgrades.fireRate) : 590;
  bullet.vx = dir.x * bulletSpeed;
  bullet.vy = dir.y * bulletSpeed;
  bullet.owner = "player";
  bullet.ownerPlayerId = player.id;
  bullet.damage = shieldMode ? 2 * basePlayerShotDamage(player.upgrades.damage)
    : expeditionCards.attackDamage(player, 2 * expFactor(player, "parry"));
  bullet.life = 1.8;
  bullet.radius = 7;
  bullet.color = "#fff08a";
  bullet.source = null;
  bullet.homingTarget = null;
  bullet.returnTarget = shieldMode ? null : returnTarget;
  bullet.homingTarget = shieldMode && player.upgrades.homing > 0 ? returnTarget : null;
  bullet.returnSpeed = shieldMode ? bulletSpeed : 640;
  bullet.turnRate = shieldMode ? player.upgrades.homing * 0.8 : bullet.turnRate;
  bullet.ricochetsRemaining = shieldMode ? player.upgrades.ricochet : 0;
  bullet.piercesRemaining = shieldMode ? player.upgrades.piercing : 0;
  bullet.hitEnemies = [];
  bullet.hitPlayers = new Set();
  burst(player.x, player.y, "#fff08a", 12);
  game.score += 25;
  if (shieldMode && player.upgrades.spread > 0) {
    const { pelletCount, spacing } = spreadPattern(player.upgrades.spread);
    const baseAngle = Math.atan2(dir.y, dir.x);
    for (let index = 0; index < pelletCount; index++) {
      if (index === (pelletCount - 1) / 2) continue;
      const angle = baseAngle + (index - (pelletCount - 1) / 2) * spacing;
      game.bullets.push({
        ...bullet,
        vx: Math.cos(angle) * bulletSpeed,
        vy: Math.sin(angle) * bulletSpeed,
        hitEnemies: [],
        hitPlayers: new Set()
      });
    }
  }
}

function shieldBlocksBullet(player, bullet) {
  const previousX = Number.isFinite(bullet.previousX) ? bullet.previousX : bullet.x;
  const previousY = Number.isFinite(bullet.previousY) ? bullet.previousY : bullet.y;
  return segmentIntersectsShield(player, previousX, previousY, bullet.x, bullet.y, bullet.radius);
}

function shieldFacesBeam(player, segment, beamWidth) {
  if (game.mode !== "shield") return false;
  return segmentIntersectsShield(
    player, segment.x1, segment.y1, segment.x2, segment.y2, beamWidth / 2
  );
}

function segmentIntersectsShield(player, startX, startY, endX, endY, padding) {
  const forwardX = Math.cos(player.aimAngle);
  const forwardY = Math.sin(player.aimAngle);
  const perpendicularX = -forwardY;
  const perpendicularY = forwardX;
  const startDx = startX - player.x;
  const startDy = startY - player.y;
  const endDx = endX - player.x;
  const endDy = endY - player.y;
  const startForward = startDx * forwardX + startDy * forwardY;
  const endForward = endDx * forwardX + endDy * forwardY;
  const deltaForward = endForward - startForward;
  if (deltaForward >= 0) return false;
  const startAcross = startDx * perpendicularX + startDy * perpendicularY;
  const endAcross = endDx * perpendicularX + endDy * perpendicularY;
  const deltaAcross = endAcross - startAcross;
  const halfWidth = player.shieldWidth + Math.min(player.upgrades.spread, 2) * 5 + padding;
  const bounds = [
    [startForward, deltaForward, player.radius + 4 - padding, player.radius + 15 + padding],
    [startAcross, deltaAcross, -halfWidth, halfWidth]
  ];
  let entry = 0;
  let exit = 1;
  for (const [position, delta, min, max] of bounds) {
    if (Math.abs(delta) < 1e-9) {
      if (position < min || position > max) return false;
      continue;
    }
    let first = (min - position) / delta;
    let last = (max - position) / delta;
    if (first > last) [first, last] = [last, first];
    entry = Math.max(entry, first);
    exit = Math.min(exit, last);
    if (entry > exit) return false;
  }
  return true;
}

function selectDirectionalAimTarget(player, x, y, current) {
  const length = Math.hypot(x, y);
  let best = null, alignment = .5, distance = Infinity;
  for (const target of game.mode === "duel" ? game.players : game.enemies) {
    if (target === current || !validTouchTarget(player, target)) continue;
    const dx = target.x - player.x, dy = target.y - player.y;
    const range = Math.hypot(dx, dy);
    if (range <= 0 || range >= AUTO_AIM_RANGE) continue;
    const dot = (dx * x + dy * y) / (range * length);
    if (dot > alignment + 1e-6 || (dot >= alignment && Math.abs(dot - alignment) <= 1e-6 && range < distance)) {
      best = target;
      alignment = dot;
      distance = range;
    }
  }
  return best;
}

function updatePlayerAim(player, pad) {
  const expedition = game.mode === "expedition";
  const bindings = expedition ? expKeys(player.id) : getPlayerKeyBindings(player.id);
  const touch=player===touchPlayer()&&mobileTouchInputActive();
  const selected=player.touchTarget;
  if(selected&&(!touch||!validTouchTarget(player,selected)||
    !(game.mode==="duel"?game.players:game.enemies).includes(selected)))player.touchTarget=null;
  if (player.controlType === "gamepad") {
    if (!pad) player.autoAimLatched = false;
    if (pad?.autoAim && !player.aimButtonDown && autoAimUsesToggle(player)) {
      player.autoAimLatched = !player.autoAimLatched;
    }
    player.aimButtonDown = !!pad?.autoAim;
  }
  const padAim = player.controlType === "gamepad" &&
    (autoAimUsesToggle(player) ? player.autoAimLatched : !!pad?.autoAim);
  player.autoAimHeld = touch || padAim || (player.controlType === "keyboard" && keyboardAutoAimActive(player));
  player.autoAimTarget = null;

  const keyboardAimX = player.controlType === "keyboard" && player.id === 2
    ? Number(keys.has(bindings.aimRight ?? "KeyL")) - Number(keys.has(bindings.aimLeft ?? "KeyJ")) : 0;
  const keyboardAimY = player.controlType === "keyboard" && player.id === 2
    ? Number(keys.has(bindings.aimDown ?? "KeyK")) - Number(keys.has(bindings.aimUp ?? "KeyI")) : 0;
  const aimXInput = pad?.aimX ?? keyboardAimX, aimYInput = pad?.aimY ?? keyboardAimY;
  const strength = Math.hypot(aimXInput, aimYInput);
  if (!player.autoAimHeld || strength <= .28) player.aimSelectionDeflected = false;
  if (!player.autoAimHeld || touch) player.autoAimSelection = null;
  if (player.autoAimHeld) {
    const targets = game.mode === "duel" ? game.players : game.enemies;
    const lock = player.autoAimSelection;
    if (lock && (!targets.includes(lock) || lock.dead || lock.hp <= 0 ||
      Math.hypot(lock.x - player.x, lock.y - player.y) >= AUTO_AIM_RANGE)) player.autoAimSelection = null;
    let target = player.touchTarget || player.autoAimSelection
      || (game.mode === "duel" ? nearestOpponent(player) : nearestEnemy(player.x, player.y));
    if (!touch && strength >= .55 && !player.aimSelectionDeflected) {
      player.aimSelectionDeflected = true;
      const next = selectDirectionalAimTarget(player, aimXInput, aimYInput, target);
      if (next) target = player.autoAimSelection = next;
    }
    if (target && (player.touchTarget || Math.hypot(target.x - player.x, target.y - player.y) < AUTO_AIM_RANGE)) {
      player.autoAimTarget = target;
      player.aimTarget = target;
      player.aimAngle = Math.atan2(target.y - player.y, target.x - player.x);
      return;
    }
  }

  let aimX = 0, aimY = 0;
  if (pad && Math.hypot(pad.aimX, pad.aimY) > 0.3) {
    aimX = pad.aimX;
    aimY = pad.aimY;
  } else if (player.controlType === "keyboard" && player.id === 1) {
    aimX = mouseWorld.x - player.x;
    aimY = mouseWorld.y - player.y;
  } else if (player.controlType === "keyboard") {
    aimX = keyboardAimX;
    aimY = keyboardAimY;
  }

  if (aimX || aimY) {
    player.aimAngle = Math.atan2(aimY, aimX);
  }
  player.aimTarget = {
    x: player.x + Math.cos(player.aimAngle) * 500,
    y: player.y + Math.sin(player.aimAngle) * 500
  };
}

function updateBeamHeat(beamUser, dt, firing) {
  if (beamUser.beamOverheat > 0) {
    beamUser.beamOverheat = Math.max(0, beamUser.beamOverheat - dt);
    beamUser.beamHeat = Math.max(
      0,
      beamUser.beamHeat - PLAYER_BEAM_HEAT_CAPACITY / PLAYER_BEAM_OVERHEAT_DURATION * dt
    );
    if (beamUser.beamOverheat === 0) beamUser.beamHeat = 0;
    return;
  }
  if (firing) {
    beamUser.beamHeat = Math.min(PLAYER_BEAM_HEAT_CAPACITY, beamUser.beamHeat + dt);
    if (beamUser.beamHeat >= PLAYER_BEAM_HEAT_CAPACITY) {
      beamUser.beamOverheat = PLAYER_BEAM_OVERHEAT_DURATION;
    }
  } else {
    beamUser.beamHeat = Math.max(0, beamUser.beamHeat - 0.35 * dt);
  }
}

function updateEnemies(dt) {
  buildEnemySeparationBuckets();
  updateEnemyHealing(dt);
  let echoes;
  if (game.expedition && !game.expedition.race) {
    for (const player of game.players) {
      for (const echo of expeditionCards.echoActors(player) ?? []) {
        if (expeditionCards.activeEchoTarget(echo)) (echoes ??= []).push(echo);
      }
    }
  }
  for (const enemy of game.enemies) {
    if (enemy.labDummy) continue;
    if (enemy.type === "target") {
      if (enemy.hp <= 0) {
        enemy.respawnTimer -= dt;
        if (enemy.respawnTimer <= 0) enemy.hp = enemy.maxHp;
      }
      continue;
    }
    if (enemy.hp <= 0) continue;
    enemy.fireCooldown -= dt*(game.expedition?.scale.rate??1);
    enemy.touchCooldown -= dt*(game.expedition?.scale.rate??1);
    if(enemy.regional){runRegionBoss(enemy,dt);continue}
    if(enemy.leader){runUnit(enemy,dt);continue}
    if (enemy.variant === "mirror" || enemy.variant === "armorSplitter" || enemy.variant === "chaos") {
      enemy.activeCooldown = Math.max(0, enemy.activeCooldown - dt);
      enemy.armorPulse = Math.max(0, enemy.armorPulse - dt);
      if (enemy.variant === "mirror" || enemy.variant === "chaos") {
        enemy.activeParryTimer = Math.max(0, enemy.activeParryTimer - dt);
        enemy.beamParryCooldown = Math.max(0, enemy.beamParryCooldown - dt);
        enemy.dodgeInvulnerable = Math.max(0, enemy.dodgeInvulnerable - dt);
      }
    } else if (enemy.variant === "airstrikeArmor") {
      enemy.armorPulse = Math.max(0, enemy.armorPulse - dt);
    }
    const playerTarget = enemyTarget(enemy, dt);
    const target = enemyEchoTarget(enemy, echoes) ?? playerTarget;
    if (!target) continue;
    if (enemy.type === "shielder") {
      enemy.shieldLockTimer = Math.max(0, enemy.shieldLockTimer - dt);
      if (enemy.shieldLockTimer <= 0) {
        enemy.shieldAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
      }
    }
    if (enemy.type === "counter") {
      enemy.counterCooldown = Math.max(0, enemy.counterCooldown - dt*(game.expedition?.scale.rate??1));
      if (enemy.counterCooldown <= 0 && enemy.counterWindup <= 0
        && enemy.counterDamage >= enemy.maxHp * ENEMY_CONFIG.counter.damageFraction) {
        enemy.counterDamage = 0;
        enemy.counterWindup = ENEMY_CONFIG.counter.windup;
      }
      if (enemy.counterWindup > 0) {
        enemy.counterWindup = Math.max(0, enemy.counterWindup - dt);
        if (enemy.counterWindup <= 0 && enemy.hp > 0) {
          fireCounterBurst(enemy);
          enemy.counterCooldown = ENEMY_CONFIG.counter.cooldown;
        }
      }
    }
    if (game.mode === "shield" && enemy.type === "runner" && enemy.fireCooldown <= 0) {
      fireEnemy(enemy, target);
      enemy.fireCooldown = 2.6 + Math.random() * 0.8;
    }
    if (enemy.variant === "mirror") updateMirrorBossSkill(enemy);
    if (enemy.variant === "armorSplitter") updateArmorSplitterBossSkill(enemy);
    if (enemy.variant === "airstrikeArmor") updateAirstrikeBoss(enemy, dt);
    const dx = target.x - enemy.x;
    const dy = target.y - enemy.y;
    const distance = Math.hypot(dx, dy) || 1;
    let bossDidAttack = false;
    if (enemy.type === "boss") {
      if (enemy.variant === "beam") {
        updateBeamBoss(enemy, target, dt);
        if (enemy.hp <= 0) continue;
      } else if (enemy.variant === "mirror" && enemy.mirrorUpgrades.beam > 0) {
        updateMirrorBeam(enemy, target, dt);
        if (enemy.hp <= 0) continue;
      } else if (enemy.variant === "chaos") {
        updateChaosBoss(enemy, target, distance, dt);
        if (enemy.hp <= 0) continue;
      } else if (enemy.fireCooldown <= 0 && distance < 700) {
        if (enemy.variant === "splitter") {
          fireBossSplitShot(enemy, target);
          enemy.fireCooldown = enemy.fire * (0.9 + Math.random() * 0.2);
          bossDidAttack = true;
        } else if (enemy.variant === "armorSplitter") {
          fireBossShotgunSplit(enemy, target);
          enemy.fireCooldown = enemy.fire * (0.9 + Math.random() * 0.2);
          bossDidAttack = true;
        } else if (enemy.variant === "airstrikeArmor") {
          fireAirstrikeBossShotgun(enemy, target);
          enemy.fireCooldown = enemy.fire * (0.9 + Math.random() * 0.2);
          bossDidAttack = true;
        } else if (enemy.variant === "mirror") {
          fireMirrorBoss(enemy, target);
          enemy.fireCooldown = Math.max(0.22, enemy.fire * Math.pow(0.9, enemy.mirrorUpgrades.fireRate));
          bossDidAttack = true;
        } else {
          fireBossShotgun(enemy, target);
          enemy.fireCooldown = enemy.fire * (0.9 + Math.random() * 0.2);
          bossDidAttack = true;
        }
      }
    } else if (enemy.type === "shooter" || enemy.type === "tracker") {
      const fireRange = enemy.type === "tracker" ? 650 : 520;
      if (enemy.fireCooldown <= 0 && distance < fireRange) {
        if (enemy.type === "tracker") fireTrackingEnemy(enemy, target);
        else fireEnemy(enemy, target);
        enemy.fireCooldown = enemy.fire * (0.85 + Math.random() * 0.35);
      }
    } else if (["spreader", "shielder", "delayed", "comboShooter"].includes(enemy.type)) {
      const fireRange = enemy.type === "spreader" ? 690 : enemy.type === "shielder" ? 610 : 650;
      if (enemy.fireCooldown <= 0 && distance < fireRange) {
        if (enemy.type === "spreader") {
          fireSpreaderEnemy(enemy, target);
          enemy.fireCooldown = ENEMY_CONFIG.spreader.interval;
        } else if (enemy.type === "shielder") {
          fireEnemy(enemy, target);
          enemy.shieldAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
          enemy.shieldLockTimer = ENEMY_CONFIG.shield.lockTime;
          enemy.fireCooldown = ENEMY_CONFIG.shield.attackInterval;
        } else if (enemy.type === "delayed") {
          fireDelayedEnemy(enemy, target);
          enemy.fireCooldown = ENEMY_CONFIG.delayed.interval;
          if (game.expedition) {
            const stagger = .65 * game.expedition.scale.rate;
            for (const ally of game.enemies) {
              if (ally !== enemy && ally.hp > 0 && ally.type === "delayed") {
                ally.fireCooldown = Math.max(ally.fireCooldown, stagger);
              }
            }
          }
        } else {
          fireComboEnemy(enemy, target);
          enemy.fireCooldown = ENEMY_CONFIG.combo.interval;
        }
      }
    }
    if (bossDidAttack && (enemy.variant || "shotgun") === "shotgun") {
      enemy.bossPauseTimer = BOSS_MOVE.shotgun.pauseAfterShot;
    }
    const clearShot = enemy.type === "tracker" || hasClearShot(enemy, target);
    const bossMovement = enemy.type === "boss"
      ? bossMovementGoal(enemy, target, distance, dt) : null;
    const moveState = enemy.type === "boss" ? "approach" : updateEnemyMoveState(enemy, distance, clearShot, dt);
    const chargerHandled = enemy.type === "charger" && updateChargerMovement(enemy, target, distance, dt);
    const moveFactor = chargerHandled || enemy.counterWindup > 0 ? 0
      : bossMovement ? bossMovement.factor : moveState === "retreat" ? -0.75 : 1;
    if (moveFactor !== 0) {
      let goal = bossMovement ? bossMovement.goal
        : enemy.type === "healer" ? healerMovementGoal(enemy, target, dt) : target;
      if (moveFactor < 0) {
        if (!bossMovement) {
          const away = normalize(enemy.x - target.x, enemy.y - target.y);
          goal = {
            x: clamp(enemy.x + away.x * 240, 50, WORLD.width - 50),
            y: clamp(enemy.y + away.y * 240, 50, WORLD.height - 50)
          };
        }
      }
      let waypoint = enemyWaypoint(enemy, goal, dt);
      if (!waypoint && bossMovement?.fallback) waypoint = enemyWaypoint(enemy, bossMovement.fallback, dt);
      if (waypoint) {
        const desired = normalize(waypoint.x - enemy.x, waypoint.y - enemy.y);
        const separation = enemySeparation(enemy);
        const direction = normalize(desired.x + separation.x * 1.15, desired.y + separation.y * 1.15);
        const speed = enemy.speed * Math.abs(moveFactor);
        const blend = 1 - Math.exp(-dt * 10);
        const smoothed = normalize(
          enemy.moveDirX * (1 - blend) + direction.x * blend,
          enemy.moveDirY * (1 - blend) + direction.y * blend
        );
        const smoothDx = smoothed.x * speed * dt;
        const smoothDy = smoothed.y * speed * dt;
        const directDx = direction.x * speed * dt;
        const directDy = direction.y * speed * dt;
        const smoothingBlocked = blocked(enemy.x + smoothDx, enemy.y + smoothDy, enemy.radius);
        const desiredBlocked = blocked(enemy.x + directDx, enemy.y + directDy, enemy.radius);
        const finalDirection = smoothingBlocked && !desiredBlocked ? direction : smoothed;
        const beforeX = enemy.x;
        const beforeY = enemy.y;
        moveEntity(enemy, finalDirection.x * speed * dt, finalDirection.y * speed * dt, enemy.radius);
        enemy.moveDirX = finalDirection.x;
        enemy.moveDirY = finalDirection.y;
        const moved = Math.hypot(enemy.x - beforeX, enemy.y - beforeY);
        enemy.stuckTimer = moved < speed * dt * 0.18
          ? enemy.stuckTimer + dt : Math.max(0, enemy.stuckTimer - dt * 2);
        if (enemy.stuckTimer >= 1.05) startEnemyRecovery(enemy, target);
      } else {
        enemy.stuckTimer += dt;
        if (enemy.stuckTimer >= 1.05) startEnemyRecovery(enemy, target);
      }
    } else {
      enemy.stuckTimer = 0;
      enemy.moveDirX *= 0.5;
      enemy.moveDirY *= 0.5;
    }
    // Decoys draw attacks but never take contact damage or protect a player standing beside them.
    const contact = target.echoOwner ? nearestPlayer(enemy.x, enemy.y) : target;
    const contactDistance = target.echoOwner && contact
      ? Math.hypot(contact.x - enemy.x, contact.y - enemy.y) : distance;
    if (contact && contactDistance < enemy.radius + contact.radius + 2 && enemy.touchCooldown <= 0) {
      if (!parryEnemyContact(contact, enemy)) hurtPlayer(contact);
      enemy.touchCooldown = 0.85;
    }
  }
  game.enemies = game.enemies.filter((enemy) => enemy.type === "target" || enemy.hp > 0);
}

function hurtPlayer(player, damage = 1) {
  if(game.expedition?.victory)return;
  if(game.expedition?.lab && expTestLab.assist("invincible"))return;
  if (player.invulnerable > 0 || player.dead) return;
  player.invulnerable = 0.9;
  if (player.shields > 0) {
    playSfx("shield", player.id);
    player.shields--;
    burst(player.x, player.y, "#8fe9ff", 14);
    return;
  }
  const cycleDamage = game.mode === "expedition" ? Math.min(game.expedition?.run.loop ?? 0, RUN_SCALE.cap) : 0;
  const taken = expeditionCards.incomingDamage(player, damage + cycleDamage);
  if (game.mode === "expedition" && expeditionCards.shieldOnHit(player, taken)) {
    playSfx("shield", player.id);
    burst(player.x, player.y, "#8fe9ff", 14);
    return;
  }
  playSfx("hurt", player.id);
  if (taken > 0) achievements.markDamage();
  if (game.expedition?.lab) expTestLab.health(player, "taken", Math.min(player.hp, taken));
  player.hp -= taken;
  burst(player.x, player.y, "#ff6076", 12);
  if (player.hp <= 0) {
    player.dead = true;
    player.autoAimLatched = false;
    player.autoAimSelection = null;
    if (game.mode === "expedition") {
      stopExpeditionTraining(player);
      expeditionCards.resetMotion(player);
      expeditionCards.resetParryEffects(player);
      expeditionCards.resetWeaponEffects(player);
      expeditionCards.cancelSkillEffects(player);
      expeditionCards.clearPassiveEffects(player);
      expeditionCards.clearSupplyEffects(player);
      expeditionCards.clearGrenadeEffects(player);
      expeditionCards.clearProjectiles(player);
      player.reviveTime = 0;
      player.expeditionInteractDown = false;
      player.armorPulse = 0;
      player.expeditionLoadout.firingWeapon = null;
    }
    if(game.expedition)game.expedition.run.deaths++;
    game.deaths++;
    if (game.mode !== "duel" && game.mode !== "expedition") {
      game.score = Math.max(0, game.score - 1000);
    }
    if (game.mode === "campaign") saveCampaignDeathCount();
    if (game.mode === "endless") {
      game.endlessDeaths++;
      if (game.endlessDeaths >= 3) {
        try {
          localStorage.removeItem(checkpointStorageKey("endless"));
        } catch (error) {
          checkpointSaveIssue = `エンドレスのセーブデータを消去できません: ${error.message}`;
        }
        checkpointState = null;
        updateCheckpointStartOptions();
        game.state = "lost";
        game.bullets = [];
        game.beams = [];
      } else {
        saveEndlessDeathCount();
      }
    }
    if (game.mode === "duel") {
      const winner = game.players.find((candidate) => !candidate.dead);
      if (winner) {
        game.duelWins[winner.id]++;
        game.duelWinnerId = winner.id;
        if (game.duelWins[winner.id] >= DUEL_WINS_TO_WIN) {
          achievements.modeClear("duel", game.duelWins[player.id]);
          game.state = "won";
          game.bullets = [];
          game.beams = [];
          game.gamepads.clear();
        } else {
          openDuelReward(player, winner);
        }
      } else game.state = "lost";
    } else if (game.players.every((p) => p.dead)) {
      game.state = "lost";
      if (game.mode === "expedition") {
        // Retry the failed encounter without restoring other cleared rooms.
        const s=game.expedition;
        if (!s.race && !s.lab) selectExpeditionDefeatHint(s);
        restoreCombatSupplies(s);
        resetRoomEnemies(s.roomStates[s.currentRoomId]);
        saveExpRun();
      }
    }
  }
}

function ricochetBulletAtWall(bullet, previousX, previousY, hitRect, hitBoundary) {
  if (hitBoundary) {
    if (bullet.x - bullet.radius < 34 || bullet.x + bullet.radius > WORLD.width - 34) {
      bullet.vx = -bullet.vx;
      bullet.x = previousX;
    }
    if (bullet.y - bullet.radius < 34 || bullet.y + bullet.radius > WORLD.height - 34) {
      bullet.vy = -bullet.vy;
      bullet.y = previousY;
    }
    return;
  }
  const hitX = circleRect(bullet.x, previousY, bullet.radius, hitRect);
  const hitY = circleRect(previousX, bullet.y, bullet.radius, hitRect);
  if (hitX && !hitY) {
    bullet.vx = -bullet.vx;
    bullet.x = previousX;
  } else if (hitY && !hitX) {
    bullet.vy = -bullet.vy;
    bullet.y = previousY;
  } else {
    bullet.vx = -bullet.vx;
    bullet.vy = -bullet.vy;
    bullet.x = previousX;
    bullet.y = previousY;
  }
}

function rayCircleDistance(x, y, dx, dy, centerX, centerY, radius) {
  const offsetX = centerX - x, offsetY = centerY - y;
  const outside = offsetX ** 2 + offsetY ** 2 - radius ** 2;
  if (outside <= 0) return 0;
  const projection = offsetX * dx + offsetY * dy;
  const discriminant = projection ** 2 - outside;
  return projection > 0 && discriminant >= 0 ? projection - Math.sqrt(discriminant) : Infinity;
}

function hitEnemyWithPlayerBullet(bullet, enemy, hitAt) {
  if (enemy.variant === "mirror" || enemy.variant === "chaos") {
    if (enemy.activeParryTimer > 0) {
      if (bullet.parryBurst || bullet.echoOwner || bullet.droneOwner) bullet.life = 0;
      else reflectMirrorBullet(bullet, enemy);
      return false;
    }
    if (enemy.dodgeInvulnerable > 0) {
      bullet.life = 0;
      return false;
    }
  }
  if (enemy.type === "shielder" && enemyShieldBlocks(enemy, bullet)) {
    enemy.shieldHp = Math.max(0, enemy.shieldHp - Math.max(0, bullet.damage || 0));
    if (enemy.shieldHp <= 0) {
      burst(bullet.x, bullet.y, "#fff0a3", 12);
      playSfx("shieldBreak");
    } else burst(bullet.x, bullet.y, "#61d9ff", 3);
    bullet.life = 0;
    return false;
  }
  let damage = playerShotDamage(bullet, enemy);
  const card = bullet.cardShot;
  const impact = card && expeditionCards.prepareImpact(bullet, enemy, hitAt);
  if (card) damage = expeditionCards.shotDamage(bullet, enemy, damage);
  const dealt = damageEnemy(enemy, damage, bullet.shotDamageState ? bullet.shotId : null, bullet);
  if (impact) impact(dealt);
  if (bullet.chainAttack) expeditionCards.chainHit(bullet.chainAttack, enemy, dealt);
  if (bullet.hitEnemies) bullet.hitEnemies.push(enemy);
  if (card) {
    if (expeditionCards.continueAfterHit(bullet)) return true;
    bullet.life = 0;
    return false;
  }
  if (bullet.piercesRemaining > 0) {
    bullet.piercesRemaining--;
    return true;
  }
  bullet.life = 0;
  return false;
}

function updateBullets(dt) {
  const bulletsToUpdate = game.bullets;
  game.bullets = [];
  for (const bullet of bulletsToUpdate) {
    if (game.state !== "playing") break;
    if (game.expedition?.victory>0)break;
    const expedition = game.mode === "expedition";
    const expeditionShot = expedition && bullet.owner === "player";
    if (bullet.cardShot?.shot.player.dead || bullet.echoOwner?.dead || bullet.droneOwner?.dead) continue;
    const previousX = bullet.x;
    const previousY = bullet.y;
    if (!expeditionShot) bullet.life -= dt;
    if (bullet.life <= 0) continue;
    let moveTime = dt;
    if (bullet.launchDelay > 0) {
      if (expeditionShot) moveTime = Math.max(0, dt - bullet.launchDelay);
      bullet.launchDelay = Math.max(0, bullet.launchDelay - dt);
      if (bullet.launchDelay > 0) {
        if (!expedition || bullet.owner !== "enemy" || !expeditionArmorStops(bullet, 0)) game.bullets.push(bullet);
        continue;
      }
    }
    if (bullet.owner === "player" && bullet.homingTarget && !bullet.returnTarget) {
      if (bullet.homingTarget.hp <= 0) {
        bullet.homingTarget = game.mode === "duel"
          ? game.players.find((player) => player.id !== bullet.ownerPlayerId && !player.dead)
          : nearestEnemy(bullet.x, bullet.y);
      }
      if (bullet.homingTarget) {
        const targetAngle = Math.atan2(
          bullet.homingTarget.y - bullet.y, bullet.homingTarget.x - bullet.x
        );
        const currentAngle = Math.atan2(bullet.vy, bullet.vx);
        const delta = Math.atan2(Math.sin(targetAngle - currentAngle), Math.cos(targetAngle - currentAngle));
        const angle = currentAngle + clamp(delta, -bullet.turnRate * dt, bullet.turnRate * dt);
        bullet.vx = Math.cos(angle) * bullet.speed;
        bullet.vy = Math.sin(angle) * bullet.speed;
      }
    }
    if (bullet.owner === "enemy" && bullet.homingTarget) {
      if (bullet.homingTarget.dead || (bullet.homingTarget.echoOwner && !expeditionCards.activeEchoTarget(bullet.homingTarget)))
        bullet.homingTarget = nearestPlayer(bullet.x, bullet.y);
      if (bullet.homingTarget) {
        const targetAngle = Math.atan2(bullet.homingTarget.y - bullet.y, bullet.homingTarget.x - bullet.x);
        const currentAngle = Math.atan2(bullet.vy, bullet.vx);
        const delta = Math.atan2(Math.sin(targetAngle - currentAngle), Math.cos(targetAngle - currentAngle));
        const angle = currentAngle + clamp(delta, -bullet.turnRate * dt, bullet.turnRate * dt);
        bullet.vx = Math.cos(angle) * bullet.speed;
        bullet.vy = Math.sin(angle) * bullet.speed;
      }
    }
    if (bullet.owner === "player" && bullet.returnTarget) {
      if (bullet.returnTarget.hp <= 0) bullet.returnTarget = nearestEnemy(bullet.x, bullet.y);
      if (bullet.returnTarget) {
        const muzzle = bullet.muzzleDistance || 0;
        const prior = muzzle ? normalize(bullet.vx, bullet.vy) : { x: 0, y: 0 };
        const x = bullet.x - prior.x * muzzle, y = bullet.y - prior.y * muzzle;
        const dir = normalize(bullet.returnTarget.x - x, bullet.returnTarget.y - y);
        bullet.x = x + dir.x * muzzle;
        bullet.y = y + dir.y * muzzle;
        bullet.vx = dir.x * bullet.returnSpeed;
        bullet.vy = dir.y * bullet.returnSpeed;
      }
    }
    if (expeditionShot) {
      if (bullet.cardShot) expeditionCards.updateProjectile(bullet, moveTime);
      else updateExpeditionPlayerBullet(bullet, moveTime);
      if (bullet.life > 0 && !game.expedition?.victory) game.bullets.push(bullet);
      continue;
    }
    if (expedition && bullet.owner === "enemy" && expeditionArmorStops(bullet, dt)) continue;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.previousX = previousX;
    bullet.previousY = previousY;
    if (bullet.owner === "enemy" || game.mode === "duel" && bullet.owner === "player") {
      const hitWall = obstacles.some((rect) => circleRect(bullet.x, bullet.y, bullet.radius, rect));
      const hitBoundary = bullet.x - bullet.radius < 34 || bullet.y - bullet.radius < 34
        || bullet.x + bullet.radius > WORLD.width - 34 || bullet.y + bullet.radius > WORLD.height - 34;
      if (hitWall || hitBoundary) {
        if (bullet.splitsOnWall) {
          splitBossBullet(bullet);
          bullet.life = 0;
          continue;
        }
        const hitRect = obstacles.find((rect) => circleRect(bullet.x, bullet.y, bullet.radius, rect));
        if (bullet.ricochetsRemaining > 0) {
          bullet.ricochetsRemaining--;
          ricochetBulletAtWall(bullet, previousX, previousY, hitRect, hitBoundary);
        } else {
          bullet.life = 0;
          continue;
        }
      }
      for (const player of game.players) {
        if (player.dead) continue;
        if (game.mode === "duel" && bullet.owner === "player" && player.id === bullet.ownerPlayerId) continue;
        const distance = Math.hypot(bullet.x - player.x, bullet.y - player.y);
        const swing = bullet.owner === "enemy" && swordParry(player, bullet);
        if (swing) {
          reflectBullet(bullet, player, swing);
          break;
        }
        if ((game.mode === "shield" && bullet.owner === "enemy" && shieldBlocksBullet(player, bullet))
          || (player.activeParryTimer > 0 && distance < player.radius + bullet.radius)
          || (player.parryTimer > 0 && distance < player.radius + bullet.radius + PARRY_PROJECTILE_PADDING)) {
          reflectBullet(bullet, player);
          break;
        }
        if (distance < player.radius + bullet.radius
          && !(bullet.hitPlayers && bullet.hitPlayers.has(player.id))) {
          hurtPlayer(player, bullet.damage);
          if (bullet.piercePlayers) {
            bullet.hitPlayers.add(player.id);
          } else if (bullet.piercesRemaining > 0) {
            bullet.piercesRemaining--;
            if (!bullet.hitPlayers) bullet.hitPlayers = new Set();
            bullet.hitPlayers.add(player.id);
          } else {
            if (!bullet.hitPlayers) bullet.hitPlayers = new Set();
            bullet.hitPlayers.add(player.id);
            bullet.life = 0;
            break;
          }
        }
      }
    } else {
      for (const enemy of game.enemies) {
        if (enemy.hp <= 0) continue;
        if (bullet.hitEnemies && bullet.hitEnemies.includes(enemy)) continue;
        if (Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y) < bullet.radius + enemy.radius
          && !hitEnemyWithPlayerBullet(bullet, enemy)) break;
      }
      const hitRect = obstacles.find((rect) => circleRect(bullet.x, bullet.y, bullet.radius, rect));
      const hitBoundary = bullet.x - bullet.radius < 34 || bullet.y - bullet.radius < 34
        || bullet.x + bullet.radius > WORLD.width - 34 || bullet.y + bullet.radius > WORLD.height - 34;
      if ((hitRect || hitBoundary) && bullet.life > 0) {
        if (bullet.ricochetsRemaining > 0) {
          bullet.ricochetsRemaining--;
          ricochetBulletAtWall(bullet, previousX, previousY, hitRect, hitBoundary);
        } else {
          bullet.life = 0;
        }
      }
    }
    if (bullet.life > 0 && !game.expedition?.victory) game.bullets.push(bullet);
  }
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 35 + Math.random() * 140;
    game.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 0.25 + Math.random() * 0.35, maxLife: 0.6, color
    });
  }
}

function updateParticles(dt) {
  for (const particle of game.particles) {
    if (particle.pickup) {
      particle.life -= dt;
      for (const player of game.players) {
        if (!player.dead && player.hp < player.maxHp && Math.hypot(particle.x - player.x, particle.y - player.y) < 27) {
          playSfx("pickup", player.id);
          if (game.mode === "expedition") healExpPlayer(player, 1);
          else player.hp++;
          particle.life = 0;
          burst(particle.x, particle.y, "#72e6d0", 8);
        }
      }
    } else {
      particle.life -= dt;
      particle.x += (particle.vx || 0) * dt;
      particle.y += (particle.vy || 0) * dt;
      particle.vx *= 0.95;
      particle.vy *= 0.95;
    }
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);
  for (const damageNumber of game.damageNumbers) {
    damageNumber.life -= dt;
    damageNumber.y -= 30 * dt;
  }
  game.damageNumbers = game.damageNumbers.filter((damageNumber) => damageNumber.life > 0);
}
function update(dt) {
  if (expTestLab.isOpen()) { expTestLab.poll(); return; }
  if(game.mode==="expedition" && (expeditionBlurred||document.hidden))return;
  updateExpCardSetNotice(dt);
  if(game.expedition?.race && game.state==="lost"){
    startGame();
    return;
  }
  if(game.expedition?.victory>0 && game.state==="playing"){
    const s=game.expedition;
    updateExpeditionParryShockwaves(dt);
    const held=getConnectedGamepads().some((_,i)=>readGamepad(i,1)?.confirm);
    if(held&&s.outro.held===false)skipOutro();
    s.outro.held=held;
    s.victory=Math.max(0,s.victory-dt);
    s.transitionLock=s.victory;
    if(s.outro.total-s.victory>.16)updateParticles(dt*.42);
    if(!s.victory){
      game.bullets=[];game.beams=[];
      updateExpeditionCombatState(0);
      try{localStorage.setItem(EXP_SAVE_KEY+".seen."+s.outro.id,"1")}catch{}
      resetExpInput();musicVolume();s.outro=null;
      applySfxVolume();
      finishExpeditionVictory(s);
    }
    return;
  }
  updateGamepadMenuInput();
  if (game.state === "duelReward") {
    game.beams = [];
    updateDuelRewardInput();
    return;
  }
  if (game.state === "shop") {
    game.beams = [];
    updateShopInput();
    return;
  }
  if (game.state === "rangeShop") {
    game.beams = [];
    updateRangeShopInput();
    return;
  }
  if (game.state !== "playing") {
    game.beams = [];
    return;
  }
  game.beams = [];
  if (game.expedition?.lab) expTestLab.tick(dt);
  if (game.wavePause > 0) {
    game.wavePause -= dt;
    if (game.wavePause <= 0) {
      if (game.mode !== "endless" && game.wave >= finalWaveForMode(game.mode)) {
        achievements.modeClear(game.mode);
        game.state = "won";
        return;
      }
      if (game.mode === "campaign" || game.mode === "endless" || game.mode === "shield") spawnWave();
    }
  }

  for (const player of game.players) {
    if (game.state !== "playing" || game.expedition?.victory>0) break;
    playerInput(player, dt);
  }
  if (game.state !== "playing") return;
  if (game.mode === "expedition") {
    game.expedition.seconds += dt;
    updateExpeditionTraining(dt);
    const roomId = game.expedition.currentRoomId;
    updateExpRevive(dt);
    if (updateExpeditionPickups()) return;
    updateExpeditionTransitions();
    if (game.state !== "playing") return;
    if (game.expedition.currentRoomId === roomId) expeditionCards.updateShieldCharge(dt);
  }
  updateEnemies(dt);
  if (game.mode === "expedition") {
    updateExpeditionGrenades(dt);
    updateExpeditionMeleeEffects(dt);
    if (!game.expedition.victory) expeditionCards.updateSkillEffects(dt);
    expeditionCards.updatePassiveAttacks(dt);
  }
  updateBullets(dt);
  if (game.mode === "expedition") updateExpeditionParryShockwaves(dt);
  updateParticles(dt);
  if (game.mode === "expedition") {
    for (const player of game.players) player.armorPulse = Math.max(0, player.armorPulse - dt);
    updateExpeditionCombatState(dt);
    if (game.expedition.raceVictoryPending) {
      game.expedition.raceVictoryPending = false;
      finishExpeditionVictory(game.expedition);
    }
    showFirstSpGuide();
  }

  if ((game.mode === "campaign" || game.mode === "endless" || game.mode === "shield") && game.state === "playing"
    && game.enemies.length === 0 && game.wave > 0 && game.wavePause <= 0) {
    achievements.waveClear(game.mode, game.wave);
    const bossBonus = game.wave % 3 === 0 ? game.wave / 3 * 2 : 0;
    for (const player of game.players) {
      player.coins += 1 + (player.passiveSkill === "coinCollector" ? 1 : 0) + bossBonus;
    }
    if (game.mode === "shield" && game.wave >= REFLECT_SURVIVAL_MAX_WAVE) {
      achievements.modeClear(game.mode);
      game.state = "won";
    } else if (game.wave % 3 === 0) {
      openShop();
    } else if (game.mode !== "endless" && game.wave >= MAX_WAVE) {
      achievements.modeClear(game.mode);
      game.state = "won";
    } else {
      game.wavePause = 1.6;
    }
  }
}

function frame(time) {
  const maxStep = game.mode === "expedition" ? 1 / 30 : 0.033;
  const frameMs = time - game.lastTime;
  const dt = Math.min(frameMs / 1000 || 0, maxStep);
  game.lastTime = time;
  updateControllerStatus(time);
  update(dt);
  if (game.expedition?.lab) expTestLab.finishFrame(frameMs);
  syncFieldMusic();
  updateMobileTouchUI();
  updateGameOverPanel();
  draw(dt);
  updateCodexDemo(time);
  requestAnimationFrame(frame);
}
