// ---------------------------------------------------------------
// Cartas legendarias: se compran con CHATARRA durante la partida.
// Aparecen como oferta aparte en la pantalla de cartas (siempre
// tras vencer a un jefe, y a veces en otras oleadas). Comprarla no
// gasta la carta gratis de esa oleada. Cada una, una vez por partida.
// ---------------------------------------------------------------
import { meta } from './meta.js';
import { sfx } from './audio.js';

export const LEGENDARIES = [
  {
    id: 'corazon', name: 'Corazón de reactor', code: 'SIN LÍMITE', cost: 120,
    desc: 'La torre se queda siempre en la zona caliente (+daño) y nunca se bloquea por calor.',
    apply: (g) => { g.tower.reactorHeart = true; },
  },
  {
    id: 'fenix', name: 'Protocolo Fénix', code: 'REVIVIR', cost: 100,
    desc: 'La primera vez que la torre cae, revive con la mitad de la vida y lanza un Pulso EMP.',
    apply: (g) => { g.tower.phoenix = true; },
  },
  {
    id: 'lluvia', name: 'Lluvia de acero', code: 'ORBITAL AUTO', cost: 110,
    desc: 'Cada 8 segundos cae un ataque orbital sobre el enemigo con más vida.',
    apply: (g) => { g.abilities.steelRain = 8; },
  },
  {
    id: 'eco', name: 'Eco temporal', code: 'RECARGA x2', cost: 90,
    desc: 'Las habilidades se recargan el doble de rápido.',
    apply: (g) => { g.abilityCdMult *= 0.5; },
  },
  {
    id: 'midas', name: 'Toque de Midas', code: 'ORO +50%', cost: 80,
    desc: 'Todo el oro que ganas sube un 50% y cobras un 5% más de interés.',
    apply: (g) => { g.goldMult *= 1.5; g.interestRate += 0.05; },
  },
  {
    id: 'red', name: 'Red de combate', code: 'TORRETAS +60%', cost: 100,
    desc: 'Las mini-torretas hacen un 60% más de daño y disparan un 30% más rápido.',
    apply: (g) => { g.turretDamageMult *= 1.6; g.turretRateMult *= 1.3; },
  },
];

export class LegendaryOffer {
  constructor(game) {
    this.game = game;
    this.taken = new Set();
    this.current = null;
    this.el = document.getElementById('card-legend');
    this.el.addEventListener('click', (e) => { if (e.target.closest('.lg-buy')) this.buy(); });
    window.addEventListener('keydown', (e) => {
      if (this.game.choosingCard && e.key.toLowerCase() === 'l' && this.current) { e.preventDefault(); this.buy(); }
    });
  }

  // Decide si esta oleada trae oferta y la dibuja
  roll() {
    const g = this.game;
    const pool = LEGENDARIES.filter((c) => !this.taken.has(c.id));
    const afterBoss = g.wave % 5 === 0;
    this.current = pool.length && (afterBoss || Math.random() < 0.3)
      ? pool[Math.floor(Math.random() * pool.length)] : null;
    this.render();
  }

  render() {
    const c = this.current;
    this.el.classList.toggle('hidden', !c);
    if (!c) return;
    const can = meta.scrap >= c.cost;
    this.el.innerHTML = `
      <div class="lg-tag">OFERTA LEGENDARIA</div>
      <div class="lg-screen"><span>${c.code}</span></div>
      <div class="lg-body">
        <div class="lg-name">${c.name}</div>
        <div class="lg-desc">${c.desc}</div>
      </div>
      <div class="lg-side">
        <div class="lg-cost">${c.cost} <small>CHATARRA</small></div>
        <div class="lg-have">Tienes ${meta.scrap}</div>
        <button class="lg-buy key-btn" ${can ? '' : 'disabled'}>${can ? '<kbd>L</kbd> COMPRAR' : `FALTAN ${c.cost - meta.scrap}`}</button>
      </div>`;
  }

  buy() {
    if (performance.now() < this.game.cards.readyAt) return;
    const c = this.current;
    if (!c || meta.scrap < c.cost) { sfx.play('denied'); return; }
    meta.scrap -= c.cost;
    meta.save();
    c.apply(this.game);
    this.taken.add(c.id);
    this.current = null;
    sfx.play('powerup');
    this.el.classList.add('bought');
    this.el.querySelector('.lg-side').innerHTML = '<div class="lg-done">INSTALADA</div>';
    setTimeout(() => this.el.classList.remove('bought'), 600);
    this.game.cards.renderModules();
  }
}
