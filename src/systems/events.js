// ---------------------------------------------------------------
// Eventos del mapa. Se deciden en la pantalla de cartas junto con
// el rasgo de la siguiente oleada (así puedes prepararte) y duran
// esa oleada entera. Nunca coinciden con una oleada de jefe.
// ---------------------------------------------------------------
import { settings } from './settings.js';
import { sfx } from './audio.js';

export const MAP_EVENTS = {
  grieta: {
    name: 'Grieta dimensional', short: 'GRIETA', color: '#c86bff', minWave: 3,
    desc: 'Se abre una grieta cerca de la torre y muchos enemigos salen de ella.',
    tip: 'Ciérrala con el ataque orbital: da 60 de oro.',
  },
  tormenta: {
    name: 'Tormenta eléctrica', short: 'TORMENTA', color: '#ffe14a', minWave: 3,
    desc: 'Caen rayos sobre los enemigos y las torretas tesla hacen +50% de daño y saltan más.',
    tip: 'Buen momento para tener torretas tesla.',
  },
  meteoritos: {
    name: 'Lluvia de meteoritos', short: 'METEORITOS', color: '#ff6a2f', minWave: 3,
    desc: 'Caen meteoritos por todo el mapa. Dañan a los enemigos y también a tus murallas.',
    tip: 'Las sombras rojas avisan de dónde van a caer.',
  },
  niebla: {
    name: 'Niebla tóxica', short: 'NIEBLA', color: '#9aa89a', minWave: 4,
    desc: 'La torre principal solo ve a un 60% de su alcance. Las mini-torretas no se ven afectadas.',
    tip: 'Las mini-torretas y las minas cargan con la oleada.',
  },
  suministros: {
    name: 'Lanzamiento de suministros', short: 'SUMINISTROS', color: '#5fd3ff', minWave: 3,
    desc: 'Caen cajas de power-ups mucho más a menudo.',
    tip: 'Ten el ratón listo para recogerlas.',
  },
};

const RIFT_SHARE = 0.45;     // parte de los enemigos que sale de la grieta
const RIFT_REWARD = 60;

export class EventManager {
  constructor(game) {
    this.game = game;
    this.active = null;        // evento de la oleada en curso
    this.planned = null;       // evento anunciado para la siguiente
    this.last = null;
    this.rifts = [];           // grietas abiertas (varias a la vez)
    this.t = 0;
    this.boltTimer = 0;
    this.meteorTimer = 0;
    this.meteors = [];         // { x, y, t, fall }
    this.scorches = [];
    this.flash = 0;
    this.fogPuffs = [];
  }

  get activeEvent() { return this.active; }
  // La primera grieta que sigue abierta (para el bot de pruebas)
  get rift() { return this.rifts.find((r) => r.closing <= 0) || null; }

  // Se decide en la pantalla de cartas. Nada en oleadas de jefe.
  plan(wave, isBoss) {
    this.planned = null;
    if (isBoss || Math.random() > 0.35) return null;
    const pool = Object.keys(MAP_EVENTS).filter((k) => MAP_EVENTS[k].minWave <= wave && k !== this.last);
    this.planned = pool[Math.floor(Math.random() * pool.length)] || null;
    return this.planned;
  }

  // Empieza la oleada: activa el evento planificado
  startWave() {
    const g = this.game;
    this.end();
    this.active = this.planned;
    this.planned = null;
    if (!this.active) return;
    this.last = this.active;
    if (this.active === 'grieta') this.openRift();
    if (this.active === 'niebla') {
      g.tower.rangeMultiplier = 0.6;
      this.fogPuffs = Array.from({ length: 14 }, () => ({
        x: Math.random() * g.width, y: Math.random() * g.height,
        r: 120 + Math.random() * 160, vx: (Math.random() - 0.5) * 14, a: 0.1 + Math.random() * 0.1,
      }));
    }
    if (this.active === 'suministros') g.powerups.timer = 2;
    this.boltTimer = 2;
    this.meteorTimer = 2;
  }

  // Fin de oleada: todo vuelve a la normalidad
  end() {
    if (this.active === 'niebla') this.game.tower.rangeMultiplier = 1;
    this.active = null;
    this.rifts = [];
    this.meteors = [];
  }

  // Se abren 2 grietas, y una más cada 12 oleadas (hasta 4), separadas entre sí
  openRift() {
    const g = this.game;
    const count = Math.min(4, 2 + Math.floor(g.wave / 12));
    this.rifts = [];
    for (let n = 0; n < count; n++) {
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = 240 + Math.random() * 120;
        const x = g.tower.x + Math.cos(a) * d, y = g.tower.y + Math.sin(a) * d;
        if (x > 80 && x < g.width - 200 && y > 120 && y < g.height - 140 && this.rifts.every((r) => Math.hypot(r.x - x, r.y - y) > 170)) {
          this.rifts.push({ x, y, a: Math.random() * Math.PI, open: 0, closing: 0 });
          break;
        }
      }
    }
    if (!this.rifts.length) this.rifts.push({ x: g.tower.x + 260, y: g.tower.y, a: 0.5, open: 0, closing: 0 });
  }

  // El spawner pregunta si este enemigo sale de la grieta
  spawnPoint() {
    if (this.active !== 'grieta') return null;
    const open = this.rifts.filter((r) => r.closing <= 0);
    if (!open.length) return null;
    // con más grietas abiertas sale más gente por ellas
    if (Math.random() > Math.min(0.65, RIFT_SHARE * (0.6 + open.length * 0.4))) return null;
    const r = open[Math.floor(Math.random() * open.length)];
    const j = () => (Math.random() - 0.5) * 30;
    return { x: r.x + j(), y: r.y + j() };
  }

  // Lo llama el ataque orbital al impactar
  onStrike(x, y, radius) {
    this.rifts.forEach((r) => {
      if (r.closing > 0 || Math.hypot(r.x - x, r.y - y) > radius + 25) return;
      r.closing = 1;
      this.game.gold += RIFT_REWARD;
      this.game.build.addEffect({ kind: 'ring', x: r.x, y: r.y, r: 90, color: '#c86bff', life: 0.6 });
      this.game.build.fx.sparks(r.x, r.y, 40, [200, 107, 255]);
      sfx.play('powerup');
    });
  }

  // Multiplicadores para las torretas tesla
  teslaDamageMult() { return this.active === 'tormenta' ? 1.5 : 1; }
  teslaExtraJumps() { return this.active === 'tormenta' ? 2 : 0; }
  crateInterval() { return this.active === 'suministros' ? 4 + Math.random() * 3 : 14 + Math.random() * 10; }

  update(dt) {
    const g = this.game;
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 4);
    this.scorches.forEach((s) => { s.life -= dt; });
    this.scorches = this.scorches.filter((s) => s.life > 0);

    this.rifts.forEach((r) => {
      if (r.closing > 0) { r.closing -= dt * 1.5; if (r.closing <= 0) r.gone = true; }
      else r.open = Math.min(1, r.open + dt);
      if (Math.random() < dt * 10) {
        g.build.fx.sparks(r.x + (Math.random() - 0.5) * 50, r.y + (Math.random() - 0.5) * 50, 1, [200, 107, 255]);
      }
    });
    this.rifts = this.rifts.filter((r) => !r.gone);

    const waveOn = g.enemies.length > 0 || !g.spawner.doneSpawning;

    if (this.active === 'tormenta' && waveOn) {
      this.boltTimer -= dt;
      if (this.boltTimer <= 0) {
        this.boltTimer = 1.1 + Math.random() * 0.8;
        const targets = g.enemies.filter((e) => !e.dead && !e.hidden && e.x > 0 && e.x < g.width && e.y > 0 && e.y < g.height);
        if (targets.length) {
          const e = targets[Math.floor(Math.random() * targets.length)];
          const dmg = 20 + g.wave * 4;
          e.hp -= e.type === 'boss' ? dmg * 0.4 : dmg;
          if (e.hp <= 0) e.dead = true;
          const pts = [{ x: e.x + (Math.random() - 0.5) * 120, y: -20 }, { x: e.x + (Math.random() - 0.5) * 60, y: e.y * 0.5 }, { x: e.x, y: e.y }];
          g.build.addEffect({ kind: 'bolt', points: pts, color: '#fff3a0', life: 0.25 });
          g.build.fx.sparks(e.x, e.y, 12);
          if (!settings.softFx) this.flash = 1;
          sfx.play('zap');
        }
      }
    }

    if (this.active === 'meteoritos' && waveOn) {
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = 0.7 + Math.random() * 0.8;
        // Apunta cerca de algún enemigo (o al azar), nunca encima de la torre
        const vis = g.enemies.filter((e) => !e.dead && e.x > 0 && e.x < g.width && e.y > 0 && e.y < g.height);
        let x, y;
        if (vis.length && Math.random() < 0.7) {
          const e = vis[Math.floor(Math.random() * vis.length)];
          x = e.x + (Math.random() - 0.5) * 80; y = e.y + (Math.random() - 0.5) * 80;
        } else { x = Math.random() * g.width; y = Math.random() * g.height; }
        if (Math.hypot(x - g.tower.x, y - g.tower.y) > 110) this.meteors.push({ x, y, t: 0, fall: 1.1 });
      }
    }
    this.meteors.forEach((m) => {
      m.t += dt;
      if (m.t >= m.fall && !m.hit) {
        m.hit = true;
        const R = 70, dmg = 30 + g.wave * 6;
        g.enemies.forEach((e) => {
          if (!e.dead && Math.hypot(e.x - m.x, e.y - m.y) < R + e.radius) {
            e.hp -= e.type === 'boss' ? dmg * 0.4 : dmg;
            e.burnTimer = Math.max(e.burnTimer, 2);
            e.burnDamage = Math.max(e.burnDamage, 4 + g.wave);
            if (e.hp <= 0) e.dead = true;
          }
        });
        g.build.walls().forEach((w) => { if (Math.hypot(w.x - m.x, w.y - m.y) < R + w.r) w.hp -= w.maxHp * 0.35; });
        g.build.addEffect({ kind: 'blast', x: m.x, y: m.y, r: R, color: '#ff6a2f', life: 0.45 });
        for (let i = 0; i < 14; i++) g.build.fx.flameJet(m.x, m.y, Math.random() * Math.PI * 2, R, 1);
        this.scorches.push({ x: m.x, y: m.y, life: 6 });
        sfx.play('explosion');
      }
    });
    this.meteors = this.meteors.filter((m) => !m.hit);

    if (this.active === 'niebla') {
      this.fogPuffs.forEach((p) => {
        p.x += p.vx * dt;
        if (p.x < -p.r) p.x = g.width + p.r;
        if (p.x > g.width + p.r) p.x = -p.r;
      });
    }
  }

  // Por debajo de los enemigos: grieta, quemaduras y sombras de meteoritos
  renderGround(ctx) {
    this.scorches.forEach((s) => {
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 60);
      g.addColorStop(0, `rgba(20, 10, 5, ${0.55 * Math.min(1, s.life / 2)})`);
      g.addColorStop(1, 'rgba(20, 10, 5, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 60, 0, Math.PI * 2);
      ctx.fill();
    });

    this.meteors.forEach((m) => {
      const k = Math.min(1, m.t / m.fall);
      ctx.save();
      ctx.beginPath();
      ctx.arc(m.x, m.y, 70 * (0.4 + 0.6 * k), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 59, 47, ${0.12 + 0.18 * k})`;
      ctx.fill();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(255, 106, 47, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 70, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    this.rifts.forEach((r) => {
      const k = r.closing > 0 ? r.closing : r.open;
      const pulse = 1 + Math.sin(this.t * 6) * 0.08;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.a);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 80);
      glow.addColorStop(0, `rgba(200, 107, 255, ${0.45 * k})`);
      glow.addColorStop(1, 'rgba(200, 107, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 80, 0, Math.PI * 2);
      ctx.fill();
      // La grieta: forma de rayo dentado
      ctx.beginPath();
      const L = 48 * k * pulse, W = 12 * k * pulse;
      ctx.moveTo(-L, 0);
      ctx.lineTo(-L * 0.5, -W * 0.6); ctx.lineTo(-L * 0.2, -W * 0.2); ctx.lineTo(L * 0.15, -W);
      ctx.lineTo(L * 0.5, -W * 0.3); ctx.lineTo(L, 0);
      ctx.lineTo(L * 0.45, W * 0.5); ctx.lineTo(L * 0.1, W * 0.15); ctx.lineTo(-L * 0.25, W);
      ctx.lineTo(-L * 0.55, W * 0.35);
      ctx.closePath();
      ctx.fillStyle = '#12001f';
      ctx.fill();
      ctx.strokeStyle = '#e0a8ff';
      ctx.lineWidth = 2.5;
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#c86bff';
      ctx.stroke();
      ctx.restore();
    });
  }

  // Por encima de todo: niebla y destellos de la tormenta
  renderTop(ctx) {
    const g = this.game;
    if (this.active === 'niebla') {
      ctx.save();
      ctx.fillStyle = 'rgba(60, 70, 60, 0.28)';
      ctx.fillRect(0, 0, g.width, g.height);
      this.fogPuffs.forEach((p) => {
        const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        gr.addColorStop(0, `rgba(150, 165, 140, ${p.a})`);
        gr.addColorStop(1, 'rgba(150, 165, 140, 0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }
    if (this.active === 'tormenta') {
      ctx.fillStyle = 'rgba(10, 12, 30, 0.22)';
      ctx.fillRect(0, 0, g.width, g.height);
      if (this.flash > 0) {
        ctx.fillStyle = `rgba(255, 250, 220, ${this.flash * 0.18})`;
        ctx.fillRect(0, 0, g.width, g.height);
      }
    }
    if (this.active === 'meteoritos') {
      // Meteoritos cayendo en diagonal hacia su sombra
      this.meteors.forEach((m) => {
        const k = Math.min(1, m.t / m.fall);
        const x = m.x - (1 - k) * 260, y = m.y - (1 - k) * 420;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const tail = ctx.createLinearGradient(x, y, x - 50, y - 80);
        tail.addColorStop(0, 'rgba(255, 170, 60, 0.9)');
        tail.addColorStop(1, 'rgba(255, 60, 20, 0)');
        ctx.strokeStyle = tail;
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 50, y - 80);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe9a0';
        ctx.shadowBlur = 16;
        ctx.shadowColor = '#ff6a2f';
        ctx.fill();
        ctx.restore();
      });
    }
  }
}
