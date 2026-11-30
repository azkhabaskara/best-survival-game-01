// Lanternfall — tuning constants. Single source of truth for sizes, times,
// costs and balance. Everything here is read by world.js and render.js.
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const WORLD_W = 2560;
export const WORLD_H = 1440;
export const ISLAND_CX = 1280;
export const ISLAND_CY = 720;
export const ISLAND_RX = 1180;
export const ISLAND_RY = 650;
export const SHORE_W = 70;

export const CAMPFIRE_X = 1280;
export const CAMPFIRE_Y = 720;
export const COOK_RADIUS = 130;
export const FIRE_LIGHT_R = 330;

export const DAY_LENGTH = 150;
export const NIGHT_LENGTH = 90;
export const CYCLE_LENGTH = DAY_LENGTH + NIGHT_LENGTH;
export const DUSK_START = 135;
export const DAWN_END = 15;

export const PLAYER_SPEED = 235;
export const PLAYER_RADIUS = 18;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_HUNGER = 100;
export const ATTACK_RANGE = 84;
export const ATTACK_ARC = 1.15;
export const ATTACK_COOLDOWN = 0.38;
export const SWING_TIME = 0.5;
export const GATHER_RANGE = 78;
export const GATHER_TIME = 0.5;

export const HUNGER_DRAIN = 0.3;
export const HUNGER_RUN_MULT = 1.4;
export const HUNGER_NIGHT_MULT = 1.25;
export const HUNGER_RAIN_MULT = 1.1;
export const STARVE_DPS = 2;
export const REGEN_HUNGER_ABOVE = 70;
export const REGEN_RATE = 1;

export const INVENTORY_SLOTS = [
  'wood',
  'stone',
  'berry',
  'mushroom',
  'herb',
  'fish',
  'torch',
  'salve',
];

export const ITEM_NAMES = {
  wood: 'Kayu',
  stone: 'Batu',
  berry: 'Beri',
  mushroom: 'Jamur',
  herb: 'Herba',
  fish: 'Ikan',
  torch: 'Obor',
  salve: 'Salve',
};

export const ITEM_COLORS = {
  wood: '#b07a3f',
  stone: '#9aa0a8',
  berry: '#d6455a',
  mushroom: '#c96a3b',
  herb: '#5da24a',
  fish: '#5aa3c9',
  torch: '#f2a541',
  salve: '#7ec850',
};

export const RECIPES = [
  { id: 'torch', name: 'Obor', cost: { wood: 2 }, desc: 'Cahaya, gloam menghindar' },
  { id: 'wall', name: 'Dinding Kayu', cost: { wood: 3, stone: 2 }, desc: 'Menahan gloam' },
  { id: 'salve', name: 'Salve Herba', cost: { herb: 2 }, desc: 'Pulih 30 health' },
  { id: 'cookFish', name: 'Masak Ikan', cost: { fish: 1 }, needsFire: true, desc: '+35 lapar' },
  { id: 'cookBerry', name: 'Masak Beri', cost: { berry: 1 }, needsFire: true, desc: '+25 lapar' },
];

export const EAT_VALUES = { berry: 12, mushroom: 10, fish: 15 };
export const SALVE_HEAL = 30;
export const COOK_FISH_HUNGER = 35;
export const COOK_BERRY_HUNGER = 25;

export const ENEMIES = {
  gloamling: { hp: 2, speed: 118, dmg: 8, radius: 20, eye: '#ffd94a', score: 1 },
  brute: { hp: 5, speed: 66, dmg: 18, radius: 32, eye: '#ff4a3d', score: 3 },
  boar: { hp: 3, speed: 150, dmg: 8, radius: 24, eye: '#fff3c9', score: 2 },
};

export const TORCH_LIGHT_R = 230;
export const TORCH_AVOID_R = 200;
export const WALL_HP = 30;
export const WALL_W = 72;
export const WALL_H = 22;

export const STORAGE_BEST_KEY = 'lanternfall_best_days';

export const PALETTE = {
  grassA: '#5d8a3c',
  grassB: '#527e35',
  grassC: '#6b9a45',
  sand: '#d9c184',
  sandWet: '#c4a96b',
  waterDeep: '#14425e',
  waterShallow: '#2a6f8f',
  dirt: '#8a6a42',
  woodDark: '#6e4a26',
  woodLight: '#a97c46',
  nightOverlay: 'rgba(8, 14, 44, 0.62)',
  duskTint: 'rgba(255, 110, 50, 0.10)',
  hudWood: '#7a5230',
  hudWoodDark: '#5d3d22',
  hudParchment: '#f0e0b8',
  hudInk: '#2e2118',
};
