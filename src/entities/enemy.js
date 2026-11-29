export class Enemy {
  constructor(x, y, config) {
    this.x = x;
    this.y = y;
    this.maxHp = config.hp;
    this.hp = config.hp;
    this.speed = config.speed;
    this.damage = config.damage;
    this.reward = config.reward;
    this.radius = config.radius;
    this.color = config.color;
    this.dead = false;
    this.reachedTower = false;
  }

  update(dt, tower) {
    const dx = tower.x - this.x;
    const dy = tower.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist < this.radius + 26) {
      this.reachedTower = true;
      return;
    }

    this.x += (dx / dist) * this.speed * dt;
    this.y += (dy / dist) * this.speed * dt;
  }

  render(ctx) {
    // Cuerpo
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = this.color;
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Barra de vida
    const w = this.radius * 2;
    const hpPct = Math.max(0, this.hp / this.maxHp);
    ctx.fillStyle = '#500';
    ctx.fillRect(this.x - w / 2, this.y - this.radius - 10, w, 4);
    ctx.fillStyle = '#3f3';
    ctx.fillRect(this.x - w / 2, this.y - this.radius - 10, w * hpPct, 4);
  }
}