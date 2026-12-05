// Procedural Web Audio API synthesizer for industrial mechanical SFX
class SoundFX {
  constructor() {
    this.enabled = this.loadEnabled();
    this.ctx = null;
  }

  loadEnabled() {
    try {
      const saved = window.localStorage.getItem("granary-tachometer-sfx-enabled");
      return saved === null ? true : saved === "true";
    } catch (error) {
      console.error("Unable to load the saved sound preference.", error);
      return true;
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    try {
      window.localStorage.setItem("granary-tachometer-sfx-enabled", String(enabled));
    } catch (error) {
      console.error("Unable to save the sound preference.", error);
    }
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  playTone(freq, type = "sine", duration = 0.12, gainVal = 0.12, slideTo = null) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  jump() {
    this.playTone(170, "triangle", 0.16, 0.14, 340);
  }

  step() {
    this.playTone(95, "square", 0.04, 0.04, 70);
  }

  clickTach() {
    this.playTone(520, "square", 0.06, 0.08, 620);
  }

  exactMatch() {
    this.playTone(523.25, "triangle", 0.12, 0.16);
    setTimeout(() => this.playTone(659.25, "triangle", 0.12, 0.16), 90);
    setTimeout(() => this.playTone(783.99, "triangle", 0.22, 0.18), 180);
  }

  hazard() {
    this.playTone(130, "sawtooth", 0.28, 0.18, 55);
  }

  win() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, "triangle", 0.22, 0.16), i * 110);
    });
  }

  lose() {
    this.playTone(220, "sawtooth", 0.25, 0.16, 150);
    setTimeout(() => this.playTone(145, "sawtooth", 0.35, 0.16, 80), 220);
  }
}

window.sfx = new SoundFX();
