// AÑADIR/CAMBIAR MEJORAS

export const UPGRADES = {
   evolve: {
    label: '🚀 Evolucionar Arma',
    cost: 1,
    apply: (tower) => { tower.evolveWeapon(); },
    // Solo se puede comprar si no somos ya un láser (nivel 3)
    canApply: (tower) => tower.weaponLevel < 3,
  },
  
  fireRate: {
    label: '⚡ Cadencia +25%',
    cost: 1,
    apply: (tower) => { tower.fireRate *= 1.25; },
  },
  damage: {
    label: '💥 Daño +50%',
    //80
    cost: 1,
    apply: (tower) => { tower.damage *= 1.5; },
  },
  range: {
    label: '🎯 Alcance +20%',
    //80
    cost: 1,
    apply: (tower) => { tower.range *= 1.2; },
    apply: (tower) => {
      tower.range = Math.min(tower.maxRange, tower.range * 1.2);
    },
    // solo disponible si NO está al máximo
    canApply: (tower) => tower.range < tower.maxRange,
  },
  repair: {
    label: '🛠️ Reparar +30 HP',
    //40
    cost: 1,
    apply: (tower) => {
      tower.hp = Math.min(tower.maxHp, tower.hp + 30);
    },
    // solo disponible si NO está al máximo
    canApply: (tower) => tower.hp < tower.maxHp,
  },
};