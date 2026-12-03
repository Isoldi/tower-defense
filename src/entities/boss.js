// ---------------------------------------------------------------
// Jefes con mecánicas propias. Aparecen cada 5 oleadas:
//   5, 20, 35...  Matriarca  -> pone crías y revienta al 50% de vida
//  10, 25, 40...  Coloso     -> escudo de placas regenerable y embestidas
//  15, 30, 45...  Devorador  -> se teletransporta y apaga mini-torretas
// ---------------------------------------------------------------
import { settings } from '../systems/settings.js';
import { Enemy } from './enemy.js';
import { sfx } from '../systems/audio.js';

export const BOSSES = {
  matriarca: { name: 'La Matriarca', color: '#ff8a3d', hpMult: 1.0, speed: 0.8 },
  coloso: { name: 'El Coloso', color: '#d9d2c0', hpMult: 0.75, speed: 0.9 },
  devorador: { name: 'El Devorador', color: '#c86bff', hpMult: 0.9, speed: 1.0 },
};
export const BOSS_ORDER = ['matriarca', 'coloso', 'devorador'];

export function bossForWave(wave) {
  if (wave < 5 || wave % 5 !== 0) return null;
  return BOSS_ORDER[(wave / 5 - 1) % BOSS_ORDER.length];
}

export class Boss extends Enemy {
  constructor(x, y, id, game, scale = 1) {
    const def = BOSSES[id];
    const wave = game.wave;
    super(x, y, {
      hp: Math.round((750 + wave * 240) * def.hpMult * scale),
      speed: (20 + wave) * def.speed,
      damage: 0,
      reward: 150 + wave * 15,
      radius: id === 'coloso' ? 38 : 35,
      color: def.color,
      type: 'boss',
    });
    this.bossId = id;
    this.def = def;
    this.game = game;
    this.t = 0;

    // Matriarca
    this.layTimer = 3;
    this.burst = false;
    // Coloso
    this.shieldMax = id === 'coloso' ? Math.round(this.maxHp * 0.6) : 0;
    this.shield = this.shieldMax;
    this.lastHp = this.hp;
    this.sinceHit = 0;
    this.chargeTimer = 6;
    this.windup = 0;
    this.charging = 0;
    this.shieldFlash = 0;
    // Devorador
    this.blinkTimer = 5;
    this.shotTimer = 3;
    this.orbs = [];
    this.blinkFx = 0;
  }

  get fx() { return this.game.build.fx; }

  update(dt, tower, enemies, walls) {
    this.t += dt;
    this.shieldFlash = Math.max(0, this.shieldFlash - dt * 3);
    this.blinkFx = Math.max(0, this.blinkFx - dt * 2);

    if (this.bossId === 'coloso') this.absorbDamage(dt);
    if (this.dead || this.hp <= 0) { this.dead = true; return; }

    const frozen = this.freezeTimer > 0;
    if (!frozen) {
      if (this.bossId === 'matriarca') this.updateMatriarca(dt);
      else if (this.bossId === 'coloso') this.updateColoso(dt, tower);
      else if (this.bossId === 'devorador') this.updateDevorador(dt, tower);
    }
    this.updateOrbs(dt, tower);

    // El Coloso se queda quieto mientras carga la embestida
    if (this.windup > 0) {
      super.update(0, tower, enemies, walls);
      this.windup -= dt;
      if (this.windup <= 0) { this.charging = 0.9; sfx.play('wallBreak'); }
      return;
    }
    const base = this.speed;
    if (this.charging > 0) {
      this.charging -= dt;
      this.speed = base * 4;
      this.slowTimer = 0;
    }
    super.update(dt, tower, enemies, walls);
    this.speed = base;
  }

  // ---------- Matriarca ----------
  updateMatriarca(dt) {
    this.layTimer -= dt;
    if (this.layTimer <= 0) {
      this.layTimer = 3.5;
      this.spawnBrood(3, 30);
    }
    if (!this.burst && this.hp < this.maxHp * 0.5) {
      this.burst = true;
      this.spawnBrood(8, 50);
      this.game.build.addEffect({ kind: 'ring', x: this.x, y: this.y, r: 90, color: '#ff8a3d', life: 0.5 });
      this.fx.splash(this.x, this.y, [255, 138, 61], 30);
      sfx.play('explosion');
    }
  }

  spawnBrood(n, spread) {
    const sp = this.game.spawner;
    for (let i = 0; i < n; i++) {
      const cfg = sp.makeConfig('runner', this.game.wave);
      cfg.reward = Math.max(1, Math.round(cfg.reward * 0.4));
      cfg.hp = Math.round(cfg.hp * 0.8);
      const a = Math.random() * Math.PI * 2;
      const crawler = new Enemy(this.x + Math.cos(a) * spread, this.y + Math.sin(a) * spread, cfg);
      this.game.enemies.push(crawler);
    }
    this.fx.splash(this.x, this.y, [200, 255, 120], 10);
    sfx.play('poison');
  }

  // ---------- Coloso ----------
  // Todo el daño que recibe va primero al escudo de placas
  absorbDamage(dt) {
    const lost = this.lastHp - this.hp;
    if (lost > 0) {
      this.sinceHit = 0;
      if (this.shield > 0) {
        const soak = Math.min(this.shield, lost);
        this.shield -= soak;
        this.hp += soak;
        this.dead = this.hp <= 0;
        this.shieldFlash = 1;
        if (this.shield <= 0) {
          sfx.play('wallBreak');
          this.game.build.addEffect({ kind: 'ring', x: this.x, y: this.y, r: 70, color: '#d9d2c0', life: 0.5 });
          this.fx.sparks(this.x, this.y, 30, [230, 225, 210]);
        }
      }
    } else {
      this.sinceHit += dt;
      // Si nadie le daña durante 4 s, las placas se vuelven a montar
      if (this.sinceHit > 5 && this.shield < this.shieldMax) {
        this.shield = Math.min(this.shieldMax, this.shield + this.shieldMax * 0.1 * dt);
      }
    }
    this.lastHp = this.hp;
  }

  updateColoso(dt, tower) {
    if (this.windup > 0 || this.charging > 0) return;
    this.chargeTimer -= dt;
    const dist = Math.hypot(tower.x - this.x, tower.y - this.y);
    if (this.chargeTimer <= 0 && dist > 140) {
      this.chargeTimer = 7;
      this.windup = 1.3;
      sfx.play('orbitalWarn');
    }
  }

  // ---------- Devorador ----------
  updateDevorador(dt, tower) {
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkTimer = 6;
      const dx = tower.x - this.x, dy = tower.y - this.y;
      const dist = Math.hypot(dx, dy);
      const jump = Math.min(130, dist - 190);
      if (jump > 20) {
        this.fx.sparks(this.x, this.y, 20, [200, 107, 255]);
        this.blinkFrom = { x: this.x, y: this.y };
        this.x += (dx / dist) * jump;
        this.y += (dy / dist) * jump;
        this.blinkFx = 1;
        this.fx.sparks(this.x, this.y, 20, [200, 107, 255]);
        sfx.play('zap');
      }
    }
    this.shotTimer -= dt;
    if (this.shotTimer <= 0) {
      this.shotTimer = 4;
      // Apunta a la mini-torreta activa más cercana; si no hay, a la torre
      const turrets = this.game.build.turrets().filter((t) => !(t.disabled > 0));
      let target = null, best = Infinity;
      turrets.forEach((t) => {
        const d = Math.hypot(t.x - this.x, t.y - this.y);
        if (d < best) { best = d; target = t; }
      });
      const tx = target ? target.x : tower.x, ty = target ? target.y : tower.y;
      const a = Math.atan2(ty - this.y, tx - this.x);
      this.orbs.push({ x: this.x, y: this.y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, target, life: 6 });
      sfx.play('laser');
    }
  }

  updateOrbs(dt, tower) {
    this.orbs.forEach((o) => {
      o.life -= dt;
      // Persigue suavemente a su objetivo
      const tx = o.target ? o.target.x : tower.x, ty = o.target ? o.target.y : tower.y;
      const a = Math.atan2(ty - o.y, tx - o.x);
      o.vx += (Math.cos(a) * 170 - o.vx) * dt * 2;
      o.vy += (Math.sin(a) * 170 - o.vy) * dt * 2;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (Math.hypot(tx - o.x, ty - o.y) < 14) {
        o.life = 0;
        if (o.target && this.game.build.turrets().includes(o.target)) {
          o.target.disabled = 5;
        } else if (!tower.shielded) {
          tower.hp -= tower.maxHp * 0.04 * (1 - tower.armor);
        }
        this.game.build.addEffect({ kind: 'ring', x: tx, y: ty, r: 34, color: '#c86bff', life: 0.4 });
        this.fx.sparks(tx, ty, 16, [200, 107, 255]);
        sfx.play('zap');
      }
    });
    this.orbs = this.orbs.filter((o) => o.life > 0);
  }

  render(ctx) {
    const tower = this.game.tower;

    // Aviso de embestida: franja roja hasta la torre
    if (this.windup > 0) {
      const a = Math.atan2(tower.y - this.y, tower.x - this.x);
      const len = Math.hypot(tower.x - this.x, tower.y - this.y);
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(a);
      ctx.globalAlpha = settings.softFx ? 0.32 : 0.25 + 0.25 * Math.sin(this.t * 25);
      ctx.fillStyle = '#ff3b2f';
      ctx.fillRect(0, -this.radius * 0.8, len, this.radius * 1.6);
      ctx.restore();
    }

    // Rastro del teletransporte
    if (this.blinkFx > 0 && this.blinkFrom) {
      ctx.save();
      ctx.globalAlpha = this.blinkFx * 0.6;
      ctx.strokeStyle = '#c86bff';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(this.blinkFrom.x, this.blinkFrom.y);
      ctx.lineTo(this.x, this.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(this.blinkFrom.x, this.blinkFrom.y, this.radius * (1 + (1 - this.blinkFx)), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Aura del jefe
    ctx.save();
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius * 1.7 + Math.sin(this.t * 3) * 3, 0, Math.PI * 2);
    ctx.strokeStyle = this.def.color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.stroke();
    ctx.restore();

    super.render(ctx);

    // Escudo de placas del Coloso
    if (this.shield > 0) {
      const k = this.shield / this.shieldMax;
      const plates = 8;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.t * 0.4);
      for (let i = 0; i < plates; i++) {
        if (i / plates >= k + 0.001) continue;
        const a0 = (i / plates) * Math.PI * 2 + 0.06, a1 = ((i + 1) / plates) * Math.PI * 2 - 0.06;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius * 1.35, a0, a1);
        ctx.arc(0, 0, this.radius * 1.12, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = this.shieldFlash > 0 ? `rgba(255,255,255,${0.5 + this.shieldFlash * 0.4})` : 'rgba(190, 185, 170, 0.75)';
        ctx.fill();
        ctx.strokeStyle = '#4a463d';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Orbes del Devorador
    this.orbs.forEach((o) => {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.arc(o.x, o.y, 7 + Math.sin(this.t * 20) * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#c86bff';
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#c86bff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(o.x, o.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    });
  }
}
