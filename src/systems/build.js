import { settings } from './settings.js';
import { sfx } from './audio.js';
import { Particles } from './particles.js';
import { Turret, TURRET_TYPES, MAX_TURRET_LEVEL, comboFor } from '../entities/turret.js';

// ---------------------------------------------------------------
// Construcción: huecos para mini-torretas alrededor de la torre,
// y murallas / minas / pinchos colocables en el mapa.
// ---------------------------------------------------------------

export const SOCKET_COUNT = 8;
const SOCKET_RADIUS = 100;     // distancia de los huecos al centro de la torre
const SOCKET_SIZE = 19;
const MIN_PLACE_DIST = 140;    // las estructuras no se pueden poner pegadas a la torre

export const STRUCTURES = {
  wall: {
    name: 'Muralla', cost: 30, r: 16, key: 'Q',
    desc: 'Bloquea el paso. Los enemigos se paran a romperla.',
  },
  mine: {
    name: 'Mina', cost: 25, r: 10, key: 'W',
    desc: 'Explota al pisarla y daña en área. Un solo uso.',
  },
  spikes: {
    name: 'Pinchos', cost: 20, r: 18, key: 'E',
    desc: 'Dañan y frenan a quien los pisa. Se desgastan con el uso.',
  },
};

const hurt = (e, amount) => { e.hp -= amount; if (e.hp <= 0) e.dead = true; };

export class BuildManager {
  constructor(game) {
    this.game = game;
    this.sockets = Array.from({ length: SOCKET_COUNT }, (_, i) => ({ i, x: 0, y: 0, turret: null }));
    this.structures = [];
    this.effects = [];
    this.shots = [];
    this.clouds = [];
    this.links = [];
    this.fx = new Particles();

    this.tool = null;            // 'wall' | 'mine' | 'spikes' | null
    this.mouse = { x: -999, y: -999, inside: false };
    this.hoverSocket = null;
    this.selectedSocket = null;

    this.popup = document.getElementById('build-popup');
    this.toolsEl = document.getElementById('build-tools');

    this.layout();
    this.setupTools();
    this.setupInput();
  }

  // ---------- Posiciones ----------
  layout() {
    const { tower } = this.game;
    const cx = tower ? tower.x : this.game.width / 2;
    const cy = tower ? tower.y : this.game.height / 2;
    this.sockets.forEach((s, i) => {
      const a = -Math.PI / 2 + (i / SOCKET_COUNT) * Math.PI * 2 + Math.PI / SOCKET_COUNT;
      s.x = cx + Math.cos(a) * SOCKET_RADIUS;
      s.y = cy + Math.sin(a) * SOCKET_RADIUS;
    });
    if (this.selectedSocket) this.openPopup(this.selectedSocket);
  }

  walls() { return this.structures.filter((s) => s.kind === 'wall'); }
  turrets() { return this.sockets.filter((s) => s.turret).map((s) => s.turret); }

  // ---------- Combos entre vecinos ----------
  refreshCombos() {
    this.turrets().forEach((t) => { t.combos = []; });
    this.links = [];
    for (let i = 0; i < SOCKET_COUNT; i++) {
      const a = this.sockets[i];
      const b = this.sockets[(i + 1) % SOCKET_COUNT];
      if (!a.turret || !b.turret) continue;
      const combo = comboFor(a.turret.type, b.turret.type);
      if (!combo) continue;
      a.turret.combos.push(combo);
      b.turret.combos.push(combo);
      this.links.push({ a, b, combo });
    }
  }

  neighborCombos(socket, type) {
    const n = SOCKET_COUNT;
    return [this.sockets[(socket.i + n - 1) % n], this.sockets[(socket.i + 1) % n]]
      .filter((s) => s.turret)
      .map((s) => comboFor(type, s.turret.type))
      .filter(Boolean);
  }

  // ---------- Acciones ----------
  buildTurret(socket, type) {
    const def = TURRET_TYPES[type];
    if (socket.turret || !this.game.unlockedTurrets.has(type) || this.game.gold < def.cost) { sfx.play('denied'); return; }
    sfx.play('build');
    this.game.gold -= def.cost;
    socket.turret = new Turret(type, socket);
    this.refreshCombos();
    this.addEffect({ kind: 'ring', x: socket.x, y: socket.y, r: 30, color: def.color, life: 0.4 });
    this.openPopup(socket);
  }

  upgradeTurret(socket) {
    const t = socket.turret;
    if (!t || t.level >= MAX_TURRET_LEVEL) return;
    const cost = t.upgradeCost();
    if (this.game.gold < cost) return;
    this.game.gold -= cost;
    sfx.play('upgrade');
    t.spent += cost;
    t.level++;
    this.addEffect({ kind: 'ring', x: socket.x, y: socket.y, r: 30, color: '#e8a443', life: 0.4 });
    this.openPopup(socket);
  }

  sellTurret(socket) {
    const t = socket.turret;
    if (!t) return;
    this.game.gold += Math.floor(t.spent * 0.5);
    sfx.play('sell');
    socket.turret = null;
    this.refreshCombos();
    this.openPopup(socket);
  }

  canPlace(kind, x, y) {
    const def = STRUCTURES[kind];
    const g = this.game;
    if (g.gold < def.cost) return false;
    const dockTop = document.getElementById('upgrades-dock').offsetTop;
    const sy = g.worldToScreen(x, y).y;   // el dock está en pantalla, no en el mundo
    if (x < def.r + 4 || x > g.width - def.r - 4 || y < def.r + 4 || sy > dockTop - def.r * g.zoom - 4 || y > g.height - def.r - 4) return false;
    if (Math.hypot(x - g.tower.x, y - g.tower.y) < MIN_PLACE_DIST) return false;
    return !this.structures.some((s) => Math.hypot(s.x - x, s.y - y) < s.r + def.r + 2);
  }

  place(kind, x, y) {
    if (!this.canPlace(kind, x, y)) { sfx.play('denied'); return; }
    sfx.play('build');
    const g = this.game;
    const def = STRUCTURES[kind];
    g.gold -= def.cost;
    const s = { kind, x, y, r: def.r };
    if (kind === 'wall') {
      s.maxHp = (180 + g.wave * 25) * g.wallHpMult;
      s.hp = s.maxHp;
    } else if (kind === 'mine') {
      s.damage = (100 + g.wave * 20) * g.mineDamageMult;
      s.blast = 75;
      s.armed = 0.5;   // tarda medio segundo en activarse
    } else if (kind === 'spikes') {
      s.dps = 18 + g.wave * 3.5;
      s.durability = 25;
      s.maxDurability = 25;
    }
    this.structures.push(s);
  }

  // ---------- Bucle ----------
  addEffect(e) { e.maxLife = e.life; this.effects.push(e); }
  addShot(s) { this.shots.push(s); }
  addCloud(c) { c.maxLife = c.life; this.clouds.push(c); }

  update(dt) {
    const g = this.game;
    this.turrets().forEach((t) => t.update(dt, g));

    // Proyectiles de toxina: vuelan en arco y van goteando
    this.shots.forEach((s) => {
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy);
      const step = s.speed * dt;
      if (d <= step) { s.done = true; s.onHit(); return; }
      s.x += (dx / d) * step;
      s.y += (dy / d) * step;
      const total = Math.hypot(s.tx - s.sx, s.ty - s.sy) || 1;
      s.t = 1 - Math.hypot(s.tx - s.x, s.ty - s.y) / total;
      if (Math.random() < dt * 25) {
        this.fx.add({ kind: 'drop', x: s.x, y: s.y - Math.sin(Math.PI * s.t) * s.arc, color: [125, 255, 74], vx: 0, vy: 20, life: 0.35, size: 1.8, drag: 0 });
      }
    });
    this.shots = this.shots.filter((s) => !s.done);

    // Nubes de veneno
    this.clouds.forEach((c) => {
      c.life -= dt;
      if (Math.random() < dt * 14) this.fx.bubble(c.x, c.y, c.r * 0.8);
      g.enemies.forEach((e) => {
        if (e.dead || Math.hypot(e.x - c.x, e.y - c.y) > c.r + e.radius) return;
        e.poisonTimer = Math.max(e.poisonTimer, 1);
        e.poisonDamage = Math.max(e.poisonDamage, c.dps);
        if (c.turret) c.turret.applyCombos(e, c.dps * 0.5, g);
      });
    });
    this.clouds = this.clouds.filter((c) => c.life > 0);

    // Trampas
    this.structures.forEach((s) => {
      if (s.kind === 'mine') {
        if (s.armed > 0) { s.armed -= dt; return; }
        const triggered = g.enemies.some((e) => !e.dead && Math.hypot(e.x - s.x, e.y - s.y) < e.radius + s.r);
        if (!triggered) return;
        g.enemies.forEach((e) => {
          if (!e.dead && Math.hypot(e.x - s.x, e.y - s.y) < s.blast + e.radius) hurt(e, s.damage);
        });
        this.addEffect({ kind: 'blast', x: s.x, y: s.y, r: s.blast, color: '#ff8a2f', life: 0.35 });
        sfx.play('explosion');
        s.gone = true;
      } else if (s.kind === 'spikes') {
        g.enemies.forEach((e) => {
          if (e.dead || Math.hypot(e.x - s.x, e.y - s.y) > e.radius + s.r) return;
          hurt(e, s.dps * dt);
          e.slowTimer = Math.max(e.slowTimer, 0.2);
          s.durability -= dt;
        });
        if (s.durability <= 0) s.gone = true;
      } else if (s.kind === 'wall' && s.hp <= 0) {
        this.addEffect({ kind: 'blast', x: s.x, y: s.y, r: 28, color: '#8a8a90', life: 0.3 });
        sfx.play('wallBreak');
        s.gone = true;
      }
    });
    this.structures = this.structures.filter((s) => !s.gone);

    // Estados visibles sobre los enemigos (nunca sobre un acechador oculto)
    g.enemies.forEach((e) => {
      if (e.dead || e.hidden) return;
      if (e.burnTimer > 0 && Math.random() < dt * 16) this.fx.burn(e.x, e.y, e.radius);
      if (e.slowTimer > 0 && Math.random() < dt * 6) this.fx.frost(e.x, e.y, e.radius * 1.2);
      if (e.poisonTimer > 0 && Math.random() < dt * 6) this.fx.bubble(e.x, e.y, e.radius);
    });
    this.fx.update(dt);

    this.effects.forEach((e) => { e.life -= dt; });
    this.effects = this.effects.filter((e) => e.life > 0);
  }

  // ---------- Dibujo (debajo de los enemigos) ----------
  renderGround(ctx) {
    // Huecos
    this.sockets.forEach((s) => {
      const hovered = this.hoverSocket === s && !this.tool;
      const selected = this.selectedSocket === s;
      if (s.turret) return;
      ctx.beginPath();
      ctx.arc(s.x, s.y, SOCKET_SIZE, 0, Math.PI * 2);
      ctx.fillStyle = hovered || selected ? 'rgba(232, 164, 67, 0.18)' : 'rgba(0, 0, 0, 0.45)';
      ctx.fill();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = hovered || selected ? '#e8a443' : 'rgba(212, 137, 42, 0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = hovered || selected ? '#e8a443' : 'rgba(212, 137, 42, 0.6)';
      ctx.fillRect(s.x - 5, s.y - 1, 10, 2);
      ctx.fillRect(s.x - 1, s.y - 5, 2, 10);
    });

    // Nubes de veneno
    this.clouds.forEach((c) => {
      const a = Math.min(1, c.life / 0.6) * 0.35;
      const grd = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
      grd.addColorStop(0, `rgba(125, 255, 74, ${a})`);
      grd.addColorStop(1, 'rgba(125, 255, 74, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // Estructuras
    this.structures.forEach((s) => this.renderStructure(ctx, s));

    // Cables de combo
    const t = performance.now() / 1000;
    this.links.forEach(({ a, b, combo }) => {
      ctx.save();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = combo.color;
      ctx.lineWidth = 2.5;
      ctx.shadowBlur = 10;
      ctx.shadowColor = combo.color;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    });

    // Torretas
    this.sockets.forEach((s) => {
      if (s.turret) s.turret.render(ctx, this.selectedSocket === s || this.hoverSocket === s);
      if (s.turret && s.turret.disabled > 0) this.renderDisabled(ctx, s.turret);
    });

    // Nombre del combo sobre el cable
    ctx.font = '11px "Share Tech Mono", monospace';
    ctx.textAlign = 'center';
    this.links.forEach(({ a, b, combo }) => {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const dx = mx - this.game.tower.x, dy = my - this.game.tower.y, d = Math.hypot(dx, dy) || 1;
      const lx = mx + (dx / d) * 22, ly = my + (dy / d) * 22;
      const w = ctx.measureText(combo.name.toUpperCase()).width + 8;
      ctx.fillStyle = 'rgba(10, 10, 10, 0.85)';
      ctx.fillRect(lx - w / 2, ly - 8, w, 15);
      ctx.fillStyle = combo.color;
      ctx.fillText(combo.name.toUpperCase(), lx, ly + 3);
    });
    ctx.textAlign = 'start';
  }

  renderStructure(ctx, s, ghost = false) {
    ctx.save();
    if (ghost) ctx.globalAlpha = 0.55;
    if (s.kind === 'wall') {
      ctx.fillStyle = '#4a4a50';
      ctx.strokeStyle = '#0d0d0d';
      ctx.lineWidth = 2;
      ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
      ctx.strokeRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
      // franjas de advertencia
      ctx.beginPath();
      ctx.rect(s.x - s.r + 3, s.y - 4, s.r * 2 - 6, 8);
      ctx.clip();
      for (let k = -s.r; k < s.r; k += 6) {
        ctx.fillStyle = '#d4892a';
        ctx.beginPath();
        ctx.moveTo(s.x + k, s.y + 4); ctx.lineTo(s.x + k + 3, s.y + 4);
        ctx.lineTo(s.x + k + 7, s.y - 4); ctx.lineTo(s.x + k + 4, s.y - 4);
        ctx.fill();
      }
      ctx.restore();
      ctx.save();
      if (!ghost && s.hp < s.maxHp) {
        const w = s.r * 2;
        ctx.fillStyle = '#0d0d0d';
        ctx.fillRect(s.x - s.r, s.y - s.r - 7, w, 4);
        ctx.fillStyle = '#e8a443';
        ctx.fillRect(s.x - s.r, s.y - s.r - 7, w * Math.max(0, s.hp / s.maxHp), 4);
      }
    } else if (s.kind === 'mine') {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = '#2b2b30';
      ctx.fill();
      ctx.strokeStyle = '#d4892a';
      ctx.lineWidth = 2;
      ctx.stroke();
      const on = ghost || (s.armed <= 0 && Math.floor(performance.now() / 400) % 2 === 0);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#ff3b2f' : '#5a1510';
      if (on) { ctx.shadowBlur = 8; ctx.shadowColor = '#ff3b2f'; }
      ctx.fill();
    } else if (s.kind === 'spikes') {
      const wear = ghost ? 1 : Math.max(0.35, s.durability / s.maxDurability);
      ctx.fillStyle = 'rgba(20, 20, 22, 0.9)';
      ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
      ctx.strokeStyle = '#d4892a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
      ctx.fillStyle = `rgba(190, 190, 198, ${wear})`;
      for (let ix = 0; ix < 3; ix++) {
        for (let iy = 0; iy < 3; iy++) {
          const px = s.x - s.r + 6 + ix * 12, py = s.y - s.r + 6 + iy * 12;
          ctx.beginPath();
          ctx.moveTo(px, py - 5); ctx.lineTo(px + 4, py + 4); ctx.lineTo(px - 4, py + 4);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // ---------- Dibujo (encima de los enemigos) ----------
  // Torreta apagada: estática morada y cuenta atrás
  renderDisabled(ctx, t) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(t.x, t.y, 20, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(40, 10, 60, 0.55)';
    ctx.fill();
    ctx.strokeStyle = '#c86bff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2, r1 = 6 + Math.random() * 6;
      ctx.moveTo(t.x + Math.cos(a) * r1, t.y + Math.sin(a) * r1);
      ctx.lineTo(t.x + Math.cos(a + 0.6) * 18, t.y + Math.sin(a + 0.6) * 18);
    }
    ctx.stroke();
    ctx.font = '11px "Share Tech Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e8d0ff';
    ctx.fillText('OFF ' + Math.ceil(t.disabled), t.x, t.y - 24);
    ctx.restore();
  }

  renderTop(ctx) {
    this.fx.render(ctx);

    this.shots.forEach((s) => {
      const lift = Math.sin(Math.PI * (s.t || 0)) * s.arc;
      // sombra en el suelo y bola de veneno en el aire
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 4, 2, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s.x, s.y - lift, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.shadowBlur = 10;
      ctx.shadowColor = s.color;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(s.x - 1.5, s.y - lift - 1.5, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#eaffd6';
      ctx.fill();
    });

    this.effects.forEach((e) => {
      const k = e.life / e.maxLife;
      ctx.save();
      if (e.kind === 'bolt') {
        // Rayo quebrado con ramas: halo de color y núcleo blanco
        const path = [];
        const branches = [];
        e.points.forEach((p, i) => {
          if (i === 0) { path.push(p); return; }
          const prev = e.points[i - 1];
          const len = Math.hypot(p.x - prev.x, p.y - prev.y);
          const steps = Math.max(3, Math.round(len / 14));
          for (let s = 1; s <= steps; s++) {
            const tt = s / steps;
            const j = s < steps ? 10 : 0;
            const q = { x: prev.x + (p.x - prev.x) * tt + (Math.random() - 0.5) * j, y: prev.y + (p.y - prev.y) * tt + (Math.random() - 0.5) * j };
            path.push(q);
            if (s < steps && Math.random() < 0.25) {
              const a = Math.random() * Math.PI * 2, bl = 8 + Math.random() * 14;
              branches.push([q, { x: q.x + Math.cos(a) * bl, y: q.y + Math.sin(a) * bl }]);
            }
          }
        });
        const strokePath = () => {
          ctx.beginPath();
          path.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
          branches.forEach(([a, b2]) => { ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); });
          ctx.stroke();
        };
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = settings.softFx ? k * 0.5 : k;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = e.color;
        ctx.lineWidth = settings.softFx ? 3 : 5;
        ctx.shadowBlur = settings.softFx ? 5 : 16;
        ctx.shadowColor = e.color;
        strokePath();
        ctx.shadowBlur = 0;
        if (!settings.softFx) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          strokePath();
        }
      } else if (e.kind === 'flame') {
        const grd = ctx.createRadialGradient(e.x, e.y, 10, e.x, e.y, e.r);
        grd.addColorStop(0, `rgba(255, 220, 90, ${0.55 * k})`);
        grd.addColorStop(0.5, `rgba(255, 106, 47, ${0.35 * k})`);
        grd.addColorStop(1, 'rgba(255, 60, 20, 0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'ring') {
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = k * 0.8;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * (1.1 - k * 0.3), 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.kind === 'blast') {
        ctx.globalAlpha = k;
        ctx.fillStyle = e.color;
        ctx.shadowBlur = 20;
        ctx.shadowColor = e.color;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * (1.2 - k * 0.5), 0, Math.PI * 2);
        ctx.globalAlpha = k * 0.5;
        ctx.fill();
      }
      ctx.restore();
    });

    // Fantasma de la estructura que se va a colocar
    if (this.tool && this.mouse.inside) {
      const def = STRUCTURES[this.tool];
      const ok = this.canPlace(this.tool, this.mouse.x, this.mouse.y);
      this.renderStructure(ctx, { kind: this.tool, x: this.mouse.x, y: this.mouse.y, r: def.r }, true);
      ctx.beginPath();
      ctx.arc(this.mouse.x, this.mouse.y, def.r + 6, 0, Math.PI * 2);
      ctx.strokeStyle = ok ? 'rgba(232, 164, 67, 0.9)' : 'rgba(255, 59, 47, 0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (this.tool === 'mine') {
        ctx.beginPath();
        ctx.arc(this.mouse.x, this.mouse.y, 55, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 138, 47, 0.3)';
        ctx.stroke();
      }
    }
  }

  // ---------- Interfaz ----------
  setupTools() {
    this.toolsEl.innerHTML = Object.entries(STRUCTURES).map(([kind, def]) => `
      <button class="key-btn tool-btn" data-kind="${kind}" title="${def.desc}">
        <div class="label"><span class="hotkey">${def.key}</span>${def.name.toUpperCase()}</div>
        <div class="cost">${def.cost} oro</div>
      </button>`).join('');
    this.toolsEl.querySelectorAll('.tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.setTool(this.tool === btn.dataset.kind ? null : btn.dataset.kind));
    });
  }

  setTool(kind) {
    this.tool = kind;
    this.closePopup();
    this.toolsEl.querySelectorAll('.tool-btn').forEach((b) => b.classList.toggle('active', b.dataset.kind === kind));
    this.game.canvas.style.cursor = kind ? 'crosshair' : 'default';
  }

  refreshTools() {
    this.toolsEl.querySelectorAll('.tool-btn').forEach((b) => {
      b.disabled = this.game.gold < STRUCTURES[b.dataset.kind].cost;
    });
    if (this.selectedSocket) this.openPopup(this.selectedSocket);
  }

  socketAt(x, y) {
    return this.sockets.find((s) => Math.hypot(s.x - x, s.y - y) <= SOCKET_SIZE + 3) || null;
  }

  setupInput() {
    const canvas = this.game.canvas;
    const pos = (ev) => {
      const r = canvas.getBoundingClientRect();
      const s = this.game.stageScale || 1;   // en celular el escenario está escalado
      return this.game.screenToWorld((ev.clientX - r.left) / s, (ev.clientY - r.top) / s);
    };

    canvas.addEventListener('mousemove', (ev) => {
      const p = pos(ev);
      this.mouse = { ...p, inside: true };
      this.hoverSocket = this.socketAt(p.x, p.y);
      const overCrate = this.game.powerups && this.game.powerups.crateAt(p.x, p.y);
      if (overCrate) canvas.style.cursor = 'pointer';
      else if (!this.tool) canvas.style.cursor = this.hoverSocket ? 'pointer' : 'default';
      else canvas.style.cursor = 'crosshair';
    });
    canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; this.hoverSocket = null; });

    canvas.addEventListener('click', (ev) => {
      if (this.game.choosingCard || !this.game.running) return;
      const p = pos(ev);
      // Recoger una caja de suministros tiene prioridad sobre construir
      if (this.game.abilities.handleClick(p.x, p.y)) return;
      if (this.game.powerups.tryCollect(p.x, p.y)) return;
      if (this.tool) {
        this.place(this.tool, p.x, p.y);
        if (!ev.shiftKey && this.game.gold < STRUCTURES[this.tool].cost) this.setTool(null);
        return;
      }
      const s = this.socketAt(p.x, p.y);
      if (s) this.openPopup(s);
      else this.closePopup();
    });

    canvas.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      this.setTool(null);
      this.closePopup();
    });

    window.addEventListener('keydown', (ev) => {
      if (this.game.choosingCard) return;
      if (ev.key === 'Escape') { this.setTool(null); this.closePopup(); return; }
      const kind = Object.keys(STRUCTURES).find((k) => STRUCTURES[k].key.toLowerCase() === ev.key.toLowerCase());
      if (kind) this.setTool(this.tool === kind ? null : kind);
    });

    this.popup.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button');
      if (!btn || btn.disabled || !this.selectedSocket) return;
      const s = this.selectedSocket;
      const action = btn.dataset.action;
      if (action === 'build') this.buildTurret(s, btn.dataset.type);
      else if (action === 'upgrade') this.upgradeTurret(s);
      else if (action === 'sell') this.sellTurret(s);
      else if (action === 'close') this.closePopup();
    });
  }

  popupHtml(socket) {
    const g = this.game;
    const t = socket.turret;
    if (!t) {
      const rows = Object.entries(TURRET_TYPES).map(([type, def]) => {
        const unlocked = g.unlockedTurrets.has(type);
        const combos = unlocked ? this.neighborCombos(socket, type) : [];
        const comboTxt = combos.length
          ? `<div class="pop-combo">⚡ Combo: ${combos.map((c) => `<b style="color:${c.color}">${c.name}</b>`).join(', ')}</div>`
          : '';
        return `
          <button class="pop-option" data-action="build" data-type="${type}" ${!unlocked || g.gold < def.cost ? 'disabled' : ''}>
            <span class="pop-dot" style="background:${def.color}"></span>
            <span class="pop-main">
              <span class="pop-name">${def.name} <em>${def.element}</em></span>
              <span class="pop-desc">${unlocked ? def.desc : 'Bloqueada: consigue su plano en las cartas.'}</span>
              ${comboTxt}
            </span>
            <span class="pop-cost">${unlocked ? `${def.cost} oro` : 'PLANO'}</span>
          </button>`;
      }).join('');
      return `
        <div class="pop-head"><span class="stencil">HUECO LIBRE</span><button class="pop-x" data-action="close">✕</button></div>
        <div class="pop-body">${rows}</div>`;
    }

    const def = t.def;
    const combos = t.combos.length
      ? t.combos.map((c) => `<div class="pop-combo"><b style="color:${c.color}">${c.name}</b>: ${c.desc}</div>`).join('')
      : '<div class="pop-desc">Sin combo. Pon al lado una torreta de otro elemento.</div>';
    const maxed = t.level >= MAX_TURRET_LEVEL;
    const cost = t.upgradeCost();
    return `
      <div class="pop-head"><span class="stencil">${def.name.toUpperCase()}</span><button class="pop-x" data-action="close">✕</button></div>
      <div class="pop-body">
        <div class="terminal pop-stats">
          <div class="term-row"><span>ELEMENTO</span><span>${def.element.toUpperCase()}</span></div>
          <div class="term-row"><span>NIVEL</span><span>${t.level}/${MAX_TURRET_LEVEL}</span></div>
          <div class="term-row"><span>DAÑO</span><span>${t.damageFor(g).toFixed(1)}</span></div>
        </div>
        ${combos}
        <div class="pop-actions">
          <button class="key-btn" data-action="upgrade" ${maxed || g.gold < cost ? 'disabled' : ''}>${maxed ? 'NIVEL MÁX' : `MEJORAR · ${cost}`}</button>
          <button class="key-btn sell" data-action="sell">VENDER · +${Math.floor(t.spent * 0.5)}</button>
        </div>
      </div>`;
  }

  openPopup(socket) {
    this.selectedSocket = socket;
    const html = this.popupHtml(socket);
    if (this.popup.dataset.html !== html) {
      this.popup.innerHTML = html;
      this.popup.dataset.html = html;
    }
    this.popup.classList.remove('hidden');
    // Colocar el panel a un lado del hueco, sin salirse de la pantalla
    const pw = this.popup.offsetWidth, ph = this.popup.offsetHeight;
    const sp = this.game.worldToScreen(socket.x, socket.y);   // posición en pantalla (con zoom)
    const right = socket.x >= this.game.tower.x;
    let x = right ? sp.x + 34 : sp.x - 34 - pw;
    let y = sp.y - ph / 2;
    x = Math.max(8, Math.min(this.game.width - pw - 8, x));
    y = Math.max(8, Math.min(this.game.height - ph - 110, y));
    this.popup.style.left = `${x}px`;
    this.popup.style.top = `${y}px`;
  }

  closePopup() {
    this.selectedSocket = null;
    this.popup.classList.add('hidden');
  }
}
