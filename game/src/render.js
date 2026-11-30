// Lanternfall — all drawing: terrain, entities, night light, particles, HUD.
// Canvas only; no game logic lives here.
import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, ISLAND_CX, ISLAND_CY, ISLAND_RX,
  ISLAND_RY, SHORE_W, CAMPFIRE_X, CAMPFIRE_Y, COOK_RADIUS, FIRE_LIGHT_R,
  CYCLE_LENGTH, DUSK_START, DAY_LENGTH, PLAYER_RADIUS, PLAYER_MAX_HP,
  PLAYER_MAX_HUNGER, INVENTORY_SLOTS, ITEM_NAMES, ITEM_COLORS, RECIPES,
  TORCH_LIGHT_R, WALL_W, WALL_H, PALETTE,
} from './config.js';
import { lightLevel, isNight, nearCampfire, canAfford } from './world.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW_W;
  lightCanvas.height = VIEW_H;
  const lctx = lightCanvas.getContext('2d');
  const cam = { x: ISLAND_CX, y: ISLAND_CY + 120 };
  const renderer = {
    canvas,
    camera: cam,
    hit: { slots: [], recipes: [] },
    render(world, input, mouseWorld) {
      updateCamera(world, mouseWorld);
      ctx.save();
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      const shx = (Math.random() - 0.5) * world.shake;
      const shy = (Math.random() - 0.5) * world.shake;
      ctx.translate(-cam.x + VIEW_W / 2 + shx, -cam.y + VIEW_H / 2 + shy);
      drawTerrain(ctx, world);
      drawNodes(ctx, world);
      drawCampfire(ctx, world);
      drawStructures(ctx, world);
      drawEnemies(ctx, world);
      drawPlayer(ctx, world, input);
      drawParticles(ctx, world);
      ctx.restore();
      drawNightLight(world);
      drawWeather(ctx, world);
      drawFloaters(ctx, world);
      drawHUD(ctx, world, input);
      if (world.screen === 'title') drawTitle(ctx, world);
      if (world.screen === 'paused') drawPaused(ctx);
      if (world.screen === 'over') drawGameOver(ctx, world);
      if (world.player.hurtT > 0) drawHurtVignette(ctx, world);
    },
  };

  function updateCamera(world, mouseWorld) {
    const p = world.player;
    const tx = p.x + (mouseWorld.x - p.x) * 0.12;
    const ty = p.y + (mouseWorld.y - p.y) * 0.12;
    cam.x += (tx - cam.x) * 0.12;
    cam.y += (ty - cam.y) * 0.12;
    cam.x = Math.max(VIEW_W / 2 - 160, Math.min(WORLD_W - VIEW_W / 2 + 160, cam.x));
    cam.y = Math.max(VIEW_H / 2 - 120, Math.min(WORLD_H - VIEW_H / 2 + 120, cam.y));
  }

  function drawTerrain(ctx, world) {
    // Sea.
    const seaGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    seaGrad.addColorStop(0, '#1a5a7a');
    seaGrad.addColorStop(0.5, PALETTE.waterDeep);
    seaGrad.addColorStop(1, '#0e2f47');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(cam.x - VIEW_W / 2 - 40, cam.y - VIEW_H / 2 - 40, VIEW_W + 80, VIEW_H + 80);
    // Animated wave lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const wy = cam.y - VIEW_H / 2 + ((i * 173 + world.elapsed * 22) % (VIEW_H + 120)) - 60;
      ctx.beginPath();
      for (let x = cam.x - VIEW_W / 2 - 20; x < cam.x + VIEW_W / 2 + 20; x += 40) {
        const yy = wy + Math.sin(x * 0.01 + world.elapsed * 1.4 + i) * 5;
        if (x === cam.x - VIEW_W / 2 - 20) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // Island: sand ring then grass.
    ctx.fillStyle = PALETTE.sand;
    ctx.beginPath();
    ctx.ellipse(ISLAND_CX, ISLAND_CY, ISLAND_RX + SHORE_W, ISLAND_RY + SHORE_W, 0, 0, Math.PI * 2);
    ctx.fill();
    const grassGrad = ctx.createRadialGradient(ISLAND_CX, ISLAND_CY, 100, ISLAND_CX, ISLAND_CY, ISLAND_RX);
    grassGrad.addColorStop(0, PALETTE.grassC);
    grassGrad.addColorStop(0.6, PALETTE.grassA);
    grassGrad.addColorStop(1, PALETTE.grassB);
    ctx.fillStyle = grassGrad;
    ctx.beginPath();
    ctx.ellipse(ISLAND_CX, ISLAND_CY, ISLAND_RX, ISLAND_RY, 0, 0, Math.PI * 2);
    ctx.fill();
    // Grass tufts and flowers (deterministic pseudo-random by position).
    for (let i = 0; i < 420; i++) {
      const gx = ((i * 7919) % WORLD_W) - 0;
      const gy = ((i * 104729) % WORLD_H) - 0;
      const dx = (gx - ISLAND_CX) / ISLAND_RX;
      const dy = (gy - ISLAND_CY) / ISLAND_RY;
      if (dx * dx + dy * dy > 0.9) continue;
      const h = ((i * 31) % 10) / 10;
      ctx.fillStyle = h < 0.55 ? 'rgba(0,0,0,0.10)' : h < 0.8 ? 'rgba(255,255,255,0.08)' : '#e8d27a';
      ctx.fillRect(gx, gy, h < 0.8 ? 3 : 4, h < 0.8 ? 6 : 4);
    }
    // Dirt patches near the campfire.
    ctx.fillStyle = 'rgba(138,106,66,0.5)';
    ctx.beginPath();
    ctx.ellipse(CAMPFIRE_X, CAMPFIRE_Y, 150, 100, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawNodes(ctx, world) {
    for (const n of world.nodes) {
      if (n.empty) continue;
      const sway = Math.sin(world.elapsed * 1.2 + n.sway) * 2;
      if (n.kind === 'tree') {
        ctx.fillStyle = '#5d3a1e';
        ctx.fillRect(n.x - 5, n.y - 6, 10, 26);
        ctx.fillStyle = n.variant === 0 ? '#2f5d2a' : '#3a6e33';
        ctx.beginPath();
        ctx.moveTo(n.x + sway, n.y - 78);
        ctx.lineTo(n.x - 30, n.y - 6);
        ctx.lineTo(n.x + 30, n.y - 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#3f7a38';
        ctx.beginPath();
        ctx.moveTo(n.x + sway, n.y - 56);
        ctx.lineTo(n.x - 22, n.y - 2);
        ctx.lineTo(n.x + 22, n.y - 2);
        ctx.closePath();
        ctx.fill();
        // Hit marks.
        if (n.hp < n.maxHp) {
          ctx.fillStyle = '#e8d27a';
          ctx.font = 'bold 16px system-ui';
          ctx.fillText('✕'.repeat(n.maxHp - n.hp), n.x - 12, n.y - 84);
        }
      } else if (n.kind === 'rock') {
        ctx.fillStyle = '#7d838d';
        ctx.beginPath();
        ctx.moveTo(n.x - 26, n.y + 8);
        ctx.lineTo(n.x - 18, n.y - 18);
        ctx.lineTo(n.x + 6, n.y - 24);
        ctx.lineTo(n.x + 26, n.y + 2);
        ctx.lineTo(n.x + 16, n.y + 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#aab0b8';
        ctx.beginPath();
        ctx.moveTo(n.x - 14, n.y - 12);
        ctx.lineTo(n.x + 2, n.y - 20);
        ctx.lineTo(n.x + 12, n.y - 6);
        ctx.closePath();
        ctx.fill();
      } else if (n.kind === 'berry') {
        ctx.fillStyle = '#2f6b2a';
        ctx.beginPath();
        ctx.arc(n.x, n.y - 8, 22, 0, Math.PI * 2);
        ctx.arc(n.x - 14, n.y + 2, 14, 0, Math.PI * 2);
        ctx.arc(n.x + 14, n.y + 2, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d6455a';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + n.sway;
          ctx.beginPath();
          ctx.arc(n.x + Math.cos(a) * 13, n.y - 6 + Math.sin(a) * 9, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (n.kind === 'mushroom') {
        ctx.fillStyle = '#f0e0b8';
        ctx.fillRect(n.x - 3, n.y - 12, 6, 14);
        ctx.fillStyle = '#c96a3b';
        ctx.beginPath();
        ctx.arc(n.x, n.y - 10, 11, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(n.x - 4, n.y - 14, 2, 0, Math.PI * 2);
        ctx.arc(n.x + 4, n.y - 12, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (n.kind === 'herb') {
        ctx.strokeStyle = '#5da24a';
        ctx.lineWidth = 3;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(n.x + i * 7, n.y + 2);
          ctx.quadraticCurveTo(n.x + i * 9 + sway, n.y - 12, n.x + i * 11, n.y - 18);
          ctx.stroke();
        }
        ctx.fillStyle = '#8fd07a';
        ctx.beginPath();
        ctx.arc(n.x, n.y - 18, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (n.kind === 'fish') {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2;
        const r = 16 + Math.sin(world.elapsed * 2 + n.sway) * 4;
        ctx.beginPath();
        ctx.ellipse(n.x, n.y, r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#5aa3c9';
        ctx.beginPath();
        ctx.ellipse(n.x, n.y, 9, 4, Math.sin(world.elapsed + n.sway) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawCampfire(ctx, world) {
    const f = world.campfire;
    const flick = Math.sin(f.flicker) * 0.12 + Math.sin(f.flicker * 2.7) * 0.08;
    ctx.fillStyle = '#7d838d';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(f.x + Math.cos(a) * 30, f.y + Math.sin(a) * 20, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6e4a26';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(f.x - 20, f.y + 6);
    ctx.lineTo(f.x + 20, f.y - 4);
    ctx.moveTo(f.x - 18, f.y - 4);
    ctx.lineTo(f.x + 18, f.y + 8);
    ctx.stroke();
    // Flame.
    const fh = 34 + flick * 60;
    const flameGrad = ctx.createRadialGradient(f.x, f.y - 12, 2, f.x, f.y - 12, 34);
    flameGrad.addColorStop(0, '#fff3b0');
    flameGrad.addColorStop(0.45, '#ffb347');
    flameGrad.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 14, 20 + flick * 30, fh * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7a3d';
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - 10 - fh * 0.55);
    ctx.quadraticCurveTo(f.x + 12, f.y - 12, f.x + 5, f.y + 4);
    ctx.quadraticCurveTo(f.x - 10, f.y - 4, f.x, f.y - 10 - fh * 0.55);
    ctx.fill();
  }

  function drawStructures(ctx, world) {
    for (const s of world.structures) {
      if (s.kind === 'torch') {
        ctx.fillStyle = '#5d3a1e';
        ctx.fillRect(s.x - 3, s.y - 4, 6, 22);
        const fl = 0.7 + Math.sin(world.elapsed * 9 + s.x) * 0.3;
        const g = ctx.createRadialGradient(s.x, s.y - 10, 1, s.x, s.y - 10, 20);
        g.addColorStop(0, 'rgba(255,220,120,0.95)');
        g.addColorStop(0.5, 'rgba(255,160,60,0.7)');
        g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y - 10, 20 * fl + 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd94a';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y - 10, 4, 7 * fl + 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.fillStyle = '#8a6238';
        ctx.fillRect(-WALL_W / 2, -WALL_H / 2, WALL_W, WALL_H);
        ctx.fillStyle = '#a97c46';
        for (let i = -2; i <= 2; i++) {
          ctx.fillRect(i * 14 - 4, -WALL_H / 2 - 8, 8, WALL_H + 16);
        }
        ctx.fillStyle = '#6e4a26';
        ctx.fillRect(-WALL_W / 2, -WALL_H / 2, WALL_W, 4);
        // Damage cracks.
        if (s.hp < 20) {
          ctx.strokeStyle = 'rgba(40,20,8,0.7)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-10, -WALL_H / 2);
          ctx.lineTo(4, WALL_H / 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  function drawEnemies(ctx, world) {
    for (const e of world.enemies) {
      const flash = e.hitT > 0;
      if (e.kind === 'boar') {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.angle);
        ctx.fillStyle = flash ? '#ffffff' : '#6b4a2f';
        ctx.beginPath();
        ctx.ellipse(0, 0, 26, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = flash ? '#ffffff' : '#4a3220';
        ctx.beginPath();
        ctx.ellipse(-20, 0, 12, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        // Spines.
        ctx.fillStyle = '#2e2118';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(-8 + i * 10, -12);
          ctx.lineTo(-2 + i * 10, -24);
          ctx.lineTo(4 + i * 10, -12);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#fff3c9';
        ctx.beginPath();
        ctx.arc(24, -5, 2.5, 0, Math.PI * 2);
        ctx.arc(24, 5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        const big = e.kind === 'brute';
        const r = e.radius + (big ? 6 : 0) + Math.sin(world.elapsed * 3 + e.x) * 2;
        const alpha = e.dying ? Math.max(0, e.dieT) : 0.92;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = flash ? '#ffffff' : '#141828';
        ctx.beginPath();
        ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
        ctx.fill();
        // Smoke wisps.
        ctx.fillStyle = 'rgba(20,24,40,0.6)';
        ctx.beginPath();
        ctx.arc(e.x - r * 0.5, e.y - r * 0.7, r * 0.5, 0, Math.PI * 2);
        ctx.arc(e.x + r * 0.4, e.y - r * 0.8, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        // Glowing eyes.
        const eye = e.kind === 'brute' ? '#ff4a3d' : '#ffd94a';
        const eyeY = e.y - 4;
        const ex = Math.cos(e.angle) * 6;
        const ey = Math.sin(e.angle) * 6;
        ctx.fillStyle = eye;
        ctx.beginPath();
        ctx.arc(e.x - 8 + ex, eyeY + ey, big ? 5 : 4, 0, Math.PI * 2);
        ctx.arc(e.x + 8 + ex, eyeY + ey, big ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
        if (big) {
          ctx.strokeStyle = '#2e2118';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(e.x - r * 0.7, e.y - r * 0.6);
          ctx.quadraticCurveTo(e.x - r * 1.1, e.y - r * 1.4, e.x - r * 0.4, e.y - r * 1.1);
          ctx.moveTo(e.x + r * 0.7, e.y - r * 0.6);
          ctx.quadraticCurveTo(e.x + r * 1.1, e.y - r * 1.4, e.x + r * 0.4, e.y - r * 1.1);
          ctx.stroke();
        }
        ctx.restore();
      }
      // Enemy hp pips.
      if (e.hp < e.maxHp && !e.dying) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(e.x - 18, e.y - e.radius - 14, 36, 6);
        ctx.fillStyle = '#ff5a4a';
        ctx.fillRect(e.x - 18, e.y - e.radius - 14, 36 * (e.hp / e.maxHp), 6);
      }
    }
  }

  function drawPlayer(ctx, world, input) {
    const p = world.player;
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
    const hurt = p.hurtT > 0;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.3);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 16, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = hurt ? '#ff8a7a' : '#8a5a2e';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(14, -8, 12, 14);
    ctx.quadraticCurveTo(0, 18, -12, 14);
    ctx.quadraticCurveTo(-14, -8, 0, -20);
    ctx.fill();
    // Hood.
    ctx.fillStyle = hurt ? '#ff8a7a' : '#6e4522';
    ctx.beginPath();
    ctx.arc(0, -14, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e2118';
    ctx.beginPath();
    ctx.arc(Math.cos(p.facing) * 3, -14 + Math.sin(p.facing) * 3, 6, 0, Math.PI * 2);
    ctx.fill();
    // Lantern arm toward facing.
    const lx = Math.cos(p.facing) * 20;
    const ly = Math.sin(p.facing) * 14 - 4;
    ctx.strokeStyle = '#6e4522';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(6, -2);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 14);
    lg.addColorStop(0, 'rgba(255,230,150,0.95)');
    lg.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd94a';
    ctx.beginPath();
    ctx.arc(lx, ly, 4, 0, Math.PI * 2);
    ctx.fill();
    // Swing arc.
    if (p.swingT > 0) {
      const prog = 1 - p.swingT / 0.5;
      const a0 = p.facing - 1.1 + prog * 2.2;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 52, a0 - 0.4, a0 + 0.4);
      ctx.stroke();
    }
    // Eating indicator.
    if (p.eatT > 0) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('Makan...', 0, -32);
    }
    ctx.restore();
  }

  function drawParticles(ctx, world) {
    for (const pt of world.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = pt.kind === 'smoke' ? a * 0.55 : a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (pt.kind === 'smoke' ? 1 + (1 - a) : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawNightLight(world) {
    const light = lightLevel(world);
    if (light >= 0.98) {
      // Full day: only a faint warm dusk tint near sunset.
      if (world.time >= DUSK_START && world.time < DAY_LENGTH) {
        ctx.fillStyle = PALETTE.duskTint;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
      return;
    }
    const darkness = 1 - light;
    lctx.clearRect(0, 0, VIEW_W, VIEW_H);
    lctx.fillStyle = `rgba(8, 14, 44, ${0.62 * darkness})`;
    lctx.fillRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'destination-out';
    const p = world.player;
    const px = p.x - (cam.x - VIEW_W / 2);
    const py = p.y - (cam.y - VIEW_H / 2);
    punchLight(px, py, 190);
    punchLight(CAMPFIRE_X - (cam.x - VIEW_W / 2), CAMPFIRE_Y - (cam.y - VIEW_H / 2), FIRE_LIGHT_R);
    for (const s of world.structures) {
      if (s.kind === 'torch') {
        punchLight(s.x - (cam.x - VIEW_W / 2), s.y - (cam.y - VIEW_H / 2), TORCH_LIGHT_R);
      }
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    // Warm glow wash over the lit areas.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const wg = ctx.createRadialGradient(px, py, 10, px, py, 200);
    wg.addColorStop(0, 'rgba(255,190,90,0.10)');
    wg.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }

  function punchLight(x, y, r) {
    const g = lctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, r, 0, Math.PI * 2);
    lctx.fill();
  }

  function drawWeather(ctx, world) {
    if (world.weather.rain) {
      ctx.strokeStyle = 'rgba(180,200,230,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 60; i++) {
        const rx = ((i * 211 + world.elapsed * 700) % (VIEW_W + 80)) - 40;
        const ry = ((i * 379 + world.elapsed * 900) % (VIEW_H + 40)) - 20;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 8, ry + 22);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(40,60,90,0.12)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (world.weather.fog > 0.05) {
      ctx.fillStyle = `rgba(220,225,235,${world.weather.fog * 0.35})`;
      for (let i = 0; i < 5; i++) {
        const fx = ((i * 331 + world.elapsed * 14) % (VIEW_W + 400)) - 200;
        const fy = 90 + i * 130;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 260, 44, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawFloaters(ctx, world) {
    ctx.save();
    ctx.font = 'bold 17px system-ui';
    ctx.textAlign = 'center';
    for (const f of world.floaters) {
      const sx = f.x - (cam.x - VIEW_W / 2);
      const sy = f.y - (cam.y - VIEW_H / 2);
      const a = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#2e2118';
      ctx.fillText(f.text, sx + 1, sy + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sx, sy);
    }
    ctx.restore();
  }

  function bar(ctx, x, y, w, h, frac, color, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#3a2a18';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, w * frac), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(`${label} ${value}`, x + 6, y + h - 4);
  }

  function drawHUD(ctx, world, input) {
    const p = world.player;
    renderer.hit.slots = [];
    renderer.hit.recipes = [];
    // Top-left vitals panel (wooden frame).
    ctx.fillStyle = PALETTE.hudWood;
    roundRect(ctx, 12, 12, 300, 84, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudWoodDark;
    roundRect(ctx, 18, 18, 288, 72, 8);
    ctx.fill();
    ctx.fillStyle = '#ff5a4a';
    ctx.font = '20px system-ui';
    ctx.fillText('♥', 26, 44);
    bar(ctx, 52, 24, 240, 20, p.hp / PLAYER_MAX_HP, '#e84a3d', 'HP', Math.ceil(p.hp));
    // Drawn drumstick icon (emoji fonts are not guaranteed in headless Chrome).
    ctx.fillStyle = '#b07a3f';
    ctx.beginPath();
    ctx.ellipse(34, 68, 8, 6, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f0e0b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(40, 72);
    ctx.lineTo(46, 78);
    ctx.stroke();
    bar(ctx, 52, 54, 240, 20, p.hunger / PLAYER_MAX_HUNGER, '#f08c2e', 'Lapar', Math.ceil(p.hunger));
    // Top-center day dial.
    const dialX = VIEW_W / 2;
    const dialY = 46;
    ctx.fillStyle = PALETTE.hudWood;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudParchment;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 28, 0, Math.PI * 2);
    ctx.fill();
    const frac = world.time / CYCLE_LENGTH;
    const ang = -Math.PI / 2 + frac * Math.PI * 2;
    ctx.fillStyle = isNight(world) ? '#2a3a6e' : '#f2a541';
    ctx.beginPath();
    ctx.arc(dialX + Math.cos(ang) * 18, dialY + Math.sin(ang) * 18, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e2118';
    ctx.font = 'bold 15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(isNight(world) ? '☾' : '☀', dialX, dialY + 5);
    ctx.fillStyle = PALETTE.hudWood;
    roundRect(ctx, dialX - 52, 86, 104, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui';
    ctx.fillText(`Hari ${world.day}`, dialX, 104);
    // Top-right: best days + kills.
    ctx.fillStyle = PALETTE.hudWood;
    roundRect(ctx, VIEW_W - 196, 12, 184, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(`Terbaik: ${Math.max(world.bestDays, world.day)} hari`, VIEW_W - 184, 34);
    ctx.fillText(`Gloam kalah: ${world.kills}`, VIEW_W - 184, 56);
    // Bottom inventory: 8 slots.
    const slotSize = 56;
    const gap = 8;
    const totalW = 8 * slotSize + 7 * gap;
    const startX = (VIEW_W - totalW) / 2;
    const slotY = VIEW_H - slotSize - 14;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, startX - 10, slotY - 10, totalW + 20, slotSize + 20, 12);
    ctx.fill();
    for (let i = 0; i < INVENTORY_SLOTS.length; i++) {
      const item = INVENTORY_SLOTS[i];
      const sx = startX + i * (slotSize + gap);
      const selected = world.selected === i;
      ctx.fillStyle = selected ? '#f2a541' : PALETTE.hudWood;
      roundRect(ctx, sx - 2, slotY - 2, slotSize + 4, slotSize + 4, 8);
      ctx.fill();
      ctx.fillStyle = selected ? '#5d3d22' : PALETTE.hudWoodDark;
      roundRect(ctx, sx, slotY, slotSize, slotSize, 6);
      ctx.fill();
      drawItemIcon(ctx, item, sx + slotSize / 2, slotY + 22, 15);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(String(world.inventory[item] || 0), sx + slotSize / 2, slotY + slotSize - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '11px system-ui';
      ctx.fillText(String(i + 1), sx + 9, slotY + 12);
      renderer.hit.slots.push({ x: sx, y: slotY, w: slotSize, h: slotSize, slot: i });
    }
    // Campfire hint.
    if (nearCampfire(world) && world.screen === 'play') {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, VIEW_W / 2 - 150, VIEW_H - 120, 300, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'bold 14px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('Dekat api unggun — tekan C untuk memasak', VIEW_W / 2, VIEW_H - 102);
    }
    // Craft menu.
    if (world.craftOpen) drawCraftMenu(ctx, world);
    // Controls hint (first day only, fades).
    if (world.day === 1 && world.time < 40 && world.screen === 'play') {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, VIEW_W / 2 - 260, 116, 520, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '14px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('WASD gerak · Klik serang · E kumpul · C craft · F pakai item · 1–8 pilih slot', VIEW_W / 2, 135);
    }
  }

  function drawItemIcon(ctx, item, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    if (item === 'wood') {
      ctx.fillStyle = '#a97c46';
      ctx.fillRect(-r * 0.7, -r * 0.3, r * 1.4, r * 0.6);
      ctx.fillStyle = '#6e4a26';
      ctx.fillRect(-r * 0.7, -r * 0.3, r * 0.25, r * 0.6);
    } else if (item === 'stone') {
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, r * 0.4);
      ctx.lineTo(-r * 0.4, -r * 0.6);
      ctx.lineTo(r * 0.6, -r * 0.3);
      ctx.lineTo(r * 0.7, r * 0.5);
      ctx.closePath();
      ctx.fill();
    } else if (item === 'berry') {
      ctx.fillStyle = '#d6455a';
      ctx.beginPath();
      ctx.arc(-r * 0.3, 0, r * 0.45, 0, Math.PI * 2);
      ctx.arc(r * 0.35, -r * 0.15, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'mushroom') {
      ctx.fillStyle = '#c96a3b';
      ctx.beginPath();
      ctx.arc(0, -r * 0.2, r * 0.7, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f0e0b8';
      ctx.fillRect(-r * 0.25, -r * 0.2, r * 0.5, r * 0.6);
    } else if (item === 'herb') {
      ctx.strokeStyle = '#5da24a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, r * 0.5);
      ctx.quadraticCurveTo(-r * 0.6, -r * 0.4, -r * 0.2, -r * 0.7);
      ctx.moveTo(r * 0.4, r * 0.5);
      ctx.quadraticCurveTo(r * 0.6, -r * 0.2, r * 0.1, -r * 0.7);
      ctx.stroke();
    } else if (item === 'fish') {
      ctx.fillStyle = '#5aa3c9';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.8, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.7, 0);
      ctx.lineTo(r * 1.1, -r * 0.4);
      ctx.lineTo(r * 1.1, r * 0.4);
      ctx.closePath();
      ctx.fill();
    } else if (item === 'torch') {
      ctx.fillStyle = '#6e4a26';
      ctx.fillRect(-r * 0.15, 0, r * 0.3, r * 0.8);
      ctx.fillStyle = '#f2a541';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.4, r * 0.35, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'salve') {
      ctx.fillStyle = '#7ec850';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(r)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('+', 0, r * 0.35);
    }
    ctx.restore();
  }

  function drawCraftMenu(ctx, world) {
    const mx = VIEW_W - 330;
    const my = 90;
    const rowH = 62;
    const mh = RECIPES.length * rowH + 52;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.hudWood;
    roundRect(ctx, mx - 8, my - 8, 316, mh + 16, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudParchment;
    roundRect(ctx, mx, my, 300, mh, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = 'bold 19px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText('Kerajinan  (C untuk tutup)', mx + 14, my + 28);
    RECIPES.forEach((recipe, i) => {
      const ry = my + 40 + i * rowH;
      const afford = canAfford(world, recipe.cost);
      const nearFire = !recipe.needsFire || nearCampfire(world);
      const ok = afford && nearFire;
      ctx.fillStyle = i === 0 ? 'rgba(242,165,65,0.35)' : 'rgba(0,0,0,0.06)';
      roundRect(ctx, mx + 8, ry, 284, rowH - 8, 8);
      ctx.fill();
      ctx.fillStyle = ok ? PALETTE.hudInk : '#8a7a68';
      ctx.font = 'bold 16px system-ui';
      ctx.fillText(`${i + 1}. ${recipe.name}`, mx + 16, ry + 22);
      ctx.font = '13px system-ui';
      const costText = Object.entries(recipe.cost)
        .map(([k, v]) => `${v} ${ITEM_NAMES[k]}`)
        .join(' + ');
      ctx.fillText(`${costText}  —  ${recipe.desc}${recipe.needsFire && !nearFire ? ' (butuh api unggun)' : ''}`, mx + 16, ry + 44);
      if (!ok) {
        ctx.fillStyle = '#a33';
        ctx.font = 'bold 13px system-ui';
        ctx.fillText('✕', mx + 268, ry + 22);
      }
      renderer.hit.recipes.push({ x: mx + 8, y: ry, w: 284, h: rowH - 8, recipe: recipe.id });
    });
  }

  function drawTitle(ctx, world) {
    ctx.fillStyle = 'rgba(8,12,28,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 84px Georgia, serif';
    ctx.fillText('LANTERNFALL', VIEW_W / 2, 240);
    ctx.fillStyle = '#f0e0b8';
    ctx.font = '26px Georgia, serif';
    ctx.fillText('Penjaga Lentera terakhir di Pulau Bara', VIEW_W / 2, 288);
    ctx.font = '18px system-ui';
    ctx.fillStyle = '#fff';
    ctx.fillText('Kumpulkan kayu, batu, dan makanan di siang hari. Bangun obor dan dinding.', VIEW_W / 2, 350);
    ctx.fillText('Bertahanlah dari gloam saat malam tiba. Berapa hari kamu sanggup?', VIEW_W / 2, 380);
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 22px system-ui';
    ctx.fillText('Tekan SPASI untuk mulai', VIEW_W / 2, 450);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '15px system-ui';
    ctx.fillText('WASD gerak · Klik serang · E kumpul · C craft · F pakai item · P jeda', VIEW_W / 2, 500);
    if (world.bestDays > 0) {
      ctx.fillText(`Rekor terbaik: ${world.bestDays} hari`, VIEW_W / 2, 534);
    }
  }

  function drawPaused(ctx) {
    ctx.fillStyle = 'rgba(8,12,28,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Jeda', VIEW_W / 2, 350);
    ctx.font = '18px system-ui';
    ctx.fillText('Tekan P atau Esc untuk lanjut', VIEW_W / 2, 394);
  }

  function drawGameOver(ctx, world) {
    ctx.fillStyle = 'rgba(20,8,8,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillText('Lentera Padam', VIEW_W / 2, 280);
    ctx.fillStyle = '#fff';
    ctx.font = '22px system-ui';
    ctx.fillText(`Kamu bertahan ${world.day} hari di Pulau Bara.`, VIEW_W / 2, 330);
    ctx.fillText(world.causeOfDeath, VIEW_W / 2, 362);
    ctx.fillText(`Rekor terbaik: ${world.bestDays} hari`, VIEW_W / 2, 394);
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 20px system-ui';
    ctx.fillText('Tekan SPASI untuk mencoba lagi', VIEW_W / 2, 452);
  }

  function drawHurtVignette(ctx, world) {
    const a = Math.min(0.45, world.player.hurtT * 0.6);
    const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
    g.addColorStop(0, 'rgba(255,0,0,0)');
    g.addColorStop(1, `rgba(255,30,20,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
  }

  return renderer;
}
