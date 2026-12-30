"use strict";

const profileRegistryKey = "return-protocol.profiles.v1";
const profilePrefix = "return-protocol.profile.";
const achievementsStorageKey = "return-protocol.achievements.v1";
const profileP2NameKey = "return-protocol.player-two-name";
const expHintsPreference = "rp.expedition.actionHints";
const touchDisplayKey = "returnProtocol.touchButtonDisplay";
const EXP_CODEX_KEY = "returnProtocol.enemyCodex.expedition";

function newProfileId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}

function storedProfiles() {
  const raw = localStorage.getItem(profileRegistryKey);
  if (raw === null) return null;
  const registry = JSON.parse(raw);
  if (!Array.isArray(registry.entries) || !registry.entries.length ||
    !registry.entries.every(p => /^[a-f0-9]{32}$/.test(p?.id) && typeof p.name === "string") ||
    new Set(registry.entries.map(p => p.id)).size !== registry.entries.length ||
    !registry.entries.some(p => p.id === registry.activeId)) throw Error("Invalid profile registry");
  return registry;
}

function putProfileRegistry(next) {
  localStorage.setItem(profileRegistryKey, JSON.stringify(next));
  profileRegistry = next;
}

let activeProfileId;
let profileRegistry;
let profileStartupError = false;
try {
  profileRegistry = storedProfiles();
  if (!profileRegistry) {
    const name = normalizePlayerName(localStorage.getItem(PLAYER_NAME_STORAGE_KEY));
    const id = newProfileId();
    putProfileRegistry({activeId:id, entries:[{id,name}], legacyImported:false});
  }
} catch {
  const id = newProfileId();
  profileRegistry = {activeId:id, entries:[{id,name:"プレイヤー"}], legacyImported:false};
  profileStartupError = true;
}
activeProfileId = profileRegistry.activeId;

function profileKey(key, id = activeProfileId) {
  return profilePrefix + id + "." + key;
}

function activeProfile() {
  return profileRegistry.entries.find(p => p.id === activeProfileId);
}

function requireLiveProfile() {
  if (!storedProfiles()?.entries.some(p => p.id === activeProfileId)) throw Error("Profile unavailable");
}

const profileStorage = {
  getItem: key => localStorage.getItem(profileKey(key)),
  setItem(key,value) {
    requireLiveProfile();
    localStorage.setItem(profileKey(key), value);
  },
  removeItem(key) {
    requireLiveProfile();
    localStorage.removeItem(profileKey(key));
  }
};

function storageKeysWithPrefix(prefix) {
  return Array.from({length:localStorage.length}, (_, i) => localStorage.key(i))
    .filter(key => key?.startsWith(prefix));
}

function legacyProfileKeys() {
  const keys = [...expSlotKeys, PLAYER_NAME_STORAGE_KEY, PLAYER_PRESETS_STORAGE_KEY, AUTO_AIM_MODES_KEY,
    touchDisplayKey, achievementsStorageKey, EXP_CODEX_KEY, expHintsPreference, EXP_SAVE_KEY + ".clear",
    ...storageKeysWithPrefix(EXP_SAVE_KEY + ".seen.")];
  for (let version = LEGACY_RACE_RULE_VERSION; version <= RACE_RULE_VERSION; version++) {
    for (const count of [1,2]) keys.push(bestKey(count,version));
  }
  return keys.filter(key => localStorage.getItem(key) !== null);
}

function legacyProfilePending() {
  try { return !storedProfiles()?.legacyImported && legacyProfileKeys().length > 0; }
  catch { return false; }
}

function emptyProfile(id) {
  // Player names alone do not contain progression or configuration.
  return storageKeysWithPrefix(profileKey("",id)).every(key =>
    [PLAYER_NAME_STORAGE_KEY,profileP2NameKey].some(name => key === profileKey(name,id)));
}

function importLegacyProfile(id) {
  const registry = storedProfiles();
  if (!registry || registry.legacyImported || !registry.entries.some(p => p.id === id) || !emptyProfile(id)) {
    throw Error("Import destination unavailable");
  }
  const writes = [];
  try {
    for (const key of legacyProfileKeys()) {
      const value = localStorage.getItem(key);
      if (value === null) continue;
      const target = profileKey(key,id);
      const previous = localStorage.getItem(target);
      localStorage.setItem(target,value);
      writes.push({target,previous});
      if (localStorage.getItem(target) !== value) throw Error("Import verification failed");
    }
    putProfileRegistry({...registry, activeId:id, legacyImported:true});
  } catch (error) {
    for (const {target,previous} of writes.reverse()) {
      if (previous === null) localStorage.removeItem(target);
      else localStorage.setItem(target,previous);
    }
    throw error;
  }
  activeProfileId = id;
}
