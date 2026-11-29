import { Bullet } from './bullet.js';

export class Tower {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.range = 160;
    this.maxRange = 300;
    
    // Sistema de armas
    this.weaponType = 'cannon'; // 'cannon' | 'gatling' | 'laser'
    this.weaponLevel = 1;

    this.fireRate = 1.2;
    this.damage = 12;
    this.cooldown = 0;
    this.hp = 100;
    this.maxHp = 100;
    this.angle = 0;
    this.turnSpeed = 8; // Velocidad de giro natural
  }

    evolveWeapon() {
    if (this.weaponLevel === 1) {
      this.weaponType = 'gatling';
      this.weaponLevel = 2;
      //  MODIFICADO: Multiplicamos las estadísticas actuales en vez de sobrescribirlas
      this.fireRate *= 5;     
      this.damage *= 0.7;      
    } else if (this.weaponLevel === 2) {
      this.weaponType = 'laser';
      this.weaponLevel = 3;
      //  MODIFICADO: El láser hereda el poder del Gatling
      this.fireRate *= 2.5;    
      this.damage *= 0.8;      
    }
  }

  update(dt, enemies, bullets, bounds) {
    this.cooldown -= dt;

    const target = this.findTarget(enemies);
    if (!target) return;

    // --- Lógica de giro suave ---
    const targetAngle = Math.atan2(target.y - this.y, target.x - this.x);
    let diff = targetAngle - this.angle;
    
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const maxTurn = this.turnSpeed * dt;
    if (Math.abs(diff) <= maxTurn) {
      this.angle = targetAngle;
    } else {
      this.angle += Math.sign(diff) * maxTurn;
    }

    // Si el ángulo no está alineado, no dispara NADA (ni daño ni balas)
    if (Math.abs(diff) > 0.1) return; 

    if (this.cooldown > 0) return;

    // --- Lógica de disparo ---
    if (this.weaponType === 'laser') {
      enemies.forEach(e => {
        if (e.dead) return;
        const distToLine = Math.abs(
          Math.cos(this.angle) * (e.y - this.y) - Math.sin(this.angle) * (e.x - this.x)
        );
        if (distToLine < 15) {
          e.hp -= this.damage;
          if (e.hp <= 0) e.dead = true;
        }
      });
    } else {
      // El cañón y el gatling disparan balas
      if (this.weaponType === 'gatling') {
        // Dispersión del Gatling
        const spread = (Math.random() - 0.5) * 0.3; 
        const spreadAngle = this.angle + spread;
        
        //  NUEVO: Creamos la bala sin objetivo (target = null)
        const b = new Bullet(this.x, this.y, null, this.damage, bounds);
        //  Le asignamos la dirección recta con la dispersión
        b.vx = Math.cos(spreadAngle) * b.speed;
        b.vy = Math.sin(spreadAngle) * b.speed;
        bullets.push(b);
      } else {
        // Cañón normal (persigue al enemigo)
        bullets.push(new Bullet(this.x, this.y, target, this.damage, bounds));
      }
    }

    this.cooldown = 1 / this.fireRate;
  }

  findTarget(enemies) {
    let best = null;
    let bestDist = Infinity;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d <= this.range && d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  render(ctx) {
    // Base
    ctx.beginPath();
    ctx.arc(this.x, this.y, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#2a4d8f';
    ctx.fill();
    ctx.strokeStyle = '#6a9aff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Cañón
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    
    if (this.weaponType === 'cannon') {
      ctx.fillStyle = '#8ab4ff';
      ctx.fillRect(0, -6, 34, 12);
    } else if (this.weaponType === 'gatling') {
      ctx.fillStyle = '#ffaa00'; // Naranja
      ctx.fillRect(0, -8, 38, 16); // Más grueso
    } else if (this.weaponType === 'laser') {
      ctx.fillStyle = '#ff00ff'; // Magenta
      ctx.fillRect(0, -4, 42, 8); // Más fino y largo
    }
    ctx.restore();

    // Núcleo
    ctx.beginPath();
    ctx.arc(this.x, this.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = this.weaponType === 'laser' ? '#ff88ff' : '#aaccff'; 
    ctx.fill();

    // Barra de vida
    const w = 50, h = 5;
    const hpPct = Math.max(0, this.hp / this.maxHp);
    ctx.fillStyle = '#500';
    ctx.fillRect(this.x - w / 2, this.y + 34, w, h);
    ctx.fillStyle = hpPct > 0.3 ? '#3f3' : '#f33';
    ctx.fillRect(this.x - w / 2, this.y + 34, w * hpPct, h);
  }
}