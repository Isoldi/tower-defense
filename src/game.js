import { Onboarding } from './ui/onboarding.js';
import { settings } from './systems/settings.js';
import { ammoHooks } from './systems/ammo.js';
import { Tower } from './entities/tower.js';
import { Enemy } from './entities/enemy.js';
import { Bullet } from './entities/bullet.js';
import { Spawner } from './systems/spawner.js';
import { UPGRADES } from './systems/upgrades.js';
import { meta, applyMeta, endRun, Workshop } from './systems/meta.js';
import { StartScreen, restartDirect } from './ui/start.js';
import { HUD } from './ui/hud.js';
import { EventManager } from './systems/events.js';
import { CardManager } from './systems/cards.js';
import { BuildManager } from './systems/build.js';
import { PowerUpManager } from './systems/powerups.js';
import { AbilityManager } from './systems/abilities.js';
import { sfx } from './systems/audio.js';

// Niveles de zoom (cámara hacia atrás). El suelo se dibuja ampliado para el más lejano.
export const ZOOMS = [1, 0.8, 0.65];
const ZMIN = ZOOMS[ZOOMS.length - 1];

// Celular: pantalla táctil pequeña. Se puede forzar con ?mobile=1 o desactivar con ?mobile=0
const MOBILE_W = 960;   // ancho lógico del escenario en celular
export function isMobileDevice() {
  try {
    if (/[?&]mobile=1/.test(location.search)) return true;
    if (/[?&]mobile=0/.test(location.search)) return false;
    return window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 820;
  } catch (e) { return false; }
}

export class Game {
  constructor(canvas) {
    this.zoom = 1;
    try { const z = parseFloat(localStorage.getItem('td-zoom')); if (ZOOMS.includes(z)) this.zoom = z; } catch (e) { /* sin almacenamiento */ }
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.tower = new Tower(this.width / 2, this.height / 2);
    this.enemies = [];
    this.bullets = [];
    this.spawner = new Spawner(this);
    this.eventManager = new EventManager(this);
    this.hud = new HUD(this);
    this.cards = new CardManager(this);

    // Modificadores que dan las cartas
    this.goldMult = 1;
    this.interestRate = 0;
    this.shopDiscount = 1;
    this.choosingCard = false;
    this.turretDamageMult = 1;
    this.turretRateMult = 1;
    this.comboMult = 1;
    this.wallHpMult = 1;
    this.mineDamageMult = 1;
    this.unlockedTurrets = new Set(['fire', 'ice']);

    this.build = new BuildManager(this);
    ammoHooks.fx = (x, y, r, a) => this.build.addEffect({ kind: 'blast', x, y, r, color: a === 'lava' ? '#ff7a1a' : '#ff4fd8', life: 0.3 });
    this.powerups = new PowerUpManager(this);
    this.abilityCdMult = 1;
    this.abilities = new AbilityManager(this);

    this._gold = 150;
    this.wave = 0;
    this.kills = 0;
    this.bossesKilled = 0;

    // Supervivencia (Taller y cartas)
    this.emergencyLevel = 0;    // Generador de emergencia
    this.emergencyUsed = false;
    this.emergencyTimer = 0;
    this.waveRepair = 0;        // Equipo de reparación
    this.lifeSteal = 0;         // Vampirismo
    this.repulsor = false;      // Onda repulsora
    this.repulsorTimer = 0;

    // Mejoras permanentes del Taller
    applyMeta(this);
    this.workshop = new Workshop();
    this.started = false;
    this.running = true;
    this.lastTime = performance.now();

    this.speedMultiplier = 1;
    this.paused = false;

    this.setupUpgradeButtons();
    this.onboarding = new Onboarding(this);
    this.startScreen = new StartScreen(this);

    document.getElementById('speed-btn').addEventListener('click', () => {
      this.speedMultiplier = this.speedMultiplier >= 4 ? 1 : this.speedMultiplier + 1;
      document.getElementById('speed-btn').textContent = `▶ x${this.speedMultiplier}`;
    });

    document.getElementById('pause-btn').addEventListener('click', () => {
      this.paused = !this.paused;
      document.getElementById('pause-btn').textContent = this.paused ? '▶ Reanudar' : '⏸ Pausa';
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        document.getElementById('pause-btn').click();
      }
    });

    // Botón de sonido (tecla M)
    const muteBtn = document.getElementById('mute-btn');
    const paintMute = () => { muteBtn.textContent = sfx.muted ? '🔇 Sonido' : '🔊 Sonido'; muteBtn.classList.toggle('off', sfx.muted); };
    muteBtn.addEventListener('click', () => { sfx.setMuted(!sfx.muted); paintMute(); });
    window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm') muteBtn.click(); });
    paintMute();

    // Destellos suaves (accesibilidad): activado por defecto
    const fxBtn = document.getElementById('fx-btn');
    const paintFx = () => { fxBtn.textContent = settings.softFx ? '✦ Destellos: SUAVES' : '✦ Destellos: NORMAL'; fxBtn.classList.toggle('off', !settings.softFx); };
    fxBtn.addEventListener('click', () => { settings.setSoft(!settings.softFx); paintFx(); });
    paintFx();

    // Zoom hacia atrás: botón, rueda del ratón o teclas + y -
    const zoomBtn = document.getElementById('zoom-btn');
    this.paintZoomBtn = () => { zoomBtn.textContent = `🔍 Zoom ${Math.round(this.zoom * 100)}%`; };
    const stepZoom = (dir) => {
      const i = ZOOMS.indexOf(this.zoom);
      const j = Math.max(0, Math.min(ZOOMS.length - 1, i + dir));
      if (j !== i) this.setZoom(ZOOMS[j]);
    };
    zoomBtn.addEventListener('click', () => this.setZoom(ZOOMS[(ZOOMS.indexOf(this.zoom) + 1) % ZOOMS.length]));
    this.canvas.addEventListener('wheel', (e) => { e.preventDefault(); stepZoom(e.deltaY > 0 ? 1 : -1); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.key === '-' || e.key === '_') stepZoom(1);
      else if (e.key === '+' || e.key === '=') stepZoom(-1);
    });
    // Pellizcar con dos dedos para acercar o alejar
    let pinch = 0;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    this.canvas.addEventListener('touchstart', (e) => { pinch = e.touches.length === 2 ? dist(e.touches) : 0; }, { passive: true });
    this.canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 2 || !pinch) return;
      const k = dist(e.touches) / pinch;
      if (k < 0.8) { stepZoom(1); pinch = dist(e.touches); }
      else if (k > 1.25) { stepZoom(-1); pinch = dist(e.touches); }
    }, { passive: true });
    this.canvas.addEventListener('touchend', () => { pinch = 0; }, { passive: true });
    this.paintZoomBtn();

    // Minimizar los paneles de la izquierda (botón – o tecla H)
    const panels = ['hud', 'modules-panel'];
    const setMin = (min) => {
      panels.forEach((id) => document.getElementById(id).classList.toggle('minimized', min));
      document.body.classList.toggle('panels-min', min);
      document.querySelectorAll('.panel-min').forEach((b) => { b.textContent = min ? '+' : '–'; });
      try { localStorage.setItem('td-panels-min', min ? '1' : '0'); } catch (e) { /* sin almacenamiento */ }
    };
    document.querySelectorAll('.panel-min').forEach((b) => b.addEventListener('click', () => setMin(!document.body.classList.contains('panels-min'))));
    window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'h' && !this.choosingCard) setMin(!document.body.classList.contains('panels-min')); });
    try {
      const pref = localStorage.getItem('td-panels-min');
      if (pref === '1' || (pref === null && this.mobile)) setMin(true);   // en celular empiezan minimizados
    } catch (e) { /* nada */ }

    // Pitido de teclado en todos los botones de la interfaz
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (btn && !btn.disabled) sfx.play('key');
    }, true);

    document.getElementById('restart').addEventListener('click', () => restartDirect());
    document.getElementById('open-workshop').addEventListener('click', () => this.workshop.open());
  }

  // Dibuja el rayo del láser; cambia con la munición (lava, plasma...)
  drawBeam(ctx, x0, y0, x1, y1) {
    const ammo = this.tower.ammo;
    const soft = settings.softFx;
    const t = performance.now() / 1000;
    const L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (ammo === 'lava') {
      // Chorro de lava: ondula y escupe brasas
      const path = () => {
        ctx.beginPath();
        for (let s = 0; s <= 40; s++) {
          const k = s / 40, d = k * Math.min(L, 520);
          const w = Math.sin(d * 0.045 - t * 9) * 4 * (0.4 + k);
          const px = x0 + (x1 - x0) / L * d + nx * w, py = y0 + (y1 - y0) / L * d + ny * w;
          s ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
      };
      ctx.shadowBlur = soft ? 8 : 18; ctx.shadowColor = '#ff5a00';
      path(); ctx.strokeStyle = 'rgba(255, 70, 10, 0.85)'; ctx.lineWidth = 13; ctx.stroke();
      path(); ctx.strokeStyle = 'rgba(255, 160, 30, 0.95)'; ctx.lineWidth = 7; ctx.stroke();
      path(); ctx.strokeStyle = 'rgba(255, 235, 150, 0.95)'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffb040';
      for (let i = 0; i < 9; i++) {
        const d = ((t * 140 + i * 57) % 520), w = Math.sin(i * 7.3 + t * 3) * 12;
        ctx.beginPath(); ctx.arc(x0 + (x1 - x0) / L * d + nx * w, y0 + (y1 - y0) / L * d + ny * w, 2, 0, Math.PI * 2); ctx.fill();
      }
    } else if (ammo === 'plasma') {
      ctx.shadowBlur = soft ? 8 : 18; ctx.shadowColor = '#ff4fd8';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.strokeStyle = 'rgba(190, 40, 190, 0.75)'; ctx.lineWidth = 16; ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 110, 235, 0.95)'; ctx.lineWidth = 8; ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 235, 250, 0.95)'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffd6f7';
      for (let i = 0; i < 6; i++) {
        const d = ((t * 400 + i * 90) % 540);
        ctx.beginPath(); ctx.arc(x0 + (x1 - x0) / L * d, y0 + (y1 - y0) / L * d, 5 + 2 * Math.sin(t * 12 + i), 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const col = ammo === 'rebote' ? '127, 232, 255' : ammo === 'perseguidora' ? '255, 127, 224' : ammo === 'perforante' ? '240, 240, 255' : '255, 59, 47';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.strokeStyle = `rgba(${col}, 0.9)`;
      ctx.lineWidth = ammo === 'perforante' ? 7 : 4;
      ctx.shadowBlur = 15; ctx.shadowColor = `rgb(${col})`;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 220, 200, 0.9)'; ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  // Arcos del láser con rebote o persecución, y explosiones de plasma
  drawArcs(ctx) {
    const ammo = this.tower.ammo;
    this.tower.arcs.forEach((a) => {
      ctx.save();
      const k = Math.max(0, a.life / 0.18);
      ctx.globalAlpha = k;
      if (a.boom) {
        ctx.fillStyle = '#ff4fd8'; ctx.beginPath(); ctx.arc(a.x1, a.y1, 55 * (1.1 - k * 0.4), 0, Math.PI * 2); ctx.globalAlpha = k * 0.35; ctx.fill();
      } else {
        ctx.strokeStyle = ammo === 'rebote' ? '#7fe8ff' : '#ff7fe0';
        ctx.lineWidth = 2.5; ctx.shadowBlur = settings.softFx ? 4 : 10; ctx.shadowColor = ctx.strokeStyle;
        ctx.beginPath(); ctx.moveTo(a.x1, a.y1); ctx.lineTo(a.x2, a.y2); ctx.stroke();
      }
      ctx.restore();
    });
  }

  // Empuja a los enemigos cercanos lejos de la torre y los aturde
  knockback(radius, push, stun, color) {
    const t = this.tower;
    this.enemies.forEach((e) => {
      if (e.dead) return;
      const dx = e.x - t.x, dy = e.y - t.y, d = Math.hypot(dx, dy) || 1;
      if (d > radius + e.radius) return;
      const k = e.type === 'boss' ? 0.35 : 1;
      e.x += (dx / d) * push * k;
      e.y += (dy / d) * push * k;
      e.freezeTimer = Math.max(e.freezeTimer || 0, stun * k);
      e.reachedTower = false;
    });
    this.build.addEffect({ kind: 'ring', x: t.x, y: t.y, r: radius + push * 0.5, color, life: 0.5 });
    this.build.fx.sparks(t.x, t.y, 30, color === '#5fd3ff' ? [95, 211, 255] : [255, 225, 74]);
  }

  // Aviso de peligro: si la torre pierde más del 30% de su vida en 3 s, el borde parpadea en rojo
  updateDanger(dt) {
    const t = this.tower;
    this.dangerClock = (this.dangerClock || 0) + dt;
    const log = this.hpLog || (this.hpLog = []);
    log.push({ t: this.dangerClock, hp: t.hp });
    while (log.length && log[0].t < this.dangerClock - 3) log.shift();
    const top = Math.max(...log.map((e) => e.hp));
    if (t.hp > 0 && top - t.hp >= t.maxHp * 0.3) {
      if (!(this.dangerTimer > 0)) sfx.play('alarm');
      this.dangerTimer = 2;
    }
    this.dangerTimer = Math.max(0, (this.dangerTimer || 0) - dt);
  }

  // Marco rojo en los bordes de la pantalla (en tiempo real, no depende de la velocidad)
  drawDanger(ctx) {
    if (!(this.dangerTimer > 0) || !this.running) return;
    const soft = settings.softFx;
    const k = Math.min(1, this.dangerTimer / 0.6);
    const pulse = soft ? 0.65 + 0.35 * Math.sin(performance.now() / 500) : 0.5 + 0.5 * Math.sin(performance.now() / 110);
    const a = k * (soft ? 0.28 : 0.45) * pulse;
    const w = this.width, h = this.height;
    const grd = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
    grd.addColorStop(0, 'rgba(255, 30, 20, 0)');
    grd.addColorStop(1, `rgba(255, 30, 20, ${a})`);
    ctx.save();
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  updateSurvival(dt) {
    const t = this.tower;
    // Generador de emergencia: una vez por oleada al bajar del 35%
    if (this.emergencyLevel > 0 && !this.emergencyUsed && t.hp > 0 && t.hp < t.maxHp * 0.35) {
      this.emergencyUsed = true;
      this.emergencyTimer = this.emergencyLevel === 1 ? 3 : 5;
      this.knockback(140, 160, 1.5, '#5fd3ff');
      sfx.play('emp');
    }
    // Onda repulsora: cada 8 s si hay enemigos pegados a la torre
    if (this.repulsor) {
      this.repulsorTimer -= dt;
      if (this.repulsorTimer <= 0) {
        const close = this.enemies.some((e) => !e.dead && !e.hidden && Math.hypot(e.x - t.x, e.y - t.y) < 70 + e.radius);
        if (close) {
          this.knockback(90, 110, 1, '#ffe14a');
          sfx.play('wallBreak');
          this.repulsorTimer = 8;
        }
      }
    }
  }

  get gold() { return this._gold; }
  set gold(value) {
    this._gold = value;
    // Actualiza el panel también con el juego en pausa (al construir, vender...)
    if (this.hud) this.hud.update();
    else this.refreshUpgradeButtons?.();
  }

  zoomCenter() { return { x: this.width / 2, y: this.height / 2 }; }

  // De pantalla a mundo y de mundo a pantalla (con el zoom actual)
  screenToWorld(x, y) { const c = this.zoomCenter(); return { x: c.x + (x - c.x) / this.zoom, y: c.y + (y - c.y) / this.zoom }; }
  worldToScreen(x, y) { const c = this.zoomCenter(); return { x: c.x + (x - c.x) * this.zoom, y: c.y + (y - c.y) * this.zoom }; }

  setZoom(z) {
    if (!ZOOMS.includes(z)) return;
    this.zoom = z;
    try { localStorage.setItem('td-zoom', String(z)); } catch (e) { /* sin almacenamiento */ }
    this.build?.layout();
    this.paintZoomBtn?.();
  }

  // Charco de sangre que se queda en el suelo hasta la próxima partida
  splat(e) {
    const c = this.bloodCtx;
    if (!c) return;
    const ox = (this.bloodCanvas.width / this.bloodDpr - this.width) / 2, oy = (this.bloodCanvas.height / this.bloodDpr - this.height) / 2;
    const x = e.x + ox, y = e.y + oy;
    const big = e.type === 'boss' ? 3.2 : e.type === 'tank' ? 1.6 : 1;
    const R = (e.radius || 10) * big;
    const n = e.type === 'boss' ? 22 : 7 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * R * 1.6;
      const r = 3 + Math.random() * 0.8 * R;
      c.globalAlpha = 0.5 + Math.random() * 0.3;
      c.fillStyle = Math.random() < 0.6 ? '#7a1010' : '#a01818';
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r, 0, Math.PI * 2);
      c.fill();
    }
    // salpicaduras pequeñas
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2, d = R + Math.random() * R * 2;
      c.globalAlpha = 0.75;
      c.fillStyle = '#8c1414';
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.8 + Math.random() * 1.6, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  // En celular el juego se dibuja en un escenario de ancho fijo y se escala a la pantalla
  layoutStage() {
    const container = document.getElementById('game-container');
    this.mobile = isMobileDevice();
    document.body.classList.toggle('mobile', this.mobile);
    if (!this.mobile) {
      container.style.width = ''; container.style.height = ''; container.style.transform = ''; container.style.transformOrigin = '';
      this.stageScale = 1;
      this.portrait = false;
      return;
    }
    const vw = window.innerWidth, vh = window.innerHeight;
    this.portrait = vh > vw;
    const s = vw / MOBILE_W;
    this.stageScale = s;
    window.__tdStageScale = s;
    container.style.width = MOBILE_W + 'px';
    container.style.height = Math.round(vh / s) + 'px';
    container.style.transformOrigin = '0 0';
    container.style.transform = `scale(${s})`;
  }

  resize() {
    this.layoutStage();
    const dpr = (window.devicePixelRatio || 1) * this.stageScale;
    const container = document.getElementById('game-container');
    const w = container.clientWidth;
    const h = container.clientHeight;

    this.canvas.width  = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width  = w + 'px';
    this.canvas.style.height = h + 'px';

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.width = w;
    this.height = h;

    this.buildBackground(dpr);

    if (this.tower) {
      this.tower.x = this.width / 2;
      this.tower.y = this.height / 2;
      this.tower.maxRange = Math.min(this.width, this.height) * 0.4 - 40;
      this.tower.range = Math.min(this.tower.range, this.tower.maxRange);
    }
    if (this.build) this.build.layout();
  }

  start() {
    requestAnimationFrame((t) => this.loop(t));
  }

  loop(timestamp) {
    const rawDt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
    this.lastTime = timestamp;

    try {
      if (this.running && this.started && !this.paused && !this.tutorial && !this.portrait) {
        for (let i = 0; i < this.speedMultiplier; i++) {
          if (this.choosingCard || !this.running) break;
          this.firstStep = i === 0;
          this.update(rawDt);
        }
        this.firstStep = true;
      }
      this.render();
    } catch (err) {
      console.error('💥 Error en el bucle:', err);
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    this.spawner.update(dt);
    this.eventManager.update(dt);
    
    // El acechador solo se ve dentro del alcance de la torre o de alguna mini-torreta
    const turrets = this.build.turrets();
    const towerR = this.tower.range * this.tower.rangeMultiplier;
    this.enemies.forEach((e) => {
      if (e.type !== 'stalker') return;
      e.hidden = !(e.revealTimer > 0) && Math.hypot(e.x - this.tower.x, e.y - this.tower.y) > towerR + e.radius &&
        !turrets.some((t) => Math.hypot(e.x - t.x, e.y - t.y) <= t.range + e.radius);
    });

    this.abilities.update(dt);
    this.tower.rateBuff = (this.powerups.active('rapid') ? 2 : 1) * this.abilities.rateMultiplier();
    this.emergencyTimer = Math.max(0, this.emergencyTimer - dt);
    this.tower.shielded = this.powerups.active('shield') || this.emergencyTimer > 0;
    this.updateSurvival(dt);
    this.updateDanger(dt);
    this.tower.update(dt, this.enemies, this.bullets, {
      width: this.width,
      height: this.height,
    });

    this.build.update(dt);
    this.powerups.update(dt);

    const walls = this.build.walls();
    this.enemies.forEach((e) => e.update(dt, this.tower, this.enemies, walls));
    this.bullets.forEach((b) => b.update(dt, this.enemies));

    this.enemies = this.enemies.filter((e) => {
      if (e.dead) {
        // Combo Plaga: al morir contagia veneno a los cercanos
        if (e.plague) {
          this.enemies.forEach((o) => {
            if (!o.dead && o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 80) {
              o.poisonTimer = Math.max(o.poisonTimer, 4);
              o.poisonDamage = Math.max(o.poisonDamage, e.plagueDamage);
              o.plague = true;
              o.plagueDamage = e.plagueDamage * 0.8;
            }
          });
          this.build.addEffect({ kind: 'ring', x: e.x, y: e.y, r: 80, color: '#b6ff00', life: 0.4 });
        }
        if (!e.reachedTower) this.splat(e);
        const goldBuff = this.powerups.active('gold') ? 2 : 1;
        this.gold += Math.round(e.reward * this.goldMult * goldBuff);
        this.kills++;
        if (this.lifeSteal > 0) this.tower.hp = Math.min(this.tower.maxHp, this.tower.hp + this.lifeSteal);
        if (e.bossId && !e.reachedTower) this.bossesKilled++;
        sfx.play(e.type === 'boss' ? 'explosion' : 'kill');
        return false;
      }
      return true;
    });

    this.bullets = this.bullets.filter((b) => !b.dead);

    this.enemies.forEach((e) => {
      if (e.reachedTower) {
        e.dead = true;
      }
    });

    if (this.enemies.length === 0 && this.spawner.doneSpawning && this.tower.hp > 0) {
      if (this.wave === 0) {
        this.spawner.nextWave();
      } else {
        // Fin de oleada: se acaba el evento, cobrar interés y ofrecer cartas
        this.eventManager.end();
        this.emergencyUsed = false;
        if (this.waveRepair > 0) this.tower.hp = Math.min(this.tower.maxHp, this.tower.hp + this.tower.maxHp * this.waveRepair);
        const interest = Math.floor(this.gold * this.interestRate);
        if (interest > 0) this.gold += interest;
        this.cards.offer(interest);
      }
    }

    this.hud.update();

    // Protocolo Fénix (legendaria): la torre revive una vez
    if (this.tower.hp <= 0 && this.tower.phoenix) {
      this.tower.phoenix = false;
      this.tower.hp = this.tower.maxHp * 0.5;
      this.abilities.fireEmp();
      this.abilities.cd.emp = 0;
      this.build.addEffect({ kind: 'ring', x: this.tower.x, y: this.tower.y, r: 160, color: '#ffd84a', life: 0.8 });
      this.build.fx.sparks(this.tower.x, this.tower.y, 50, [255, 216, 74]);
      sfx.play('powerup');
      this.cards.renderModules();
    }

    if (this.tower.hp <= 0) {
      this.running = false;
      document.getElementById('wave-banner').classList.add('hidden');
      sfx.play('gameOver');
      document.getElementById('final-wave').textContent = this.wave;
      document.getElementById('final-kills').textContent = this.kills;
      const run = endRun(this);
      document.getElementById('final-scrap').textContent = `+${run.earned}`;
      document.getElementById('final-best').textContent = run.record ? `${meta.bestWave} ¡RÉCORD!` : meta.bestWave;
      document.getElementById('final-total').textContent = meta.scrap;
      document.getElementById('game-over').classList.remove('hidden');
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    // Cámara: el zoom acerca o aleja desde el centro (la torre)
    ctx.save();
    const zc = this.zoomCenter();
    ctx.translate(zc.x, zc.y);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-zc.x, -zc.y);
    if (this.bgCanvas) {
      const bw = this.width / ZMIN, bh = this.height / ZMIN;
      ctx.drawImage(this.bgCanvas, (this.width - bw) / 2, (this.height - bh) / 2, bw, bh);
      if (this.bloodCanvas) ctx.drawImage(this.bloodCanvas, (this.width - bw) / 2, (this.height - bh) / 2, bw, bh);
    }

    // Radio de alcance: zona marcada con línea discontinua naranja
    const r = this.tower.range * this.tower.rangeMultiplier;
    ctx.beginPath();
    ctx.arc(this.tower.x, this.tower.y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(212, 137, 42, 0.05)';
    ctx.fill();
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -performance.now() / 80;
    ctx.strokeStyle = 'rgba(232, 164, 67, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    this.build.renderGround(ctx);
    this.tower.render(ctx);

    if (this.tower.weaponType === 'laser') {
      const target = this.tower.findTarget(this.enemies);
      if (target) {
        const angleDiff = Math.atan2(target.y - this.tower.y, target.x - this.tower.x) - this.tower.angle;
        let normDiff = Math.atan2(Math.sin(angleDiff), Math.cos(angleDiff));
        if (Math.abs(normDiff) < 0.1) {
          const offsetX = Math.cos(this.tower.angle) * 34;
          const offsetY = Math.sin(this.tower.angle) * 34;
          const rayLength = 2000;
          const endX = this.tower.x + offsetX + Math.cos(this.tower.angle) * rayLength;
          const endY = this.tower.y + offsetY + Math.sin(this.tower.angle) * rayLength;

          this.drawBeam(ctx, this.tower.x + offsetX, this.tower.y + offsetY, endX, endY);
        }
      }
    }

    this.eventManager.renderGround(ctx);

    this.enemies.forEach((e) => e.render(ctx));
    this.bullets.forEach((b) => b.render(ctx));
    this.drawArcs(ctx);
    this.build.renderTop(ctx);
    this.tower.renderHeatGauge(ctx);
    this.eventManager.renderTop(ctx);
    this.abilities.render(ctx);
    this.powerups.render(ctx);
    ctx.restore();
    this.drawDanger(ctx);
  }

  // Suelo de placas de acero, dibujado una sola vez por tamaño de pantalla
  buildBackground(dpr) {
    const w = this.width / ZMIN, h = this.height / ZMIN;   // suelo ampliado para el zoom
    const bg = this.bgCanvas || document.createElement('canvas');
    bg.width = w * dpr;
    bg.height = h * dpr;
    const c = bg.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    c.fillStyle = '#1c1c1e';
    c.fillRect(0, 0, w, h);

    // Placas grandes con ligera variación de tono
    const plate = 160;
    for (let x = 0; x < w; x += plate) {
      for (let y = 0; y < h; y += plate) {
        const shade = 26 + ((x * 7 + y * 13) % 9);
        c.fillStyle = `rgb(${shade}, ${shade}, ${shade + 2})`;
        c.fillRect(x + 1, y + 1, plate - 2, plate - 2);
      }
    }

    // Rejilla fina
    c.strokeStyle = 'rgba(255, 255, 255, 0.025)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= w; x += 40) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, h); }
    for (let y = 0; y <= h; y += 40) { c.moveTo(0, y + 0.5); c.lineTo(w, y + 0.5); }
    c.stroke();

    // Juntas entre placas
    c.strokeStyle = '#0d0d0e';
    c.lineWidth = 2;
    c.beginPath();
    for (let x = 0; x <= w; x += plate) { c.moveTo(x, 0); c.lineTo(x, h); }
    for (let y = 0; y <= h; y += plate) { c.moveTo(0, y); c.lineTo(w, y); }
    c.stroke();

    // Remaches en las esquinas de cada placa
    for (let x = 0; x <= w; x += plate) {
      for (let y = 0; y <= h; y += plate) {
        [[8, 8], [-8, 8], [8, -8], [-8, -8]].forEach(([dx, dy]) => {
          c.beginPath();
          c.arc(x + dx, y + dy, 2.5, 0, Math.PI * 2);
          c.fillStyle = '#3c3c40';
          c.fill();
          c.beginPath();
          c.arc(x + dx - 0.6, y + dy - 0.6, 1, 0, Math.PI * 2);
          c.fillStyle = '#5a5a60';
          c.fill();
        });
      }
    }

    // Manchas de desgaste
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 40; i++) {
      const x = rand() * w, y = rand() * h, rr = 20 + rand() * 70;
      const g = c.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, 'rgba(0, 0, 0, 0.18)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }

    // Plataforma de la torre con anillo de advertencia
    const cx = w / 2, cy = h / 2;
    c.beginPath();
    c.arc(cx, cy, 52, 0, Math.PI * 2);
    c.fillStyle = '#151516';
    c.fill();
    c.save();
    c.beginPath();
    c.arc(cx, cy, 52, 0, Math.PI * 2);
    c.arc(cx, cy, 42, 0, Math.PI * 2, true);
    c.clip();
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      c.beginPath();
      c.moveTo(cx + Math.cos(a0) * 42, cy + Math.sin(a0) * 42);
      c.lineTo(cx + Math.cos(a0 + 0.12) * 52, cy + Math.sin(a0 + 0.12) * 52);
      c.lineTo(cx + Math.cos(a1 + 0.12) * 52, cy + Math.sin(a1 + 0.12) * 52);
      c.lineTo(cx + Math.cos(a1) * 42, cy + Math.sin(a1) * 42);
      c.closePath();
      c.fillStyle = i % 2 ? '#141414' : '#c98326';
      c.fill();
    }
    c.restore();

    // Viñeta para oscurecer bordes
    const v = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, Math.max(w, h) * 0.75);
    v.addColorStop(0, 'rgba(0, 0, 0, 0)');
    v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    c.fillStyle = v;
    c.fillRect(0, 0, w, h);

    this.bgCanvas = bg;

    // Capa de sangre (mismo tamaño que el suelo); al cambiar de tamaño se conserva escalada
    const old = this.bloodCanvas;
    const blood = document.createElement('canvas');
    blood.width = bg.width; blood.height = bg.height;
    this.bloodDpr = dpr;
    this.bloodCtx = blood.getContext('2d');
    this.bloodCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (old) this.bloodCtx.drawImage(old, 0, 0, w, h);
    this.bloodCanvas = blood;
  }

  setupUpgradeButtons() {
    const panel = document.getElementById('upgrades-panel');
    Object.entries(UPGRADES).forEach(([key, upg]) => {
      const btn = document.createElement('button');
      btn.className = 'upgrade-btn key-btn';
      btn.dataset.key = key;
      btn.innerHTML = `<div class="label">${upg.label}</div><div class="cost">${upg.cost} oro</div>`;
      btn.addEventListener('click', () => this.buyUpgrade(key));
      panel.appendChild(btn);
    });
    this.refreshUpgradeButtons();
  }

  buyUpgrade(key) {
    const upg = UPGRADES[key];
    const price = this.priceOf(upg);
    if (this.gold < price || (upg.canApply && !upg.canApply(this.tower))) { sfx.play('denied'); return; }
    sfx.play('upgrade');
    this.gold -= price;
    upg.apply(this.tower);
    upg.cost = Math.floor(upg.cost * 1.6);
    if (upg.level !== undefined) upg.level++;
    this.hud.update();
  }

  priceOf(upg) {
    return Math.max(1, Math.round(upg.cost * this.shopDiscount));
  }

  refreshUpgradeButtons() {
    this.build?.refreshTools();
    document.querySelectorAll('.upgrade-btn').forEach((btn) => {
      const upg = UPGRADES[btn.dataset.key];
      const allowed = upg.canApply ? upg.canApply(this.tower) : true;
      
      if (btn.dataset.key === 'range' && !allowed) {
        btn.disabled = true;
        btn.innerHTML = `<div class="label">${upg.label}</div><div class="cost max">MAX</div>`;
        return;
      }

      if (btn.dataset.key === 'evolve') {
        if (this.tower.weaponLevel >= 3) {
          btn.disabled = true;
          btn.innerHTML = `<div class="label">${upg.label}</div><div class="cost max">LÁSER MAX</div>`;
          return;
        }
      }

      if (btn.dataset.key.startsWith('elem')) {
        if (this.tower.elementsBought >= 2 && !allowed) {
           btn.disabled = true;
           btn.innerHTML = `<div class="label">${upg.label}</div><div class="cost locked">BLOQUEADO</div>`;
           return;
        }
      }

      const price = this.priceOf(upg);
      const affordable = this.gold >= price;
      btn.disabled = !affordable || !allowed;
      const levelText = upg.level !== undefined ? `<span class="level">NV${upg.level}</span>` : '';
      const html = `<div class="label">${upg.label}${levelText}</div><div class="cost">${price} oro</div>`;
      if (btn.innerHTML !== html) btn.innerHTML = html;
    });
  }
}