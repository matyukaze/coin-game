const STORAGE_KEY = "medalRunSave_v03";

const stages = [
  {
    id: "local",
    name: "ローカルメダル店",
    risk: "低",
    reward: "低",
    desc: "警戒度が上がりにくい初心者向けステージ。まずは撤退感覚を掴む場所。",
    minGain: 100,
    maxGain: 320,
    minAlert: 5,
    maxAlert: 12,
    unlock: 0,
    icon: "🏪"
  },
  {
    id: "station",
    name: "駅前大型アーケード",
    risk: "中",
    reward: "中",
    desc: "標準ステージ。稼げるが、粘りすぎると一気に危険域へ入る。",
    minGain: 320,
    maxGain: 850,
    minAlert: 10,
    maxAlert: 21,
    unlock: 0,
    icon: "🏙️"
  },
  {
    id: "night",
    name: "深夜メダルドーム",
    risk: "高",
    reward: "高",
    desc: "高リスク高報酬。数ターンで大きく稼げるが、没収も普通に起きる。",
    minGain: 850,
    maxGain: 2100,
    minAlert: 18,
    maxAlert: 35,
    unlock: 2500,
    icon: "🌃"
  },
  {
    id: "ai",
    name: "AI警備フロア",
    risk: "極高",
    reward: "極高",
    desc: "警備AIの巡回が速い上級者向け。育成後の腕試し。",
    minGain: 1600,
    maxGain: 3800,
    minAlert: 26,
    maxAlert: 46,
    unlock: 9000,
    icon: "🤖"
  }
];

const statInfo = {
  disguise: { label: "変装力", desc: "警戒度の上昇を抑える", icon: "🎭" },
  hands: { label: "手さばき", desc: "獲得メダルが増える", icon: "⚡" },
  escape: { label: "逃走力", desc: "バレた時に一部持ち帰れる確率が上がる", icon: "💨" },
  luck: { label: "運", desc: "ボーナス発生率が上がる", icon: "🍀" }
};

const reelIcons = ["💰", "🃏", "💎", "🔔", "✨", "🎲", "🪙", "🚨"];

let state = {
  totalMedals: 3000,
  stats: { disguise: 5, hands: 5, escape: 5, luck: 5 },
  skillUsed: false,
  currentRun: null
};

let sound = {
  enabled: false,
  bgmEnabled: false,
  volume: 0.55,
  ctx: null,
  master: null,
  bgmGain: null,
  sfxGain: null,
  bgmTimer: null,
  bgmStep: 0
};

function $(id) {
  return document.getElementById(id);
}

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clamp(num, min, max) {
  return Math.max(min, Math.min(max, num));
}

function formatNum(num) {
  return Number(num).toLocaleString("ja-JP");
}

function defaultRun(stage) {
  return {
    stageId: stage.id,
    stageName: stage.name,
    runMedals: 0,
    alert: 0,
    turns: 0,
    active: true
  };
}

function initAudio() {
  if (sound.ctx) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  sound.ctx = new AudioContext();
  sound.master = sound.ctx.createGain();
  sound.sfxGain = sound.ctx.createGain();
  sound.bgmGain = sound.ctx.createGain();

  sound.master.gain.value = sound.volume;
  sound.sfxGain.gain.value = 0.75;
  sound.bgmGain.gain.value = 0.18;

  sound.sfxGain.connect(sound.master);
  sound.bgmGain.connect(sound.master);
  sound.master.connect(sound.ctx.destination);
}

async function enableSound() {
  initAudio();
  if (!sound.ctx) return;
  if (sound.ctx.state === "suspended") await sound.ctx.resume();
  sound.enabled = true;
  $("soundToggle").textContent = "🔊 音ON";
  playSound("click");
}

function toggleSound() {
  if (!sound.enabled) {
    enableSound();
  } else {
    sound.enabled = false;
    stopBgm();
    $("soundToggle").textContent = "🔇 音OFF";
    $("bgmToggle").textContent = "🎵 BGM OFF";
  }
}

function setVolume(value) {
  sound.volume = Number(value) / 100;
  if (sound.master) sound.master.gain.value = sound.volume;
}

function playTone(freq, duration = 0.12, type = "sine", gain = 0.18, when = 0, destination = null) {
  if (!sound.enabled || !sound.ctx) return;
  const ctx = sound.ctx;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + when);
  amp.gain.setValueAtTime(0.0001, ctx.currentTime + when);
  amp.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + when + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + duration);

  osc.connect(amp);
  amp.connect(destination || sound.sfxGain);
  osc.start(ctx.currentTime + when);
  osc.stop(ctx.currentTime + when + duration + 0.03);
}

function playNoise(duration = 0.18, gain = 0.16, filterFreq = 900) {
  if (!sound.enabled || !sound.ctx) return;
  const ctx = sound.ctx;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }

  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();

  filter.type = "bandpass";
  filter.frequency.value = filterFreq;
  filter.Q.value = 1.2;
  amp.gain.value = gain;

  src.buffer = buffer;
  src.connect(filter);
  filter.connect(amp);
  amp.connect(sound.sfxGain);
  src.start();
}

function playSound(name) {
  if (!sound.enabled) return;

  if (name === "click") {
    playTone(740, 0.055, "square", 0.08);
    playTone(980, 0.045, "sine", 0.05, 0.045);
  }

  if (name === "coin") {
    playTone(1046, 0.07, "triangle", 0.11);
    playTone(1318, 0.08, "triangle", 0.10, 0.055);
    playTone(1567, 0.09, "triangle", 0.08, 0.11);
  }

  if (name === "bonus") {
    [880, 1174, 1396, 1760].forEach((f, i) => playTone(f, 0.09, "triangle", 0.11, i * 0.07));
  }

  if (name === "alert") {
    playTone(220, 0.18, "sawtooth", 0.13);
    playTone(180, 0.2, "sawtooth", 0.11, 0.16);
  }

  if (name === "danger") {
    playTone(140, 0.16, "square", 0.16);
    playTone(120, 0.16, "square", 0.16, 0.18);
    playNoise(0.25, 0.08, 420);
  }

  if (name === "success") {
    [523, 659, 784, 1046].forEach((f, i) => playTone(f, 0.12, "triangle", 0.12, i * 0.08));
  }

  if (name === "fail") {
    playTone(260, 0.22, "sawtooth", 0.13);
    playTone(180, 0.32, "sawtooth", 0.13, 0.18);
    playNoise(0.35, 0.10, 260);
  }

  if (name === "upgrade") {
    [440, 660, 880, 1320].forEach((f, i) => playTone(f, 0.10, "sine", 0.10, i * 0.06));
  }

  if (name === "skill") {
    playTone(620, 0.15, "sine", 0.10);
    playTone(420, 0.22, "triangle", 0.10, 0.08);
    playNoise(0.18, 0.05, 1200);
  }
}

function toggleBgm() {
  if (!sound.enabled) {
    enableSound().then(() => startBgm());
    return;
  }
  if (sound.bgmEnabled) {
    stopBgm();
  } else {
    startBgm();
  }
}

function startBgm() {
  if (!sound.enabled || !sound.ctx) return;
  sound.bgmEnabled = true;
  $("bgmToggle").textContent = "🎵 BGM ON";
  if (sound.bgmTimer) clearInterval(sound.bgmTimer);
  sound.bgmStep = 0;
  playBgmStep();
  sound.bgmTimer = setInterval(playBgmStep, 250);
}

function stopBgm() {
  sound.bgmEnabled = false;
  $("bgmToggle").textContent = "🎵 BGM OFF";
  if (sound.bgmTimer) {
    clearInterval(sound.bgmTimer);
    sound.bgmTimer = null;
  }
}

function playBgmStep() {
  if (!sound.bgmEnabled || !sound.ctx || !sound.enabled) return;

  const bass = [110, 110, 146.83, 110, 164.81, 146.83, 98, 110];
  const lead = [440, 0, 523.25, 0, 587.33, 0, 493.88, 0, 659.25, 0, 587.33, 0, 523.25, 0, 440, 0];
  const step = sound.bgmStep % 16;

  if (step % 2 === 0) playTone(bass[(step / 2) % bass.length], 0.18, "sawtooth", 0.055, 0, sound.bgmGain);
  if (lead[step] > 0) playTone(lead[step], 0.10, "triangle", 0.035, 0, sound.bgmGain);

  if (step === 3 || step === 11) playNoise(0.035, 0.018, 2600);

  sound.bgmStep += 1;
}

function saveGame(silent = false) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    totalMedals: state.totalMedals,
    stats: state.stats
  }));
  if (!silent) {
    popText("SAVED");
    playSound("success");
  }
}

function loadGame() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const loaded = JSON.parse(raw);
    if (typeof loaded.totalMedals === "number") state.totalMedals = loaded.totalMedals;
    if (loaded.stats) state.stats = { ...state.stats, ...loaded.stats };
  } catch (e) {
    console.warn("セーブデータの読み込みに失敗しました", e);
  }
}

function resetGame() {
  if (!confirm("セーブデータをリセットしますか？")) return;
  localStorage.removeItem(STORAGE_KEY);
  state.totalMedals = 3000;
  state.stats = { disguise: 5, hands: 5, escape: 5, luck: 5 };
  state.skillUsed = false;
  state.currentRun = null;
  renderAll();
  showScreen("home");
  popText("RESET", "danger");
  playSound("fail");
}

function showScreen(name) {
  document.querySelectorAll(".screen").forEach(screen => screen.classList.remove("active"));
  const target = {
    home: "screenHome",
    stage: "screenStage",
    play: "screenPlay",
    result: "screenResult",
    train: "screenTrain"
  }[name];

  if (target) $(target).classList.add("active");

  document.querySelectorAll(".bottom-nav button").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.nav === name);
  });

  renderAll();
}

function renderAll() {
  $("totalMedals").textContent = formatNum(state.totalMedals);
  renderStats();
  renderStages();
  renderTraining();
  renderRun();
}

function renderStats() {
  const home = $("statGridHome");
  home.innerHTML = "";
  for (const [key, info] of Object.entries(statInfo)) {
    const level = state.stats[key];
    const div = document.createElement("div");
    div.className = "stat";
    div.style.setProperty("--w", `${clamp(level * 7, 20, 100)}%`);
    div.innerHTML = `<span>${info.icon} ${info.label}</span><strong>${level}</strong>`;
    home.appendChild(div);
  }
}

function renderStages() {
  const list = $("stageList");
  list.innerHTML = "";

  stages.forEach(stage => {
    const locked = state.totalMedals < stage.unlock;
    const card = document.createElement("div");
    card.className = "stage-card";
    card.innerHTML = `
      <h3>${stage.icon} ${stage.name}</h3>
      <p>${stage.desc}</p>
      <div class="stage-meta">
        <div class="badge"><span>リスク</span><strong>${stage.risk}</strong></div>
        <div class="badge"><span>報酬</span><strong>${stage.reward}</strong></div>
        <div class="badge"><span>解放</span><strong>${stage.unlock ? formatNum(stage.unlock) + "枚" : "最初から"}</strong></div>
      </div>
      <button class="primary ${locked ? "" : "glow"}" ${locked ? "disabled" : ""}>${locked ? "メダル不足" : "潜入する"}</button>
    `;
    card.querySelector("button").addEventListener("click", () => {
      playSound("click");
      startRun(stage.id);
    });
    list.appendChild(card);
  });
}

function renderTraining() {
  const list = $("trainingList");
  list.innerHTML = "";

  for (const [key, info] of Object.entries(statInfo)) {
    const level = state.stats[key];
    const cost = trainingCost(level);
    const card = document.createElement("div");
    card.className = "train-card";
    card.innerHTML = `
      <div class="train-head">
        <div>
          <h3>${info.icon} ${info.label} Lv.${level}</h3>
          <p>${info.desc}</p>
        </div>
        <div class="train-cost">${formatNum(cost)}枚</div>
      </div>
      <button class="secondary" ${state.totalMedals < cost ? "disabled" : ""}>強化する</button>
    `;
    card.querySelector("button").addEventListener("click", () => trainStat(key));
    list.appendChild(card);
  }
}

function trainingCost(level) {
  return Math.floor(450 + level * level * 38);
}

function trainStat(key) {
  const cost = trainingCost(state.stats[key]);
  if (state.totalMedals < cost) return;

  state.totalMedals -= cost;
  state.stats[key] += 1;
  saveGame(true);
  popText(`${statInfo[key].label} UP!`);
  coinBurst(8);
  playSound("upgrade");
  renderAll();
}

function startRun(stageId) {
  const stage = stages.find(s => s.id === stageId);
  if (!stage) return;

  state.currentRun = defaultRun(stage);
  state.skillUsed = false;
  $("eventLog").textContent = `${stage.name}に潜入。\n警戒度を見ながら、続行か撤退を選んでください。`;
  $("machineCaption").textContent = "潜入開始。施設の様子を見ている……";
  randomizeReels(false);
  showScreen("play");
}

function renderRun() {
  const run = state.currentRun;
  if (!run) return;

  $("currentStageName").textContent = run.stageName;
  $("runMedals").textContent = formatNum(run.runMedals);
  $("alertText").textContent = `${Math.round(run.alert)}%`;
  $("alertBar").style.width = `${clamp(run.alert, 0, 100)}%`;

  const advice = $("riskAdvice");
  const chip = $("riskChip");

  chip.className = "risk-chip";
  if (run.alert < 35) {
    advice.textContent = "まだ低リスク。もう1回続行する価値はあります。";
    chip.textContent = "SAFE";
    chip.classList.add("safe");
  } else if (run.alert < 65) {
    advice.textContent = "ここから危険。撤退か、変装スキル使用を考えるラインです。";
    chip.textContent = "CAUTION";
    chip.classList.add("warn");
  } else {
    advice.textContent = "かなり危険。続行は強欲ムーブです。";
    chip.textContent = "DANGER";
    chip.classList.add("danger");
  }

  $("skillBtn").disabled = state.skillUsed || !run.active;
}

function continueRun() {
  const run = state.currentRun;
  if (!run || !run.active) return;

  playSound("click");

  const stage = stages.find(s => s.id === run.stageId);
  run.turns += 1;

  const handsBonus = 1 + (state.stats.hands - 5) * 0.035;
  const disguiseReduction = (state.stats.disguise - 5) * 0.45;

  let gain = Math.floor(rand(stage.minGain, stage.maxGain) * handsBonus);
  let alertGain = Math.max(3, rand(stage.minAlert, stage.maxAlert) - disguiseReduction);

  const luckRate = clamp(0.06 + state.stats.luck * 0.006, 0.06, 0.22);
  let bonusText = "";
  let bonus = false;

  if (Math.random() < luckRate) {
    const extra = Math.floor(gain * rand(35, 90) / 100);
    gain += extra;
    bonus = true;
    bonusText = `\n✨ ボーナス発生！ +${formatNum(extra)}枚`;
  }

  run.runMedals += gain;
  run.alert = clamp(run.alert + alertGain, 0, 100);

  randomizeReels(true);
  popText(`+${formatNum(gain)}`);
  coinBurst(12);
  playSound(bonus ? "bonus" : "coin");

  const caughtRate = run.alert >= 100 ? 1 : Math.max(0, (run.alert - 72) / 75);
  const caught = Math.random() < caughtRate;

  if (run.alert >= 65) {
    shakeScreen();
    playSound("alert");
  }

  if (caught) {
    setTimeout(caughtRun, 260);
    return;
  }

  const alertLine = run.alert >= 65 ? "\n🚨 警備AIの反応が強くなっています。" : "";
  $("machineCaption").textContent = run.alert >= 65 ? "警備AIがこちらを見ている……" : "まだ動ける。だが油断は禁物。";
  $("eventLog").textContent =
    `成功！ +${formatNum(gain)}枚${bonusText}\n警戒度が ${Math.round(alertGain)}% 上昇。\n現在の警戒度：${Math.round(run.alert)}%${alertLine}`;

  renderAll();
}

function useSkill() {
  const run = state.currentRun;
  if (!run || state.skillUsed) return;

  const reduction = rand(14, 24) + Math.floor(state.stats.disguise / 4);
  run.alert = clamp(run.alert - reduction, 0, 100);
  state.skillUsed = true;

  $("machineCaption").textContent = "変装成功。監視の目が少し逸れた。";
  $("eventLog").textContent =
    `🎭 変装スキル発動。\n警戒度を ${reduction}% 下げました。\nこの潜入中、スキルはもう使えません。`;

  popText("警戒度 DOWN");
  playSound("skill");
  renderAll();
}

function retreatRun() {
  const run = state.currentRun;
  if (!run || !run.active) return;

  run.active = false;
  state.totalMedals += run.runMedals;
  saveGame(true);
  coinBurst(20);
  playSound("success");

  showResult({
    success: true,
    stamp: "ESCAPE",
    title: "撤退成功",
    message: "欲張らずに帰還。獲得メダルを全て持ち帰りました。",
    medals: run.runMedals,
    eyebrow: "完全成功"
  });
}

function caughtRun() {
  const run = state.currentRun;
  if (!run || !run.active) return;

  run.active = false;
  shakeScreen();
  popText("発見された！", "danger");
  playSound("danger");

  const escapeRate = clamp(0.08 + state.stats.escape * 0.018, 0.08, 0.48);
  const escaped = Math.random() < escapeRate;

  setTimeout(() => {
    if (escaped) {
      const keepRate = rand(30, 55) / 100;
      const kept = Math.floor(run.runMedals * keepRate);
      state.totalMedals += kept;
      saveGame(true);
      playSound("success");
      showResult({
        success: false,
        stamp: "LUCKY",
        title: "逃走成功",
        message: "バレましたが、逃走力で一部メダルを持ち帰りました。",
        medals: kept,
        eyebrow: "ギリギリ生還"
      });
    } else {
      saveGame(true);
      playSound("fail");
      showResult({
        success: false,
        stamp: "BUSTED",
        title: "バレて没収",
        message: "警備AIに見つかりました。今回の獲得メダルは没収です。",
        medals: 0,
        eyebrow: "失敗"
      });
    }
  }, 420);
}

function giveUpRun() {
  const run = state.currentRun;
  if (!run) {
    showScreen("home");
    return;
  }
  if (confirm("中断すると今回のメダルは持ち帰れません。中断しますか？")) {
    state.currentRun = null;
    playSound("fail");
    showScreen("home");
  }
}

function showResult(result) {
  const card = $("resultCard");
  card.classList.toggle("success-result", result.success);
  card.classList.toggle("fail-result", !result.success);
  $("resultStamp").textContent = result.stamp;
  $("resultEyebrow").textContent = result.eyebrow;
  $("resultTitle").textContent = result.title;
  $("resultMessage").textContent = result.message;
  $("resultMedals").textContent = formatNum(result.medals);
  renderAll();
  showScreen("result");
}

function randomizeReels(animated = true) {
  const reels = document.querySelectorAll(".reel");
  reels.forEach((reel, index) => {
    reel.textContent = reelIcons[rand(0, reelIcons.length - 1)];
    if (animated) {
      reel.classList.remove("spin");
      void reel.offsetWidth;
      setTimeout(() => reel.classList.add("spin"), index * 55);
    }
  });
}

function popText(text, type = "") {
  const layer = $("fxLayer");
  const el = document.createElement("div");
  el.className = `float-text ${type}`;
  el.textContent = text;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 850);
}

function coinBurst(count = 10) {
  const layer = $("fxLayer");
  for (let i = 0; i < count; i++) {
    const coin = document.createElement("div");
    coin.className = "coin";
    coin.textContent = "🪙";
    coin.style.left = `${rand(34, 66)}%`;
    coin.style.top = `${rand(42, 58)}%`;
    coin.style.setProperty("--dx", `${rand(-130, 130)}px`);
    coin.style.setProperty("--dy", `${rand(-160, -40)}px`);
    layer.appendChild(coin);
    setTimeout(() => coin.remove(), 900);
  }
}

function shakeScreen() {
  const root = $("shakeRoot");
  root.classList.remove("shake");
  void root.offsetWidth;
  root.classList.add("shake");
  setTimeout(() => root.classList.remove("shake"), 320);
}

document.addEventListener("DOMContentLoaded", () => {
  loadGame();

  $("soundToggle").addEventListener("click", toggleSound);
  $("bgmToggle").addEventListener("click", toggleBgm);
  $("volumeSlider").addEventListener("input", e => setVolume(e.target.value));

  $("startBtn").addEventListener("click", () => {
    playSound("click");
    showScreen("stage");
  });
  $("trainFromHomeBtn").addEventListener("click", () => {
    playSound("click");
    showScreen("train");
  });
  $("continueBtn").addEventListener("click", continueRun);
  $("retreatBtn").addEventListener("click", retreatRun);
  $("skillBtn").addEventListener("click", useSkill);
  $("giveUpBtn").addEventListener("click", giveUpRun);
  $("saveBtn").addEventListener("click", () => saveGame(false));
  $("resetBtn").addEventListener("click", resetGame);

  document.querySelectorAll("[data-nav]").forEach(btn => {
    btn.addEventListener("click", () => {
      playSound("click");
      showScreen(btn.dataset.nav);
    });
  });

  renderAll();
  showScreen("home");
});
