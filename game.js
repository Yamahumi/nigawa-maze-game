(() => {
  "use strict";

  const ASSET_VER = "32";
  const ASSET_Q = "?v=" + ASSET_VER;
  const LIVES0 = 5;
  const PLAYER_SPEED = 5.1;
  const ENEMY_SPEED = { chase: 1.65, ambush: 1.57, random: 1.38, patrol: 1.49, fright: 1.05, eyes: 5.4, grace: 0.65 };
  const POWER_SECS = 11;
  const GRACE_SECS = 2.4;
  const BIKE_SECS = 40;
  const EAT_POINTS = [200, 400, 800, 1600];
  const LANDMARK_BONUS_DEFAULT = 500;

  const DIRS = {
    left: { x: -1, y: 0, name: "left" },
    right: { x: 1, y: 0, name: "right" },
    up: { x: 0, y: -1, name: "up" },
    down: { x: 0, y: 1, name: "down" },
  };
  const DIR_LIST = [DIRS.left, DIRS.right, DIRS.up, DIRS.down];

  const CLASSIC_ROWS = [
    "###################",
    "#........#........#",
    "#o##.###.#.###.##o#",
    "#.................#",
    "#.##.#.#####.#.##.#",
    "#....#...#...#....#",
    "####.###.#.###.####",
    "####.#.......#.####",
    "####.#.## ##.#.####",
    "     ..#HHH#..     ",
    "####.#.#####.#.####",
    "####.#.......#.####",
    "####.#.#####.#.####",
    "#........#........#",
    "#.##.###.#.###.##.#",
    "#o.#...........#.o#",
    "##.#.#.#####.#.#.##",
    "#....#...#...#....#",
    "#.######.#.######.#",
    "#.................#",
    "###################",
  ];

  const LANDMARK_DISPLAY = {
    station: "にがわえき",
    nursery: "ウエルほいくえん",
    mandai: "マンダイ",
    cocokara: "ココカラファイン",
    piano: "ピアノきょうしつ",
    racecourse: "はんしんけいばじょう",
    mcdonalds: "マクドナルド",
    bigboy: "ビッグボーイ",
    benten: "べんてんいけ",
    coop: "コープ",
    ohsho: "おおさかおうしょう",
    school: "にがわしょうがっこう",
    jhs: "たからづかちゅうがっこう",
    hoshi: "ホシのびょういん",
    laundry: "コインランドリー",
    dentist: "はいしゃ",
    swimming: "スイミングスクール",
    sushiro: "スシロー",
    home: "いえ",
    pannel: "パンネル",
    kumon: "くもん",
    lawson: "ローソン",
    kumano: "くまのじんじゃ",
  };

  const ENEMY_META = [
    { id: "chase", color: "#ff5a5a", scare: "#7ad0ff", corner: [1, 1] },
    { id: "ambush", color: "#59c7ff", scare: "#7ad0ff", corner: [0, 0] },
    { id: "random", color: "#7dff7a", scare: "#7ad0ff", corner: [0, 1] },
    { id: "patrol", color: "#e08cff", scare: "#7ad0ff", corner: [1, 0] },
  ];

  const el = {
    app: document.getElementById("app"),
    hud: document.getElementById("hud"),
    score: document.getElementById("score"),
    lives: document.getElementById("lives"),
    stageName: document.getElementById("stage-name"),
    message: document.getElementById("message"),
    canvas: document.getElementById("game"),
    overlay: document.getElementById("overlay"),
    titleScreen: document.getElementById("title-screen"),
    endScreen: document.getElementById("end-screen"),
    endTitle: document.getElementById("end-title"),
    endSub: document.getElementById("end-sub"),
    endScore: document.getElementById("end-score"),
    btnRetry: document.getElementById("btn-retry"),
    btnTitle: document.getElementById("btn-title"),
    dpad: document.getElementById("dpad"),
    fx: document.getElementById("landmark-fx"),
    fxCanvas: document.querySelector("#landmark-fx .fx-particles"),
    fxLabel: document.querySelector("#landmark-fx .fx-label"),
    caughtFx: document.getElementById("caught-fx"),
    caughtBurst: document.querySelector("#caught-fx .caught-burst"),
    caughtLabel: document.querySelector("#caught-fx .caught-label"),
    bikeHud: document.getElementById("bike-hud"),
    bikeBar: document.querySelector("#bike-hud .bike-bar"),
  };
  const ctx = el.canvas.getContext("2d", { alpha: false });

  let audioCtx = null;
  let nigawaData = null;
  let mode = "title"; // title | play | end
  let stageId = "classic";
  let level = null;
  let player = null;
  let enemies = [];
  let score = 0;
  let lives = LIVES0;
  let powerT = 0;
  let eatStreak = 0;
  let graceT = 0;
  let msgT = 0;
  let mouth = 0;
  let flash = 0;
  let lastTs = 0;
  let raf = 0;
  let wantDir = null;
  let camX = 0;
  let camY = 0;
  let viewW = 390;
  let viewH = 520;
  let tile = 18;
  let heldPads = new Set();
  let dying = false;
  let dieT = 0;
  let bikeT = 0;
  let bikeWheel = 0;

  function unlockAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
  }

  function beep(freq, dur, type, vol, delay) {
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime + (delay || 0);
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || "square";
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(vol || 0.07, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  const sfx = {
    start() { beep(523, 0.12, "square", 0.07, 0); beep(659, 0.12, "square", 0.07, 0.12); beep(784, 0.2, "square", 0.07, 0.24); },
    dot() { beep(420 + (score % 2) * 160, 0.05, "square", 0.04); },
    power() { beep(220, 0.15, "sawtooth", 0.06); beep(330, 0.18, "sawtooth", 0.06, 0.12); beep(440, 0.22, "square", 0.06, 0.26); },
    eat() { beep(523, 0.1, "square", 0.07); beep(659, 0.1, "square", 0.07, 0.1); beep(784, 0.16, "square", 0.07, 0.2); },
    bonus() { beep(660, 0.1, "triangle", 0.07); beep(880, 0.18, "triangle", 0.07, 0.1); },
    arrive() { beep(523, 0.08, "sine", 0.05); beep(784, 0.1, "sine", 0.05, 0.07); beep(1046, 0.16, "triangle", 0.06, 0.14); },
    hit() { beep(300, 0.16, "sawtooth", 0.07); beep(180, 0.28, "sawtooth", 0.07, 0.12); },
    clear() { beep(523, 0.12, "square", 0.07, 0); beep(659, 0.12, "square", 0.07, 0.12); beep(784, 0.12, "square", 0.07, 0.24); beep(1046, 0.3, "square", 0.07, 0.36); },
    over() { beep(392, 0.2, "sawtooth", 0.07); beep(311, 0.25, "sawtooth", 0.07, 0.2); beep(196, 0.45, "sawtooth", 0.07, 0.4); },
  };

  const FX_MS = 1500;
  const CAUGHT_SECS = 1.3;
  const FX_COOLDOWN_MS = 4000;
  const FX_COLORS = ["#ffe566", "#ff6b8a", "#7dffb3", "#59c7ff", "#ff9f4a", "#e08cff", "#fff8e8"];
  let occupyingLm = null;
  let horses = [];
  let inRacecourse = false;
  let horseImg = null;
  let horseImgReady = false;

  function loadHorseImage() {
    if (horseImg) return;
    const img = new Image();
    img.onload = () => {
      horseImg = img;
      horseImgReady = !!(img && img.width);
      if (typeof mode !== "undefined" && mode) draw();
    };
    img.onerror = () => { horseImgReady = false; };
    img.src = "horse.png" + ASSET_Q;
  }
  loadHorseImage();
  let creature = null;
  let creatureFormT = 0;
  let creatureFormTouching = false;
  let creatureOrigins = [];
  let creatureOriginSet = new Set();
  let train = null;
  let creatureImg = null;
  let creatureImgReady = false;

  function loadCreatureImage() {
    if (creatureImg) return;
    const img = new Image();
    img.onload = () => {
      creatureImg = img;
      creatureImgReady = !!(img && img.width);
      if (typeof mode !== "undefined" && mode) draw();
    };
    img.onerror = () => { creatureImgReady = false; };
    img.src = "creature.png" + ASSET_Q;
  }
  loadCreatureImage();
  let lmFxAt = new Map();
  let fxAnim = 0;
  let fxHideTimer = 0;
  let fxParts = [];
  let fxStart = 0;
  let fxDraw = null;
  let fxLastTick = 0;
  let fxActiveUntil = 0;

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function landmarkNameLines(name) {
    if (name === "たからづかちゅうがっこう") return ["たからづか", "ちゅうがっこう"];
    if (name === "ココカラファイン") return ["ココカラ", "ファイン"];
    if (name === "ピアノきょうしつ") return ["ピアノ", "きょうしつ"];
    if (name === "スイミングスクール") return ["スイミング", "スクール"];
    return [name];
  }

  function hideLandmarkFx() {
    if (fxHideTimer) { clearTimeout(fxHideTimer); fxHideTimer = 0; }
    if (fxAnim) { cancelAnimationFrame(fxAnim); fxAnim = 0; }
    if (el.fx) el.fx.classList.remove("active");
    if (el.fxCanvas) {
      const c = el.fxCanvas.getContext("2d");
      if (c) c.clearRect(0, 0, el.fxCanvas.width, el.fxCanvas.height);
    }
    fxParts = [];
    fxDraw = null;
    fxActiveUntil = 0;
  }

  function sizeFxCanvas() {
    const c = el.fxCanvas;
    if (!c) return null;
    const vv = window.visualViewport;
    const w = Math.max(1, Math.floor(vv ? vv.width : window.innerWidth));
    const h = Math.max(1, Math.floor(vv ? vv.height : window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
      c.style.width = w + "px";
      c.style.height = h + "px";
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
    }
    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxDraw = { ctx: ctx, w: w, h: h };
    return fxDraw;
  }

  function drawFxStar(ctx, s) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * Math.PI * 0.8;
      const b = a + Math.PI * 0.4;
      const r = s, r2 = s * 0.4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(b) * r2, Math.sin(b) * r2);
    }
    ctx.closePath();
    ctx.fill();
  }

  function tickFxParticles(now) {
    if (!fxDraw) {
      fxAnim = 0;
      return;
    }
    const dt = Math.min(0.05, (now - fxLastTick) / 1000);
    fxLastTick = now;
    const t = (now - fxStart) / FX_MS;
    const ctx = fxDraw.ctx, w = fxDraw.w, h = fxDraw.h;
    ctx.clearRect(0, 0, w, h);
    const fade = t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35);
    for (const p of fxParts) {
      p.vy += 520 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.kind === "star") drawFxStar(ctx, p.size);
      else ctx.fillRect(-p.size * 0.55, -p.size * 0.22, p.size, p.size * 0.44);
      ctx.restore();
    }
    if (t < 1 && el.fx && el.fx.classList.contains("active")) {
      fxAnim = requestAnimationFrame(tickFxParticles);
    } else {
      ctx.clearRect(0, 0, w, h);
      fxAnim = 0;
    }
  }

  function startFxParticles() {
    if (prefersReducedMotion() || !el.fxCanvas) return;
    const sz = sizeFxCanvas();
    if (!sz) return;
    const w = sz.w, h = sz.h;
    const n = 32;
    fxParts = [];
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
      const spd = 150 + Math.random() * 240;
      fxParts.push({
        x: w * 0.5,
        y: h * 0.46,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 8,
        size: 7 + Math.random() * 8,
        color: FX_COLORS[i % FX_COLORS.length],
        kind: i % 3 === 0 ? "star" : "confetti",
      });
    }
    fxStart = performance.now();
    fxLastTick = fxStart;
    if (fxAnim) cancelAnimationFrame(fxAnim);
    fxAnim = requestAnimationFrame(tickFxParticles);
  }

  function playLandmarkFx(lm) {
    if (!el.fx || !el.fxLabel || !lm) return;
    const lines = landmarkNameLines(lm.name || "");
    el.fxLabel.replaceChildren();
    for (const s of lines) {
      const span = document.createElement("span");
      span.textContent = s;
      el.fxLabel.appendChild(span);
    }
    el.fx.classList.remove("active");
    void el.fx.offsetWidth;
    el.fx.classList.add("active");
    if (fxAnim) { cancelAnimationFrame(fxAnim); fxAnim = 0; }
    if (prefersReducedMotion()) {
      if (el.fxCanvas) {
        const c = el.fxCanvas.getContext("2d");
        if (c) c.clearRect(0, 0, el.fxCanvas.width, el.fxCanvas.height);
      }
    } else {
      startFxParticles();
    }
    sfx.arrive();
    fxActiveUntil = performance.now() + FX_MS;
    if (fxHideTimer) clearTimeout(fxHideTimer);
    fxHideTimer = setTimeout(() => {
      hideLandmarkFx();
    }, FX_MS + 40);
  }

  function resetLandmarkFxState() {
    hideLandmarkFx();
    occupyingLm = null;
    lmFxAt = new Map();
    if (level && player && level.landmarks) {
      const tx = Math.round(player.x), ty = Math.round(player.y);
      for (const lm of level.landmarks) {
        if (lm.x === tx && lm.y === ty) {
          occupyingLm = lm.id;
          break;
        }
      }
    }
  }

  function currentPlayerSpeed() {
    return bikeT > 0 ? PLAYER_SPEED * 2 : PLAYER_SPEED;
  }

  function bikePercent() {
    if (bikeT <= 0) return 0;
    const raw = (bikeT / BIKE_SECS) * 100;
    // Treat a hair over 20% as 20% so float error at the 32s boundary does not jump to 30%.
    if (raw <= 20 + 1e-6) return Math.max(1, Math.ceil(Math.min(20, raw)));
    return Math.min(100, Math.ceil(raw / 10) * 10);
  }

  function updateBikeHud() {
    if (!el.bikeHud) return;
    if (bikeT > 0) {
      el.bikeHud.hidden = false;
      if (el.bikeBar) el.bikeBar.style.setProperty("--bike-t", String(Math.max(0, Math.min(1, bikeT / BIKE_SECS))));
    } else {
      el.bikeHud.hidden = true;
    }
  }

  function endBike() {
    bikeT = 0;
    if (powerT <= 0 && bikeT <= 0) eatStreak = 0;
    updateBikeHud();
  }

  function startBike() {
    bikeT = BIKE_SECS;
    bikeWheel = 0;
    showMsg("じてんしゃに のった！", 1.6);
    updateBikeHud();
    // パワーと おなじで、てきは むきを かえて にげはじめる
    if (enemies) {
      for (const e of enemies) {
        if (!e.eaten) e.dir = opposite(e.dir) || e.dir;
      }
    }
  }

  function tickBike(dt) {
    if (bikeT <= 0) return;
    const moving = !!(player && player.dir);
    bikeWheel += dt * (moving ? currentPlayerSpeed() : 1.2) * 2.4;
    bikeT -= dt;
    if (bikeT <= 0) {
      endBike();
    } else {
      updateBikeHud();
    }
  }

  function checkLandmarkArrival() {
    if (mode !== "play" || !level || !player || !level.landmarks) return;
    const tx = Math.round(player.x), ty = Math.round(player.y);
    let here = null;
    for (const lm of level.landmarks) {
      if (lm.x === tx && lm.y === ty) { here = lm; break; }
    }
    if (!here) {
      occupyingLm = null;
      return;
    }
    if (occupyingLm === here.id) return;
    occupyingLm = here.id;
    if (here.id === "home") startBike();
    const now = performance.now();
    const last = lmFxAt.get(here.id);
    if (last != null && now - last < FX_COOLDOWN_MS) return;
    lmFxAt.set(here.id, now);
    playLandmarkFx(here);
  }

  let caughtHideTimer = 0;
  let caughtShakeTimer = 0;
  let caughtActiveUntil = 0;

  function hideCaughtFx() {
    if (caughtHideTimer) { clearTimeout(caughtHideTimer); caughtHideTimer = 0; }
    if (caughtShakeTimer) { clearTimeout(caughtShakeTimer); caughtShakeTimer = 0; }
    if (el.caughtFx) el.caughtFx.classList.remove("active");
    if (el.app) el.app.classList.remove("shaking");
    caughtActiveUntil = 0;
  }

  function viewportPosForWorld(x, y) {
    const s = worldToScreen(x, y);
    const r = el.canvas.getBoundingClientRect();
    const sx = r.left + s.x * (r.width / Math.max(1, viewW));
    const sy = r.top + s.y * (r.height / Math.max(1, viewH));
    const pad = 48;
    const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    return {
      x: Math.max(pad, Math.min(vw - pad, sx)),
      y: Math.max(pad, Math.min(vh - pad, sy)),
    };
  }

  function playCaughtFx(isOver) {
    if (!el.caughtFx || !el.caughtLabel) return;
    hideLandmarkFx();
    el.caughtLabel.textContent = isOver ? "またあそぼうね！" : "つかまっちゃった！";
    if (el.caughtBurst) {
      const pos = (player && level) ? viewportPosForWorld(player.x, player.y) : { x: window.innerWidth / 2, y: window.innerHeight * 0.46 };
      el.caughtBurst.style.left = pos.x + "px";
      el.caughtBurst.style.top = pos.y + "px";
      el.caughtBurst.querySelectorAll(".caught-star").forEach((n) => n.remove());
      if (!prefersReducedMotion()) {
        for (let i = 0; i < 7; i++) {
          const st = document.createElement("div");
          st.className = "caught-star";
          const ang = (Math.PI * 2 * i) / 7 + 0.2;
          const dist = 36 + (i % 3) * 16;
          st.style.setProperty("--dx", Math.cos(ang) * dist + "px");
          st.style.setProperty("--dy", Math.sin(ang) * dist + "px");
          st.style.setProperty("--rot", (i * 40) + "deg");
          st.style.animationDelay = (i * 0.02) + "s";
          el.caughtBurst.appendChild(st);
        }
      }
    }
    el.caughtFx.classList.remove("active");
    if (el.app) el.app.classList.remove("shaking");
    void el.caughtFx.offsetWidth;
    el.caughtFx.classList.add("active");
    if (!prefersReducedMotion() && el.app) {
      el.app.classList.add("shaking");
      if (caughtShakeTimer) clearTimeout(caughtShakeTimer);
      caughtShakeTimer = setTimeout(() => {
        if (el.app) el.app.classList.remove("shaking");
        caughtShakeTimer = 0;
      }, 420);
    }
    caughtActiveUntil = performance.now() + CAUGHT_SECS * 1000;
    if (caughtHideTimer) clearTimeout(caughtHideTimer);
    caughtHideTimer = setTimeout(() => {
      hideCaughtFx();
    }, CAUGHT_SECS * 1000 + 40);
  }

  function beginCaught() {
    if (dying || mode !== "play") return false;
    dying = true;
    dieT = CAUGHT_SECS;
    clearCreatureForm();
    if (train && train.riding) endRide();
    sfx.hit();
    showMsg("いてて！", 1.1);
    playCaughtFx(lives <= 1);
    return true;
  }

  function opposite(d) {
    if (!d) return null;
    return DIR_LIST.find((x) => x.x === -d.x && x.y === -d.y) || null;
  }

  function wrapTile(level, x, y) {
    let tx = x, ty = y;
    if (level.wrap) {
      if (tx < 0) tx += level.w;
      if (tx >= level.w) tx -= level.w;
    }
    return [tx, ty];
  }

  function cellAt(level, x, y) {
    const [tx, ty] = wrapTile(level, x, y);
    if (ty < 0 || ty >= level.h || tx < 0 || tx >= level.w) return "#";
    return level.cells[ty][tx];
  }

  function isWallFor(level, x, y, who) {
    const c = cellAt(level, x, y);
    if (c === "#") return true;
    if (c === "H") return who !== "enemy" && who !== "eyes";
    if (c === "-") return who === "player"; // ドアはこどもはとおれない
    const [tx, ty] = wrapTile(level, x, y);
    // けいばじょうの中と いりぐちは てき（めだまも）は はいれない
    if (level.noEnemy && who !== "player" && level.noEnemy.has(tx + "," + ty)) return true;
    if (level.safe && who !== "player" && who !== "eyes") {
      if (level.safe.has(tx + "," + ty)) return true;
    }
    return false;
  }

  function inNoEnemy(x, y) {
    if (!level || !level.noEnemy) return false;
    const [tx, ty] = wrapTile(level, Math.round(x), Math.round(y));
    return level.noEnemy.has(tx + "," + ty);
  }

  function checkRacecourseEnter() {
    if (mode !== "play" || !player) return;
    const inside = inNoEnemy(player.x, player.y);
    if (inside && !inRacecourse) {
      showMsg("ここは あんぜん！ てきは こないよ", 3.2);
    }
    inRacecourse = inside;
  }

  function applyRacecourseInterior(level) {
    level.noEnemy = new Set();
    level.racecourseGate = null;
    if (!level.areaFillCells || !level.areaFillCells.size) return;
    const GATE = { x: 42, y: 34 };
    // (48,34) はけいばじょうに つっこんだ いきどまりの みち。
    // ふさいで、ひだりしたの いりぐちだけから なかへ つづくようにする。
    const SEAL = { x: 48, y: 34 };
    const fill = level.areaFillCells;
    const isFill = (x, y) => fill.has(x + "," + y);
    const inb = (x, y) => x >= 0 && y >= 0 && x < level.w && y < level.h;
    const isOutsideRoad = (x, y) => inb(x, y) && !isFill(x, y) && level.cells[y][x] !== "#";

    if (inb(SEAL.x, SEAL.y) && isOutsideRoad(SEAL.x, SEAL.y)) {
      level.cells[SEAL.y][SEAL.x] = "#";
      level.dots.delete(SEAL.x + "," + SEAL.y);
      level.power.delete(SEAL.x + "," + SEAL.y);
    }

    const roadTouch = new Set();
    for (const key of fill.keys()) {
      const p = key.split(",");
      const x = +p[0], y = +p[1];
      for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (isOutsideRoad(x + d[0], y + d[1])) { roadTouch.add(key); break; }
      }
    }

    const carve = new Set();
    function addCarve(x, y) {
      const k = x + "," + y;
      if (!inb(x, y)) return false;
      if (x === GATE.x && y === GATE.y) {
        if (isFill(x, y)) { carve.add(k); return true; }
        return false;
      }
      if (!isFill(x, y)) return false;
      if (roadTouch.has(k)) return false;
      carve.add(k);
      return true;
    }

    // いりぐちと、そとのみちに ふれない なかのマスを ひろくあける
    addCarve(GATE.x, GATE.y);
    for (const key of fill.keys()) {
      const p = key.split(",");
      addCarve(+p[0], +p[1]);
    }

    const noEnemy = new Set();
    for (const k of carve) {
      const p = k.split(",");
      const x = +p[0], y = +p[1];
      level.cells[y][x] = " ";
      noEnemy.add(k);
      if ((x + y) % 3 === 0 && !level.power.has(k)) level.dots.add(k);
    }

    // いりぐちいがい、そとの みちに つながる あながないか
    for (const k of noEnemy) {
      const p = k.split(",");
      const x = +p[0], y = +p[1];
      if (x === GATE.x && y === GATE.y) continue;
      for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + d[0], ny = y + d[1];
        if (isOutsideRoad(nx, ny)) {
          console.warn("racecourse extra opening at", nx, ny, "from", x, y);
        }
      }
    }

    level.noEnemy = noEnemy;
    level.racecourseGate = GATE;
  }

  function buildClassic() {
    const rows = CLASSIC_ROWS;
    const h = rows.length, w = rows[0].length;
    if (rows.some((r) => r.length !== w)) throw new Error("classic map width");
    const cells = rows.map((r) => r.split(""));
    const dots = new Set();
    const power = new Set();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = cells[y][x];
        if (c === ".") dots.add(x + "," + y);
        if (c === "o") power.add(x + "," + y);
      }
    }
    const start = { x: 9, y: 15 };
    const house = [
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 10, y: 9 },
      { x: 9, y: 8 },
    ];
    return {
      id: "classic",
      name: "クラシックステージ",
      w, h, cells, dots, power,
      start,
      enemyStarts: house,
      wrap: true,
      house,
      landmarks: [],
      safe: new Set(),
      noEnemy: new Set(),
      fitAll: true,
      attrib: false,
    };
  }

  function buildNigawa(data) {
    const w = data.width, h = data.height;
    const cells = data.grid.map((row) => row.split("").map((c) => (c === "#" ? "#" : " ")));
    const dots = new Set(data.dots.map(([x, y]) => x + "," + y));
    const power = new Set(data.powerPellets.map(([x, y]) => x + "," + y));
    const landmarks = data.landmarks.map((lm) => ({
      id: lm.id,
      name: LANDMARK_DISPLAY[lm.id] || lm.name,
      x: lm.cell[0],
      y: lm.cell[1],
      kind: lm.kind,
      role: lm.role,
      bonus: lm.bonus || LANDMARK_BONUS_DEFAULT,
      visited: false,
      lat: lm.lat,
      lon: lm.lon,
    }));
    const safe = new Set();
    for (const lm of landmarks) {
      if (lm.role === "safe" || lm.role === "start_safe") safe.add(lm.x + "," + lm.y);
      cells[lm.y][lm.x] = " ";
    }
    const areaFillCells = new Map();
    for (const fill of (data.areaFills || [])) {
      for (const run of fill.runs) {
        const y = run[0], x0 = run[1], x1 = run[2];
        for (let x = x0; x <= x1; x++) areaFillCells.set(x + "," + y, fill);
      }
    }
    const level = {
      id: "nigawa",
      name: "にがわステージ",
      w, h, cells, dots, power,
      start: { x: data.playerStart[0], y: data.playerStart[1] },
      enemyStarts: data.enemyStarts.map(([x, y]) => ({ x, y })),
      wrap: false,
      house: [],
      landmarks,
      safe,
      areaFillCells,
      areaLabels: data.areaLabels || [],
      noEnemy: new Set(),
      racecourseGate: null,
      fitAll: false,
      attrib: true,
    };
    applyRacecourseInterior(level);
    return level;
  }

  function connectedOk(level, start) {
    const seen = new Set();
    const q = [[start.x, start.y]];
    seen.add(start.x + "," + start.y);
    while (q.length) {
      const [x, y] = q.pop();
      for (const d of DIR_LIST) {
        let nx = x + d.x, ny = y + d.y;
        if (level.wrap) {
          if (nx < 0) nx += level.w;
          if (nx >= level.w) nx -= level.w;
        }
        const k = nx + "," + ny;
        if (seen.has(k)) continue;
        const c = cellAt(level, nx, ny);
        if (c === "#" || c === "H" || c === "-") continue;
        seen.add(k);
        q.push([nx, ny]);
      }
    }
    for (const k of level.dots) if (!seen.has(k)) return false;
    for (const k of level.power) if (!seen.has(k)) return false;
    return seen.size > 0;
  }

  function resetActors() {
    player = {
      x: level.start.x,
      y: level.start.y,
      dir: null,
      face: DIRS.right,
      stuck: false,
    };
    wantDir = null;
    enemies = ENEMY_META.map((meta, i) => {
      const spawn = level.enemyStarts[i] || level.enemyStarts[0] || level.start;
      const corner = {
        x: meta.corner[0] ? level.w - 2 : 1,
        y: meta.corner[1] ? level.h - 2 : 1,
      };
      return {
        id: meta.id,
        color: meta.color,
        x: spawn.x,
        y: spawn.y,
        dir: DIRS.up,
        home: { x: spawn.x, y: spawn.y },
        corner,
        mode: "scatter",
        eaten: false,
        passedThisTile: false,
      };
    });
    powerT = 0;
    eatStreak = 0;
    graceT = GRACE_SECS;
    dying = false;
    dieT = 0;
    inRacecourse = false;
    if (train) { train.riding = false; train.cooldown = 0; train.ignore = null; }
    endBike();
    clearCreatureForm();
    camX = player.x;
    camY = player.y;
  }

  function showMsg(text, t) {
    el.message.textContent = text || "";
    msgT = t || 0;
  }

  function updateHud() {
    el.score.textContent = String(score);
    el.lives.innerHTML = "<span>♥</span>".repeat(Math.max(0, lives));
    el.stageName.textContent = level ? level.name : "";
  }

  function setUI(which) {
    mode = which;
    if (which === "title") {
      el.hud.hidden = true;
      el.dpad.hidden = true;
      el.overlay.hidden = false;
      el.overlay.classList.remove("play");
      el.titleScreen.hidden = false;
      el.endScreen.hidden = true;
    } else if (which === "play") {
      el.hud.hidden = false;
      el.dpad.hidden = false;
      el.overlay.hidden = false;
      el.overlay.classList.add("play");
      el.titleScreen.hidden = true;
      el.endScreen.hidden = true;
    } else if (which === "end") {
      el.hud.hidden = false;
      el.dpad.hidden = false;
      el.overlay.hidden = false;
      el.overlay.classList.remove("play");
      el.titleScreen.hidden = true;
      el.endScreen.hidden = false;
    }
    if (which !== "play") { hideLandmarkFx(); hideCaughtFx(); endBike(); }
    layout();
  }

  function startStage(id) {
    stageId = id;
    score = 0;
    lives = LIVES0;
    level = id === "nigawa" ? buildNigawa(nigawaData) : buildClassic();
    if (!connectedOk(level, level.start)) console.warn("maze connectivity warning");
    resetActors();
    if (level.landmarks) {
      for (const lm of level.landmarks) {
        if (lm.role === "start_safe" && lm.x === level.start.x && lm.y === level.start.y) {
          lm.visited = true; // スタート地点ははじめからいるのでボーナスは出さない
        }
      }
    }
    initHorses();
    initCreature();
    initTrain();
    resetLandmarkFxState();
    hideCaughtFx();
    endBike();
    showMsg("スタート！", 1.4);
    updateHud();
    setUI("play");
    layout();
    sfx.start();
    lastTs = 0;
    if (!raf) raf = requestAnimationFrame(frame);
    requestAnimationFrame(() => { layout(); draw(); });
  }

  function endGame(won) {
    setUI("end");
    if (won) {
      el.endTitle.textContent = "やったね！";
      el.endSub.textContent = "エサを ぜんぶ たべたよ";
      sfx.clear();
    } else {
      el.endTitle.textContent = "ゲームオーバー";
      el.endSub.textContent = "また あそぼう";
      sfx.over();
    }
    el.endScore.textContent = String(score);
  }

  function nearCenter(a, eps) {
    const e = eps == null ? 0.18 : eps;
    return Math.abs(a.x - Math.round(a.x)) < e && Math.abs(a.y - Math.round(a.y)) < e;
  }

  function snapCenter(a) {
    a.x = Math.round(a.x);
    a.y = Math.round(a.y);
  }

  function openAhead(a, dir, who) {
    const tx = Math.round(a.x) + dir.x;
    const ty = Math.round(a.y) + dir.y;
    return !isWallFor(level, tx, ty, who);
  }

  function moveActor(a, dir, speed, dt, who) {
    if (!dir) return;
    // wrap for tunnels
    if (level.wrap) {
      if (a.x < -0.5) a.x += level.w;
      if (a.x >= level.w - 0.5) a.x -= level.w;
    }
    const cx = Math.round(a.x), cy = Math.round(a.y);
    const nx = a.x + dir.x * speed * dt;
    const ny = a.y + dir.y * speed * dt;
    const crossed =
      (dir.x !== 0 && (Math.sign(a.x - cx) !== Math.sign(nx - cx) || Math.abs(a.x - cx) < 1e-6)) ||
      (dir.y !== 0 && (Math.sign(a.y - cy) !== Math.sign(ny - cy) || Math.abs(a.y - cy) < 1e-6));
    const nextWall = isWallFor(level, cx + dir.x, cy + dir.y, who);
    if (nextWall && crossed) {
      a.x = cx;
      a.y = cy;
      return "blocked";
    }
    a.x = nx;
    a.y = ny;
    return "moved";
  }

  function settleToCenter(dt) {
    const speed = currentPlayerSpeed();
    if (nearCenter(player, 0.15)) {
      snapCenter(player);
      player.dir = null;
      return;
    }
    if (!player.dir) {
      const cx = Math.round(player.x), cy = Math.round(player.y);
      const dx = cx - player.x, dy = cy - player.y;
      const dist = Math.hypot(dx, dy) || 1;
      const step = Math.min(dist, speed * dt);
      player.x += (dx / dist) * step;
      player.y += (dy / dist) * step;
      if (nearCenter(player, 0.15)) {
        snapCenter(player);
        player.dir = null;
      }
      return;
    }
    const r = moveActor(player, player.dir, speed, dt, "player");
    if (r === "blocked" || nearCenter(player, 0.15)) {
      snapCenter(player);
      player.dir = null;
    }
  }

  // おしたほうこうにだけすすむ（こどものそうさ：ちがうほうこうへすべらない）
  // 直進中はマス中心にスナップし直さない（毎フレーム引き戻されて動けなくなるのを防ぐ）
  function updatePlayer(dt) {
    if (dying) return;
    if (train && train.riding) {
      // でんしゃに のっている間は、のりものが はこぶ（とちゅうの エサは とれる）
      collectAtPlayer();
      return;
    }
    const speed = currentPlayerSpeed();
    const maxStep = 0.3;
    let left = dt;
    while (left > 1e-8) {
      const slice = Math.min(left, maxStep / Math.max(speed, 0.01));
      updatePlayerSlice(slice, speed);
      // じてんしゃは はやいので、うごく途中でも あたったか みる
      collide();
      if (dying) return;
      left -= slice;
    }
  }

  function updatePlayerSlice(dt, speed) {
    if (wantDir) player.face = wantDir;

    // reverse immediately when the opposite way is requested
    if (wantDir && player.dir && wantDir.x === -player.dir.x && wantDir.y === -player.dir.y) {
      player.dir = wantDir;
      player.face = wantDir;
    }

    const goingWanted = !!(wantDir && player.dir && player.dir.x === wantDir.x && player.dir.y === wantDir.y);

    if (!wantDir) {
      settleToCenter(dt);
    } else if (goingWanted) {
      const r = moveActor(player, player.dir, speed, dt, "player");
      if (r === "blocked") {
        snapCenter(player);
        player.dir = null;
      }
    } else if (nearCenter(player, 0.2)) {
      snapCenter(player);
      if (openAhead(player, wantDir, "player")) {
        player.dir = wantDir;
        player.face = wantDir;
        const r = moveActor(player, player.dir, speed, dt, "player");
        if (r === "blocked") {
          snapCenter(player);
          player.dir = null;
        }
      } else {
        // 壁なら止まる。バッファは残し、空きができたらすぐ曲がる。
        // 別方向へ走り続けない（5歳児にわかりやすく）。
        player.dir = null;
        player.face = wantDir;
      }
    } else if (player.dir) {
      // 横方向キー：次のマス中心までだけ進み、そこで曲げるか止まる
      const r = moveActor(player, player.dir, speed, dt, "player");
      if (r === "blocked" || nearCenter(player, 0.2)) {
        snapCenter(player);
        if (openAhead(player, wantDir, "player")) {
          player.dir = wantDir;
          player.face = wantDir;
        } else {
          player.dir = null;
          player.face = wantDir;
        }
      }
    } else {
      settleToCenter(dt);
    }

    if (level.wrap) {
      if (player.x < -0.5) player.x += level.w;
      if (player.x >= level.w - 0.5) player.x -= level.w;
    }

    collectAtPlayer();
  }

  function collectAtPlayer() {
    const tx = Math.round(player.x), ty = Math.round(player.y);
    if (nearCenter(player, 0.35)) {
      const k = tx + "," + ty;
      if (level.dots.has(k)) {
        level.dots.delete(k);
        score += 10;
        sfx.dot();
        updateHud();
      }
      if (level.power.has(k)) {
        level.power.delete(k);
        powerT = POWER_SECS;
        eatStreak = 0;
        score += 50;
        showMsg("パワー！", 1.2);
        sfx.power();
        updateHud();
        for (const e of enemies) {
          if (!e.eaten) e.dir = opposite(e.dir) || e.dir;
        }
      }
      for (const lm of level.landmarks) {
        if (!lm.visited && lm.x === tx && lm.y === ty) {
          lm.visited = true;
          score += lm.bonus;
          showMsg("ボーナス！ " + lm.name, 1.8);
          sfx.bonus();
          updateHud();
        }
      }
      checkLandmarkArrival();
      checkRacecourseEnter();
      if (level.dots.size === 0 && level.power.size === 0) {
        endGame(true);
      }
    }
  }

  function validDirs(e, who, allowReverse) {
    const out = [];
    const cx = Math.round(e.x), cy = Math.round(e.y);
    for (const d of DIR_LIST) {
      if (!allowReverse && e.dir && d.x === -e.dir.x && d.y === -e.dir.y) continue;
      if (!isWallFor(level, cx + d.x, cy + d.y, who)) out.push(d);
    }
    if (!out.length) {
      for (const d of DIR_LIST) {
        if (!isWallFor(level, cx + d.x, cy + d.y, who)) out.push(d);
      }
    }
    return out;
  }

  function pickClosest(dirs, e, tx, ty) {
    let best = dirs[0], bestD = Infinity;
    const cx = Math.round(e.x), cy = Math.round(e.y);
    for (const d of dirs) {
      const dx = cx + d.x - tx;
      const dy = cy + d.y - ty;
      // prefer no wrap issues; classic tunnel is ok with raw
      let dist = dx * dx + dy * dy;
      if (level.wrap) {
        const dx2 = Math.min(Math.abs(dx), level.w - Math.abs(dx));
        dist = dx2 * dx2 + dy * dy;
      }
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  function targetFor(e) {
    const px = Math.round(player.x), py = Math.round(player.y);
    if (e.eaten) return e.home;
    if (frightActive()) {
      // にげる（パワーでも じてんしゃでも）
      return { x: e.corner.x, y: e.corner.y, flee: true };
    }
    // こどもがけいばじょうの中にいるときは、いりぐちによらず そとをあるく
    if (inNoEnemy(px, py)) {
      if (e.id === "random") return null;
      return e.corner;
    }
    if (graceT > 0 || e.mode === "scatter") return e.corner;
    if (e.id === "chase") return { x: px, y: py };
    if (e.id === "ambush") {
      const d = player.dir || DIRS.left;
      return { x: px + d.x * 3, y: py + d.y * 3 };
    }
    if (e.id === "random") return null;
    // patrol: ちかいと にげて、とおいと おいかける（やさしい）
    const dist = Math.abs(Math.round(e.x) - px) + Math.abs(Math.round(e.y) - py);
    if (dist < 7) return e.corner;
    return { x: px, y: py };
  }

  function isDeadEndCell(x, y, who) {
    let n = 0;
    for (const d of DIR_LIST) {
      if (!isWallFor(level, x + d.x, y + d.y, who)) n++;
    }
    return n <= 1;
  }

  function chooseEnemyDir(e, who) {
    let opts = validDirs(e, who, false);
    if (!opts.length) return;
    // 行き止まりにむかいこまない（往復で止まるのを防ぐ）
    const open = opts.filter((d) => !isDeadEndCell(Math.round(e.x) + d.x, Math.round(e.y) + d.y, who));
    if (open.length) opts = open;
    // ハウスの中にいるときはドア／そとへ出る
    const ecx = Math.round(e.x), ecy = Math.round(e.y);
    const here = cellAt(level, ecx, ecy);
    if (here === "H" || here === "-") {
      const door = opts.filter((d) => cellAt(level, ecx + d.x, ecy + d.y) === "-");
      const out = opts.filter((d) => {
        const c = cellAt(level, ecx + d.x, ecy + d.y);
        return c !== "H" && c !== "#" && c !== "-";
      });
      if (door.length) opts = door;
      else if (out.length) opts = out;
    }
    const tgt = targetFor(e);
    if (tgt && tgt.flee) {
      const px = Math.round(player.x), py = Math.round(player.y);
      let best = opts[0], bestD = -1;
      for (const d of opts) {
        const nx = e.x + d.x, ny = e.y + d.y;
        const dist = Math.abs(nx - px) + Math.abs(ny - py);
        if (dist > bestD) { bestD = dist; best = d; }
      }
      e.dir = best;
    } else if (e.id === "random" && !e.eaten && !frightActive()) {
      e.dir = opts[Math.floor(Math.random() * opts.length)] || e.dir;
    } else if (tgt) {
      e.dir = pickClosest(opts, e, tgt.x, tgt.y) || e.dir;
    } else {
      e.dir = opts[0] || e.dir;
    }
  }

  function updateEnemies(dt) {
    if (debugFreezeEnemies) return;
    const scatterCycle = !frightActive() && graceT <= 0 && (Math.floor((performance.now() / 1000) % 16) < 4);
    for (const e of enemies) {
      const who = e.eaten ? "eyes" : "enemy";
      const speed = e.eaten
        ? ENEMY_SPEED.eyes
        : frightActive()
          ? ENEMY_SPEED.fright
          : graceT > 0
            ? ENEMY_SPEED.grace
            : ENEMY_SPEED[e.id] || ENEMY_SPEED.chase;
      e.mode = scatterCycle ? "scatter" : "chase";

      // てきがマス中心に吸い戻されない：このマスで未決定のときだけ向きを選ぶ
      const cx = Math.round(e.x), cy = Math.round(e.y);
      if (nearCenter(e, 0.18) && !e.passedThisTile) {
        snapCenter(e);
        chooseEnemyDir(e, who);
        e.passedThisTile = true;
        e.decidedX = cx;
        e.decidedY = cy;
      }
      const r = moveActor(e, e.dir, speed, dt, who);
      if (r === "blocked") {
        snapCenter(e);
        e.passedThisTile = false;
        chooseEnemyDir(e, who);
        e.passedThisTile = true;
        e.decidedX = Math.round(e.x);
        e.decidedY = Math.round(e.y);
      } else if (!nearCenter(e, 0.2)) {
        e.passedThisTile = false;
      }
      if (level.wrap) {
        if (e.x < -0.5) e.x += level.w;
        if (e.x >= level.w - 0.5) e.x -= level.w;
      }
      if (e.eaten && nearCenter(e, 0.3) && Math.round(e.x) === e.home.x && Math.round(e.y) === e.home.y) {
        e.eaten = false;
      }
    }
  }

  function frightActive() {
    return powerT > 0 || bikeT > 0;
  }

  function eatEnemy(e) {
    if (!e || e.eaten) return 0;
    e.eaten = true;
    const pts = EAT_POINTS[Math.min(eatStreak, EAT_POINTS.length - 1)];
    eatStreak += 1;
    score += pts;
    showMsg("やった！ +" + pts, 1.1);
    sfx.eat();
    updateHud();
    return pts;
  }

  function collide() {
    if (debugInvincible || dying || mode !== "play") return;
    const hitR = 0.42; // すこし やさしめ
    for (const e of enemies) {
      if (e.eaten) continue;
      let dx = e.x - player.x, dy = e.y - player.y;
      if (level.wrap) {
        if (dx > level.w / 2) dx -= level.w;
        if (dx < -level.w / 2) dx += level.w;
      }
      if (dx * dx + dy * dy > hitR * hitR) continue;
      if (frightActive()) {
        // じてんしゃでも パワーでも、てきを たべて めだまに する
        eatEnemy(e);
      } else if (graceT <= 0) {
        beginCaught();
        break;
      }
    }
  }

  function afterDeath(dt) {
    dieT -= dt;
    if (dieT > 0) return;
    lives -= 1;
    updateHud();
    if (lives <= 0) {
      dying = false;
      endGame(false);
      return;
    }
    resetActors();
    showMsg("スタート！", 1.2);
  }

  function syncShell() {
    const vv = window.visualViewport;
    const w = vv ? vv.width : window.innerWidth;
    const h = vv ? vv.height : window.innerHeight;
    const landscape = w > h;
    document.documentElement.classList.toggle("landscape", landscape);
    if (el.app) el.app.classList.toggle("landscape", landscape);
  }

  function layout() {
    syncShell();
    const stage = document.getElementById("stage");
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    // ステージの中にキャンバスをぴったり置く。CSSで引き伸ばさない。
    viewW = Math.max(160, Math.floor(r.width));
    viewH = Math.max(160, Math.floor(r.height));
    el.canvas.style.width = viewW + "px";
    el.canvas.style.height = viewH + "px";
    el.canvas.width = Math.max(1, Math.floor(viewW * dpr));
    el.canvas.height = Math.max(1, Math.floor(viewH * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (level) {
      if (level.fitAll) {
        tile = Math.floor(Math.min(viewW / level.w, viewH / level.h));
        tile = Math.max(14, tile);
      } else if (document.documentElement.classList.contains("landscape")) {
        tile = Math.max(26, Math.min(36, Math.floor(Math.min(viewW / 13, viewH / 9))));
      } else {
        tile = Math.max(26, Math.min(36, Math.floor(Math.min(viewW / 11, viewH / 13))));
      }
    }
  }

  function drawWalls() {
    const left = Math.max(0, Math.floor(camX - 1));
    const right = Math.min(level.w - 1, Math.ceil(camX + viewW / tile + 1));
    const top = Math.max(0, Math.floor(camY - 1));
    const bot = Math.min(level.h - 1, Math.ceil(camY + viewH / tile + 1));
    const wallFill = level.id === "nigawa" ? "#24386c" : "#1a3a86";
    const wallEdge = level.id === "nigawa" ? "#6ea0ff" : "#5aa0ff";
    ctx.fillStyle = "#0a1430";
    ctx.fillRect(0, 0, viewW, viewH);

    const ox = -camX * tile, oy = -camY * tile;
    // walls (buildings / blocks) filled first
    for (let y = top; y <= bot; y++) {
      for (let x = left; x <= right; x++) {
        if (level.cells[y][x] !== "#") continue;
        const fill = level.areaFillCells && level.areaFillCells.get(x + "," + y);
        ctx.fillStyle = fill ? (fill.color || "#2b5d3a") : wallFill;
        ctx.fillRect(ox + x * tile, oy + y * tile, tile + 0.5, tile + 0.5);
      }
    }
    // floor / roads
    for (let y = top; y <= bot; y++) {
      for (let x = left; x <= right; x++) {
        const c = level.cells[y][x];
        if (c === "#") continue;
        const px = ox + x * tile, py = oy + y * tile;
        const inside = level.areaFillCells && level.areaFillCells.get(x + "," + y);
        if (inside) {
          // けいばじょうの なか（すなの トラック）
          ctx.fillStyle = (x + y) % 2 === 0 ? "#e2c48a" : "#d4b06e";
        } else {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#1a2f66" : "#162a5c";
        }
        ctx.fillRect(px, py, tile, tile);
      }
    }
    // bright edges where a wall meets a corridor, so paths are easy to see
    ctx.lineWidth = Math.max(2, tile * 0.12);
    ctx.lineCap = "round";
    for (let y = top; y <= bot; y++) {
      for (let x = left; x <= right; x++) {
        if (level.cells[y][x] !== "#") continue;
        const fill = level.areaFillCells && level.areaFillCells.get(x + "," + y);
        ctx.strokeStyle = fill ? (fill.edge || "#8fd4a0") : wallEdge;
        const px = ox + x * tile, py = oy + y * tile;
        const open = (tx, ty) => ty >= 0 && ty < level.h && tx >= 0 && tx < level.w && level.cells[ty][tx] !== "#";
        ctx.beginPath();
        if (open(x, y - 1)) { ctx.moveTo(px + 1, py); ctx.lineTo(px + tile - 1, py); }
        if (open(x, y + 1)) { ctx.moveTo(px + 1, py + tile); ctx.lineTo(px + tile - 1, py + tile); }
        if (open(x - 1, y)) { ctx.moveTo(px, py + 1); ctx.lineTo(px, py + tile - 1); }
        if (open(x + 1, y)) { ctx.moveTo(px + tile, py + 1); ctx.lineTo(px + tile, py + tile - 1); }
        ctx.stroke();
      }
    }
  }

  function drawRacecourseDecor() {
    if (!level || !level.racecourseGate) return;
    const ox = -camX * tile, oy = -camY * tile;
    const gx = level.racecourseGate.x, gy = level.racecourseGate.y;
    const px = ox + gx * tile, py = oy + gy * tile;
    if (px > -tile * 4 && py > -tile * 4 && px < viewW + tile * 4 && py < viewH + tile * 4) {
      // いりぐちの ぱいぷ（2ほん）
      const postW = Math.max(3, tile * 0.16);
      ctx.fillStyle = "#8b3a2a";
      ctx.fillRect(px + tile * 0.06, py + tile * 0.08, postW, tile * 0.84);
      ctx.fillRect(px + tile - postW - tile * 0.06, py + tile * 0.08, postW, tile * 0.84);
      ctx.fillStyle = "#d9a05c";
      ctx.fillRect(px + tile * 0.06, py + tile * 0.08, tile * 0.88, Math.max(3, tile * 0.12));
      const fontFamily = "'Hiragino Maru Gothic ProN', 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";
      const fs = Math.max(13, tile * 0.42);
      ctx.font = "bold " + fs + "px " + fontFamily;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = Math.max(4, tile * 0.12);
      ctx.strokeStyle = "rgba(8,20,12,0.85)";
      ctx.fillStyle = "#fff4c8";
      // いりぐちの文字は ゲートのすぐひだり（そとのみち）
      const lx = ox + (gx - 0.55) * tile;
      const ly = oy + (gy + 0.5) * tile;
      ctx.strokeText("いりぐち", lx, ly);
      ctx.fillText("いりぐち", lx, ly);
    }
  }

  function drawDots() {
    const ox = -camX * tile, oy = -camY * tile;
    const r = Math.max(2.2, tile * 0.12);
    ctx.fillStyle = "#ffe9a8";
    for (const k of level.dots) {
      const [xs, ys] = k.split(",");
      const x = +xs, y = +ys;
      const px = ox + (x + 0.5) * tile;
      const py = oy + (y + 0.5) * tile;
      if (px < -tile || py < -tile || px > viewW + tile || py > viewH + tile) continue;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const pr = Math.max(5, tile * 0.28) + Math.sin(flash * 6) * 1.4;
    ctx.fillStyle = "#fff4c8";
    for (const k of level.power) {
      const [xs, ys] = k.split(",");
      const x = +xs, y = +ys;
      const px = ox + (x + 0.5) * tile;
      const py = oy + (y + 0.5) * tile;
      if (px < -tile || py < -tile || px > viewW + tile || py > viewH + tile) continue;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd24a";
      ctx.beginPath();
      ctx.arc(px, py, pr * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff4c8";
    }
  }

  function drawLandmarks() {
    const ox = -camX * tile, oy = -camY * tile;
    for (const lm of level.landmarks) {
      if (lm.kind === "racecourse") continue; // 紫のリングとラベルは出さない。到着は いりぐち で判定
      const px = ox + (lm.x + 0.5) * tile;
      const py = oy + (lm.y + 0.5) * tile;
      if (px < -tile * 3 || py < -tile * 3 || px > viewW + tile * 3 || py > viewH + tile * 3) continue;
      const r = tile * 0.46;
      ctx.save();
      ctx.translate(px, py);
      if (lm.kind === "station") {
        ctx.fillStyle = lm.visited ? "#8fd0ff" : "#4aa4ff";
        ctx.beginPath();
        rounded(-r, -r * 0.7, r * 2, r * 1.4, 4);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "bold " + Math.max(9, tile * 0.42) + "px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("えき", 0, 0);
      } else if (lm.kind === "nursery") {
        ctx.fillStyle = lm.visited ? "#b8f0a8" : "#6adf6a";
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(r * 0.75, 0);
        ctx.lineTo(r * 0.75, r * 0.8);
        ctx.lineTo(-r * 0.75, r * 0.8);
        ctx.lineTo(-r * 0.75, 0);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fill();
      } else if (lm.kind === "racecourse") {
        ctx.fillStyle = lm.visited ? "#c8b4ff" : "#9b7dff";
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.95, r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.6, r * 0.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (lm.id === "mcdonalds") {
        ctx.fillStyle = lm.visited ? "#ffd36a" : "#ffb020";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#7a3a10";
        ctx.fillRect(-r * 0.55, -r * 0.1, r * 1.1, r * 0.35);
        ctx.beginPath();
        ctx.arc(0, -r * 0.05, r * 0.55, Math.PI, 0);
        ctx.fill();
      } else if (lm.kind === "pond") {
        ctx.fillStyle = lm.visited ? "#9de8ff" : "#3dc6ff";
        ctx.beginPath();
        ctx.ellipse(0, r * 0.1, r * 0.95, r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.beginPath();
        ctx.ellipse(-r * 0.2, -r * 0.05, r * 0.35, r * 0.18, -0.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.kind === "school") {
        ctx.fillStyle = lm.visited ? "#c9e6ff" : "#5aa0ff";
        ctx.beginPath();
        rounded(-r * 0.85, -r * 0.15, r * 1.7, r * 0.95, 3);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, -r * 0.1);
        ctx.lineTo(-r, -r * 0.1);
        ctx.closePath();
        ctx.fillStyle = lm.visited ? "#7ed0ff" : "#2f6ed6";
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(-r * 0.18, r * 0.15, r * 0.36, r * 0.55);
      } else if (lm.id === "bigboy") {
        // シンプルなハンバーガー（オリジナル）
        ctx.fillStyle = lm.visited ? "#ffd4a0" : "#e89040";
        ctx.beginPath();
        ctx.arc(0, -r * 0.22, r * 0.72, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = lm.visited ? "#c07038" : "#8a3a12";
        ctx.fillRect(-r * 0.72, -r * 0.12, r * 1.44, r * 0.28);
        ctx.fillStyle = lm.visited ? "#f0c070" : "#d4a04a";
        ctx.beginPath();
        ctx.ellipse(0, r * 0.32, r * 0.72, r * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.id === "ohsho") {
        ctx.fillStyle = lm.visited ? "#ffc9a0" : "#ff7a45";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.ellipse(0, r * 0.1, r * 0.5, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#b33a12";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, r * 0.05, r * 0.38, 0.15, Math.PI - 0.15);
        ctx.stroke();
      } else if (lm.kind === "hospital") {
        ctx.fillStyle = lm.visited ? "#b8f0d8" : "#3ecf8a";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(-r * 0.18, -r * 0.62, r * 0.36, r * 1.24);
        ctx.fillRect(-r * 0.62, -r * 0.18, r * 1.24, r * 0.36);
      } else if (lm.kind === "pool") {
        ctx.fillStyle = lm.visited ? "#b8e8ff" : "#2aa0d8";
        ctx.beginPath();
        rounded(-r * 0.9, -r * 0.45, r * 1.8, r * 1.15, 6);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.7, -r * 0.05);
        ctx.quadraticCurveTo(-r * 0.4, r * 0.18, -r * 0.1, -r * 0.05);
        ctx.quadraticCurveTo(r * 0.2, -r * 0.28, r * 0.5, -r * 0.05);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, r * 0.28);
        ctx.quadraticCurveTo(-r * 0.25, r * 0.48, r * 0.05, r * 0.28);
        ctx.quadraticCurveTo(r * 0.35, r * 0.08, r * 0.65, r * 0.28);
        ctx.stroke();
        ctx.fillStyle = "#ffd36a";
        ctx.beginPath();
        ctx.arc(-r * 0.15, -r * 0.55, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.kind === "dentist") {
        ctx.fillStyle = lm.visited ? "#d0f0ff" : "#4ec4e8";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.moveTo(-r * 0.4, -r * 0.35);
        ctx.quadraticCurveTo(-r * 0.55, r * 0.15, -r * 0.2, r * 0.55);
        ctx.lineTo(0, r * 0.15);
        ctx.lineTo(r * 0.2, r * 0.55);
        ctx.quadraticCurveTo(r * 0.55, r * 0.15, r * 0.4, -r * 0.35);
        ctx.quadraticCurveTo(0, -r * 0.55, -r * 0.4, -r * 0.35);
        ctx.fill();
      } else if (lm.kind === "home") {
        ctx.fillStyle = lm.visited ? "#ffd9a8" : "#ffb060";
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.95, -r * 0.05);
        ctx.lineTo(r * 0.7, -r * 0.05);
        ctx.lineTo(r * 0.7, r * 0.85);
        ctx.lineTo(-r * 0.7, r * 0.85);
        ctx.lineTo(-r * 0.7, -r * 0.05);
        ctx.lineTo(-r * 0.95, -r * 0.05);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#7a3a10";
        ctx.fillRect(-r * 0.18, r * 0.15, r * 0.36, r * 0.7);
        ctx.fillStyle = "#fff6c8";
        ctx.fillRect(-r * 0.55, r * 0.05, r * 0.28, r * 0.28);
      } else if (lm.kind === "bakery") {
        ctx.fillStyle = lm.visited ? "#ffe0a8" : "#e89a3a";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff0c8";
        ctx.beginPath();
        ctx.ellipse(0, r * 0.1, r * 0.62, r * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#b86a18";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, r * 0.05, r * 0.42, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else if (lm.kind === "juku") {
        ctx.fillStyle = lm.visited ? "#c8e8ff" : "#4a9cff";
        ctx.beginPath();
        rounded(-r * 0.85, -r * 0.7, r * 1.7, r * 1.4, 4);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(-r * 0.55, -r * 0.2, r * 1.1, r * 0.7);
        ctx.fillStyle = "#2a5aaa";
        ctx.font = "bold " + Math.max(8, tile * 0.32) + "px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("く", 0, r * 0.12);
      } else if (lm.kind === "convenience") {
        ctx.fillStyle = lm.visited ? "#9ad0ff" : "#1a6ad6";
        ctx.beginPath();
        rounded(-r * 0.85, -r * 0.7, r * 1.7, r * 1.4, 4);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(-r * 0.85, -r * 0.22, r * 1.7, r * 0.28);
        ctx.fillStyle = lm.visited ? "#c8ecff" : "#7ec8ff";
        ctx.fillRect(-r * 0.45, r * 0.18, r * 0.9, r * 0.42);
      } else if (lm.kind === "laundry") {
        ctx.fillStyle = lm.visited ? "#c8e8ff" : "#5ab4e8";
        ctx.beginPath();
        rounded(-r * 0.7, -r * 0.75, r * 1.4, r * 1.5, 4);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(0, -r * 0.08, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#2a6a90";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#2a6a90";
        ctx.fillRect(-r * 0.55, r * 0.48, r * 1.1, r * 0.16);
      } else if (lm.kind === "piano") {
        ctx.fillStyle = lm.visited ? "#e8d2a8" : "#8a5a2a";
        ctx.beginPath();
        rounded(-r * 0.85, -r * 0.55, r * 1.7, r * 1.25, 3);
        ctx.fill();
        ctx.fillStyle = "#fff8e8";
        ctx.fillRect(-r * 0.72, r * 0.08, r * 1.44, r * 0.48);
        ctx.fillStyle = "#2a1a10";
        for (const kx of [-0.4, -0.08, 0.24]) {
          ctx.fillRect(r * kx, r * 0.08, r * 0.22, r * 0.3);
        }
        ctx.fillStyle = lm.visited ? "#c8e8ff" : "#5aa0ff";
        ctx.beginPath();
        ctx.arc(r * 0.55, -r * 0.72, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = lm.visited ? "#c8e8ff" : "#5aa0ff";
        ctx.beginPath();
        ctx.moveTo(r * 0.68, -r * 0.72);
        ctx.quadraticCurveTo(r * 0.95, -r * 0.55, r * 0.7, -r * 0.2);
        ctx.stroke();
      } else if (lm.kind === "pharmacy") {
        ctx.fillStyle = lm.visited ? "#c8f0e0" : "#3cbf9a";
        ctx.beginPath();
        rounded(-r * 0.8, -r * 0.7, r * 1.6, r * 1.5, 4);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(-r * 0.16, -r * 0.48, r * 0.32, r * 0.96);
        ctx.fillRect(-r * 0.42, -r * 0.16, r * 0.84, r * 0.32);
      } else if (lm.kind === "sushi" || lm.id === "sushiro") {
        // にぎりずし
        ctx.fillStyle = lm.visited ? "#fff8ee" : "#fff6e4";
        ctx.beginPath();
        ctx.ellipse(0, r * 0.18, r * 0.72, r * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(80,50,30,0.25)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = lm.visited ? "#ffb08a" : "#ff7a4a";
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.18, r * 0.78, r * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath();
        ctx.ellipse(-r * 0.2, -r * 0.28, r * 0.22, r * 0.1, -0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.kind === "shrine") {
        // とりい
        ctx.fillStyle = lm.visited ? "#ffb0a0" : "#e24a3a";
        const tw = r * 0.28;
        ctx.fillRect(-r * 0.62, -r * 0.15, tw, r * 0.95);
        ctx.fillRect(r * 0.62 - tw, -r * 0.15, tw, r * 0.95);
        ctx.fillRect(-r * 0.85, -r * 0.55, r * 1.7, r * 0.22);
        ctx.fillRect(-r * 0.72, -r * 0.18, r * 1.44, r * 0.14);
        ctx.fillStyle = lm.visited ? "#5a2a20" : "#3a1810";
        ctx.fillRect(-r * 0.88, -r * 0.62, r * 1.76, r * 0.08);
      } else {
        ctx.fillStyle = lm.visited ? "#ffd9a0" : "#ff9f4a";
        ctx.beginPath();
        rounded(-r * 0.85, -r * 0.7, r * 1.7, r * 1.4, 5);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(-r * 0.35, -r * 0.1, r * 0.7, r * 0.55);
      }
      ctx.restore();
    }
    const fontFamily = "'Hiragino Maru Gothic ProN', 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";
    const fs = Math.max(15, Math.min(22, tile * 0.62));
    ctx.font = "bold " + fs + "px " + fontFamily;
    const boxes = [];
    const prefer = { home: "left", lawson: "left", kumon: "down", pannel: "up", school: "down", jhs: "right", nursery: "down", station: "down", hoshi: "left", laundry: "up", mcdonalds: "up", bigboy: "down", mandai: "up", cocokara: "down", piano: "up", dentist: "up", swimming: "left", benten: "down", kumano: "up", sushiro: "down" };
    function nameLines(name) {
      return landmarkNameLines(name);
    }
    function boxFrom(lines, x, y, align, base) {
      const w = Math.max(...lines.map((s) => ctx.measureText(s).width));
      const h = lines.length * (fs + 3);
      let l = x, top = y;
      if (align === "center") l = x - w / 2;
      else if (align === "right") l = x - w;
      if (base === "bottom") top = y - h;
      else if (base === "middle") top = y - h / 2;
      return { l, t: top, r: l + w, b: top + h };
    }
    function overlaps(a, b, pad) {
      return a.l < b.r + pad && a.r > b.l - pad && a.t < b.b + pad && a.b > b.t - pad;
    }
    const iconBoxes = [];
    for (const lm of level.landmarks) {
      if (lm.kind === "racecourse") continue;
      const ix = ox + (lm.x + 0.5) * tile;
      const iy = oy + (lm.y + 0.5) * tile;
      const ir = tile * 0.5;
      iconBoxes.push({ l: ix - ir, t: iy - ir, r: ix + ir, b: iy + ir });
    }
    for (const lm of level.landmarks) {
      if (lm.kind === "racecourse") continue;
      const px = ox + (lm.x + 0.5) * tile;
      const py = oy + (lm.y + 0.5) * tile;
      if (px < -tile * 5 || py < -tile * 5 || px > viewW + tile * 5 || py > viewH + tile * 5) continue;
      const label = lm.name;
      const lines = nameLines(label);
      const gap = tile * 0.58;
      const cands = [
        { key: "up", x: px, y: py - gap, align: "center", base: "bottom" },
        { key: "down", x: px, y: py + gap + 2, align: "center", base: "top" },
        { key: "left", x: px - gap, y: py, align: "right", base: "middle" },
        { key: "right", x: px + gap, y: py, align: "left", base: "middle" },
        { key: "upleft", x: px - tile * 0.4, y: py - gap, align: "right", base: "bottom" },
        { key: "upright", x: px + tile * 0.4, y: py - gap, align: "left", base: "bottom" },
        { key: "downleft", x: px - tile * 0.4, y: py + gap + 2, align: "right", base: "top" },
        { key: "downright", x: px + tile * 0.4, y: py + gap + 2, align: "left", base: "top" },
      ];
      const pref = prefer[lm.id];
      if (pref) cands.sort((a, b) => (a.key === pref ? -1 : b.key === pref ? 1 : 0));
      let best = cands[0], bestHits = 99;
      for (const c of cands) {
        const box = boxFrom(lines, c.x, c.y, c.align, c.base);
        let hits = 0;
        for (const b of boxes) if (overlaps(box, b, 4)) hits += 3;
        for (const b of iconBoxes) if (overlaps(box, b, 2)) hits += 1;
        if (box.l < 6 || box.r > viewW - 6 || box.t < 6 || box.b > viewH - 6) hits += 5;
        if (hits < bestHits) { bestHits = hits; best = c; if (hits === 0) break; }
      }
      const placed = boxFrom(lines, best.x, best.y, best.align, best.base);
      boxes.push(placed);
      ctx.textAlign = best.align;
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(8,16,36,0.85)";
      ctx.fillStyle = "#fff8e8";
      const lineH = fs + 3;
      for (let i = 0; i < lines.length; i++) {
        const ly = placed.t + lineH * (i + 0.5);
        ctx.strokeText(lines[i], best.x, ly);
        ctx.fillText(lines[i], best.x, ly);
      }
    }
  }

  function drawHorseSprite(x, y, width, face) {
    if (!horseImgReady || !horseImg) return false;
    const ratio = horseImg.height / Math.max(1, horseImg.width);
    const w = width;
    const hgt = w * ratio;
    ctx.save();
    ctx.translate(x, y);
    // もとの絵は左むき。右に歩くときだけよこ反転。
    if (face > 0) ctx.scale(-1, 1);
    ctx.drawImage(horseImg, -w / 2, -hgt / 2, w, hgt);
    ctx.restore();
    return true;
  }

  const HORSE_COLORS = ["#f3dd9a", "#e2c06a", "#cda56a", "#f7e8c4"];
  const HORSE_BASE_SPEED = 0.85;
  const HORSE_DRAW_TILES = 1;
  const CREATURE_SPEED = PLAYER_SPEED * 1.25; // 6.375 ≒ 6.4、あるくはやさ(5.1)の 1.25ばい。じてんしゃ(10.2)よりおそい
  const CREATURE_SIZE = 3;
  const CREATURE_NAME = "オロチマル";
  const CREATURE_CHASE_SECS = 2;
  const CREATURE_RANDOM_SECS = 1;
  const CREATURE_CYCLE_SECS = CREATURE_CHASE_SECS + CREATURE_RANDOM_SECS;
  const CREATURE_FORM_SECS = 10;
  const CREATURE_FORM_MSG = "オロチマルに なった！";

  function cellInFill(x, y) {
    return !!(level && level.areaFillCells && level.areaFillCells.has(x + "," + y));
  }

  function buildHorseTrack() {
    const interior = new Set();
    if (!level || !level.areaFillCells) return null;
    const keys = [];
    for (const key of level.areaFillCells.keys()) keys.push(key);
    for (const key of keys) {
      const p = key.split(",");
      const x = +p[0], y = +p[1];
      let ok = true;
      for (let dx = -1; dx <= 1 && ok; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (!cellInFill(x + dx, y + dy)) { ok = false; break; }
        }
      }
      if (ok) interior.add(key);
    }
    function edgeIn(x0, y0, x1, y1) {
      if (x1 - x0 < 10 || y1 - y0 < 8) return false;
      for (let x = x0; x <= x1; x++) {
        if (!interior.has(x + "," + y0) || !interior.has(x + "," + y1)) return false;
      }
      for (let y = y0; y <= y1; y++) {
        if (!interior.has(x0 + "," + y) || !interior.has(x1 + "," + y)) return false;
      }
      return true;
    }
    const tries = [[46, 10, 74, 27], [44, 9, 75, 28], [44, 9, 82, 21], [46, 8, 75, 28], [51, 14, 78, 23]];
    let box = null;
    for (const t of tries) {
      if (edgeIn(t[0], t[1], t[2], t[3])) { box = t; break; }
    }
    if (!box) return { interior: interior, loop: null };
    const x0 = box[0], y0 = box[1], x1 = box[2], y1 = box[3];
    const loop = [];
    for (let x = x0; x < x1; x++) loop.push({ x: x, y: y0, dx: 1, dy: 0 });
    for (let y = y0; y < y1; y++) loop.push({ x: x1, y: y, dx: 0, dy: 1 });
    for (let x = x1; x > x0; x--) loop.push({ x: x, y: y1, dx: -1, dy: 0 });
    for (let y = y1; y > y0; y--) loop.push({ x: x0, y: y, dx: 0, dy: -1 });
    return { interior: interior, loop: loop };
  }

  function initHorses() {
    horses = [];
    if (!level || !level.areaFillCells || !level.areaFillCells.size) return;
    const track = buildHorseTrack();
    if (track && track.loop && track.loop.length >= 16) {
      const n = 4;
      const loop = track.loop;
      const L = loop.length;
      for (let i = 0; i < n; i++) {
        horses.push({
          s: (i * L) / n,
          speed: 0.85 + i * 0.08,
          phase: i * 1.3,
          face: 1,
          color: HORSE_COLORS[i % HORSE_COLORS.length],
          loop: loop,
        });
      }
      placeHorsesOnLoop();
      return;
    }
    // ループが作れないときだけ、エリアの中を折り返して歩く
    const cells = [];
    if (track) {
      for (const key of track.interior) {
        const p = key.split(",");
        cells.push({ x: +p[0], y: +p[1] });
      }
    }
    if (cells.length < 8) return;
    const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    for (let i = 0; i < 4; i++) {
      const c = cells[(i * 17 + 5) % cells.length];
      horses.push({
        x: c.x, y: c.y,
        dir: dirs[i],
        speed: 0.8 + i * 0.1,
        phase: i * 1.3,
        face: dirs[i].x < 0 ? -1 : 1,
        color: HORSE_COLORS[i % HORSE_COLORS.length],
        interior: track.interior,
      });
    }
  }

  function placeHorsesOnLoop() {
    for (const h of horses) {
      if (!h.loop) continue;
      const L = h.loop.length;
      let s = h.s % L;
      if (s < 0) s += L;
      const i = Math.floor(s) % L;
      const t = s - Math.floor(s);
      const a = h.loop[i];
      const b = h.loop[(i + 1) % L];
      h.x = a.x + (b.x - a.x) * t;
      h.y = a.y + (b.y - a.y) * t;
      if (a.dx) h.face = a.dx;
    }
  }

  function updateHorses(dt) {
    if (!horses.length) return;
    for (const h of horses) {
      h.phase += dt * 9;
      if (h.loop) {
        h.s += h.speed * dt;
        placeHorsesOnLoop();
        continue;
      }
      if (!h.dir) continue;
      h.x += h.dir.x * h.speed * dt;
      h.y += h.dir.y * h.speed * dt;
      if (h.dir.x) h.face = h.dir.x < 0 ? -1 : 1;
      const nx = Math.round(h.x + h.dir.x * 0.55);
      const ny = Math.round(h.y + h.dir.y * 0.55);
      if (!h.interior || !h.interior.has(nx + "," + ny)) {
        h.x = Math.round(h.x);
        h.y = Math.round(h.y);
        const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
        const opts = dirs.filter((d) => d.x !== -h.dir.x || d.y !== -h.dir.y);
        let found = null;
        for (const d of opts) {
          if (h.interior.has(Math.round(h.x + d.x) + "," + Math.round(h.y + d.y))) { found = d; break; }
        }
        if (!found) {
          for (const d of dirs) {
            if (h.interior.has(Math.round(h.x + d.x) + "," + Math.round(h.y + d.y))) { found = d; break; }
          }
        }
        if (found) {
          h.dir = found;
          if (found.x) h.face = found.x < 0 ? -1 : 1;
        } else {
          h.dir = { x: -h.dir.x, y: -h.dir.y };
          if (h.dir.x) h.face = h.dir.x < 0 ? -1 : 1;
        }
      }
    }
  }

  function drawWalkingHorse(h) {
    const ox = -camX * tile, oy = -camY * tile;
    const px = ox + (h.x + 0.5) * tile;
    const bob = Math.sin(h.phase) * tile * 0.08;
    const py = oy + (h.y + 0.5) * tile + bob;
    if (px < -tile * 3 || py < -tile * 3 || px > viewW + tile * 3 || py > viewH + tile * 3) return;
    if (drawHorseSprite(px, py, tile * HORSE_DRAW_TILES, h.face)) return;
    const s = tile * 0.72;
    ctx.save();
    ctx.translate(px, py);
    if (h.face < 0) ctx.scale(-1, 1);
    const swing = Math.sin(h.phase) * s * 0.16;
    ctx.fillStyle = h.color || "#f0d8a0";
    ctx.strokeStyle = "rgba(8,16,36,0.75)";
    ctx.lineWidth = 1.2;
    // あし（あるく）
    const legs = [
      [-s * 0.32, swing],
      [-s * 0.08, -swing],
      [s * 0.14, swing * 0.85],
      [s * 0.36, -swing * 0.85],
    ];
    ctx.fillStyle = "#6a4a20";
    for (const L of legs) {
      ctx.fillRect(L[0] - s * 0.05, s * 0.12, s * 0.1, s * 0.38 + L[1] * 0.15);
    }
    ctx.fillStyle = h.color || "#f0d8a0";
    ctx.beginPath();
    ctx.ellipse(0, s * 0.02, s * 0.52, s * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(s * 0.46, -s * 0.26, s * 0.2, s * 0.16, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#5a3a18";
    ctx.beginPath();
    ctx.ellipse(s * 0.58, -s * 0.34, s * 0.08, s * 0.1, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 0.5, -s * 0.04);
    ctx.quadraticCurveTo(-s * 0.8, s * 0.04, -s * 0.58, s * 0.28);
    ctx.quadraticCurveTo(-s * 0.42, s * 0.08, -s * 0.42, 0);
    ctx.fill();
    ctx.restore();
  }

  function drawHorses() {
    if (!horses.length) return;
    for (const h of horses) drawWalkingHorse(h);
  }

  function creatureTileAllowed(tx, ty) {
    if (!level || !level.noEnemy) return false;
    if (!level.noEnemy.has(tx + "," + ty)) return false;
    const g = level.racecourseGate;
    if (g && tx === g.x && ty === g.y) return false;
    return true;
  }

  function creatureFootprintOk(x, y) {
    const size = CREATURE_SIZE;
    const x0 = Math.floor(x + 1e-6);
    const y0 = Math.floor(y + 1e-6);
    const x1 = Math.floor(x + size - 1e-6);
    const y1 = Math.floor(y + size - 1e-6);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!creatureTileAllowed(tx, ty)) return false;
      }
    }
    return true;
  }

  function creatureValidDirs(x, y) {
    const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    const ix = Math.round(x), iy = Math.round(y);
    return dirs.filter((d) => creatureFootprintOk(ix + d.x, iy + d.y));
  }

  function buildCreatureOrigins() {
    creatureOrigins = [];
    creatureOriginSet = new Set();
    if (!level || !level.noEnemy) return;
    for (const k of level.noEnemy) {
      const p = k.split(",");
      const x = +p[0], y = +p[1];
      if (creatureFootprintOk(x, y)) {
        creatureOrigins.push({ x: x, y: y });
        creatureOriginSet.add(x + "," + y);
      }
    }
  }

  function playerCenter() {
    if (!player) return null;
    return { x: player.x + 0.5, y: player.y + 0.5 };
  }

  function creatureCenterAt(x, y) {
    return { x: x + CREATURE_SIZE / 2, y: y + CREATURE_SIZE / 2 };
  }

  function creatureChaseGoal() {
    const p = playerCenter();
    if (!p || !creatureOrigins.length) return null;
    let best = null, bestD = 1e15;
    for (let i = 0; i < creatureOrigins.length; i++) {
      const o = creatureOrigins[i];
      const cx = o.x + CREATURE_SIZE / 2 - p.x;
      const cy = o.y + CREATURE_SIZE / 2 - p.y;
      const d = cx * cx + cy * cy;
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }

  function greedyCreatureDir(ix, iy, opts, target) {
    let best = opts[0], bestD = 1e15;
    for (let i = 0; i < opts.length; i++) {
      const d = opts[i];
      const c = creatureCenterAt(ix + d.x, iy + d.y);
      const dist = (c.x - target.x) * (c.x - target.x) + (c.y - target.y) * (c.y - target.y);
      if (dist < bestD) { bestD = dist; best = d; }
    }
    return best;
  }

  function creatureGoalDistMap(gx, gy) {
    const dist = new Map();
    const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    const q = [{ x: gx, y: gy }];
    dist.set(gx + "," + gy, 0);
    let qi = 0;
    while (qi < q.length) {
      const cur = q[qi++];
      const cd = dist.get(cur.x + "," + cur.y);
      for (let i = 0; i < dirs.length; i++) {
        const d = dirs[i];
        const nx = cur.x + d.x, ny = cur.y + d.y;
        const k = nx + "," + ny;
        if (dist.has(k) || !creatureOriginSet.has(k)) continue;
        dist.set(k, cd + 1);
        q.push({ x: nx, y: ny });
      }
    }
    return dist;
  }

  function pickCreatureChaseDir() {
    const ix = Math.round(creature.x), iy = Math.round(creature.y);
    const goal = creatureChaseGoal();
    creature.goal = goal;
    if (!goal) { creature.dir = { x: 0, y: 0 }; return; }
    if (ix === goal.x && iy === goal.y) { creature.dir = { x: 0, y: 0 }; return; }
    const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    const opts = dirs.filter((d) => creatureOriginSet.has((ix + d.x) + "," + (iy + d.y)));
    if (!opts.length) { creature.dir = { x: 0, y: 0 }; return; }
    let pool = opts;
    if (creature.dir && (creature.dir.x || creature.dir.y)) {
      const noRev = opts.filter((d) => d.x !== -creature.dir.x || d.y !== -creature.dir.y);
      if (noRev.length) pool = noRev;
    }
    const dist = creatureGoalDistMap(goal.x, goal.y);
    let use = pool.filter((d) => dist.has((ix + d.x) + "," + (iy + d.y)));
    if (!use.length) use = opts.filter((d) => dist.has((ix + d.x) + "," + (iy + d.y)));
    const p = playerCenter() || creatureCenterAt(goal.x, goal.y);
    if (!use.length) {
      creature.dir = greedyCreatureDir(ix, iy, pool.length ? pool : opts, p);
      return;
    }
    let best = use[0], bestRank = 1e15, bestEu = 1e15;
    for (let i = 0; i < use.length; i++) {
      const d = use[i];
      const rank = dist.get((ix + d.x) + "," + (iy + d.y));
      const c = creatureCenterAt(ix + d.x, iy + d.y);
      const eu = (c.x - p.x) * (c.x - p.x) + (c.y - p.y) * (c.y - p.y);
      if (rank < bestRank || (rank === bestRank && eu < bestEu)) {
        best = d;
        bestRank = rank;
        bestEu = eu;
      }
    }
    creature.dir = best;
  }

  function pickCreatureDir() {
    if (!creature) return;
    if (creature.mode === "chase") {
      pickCreatureChaseDir();
      return;
    }
    const opts = creatureValidDirs(creature.x, creature.y);
    if (!opts.length) { creature.dir = { x: 0, y: 0 }; return; }
    const rev = creature.dir
      ? opts.filter((d) => d.x !== -creature.dir.x || d.y !== -creature.dir.y)
      : opts;
    const pool = rev.length ? rev : opts;
    creature.dir = pool[Math.floor(Math.random() * pool.length)];
  }

  function applyCreatureFormMode() {
    if (!creature || creatureFormT <= 0) return;
    if (creature.mode !== "random") {
      creature.mode = "random";
      pickCreatureDir();
    }
  }

  function tickCreatureMode(dt) {
    if (!creature) return;
    // プレイヤーがオロチマルの間は、周期を止めてランダムモードだけにする
    if (creatureFormT > 0) {
      applyCreatureFormMode();
      return;
    }
    const prev = creature.mode || "chase";
    creature.lifeT = (creature.lifeT || 0) + dt;
    const adj = creature.lifeT + 1e-9;
    const cycleT = adj - Math.floor(adj / CREATURE_CYCLE_SECS) * CREATURE_CYCLE_SECS;
    if (cycleT < CREATURE_CHASE_SECS) {
      creature.mode = "chase";
      creature.modeT = Math.max(0, cycleT);
    } else {
      creature.mode = "random";
      creature.modeT = Math.max(0, cycleT - CREATURE_CHASE_SECS);
    }
    if ((creature.mode || "chase") !== prev) {
      const old = creature.dir ? { x: creature.dir.x, y: creature.dir.y } : { x: 0, y: 0 };
      pickCreatureDir();
      if (creature.dir && (creature.dir.x || creature.dir.y)) {
        const nx = creature.x + creature.dir.x * 0.05;
        const ny = creature.y + creature.dir.y * 0.05;
        if (!creatureFootprintOk(nx, ny)) creature.dir = old;
      }
    }
  }

  function creatureAligned() {
    const rx = Math.round(creature.x), ry = Math.round(creature.y);
    return Math.abs(creature.x - rx) < 0.08 && Math.abs(creature.y - ry) < 0.08;
  }

  function initCreature() {
    creature = null;
    buildCreatureOrigins();
    if (!level || !level.noEnemy || level.noEnemy.size < 8) return;
    const gate = level.racecourseGate || { x: 42, y: 34 };
    let best = null, bestScore = -1e9;
    const cx = 60, cy = 18;
    for (let i = 0; i < creatureOrigins.length; i++) {
      const o = creatureOrigins[i];
      const x = o.x, y = o.y;
      const dGate = Math.abs(x - gate.x) + Math.abs(y - gate.y);
      if (dGate < 6) continue;
      const dMid = -Math.abs(x - cx) - Math.abs(y - cy);
      const score = dGate * 0.15 + dMid;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    if (!best) return;
    creature = {
      x: best.x,
      y: best.y,
      dir: { x: 1, y: 0 },
      speed: CREATURE_SPEED,
      phase: 0,
      mode: "chase",
      modeT: 0,
      lifeT: 0,
      goal: null,
    };
    if (!creatureFootprintOk(creature.x + 1, creature.y)) pickCreatureDir();
  }

  function updateCreature(dt) {
    if (!creature) return;
    creature.phase += dt * 8;
    tickCreatureMode(dt);
    if (creatureAligned() && creature.mode === "chase") pickCreatureDir();
    const speed = creature.speed || CREATURE_SPEED;
    if (!creature.dir || (!creature.dir.x && !creature.dir.y)) pickCreatureDir();
    if (!creature.dir || (!creature.dir.x && !creature.dir.y)) return;
    const nx = creature.x + creature.dir.x * speed * dt;
    const ny = creature.y + creature.dir.y * speed * dt;
    if (creatureFootprintOk(nx, ny)) {
      creature.x = nx;
      creature.y = ny;
      const rx = Math.round(creature.x), ry = Math.round(creature.y);
      if (Math.abs(creature.x - rx) < 0.08 && Math.abs(creature.y - ry) < 0.08) {
        if (creature.mode === "chase") pickCreatureDir();
        else if (Math.random() < 0.18) pickCreatureDir();
      }
    } else {
      creature.x = Math.round(creature.x);
      creature.y = Math.round(creature.y);
      pickCreatureDir();
    }
  }

  function playerHitsCreature() {
    if (!creature || !player) return false;
    const px = player.x + 0.5, py = player.y + 0.5;
    return px >= creature.x && px <= creature.x + CREATURE_SIZE &&
      py >= creature.y && py <= creature.y + CREATURE_SIZE;
  }

  function clearCreatureForm() {
    const was = creatureFormT > 0;
    creatureFormT = 0;
    creatureFormTouching = false;
    if (was && creature) tickCreatureMode(0);
  }

  function tickCreatureForm(dt) {
    if (dying || !player || !creature) {
      if (dying) clearCreatureForm();
      return;
    }
    if (playerHitsCreature()) {
      const fresh = !creatureFormTouching || creatureFormT <= 0;
      creatureFormT = CREATURE_FORM_SECS;
      creatureFormTouching = true;
      if (fresh) showMsg(CREATURE_FORM_MSG, 2.0);
      applyCreatureFormMode();
    } else {
      creatureFormTouching = false;
      if (creatureFormT > 0) {
        creatureFormT -= dt;
        if (creatureFormT <= 0) {
          creatureFormT = 0;
          tickCreatureMode(0);
        }
      }
    }
  }

  function drawCreatureSpriteAt(dx, dy, size) {
    if (creatureImgReady && creatureImg) {
      const ratio = creatureImg.height / Math.max(1, creatureImg.width);
      let dw = size, dh = dw * ratio;
      if (dh > size) { dh = size; dw = dh / ratio; }
      ctx.drawImage(creatureImg, dx - dw / 2, dy - dh / 2, dw, dh);
    } else {
      drawCreatureFallback(dx, dy, size);
    }
  }

  function drawCreatureFallback(px, py, size) {
    const s = size / 2;
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = "#efe6d8";
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.86, s * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a1210";
    ctx.beginPath();
    ctx.ellipse(-s * 0.28, -s * 0.12, s * 0.18, s * 0.2, 0, 0, Math.PI * 2);
    ctx.ellipse(s * 0.28, -s * 0.12, s * 0.18, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4eee8";
    ctx.beginPath();
    ctx.ellipse(-s * 0.28, -s * 0.12, s * 0.11, s * 0.12, 0, 0, Math.PI * 2);
    ctx.ellipse(s * 0.28, -s * 0.12, s * 0.11, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#5a2018";
    ctx.beginPath();
    ctx.ellipse(-s * 0.28, -s * 0.1, s * 0.05, s * 0.06, 0, 0, Math.PI * 2);
    ctx.ellipse(s * 0.28, -s * 0.1, s * 0.05, s * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1a1210";
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.beginPath();
    ctx.arc(0, s * 0.22, s * 0.42, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.restore();
  }

  function drawCreature() {
    if (!creature) return;
    const ox = -camX * tile, oy = -camY * tile;
    const bob = Math.sin(creature.phase) * tile * 0.06;
    const cx = creature.x + CREATURE_SIZE / 2;
    const cy = creature.y + CREATURE_SIZE / 2;
    const px = ox + cx * tile;
    const py = oy + cy * tile + bob;
    const size = CREATURE_SIZE * tile;
    if (px < -size || py < -size || px > viewW + size || py > viewH + size) return;
    if (creatureImgReady && creatureImg) {
      const ratio = creatureImg.height / Math.max(1, creatureImg.width);
      let dw = size, dh = dw * ratio;
      if (dh > size) { dh = size; dw = dh / ratio; }
      ctx.save();
      ctx.translate(px, py);
      ctx.drawImage(creatureImg, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    } else {
      drawCreatureFallback(px, py, size);
    }
    // なまえは スプライトのうえに ついてうごく
    const fontFamily = "'Hiragino Maru Gothic ProN', 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";
    const fs = Math.max(15, tile * 0.5);
    ctx.font = "bold " + fs + "px " + fontFamily;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.lineWidth = Math.max(4, tile * 0.14);
    ctx.strokeStyle = "rgba(8,20,12,0.85)";
    ctx.fillStyle = "#fff8e0";
    ctx.strokeText(CREATURE_NAME, px, py - size / 2 - tile * 0.06);
    ctx.fillText(CREATURE_NAME, px, py - size / 2 - tile * 0.06);
  }

  // ------- でんしゃ（こどもの のりもの） -------
  const TRAIN_RECT = { x: 53, y: 22, w: 25, h: 10 }; // いりぐち(42,34)と ラベル(64,18)を さけて、なかの したのほう
  const TRAIN_LEN = 3;
  const TRAIN_SPEED_MULT = 1.5;
  const TRAIN_SPEED = PLAYER_SPEED * TRAIN_SPEED_MULT; // 7.65、あるくはやさ(5.1)の 1.5ばい
  const TRAIN_BOARD_R = 0.8;
  const TRAIN_COOLDOWN = 1.5;
  const TRAIN_COLORS = ["#ff6b6b", "#ffd24a", "#59c7ff"];

  function buildTrainCurve(r) {
    const x0 = r.x, y0 = r.y, x1 = r.x + r.w - 1, y1 = r.y + r.h - 1;
    const pts = [];
    const step = 0.05;
    const P = Math.PI;
    function line(ax, ay, bx, by) {
      const len = Math.hypot(bx - ax, by - ay);
      const n = Math.max(1, Math.round(len / step));
      for (let i = 0; i < n; i++) {
        const t = i / n;
        pts.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t });
      }
    }
    function arc(cx, cy, a0, a1) {
      const n = Math.max(2, Math.round(Math.abs(a1 - a0) / step));
      for (let i = 0; i < n; i++) {
        const a = a0 + (a1 - a0) * (i / n);
        pts.push({ x: cx + Math.cos(a), y: cy + Math.sin(a) });
      }
    }
    // まわりかたは とけいまわり。かどは まるく。
    line(x0 + 1, y0, x1 - 1, y0);
    arc(x1 - 1, y0 + 1, -P / 2, 0);
    line(x1, y0 + 1, x1, y1 - 1);
    arc(x1 - 1, y1 - 1, 0, P / 2);
    line(x1 - 1, y1, x0 + 1, y1);
    arc(x0 + 1, y1 - 1, P / 2, P);
    line(x0, y1 - 1, x0, y0 + 1);
    arc(x0 + 1, y0 + 1, P, (3 * P) / 2);
    const n = pts.length;
    const cum = [0];
    for (let i = 1; i <= n; i++) {
      const a = pts[i - 1], b = pts[i % n];
      cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
    }
    return { pts, cum, L: cum[n], n };
  }

  function curveAt(c, s) {
    let t = s % c.L;
    if (t < 0) t += c.L;
    let lo = 0, hi = c.n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (c.cum[mid] <= t) lo = mid; else hi = mid;
    }
    const a = c.pts[lo], b = c.pts[(lo + 1) % c.n];
    const seg = c.cum[lo + 1] - c.cum[lo] || 1;
    const u = (t - c.cum[lo]) / seg;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  }

  function curveHeading(c, s) {
    const a = curveAt(c, s - 0.25), b = curveAt(c, s + 0.25);
    const dx = b.x - a.x, dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    return { x: dx / m, y: dy / m };
  }

  function carS(i) { return train.s - i * 1.0; }
  function carPos(i) { return curveAt(train.curve, carS(i)); }
  function carHeading(i) { return curveHeading(train.curve, carS(i)); }

  function initTrain() {
    train = null;
    if (!level || !level.noEnemy || !level.noEnemy.size) return;
    const r = TRAIN_RECT;
    const ring = [];
    for (let x = r.x; x < r.x + r.w; x++) { ring.push([x, r.y]); ring.push([x, r.y + r.h - 1]); }
    for (let y = r.y + 1; y < r.y + r.h - 1; y++) { ring.push([r.x, y]); ring.push([r.x + r.w - 1, y]); }
    const gate = level.racecourseGate;
    for (const t of ring) {
      if (!level.noEnemy.has(t[0] + "," + t[1])) return;
      if (isWallFor(level, t[0], t[1], "player")) return;
      if (gate && t[0] === gate.x && t[1] === gate.y) return;
    }
    const curve = buildTrainCurve(r);
    // レールの ひだり・みぎ と まくらぎ（がぞうよう）
    const rails = [[], []];
    for (let i = 0; i < curve.n; i += 2) {
      const p = curve.pts[i];
      const h = curveHeading(curve, curve.cum[i]);
      rails[0].push({ x: p.x - h.y * 0.2, y: p.y + h.x * 0.2 });
      rails[1].push({ x: p.x + h.y * 0.2, y: p.y - h.x * 0.2 });
    }
    const sleepers = [];
    const nSl = Math.round(curve.L / 0.5);
    for (let i = 0; i < nSl; i++) {
      const sl = (i * curve.L) / nSl;
      const p = curveAt(curve, sl);
      const h = curveHeading(curve, sl);
      sleepers.push({ x: p.x, y: p.y, nx: -h.y, ny: h.x });
    }
    train = {
      rect: { x: r.x, y: r.y, w: r.w, h: r.h },
      ring,
      tiles: new Set(ring.map((t) => t[0] + "," + t[1])),
      curve,
      rails,
      sleepers,
      s: 9,
      speed: TRAIN_SPEED,
      riding: false,
      rideCar: 0,
      cooldown: 0,
      ignore: null,
    };
  }

  function boardTrain(i) {
    train.riding = true;
    train.rideCar = i;
    train.ignore = wantDir ? { name: wantDir.name, source: inputSource || null } : null;
    player.dir = null;
    showMsg("のった！", 1.4);
    sfx.arrive();
  }

  function endRide() {
    if (!train) return;
    train.riding = false;
    train.ignore = null;
  }

  function getOffTrain(dir) {
    const p = carPos(train.rideCar);
    const cx = Math.round(p.x), cy = Math.round(p.y);
    const R = train.rect;
    const walk = (x, y) => !isWallFor(level, x, y, "player");
    const onTrack = (x, y) => train.tiles.has(x + "," + y);
    const inside = (x, y) => x > R.x && x < R.x + R.w - 1 && y > R.y && y < R.y + R.h - 1;
    const perps = DIR_LIST.filter((d) => d.x * dir.x + d.y * dir.y === 0);
    perps.sort((a, b) => (inside(cx + b.x, cy + b.y) ? 1 : 0) - (inside(cx + a.x, cy + a.y) ? 1 : 0));
    const opp = DIR_LIST.find((d) => d.x === -dir.x && d.y === -dir.y);
    const order = [dir].concat(perps, opp ? [opp] : []);
    let pick = null;
    for (const d of order) {
      const x = cx + d.x, y = cy + d.y;
      if (walk(x, y) && !onTrack(x, y)) { pick = { x, y }; break; }
    }
    if (!pick) {
      for (const d of order) {
        const x = cx + d.x, y = cy + d.y;
        if (walk(x, y)) { pick = { x, y }; break; }
      }
    }
    if (!pick) pick = { x: cx, y: cy };
    player.x = pick.x;
    player.y = pick.y;
    player.dir = null;
    player.face = dir;
    train.riding = false;
    train.ignore = null;
    train.cooldown = TRAIN_COOLDOWN;
    showMsg("おりた！", 1.0);
  }

  function updateTrain(dt) {
    if (!train) return;
    train.s = (train.s + train.speed * dt) % train.curve.L;
    if (train.cooldown > 0) train.cooldown = Math.max(0, train.cooldown - dt);
    if (!player) return;
    if (train.riding) {
      if (dying) { endRide(); return; }
      const p = carPos(train.rideCar);
      player.x = p.x;
      player.y = p.y;
      player.dir = null;
      const h = carHeading(train.rideCar);
      player.face = Math.abs(h.x) >= Math.abs(h.y) ? (h.x >= 0 ? DIRS.right : DIRS.left) : (h.y >= 0 ? DIRS.down : DIRS.up);
      return;
    }
    if (dying || mode !== "play" || train.cooldown > 0) return;
    for (let i = 0; i < TRAIN_LEN; i++) {
      const p = carPos(i);
      if (Math.hypot(p.x - player.x, p.y - player.y) < TRAIN_BOARD_R) {
        boardTrain(i);
        return;
      }
    }
  }

  function trainOnScreen() {
    const R = train.rect;
    const ox = -camX * tile, oy = -camY * tile;
    const l = ox + (R.x - 1) * tile, r = ox + (R.x + R.w + 1) * tile;
    const t = oy + (R.y - 1) * tile, b = oy + (R.y + R.h + 1) * tile;
    return !(r < 0 || b < 0 || l > viewW || t > viewH);
  }

  function drawTrainTrack() {
    if (!train || !trainOnScreen()) return;
    const ox = -camX * tile, oy = -camY * tile;
    const sx = (x) => ox + (x + 0.5) * tile;
    const sy = (y) => oy + (y + 0.5) * tile;
    const c = train.curve;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    // じゃり（レールの したの みち）
    ctx.beginPath();
    for (let i = 0; i < c.n; i += 2) {
      const p = c.pts[i];
      if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
    }
    ctx.closePath();
    ctx.strokeStyle = "rgba(140,98,52,0.45)";
    ctx.lineWidth = tile * 0.86;
    ctx.stroke();
    // まくらぎ
    ctx.strokeStyle = "#8b5a2b";
    ctx.lineWidth = Math.max(2, tile * 0.12);
    ctx.lineCap = "butt";
    ctx.beginPath();
    for (const sl of train.sleepers) {
      ctx.moveTo(sx(sl.x - sl.nx * 0.36), sy(sl.y - sl.ny * 0.36));
      ctx.lineTo(sx(sl.x + sl.nx * 0.36), sy(sl.y + sl.ny * 0.36));
    }
    ctx.stroke();
    // レール
    ctx.lineCap = "round";
    for (const rail of train.rails) {
      ctx.beginPath();
      for (let i = 0; i < rail.length; i++) {
        if (i === 0) ctx.moveTo(sx(rail[i].x), sy(rail[i].y)); else ctx.lineTo(sx(rail[i].x), sy(rail[i].y));
      }
      ctx.closePath();
      ctx.strokeStyle = "#7d8696";
      ctx.lineWidth = Math.max(2.5, tile * 0.09);
      ctx.stroke();
      ctx.strokeStyle = "#e3e8f0";
      ctx.lineWidth = Math.max(1, tile * 0.035);
      ctx.stroke();
    }
    // ラベル
    const R = train.rect;
    const fontFamily = "'Hiragino Maru Gothic ProN', 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";
    ctx.font = "bold " + Math.max(15, tile * 0.55) + "px " + fontFamily;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(4, tile * 0.14);
    ctx.strokeStyle = "rgba(60,30,10,0.85)";
    ctx.fillStyle = "#fff4c8";
    const lx = sx(R.x + (R.w - 1) / 2), ly = sy(R.y + (R.h - 1) / 2);
    ctx.strokeText("でんしゃ", lx, ly);
    ctx.fillText("でんしゃ", lx, ly);
    ctx.restore();
  }

  function drawTrainCar(i) {
    const p = carPos(i);
    const h = carHeading(i);
    const ox = -camX * tile, oy = -camY * tile;
    const px = ox + (p.x + 0.5) * tile, py = oy + (p.y + 0.5) * tile;
    if (px < -tile * 2 || py < -tile * 2 || px > viewW + tile * 2 || py > viewH + tile * 2) return;
    const L = tile * 0.98, W = tile * 0.74;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(h.y, h.x));
    // かげ
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath(); rounded(-L / 2 + 1.5, -W / 2 + 2.5, L, W, W * 0.3); ctx.fill();
    // しゃりん
    ctx.fillStyle = "#334";
    for (const wx of [-L * 0.28, L * 0.28]) {
      for (const wy of [-1, 1]) {
        ctx.beginPath(); rounded(wx - L * 0.11, wy * W * 0.5 - W * 0.07, L * 0.22, W * 0.14, 2); ctx.fill();
      }
    }
    // ぼでぃ
    ctx.fillStyle = TRAIN_COLORS[i % TRAIN_COLORS.length];
    ctx.strokeStyle = "rgba(70,30,20,0.85)";
    ctx.lineWidth = Math.max(1.5, tile * 0.05);
    ctx.beginPath(); rounded(-L / 2, -W / 2, L, W, W * 0.3); ctx.fill(); ctx.stroke();
    if (i === 0) {
      // きかんしゃ：えんとつ・ライト・おめめ
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.beginPath(); rounded(L * 0.02, -W * 0.38, L * 0.42, W * 0.76, W * 0.2); ctx.fill();
      ctx.fillStyle = "#3a3f55";
      ctx.beginPath(); ctx.arc(-L * 0.22, 0, W * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffd24a"; ctx.lineWidth = Math.max(1.5, tile * 0.05);
      ctx.stroke();
      ctx.fillStyle = "#fff7c0";
      ctx.beginPath(); ctx.arc(L * 0.47, 0, W * 0.1, 0, Math.PI * 2); ctx.fill();
      for (const ey of [-1, 1]) {
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(L * 0.24, ey * W * 0.2, W * 0.12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#222";
        ctx.beginPath(); ctx.arc(L * 0.27, ey * W * 0.2, W * 0.06, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // きゃく しゃ：やね と まど
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.beginPath(); rounded(-L * 0.4, -W * 0.34, L * 0.8, W * 0.68, W * 0.2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (const wx of [-L * 0.2, L * 0.2]) {
        ctx.beginPath(); ctx.arc(wx, 0, W * 0.15, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTrain() {
    if (!train || !trainOnScreen()) return;
    const ox = -camX * tile, oy = -camY * tile;
    // れんけつ
    ctx.strokeStyle = "#444";
    ctx.lineWidth = Math.max(2, tile * 0.1);
    for (let i = 0; i < TRAIN_LEN - 1; i++) {
      const a = carPos(i), b = carPos(i + 1);
      ctx.beginPath();
      ctx.moveTo(ox + (a.x + 0.5) * tile, oy + (a.y + 0.5) * tile);
      ctx.lineTo(ox + (b.x + 0.5) * tile, oy + (b.y + 0.5) * tile);
      ctx.stroke();
    }
    for (let i = TRAIN_LEN - 1; i >= 0; i--) drawTrainCar(i);
  }

  function drawAreaLabels() {
    if (!level.areaLabels || !level.areaLabels.length) return;
    const ox = -camX * tile, oy = -camY * tile;
    const fontFamily = "'Hiragino Maru Gothic ProN', 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";
    const fs = Math.max(20, Math.min(32, tile * 0.85));
    ctx.font = "bold " + fs + "px " + fontFamily;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const lb of level.areaLabels) {
      const px = ox + (lb.x + 0.5) * tile;
      const py = oy + (lb.y + 0.5) * tile;
      if (px < -tile * 6 || py < -tile * 5 || px > viewW + tile * 6 || py > viewH + tile * 5) continue;
      const lines = lb.name === "はんしんけいばじょう" ? ["はんしん", "けいばじょう"] : [lb.name];
      const lineH = fs * 1.05;
      const totalH = lineH * lines.length;
      const startY = py - (totalH - lineH) / 2;
      ctx.lineWidth = Math.max(5, tile * 0.16);
      ctx.strokeStyle = "rgba(8,20,12,0.8)";
      ctx.fillStyle = "#fff8e0";
      for (let i = 0; i < lines.length; i++) {
        const y = startY + i * lineH;
        ctx.strokeText(lines[i], px, y);
        ctx.fillText(lines[i], px, y);
      }
    }
  }

  function rounded(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawPlayerOnBike(r, face, orochiRider) {
    // 左むきだけよこ反転。うえ・したでもじてんしゃのよこ絵のまま。
    if (face === DIRS.left) ctx.scale(-1, 1);
    const tilt = face === DIRS.up ? -0.18 : face === DIRS.down ? 0.18 : 0;
    if (tilt) ctx.rotate(tilt);
    ctx.scale(1.28, 1.28);
    const wr = r * 0.52;
    const rear = { x: -r * 0.72, y: r * 0.62 };
    const front = { x: r * 0.86, y: r * 0.62 };
    const seat = { x: -r * 0.18, y: -r * 0.08 };
    const pedal = { x: r * 0.1, y: r * 0.42 };
    const bar = { x: r * 0.62, y: -r * 0.22 };
    // wheels + spinning spokes
    const spokeAng = bikeWheel;
    for (const wheel of [rear, front]) {
      ctx.beginPath();
      ctx.arc(wheel.x, wheel.y, wr, 0, Math.PI * 2);
      ctx.fillStyle = "#e8eef8";
      ctx.fill();
      ctx.lineWidth = Math.max(2, r * 0.1);
      ctx.strokeStyle = "#2a3d6a";
      ctx.stroke();
      ctx.save();
      ctx.translate(wheel.x, wheel.y);
      ctx.rotate(spokeAng);
      ctx.strokeStyle = "#4a608f";
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * wr * 0.82, Math.sin(a) * wr * 0.82);
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(wheel.x, wheel.y, wr * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = "#ffb347";
      ctx.fill();
    }
    // frame
    ctx.strokeStyle = "#3b82f6";
    ctx.lineWidth = Math.max(2.4, r * 0.14);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(rear.x, rear.y);
    ctx.lineTo(seat.x, seat.y);
    ctx.lineTo(pedal.x, pedal.y);
    ctx.lineTo(rear.x, rear.y);
    ctx.moveTo(pedal.x, pedal.y);
    ctx.lineTo(front.x, front.y);
    ctx.moveTo(seat.x, seat.y);
    ctx.lineTo(bar.x, bar.y);
    ctx.lineTo(front.x, front.y);
    ctx.stroke();
    // handlebar + seat
    ctx.strokeStyle = "#203060";
    ctx.lineWidth = Math.max(2, r * 0.12);
    ctx.beginPath();
    ctx.moveTo(bar.x - r * 0.16, bar.y);
    ctx.lineTo(bar.x + r * 0.18, bar.y - r * 0.06);
    ctx.stroke();
    ctx.fillStyle = "#203060";
    ctx.beginPath();
    ctx.ellipse(seat.x, seat.y + r * 0.04, r * 0.22, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    // rider (yellow character, or オロチマル when transformed)
    const rr = r * 0.72;
    const riderY = seat.y - rr * 0.72;
    if (orochiRider) {
      ctx.save();
      ctx.translate(seat.x, riderY);
      if (face === DIRS.left) ctx.scale(-1, 1); // 顔は反転しない
      drawCreatureSpriteAt(0, 0, tile * 1.15);
      ctx.restore();
    } else {
      ctx.fillStyle = "#ffe14a";
      ctx.beginPath();
      ctx.arc(seat.x, riderY, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#203060";
      ctx.beginPath();
      ctx.arc(seat.x + rr * 0.22, seat.y - rr * 0.95, rr * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBikePercent(px, py) {
    if (bikeT <= 0 || dying) return;
    const pct = bikePercent();
    if (pct <= 0) return;
    ctx.save();
    if (bikeT <= 2 && Math.floor(flash * 8) % 2 === 0) {
      ctx.globalAlpha = 0.28;
    }
    const fs = Math.max(26, Math.min(40, tile * 1.1));
    ctx.font = "800 " + fs + "px 'Hiragino Maru Gothic ProN', 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const label = pct + "%";
    const x = px;
    const y = py - tile * 1.22;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.lineWidth = Math.max(6, fs * 0.22);
    ctx.strokeStyle = "rgba(8,16,36,0.95)";
    ctx.strokeText(label, x, y);
    ctx.fillStyle = pct <= 20 ? "#ff6b6b" : "#ffe566";
    ctx.fillText(label, x, y);
    ctx.restore();
  }

  function drawPlayer() {
    const ox = -camX * tile, oy = -camY * tile;
    const px = ox + (player.x + 0.5) * tile;
    const py = oy + (player.y + 0.5) * tile;
    const r = tile * 0.42;
    const chomp = dying ? 0.15 : (0.15 + 0.35 * (0.5 + 0.5 * Math.sin(mouth * 14)));
    const face = player.face || player.dir || DIRS.right;
    ctx.save();
    ctx.translate(px, py);
    if (dying) {
      const fade = Math.max(0, Math.min(1, dieT / 0.35));
      ctx.globalAlpha = fade;
      ctx.rotate(((CAUGHT_SECS - dieT) / CAUGHT_SECS) * Math.PI * 4);
    }
    if (!dying && bikeT > 0) {
      if (bikeT <= 2 && Math.floor(flash * 8) % 2 === 0) {
        ctx.globalAlpha = 0.28;
      }
      drawPlayerOnBike(r, face, creatureFormT > 0);
      ctx.restore();
      drawBikePercent(px, py);
      return;
    }
    if (!dying && creatureFormT > 0) {
      drawCreatureSpriteAt(0, 0, tile * 1.2);
      ctx.restore();
      return;
    }
    // 左むきは回転せずよこに反転（目は上のまま）
    if (face === DIRS.left) ctx.scale(-1, 1);
    // 口だけ向きを変える。左右は +x、下は +y、上は -y。
    let ang = 0;
    if (face === DIRS.down) ang = Math.PI / 2;
    else if (face === DIRS.up) ang = -Math.PI / 2;
    ctx.fillStyle = "#ffe14a";
    ctx.beginPath();
    ctx.arc(0, 0, r, ang + chomp, ang + Math.PI * 2 - chomp);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    // 目は常にスプライトの上側（左反転後も画面の上）
    let ex, ey;
    if (face === DIRS.up) {
      ex = r * 0.32;
      ey = -r * 0.28;
    } else if (face === DIRS.down) {
      ex = r * 0.2;
      ey = -r * 0.42;
    } else {
      ex = r * 0.2;
      ey = -r * 0.42;
    }
    if (dying) {
      // 目をくるくる（こわくない）
      const spin = (CAUGHT_SECS - dieT) * 10;
      for (const [sx, sy] of [[-r * 0.28, -r * 0.22], [r * 0.28, -r * 0.22]]) {
        ctx.strokeStyle = "#203060";
        ctx.lineWidth = Math.max(1.4, r * 0.08);
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const a = spin + i * 0.7;
          const rr = r * (0.04 + i * 0.035);
          const x = sx + Math.cos(a) * rr;
          const y = sy + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = "#203060";
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const POOP_BROWN = "#8b4a1f";
  const POOP_BROWN_DARK = "#6e3a14";
  const POOP_BROWN_LIGHT = "#a05a28";
  const POOP_BROWN_OUTLINE = "#3d1f0a";
  function poopBrown(id) {
    // ぜんぶ おなじ ちゃいろ。リボンと ほほだけ しべつする。
    return POOP_BROWN;
  }

  function poopPhase(e) {
    const i = ENEMY_META.findIndex((m) => m.id === e.id);
    return (i < 0 ? 0 : i) * 1.35;
  }

  function strokePoopScoop() {
    if (!ctx._poopOutline) return;
    ctx.strokeStyle = ctx._poopOutline;
    ctx.lineWidth = Math.max(1.4, ctx._poopOutlineW || 1.5);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  }

  function drawPoopBody(r, body, outline) {
    ctx.fillStyle = "rgba(20,16,28,0.22)";
    ctx.beginPath();
    ctx.ellipse(0, r * 0.82, r * 0.72, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx._poopOutline = outline || null;
    ctx._poopOutlineW = Math.max(1.5, r * 0.11);
    // したから うえへ、ちょっとずつ あかるい ちゃいろ
    const shades = outline ? [POOP_BROWN_DARK, body, POOP_BROWN_LIGHT, POOP_BROWN_LIGHT] : [body, body, body, body];
    ctx.fillStyle = shades[0];
    ctx.beginPath();
    ctx.ellipse(0, r * 0.48, r * 0.96, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    strokePoopScoop();
    ctx.fillStyle = shades[1];
    ctx.beginPath();
    ctx.ellipse(-r * 0.03, r * 0.02, r * 0.74, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    strokePoopScoop();
    ctx.fillStyle = shades[2];
    ctx.beginPath();
    ctx.ellipse(r * 0.04, -r * 0.4, r * 0.5, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    strokePoopScoop();
    ctx.fillStyle = shades[3];
    ctx.beginPath();
    ctx.moveTo(r * 0.02, -r * 0.66);
    ctx.quadraticCurveTo(r * 0.2, -r * 0.98, r * 0.4, -r * 1.06);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.86, r * 0.1, -r * 0.62);
    ctx.closePath();
    ctx.fill();
    strokePoopScoop();
    ctx._poopOutline = null;
    ctx.fillStyle = "rgba(255,230,200,0.28)";
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, r * 0.32, r * 0.28, r * 0.14, -0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, -r * 0.08, r * 0.2, r * 0.1, -0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-r * 0.08, -r * 0.5, r * 0.14, r * 0.08, -0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPoopBow(r, color) {
    ctx.fillStyle = color;
    const cx = r * 0.28, cy = -r * 0.92;
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.16, cy, r * 0.13, r * 0.09, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.16, cy, r * 0.13, r * 0.09, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEnemy(e) {
    const ox = -camX * tile, oy = -camY * tile;
    const px = ox + (e.x + 0.5) * tile;
    const py = oy + (e.y + 0.5) * tile;
    if (px < -tile || py < -tile * 1.2 || px > viewW + tile || py > viewH + tile) return;
    const r = tile * 0.4;
    const frightened = frightActive() && !e.eaten;
    const frightT = Math.max(powerT, bikeT);
    const blink = frightened && frightT < 2.2 && Math.floor(flash * 8) % 2 === 0;
    let body = poopBrown(e.id);
    if (frightened) body = blink ? "#fff4d0" : "#8ec6ff";
    const bounce = (e.eaten || prefersReducedMotion()) ? 0 : Math.sin(flash * 7 + poopPhase(e)) * r * 0.14;
    ctx.save();
    ctx.translate(px, py + bounce);
    if (!e.eaten) {
      drawPoopBody(r, body, frightened ? null : POOP_BROWN_OUTLINE);
      if (!frightened) drawPoopBow(r, e.color);
      ctx.globalAlpha = frightened ? 1 : 0.7;
      ctx.fillStyle = frightened ? "rgba(120,90,140,0.35)" : e.color;
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, r * 0.12, r * 0.12, r * 0.08, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.4, r * 0.12, r * 0.12, r * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (frightened) {
        ctx.strokeStyle = "#203060";
        ctx.lineWidth = Math.max(1.4, r * 0.1);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-r * 0.42, -r * 0.5);
        ctx.lineTo(-r * 0.14, -r * 0.38);
        ctx.moveTo(r * 0.44, -r * 0.5);
        ctx.lineTo(r * 0.16, -r * 0.38);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, r * 0.2, r * 0.12, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(40,20,40,0.55)";
        ctx.lineWidth = Math.max(1.5, r * 0.1);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, r * 0.16, r * 0.22, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }
    }
    const eyesDX = (e.dir && e.dir.x) * r * 0.12;
    const eyesDY = (e.dir && e.dir.y) * r * 0.12;
    const ew = r * 0.22, eh = r * 0.26;
    const ey = -r * 0.2;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(-r * 0.26 + eyesDX, ey + eyesDY, ew, eh, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.28 + eyesDX, ey + eyesDY, ew, eh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = e.eaten || frightened ? "#203060" : "#243a80";
    const pr = r * 0.1;
    ctx.beginPath();
    ctx.arc(-r * 0.26 + eyesDX * 2, ey + eyesDY * 2, pr, 0, Math.PI * 2);
    ctx.arc(r * 0.28 + eyesDX * 2, ey + eyesDY * 2, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMinimap() {
    if (level.fitAll) return;
    const mw = Math.min(128, viewW * 0.32);
    const mh = mw * (level.h / level.w);
    const x0 = viewW - mw - 8;
    const y0 = 8;
    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = "rgba(6,12,28,0.75)";
    ctx.strokeStyle = "rgba(255,229,102,0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    rounded(x0 - 3, y0 - 3, mw + 6, mh + 6, 8);
    ctx.fill();
    ctx.stroke();
    const sx = mw / level.w, sy = mh / level.h;
    if (level.areaFillCells && level.areaFillCells.size) {
      ctx.fillStyle = "#2b5d3a";
      for (const key of level.areaFillCells.keys()) {
        const parts = key.split(",");
        const ax = +parts[0], ay = +parts[1];
        ctx.fillRect(x0 + ax * sx, y0 + ay * sy, sx + 0.4, sy + 0.4);
      }
    }
    ctx.fillStyle = "#2c4c9a";
    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        if (level.cells[y][x] === "#") continue;
        ctx.fillRect(x0 + x * sx, y0 + y * sy, sx + 0.4, sy + 0.4);
      }
    }
    for (const lm of level.landmarks) {
      if (lm.kind === "racecourse") continue;
      ctx.fillStyle = "#ffe566";
      ctx.fillRect(x0 + lm.x * sx - 1, y0 + lm.y * sy - 1, 3, 3);
    }
    ctx.fillStyle = "#ffe14a";
    ctx.beginPath();
    ctx.arc(x0 + (player.x + 0.5) * sx, y0 + (player.y + 0.5) * sy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    for (const e of enemies) {
      if (e.eaten) continue;
      ctx.fillStyle = frightActive() ? "#6aa8ff" : POOP_BROWN;
      ctx.beginPath();
      ctx.arc(x0 + (e.x + 0.5) * sx, y0 + (e.y + 0.5) * sy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function worldToScreen(x, y) {
    return { x: (x + 0.5 - camX) * tile, y: (y + 0.5 - camY) * tile };
  }

  let debugFreezeCam = false;
  let debugFreezeEnemies = false;
  let debugInvincible = false;

  function updateCamera() {
    if (!level) return;
    if (debugFreezeCam) return;
    if (level.fitAll) {
      const mazeW = level.w * tile, mazeH = level.h * tile;
      camX = -(viewW - mazeW) / 2 / tile;
      camY = -(viewH - mazeH) / 2 / tile;
      return;
    }
    const vw = viewW / tile, vh = viewH / tile;
    let cx = player.x + 0.5 - vw / 2;
    let cy = player.y + 0.5 - vh / 2;
    cx = Math.max(0, Math.min(level.w - vw, cx));
    cy = Math.max(0, Math.min(level.h - vh, cy));
    if (level.w * tile < viewW) cx = -(viewW - level.w * tile) / 2 / tile;
    if (level.h * tile < viewH) cy = -(viewH - level.h * tile) / 2 / tile;
    camX += (cx - camX) * 0.18;
    camY += (cy - camY) * 0.18;
  }

  function draw() {
    const cw = el.canvas.clientWidth, ch = el.canvas.clientHeight;
    if (cw && ch && (Math.abs(cw - viewW) > 1 || Math.abs(ch - viewH) > 1)) {
      layout();
    }
    if (!level) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#0d1b3a";
      ctx.fillRect(0, 0, el.canvas.width, el.canvas.height);
      return;
    }
    updateCamera();
    drawWalls();
    drawRacecourseDecor();
    drawTrainTrack();
    drawAreaLabels();
    drawHorses();
    drawDots();
    drawLandmarks();
    drawCreature();
    drawTrain();
    for (const e of enemies) drawEnemy(e);
    drawPlayer();
    drawMinimap();
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    let dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    flash += dt;
    mouth += dt;
    if (msgT > 0) {
      msgT -= dt;
      if (msgT <= 0) el.message.textContent = "";
    }
    if (mode === "play" && level) {
      updateHorses(dt);
      updateCreature(dt);
      updateTrain(dt);
      if (dying) {
        afterDeath(dt);
      } else {
        if (graceT > 0) graceT -= dt;
        tickBike(dt);
        if (powerT > 0) {
          powerT -= dt;
          if (powerT <= 0 && bikeT <= 0) eatStreak = 0;
        }
        updatePlayer(dt);
        if (mode === "play") {
          updateEnemies(dt);
          collide();
        }
        tickCreatureForm(dt);
      }
    }
    draw();
  }

  // ------- input -------
  const KEY_MAP = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down" };
  const heldKeys = new Set();
  let inputSource = null; // "key" | "pad" | "swipe"

  function setWant(name, source) {
    if (!DIRS[name]) return;
    if (train && train.riding) {
      const ig = train.ignore;
      if (ig && ig.name === name && ig.source === (source || null)) {
        // のる前から おしていた ボタンの つづき。おりない。
        wantDir = DIRS[name];
        if (source) inputSource = source;
        return;
      }
      getOffTrain(DIRS[name]);
    }
    wantDir = DIRS[name];
    if (player) player.face = wantDir;
    if (source) inputSource = source;
  }

  function releaseHeldMove(source) {
    if (source === "key" && heldKeys.size) {
      const last = [...heldKeys][heldKeys.size - 1];
      setWant(last, "key");
      return;
    }
    if (source === "pad" && heldPads.size) {
      const last = [...heldPads][heldPads.size - 1];
      setWant(last, "pad");
      return;
    }
    if (inputSource === source) {
      wantDir = null;
      inputSource = null;
      if (train) train.ignore = null;
    }
  }

  window.addEventListener("keydown", (e) => {
    const name = KEY_MAP[e.key] || KEY_MAP[e.key.toLowerCase()];
    if (!name) return;
    e.preventDefault();
    unlockAudio();
    heldKeys.add(name);
    setWant(name, "key");
  }, { passive: false });

  window.addEventListener("keyup", (e) => {
    const name = KEY_MAP[e.key] || KEY_MAP[e.key.toLowerCase()];
    if (!name) return;
    heldKeys.delete(name);
    releaseHeldMove("key");
  });

  el.dpad.addEventListener("pointerdown", (e) => {
    const btn = e.target.closest("[data-dir]");
    if (!btn) return;
    e.preventDefault();
    unlockAudio();
    const dir = btn.getAttribute("data-dir");
    heldPads.add(dir);
    btn.classList.add("held");
    setWant(dir, "pad");
  });
  function clearPad(e) {
    const btn = e.target.closest ? e.target.closest("[data-dir]") : null;
    if (btn) {
      const dir = btn.getAttribute("data-dir");
      heldPads.delete(dir);
      btn.classList.remove("held");
      releaseHeldMove("pad");
    }
  }
  el.dpad.addEventListener("pointerup", clearPad);
  el.dpad.addEventListener("pointercancel", clearPad);
  el.dpad.addEventListener("pointerleave", clearPad);

  let swipeX = 0, swipeY = 0, swipeOn = false;
  function onStart(e) {
    unlockAudio();
    const t = e.touches ? e.touches[0] : e;
    swipeOn = true;
    swipeX = t.clientX;
    swipeY = t.clientY;
  }
  function onMove(e) {
    if (!swipeOn) return;
    const t = e.touches ? e.touches[0] : e;
    const dx = t.clientX - swipeX;
    const dy = t.clientY - swipeY;
    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) setWant(dx > 0 ? "right" : "left", "swipe");
    else setWant(dy > 0 ? "down" : "up", "swipe");
    swipeX = t.clientX;
    swipeY = t.clientY;
  }
  function onEnd() { swipeOn = false; }

  const stage = document.getElementById("stage");
  stage.addEventListener("touchstart", onStart, { passive: true });
  stage.addEventListener("touchmove", onMove, { passive: true });
  stage.addEventListener("touchend", onEnd, { passive: true });
  stage.addEventListener("mousedown", onStart);
  window.addEventListener("mousemove", (e) => { if (e.buttons) onMove(e); });
  window.addEventListener("mouseup", onEnd);

  document.addEventListener("touchmove", (e) => {
    if (e.target.closest && e.target.closest(".btn")) return;
    e.preventDefault();
  }, { passive: false });
  document.addEventListener("gesturestart", (e) => e.preventDefault());
  document.addEventListener("dblclick", (e) => e.preventDefault());

  document.querySelectorAll("[data-start]").forEach((btn) => {
    btn.addEventListener("click", () => {
      unlockAudio();
      startStage(btn.getAttribute("data-start"));
    });
  });
  el.btnRetry.addEventListener("click", () => { unlockAudio(); startStage(stageId); });
  el.btnTitle.addEventListener("click", () => { unlockAudio(); setUI("title"); draw(); });

  function onViewport() {
    layout();
    if (level) updateCamera();
    draw();
    if (el.fx && el.fx.classList.contains("active") && !prefersReducedMotion()) {
      sizeFxCanvas();
    }
  }
  window.addEventListener("resize", onViewport);
  window.addEventListener("orientationchange", () => {
    setTimeout(onViewport, 50);
    setTimeout(onViewport, 250);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", onViewport);
  }

  if ("serviceWorker" in navigator) {
    let swReloading = false;
    // すでに SW があるときだけ、新しい SW が制御を取ったら 1回リロードする
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (swReloading) return;
        swReloading = true;
        location.reload();
      });
    }
    navigator.serviceWorker.register("sw.js" + ASSET_Q, { updateViaCache: "none" }).then((reg) => {
      const upd = () => { try { reg.update(); } catch (err) {} };
      upd();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") upd();
      });
    }).catch(() => {});
  }

  window.__mazeDebug = {
    triggerLandmarkFx(id) {
      if (!level || !level.landmarks) return false;
      const lm = level.landmarks.find((x) => x.id === id || x.name === id);
      if (!lm) return false;
      playLandmarkFx(lm);
      return true;
    },
    getTrain() {
      if (!train) return null;
      const cars = [];
      for (let i = 0; i < TRAIN_LEN; i++) { const q = carPos(i); cars.push({ x: q.x, y: q.y }); }
      return {
        rect: { x: train.rect.x, y: train.rect.y, w: train.rect.w, h: train.rect.h },
        ring: train.ring.map((t) => ({ x: t[0], y: t[1] })),
        loopTiles: train.ring.length,
        pathLength: train.curve.L,
        length: TRAIN_LEN,
        s: train.s,
        speed: train.speed,
        playerSpeed: PLAYER_SPEED,
        bikeSpeed: PLAYER_SPEED * 2,
        currentPlayerSpeed: currentPlayerSpeed(),
        ratio: train.speed / PLAYER_SPEED,
        cars,
        riding: train.riding,
        rideCar: train.rideCar,
        cooldown: train.cooldown,
        cooldownSecs: TRAIN_COOLDOWN,
        dots: level.dots.size,
        score: score,
      };
    },
    setTrainS(v) { if (train) train.s = v; },
    getPlayerRaw() { return player ? { x: player.x, y: player.y, dir: player.dir && player.dir.name } : null; },
    getBikeRaw() { return { t: bikeT }; },
    isCaught() { return !!dying; },
    endBike() { endBike(); },
    assetVer() { return ASSET_VER; },
    horseImageReady() { return !!horseImgReady; },
    getHorses() {
      return horses.map((h) => ({ x: h.x, y: h.y, face: h.face, speed: h.speed, onLoop: !!h.loop, drawTiles: HORSE_DRAW_TILES }));
    },
    creatureImageReady() { return !!creatureImgReady; },
    getEnemyColors() {
      return (enemies || []).map((e) => ({
        id: e.id,
        bow: e.color,
        scare: "#7ad0ff",
        body: poopBrown(e.id),
        bodyDark: POOP_BROWN_DARK,
        bodyLight: POOP_BROWN_LIGHT,
        outline: POOP_BROWN_OUTLINE,
        eaten: !!e.eaten,
        x: e.x,
        y: e.y,
      }));
    },
    getCreature() {
      if (!creature) return null;
      const x0 = Math.floor(creature.x + 1e-6);
      const y0 = Math.floor(creature.y + 1e-6);
      return {
        x: creature.x,
        y: creature.y,
        speed: creature.speed,
        playerSpeed: PLAYER_SPEED,
        bikeSpeed: PLAYER_SPEED * 2,
        ratio: creature.speed / PLAYER_SPEED,
        horseBaseSpeed: HORSE_BASE_SPEED,
        horseDrawTiles: HORSE_DRAW_TILES,
        size: CREATURE_SIZE,
        name: CREATURE_NAME,
        dir: creature.dir,
        mode: creature.mode || "chase",
        modeT: creature.modeT || 0,
        lifeT: creature.lifeT || 0,
        chaseSecs: CREATURE_CHASE_SECS,
        randomSecs: CREATURE_RANDOM_SECS,
        cycleSecs: CREATURE_CYCLE_SECS,
        formT: creatureFormT,
        formSecs: CREATURE_FORM_SECS,
        formActive: creatureFormT > 0,
        cyclePaused: creatureFormT > 0,
        overlapping: playerHitsCreature(),
        center: { x: creature.x + CREATURE_SIZE / 2, y: creature.y + CREATURE_SIZE / 2 },
        goal: creature.goal ? { x: creature.goal.x, y: creature.goal.y } : null,
        footprint: (() => {
          const cells = [];
          for (let ty = 0; ty < CREATURE_SIZE; ty++) {
            for (let tx = 0; tx < CREATURE_SIZE; tx++) cells.push({ x: x0 + tx, y: y0 + ty });
          }
          return cells;
        })(),
      };
    },
    placeCreature(x, y) {
      if (!creature) return false;
      if (!creatureFootprintOk(x, y)) return false;
      creature.x = x;
      creature.y = y;
      return true;
    },
    setCreatureDir(name) {
      const d = DIRS[name];
      if (!creature || !d) return false;
      creature.dir = { x: d.x, y: d.y };
      return true;
    },
    setCreatureMode(mode, t) {
      if (!creature) return false;
      creature.mode = mode === "chase" ? "chase" : "random";
      creature.modeT = t != null ? Math.max(0, t) : (creature.modeT || 0);
      const base = creature.mode === "chase" ? 0 : CREATURE_CHASE_SECS;
      creature.lifeT = base + creature.modeT;
      pickCreatureDir();
      return creature.mode;
    },
    getCreatureForm() {
      return {
        t: creatureFormT,
        active: creatureFormT > 0,
        secs: CREATURE_FORM_SECS,
        touching: creatureFormTouching,
        overlapping: playerHitsCreature(),
        msg: el.message ? el.message.textContent : "",
        msgT: msgT,
      };
    },
    setCreatureForm(t) {
      creatureFormT = Math.max(0, t || 0);
      if (creatureFormT <= 0) {
        creatureFormTouching = false;
        if (creature) tickCreatureMode(0);
      } else {
        applyCreatureFormMode();
      }
      return creatureFormT;
    },
    getFxState() {
      return {
        active: !!(el.fx && el.fx.classList.contains("active")),
        label: el.fxLabel ? el.fxLabel.innerText : "",
        occupying: occupyingLm,
        until: fxActiveUntil,
        reduced: prefersReducedMotion(),
      };
    },
    getLayout() {
      const c = el.canvas;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const cssW = c.clientWidth;
      const cssH = c.clientHeight;
      return {
        landscape: document.documentElement.classList.contains("landscape"),
        viewW: viewW,
        viewH: viewH,
        tile: tile,
        cssW: cssW,
        cssH: cssH,
        bufW: c.width,
        bufH: c.height,
        dpr: dpr,
        stretchX: cssW && c.width ? cssW / (c.width / dpr) : 0,
        stretchY: cssH && c.height ? cssH / (c.height / dpr) : 0,
      };
    },
    getState() {
      if (!player || !level) return null;
      const scr = worldToScreen(player.x, player.y);
      return {
        mode: mode,
        stageId: stageId,
        x: player.x,
        y: player.y,
        dir: player.dir && player.dir.name,
        face: player.face && player.face.name,
        want: wantDir && wantDir.name,
        screenX: scr.x,
        screenY: scr.y,
        camX: camX,
        camY: camY,
        tile: tile,
        viewW: viewW,
        viewH: viewH,
        graceT: graceT,
        enemySpeeds: { ...ENEMY_SPEED },
        playerSpeed: PLAYER_SPEED,
        score: score,
        eatStreak: eatStreak,
        powerT: powerT,
        bikeT: bikeT,
        dying: !!dying,
        enemies: enemies.map((en) => ({
          id: en.id,
          x: en.x,
          y: en.y,
          dir: en.dir && en.dir.name,
          eaten: !!en.eaten,
          home: en.home ? { x: en.home.x, y: en.home.y } : null,
        })),
      };
    },
    place(x, y) {
      if (!player) return;
      if (train) { train.riding = false; train.ignore = null; }
      player.x = x;
      player.y = y;
      player.dir = null;
      wantDir = null;
      inputSource = null;
    },
    setWant(name) { setWant(name, "key"); },
    clearWant() { wantDir = null; inputSource = null; },
    freezeCamera(on) { debugFreezeCam = !!on; },
    snapCamera() {
      if (!level || !player) return;
      const saved = debugFreezeCam;
      debugFreezeCam = false;
      const vw = viewW / tile, vh = viewH / tile;
      let cx = player.x + 0.5 - vw / 2;
      let cy = player.y + 0.5 - vh / 2;
      cx = Math.max(0, Math.min(level.w - vw, cx));
      cy = Math.max(0, Math.min(level.h - vh, cy));
      if (level.w * tile < viewW) cx = -(viewW - level.w * tile) / 2 / tile;
      if (level.h * tile < viewH) cy = -(viewH - level.h * tile) / 2 / tile;
      camX = cx;
      camY = cy;
      debugFreezeCam = saved;
    },
    freezeEnemies(on) { debugFreezeEnemies = !!on; },
    invincible(on) { debugInvincible = !!on; },
    isWalkable(x, y, who) {
      if (!level) return false;
      return !isWallFor(level, Math.round(x), Math.round(y), who || "player");
    },
    getAreaLabels() {
      if (!level || !level.areaLabels) return [];
      return level.areaLabels.map((lb) => ({ id: lb.id, name: lb.name, kind: lb.kind, x: lb.x, y: lb.y }));
    },
    getLandmarks() {
      if (!level || !level.landmarks) return [];
      return level.landmarks.map((lm) => ({
        id: lm.id, name: lm.name, x: lm.x, y: lm.y, kind: lm.kind, role: lm.role,
        bonus: lm.bonus, visited: !!lm.visited, safe: !!(level.safe && level.safe.has(lm.x + "," + lm.y)),
      }));
    },
    getCell(x, y) {
      if (!level) return null;
      const k = x + "," + y;
      return {
        x, y,
        wallPlayer: isWallFor(level, x, y, "player"),
        wallEnemy: isWallFor(level, x, y, "enemy"),
        char: cellAt(level, x, y),
        dot: level.dots.has(k),
        power: level.power.has(k),
        noEnemy: !!(level.noEnemy && level.noEnemy.has(k)),
        safe: !!(level.safe && level.safe.has(k)),
      };
    },
    getRacecourse() {
      if (!level) return null;
      return {
        gate: level.racecourseGate,
        noEnemyCount: level.noEnemy ? level.noEnemy.size : 0,
        noEnemy: level.noEnemy ? Array.from(level.noEnemy) : [],
        inside: !!(player && inNoEnemy(player.x, player.y)),
        message: el.message ? el.message.textContent : "",
        dots: level.dots.size,
        power: level.power.size,
        connected: connectedOk(level, level.start),
      };
    },
    canMove(x, y, name) {
      const d = DIRS[name];
      if (!d || !level) return false;
      return !isWallFor(level, Math.round(x) + d.x, Math.round(y) + d.y, "player");
    },
    findCell(name, run) {
      const d = DIRS[name];
      if (!d || !level) return null;
      const need = run == null ? 2 : run;
      const sx = Math.round(level.start.x), sy = Math.round(level.start.y);
      let best = null, bestD = 1e9;
      for (let y = 0; y < level.h; y++) {
        for (let x = 0; x < level.w; x++) {
          if (isWallFor(level, x, y, "player")) continue;
          let ok = true;
          for (let i = 1; i <= need; i++) {
            if (isWallFor(level, x + d.x * i, y + d.y * i, "player")) { ok = false; break; }
          }
          if (!ok) continue;
          const dist = Math.abs(x - sx) + Math.abs(y - sy);
          if (dist < bestD) {
            bestD = dist;
            best = { x: x, y: y };
          }
        }
      }
      return best;
    },
    findTurn(along, turn) {
      const a = DIRS[along], t = DIRS[turn];
      if (!a || !t || !level) return null;
      const sx = Math.round(level.start.x), sy = Math.round(level.start.y);
      let best = null, bestD = 1e9;
      for (let y = 0; y < level.h; y++) {
        for (let x = 0; x < level.w; x++) {
          if (isWallFor(level, x, y, "player")) continue;
          if (isWallFor(level, x + a.x, y + a.y, "player")) continue;
          // along is open on this cell, turn is blocked here, but open on the next along cell
          if (!isWallFor(level, x + t.x, y + t.y, "player")) continue;
          if (isWallFor(level, x + a.x + t.x, y + a.y + t.y, "player")) continue;
          const dist = Math.abs(x - sx) + Math.abs(y - sy);
          if (dist < bestD) {
            bestD = dist;
            best = { x: x, y: y };
          }
        }
      }
      return best;
    },
    worldToScreen: worldToScreen,
    setFace(name) {
      if (!player || !DIRS[name]) return;
      player.face = DIRS[name];
      player.dir = null;
      wantDir = null;
    },
    setMouth(t) { mouth = t; },
    setDying(on, t) { dying = !!on; dieT = t == null ? 1 : t; },
    forceCatch() { return beginCaught(); },
    getBikeState() {
      return {
        bikeT: bikeT,
        percent: bikePercent(),
        active: bikeT > 0,
        frightActive: frightActive(),
        speed: currentPlayerSpeed(),
        baseSpeed: PLAYER_SPEED,
        occupying: occupyingLm,
        x: player ? player.x : null,
        y: player ? player.y : null,
        dir: player && player.dir ? player.dir.name : null,
        hud: !!(el.bikeHud && !el.bikeHud.hidden),
        msg: el.message ? el.message.textContent : "",
      };
    },
    startBike() { startBike(); return this.getBikeState(); },
    setPower(t) { powerT = Math.max(0, t || 0); if (powerT <= 0 && bikeT <= 0) eatStreak = 0; },
    setGrace(t) { graceT = Math.max(0, t || 0); },
    setFlash(t) { flash = t || 0; },
    placeEnemy(i, x, y, dir) {
      const e = enemies[i];
      if (!e) return false;
      e.x = x; e.y = y;
      e.eaten = false;
      e.passedThisTile = false;
      if (dir && DIRS[dir]) e.dir = DIRS[dir];
      return true;
    },
    getCaughtFxState() {
      return {
        active: !!(el.caughtFx && el.caughtFx.classList.contains("active")),
        label: el.caughtLabel ? el.caughtLabel.textContent : "",
        dying: dying,
        dieT: dieT,
        lives: lives,
        graceT: graceT,
        until: caughtActiveUntil,
        reduced: prefersReducedMotion(),
      };
    },
    redraw() { draw(); },
    step(seconds) {
      let left = seconds;
      const slice = 1 / 60;
      while (left > 0.0001) {
        const dt = Math.min(slice, left);
        if (msgT > 0) {
          msgT -= dt;
          if (msgT <= 0 && el.message) el.message.textContent = "";
        }
        flash += dt;
        mouth += dt;
        if (mode === "play" && level) {
          updateHorses(dt);
          updateCreature(dt);
          updateTrain(dt);
          if (dying) {
            afterDeath(dt);
          } else {
            if (graceT > 0) graceT -= dt;
            tickBike(dt);
            if (powerT > 0) {
              powerT -= dt;
              if (powerT <= 0 && bikeT <= 0) eatStreak = 0;
            }
            updatePlayer(dt);
            if (mode === "play") {
              updateEnemies(dt);
              collide();
            }
            tickCreatureForm(dt);
            if (!debugFreezeCam) updateCamera();
          }
        }
        left -= dt;
      }
      draw();
    },
  };

  function boot() {
    layout();
    setUI("title");
    draw();
    raf = requestAnimationFrame(frame);
    // じどうスタート（がぞうさつえいよう）
    const q = new URLSearchParams(location.search);
    const auto = q.get("stage");
    if (auto === "classic" || auto === "nigawa") {
      setTimeout(() => startStage(auto), 80);
    }
  }

  fetch("nigawa-maze.json" + ASSET_Q)
    .then((r) => {
      if (!r.ok) throw new Error("maze json " + r.status);
      return r.json();
    })
    .then((data) => {
      nigawaData = data;
      boot();
    })
    .catch((err) => {
      console.error(err);
      nigawaData = null;
      boot();
    });
})();
