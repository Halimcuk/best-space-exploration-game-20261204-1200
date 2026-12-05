// render.js — everything the player sees, drawn in code: the parallax
// starfield and nebulae, each system's planets in its own palette, the vector
// skiff KESTREL with her engine glow, the HUD (fuel, hull, credits, samples,
// survey %), the captain's log panel, and the title, pause, summary and
// game-over screens.

import { SYSTEMS, SITES, STATION, WORLD_WIDTH, WORLD_HEIGHT, RESOURCE_COLORS, RESOURCE_NAMES } from './starmap.js';
import { SHIP_RADIUS } from './ship.js';
import { scanRangeOf, currentSurveyPercent } from './scan.js';

export function worldToScreen(camera, x, y) {
  return { x: (x - camera.x) * camera.zoom, y: (y - camera.y) * camera.zoom };
}

export function screenToWorld(camera, sx, sy) {
  return { x: sx / camera.zoom + camera.x, y: sy / camera.zoom + camera.y };
}

function drawBackground(ctx, camera, map, time, w, h) {
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, w, h);
  // Nebulae drift almost not at all; they are the farthest thing there is.
  for (const neb of map.nebulae) {
    const p = worldToScreen(camera, neb.x, neb.y);
    const r = neb.r * camera.zoom;
    if (p.x < -r || p.y < -r || p.x > w + r || p.y > h + r) continue;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, neb.color + '55');
    g.addColorStop(1, neb.color + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Parallax stars: the far layer barely moves, the near layer follows most.
  for (const star of map.stars) {
    const par = 1 - star.layer * 0.22;
    const sx = ((star.x - camera.x * par) * camera.zoom) % w;
    const sy = ((star.y - camera.y * par) * camera.zoom) % h;
    const px = sx < 0 ? sx + w : sx;
    const py = sy < 0 ? sy + h : sy;
    const twinkle = 0.55 + 0.45 * Math.sin(time * 1.4 + star.tw);
    ctx.fillStyle = `rgba(230, 235, 255, ${0.35 + 0.5 * twinkle})`;
    ctx.fillRect(px, py, star.r, star.r);
  }
}

function drawStar(ctx, camera, system, time, w, h) {
  const p = worldToScreen(camera, system.x, system.y);
  const r = system.starRadius * camera.zoom;
  if (p.x < -r * 4 || p.y < -r * 4 || p.x > w + r * 4 || p.y > h + r * 4) return;
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
  g.addColorStop(0, system.glow);
  g.addColorStop(0.35, system.color + '88');
  g.addColorStop(1, system.color + '00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(p.x - r * 0.2, p.y - r * 0.2, 0, p.x, p.y, r);
  core.addColorStop(0, '#fff7e0');
  core.addColorStop(0.6, system.color);
  core.addColorStop(1, system.glow);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  if (camera.zoom > 0.3) {
    ctx.fillStyle = 'rgba(220, 225, 255, 0.75)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${system.name} System`, p.x, p.y + r + 18);
  }
}

function drawSite(ctx, camera, site, time, nearest, w, h) {
  const p = worldToScreen(camera, site.x, site.y);
  const r = Math.max(4, site.radius * camera.zoom);
  const margin = 140;
  if (p.x < -margin || p.y < -margin || p.x > w + margin || p.y > h + margin) return;
  if (site.kind === 'gas giant' || site.kind === 'gas giant storm') {
    // Banded giant: stacked translucent arcs read as weather bands.
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = site.palette + (i % 2 === 0 ? 'cc' : '77');
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + (i - 2) * r * 0.16, r, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = site.palette;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (site.kind === 'ring system') {
    ctx.strokeStyle = site.palette;
    ctx.lineWidth = Math.max(2, r * 0.22);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.9, r * 0.55, -0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = site.palette;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'derelict station') {
    ctx.strokeStyle = site.palette;
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - r, p.y - r * 0.5, r * 2, r);
    ctx.beginPath();
    ctx.moveTo(p.x - r * 1.6, p.y);
    ctx.lineTo(p.x + r * 1.6, p.y);
    ctx.stroke();
    ctx.fillStyle = '#ffb46a';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.5, p.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'anomaly') {
    const pulse = 0.7 + 0.3 * Math.sin(time * 3);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.4 * pulse);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.4, site.palette);
    g.addColorStop(1, site.palette + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 2.4 * pulse, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r);
    g.addColorStop(0, '#ffffff33');
    g.addColorStop(0.25, site.palette);
    g.addColorStop(1, '#0a0a14');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    if (site.kind === 'ice moon') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.7, p.y - r * 0.2);
      ctx.lineTo(p.x + r * 0.2, p.y + r * 0.5);
      ctx.moveTo(p.x - r * 0.2, p.y - r * 0.7);
      ctx.lineTo(p.x + r * 0.6, p.y - r * 0.1);
      ctx.stroke();
    }
    if (site.kind === 'asteroid field') {
      ctx.fillStyle = '#c9a582';
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * r * 0.6, p.y + Math.sin(a) * r * 0.6, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Scanned sites get a green tick ring; the nearest unscanned site gets a
  // pulsing survey marker so the player always knows where to go next.
  if (site.scanned) {
    ctx.strokeStyle = '#7ee2a0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2);
    ctx.stroke();
  } else if (nearest === site) {
    const pulse = 0.6 + 0.4 * Math.sin(time * 4);
    ctx.strokeStyle = `rgba(255, 215, 94, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (camera.zoom > 0.45 || nearest === site) {
    ctx.fillStyle = site.scanned ? '#9fdcb2' : '#e8ecff';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(site.scanned ? `${site.name} ✓` : site.name, p.x, p.y - r - 8);
  }
}

function drawStation(ctx, camera, time) {
  const p = worldToScreen(camera, STATION.x, STATION.y);
  const r = Math.max(6, STATION.radius * camera.zoom);
  ctx.strokeStyle = '#8fd0ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#8fd0ff';
  ctx.fillRect(p.x - r * 1.5, p.y - 2, r * 3, 4);
  ctx.fillRect(p.x - 2, p.y - r * 1.5, 4, r * 3);
  const blink = Math.sin(time * 2) > 0 ? '#ffd75e' : '#8fd0ff';
  ctx.fillStyle = blink;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
  ctx.fill();
  if (camera.zoom > 0.45) {
    ctx.fillStyle = '#cfe6ff';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Meridian Station — HOME', p.x, p.y - r - 10);
  }
}

function drawShip(ctx, camera, ship, time) {
  const p = worldToScreen(camera, ship.x, ship.y);
  const s = Math.max(0.7, camera.zoom);
  const blink = ship.invulnerableUntil > 0 && Math.floor(time * 10) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 10 + Math.random() * 8;
    const g = ctx.createRadialGradient(-14 * s, 0, 0, -14 * s, 0, flick * 1.6);
    g.addColorStop(0, '#ffd75e');
    g.addColorStop(0.5, '#ff8a3c88');
    g.addColorStop(1, '#ff8a3c00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(-14 * s, 0, flick * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = blink ? 0.35 : 1;
  // The KESTREL: a small dart skiff, drawn as one original vector shape.
  ctx.fillStyle = '#dfe6ff';
  ctx.strokeStyle = '#7f8fc9';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18 * s, 0);
  ctx.lineTo(-10 * s, 10 * s);
  ctx.lineTo(-5 * s, 0);
  ctx.lineTo(-10 * s, -10 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#59d6ff';
  ctx.beginPath();
  ctx.arc(4 * s, 0, 3 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (ship.overheating) {
    ctx.strokeStyle = 'rgba(255, 90, 46, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, SHIP_RADIUS * s + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawScanRing(ctx, camera, scan, time) {
  if (!scan.active || !scan.site) return;
  const site = scan.site;
  const p = worldToScreen(camera, site.x, site.y);
  const r = Math.max(10, (site.radius + 26) * camera.zoom);
  ctx.strokeStyle = 'rgba(127, 212, 217, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#7fd4d9';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + scan.progress * Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#cfeff2';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SCANNING ${site.name.toUpperCase()} ${Math.floor(scan.progress * 100)}%`, p.x, p.y - r - 12);
}

function drawNavTarget(ctx, camera, target) {
  if (!target) return;
  const p = worldToScreen(camera, target.x, target.y);
  ctx.strokeStyle = 'rgba(255, 215, 94, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
  ctx.moveTo(p.x - 16, p.y);
  ctx.lineTo(p.x - 6, p.y);
  ctx.moveTo(p.x + 6, p.y);
  ctx.lineTo(p.x + 16, p.y);
  ctx.moveTo(p.x, p.y - 16);
  ctx.lineTo(p.x, p.y - 6);
  ctx.moveTo(p.x, p.y + 6);
  ctx.lineTo(p.x, p.y + 16);
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label, text) {
  ctx.fillStyle = 'rgba(10, 14, 26, 0.85)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#e8ecff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w, y - 5);
}

function drawHud(ctx, state, w, h) {
  const ship = state.ship;
  const pad = 14;
  const panelW = 300;
  ctx.fillStyle = 'rgba(8, 11, 22, 0.72)';
  ctx.fillRect(pad, pad, panelW, 118);
  ctx.strokeStyle = 'rgba(140, 160, 220, 0.35)';
  ctx.strokeRect(pad, pad, panelW, 118);
  const fuelColor = ship.fuel < 20 ? '#ff5a3c' : '#59d6ff';
  const hullColor = ship.hull < 30 ? '#ff5a3c' : '#7ee2a0';
  bar(ctx, pad + 12, pad + 30, panelW - 24, 10, ship.fuel / 100, fuelColor, 'FUEL', `${Math.ceil(ship.fuel)}`);
  bar(ctx, pad + 12, pad + 58, panelW - 24, 10, ship.hull / 100, hullColor, 'HULL', `${Math.ceil(ship.hull)}`);
  ctx.fillStyle = '#e8ecff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`CREDITS  ${state.credits}`, pad + 12, pad + 86);
  ctx.fillText(`SAMPLES  ${state.samples}`, pad + 12, pad + 106);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd75e';
  ctx.fillText(`SURVEY ${currentSurveyPercent(state)}%`, pad + panelW - 12, pad + 86);
  ctx.fillStyle = '#e8ecff';
  ctx.fillText(`DAY ${state.day}`, pad + panelW - 12, pad + 106);

  // Resource satchel, under the HUD.
  const res = state.resources;
  let ry = pad + 138;
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  for (const kind of ['he3', 'ice', 'alloy', 'xeno']) {
    if (!res[kind]) continue;
    ctx.fillStyle = RESOURCE_COLORS[kind];
    ctx.beginPath();
    ctx.arc(pad + 20, ry - 4, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8ecff';
    ctx.fillText(`${RESOURCE_NAMES[kind]}: ${res[kind]}`, pad + 32, ry);
    ry += 18;
  }

  // Captain's log panel, right side, newest first.
  const logW = 330;
  const logH = Math.min(300, 44 + state.log.length * 0 + 220);
  ctx.fillStyle = 'rgba(8, 11, 22, 0.72)';
  ctx.fillRect(w - logW - pad, pad, logW, logH);
  ctx.strokeStyle = 'rgba(140, 160, 220, 0.35)';
  ctx.strokeRect(w - logW - pad, pad, logW, logH);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText("CAPTAIN'S LOG", w - logW, pad + 20);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#d7dcf2';
  let ly = pad + 40;
  const shown = state.log.slice(0, 6);
  if (shown.length === 0) {
    ctx.fillStyle = '#8a90ad';
    ctx.fillText('No entries yet. Fly to a site and press E to scan.', w - logW, ly, logW - 24);
  }
  for (const entry of shown) {
    const wrapped = wrapText(ctx, `Day ${entry.day} — ${entry.text}`, logW - 24);
    for (const line of wrapped.slice(0, 3)) {
      if (ly > pad + logH - 8) break;
      ctx.fillText(line, w - logW, ly, logW - 24);
      ly += 15;
    }
    ly += 6;
  }

  // Controls hint, bottom centre.
  ctx.fillStyle = 'rgba(8, 11, 22, 0.6)';
  const hint = 'WASD / arrows thrust · Space brake · Click to navigate · E scan · M map · P pause · N mute';
  ctx.font = '12px system-ui, sans-serif';
  const hw = ctx.measureText(hint).width + 20;
  ctx.fillRect((w - hw) / 2, h - 32, hw, 22);
  ctx.fillStyle = '#aab2cc';
  ctx.textAlign = 'center';
  ctx.fillText(hint, w / 2, h - 17);

  // Warnings.
  let warnY = h - 64;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (ship.overheating) {
    ctx.fillStyle = '#ff6a3c';
    ctx.fillText('WARNING: HULL OVERHEATING NEAR EMBER GIANT — PULL AWAY', w / 2, warnY);
    warnY -= 20;
  }
  if (ship.stranded) {
    ctx.fillStyle = '#ffd75e';
    if (state.credits >= 40) {
      ctx.fillText('OUT OF FUEL — PRESS T TO CALL A TOW (40 CREDITS)', w / 2, warnY);
    } else {
      ctx.fillText('OUT OF FUEL AND BROKE — THE DRIFT KEEPS YOU', w / 2, warnY);
    }
  }
  if (state.dockMessage) {
    ctx.fillStyle = '#7ee2a0';
    ctx.fillText(state.dockMessage, w / 2, h - 44);
  }
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function overlay(ctx, w, h, alpha) {
  ctx.fillStyle = `rgba(4, 6, 14, ${alpha})`;
  ctx.fillRect(0, 0, w, h);
}

function drawTitle(ctx, state, w, h) {
  overlay(ctx, w, h, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('MERIDIAN DRIFT', w / 2, h / 2 - 110);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('The Last Survey', w / 2, h / 2 - 74);
  ctx.fillStyle = '#c3c9e2';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('You are the pilot of the survey skiff KESTREL, the last ship charting', w / 2, h / 2 - 30);
  ctx.fillText('six star systems nobody has fully mapped. Survey all 14 sites, then dock home.', w / 2, h / 2 - 8);
  ctx.fillStyle = '#9aa2bd';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — thrust    Space — brake    Click — navigate    E — scan    M — map    P — pause    N — mute', w / 2, h / 2 + 34);
  const blink = 0.6 + 0.4 * Math.sin(state.time * 3);
  ctx.fillStyle = `rgba(255, 215, 94, ${blink})`;
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO START SURVEY', w / 2, h / 2 + 78);
}

function drawPause(ctx, w, h) {
  overlay(ctx, w, h, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8ecff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('PAUSED', w / 2, h / 2);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#c3c9e2';
  ctx.fillText('Press P to keep flying', w / 2, h / 2 + 32);
}

function rankLine(state) {
  if (state.day <= 12 && state.ship.hull >= 80) return 'Rank S — Flawless Chart';
  if (state.day <= 20) return 'Rank A — Steady Hand';
  if (state.ship.hull >= 50) return 'Rank B — Battered But Home';
  return 'Rank C — The Drift Remembers You';
}

function drawSummary(ctx, state, w, h) {
  overlay(ctx, w, h, 0.78);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7ee2a0';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('SURVEY COMPLETE', w / 2, h / 2 - 120);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('All 14 sites logged. The Meridian Drift is charted, and the KESTREL came home.', w / 2, h / 2 - 82);
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    `Systems charted: 6 of 6`,
    `Sites logged: ${state.scannedCount} of 14`,
    `Survey: ${currentSurveyPercent(state)}%`,
    `Days on mission: ${state.day}`,
    `Credits banked: ${state.credits}`,
    `Hull remaining: ${Math.ceil(state.ship.hull)}%`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 - 44 + i * 26));
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(rankLine(state), w / 2, h / 2 + 130);
  ctx.fillStyle = '#9aa2bd';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Press R to fly again', w / 2, h / 2 + 162);
}

function drawGameOver(ctx, state, w, h) {
  overlay(ctx, w, h, 0.78);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a3c';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('THE DRIFT KEEPS THE KESTREL', w / 2, h / 2 - 60);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(state.gameOverReason || 'The run is over.', w / 2, h / 2 - 18);
  ctx.fillStyle = '#c3c9e2';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Sites logged: ${state.scannedCount} of 14 · Survey ${currentSurveyPercent(state)}% · Day ${state.day}`, w / 2, h / 2 + 16);
  ctx.fillStyle = '#9aa2bd';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Press R to fly again', w / 2, h / 2 + 56);
}

export function render(ctx, state, map, w, h) {
  const camera = state.camera;
  const time = state.time;
  drawBackground(ctx, camera, map, time, w, h);
  // World edge, faintly, so the map reads as a bounded chart.
  const tl = worldToScreen(camera, 0, 0);
  const br = worldToScreen(camera, WORLD_WIDTH, WORLD_HEIGHT);
  ctx.strokeStyle = 'rgba(140, 160, 220, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
  for (const system of SYSTEMS) drawStar(ctx, camera, system, time, w, h);
  drawStation(ctx, camera, time);
  // Asteroids tumble over the Scrap Field.
  for (const rock of map.asteroids) {
    const p = worldToScreen(camera, rock.x, rock.y);
    const r = Math.max(2, rock.r * camera.zoom);
    if (p.x < -r || p.y < -r || p.x > w + r || p.y > h + r) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(rock.rot);
    ctx.fillStyle = '#8a6a55';
    ctx.strokeStyle = '#5d4636';
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.6);
    ctx.lineTo(r * 0.4, -r);
    ctx.lineTo(r, r * 0.3);
    ctx.lineTo(-r * 0.3, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  const nearest = state.nearestSite;
  for (const site of SITES) drawSite(ctx, camera, site, time, nearest, w, h);
  drawScanRing(ctx, camera, state.scan, time);
  drawNavTarget(ctx, camera, state.navTarget);
  drawShip(ctx, camera, state.ship, time);
  if (state.mode === 'playing' || state.mode === 'paused' || state.mode === 'docked') {
    drawHud(ctx, state, w, h);
  }
  if (state.mode === 'title') drawTitle(ctx, state, w, h);
  if (state.mode === 'paused') drawPause(ctx, w, h);
  if (state.mode === 'summary') drawSummary(ctx, state, w, h);
  if (state.mode === 'gameover') drawGameOver(ctx, state, w, h);
}
