// ship.js — the survey skiff KESTREL: thrust physics, braking, click-to-fly
// navigation steering, docking at Meridian Station, and the hazards that make
// the Drift a game instead of a tour: asteroid collisions, the red giant's
// heat, and fuel that only ever goes down until you dock.

import { STATION, SYSTEMS } from './starmap.js';

export const SHIP_RADIUS = 14;
export const MAX_FUEL = 100;
export const MAX_HULL = 100;
export const TOW_COST = 40;

export function createShip() {
  return {
    x: STATION.x,
    y: STATION.y + 150,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    fuel: MAX_FUEL,
    hull: MAX_HULL,
    thrusting: false,
    invulnerableUntil: 0,
    overheating: false,
    stranded: false,
  };
}

function clampSpeed(ship, max) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > max) {
    ship.vx = (ship.vx / speed) * max;
    ship.vy = (ship.vy / speed) * max;
  }
}

// Thrust in the given world direction; burns fuel and caps the speed.
export function applyThrust(ship, dx, dy, dt) {
  if (ship.fuel <= 0) {
    ship.thrusting = false;
    return;
  }
  const len = Math.hypot(dx, dy) || 1;
  const accel = 340;
  ship.vx += (dx / len) * accel * dt;
  ship.vy += (dy / len) * accel * dt;
  ship.angle = Math.atan2(dy, dx);
  ship.fuel = Math.max(0, ship.fuel - 2.4 * dt);
  ship.thrusting = true;
  clampSpeed(ship, 260);
}

// Space brake: bleed velocity fast without burning fuel.
export function applyBrake(ship, dt) {
  const damp = Math.max(0, 1 - 3.2 * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  if (Math.hypot(ship.vx, ship.vy) < 4) {
    ship.vx = 0;
    ship.vy = 0;
  }
}

// Steer toward a clicked navigation target; returns true while still flying.
export function steerToTarget(ship, target, dt) {
  if (!target) return false;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 26) return false;
  applyThrust(ship, dx, dy, dt);
  return true;
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

export function nearStation(ship) {
  return Math.hypot(ship.x - STATION.x, ship.y - STATION.y) < STATION.dockRadius;
}

// Docked means close to the station and slow: refuel, repair, sell samples.
export function tryDock(ship, state) {
  if (!nearStation(ship) || shipSpeed(ship) > 60) return false;
  const sold = sellSamples(state);
  ship.fuel = MAX_FUEL;
  ship.hull = MAX_HULL;
  ship.vx = 0;
  ship.vy = 0;
  state.docked = true;
  state.dockMessage = sold > 0
    ? `Docked. Samples sold for ${sold} credits. Fuel and hull restored.`
    : 'Docked. Fuel and hull restored.';
  return true;
}

export function sellSamples(state) {
  const prices = { he3: 6, ice: 2, alloy: 4, xeno: 15 };
  let total = 0;
  for (const [kind, count] of Object.entries(state.resources)) {
    total += count * (prices[kind] || 0);
    state.resources[kind] = 0;
  }
  state.samples = 0;
  state.credits += total;
  return total;
}

// One physics step: integrate, drift the asteroids, and apply hazards.
// Returns a list of hazard events for the log and the warning lamp.
export function updateShip(ship, state, map, dt, now) {
  const events = [];
  ship.thrusting = false;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The Drift has edges; bounce softly off them instead of flying away.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > 6360) { ship.x = 6360; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > 4360) { ship.y = 4360; ship.vy = -Math.abs(ship.vy) * 0.5; }
  // Gentle drag so the skiff eventually coasts to a stop.
  const drag = Math.max(0, 1 - 0.12 * dt);
  ship.vx *= drag;
  ship.vy *= drag;

  // Asteroids tumble on, slowly.
  for (const rock of map.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
  }

  // Asteroid collision: chips the hull and shoves the ship away.
  if (now > ship.invulnerableUntil) {
    for (const rock of map.asteroids) {
      const d = Math.hypot(ship.x - rock.x, ship.y - rock.y);
      if (d < rock.r + SHIP_RADIUS) {
        ship.hull = Math.max(0, ship.hull - 6);
        ship.invulnerableUntil = now + 1.0;
        const push = Math.hypot(ship.x - rock.x, ship.y - rock.y) || 1;
        ship.vx += ((ship.x - rock.x) / push) * 160;
        ship.vy += ((ship.y - rock.y) / push) * 160;
        events.push({ type: 'asteroid', text: 'Hull scrape in the Scrap Field. Minus six integrity, plus one lesson.' });
        break;
      }
    }
  }

  // The red giant Ember cooks anything that crowds it.
  const ember = SYSTEMS.find((s) => s.name === 'Ember');
  const heatDist = Math.hypot(ship.x - ember.x, ship.y - ember.y);
  ship.overheating = heatDist < ember.starRadius + 300;
  if (ship.overheating) {
    ship.hull = Math.max(0, ship.hull - 1.6 * dt);
    if (Math.floor(now * 2) !== Math.floor((now - dt) * 2)) {
      events.push({ type: 'heat', text: 'WARNING: hull temperature climbing near Ember Giant.' });
    }
  }

  // Out of fuel far from home: drift, unless a tow can be afforded.
  ship.stranded = ship.fuel <= 0 && !nearStation(ship);
  return events;
}

// Call a tow back to Meridian Station. Costs credits, restores some fuel.
export function callTow(ship, state) {
  if (!ship.stranded || state.credits < TOW_COST) return false;
  state.credits -= TOW_COST;
  ship.x = STATION.x;
  ship.y = STATION.y + 150;
  ship.vx = 0;
  ship.vy = 0;
  ship.fuel = 50;
  ship.stranded = false;
  state.navTarget = null;
  return true;
}
