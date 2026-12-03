// ---------------------------------------------------------------
// Rasgos de oleada: cada oleada (desde la 2) puede venir con un
// rasgo que cambia a los enemigos. Se anuncia en la pantalla de
// cartas y con una cuenta atrás antes de que empiece.
// ---------------------------------------------------------------

import { bossForWave } from '../entities/boss.js';

export const TRAITS = {
  enjambre: {
    name: 'Enjambre', color: '#7dff4a', minWave: 2,
    desc: 'El doble de enemigos, pero más frágiles. Casi todos rápidos.',
    tip: 'Daño en área: lanzallamas, plasma, minas.',
    count: 1.8, hp: 0.55, typeOverride: { runner: 0.65 },
  },
  veloces: {
    name: 'Frenesí', color: '#ffe14a', minWave: 2,
    desc: 'Los enemigos corren un 45% más.',
    tip: 'Criogénica, murallas y Pulso EMP.',
    speed: 1.45, hp: 0.85,
  },
  blindados: {
    name: 'Blindados', color: '#c9c9c9', minWave: 3,
    desc: 'Un 60% más de vida y resisten el fuego (la mitad de daño).',
    tip: 'Veneno y rayos ignoran el blindaje.',
    hp: 1.6, speed: 0.85, fireMult: 0.5,
  },
  botin: {
    name: 'Convoy de botín', short: 'BOTÍN', color: '#e8a443', minWave: 3,
    desc: 'Cada enemigo da el doble de oro.',
    tip: 'Buen momento para guardar oro con Inversión.',
    reward: 2,
  },
  escarcha: {
    name: 'Criaturas de escarcha', short: 'ESCARCHA', color: '#9fe8ff', minWave: 4,
    desc: 'No se pueden ralentizar, pero el fuego les hace un 60% más.',
    tip: 'La criogénica no les afecta: usa lanzallamas.',
    slowImmune: true, fireMult: 1.6,
  },
  toxicos: {
    name: 'Mutantes tóxicos', short: 'TÓXICOS', color: '#b6ff00', minWave: 4,
    desc: 'Inmunes al veneno.',
    tip: 'La toxina no les hace nada: usa fuego o tesla.',
    poisonImmune: true,
  },
  sombras: {
    name: 'Noche de sombras', short: 'SOMBRAS', color: '#b48cff', minWave: 5,
    desc: 'Muchos acechadores invisibles.',
    tip: 'Reparte torretas para detectarlos o usa el Pulso EMP.',
    typeOverride: { stalker: 0.45 },
  },
  gigantes: {
    name: 'Gigantes', color: '#ff6a2f', minWave: 5,
    desc: 'La mitad de enemigos, pero enormes: 2,5 veces más vida.',
    tip: 'Daño concentrado: láser, ataque orbital.',
    count: 0.5, hp: 2.5, size: 1.35, reward: 2,
  },
  regeneracion: {
    name: 'Regeneración', color: '#ff55aa', minWave: 6,
    desc: 'Los enemigos recuperan un 3% de vida por segundo.',
    tip: 'Mátalos rápido o el veneno se queda corto.',
    regen: 0.03,
  },
  curanderos: {
    name: 'Procesión', color: '#5fffc0', minWave: 6,
    desc: 'Muchos curanderos que sanan al resto.',
    tip: 'Prioriza a los enjambres de ojos.',
    typeOverride: { healer: 0.35 },
  },
  // Oleadas de jefe (cada 5). No salen en el sorteo normal.
  'jefe-matriarca': {
    name: 'Jefe: La Matriarca', color: '#ff8a3d', minWave: 999, boss: 'matriarca', count: 0.6,
    desc: 'Pone crías sin parar y, al bajar a la mitad de vida, revienta y suelta un enjambre.',
    tip: 'Ten daño en área listo para las crías y guarda el EMP para el reventón.',
  },
  'jefe-coloso': {
    name: 'Jefe: El Coloso', color: '#d9d2c0', minWave: 999, boss: 'coloso', count: 0.6,
    desc: 'Lleva placas que absorben el daño y se rehacen si dejas de darle. Embiste contra la torre.',
    tip: 'No dejes de dispararle. Cuando veas la franja roja, el EMP o una muralla lo frenan.',
  },
  'jefe-devorador': {
    name: 'Jefe: El Devorador', color: '#c86bff', minWave: 999, boss: 'devorador', count: 0.6,
    desc: 'Se teletransporta hacia la torre y lanza orbes que apagan tus mini-torretas 5 segundos.',
    tip: 'Reparte las mini-torretas y remátalo con el ataque orbital.',
  },
};

// Elige el rasgo de una oleada. Cada 5 hay jefe; la 1 nunca tiene; si no, 75% de probabilidad.
export function rollTrait(wave, last) {
  const boss = bossForWave(wave);
  if (boss) return 'jefe-' + boss;
  if (wave < 2 || Math.random() > 0.75) return null;
  const pool = Object.keys(TRAITS).filter((k) => TRAITS[k].minWave <= wave && k !== last);
  return pool[Math.floor(Math.random() * pool.length)] || null;
}

// Cambia el tipo de enemigo según el rasgo (si toca)
export function overrideType(traitId) {
  const t = TRAITS[traitId];
  if (!t || !t.typeOverride) return null;
  for (const [type, chance] of Object.entries(t.typeOverride)) {
    if (Math.random() < chance) return type;
  }
  return null;
}

// Aplica el rasgo a la configuración de un enemigo ya creada
export function applyTrait(traitId, config) {
  const t = TRAITS[traitId];
  if (!t) return config;
  if (t.hp) config.hp *= t.hp;
  if (t.speed) config.speed *= t.speed;
  if (t.reward) config.reward = Math.round(config.reward * t.reward);
  if (t.size) config.radius = Math.round(config.radius * t.size);
  config.fireMult = t.fireMult || 1;
  config.slowImmune = !!t.slowImmune;
  config.poisonImmune = !!t.poisonImmune;
  config.regen = t.regen || 0;
  return config;
}
