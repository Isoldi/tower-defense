// ---------------------------------------------------------------
// Partículas para los efectos de los elementos: llamas, escarcha,
// veneno y chispas. Todo se dibuja con formas simples en el canvas.
// ---------------------------------------------------------------

const MAX_PARTICLES = 1800;
const TAU = Math.PI * 2;

// Colores de la llama según su edad (0 = recién nacida, 1 = a punto de apagarse)
function flameColor(k) {
  if (k < 0.2) return [255, 245, 190];
  if (k < 0.45) return [255, 190, 70];
  if (k < 0.7) return [255, 100, 30];
  return [170, 40, 20];
}

export class Particles {
  constructor() {
    this.list = [];
  }

  add(p) {
    if (this.list.length >= MAX_PARTICLES) this.list.shift();
    p.age = 0;
    p.maxLife = p.life;
    this.list.push(p);
  }

  // ---------- Emisores ----------
  // Chorro del lanzallamas: cono de llamas desde la boca del arma
  flameJet(x, y, angle, range, amount) {
    for (let i = 0; i < amount; i++) {
      const a = angle + (Math.random() - 0.5) * 0.55;
      const speed = 170 + Math.random() * 90;
      this.add({
        kind: 'flame', x, y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: (range / speed) * (0.75 + Math.random() * 0.35),
        size: 3.5 + Math.random() * 2.5, grow: 22, drag: 0.6,
      });
    }
  }

  // Niebla helada de la criogénica
  frostMist(x, y, angle, range, amount) {
    for (let i = 0; i < amount; i++) {
      const a = angle + (Math.random() - 0.5) * 0.9;
      const speed = 90 + Math.random() * 70;
      this.add({
        kind: 'mist', x, y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: (range / speed) * (0.6 + Math.random() * 0.5),
        size: 3 + Math.random() * 3, grow: 18, drag: 1.2,
      });
    }
  }

  // Esquirlas de hielo que salen en anillo
  iceBurst(x, y, radius) {
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.random() * 0.2;
      const speed = radius * (1.6 + Math.random() * 0.6);
      this.add({
        kind: 'shard', x, y, rot: a,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: 0.45 + Math.random() * 0.15, size: 3 + Math.random() * 2.5, drag: 2.5,
      });
    }
  }

  // Salpicadura del proyectil de toxina
  splash(x, y, color = [125, 255, 74], amount = 16) {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * TAU;
      const speed = 40 + Math.random() * 110;
      this.add({
        kind: 'drop', x, y, color,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: 0.35 + Math.random() * 0.3, size: 1.5 + Math.random() * 2.5, drag: 4,
      });
    }
  }

  // Burbuja que sube y revienta (nubes de veneno, enemigos envenenados)
  bubble(x, y, spread, color = [125, 255, 74]) {
    const a = Math.random() * TAU, d = Math.random() * spread;
    this.add({
      kind: 'bubble', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, color,
      vx: (Math.random() - 0.5) * 8, vy: -8 - Math.random() * 10,
      life: 0.6 + Math.random() * 0.6, size: 2 + Math.random() * 4, drag: 0,
    });
  }

  // Chispas eléctricas
  sparks(x, y, amount, color = [255, 225, 74]) {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * TAU;
      const speed = 80 + Math.random() * 180;
      this.add({
        kind: 'spark', x, y, color,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: 0.15 + Math.random() * 0.2, size: 1.5, drag: 3,
      });
    }
  }

  // Lengüetas de fuego sobre un enemigo que arde
  burn(x, y, r) {
    this.add({
      kind: 'flame', x: x + (Math.random() - 0.5) * r * 1.4, y: y + (Math.random() - 0.5) * r * 1.2,
      vx: (Math.random() - 0.5) * 10, vy: -25 - Math.random() * 20,
      life: 0.35 + Math.random() * 0.25, size: 2 + Math.random() * 2, grow: 4, drag: 0,
    });
  }

  // Cristalitos sobre un enemigo ralentizado
  frost(x, y, r) {
    const a = Math.random() * TAU;
    this.add({
      kind: 'shard', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, rot: a,
      vx: 0, vy: 0, life: 0.5, size: 2 + Math.random() * 1.5, drag: 0,
    });
  }

  // ---------- Bucle ----------
  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      const f = Math.max(0, 1 - (p.drag || 0) * dt);
      p.vx *= f;
      p.vy *= f;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.grow) p.size += p.grow * dt;
    }
    this.list = this.list.filter((p) => p.age < p.maxLife);
  }

  render(ctx) {
    ctx.save();
    // Primero lo que no brilla (humo, gotas, burbujas)...
    for (const p of this.list) {
      const k = p.age / p.maxLife;
      if (p.kind === 'flame' && k > 0.7) {
        ctx.fillStyle = `rgba(45, 40, 38, ${0.35 * (1 - k)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      } else if (p.kind === 'drop') {
        const [r, g, b] = p.color;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${1 - k})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      } else if (p.kind === 'bubble') {
        const [r, g, b] = p.color;
        const s = p.size * (0.6 + k * 0.6);
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.85 * (1 - k)})`;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.18 * (1 - k)})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, TAU); ctx.fill(); ctx.stroke();
      }
    }

    // ...y después lo que brilla, con mezcla aditiva
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.list) {
      const k = p.age / p.maxLife;
      if (p.kind === 'flame' && k <= 0.7) {
        const [r, g, b] = flameColor(k);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.55 * (1 - k)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      } else if (p.kind === 'mist') {
        ctx.fillStyle = `rgba(150, 225, 255, ${0.16 * (1 - k)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      } else if (p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = `rgba(200, 240, 255, ${0.9 * (1 - k)})`;
        ctx.beginPath();
        ctx.moveTo(p.size * 1.6, 0); ctx.lineTo(0, p.size * 0.5);
        ctx.lineTo(-p.size * 0.8, 0); ctx.lineTo(0, -p.size * 0.5);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (p.kind === 'spark') {
        const [r, g, b] = p.color;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${1 - k})`;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
