// Lanternfall — world state and rules. No drawing here: step() advances the
// simulation one fixed 1/60s tick, render.js draws the state.
import {
  WORLD_W, WORLD_H, ISLAND_CX, ISLAND_CY, ISLAND_RX, ISLAND_RY,
  CAMPFIRE_X, CAMPFIRE_Y, COOK_RADIUS, DAY_LENGTH, NIGHT_LENGTH,
  CYCLE_LENGTH, DUSK_START, DAWN_END, PLAYER_SPEED, PLAYER_RADIUS,
  PLAYER_MAX_HP, PLAYER_MAX_HUNGER, ATTACK_RANGE, ATTACK_ARC,
  ATTACK_COOLDOWN, SWING_TIME, GATHER_RANGE, GATHER_TIME,
  HUNGER_DRAIN, HUNGER_RUN_MULT, HUNGER_NIGHT_MULT, HUNGER_RAIN_MULT,
  STARVE_DPS, REGEN_HUNGER_ABOVE, REGEN_RATE, INVENTORY_SLOTS,
  ITEM_NAMES, RECIPES, EAT_VALUES, SALVE_HEAL, COOK_FISH_HUNGER,
  COOK_BERRY_HUNGER, ENEMIES, TORCH_AVOID_R, WALL_HP, WALL_W, WALL_H,
  STORAGE_BEST_KEY,
} from './config.js';
import { createRandom } from './random.js';

const NODE_YIELD = { tree: 'wood', rock: 'stone', berry: 'berry', mushroom: 'mushroom', herb: 'herb', fish: 'fish' };
const NODE_HITS = { tree: 3, rock: 3, berry: 3, mushroom: 1, herb: 1, fish: 3 };
const NODE_LABEL = { tree: 'Pohon', rock: 'Batu', berry: 'Semak Beri', mushroom: 'Jamur', herb: 'Herba', fish: 'Ikan' };

export function createWorld(seed) {
  const rng = createRandom(seed);
  const world = {
    seed,
    rng,
    time: 20,
    day: 1,
    screen: 'title',
    craftOpen: false,
    selected: 0,
    bestDays: 0,
    causeOfDeath: '',
    kills: 0,
    gathered: { wood: 0, stone: 0, berry: 0, mushroom: 0, herb: 0, fish: 0 },
    player: {
      x: ISLAND_CX, y: ISLAND_CY + 120, hp: PLAYER_MAX_HP, hunger: PLAYER_MAX_HUNGER,
      facing: -Math.PI / 2, swingT: 0, swingCd: 0, gatherT: 0, gatherTarget: null,
      hurtT: 0, eatT: 0, moving: false, walkPhase: 0,
    },
    inventory: { wood: 0, stone: 0, berry: 0, mushroom: 0, herb: 0, fish: 0, torch: 0, salve: 0 },
    nodes: [],
    structures: [],
    enemies: [],
    particles: [],
    floaters: [],
    weather: { rain: false, rainT: 0, fog: 0, leafT: 0 },
    campfire: { x: CAMPFIRE_X, y: CAMPFIRE_Y, flicker: 0 },
    nightSpawned: false,
    boarDay: 0,
    shake: 0,
    events: [],
    elapsed: 0,
    over: false,
  };
  try {
    world.bestDays = Number(localStorage.getItem(STORAGE_BEST_KEY) || 0) || 0;
  } catch (e) {
    world.bestDays = 0;
  }
  scatterNodes(world);
  spawnBoars(world, 2);
  return world;
}

function onIsland(x, y) {
  const dx = (x - ISLAND_CX) / ISLAND_RX;
  const dy = (y - ISLAND_CY) / ISLAND_RY;
  return dx * dx + dy * dy < 0.92;
}

function randomIslandPoint(rng, margin) {
  for (let i = 0; i < 40; i++) {
    const a = rng.next() * Math.PI * 2;
    const r = Math.sqrt(rng.next());
    const x = ISLAND_CX + Math.cos(a) * ISLAND_RX * r * (1 - margin);
    const y = ISLAND_CY + Math.sin(a) * ISLAND_RY * r * (1 - margin);
    if (onIsland(x, y)) return { x, y };
  }
  return { x: ISLAND_CX, y: ISLAND_CY };
}

function scatterNodes(world) {
  const rng = world.rng;
  const plan = [
    ['tree', 34], ['rock', 18], ['berry', 14],
    ['mushroom', 12], ['herb', 12], ['fish', 6],
  ];
  for (const [kind, count] of plan) {
    for (let i = 0; i < count; i++) {
      let p;
      if (kind === 'fish') {
        // Fish spots sit in the shallows just off the shore.
        const a = rng.next() * Math.PI * 2;
        p = {
          x: ISLAND_CX + Math.cos(a) * ISLAND_RX * 1.02,
          y: ISLAND_CY + Math.sin(a) * ISLAND_RY * 1.02,
        };
      } else {
        p = randomIslandPoint(rng, 0.12);
      }
      const dx = p.x - CAMPFIRE_X;
      const dy = p.y - CAMPFIRE_Y;
      if (Math.hypot(dx, dy) < 110) continue;
      world.nodes.push({
        kind, x: p.x, y: p.y, hp: NODE_HITS[kind], maxHp: NODE_HITS[kind],
        variant: rng.int(0, 2), sway: rng.next() * Math.PI * 2, empty: false,
      });
    }
  }
}

function spawnBoars(world, count) {
  for (let i = 0; i < count; i++) {
    const p = randomIslandPoint(world.rng, 0.2);
    world.enemies.push(makeEnemy(world, 'boar', p.x, p.y));
  }
  world.boarDay = world.day;
}

function makeEnemy(world, kind, x, y) {
  const spec = ENEMIES[kind];
  return {
    kind, x, y, hp: spec.hp, maxHp: spec.hp, speed: spec.speed, dmg: spec.dmg,
    radius: spec.radius, state: 'wander', stateT: world.rng.range(1, 3),
    atkCd: 0, hitT: 0, angle: world.rng.next() * Math.PI * 2,
    wanderA: world.rng.next() * Math.PI * 2, dying: false, dieT: 0,
  };
}

export function lightLevel(world) {
  const t = world.time;
  if (t < DAWN_END) return 0.25 + 0.75 * (t / DAWN_END);
  if (t < DUSK_START) return 1;
  if (t < DAY_LENGTH) return 1 - (t - DUSK_START) / (DAY_LENGTH - DUSK_START);
  return 0;
}

export function isNight(world) {
  return world.time >= DAY_LENGTH;
}

export function nearCampfire(world) {
  const dx = world.player.x - CAMPFIRE_X;
  const dy = world.player.y - CAMPFIRE_Y;
  return Math.hypot(dx, dy) < COOK_RADIUS;
}

function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, life: 1.4, maxLife: 1.4, color: color || '#ffe9a8' });
}

function burst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = world.rng.next() * Math.PI * 2;
    const s = (speed || 90) * (0.4 + world.rng.next() * 0.8);
    world.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
      life: 0.9 + world.rng.next() * 0.7, maxLife: 1.6,
      color, size: 2 + world.rng.next() * 3, kind: 'dot',
    });
  }
}

function smoke(world, x, y, count) {
  for (let i = 0; i < count; i++) {
    world.particles.push({
      x: x + world.rng.range(-14, 14), y: y + world.rng.range(-14, 14),
      vx: world.rng.range(-12, 12), vy: -20 - world.rng.next() * 30,
      life: 0.8 + world.rng.next() * 0.7, maxLife: 1.5,
      color: '#1c2036', size: 8 + world.rng.next() * 10, kind: 'smoke',
    });
  }
}

// --- staging helpers (used by shots.js; all go through real world rules) ---
export function setClock(world, time, day) {
  world.time = time;
  world.day = day;
  world.nightSpawned = isNight(world);
}

export function giveItem(world, item, n) {
  world.inventory[item] = (world.inventory[item] || 0) + n;
}

export function setVitals(world, hp, hunger) {
  world.player.hp = hp;
  world.player.hunger = hunger;
}

export function placeStructure(world, kind, x, y) {
  if (kind === 'torch') {
    world.structures.push({ kind, x, y, hp: 999 });
  } else {
    world.structures.push({ kind, x, y, hp: WALL_HP, angle: 0 });
  }
}

export function spawnEnemy(world, kind, x, y) {
  const e = makeEnemy(world, kind, x, y);
  world.enemies.push(e);
  return e;
}

export function setWeather(world, rain, fog) {
  world.weather.rain = rain;
  world.weather.fog = fog;
}

// --- player actions (real rules, used by live play and by the autopilot) ---

export function nearestNode(world, maxDist) {
  return nearestNodeKind(world, null, maxDist);
}

export function nearestNodeKind(world, kinds, maxDist) {
  const p = world.player;
  let best = null;
  let bestD = maxDist;
  for (const n of world.nodes) {
    if (n.empty) continue;
    if (kinds && !kinds.includes(n.kind)) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

export function spawnSmoke(world, x, y, count) {
  smoke(world, x, y, count);
}

function tryGather(world) {
  const p = world.player;
  if (p.gatherT > 0 || p.swingT > 0) return;
  const node = nearestNode(world, GATHER_RANGE);
  if (!node) return;
  p.gatherTarget = node;
  p.gatherT = GATHER_TIME;
  p.swingT = SWING_TIME;
  p.facing = Math.atan2(node.y - p.y, node.x - p.x);
  world.events.push({ type: 'chop', x: node.x, y: node.y, kind: node.kind });
}

function finishGather(world) {
  const p = world.player;
  const node = p.gatherTarget;
  p.gatherTarget = null;
  if (!node || node.empty) return;
  node.hp -= 1;
  const item = NODE_YIELD[node.kind];
  giveItem(world, item, 1);
  world.gathered[item] = (world.gathered[item] || 0) + 1;
  addFloater(world, node.x, node.y - 24, `+1 ${ITEM_NAMES[item]}`, '#ffe9a8');
  burst(world, node.x, node.y, node.kind === 'tree' ? '#a97c46' : node.kind === 'rock' ? '#9aa0a8' : '#d6455a', 8, 80);
  world.events.push({ type: 'pickup', x: node.x, y: node.y });
  if (node.hp <= 0) {
    node.empty = true;
    node.hp = 0;
    if (node.kind === 'tree' || node.kind === 'rock') {
      burst(world, node.x, node.y, '#6e4a26', 16, 120);
    }
  }
}

export function canAfford(world, cost) {
  for (const k of Object.keys(cost)) {
    if ((world.inventory[k] || 0) < cost[k]) return false;
  }
  return true;
}

export function craft(world, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return false;
  if (!canAfford(world, recipe.cost)) {
    addFloater(world, world.player.x, world.player.y - 30, 'Kurang bahan!', '#ff8a7a');
    return false;
  }
  if (recipe.needsFire && !nearCampfire(world)) {
    addFloater(world, world.player.x, world.player.y - 30, 'Harus dekat api unggun!', '#ff8a7a');
    return false;
  }
  for (const k of Object.keys(recipe.cost)) {
    world.inventory[k] -= recipe.cost[k];
  }
  const p = world.player;
  if (recipe.id === 'torch') {
    const a = p.facing;
    placeStructure(world, 'torch', p.x + Math.cos(a) * 46, p.y + Math.sin(a) * 46);
    addFloater(world, p.x, p.y - 30, 'Obor dipasang!', '#ffd94a');
  } else if (recipe.id === 'wall') {
    const a = p.facing;
    const wx = p.x + Math.cos(a) * 56;
    const wy = p.y + Math.sin(a) * 56;
    world.structures.push({ kind: 'wall', x: wx, y: wy, hp: WALL_HP, angle: a + Math.PI / 2 });
    addFloater(world, p.x, p.y - 30, 'Dinding dibangun!', '#ffd94a');
  } else if (recipe.id === 'salve') {
    giveItem(world, 'salve', 1);
    addFloater(world, p.x, p.y - 30, '+1 Salve', '#7ec850');
  } else if (recipe.id === 'cookFish') {
    p.hunger = Math.min(PLAYER_MAX_HUNGER, p.hunger + COOK_FISH_HUNGER);
    p.eatT = 1.2;
    addFloater(world, p.x, p.y - 30, `+${COOK_FISH_HUNGER} Lapar`, '#ffb36b');
    world.events.push({ type: 'cook', x: p.x, y: p.y });
  } else if (recipe.id === 'cookBerry') {
    p.hunger = Math.min(PLAYER_MAX_HUNGER, p.hunger + COOK_BERRY_HUNGER);
    p.eatT = 1.2;
    addFloater(world, p.x, p.y - 30, `+${COOK_BERRY_HUNGER} Lapar`, '#ffb36b');
    world.events.push({ type: 'cook', x: p.x, y: p.y });
  }
  world.events.push({ type: 'craft', x: p.x, y: p.y });
  return true;
}

export function useSelected(world) {
  const p = world.player;
  const item = INVENTORY_SLOTS[world.selected];
  if (item === 'berry' || item === 'mushroom' || item === 'fish') {
    if ((world.inventory[item] || 0) <= 0) return false;
    world.inventory[item] -= 1;
    p.hunger = Math.min(PLAYER_MAX_HUNGER, p.hunger + EAT_VALUES[item]);
    p.hp = Math.min(PLAYER_MAX_HP, p.hp + 2);
    p.eatT = 0.9;
    addFloater(world, p.x, p.y - 30, `+${EAT_VALUES[item]} Lapar`, '#ffb36b');
    world.events.push({ type: 'eat', x: p.x, y: p.y });
    return true;
  }
  if (item === 'salve') {
    if ((world.inventory.salve || 0) <= 0) return false;
    world.inventory.salve -= 1;
    p.hp = Math.min(PLAYER_MAX_HP, p.hp + SALVE_HEAL);
    addFloater(world, p.x, p.y - 30, `+${SALVE_HEAL} Health`, '#7ec850');
    world.events.push({ type: 'eat', x: p.x, y: p.y });
    return true;
  }
  return false;
}

function tryAttack(world) {
  const p = world.player;
  if (p.swingCd > 0 || p.swingT > 0) return;
  p.swingT = SWING_TIME;
  p.swingCd = ATTACK_COOLDOWN;
  world.events.push({ type: 'swing', x: p.x, y: p.y });
  // Hit the first enemy inside range + arc.
  let hitAny = false;
  for (const e of world.enemies) {
    if (e.dying) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > ATTACK_RANGE + e.radius) continue;
    let ang = Math.atan2(dy, dx) - p.facing;
    while (ang > Math.PI) ang -= Math.PI * 2;
    while (ang < -Math.PI) ang += Math.PI * 2;
    if (Math.abs(ang) > ATTACK_ARC) continue;
    e.hp -= 1;
    e.hitT = 0.18;
    const kb = 160;
    e.x += (dx / (d || 1)) * kb * 0.12;
    e.y += (dy / (d || 1)) * kb * 0.12;
    burst(world, e.x, e.y, '#ffffff', 6, 110);
    world.events.push({ type: 'hit', x: e.x, y: e.y });
    hitAny = true;
    if (e.hp <= 0) killEnemy(world, e);
  }
  if (!hitAny) {
    // A swing can also chop a node in front of the player.
    const node = nearestNode(world, ATTACK_RANGE);
    if (node) {
      p.gatherTarget = node;
      p.gatherT = GATHER_TIME * 0.6;
      world.events.push({ type: 'chop', x: node.x, y: node.y, kind: node.kind });
    }
  }
}

function killEnemy(world, e) {
  e.dying = true;
  e.dieT = 0.7;
  world.kills += 1;
  smoke(world, e.x, e.y, 14);
  addFloater(world, e.x, e.y - 26, e.kind === 'boar' ? 'Thornboar tumbang!' : 'Gloam hilang!', '#c9d6ff');
  if (e.kind !== 'boar' && world.rng.chance(0.35)) {
    giveItem(world, 'herb', 1);
    addFloater(world, e.x, e.y - 46, '+1 Herba', '#7ec850');
  }
  world.events.push({ type: 'kill', x: e.x, y: e.y });
}

function hurtPlayer(world, dmg, sx, sy) {
  const p = world.player;
  if (p.hurtT > 0 || world.screen !== 'play') return;
  p.hp -= dmg;
  p.hurtT = 0.6;
  world.shake = Math.max(world.shake, 7);
  burst(world, p.x, p.y, '#ff5a4a', 10, 130);
  world.events.push({ type: 'hurt', x: p.x, y: p.y });
  if (p.hp <= 0) {
    p.hp = 0;
    gameOver(world, dmg >= 18 ? 'Diserang gloam brute' : 'Diserang di kegelapan');
  }
}

function gameOver(world, cause) {
  world.screen = 'over';
  world.over = true;
  world.causeOfDeath = cause;
  if (world.day > world.bestDays) {
    world.bestDays = world.day;
    try {
      localStorage.setItem(STORAGE_BEST_KEY, String(world.bestDays));
    } catch (e) {
      /* storage unavailable */
    }
  }
  world.events.push({ type: 'over', x: world.player.x, y: world.player.y });
}

function spawnNightWave(world) {
  const count = 2 + world.day;
  for (let i = 0; i < count; i++) {
    const a = world.rng.next() * Math.PI * 2;
    const x = ISLAND_CX + Math.cos(a) * ISLAND_RX * 0.95;
    const y = ISLAND_CY + Math.sin(a) * ISLAND_RY * 0.95;
    spawnEnemy(world, 'gloamling', x, y);
  }
  if (world.day >= 2) {
    for (let i = 0; i < world.day - 1; i++) {
      const a = world.rng.next() * Math.PI * 2;
      spawnEnemy(world, 'brute',
        ISLAND_CX + Math.cos(a) * ISLAND_RX * 0.9,
        ISLAND_CY + Math.sin(a) * ISLAND_RY * 0.9);
    }
  }
  world.nightSpawned = true;
  world.events.push({ type: 'night', x: world.player.x, y: world.player.y });
}

function advanceDay(world) {
  world.day += 1;
  world.time = 0;
  world.nightSpawned = false;
  // Nodes regrow at dawn.
  for (const n of world.nodes) {
    if (n.empty) {
      n.empty = false;
      n.hp = n.maxHp;
    }
  }
  if (world.boarDay !== world.day && world.enemies.filter((e) => e.kind === 'boar' && !e.dying).length < 3) {
    spawnBoars(world, 1);
  }
  world.events.push({ type: 'day', x: world.player.x, y: world.player.y, day: world.day });
}

// --- main step ---

export function step(world, dt, input, mouseWorld) {
  world.elapsed += dt;
  world.campfire.flicker = (world.campfire.flicker + dt * 7) % (Math.PI * 2);
  updateParticles(world, dt);
  updateFloaters(world, dt);
  updateWeather(world, dt);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 26);
  const p = world.player;
  if (p.swingT > 0) p.swingT -= dt;
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.eatT > 0) p.eatT -= dt;
  if (p.gatherT > 0) {
    p.gatherT -= dt;
    if (p.gatherT <= 0) finishGather(world);
  }
  if (world.screen !== 'play') return;

  // Clock.
  world.time += dt;
  if (world.time >= CYCLE_LENGTH) advanceDay(world);
  if (isNight(world) && !world.nightSpawned) spawnNightWave(world);

  // Aim at the mouse.
  p.facing = Math.atan2(mouseWorld.y - p.y, mouseWorld.x - p.x);

  // Move.
  const ax = input.axis();
  p.moving = ax.x !== 0 || ax.y !== 0;
  if (p.moving) {
    p.walkPhase += dt * 11;
    p.x += ax.x * PLAYER_SPEED * dt;
    p.y += ax.y * PLAYER_SPEED * dt;
  }
  // Stay on the island.
  const dxC = p.x - ISLAND_CX;
  const dyC = p.y - ISLAND_CY;
  const ex = dxC / ISLAND_RX;
  const ey = dyC / ISLAND_RY;
  const e2 = ex * ex + ey * ey;
  if (e2 > 0.98) {
    const s = Math.sqrt(0.98 / e2);
    p.x = ISLAND_CX + dxC * s;
    p.y = ISLAND_CY + dyC * s;
  }
  // Walls block the player.
  for (const s of world.structures) {
    if (s.kind !== 'wall') continue;
    pushOutOfWall(p, s);
  }

  // Hunger / health.
  let drain = HUNGER_DRAIN;
  if (p.moving) drain *= HUNGER_RUN_MULT;
  if (isNight(world)) drain *= HUNGER_NIGHT_MULT;
  if (world.weather.rain) drain *= HUNGER_RAIN_MULT;
  p.hunger -= drain * dt;
  if (p.hunger <= 0) {
    p.hunger = 0;
    p.hp -= STARVE_DPS * dt;
    if (p.hp <= 0) {
      p.hp = 0;
      gameOver(world, 'Kelaparan di pulau');
    }
  } else if (p.hunger > REGEN_HUNGER_ABOVE && p.hp < PLAYER_MAX_HP && p.hurtT <= 0) {
    p.hp = Math.min(PLAYER_MAX_HP, p.hp + REGEN_RATE * dt);
  }

  // Actions.
  if (input.attackPressed()) tryAttack(world);
  if (input.gatherPressed()) tryGather(world);
  if (input.usePressed()) useSelected(world);
  if (world.craftOpen) {
    // While the craft menu is open, number keys pick recipes.
    const recipeIdx = input.recipePressed();
    if (recipeIdx >= 0 && recipeIdx < RECIPES.length) craft(world, RECIPES[recipeIdx].id);
  } else {
    const sel = input.numberPressed();
    if (sel >= 0 && sel < INVENTORY_SLOTS.length) world.selected = sel;
  }

  updateEnemies(world, dt);
  input.endFrame();
}

function pushOutOfWall(ent, wall) {
  const cos = Math.cos(wall.angle);
  const sin = Math.sin(wall.angle);
  const dx = ent.x - wall.x;
  const dy = ent.y - wall.y;
  const along = dx * cos + dy * sin;
  const perp = -dx * sin + dy * cos;
  const hw = WALL_W / 2 + (ent.radius || PLAYER_RADIUS);
  const hh = WALL_H / 2 + (ent.radius || PLAYER_RADIUS);
  if (Math.abs(along) < hw && Math.abs(perp) < hh) {
    const push = hh - Math.abs(perp);
    const sign = perp >= 0 ? 1 : -1;
    ent.x += -sin * sign * push;
    ent.y += cos * sign * push;
    return true;
  }
  return false;
}

function updateEnemies(world, dt) {
  const p = world.player;
  for (const e of world.enemies) {
    if (e.dying) {
      e.dieT -= dt;
      if (e.dieT <= 0) {
        e.gone = true;
      }
      continue;
    }
    if (e.hitT > 0) e.hitT -= dt;
    if (e.atkCd > 0) e.atkCd -= dt;
    e.stateT -= dt;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;

    if (e.kind === 'boar') {
      updateBoar(world, e, dt, dist, nx, ny);
    } else {
      updateGloam(world, e, dt, dist, nx, ny);
    }

    // Contact attack on the player.
    if (dist < e.radius + PLAYER_RADIUS + 6 && e.atkCd <= 0) {
      e.atkCd = 1.4;
      hurtPlayer(world, e.dmg, e.x, e.y);
    }
  }
  world.enemies = world.enemies.filter((e) => !e.gone);
}

function updateBoar(world, e, dt, dist, nx, ny) {
  if (e.state === 'charge') {
    if (e.stateT > 0) {
      e.x += nx * 265 * dt;
      e.y += ny * 265 * dt;
      e.angle = Math.atan2(ny, nx);
      if (dist < 30) e.stateT = 0;
    } else {
      // Charge spent: the boar recovers before it can charge again.
      e.state = 'recover';
      e.stateT = 3;
    }
  } else if (e.state === 'recover') {
    if (e.stateT <= 0) e.state = 'wander';
    e.x += Math.cos(e.wanderA) * e.speed * 0.3 * dt;
    e.y += Math.sin(e.wanderA) * e.speed * 0.3 * dt;
  } else if (dist < 190 && !isNight(world) && e.stateT <= 0) {
    e.state = 'charge';
    e.stateT = 1.4;
    world.events.push({ type: 'boarCharge', x: e.x, y: e.y });
  } else {
    if (e.stateT <= 0) {
      e.state = 'wander';
      e.stateT = world.rng.range(2, 5);
      e.wanderA = world.rng.next() * Math.PI * 2;
    }
    e.x += Math.cos(e.wanderA) * e.speed * 0.35 * dt;
    e.y += Math.sin(e.wanderA) * e.speed * 0.35 * dt;
    e.angle = e.wanderA;
  }
  clampToIsland(e);
}

function updateGloam(world, e, dt, dist, nx, ny) {
  const p = world.player;
  // Torches repel gloamlings unless the player is very close.
  let mx = nx;
  let my = ny;
  if (dist > 70) {
    for (const s of world.structures) {
      if (s.kind !== 'torch') continue;
      const tdx = e.x - s.x;
      const tdy = e.y - s.y;
      const td = Math.hypot(tdx, tdy);
      if (td < TORCH_AVOID_R && td > 1) {
        mx = tdx / td;
        my = tdy / td;
        break;
      }
    }
    // Campfire light also repels.
    const fdx = e.x - CAMPFIRE_X;
    const fdy = e.y - CAMPFIRE_Y;
    const fd = Math.hypot(fdx, fdy);
    if (fd < 300 && fd > 1 && dist > 120) {
      mx = fdx / fd;
      my = fdy / fd;
    }
  }
  // Walls in the way get attacked instead of walked through.
  let blocked = false;
  for (const s of world.structures) {
    if (s.kind !== 'wall') continue;
    if (Math.hypot(e.x - s.x, e.y - s.y) < 70) {
      blocked = true;
      if (e.atkCd <= 0) {
        e.atkCd = 1.0;
        s.hp -= e.kind === 'brute' ? 12 : 5;
        burst(world, s.x, s.y, '#a97c46', 5, 70);
        world.events.push({ type: 'wallHit', x: s.x, y: s.y });
        if (s.hp <= 0) {
          world.structures = world.structures.filter((w) => w !== s);
          burst(world, s.x, s.y, '#6e4a26', 18, 130);
          addFloater(world, s.x, s.y - 20, 'Dinding roboh!', '#ff8a7a');
        }
      }
      break;
    }
  }
  if (!blocked) {
    e.x += mx * e.speed * dt;
    e.y += my * e.speed * dt;
    for (const s of world.structures) {
      if (s.kind === 'wall') pushOutOfWall(e, s);
    }
  }
  e.angle = Math.atan2(my, mx);
  clampToIsland(e);
}

function clampToIsland(ent) {
  const dx = ent.x - ISLAND_CX;
  const dy = ent.y - ISLAND_CY;
  const ex = dx / ISLAND_RX;
  const ey = dy / ISLAND_RY;
  const e2 = ex * ex + ey * ey;
  if (e2 > 0.98) {
    const s = Math.sqrt(0.98 / e2);
    ent.x = ISLAND_CX + dx * s;
    ent.y = ISLAND_CY + dy * s;
  }
}

function updateParticles(world, dt) {
  for (const pt of world.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.kind === 'smoke' ? -12 * dt : 60 * dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
  // Campfire embers.
  if (world.rng.chance(dt * 14)) {
    world.particles.push({
      x: CAMPFIRE_X + world.rng.range(-14, 14), y: CAMPFIRE_Y - 6,
      vx: world.rng.range(-8, 8), vy: -34 - world.rng.next() * 30,
      life: 0.9 + world.rng.next() * 0.6, maxLife: 1.5,
      color: world.rng.chance(0.5) ? '#ffb347' : '#ff7a3d', size: 2 + world.rng.next() * 2, kind: 'ember',
    });
  }
}

function updateFloaters(world, dt) {
  for (const f of world.floaters) {
    f.life -= dt;
    f.y -= 26 * dt;
  }
  world.floaters = world.floaters.filter((f) => f.life > 0);
}

function updateWeather(world, dt) {
  const w = world.weather;
  w.rainT -= dt;
  if (w.rainT <= 0) {
    w.rain = !w.rain && world.rng.chance(0.22);
    if (w.rain) {
      w.rainT = world.rng.range(20, 45);
    } else {
      w.rainT = world.rng.range(30, 80);
    }
  }
  // Dawn fog fades in near sunrise.
  const dawnness = world.time < DAWN_END ? 1 - world.time / DAWN_END : 0;
  w.fog = Math.max(w.fog * 0.98, dawnness * 0.55);
  w.leafT -= dt;
  if (w.leafT <= 0) {
    w.leafT = 0.4;
    world.particles.push({
      x: world.player.x + world.rng.range(-500, 500),
      y: world.player.y + world.rng.range(-300, 300),
      vx: 24 + world.rng.next() * 20, vy: 12 + world.rng.next() * 14,
      life: 2.5, maxLife: 2.5,
      color: world.rng.chance(0.5) ? '#c9a24a' : '#7fae56', size: 3, kind: 'leaf',
    });
  }
}
