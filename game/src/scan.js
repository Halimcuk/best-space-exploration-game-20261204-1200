// scan.js — scanning a survey site and the captain's log. A scan takes a
// few seconds, costs a little fuel, and writes one entry: what the site is,
// what it holds, and one dry line from the pilot. Scanned sites yield the
// resources that become the score.

import { SITES, RESOURCE_NAMES, surveyPercent } from './starmap.js';

export const SCAN_SECONDS = 3;
export const SCAN_FUEL_COST = 2;

export function createScan() {
  return {
    site: null,
    progress: 0,
    active: false,
  };
}

export function createLog() {
  return [];
}

// Newest first, capped so the panel never grows past the screen.
export function addLogEntry(log, day, text) {
  log.unshift({ day, text });
  if (log.length > 40) log.length = 40;
}

export function scanRangeOf(site) {
  return site.radius + 110;
}

export function canScan(ship, site) {
  if (!site) return false;
  const d = Math.hypot(ship.x - site.x, ship.y - site.y);
  return d < scanRangeOf(site);
}

export function startScan(scan, ship, site) {
  if (scan.active || !site || site.scanned) return false;
  if (!canScan(ship, site)) return false;
  if (ship.fuel < SCAN_FUEL_COST) return false;
  scan.site = site;
  scan.progress = 0;
  scan.active = true;
  return true;
}

function resourceSummary(site) {
  return Object.entries(site.resources)
    .map(([kind, count]) => `${count} ${RESOURCE_NAMES[kind]}`)
    .join(', ');
}

export function completeScan(scan, state) {
  const site = scan.site;
  if (!site) return;
  site.scanned = true;
  state.scannedCount += 1;
  for (const [kind, count] of Object.entries(site.resources)) {
    state.resources[kind] = (state.resources[kind] || 0) + count;
    state.samples += count;
  }
  const entry = `${site.name} (${site.kind}): ${site.blurb} Yield: ${resourceSummary(site)}. Pilot: "${site.quip}"`;
  addLogEntry(state.log, state.day, entry);
  scan.site = null;
  scan.progress = 0;
  scan.active = false;
}

// Advance an active scan; the ship must hold position near the site, and
// the scan is cancelled if it drifts too far away.
export function updateScan(scan, ship, state, dt) {
  if (!scan.active || !scan.site) return null;
  if (!canScan(ship, scan.site)) {
    const name = scan.site.name;
    scan.site = null;
    scan.progress = 0;
    scan.active = false;
    return { cancelled: true, name };
  }
  scan.progress += dt / SCAN_SECONDS;
  if (scan.progress >= 1) {
    ship.fuel = Math.max(0, ship.fuel - SCAN_FUEL_COST);
    completeScan(scan, state);
    return { completed: true };
  }
  return null;
}

export function siteLabel(site) {
  return site.scanned ? `${site.name} — logged` : site.name;
}

export function currentSurveyPercent(state) {
  return surveyPercent(state.scannedCount);
}

export { SITES };
