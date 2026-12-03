import { UPGRADES } from './upgrades.js';
import { sfx } from './audio.js';
import { TRAITS, rollTrait } from './waves.js';
import { meta } from './meta.js';
import { MAP_EVENTS } from './events.js';
import { LegendaryOffer, LEGENDARIES } from './legendary.js';
import { AMMO } from './ammo.js';

// ---------------------------------------------------------------
// Mazo de cartas roguelite.
// Cada carta: id, rarity, code (texto grande en la pantalla roja),
// name, desc, apply(game), y opcionalmente available(game) y max
// (veces que se puede coger en una partida).
// ---------------------------------------------------------------

const RARITY_WEIGHT = { common: 60, rare: 30, epic: 10, special: 1.8 };
export const RARITY_LABEL = { common: 'COMÚN', rare: 'RARA', epic: 'ÉPICA', special: 'MUNICIÓN' };

// Cartas de munición: rarezas aparte, solo desde la oleada 6 y una por partida
const AMMO_CARDS = Object.entries(AMMO).map(([id, a]) => ({
  id: 'ammo-' + id, rarity: 'special', code: a.code, max: 1,
  name: a.name, desc: a.desc,
  available: (g) => g.wave >= 6 && !g.tower.ammo,
  apply: (g) => { g.tower.ammo = id; },
}));

export const CARDS = [
  // ---------- Comunes ----------
  {
    id: 'calibre', rarity: 'common', code: 'DAÑO +20%',
    name: 'Calibre reforzado', desc: 'Cada disparo hace un 20% más de daño.',
    apply: (g) => { g.tower.damage *= 1.2; },
  },
  {
    id: 'motor', rarity: 'common', code: 'CAD +15%',
    name: 'Motor de recarga', desc: 'La torre dispara un 15% más rápido.',
    apply: (g) => { g.tower.fireRate *= 1.15; },
  },
  {
    id: 'placas', rarity: 'common', code: 'VIDA +25',
    name: 'Placas extra', desc: 'Sube la vida máxima en 25 y repara esos 25 puntos.',
    apply: (g) => { g.tower.maxHp += 25; g.tower.hp += 25; },
  },
  {
    id: 'reparacion', rarity: 'common', code: 'REPARAR 50%',
    name: 'Reparación de emergencia', desc: 'Recupera la mitad de la vida máxima.',
    available: (g) => g.tower.hp < g.tower.maxHp,
    apply: (g) => { g.tower.hp = Math.min(g.tower.maxHp, g.tower.hp + g.tower.maxHp * 0.5); },
  },
  {
    id: 'suministro', rarity: 'common', code: 'ORO +',
    name: 'Caja de suministros', desc: 'Recibes 40 de oro más 10 por cada oleada superada.',
    apply: (g) => { g.gold += 40 + g.wave * 10; },
  },
  {
    id: 'sensores', rarity: 'common', code: 'ALC +12%',
    name: 'Sensores de largo alcance', desc: 'El alcance de la torre sube un 12%.',
    available: (g) => g.tower.range < g.tower.maxRange,
    apply: (g) => { g.tower.range = Math.min(g.tower.maxRange, g.tower.range * 1.12); },
  },
  {
    id: 'disipadores', rarity: 'common', code: 'FRÍO +20%',
    name: 'Disipadores', desc: 'La torre se enfría un 20% más rápido.',
    apply: (g) => { g.tower.coolMult *= 1.2; },
  },

  // ---------- Raras ----------
  {
    id: 'critico', rarity: 'rare', code: 'CRIT +10%', max: 5,
    name: 'Munición perforante', desc: '+10% de probabilidad de golpe crítico (daño doble).',
    apply: (g) => { g.tower.critChance += 0.1; },
  },
  {
    id: 'blindaje', rarity: 'rare', code: 'BLINDAJE', max: 3,
    name: 'Blindaje reactivo', desc: 'Los enemigos hacen un 15% menos de daño a la torre.',
    apply: (g) => { g.tower.armor += 0.15; },
  },
  {
    id: 'vampirismo', rarity: 'rare', code: 'ROBO VIDA', max: 3,
    name: 'Vampirismo', desc: 'Cada enemigo eliminado repara 0,5 puntos de vida de la torre.',
    apply: (g) => { g.lifeSteal += 0.5; },
  },
  {
    id: 'nanobots', rarity: 'rare', code: 'REGEN +1/s',
    name: 'Nanobots', desc: 'La torre se repara 1 punto de vida por segundo.',
    apply: (g) => { g.tower.regen += 1; },
  },
  {
    id: 'inversion', rarity: 'rare', code: 'INTERÉS 10%', max: 3,
    name: 'Inversión', desc: 'Al terminar cada oleada ganas un 10% del oro que tengas guardado.',
    apply: (g) => { g.interestRate += 0.1; },
  },
  {
    id: 'recompensas', rarity: 'rare', code: 'BOTÍN +25%',
    name: 'Contrato de recompensas', desc: 'Cada enemigo eliminado da un 25% más de oro.',
    apply: (g) => { g.goldMult += 0.25; },
  },
  {
    id: 'interferencia', rarity: 'rare', code: 'LENTO 15%', max: 3,
    name: 'Campo de interferencia', desc: 'Los enemigos dentro del alcance se mueven un 15% más lento.',
    apply: (g) => { g.tower.slowAura += 0.15; },
  },
  {
    id: 'proveedor', rarity: 'rare', code: 'TIENDA -20%', max: 2,
    name: 'Proveedor de confianza', desc: 'Las mejoras de la tienda cuestan un 20% menos.',
    apply: (g) => { g.shopDiscount *= 0.8; },
  },
  {
    id: 'refrigerante', rarity: 'rare', code: 'CALOR -20%', max: 3,
    name: 'Refrigerante líquido', desc: 'Cada disparo calienta la torre un 20% menos.',
    apply: (g) => { g.tower.heatMult *= 0.8; },
  },

  // ---------- Épicas ----------
  {
    id: 'repulsor', rarity: 'epic', code: 'ONDA', max: 1,
    name: 'Onda repulsora', desc: 'Cada 8 s, si hay enemigos pegados a la torre, una onda los empuja lejos y los aturde 1 s.',
    apply: (g) => { g.repulsor = true; },
  },
  {
    id: 'nucleo', rarity: 'epic', code: 'ZONA +25%', max: 2,
    name: 'Núcleo al rojo', desc: 'En la zona caliente (más de 70° de calor) la torre hace un 25% más de daño extra.',
    apply: (g) => { g.tower.hotBonus += 0.25; },
  },
  {
    id: 'multidisparo', rarity: 'epic', code: '+1 PROYECTIL', max: 2,
    name: 'Cañón múltiple', desc: 'Dispara un proyectil extra por disparo (no afecta al láser).',
    apply: (g) => { g.tower.multishot += 1; },
  },
  {
    id: 'sobrecarga', rarity: 'epic', code: 'SOBRECARGA', max: 2,
    name: 'Sobrecarga del reactor', desc: '+50% de daño y +25% de cadencia, pero -20 de vida máxima.',
    available: (g) => g.tower.maxHp > 40,
    apply: (g) => {
      g.tower.damage *= 1.5;
      g.tower.fireRate *= 1.25;
      g.tower.maxHp -= 20;
      g.tower.hp = Math.min(g.tower.hp, g.tower.maxHp);
    },
  },
  // ---------- Del Mercado negro (se desbloquean en el Taller) ----------
  {
    id: 'contrabando', rarity: 'rare', code: 'ORO +120', max: 2,
    name: 'Contrabando', desc: 'Recibes 120 de oro y la tienda es un 10% más barata.',
    available: () => meta.level('mercado') > 0,
    apply: (g) => { g.gold += 120; g.shopDiscount *= 0.9; },
  },
  {
    id: 'reactor', rarity: 'epic', code: 'REACTOR', max: 1,
    name: 'Reactor experimental', desc: 'Cada disparo calienta un 40% menos y la torre hace un 15% más de daño.',
    available: () => meta.level('mercado') > 0,
    apply: (g) => { g.tower.heatMult *= 0.6; g.tower.damage *= 1.15; },
  },

  // ---------- Mini-torretas y construcción ----------
  {
    id: 'plano-toxina', rarity: 'rare', code: 'PLANO', max: 1,
    name: 'Plano: Toxina', desc: 'Desbloquea la mini-torreta de veneno, que lanza nubes tóxicas.',
    available: (g) => !g.unlockedTurrets.has('poison'),
    apply: (g) => { g.unlockedTurrets.add('poison'); },
  },
  {
    id: 'plano-tesla', rarity: 'rare', code: 'PLANO', max: 1,
    name: 'Plano: Tesla', desc: 'Desbloquea la mini-torreta eléctrica, con rayos en cadena.',
    available: (g) => !g.unlockedTurrets.has('lightning'),
    apply: (g) => { g.unlockedTurrets.add('lightning'); },
  },
  {
    id: 'torretas-dano', rarity: 'common', code: 'TORR +20%',
    name: 'Munición de torreta', desc: 'Las mini-torretas hacen un 20% más de daño.',
    apply: (g) => { g.turretDamageMult *= 1.2; },
  },
  {
    id: 'ingenieria', rarity: 'rare', code: 'TORR CAD +20%',
    name: 'Ingeniería', desc: 'Las mini-torretas atacan un 20% más rápido.',
    apply: (g) => { g.turretRateMult *= 1.2; },
  },
  {
    id: 'hormigon', rarity: 'common', code: 'MURO +50%', max: 3,
    name: 'Hormigón armado', desc: 'Las murallas aguantan un 50% más, también las ya construidas.',
    apply: (g) => {
      g.wallHpMult += 0.5;
      g.build.walls().forEach((w) => { w.maxHp *= 1.5; w.hp *= 1.5; });
    },
  },
  {
    id: 'explosivos', rarity: 'common', code: 'MINAS +50%', max: 3,
    name: 'Explosivos militares', desc: 'Las minas que coloques hacen un 50% más de daño.',
    apply: (g) => { g.mineDamageMult += 0.5; },
  },
  {
    id: 'condensadores', rarity: 'rare', code: 'RECARGA -20%', max: 3,
    name: 'Condensadores', desc: 'Las habilidades (EMP, orbital, sobrecarga) se recargan un 20% más rápido.',
    apply: (g) => { g.abilityCdMult *= 0.8; },
  },
  {
    id: 'cableado', rarity: 'epic', code: 'COMBO +50%', max: 2,
    name: 'Cableado reforzado', desc: 'Los efectos de combo entre torretas son un 50% más fuertes.',
    apply: (g) => { g.comboMult += 0.5; },
  },
  ...AMMO_CARDS,
];

// ---------------------------------------------------------------
// Gestor: elige 3 cartas, muestra la pantalla y aplica la elegida.
// ---------------------------------------------------------------
export class CardManager {
  constructor(game) {
    this.game = game;
    this.taken = {};          // id -> veces cogida
    this.offered = [];
    this.readyAt = 0;
    this.handSize = 3;        // el Selector de módulos del Taller lo sube a 4
    this.legend = new LegendaryOffer(game);
    this.overlay = document.getElementById('card-screen');
    this.row = document.getElementById('card-row');
    this.titleEl = document.getElementById('card-title');
    this.infoEl = document.getElementById('card-info');
    this.modulesEl = document.getElementById('modules-list');

    window.addEventListener('keydown', (e) => {
      if (!this.game.choosingCard) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= this.offered.length) {
        e.preventDefault();   // que la tecla no active además una habilidad
        this.pick(n - 1);
      }
    });
  }

  isAvailable(card) {
    if (card.max && (this.taken[card.id] || 0) >= card.max) return false;
    if (card.available && !card.available(this.game)) return false;
    return true;
  }

  draw(count = 3) {
    const pool = CARDS.filter((c) => this.isAvailable(c));
    const hand = [];
    while (hand.length < count && pool.length) {
      // primero se sortea la rareza y luego una carta de esa rareza
      const rarities = [...new Set(pool.map((c) => c.rarity))];
      const total = rarities.reduce((s, r) => s + RARITY_WEIGHT[r], 0);
      let roll = Math.random() * total;
      let rarity = rarities[0];
      for (const r of rarities) {
        roll -= RARITY_WEIGHT[r];
        if (roll <= 0) { rarity = r; break; }
      }
      const options = pool.filter((c) => c.rarity === rarity);
      const card = options[Math.floor(Math.random() * options.length)];
      hand.push(card);
      pool.splice(pool.indexOf(card), 1);
      // como mucho una carta de munición por mano
      if (card.rarity === 'special') for (let k = pool.length - 1; k >= 0; k--) if (pool[k].rarity === 'special') pool.splice(k, 1);
    }
    return hand;
  }

  offer(interestGained = 0) {
    document.getElementById('wave-banner').classList.add('hidden');
    const g = this.game;
    g.choosingCard = true;
    this.offered = this.draw(this.handSize);
    this.legend.roll();

    this.titleEl.textContent = `OLEADA ${g.wave} SUPERADA`;
    const hint = document.querySelector('.card-hint');
    if (hint) hint.textContent = this.offered.length > 3 ? 'Haz clic en una carta o pulsa 1, 2, 3 o 4' : 'Haz clic en una carta o pulsa 1, 2 o 3';

    // Se decide ya el rasgo de la siguiente oleada para que puedas prepararte
    g.spawner.plannedTrait = rollTrait(g.wave + 1, g.spawner.trait);
    const nt = TRAITS[g.spawner.plannedTrait];
    const ne = MAP_EVENTS[g.eventManager.plan(g.wave + 1, !!(nt && nt.boss))];
    const nextEl = document.getElementById('card-next');
    nextEl.style.setProperty('--c', nt ? nt.color : '#8d8d94');
    nextEl.innerHTML = nt
      ? `<span class="cn-label">PRÓXIMA OLEADA ${g.wave + 1}</span><b>${nt.name.toUpperCase()}</b><span>${nt.desc}</span><em>» ${nt.tip}</em>`
      : `<span class="cn-label">PRÓXIMA OLEADA ${g.wave + 1}</span><b>ESTÁNDAR</b><span>Sin rasgos especiales.</span>`;
    if (ne) {
      nextEl.innerHTML += `<div class="cn-event" style="--e:${ne.color}"><span class="cn-label">+ EVENTO</span><b>${ne.name.toUpperCase()}</b><span>${ne.desc}</span><em>» ${ne.tip}</em></div>`;
    }
    this.infoEl.textContent = interestGained > 0
      ? `Interés cobrado: +${interestGained} oro · Elige un módulo`
      : 'Elige un módulo para tu torre';

    this.readyAt = performance.now() + 1000;
    this.row.classList.add('locked');
    setTimeout(() => this.row.classList.remove('locked'), 1000);
    this.row.innerHTML = '';
    this.offered.forEach((card, i) => {
      const el = document.createElement('button');
      el.className = `card rarity-${card.rarity}`;
      el.style.animationDelay = `${i * 0.08}s`;
      const count = this.taken[card.id] || 0;
      const stack = card.max ? `${count}/${card.max}` : (count ? `x${count}` : '');
      el.innerHTML = `
        <div class="card-top">
          <span class="card-rarity">${RARITY_LABEL[card.rarity]}</span>
          <span class="card-stack">${stack}</span>
        </div>
        <div class="card-screen"><span>${card.code}</span></div>
        <div class="card-name">${card.name}</div>
        <div class="card-desc">${card.desc}</div>
        <div class="card-key"><span class="key-cap">${i + 1}</span> INSTALAR</div>
      `;
      el.addEventListener('click', () => this.pick(i));
      this.row.appendChild(el);
    });

    this.overlay.classList.remove('hidden');
    sfx.play('cardsOpen');
  }

  pick(index) {
    const card = this.offered[index];
    if (!card || !this.game.choosingCard) return;
    if (performance.now() < this.readyAt) return;   // clics sin efecto justo al salir las cartas
    card.apply(this.game);
    sfx.play('cardPick');
    this.taken[card.id] = (this.taken[card.id] || 0) + 1;
    this.renderModules();

    this.offered = [];
    this.overlay.classList.add('hidden');
    this.game.choosingCard = false;
    this.game.spawner.nextWave();
    this.game.hud.update();
  }

  renderModules() {
    const items = Object.entries(this.taken).map(([id, n]) => {
      const card = CARDS.find((c) => c.id === id);
      return `<li class="rarity-${card.rarity}"><span>${card.name}</span>${n > 1 ? `<b>x${n}</b>` : ''}</li>`;
    });
    LEGENDARIES.filter((c) => this.legend.taken.has(c.id)).forEach((c) => {
      items.unshift(`<li class="rarity-legendary"><span>★ ${c.name}</span></li>`);
    });
    this.modulesEl.innerHTML = items.join('');
    this.modulesEl.parentElement.classList.toggle('hidden', items.length === 0);
  }
}
