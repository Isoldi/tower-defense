import { sfx } from '../systems/audio.js';
import { drawEnemyBody } from './enemyArt.js';

export class Enemy {
  constructor(x, y, config) {
    this.x = x;
    this.y = y;
    this.maxHp = config.hp;
    this.hp = config.hp;
    
    this.baseSpeed = config.speed;
    this.speed = config.speed;
    
    this.damage = config.damage;
    this.reward = config.reward;
    this.radius = config.radius;
    this.color = config.color;
    this.type = config.type || 'normal';
    this.dead = false;
    this.reachedTower = false;
    
    this.healCooldown = 0;
    this.freezeTimer = 0;
    this.freezeImmune = 0;
    this.burnTimer = 0;
    this.burnDamage = 0;
    this.slowTimer = 0;
    this.poisonTimer = 0;
    this.poisonDamage = 0;

    // Animación y visibilidad
    this.facing = 0;
    this.phase = Math.random() * 6;
    this.healFlash = 0;
    this.hidden = this.type === 'stalker';

    // Rasgo de oleada
    this.fireMult = config.fireMult || 1;
    this.slowImmune = !!config.slowImmune;
    this.poisonImmune = !!config.poisonImmune;
    this.regen = config.regen || 0;
    this.traitColor = config.traitColor || null;
  }

  // Congela un instante; tras descongelarse, 1,5 s de respiro
  freeze(t) { if (!(this.freezeImmune > 0)) this.freezeTimer = Math.max(this.freezeTimer || 0, t); }

  update(dt, tower, enemies, walls = []) {
    if (this.slowImmune) this.slowTimer = 0;
    if (this.poisonImmune) this.poisonTimer = 0;
    if (this.regen > 0 && this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * this.regen * dt);

    if (this.burnTimer > 0) {
      this.burnTimer -= dt;
      this.hp -= this.burnDamage * this.fireMult * dt;
      if (this.hp <= 0) this.dead = true;
    }
    if (this.poisonTimer > 0) {
      this.poisonTimer -= dt;
      this.hp -= this.poisonDamage * dt;
      if (this.hp <= 0) this.dead = true;
    }
    if (this.slowTimer > 0) {
      this.slowTimer -= dt;
      if (this.slowTimer <= 0) {
        this.speed = this.baseSpeed;
      }
    }
    
    this.healFlash = Math.max(0, this.healFlash - dt * 2);
    if (this.revealTimer > 0) this.revealTimer -= dt;

    if (this.freezeImmune > 0) this.freezeImmune -= dt;
    if (this.freezeTimer > 0) {
      this.freezeTimer -= dt;
      if (this.freezeTimer <= 0) this.freezeImmune = 1.5;   // no se puede congelar sin parar en el borde
      return;
    }

    const dx = tower.x - this.x;
    const dy = tower.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (this.type === 'healer') {
      this.healCooldown -= dt;
      if (this.healCooldown <= 0) {
        enemies.forEach(e => {
          if (e !== this && !e.dead) {
            const d = Math.hypot(e.x - this.x, e.y - this.y);
            if (d < 150) {
              e.hp = Math.min(e.maxHp, e.hp + 5);
            }
          }
        });
        this.healCooldown = 2;
        this.healFlash = 1;
      }
    }

    if (dist < this.radius + 26) {
      this.reachedTower = true;
      if (tower.shielded) return;
      sfx.play('hit');

      if (this.type === 'boss') {
        if (tower.hp < tower.maxHp * 0.5) {
          tower.hp = 0; 
        } else {
          tower.hp -= tower.hp * 0.30 * (1 - tower.armor); 
        }
      } else {
        tower.hp -= this.damage * (1 - tower.armor);
      }
      return;
    }

    // Murallas: el enemigo se para a golpearlas (el jefe las aplasta)
    for (const w of walls) {
      if (w.hp > 0 && Math.hypot(w.x - this.x, w.y - this.y) < w.r + this.radius) {
        if (this.type === 'boss') { w.hp = 0; break; }
        w.hp -= Math.max(4, this.damage * 3) * dt;
        return;
      }
    }

    let currentSpeed = this.slowTimer > 0 ? this.speed * 0.5 : this.speed;
    if (tower.slowAura > 0 && dist <= tower.range * tower.rangeMultiplier) {
      currentSpeed *= 1 - tower.slowAura;
    }
    this.facing = Math.atan2(dy, dx);
    this.phase += currentSpeed * dt * 0.18;
    this.x += (dx / dist) * currentSpeed * dt;
    this.y += (dy / dist) * currentSpeed * dt;
  }

  render(ctx) {
    // Acechador fuera del radio de detección: solo un leve temblor del aire
    if (this.hidden) {
      const t = performance.now() / 200 + this.phase;
      ctx.beginPath();
      ctx.arc(this.x + Math.sin(t) * 1.5, this.y, this.radius * 0.9, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(200, 180, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.stroke();
      return;
    }

    drawEnemyBody(ctx, this);

    if (this.freezeTimer > 0) {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(170, 230, 255, 0.35)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(200, 240, 255, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // Barra de vida solo cuando ha recibido daño
    if (this.hp < this.maxHp) {
      const w = Math.max(18, this.radius * 2.2);
      const hpPct = Math.max(0, this.hp / this.maxHp);
      const by = this.y - this.radius * 1.6 - 8;
      ctx.fillStyle = '#0d0d0d';
      ctx.fillRect(this.x - w / 2 - 1, by - 1, w + 2, 5);
      ctx.fillStyle = '#3a0c08';
      ctx.fillRect(this.x - w / 2, by, w, 3);
      ctx.fillStyle = this.type === 'boss' ? '#ff3b2f' : hpPct > 0.4 ? '#e8a443' : '#ff6a2f';
      ctx.fillRect(this.x - w / 2, by, w * hpPct, 3);
    }
  }
}