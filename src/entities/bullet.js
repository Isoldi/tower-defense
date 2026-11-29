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

    if (target) {
      // Si hay objetivo, calculamos dirección hacia él
      const dx = target.x - x;
      const dy = target.y - y;
      const dist = Math.hypot(dx, dy) || 1;
      this.vx = (dx / dist) * this.speed;
      this.vy = (dy / dist) * this.speed;
    } else {
      // Si no hay objetivo (ej: Gatling), volará recto (vx y vy se asignan después)
      this.vx = 0;
      this.vy = 0;
    }

    this.lost = false;
    this.hitEnemies = new Set();
  }

  update(dt, enemies) {
    // --- Modo dirigido (target vivo) ---
    if (this.target && !this.target.dead && !this.lost) {
      const dx = this.target.x - this.x;
      const dy = this.target.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist < this.speed * dt + this.radius) {
        this.target.hp -= this.damage;
        if (this.target.hp <= 0) this.target.dead = true;
        this.dead = true;
        return;
      }

      this.x += (dx / dist) * this.speed * dt;
      this.y += (dy / dist) * this.speed * dt;
      return;
    }

    // --- Modo recto (Gatling o bala perdida) ---
    this.lost = true;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Comprobar colisión con enemigos reales
    for (const e of enemies) {
      if (e.dead || this.hitEnemies.has(e)) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d < this.radius + e.radius) {
        e.hp -= this.damage;
        if (e.hp <= 0) e.dead = true;
        this.hitEnemies.add(e);
      }
    }

    // Fuera del mapa → muere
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

    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(this.x, this.y);
    
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = this.lost ? '#ff8844' : '#ffee55';
    
    ctx.shadowBlur = 6;
    ctx.shadowColor = ctx.strokeStyle;
    
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}