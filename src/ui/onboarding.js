// ---------------------------------------------------------------
// Tutorial guiado: enfoca cada parte de la interfaz con un foco de
// luz y una placa de explicación. El juego queda en pausa mientras
// dura. Sale solo la primera vez; se repite desde la pantalla de
// inicio (botón TUTORIAL o tecla G).
// ---------------------------------------------------------------
const KEY = 'td-onboarded';

const el = (id) => document.getElementById(id);
const rectOf = (node, pad = 8) => {
  if (!node) return null;
  const r = node.getBoundingClientRect();
  const c = el('game-container').getBoundingClientRect();
  const s = (window.__tdStageScale || 1);
  return { x: (r.left - c.left) / s - pad, y: (r.top - c.top) / s - pad, w: r.width / s + pad * 2, h: r.height / s + pad * 2 };
};

export class Onboarding {
  constructor(game) {
    this.game = game;
    this.i = 0;
    this.active = false;
    this.root = document.createElement('div');
    this.root.id = 'tutorial';
    this.root.className = 'hidden';
    this.root.innerHTML = `
      <div class="tu-spot"></div>
      <div class="tu-card metal-panel">
        <div class="tu-top"><span class="tu-step"></span><span class="tu-skip">SALTAR ✕</span></div>
        <h3 class="tu-title stencil"></h3>
        <p class="tu-text"></p>
        <div class="tu-keys"></div>
        <div class="tu-nav">
          <button class="key-btn tu-prev">‹ ATRÁS</button>
          <button class="key-btn tu-next enter">SIGUIENTE ›</button>
        </div>
      </div>`;
    el('game-container').appendChild(this.root);
    this.spot = this.root.querySelector('.tu-spot');
    this.card = this.root.querySelector('.tu-card');
    this.root.querySelector('.tu-next').addEventListener('click', () => this.next());
    this.root.querySelector('.tu-prev').addEventListener('click', () => this.go(this.i - 1));
    this.root.querySelector('.tu-skip').addEventListener('click', () => this.finish());
    // Mientras está abierto, el teclado solo maneja el tutorial
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.key === 'Enter' || e.key === 'ArrowRight') this.next();
      else if (e.key === 'ArrowLeft') this.go(this.i - 1);
      else if (e.key === 'Escape') this.finish();
    }, true);
    window.addEventListener('resize', () => { if (this.active) this.show(); });
  }

  static seen() {
    try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }

  steps() {
    const g = this.game;
    const m = !!g.mobile;   // en celular los textos hablan de tocar, no de teclas
    const tower = () => {
      const p = g.worldToScreen(g.tower.x, g.tower.y);
      return { x: p.x - 70, y: p.y - 70, w: 140, h: 140 };
    };
    const socket = () => {
      const s = g.build.sockets[0];
      const p = g.worldToScreen(s.x, s.y);
      return { x: p.x - 24, y: p.y - 24, w: 48, h: 48 };
    };
    const ring = () => {
      const p = g.worldToScreen(g.tower.x, g.tower.y);
      const r = 150 * g.zoom;
      return { x: p.x - r, y: p.y - r, w: r * 2, h: r * 2, round: true };
    };
    return [
      { title: 'Bienvenido, operador', target: tower,
        text: 'Esta es tu torre. Dispara sola al enemigo más cercano. Si su vida llega a 0, pierdes. Tu trabajo es mejorarla y rodearla de defensas entre oleada y oleada.',
        keys: [] },
      { title: 'El panel de estado', target: () => rectOf(el('hud')),
        text: 'Aquí ves tu ORO, la OLEADA, la VIDA de la torre y los enemigos eliminados. RASGO y EVENTO te avisan de lo especial que trae la oleada actual.',
        keys: ['H · minimizar paneles'],
        mtext: ' Con el botón – de cada panel los minimizas para ver mejor el mapa.' },
      { title: 'Mejoras de la torre', target: () => rectOf(el('upgrades-panel'), 6),
        text: 'Con oro compras mejoras: CADENCIA, DAÑO, ALCANCE, VIDA MÁX y REPARAR. ARMA evoluciona el cañón a ametralladora y luego a láser, pero es cara: ahorra para ella.',
        keys: [] },
      { title: 'Mini-torretas', target: socket,
        text: 'Los ocho huecos que rodean la torre admiten mini-torretas de fuego, hielo, veneno o rayo. ' + (m ? 'Toca un hueco para construir.' : 'Haz clic en un hueco para construir.') + ' Dos torretas vecinas de distinto elemento forman un combo con efectos nuevos.',
        keys: ['CLIC en un hueco'] },
      { title: 'Muros, minas y pinchos', target: () => rectOf(el('build-tools'), 6),
        text: 'Elige una herramienta y ' + (m ? 'toca' : 'haz clic en') + ' el mapa para colocarla. La muralla frena a los enemigos, la mina explota en área al pisarla y los pinchos dañan y frenan.',
        keys: ['Q · muralla', 'W · mina', 'E · pinchos', 'ESC · cancelar'] },
      { title: 'El calor de la torre', target: ring,
        text: 'El arco alrededor de la torre es su temperatura. En la zona caliente (a partir del 70%) hace más daño, pero al llegar al 100% se bloquea hasta enfriarse. Las cartas de refrigeración ayudan.',
        keys: [] },
      { title: 'Habilidades activas', target: () => rectOf(el('ability-bar'), 6),
        text: 'Tres armas que se recargan con el tiempo. EMP congela a los cercanos, el ataque orbital se apunta ' + (m ? 'tocando el mapa' : 'con el ratón') + ' y la sobrecarga multiplica tu cadencia unos segundos.',
        keys: ['1 · EMP', '2 · orbital', '3 · sobrecarga'] },
      { title: 'Cartas entre oleadas', target: null,
        text: 'Al terminar cada oleada eliges un módulo entre varias cartas. También verás qué rasgo o evento trae la próxima oleada, para que te prepares. A veces cae una carta legendaria que se paga con chatarra.',
        keys: ['1 · 2 · 3 · elegir', 'L · carta legendaria'] },
      { title: 'Cajas del cielo', target: null,
        text: 'Durante la oleada caen cajas con paracaídas. ' + (m ? 'Tócalas' : 'Haz clic en ellas') + ' antes de que se pierdan: dan oro doble, escudo, disparo rápido y más.',
        keys: ['CLIC en la caja'] },
      { title: 'Controles de la partida', target: () => rectOf(el('controls-panel'), 6),
        text: m
          ? 'Arriba a la derecha cambias la velocidad (hasta x4), pausas, silencias y activas los destellos suaves si te molestan las luces. Con el botón Zoom, o pellizcando con dos dedos, ves más mapa.'
          : 'Cambia la velocidad (hasta x4), pausa con ESPACIO, silencia con M y activa los destellos suaves si te molestan las luces. El zoom se cambia con la rueda del ratón o con + y –.',
        keys: ['ESPACIO · pausa', 'M · sonido', 'Rueda · zoom'] },
      { title: 'Cuando caigas', target: null,
        text: 'Al perder ganas chatarra según lo lejos que llegues. En el TALLER la gastas en mejoras permanentes para las próximas partidas. Si el borde de la pantalla se pone rojo, la torre está perdiendo vida muy rápido: reacciona.',
        keys: ['T · taller (en el inicio)'] },
    ];
  }

  start() {
    this.list = this.steps();
    this.active = true;
    this.game.tutorial = true;
    this.root.classList.remove('hidden');
    this.go(0);
  }

  go(n) {
    if (n < 0) return;
    if (n >= this.list.length) { this.finish(); return; }
    this.i = n;
    this.show();
  }

  next() { this.go(this.i + 1); }

  show() {
    const s = this.list[this.i];
    const last = this.i === this.list.length - 1;
    this.root.querySelector('.tu-step').textContent = `PASO ${this.i + 1} DE ${this.list.length}`;
    this.root.querySelector('.tu-title').textContent = s.title;
    this.root.querySelector('.tu-text').textContent = s.text + (this.game.mobile && s.mtext ? s.mtext : '');
    this.root.querySelector('.tu-keys').innerHTML = s.keys.map((k) => `<kbd>${k}</kbd>`).join('');
    this.root.querySelector('.tu-prev').disabled = this.i === 0;
    this.root.querySelector('.tu-next').textContent = last ? 'EMPEZAR ›' : 'SIGUIENTE ›';
    const c = el('game-container');
    const W = c.clientWidth, H = c.clientHeight;
    const r = s.target ? s.target() : null;
    // Foco de luz: un hueco en la capa oscura alrededor del objetivo
    if (r) {
      Object.assign(this.spot.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', borderRadius: r.round ? '50%' : '10px', display: 'block' });
    } else {
      Object.assign(this.spot.style, { left: W / 2 + 'px', top: H / 2 + 'px', width: '0px', height: '0px', display: 'block', borderRadius: '10px' });
    }
    // La placa se coloca en el lado con más sitio
    const cw = this.card.offsetWidth || 380;
    let x = (W - cw) / 2, y = (H - this.card.offsetHeight) / 2;
    if (r) {
      const below = H - (r.y + r.h), above = r.y, right = W - (r.x + r.w), left = r.x;
      const ch = this.card.offsetHeight || 220;
      if (right >= cw + 24 && right >= left) { x = r.x + r.w + 18; y = Math.min(H - ch - 20, Math.max(20, r.y + r.h / 2 - ch / 2)); }
      else if (left >= cw + 24) { x = r.x - cw - 18; y = Math.min(H - ch - 20, Math.max(20, r.y + r.h / 2 - ch / 2)); }
      else if (below >= above) { y = Math.min(H - ch - 20, r.y + r.h + 18); x = Math.min(W - cw - 20, Math.max(20, r.x + r.w / 2 - cw / 2)); }
      else { y = Math.max(20, r.y - ch - 18); x = Math.min(W - cw - 20, Math.max(20, r.x + r.w / 2 - cw / 2)); }
    }
    this.card.style.left = Math.round(x) + 'px';
    this.card.style.top = Math.round(y) + 'px';
  }

  finish() {
    this.active = false;
    this.game.tutorial = false;
    this.root.classList.add('hidden');
    try { localStorage.setItem(KEY, '1'); } catch (e) { /* sin almacenamiento */ }
  }
}
