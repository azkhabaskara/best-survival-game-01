// Lanternfall — deterministic screenshot staging. Each shot builds a real
// world state through the world's own rules (autopilot gathers, crafts and
// fights with the same step() the player uses), then lets the renderer draw
// it. No compositing, no edits: every pixel comes from render.js.
import {
  VIEW_W, VIEW_H, CAMPFIRE_X, CAMPFIRE_Y, GATHER_RANGE, CYCLE_LENGTH,
} from './config.js';
import {
  createWorld, step, isNight, nearestNode, nearestNodeKind, craft,
  canAfford, giveItem, setClock, setVitals, placeStructure, spawnEnemy,
  setWeather, useSelected, spawnSmoke,
} from './world.js';

export const SHOT_NAMES = ['night', 'day', 'dusk', 'dawn'];

const STEP = 1 / 60;

function screenToWorld(renderer, sx, sy) {
  const cam = renderer.camera;
  return { x: cam.x - VIEW_W / 2 + sx, y: cam.y - VIEW_H / 2 + sy };
}

function worldToScreen(renderer, wx, wy) {
  const cam = renderer.camera;
  return { x: wx - (cam.x - VIEW_W / 2), y: wy - (cam.y - VIEW_H / 2) };
}

function aimAt(renderer, input, wx, wy) {
  const s = worldToScreen(renderer, wx, wy);
  input.mouse.x = s.x;
  input.mouse.y = s.y;
}

// One autopilot tick: decide movement + actions, then step the world.
// The autopilot fights, flees when hurt, eats when hungry, and gathers with
// a priority (stone first when low, then wood, then anything) — the same
// decisions a careful player would make.
function autopilotTick(world, input, renderer) {
  const p = world.player;
  const script = { moveX: 0, moveY: 0, attack: false, gather: false };
  let aim = { x: p.x, y: p.y - 100 };

  // Eat / heal when it matters.
  if (p.hp < 55 && (world.inventory.salve || 0) > 0) {
    world.selected = 7;
    useSelected(world);
  } else if (p.hunger < 45 && ((world.inventory.berry || 0) > 0 || (world.inventory.fish || 0) > 0)) {
    world.selected = (world.inventory.fish || 0) > 0 ? 5 : 2;
    useSelected(world);
  }

  // Nearest live enemy, for fighting and fleeing.
  let nearestEnemy = null;
  let nearestD = 1e9;
  for (const e of world.enemies) {
    if (e.dying) continue;
    const ed = Math.hypot(e.x - p.x, e.y - p.y);
    if (ed < nearestD) {
      nearestD = ed;
      nearestEnemy = e;
    }
  }

  if (nearestEnemy && nearestD < 110) {
    // Fight what's on top of us.
    aim = { x: nearestEnemy.x, y: nearestEnemy.y };
    script.attack = true;
  } else if (p.hp < 40 && nearestEnemy && nearestD < 180) {
    // Hurt and hunted: run away from the threat, toward the campfire.
    const dx = p.x - nearestEnemy.x;
    const dy = p.y - nearestEnemy.y;
    const d = Math.hypot(dx, dy) || 1;
    script.moveX = dx / d;
    script.moveY = dy / d;
    aim = { x: nearestEnemy.x, y: nearestEnemy.y };
  } else if (isNight(world)) {
    // Night: fall back to the campfire and fight what comes close.
    const dx = CAMPFIRE_X - p.x;
    const dy = CAMPFIRE_Y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 90) {
      script.moveX = dx / d;
      script.moveY = dy / d;
    }
    if (nearestEnemy) {
      aim = { x: nearestEnemy.x, y: nearestEnemy.y };
      if (nearestD < 110) script.attack = true;
    }
  } else {
    // Day: gather with a priority, then craft, then keep gathering.
    const needWood = (world.inventory.wood || 0) < 10;
    const needStone = (world.inventory.stone || 0) < 6;
    if (!needWood && !needStone && world.structures.length < 4) {
      if (canAfford(world, { wood: 2 }) && world.structures.filter((s) => s.kind === 'torch').length < 2) {
        craft(world, 'torch');
      } else if (canAfford(world, { wood: 3, stone: 2 }) && world.structures.filter((s) => s.kind === 'wall').length < 2) {
        craft(world, 'wall');
      }
    }
    let node = null;
    if (needStone) node = nearestNodeKind(world, ['rock'], 700);
    if (!node && needWood) node = nearestNodeKind(world, ['tree'], 700);
    if (!node && !stocked(world)) node = nearestNode(world, 700);
    if (node) {
      const dx = node.x - p.x;
      const dy = node.y - p.y;
      const d = Math.hypot(dx, dy);
      aim = { x: node.x, y: node.y };
      if (d > GATHER_RANGE - 8) {
        script.moveX = dx / d;
        script.moveY = dy / d;
      } else {
        script.gather = true;
      }
    } else {
      // Nothing nearby: drift toward the campfire.
      const dx = CAMPFIRE_X - p.x;
      const dy = CAMPFIRE_Y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      script.moveX = dx / d;
      script.moveY = dy / d;
    }
  }

  input.setScript(script);
  aimAt(renderer, input, aim.x, aim.y);
  step(world, STEP, input, screenToWorld(renderer, input.mouse.x, input.mouse.y));
}

function runAutopilot(world, input, renderer, seconds) {
  const steps = Math.floor(seconds * 60);
  for (let i = 0; i < steps; i++) {
    if (world.screen === 'over') break;
    autopilotTick(world, input, renderer);
  }
  input.clearScript();
}

// Make sure the shot has the built structures it needs, using real craft
// rules (topping up materials first if the autopilot fell short).
function ensureBuilt(world, torches, walls) {
  const haveTorch = world.structures.filter((s) => s.kind === 'torch').length;
  const haveWall = world.structures.filter((s) => s.kind === 'wall').length;
  for (let i = haveTorch; i < torches; i++) {
    if (!canAfford(world, { wood: 2 })) giveItem(world, 'wood', 2);
    craft(world, 'torch');
  }
  for (let i = haveWall; i < walls; i++) {
    if (!canAfford(world, { wood: 3, stone: 2 })) {
      giveItem(world, 'wood', 3);
      giveItem(world, 'stone', 2);
    }
    craft(world, 'wall');
  }
}

function settle(world, input, renderer, steps) {
  for (let i = 0; i < steps; i++) {
    input.setScript({ moveX: 0, moveY: 0 });
    aimAt(renderer, input, world.player.x, world.player.y - 100);
    step(world, STEP, input, screenToWorld(renderer, input.mouse.x, input.mouse.y));
  }
  input.clearScript();
}

// Arrange the built torches and walls around the campfire so the shot is
// composed: light and defences visibly ring the fire.
function arrangeNearFire(world) {
  const torches = world.structures.filter((s) => s.kind === 'torch');
  const walls = world.structures.filter((s) => s.kind === 'wall');
  const torchSpots = [
    [CAMPFIRE_X - 140, CAMPFIRE_Y + 50],
    [CAMPFIRE_X + 150, CAMPFIRE_Y - 70],
  ];
  const wallSpots = [
    [CAMPFIRE_X - 210, CAMPFIRE_Y + 130, 0.4],
    [CAMPFIRE_X + 220, CAMPFIRE_Y + 110, -0.4],
  ];
  torches.forEach((t, i) => {
    if (torchSpots[i]) {
      t.x = torchSpots[i][0];
      t.y = torchSpots[i][1];
    }
  });
  walls.forEach((w, i) => {
    if (wallSpots[i]) {
      w.x = wallSpots[i][0];
      w.y = wallSpots[i][1];
      w.angle = wallSpots[i][2];
    }
  });
}

// Stocked enough for a plausible day-1/2 inventory; stop hoarding and idle
// near the campfire instead of gathering forever.
function stocked(world) {
  const inv = world.inventory;
  return (inv.wood || 0) >= 14 && (inv.stone || 0) >= 8 && (inv.berry || 0) >= 3;
}

function stageNight(world, input, renderer) {
  world.screen = 'play';
  // Day only: gather and build, then jump straight to night on day 2.
  runAutopilot(world, input, renderer, 125);
  ensureBuilt(world, 2, 2);
  arrangeNearFire(world);
  setClock(world, 200, 2);
  setVitals(world, 78, 55);
  // A day-2 inventory: wood, stone, berries, a spare torch.
  giveItem(world, 'berry', 3);
  giveItem(world, 'torch', 1);
  world.player.x = CAMPFIRE_X + 60;
  world.player.y = CAMPFIRE_Y + 90;
  // Three gloamlings closing in from the dark treeline.
  spawnEnemy(world, 'gloamling', CAMPFIRE_X - 420, CAMPFIRE_Y - 180);
  spawnEnemy(world, 'gloamling', CAMPFIRE_X + 380, CAMPFIRE_Y - 260);
  spawnEnemy(world, 'gloamling', CAMPFIRE_X + 120, CAMPFIRE_Y + 330);
  settle(world, input, renderer, 45);
}

function stageDay(world, input, renderer) {
  world.screen = 'play';
  runAutopilot(world, input, renderer, 45);
  ensureBuilt(world, 0, 1);
  arrangeNearFire(world);
  // Get the player mid-chop on a tree NEAR THE CAMPFIRE (so the fire, a
  // torch and a wall share the frame), with wood chips from a finished chop
  // still in the air: gather once to completion (chips burst + floater),
  // then start a second chop so the swing arc is mid-flight too.
  let node = null;
  let nodeD = 1e9;
  for (const n of world.nodes) {
    if (n.kind !== 'tree' || n.empty) continue;
    const d = Math.hypot(n.x - CAMPFIRE_X, n.y - CAMPFIRE_Y);
    if (d < nodeD) {
      nodeD = d;
      node = n;
    }
  }
  if (node) {
    world.player.x = node.x - 60;
    world.player.y = node.y + 30;
    for (let g = 0; g < 2; g++) {
      input.setScript({ moveX: 0, moveY: 0, gather: true });
      aimAt(renderer, input, node.x, node.y);
      step(world, STEP, input, screenToWorld(renderer, input.mouse.x, input.mouse.y));
      input.clearScript();
      settle(world, input, renderer, g === 0 ? 30 : 12);
    }
  }
  // A thornboar at the frame's edge so day is not 100% safe.
  const boar = world.enemies.find((e) => e.kind === 'boar');
  if (boar) {
    boar.x = world.player.x + 380;
    boar.y = world.player.y - 190;
  }
  setClock(world, 70, 1);
}

function stageDusk(world, input, renderer) {
  world.screen = 'play';
  runAutopilot(world, input, renderer, 120);
  ensureBuilt(world, 1, 1);
  arrangeNearFire(world);
  setClock(world, 142, 1);
  setVitals(world, 90, 50);
  world.player.x = CAMPFIRE_X - 40;
  world.player.y = CAMPFIRE_Y + 80;
  world.craftOpen = true;
  spawnEnemy(world, 'gloamling', CAMPFIRE_X - 520, CAMPFIRE_Y - 200);
  settle(world, input, renderer, 30);
}

function stageDawn(world, input, renderer) {
  world.screen = 'play';
  runAutopilot(world, input, renderer, 100);
  ensureBuilt(world, 1, 1);
  arrangeNearFire(world);
  setClock(world, 5, 2);
  setWeather(world, false, 0.55);
  setVitals(world, 85, 60);
  giveItem(world, 'torch', 1);
  giveItem(world, 'salve', 1);
  world.player.x = CAMPFIRE_X + 50;
  world.player.y = CAMPFIRE_Y + 70;
  world.player.eatT = 1.0;
  // One gloamling dissolving into smoke in the distance.
  const g = spawnEnemy(world, 'gloamling', CAMPFIRE_X - 430, CAMPFIRE_Y - 160);
  g.dying = true;
  g.dieT = 1.4;
  spawnSmoke(world, g.x, g.y, 10);
  settle(world, input, renderer, 30);
}

const STAGERS = { night: stageNight, day: stageDay, dusk: stageDusk, dawn: stageDawn };

export function stageShot(world, input, renderer, name) {
  const fn = STAGERS[name];
  if (!fn) throw new Error(`unknown shot: ${name}`);
  fn(world, input, renderer);
  if (world.screen !== 'play') {
    throw new Error(`shot ${name}: world died during staging (screen=${world.screen})`);
  }
  // Snap the camera onto the player so the first painted frame is framed.
  renderer.camera.x = world.player.x;
  renderer.camera.y = world.player.y;
}

export function createShotWorld(seed, input, renderer, name) {
  const world = createWorld(seed);
  stageShot(world, input, renderer, name);
  return world;
}
