"use strict";

// Sound effects, volume controls, and background music playback.

const SFX_VOLUME_STORAGE_KEY = "return-protocol.sfx-volume.v1";
const audioState = {
  context: null,
  bus: null,
  noiseBuffer: null,
  volume: 0.55,
  lastShotAt: -Infinity,
  lastHitAt: -Infinity,
  lastEnemyShotAt: -Infinity,
  lastKillAt: -Infinity
};

function bindVolumeField(field,slider){
  field.type="number";
  field.min="0";field.max="100";field.step="1";
  field.inputMode="numeric";
  field.className="volume-value";
  field.value=slider.value;
  field.dataset.slider=slider.id;
  field.addEventListener("focus",()=>field.select());
  const commit=()=>{
    if(field.value!==""){
      slider.value=String(clamp(Math.round(field.valueAsNumber),0,100));
      slider.dispatchEvent(new Event("input"));
    }
    field.value=slider.value;
  };
  field.addEventListener("input",()=>{
    if(field.value!=="" && field.validity.valid)commit();
  });
  field.addEventListener("blur",commit);
}
function syncVolumeFields(slider){
  for(const field of document.querySelectorAll('input[data-slider="'+slider.id+'"]')){
    if(field.value!==slider.value)field.value=slider.value;
  }
}
function applySfxVolume() {
  const value = String(Math.round(audioState.volume * 100));
  sfxVolumeInput.value = value;
  syncVolumeFields(sfxVolumeInput);
  if (audioState.bus && audioState.context) {
    audioState.bus.gain.setTargetAtTime(audioState.volume, audioState.context.currentTime, 0.025);
  }
}

function loadSfxVolume() {
  try {
    const saved = Number(localStorage.getItem(SFX_VOLUME_STORAGE_KEY) ?? 55);
    if (Number.isFinite(saved)) audioState.volume = clamp(saved / 100, 0, 1);
  } catch {}
  applySfxVolume();
}

function saveSfxVolume() {
  try { localStorage.setItem(SFX_VOLUME_STORAGE_KEY, String(Math.round(audioState.volume * 100))); } catch {}
}

function getAudioContext() {
  if (!audioState.context) {
    const AudioContextType = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextType) return null;
    try {
      const context = new AudioContextType();
      const bus = context.createGain();
      bus.gain.value = audioState.volume;
      bus.connect(context.destination);
      const noiseBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.3), context.sampleRate);
      const noise = noiseBuffer.getChannelData(0);
      for (let index = 0; index < noise.length; index++) noise[index] = Math.random() * 2 - 1;
      audioState.context = context;
      audioState.bus = bus;
      audioState.noiseBuffer = noiseBuffer;
    } catch {
      return null;
    }
  }
  if (audioState.context.state === "suspended") audioState.context.resume().catch(() => {});
  return audioState.context;
}

function playSfx(kind, playerId = 1, strength = 1) {
  if (audioState.volume <= 0 || (kind !== "achievement" && game.expedition?.victory>0)) return;
  const context = getAudioContext();
  if (!context || !audioState.bus) return;
  const now = context.currentTime;
  const cooldowns = { shot: 0.055, enemyShot: 0.09, hit: 0.045, kill: 0.04 };
  const cooldownKey = kind === "shot" ? "lastShotAt"
    : kind === "enemyShot" ? "lastEnemyShotAt"
      : kind === "hit" ? "lastHitAt" : kind === "kill" ? "lastKillAt" : "";
  if (cooldownKey && now - audioState[cooldownKey] < cooldowns[kind]) return;
  if (cooldownKey) audioState[cooldownKey] = now;

  const pitch = playerId === 2 ? 1.12 : 1;
  const tone = (frequency, endFrequency, duration, wave, level, delay = 0, attack = 0.015) => {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const start = now + delay;
    const finish = start + duration;
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(Math.max(25, frequency), start);
    if (endFrequency !== frequency) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(25, endFrequency), finish);
    }
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), start + Math.min(attack, duration * 0.3));
    envelope.gain.exponentialRampToValueAtTime(0.0001, finish);
    oscillator.connect(envelope);
    envelope.connect(audioState.bus);
    oscillator.start(start);
    oscillator.stop(finish + 0.02);
  };
  const noise = (duration, level, lowpass, highpass = 80, delay = 0, offset) => {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    const start = now + delay;
    source.buffer = audioState.noiseBuffer;
    filter.type = "bandpass";
    filter.frequency.value = Math.max(highpass, lowpass * 0.58);
    filter.Q.value = 0.65;
    envelope.gain.setValueAtTime(level, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(audioState.bus);
    source.start(start, offset ?? Math.random() * 0.12, duration);
    source.stop(start + duration + 0.02);
  };

  switch (kind) {
    case "achievement":
      tone(660, 700, 0.11, "sine", 0.10);
      tone(880, 990, 0.18, "triangle", 0.07, 0.095);
      break;
    case "shot":
      tone(360 * pitch, 105 * pitch, 0.075, "sawtooth", 0.12);
      noise(0.045, 0.07, 3200, 700);
      break;
    case "beam":
      tone(125 * pitch, 72 * pitch, 0.19, "sawtooth", 0.09);
      noise(0.12, 0.035, 1500, 180);
      break;
    case "enemyShot":
      tone(205, 95, 0.105, "square", 0.09);
      noise(0.055, 0.045, 2100, 550);
      break;
    case "hit":
      tone(220, 82, 0.065, "triangle", 0.11);
      noise(0.035, 0.07, 2700, 900);
      break;
    case "kill":
      noise(0.09, 0.12, 3400, 450);
      tone(250, 720, 0.16, "triangle", 0.15);
      tone(510, 980, 0.2, "sine", 0.09, 0.045);
      break;
    case "phaseShift": tone(120,630,.4,"triangle",.17);break;
    case "complete": tone(330,880,.85,"sine",.16);break;
    case "revenantDown": tone(720,65,.8,"triangle",.2);break;
    case "bossKill":
      noise(0.24, 0.16, 2400, 180);
      tone(78, 36, 0.4, "sawtooth", 0.16);
      tone(262, 523, 0.32, "triangle", 0.12, 0.06);
      tone(392, 784, 0.4, "sine", 0.11, 0.12);
      break;
    case "parry":
      if (game.mode === "expedition") {
        // A sharp strike excites resonances with different decay times.
        noise(.025, .095, 6600, 2300);
        tone(154 * pitch, 83 * pitch, .12, "triangle", .12, 0, .002);
        tone(1104 * pitch, 1104 * pitch, .56, "sine", .145, .003, .003);
        tone(1120 * pitch, 1120 * pitch, .51, "sine", .078, .004, .004);
        tone(1637 * pitch, 1637 * pitch, .38, "sine", .055, .002, .002);
        tone(2471 * pitch, 2471 * pitch, .23, "sine", .042, 0, .002);
        break;
      }
      noise(0.16, 0.13, 7600, 2100);
      tone(680 * pitch, 1450 * pitch, 0.13, "triangle", 0.17);
      tone(1120 * pitch, 540 * pitch, 0.22, "sine", 0.1, 0.045);
      tone(1850, 930, 0.12, "square", 0.035, 0.01);
      break;
    case "parryShockwave":
      tone(103 * pitch, 49 * pitch, .15, "sine", .11, .012, .004);
      break;
    case "grandShockwave":
      tone(112 * pitch, 38 * pitch, .21 + strength * .025, "sine", .15, .008, .003);
      tone(192 * pitch, 67 * pitch, .17, "triangle", .095, .006, .003);
      tone((510 + 45 * strength) * pitch, 340 * pitch, .18, "sine", .05, .012, .003);
      // A short metallic strike over the low thump. Use a deterministic offset so the effect
      // cannot change combat RNG.
      noise(.06, .055, 2900, 350, 0, .035);
      break;
    case "shield":
      noise(0.12, 0.1, 5200, 1500);
      tone(520, 1040, 0.2, "sine", 0.13);
      break;
    case "shieldBreak":
      noise(0.2, 0.15, 3600, 260);
      tone(620, 210, 0.24, "triangle", 0.15);
      tone(310, 92, 0.31, "sawtooth", 0.11, 0.035);
      tone(1040, 390, 0.18, "square", 0.045, 0.02);
      break;
    case "hurt":
      noise(0.11, 0.12, 1900, 120);
      tone(165, 52, 0.22, "sawtooth", 0.12);
      break;
    case "skill":
      tone(240, 780, 0.22, "triangle", 0.11);
      tone(510, 1320, 0.26, "sine", 0.09, 0.045);
      noise(0.14, 0.045, 4200, 1300);
      break;
    case "vault":
      noise(0.13, 0.09, 3600, 500);
      tone(160, 430, 0.16, "triangle", 0.09);
      break;
    case "heal":
      tone(392, 523, 0.15, "sine", 0.1);
      tone(523, 784, 0.2, "sine", 0.1, 0.08);
      noise(0.12, 0.035, 5200, 1800, 0.06);
      break;
    case "pickup":
      tone(760, 1180, 0.12, "sine", 0.09);
      noise(0.06, 0.035, 7000, 3000);
      break;
    case "buy":
      tone(480, 720, 0.1, "triangle", 0.1);
      tone(720, 1080, 0.13, "sine", 0.1, 0.075);
      break;
    case "sell":
      tone(720, 390, 0.13, "triangle", 0.09);
      break;
    case "reload":
      noise(0.08, 0.045, 2700, 600);
      tone(440, 650, 0.11, "square", 0.045, 0.06);
      break;
    case "weaponSwitch":
      tone(460, 720, 0.07, "triangle", 0.065);
      break;
    case "sword":
      noise(0.1, 0.075, 7200, 1800);
      tone(980 * pitch, 420 * pitch, 0.13, "triangle", 0.12);
      tone(1420 * pitch, 740 * pitch, 0.17, "sine", 0.075, 0.035);
      break;
    case "grenadeRoll":
      tone(240, 110, 0.12, "triangle", 0.055);
      noise(0.1, 0.035, 1200, 350);
      break;
    case "grenade":
      noise(0.17, 0.13, 1800, 90);
      tone(130, 52, 0.24, "sawtooth", 0.12, 0.025);
      break;
    case "ui":
      tone(560, 680, 0.045, "sine", 0.06);
      break;
    case "wave":
      tone(330, 440, 0.16, "triangle", 0.08);
      tone(440, 660, 0.2, "sine", 0.1, 0.08);
      break;
    case "boss":
      tone(110, 48, 0.32, "sawtooth", 0.14);
      noise(0.2, 0.09, 950, 80, 0.04);
      tone(220, 110, 0.26, "triangle", 0.08, 0.08);
      break;
    case "pause": tone(420, 270, 0.13, "sine", 0.08); break;
    case "resume": tone(300, 520, 0.14, "sine", 0.08); break;
    case "win":
      tone(523, 523, 0.2, "sine", 0.09);
      tone(659, 659, 0.22, "sine", 0.09, 0.1);
      tone(784, 784, 0.32, "sine", 0.1, 0.2);
      break;
    case "lose":
      tone(247, 165, 0.24, "triangle", 0.11);
      tone(165, 82, 0.34, "sine", 0.08, 0.14);
      break;
    default: break;
  }
}
let bgmTrack="", bgmBlocked=false;
const modeMusic={campaign:"east",endless:"overseer",shield:"north",duel:"phantom",range:"town"};
const bossMusic={tutorial:"tutorial",east:"bastion",west:"phantom",south:"overseer",north:"nexus",hidden:"revenant"};
function musicVolume(){
  // -20 dBFS music masters sit just under the stock shot/hit transients at 30% / 55%.
  bgm.volume=Number(bgmInput.value)/100*.32;
  syncVolumeFields(bgmInput);
}
function playFieldMusic(){
  const track=bgmTrack;
  bgmBlocked=false;
  if(track && !document.hidden) bgm.play().catch(e=>{
    if(track===bgmTrack && e.name==="NotAllowedError") bgmBlocked=true;
  });
}
const unavailableBossTracks=new Set();
function syncFieldMusic(){
  const s=game.expedition;
  let next="";
  if(game.mode==="expedition"&&s?.victory&&s.outro){
    const elapsed=s.outro.total-s.victory;
    bgm.volume=s.outro.volume*Math.max(0,1-elapsed/.72);
    if(elapsed<.72)return;
  }
  if(s && !s.victory && game.mode==="expedition" && game.state!=="lost" && bgm.volume>0){
    const room=expeditionRoom();
    if(room){
      const boss=s.rematch||(hiddenEncounter(room.id)?"hidden":room.walls && s.story.tutorialDone && !repeatWarden(s) ? null : room.bossId);
      next=(boss && (s.rematch||!s.bosses.includes(boss)) && !unavailableBossTracks.has(bossMusic[boss]) && bossMusic[boss]) ||
        (room.id==="hub"?"town":room.walls?"underground":room.route||"");
    }
  } else if(bgm.volume>0 && Object.hasOwn(modeMusic,game.mode) &&
    game.state!=="menu" && game.state!=="won" && game.state!=="lost"){
    next=modeMusic[game.mode];
  }
  if(next===bgmTrack)return;
  bgm.pause();bgmTrack=next;bgmBlocked=false;
  if(!next){bgm.removeAttribute("src");bgm.load();return}
  bgm.src="bgm/"+next+".wav";
  playFieldMusic();
}
