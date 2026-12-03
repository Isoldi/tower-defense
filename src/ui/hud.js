import { MAP_EVENTS } from '../systems/events.js';
import { TRAITS } from '../systems/waves.js';

export class HUD {
  constructor(game) {
    this.game = game;
    this.goldEl = document.getElementById('gold');
    this.waveEl = document.getElementById('wave');
    this.hpEl = document.getElementById('hp');
    this.killsEl = document.getElementById('kills');
    this.traitEl = document.getElementById('trait');
    this.eventEl = document.getElementById('map-event');
    this.bossEl = document.getElementById('boss-bar');
    this.bossName = this.bossEl.querySelector('.bb-name');
    this.bossFill = this.bossEl.querySelector('.bb-fill');
    this.bossShield = this.bossEl.querySelector('.bb-shield');
    this.bossMark = this.bossEl.querySelector('.bb-mark');
  }

  // Barra grande con la vida del jefe (y el escudo del Coloso)
  updateBoss() {
    const boss = this.game.enemies.find((e) => e.bossId && !e.dead);
    this.bossEl.classList.toggle('hidden', !boss);
    if (!boss) return;
    if (this.bossName.dataset.id !== boss.bossId) {
      this.bossName.dataset.id = boss.bossId;
      this.bossName.textContent = boss.def.name.toUpperCase();
      this.bossEl.style.setProperty('--c', boss.def.color);
      this.bossMark.style.display = boss.bossId === 'matriarca' ? '' : 'none';
    }
    this.bossFill.style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`;
    this.bossShield.style.width = boss.shieldMax ? `${(boss.shield / boss.shieldMax) * 100}%` : '0%';
    this.bossMark.classList.toggle('used', !!boss.burst);
  }

  update() {
    this.goldEl.textContent = this.game.gold;
    this.waveEl.textContent = this.game.wave;
    this.hpEl.textContent = Math.max(0, Math.round(this.game.tower.hp));
    this.killsEl.textContent = this.game.kills;
    const t = this.game.spawner.trait;
    const name = t ? (TRAITS[t].boss ? 'JEFE' : (TRAITS[t].short || TRAITS[t].name.toUpperCase())) : '—';
    if (this.traitEl.textContent !== name) {
      this.traitEl.textContent = name;
      this.traitEl.style.color = t ? TRAITS[t].color : '';
    }
    const ev = this.game.eventManager.active;
    const evName = ev ? MAP_EVENTS[ev].short : '—';
    if (this.eventEl.textContent !== evName) {
      this.eventEl.textContent = evName;
      this.eventEl.style.color = ev ? MAP_EVENTS[ev].color : '';
    }
    this.updateBoss();
    this.game.refreshUpgradeButtons();
  }
}