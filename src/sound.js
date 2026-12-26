// Zero-dependency Web Audio synthesizer for tactile crystal chimes & combos.
// Automatically respects user mute and Ad SDK mute callbacks.

const PENTATONIC_HZ = [
  261.63, 293.66, 329.63, 392.0, 440.0,
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5, 1174.66, 1318.51,
];

function safeGet(key) {
  try { return localStorage.getItem(key); } catch (_) { return null; }
}
function safeSet(key, val) {
  try { localStorage.setItem(key, val); } catch (_) {}
}

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.userMuted = safeGet("prism_muted") === "1";
    this.adMuted = false;
  }

  get muted() {
    return this.userMuted || this.adMuted;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleUserMute() {
    this.userMuted = !this.userMuted;
    safeSet("prism_muted", this.userMuted ? "1" : "0");
    return this.userMuted;
  }

  setAdMute(isMuted) {
    this.adMuted = Boolean(isMuted);
  }

  _playTone(freq, duration = 0.16, type = "sine", gainVal = 0.14, slideTo = null) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playDrop() {
    this._playTone(190, 0.09, "triangle", 0.11, 115);
  }

  playMerge(tierIndex, comboCount = 1) {
    const idx = Math.min(PENTATONIC_HZ.length - 1, tierIndex + Math.min(comboCount - 1, 3));
    const base = PENTATONIC_HZ[idx];
    this._playTone(base, 0.22, "sine", 0.16);
    this._playTone(base * 1.5, 0.18, "triangle", 0.07);
    if (tierIndex >= 6 || comboCount >= 3) {
      setTimeout(() => this._playTone(base * 2, 0.28, "sine", 0.1), 55);
    }
  }

  playZap() {
    this._playTone(920, 0.18, "sawtooth", 0.09, 180);
  }

  playShake() {
    this._playTone(150, 0.14, "triangle", 0.12, 260);
    setTimeout(() => this._playTone(240, 0.14, "triangle", 0.1, 380), 70);
  }

  playGameOver() {
    [392, 329.63, 261.63].forEach((f, i) => {
      setTimeout(() => this._playTone(f, 0.26, "triangle", 0.12), i * 110);
    });
  }

  playVictory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => this._playTone(f, 0.28, "sine", 0.14), i * 90);
    });
  }
}

export const sound = new SoundEngine();
