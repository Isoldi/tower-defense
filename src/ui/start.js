// ---------------------------------------------------------------
// Pantalla de inicio: el juego espera aquí hasta pulsar INICIAR.
// Desde aquí también se entra al Taller y se ven los controles.
// ---------------------------------------------------------------
import { Onboarding } from './onboarding.js';
import { meta, WORKSHOP } from '../systems/meta.js';
import { sfx } from '../systems/audio.js';

const AUTOSTART = 'td-autostart';

const TIPS = [
  'Dos mini-torretas de distinto elemento juntas forman un combo.',
  'Los acechadores solo se ven dentro del alcance de una torreta.',
  'Cierra la grieta dimensional con el ataque orbital: da 60 de oro.',
  'En la zona caliente la torre hace más daño. No te pases del 100%.',
  'Mira el rasgo de la próxima oleada antes de elegir carta.',
  'Guarda el Pulso EMP para la embestida del Coloso.',
  'Las cartas legendarias se pagan con chatarra, no con oro.',
  'Las murallas frenan a los enemigos, pero el jefe las aplasta.',
];

// Para "Reiniciar" y "Nueva partida": recarga y empieza sin pasar por el menú
export function restartDirect() {
  try { sessionStorage.setItem(AUTOSTART, '1'); } catch (e) { /* sin almacenamiento */ }
  location.reload();
}

export class StartScreen {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('start-screen');
    this.controlsEl = document.getElementById('st-controls');
    this.tipIndex = Math.floor(Math.random() * TIPS.length);
    if (game.mobile) {
      // Controles táctiles en lugar de teclas
      this.controlsEl.querySelector('.st-keys').innerHTML = `
        <div><kbd>TOCAR</kbd> un hueco: construir mini-torreta</div>
        <div><kbd>TOCAR</kbd> muralla, mina o pinchos y luego el mapa</div>
        <div><kbd>TOCAR</kbd> una habilidad (EMP, orbital, sobrecarga)</div>
        <div><kbd>TOCAR</kbd> las cajas que caen: power-ups</div>
        <div><kbd>2 DEDOS</kbd> pellizcar para acercar o alejar</div>
        <div><kbd>TOCAR</kbd> una carta para elegirla entre oleadas</div>`;
    }

    document.getElementById('st-play').addEventListener('click', () => this.play());
    document.getElementById('st-workshop').addEventListener('click', () => this.openWorkshop());
    document.getElementById('st-help').addEventListener('click', () => this.toggleControls());
    document.getElementById('st-tutorial').addEventListener('click', () => this.playTutorial());

    window.addEventListener('keydown', (e) => {
      if (this.el.classList.contains('hidden')) return;
      if (!document.getElementById('workshop').classList.contains('hidden')) return;
      const k = e.key.toLowerCase();
      if (e.key === 'Enter') { e.preventDefault(); this.play(); }
      else if (k === 't') this.openWorkshop();
      else if (k === 'c') this.toggleControls();
      else if (k === 'g') this.playTutorial();
    });

    // Al volver del Taller se refrescan los números
    document.getElementById('ws-back').addEventListener('click', () => this.refresh());

    this.game.hud.update();   // que el panel de fondo muestre los valores reales

    let auto = false;
    try { auto = sessionStorage.getItem(AUTOSTART) === '1'; sessionStorage.removeItem(AUTOSTART); } catch (e) { /* nada */ }
    let again = false;
    try { again = sessionStorage.getItem('td-show-tutorial') === '1'; sessionStorage.removeItem('td-show-tutorial'); } catch (e) { /* nada */ }
    if (auto || again) this.begin();
    else this.show();
    // Primera vez: el tutorial sale solo al empezar (o al reiniciar tras comprar en el Taller)
    if (again) this.game.onboarding.start();
  }

  show() {
    this.refresh();
    this.el.classList.remove('hidden');
    this.tipTimer = setInterval(() => this.nextTip(), 6000);
  }

  refresh() {
    const total = WORKSHOP.reduce((s, w) => s + w.max, 0);
    const owned = WORKSHOP.reduce((s, w) => s + meta.level(w.id), 0);
    document.getElementById('st-best').textContent = meta.bestWave || '—';
    document.getElementById('st-runs').textContent = meta.runs;
    document.getElementById('st-scrap').textContent = meta.scrap;
    document.getElementById('st-upgrades').textContent = `${owned}/${total}`;
    document.getElementById('st-tip').textContent = TIPS[this.tipIndex];
  }

  nextTip() {
    this.tipIndex = (this.tipIndex + 1) % TIPS.length;
    const el = document.getElementById('st-tip');
    el.classList.remove('fade');
    void el.offsetWidth;
    el.classList.add('fade');
    el.textContent = TIPS[this.tipIndex];
  }

  toggleControls() {
    this.controlsEl.classList.toggle('hidden');
    document.getElementById('st-help').classList.toggle('active', !this.controlsEl.classList.contains('hidden'));
  }

  openWorkshop() {
    this.game.workshop.open();
  }

  // Empieza la partida y abre el tutorial encima (la partida queda en pausa)
  playTutorial() {
    if (meta.dirty) { try { sessionStorage.setItem('td-show-tutorial', '1'); } catch (e) { /* nada */ } restartDirect(); return; }
    this.el.classList.add('leaving');
    setTimeout(() => { this.begin(); this.game.onboarding.start(); }, 350);
  }

  play() {
    // Si se compró algo en el Taller, hay que recargar para aplicarlo
    if (meta.dirty) { restartDirect(); return; }
    sfx.play('wave');
    this.el.classList.add('leaving');
    setTimeout(() => this.begin(), 350);
  }

  begin() {
    clearInterval(this.tipTimer);
    this.el.classList.add('hidden');
    this.game.lastTime = performance.now();
    this.game.started = true;
    if (!this.tutorialChecked) {
      this.tutorialChecked = true;
      if (!Onboarding.seen()) this.game.onboarding.start();
    }
  }
}
