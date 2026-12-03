import { Enemy } from '../entities/enemy.js';
import { Boss } from '../entities/boss.js';
import { MAP_EVENTS } from './events.js';
import { sfx } from './audio.js';
import { TRAITS, rollTrait, overrideType, applyTrait } from './waves.js';

export class Spawner {
  constructor(game) {
    this.game = game;
    this.timer = 0;
    this.spawnInterval = 0.5; 
    this.enemiesPerWave = 15;
    this.spawnedThisWave = 0;
    this.doneSpawning = true; 
    this.trait = null;         // rasgo de la oleada actual
    this.plannedTrait = undefined;
    this.countdown = 0;
    this.lateGrowth = 1.15;   // cuánto se endurecen los enemigos por oleada desde la 8
    this.endGrowth = 1.10;    // desde la 18 crecen más despacio, para que no haya un muro de golpe
    this.endStart = 18;
  }

  update(dt) {
    this.refreshBanner();
    if (this.doneSpawning) return;
    // La cuenta atrás del cartel va en tiempo real: la velocidad del juego no la acorta
    if (this.spawnedThisWave === 0 && this.timer > 0 && this.game.firstStep === false) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.spawnEnemy();
    this.timer = this.spawnInterval;
    this.spawnedThisWave++;
    if (this.spawnedThisWave >= this.enemiesPerWave) {
      this.doneSpawning = true;
    }
  }

  // Multiplicador de dureza: x1,15 por oleada de la 8 a la 18, y x1,08 a partir de ahí.
  // 'soft' suaviza la curva (los jefes usan 0,6).
  growth(wave, soft = 1) {
    const mid = Math.max(0, Math.min(wave, this.endStart) - 8);
    const late = Math.max(0, wave - this.endStart);
    return Math.pow(this.lateGrowth, mid * soft) * Math.pow(this.endGrowth, late * soft);
  }

  nextWave() {
    this.game.wave++;
    this.spawnedThisWave = 0;
    const w = this.game.wave;

    // Rasgo de la oleada: el que se anunció en la pantalla de cartas, o uno nuevo
    const last = this.trait;
    this.trait = this.plannedTrait !== undefined ? this.plannedTrait : rollTrait(w, last);
    this.plannedTrait = undefined;
    const t = TRAITS[this.trait];

    // Curva de dificultad: empieza suave y crece más rápido a partir de la oleada 6
    this.enemiesPerWave = Math.max(5, Math.round((10 + w * 5 + Math.max(0, w - 6) * 2 + Math.max(0, w - 20) * 3) * (t && t.count ? t.count : 1)));
    this.spawnInterval = Math.max(0.1, 0.75 - w * 0.035) / (t && t.count > 1 ? t.count : 1);
    this.doneSpawning = false;

    // Cuenta atrás antes de que salga el primer enemigo
    this.countdown = w === 1 ? 3.5 : 5;
    this.timer = this.countdown;
    sfx.play(t ? 'alarm' : 'wave');
    this.game.eventManager.startWave();
  }

  // Cartel con la oleada que viene, visible durante la cuenta atrás
  refreshBanner() {
    const el = this.bannerEl || (this.bannerEl = document.getElementById('wave-banner'));
    const show = !this.doneSpawning && this.spawnedThisWave === 0 && this.timer > 0;
    el.classList.toggle('hidden', !show);
    if (!show) return;
    const t = TRAITS[this.trait];
    const ev = MAP_EVENTS[this.game.eventManager.active];
    const key = `${this.game.wave}|${this.trait}|${this.game.eventManager.active}|${Math.ceil(this.timer)}`;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.style.setProperty('--c', t ? t.color : '#e8a443');
    el.innerHTML = `
      <div class="wb-head stencil">OLEADA ${this.game.wave}</div>
      <div class="wb-trait">${t ? t.name.toUpperCase() : 'ESTÁNDAR'}</div>
      ${t ? `<div class="wb-desc">${t.desc}</div><div class="wb-tip">» ${t.tip}</div>` : ''}
      ${ev ? `<div class="wb-event" style="--e:${ev.color}">⚠ EVENTO: ${ev.name.toUpperCase()}<span>${ev.desc}</span></div>` : ''}
      <div class="wb-count">COMIENZA EN ${Math.ceil(this.timer)}</div>`;
  }

  // Configuración base de cada tipo de enemigo
  makeConfig(type, wave) {
    const config = {
      hp: 9 + wave * 3 + Math.max(0, wave - 6) * 2,
      speed: 25 + wave * 1.5,
      damage: 2 + Math.floor(wave / 4),
      reward: 3 + Math.floor(wave * 0.6),
      radius: 10,
      color: '#ff9955',
      type: 'normal',
    };
    if (type === 'stalker') {
      // Acechador: invisible hasta que entra en el radio de una torreta
      Object.assign(config, { type, hp: 14 + wave * 4, speed: 32 + wave * 1.5, damage: 4 + Math.floor(wave / 3), reward: 6 + wave, color: '#b48cff', radius: 10 });
    } else if (type === 'runner') {
      Object.assign(config, { type, hp: 5 + wave * 2, speed: 45 + wave * 3, color: '#55ff55', radius: 7 });
    } else if (type === 'tank') {
      Object.assign(config, { type, hp: 40 + wave * 8, speed: 15 + wave, damage: 10 + wave, color: '#aa55ff', radius: 14 });
    } else if (type === 'healer') {
      Object.assign(config, { type, hp: 20 + wave * 4, speed: 22 + wave, color: '#ff55aa', radius: 11 });
    }
    return config;
  }

  spawnEnemy() {
    const { width, height } = this.game;
    const side = Math.floor(Math.random() * 4);
    let x, y;
    // Con el zoom alejado se ve más mapa: salen más lejos para no aparecer a la vista
    const z = this.game.zoom || 1;
    const ex = (width / z - width) / 2, ey = (height / z - height) / 2;
    const mx = 30 + ex, my = 30 + ey;

    if (side === 0) { x = -ex + Math.random() * (width + ex * 2); y = -my; }
    else if (side === 1) { x = width + mx; y = -ey + Math.random() * (height + ey * 2); }
    else if (side === 2) { x = -ex + Math.random() * (width + ex * 2); y = height + my; }
    else { x = -mx; y = -ey + Math.random() * (height + ey * 2); }

    // Grieta dimensional: parte de los enemigos sale de ella
    const rift = this.game.eventManager.spawnPoint();
    if (rift) { x = rift.x; y = rift.y; }

    const wave = this.game.wave;
    const trait = TRAITS[this.trait];

    // Oleada de jefe: el jefe sale con el primer enemigo
    if (trait && trait.boss && this.spawnedThisWave === 0) {
      const bossScale = this.growth(wave, 0.6);
      const bx = side === 1 ? width + 60 : side === 3 ? -60 : x;
      const by = side === 0 ? -60 : side === 2 ? height + 60 : y;
      this.game.enemies.push(new Boss(bx, by, trait.boss, this.game, bossScale));
      sfx.play('explosion');
    }

    // A partir de la oleada 8 todos los enemigos se vuelven cada vez más duros
    const lateScale = this.growth(wave);

    // Tipo: el rasgo puede forzarlo; si no, sorteo normal
    let type = overrideType(this.trait);
    if (!type) {
      const roll = Math.random();
      if (wave >= 3 && roll < 0.12) type = 'stalker';
      else if (wave >= 2 && roll < 0.4) type = 'runner';
      else if (wave >= 4 && roll < 0.55) type = 'tank';
      else if (wave >= 6 && roll < 0.7) type = 'healer';
      else type = 'normal';
    }

    const config = applyTrait(this.trait, this.makeConfig(type, wave));
    config.hp = Math.round(config.hp * lateScale);
    config.traitColor = trait && !trait.boss ? trait.color : null;
    this.game.enemies.push(new Enemy(x, y, config));
  }
}
