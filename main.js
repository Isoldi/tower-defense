import { Game } from './src/game.js';

const canvas = document.getElementById('canvas');
const game = new Game(canvas);
game.start();