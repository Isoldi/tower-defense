// ---------------------------------------------------------------
// Dibujo de los enemigos, vistos desde arriba y mirando hacia
// donde caminan (+x = hacia delante). No son detallados: solo
// buscan dar la impresión de criaturas deformes.
// ---------------------------------------------------------------

const TAU = Math.PI * 2;

function limb(ctx, x0, y0, x1, y1, bend, width, color) {
  // Pata con una articulación: sale del cuerpo, dobla y llega al pie
  const mx = (x0 + x1) / 2 + bend.x;
  const my = (y0 + y1) / 2 + bend.y;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(mx, my);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function claws(ctx, x, y, angle, len, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  for (let i = -1; i <= 1; i++) {
    const a = angle + i * 0.45;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
}

function teeth(ctx, cx, cy, rx, ry, count, color = '#f1e6cf') {
  // Fila de dientes en el borde de una boca elíptica
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
    const ix = cx + Math.cos(a) * rx * 0.55, iy = cy + Math.sin(a) * ry * 0.55;
    const px = -Math.sin(a) * 1.4, py = Math.cos(a) * 1.4;
    ctx.beginPath();
    ctx.moveTo(x + px, y + py);
    ctx.lineTo(x - px, y - py);
    ctx.lineTo(ix, iy);
    ctx.closePath();
    ctx.fill();
  }
}

// ---------- Diablillo: carne rosada, ojos negros enormes, boca de dientes ----------
function drawImp(ctx, r, p) {
  const flesh = '#c98b78', dark = '#5a2a22';
  const step = Math.sin(p) * r * 0.35;

  // Pelo ralo hacia atrás
  ctx.strokeStyle = 'rgba(190, 180, 185, 0.55)';
  ctx.lineWidth = 0.8;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, i * r * 0.22);
    ctx.lineTo(-r * 1.4 - Math.abs(i) * 1.5, i * r * 0.45 + Math.sin(p * 0.5 + i) * 2);
    ctx.stroke();
  }

  // Patas traseras y brazos con garras
  limb(ctx, -r * 0.3, -r * 0.5, -r * 0.6 + step, -r * 1.3, { x: -r * 0.3, y: -r * 0.2 }, r * 0.22, flesh);
  limb(ctx, -r * 0.3, r * 0.5, -r * 0.6 - step, r * 1.3, { x: -r * 0.3, y: r * 0.2 }, r * 0.22, flesh);
  limb(ctx, r * 0.3, -r * 0.6, r * 1.1 - step, -r * 1.25, { x: 0, y: -r * 0.4 }, r * 0.18, flesh);
  limb(ctx, r * 0.3, r * 0.6, r * 1.1 + step, r * 1.25, { x: 0, y: r * 0.4 }, r * 0.18, flesh);
  claws(ctx, r * 1.1 - step, -r * 1.25, 0, r * 0.4, '#f1e6cf');
  claws(ctx, r * 1.1 + step, r * 1.25, 0, r * 0.4, '#f1e6cf');

  // Cuerpo
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.9, 0, 0, TAU);
  ctx.fillStyle = flesh;
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Boca abierta con dientes
  ctx.beginPath();
  ctx.ellipse(r * 0.55, 0, r * 0.35, r * 0.45, 0, 0, TAU);
  ctx.fillStyle = '#3a0c0c';
  ctx.fill();
  teeth(ctx, r * 0.55, 0, r * 0.33, r * 0.43, 9);

  // Ojos negros y brillantes
  [-1, 1].forEach((s) => {
    ctx.beginPath();
    ctx.arc(r * 0.15, s * r * 0.5, r * 0.33, 0, TAU);
    ctx.fillStyle = '#0a0a0a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(r * 0.24, s * r * 0.5 - r * 0.1, r * 0.08, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });
}

// ---------- Rastrero: cuerpo pálido y alargado, patas de araña, cráneo ----------
function drawCrawler(ctx, r, p) {
  const pale = '#cfc6b8', shade = '#6f675c';
  // Cuatro patas largas, alternando el paso
  const legs = [
    { bx: r * 0.6, by: -1, phase: 0 }, { bx: r * 0.6, by: 1, phase: Math.PI },
    { bx: -r * 0.7, by: -1, phase: Math.PI }, { bx: -r * 0.7, by: 1, phase: 0 },
  ];
  legs.forEach((l) => {
    const sw = Math.sin(p * 1.4 + l.phase) * r * 0.6;
    const fx = l.bx + (l.bx > 0 ? r * 0.9 : -r * 0.4) + sw;
    const fy = l.by * r * 1.8;
    limb(ctx, l.bx, l.by * r * 0.3, fx, fy, { x: 0, y: l.by * r * 0.7 }, r * 0.2, pale);
    claws(ctx, fx, fy, l.by * Math.PI / 2 + (l.bx > 0 ? -0.6 * l.by : 0.6 * l.by), r * 0.35, '#e9e2d4');
  });

  // Cola
  ctx.strokeStyle = pale;
  ctx.lineWidth = r * 0.25;
  ctx.beginPath();
  ctx.moveTo(-r * 1.2, 0);
  ctx.quadraticCurveTo(-r * 2, Math.sin(p) * r * 0.8, -r * 2.6, Math.sin(p + 1) * r * 0.4);
  ctx.stroke();

  // Cuerpo con costillas
  ctx.beginPath();
  ctx.ellipse(-r * 0.1, 0, r * 1.3, r * 0.5, 0, 0, TAU);
  ctx.fillStyle = pale;
  ctx.fill();
  ctx.strokeStyle = shade;
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * r * 0.3 - r * 0.1, -r * 0.35);
    ctx.lineTo(i * r * 0.3 - r * 0.1, r * 0.35);
    ctx.stroke();
  }

  // Cráneo con cuencas y dientes
  ctx.beginPath();
  ctx.ellipse(r * 1.35, 0, r * 0.5, r * 0.45, 0, 0, TAU);
  ctx.fillStyle = '#e9e2d4';
  ctx.fill();
  ctx.strokeStyle = shade;
  ctx.stroke();
  ctx.fillStyle = '#111';
  [-1, 1].forEach((s) => {
    ctx.beginPath();
    ctx.arc(r * 1.3, s * r * 0.2, r * 0.12, 0, TAU);
    ctx.fill();
  });
  ctx.fillRect(r * 1.6, -r * 0.18, r * 0.22, r * 0.36);
}

// ---------- Osario: esqueleto con columna de pinchos y cola larga ----------
function drawBoneBeast(ctx, r, p) {
  const bone = '#d9d2c3', ink = '#1b1b1b';
  const step = Math.sin(p) * r * 0.3;

  // Cola de vértebras
  ctx.strokeStyle = bone;
  ctx.lineWidth = r * 0.18;
  ctx.beginPath();
  ctx.moveTo(-r * 0.9, 0);
  ctx.bezierCurveTo(-r * 1.8, Math.sin(p * 0.7) * r, -r * 2.4, -Math.sin(p * 0.7) * r, -r * 3, Math.sin(p * 0.7 + 1) * r * 0.6);
  ctx.stroke();

  // Patas huesudas
  [[-0.5, -1], [-0.5, 1], [0.4, -1], [0.4, 1]].forEach(([bx, s], i) => {
    const sw = (i % 2 ? -step : step);
    limb(ctx, bx * r, s * r * 0.4, bx * r + r * 0.4 + sw, s * r * 1.35, { x: -r * 0.3, y: s * r * 0.3 }, r * 0.17, bone);
    claws(ctx, bx * r + r * 0.4 + sw, s * r * 1.35, 0, r * 0.3, bone);
  });

  // Caja torácica
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.95, r * 0.65, 0, 0, TAU);
  ctx.fillStyle = '#2a2724';
  ctx.fill();
  ctx.strokeStyle = bone;
  ctx.lineWidth = 1.6;
  for (let i = -3; i <= 3; i++) {
    const x = i * r * 0.22;
    const h = Math.sqrt(Math.max(0, 1 - (x / (r * 0.95)) ** 2)) * r * 0.62;
    ctx.beginPath();
    ctx.moveTo(x, -h);
    ctx.quadraticCurveTo(x + r * 0.12, 0, x, h);
    ctx.stroke();
  }
  // Columna
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r * 0.9, 0);
  ctx.lineWidth = r * 0.16;
  ctx.stroke();

  // Pinchos de la espalda
  ctx.fillStyle = ink;
  ctx.strokeStyle = bone;
  ctx.lineWidth = 0.8;
  for (let i = -3; i <= 3; i++) {
    const x = i * r * 0.25;
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(x - r * 0.08, 0);
      ctx.lineTo(x - r * 0.25, s * r * (1 + (3 - Math.abs(i)) * 0.15));
      ctx.lineTo(x + r * 0.08, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }

  // Cráneo colgando delante
  ctx.beginPath();
  ctx.ellipse(r * 1.25, 0, r * 0.42, r * 0.36, 0, 0, TAU);
  ctx.fillStyle = bone;
  ctx.fill();
  ctx.fillStyle = ink;
  [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(r * 1.25, s * r * 0.15, r * 0.1, 0, TAU); ctx.fill(); });
  ctx.fillRect(r * 1.5, -r * 0.15, r * 0.15, r * 0.3);
}

// ---------- Enjambre de ojos: masa negra con muchos ojos y tentáculos ----------
function drawEyeSwarm(ctx, r, p, e) {
  // Halo verde cuando cura
  if (e.healFlash > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.8, 0, TAU);
    ctx.fillStyle = `rgba(125, 255, 74, ${e.healFlash * 0.35})`;
    ctx.fill();
  }

  // Tentáculos ondulantes
  ctx.strokeStyle = '#0d0d0d';
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.3;
    ctx.lineWidth = r * 0.22;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
    const w = Math.sin(p * 1.5 + i) * r * 0.5;
    ctx.quadraticCurveTo(
      Math.cos(a) * r * 1.3 - Math.sin(a) * w, Math.sin(a) * r * 1.3 + Math.cos(a) * w,
      Math.cos(a + 0.3) * r * 1.9, Math.sin(a + 0.3) * r * 1.9,
    );
    ctx.stroke();
  }

  // Masa
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = '#0d0d0d';
  ctx.fill();
  ctx.strokeStyle = 'rgba(125, 255, 74, 0.6)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Ojos pequeños alrededor (sus pupilas miran al frente)
  const eyes = [[0.55, -0.45, 0.2], [-0.3, -0.6, 0.17], [-0.6, 0.15, 0.18], [0.1, 0.65, 0.2], [0.6, 0.4, 0.15], [-0.35, 0.55, 0.13]];
  eyes.forEach(([x, y, s]) => {
    ctx.beginPath();
    ctx.arc(x * r, y * r, s * r, 0, TAU);
    ctx.fillStyle = '#efe8da';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x * r + s * r * 0.35, y * r, s * r * 0.45, 0, TAU);
    ctx.fillStyle = '#0a0a0a';
    ctx.fill();
  });
  // Ojo central grande con pupila rasgada
  ctx.beginPath();
  ctx.arc(r * 0.05, 0, r * 0.38, 0, TAU);
  ctx.fillStyle = '#f5efe2';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(r * 0.15, 0, r * 0.07, r * 0.22, 0, 0, TAU);
  ctx.fillStyle = '#0a0a0a';
  ctx.fill();
}

// ---------- Devorador (jefe): cabeza enorme de boca abierta y brazos largos ----------
function drawMaw(ctx, r, p) {
  const skin = '#b7b1a8', dark = '#3b3631';
  const step = Math.sin(p) * r * 0.25;

  // Brazos largos con garras hacia delante
  [-1, 1].forEach((s, i) => {
    const sw = i ? step : -step;
    limb(ctx, 0, s * r * 0.55, r * 1.3 + sw, s * r * 1.15, { x: -r * 0.2, y: s * r * 0.45 }, r * 0.16, skin);
    claws(ctx, r * 1.3 + sw, s * r * 1.15, -s * 0.3, r * 0.45, '#1a1a1a');
  });
  // Piernas detrás
  [-1, 1].forEach((s, i) => {
    const sw = i ? -step : step;
    limb(ctx, -r * 0.4, s * r * 0.4, -r * 1.1 + sw, s * r * 0.9, { x: 0, y: s * r * 0.3 }, r * 0.17, skin);
  });

  // Torso flaco con costillas
  ctx.beginPath();
  ctx.ellipse(-r * 0.2, 0, r * 0.8, r * 0.6, 0, 0, TAU);
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(-r * 0.2, 0, r * (0.25 + i * 0.1), -0.9, 0.9);
    ctx.stroke();
  }
  // Tripas a la vista
  ctx.beginPath();
  ctx.ellipse(-r * 0.55, 0, r * 0.25, r * 0.2, 0, 0, TAU);
  ctx.fillStyle = '#6e2121';
  ctx.fill();

  // Cabeza: casi todo es boca
  ctx.beginPath();
  ctx.ellipse(r * 0.6, 0, r * 0.62, r * 0.55, 0, 0, TAU);
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const open = 0.85 + Math.sin(p * 2) * 0.08;
  ctx.beginPath();
  ctx.ellipse(r * 0.75, 0, r * 0.45 * open, r * 0.42 * open, 0, 0, TAU);
  ctx.fillStyle = '#2a0606';
  ctx.fill();
  teeth(ctx, r * 0.75, 0, r * 0.43 * open, r * 0.4 * open, 18);
}

// ---------- Acechador: sombra translúcida de garras largas ----------
function drawStalker(ctx, r, p) {
  const body = 'rgba(160, 120, 255, 0.55)', edge = '#b48cff';
  const step = Math.sin(p) * r * 0.3;
  [-1, 1].forEach((s, i) => {
    const sw = i ? step : -step;
    limb(ctx, r * 0.2, s * r * 0.5, r * 1.2 + sw, s * r * 1.2, { x: -r * 0.3, y: s * r * 0.3 }, r * 0.14, body);
    claws(ctx, r * 1.2 + sw, s * r * 1.2, -s * 0.2, r * 0.55, edge);
    limb(ctx, -r * 0.4, s * r * 0.4, -r * 1.2 - sw, s * r * 0.9, { x: 0, y: s * r * 0.3 }, r * 0.14, body);
  });
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.6, 0, 0, TAU);
  ctx.fillStyle = 'rgba(40, 20, 70, 0.75)';
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Ojos que brillan
  [-1, 1].forEach((s) => {
    ctx.beginPath();
    ctx.arc(r * 0.6, s * r * 0.22, r * 0.12, 0, TAU);
    ctx.fillStyle = '#e8d9ff';
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#b48cff';
    ctx.fill();
    ctx.shadowBlur = 0;
  });
}

// ---------- Matriarca: abdomen hinchado lleno de huevos, patas de araña ----------
function drawBroodMother(ctx, r, p) {
  const flesh = '#b5634a', dark = '#3d1a12', sac = '#e8c46a';
  const step = Math.sin(p) * r * 0.2;
  // Seis patas largas
  [-0.35, 0.1, 0.5].forEach((bx, j) => {
    [-1, 1].forEach((s, i) => {
      const sw = (i + j) % 2 ? step : -step;
      limb(ctx, bx * r, s * r * 0.35, bx * r + r * 0.5 + sw, s * r * 1.25, { x: -r * 0.15, y: s * r * 0.4 }, r * 0.09, dark);
    });
  });
  // Abdomen enorme detrás, latiendo
  const pulse = 1 + Math.sin(p * 1.7) * 0.04;
  ctx.beginPath();
  ctx.ellipse(-r * 0.45, 0, r * 0.85 * pulse, r * 0.75 * pulse, 0, 0, TAU);
  ctx.fillStyle = flesh;
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Huevos que se transparentan
  [[-0.7, -0.3], [-0.3, 0.35], [-0.85, 0.25], [-0.25, -0.3], [-0.55, 0.0], [-1.0, -0.05]].forEach(([ex, ey], i) => {
    const g = 0.13 + Math.sin(p * 2 + i) * 0.02;
    ctx.beginPath();
    ctx.arc(ex * r, ey * r, r * g, 0, TAU);
    ctx.fillStyle = sac;
    ctx.globalAlpha = 0.8;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(ex * r - r * 0.03, ey * r - r * 0.03, r * g * 0.35, 0, TAU);
    ctx.fillStyle = '#3d2a10';
    ctx.fill();
  });
  // Cabeza pequeña con pinzas
  ctx.beginPath();
  ctx.ellipse(r * 0.55, 0, r * 0.35, r * 0.3, 0, 0, TAU);
  ctx.fillStyle = '#7a3a2a';
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.stroke();
  [-1, 1].forEach((s) => {
    ctx.beginPath();
    ctx.moveTo(r * 0.8, s * r * 0.12);
    ctx.quadraticCurveTo(r * 1.15, s * r * 0.3, r * 1.1, s * r * 0.02);
    ctx.strokeStyle = '#f1e6cf';
    ctx.lineWidth = r * 0.06;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.62, s * r * 0.12, r * 0.06, 0, TAU);
    ctx.fillStyle = '#ffdd55';
    ctx.fill();
  });
}

// ---------- Coloso: la bestia de hueso, en grande ----------
function drawColossus(ctx, r, p) { drawBoneBeast(ctx, r * 0.72, p); }

// ---------- Devorador: la boca, con brillo morado ----------
function drawDevourer(ctx, r, p) {
  ctx.save();
  ctx.shadowBlur = 22;
  ctx.shadowColor = '#c86bff';
  drawMaw(ctx, r, p);
  ctx.restore();
}

const BOSS_ART = { matriarca: drawBroodMother, coloso: drawColossus, devorador: drawDevourer };

const ART = {
  normal: drawImp,
  runner: drawCrawler,
  tank: drawBoneBeast,
  healer: drawEyeSwarm,
  boss: drawMaw,
  stalker: drawStalker,
};

export function drawEnemyBody(ctx, e) {
  const draw = (e.bossId && BOSS_ART[e.bossId]) || ART[e.type] || drawImp;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.facing || 0);

  // Aura del rasgo de oleada
  if (e.traitColor) {
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 1.9, 0, TAU);
    ctx.strokeStyle = e.traitColor;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  // Sombra
  ctx.beginPath();
  ctx.ellipse(-e.radius * 0.1, e.radius * 0.15, e.radius * 1.3, e.radius * 1.0, 0, 0, TAU);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();

  // Las criaturas pequeñas se dibujan algo más grandes que su radio de choque
  draw(ctx, e.radius * (e.type === 'boss' ? 1.05 : 1.4), e.phase || 0, e);

  ctx.restore();
}
