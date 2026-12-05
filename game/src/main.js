// main.js — the game loop, input, and the state machine of MERIDIAN DRIFT.
// Title, playing, paused, survey-complete summary, game over. Also the
// deterministic scene setups (?scene=title|flight|scan|docked) the
// screenshots are taken from, and the scripted self-test (?test=1) that
// flies, scans, docks and checks the whole loop in a real browser.

import { buildStarMap, SITES, STATION, nearestSite, WORLD_WIDTH, WORLD_HEIGHT } from './starmap.js';
import { createShip, applyThrust, applyBrake, steerToTarget, updateShip, tryDock, callTow, shipSpeed, TOW_COST } from './ship.js';
import { createScan, createLog, startScan, updateScan, canScan, addLogEntry, currentSurveyPercent } from './scan.js';
import { render, screenToWorld } from './render.js';
import {
  createAudio, ensureAudio, playScanPing, playPickupChime, playWarningBuzz,
  playDockClunk, playClick, playWinFanfare, playLoseDrone, setMuted,
  startThrustHum, stopThrustHum,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const params = new URLSearchParams(window.location.search);
const map = buildStarMap(20261204);

function freshState() {
  for (const site of SITES) site.scanned = false;
  return {
    mode: 'title',
    time: 0,
    day: 1,
    dayTimer: 0,
    credits: 20,
    samples: 0,
    resources: { he3: 0, ice: 0, alloy: 0, xeno: 0 },
    scannedCount: 0,
    log: createLog(),
    scan: createScan(),
    ship: createShip(),
    camera: { x: STATION.x - 640, y: STATION.y - 400, zoom: 1 },
    navTarget: null,
    nearestSite: null,
    docked: false,
    dockMessage: '',
    dockMessageUntil: 0,
    gameOverReason: '',
    overview: false,
    audio: createAudio(),
    keys: new Set(),
  };
}

let state = freshState();

function startGame() {
  state.mode = 'playing';
  ensureAudio(state.audio);
  playClick(state.audio);
  if (state.log.length === 0) {
    addLogEntry(state.log, 1, 'Contract signed: chart the Drift, log all 14 sites, bring the KESTREL home. Pilot: "Easy. It is only six star systems."');
  }
}

function restartGame() {
  state = freshState();
  startGame();
}

function endGame(reason) {
  state.mode = 'gameover';
  state.gameOverReason = reason;
  playLoseDrone(state.audio);
  stopThrustHum(state.audio);
}

function updateCamera() {
  const w = canvas.width;
  const h = canvas.height;
  if (state.overview) {
    state.camera.zoom = Math.min(w / WORLD_WIDTH, h / WORLD_HEIGHT) * 0.98;
    state.camera.x = 0;
    state.camera.y = 0;
    return;
  }
  const zoom = state.camera.zoom;
  state.camera.x = state.ship.x - w / (2 * zoom);
  state.camera.y = state.ship.y - h / (2 * zoom);
}

// One fixed step of the simulation; the rAF loop calls it with real dt and
// the self-test calls it with a fixed 1/60 so the test is deterministic.
function step(dt) {
  const ship = state.ship;
  state.time += dt;
  state.dayTimer += dt;
  state.day = 1 + Math.floor(state.dayTimer / 45);

  state.nearestSite = nearestSite(ship.x, ship.y, 600);

  // Thrust from the keys, or steer to a clicked navigation target.
  const k = state.keys;
  let dx = 0;
  let dy = 0;
  if (k.has('KeyW') || k.has('ArrowUp')) dy -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) dy += 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) dx -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) dx += 1;
  if (dx !== 0 || dy !== 0) {
    applyThrust(ship, dx, dy, dt);
    state.navTarget = null;
    startThrustHum(state.audio);
  } else if (state.navTarget) {
    const flying = steerToTarget(ship, state.navTarget, dt);
    if (flying) startThrustHum(state.audio);
    else {
      state.navTarget = null;
      stopThrustHum(state.audio);
    }
  } else {
    stopThrustHum(state.audio);
  }
  if (k.has('Space')) applyBrake(ship, dt);

  const scanResult = updateScan(state.scan, ship, state, dt);
  if (scanResult && scanResult.completed) {
    playPickupChime(state.audio);
  }

  const events = updateShip(ship, state, map, dt, state.time);
  for (const ev of events) {
    if (ev.type === 'asteroid') {
      addLogEntry(state.log, state.day, ev.text);
      playWarningBuzz(state.audio);
    } else if (ev.type === 'heat') {
      addLogEntry(state.log, state.day, ev.text);
    }
  }

  // Docking: slow and close to Meridian Station.
  if (!state.docked && tryDock(ship, state)) {
    playDockClunk(state.audio);
    state.dockMessageUntil = state.time + 5;
    if (currentSurveyPercent(state) === 100) {
      state.mode = 'summary';
      playWinFanfare(state.audio);
      stopThrustHum(state.audio);
    }
  }
  if (state.docked && Math.hypot(ship.x - STATION.x, ship.y - STATION.y) > STATION.dockRadius + 80) {
    state.docked = false;
  }
  if (state.time > state.dockMessageUntil) state.dockMessage = '';

  if (ship.hull <= 0) {
    endGame('Hull integrity zero. The KESTREL broke apart among the stars she came to chart.');
  } else if (ship.stranded && state.credits < TOW_COST) {
    endGame('Out of fuel, out of credits, out of luck. The Drift keeps another pilot.');
  }
  updateCamera();
}

let lastNow = 0;
function frame(now) {
  const dt = Math.min(0.05, lastNow ? (now - lastNow) / 1000 : 0.016);
  lastNow = now;
  if (state.mode === 'playing') step(dt);
  else state.time += dt; // Title and end screens still shimmer.
  if (state.mode === 'title' || state.mode === 'summary' || state.mode === 'gameover') updateCamera();
  render(ctx, state, map, canvas.width, canvas.height);
  requestAnimationFrame(frame);
}

function togglePause() {
  if (state.mode === 'playing') {
    state.mode = 'paused';
    stopThrustHum(state.audio);
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
  }
}

window.addEventListener('keydown', (ev) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.code)) {
    ev.preventDefault();
  }
  ensureAudio(state.audio);
  if (ev.code === 'Enter' && state.mode === 'title') {
    startGame();
    return;
  }
  if (ev.code === 'KeyR' && (state.mode === 'summary' || state.mode === 'gameover')) {
    restartGame();
    return;
  }
  if (ev.code === 'KeyP') {
    togglePause();
    return;
  }
  if (ev.code === 'KeyN') {
    setMuted(state.audio, !state.audio.muted);
    return;
  }
  if (ev.code === 'KeyM') {
    state.overview = !state.overview;
    updateCamera();
    return;
  }
  if (ev.code === 'KeyE' && state.mode === 'playing') {
    const site = state.nearestSite;
    if (site && !site.scanned && canScan(state.ship, site)) {
      if (startScan(state.scan, state.ship, site)) playScanPing(state.audio);
    }
    return;
  }
  if (ev.code === 'KeyT' && state.mode === 'playing' && state.ship.stranded) {
    if (callTow(state.ship, state)) {
      addLogEntry(state.log, state.day, 'Tow called: 40 credits, one very smug rescue tug, home by dinner.');
      playDockClunk(state.audio);
    }
    return;
  }
  state.keys.add(ev.code);
});
window.addEventListener('keyup', (ev) => {
  state.keys.delete(ev.code);
});

canvas.addEventListener('click', (ev) => {
  ensureAudio(state.audio);
  if (state.mode === 'title') {
    startGame();
    return;
  }
  if (state.mode !== 'playing' || state.overview) return;
  const rect = canvas.getBoundingClientRect();
  const world = screenToWorld(state.camera, ev.clientX - rect.left, ev.clientY - rect.top);
  state.navTarget = { x: world.x, y: world.y };
  playClick(state.audio);
});

canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  if (state.overview) return;
  const factor = ev.deltaY < 0 ? 1.12 : 0.89;
  state.camera.zoom = Math.max(0.5, Math.min(2, state.camera.zoom * factor));
}, { passive: false });

// ---- deterministic screenshot scenes -------------------------------------
// Each scene sets the state directly (no simulated play), so the capture is
// the same every load. Used by the screenshot runner, not by players.
function setupScene(scene) {
  if (scene === 'flight') {
    startGame();
    const vesta = SITES.find((s) => s.id === 'vesta-rock');
    const cinder = SITES.find((s) => s.id === 'cinder-flats');
    vesta.scanned = true;
    cinder.scanned = true;
    state.scannedCount = 2;
    state.resources = { he3: 4, ice: 3, alloy: 16, xeno: 0 };
    state.samples = 23;
    state.credits = 48;
    state.day = 3;
    state.dayTimer = 90;
    state.ship.x = 1700;
    state.ship.y = 1280;
    state.ship.vx = -140;
    state.ship.vy = -80;
    state.ship.angle = Math.atan2(-80, -140);
    state.ship.fuel = 71;
    state.ship.hull = 92;
    state.navTarget = { x: 1250, y: 950 };
    addLogEntry(state.log, 3, 'Cinder Flats (desert world): Amber dunes under a thin, tired sky. Yield: 7 Alloys, 3 Water Ice. Pilot: "Sand. Everywhere. The vents will never forgive me."');
    addLogEntry(state.log, 2, 'Vesta Rock (rocky planet): A pockmarked rock with veins of raw alloy. Yield: 9 Alloys, 4 Helium-3. Pilot: "Geology note: it is a rock. A very honest rock."');
    updateCamera();
  } else if (scene === 'scan') {
    startGame();
    const vesta = SITES.find((s) => s.id === 'vesta-rock');
    vesta.scanned = true;
    state.scannedCount = 1;
    state.resources = { he3: 4, ice: 0, alloy: 9, xeno: 0 };
    state.samples = 13;
    state.credits = 20;
    state.day = 4;
    state.dayTimer = 135;
    const glace = SITES.find((s) => s.id === 'glace-moon');
    state.ship.x = glace.x + glace.radius + 60;
    state.ship.y = glace.y + 20;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.fuel = 88;
    state.ship.hull = 100;
    state.scan.site = glace;
    state.scan.progress = 0.62;
    state.scan.active = true;
    addLogEntry(state.log, 2, 'Vesta Rock (rocky planet): A pockmarked rock with veins of raw alloy. Yield: 9 Alloys, 4 Helium-3. Pilot: "Geology note: it is a rock. A very honest rock."');
    updateCamera();
  } else if (scene === 'docked') {
    for (const site of SITES) site.scanned = true;
    state.scannedCount = SITES.length;
    state.mode = 'summary';
    state.credits = 312;
    state.day = 11;
    state.dayTimer = 450;
    state.ship.fuel = 100;
    state.ship.hull = 86;
    state.ship.x = STATION.x;
    state.ship.y = STATION.y + 150;
    addLogEntry(state.log, 11, 'Quiet Garden (garden world): A green world that should not be here. It is. Yield: 9 Water Ice, 2 Xenocrystals. Pilot: "Grass. Actual grass. I sat down for a minute."');
    addLogEntry(state.log, 10, 'The Anomaly (anomaly): It does not behave like the others. It hums. Yield: 6 Xenocrystals, 3 Helium-3. Pilot: "It hummed my name. I am choosing to find that flattering."');
    updateCamera();
  }
  // 'title' (or anything else) is the default: title screen over the map.
}

// ---- scripted self-test ----------------------------------------------------
// ?test=1 drives the real game code in the browser: thrust, a full 14-site
// survey, an asteroid hit, the red giant's heat, docking, and the win
// screen. Results land in document.title and #test-result for the runner.
async function runSelfTest() {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail || '' });
  const stepN = (n) => { for (let i = 0; i < n; i += 1) step(1 / 60); };

  check('title-shown', state.mode === 'title', `mode=${state.mode}`);
  startGame();
  check('start', state.mode === 'playing', `mode=${state.mode}`);

  const x0 = state.ship.x;
  const y0 = state.ship.y;
  state.keys.add('KeyD');
  stepN(120);
  state.keys.delete('KeyD');
  check('ship-moves', Math.hypot(state.ship.x - x0, state.ship.y - y0) > 50,
    `moved ${Math.round(Math.hypot(state.ship.x - x0, state.ship.y - y0))} units`);

  let scannedOk = true;
  for (const site of SITES) {
    state.ship.x = site.x + site.radius + 55;
    state.ship.y = site.y + 15;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.fuel = Math.max(state.ship.fuel, 20);
    const started = startScan(state.scan, state.ship, site);
    if (!started) { scannedOk = false; results.push({ name: `scan-start-${site.id}`, ok: false, detail: 'could not start' }); continue; }
    let guard = 0;
    while (state.scan.active && guard < 400) { step(1 / 60); guard += 1; }
    if (!site.scanned) scannedOk = false;
  }
  check('all-sites-scanned', scannedOk && state.scannedCount === 14,
    `scanned=${state.scannedCount}`);
  check('survey-100', currentSurveyPercent(state) === 100,
    `survey=${currentSurveyPercent(state)}%`);
  check('log-grows', state.log.length >= 14, `log entries=${state.log.length}`);
  check('samples-collected', state.samples > 0, `samples=${state.samples}`);

  // Asteroid collision chips the hull.
  const hullBeforeRock = state.ship.hull;
  const rock = map.asteroids[0];
  state.ship.x = rock.x;
  state.ship.y = rock.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.invulnerableUntil = 0;
  stepN(5);
  check('asteroid-hurts', state.ship.hull < hullBeforeRock,
    `hull ${Math.round(hullBeforeRock)} -> ${Math.round(state.ship.hull)}`);

  // The red giant's heat drains the hull.
  const ember = { x: 4900, y: 3300 };
  state.ship.x = ember.x + 200;
  state.ship.y = ember.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  const hullBeforeHeat = state.ship.hull;
  stepN(180);
  check('heat-hurts', state.ship.hull < hullBeforeHeat,
    `hull ${Math.round(hullBeforeHeat)} -> ${Math.round(state.ship.hull)}`);

  // Docking refuels, repairs and sells; with 100% survey it wins the run.
  const creditsBefore = state.credits;
  state.ship.x = STATION.x + 60;
  state.ship.y = STATION.y + 40;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.fuel = 12;
  state.ship.hull = 48;
  stepN(10);
  check('docking-refuels', state.ship.fuel === 100, `fuel=${Math.round(state.ship.fuel)}`);
  check('docking-repairs', state.ship.hull === 100, `hull=${Math.round(state.ship.hull)}`);
  check('docking-sells', state.credits > creditsBefore,
    `credits ${creditsBefore} -> ${state.credits}`);
  check('survey-complete-summary', state.mode === 'summary', `mode=${state.mode}`);

  const passed = results.every((r) => r.ok);
  const failed = results.filter((r) => !r.ok).map((r) => r.name).join(',');
  document.title = passed ? 'MERIDIAN_TEST_PASS' : `MERIDIAN_TEST_FAIL ${failed}`;
  const el = document.getElementById('test-result');
  if (el) el.textContent = JSON.stringify(results);
  console.log(`MERIDIAN_TEST ${passed ? 'PASS' : 'FAIL'}`, JSON.stringify(results));
}

// Test hooks for the runner and for curious players. The runner drives the
// game through runSelfTest; nothing here is part of the shipped game loop.
window.MERIDIAN = { get state() { return state; }, step, startGame, restartGame, runSelfTest };

const scene = params.get('scene');
if (scene) setupScene(scene);
if (params.get('test') === '1') {
  // Let the first frame paint, then drive the game.
  requestAnimationFrame(() => setTimeout(runSelfTest, 300));
}
requestAnimationFrame(frame);
