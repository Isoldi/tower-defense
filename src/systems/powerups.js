import { sfx } from './audio.js';

// ---------------------------------------------------------------
// Power-ups: cajas de suministro que caen en paracaídas durante las
// oleadas. Hay que hacerles clic antes de que desaparezcan.
// ---------------------------------------------------------------

export const POWERUPS = {
  rapid: {
    name: 'Disparo rápido', short: 'CAD x2', color: '#ffe14a', duration: 8,
    desc: 'La torre dispara el doble de rápido.',
  },
  gold: {
    name: 'Oro doble', short: 'ORO x2', color: '#e8a443', duration: 12,
    desc: 'Los enemigos dan el doble de oro.',
  },
  shield: {
    name: 'Escudo', short: 'ESCUDO', color: '#5fd3ff', duration: 6,
    desc: 'La torre no recibe daño.',
  },
  turrets: {
    name: 'Sobrecarga de torretas', short: 'TORR x2', color: '#ff4fd8', duration: 8,
    desc: 'Las mini-torretas atacan el doble de rápido.',
  },
  airstrike: {
    name: 'Bombardeo', short: 'BOMBA', color: '#ff3b2f', duration: 0,
    desc: 'Explosiones por todo el mapa.',
  },
  repair: {
    name: 'Kit de reparación', short: '+30 VIDA', color: '#7dff4a', duration: 0,
    desc: 'Repara 30 puntos de vida.',
  },
};

const CRATE = 15;          // medio alto de la caja
const CRATE_W = 23;        // medio ancho de la caja
const FALL_SPEED = 70;     // px/s
const GROUND_TIME = 6;     // segundos en el suelo antes de desaparecer

export class PowerUpManager {
  constructor(game) {
    this.game = game;
    this.crates = [];
    this.texts = [];
    this.buffs = {};           // tipo -> segundos restantes
    this.timer = 10;           // primera caja a los 10 s de oleada
    this.barEl = document.getElementById('buff-bar');
  }

  active(type) { return (this.buffs[type] || 0) > 0; }

  spawn() {
    const g = this.game;
    const types = Object.keys(POWERUPS).filter((t) => t !== 'repair' || g.tower.hp < g.tower.maxHp);
    const type = types[Math.floor(Math.random() * types.length)];
    const dockTop = document.getElementById('upgrades-dock').offsetTop;
    // Aterriza lejos de la torre y de los paneles, pero dentro del mapa
    let x, y, tries = 0;
    do {
      x = 80 + Math.random() * (g.width - 160);
      y = 140 + Math.random() * (dockTop - 220);
      tries++;
    } while (Math.hypot(x - g.tower.x, y - g.tower.y) < 150 && tries < 20);
    this.crates.push({ type, x, targetY: y, y: -40, landed: false, ground: GROUND_TIME, sway: Math.random() * 6 });
    sfx.play('drop');
  }

  collect(crate) {
    const g = this.game;
    const def = POWERUPS[crate.type];
    crate.gone = true;
    sfx.play('powerup');
    g.build.addEffect({ kind: 'ring', x: crate.x, y: crate.y, r: 50, color: def.color, life: 0.5 });
    this.texts.push({ x: crate.x, y: crate.y - 20, text: def.name.toUpperCase(), color: def.color, life: 1.4, maxLife: 1.4 });

    if (crate.type === 'airstrike') {
      // 8 explosiones repartidas sobre los enemigos
      const targets = [...g.enemies].filter((e) => !e.dead).sort(() => Math.random() - 0.5).slice(0, 8);
      const dmg = 40 + g.wave * 12;
      targets.forEach((t) => {
        g.enemies.forEach((e) => {
          if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) < 60) {
            e.hp -= dmg;
            if (e.hp <= 0) e.dead = true;
          }
        });
        g.build.addEffect({ kind: 'blast', x: t.x, y: t.y, r: 60, color: '#ff6a2f', life: 0.45 });
      });
      sfx.play('explosion');
    } else if (crate.type === 'repair') {
      g.tower.hp = Math.min(g.tower.maxHp, g.tower.hp + 30);
    } else {
      this.buffs[crate.type] = def.duration;
    }
    this.renderBar();
  }

  // Devuelve true si el clic recogió una caja
  tryCollect(x, y) {
    const crate = this.crateAt(x, y);
    if (!crate) return false;
    this.collect(crate);
    return true;
  }

  crateAt(x, y) {
    return this.crates.find((c) => !c.gone && Math.abs(c.x - x) < CRATE_W + 8 && Math.abs(c.y - y) < CRATE + 8) || null;
  }

  update(dt) {
    const g = this.game;

    // Solo caen cajas mientras hay oleada en curso
    const waveActive = g.enemies.length > 0 || !g.spawner.doneSpawning;
    if (waveActive) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.spawn();
        this.timer = g.eventManager.crateInterval();
      }
    }

    this.crates.forEach((c) => {
      if (!c.landed) {
        c.y += FALL_SPEED * dt;
        if (c.y >= c.targetY) { c.y = c.targetY; c.landed = true; }
      } else {
        c.ground -= dt;
        if (c.ground <= 0) c.gone = true;
      }
    });
    this.crates = this.crates.filter((c) => !c.gone);

    let changed = false;
    Object.keys(this.buffs).forEach((k) => {
      const before = Math.ceil(this.buffs[k]);
      this.buffs[k] = Math.max(0, this.buffs[k] - dt);
      if (Math.ceil(this.buffs[k]) !== before) changed = true;
    });
    if (changed) this.renderBar();

    this.texts.forEach((t) => { t.life -= dt; t.y -= 25 * dt; });
    this.texts = this.texts.filter((t) => t.life > 0);
  }

  render(ctx) {
    const now = performance.now() / 1000;
    this.crates.forEach((c) => {
      const def = POWERUPS[c.type];
      const sway = c.landed ? 0 : Math.sin(now * 2 + c.sway) * 0.15;

      // Sombra en el punto de aterrizaje
      const fall = c.landed ? 1 : Math.max(0.2, 1 - (c.targetY - c.y) / 400);
      ctx.beginPath();
      ctx.ellipse(c.x, c.targetY + CRATE + 4, 16 * fall, 5 * fall, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fill();

      // A punto de desaparecer: parpadea
      if (c.landed && c.ground < 2 && Math.floor(now * 8) % 2 === 0) return;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(sway);

      // Paracaídas
      if (!c.landed) {
        ctx.strokeStyle = 'rgba(200, 200, 200, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-CRATE_W, -CRATE); ctx.lineTo(-24, -44);
        ctx.moveTo(CRATE_W, -CRATE); ctx.lineTo(24, -44);
        ctx.moveTo(0, -CRATE); ctx.lineTo(0, -48);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -44, 26, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = '#d4892a';
        ctx.fill();
        ctx.strokeStyle = '#141414';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-9, -44); ctx.lineTo(-9, -66);
        ctx.moveTo(9, -44); ctx.lineTo(9, -66);
        ctx.stroke();
      }

      // Caja
      ctx.shadowBlur = 14;
      ctx.shadowColor = def.color;
      ctx.fillStyle = '#2b2b30';
      ctx.fillRect(-CRATE_W, -CRATE, CRATE_W * 2, CRATE * 2);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-CRATE_W, -CRATE, CRATE_W * 2, CRATE * 2);
      ctx.fillStyle = def.color;
      ctx.fillRect(-CRATE_W, -5, CRATE_W * 2, 10);
      ctx.fillStyle = '#141414';
      ctx.font = 'bold 10px "Share Tech Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(def.short, 0, 4);
      ctx.restore();

      // Barra de tiempo en el suelo
      if (c.landed) {
        ctx.fillStyle = '#0d0d0d';
        ctx.fillRect(c.x - CRATE_W, c.y + CRATE + 8, CRATE_W * 2, 3);
        ctx.fillStyle = def.color;
        ctx.fillRect(c.x - CRATE_W, c.y + CRATE + 8, CRATE_W * 2 * (c.ground / GROUND_TIME), 3);
      }
    });

    // Textos flotantes
    ctx.textAlign = 'center';
    ctx.font = '16px "Black Ops One", sans-serif';
    this.texts.forEach((t) => {
      ctx.globalAlpha = Math.min(1, t.life / 0.5);
      ctx.fillStyle = '#0d0d0d';
      ctx.fillText(t.text, t.x + 1, t.y + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'start';
  }

  // Actualiza los indicadores sin recrearlos (así la animación de entrada no se repite)
  renderBar() {
    Object.entries(this.buffs).forEach(([k, t]) => {
      let el = this.barEl.querySelector(`[data-buff="${k}"]`);
      if (t <= 0) { if (el) el.remove(); return; }
      const def = POWERUPS[k];
      if (!el) {
        el = document.createElement('div');
        el.className = 'buff';
        el.dataset.buff = k;
        el.style.setProperty('--c', def.color);
        el.innerHTML = `<span>${def.name.toUpperCase()}</span><b></b><i></i>`;
        this.barEl.appendChild(el);
      }
      el.querySelector('b').textContent = `${Math.ceil(t)}s`;
      el.querySelector('i').style.width = `${(t / def.duration) * 100}%`;
    });
  }
}
