import { bulletAfterHit } from '../systems/ammo.js';

export class Bullet {
  constructor(x, y, target, damage, bounds) {
    this.x = x;
    this.y = y;
    this.target = target;
    this.damage = damage;
    this.speed = 450;
    this.dead = false;
    this.radius = 4;
    this.bounds = bounds;
    this.element = 'none';

    if (target) {
      const dx = target.x - x;
      const dy = target.y - y;
      const dist = Math.hypot(dx, dy) || 1;
      this.vx = (dx / dist) * this.speed;
      this.vy = (dy / dist) * this.speed;
    } else {
      this.vx = 0;
      this.vy = 0;
    }

    this.lost = false;
    this.hitEnemies = new Set();
    this.ammo = null;     // munición especial (ver systems/ammo.js)
    this.hops = 0;
  }

  // Cambia de objetivo (rebote o persecución)
  retarget(n) {
    this.target = n;
    this.lost = false;
    this.dead = false;
    const dx = n.x - this.x, dy = n.y - this.y, d = Math.hypot(dx, dy) || 1;
    this.vx = (dx / d) * this.speed;
    this.vy = (dy / d) * this.speed;
  }

  applyLightning(enemies, maxChains, freeze = false) {
    let chains = maxChains;
    for (const e of enemies) {
      if (chains <= 0) break;
      if (e.dead || e === this.target) continue;
      if (Math.hypot(e.x - this.x, e.y - this.y) < 120) {
        e.hp -= this.damage * 0.5;
        if (freeze) e.slowTimer = 2;
        if (e.hp <= 0) e.dead = true;
        chains--;
      }
    }
  }

  applyEffects(enemy, enemies) {
    if (this.element === 'fire') {
      enemy.burnTimer = 3;
      enemy.burnDamage = this.damage * 0.3;
    } else if (this.element === 'ice') {
      enemy.slowTimer = 2;
    } else if (this.element === 'poison') {
      enemy.poisonTimer = 5;
      enemy.poisonDamage = this.damage * 0.2;
    } else if (this.element === 'lightning') {
      this.applyLightning(enemies, 2);
    } else if (this.element === 'plasma') {
      enemies.forEach(e => {
        if (!e.dead && e !== enemy && Math.hypot(e.x - enemy.x, e.y - enemy.y) < 60) {
          e.hp -= this.damage * 0.5;
        }
      });
    } else if (this.element === 'frostStorm') {
      enemy.slowTimer = 3;
      this.applyLightning(enemies, 3, true);
    } else if (this.element === 'plague') {
      if (enemy.hp <= 0) {
        enemies.forEach(e => {
          if (!e.dead && e !== enemy && Math.hypot(e.x - enemy.x, e.y - enemy.y) < 80) {
            e.poisonTimer = 4;
            e.poisonDamage = this.damage * 0.3;
          }
        });
      }
    } else if (this.element === 'toxicIce') {
      enemy.slowTimer = 3;
      enemy.poisonTimer = 4;
      enemy.poisonDamage = this.damage * 0.2;
    } else if (this.element === 'acidVapor') {
      enemy.poisonTimer = 6;
      enemy.poisonDamage = this.damage * 0.4;
    }
  }

  update(dt, enemies) {
    if (this.target && !this.target.dead && !this.lost) {
      const dx = this.target.x - this.x;
      const dy = this.target.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist < this.speed * dt + this.radius) {
        const t = this.target;
        t.hp -= this.damage;
        this.applyEffects(t, enemies);
        if (t.hp <= 0) t.dead = true;
        this.dead = true;
        if (this.ammo) bulletAfterHit(this, t, enemies);
        return;
      }

      this.x += (dx / dist) * this.speed * dt;
      this.y += (dy / dist) * this.speed * dt;
      return;
    }

    if (this.ammo === 'perseguidora' && this.target && this.target.dead && this.hops < 4) {
      const n = enemies.find((e) => !e.dead && !e.hidden && !this.hitEnemies.has(e) && Math.hypot(e.x - this.x, e.y - this.y) < 320);
      if (n) { this.retarget(n); return; }
    }
    this.lost = true;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    for (const e of enemies) {
      if (e.dead || this.hitEnemies.has(e)) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d < this.radius + e.radius) {
        e.hp -= this.damage;
        this.applyEffects(e, enemies);
        if (e.hp <= 0) e.dead = true;
        this.hitEnemies.add(e);
        if (this.ammo) {
          if (bulletAfterHit(this, e, enemies)) { if (!this.lost) return; }
          else { this.dead = true; return; }
        } else {
          this.dead = true;   // la bala normal se queda en el primer enemigo (solo la perforante atraviesa)
          return;
        }
      }
    }

    if (
      this.x < -20 || this.x > this.bounds.width + 20 ||
      this.y < -20 || this.y > this.bounds.height + 20
    ) {
      this.dead = true;
    }
  }

  render(ctx) {
    const tailLength = 8;
    const angle = Math.atan2(this.vy, this.vx);
    const tailX = this.x - Math.cos(angle) * tailLength;
    const tailY = this.y - Math.sin(angle) * tailLength;

    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';

    if (this.ammo) {
      const col = { rebote: '#7fe8ff', perseguidora: '#ff7fe0', perforante: '#f4f4ff', lava: '#ff7a1a', plasma: '#ff4fd8' }[this.ammo];
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.shadowBlur = 10; ctx.shadowColor = col;
      if (this.ammo === 'perforante') {
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(this.x - Math.cos(angle) * 16, this.y - Math.sin(angle) * 16); ctx.lineTo(this.x, this.y); ctx.stroke();
      } else if (this.ammo === 'lava' || this.ammo === 'plasma') {
        ctx.beginPath(); ctx.arc(this.x, this.y, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = this.ammo === 'lava' ? '#ffd27a' : '#ffd6f7';
        ctx.beginPath(); ctx.arc(this.x, this.y, 2.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(this.x, this.y); ctx.lineWidth = 3; ctx.stroke();
        ctx.beginPath(); ctx.arc(this.x, this.y, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
      return;
    }

    if (this.element === 'fire' || this.element === 'plasma') {
      ctx.beginPath();
      ctx.arc(this.x, this.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = this.element === 'fire' ? '#ff4400' : '#ff00ff';
      ctx.shadowBlur = 10;
      ctx.shadowColor = ctx.fillStyle;
      ctx.fill();
    } 
    else if (this.element === 'ice' || this.element === 'frostStorm') {
      ctx.strokeStyle = this.element === 'ice' ? '#00ccff' : '#88ccff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.x - 4, this.y);
      ctx.lineTo(this.x + 4, this.y);
      ctx.moveTo(this.x, this.y - 4);
      ctx.lineTo(this.x, this.y + 4);
      ctx.stroke();
    }
    else if (this.element === 'poison' || this.element === 'acidVapor' || this.element === 'toxicIce' || this.element === 'plague') {
      ctx.beginPath();
      ctx.arc(this.x, this.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#44ff44';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    else {
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(this.x, this.y);
      
      if (this.element === 'lightning') ctx.strokeStyle = '#ffff00';
      else if (this.element === 'vapor') ctx.strokeStyle = '#ffffff';
      else ctx.strokeStyle = this.lost ? '#ff8844' : '#ffee55';

      ctx.shadowBlur = 6;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.stroke();
    }
    
    ctx.shadowBlur = 0;
  }
}