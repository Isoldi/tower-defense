import { laserExtras } from '../systems/ammo.js';
import { Bullet } from './bullet.js';
import { sfx } from '../systems/audio.js';

// ---------------------------------------------------------------
// Calor: cada disparo calienta la torre. Si llega a 100 se bloquea
// y tiene que enfriarse del todo. Por encima de 70 está en "zona
// caliente" y hace más daño. Con la cadencia base de cada arma el
// calor nunca se pasa; al subir la cadencia empieza el riesgo.
// ---------------------------------------------------------------
export const HEAT = {
  baseRate: { cannon: 1.2, gatling: 4.8, laser: 7.2 }, // cadencia nominal de cada arma
  perSecond: 13,   // calor por segundo disparando a la cadencia nominal
  cool: 12,        // enfriamiento por segundo
  idleCool: 25,    // enfriamiento si lleva un rato sin disparar
  ventCool: 30,    // enfriamiento mientras está bloqueada
  hotZone: 70,     // a partir de aquí, bonus de daño
};

export class Tower {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.range = 160;
    this.maxRange = 300;
    
    this.weaponType = 'cannon';
    this.weaponLevel = 1;
    
    this.elementPrimary = 'none'; 
    this.elementSecondary = 'none';
    this.combinedElement = 'none'; 
    this.elementsBought = 0;

    this.fireRate = 1.2;
    this.damage = 12;
    this.cooldown = 0;
    this.hp = 150;
    this.maxHp = 150;
    this.angle = 0;
    this.turnSpeed = 8;
    this.rangeMultiplier = 1;

    // Modificadores de cartas
    this.critChance = 0;
    this.armor = 0;
    this.regen = 0;
    this.slowAura = 0;
    this.multishot = 0;

    // Power-ups
    this.rateBuff = 1;
    this.shielded = false;
    this.heat = 0;           // 0..1, brillo rojo (lo calcula la torre a partir de temp)
    this.overheated = false; // bloqueada enfriándose

    // Calor
    this.temp = 0;           // 0..100
    this.sinceShot = 9;
    this.coolMult = 1;       // mejoras de refrigeración
    this.ammo = null;        // munición especial (carta ESPECIAL)
    this.arcs = [];          // arcos del láser con rebote/persecución (solo dibujo)
    this.heatMult = 1;       // calor por disparo
    this.hotBonus = 0.25;    // daño extra en zona caliente
    this.ventFx = 0;
  }

  // Daño de un disparo, con posible crítico (x2)
  rollDamage() {
    const dmg = this.temp >= HEAT.hotZone ? this.damage * (1 + this.hotBonus) : this.damage;
    return Math.random() < this.critChance ? dmg * 2 : dmg;
  }

  get hot() { return this.temp >= HEAT.hotZone && !this.overheated; }

  // Sube a tope y bloquea (fin de la Sobrecarga o calor al 100)
  forceOverheat() {
    if (this.reactorHeart) return;
    this.temp = 100;
    this.overheated = true;
    sfx.play('overheat');
  }

  // El refrigerante rinde cada vez menos: pasado x1,5, cada mejora enfría solo un 40% de lo que parece
  get effCool() { const c = this.coolMult; return c <= 1.5 ? c : 1.5 + (c - 1.5) * 0.4; }

  updateHeat(dt) {
    this.sinceShot += dt;
    // Corazón de reactor (legendaria): siempre al rojo, nunca se bloquea
    if (this.reactorHeart) { this.temp = 80; this.overheated = false; this.heat = 0.6; return; }
    if (this.overheated) {
      this.temp -= HEAT.ventCool * this.effCool * dt;
      if (this.temp <= 0) { this.temp = 0; this.overheated = false; sfx.play('ready'); }
    } else {
      const rate = this.sinceShot > 0.8 ? HEAT.idleCool : HEAT.cool;
      this.temp = Math.max(0, this.temp - rate * this.effCool * dt);
    }
    if (this.overdriveOn) { this.heat = 1; return; }
    this.heat = this.overheated ? Math.max(0.35, this.temp / 100) : this.temp > 50 ? (this.temp - 50) / 50 : 0;
  }

  addShotHeat() {
    this.sinceShot = 0;
    if (this.overdriveOn) return;   // la Sobrecarga no calienta mientras dura
    // La Sobrecarga y el power-up de disparo rápido no dan calor extra
    const perShot = HEAT.perSecond / HEAT.baseRate[this.weaponType];
    this.temp += (perShot * this.heatMult) / Math.max(1, this.rateBuff);
    this.sinceShot = 0;
    if (this.temp >= 100) this.forceOverheat();
  }

  evolveWeapon() {
    if (this.weaponLevel === 1) {
      this.weaponType = 'gatling';
      this.weaponLevel = 2;
      this.fireRate *= 4;
      this.damage *= 0.6;
    } else if (this.weaponLevel === 2) {
      this.weaponType = 'laser';
      this.weaponLevel = 3;
      // El láser atraviesa a todos los de la línea, así que pega menos por impacto
      this.fireRate *= 1.5;
      this.damage *= 0.45;
    }
  }

  update(dt, enemies, bullets, bounds) {
    this.cooldown -= dt;
    this.updateHeat(dt);
    this.arcs = this.arcs.filter((a) => (a.life -= dt) > 0);
    if (this.regen > 0 && this.hp > 0) {
      this.hp = Math.min(this.maxHp, this.hp + this.regen * dt);
    }

    const target = this.findTarget(enemies);
    if (!target) return;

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

    if (Math.abs(diff) > 0.1) return; 
    if (this.cooldown > 0 || this.overheated) return;

    if (this.weaponType === 'laser') {
      const hits = [];
      const wide = this.ammo === 'perforante' ? 24 : this.ammo === 'plasma' ? 22 : this.ammo === 'lava' ? 19 : 15;
      const mult = this.ammo === 'perforante' ? 1.25 : 1;
      let lastDmg = 0;
      enemies.forEach(e => {
        if (e.dead) return;
        const distToLine = Math.abs(
          Math.cos(this.angle) * (e.y - this.y) - Math.sin(this.angle) * (e.x - this.x)
        );
        if (distToLine < wide) {
          lastDmg = this.rollDamage() * mult;
          e.hp -= lastDmg;
          if (e.hp <= 0) e.dead = true;
          hits.push(e);
        }
      });
      if (this.ammo && hits.length) {
        this.arcs = laserExtras(this, hits, enemies, lastDmg).map((a) => ({ ...a, life: 0.18 }));
      }
    } else {
      const elementToUse = this.combinedElement !== 'none' ? this.combinedElement : this.elementPrimary;

      const shots = 1 + this.multishot;

      if (this.weaponType === 'gatling') {
        for (let s = 0; s < shots; s++) {
          const spread = (Math.random() - 0.5) * (0.12 + this.multishot * 0.08);   // abanico estrecho: las balas ya no barren a los de al lado
          const spreadAngle = this.angle + spread;

          const b = new Bullet(this.x, this.y, null, this.rollDamage(), bounds);
          b.ammo = this.ammo;
          b.vx = Math.cos(spreadAngle) * b.speed;
          b.vy = Math.sin(spreadAngle) * b.speed;
          b.element = elementToUse;
          bullets.push(b);
        }
      } else {
        // Cañón: el disparo extra va al siguiente enemigo más cercano
        const targets = [target, ...this.nearestTargets(enemies, shots, target)].slice(0, shots);
        while (targets.length < shots) targets.push(target);
        targets.forEach((t) => {
          const b = new Bullet(this.x, this.y, t, this.rollDamage(), bounds);
          b.ammo = this.ammo;
          b.element = elementToUse;
          bullets.push(b);
        });
      }
    }

    this.cooldown = 1 / (this.fireRate * this.rateBuff);
    sfx.play(this.weaponType);
    this.addShotHeat();
  }

  nearestTargets(enemies, count, exclude) {
    const r = this.range * this.rangeMultiplier;
    return enemies
      .filter((e) => !e.dead && !e.hidden && e !== exclude && Math.hypot(e.x - this.x, e.y - this.y) <= r)
      .sort((a, b) => Math.hypot(a.x - this.x, a.y - this.y) - Math.hypot(b.x - this.x, b.y - this.y))
      .slice(0, count - 1);
  }

  findTarget(enemies) {
    let best = null;
    let bestDist = Infinity;
    const currentRange = this.range * this.rangeMultiplier;

    for (const e of enemies) {
      if (e.dead || e.hidden) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d > currentRange) continue;
      // Si hay un jefe dentro del alcance, la torre solo apunta al jefe
      const prio = e.bossId ? 0 : 1;
      const bestPrio = best && best.bossId ? 0 : 1;
      if (best === null || prio < bestPrio || (prio === bestPrio && d < bestDist)) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  render(ctx) {
    const x = this.x, y = this.y;

    // Base octogonal de acero con borde naranja
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = x + Math.cos(a) * 30, py = y + Math.sin(a) * 30;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    const base = ctx.createLinearGradient(x - 30, y - 30, x + 30, y + 30);
    base.addColorStop(0, '#4a4a4f');
    base.addColorStop(1, '#232326');
    ctx.fillStyle = base;
    ctx.fill();
    ctx.strokeStyle = '#d4892a';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Remaches de la base
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 23, y + Math.sin(a) * 23, 2, 0, Math.PI * 2);
      ctx.fillStyle = '#7a7a80';
      ctx.fill();
    }

    // Cañón según el arma
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.angle);
    ctx.strokeStyle = '#0d0d0d';
    ctx.lineWidth = 2;

    if (this.weaponType === 'cannon') {
      ctx.fillStyle = '#5d5d63';
      ctx.fillRect(0, -6, 36, 12);
      ctx.strokeRect(0, -6, 36, 12);
      ctx.fillStyle = '#d4892a';
      ctx.fillRect(26, -6, 5, 12);
    } else if (this.weaponType === 'gatling') {
      ctx.fillStyle = '#3d3d42';
      ctx.fillRect(0, -9, 40, 18);
      ctx.strokeRect(0, -9, 40, 18);
      ctx.fillStyle = '#7a7a80';
      [-5, 0, 5].forEach(o => ctx.fillRect(8, o - 1.5, 34, 3));
      // franjas de advertencia en el arma
      ctx.fillStyle = '#d4892a';
      for (let i = 0; i < 3; i++) ctx.fillRect(4 + i * 6, -9, 3, 18);
    } else if (this.weaponType === 'laser') {
      ctx.fillStyle = '#2a2a2e';
      ctx.fillRect(0, -6, 44, 12);
      ctx.strokeRect(0, -6, 44, 12);
      ctx.fillStyle = '#ff3b2f';
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#ff3b2f';
      ctx.fillRect(6, -2, 36, 4);
      ctx.shadowBlur = 0;
    }
    ctx.restore();

    // Brillo al rojo vivo durante la sobrecarga
    if (this.heat > 0) {
      const pulse = 0.7 + Math.sin(performance.now() / 70) * 0.3;
      const g = ctx.createRadialGradient(x, y, 8, x, y, 48);
      g.addColorStop(0, `rgba(255, 120, 40, ${0.55 * this.heat * pulse})`);
      g.addColorStop(1, 'rgba(255, 60, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 48, 0, Math.PI * 2);
      ctx.fill();
    }

    // Escudo del power-up
    if (this.shielded) {
      const pulse = 0.5 + Math.sin(performance.now() / 120) * 0.15;
      ctx.beginPath();
      ctx.arc(x, y, 46, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(95, 211, 255, ${0.12 * pulse})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(95, 211, 255, ${pulse + 0.2})`;
      ctx.lineWidth = 3;
      ctx.shadowBlur = 16;
      ctx.shadowColor = '#5fd3ff';
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Núcleo: luz roja tipo indicador
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#141414';
    ctx.fill();
    ctx.strokeStyle = '#d4892a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ff3b2f';
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#ff3b2f';
    ctx.fill();
    ctx.shadowBlur = 0;

    // Barra de vida estilo indicador industrial
    const w = 60, h = 7;
    const hpPct = Math.max(0, this.hp / this.maxHp);
    const by = y + 58;
    ctx.fillStyle = '#0d0d0d';
    ctx.fillRect(x - w / 2 - 2, by - 2, w + 4, h + 4);
    ctx.fillStyle = '#2a0c08';
    ctx.fillRect(x - w / 2, by, w, h);
    ctx.fillStyle = hpPct > 0.3 ? '#e8a443' : '#ff3b2f';
    ctx.fillRect(x - w / 2, by, w * hpPct, h);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    for (let i = 1; i < 10; i++) ctx.fillRect(x - w / 2 + i * (w / 10), by, 1, h);
  }

  // Termómetro en arco alrededor de la torre (de abajo-izquierda a abajo-derecha)
  renderHeatGauge(ctx) {
    const x = this.x, y = this.y, r = 61;
    const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
    const k = Math.min(1, this.temp / 100);
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, r, a0, a0 + span);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.stroke();
    // Marca de la zona caliente
    const hz = a0 + span * (HEAT.hotZone / 100);
    ctx.beginPath();
    ctx.arc(x, y, r, hz, a0 + span);
    ctx.strokeStyle = 'rgba(255, 59, 47, 0.18)';
    ctx.stroke();
    if (k > 0) {
      const col = this.overheated ? (Math.sin(performance.now() / 90) > 0 ? '#ff3b2f' : '#7a1a12')
        : k >= HEAT.hotZone / 100 ? '#ff6a2f' : k > 0.4 ? '#e8a443' : '#5fd3ff';
      ctx.beginPath();
      ctx.arc(x, y, r, a0, a0 + span * k);
      ctx.strokeStyle = col;
      ctx.shadowBlur = k >= 0.7 ? 10 : 0;
      ctx.shadowColor = col;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    // Rayitas de escala
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 10; i++) {
      const a = a0 + span * (i / 10);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3));
      ctx.lineTo(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3));
      ctx.stroke();
    }
    if (this.overheated || this.hot) {
      const label = this.overheated ? 'BLOQUEO TÉRMICO' : 'ZONA CALIENTE +' + Math.round(this.hotBonus * 100) + '%';
      ctx.font = '11px "Share Tech Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(10, 6, 6, 0.85)';
      ctx.fillRect(x - tw / 2, y - r - 22, tw, 15);
      ctx.strokeStyle = this.overheated ? '#ff3b2f' : '#ff6a2f';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - tw / 2, y - r - 22, tw, 15);
      ctx.fillStyle = this.overheated ? '#ff3b2f' : '#ff6a2f';
      ctx.fillText(label, x, y - r - 14);
    }
    ctx.restore();
  }

  updateCombination() {
    const e1 = this.elementPrimary;
    const e2 = this.elementSecondary;

    if (e1 !== 'none' && e2 !== 'none') {
      if ((e1 === 'fire' && e2 === 'ice') || (e1 === 'ice' && e2 === 'fire')) this.combinedElement = 'vapor';
      else if ((e1 === 'poison' && e2 === 'lightning') || (e1 === 'lightning' && e2 === 'poison')) this.combinedElement = 'plague';
      else if ((e1 === 'poison' && e2 === 'ice') || (e1 === 'ice' && e2 === 'poison')) this.combinedElement = 'toxicIce';
      else if ((e1 === 'poison' && e2 === 'fire') || (e1 === 'fire' && e2 === 'poison')) this.combinedElement = 'acidVapor';
      else if ((e1 === 'lightning' && e2 === 'ice') || (e1 === 'ice' && e2 === 'lightning')) this.combinedElement = 'frostStorm';
      else if ((e1 === 'lightning' && e2 === 'fire') || (e1 === 'fire' && e2 === 'lightning')) this.combinedElement = 'plasma';
    } else {
      this.combinedElement = 'none';
    }
  }
}