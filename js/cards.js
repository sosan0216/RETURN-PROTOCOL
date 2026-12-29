"use strict";

// EXPEDITION card collection, loadouts, stats and projectile rules.
const expeditionCards = (() => {
  const sets = Object.freeze(["basic", "bastion", "phantom", "overseer"]);
  const bossSets = new Map([["east", "bastion"], ["west", "phantom"], ["south", "overseer"]]);
  const statLabels = {
    attack: ["攻撃力", "Damage"], maxHp: ["最大HP", "Max HP"],
    damageTaken: ["被ダメージ", "Damage taken"], fireRate: ["連射速度", "Fire rate"],
    reloadTime: ["リロード時間", "Reload time"], bulletDamage: ["弾威力", "Bullet damage"],
    bulletFireRate: ["弾の連射速度", "Bullet fire rate"]
  };

  function statStages(values, mode = null, stillValues = null) {
    const statsAt = (table, level) => Object.entries(table).map(([key, stages]) => [key, stages[level]]);
    const ratios = entries => Object.fromEntries(entries.map(([key, percent]) => [key, percent / 100]));
    const describe = (entries, lang) => entries.map(([key, value]) =>
      statLabels[key][lang] + " " + (value < 0 ? "−" : "+") + Math.abs(value) + "%").join(lang === 0 ? "、" : ", ");
    return Object.values(values)[0].map((_, level) => {
      const stage = statsAt(values, level), stats = ratios(stage);
      const still = stillValues ? statsAt(stillValues, level) : null;
      const effects = mode ? { condition: { mode, duration: 2, stats, ...(still && { stillStats: ratios(still) }) } } : { stats };
      const lead = mode === "moving" ? ["移動中の最大値", "Max while moving"]
        : mode === "still" ? ["静止中の最大値", "Max while stationary"] : null;
      const description = [0, 1].map(lang => (lead ? lead[lang] + " · " : "") + describe(stage, lang)
        + (still ? (lang === 0 ? "。静止中 · " : ". While stationary · ") + describe(still, lang) : ""));
      return { level, effects, description: Object.freeze(description) };
    });
  }

  const statStageOverrides = {
    berserker: statStages({ attack: [15,20,25,30], maxHp: [-10,-15,-20,-25] }),
    "heavy-armor": statStages({ damageTaken: [-15,-20,-25], attack: [-5,-10,-15] }),
    overclock: statStages({ fireRate: [15,20,25,30], reloadTime: [15,20,25,30] }),
    "precision-shot": statStages({ bulletDamage: [30,40,50,60], bulletFireRate: [-15,-20,-25,-30] }),
    "run-and-gun": statStages({ attack: [15,20,25,35] }, "moving"),
    "frenzied-berserker": statStages({ attack: [40,55,70,90], maxHp: [-25,-35,-45,-55] }),
    fortress: statStages({ damageTaken: [-30,-40,-50,-60], attack: [-15,-20,-30,-40] }),
    "heavy-cannon": statStages({ bulletDamage: [80,100,120,160], bulletFireRate: [-40,-45,-50,-55] }),
    "stationary-turret": statStages({ attack: [25,40,50], fireRate: [25,40,50] }, "still"),
    "limit-break": statStages({ fireRate: [50,65,80,100], reloadTime: [50,65,80,100] }),
    "speed-demon": statStages({ attack: [40,60,80] }, "moving", { attack: [-20,-30,-40] })
  };

  const baseSupplyCapacity = { heal: 2, grenade: EXPEDITION_GRENADE.capacity };
  function projectileStages(kind, common, stages, describe) {
    return stages.map((params, level) => ({ level, projectile: { [kind]: { ...common, ...params } },
      description: Object.freeze(describe(params)) }));
  }

  const percent = (value, precision = 1) => (Math.round(100 * value * precision) / precision) + "%";
  function effectStages(key, common, stages, describe) {
    return stages.map((params, level) => ({ level, [key]: { ...common, ...params },
      description: Object.freeze(describe(params)) }));
  }
  const stageOverrides = Object.freeze({
    ...statStageOverrides,
    "quick-charge": effectStages("supply", { capacity: { grenade: 1 } },
      [-.2, -.1, 0].map(grenadeDamage => ({ grenadeDamage })), ({ grenadeDamage }) => grenadeDamage
        ? [`グレネード上限3個。威力−${percent(-grenadeDamage)}`, `Grenade capacity 3. Damage −${percent(-grenadeDamage)}`]
        : ["グレネード上限3個。威力低下なし", "Grenade capacity 3. Full grenade damage"]),
    "power-grenade": effectStages("grenade", {}, [.25, .5, .75].map(damageBonus => ({ damageBonus })), ({ damageBonus }) => [
      `グレネード威力＋${percent(damageBonus)}`, `Grenade damage +${percent(damageBonus)}`
    ]),
    demolisher: effectStages("grenade", {}, [
      { damageBonus: 1, radiusBonus: -.1 }, { damageBonus: 1.5, radiusBonus: -.2 }, { damageBonus: 2, radiusBonus: -.3 }
    ], ({ damageBonus, radiusBonus }) => [
      `グレネード威力＋${percent(damageBonus)}、本体の爆発半径−${percent(-radiusBonus)}`,
      `Grenade damage +${percent(damageBonus)}, main blast radius −${percent(-radiusBonus)}`
    ]),
    "wide-blast": effectStages("grenade", {}, [.3, .6, .9].map(radiusBonus => ({ radiusBonus })), ({ radiusBonus }) => [
      `グレネード本体とクラスターの爆発半径＋${percent(radiusBonus)}`,
      `Main grenade and Cluster blast radius +${percent(radiusBonus)}`
    ]),
    "grenade-supply": effectStages("supply", { noticeDuration: 1.25 },
      [.05, .075, .1].map(probability => ({ probability })), ({ probability }) => [
        `敵撃破時に${percent(probability, 10)}の確率でグレネードを1個補充`,
        `Defeating an enemy has a ${percent(probability, 10)} chance to restore one grenade`
      ]),
    "medical-pouch": effectStages("supply", { capacity: { heal: 1 } }, [0, .1].map(healing => ({ healing })), ({ healing }) => [
      `回復アイテム上限3個。回復量＋${percent(healing)}`,
      `Medkit capacity 3. Medkit healing +${percent(healing)}`
    ]),
    medic: effectStages("supply", {}, [.2, .3, .4, .5].map(healing => ({ healing })), ({ healing }) => [
      `回復アイテムの回復量＋${percent(healing)}`, `Medkit healing +${percent(healing)}`
    ]),
    "large-backpack": effectStages("supply", { capacity: { heal: 2 } },
      [{ healing: 0, grenadeDamage: -.15 }, { healing: .15, grenadeDamage: -.25 }, { healing: .3, grenadeDamage: -.35 }],
      ({ healing, grenadeDamage }) => [
        `回復アイテム上限4個。回復量＋${percent(healing)}、グレネード威力−${percent(-grenadeDamage)}`,
        `Medkit capacity 4. Medkit healing +${percent(healing)}, grenade damage −${percent(-grenadeDamage)}`
      ]),
    "emergency-treatment": effectStages("supply", { stats: { movement: .4, damageTaken: -.3 } },
      [3, 4, 5].map(duration => ({ duration })), ({ duration }) => [
        `回復アイテム使用後${duration}秒間、移動速度＋40%、被ダメージ−30%`,
        `For ${duration}s after using a medkit, movement speed +40% and damage taken −30%`
      ]),
    "high-medic": effectStages("supply", {}, [
      { healing: .6, maxHp: -.1 }, { healing: .8, maxHp: -.12 },
      { healing: 1, maxHp: -.15 }, { healing: 1.25, maxHp: -.2 }
    ], ({ healing, maxHp }) => [
      `回復アイテムの回復量＋${percent(healing)}、最大HP−${percent(-maxHp)}`,
      `Medkit healing +${percent(healing)}, max HP −${percent(-maxHp)}`
    ]).map(stage => ({ ...stage, effects: { stats: { maxHp: stage.supply.maxHp } } })),
    recycle: effectStages("supply", { noticeDuration: 1.25 }, [.15, .25, .35].map(probability => ({ probability })), ({ probability }) => [
      `回復アイテム使用時に${percent(probability)}の確率で消費しない`,
      `Using a medkit has a ${percent(probability)} chance to keep it`
    ]),
    unyielding: effectStages("supply", { hpRatio: .30 },
      [-.3, -.4, -.5].map(damageTaken => ({ stats: { damageTaken } })), ({ stats }) => [
        `HP30%以下で被ダメージ−${percent(-stats.damageTaken)}`,
        `Damage taken −${percent(-stats.damageTaken)} at 30% HP or less`
      ]),
    "shield-generator": effectStages("passive", {}, [15, 12, 9].map(charge => ({ charge })), ({ charge }) => [
      `戦闘中に無被弾${charge}秒でシールド1枚`,
      `Gain one shield after ${charge}s without taking damage in combat`
    ]),
    drone: effectStages("passive", { range: 260, speed: 540, radius: 4, life: .65,
      followBack: 32, followSide: 18, followRate: 9 },
      [{ damage: 1.2, interval: .60 }, { damage: 1.6, interval: .55 },
        { damage: 2, interval: .50 }, { damage: 2.4, interval: .45 }], ({ damage, interval }) => [
        `追従ドローン1機が${interval.toFixed(2)}秒ごとに自動射撃。1発の基本威力${damage}`,
        `One follower drone fires every ${interval.toFixed(2)}s. Base damage ${damage} per shot`
      ]),
    orbital: effectStages("passive", { damage: 1.5, interval: .75, orbitRadius: 56, radiansPerSecond: 2 * Math.PI / 1.5, radius: 10 },
      [1, 2, 3].map(count => ({ count })), ({ count }) => [
        `エネルギー球${count}個が周囲を回転し、接触で各1.5ダメージ`,
        `${count} orbiting energy ${count === 1 ? "orb deals" : "orbs each deal"} 1.5 damage on contact`
      ]),
    "chain-lightning": effectStages("passive", { interval: .5, damage: .4, range: 112, life: .18 },
      [{ probability: .2, count: 3 }, { probability: .25, count: 4 }, { probability: .3, count: 5 }],
      ({ probability, count }) => [
        `通常攻撃命中時に${percent(probability)}で発動し、最大${count}体に追加連鎖`,
        `A normal attack has a ${percent(probability)} chance to chain to up to ${count} additional targets`
      ]),
    reset: effectStages("skill", {}, [.95, .925, .9].map(remaining => ({ remaining })), ({ remaining }) => [
      `敵撃破時、残りスキルCTを${percent(1 - remaining, 10)}短縮`,
      `Your kills reduce the remaining skill cooldown by ${percent(1 - remaining, 10)}`
    ]),
    "over-reset": effectStages("skill", {}, [
      { remaining: .85, cooldown: 1.3 }, { remaining: .8, cooldown: 1.4 }, { remaining: .75, cooldown: 1.5 }
    ], ({ remaining, cooldown }) => [
      `敵撃破時、残りスキルCTを${percent(1 - remaining)}短縮。基本CT＋${percent(cooldown - 1)}`,
      `Your kills reduce the remaining skill cooldown by ${percent(1 - remaining)}. Base cooldown +${percent(cooldown - 1)}`
    ]),
    afterburner: effectStages("skill", { duration: 5 },
      [.3, .4, .5].map(rate => ({ stats: { movement: rate, fireRate: rate } })), ({ stats }) => [
        `スキル終了後5秒間、移動速度・連射速度＋${percent(stats.movement)}`,
        `Movement speed and fire rate +${percent(stats.movement)} for 5s after a skill ends`
      ]),
    echo: effectStages("skill", { duration: 3, firstShot: .25, interval: .5, range: 260, lureRange: 260, speed: 540, radius: 4, life: .65 },
      [{ count: 1, damage: .8 }, { count: 1, damage: 1.2 }, { count: 1, damage: 1.6 }, { count: 2, damage: 1.2 }],
      ({ count, damage }) => [
        `スキル発動時に残像${count}体。威力${damage}の自動射撃で攻撃し、近くの通常敵を引きつける`,
        `Using a skill creates ${count} ${count === 1 ? "afterimage" : "afterimages"} that fire for ${damage} base damage per shot and lure nearby regular enemies`
      ]),
    "dual-skill": effectStages("skill", {}, [{ capacity: 2, cooldown: 1.5 }, { capacity: 3, cooldown: 1.8 }],
      ({ capacity, cooldown }) => [
        `スキルを${capacity}回分ストック可能。充填時間＋${percent(cooldown - 1)}`,
        `Store up to ${capacity} skill charges. Recharge time +${percent(cooldown - 1)}`
      ]),
    cluster: effectStages("grenade", { offset: 70, radius: 45, damage: .35, life: .26 },
      [3, 4, 5].map(count => ({ count })), ({ count }) =>
        [`グレネード本体と同時に小爆発${count}回`, `${count} small blasts alongside the main grenade explosion`]),
    gravity: effectStages("grenade", { duration: .45, speed: 170 },
      [150, 180, 210].map(radius => ({ radius })), ({ radius }) =>
        [`グレネード爆発前に半径${radius}の雑魚敵を引き寄せる`, `Before detonation, pulls non-boss enemies within radius ${radius}`]),
    "tactical-reload": effectStages("weapon", {},
      [3, 4, 5].map((duration, level) => ({ duration, stats: { fireRate: [.3, .35, .4][level] } })),
      ({ duration, stats }) => [
        `リロード完了後${duration}秒間、連射速度＋${percent(stats.fireRate)}`,
        `Fire rate +${percent(stats.fireRate)} for ${duration}s after completing a reload`
      ]),
    "last-bullet": effectStages("weapon", {}, [2, 2.75, 3.5].map(damage => ({ damage })), ({ damage }) => [
      `マガジンを撃ち切る最後の射撃の威力${damage}倍`,
      `The attack that empties your magazine deals ${damage}× damage`
    ]),
    "quick-swap": effectStages("weapon", { damage: 2 }, [5, 4, 3].map(cooldown => ({ cooldown })), ({ cooldown }) => [
      `別武器への切り替え後、最初の通常射撃・斬撃の威力2倍。CT${cooldown}秒`,
      `Your first normal shot or sword swing after switching weapons deals double damage. Cooldown ${cooldown}s`
    ]),
    shockwave: effectStages("parry", {}, [1.25, 1.5, 1.75, 2].map(multiplier => ({ waveRadius: multiplier, waveDamage: multiplier })),
      ({ waveDamage }) => {
        const bonus = percent(waveDamage - 1);
        return ["パリィ衝撃波の威力・範囲＋" + bonus, "Parry shockwave damage and radius +" + bonus];
      }),
    "grand-shock": effectStages("parry", {}, [
      { waveDamage: 2.5, waveRadius: 2, cooldown: 1.25, grandShock: 1 },
      { waveDamage: 3.5, waveRadius: 2.25, cooldown: 1.5, grandShock: 2 },
      { waveDamage: 5, waveRadius: 2.5, cooldown: 1.75, grandShock: 3 }
    ], ({ waveDamage, waveRadius, cooldown }) => [
      `パリィ衝撃波の威力＋${percent(waveDamage - 1)}、範囲＋${percent(waveRadius - 1)}。パリィCT・剣での衝撃波間隔＋${percent(cooldown - 1)}`,
      `Parry shockwave damage +${percent(waveDamage - 1)}, radius +${percent(waveRadius - 1)}. Parry cooldown and sword wave interval +${percent(cooldown - 1)}`
    ]),
    "reflect-burst": effectStages("parry", { damage: .75, interval: .75, speed: 520, life: .8, radius: 4 },
      [8, 12, 16].map(count => ({ count })), ({ count }) =>
        [`パリィ成功時、全周へ反撃弾${count}発`, `A successful parry fires ${count} evenly spaced countershots`]),
    "counter-charge": effectStages("parry", {}, [2, 2.5, 3].map(damage => ({ damage })), ({ damage }) =>
      [`パリィ後の次の通常射撃・斬撃の威力${damage}倍`, `Your next normal shot or sword swing after a parry deals ${damage}× damage`]),
    adrenaline: effectStages("parry", { duration: 3 }, [[.3, .2], [.4, .25], [.5, .3], [.6, .35]]
      .map(([fireRate, movement]) => ({ stats: { fireRate, movement } })), ({ stats }) => [
        `パリィ後3秒間、連射速度＋${percent(stats.fireRate)}、移動速度＋${percent(stats.movement)}`,
        `Fire rate +${percent(stats.fireRate)} and movement speed +${percent(stats.movement)} for 3 seconds after parrying`
      ]),
    "recovery-parry": effectStages("parry", { interval: 5 }, [.05, .1, .15].map(fraction => ({ fraction })), ({ fraction }) =>
      [`パリィ成功時、最大HPの${percent(fraction, 10)}を回復`, `Successful parries restore ${percent(fraction, 10)} of max HP`]),
    piercing: projectileStages("pierce", { count: 1 }, [.5,.65,.8].map(falloff => ({ falloff })), ({ falloff }) =>
      ["敵を1体貫通。貫通後の威力" + percent(falloff), "Pierce one enemy. Retains " + percent(falloff) + " damage after piercing"]),
    ricochet: projectileStages("bounce", {}, [1,2].map(count => ({ count })), ({ count }) =>
      ["弾丸が壁で最大" + count + "回反射", "Wall bounces up to " + count]),
    impact: projectileStages("impact", { radius: 45, interval: .18, effectLife: .24 },
      [.25,.35,.5].map(damage => ({ damage })), ({ damage }) =>
        ["命中ダメージの" + percent(damage) + "で追加爆発", "Extra blast deals " + percent(damage) + " of damage dealt by the hit"]),
    "high-piercing": projectileStages("pierce", {},
      [2, 3, 4, 5].map((count, level) => ({ count, damage: [.9, .85, .8, .75][level], falloff: level === 3 ? .77 : .7 })),
      ({ count, damage, falloff }) => [
        `敵を最大${count}体貫通。基本弾威力−${percent(1 - damage)}、貫通ごとに直前の${percent(falloff)}`,
        `Pierce up to ${count} enemies. Base bullet damage −${percent(1 - damage)}. Retains ${percent(falloff)} of damage after each pierce`
      ]),
    "multi-ricochet": projectileStages("bounce", {},
      [3,4,6].map((count, i) => ({ count, damage: [.85,.75,.65][i] })), ({ count, damage }) =>
        ["壁で最大" + count + "回反射。基本弾威力−" + percent(1 - damage),
          "Wall bounces up to " + count + ". Base bullet damage −" + percent(1 - damage)]),
    split: projectileStages("split", { interval: .8, angle: .24 }, [.5,.65,.8].map(damage => ({ damage })), ({ damage }) =>
      ["左右に分裂弾を2発追加。1発あたりの威力" + percent(damage),
        "Adds two angled split shots, each dealing " + percent(damage) + " damage"]),
    homing: projectileStages("homing", { radius: 240, searchInterval: .12, acquireDot: Math.SQRT1_2, retainDot: .35 },
      [2.4, 3.6, 4.8].map(turnRate => ({ turnRate })), ({ turnRate }) =>
        ["照準前方の敵を追尾。最大旋回 " + turnRate + " ラジアン/秒",
          "Tracks enemies ahead of your aim. Max turn rate " + turnRate + " rad/s"]),
    "twin-shot": projectileStages("twin", { offset: 8 }, [{count:2,damage:.6},{count:2,damage:.7},{count:3,damage:.55}],
      ({ count, damage }) => [count + "列に発射。1発あたりの威力" + percent(damage),
        "Fires " + count + " lanes, each dealing " + percent(damage) + " damage"]),
    boomerang: projectileStages("return", { damage: .5, speed: 1.2, life: 1.25 },
      [{ toOrigin: false }, { toOrigin: true }], ({ toOrigin }) => toOrigin
        ? ["射程限界か壁で発射地点へ折り返す。復路の威力50%", "Returns to the firing point at max range or a wall. Return damage 50%"]
        : ["射程限界か壁で進行方向を反転。復路の威力50%", "Reverses direction at max range or a wall. Return damage 50%"])
  });
  const parryRuntime = new WeakMap();
  const weaponRuntime = new WeakMap();
  const skillRuntime = new WeakMap();
  const passiveRuntime = new WeakMap();
  const supplyRuntime = new WeakMap();
  const usedParrySwings = new WeakSet();
  const projectileTimers = new WeakMap();
  const contactEpsilon = .001;
  const limits = {
    attack: [.25, 4], bulletDamage: [.25, 4], fireRate: [.25, 3], reloadTime: [.25, 3],
    maxHp: [.25, 2], movement: [.35, 2], damageTaken: [.25, 2]
  };
  const minMoveInput = .20;
  const minMoveSpeed = 18;
  const motion = new WeakMap();
  const hpRatios = new WeakMap();
  const noBonuses = Object.freeze({});
  const cards = Object.freeze([
    ["berserker", "basic", "berserker", 3, "バーサーカー", "Berserker", null, null],
    ["heavy-armor", "basic", "armor", 2, "重装甲", "Heavy Armor", null, null],
    ["overclock", "basic", "fire-rate", 3, "オーバークロック", "Overclock", null, null],
    ["precision-shot", "basic", "bullet-damage", 3, "精密射撃", "Precision Shot", null, null],
    ["piercing", "basic", "pierce", 2, "ピアシング", "Piercing", null, null],
    ["ricochet", "basic", "ricochet", 1, "リコシェット", "Ricochet", null, null],
    ["shockwave", "basic", "shockwave", 3, "ショックウェーブ", "Shockwave", null, null],
    ["tactical-reload", "basic", null, 2, "タクティカルリロード", "Tactical Reload", null, null],
    ["run-and-gun", "basic", "moving-damage", 3, "ラン＆ガン", "Run & Gun", null, null],
    ["reset", "basic", "skill-reset", 2, "リセット", "Reset", null, null],

    ["frenzied-berserker", "bastion", "berserker", 3, "狂戦士", "Frenzied Berserker", null, null],
    ["fortress", "bastion", "armor", 3, "要塞", "Fortress", null, null],
    ["heavy-cannon", "bastion", "bullet-damage", 3, "ヘビーキャノン", "Heavy Cannon", null, null],
    ["grand-shock", "bastion", "shockwave", 2, "グランドショック", "Grand Shock", null, null],
    ["reflect-burst", "bastion", null, 2, "リフレクトバースト", "Reflect Burst", null, null],
    ["counter-charge", "bastion", null, 2, "カウンターチャージ", "Counter Charge", null, null],
    ["last-bullet", "bastion", null, 2, "ラストバレット", "Last Bullet", null, null],
    ["impact", "bastion", null, 2, "インパクト", "Impact", null, null],
    ["stationary-turret", "bastion", null, 2, "静止砲台", "Stationary Turret", null, null],
    ["shield-generator", "bastion", null, 2, "シールドジェネレーター", "Shield Generator", null, null],

    ["limit-break", "phantom", "fire-rate", 3, "リミットブレイク", "Limit Break", null, null],
    ["high-piercing", "phantom", "pierce", 3, "ハイピアシング", "High Piercing", null, null],
    ["multi-ricochet", "phantom", "ricochet", 2, "マルチリコシェット", "Multi-Ricochet", null, null],
    ["split", "phantom", null, 2, "スプリット", "Split", null, null],
    ["homing", "phantom", null, 2, "ホーミング", "Homing", null, null],
    ["twin-shot", "phantom", null, 2, "ツインショット", "Twin Shot", null, null],
    ["boomerang", "phantom", null, 1, "ブーメラン", "Boomerang", null, null],
    ["adrenaline", "phantom", null, 3, "アドレナリン", "Adrenaline", null, null],
    ["quick-swap", "phantom", null, 2, "クイックスワップ", "Quick Swap", null, null],
    ["speed-demon", "phantom", "moving-damage", 2, "スピードデーモン", "Speed Demon", null, null],

    ["over-reset", "overseer", "skill-reset", 2, "オーバーリセット", "Over Reset", null, null],
    ["afterburner", "overseer", null, 2, "アフターバーナー", "Afterburner", null, null],
    ["echo", "overseer", null, 3, "エコー", "Echo", null, null],
    ["dual-skill", "overseer", null, 1, "デュアルスキル", "Dual Skill", null, null],
    ["cluster", "overseer", null, 2, "クラスター", "Cluster", null, null],
    ["gravity", "overseer", null, 2, "グラビティ", "Gravity", null, null],
    ["drone", "overseer", null, 3, "ドローン", "Drone", null, null],
    ["orbital", "overseer", null, 2, "オービタル", "Orbital", null, null],
    ["recovery-parry", "overseer", null, 2, "リカバリーパリィ", "Recovery Parry", null, null],
    ["chain-lightning", "overseer", null, 2, "チェインライトニング", "Chain Lightning", null, null],

    ["medical-pouch", "basic", "medkit-capacity", 1, "メディカルポーチ", "Medical Pouch", null, null],
    ["medic", "basic", "medkit-healing", 3, "メディック", "Medic", null, null],
    ["large-backpack", "bastion", "medkit-capacity", 2, "大容量バックパック", "Large Backpack", null, null],
    ["emergency-treatment", "phantom", null, 2, "緊急処置", "Emergency Treatment", null, null],
    ["high-medic", "overseer", "medkit-healing", 3, "ハイメディック", "High Medic", null, null],
    ["recycle", "overseer", null, 2, "リサイクル", "Recycle", null, null],
    ["unyielding", "bastion", null, 2, "不屈", "Unyielding", null, null],
    ["quick-charge", "phantom", null, 2, "クイックチャージ", "Quick Charge", null, null],
    ["power-grenade", "basic", "grenade-power", 2, "パワーグレネード", "Power Grenade", null, null],
    ["demolisher", "bastion", "grenade-power", 2, "デモリッシャー", "Demolisher", null, null],
    ["wide-blast", "phantom", null, 2, "ワイドブラスト", "Wide Blast", null, null],
    ["grenade-supply", "overseer", null, 2, "グレネードサプライ", "Grenade Supply", null, null]
  ].map(([id, setId, familyId, maxLevel, ja, en, effectJa, effectEn]) => Object.freeze({
    id, setId, familyId: familyId ?? id, maxLevel,
    name: Object.freeze([ja, en]), description: stageOverrides[id]?.[0]?.description ?? Object.freeze([effectJa, effectEn]),
    effects: stageOverrides[id]?.[0]?.effects ?? null,
    projectile: stageOverrides[id]?.[0]?.projectile ?? null,
    parry: stageOverrides[id]?.[0]?.parry ?? null,
    weapon: stageOverrides[id]?.[0]?.weapon ?? null,
    skill: stageOverrides[id]?.[0]?.skill ?? null,
    grenade: stageOverrides[id]?.[0]?.grenade ?? null,
    passive: stageOverrides[id]?.[0]?.passive ?? null,
    supply: stageOverrides[id]?.[0]?.supply ?? null
  })));
  const byId = new Map(cards.map(card => [card.id, card]));
  const upgradePrices = Object.freeze([0, 15, 30, 60]);
  const upgradeQuotes = new WeakMap();
  const stageDefinitions = new Map(cards.map(card => [
    card.id, Array.from({ length: card.maxLevel + 1 }, (_, level) => {
      const overrides = stageOverrides[card.id]?.[level];
      return overrides ? Object.freeze({ ...card, ...overrides }) : card;
    })
  ]));
  // Accept counts written by earlier v11 saves. The equipped loadout caps them on restore.
  const maxStoredSupplies = { heal: 7, grenade: 4 };

  function cycleLoadouts(saved, unlockedSets) {
    const state = { cycleScoped: true, unlockedSets, loadouts: [[null, null], [null, null]],
      upgrades: restoreUpgrades(saved?.upgrades) };
    for (const [i, slots] of state.loadouts.entries()) {
      const previous = saved?.loadouts?.[i];
      if (!Array.isArray(previous)) continue;
      for (let slot = 0; slot < slots.length; slot++) {
        const id = previous[slot];
        if (typeof id === "string" && !slotIssue(state, i + 1, slot, id)) slots[slot] = id;
      }
    }
    return state;
  }

  function restore(shared) {
    const saved = shared.cards;
    if (saved?.cycleScoped === true && Array.isArray(saved.unlockedSets)) {
      return cycleLoadouts(saved, sets.filter(id => id === "basic" || saved.unlockedSets.includes(id)));
    }
    const unlocked = new Set(["basic"]);
    for (const [bossId, setId] of bossSets) {
      if (shared.story?.complete || shared.bosses?.includes(bossId)) unlocked.add(setId);
    }
    return cycleLoadouts(saved, sets.filter(id => unlocked.has(id)));
  }

  function nextCycle(shared) {
    return cycleLoadouts(shared.cards, ["basic"]);
  }

  function storeLevel(levels, id, level) {
    if (level > 0) levels[id] = level;
    else delete levels[id];
  }

  function restoreUpgrades(saved) {
    const upgrades = { purchased: {}, applied: [{}, {}] };
    for (const {id, maxLevel} of cards) {
      const bought = saved?.purchased?.[id];
      if (!Number.isInteger(bought) || bought < 1 || bought > maxLevel) continue;
      upgrades.purchased[id] = bought;
      for (const [i, levels] of upgrades.applied.entries()) {
        const chosen = saved?.applied?.[i]?.[id];
        if (Number.isInteger(chosen) && chosen > 0) levels[id] = Math.min(chosen, bought);
      }
    }
    return upgrades;
  }

  function purchasedLevel(state, id) {
    return byId.has(id) ? (state?.upgrades?.purchased?.[id] ?? 0) : 0;
  }

  function appliedLevel(state, playerId, id) {
    return byId.has(id) ? (state?.upgrades?.applied?.[playerId - 1]?.[id] ?? 0) : 0;
  }

  function cardDefinitionAtLevel(id, level) {
    const definitions = stageDefinitions.get(id);
    return definitions?.[level] ?? definitions?.[0];
  }

  function equippedCardDefinition(player, id) {
    if (!loadout(player)?.includes(id)) return undefined;
    return cardDefinitionAtLevel(id, appliedLevel(game.expedition.cards, player.id, id));
  }

  function setLabPurchasedLevel(state, id, level) {
    const card = byId.get(id);
    if (!EXP_DEV || state === game.expedition?.cards || !state?.upgrades || !card
      || !Number.isInteger(level) || level < 0 || level > card.maxLevel) return false;
    storeLevel(state.upgrades.purchased, id, level);
    for (const levels of state.upgrades.applied) storeLevel(levels, id, Math.min(levels[id] ?? 0, level));
    return true;
  }

  function setLabAppliedLevel(state, playerId, id, level) {
    if (!EXP_DEV || state === game.expedition?.cards || !state?.upgrades || !byId.has(id) || ![1, 2].includes(playerId)
      || !Number.isInteger(level) || level < 0 || level > purchasedLevel(state, id)) return false;
    storeLevel(state.upgrades.applied[playerId - 1], id, level);
    return true;
  }

  function upgradeShopPlayer(playerId) {
    const s = game.expedition;
    if (game.mode !== "expedition" || !s?.cards || s.race || s.lab || s.currentRoomId !== "hub"
      || s.combatLocked || s.victory || game.state !== "expeditionLoadout" || expMenu.store !== "cards"
      || !game.players.some(p => !p.dead && nearExpSite(p)?.storeId === "cards")) return null;
    return game.players.find(p => p.id === playerId && !p.dead);
  }

  function quoteUpgrade(playerId, id) {
    const player = upgradeShopPlayer(playerId);
    if (!player) return { issue: "shop-required" };
    const s = game.expedition, card = byId.get(id);
    if (!card) return { issue: "unknown-card" };
    if (!s.cards.unlockedSets.includes(card.setId)) return { issue: "locked-card" };
    const level = purchasedLevel(s.cards, id) + 1;
    if (level > card.maxLevel) return { issue: "max-level" };
    const price = expPrice(player, upgradePrices[level]);
    if (s.wallet.hundredths < price) return { issue: "insufficient-coins", level, price };
    const losses = Object.freeze(upgradeLevelLosses(player, id, level).map(loss => Object.freeze(loss)));
    const quote = Object.freeze({ playerId, id, level, price, losses });
    upgradeQuotes.set(quote, { expedition: s, shop: expCardShop });
    return quote;
  }

  function purchaseUpgrade(quote) {
    const context = upgradeQuotes.get(quote);
    if (!context || context.expedition !== game.expedition || context.shop !== expCardShop) return false;
    upgradeQuotes.delete(quote);
    const current = quoteUpgrade(quote.playerId, quote.id);
    if (current.issue || current.level !== quote.level || current.price !== quote.price
      || !sameUpgradeLosses(current.losses, quote.losses)) return false;
    upgradeQuotes.delete(current);
    const s = context.expedition;
    const player = upgradeShopPlayer(quote.playerId);
    s.wallet.hundredths -= quote.price;
    storeLevel(s.cards.upgrades.purchased, quote.id, quote.level);
    applyUpgradeLevel(player, quote.id, quote.level);
    saveExpRun();
    return true;
  }

  function upgradeSwitchIssue(player, id, level) {
    if (!player) return "shop-required";
    const state = game.expedition.cards, card = byId.get(id);
    if (!card) return "unknown-card";
    if (!state.unlockedSets.includes(card.setId)) return "locked-card";
    if (!Number.isInteger(level) || level < 0 || level > purchasedLevel(state, id)) return "invalid-level";
    return null;
  }

  function upgradeLevelLosses(player, id, level) {
    const slots = loadout(player);
    const state = game.expedition.cards, playerId = player.id;
    if (!slots?.includes(id) || appliedLevel(state, playerId, id) === level) return [];
    const applied = [...state.upgrades.applied];
    applied[playerId - 1] = { ...applied[playerId - 1], [id]: level };
    const nextState = { ...state, upgrades: { ...state.upgrades, applied } };
    const losses = supplyLosses(slots, slots, player.healCharges, player.expeditionLoadout.grenades, state, playerId, nextState);
    if (id === "dual-skill") {
      const current = skillStatus(player).dual;
      const after = cardDefinitionAtLevel(id, level).skill.capacity;
      if (current?.stock > after) losses.push({ kind: "skill", before: current.capacity, after, lost: current.stock - after });
    }
    return losses;
  }

  function sameUpgradeLosses(current, approved) {
    return Array.isArray(approved) && current.length === approved.length && current.every((v, i) => {
      const other = approved[i];
      return other && v.kind === other.kind && v.before === other.before && v.after === other.after && v.lost === other.lost;
    });
  }

  function previewUpgradeSwitch(playerId, id, level) {
    const player = upgradeShopPlayer(playerId), issue = upgradeSwitchIssue(player, id, level);
    return issue ? { issue } : { losses: upgradeLevelLosses(player, id, level) };
  }

  function switchUpgradeLevel(playerId, id, level, approvedLosses = []) {
    const player = upgradeShopPlayer(playerId), issue = upgradeSwitchIssue(player, id, level);
    if (issue) return issue;
    if (!sameUpgradeLosses(upgradeLevelLosses(player, id, level), approvedLosses)) return "upgrade-loss";
    if (appliedLevel(game.expedition.cards, playerId, id) !== level) {
      applyUpgradeLevel(player, id, level);
      saveExpRun();
    }
    return null;
  }

  function applyUpgradeLevel(player, id, level) {
    const state = game.expedition.cards;
    const before = equippedCardDefinition(player, id);
    const previousCooldown = before?.skill || before?.parry ? expSkillCooldown(player) : 0;
    storeLevel(state.upgrades.applied[player.id - 1], id, level);
    const after = equippedCardDefinition(player, id);
    if (before === after) return;
    if (before.effects !== after.effects) {
      resetMotion(player);
      refreshMaxHp(player);
    }
    if (before.supply !== after.supply) {
      clampPlayerSupplies(player);
      clearSupplyEffects(player, id);
    }
    if (before.projectile !== after.projectile) clearProjectiles(player);
    if (before.grenade !== after.grenade) clearGrenadeEffects(player, id);
    if (before.passive !== after.passive) clearPassiveEffects(player, id);
    if (before.parry !== after.parry) resetParryEffects(player);
    if (before.weapon !== after.weapon) resetWeaponEffects(player);
    if (before.skill !== after.skill) cancelSkillEffects(player);
    if (before.skill !== after.skill || before.parry !== after.parry) rebaseUpgradeCharge(player, previousCooldown);
  }

  function rebaseUpgradeCharge(player, previousCooldown) {
    const charge = skillRuntime.get(player)?.charge;
    const previousTotal = charge?.total || previousCooldown;
    const total = expSkillCooldown(player);
    if (charge) charge.total = total;
    if (player.activeCooldown > 0 && previousTotal > 0)
      player.activeCooldown = total * clamp(player.activeCooldown / previousTotal, 0, 1);
    if (charge?.stock == null) return;
    const capacity = equippedCardDefinition(player, "dual-skill").skill.capacity;
    charge.stock = Math.min(charge.stock, capacity);
    if (charge.stock === capacity) player.activeCooldown = 0;
    else if (player.activeCooldown <= 0) player.activeCooldown = total;
  }

  function unlockBoss(state, bossId) {
    const setId = bossSets.get(bossId);
    if (!state || !setId || state.unlockedSets.includes(setId)) return false;
    state.unlockedSets = sets.filter(id => id === setId || state.unlockedSets.includes(id));
    return true;
  }

  function available(state) {
    return state ? cards.filter(card => state.unlockedSets.includes(card.setId)) : [];
  }

  function slotIssue(state, playerId, slot, cardId) {
    if (!state || ![1, 2].includes(playerId) || (slot !== 0 && slot !== 1)) return "invalid-slot";
    if (cardId === null) return null;
    const card = byId.get(cardId);
    if (!card) return "unknown-card";
    if (!state.unlockedSets.includes(card.setId)) return "locked-card";
    const other = byId.get(state.loadouts[playerId - 1][1 - slot]);
    if (other?.id === card.id) return "duplicate-card";
    if (other?.familyId === card.familyId) return "same-family";
    return null;
  }

  function validSave(state) {
    if (state === undefined) return true;
    if (!state || (state.cycleScoped !== undefined && state.cycleScoped !== true)
      || !Array.isArray(state.unlockedSets) || !state.unlockedSets.includes("basic")
      || state.unlockedSets.length !== new Set(state.unlockedSets).size
      || !state.unlockedSets.every(setId => sets.includes(setId))
      || !Array.isArray(state.loadouts) || state.loadouts.length !== 2
      || (state.upgrades !== undefined && !validUpgrades(state.upgrades))) return false;
    return [1, 2].every(playerId => {
      const slots = state.loadouts[playerId - 1];
      return Array.isArray(slots) && slots.length === 2
        && [0, 1].every(slot => slotIssue(state, playerId, slot, slots[slot]) === null);
    });
  }

  function validUpgrades(value) {
    const record = v => v && typeof v === "object" && !Array.isArray(v);
    const validLevels = (levels, max) => record(levels) && Object.entries(levels).every(([id, level]) =>
      byId.has(id) && Number.isInteger(level) && level >= 1 && level <= max(id));
    return validLevels(value?.purchased, id => byId.get(id).maxLevel)
      && Array.isArray(value.applied) && value.applied.length === 2
      && value.applied.every(levels => validLevels(levels, id => value.purchased[id] ?? 0));
  }

  function loadout(player) {
    const s = game.expedition;
    if (game.mode !== "expedition" || !s || s.race || !player?.id) return null;
    return s.cards?.loadouts[player.id - 1] ?? null;
  }

  function resetMotion(player) {
    motion.delete(player);
  }

  function trackMotion(player, dt, inputMagnitude, distance, forced) {
    const slots = loadout(player);
    if (game.state !== "playing" || player.dead || !slots || dt <= 0) return;
    const duration = Math.max(equippedCardDefinition(player, slots[0])?.effects?.condition?.duration ?? 0,
      equippedCardDefinition(player, slots[1])?.effects?.condition?.duration ?? 0);
    if (!duration) return;
    const speed = distance / dt;
    const mode = forced ? "neutral" : speed < minMoveSpeed ? "still" : inputMagnitude >= minMoveInput ? "moving" : "neutral";
    const old = motion.get(player);
    motion.set(player, { mode, time: Math.min(duration, (old?.mode === mode ? old.time : 0) + dt) });
  }

  function bonuses(player, shotDelay = 0) {
    const slots = loadout(player);
    if (!slots) return noBonuses;
    const adrenaline = adrenalineRemaining(player, slots);
    const tactical = tacticalRemaining(player, slots, shotDelay);
    const afterburner = afterburnerRemaining(player);
    const emergency = emergencyRemaining(player, slots);
    const unyielding = unyieldingActive(player, slots);
    if (!adrenaline && !tactical && !afterburner && !emergency && !unyielding
      && !slots.some(id => equippedCardDefinition(player, id)?.effects)) return noBonuses;
    const totals = {};
    const current = motion.get(player);
    const add = (stats, scale) => {
      for (const [key, value] of Object.entries(stats)) totals[key] = (totals[key] ?? 0) + value * scale;
    };
    for (const id of slots) {
      const effects = equippedCardDefinition(player, id)?.effects;
      if (!effects) continue;
      if (effects.stats) add(effects.stats, 1);
      const condition = effects.condition;
      if (condition && current?.mode === condition.mode) {
        add(condition.stats, Math.min(1, current.time / condition.duration));
      } else if (condition?.stillStats && (current?.mode ?? "still") === "still") {
        add(condition.stillStats, 1);
      }
    }
    if (adrenaline) add(equippedCardDefinition(player, "adrenaline").parry.stats, 1);
    if (tactical) add(equippedCardDefinition(player, "tactical-reload").weapon.stats, 1);
    if (afterburner) add(equippedCardDefinition(player, "afterburner").skill.stats, 1);
    if (emergency) add(equippedCardDefinition(player, "emergency-treatment").supply.stats, 1);
    if (unyielding) add(equippedCardDefinition(player, "unyielding").supply.stats, 1);
    return totals;
  }

  function multiplier(totals, stat, extra = 0) {
    return clamp(1 + (totals[stat] ?? 0) + extra, ...limits[stat]);
  }

  function weaponStats(weapon, player, shotDelay = 0) {
    const totals = bonuses(player, shotDelay);
    if (totals === noBonuses) return weapon;
    const firearm = weapon.magazine !== null;
    // The laser fires projectiles. A rocket deals explosion damage at its impact.
    const bullet = firearm && !weapon.splashRadius;
    const fireRate = firearm ? multiplier(totals, "fireRate", bullet ? totals.bulletFireRate ?? 0 : 0) : 1;
    weapon.damage *= multiplier(totals, "attack") * (bullet ? multiplier(totals, "bulletDamage") : 1);
    weapon.interval /= fireRate;
    if (weapon.burstSpacing) weapon.burstSpacing /= fireRate;
    if (firearm) weapon.reload *= multiplier(totals, "reloadTime");
    return weapon;
  }

  function attackDamage(player, damage) {
    return damage * multiplier(bonuses(player), "attack");
  }

  function incomingDamage(player, damage) {
    return damage * multiplier(bonuses(player), "damageTaken");
  }

  function movementSpeed(player) {
    return player.speed * multiplier(bonuses(player), "movement");
  }

  function maxHp(player) {
    return (3 + expBonus(player, "hp")) * multiplier(bonuses(player), "maxHp");
  }

  function refreshMaxHp(player) {
    const next = maxHp(player);
    if (next === player.maxHp) return;
    if (!player.dead) {
      const previous = hpRatios.get(player);
      // Reuse the original fraction during consecutive gear changes without a hit or heal.
      const ratio = previous?.hp === player.hp && previous.maxHp === player.maxHp
        ? previous.ratio : clamp(player.hp / player.maxHp, 0, 1);
      player.hp = Math.max(Number.MIN_VALUE, next * ratio);
      hpRatios.set(player, { ratio, hp: player.hp, maxHp: next });
    }
    player.maxHp = next;
  }

  function setSlot(playerId, slot, cardId, acceptLoss = false) {
    const s = game.expedition;
    const player = game.players.find(candidate => candidate.id === playerId && !candidate.dead);
    // The card shop will open this menu context in PHASE 4.
    if (game.mode !== "expedition" || !s || s.race || s.currentRoomId !== "hub" || s.combatLocked || s.victory
      || game.state !== "expeditionLoadout" || expMenu.store !== "cards"
      || !player) return "shop-required";
    const issue = slotIssue(s.cards, playerId, slot, cardId);
    if (issue) return issue;
    const slots = s.cards.loadouts[playerId - 1];
    if (slots[slot] !== cardId) {
      const next = [...slots];
      next[slot] = cardId;
      if (!acceptLoss && supplyLosses(slots, next, player.healCharges, player.expeditionLoadout.grenades, s.cards, playerId).length)
        return "supply-loss";
      const state = parryRuntime.get(player);
      if (state && slots[slot] === "counter-charge") state.charged = false;
      if (state && slots[slot] === "adrenaline") state.adrenalineUntil = 0;
      const weaponState = weaponRuntime.get(player);
      if (weaponState && slots[slot] === "tactical-reload") weaponState.tacticalUntil = 0;
      if (weaponState && slots[slot] === "quick-swap") weaponState.swapCharged = false;
      const previous = slots[slot];
      const previousCooldown = cardId === "dual-skill" ? expSkillCooldown(player) : undefined;
      slots[slot] = cardId;
      clampPlayerSupplies(player);
      if (previous === "dual-skill" || cardId === "dual-skill") updateSkillCapacity(player, previousCooldown);
      if (previous === "afterburner") cancelAfterburner(player);
      if (previous === "echo") clearEcho(player);
      if (byId.get(previous)?.grenade) clearGrenadeEffects(player, previous);
      if (byId.get(previous)?.passive) clearPassiveEffects(player, previous);
      if (previous === "emergency-treatment" || previous === "recycle" || previous === "grenade-supply")
        clearSupplyEffects(player, previous);
      resetMotion(player);
      refreshMaxHp(player);
      saveExpRun();
    }
    return null;
  }

  function parryModifiers(player) {
    if (!game.expedition?.story.tutorialDone) return undefined;
    const slots = loadout(player);
    const id = slots?.find(id => byId.get(id)?.familyId === "shockwave");
    return equippedCardDefinition(player, id)?.parry ?? undefined;
  }

  function parryStarted(player) {
    const state = parryRuntime.get(player);
    if (state) state.manualUsed = false;
  }

  function resetParryEffects(player) {
    const state = parryRuntime.get(player);
    if (!state) return;
    state.charged = false;
    state.adrenalineUntil = 0;
  }

  function adrenalineRemaining(player, slots) {
    const state = parryRuntime.get(player);
    if (!state?.adrenalineUntil || !slots?.includes("adrenaline") || player.dead) return 0;
    const remaining = state.adrenalineUntil - game.expedition.seconds;
    return remaining > 1e-9 ? remaining : 0;
  }

  function parryStatus(player) {
    const slots = loadout(player);
    return {
      charged: !player.dead && !!parryRuntime.get(player)?.charged && !!slots?.includes("counter-charge"),
      adrenaline: adrenalineRemaining(player, slots)
    };
  }

  function consumeCounterCharge(player) {
    const state = parryRuntime.get(player);
    if (!state?.charged || !loadout(player)?.includes("counter-charge")) return 1;
    state.charged = false;
    if (game.expedition.lab) expTestLab.activate(player, "counter-charge");
    return equippedCardDefinition(player, "counter-charge").parry.damage;
  }

  function weaponState(player) {
    let state = weaponRuntime.get(player);
    if (!state) weaponRuntime.set(player, state = {});
    return state;
  }

  function tacticalRemaining(player, slots, shotDelay = 0) {
    const until = weaponRuntime.get(player)?.tacticalUntil;
    if (!until || player.dead || !slots?.includes("tactical-reload")) return 0;
    const remaining = until - (game.expedition.seconds + shotDelay);
    return remaining > 1e-9 ? remaining : 0;
  }

  function reloadCompleted(player, delay) {
    if (player.dead || !loadout(player)?.includes("tactical-reload")) return;
    weaponState(player).tacticalUntil = game.expedition.seconds + delay + equippedCardDefinition(player, "tactical-reload").weapon.duration;
    if (game.expedition.lab) expTestLab.activate(player, "tactical-reload");
  }

  function weaponSwitched(player) {
    if (!loadout(player)?.includes("quick-swap")) return;
    const state = weaponState(player);
    if (game.expedition.seconds + 1e-9 >= (state.swapReady ?? 0)) state.swapCharged = true;
  }

  function weaponAttackMultiplier(player, lastShot, delay) {
    const slots = loadout(player);
    let damage = consumeCounterCharge(player);
    if (lastShot && slots?.includes("last-bullet")) {
      damage *= equippedCardDefinition(player, "last-bullet").weapon.damage;
      if (game.expedition.lab) expTestLab.activate(player, "last-bullet");
    }
    const state = weaponRuntime.get(player);
    if (state?.swapCharged && slots?.includes("quick-swap")) {
      state.swapCharged = false;
      state.swapReady = game.expedition.seconds + delay + equippedCardDefinition(player, "quick-swap").weapon.cooldown;
      damage *= equippedCardDefinition(player, "quick-swap").weapon.damage;
      if (game.expedition.lab) expTestLab.activate(player, "quick-swap");
    }
    return damage;
  }

  function resetWeaponEffects(player) {
    const state = weaponRuntime.get(player);
    if (!state) return;
    state.tacticalUntil = 0;
    state.swapCharged = false;
  }

  function weaponStatus(player) {
    const slots = loadout(player);
    if (player.dead || !slots) return null;
    const loadoutState = player.expeditionLoadout;
    const id = expeditionWeaponId(player);
    const weapon = EXPEDITION_WEAPONS[id];
    const ammo = slots.includes("last-bullet") && weapon?.magazine != null ? expeditionAmmo(player, id) : 0;
    const last = ammo > 0 && ammo <= (weapon.burstCount ? expeditionWeapon(player, id).burstCount : 1)
      && !loadoutState.reloads[id];
    const state = weaponRuntime.get(player);
    const swap = slots.includes("quick-swap");
    const swapCooldown = swap ? Math.max(0, (state?.swapReady ?? 0) - game.expedition.seconds) : 0;
    return { tactical: tacticalRemaining(player, slots), last, swapCooldown,
      lastMultiplier: last ? equippedCardDefinition(player, "last-bullet").weapon.damage : null,
      swapCharged: swap && !!state?.swapCharged,
      swapReady: swap && swapCooldown <= 1e-9 && !!id && !!loadoutState.slots[1 - loadoutState.activeSlot] };
  }

  function skillState(player) {
    let state = skillRuntime.get(player);
    if (!state) skillRuntime.set(player, state = {});
    return state;
  }

  function skillCooldownMultiplier(player) {
    const slots = loadout(player);
    return (slots?.includes("over-reset") ? equippedCardDefinition(player, "over-reset").skill.cooldown : 1)
      * (slots?.includes("dual-skill") ? equippedCardDefinition(player, "dual-skill").skill.cooldown : 1);
  }

  function updateSkillCapacity(player, previousCooldown) {
    const state = skillState(player);
    const charge = state.charge;
    if (loadout(player)?.includes("dual-skill")) {
      if (charge?.stock != null) return;
      const remaining = player.activeCooldown;
      const total = charge?.total ?? expSkillCooldown(player);
      state.charge = { stock: remaining > 0 ? 0 : 1, total };
      if (remaining <= 0) player.activeCooldown = total;
      else if (!charge && previousCooldown > 0) player.activeCooldown = total * clamp(remaining / previousCooldown, 0, 1);
    } else if (charge?.stock != null) {
      if (charge.stock > 0) player.activeCooldown = 0;
      state.charge = player.activeCooldown > 0 ? { stock: null, total: charge.total } : null;
    }
  }

  function skillChargeSnapshot(player) {
    const charge = skillRuntime.get(player)?.charge;
    if (charge) return { stock: charge.stock, total: charge.total, remaining: player.activeCooldown };
    if (game.state !== "lost" && player.activeSkill && player.activeCooldown > 0) {
      return { stock: null, total: Math.max(player.activeCooldown, expSkillCooldown(player)), remaining: player.activeCooldown };
    }
  }

  function validSkillCharge(charge, slots, cards, playerId) {
    if (charge === undefined) return true;
    const dual = slots?.includes("dual-skill");
    const capacity = cardDefinitionAtLevel("dual-skill", appliedLevel(cards, playerId, "dual-skill")).skill.capacity;
    return validChargeTiming(charge)
      && (dual ? validDualStock(charge, capacity)
        : charge.stock === null && charge.remaining > 0);
  }

  function validChargeTiming(charge) {
    return !!charge && Number.isFinite(charge.total) && charge.total > 0
      && Number.isFinite(charge.remaining) && charge.remaining >= 0 && charge.remaining <= charge.total;
  }

  function validDualStock(charge, capacity) {
    return Number.isInteger(charge.stock) && charge.stock >= 0 && charge.stock <= capacity
      && (charge.remaining === 0) === (charge.stock === capacity);
  }

  function reconcileSavedSkillCharge(charge, slots, cards, playerId) {
    if (charge?.stock == null || !validChargeTiming(charge)) return charge;
    // The saved charge may still describe the old capacity after repairing invalid card levels.
    if (!stageDefinitions.get("dual-skill").some(card => validDualStock(charge, card.skill.capacity))) return charge;
    const fitted = skillChargeForSlots(charge, slots);
    if (fitted?.stock == null) return fitted;
    const capacity = cardDefinitionAtLevel("dual-skill", appliedLevel(cards, playerId, "dual-skill")).skill.capacity;
    return { ...fitted, stock: Math.min(fitted.stock, capacity),
      remaining: fitted.stock >= capacity ? 0 : fitted.remaining || fitted.total };
  }

  function skillChargeForSlots(charge, slots) {
    if (charge?.stock != null && !slots?.includes("dual-skill")) {
      // Losing Dual Skill keeps a spent charge spent, while an available stock becomes ordinary readiness.
      return charge.stock === 0 ? { ...charge, stock: null } : undefined;
    }
    return charge;
  }

  function restoreSkillCharge(player, saved) {
    saved = skillChargeForSlots(saved, loadout(player));
    if (saved && !game.expedition.race) {
      skillState(player).charge = { stock: saved.stock, total: saved.total };
      player.activeCooldown = saved.remaining;
    }
    if (loadout(player)?.includes("dual-skill")) updateSkillCapacity(player);
  }

  function supplyCapacity(player, kind) {
    return supplyCapacityForSlots(loadout(player), kind, game.expedition?.cards, player.id);
  }

  function supplyCapacityForSlots(slots, kind, state, playerId) {
    let capacity = baseSupplyCapacity[kind];
    for (const id of slots ?? []) {
      capacity += cardDefinitionAtLevel(id, appliedLevel(state, playerId, id))?.supply?.capacity?.[kind] ?? 0;
    }
    return clamp(capacity, baseSupplyCapacity[kind], kind === "heal" ? 4 : 3);
  }

  function limitedSupplies(slots, heal, grenades, state, playerId) {
    return { heal: Math.min(heal, supplyCapacityForSlots(slots, "heal", state, playerId)),
      grenades: Math.min(grenades, supplyCapacityForSlots(slots, "grenade", state, playerId)) };
  }

  function supplyLosses(slots, next, heal, grenades, state, playerId, nextState = state) {
    return [["heal", heal], ["grenade", grenades]].map(([kind, count]) => {
      const before = supplyCapacityForSlots(slots, kind, state, playerId);
      const after = supplyCapacityForSlots(next, kind, nextState, playerId);
      return { kind, before, after, lost: Math.max(0, count - after) };
    }).filter(loss => loss.lost > 0);
  }

  function clampPlayerSupplies(player) {
    const { heal, grenades } = limitedSupplies(loadout(player), player.healCharges, player.expeditionLoadout.grenades,
      game.expedition?.cards, player.id);
    const trimmed = heal < player.healCharges || grenades < player.expeditionLoadout.grenades;
    player.healCharges = heal;
    player.expeditionLoadout.grenades = grenades;
    return trimmed;
  }

  function validSupplyCount(count, kind) {
    return Number.isSafeInteger(count) && count >= 0 && count <= maxStoredSupplies[kind];
  }

  function itemHealingFactor(player) {
    let factor = expFactor(player, "healing");
    for (const id of loadout(player) ?? []) factor += equippedCardDefinition(player, id)?.supply?.healing ?? 0;
    return factor;
  }

  function emergencyRemaining(player, slots) {
    const until = supplyRuntime.get(player)?.emergencyUntil;
    if (!until || player.dead || !slots?.includes("emergency-treatment")) return 0;
    const remaining = until - game.expedition.seconds;
    return remaining > 1e-9 ? remaining : 0;
  }

  function unyieldingActive(player, slots) {
    return !!slots?.includes("unyielding") && !player.dead && player.hp > 0
      && player.hp <= player.maxHp * equippedCardDefinition(player, "unyielding").supply.hpRatio;
  }

  function medkitUsed(player) {
    const slots = loadout(player);
    const emergency = slots?.includes("emergency-treatment");
    const preserved = slots?.includes("recycle") && Math.random() < equippedCardDefinition(player, "recycle").supply.probability;
    if (emergency || preserved) {
      const state = supplyState(player);
      const now = game.expedition.seconds;
      if (emergency) state.emergencyUntil = now + equippedCardDefinition(player, "emergency-treatment").supply.duration;
      if (preserved) state.recycleUntil = now + equippedCardDefinition(player, "recycle").supply.noticeDuration;
      if (game.expedition.lab) {
        if (emergency) expTestLab.activate(player, "emergency-treatment");
        if (preserved) expTestLab.activate(player, "recycle");
      }
    }
    return !!preserved;
  }

  function supplyState(player) {
    let state = supplyRuntime.get(player);
    if (!state) supplyRuntime.set(player, state = {});
    return state;
  }

  function supplyStatus(player) {
    const slots = loadout(player);
    const state = supplyRuntime.get(player);
    return {
      emergency: emergencyRemaining(player, slots),
      unyielding: unyieldingActive(player, slots),
      recycled: !player.dead && !!slots?.includes("recycle")
        && (state?.recycleUntil ?? 0) > game.expedition.seconds,
      grenadeSupplied: !!slots?.includes("grenade-supply")
        && (state?.grenadeSupplyUntil ?? 0) > game.expedition.seconds
    };
  }

  function clearSupplyEffects(player, id) {
    const state = supplyRuntime.get(player);
    if (!state) return;
    if (!id || id === "emergency-treatment") state.emergencyUntil = 0;
    if (!id || id === "recycle") state.recycleUntil = 0;
    if (!id || id === "grenade-supply") state.grenadeSupplyUntil = 0;
  }

  function skillReady(player) {
    const unlimited = game.expedition?.lab && expTestLab.assist("cooldown");
    if (!loadout(player)?.includes("dual-skill")) return unlimited || player.activeCooldown <= 0;
    const state = skillRuntime.get(player);
    return (unlimited || (state?.charge?.stock ?? 0) > 0) && (state?.endsAt ?? 0) <= game.expedition.seconds + 1e-9
      && player.activeParryTimer <= 1e-9 && player.armorPulse <= 1e-9;
  }

  function skillStarted(player, x, y, duration) {
    const slots = loadout(player);
    if (!slots) return false;
    const dual = slots.includes("dual-skill");
    const afterburner = slots.includes("afterburner");
    const echo = slots.includes("echo");
    if (!dual && !afterburner && !echo) return false;
    const state = skillState(player);
    const now = game.expedition.seconds;
    if (dual && !(game.expedition.lab && expTestLab.assist("cooldown"))) {
      if (state.charge.stock === equippedCardDefinition(player, "dual-skill").skill.capacity) {
        state.charge.total = expSkillCooldown(player);
        player.activeCooldown = state.charge.total;
      }
      state.charge.stock--;
    }
    if (dual || afterburner) state.endsAt = now + duration;
    if (afterburner) state.afterburnerArmed = true;
    if (echo) {
      if (game.expedition.lab) expTestLab.activate(player, "echo");
      const spec = equippedCardDefinition(player, "echo").skill;
      const damage = attackDamage(player, spec.damage);
      const positions = spec.count === 1 ? [{ x, y }] : echoPairPositions(player, x, y, spec.radius);
      state.echoes = positions.map(position => ({ ...position, endsAt: now + spec.duration,
        nextShotAt: now + spec.firstShot, damage, echoOwner: player, radius: spec.radius, lureRange: spec.lureRange }));
    }
    return dual;
  }

  function updateSkillCooldown(player, dt) {
    const charge = skillRuntime.get(player)?.charge;
    let remaining = player.activeCooldown - dt;
    player.activeCooldown = remaining > 1e-9 ? remaining : 0;
    if (!charge || remaining > 1e-9) return;
    if (charge.stock === null) {
      player.activeCooldown = 0;
      skillRuntime.get(player).charge = null;
      return;
    }
    const capacity = equippedCardDefinition(player, "dual-skill").skill.capacity;
    while (charge.stock < capacity && remaining <= 1e-9) {
      charge.stock++;
      if (charge.stock === capacity) break;
      charge.total = expSkillCooldown(player);
      remaining = charge.total + Math.min(0, remaining);
    }
    player.activeCooldown = charge.stock === capacity ? 0 : Math.max(0, remaining);
  }

  function killOwner(enemy, source, ownerId) {
    if (enemy.training || game.expedition?.race || game.expedition?.drill) return;
    return game.players.find(p => p.id === (ownerId ?? source?.ownerPlayerId) || p === source);
  }

  function enemyDefeated(enemy, source, ownerId) {
    const player = killOwner(enemy, source, ownerId);
    if (!player?.activeSkill || player.dead || player.activeCooldown <= 0) return;
    const slots = loadout(player);
    const effect = slots?.find(id => byId.get(id)?.familyId === "skill-reset");
    if (effect) {
      player.activeCooldown *= equippedCardDefinition(player, effect).skill.remaining;
      if (game.expedition.lab) expTestLab.activate(player, effect);
    }
  }

  function rewardGrenadeSupply(enemy, source, ownerId) {
    const player = killOwner(enemy, source, ownerId);
    if (!player || !loadout(player)?.includes("grenade-supply") || !canAddExpSupply(player, "grenade")) return;
    const effect = equippedCardDefinition(player, "grenade-supply").supply;
    if (Math.random() >= effect.probability) return;
    player.expeditionLoadout.grenades++;
    if (game.expedition.lab) expTestLab.activate(player, "grenade-supply");
    game.expedition.grenadesUnlocked = true;
    supplyState(player).grenadeSupplyUntil = game.expedition.seconds + effect.noticeDuration;
  }

  function cancelAfterburner(player) {
    const state = skillRuntime.get(player);
    if (state) {
      state.afterburnerArmed = false;
      state.afterburnerUntil = 0;
    }
  }

  function afterburnerRemaining(player) {
    const until = skillRuntime.get(player)?.afterburnerUntil;
    if (!until || player.dead || !loadout(player)?.includes("afterburner")) return 0;
    const remaining = until - game.expedition.seconds;
    return remaining > 1e-9 ? remaining : 0;
  }

  function skillStatus(player) {
    const charge = skillRuntime.get(player)?.charge;
    const dual = !player.dead && loadout(player)?.includes("dual-skill");
    return { afterburner: afterburnerRemaining(player), dual: dual && charge?.stock != null
      ? { stock: charge.stock, capacity: equippedCardDefinition(player, "dual-skill").skill.capacity,
        remaining: player.activeCooldown, total: charge.total } : null };
  }

  function clearEcho(player) {
    const state = skillRuntime.get(player);
    if (!state) return;
    state.echoes = null;
    game.bullets = game.bullets.filter(bullet => bullet.echoOwner !== player);
  }

  function cancelSkillEffects(player) {
    cancelAfterburner(player);
    clearEcho(player);
  }

  function echoActors(player) {
    return skillRuntime.get(player)?.echoes;
  }

  function echoPairPositions(player, x, y, radius) {
    const occupied = game.players.filter(partner => partner !== player)
      .flatMap(partner => echoActors(partner) ?? []).filter(activeEchoTarget);
    const spacing = player.radius + 6;
    const separation = 2 * (player.radius + 3);
    return [-Math.PI / 2, Math.PI / 2].map(side => {
      let best = { x, y };
      let bestClearance = -Infinity;
      for (const reach of [spacing, spacing * 2]) {
        // Try the original side first. In tight spaces, turn toward open floor.
        for (const offset of [0, 1, -1, 2, -2, 3, -3, 4]) {
          const angle = player.aimAngle + side + offset * Math.PI / 4;
          const dx = Math.cos(angle), dy = Math.sin(angle);
          const distance = Math.min(reach, expeditionWallDistance(x, y, dx, dy, radius, reach));
          const position = { x: x + dx * distance, y: y + dy * distance };
          const clearance = Math.min(...occupied.map(echo => Math.hypot(echo.x - position.x, echo.y - position.y)));
          if (clearance >= separation) {
            occupied.push(position);
            return position;
          }
          if (clearance > bestClearance) {
            best = position;
            bestClearance = clearance;
          }
        }
      }
      occupied.push(best);
      return best;
    });
  }

  function activeEchoTarget(echo) {
    const s = game.expedition;
    return s?.story.tutorialDone && !s.race && !s.victory && !echo.echoOwner.dead
      && echo.endsAt > s.seconds + 1e-9 && echoActors(echo.echoOwner)?.includes(echo);
  }

  function fireCardEnergy(player, origin, spec, damage, launchDelay, ownerField, color) {
    let closest = spec.range;
    let aim = null;
    for (const enemy of game.enemies) {
      if (enemy.hp <= 0 || enemy.training || enemy.type === "target") continue;
      const x = enemy.x - origin.x, y = enemy.y - origin.y;
      const distance = Math.hypot(x, y);
      if (distance >= closest) continue;
      const direction = distance ? { x: x / distance, y: y / distance } : { x: 1, y: 0 };
      if (expeditionWallDistance(origin.x, origin.y, direction.x, direction.y, spec.radius,
        Math.max(0, distance - enemy.radius)) < Infinity) continue;
      closest = distance;
      aim = direction;
    }
    if (!aim) return;
    if (game.expedition.lab && ownerField === "droneOwner") expTestLab.activate(player, "drone");
    game.bullets.push({ x: origin.x, y: origin.y, vx: aim.x * spec.speed, vy: aim.y * spec.speed,
      speed: spec.speed, radius: spec.radius, life: spec.life, owner: "player", ownerPlayerId: player.id,
      damage, color, [ownerField]: player, launchDelay, hitEnemies: [] });
  }

  function updateSkillEffects(dt) {
    const now = game.expedition.seconds;
    for (const player of game.players) {
      const state = skillRuntime.get(player);
      if (!state || player.dead) continue;
      if (state.afterburnerArmed && now + 1e-9 >= state.endsAt) {
        state.afterburnerArmed = false;
        state.afterburnerUntil = state.endsAt + equippedCardDefinition(player, "afterburner").skill.duration;
      }
      const echoes = state.echoes;
      if (!echoes) continue;
      const spec = equippedCardDefinition(player, "echo").skill;
      for (const echo of echoes) {
        while (echo.nextShotAt < echo.endsAt && echo.nextShotAt <= now + 1e-9) {
          fireCardEnergy(player, echo, spec, echo.damage, clamp(echo.nextShotAt - (now - dt), 0, dt), "echoOwner", "#a6aaff");
          echo.nextShotAt += spec.interval;
        }
      }
      if (now + 1e-9 >= echoes[0].endsAt) state.echoes = null;
    }
  }

  function passiveState(player) {
    let state = passiveRuntime.get(player);
    if (!state) passiveRuntime.set(player, state = {});
    return state;
  }

  function shieldStatus(player) {
    if (player.dead || !loadout(player)?.includes("shield-generator")) return null;
    const charge = passiveRuntime.get(player)?.shieldCharge ?? 0;
    const total = equippedCardDefinition(player, "shield-generator").passive.charge;
    return { ready: charge >= total, charge, total };
  }

  function updateShieldCharge(dt) {
    const s = game.expedition;
    if (!s.combatLocked || s.drill || s.victory || game.state !== "playing") return;
    let hasEnemy;
    for (const player of game.players) {
      if (player.dead || !loadout(player)?.includes("shield-generator")) continue;
      const total = equippedCardDefinition(player, "shield-generator").passive.charge;
      const state = passiveState(player);
      if (state.shieldCharge >= total) continue;
      hasEnemy ??= game.enemies.some(enemy => enemy.hp > 0 && !enemy.training && enemy.type !== "target");
      if (!hasEnemy) break;
      const charge = (state.shieldCharge ?? 0) + dt;
      state.shieldCharge = charge + 1e-9 >= total ? total : charge;
      if (s.lab && state.shieldCharge === total) expTestLab.activate(player, "shield-generator");
    }
  }

  function shieldOnHit(player, damage) {
    const state = passiveRuntime.get(player);
    if (!state?.shieldCharge || damage <= 0 || !loadout(player)?.includes("shield-generator")) return false;
    const ready = state.shieldCharge >= equippedCardDefinition(player, "shield-generator").passive.charge;
    state.shieldCharge = 0;
    return ready;
  }

  function passiveActors(player) {
    const state = passiveRuntime.get(player);
    return player.dead ? null : state;
  }

  function clearPassiveEffects(player, id) {
    const state = passiveRuntime.get(player);
    if (!state) return;
    if (!id || id === "shield-generator") state.shieldCharge = 0;
    if ((!id || id === "drone") && state.drone) {
      state.drone = null;
      game.bullets = game.bullets.filter(bullet => bullet.droneOwner !== player);
    }
    if (!id || id === "orbital") state.orbitals = null;
    if ((!id || id === "chain-lightning") && state.chainToken) {
      state.chainToken = null;
      game.particles = game.particles.filter(particle => particle.chainOwner !== player);
    }
  }

  function updateDrone(player, state, now, dt) {
    const spec = equippedCardDefinition(player, "drone").passive;
    const drone = state.drone ??= { x: player.x, y: player.y, nextShotAt: now - dt + spec.interval };
    const dx = Math.cos(player.aimAngle), dy = Math.sin(player.aimAngle);
    const targetX = player.x - dx * spec.followBack - dy * spec.followSide;
    const targetY = player.y - dy * spec.followBack + dx * spec.followSide;
    const follow = 1 - Math.exp(-spec.followRate * dt);
    const x = drone.x + (targetX - drone.x) * follow;
    const y = drone.y + (targetY - drone.y) * follow;
    if (Math.hypot(x - player.x, y - player.y) > spec.followBack * 3
      || blocked(x, y, spec.radius) || !canMoveDirect(player.x, player.y, x, y, spec.radius)) {
      drone.x = player.x;
      drone.y = player.y;
    } else {
      drone.x = x;
      drone.y = y;
    }
    while (drone.nextShotAt <= now + 1e-9) {
      fireCardEnergy(player, drone, spec, attackDamage(player, spec.damage),
        clamp(drone.nextShotAt - (now - dt), 0, dt), "droneOwner", "#9cf4cb");
      drone.nextShotAt += spec.interval;
    }
  }

  function updateOrbital(player, orbital, spec, now, dt) {
    const jump = Math.hypot(player.x - orbital.playerX, player.y - orbital.playerY) > player.speed * dt * 2.5 + 4;
    const fromX = (jump ? player.x : orbital.playerX) + Math.cos(orbital.angle) * spec.orbitRadius;
    const fromY = (jump ? player.y : orbital.playerY) + Math.sin(orbital.angle) * spec.orbitRadius;
    orbital.angle = (orbital.angle + spec.radiansPerSecond * dt) % (2 * Math.PI);
    orbital.playerX = player.x;
    orbital.playerY = player.y;
    orbital.x = player.x + Math.cos(orbital.angle) * spec.orbitRadius;
    orbital.y = player.y + Math.sin(orbital.angle) * spec.orbitRadius;
    const vx = orbital.x - fromX, vy = orbital.y - fromY;
    const travel = Math.hypot(vx, vy);
    const dx = travel ? vx / travel : 1, dy = travel ? vy / travel : 0;
    // Use the swept orbit, even when a small enemy falls between two sampled positions.
    const targets = game.enemies;
    const count = targets.length;
    for (let i = 0; i < count && !game.expedition.victory; i++) {
      const enemy = targets[i];
      if (enemy.hp <= 0 || enemy.training || enemy.type === "target") continue;
      const radius = spec.radius + enemy.radius;
      if (Math.abs(enemy.x - orbital.x) > radius + travel || Math.abs(enemy.y - orbital.y) > radius + travel) continue;
      const ready = orbital.hits.get(enemy) ?? -Infinity;
      if (ready > now + 1e-9) continue;
      const skip = clamp((ready - (now - dt)) / dt, 0, 1) * travel;
      const distance = rayCircleDistance(fromX + dx * skip, fromY + dy * skip, dx, dy, enemy.x, enemy.y, radius);
      if (distance > travel - skip + 1e-9) continue;
      const x = fromX + dx * (skip + distance), y = fromY + dy * (skip + distance);
      if (!canMoveDirect(player.x, player.y, x, y, 2) || !canMoveDirect(x, y, enemy.x, enemy.y, 2)) continue;
      orbital.hits.set(enemy, (travel ? now - dt + dt * (skip + distance) / travel : now) + spec.interval);
      const dealt = damageEnemy(enemy, attackDamage(player, spec.damage), null, { x, y, ownerPlayerId: player.id, labDamage:"card" });
      if (game.expedition.lab && dealt > 0) expTestLab.activate(player, "orbital");
    }
  }

  function updatePassiveAttacks(dt) {
    const s = game.expedition;
    if (dt <= 0 || s.drill || s.victory || game.state !== "playing") return;
    for (const player of game.players) {
      if (s.victory) break;
      const slots = loadout(player);
      if (!slots || player.dead) continue;
      if (slots.includes("drone")) updateDrone(player, passiveState(player), s.seconds, dt);
      if (slots.includes("orbital")) {
        const spec = equippedCardDefinition(player, "orbital").passive;
        const state = passiveState(player);
        const orbitals = state.orbitals ??= Array.from({ length: spec.count }, (_, index) => ({
          angle: index * 2 * Math.PI / spec.count, hits: new WeakMap(), playerX: player.x, playerY: player.y
        }));
        for (const orbital of orbitals) updateOrbital(player, orbital, spec, s.seconds, dt);
      }
    }
  }

  function beginChainAttack(player) {
    if (!loadout(player)?.includes("chain-lightning")) return null;
    const state = passiveState(player);
    state.chainToken ??= {};
    return { player, token: state.chainToken, spent: false };
  }

  function chainTarget(origin, visited, range) {
    let closest = range ** 2;
    let target = null;
    for (const enemy of game.enemies) {
      if (enemy.hp <= 0 || enemy.training || enemy.type === "target" || visited.has(enemy)) continue;
      const distance = (enemy.x - origin.x) ** 2 + (enemy.y - origin.y) ** 2;
      if (distance > closest || !canMoveDirect(origin.x, origin.y, enemy.x, enemy.y, 2)) continue;
      closest = distance;
      target = enemy;
    }
    return target;
  }

  function chainHit(attack, enemy, dealt) {
    if (!attack || attack.spent || !(dealt > 0) || enemy.training || enemy.type === "target") return;
    attack.spent = true;
    const s = game.expedition;
    const { player } = attack;
    const state = passiveRuntime.get(player);
    if (!s || s.victory || s.drill || game.state !== "playing" || player.dead || state?.chainToken !== attack.token
      || s.seconds + 1e-9 < (state.chainReady ?? 0)) return;
    const spec = equippedCardDefinition(player, "chain-lightning").passive;
    const visited = new Set([enemy]);
    let target = chainTarget(enemy, visited, spec.range);
    if (!target || Math.random() >= spec.probability) return;
    if (s.lab) expTestLab.activate(player, "chain-lightning");
    state.chainReady = s.seconds + spec.interval;
    const points = [{ x: enemy.x, y: enemy.y }];
    for (let i = 0; i < spec.count && target && !s.victory; i++) {
      visited.add(target);
      const previous = points.at(-1);
      points.push({ x: target.x, y: target.y });
      damageEnemy(target, dealt * spec.damage, null, { ...previous, ownerPlayerId: player.id, labDamage:"card" });
      target = i + 1 < spec.count ? chainTarget(target, visited, spec.range) : null;
    }
    game.particles.push({ x: enemy.x, y: enemy.y, vx: 0, vy: 0, life: spec.life, maxLife: spec.life,
      chainPoints: points, chainOwner: player });
  }

  function grenadeProfile(player, radius, damage) {
    const slots = loadout(player) ?? [];
    const wideRadiusBonus = equippedCardDefinition(player, "wide-blast")?.grenade.radiusBonus ?? 0;
    const demolisherRadiusBonus = equippedCardDefinition(player, "demolisher")?.grenade.radiusBonus ?? 0;
    const damageFactor = slots.reduce((factor, id) => {
      const card = equippedCardDefinition(player, id);
      return factor + (card?.grenade?.damageBonus ?? 0) + (card?.supply?.grenadeDamage ?? 0);
    }, 1);
    const cluster = equippedCardDefinition(player, "cluster")?.grenade;
    return { radius: radius * (1 + wideRadiusBonus + demolisherRadiusBonus), wideRadiusBonus, demolisherRadiusBonus,
      damage: attackDamage(player, damage) * Math.max(0, damageFactor),
      cluster: cluster && wideRadiusBonus ? { ...cluster, radius: cluster.radius * (1 + wideRadiusBonus) } : cluster,
      gravity: equippedCardDefinition(player, "gravity")?.grenade ?? null };
  }

  function clearGrenadeEffects(player, id) {
    for (const grenade of game.expedition.grenades) {
      if (grenade.ownerPlayerId !== player.id) continue;
      if (!id || id === "cluster") grenade.cluster = null;
      if (!id || id === "gravity") grenade.gravity = null;
      if ((!id || id === "wide-blast") && grenade.wideRadiusBonus) {
        grenade.wideRadiusBonus = 0;
        grenade.radius = EXPEDITION_GRENADE.radius * (1 + grenade.demolisherRadiusBonus);
        if (grenade.cluster) grenade.cluster = equippedCardDefinition(player, "cluster")?.grenade;
      }
      if ((!id || id === "demolisher") && grenade.demolisherRadiusBonus) {
        grenade.demolisherRadiusBonus = 0;
        grenade.radius = EXPEDITION_GRENADE.radius * (1 + grenade.wideRadiusBonus);
      }
    }
  }

  function pullGrenadeTargets(grenade, elapsed) {
    const effect = grenade.gravity;
    if (!effect || elapsed <= 0) return;
    for (const enemy of game.enemies) {
      if (enemy.hp <= 0 || enemy.bossId || enemy.type === "boss" || enemy.type === "target" || enemy.training) continue;
      const dx = grenade.x - enemy.x, dy = grenade.y - enemy.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= enemy.radius || distance > effect.radius + enemy.radius
        || !canMoveDirect(enemy.x, enemy.y, grenade.x, grenade.y, 2)) continue;
      let left = Math.min(distance - enemy.radius, effect.speed * elapsed);
      while (left > 0) {
        const step = Math.min(4, left);
        moveEntity(enemy, dx / distance * step, dy / distance * step, enemy.radius);
        left -= step;
      }
    }
  }

  function clusterBlast(player, grenade, targets) {
    if (game.expedition.lab) expTestLab.activate(player, "cluster");
    const effect = grenade.cluster;
    const hit = new Set();
    for (let i = 0; i < effect.count && !game.expedition.victory; i++) {
      const angle = i * 2 * Math.PI / effect.count;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const wall = expeditionWallDistance(grenade.x, grenade.y, dx, dy, 0, effect.offset);
      const distance = Math.min(effect.offset, Math.max(0, wall - 1));
      const x = grenade.x + dx * distance, y = grenade.y + dy * distance;
      const available = targets.filter(enemy => {
        if (enemy.hp <= 0 || hit.has(enemy) || !canMoveDirect(x, y, enemy.x, enemy.y, 2)
          || Math.hypot(enemy.x - x, enemy.y - y) > effect.radius + enemy.radius) return false;
        hit.add(enemy);
        return true;
      });
      expeditionBlast(player, x, y, effect.radius, grenade.damage * effect.damage, available, null, "card");
      game.particles.push({ x, y, vx: 0, vy: 0, life: effect.life, maxLife: effect.life, blastRadius: effect.radius,
        fixedRadius: !!grenade.wideRadiusBonus });
    }
  }

  function spawnReflectBurst(player, effect) {
    const damage = attackDamage(player, effect.damage);
    for (let i = 0; i < effect.count; i++) {
      const angle = i * 2 * Math.PI / effect.count;
      game.bullets.push({ x: player.x, y: player.y, vx: Math.cos(angle) * effect.speed, vy: Math.sin(angle) * effect.speed,
        speed: effect.speed, radius: effect.radius, life: effect.life, owner: "player", ownerPlayerId: player.id,
        damage, color: "#efb2ff", parryBurst: true, piercesRemaining: 0, hitEnemies: [] });
    }
  }

  function parrySucceeded(player, swing) {
    const slots = loadout(player);
    const s = game.expedition;
    if (!slots?.some(id => equippedCardDefinition(player, id)?.parry) || !s.story.tutorialDone || s.drill || s.victory
      || player.dead || game.state !== "playing") return;
    let state = parryRuntime.get(player);
    if (!state) parryRuntime.set(player, state = {});
    if (swing && typeof swing === "object") {
      if (usedParrySwings.has(swing)) return;
      usedParrySwings.add(swing);
    } else if (!swing && player.parryTimer > 0) {
      if (state.manualUsed) return;
      state.manualUsed = true;
    }
    // Auto-parry has no individual swing: a volley reflected in one update shares one success.
    const now = s.seconds;
    if (state.lastAt === now) return;
    state.lastAt = now;
    for (const id of slots) {
      const effect = equippedCardDefinition(player, id)?.parry;
      if (!effect) continue;
      if (id === "counter-charge") state.charged = true;
      if (id === "adrenaline") {
        state.adrenalineUntil = now + effect.duration;
        if (s.lab) expTestLab.activate(player, id);
      }
      if (id === "reflect-burst" && now + 1e-9 >= (state.burstReady ?? 0)) {
        state.burstReady = now + effect.interval;
        if (s.lab) expTestLab.activate(player, id);
        spawnReflectBurst(player, effect);
      }
      if (id === "recovery-parry" && player.hp < player.maxHp && now + 1e-9 >= (state.healReady ?? 0)) {
        state.healReady = now + effect.interval;
        const before = player.hp;
        player.hp = Math.min(player.maxHp, player.hp + player.maxHp * effect.fraction);
        if (s.lab) {
          expTestLab.activate(player, id);
          expTestLab.health(player, "healed", player.hp - before);
        }
        playSfx("heal", player.id);
        burst(player.x, player.y, "#72e6d0", 12);
      }
    }
  }

  function projectileAllowed(cardId, weaponId, player) {
    const card = player ? equippedCardDefinition(player, cardId) : byId.get(cardId);
    return card?.projectile != null && Object.hasOwn(EXPEDITION_WEAPONS, weaponId)
      && weaponId !== "sword" && (weaponId !== "rocket" || cardId === "homing");
  }

  function shotProfile(player, weaponId, shotDelay) {
    const slots = loadout(player);
    const active = slots?.filter(id => projectileAllowed(id, weaponId, player));
    if (!active?.length) return null;
    const effects = Object.assign({}, ...active.map(id => equippedCardDefinition(player, id).projectile));
    let timers = projectileTimers.get(player);
    if (!timers) projectileTimers.set(player, timers = {});
    const now = game.expedition.seconds + shotDelay;
    const split = effects.split && now + 1e-9 >= (timers.split ?? -Infinity);
    if (split) timers.split = now + effects.split.interval;
    const shotgunTwin = weaponId === "shotgun" && effects.twin;
    const aim = effects.homing && { x: Math.cos(player.aimAngle), y: Math.sin(player.aimAngle), target: player.aimTarget };
    return { player, effects, timers, split, impactSpent: false, aim,
      ...(shotgunTwin ? { shotgunHits: [new Map(), new Map()] } : {}) };
  }

  function addProjectile(bullet, shot, variant, offsetX, offsetY) {
    const { effects } = shot;
    const damage = bullet.damage * (effects.pierce?.damage ?? 1) * (effects.bounce?.damage ?? 1)
      * (variant === "split" ? effects.split.damage : effects.twin?.damage ?? 1);
    bullet.damage = damage;
    bullet.piercesRemaining = Math.max(bullet.piercesRemaining, effects.pierce?.count ?? 0);
    bullet.ricochetsRemaining = effects.bounce?.count ?? 0;
    bullet.cardShot = { shot, variant, damage, pierces: bullet.piercesRemaining, room: game.expedition.currentRoomId,
      searchIn: 0, aimX: shot.aim?.x, aimY: shot.aim?.y };
    if (effects.return) {
      const maxTravel = (bullet.muzzleDistance || 0) + bullet.speed * bullet.life;
      Object.assign(bullet.cardShot, {
        originX: shot.player.x, originY: shot.player.y, outboundDistance: 0,
        returnLife: Math.max(bullet.life * effects.return.life, maxTravel / (bullet.speed * effects.return.speed) + 1e-6)
      });
    }
    if (variant === "split") bullet.color = "#9ff0ff";
    bullet.x += offsetX;
    bullet.y += offsetY;
  }

  function spawnProjectiles(shot, player, angle, createBullet, split = false) {
    if (!shot) {
      game.bullets.push(createBullet(angle));
      return;
    }
    const { twin } = shot.effects;
    const lanes = !twin || split ? [0] : twin.count === 3 ? [-twin.offset, 0, twin.offset] : [-twin.offset, twin.offset];
    for (const lane of lanes) {
      const bullet = createBullet(angle);
      const sign = Math.sign(lane);
      const sideX = -Math.sin(player.aimAngle) * sign, sideY = Math.cos(player.aimAngle) * sign;
      // Sweep sideways too, so a lane cannot spawn across a thin obstacle beside the shooter.
      const wall = lane ? expeditionWallDistance(player.x, player.y, sideX, sideY, bullet.radius, Math.abs(lane)) : Infinity;
      const offset = Math.min(Math.abs(lane), Math.max(0, wall - contactEpsilon));
      addProjectile(bullet, shot, split ? "split" : "primary", sideX * offset, sideY * offset);
      if (game.expedition.lab && lanes.length > 1 && lane !== (twin.count === 3 ? 0 : -twin.offset))
        bullet.labDamage = "card";
      game.bullets.push(bullet);
    }
  }

  function clearProjectiles(player) {
    if (!projectileTimers.delete(player)) return;
    game.bullets = game.bullets.filter(bullet => bullet.cardShot?.shot.player !== player);
  }

  function projectileActive(card) {
    const { player, timers } = card.shot;
    return projectileTimers.get(player) === timers && !player.dead
      && game.expedition?.currentRoomId === card.room;
  }

  function steerProjectile(bullet, dt) {
    const card = bullet.cardShot;
    const homing = card.shot.effects.homing;
    if (!homing || card.returning || bullet.muzzleDistance || dt <= 0) return;
    card.searchIn -= dt;
    const score = (enemy, cone, best = -Infinity) => {
      if (!(enemy?.hp > 0) || enemy.training || bullet.hitEnemies.includes(enemy)) return -Infinity;
      const x = enemy.x - bullet.x, y = enemy.y - bullet.y;
      const rangeSquared = x * x + y * y;
      if (!rangeSquared || rangeSquared > homing.radius ** 2 || x * bullet.vx + y * bullet.vy <= 0) return -Infinity;
      const range = Math.sqrt(rangeSquared);
      const dx = x / range, dy = y / range;
      const alignment = dx * card.aimX + dy * card.aimY;
      // Let distance break near ties. An off-axis enemy cannot win just by being close.
      const rank = alignment - .04 * range / homing.radius;
      if (alignment < cone || rank <= best || expeditionWallDistance(bullet.x, bullet.y,
        dx, dy, bullet.radius, Math.max(0, range - enemy.radius)) < Infinity) return -Infinity;
      return rank;
    };
    if (card.target && (!game.enemies.includes(card.target) || score(card.target, homing.retainDot) === -Infinity))
      card.target = null;
    if (!card.target && card.searchIn <= 1e-9) {
      card.searchIn = homing.searchInterval;
      const selected = card.shot.aim.target;
      if (selected && game.enemies.includes(selected) && score(selected, homing.acquireDot) > -Infinity) {
        card.target = selected;
      } else {
        let best = -Infinity;
        for (const enemy of game.enemies) {
          const rank = score(enemy, homing.acquireDot, best);
          if (rank <= best) continue;
          best = rank;
          card.target = enemy;
        }
      }
    }
    if (!card.target) return;
    const current = Math.atan2(bullet.vy, bullet.vx);
    const wanted = Math.atan2(card.target.y - bullet.y, card.target.x - bullet.x);
    const delta = Math.atan2(Math.sin(wanted - current), Math.cos(wanted - current));
    const angle = current + clamp(delta, -homing.turnRate * dt, homing.turnRate * dt);
    bullet.vx = Math.cos(angle) * bullet.speed;
    bullet.vy = Math.sin(angle) * bullet.speed;
  }

  function shotDamage(bullet, enemy, damage) {
    const card = bullet.cardShot;
    const hits = card.shot.shotgunHits?.[card.returning ? 1 : 0];
    if (!hits) return damage;
    const count = hits.get(enemy) ?? 0;
    hits.set(enemy, count + 1);
    return damage * PLAYER_SHOT_HIT_DAMAGE_MULTIPLIERS[Math.min(count, PLAYER_SHOT_HIT_DAMAGE_MULTIPLIERS.length - 1)];
  }

  function prepareImpact(bullet, directEnemy, hitAt = game.expedition.seconds) {
    const { shot, variant } = bullet.cardShot;
    const { impact } = shot.effects;
    if (!impact || variant === "split" || shot.impactSpent || directEnemy.training
      || hitAt + 1e-9 < (shot.timers.impact ?? -Infinity)) return null;
    const { x, y } = bullet;
    const targets = game.enemies.filter(enemy => {
      if (enemy === directEnemy || enemy.hp <= 0 || enemy.training) return false;
      const distance = Math.hypot(enemy.x - x, enemy.y - y);
      return distance <= impact.radius + enemy.radius && (distance === 0 || expeditionWallDistance(
        x, y, (enemy.x - x) / distance, (enemy.y - y) / distance, 0, distance) === Infinity);
    });
    return dealt => {
      if (dealt <= 0 || game.expedition.victory) return;
      shot.impactSpent = true;
      shot.timers.impact = hitAt + impact.interval;
      if (game.expedition.lab) expTestLab.activate(shot.player, "impact");
      game.particles.push({ x, y, vx: 0, vy: 0, life: impact.effectLife, maxLife: impact.effectLife,
        impactRadius: impact.radius });
      for (const enemy of targets) {
        if (game.expedition.victory) break;
        if (enemy.hp > 0) damageEnemy(enemy, dealt * impact.damage, null, { x, y, ownerPlayerId: bullet.ownerPlayerId, labDamage:"card" });
      }
    };
  }

  function continueAfterHit(bullet) {
    const card = bullet.cardShot;
    if (bullet.piercesRemaining > 0) {
      bullet.piercesRemaining--;
      bullet.damage *= card.shot.effects.pierce?.falloff ?? 1;
      burst(bullet.x, bullet.y, bullet.color, 2);
      return true;
    }
    if (!card.shot.effects.return) return false;
    card.hitLimit = true;
    return true;
  }

  function startProjectileReturn(bullet, effect) {
    const card = bullet.cardShot;
    // Lv.0 travels back the outbound distance along its reversed heading.
    // Lv.1 aims once at the firing position, independent of the player's current location.
    card.returnX = effect.toOrigin ? card.originX : bullet.x - bullet.vx / bullet.speed * card.outboundDistance;
    card.returnY = effect.toOrigin ? card.originY : bullet.y - bullet.vy / bullet.speed * card.outboundDistance;
    const direction = normalize(card.returnX - bullet.x, card.returnY - bullet.y);
    bullet.speed *= effect.speed;
    bullet.vx = direction.x * bullet.speed;
    bullet.vy = direction.y * bullet.speed;
    card.returning = true;
    card.hitLimit = false;
    card.target = null;
    bullet.hitEnemies = [];
    bullet.piercesRemaining = card.pierces;
    bullet.damage = card.damage * effect.damage;
    bullet.life = card.returnLife;
    bullet.color = "#ffe49a";
  }

  function updateProjectile(bullet, dt) {
    const card = bullet.cardShot;
    if (!projectileActive(card)) {
      bullet.life = 0;
      return;
    }
    steerProjectile(bullet, Math.min(dt, bullet.life));
    if (bullet.splashRadius) {
      updateExpeditionPlayerBullet(bullet, dt);
      return;
    }
    const muzzle = bullet.muzzleDistance || 0;
    const returnEffect = card.shot.effects.return;
    const wallContact = {};
    let time = dt;
    let lead = muzzle;
    bullet.muzzleDistance = 0;
    bullet.x -= bullet.vx / bullet.speed * lead;
    bullet.y -= bullet.vy / bullet.speed * lead;
    // Each iteration either spends the available travel, uses up a bounce, or starts the return leg.
    do {
      const dx = bullet.vx / bullet.speed, dy = bullet.vy / bullet.speed;
      const x = bullet.x, y = bullet.y;
      const travel = lead + bullet.speed * Math.min(time, bullet.life);
      const home = card.returning
        ? Math.hypot(card.returnX - x, card.returnY - y)
        : Infinity;
      const wall = card.returning ? Infinity : expeditionWallDistance(x, y, dx, dy, bullet.radius, travel, wallContact);
      const distance = Math.min(travel, home, wall);
      bullet.previousX = x;
      bullet.previousY = y;
      if (!card.hitLimit) {
        const hits = expeditionBulletHits(bullet, x, y, dx, dy, distance, Math.min(wall, home))
          .sort((a, b) => a.distance - b.distance);
        for (const hit of hits) {
          if (hit.enemy.hp <= 0) continue;
          bullet.x = x + dx * hit.distance;
          bullet.y = y + dy * hit.distance;
          const hitAt = game.expedition.seconds - time + Math.max(0, (hit.distance - lead) / bullet.speed);
          if (!hitEnemyWithPlayerBullet(bullet, hit.enemy, hitAt) || game.expedition.victory) return;
          if (card.hitLimit) break;
        }
      }
      bullet.x = x + dx * distance;
      bullet.y = y + dy * distance;
      if (returnEffect && !card.returning) card.outboundDistance += distance;
      const elapsed = Math.max(0, (distance - lead) / bullet.speed);
      time -= elapsed;
      bullet.life -= elapsed;
      lead = 0;
      if (home <= distance) {
        bullet.x = card.returnX;
        bullet.y = card.returnY;
        bullet.life = 0;
        return;
      }
      if (wall <= distance && bullet.ricochetsRemaining > 0 && !wallContact.embedded) {
        bullet.ricochetsRemaining--;
        const { nx, ny, multiple } = wallContact;
        const factor = 2 * (dx * nx + dy * ny);
        const rx = multiple ? -dx : dx - factor * nx;
        const ry = multiple ? -dy : dy - factor * ny;
        bullet.vx = rx * bullet.speed;
        bullet.vy = ry * bullet.speed;
        bullet.x += (multiple ? rx : nx) * contactEpsilon;
        bullet.y += (multiple ? ry : ny) * contactEpsilon;
        card.target = null;
        card.searchIn = card.shot.effects.homing?.searchInterval ?? 0;
        card.aimX = rx;
        card.aimY = ry;
        burst(bullet.x, bullet.y, bullet.color, 3);
        if (bullet.life > 1e-9) continue;
      }
      if (returnEffect && !card.returning && (wall <= distance || bullet.life <= 1e-9)) {
        startProjectileReturn(bullet, returnEffect);
      } else {
        if (wall <= distance || bullet.life <= 1e-9) bullet.life = 0;
        return;
      }
    } while (time > 1e-9 && bullet.life > 1e-9);
  }

  return Object.freeze({ sets, cards, restore, nextCycle, unlockBoss, available, slotIssue, validSave, setSlot,
    upgradePrices, purchasedLevel, appliedLevel, cardDefinitionAtLevel, equippedCardDefinition,
    quoteUpgrade, purchaseUpgrade, previewUpgradeSwitch, switchUpgradeLevel, setLabPurchasedLevel, setLabAppliedLevel,
    resetMotion, trackMotion, weaponStats, attackDamage, incomingDamage, movementSpeed, maxHp,
    parryModifiers, parryStarted, resetParryEffects, parryStatus, consumeCounterCharge, parrySucceeded,
    reloadCompleted, weaponSwitched, weaponAttackMultiplier, resetWeaponEffects, weaponStatus,
    skillCooldownMultiplier, skillChargeSnapshot, validSkillCharge, reconcileSavedSkillCharge, skillChargeForSlots,
    restoreSkillCharge, skillReady, skillStarted,
    updateSkillCooldown, enemyDefeated, rewardGrenadeSupply, cancelSkillEffects, skillStatus, echoActors, activeEchoTarget, updateSkillEffects,
    shieldStatus, updateShieldCharge, shieldOnHit, passiveActors, clearPassiveEffects, updatePassiveAttacks, beginChainAttack, chainHit,
    supplyCapacity, supplyCapacityForSlots, limitedSupplies, supplyLosses, clampPlayerSupplies,
    validSupplyCount, itemHealingFactor, medkitUsed, supplyStatus, clearSupplyEffects,
    grenadeProfile, clearGrenadeEffects, pullGrenadeTargets, clusterBlast,
    projectileAllowed, shotProfile, spawnProjectiles, clearProjectiles, updateProjectile, shotDamage, prepareImpact, continueAfterHit });
})();
