// Lanternfall — dev-only capture + play-test driver (not part of the entry).
// Usage: node capture.mjs [--shots-only|--playtest-only]
// Requires the dev server on http://localhost:8080 (node serve.ts).
import puppeteer from '/home/hatch/workspace/pocong-video/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { writeFileSync, statSync, existsSync } from 'node:fs';

const CHROME = '/opt/meta-chromium/chrome';
const BASE = 'file:///home/hatch/workspace/makefun/best-survival-game-01';
const SHOTS = [
  ['night', 'screenshots/1-night.jpg'],
  ['day', 'screenshots/2-day.jpg'],
  ['dusk', 'screenshots/3-dusk.jpg'],
  ['dawn', 'screenshots/4-dawn.jpg'],
];
const mode = process.argv[2] || 'all';

async function launch() {
  return puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--allow-file-access-from-files',
      '--disable-features=LocalNetworkAccessChecks',
      '--window-size=1280,720',
      '--hatch-webgl-allowed-domains-file=/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt',
      '--hatch-webgl-allowed-domains-sha256=8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
    ],
    defaultViewport: { width: 1280, height: 720 },
  });
}

async function playtest(browser) {
  const page = await browser.newPage();
  const errors = [];
  const failedReqs = [];
  const externalReqs = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => {
    if (!r.url().startsWith(BASE)) externalReqs.push(r.url());
  });
  page.on('requestfailed', (r) => failedReqs.push(r.url()));

  await page.goto(`${BASE}/game/index.html`, { waitUntil: 'networkidle0', timeout: 30000 });
  await new Promise((r) => setTimeout(r, 800));
  const title = await page.evaluate(() => window.__lanternfall.world.screen);
  console.log('playtest: title screen =', title);

  // Start the game.
  await page.keyboard.press('Space');
  await new Promise((r) => setTimeout(r, 500));
  const started = await page.evaluate(() => window.__lanternfall.world.screen);
  console.log('playtest: after Space screen =', started);

  // Move around and confirm the player actually moves.
  const before = await page.evaluate(() => {
    const w = window.__lanternfall.world;
    return { x: w.player.x, y: w.player.y, hunger: w.player.hunger, time: w.time };
  });
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyD');
  await new Promise((r) => setTimeout(r, 2000));
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyD');
  const after = await page.evaluate(() => {
    const w = window.__lanternfall.world;
    return { x: w.player.x, y: w.player.y, hunger: w.player.hunger, time: w.time };
  });
  console.log('playtest: moved =', before.x !== after.x || before.y !== after.y,
    '| hunger dropped =', after.hunger < before.hunger, `(${before.hunger.toFixed(1)} -> ${after.hunger.toFixed(1)})`,
    '| clock advanced =', after.time > before.time);

  // Teleport next to a tree and gather.
  const gather = await page.evaluate(() => {
    const w = window.__lanternfall.world;
    const tree = w.nodes.find((n) => n.kind === 'tree' && !n.empty);
    w.player.x = tree.x - 50;
    w.player.y = tree.y + 20;
    return { woodBefore: w.inventory.wood, treeHp: tree.hp };
  });
  await page.keyboard.press('KeyE');
  await new Promise((r) => setTimeout(r, 800));
  const gatherAfter = await page.evaluate(() => {
    const w = window.__lanternfall.world;
    return { wood: w.inventory.wood, gathered: w.gathered.wood };
  });
  console.log('playtest: gather wood =', gatherAfter.wood > gather.woodBefore, gatherAfter);

  // Craft menu opens and a torch can be crafted (top up wood first).
  await page.evaluate(() => {
    const w = window.__lanternfall.world;
    w.inventory.wood = 5;
  });
  await page.keyboard.press('KeyC');
  await new Promise((r) => setTimeout(r, 300));
  const craftOpen = await page.evaluate(() => window.__lanternfall.world.craftOpen);
  const crafted = await page.evaluate(() => {
    const w = window.__lanternfall.world;
    return { torchesBefore: w.structures.filter((s) => s.kind === 'torch').length };
  });
  await page.keyboard.press('Digit1');
  await new Promise((r) => setTimeout(r, 300));
  const craftAfter = await page.evaluate(() => {
    const w = window.__lanternfall.world;
    return { torches: w.structures.filter((s) => s.kind === 'torch').length, wood: w.inventory.wood };
  });
  console.log('playtest: craft menu open =', craftOpen, '| torch crafted =', craftAfter.torches > crafted.torchesBefore, craftAfter);
  await page.keyboard.press('KeyC');

  // Attack swing works (swing timer starts).
  await page.mouse.click(700, 300);
  await new Promise((r) => setTimeout(r, 120));
  const swing = await page.evaluate(() => window.__lanternfall.world.player.swingT > 0);
  console.log('playtest: attack swing =', swing);

  // Pause and resume.
  await page.keyboard.press('KeyP');
  await new Promise((r) => setTimeout(r, 200));
  const paused = await page.evaluate(() => window.__lanternfall.world.screen);
  await page.keyboard.press('KeyP');
  await new Promise((r) => setTimeout(r, 200));
  const resumed = await page.evaluate(() => window.__lanternfall.world.screen);
  console.log('playtest: pause =', paused, '| resume =', resumed);

  // Force a game over by starvation, then restart.
  await page.evaluate(() => {
    const w = window.__lanternfall.world;
    w.player.hp = 1;
    w.player.hunger = 0;
  });
  await new Promise((r) => setTimeout(r, 1500));
  const over = await page.evaluate(() => ({
    screen: window.__lanternfall.world.screen,
    cause: window.__lanternfall.world.causeOfDeath,
    day: window.__lanternfall.world.day,
  }));
  console.log('playtest: game over =', over);
  await page.keyboard.press('Space');
  await new Promise((r) => setTimeout(r, 400));
  const restarted = await page.evaluate(() => window.__lanternfall.world.screen);
  console.log('playtest: restart after over =', restarted);

  // Night spawn check: jump the clock to night and watch gloamlings appear.
  await page.evaluate(() => {
    const w = window.__lanternfall.world;
    w.time = 149;
    w.nightSpawned = false;
  });
  await new Promise((r) => setTimeout(r, 2500));
  const night = await page.evaluate(() => {
    const w = window.__lanternfall.world;
    return { time: w.time, gloams: w.enemies.filter((e) => e.kind === 'gloamling').length, night: w.time >= 150 };
  });
  console.log('playtest: night spawn =', night);

  console.log('playtest: console errors =', errors.length, errors.slice(0, 5));
  console.log('playtest: failed requests =', failedReqs.length, failedReqs.slice(0, 5));
  console.log('playtest: external (non-localhost) requests =', externalReqs.length, externalReqs.slice(0, 5));
  await page.close();
}

async function captureShots(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  for (const [name, out] of SHOTS) {
    await page.goto(`${BASE}/game/index.html?shot=${name}&seed=1`, { waitUntil: 'load', timeout: 30000 });
    try {
      await page.waitForFunction(() => window.__shotReady === true, { timeout: 30000 });
    } catch (e) {
      console.log(`shot ${name}: __shotReady TIMEOUT`);
      continue;
    }
    await new Promise((r) => setTimeout(r, 200));
    let quality = 85;
    await page.screenshot({ path: out, type: 'jpeg', quality });
    let size = statSync(out).size;
    if (size > 262144) {
      quality = 70;
      await page.screenshot({ path: out, type: 'jpeg', quality });
      size = statSync(out).size;
    }
    const state = await page.evaluate(() => {
      const w = window.__lanternfall.world;
      return {
        screen: w.screen, day: w.day, time: Math.round(w.time),
        hp: Math.round(w.player.hp), hunger: Math.round(w.player.hunger),
        inv: w.inventory, structures: w.structures.map((s) => s.kind),
        enemies: w.enemies.filter((e) => !e.dying).map((e) => e.kind),
        craftOpen: w.craftOpen,
      };
    });
    console.log(`shot ${name}: ${out} ${size} bytes (<=256KiB: ${size <= 262144})`, JSON.stringify(state));
  }
  console.log('capture: page errors =', errors.length, errors.slice(0, 5));
  await page.close();
}

const browser = await launch();
try {
  if (mode === 'all' || mode === 'playtest-only') await playtest(browser);
  if (mode === 'all' || mode === 'shots-only') await captureShots(browser);
} finally {
  await browser.close();
}
console.log('capture.mjs done');
