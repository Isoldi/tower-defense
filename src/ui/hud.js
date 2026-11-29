export class HUD {
  constructor(game) {
    this.game = game;
    this.goldEl = document.getElementById('gold');
    this.waveEl = document.getElementById('wave');
    this.hpEl = document.getElementById('hp');
  }

  update() {
    this.goldEl.textContent = this.game.gold;
    this.waveEl.textContent = this.game.wave;
    this.hpEl.textContent = Math.max(0, Math.round(this.game.tower.hp));

    this.game.refreshUpgradeButtons();  // sincroniza botones siempre
  }
}