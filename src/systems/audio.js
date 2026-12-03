// ---------------------------------------------------------------
// Sonidos generados por código con Web Audio (sin archivos).
// Uso: import { sfx } from './audio.js';  sfx.play('cannon');
// ---------------------------------------------------------------

class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.volume = 0.5;
    this.last = {};          // último momento en que sonó cada efecto
    this.noiseBuffer = null;

    try { this.muted = localStorage.getItem('td-muted') === '1'; } catch (e) { /* sin almacenamiento */ }

    // El navegador solo permite audio tras una interacción del jugador
    const unlock = () => this.init();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;

    // Compresor para que muchos sonidos juntos no saturen
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    const len = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('td-muted', m ? '1' : '0'); } catch (e) { /* sin almacenamiento */ }
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
  }

  // ---------- Bloques básicos ----------
  tone({ type = 'square', freq = 440, to = null, dur = 0.1, vol = 0.2, delay = 0, attack = 0.005 }) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise({ dur = 0.2, vol = 0.3, filter = 'lowpass', freq = 1000, to = null, q = 1, delay = 0 }) {
    const c = this.ctx, t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = c.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }

  // ---------- Catálogo de efectos ----------
  // gap: tiempo mínimo entre dos reproducciones del mismo efecto (evita saturar a x4)
  static SOUNDS = {
    cannon:    { gap: 0.06, fn: (s) => { s.noise({ dur: 0.12, vol: 0.35, freq: 900, to: 120 }); s.tone({ type: 'sine', freq: 140, to: 50, dur: 0.12, vol: 0.3 }); } },
    gatling:   { gap: 0.05, fn: (s) => { s.noise({ dur: 0.04, vol: 0.18, filter: 'bandpass', freq: 2500, q: 2 }); } },
    laser:     { gap: 0.09, fn: (s) => { s.tone({ type: 'sawtooth', freq: 1400, to: 300, dur: 0.08, vol: 0.06 }); } },
    flame:     { gap: 0.15, fn: (s) => { s.noise({ dur: 0.3, vol: 0.18, filter: 'bandpass', freq: 600, to: 1500, q: 0.7 }); } },
    ice:       { gap: 0.2,  fn: (s) => { s.tone({ type: 'triangle', freq: 1800, to: 2600, dur: 0.18, vol: 0.05 }); s.tone({ type: 'sine', freq: 2400, dur: 0.12, vol: 0.04, delay: 0.04 }); } },
    poison:    { gap: 0.15, fn: (s) => { s.tone({ type: 'sine', freq: 220, to: 90, dur: 0.2, vol: 0.12 }); s.noise({ dur: 0.2, vol: 0.06, filter: 'lowpass', freq: 500 }); } },
    zap:       { gap: 0.12, fn: (s) => { s.tone({ type: 'sawtooth', freq: 900, to: 120, dur: 0.12, vol: 0.09 }); s.noise({ dur: 0.1, vol: 0.12, filter: 'highpass', freq: 3000 }); } },
    kill:      { gap: 0.05, fn: (s) => { s.tone({ type: 'square', freq: 520, to: 180, dur: 0.07, vol: 0.05 }); } },
    hit:       { gap: 0.18, fn: (s) => { s.tone({ type: 'sine', freq: 90, to: 40, dur: 0.25, vol: 0.4 }); s.noise({ dur: 0.15, vol: 0.2, freq: 400 }); } },
    explosion: { gap: 0.08, fn: (s) => { s.noise({ dur: 0.6, vol: 0.5, freq: 1200, to: 60 }); s.tone({ type: 'sine', freq: 70, to: 30, dur: 0.5, vol: 0.4 }); } },
    wallBreak: { gap: 0.1,  fn: (s) => { s.noise({ dur: 0.35, vol: 0.35, filter: 'bandpass', freq: 500, to: 150, q: 1.5 }); } },
    build:     { gap: 0.05, fn: (s) => { s.tone({ type: 'square', freq: 180, dur: 0.06, vol: 0.12 }); s.noise({ dur: 0.08, vol: 0.2, filter: 'bandpass', freq: 3000, q: 3, delay: 0.05 }); s.tone({ type: 'square', freq: 240, dur: 0.06, vol: 0.1, delay: 0.1 }); } },
    upgrade:   { gap: 0.05, fn: (s) => { [440, 660, 880].forEach((f, i) => s.tone({ type: 'square', freq: f, dur: 0.07, vol: 0.07, delay: i * 0.06 })); } },
    sell:      { gap: 0.05, fn: (s) => { [880, 660].forEach((f, i) => s.tone({ type: 'square', freq: f, dur: 0.07, vol: 0.06, delay: i * 0.06 })); } },
    key:       { gap: 0.03, fn: (s) => { s.tone({ type: 'square', freq: 1200, dur: 0.04, vol: 0.05 }); } },
    denied:    { gap: 0.1,  fn: (s) => { s.tone({ type: 'square', freq: 160, dur: 0.12, vol: 0.08 }); } },
    wave:      { gap: 0.5,  fn: (s) => { [0, 0.35].forEach((d) => { s.tone({ type: 'sawtooth', freq: 420, to: 620, dur: 0.3, vol: 0.08, delay: d }); }); } },
    alarm:     { gap: 1,    fn: (s) => { for (let i = 0; i < 3; i++) { s.tone({ type: 'square', freq: 880, dur: 0.18, vol: 0.08, delay: i * 0.4 }); s.tone({ type: 'square', freq: 660, dur: 0.18, vol: 0.08, delay: i * 0.4 + 0.2 }); } } },
    cardsOpen: { gap: 0.5,  fn: (s) => { [523, 659, 784, 1046].forEach((f, i) => s.tone({ type: 'triangle', freq: f, dur: 0.15, vol: 0.09, delay: i * 0.07 })); } },
    cardPick:  { gap: 0.2,  fn: (s) => { s.tone({ type: 'square', freq: 660, dur: 0.08, vol: 0.08 }); s.tone({ type: 'square', freq: 990, dur: 0.15, vol: 0.08, delay: 0.08 }); } },
    drop:      { gap: 0.5,  fn: (s) => { s.tone({ type: 'sine', freq: 1200, to: 500, dur: 0.6, vol: 0.06 }); } },
    powerup:   { gap: 0.1,  fn: (s) => { [523, 659, 784, 1046, 1318].forEach((f, i) => s.tone({ type: 'square', freq: f, dur: 0.08, vol: 0.07, delay: i * 0.045 })); } },
    emp:       { gap: 0.5,  fn: (s) => { s.tone({ type: 'sine', freq: 1800, to: 60, dur: 0.7, vol: 0.25 }); s.noise({ dur: 0.6, vol: 0.25, filter: 'bandpass', freq: 3000, to: 200, q: 2 }); } },
    orbitalWarn: { gap: 0.3, fn: (s) => { for (let i = 0; i < 4; i++) s.tone({ type: 'square', freq: 1320, dur: 0.08, vol: 0.07, delay: i * 0.2 }); } },
    orbital:   { gap: 0.2,  fn: (s) => { s.tone({ type: 'sawtooth', freq: 2400, to: 80, dur: 0.5, vol: 0.12 }); s.noise({ dur: 1.0, vol: 0.55, freq: 2000, to: 50 }); s.tone({ type: 'sine', freq: 60, to: 25, dur: 0.9, vol: 0.5 }); } },
    overdrive: { gap: 0.5,  fn: (s) => { s.tone({ type: 'sawtooth', freq: 110, to: 440, dur: 0.6, vol: 0.12 }); s.tone({ type: 'square', freq: 220, to: 880, dur: 0.6, vol: 0.05 }); } },
    overheat:  { gap: 0.5,  fn: (s) => { s.noise({ dur: 1.0, vol: 0.25, filter: 'highpass', freq: 2500, to: 800 }); s.tone({ type: 'sawtooth', freq: 300, to: 90, dur: 0.6, vol: 0.08 }); } },
    ready:     { gap: 0.2,  fn: (s) => { s.tone({ type: 'triangle', freq: 1046, dur: 0.08, vol: 0.06 }); s.tone({ type: 'triangle', freq: 1568, dur: 0.12, vol: 0.06, delay: 0.08 }); } },
    gameOver:  { gap: 2,    fn: (s) => { [440, 370, 311, 220].forEach((f, i) => s.tone({ type: 'sawtooth', freq: f, dur: 0.35, vol: 0.1, delay: i * 0.3 })); s.noise({ dur: 1.2, vol: 0.3, freq: 800, to: 50, delay: 0.1 }); } },
  };

  play(name) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const def = SoundFX.SOUNDS[name];
    if (!def) return;
    const now = this.ctx.currentTime;
    if (this.last[name] && now - this.last[name] < def.gap) return;
    this.last[name] = now;
    try { def.fn(this); } catch (e) { /* un sonido fallido no debe romper el juego */ }
  }
}

export const sfx = new SoundFX();
