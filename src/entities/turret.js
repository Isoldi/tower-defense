import { settings } from '../systems/settings.js';
import { sfx } from '../systems/audio.js';

// ---------------------------------------------------------------
// Mini-torretas elementales. Se construyen en los huecos que rodean
// la torre principal. Cada una lleva un elemento; dos torretas
// vecinas de distinto elemento se conectan y activan un combo.
// ---------------------------------------------------------------

export const TURRET_TYPES = {
  fire: {
    name: 'Lanzallamas', element: 'Fuego', color: '#ff6a2f', cost: 60,
    desc: 'Corto alcance. Quema a todos los enemigos cercanos.',
    range: 85, rate: 2, damage: 4,
  },
  ice: {
    name: 'Criogénica', element: 'Hielo', color: '#5fd3ff', cost: 70,
    desc: 'Ralentiza a todo lo que entra en su zona.',
    range: 105, rate: 1.2, damage: 3,
  },
  poison: {
    name: 'Toxina', element: 'Veneno', color: '#7dff4a', cost: 80,
    desc: 'Lanza nubes de veneno que duran unos segundos.',
    range: 140, rate: 0.5, damage: 6,
  },
  lightning: {
    name: 'Tesla', element: 'Eléctrico', color: '#ffe14a', cost: 100,
    desc: 'Rayos que saltan en cadena entre enemigos.',
    range: 130, rate: 0.9, damage: 14,
  },
};

// Combos por pareja de elementos (orden indiferente)
export const COMBOS = {
  'fire+ice':        { id: 'vapor',      name: 'Vapor',            color: '#f2f2f2', desc: 'Quema y ralentiza a la vez. +25% daño.' },
  'fire+lightning':  { id: 'plasma',     name: 'Plasma',           color: '#ff4fd8', desc: 'Cada impacto explota en área.' },
  'fire+poison':     { id: 'acidVapor',  name: 'Vapor ácido',      color: '#c6ff3d', desc: 'El veneno hace el doble y dura más.' },
  'ice+lightning':   { id: 'frostStorm', name: 'Tormenta helada',  color: '#9fe8ff', desc: 'Los rayos congelan y saltan a más enemigos.' },
  'ice+poison':      { id: 'toxicIce',   name: 'Hielo tóxico',     color: '#5fffc0', desc: 'Frena a los enemigos y los envenena.' },
  'lightning+poison':{ id: 'plague',     name: 'Plaga',            color: '#b6ff00', desc: 'Al morir, el enemigo contagia veneno.' },
};

export function comboFor(a, b) {
  if (a === b) return null;
  return COMBOS[[a, b].sort().join('+')] || null;
}

export const MAX_TURRET_LEVEL = 3;

function hurt(enemy, amount) {
  enemy.hp -= amount;
  if (enemy.hp <= 0) enemy.dead = true;
}

export class Turret {
  constructor(type, socket) {
    this.type = type;
    this.def = TURRET_TYPES[type];
    this.socket = socket;
    this.level = 1;
    this.cooldown = 0.3;
    this.angle = -Math.PI / 2;
    this.combos = [];          // combos activos (se recalculan al construir/vender)
    this.flash = 0;            // brillo al disparar
    this.spent = this.def.cost;
    this.emit = 0;             // acumulador de partículas
  }

  // Punta del cañón, de donde salen los efectos
  muzzle(len = 18) {
    return { x: this.x + Math.cos(this.angle) * len, y: this.y + Math.sin(this.angle) * len };
  }

  get x() { return this.socket.x; }
  get y() { return this.socket.y; }

  get range() { return this.def.range * (1 + (this.level - 1) * 0.15); }

  damageFor(game) {
    const lvl = 1 + (this.level - 1) * 0.6;
    const comboBonus = this.combos.some((c) => c.id === 'vapor') ? 1.25 : 1;
    const storm = this.type === 'lightning' ? game.eventManager.teslaDamageMult() : 1;
    return this.def.damage * lvl * game.turretDamageMult * comboBonus * storm;
  }

  upgradeCost() { return Math.round(this.def.cost * 0.8 * this.level); }

  has(comboId) { return this.combos.some((c) => c.id === comboId); }

  enemiesInRange(enemies, range = this.range) {
    return enemies.filter((e) => !e.dead && !e.hidden && Math.hypot(e.x - this.x, e.y - this.y) <= range + e.radius);
  }

  nearest(enemies) {
    let best = null, bestD = Infinity;
    for (const e of enemies) {
      if (e.dead || e.hidden) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d <= this.range + e.radius && d < bestD) { best = e; bestD = d; }
    }
    return best;
  }

  // Efectos extra de combo sobre un enemigo golpeado
  applyCombos(enemy, dmg, game) {
    const comboMult = game.comboMult;
    if (this.has('vapor')) {
      enemy.burnTimer = Math.max(enemy.burnTimer, 2);
      enemy.burnDamage = Math.max(enemy.burnDamage, dmg * 0.8 * comboMult);
      enemy.slowTimer = Math.max(enemy.slowTimer, 1);
    }
    if (this.has('plasma')) {
      game.build.addEffect({ kind: 'blast', x: enemy.x, y: enemy.y, r: 45 * comboMult, color: '#ff4fd8', life: 0.25 });
      game.enemies.forEach((o) => {
        if (o !== enemy && !o.dead && Math.hypot(o.x - enemy.x, o.y - enemy.y) < 45 * comboMult) hurt(o, dmg * 0.6 * comboMult);
      });
    }
    if (this.has('acidVapor')) {
      enemy.poisonTimer = Math.max(enemy.poisonTimer, 6);
      enemy.poisonDamage = Math.max(enemy.poisonDamage, dmg * 0.9 * comboMult);
    }
    if (this.has('toxicIce')) {
      enemy.slowTimer = Math.max(enemy.slowTimer, 1.5);   // frena, pero ya no los detiene del todo
      enemy.poisonTimer = Math.max(enemy.poisonTimer, 4);
      enemy.poisonDamage = Math.max(enemy.poisonDamage, dmg * 0.5 * comboMult);
    }
    if (this.has('plague')) {
      enemy.plague = true;
      enemy.plagueDamage = Math.max(enemy.plagueDamage || 0, dmg * 0.6 * comboMult);
    }
    if (this.has('frostStorm')) {
      enemy.slowTimer = Math.max(enemy.slowTimer, 1.5);
    }
  }

  update(dt, game) {
    this.flash = Math.max(0, this.flash - dt * 4);
    // Apagada por un orbe del Devorador
    if (this.disabled > 0) { this.disabled -= dt; return; }
    this.cooldown -= dt;

    const target = this.nearest(game.enemies);
    if (target) {
      const want = Math.atan2(target.y - this.y, target.x - this.x);
      let diff = Math.atan2(Math.sin(want - this.angle), Math.cos(want - this.angle));
      this.angle += Math.sign(diff) * Math.min(Math.abs(diff), 10 * dt);
    }

    // La criogénica ralentiza de forma continua a todo lo que está en su zona
    if (this.type === 'ice') {
      this.enemiesInRange(game.enemies).forEach((e) => { e.slowTimer = Math.max(e.slowTimer, 0.25); });
    }

    // Efectos continuos mientras hay objetivo: chorro de llamas o niebla helada
    const fx = game.build.fx;
    if (target && (this.type === 'fire' || this.type === 'ice')) {
      this.emit += dt * (this.type === 'fire' ? 140 : 30);
      const n = Math.floor(this.emit);
      this.emit -= n;
      const m = this.muzzle();
      if (this.type === 'fire') fx.flameJet(m.x, m.y, this.angle, this.range, n);
      else fx.frostMist(m.x, m.y, this.angle, this.range, n);
    }
    // La tesla suelta chispas de vez en cuando aunque no dispare
    if (this.type === 'lightning' && Math.random() < dt * 3) fx.sparks(this.x, this.y - 2, 2);

    if (!target || this.cooldown > 0) return;
    const buff = game.powerups && game.powerups.active('turrets') ? 2 : 1;
    const rate = this.def.rate * game.turretRateMult * buff;
    sfx.play(this.type === 'fire' ? 'flame' : this.type === 'lightning' ? 'zap' : this.type);
    this.cooldown = 1 / rate;
    this.flash = 1;
    const dmg = this.damageFor(game);

    if (this.type === 'fire') {
      // Lanzallamas: daña y quema a todo lo que está dentro del cono de fuego
      const hit = this.enemiesInRange(game.enemies).filter((e) => {
        const a = Math.atan2(e.y - this.y, e.x - this.x);
        const diff = Math.abs(Math.atan2(Math.sin(a - this.angle), Math.cos(a - this.angle)));
        return diff < 0.5 || Math.hypot(e.x - this.x, e.y - this.y) < 28;
      });
      hit.forEach((e) => {
        hurt(e, dmg * (e.fireMult || 1));
        e.burnTimer = 3;
        e.burnDamage = Math.max(e.burnDamage, dmg * 1.2);
        this.applyCombos(e, dmg, game);
      });
    } else if (this.type === 'ice') {
      const hit = this.enemiesInRange(game.enemies);
      game.build.addEffect({ kind: 'ring', x: this.x, y: this.y, r: this.range, color: '#5fd3ff', life: 0.4 });
      fx.iceBurst(this.x, this.y, this.range);
      hit.forEach((e) => {
        hurt(e, dmg);
        e.slowTimer = Math.max(e.slowTimer, 2);
        this.applyCombos(e, dmg, game);
      });
    } else if (this.type === 'poison') {
      // Proyectil que al llegar deja una nube de veneno
      const tx = target.x, ty = target.y;
      const m = this.muzzle(14);
      game.build.addShot({
        x: m.x, y: m.y, sx: m.x, sy: m.y, tx, ty, speed: 240, color: '#7dff4a', arc: 34,
        onHit: () => {
          fx.splash(tx, ty);
          game.build.addCloud({
            x: tx, y: ty, r: 50 + (this.level - 1) * 8, life: 3.5,
            dps: dmg * (this.has('acidVapor') ? 2 : 1),
            turret: this,
          });
        },
      });
    } else if (this.type === 'lightning') {
      // Rayo en cadena
      const maxJumps = 3 + (this.has('frostStorm') ? 2 : 0) + (this.level - 1) + game.eventManager.teslaExtraJumps();
      const points = [{ x: this.x, y: this.y }];
      const hitSet = new Set();
      let current = target;
      let jumpDmg = dmg;
      for (let i = 0; i < maxJumps && current; i++) {
        hitSet.add(current);
        points.push({ x: current.x, y: current.y });
        fx.sparks(current.x, current.y, 6, this.has('frostStorm') ? [160, 232, 255] : [255, 225, 74]);
        hurt(current, jumpDmg);
        if (this.has('frostStorm')) current.freeze(0.3 * game.comboMult);
        this.applyCombos(current, jumpDmg, game);
        jumpDmg *= 0.8;
        let next = null, nd = 110;
        for (const e of game.enemies) {
          if (e.dead || e.hidden || hitSet.has(e)) continue;
          const d = Math.hypot(e.x - current.x, e.y - current.y);
          if (d < nd) { nd = d; next = e; }
        }
        current = next;
      }
      game.build.addEffect({ kind: 'bolt', points, color: this.has('frostStorm') ? '#9fe8ff' : '#ffe14a', life: 0.15 });
    }
  }

  render(ctx, selected) {
    const { x, y } = this;
    const color = this.def.color;

    if (selected) {
      ctx.beginPath();
      ctx.arc(x, y, this.range, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    // Base hexagonal
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = x + Math.cos(a) * 17, py = y + Math.sin(a) * 17;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#2b2b30';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = color;
    ctx.stroke();

    // Cañón
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.angle);
    ctx.fillStyle = '#55555c';
    ctx.strokeStyle = '#0d0d0d';
    ctx.lineWidth = 1.5;
    if (this.type === 'fire') {
      ctx.fillRect(0, -5, 18, 10); ctx.strokeRect(0, -5, 18, 10);
      ctx.fillStyle = color; ctx.fillRect(15, -5, 3, 10);
    } else if (this.type === 'ice') {
      ctx.fillRect(0, -3, 16, 6); ctx.strokeRect(0, -3, 16, 6);
      ctx.fillStyle = color; ctx.fillRect(14, -6, 3, 12);
    } else if (this.type === 'poison') {
      ctx.fillRect(0, -6, 14, 12); ctx.strokeRect(0, -6, 14, 12);
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(14, 0, 4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillRect(0, -2, 15, 4); ctx.strokeRect(0, -2, 15, 4);
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(16, 0, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Núcleo de color del elemento
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowBlur = 6 + this.flash * (settings.softFx ? 3 : 12);
    ctx.shadowColor = color;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Indicadores de nivel
    for (let i = 0; i < this.level; i++) {
      ctx.fillStyle = '#e8a443';
      ctx.fillRect(x - 8 + i * 6, y + 20, 4, 4);
    }
  }
}
