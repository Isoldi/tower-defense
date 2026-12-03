// ---------------------------------------------------------------
// Tipos de munición. Se consiguen con una carta ESPECIAL (rara y
// solo una por partida) y cambian cómo dispara la torre principal:
// con cañón y ametralladora cambian la bala; con el láser cambian
// el rayo. Se guarda en tower.ammo.
// ---------------------------------------------------------------
// El juego engancha aquí los efectos visuales (explosiones)
export const ammoHooks = { fx: null };

export const AMMO = {
  rebote: {
    name: 'Munición de rebote', code: 'REBOTE', color: '#7fe8ff',
    desc: 'Cada bala salta hasta 3 veces al enemigo más cercano (-20% daño por salto). El láser lanza arcos a 2 enemigos cercanos.',
  },
  perseguidora: {
    name: 'Munición perseguidora', code: 'PERSIGUE', color: '#ff7fe0',
    desc: 'Cuando una bala mata, persigue al enemigo más cercano hasta 4 veces. El láser salta al siguiente tras cada muerte.',
  },
  perforante: {
    name: 'Munición perforante', code: 'ATRAVIESA', color: '#f4f4ff',
    desc: 'Las balas atraviesan hasta 4 enemigos. El láser se ensancha y pega un 25% más.',
  },
  lava: {
    name: 'Munición de lava', code: 'LAVA', color: '#ff7a1a',
    desc: 'Las balas explotan en lava que quema en área. El láser se vuelve un chorro de lava que prende a todo lo que toca.',
  },
  plasma: {
    name: 'Munición de plasma', code: 'PLASMA', color: '#ff4fd8',
    desc: 'Cada impacto explota en una esfera de plasma. El láser se vuelve un rayo ancho que explota al impactar.',
  },
};

const near = (list, x, y, r, skip) => {
  let best = null, bd = r;
  for (const e of list) {
    if (e.dead || e.hidden || (skip && skip.has(e))) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bd) { best = e; bd = d; }
  }
  return best;
};

// Lo que pasa cuando una bala con munición especial da en un enemigo.
// Devuelve true si la bala sigue viva (rebota, persigue o atraviesa).
export function bulletAfterHit(b, enemy, enemies) {
  b.hitEnemies.add(enemy);
  const a = b.ammo;
  if (a === 'rebote' && b.hops < 3) {
    const n = near(enemies, enemy.x, enemy.y, 170, b.hitEnemies);
    if (n) { b.hops++; b.damage *= 0.8; b.retarget(n); return true; }
  } else if (a === 'perseguidora' && enemy.hp <= 0 && b.hops < 4) {
    const n = near(enemies, enemy.x, enemy.y, 320, b.hitEnemies);
    if (n) { b.hops++; b.damage *= 0.92; b.retarget(n); return true; }
  } else if (a === 'perforante' && b.hops < 4) {
    b.hops++; b.damage *= 0.85;
    b.target = null; b.lost = true; b.dead = false;   // sigue recto y atraviesa
    return true;
  } else if (a === 'lava' || a === 'plasma') {
    const r = a === 'lava' ? 48 : 62;
    enemies.forEach((e) => {
      if (e.dead || e === enemy || Math.hypot(e.x - enemy.x, e.y - enemy.y) > r) return;
      e.hp -= b.damage * (a === 'lava' ? 0.35 : 0.55);
      if (a === 'lava') { e.burnTimer = 4; e.burnDamage = Math.max(e.burnDamage || 0, b.damage * 0.45); }
      if (e.hp <= 0) e.dead = true;
    });
    if (a === 'lava') { enemy.burnTimer = 4; enemy.burnDamage = Math.max(enemy.burnDamage || 0, b.damage * 0.45); }
    if (ammoHooks.fx) ammoHooks.fx(enemy.x, enemy.y, r, a);
  }
  return false;
}

// Extras del láser. `hits` son los enemigos que ya ha cortado el rayo.
// Devuelve arcos para dibujar: [{x1,y1,x2,y2}]
export function laserExtras(tower, hits, enemies, dmg) {
  const a = tower.ammo;
  const arcs = [];
  if (!a || !hits.length) return arcs;
  const skip = new Set(hits);
  const hurt = (e, d) => { e.hp -= d; if (e.hp <= 0) e.dead = true; };
  if (a === 'rebote') {
    hits.slice(0, 2).forEach((h) => {
      const n = near(enemies, h.x, h.y, 150, skip);
      if (n) { skip.add(n); hurt(n, dmg * 0.5); arcs.push({ x1: h.x, y1: h.y, x2: n.x, y2: n.y }); }
    });
  } else if (a === 'perseguidora') {
    let from = hits.find((h) => h.dead);
    for (let i = 0; i < 3 && from; i++) {
      const n = near(enemies, from.x, from.y, 280, skip);
      if (!n) break;
      skip.add(n); hurt(n, dmg * 0.7);
      arcs.push({ x1: from.x, y1: from.y, x2: n.x, y2: n.y });
      from = n.dead ? n : null;
    }
  } else if (a === 'lava') {
    hits.forEach((h) => { h.burnTimer = 3; h.burnDamage = Math.max(h.burnDamage || 0, dmg * 0.4); });
  } else if (a === 'plasma') {
    hits.slice(0, 4).forEach((h) => {
      enemies.forEach((e) => {
        if (e.dead || skip.has(e) || Math.hypot(e.x - h.x, e.y - h.y) > 55) return;
        hurt(e, dmg * 0.35);
      });
      arcs.push({ x1: h.x, y1: h.y, x2: h.x, y2: h.y, boom: true });
    });
  }
  return arcs;
}
