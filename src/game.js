import { Tower } from './entities/tower.js';
import { Enemy } from './entities/enemy.js';
import { Bullet } from './entities/bullet.js';
import { Spawner } from './systems/spawner.js';
import { UPGRADES } from './systems/upgrades.js';
import { HUD } from './ui/hud.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.tower = new Tower(this.width / 2, this.height / 2);
    this.enemies = [];
    this.bullets = [];
    this.spawner = new Spawner(this);
    this.hud = new HUD(this);

    this._gold = 100;
    this.wave = 0;
    this.running = true;
    this.lastTime = performance.now();

    this.speedMultiplier = 1;
    this.paused = false;

    this.setupUpgradeButtons();

    // 🎛️ Botón de velocidad
    document.getElementById('speed-btn').addEventListener('click', () => {
      this.speedMultiplier = this.speedMultiplier >= 4 ? 1 : this.speedMultiplier + 1;
      document.getElementById('speed-btn').textContent = `▶ x${this.speedMultiplier}`;
    });

    // ⏸️ Botón de pausa
    document.getElementById('pause-btn').addEventListener('click', () => {
      this.paused = !this.paused;
      document.getElementById('pause-btn').textContent = this.paused ? '▶ Reanudar' : '⏸ Pausa';
    });

    // ⌨️ Pausa con Espacio
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        document.getElementById('pause-btn').click();
      }
    });

    // 🔁 Reiniciar
    document.getElementById('restart').addEventListener('click', () => location.reload());
  }

 
  get gold() { return this._gold; }
  set gold(value) {
    this._gold = value;
    this.refreshUpgradeButtons?.();
  }

 
  resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.canvas.width  = w * dpr;
    this.canvas.height = h * dpr;
    this.canvas.style.width  = w + 'px';
    this.canvas.style.height = h + 'px';

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.width = w;
    this.height = h;

    if (this.tower) {
      this.tower.x = this.width / 2;
      this.tower.y = this.height / 2;
      
      this.tower.maxRange = Math.min(this.width, this.height) * 0.4 - 40;
      // si el rango actual supera el nuevo máximo, recortarlo
      this.tower.range = Math.min(this.tower.range, this.tower.maxRange);

    }
  }

  start() {
    requestAnimationFrame((t) => this.loop(t));
  }

  loop(timestamp) {
    const rawDt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
    this.lastTime = timestamp;

    try {
      if (this.running && !this.paused) {
        for (let i = 0; i < this.speedMultiplier; i++) {
          this.update(rawDt);
        }
      }
      this.render();
    } catch (err) {
      console.error('💥 Error en el bucle:', err);
    }

    requestAnimationFrame((t) => this.loop(t));
  }

   update(dt) {
    this.spawner.update(dt);
    this.tower.update(dt, this.enemies, this.bullets, {
      width: this.width,
      height: this.height,
    });

   

    this.enemies.forEach((e) => e.update(dt, this.tower));
    this.bullets.forEach((b) => b.update(dt, this.enemies));

    this.enemies = this.enemies.filter((e) => {
      if (e.dead) {
        this.gold += e.reward;
        return false;
      }
      return true;
    });

    this.bullets = this.bullets.filter((b) => !b.dead);

    this.enemies.forEach((e) => {
      if (e.reachedTower) {
        this.tower.hp -= e.damage;
        e.dead = true;
      }
    });

    if (this.enemies.length === 0 && this.spawner.doneSpawning) {
      this.spawner.nextWave();
    }

    this.hud.update();

    if (this.tower.hp <= 0) {
      this.running = false;
      document.getElementById('final-wave').textContent = this.wave;
      document.getElementById('game-over').classList.remove('hidden');
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 1;
    for (let x = 0; x < this.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = 0; y < this.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(this.tower.x, this.tower.y, this.tower.range, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(100, 150, 255, 0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(100, 150, 255, 0.2)';
    ctx.stroke();

    this.tower.render(ctx);
      if (this.tower.weaponType === 'laser') {
      const target = this.tower.findTarget(this.enemies);
      
      // Solo dibujamos si hay objetivo Y el cañón ya está apuntando bien
      if (target) {
        const angleDiff = Math.atan2(target.y - this.tower.y, target.x - this.tower.x) - this.tower.angle;
        // Normalizamos el ángulo para comparar correctamente
        let normDiff = Math.atan2(Math.sin(angleDiff), Math.cos(angleDiff));

        // Si el cañón está casi alineado (menos de 0.1 radianes de error), dibujamos el rayo
        if (Math.abs(normDiff) < 0.1) {
          // La punta del cañón (34px desde el centro, como el fillRect)
          const offsetX = Math.cos(this.tower.angle) * 34; 
          const offsetY = Math.sin(this.tower.angle) * 34;
          
          const rayLength = 2000; 
          const endX = this.tower.x + offsetX + Math.cos(this.tower.angle) * rayLength;
          const endY = this.tower.y + offsetY + Math.sin(this.tower.angle) * rayLength;

          ctx.beginPath();
          ctx.moveTo(this.tower.x + offsetX, this.tower.y + offsetY); // 👈 Empieza en la punta
          ctx.lineTo(endX, endY);
          ctx.strokeStyle = 'rgba(255, 0, 255, 0.9)'; 
          ctx.lineWidth = 4;
          ctx.shadowBlur = 15;
          ctx.shadowColor = '#ff00ff';
          ctx.stroke();
          ctx.shadowBlur = 0; 
        }
      }
    }
    this.enemies.forEach((e) => e.render(ctx));
    this.bullets.forEach((b) => b.render(ctx));
  }

  setupUpgradeButtons() {
    const panel = document.getElementById('upgrades-panel');
    Object.entries(UPGRADES).forEach(([key, upg]) => {
      const btn = document.createElement('button');
      btn.className = 'upgrade-btn';
      btn.dataset.key = key;
      btn.innerHTML = `${upg.label}<span class="cost">${upg.cost} oro</span>`;
      btn.addEventListener('click', () => this.buyUpgrade(key));
      panel.appendChild(btn);
    });
    this.refreshUpgradeButtons();
  }

  buyUpgrade(key) {
    const upg = UPGRADES[key];
    if (this.gold < upg.cost) return;
    if (upg.canApply && !upg.canApply(this.tower)) return;
    this.gold -= upg.cost;
    upg.apply(this.tower);
    upg.cost = Math.floor(upg.cost * 1.6);
    this.hud.update();
  }

    refreshUpgradeButtons() {
    document.querySelectorAll('.upgrade-btn').forEach((btn) => {
      const upg = UPGRADES[btn.dataset.key];
      const allowed = upg.canApply ? upg.canApply(this.tower) : true;
      
      // 👇 NUEVO: Caso especial para el botón de alcance al máximo
      if (btn.dataset.key === 'range' && !allowed) {
        btn.disabled = true;
        btn.innerHTML = `🎯 Alcance MAX<span class="cost">-</span>`;
        return; // Saltamos el resto para que no lo sobrescriba
      }

      // Lógica normal para el resto de botones
      const affordable = this.gold >= upg.cost;
      btn.disabled = !affordable || !allowed;
      btn.querySelector('.cost').textContent = `${upg.cost} oro`;
    });
  }
}