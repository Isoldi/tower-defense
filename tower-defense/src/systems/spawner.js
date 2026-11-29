import { Enemy } from '../entities/enemy.js';

export class Spawner {
  constructor(game) {
    this.game = game;
    this.timer = 0;
    this.spawnInterval = 1.2;
    this.enemiesPerWave = 5;
    this.spawnedThisWave = 0;
    this.doneSpawning = true; // empieza listo para primera oleada
  }

  update(dt) {
    if (this.doneSpawning) return;

    this.timer -= dt;
    if (this.timer > 0) return;

    this.spawnEnemy();
    this.timer = this.spawnInterval;
    this.spawnedThisWave++;

    if (this.spawnedThisWave >= this.enemiesPerWave) {
      this.doneSpawning = true;
    }
  }

  nextWave() {
    this.game.wave++;
    this.spawnedThisWave = 0;
    this.enemiesPerWave = 5 + this.game.wave * 2;
    this.spawnInterval = Math.max(0.4, 1.2 - this.game.wave * 0.05);
    this.doneSpawning = false;
    this.timer = 0.5;
  }

  spawnEnemy() {
    const { width, height } = this.game;
    const side = Math.floor(Math.random() * 4);
    let x, y;
    const margin = 30;

    if (side === 0) { x = Math.random() * width; y = -margin; }
    else if (side === 1) { x = width + margin; y = Math.random() * height; }
    else if (side === 2) { x = Math.random() * width; y = height + margin; }
    else { x = -margin; y = Math.random() * height; }

    const wave = this.game.wave;
    const config = {
      hp: 20 + wave * 8,
      speed: 40 + wave * 3,
      damage: 5 + Math.floor(wave / 2),
      reward: 10 + wave * 2,
      radius: 12,
      color: wave % 3 === 0 ? '#ff5566' : '#ff9955',
    };

    this.game.enemies.push(new Enemy(x, y, config));
  }
}