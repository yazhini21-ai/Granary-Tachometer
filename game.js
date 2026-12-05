// Silo-Chute Tachometer - Main Game Engine
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const appWrapper = document.getElementById("app-wrapper");
const canvasContainer = document.getElementById("canvas-container");

// Game State Management
const STATE = {
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  WIN: "WIN",
  GAMEOVER: "GAMEOVER"
};

let gameState = STATE.MENU;
let currentLevelIndex = 0;
let levelData = null;

// Movement Budget & Progress
let movesRemaining = 0;
let outOfMovesTimer = 0;
let exactMatchesCount = 0;
let stepAccumulator = 0; // Tracks horizontal distance to deduct 1 move per grid step
const STEP_DISTANCE = 95;
const OUT_OF_MOVES_GRACE_SECONDS = 3;
const BEST_RESULTS_STORAGE_KEY = "granary-tachometer-best-results-v1";

// Active Tachometer Interaction
let activeTach = null;
let nearbyTach = null;

// Visual Effects & Timers
let particles = [];
let floatingTexts = [];
let winHoldTimer = 0; // Brief confirmation delay when all flywheels drop below redline
let invulnTimer = 0;
let knockbackTimer = 0;
let lastTime = 0;
let physicsAccumulator = 0;
const FIXED_STEP = 1 / 60;
const COYOTE_TIME_SECONDS = 0.1;
const JUMP_BUFFER_SECONDS = 0.12;
let coyoteTimer = 0;
let jumpBufferTimer = 0;

// Input Tracking
const keys = {};
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Player Object
const player = {
  x: 100,
  y: 500,
  w: 34,
  h: 52,
  vx: 0,
  vy: 0,
  speed: 270,
  jumpForce: -600,
  gravity: 1380,
  onGround: false,
  facing: 1,
  walkCycle: 0,
  health: 100
};

// UI Element References
const hudEl = document.getElementById("hud");
const hudLevel = document.getElementById("hud-level");
const hudMoves = document.getElementById("hud-moves");
const hudMatches = document.getElementById("hud-matches");
const hudTach = document.getElementById("hud-tach");
const hudFlywheel = document.getElementById("hud-flywheel");
const hudHealth = document.getElementById("hud-health");
const gameLiveEl = document.getElementById("game-live");

const tachPanel = document.getElementById("tach-panel");
const tachTitle = document.getElementById("tach-title");
const tachCurrentVal = document.getElementById("tach-current-val");
const tachTargetVal = document.getElementById("tach-target-val");
const tachFlywheelStatus = document.getElementById("tach-flywheel-status");

const screenMenu = document.getElementById("screen-menu");
const screenPause = document.getElementById("screen-pause");
const screenWin = document.getElementById("screen-win");
const screenGameover = document.getElementById("screen-gameover");

function fitCanvasToViewport() {
  const wrapperStyle = getComputedStyle(appWrapper);
  const containerStyle = getComputedStyle(canvasContainer);
  const horizontalPadding = parseFloat(wrapperStyle.paddingLeft) + parseFloat(wrapperStyle.paddingRight);
  const verticalPadding = parseFloat(wrapperStyle.paddingTop) + parseFloat(wrapperStyle.paddingBottom);
  const horizontalBorder = parseFloat(containerStyle.borderLeftWidth) + parseFloat(containerStyle.borderRightWidth);
  const verticalBorder = parseFloat(containerStyle.borderTopWidth) + parseFloat(containerStyle.borderBottomWidth);
  const hudHeight = hudEl.classList.contains("hidden") ? 0 : hudEl.getBoundingClientRect().height;
  const availableWidth = appWrapper.clientWidth - horizontalPadding;
  const availableHeight = appWrapper.clientHeight - verticalPadding - hudHeight;
  const scale = Math.min(
    (availableWidth - horizontalBorder) / canvas.width,
    (availableHeight - verticalBorder) / canvas.height
  );

  if (scale <= 0) return;

  canvasContainer.style.width = `${canvas.width * scale + horizontalBorder}px`;
  canvasContainer.style.height = `${canvas.height * scale + verticalBorder}px`;
}

// Deep-clone level template to reset cleanly
function loadLevel(index) {
  currentLevelIndex = index;
  const template = LEVELS[index];

  levelData = {
    id: template.id,
    name: template.name,
    moveBudget: template.moveBudget,
    refundAmount: template.refundAmount,
    tutorialHints: template.tutorialHints.map(h => ({ ...h })),
    platforms: template.platforms.map(p => ({ ...p })),
    silos: template.silos.map(s => ({ ...s })),
    hazards: template.hazards.map(hz => ({ ...hz, augerAngle: 0 })),
    tachometers: template.tachometers.map(t => ({ ...t, refundClaimed: false })),
    flywheels: template.flywheels.map(fw => ({
      ...fw,
      angle: 0,
      currentRpm: 0,
      safe: false
    }))
  };

  player.x = template.playerStart.x;
  player.y = template.playerStart.y;
  player.vx = 0;
  player.vy = 0;
  player.onGround = false;
  player.facing = 1;
  player.walkCycle = 0;
  player.health = 100;

  movesRemaining = template.moveBudget;
  outOfMovesTimer = 0;
  exactMatchesCount = 0;
  stepAccumulator = 0;
  activeTach = null;
  nearbyTach = null;
  particles = [];
  floatingTexts = [];
  winHoldTimer = 0;
  invulnTimer = 0;
  knockbackTimer = 0;
  coyoteTimer = 0;
  jumpBufferTimer = 0;

  closeTachometerPanel();
  recalculateFlywheels();
  updateHUD();
}

function setGameState(newState) {
  gameState = newState;
  screenMenu.classList.toggle("hidden", newState !== STATE.MENU);
  screenPause.classList.toggle("hidden", newState !== STATE.PAUSED);
  screenWin.classList.toggle("hidden", newState !== STATE.WIN);
  screenGameover.classList.toggle("hidden", newState !== STATE.GAMEOVER);
  hudEl.classList.toggle("hidden", newState === STATE.MENU);
  fitCanvasToViewport();
  if (newState === STATE.MENU) gameLiveEl.textContent = "Main menu.";
  else if (newState === STATE.PAUSED) gameLiveEl.textContent = "Shift paused.";
  else if (newState === STATE.PLAYING) gameLiveEl.textContent = "Shift active.";
  else if (newState === STATE.WIN) gameLiveEl.textContent = "Level complete.";
  else if (newState === STATE.GAMEOVER) gameLiveEl.textContent = "Game over.";

  if (newState !== STATE.PLAYING) {
    closeTachometerPanel();
  }
}

function startLevel(index) {
  window.sfx.init();
  loadLevel(index);
  setGameState(STATE.PLAYING);
}

// Flywheel Redline Calculations
function recalculateFlywheels() {
  if (!levelData) return;
  let allSafe = true;

  levelData.flywheels.forEach(fw => {
    fw.currentRpm = Math.round(fw.inputs.reduce((rpm, input) => {
      const tachometer = levelData.tachometers.find(tach => tach.id === input.tachometerId);
      if (!tachometer) {
        throw new Error(`Flywheel ${fw.id} references unknown tachometer ${input.tachometerId}.`);
      }
      return rpm + tachometer.rpm * input.weight;
    }, 0));
    fw.safe = fw.currentRpm < fw.redline;
    if (!fw.safe) allSafe = false;
  });

  return allSafe;
}

// Spawn particle burst on exact tachometer match
function spawnSuccessParticles(x, y) {
  const colors = ["#22c55e", "#eab308", "#f97316", "#ffffff"];
  for (let i = 0; i < 28; i++) {
    const angle = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.3;
    const speed = 90 + Math.random() * 190;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      life: 0.65 + Math.random() * 0.35,
      maxLife: 1.0,
      size: 3 + Math.random() * 4,
      color: colors[i % colors.length]
    });
  }
}

function addFloatingText(x, y, text, color = "#eab308") {
  floatingTexts.push({
    x,
    y,
    text,
    color,
    life: 1.3
  });
}

// Movement Budget Consumption
function consumeMove(amount = 1, reasonX = player.x, reasonY = player.y - 12) {
  movesRemaining = Math.max(0, movesRemaining - amount);
  addFloatingText(reasonX, reasonY, `-${amount} MOVE${amount === 1 ? "" : "S"}`, "#f97316");
  if (movesRemaining === 0 && outOfMovesTimer === 0) {
    outOfMovesTimer = OUT_OF_MOVES_GRACE_SECONDS;
  }
  updateHUD();
}

// Tachometer Interaction & Adjustment
function openTachometerPanel(tach) {
  activeTach = tach;
  tachTitle.textContent = tach.label;
  tachCurrentVal.textContent = `${tach.rpm} RPM`;
  tachTargetVal.textContent = `${tach.targetRpm} RPM`;
  tachCurrentVal.style.color = tach.rpm === tach.targetRpm ? "#22c55e" : "#f1f5f9";
  tachPanel.classList.remove("hidden");
  updateTachometerFlywheelStatus(tach);
  window.sfx.clickTach();
}

function closeTachometerPanel() {
  activeTach = null;
  tachPanel.classList.add("hidden");
}

function updateTachometerFlywheelStatus(tach) {
  tachFlywheelStatus.replaceChildren();
  const connectedFlywheels = levelData.flywheels.filter(flywheel =>
    flywheel.inputs.some(input => input.tachometerId === tach.id)
  );

  connectedFlywheels.forEach(flywheel => {
    const row = document.createElement("div");
    row.className = "tach-flywheel-row";
    const label = document.createElement("span");
    label.textContent = flywheel.label;
    const status = document.createElement("span");
    status.className = flywheel.safe ? "status-safe" : "status-danger";
    status.textContent = `${flywheel.currentRpm} / ${flywheel.redline} RPM`;
    row.append(label, status);
    tachFlywheelStatus.append(row);
  });
}

function adjustTachometer(delta) {
  if (!activeTach || gameState !== STATE.PLAYING) return;

  const prevRpm = activeTach.rpm;
  activeTach.rpm = Math.max(activeTach.minRpm, Math.min(activeTach.maxRpm, activeTach.rpm + delta));
  if (activeTach.rpm === prevRpm) return;

  window.sfx.clickTach();

  // Check exact match status
  if (activeTach.rpm === activeTach.targetRpm && !activeTach.matched) {
    activeTach.matched = true;
    exactMatchesCount++;
    if (!activeTach.refundClaimed) {
      activeTach.refundClaimed = true;
      movesRemaining += levelData.refundAmount;
      outOfMovesTimer = 0;
    }
    window.sfx.exactMatch();
    spawnSuccessParticles(activeTach.x + activeTach.w / 2, activeTach.y + 16);
    addFloatingText(
      activeTach.x + activeTach.w / 2,
      activeTach.y - 14,
      `EXACT MATCH! +${levelData.refundAmount} MOVES`,
      "#22c55e"
    );
  } else if (activeTach.rpm !== activeTach.targetRpm && activeTach.matched) {
    // If player tunes away from a matched tachometer, remove match status
    activeTach.matched = false;
    exactMatchesCount = Math.max(0, exactMatchesCount - 1);
  }

  tachCurrentVal.textContent = `${activeTach.rpm} RPM`;
  tachCurrentVal.style.color = activeTach.rpm === activeTach.targetRpm ? "#22c55e" : "#f1f5f9";

  recalculateFlywheels();
  updateTachometerFlywheelStatus(activeTach);
  updateHUD();
}

// HUD Updates
function updateHUD() {
  if (!levelData) return;
  hudLevel.textContent = `${levelData.id} / ${LEVELS.length}`;
  hudMoves.textContent = movesRemaining === 0 && outOfMovesTimer > 0
    ? `0 (${outOfMovesTimer.toFixed(1)}s)`
    : `${movesRemaining}`;
  hudMoves.className = "hud-value " + (movesRemaining <= 3
    ? "status-danger low-move-pulse"
    : "accent-orange");

  const totalTachs = levelData.tachometers.length;
  hudMatches.textContent = `${exactMatchesCount} / ${totalTachs}`;

  if (activeTach) {
    hudTach.textContent = `${activeTach.id}: ${activeTach.rpm} RPM`;
  } else if (nearbyTach) {
    hudTach.textContent = `${nearbyTach.id} [PRESS E]`;
  } else {
    hudTach.textContent = "NONE";
  }

  const allSafe = levelData.flywheels.every(fw => fw.safe);
  hudFlywheel.textContent = allSafe ? "SAFE (< REDLINE)" : "OVER REDLINE!";
  hudFlywheel.className = "hud-value " + (allSafe ? "status-safe" : "status-danger");

  hudHealth.textContent = `${player.health}%`;
  hudHealth.className = "hud-value " + (player.health > 40 ? "status-safe" : "status-danger");

  const liveStatus = `Level ${levelData.id}. ${movesRemaining} moves remaining. ` +
    `${exactMatchesCount} exact matches. ${hudFlywheel.textContent} ` +
    `Integrity ${player.health}%. ${activeTach ? `Tachometer ${activeTach.id}: ${activeTach.rpm} RPM.` : ""}`;
  if (gameLiveEl.textContent !== liveStatus) gameLiveEl.textContent = liveStatus;
}

// AABB Overlap Helper
function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

// Trigger Win or Lose Screens
function loadBestResults() {
  try {
    const saved = window.localStorage.getItem(BEST_RESULTS_STORAGE_KEY);
    if (saved === null) return {};

    const results = JSON.parse(saved);
    if (!results || typeof results !== "object" || Array.isArray(results)) {
      throw new TypeError("Saved best results must be an object keyed by level id.");
    }
    return results;
  } catch (error) {
    console.error("Unable to load saved best results.", error);
    return {};
  }
}

function isValidBestResult(result) {
  return result &&
    Number.isInteger(result.movesRemaining) && result.movesRemaining >= 0 &&
    Number.isInteger(result.exactMatches) && result.exactMatches >= 0 &&
    Number.isInteger(result.health) && result.health >= 0 && result.health <= 100;
}

function isBetterResult(candidate, current) {
  if (!isValidBestResult(current)) return true;
  if (candidate.movesRemaining !== current.movesRemaining) {
    return candidate.movesRemaining > current.movesRemaining;
  }
  if (candidate.health !== current.health) return candidate.health > current.health;
  return candidate.exactMatches > current.exactMatches;
}

function recordBestResult(levelId, result) {
  const results = loadBestResults();
  const previous = results[levelId];
  if (!isBetterResult(result, previous)) return previous;

  results[levelId] = result;
  try {
    window.localStorage.setItem(BEST_RESULTS_STORAGE_KEY, JSON.stringify(results));
  } catch (error) {
    console.error("Unable to save best results.", error);
  }
  return result;
}

function appendWinStat(container, label, value) {
  const pill = document.createElement("div");
  pill.className = "stat-pill";
  pill.append(`${label}: `);
  const strong = document.createElement("strong");
  strong.textContent = value;
  pill.append(strong);
  container.append(pill);
}

function triggerWin() {
  window.sfx.win();
  const isFinal = currentLevelIndex === LEVELS.length - 1;
  const completedLevel = levelData.name.split(" – ")[0];
  document.getElementById("win-title").textContent = `${completedLevel.toUpperCase()} COMPLETE`;
  document.getElementById("win-message").textContent =
    `All coupled flywheels in ${completedLevel} stabilized below redline limits.`;

  const statsEl = document.getElementById("win-stats");
  const bestResult = recordBestResult(levelData.id, {
    movesRemaining,
    exactMatches: exactMatchesCount,
    health: player.health
  });
  statsEl.replaceChildren();
  appendWinStat(statsEl, "Moves Left", `${movesRemaining}`);
  appendWinStat(statsEl, "Exact Matches", `${exactMatchesCount}/${levelData.tachometers.length}`);
  appendWinStat(statsEl, "Integrity", `${player.health}%`);
  const bestMatchLabel = bestResult.exactMatches === 1 ? "match" : "matches";
  const bestMoveLabel = bestResult.movesRemaining === 1 ? "move" : "moves";
  appendWinStat(
    statsEl,
    "Best Run",
    `${bestResult.movesRemaining} ${bestMoveLabel} left / ${bestResult.exactMatches} exact ${bestMatchLabel} / ${bestResult.health}%`
  );

  const nextBtn = document.getElementById("btn-next-level");
  nextBtn.textContent = isFinal ? "PLAY AGAIN (LEVEL 1)" : "PROCEED TO LEVEL 2";
  setGameState(STATE.WIN);
  gameLiveEl.textContent = `${completedLevel} complete.`;
}

function triggerGameOver(reason) {
  window.sfx.lose();
  document.getElementById("gameover-reason").textContent = reason;
  setGameState(STATE.GAMEOVER);
  gameLiveEl.textContent = `Game over. ${reason}`;
}

// Main Physics & Logic Update
function update(dt) {
  if (gameState !== STATE.PLAYING || !levelData) return;

  if (movesRemaining === 0 && outOfMovesTimer > 0) {
    outOfMovesTimer = Math.max(0, outOfMovesTimer - dt);
  }
  jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);
  coyoteTimer = player.onGround
    ? COYOTE_TIME_SECONDS
    : Math.max(0, coyoteTimer - dt);
  if (invulnTimer > 0) invulnTimer -= dt;
  if (knockbackTimer > 0) knockbackTimer = Math.max(0, knockbackTimer - dt);

  // Update moving hazards (clogged auger hoppers)
  levelData.hazards.forEach(hz => {
    if (!prefersReducedMotion.matches) hz.augerAngle += dt * (hz.vx !== 0 ? 7 : 1.8);
    if (hz.vx !== 0) {
      hz.x += hz.vx * dt;
      if (hz.x <= hz.minX) {
        hz.x = hz.minX;
        hz.vx = Math.abs(hz.vx);
      } else if (hz.x + hz.w >= hz.maxX) {
        hz.x = hz.maxX - hz.w;
        hz.vx = -Math.abs(hz.vx);
      }
    }
  });

  // Update flywheel rotation speeds proportional to their calculated RPM
  levelData.flywheels.forEach(fw => {
    if (!prefersReducedMotion.matches) {
      const radPerSec = (fw.currentRpm / 60) * 0.7;
      fw.angle = (fw.angle + radPerSec * dt) % (Math.PI * 2);
    }
  });

  // Player Movement (disabled while tuning tachometer panel so A/D tunes dials cleanly)
  let moveDir = 0;
  const isKnockedBack = knockbackTimer > 0;
  if (!activeTach && !isKnockedBack && movesRemaining > 0) {
    if (keys["ArrowLeft"] || keys["KeyA"]) moveDir -= 1;
    if (keys["ArrowRight"] || keys["KeyD"]) moveDir += 1;
  }

  if (!isKnockedBack) player.vx = moveDir * player.speed;
  if (isKnockedBack && player.vx !== 0) {
    player.facing = Math.sign(player.vx);
    if (!prefersReducedMotion.matches) player.walkCycle += dt * 11;
  } else if (moveDir !== 0) {
    player.facing = moveDir;
    if (!prefersReducedMotion.matches) player.walkCycle += dt * 11;
  } else {
    player.walkCycle = 0;
  }

  // Horizontal Movement & Move Budget Tracking
  const prevX = player.x;
  player.x += player.vx * dt;
  player.x = Math.max(12, Math.min(canvas.width - player.w - 12, player.x));

  const dx = Math.abs(player.x - prevX);
  if (dx > 0 && player.onGround) {
    stepAccumulator += dx;
    if (stepAccumulator >= STEP_DISTANCE) {
      stepAccumulator -= STEP_DISTANCE;
      window.sfx.step();
      consumeMove(1);
    }
  }

  // Horizontal Platform Collision
  levelData.platforms.forEach(plat => {
    if (rectsOverlap(player, plat)) {
      if (player.vx > 0) player.x = plat.x - player.w;
      else if (player.vx < 0) player.x = plat.x + plat.w;
    }
  });

  if (jumpBufferTimer > 0 && coyoteTimer > 0 && movesRemaining > 0 && !activeTach) {
    player.vy = player.jumpForce;
    player.onGround = false;
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    window.sfx.jump();
    consumeMove(1);
  }

  // Gravity & Vertical Movement
  player.vy += player.gravity * dt;
  player.y += player.vy * dt;
  player.onGround = false;

  levelData.platforms.forEach(plat => {
    if (rectsOverlap(player, plat)) {
      if (player.vy > 0) {
        player.y = plat.y - player.h;
        player.vy = 0;
        player.onGround = true;
      } else if (player.vy < 0) {
        player.y = plat.y + plat.h;
        player.vy = 0;
      }
    }
  });

  // Check nearby tachometer
  nearbyTach = null;
  const interactZone = {
    x: player.x - 16,
    y: player.y - 10,
    w: player.w + 32,
    h: player.h + 20
  };
  levelData.tachometers.forEach(tach => {
    if (rectsOverlap(interactZone, tach)) {
      nearbyTach = tach;
    }
  });

  // Hazard Collision Detection (Clogged Auger Hoppers)
  levelData.hazards.forEach(hz => {
    if (rectsOverlap(player, hz) && invulnTimer <= 0) {
      window.sfx.hazard();
      player.health = Math.max(0, player.health - 50);
      invulnTimer = 1.1;
      knockbackTimer = 0.25;
      player.vy = -340;
      player.vx = player.x < hz.x ? -220 : 220;
      addFloatingText(player.x + player.w / 2, player.y - 12, "AUGER JAM HIT! -50%", "#ef4444");
      updateHUD();

      if (player.health <= 0) {
        triggerGameOver("Player incapacitated by a clogged auger hopper!");
        return;
      }
    }
  });
  if (gameState !== STATE.PLAYING) return;

  // Update Particles & Floating Text
  particles.forEach(p => {
    if (!prefersReducedMotion.matches) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
    }
    p.life -= dt;
  });
  particles = particles.filter(p => p.life > 0);

  floatingTexts.forEach(ft => {
    if (!prefersReducedMotion.matches) ft.y -= 36 * dt;
    ft.life -= dt;
  });
  floatingTexts = floatingTexts.filter(ft => ft.life > 0);

  // Check Win Condition (All flywheels below redline)
  const allSafe = recalculateFlywheels();
  if (allSafe) {
    winHoldTimer += dt;
    if (winHoldTimer >= 0.75) {
      triggerWin();
      return;
    }
  } else {
    winHoldTimer = 0;
    // Check Lose Condition (Out of moves while flywheels still over redline)
    if (movesRemaining <= 0 && outOfMovesTimer <= 0) {
      triggerGameOver("Movement budget exhausted before stabilizing all flywheels below redline!");
      return;
    }
  }

  updateHUD();
}

// ==========================================
// RENDERING PIPELINE (2D Industrial Art)
// ==========================================
function drawBackground() {
  // Deep industrial steel wall gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, "#171c21");
  bgGrad.addColorStop(1, "#222930");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle structural steel grid beams
  ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
  ctx.lineWidth = 2;
  for (let x = 0; x < canvas.width; x += 160) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 120) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Terraced Grain Silos in background
  levelData.silos.forEach(silo => {
    // Silo body
    const siloGrad = ctx.createLinearGradient(silo.x, 0, silo.x + silo.w, 0);
    siloGrad.addColorStop(0, "#2b1d14");
    siloGrad.addColorStop(0.5, "#3f2b1d");
    siloGrad.addColorStop(1, "#241810");
    ctx.fillStyle = siloGrad;
    ctx.fillRect(silo.x, silo.y, silo.w, silo.h);

    // Conical hopper cap
    ctx.beginPath();
    ctx.moveTo(silo.x - 8, silo.y);
    ctx.lineTo(silo.x + silo.w / 2, silo.y - 42);
    ctx.lineTo(silo.x + silo.w + 8, silo.y);
    ctx.closePath();
    ctx.fillStyle = "#4a5562";
    ctx.fill();

    // Steel reinforcement bands
    ctx.fillStyle = "#47525e";
    for (let by = silo.y + 50; by < silo.y + silo.h; by += 85) {
      ctx.fillRect(silo.x - 3, by, silo.w + 6, 8);
    }

    // Silo stencil label
    ctx.fillStyle = "rgba(234, 179, 8, 0.7)";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.fillText(silo.label, silo.x + silo.w / 2, silo.y + 34);
  });
}

function drawTransmissionShafts() {
  // Draw drive belts/shafts connecting tachometers to coupled flywheels
  ctx.save();
  levelData.flywheels.forEach(fw => {
    fw.inputs.forEach(input => {
      const tach = levelData.tachometers.find(item => item.id === input.tachometerId);
      if (!tach) {
        throw new Error(`Flywheel ${fw.id} references unknown tachometer ${input.tachometerId}.`);
      }

      ctx.strokeStyle = fw.safe ? "rgba(34, 197, 94, 0.24)" : "rgba(239, 68, 68, 0.28)";
      ctx.lineWidth = 1 + input.weight * 4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(tach.x + tach.w / 2, tach.y + 18);
      ctx.lineTo(fw.x, fw.y);
      ctx.stroke();
    });
  });
  ctx.restore();
}

function drawFlywheels() {
  levelData.flywheels.forEach(fw => {
    ctx.save();
    ctx.translate(fw.x, fw.y);

    // Status glow ring
    ctx.beginPath();
    ctx.arc(0, 0, fw.radius + 10, 0, Math.PI * 2);
    ctx.fillStyle = fw.safe ? "rgba(34, 197, 94, 0.14)" : "rgba(239, 68, 68, 0.22)";
    ctx.fill();

    // Rotating wheel spokes & rim
    ctx.save();
    ctx.rotate(fw.angle);

    ctx.beginPath();
    ctx.arc(0, 0, fw.radius, 0, Math.PI * 2);
    ctx.lineWidth = 12;
    ctx.strokeStyle = "#4b5563";
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = fw.safe ? "#22c55e" : "#ef4444";
    ctx.stroke();

    // 6 Industrial Spokes
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (fw.radius - 4), Math.sin(a) * (fw.radius - 4));
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#374151";
      ctx.stroke();
    }

    // Center hub
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fillStyle = "#f97316";
    ctx.fill();
    ctx.restore();

    // Readout Plate beneath Flywheel
    const boxW = 154;
    const boxH = 54;
    ctx.fillStyle = "#11161b";
    ctx.strokeStyle = fw.safe ? "#22c55e" : "#ef4444";
    ctx.lineWidth = 2;
    ctx.fillRect(-boxW / 2, fw.radius + 14, boxW, boxH);
    ctx.strokeRect(-boxW / 2, fw.radius + 14, boxW, boxH);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(fw.label, 0, fw.radius + 28);

    ctx.fillStyle = fw.safe ? "#22c55e" : "#ef4444";
    ctx.font = "bold 13px monospace";
    ctx.fillText(`${fw.currentRpm} / ${fw.redline} RPM`, 0, fw.radius + 43);

    const gaugeWidth = 110;
    const gaugeY = fw.radius + 50;
    const gaugeMaximum = fw.redline * 1.25;
    const gaugeFill = Math.min(1, fw.currentRpm / gaugeMaximum) * gaugeWidth;
    const redlineX = -gaugeWidth / 2 + (fw.redline / gaugeMaximum) * gaugeWidth;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-gaugeWidth / 2, gaugeY, gaugeWidth, 6);
    ctx.fillStyle = fw.safe ? "#22c55e" : "#ef4444";
    ctx.fillRect(-gaugeWidth / 2, gaugeY, gaugeFill, 6);
    ctx.fillStyle = "#eab308";
    ctx.fillRect(redlineX - 1, gaugeY - 2, 2, 10);

    ctx.restore();
  });
}

function drawPlatforms() {
  levelData.platforms.forEach(plat => {
    if (plat.type === "floor") {
      ctx.fillStyle = "#262d35";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      // Hazard yellow/black caution stripe along floor top
      ctx.fillStyle = "#eab308";
      ctx.fillRect(plat.x, plat.y, plat.w, 8);
      ctx.fillStyle = "#181c20";
      for (let sx = 0; sx < plat.w; sx += 36) {
        ctx.fillRect(sx, plat.y, 18, 8);
      }
    } else {
      // Steel catwalk platform
      ctx.fillStyle = "#3b4652";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);

      // Rivets
      ctx.fillStyle = "#94a3b8";
      for (let rx = plat.x + 12; rx < plat.x + plat.w - 8; rx += 28) {
        ctx.beginPath();
        ctx.arc(rx, plat.y + plat.h / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function drawTachometers() {
  levelData.tachometers.forEach(tach => {
    const isNear = nearbyTach && nearbyTach.id === tach.id;
    const isActive = activeTach && activeTach.id === tach.id;

    // Silo chute pipe feeding into tachometer
    ctx.fillStyle = "#333d47";
    ctx.fillRect(tach.x + 14, tach.y - 45, 20, 45);

    // Tachometer housing
    ctx.fillStyle = tach.matched ? "#163322" : "#1f262e";
    ctx.strokeStyle = isActive
      ? "#eab308"
      : tach.matched
      ? "#22c55e"
      : isNear
      ? "#f97316"
      : "#64748b";
    ctx.lineWidth = isNear || isActive ? 3 : 2;
    ctx.fillRect(tach.x, tach.y, tach.w, tach.h);
    ctx.strokeRect(tach.x, tach.y, tach.w, tach.h);

    // Dial face
    const cx = tach.x + tach.w / 2;
    const cy = tach.y + 22;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.fillStyle = "#0f1317";
    ctx.fill();
    ctx.strokeStyle = tach.matched ? "#22c55e" : "#eab308";
    ctx.lineWidth = 2;
    ctx.stroke();

    const targetRatio = (tach.targetRpm - tach.minRpm) / (tach.maxRpm - tach.minRpm);
    const targetAngle = Math.PI * 0.75 + targetRatio * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(targetAngle) * 10, cy + Math.sin(targetAngle) * 10);
    ctx.lineTo(cx + Math.cos(targetAngle) * 14, cy + Math.sin(targetAngle) * 14);
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Dial needle proportional to RPM
    const ratio = (tach.rpm - tach.minRpm) / (tach.maxRpm - tach.minRpm);
    const needleAngle = Math.PI * 0.75 + ratio * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleAngle) * 12, cy + Math.sin(needleAngle) * 12);
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Digital mini readout & target badge above
    ctx.fillStyle = "#11161b";
    ctx.fillRect(tach.x - 16, tach.y - 34, tach.w + 32, 26);
    ctx.strokeStyle = tach.matched ? "#22c55e" : "#eab308";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tach.x - 16, tach.y - 34, tach.w + 32, 26);

    ctx.fillStyle = tach.matched ? "#22c55e" : "#eab308";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${tach.rpm} / ${tach.targetRpm}`, cx, tach.y - 17);

    if (isNear && !isActive) {
      ctx.fillStyle = "#f97316";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("[E / CLICK]", cx, tach.y - 42);
    }
  });
}

function drawHazards() {
  levelData.hazards.forEach(hz => {
    // Clogged auger hopper trough
    ctx.fillStyle = "#451a1a";
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 2;
    ctx.fillRect(hz.x, hz.y + 10, hz.w, hz.h - 10);
    ctx.strokeRect(hz.x, hz.y + 10, hz.w, hz.h - 10);

    // Spinning jagged auger screw blades on top
    const bladeCount = 4;
    const step = hz.w / bladeCount;
    for (let i = 0; i < bladeCount; i++) {
      const bx = hz.x + i * step + step / 2;
      const by = hz.y + 10 + Math.sin(hz.augerAngle + i) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by + 6);
      ctx.lineTo(bx, by - 7);
      ctx.lineTo(bx + 8, by + 6);
      ctx.closePath();
      ctx.fillStyle = "#f97316";
      ctx.fill();
    }

    // Warning beacon dot
    ctx.fillStyle = "#ef4444";
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.fillText(hz.label, hz.x + hz.w / 2, hz.y - 3);
  });
}

function drawPlayer() {
  if (!prefersReducedMotion.matches && invulnTimer > 0 && Math.floor(invulnTimer * 16) % 2 === 0) return;

  ctx.save();
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  ctx.translate(cx, cy);

  // Legs animation
  const legSwing = Math.sin(player.walkCycle) * 5;
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(-10, 10 + legSwing, 8, 16);
  ctx.fillRect(2, 10 - legSwing, 8, 16);

  // Industrial Coveralls Torso
  ctx.fillStyle = "#f97316";
  ctx.fillRect(-12, -10, 24, 22);

  // Safety vest reflective stripe
  ctx.fillStyle = "#eab308";
  ctx.fillRect(-12, -2, 24, 4);

  // Head
  ctx.fillStyle = "#fed7aa";
  ctx.fillRect(-9, -23, 18, 13);

  // Hardhat
  ctx.fillStyle = "#eab308";
  ctx.beginPath();
  ctx.arc(0, -22, 11, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(-13, -23, 26, 3);

  // Eye visor showing facing direction
  ctx.fillStyle = "#0f172a";
  const eyeX = player.facing === 1 ? 3 : -7;
  ctx.fillRect(eyeX, -19, 4, 4);

  ctx.restore();
}

function drawTutorialHints() {
  if (!levelData.tutorialHints) return;
  levelData.tutorialHints.forEach(hint => {
    ctx.save();
    ctx.font = "bold 12px sans-serif";
    const textWidth = ctx.measureText(hint.text).width;
    ctx.fillStyle = "rgba(15, 20, 25, 0.85)";
    ctx.strokeStyle = "#eab308";
    ctx.lineWidth = 1.5;
    ctx.fillRect(hint.x - 10, hint.y - 18, textWidth + 20, 26);
    ctx.strokeRect(hint.x - 10, hint.y - 18, textWidth + 20, 26);

    ctx.fillStyle = "#fef08a";
    ctx.textAlign = "left";
    ctx.fillText(hint.text, hint.x, hint.y - 1);
    ctx.restore();
  });
}

function drawEffects() {
  particles.forEach(p => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
    ctx.restore();
  });

  floatingTexts.forEach(ft => {
    ctx.save();
    ctx.globalAlpha = Math.min(1, ft.life);
    ctx.fillStyle = ft.color;
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  });
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!levelData) return;

  drawBackground();
  drawTransmissionShafts();
  drawFlywheels();
  drawPlatforms();
  drawTachometers();
  drawHazards();
  drawPlayer();
  drawTutorialHints();
  drawEffects();
}

// Main Animation Loop
function gameLoop(timestamp) {
  const frameTime = Math.min(0.25, (timestamp - lastTime) / 1000 || 0);
  lastTime = timestamp;

  if (gameState === STATE.PLAYING) {
    physicsAccumulator += frameTime;
    while (physicsAccumulator >= FIXED_STEP && gameState === STATE.PLAYING) {
      update(FIXED_STEP);
      physicsAccumulator -= FIXED_STEP;
    }
  } else {
    physicsAccumulator = 0;
  }

  render();

  requestAnimationFrame(gameLoop);
}

// ==========================================
// INPUT & UI EVENT LISTENERS
// ==========================================
window.addEventListener("keydown", e => {
  keys[e.code] = true;

  if (e.repeat && ["Space", "KeyW", "ArrowUp", "KeyE", "KeyR", "Escape", "KeyM"].includes(e.code)) {
    return;
  }

  if (e.target instanceof HTMLButtonElement && (e.code === "Space" || e.code === "Enter")) {
    return;
  }

  if (e.code === "KeyM") {
    toggleSound();
    return;
  }

  if (gameState === STATE.PLAYING) {
    // Jump
    if ((e.code === "Space" || e.code === "KeyW" || e.code === "ArrowUp") && !activeTach) {
      if (movesRemaining > 0) jumpBufferTimer = JUMP_BUFFER_SECONDS;
    }

    // Interact with Tachometer
    if (e.code === "KeyE") {
      if (activeTach) {
        closeTachometerPanel();
      } else if (nearbyTach) {
        openTachometerPanel(nearbyTach);
      }
    }

    // Tune open tachometer via keyboard
    if (activeTach) {
      if (e.code === "ArrowLeft" || e.code === "KeyA") adjustTachometer(-25);
      if (e.code === "ArrowRight" || e.code === "KeyD") adjustTachometer(25);
    }

    // Quick Restart
    if (e.code === "KeyR") {
      startLevel(currentLevelIndex);
    }

    // Pause Toggle
    if (e.code === "Escape") {
      if (activeTach) {
        closeTachometerPanel();
      } else {
        setGameState(STATE.PAUSED);
      }
    }
  } else if (gameState === STATE.PAUSED && e.code === "Escape") {
    setGameState(STATE.PLAYING);
  }
});

window.addEventListener("keyup", e => {
  keys[e.code] = false;
});

function releaseKeys() {
  Object.keys(keys).forEach(code => {
    keys[code] = false;
  });
}

function pauseOnFocusLoss() {
  releaseKeys();
  if (gameState === STATE.PLAYING) setGameState(STATE.PAUSED);
}

window.addEventListener("blur", pauseOnFocusLoss);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseOnFocusLoss();
});

// Mouse Click on Canvas to open/adjust Tachometers directly
canvas.addEventListener("click", e => {
  if (gameState !== STATE.PLAYING || !levelData) return;

  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const clickX = (e.clientX - rect.left) * scaleX;
  const clickY = (e.clientY - rect.top) * scaleY;

  for (const tach of levelData.tachometers) {
    if (
      clickX >= tach.x - 16 &&
      clickX <= tach.x + tach.w + 16 &&
      clickY >= tach.y - 34 &&
      clickY <= tach.y + tach.h + 10
    ) {
      openTachometerPanel(tach);
      return;
    }
  }
});

// Tachometer Panel Buttons
document.getElementById("btn-close-tach").addEventListener("click", closeTachometerPanel);
document.getElementById("btn-rpm-down-big").addEventListener("click", () => adjustTachometer(-50));
document.getElementById("btn-rpm-down").addEventListener("click", () => adjustTachometer(-25));
document.getElementById("btn-rpm-up").addEventListener("click", () => adjustTachometer(25));
document.getElementById("btn-rpm-up-big").addEventListener("click", () => adjustTachometer(50));

// HUD & Menu Buttons
document.getElementById("btn-play").addEventListener("click", () => startLevel(0));
document.getElementById("btn-level2").addEventListener("click", () => startLevel(1));
document.getElementById("btn-restart").addEventListener("click", () => startLevel(currentLevelIndex));
document.getElementById("btn-pause").addEventListener("click", () => setGameState(STATE.PAUSED));
document.getElementById("btn-resume").addEventListener("click", () => setGameState(STATE.PLAYING));
document.getElementById("btn-pause-restart").addEventListener("click", () => startLevel(currentLevelIndex));
document.getElementById("btn-pause-menu").addEventListener("click", () => setGameState(STATE.MENU));

document.getElementById("btn-next-level").addEventListener("click", () => {
  const nextIdx = (currentLevelIndex + 1) % LEVELS.length;
  startLevel(nextIdx);
});
document.getElementById("btn-win-menu").addEventListener("click", () => setGameState(STATE.MENU));
document.getElementById("btn-retry").addEventListener("click", () => startLevel(currentLevelIndex));
document.getElementById("btn-over-menu").addEventListener("click", () => setGameState(STATE.MENU));

window.addEventListener("resize", fitCanvasToViewport);

function updateSoundButton() {
  document.getElementById("btn-sound").textContent = `SFX: ${window.sfx.enabled ? "ON" : "OFF"}`;
}

function toggleSound() {
  window.sfx.setEnabled(!window.sfx.enabled);
  updateSoundButton();
}

document.getElementById("btn-sound").addEventListener("click", toggleSound);

// Initialize Menu background preview and start render loop
loadLevel(0);
setGameState(STATE.MENU);
updateSoundButton();
fitCanvasToViewport();
requestAnimationFrame(gameLoop);
