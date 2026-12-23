// test_html/js/audio.js
// Zero-dependency Web Audio API synthesized fallback SFX for Redboy - Chapter 1.

class SoundFX {
  constructor() {
    this.ctx = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _tone(freq, endFreq, dur, type = 'sine', gainVal = 0.14) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  torchClick() { this._tone(920, 420, 0.055, 'triangle', 0.12); }
  coinChime() {
    this._tone(880, 1320, 0.12, 'sine', 0.13);
    setTimeout(() => this._tone(1320, 1760, 0.16, 'sine', 0.1), 55);
  }
  dodgeWhoosh() { this._tone(320, 95, 0.18, 'sawtooth', 0.09); }
  rakhBurst() { this._tone(210, 68, 0.24, 'square', 0.1); }
  paaniSplash() { this._tone(540, 260, 0.2, 'sine', 0.12); }
  mantraBell() {
    this._tone(528, 524, 0.55, 'sine', 0.14);
    this._tone(1056, 1048, 0.4, 'triangle', 0.06);
  }
  chantTone(step = 1) {
    const base = 260 + step * 32;
    this._tone(base, base * 1.03, 0.34, 'sine', 0.15);
    this._tone(base * 1.5, base * 1.5, 0.25, 'triangle', 0.05);
  }
  horrorThud() { this._tone(110, 38, 0.35, 'sawtooth', 0.18); }
  warningBeep() {
    this._tone(660, 520, 0.09, 'square', 0.09);
    setTimeout(() => this._tone(740, 580, 0.09, 'square', 0.08), 110);
  }
  hitSpark() { this._tone(480, 180, 0.08, 'triangle', 0.11); }
  fogClear() {
    this._tone(293, 440, 0.42, 'sine', 0.12);
    setTimeout(() => this._tone(440, 587, 0.55, 'sine', 0.11), 160);
  }
  victoryChord() {
    [261.6, 329.6, 392.0, 523.2].forEach((f, i) => {
      setTimeout(() => this._tone(f, f, 0.85, 'triangle', 0.1), i * 110);
    });
  }
}

export const sfx = new SoundFX();
