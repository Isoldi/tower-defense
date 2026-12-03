// ---------------------------------------------------------------
// Progresión entre partidas: al perder ganas chatarra y en el
// Taller la gastas en mejoras permanentes. Se guarda en el
// navegador (localStorage), así que sigue ahí al recargar.
// ---------------------------------------------------------------
import { sfx } from './audio.js';
import { restartDirect } from '../ui/start.js';

const KEY = 'td-meta';

export const WORKSHOP = [
  {
    id: 'casco', name: 'Casco reforzado', code: 'VIDA', max: 5, costs: [15, 30, 50, 80, 120],
    desc: (l) => `La torre empieza con +${15 * l} de vida.`, step: '+15 de vida por nivel',
    apply: (g, l) => { g.tower.maxHp += 15 * l; g.tower.hp += 15 * l; },
  },
  {
    id: 'reservas', name: 'Reservas de oro', code: 'ORO', max: 5, costs: [15, 30, 50, 80, 120],
    desc: (l) => `Empiezas con +${25 * l} de oro.`, step: '+25 de oro inicial por nivel',
    apply: (g, l) => { g._gold += 25 * l; },
  },
  {
    id: 'municion', name: 'Munición de tungsteno', code: 'DAÑO', max: 5, costs: [20, 40, 65, 100, 150],
    desc: (l) => `La torre hace un ${5 * l}% más de daño.`, step: '+5% de daño por nivel',
    apply: (g, l) => { g.tower.damage *= 1 + 0.05 * l; },
  },
  {
    id: 'aleacion', name: 'Aleación térmica', code: 'FRÍO', max: 3, costs: [25, 50, 90],
    desc: (l) => `La torre se enfría un ${8 * l}% más rápido.`, step: '+8% de enfriamiento por nivel',
    apply: (g, l) => { g.tower.coolMult *= 1 + 0.08 * l; },
  },
  {
    id: 'condensador', name: 'Condensadores de reserva', code: 'RECARGA', max: 3, costs: [30, 60, 100],
    desc: (l) => `Las habilidades (EMP, orbital, sobrecarga) tardan un ${6 * l}% menos en volver a estar listas.`, step: 'Habilidades (1/2/3): -6% de tiempo de espera por nivel',
    apply: (g, l) => { g.abilityCdMult *= 1 - 0.06 * l; },
  },
  {
    id: 'plano-toxina', name: 'Plano de toxina', code: 'PLANO', max: 1, costs: [80],
    desc: () => 'Empiezas con la mini-torreta de veneno desbloqueada.', step: 'Mini-torreta de veneno desde el inicio',
    apply: (g) => { g.unlockedTurrets.add('poison'); },
  },
  {
    id: 'plano-tesla', name: 'Plano de tesla', code: 'PLANO', max: 1, costs: [100],
    desc: () => 'Empiezas con la mini-torreta tesla desbloqueada.', step: 'Mini-torreta tesla desde el inicio',
    apply: (g) => { g.unlockedTurrets.add('lightning'); },
  },
  {
    id: 'selector', name: 'Selector de módulos', code: '4 CARTAS', max: 1, costs: [150],
    desc: () => 'Al terminar cada oleada eliges entre 4 cartas en vez de 3.', step: '4 cartas por oleada',
    apply: (g) => { g.cards.handSize = 4; },
  },
  {
    id: 'mercado', name: 'Mercado negro', code: 'CARTAS', max: 1, costs: [90],
    desc: () => 'Desbloquea 2 cartas nuevas: Contrabando y Reactor experimental.', step: '2 cartas nuevas en el mazo',
    apply: () => {},
  },
  {
    id: 'emergencia', name: 'Generador de emergencia', code: 'ESCUDO', max: 2, costs: [100, 180],
    desc: (l) => `Una vez por oleada, al bajar del 35% de vida: escudo ${l === 1 ? 3 : 5} s y onda que aparta a los enemigos.`,
    step: 'Escudo y onda de choque automáticos al bajar del 35%',
    apply: (g, l) => { g.emergencyLevel = l; },
  },
  {
    id: 'reparacion', name: 'Equipo de reparación', code: 'REPARAR', max: 3, costs: [35, 70, 120],
    desc: (l) => `Al terminar cada oleada la torre recupera un ${10 * l}% de su vida.`,
    step: '+10% de vida al terminar cada oleada',
    apply: (g, l) => { g.waveRepair = 0.1 * l; },
  },
  {
    id: 'chatarrero', name: 'Chatarrero', code: 'CHATARRA', max: 3, costs: [40, 80, 130],
    desc: (l) => `Ganas un ${15 * l}% más de chatarra al terminar.`, step: '+15% de chatarra por nivel',
    apply: () => {},
  },
];

export const meta = {
  scrap: 0,
  levels: {},
  bestWave: 0,
  runs: 0,

  load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || '{}');
      this.scrap = d.scrap || 0;
      this.levels = d.levels || {};
      this.bestWave = d.bestWave || 0;
      this.runs = d.runs || 0;
    } catch (e) { /* sin almacenamiento: se juega sin progresión guardada */ }
    return this;
  },
  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ scrap: this.scrap, levels: this.levels, bestWave: this.bestWave, runs: this.runs }));
    } catch (e) { /* sin almacenamiento */ }
  },
  level(id) { return this.levels[id] || 0; },
  costOf(item) { const l = this.level(item.id); return l < item.max ? item.costs[l] : null; },
  buy(id) {
    const item = WORKSHOP.find((w) => w.id === id);
    const cost = this.costOf(item);
    if (cost === null || this.scrap < cost) return false;
    this.scrap -= cost;
    this.levels[id] = this.level(id) + 1;
    this.dirty = true;   // la partida en curso no lo tiene aplicado
    this.save();
    return true;
  },
};
meta.load();

// Chatarra de una partida: oleada alcanzada, enemigos y jefes
export function scrapFor(game) {
  // Ajustado tras la prueba larga: antes los enemigos daban demasiada y el Taller se completaba en 4-5 partidas
  const base = game.wave * 4 + Math.floor(game.kills / 25) + (game.bossesKilled || 0) * 15;
  return Math.round(base * (1 + 0.15 * meta.level('chatarrero')));
}

// Aplica las mejoras compradas al empezar una partida
export function applyMeta(game) {
  WORKSHOP.forEach((item) => {
    const l = meta.level(item.id);
    if (l > 0) item.apply(game, l);
  });
}

// Se llama al perder: suma la chatarra y guarda el récord
export function endRun(game) {
  const earned = scrapFor(game);
  const record = game.wave > meta.bestWave;
  meta.scrap += earned;
  meta.bestWave = Math.max(meta.bestWave, game.wave);
  meta.runs++;
  meta.save();
  return { earned, record };
}

// ---------------------------------------------------------------
// Pantalla del Taller
// ---------------------------------------------------------------
export class Workshop {
  constructor() {
    this.el = document.getElementById('workshop');
    this.grid = document.getElementById('ws-grid');
    this.scrapEl = document.getElementById('ws-scrap');
    this.grid.addEventListener('click', (e) => {
      const btn = e.target.closest('.ws-item');
      if (!btn) return;
      if (meta.buy(btn.dataset.id)) { sfx.play('upgrade'); this.render(); }
      else sfx.play('denied');
    });
    document.getElementById('ws-close').addEventListener('click', () => restartDirect());
    document.getElementById('ws-back').addEventListener('click', () => this.close());
  }

  open() {
    this.render();
    this.el.classList.remove('hidden');
  }

  close() { this.el.classList.add('hidden'); }

  render() {
    this.scrapEl.textContent = meta.scrap;
    this.grid.innerHTML = WORKSHOP.map((item) => {
      const l = meta.level(item.id);
      const cost = meta.costOf(item);
      const pips = Array.from({ length: item.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('');
      const state = cost === null ? 'maxed' : meta.scrap >= cost ? 'affordable' : 'locked';
      return `
        <button class="ws-item ${state}" data-id="${item.id}" ${cost === null ? 'disabled' : ''}>
          <div class="ws-top"><span class="ws-code">${item.code}</span><span class="ws-pips">${pips}</span></div>
          <div class="ws-name">${item.name}</div>
          <div class="ws-desc">${l > 0 ? item.desc(l) : item.step}</div>
          <div class="ws-cost">${cost === null ? 'COMPLETO' : `${cost} CHATARRA`}</div>
        </button>`;
    }).join('');
  }
}
