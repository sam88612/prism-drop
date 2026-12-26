import { BOARD, ORB_TIERS, SPAWN_WEIGHTS } from "./config.js";
import { sound } from "./sound.js";
import { adManager } from "./ads.js";

function safeStorageGet(key, fallback = "0") {
  try { return localStorage.getItem(key) ?? fallback; } catch (_) { return fallback; }
}
function safeStorageSet(key, val) {
  try { localStorage.setItem(key, String(val)); } catch (_) {}
}

// Deterministic PRNG for Daily Challenge mode
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getDailyMeta() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const dateStr = `${y}-${m}-${d}`;
  const epoch = Date.UTC(2026, 0, 1);
  const today = Date.UTC(y, now.getUTCMonth(), now.getUTCDate());
  const dayNum = Math.max(1, Math.floor((today - epoch) / 86400000) + 1);
  const seed = y * 10000 + (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
  const targetScore = 2500 + (dayNum % 5) * 500;
  return { dateStr, dayNum, seed, targetScore };
}

class PrismDropGame {
  constructor() {
    this.canvas = document.getElementById("gameCanvas");
    this.ctx = this.canvas.getContext("2d");
    this.nextCanvas = document.getElementById("nextCanvas");
    this.nextCtx = this.nextCanvas.getContext("2d");

    // HUD refs
    this.elScore = document.getElementById("scoreVal");
    this.elBest = document.getElementById("bestVal");
    this.elBestLabel = document.getElementById("bestLabel");
    this.elModeSub = document.getElementById("modeSubtitle");
    this.elBoardFrame = document.getElementById("boardFrame");
    this.elZapBanner = document.getElementById("zapBanner");
    this.elComboToast = document.getElementById("comboToast");
    this.elDailyBanner = document.getElementById("dailyBanner");
    this.elDailyDate = document.getElementById("dailyDateLabel");
    this.elDailyTarget = document.getElementById("dailyTargetLabel");
    this.elDailyFill = document.getElementById("dailyProgressFill");

    // Power-up badges
    this.badges = {
      swap: document.getElementById("badgeSwap"),
      zap: document.getElementById("badgeZap"),
      shake: document.getElementById("badgeShake"),
    };

    // Modals
    this.modalOver = document.getElementById("modalGameOver");
    this.modalHelp = document.getElementById("modalHelp");
    this.btnRevive = document.getElementById("btnRevive");

    // State
    this.mode = "endless"; // "endless" | "daily"
    this.dailyMeta = getDailyMeta();
    this.rng = Math.random;
    this.orbs = [];
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.nextOrbId = 1;

    this.score = 0;
    this.bestScore = Number(safeStorageGet("prism_best_endless", "0"));
    this.maxTierReached = 0;
    this.currentTier = 0;
    this.nextTier = 0;
    this.aimX = BOARD.width / 2;
    this.canDrop = true;
    this.lastDropAt = 0;

    this.combo = 0;
    this.lastMergeAt = 0;
    this.comboTimer = null;

    this.overflowSec = 0;
    this.shakeTime = 0;
    this.shakeAmp = 0;
    this.paused = false;
    this.gameOver = false;
    this.revivedOnce = false;
    this.dailyWonNotified = false;
    this.zapMode = false;
    this.powerups = { swap: 2, zap: 1, shake: 1 };
    this.mergeHistory = [];

    this.lastFrame = performance.now();

    this._setupHiDPI();
    this._renderEvolutionStrip();
    this._bindEvents();
    this._initPlatform();
    this.startNewRun("endless", false);
    requestAnimationFrame((t) => this._loop(t));
  }

  async _initPlatform() {
    await adManager.init({
      onPause: () => { this.paused = true; },
      onResume: () => {
        this.paused = false;
        this.lastFrame = performance.now();
      },
    });
    if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  _setupHiDPI() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = BOARD.width * dpr;
    this.canvas.height = BOARD.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.nextCanvas.width = 44 * dpr;
    this.nextCanvas.height = 44 * dpr;
    this.nextCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _renderEvolutionStrip() {
    const strip = document.getElementById("evolutionStrip");
    strip.innerHTML = "";
    ORB_TIERS.slice(0, 11).forEach((t) => {
      const dot = document.createElement("span");
      dot.className = "evo-dot";
      dot.style.background = `radial-gradient(circle at 30% 30%, ${t.colorA}, ${t.colorB})`;
      dot.textContent = t.value >= 1024 ? `${t.value / 1024}k` : String(t.value);
      strip.appendChild(dot);
    });
  }

  _bindEvents() {
    const updateAimFromClientX = (clientX) => {
      const rect = this.canvas.getBoundingClientRect();
      const relX = ((clientX - rect.left) / rect.width) * BOARD.width;
      const r = ORB_TIERS[this.currentTier].radius;
      this.aimX = Math.max(r + 6, Math.min(BOARD.width - r - 6, relX));
    };

    const getCanvasPos = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * BOARD.width,
        y: ((clientY - rect.top) / rect.height) * BOARD.height,
      };
    };

    let pointerActive = false;

    this.canvas.addEventListener("pointerdown", (e) => {
      sound.unlock();
      if (this.paused || this.gameOver) return;
      if (this.zapMode) {
        const pos = getCanvasPos(e.clientX, e.clientY);
        this._tryZapAt(pos.x, pos.y);
        return;
      }
      pointerActive = true;
      updateAimFromClientX(e.clientX);
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (this.paused || this.gameOver || this.zapMode) return;
      if (e.pointerType === "mouse" || pointerActive) {
        updateAimFromClientX(e.clientX);
      }
    });

    window.addEventListener("pointerup", (e) => {
      if (!pointerActive) return;
      pointerActive = false;
      if (this.paused || this.gameOver || this.zapMode) return;
      updateAimFromClientX(e.clientX);
      this.dropCurrentOrb();
    });

    // Keyboard controls for accessibility / desktop speedrunners
    window.addEventListener("keydown", (e) => {
      if (this.paused || this.gameOver) return;
      if (e.key === "ArrowLeft" || e.key === "a") {
        const r = ORB_TIERS[this.currentTier].radius;
        this.aimX = Math.max(r + 6, this.aimX - 24);
      } else if (e.key === "ArrowRight" || e.key === "d") {
        const r = ORB_TIERS[this.currentTier].radius;
        this.aimX = Math.min(BOARD.width - r - 6, this.aimX + 24);
      } else if (e.key === " " || e.key === "ArrowDown" || e.key === "Enter") {
        e.preventDefault();
        this.dropCurrentOrb();
      }
    });

    // Top bar controls
    document.getElementById("btnModeEndless").addEventListener("click", () => {
      if (this.mode !== "endless") this.startNewRun("endless", true);
    });
    document.getElementById("btnModeDaily").addEventListener("click", () => {
      if (this.mode !== "daily") this.startNewRun("daily", true);
    });

    const btnSound = document.getElementById("btnSound");
    btnSound.textContent = sound.userMuted ? "🔇" : "🔊";
    btnSound.addEventListener("click", () => {
      const muted = sound.toggleUserMute();
      btnSound.textContent = muted ? "🔇" : "🔊";
    });

    document.getElementById("btnHelp").addEventListener("click", () => {
      this.modalHelp.classList.remove("hidden");
      this.paused = true;
    });
    document.getElementById("btnCloseHelp").addEventListener("click", () => {
      this.modalHelp.classList.add("hidden");
      this.paused = false;
      this.lastFrame = performance.now();
    });
    document.getElementById("btnRestart").addEventListener("click", async () => {
      await adManager.showInterstitial();
      this.startNewRun(this.mode, false);
    });

    // Power-ups
    document.getElementById("btnSwap").addEventListener("click", () => this._useSwap());
    document.getElementById("btnZap").addEventListener("click", () => this._useZap());
    document.getElementById("btnShake").addEventListener("click", () => this._useShake());
    document.getElementById("btnCancelZap").addEventListener("click", () => this._setZapMode(false));

    // Game Over modal buttons
    this.btnRevive.addEventListener("click", () => this._handleRevive());
    document.getElementById("btnPlayAgain").addEventListener("click", async () => {
      this.modalOver.classList.add("hidden");
      await adManager.showInterstitial();
      this.startNewRun(this.mode, false);
    });
    document.getElementById("btnShare").addEventListener("click", () => this._copyShareCard());
  }

  _pickTier() {
    const total = SPAWN_WEIGHTS.reduce((a, b) => a + b, 0);
    let roll = this.rng() * total;
    for (let i = 0; i < SPAWN_WEIGHTS.length; i++) {
      roll -= SPAWN_WEIGHTS[i];
      if (roll <= 0) return i;
    }
    return 0;
  }

  startNewRun(mode, notifyPortal = true) {
    this.mode = mode;
    this.dailyMeta = getDailyMeta();
    this.rng = mode === "daily" ? mulberry32(this.dailyMeta.seed) : Math.random;

    this.orbs = [];
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.mergeHistory = [];
    this.score = 0;
    this.maxTierReached = 0;
    this.combo = 0;
    this.overflowSec = 0;
    this.gameOver = false;
    this.revivedOnce = false;
    this.dailyWonNotified = false;
    this._setZapMode(false);

    this.powerups = { swap: 2, zap: 1, shake: 1 };
    this.currentTier = this._pickTier();
    this.nextTier = this._pickTier();
    this.aimX = BOARD.width / 2;

    // Seed starter orbs in Daily Challenge for a shared tactical puzzle
    if (mode === "daily") {
      const starterPositions = [88, 162, 238, 312];
      starterPositions.forEach((x) => {
        const tier = Math.floor(this.rng() * 3); // 2, 4, or 8
        const r = ORB_TIERS[tier].radius;
        this.orbs.push(this._makeOrb(x, BOARD.height - r - 6, tier, true));
      });
    }

    // Update UI mode state
    const isDaily = mode === "daily";
    document.getElementById("btnModeEndless").classList.toggle("active", !isDaily);
    document.getElementById("btnModeDaily").classList.toggle("active", isDaily);
    this.elModeSub.textContent = isDaily ? `DAILY #${this.dailyMeta.dayNum}` : "ENDLESS ARCADE";
    this.elBestLabel.textContent = isDaily ? "DAILY BEST" : "BEST";
    this.elDailyBanner.classList.toggle("hidden", !isDaily);
    if (isDaily) {
      this.elDailyDate.textContent = `Daily #${this.dailyMeta.dayNum} (${this.dailyMeta.dateStr})`;
      this.elDailyTarget.textContent = `Target: ${this.dailyMeta.targetScore.toLocaleString()} pts`;
      this.elDailyFill.style.width = "0%";
    }

    const bestKey = isDaily ? `prism_best_daily_${this.dailyMeta.dateStr}` : "prism_best_endless";
    this.bestScore = Number(safeStorageGet(bestKey, "0"));

    this.modalOver.classList.add("hidden");
    document.getElementById("shareFeedback").classList.add("hidden");
    this._updateHUD();
    this._drawNextPreview();
    if (notifyPortal) adManager.gameplayStart();
  }

  _makeOrb(x, y, tier, settled = false) {
    const def = ORB_TIERS[tier];
    return {
      id: this.nextOrbId++,
      x,
      y,
      vx: 0,
      vy: 0,
      r: def.radius,
      tier,
      mass: def.radius * def.radius,
      bornAt: performance.now() - (settled ? 2000 : 0),
      scale: settled ? 1 : 0.72,
      merged: false,
    };
  }

  dropCurrentOrb() {
    const now = performance.now();
    if (!this.canDrop || now - this.lastDropAt < BOARD.dropCooldownMs) return;
    this.lastDropAt = now;

    const r = ORB_TIERS[this.currentTier].radius;
    const clampedX = Math.max(r + 4, Math.min(BOARD.width - r - 4, this.aimX));
    const orb = this._makeOrb(clampedX, BOARD.spawnY, this.currentTier, false);
    orb.vx = (Math.random() - 0.5) * 8; // tiny variance prevents unnatural vertical towers
    this.orbs.push(orb);
    sound.playDrop();
    adManager.gameplayStart();

    this.currentTier = this.nextTier;
    this.nextTier = this._pickTier();
    const nextR = ORB_TIERS[this.currentTier].radius;
    this.aimX = Math.max(nextR + 6, Math.min(BOARD.width - nextR - 6, this.aimX));
    this._drawNextPreview();
  }

  async _useSwap() {
    if (this.gameOver || this.paused) return;
    if (this.powerups.swap <= 0) {
      const ok = await adManager.showRewarded("Refilling Swap (+2)...");
      if (!ok) return;
      this.powerups.swap += 2;
    }
    this.powerups.swap -= 1;
    const tmp = this.currentTier;
    this.currentTier = this.nextTier;
    this.nextTier = tmp;
    sound.playDrop();
    this._updateHUD();
    this._drawNextPreview();
  }

  async _useZap() {
    if (this.gameOver || this.paused || this.orbs.length === 0) return;
    if (this.zapMode) {
      this._setZapMode(false);
      return;
    }
    if (this.powerups.zap <= 0) {
      const ok = await adManager.showRewarded("Charging Prism Zap (+1)...");
      if (!ok) return;
      this.powerups.zap += 1;
      this._updateHUD();
    }
    this._setZapMode(true);
  }

  _setZapMode(active) {
    this.zapMode = active;
    this.elBoardFrame.classList.toggle("zap-active", active);
    this.elZapBanner.classList.toggle("hidden", !active);
  }

  _tryZapAt(x, y) {
    let targetIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.orbs.length; i++) {
      const o = this.orbs[i];
      const d = Math.hypot(o.x - x, o.y - y);
      if (d <= o.r + 8 && d < bestDist) {
        bestDist = d;
        targetIdx = i;
      }
    }
    if (targetIdx === -1) return;

    const target = this.orbs[targetIdx];
    this.orbs.splice(targetIdx, 1);
    this.powerups.zap = Math.max(0, this.powerups.zap - 1);
    this._setZapMode(false);
    this._spawnBurst(target.x, target.y, ORB_TIERS[target.tier].colorA, 22);
    this.rings.push({ x: target.x, y: target.y, r: target.r * 0.4, maxR: target.r * 2.4, color: "#fbbf24", alpha: 1 });
    sound.playZap();
    this._triggerScreenShake(0.18, 5);
    this._updateHUD();
  }

  async _useShake() {
    if (this.gameOver || this.paused || this.orbs.length === 0) return;
    if (this.powerups.shake <= 0) {
      const ok = await adManager.showRewarded("Charging Board Shake (+1)...");
      if (!ok) return;
      this.powerups.shake += 1;
    }
    this.powerups.shake -= 1;
    for (const o of this.orbs) {
      o.vy -= 260 + Math.random() * 160;
      o.vx += (Math.random() - 0.5) * 320;
    }
    sound.playShake();
    this._triggerScreenShake(0.32, 7);
    this._updateHUD();
  }

  async _handleRevive() {
    if (this.revivedOnce) return;
    const ok = await adManager.showRewarded("Activating Second Chance...");
    if (!ok) return;

    this.revivedOnce = true;
    this.gameOver = false;
    this.overflowSec = 0;
    this.modalOver.classList.add("hidden");

    // Clear the highest 40% of orbs so the player gets breathing room
    const sorted = [...this.orbs].sort((a, b) => a.y - b.y);
    const removeCount = Math.max(3, Math.ceil(sorted.length * 0.42));
    const toRemove = new Set(sorted.slice(0, removeCount).map((o) => o.id));
    this.orbs = this.orbs.filter((o) => {
      if (toRemove.has(o.id)) {
        this._spawnBurst(o.x, o.y, ORB_TIERS[o.tier].colorA, 14);
        return false;
      }
      return true;
    });
    sound.playVictory();
    this._triggerScreenShake(0.28, 6);
    adManager.gameplayStart();
  }

  _triggerScreenShake(duration, amp) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }

  _spawnBurst(x, y, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 70 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2.5 + Math.random() * 3.5,
        color,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  }

  _updateHUD() {
    this.elScore.textContent = this.score.toLocaleString();
    this.elBest.textContent = this.bestScore.toLocaleString();

    for (const key of ["swap", "zap", "shake"]) {
      const count = this.powerups[key];
      const badge = this.badges[key];
      if (count > 0) {
        badge.textContent = String(count);
        badge.classList.remove("ad-refill");
      } else {
        badge.textContent = "▶ AD";
        badge.classList.add("ad-refill");
      }
    }

    if (this.mode === "daily") {
      const pct = Math.min(100, (this.score / this.dailyMeta.targetScore) * 100);
      this.elDailyFill.style.width = `${pct.toFixed(1)}%`;
      if (this.score >= this.dailyMeta.targetScore && !this.dailyWonNotified) {
        this.dailyWonNotified = true;
        this.elDailyTarget.textContent = "★ DAILY CLEARED!";
        sound.playVictory();
        adManager.happytime();
      }
    }
  }

  _drawNextPreview() {
    const ctx = this.nextCtx;
    ctx.clearRect(0, 0, 44, 44);
    this._drawOrbGraphic(ctx, 22, 22, 16, this.nextTier);
  }

  _addScore(pts, x, y, tierIdx) {
    const now = performance.now();
    if (now - this.lastMergeAt < 1150) {
      this.combo += 1;
    } else {
      this.combo = 1;
    }
    this.lastMergeAt = now;

    const multiplier = Math.min(4, 1 + (this.combo - 1) * 0.5);
    const totalPts = Math.round(pts * multiplier);
    this.score += totalPts;

    if (tierIdx > this.maxTierReached) this.maxTierReached = tierIdx;
    this.mergeHistory.push(tierIdx);

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      const bestKey =
        this.mode === "daily"
          ? `prism_best_daily_${this.dailyMeta.dateStr}`
          : "prism_best_endless";
      safeStorageSet(bestKey, this.bestScore);
    }

    this.popups.push({
      x,
      y,
      text: `+${totalPts}`,
      color: this.combo >= 2 ? "#fbbf24" : "#ffffff",
      life: 0.75,
      maxLife: 0.75,
    });

    if (this.combo >= 2) {
      this.elComboToast.textContent = `COMBO x${this.combo}!`;
      this.elComboToast.classList.remove("hidden");
      clearTimeout(this.comboTimer);
      this.comboTimer = setTimeout(() => this.elComboToast.classList.add("hidden"), 900);
    }

    if (tierIdx >= 6) {
      adManager.happytime();
    }

    this._updateHUD();
  }

  _stepPhysics(dt) {
    const subDt = dt / BOARD.substeps;

    for (let step = 0; step < BOARD.substeps; step++) {
      // Integrate velocities & walls
      for (const o of this.orbs) {
        o.vy += BOARD.gravity * subDt;
        o.x += o.vx * subDt;
        o.y += o.vy * subDt;

        // Air/rolling damping
        o.vx *= Math.pow(BOARD.friction, subDt * 60);

        if (o.x - o.r < 0) {
          o.x = o.r;
          o.vx = Math.abs(o.vx) * BOARD.restitution;
        } else if (o.x + o.r > BOARD.width) {
          o.x = BOARD.width - o.r;
          o.vx = -Math.abs(o.vx) * BOARD.restitution;
        }

        if (o.y + o.r > BOARD.height) {
          o.y = BOARD.height - o.r;
          if (Math.abs(o.vy) < 40) {
            o.vy = 0;
          } else {
            o.vy = -Math.abs(o.vy) * BOARD.restitution;
          }
          o.vx *= 0.94;
        }
      }

      // Circle-circle collisions & merges
      const spawned = [];
      for (let i = 0; i < this.orbs.length; i++) {
        const a = this.orbs[i];
        if (a.merged) continue;
        for (let j = i + 1; j < this.orbs.length; j++) {
          const b = this.orbs[j];
          if (b.merged) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist * minDist) {
            // Merge check
            if (a.tier === b.tier && a.tier < ORB_TIERS.length - 1) {
              a.merged = true;
              b.merged = true;
              const nextTier = a.tier + 1;
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;
              const mergedOrb = this._makeOrb(mx, my, nextTier, false);
              mergedOrb.vx = (a.vx + b.vx) * 0.25;
              mergedOrb.vy = -95;
              mergedOrb.scale = 1.28;
              spawned.push(mergedOrb);

              const def = ORB_TIERS[nextTier];
              this._spawnBurst(mx, my, def.colorA, 14 + nextTier * 2);
              this.rings.push({ x: mx, y: my, r: def.radius * 0.5, maxR: def.radius * 2.1, color: def.colorA, alpha: 0.9 });
              this._addScore(def.value, mx, my - 10, nextTier);
              sound.playMerge(nextTier, this.combo);
              if (nextTier >= 5) this._triggerScreenShake(0.16, Math.min(8, nextTier));
              break;
            }

            // Elastic/inelastic collision response
            const dist = Math.sqrt(distSq) || 0.001;
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            const totalMass = a.mass + b.mass;

            // Positional correction
            const corrA = overlap * (b.mass / totalMass);
            const corrB = overlap * (a.mass / totalMass);
            a.x -= nx * corrA;
            a.y -= ny * corrA;
            b.x += nx * corrB;
            b.y += ny * corrB;

            // Velocity impulse
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const e = BOARD.restitution;
              const impulse = (-(1 + e) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
              const ix = impulse * nx;
              const iy = impulse * ny;
              a.vx -= ix / a.mass;
              a.vy -= iy / a.mass;
              b.vx += ix / b.mass;
              b.vy += iy / b.mass;
            }
          }
        }
      }

      if (spawned.length > 0) {
        this.orbs = this.orbs.filter((o) => !o.merged);
        this.orbs.push(...spawned);
      }
    }

    // Animate orb pop scales & check overflow danger line
    const now = performance.now();
    let anyOverLine = false;
    for (const o of this.orbs) {
      o.scale += (1 - o.scale) * Math.min(1, dt * 14);
      if (now - o.bornAt > 950 && o.y - o.r < BOARD.dangerY) {
        anyOverLine = true;
      }
    }

    if (anyOverLine) {
      this.overflowSec += dt;
      if (this.overflowSec >= BOARD.overflowGraceSec) {
        this._triggerGameOver();
      }
    } else {
      this.overflowSec = Math.max(0, this.overflowSec - dt * 2.5);
    }

    // Update FX
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const ring of this.rings) {
      ring.r += (ring.maxR - ring.r) * Math.min(1, dt * 10);
      ring.alpha -= dt * 2.6;
    }
    this.rings = this.rings.filter((r) => r.alpha > 0.02);

    for (const pop of this.popups) {
      pop.y -= 42 * dt;
      pop.life -= dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }
  }

  _triggerGameOver() {
    this.gameOver = true;
    this._setZapMode(false);
    sound.playGameOver();
    adManager.gameplayStop();

    const maxDef = ORB_TIERS[this.maxTierReached];
    document.getElementById("overEmoji").textContent = maxDef.emoji;
    document.getElementById("overTitle").textContent =
      this.mode === "daily" && this.dailyWonNotified ? "Daily Cleared!" : "Board Full!";
    document.getElementById("overSub").textContent =
      this.mode === "daily"
        ? `Daily #${this.dailyMeta.dayNum} · Share your emoji score card!`
        : "Watch a quick ad to vaporize the top row and keep pushing!";
    document.getElementById("overScore").textContent = this.score.toLocaleString();
    document.getElementById("overMaxOrb").textContent = String(maxDef.value);
    document.getElementById("overBest").textContent = this.bestScore.toLocaleString();
    this.btnRevive.classList.toggle("hidden", this.revivedOnce);
    this.modalOver.classList.remove("hidden");
  }

  _copyShareCard() {
    const topEmojis = this.mergeHistory
      .slice(-10)
      .map((t) => ORB_TIERS[t].emoji)
      .join("") || "🔵🟢🟡";
    const maxVal = ORB_TIERS[this.maxTierReached].value;
    const header =
      this.mode === "daily"
        ? `💎 PRISM DROP Daily #${this.dailyMeta.dayNum} (${this.dailyWonNotified ? "★ Cleared" : "Played"})`
        : `💎 PRISM DROP Endless`;
    const text = `${header}\nScore: ${this.score.toLocaleString()} | Max Prism: ${maxVal}\n${topEmojis}\nPlay free: ${window.location.href}`;

    const fb = document.getElementById("shareFeedback");
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        fb.textContent = "Copied score card to clipboard!";
        fb.classList.remove("hidden");
      })
      .catch(() => {
        fb.textContent = text;
        fb.classList.remove("hidden");
      });
  }

  _drawOrbGraphic(ctx, x, y, r, tierIdx, alpha = 1) {
    const def = ORB_TIERS[tierIdx];
    ctx.save();
    ctx.globalAlpha = alpha;

    // Soft outer glow
    ctx.shadowColor = def.glow;
    ctx.shadowBlur = Math.min(20, r * 0.45);

    const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.1, x, y, r);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.22, def.colorA);
    grad.addColorStop(1, def.colorB);

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.shadowBlur = 0;
    // Glass rim
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.stroke();

    // Specular highlight arc
    ctx.beginPath();
    ctx.ellipse(x - r * 0.28, y - r * 0.32, r * 0.32, r * 0.16, -0.55, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.42)";
    ctx.fill();

    // Crisp value label
    const label = String(def.value);
    const fontSize = Math.max(11, Math.round(r * (label.length >= 4 ? 0.52 : label.length === 3 ? 0.6 : 0.72)));
    ctx.font = `900 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fillText(label, x, y + 1.5);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, x, y);

    ctx.restore();
  }

  _render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.clearRect(0, 0, BOARD.width, BOARD.height);

    if (this.shakeTime > 0) {
      const dx = (Math.random() - 0.5) * this.shakeAmp * 2;
      const dy = (Math.random() - 0.5) * this.shakeAmp * 2;
      ctx.translate(dx, dy);
    }

    // Subtle background grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.05)";
    ctx.lineWidth = 1;
    for (let gx = 40; gx < BOARD.width; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, BOARD.height);
      ctx.stroke();
    }

    // Danger overflow line
    const dangerRatio = Math.min(1, this.overflowSec / BOARD.overflowGraceSec);
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.lineWidth = dangerRatio > 0 ? 2.5 : 1.5;
    ctx.strokeStyle =
      dangerRatio > 0
        ? `rgba(244, 63, 94, ${0.55 + Math.sin(performance.now() * 0.015) * 0.35})`
        : "rgba(244, 63, 94, 0.32)";
    ctx.beginPath();
    ctx.moveTo(0, BOARD.dangerY);
    ctx.lineTo(BOARD.width, BOARD.dangerY);
    ctx.stroke();
    ctx.restore();

    // Overflow countdown progress bar
    if (dangerRatio > 0) {
      ctx.fillStyle = "rgba(244, 63, 94, 0.16)";
      ctx.fillRect(0, 0, BOARD.width, BOARD.dangerY);
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(0, BOARD.dangerY - 3, BOARD.width * dangerRatio, 3);
    }

    // Drop guide laser & preview orb
    if (!this.gameOver && !this.zapMode) {
      const def = ORB_TIERS[this.currentTier];
      const guideGrad = ctx.createLinearGradient(0, BOARD.spawnY, 0, BOARD.height);
      guideGrad.addColorStop(0, def.glow);
      guideGrad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.save();
      ctx.strokeStyle = guideGrad;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(this.aimX, BOARD.spawnY + def.radius);
      ctx.lineTo(this.aimX, BOARD.height);
      ctx.stroke();
      ctx.restore();

      const cooled = performance.now() - this.lastDropAt >= BOARD.dropCooldownMs;
      this._drawOrbGraphic(ctx, this.aimX, BOARD.spawnY, def.radius, this.currentTier, cooled ? 0.96 : 0.45);
    }

    // Shockwave rings
    for (const ring of this.rings) {
      ctx.save();
      ctx.globalAlpha = ring.alpha;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active orbs
    for (const o of this.orbs) {
      this._drawOrbGraphic(ctx, o.x, o.y, o.r * o.scale, o.tier, 1);
    }

    // Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Score popups
    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = '900 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillText(pop.text, pop.x, pop.y + 2);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();
  }

  _loop(now) {
    const dt = Math.min(0.033, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    if (!this.paused && !this.gameOver) {
      this._stepPhysics(dt);
    }
    this._render();
    requestAnimationFrame((t) => this._loop(t));
  }
}

window.addEventListener("DOMContentLoaded", () => {
  new PrismDropGame();
});
