import { settings } from './settings.js';
import { sfx } from './audio.js';

// ---------------------------------------------------------------
// Habilidades activas de la torre (teclas 1, 2 y 3).
// Las recargas cuentan en tiempo de juego: se paran en pausa y en
// la pantalla de cartas, y van más rápido con la velocidad x2-x4.
// ---------------------------------------------------------------

export const ABILITIES = [
  {
    id: 'emp', key: '1', name: 'Pulso EMP', cooldown: 30, color: '#5fd3ff',
    desc: 'Congela a todos los enemigos 2,5 s y revela a los acechadores.',
  },
  {
    id: 'orbital', key: '2', name: 'Ataque orbital', cooldown: 45, color: '#ff3b2f',
    desc: 'Haz clic en el mapa: cae un láser enorme del cielo.',
  },
  {
    id: 'overdrive', key: '3', name: 'Sobrecarga', cooldown: 35, color: '#e8a443',
    desc: 'La torre dispara al triple 6 s sin calentarse más. Al terminar, se bloquea por calor.',
  },
];

const ORBITAL_RADIUS = 75;
const ORBITAL_DELAY = 0.9;      // aviso antes de que caiga el láser
const OVERDRIVE_TIME = 6;

export class AbilityManager {
  constructor(game) {
    this.game = game;
    this.cd = { emp: 0, orbital: 0, overdrive: 0 };   // segundos que faltan
    this.targeting = false;     // apuntando el ataque orbital
    this.strikes = [];          // ataques orbitales en curso
    this.waves = [];            // ondas del EMP
    this.overdrive = 0;
    this.barEl = document.getElementById('ability-bar');
    this.buildBar();

    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || this.game.choosingCard || !this.game.running) return;
      const ab = ABILITIES.find((a) => a.key === e.key);
      if (ab) { e.preventDefault(); this.trigger(ab.id); }
      if (e.key === 'Escape') this.cancelTargeting();
    });
    this.game.canvas.addEventListener('contextmenu', () => this.cancelTargeting());
  }

  ready(id) { return this.cd[id] <= 0; }

  trigger(id) {
    const g = this.game;
    if (g.paused || g.choosingCard || !g.running || !g.started) return;
    if (!this.ready(id)) { sfx.play('denied'); return; }
    if (id === 'emp') this.fireEmp();
    else if (id === 'orbital') {
      // Primera pulsación: apuntar. Segunda: cancelar.
      this.targeting = !this.targeting;
      g.build.setTool(null);
      g.build.closePopup();
      g.canvas.style.cursor = this.targeting ? 'crosshair' : 'default';
    } else if (id === 'overdrive') {
      this.overdrive = OVERDRIVE_TIME;
      this.startCooldown('overdrive');
      sfx.play('overdrive');
    }
    this.refreshBar();
  }

  startCooldown(id) {
    const def = ABILITIES.find((a) => a.id === id);
    this.cd[id] = def.cooldown * this.game.abilityCdMult;
  }

  cancelTargeting() {
    if (!this.targeting) return;
    this.targeting = false;
    this.game.canvas.style.cursor = 'default';
    this.refreshBar();
  }

  // Devuelve true si el clic se usó para lanzar el ataque orbital
  handleClick(x, y) {
    if (!this.targeting) return false;
    this.targeting = false;
    this.game.canvas.style.cursor = 'default';
    this.strikes.push({ x, y, t: 0, fired: false });
    this.startCooldown('orbital');
    sfx.play('orbitalWarn');
    this.refreshBar();
    return true;
  }

  fireEmp() {
    const g = this.game;
    this.startCooldown('emp');
    this.waves.push({ x: g.tower.x, y: g.tower.y, r: 0, life: 1.1 });
    sfx.play('emp');
    g.enemies.forEach((e) => {
      if (e.dead) return;
      e.freezeTimer = Math.max(e.freezeTimer || 0, e.type === 'boss' ? 1 : 2.5);
      e.revealTimer = 4;          // los acechadores quedan a la vista un rato
      e.hp -= 5 + g.wave * 2;
      if (e.hp <= 0) e.dead = true;
      g.build.fx.sparks(e.x, e.y, 4, [140, 220, 255]);
    });
  }

  update(dt) {
    const g = this.game;
    for (const k in this.cd) {
      const before = this.cd[k];
      this.cd[k] = Math.max(0, this.cd[k] - dt);
      if (before > 0 && this.cd[k] === 0) sfx.play('ready');
    }

    // Sobrecarga y recalentamiento
    if (this.overdrive > 0) {
      this.overdrive -= dt;
      if (Math.random() < dt * 20) {
        g.build.fx.burn(g.tower.x, g.tower.y, 22);
      }
      if (this.overdrive <= 0) g.tower.forceOverheat();
    }
    // Humo mientras la torre está bloqueada por calor
    if (g.tower.overheated) {
      if (Math.random() < dt * 12) {
        g.build.fx.add({
          kind: 'drop', x: g.tower.x + (Math.random() - 0.5) * 30, y: g.tower.y + (Math.random() - 0.5) * 30,
          color: [90, 90, 95], vx: 0, vy: -30, life: 1, size: 4 + Math.random() * 4, drag: 0,
        });
      }
    }

    // Lluvia de acero (legendaria): orbital automático al enemigo con más vida
    if (this.steelRain) {
      this.rainTimer = (this.rainTimer ?? 3) - dt;
      if (this.rainTimer <= 0) {
        const target = g.enemies.filter((e) => !e.dead && !e.hidden && e.x > 0 && e.y > 0 && e.x < g.width && e.y < g.height)
          .sort((a, b) => b.hp - a.hp)[0];
        if (target) {
          this.strikes.push({ x: target.x, y: target.y, t: 0, fired: false });
          sfx.play('orbitalWarn');
          this.rainTimer = this.steelRain;
        } else this.rainTimer = 0.5;
      }
    }

    // Ataques orbitales: aviso y después el impacto
    this.strikes.forEach((s) => {
      s.t += dt;
      if (!s.fired && s.t >= ORBITAL_DELAY) {
        s.fired = true;
        sfx.play('orbital');
        const dmg = 150 + g.wave * 40;
        g.eventManager.onStrike(s.x, s.y, ORBITAL_RADIUS);
        g.enemies.forEach((e) => {
          if (!e.dead && Math.hypot(e.x - s.x, e.y - s.y) < ORBITAL_RADIUS + e.radius) {
            e.hp -= e.type === 'boss' ? dmg * 0.5 : dmg;
            e.burnTimer = 3;
            e.burnDamage = Math.max(e.burnDamage, 10 + g.wave * 2);
            if (e.hp <= 0) e.dead = true;
          }
        });
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * Math.PI * 2;
          g.build.fx.flameJet(s.x, s.y, a, ORBITAL_RADIUS * 1.1, 1);
        }
        g.build.fx.sparks(s.x, s.y, 20, [255, 120, 90]);
        g.build.addEffect({ kind: 'blast', x: s.x, y: s.y, r: ORBITAL_RADIUS, color: '#ff3b2f', life: 0.5 });
      }
    });
    this.strikes = this.strikes.filter((s) => s.t < ORBITAL_DELAY + 0.7);

    this.waves.forEach((w) => {
      w.life -= dt;
      w.r += dt * Math.max(g.width, g.height) * 0.75;
    });
    this.waves = this.waves.filter((w) => w.life > 0);

    // Efecto en la torre
    g.tower.overdriveOn = this.overdrive > 0;

    this.refreshBar();
  }

  rateMultiplier() { return this.overdrive > 0 ? 3 : 1; }

  render(ctx) {
    const g = this.game;
    const now = performance.now() / 1000;

    // Ondas del EMP
    this.waves.forEach((w) => {
      const k = w.life / 1.1;
      ctx.save();
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(95, 211, 255, ${k})`;
      ctx.lineWidth = 6 * k + 1;
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#5fd3ff';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r * 0.92, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(220, 245, 255, ${k * 0.5})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });

    // Ataques orbitales
    this.strikes.forEach((s) => {
      ctx.save();
      if (!s.fired) {
        // Diana parpadeante y haz de apuntado
        const k = s.t / ORBITAL_DELAY;
        const blink = Math.floor(now * 12) % 2 === 0;
        ctx.strokeStyle = blink ? '#ff3b2f' : 'rgba(255, 59, 47, 0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.arc(s.x, s.y, ORBITAL_RADIUS, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(s.x, s.y, ORBITAL_RADIUS * (1 - k), 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = `rgba(255, 59, 47, ${0.08 + k * 0.15})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, ORBITAL_RADIUS, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255, 120, 100, ${0.25 * k})`;
        ctx.fillRect(s.x - 3, 0, 6, s.y);
      } else {
        // Columna de luz que cae del cielo
        const k = (1 - (s.t - ORBITAL_DELAY) / 0.7) * (settings.softFx ? 0.55 : 1);
        ctx.globalCompositeOperation = settings.softFx ? 'source-over' : 'lighter';
        const w = ORBITAL_RADIUS * 0.9 * k + 6;
        const grd = ctx.createLinearGradient(s.x - w, 0, s.x + w, 0);
        grd.addColorStop(0, 'rgba(255, 59, 47, 0)');
        grd.addColorStop(0.3, `rgba(255, 90, 60, ${0.6 * k})`);
        grd.addColorStop(0.5, `rgba(255, 245, 230, ${0.95 * k})`);
        grd.addColorStop(0.7, `rgba(255, 90, 60, ${0.6 * k})`);
        grd.addColorStop(1, 'rgba(255, 59, 47, 0)');
        ctx.fillStyle = grd;
        ctx.fillRect(s.x - w, 0, w * 2, s.y);
        const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, ORBITAL_RADIUS * 1.3);
        glow.addColorStop(0, `rgba(255, 240, 220, ${0.9 * k})`);
        glow.addColorStop(0.4, `rgba(255, 90, 50, ${0.6 * k})`);
        glow.addColorStop(1, 'rgba(255, 40, 20, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(s.x, s.y, ORBITAL_RADIUS * 1.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    // Retícula mientras se apunta
    const m = g.build.mouse;
    if (this.targeting && m.inside) {
      ctx.save();
      ctx.strokeStyle = '#ff3b2f';
      ctx.lineWidth = 2;
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#ff3b2f';
      ctx.beginPath(); ctx.arc(m.x, m.y, ORBITAL_RADIUS, 0, Math.PI * 2); ctx.stroke();
      const rot = now * 1.5;
      for (let i = 0; i < 4; i++) {
        const a = rot + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(m.x + Math.cos(a) * (ORBITAL_RADIUS - 14), m.y + Math.sin(a) * (ORBITAL_RADIUS - 14));
        ctx.lineTo(m.x + Math.cos(a) * (ORBITAL_RADIUS + 10), m.y + Math.sin(a) * (ORBITAL_RADIUS + 10));
        ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(m.x, m.y, 3, 0, Math.PI * 2); ctx.fillStyle = '#ff3b2f'; ctx.fill();
      ctx.restore();
    }
  }

  // ---------- Barra de habilidades ----------
  buildBar() {
    this.barEl.innerHTML = ABILITIES.map((a) => `
      <button class="ability" data-id="${a.id}" style="--c:${a.color}" title="${a.desc}">
        <span class="ab-fill"></span>
        <span class="key-cap">${a.key}</span>
        <span class="ab-name">${a.name.toUpperCase()}</span>
        <span class="ab-time"></span>
      </button>`).join('');
    this.barEl.querySelectorAll('.ability').forEach((btn) => {
      btn.addEventListener('click', () => this.trigger(btn.dataset.id));
    });
  }

  refreshBar() {
    ABILITIES.forEach((a) => {
      const btn = this.barEl.querySelector(`[data-id="${a.id}"]`);
      const left = this.cd[a.id];
      const total = a.cooldown * this.game.abilityCdMult;
      const ready = left <= 0;
      btn.classList.toggle('ready', ready);
      btn.classList.toggle('armed', a.id === 'orbital' && this.targeting);
      btn.classList.toggle('active', a.id === 'overdrive' && this.overdrive > 0);
      btn.querySelector('.ab-fill').style.height = ready ? '0%' : `${(left / total) * 100}%`;
      let label = ready ? 'LISTO' : `${Math.ceil(left)}s`;
      if (a.id === 'orbital' && this.targeting) label = 'APUNTA';
      if (a.id === 'overdrive' && this.overdrive > 0) label = `${Math.ceil(this.overdrive)}s`;
      if (a.id === 'overdrive' && ready && this.game.tower.overheated) label = 'CALIENTE';
      const t = btn.querySelector('.ab-time');
      if (t.textContent !== label) t.textContent = label;
    });
  }
}
