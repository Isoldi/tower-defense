export const UPGRADES = {
  evolve: {
    label: 'ARMA',
    cost: 1200,   // cañón -> ametralladora; la siguiente evolución (láser) cuesta más (ver apply)
    apply: (tower) => { tower.evolveWeapon(); UPGRADES.evolve.cost = 2500; },
    canApply: (tower) => tower.weaponLevel < 3,
  },
  fireRate: {
    label: 'CADENCIA',
    cost: 30,
    level: 0,
    apply: (tower) => { tower.fireRate *= 1.15; },
  },
  damage: {
    label: 'DAÑO',
    cost: 40,
    level: 0,
    apply: (tower) => { tower.damage *= 1.25; },
  },
  range: {
    label: 'ALCANCE',
    cost: 35,
    level: 0,
    apply: (tower) => {
      tower.range = Math.min(tower.maxRange, tower.range * 1.2);
    },
    canApply: (tower) => tower.range < tower.maxRange,
  },
  maxHp: {
    label: 'VIDA MÁX',
    cost: 45,
    level: 0,
    apply: (tower) => { tower.maxHp += 30; tower.hp += 30; },
  },
  repair: {
    label: 'REPARAR',
    cost: 25,
    level: 0,
    apply: (tower) => {
      tower.hp = Math.min(tower.maxHp, tower.hp + 30);
    },
    canApply: (tower) => tower.hp < tower.maxHp,
  }
};
