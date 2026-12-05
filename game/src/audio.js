// audio.js — every sound in the game is a tiny WebAudio blip made in code.
// No audio files, no network: a scan ping, a pickup chime, a warning buzz,
// a dock clunk, and a soft thrust shimmer. Mute with N.

export function createAudio() {
  return {
    ctx: null,
    muted: false,
    thrustOsc: null,
    thrustGain: null,
  };
}

// Lazily create the AudioContext on the first user gesture; headless or
// muted environments simply never get one, and nothing throws.
export function ensureAudio(audio) {
  if (audio.ctx || audio.muted) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
  } catch {
    audio.ctx = null;
  }
}

function blip(audio, freq, dur, type, vol, slideTo) {
  if (!audio.ctx || audio.muted) return;
  try {
    const t0 = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    // Sound is garnish; a failure here must never break the game.
  }
}

export function playScanPing(audio) {
  blip(audio, 880, 0.35, 'sine', 0.12, 1320);
}

export function playPickupChime(audio) {
  blip(audio, 660, 0.12, 'triangle', 0.12);
  setTimeout(() => blip(audio, 990, 0.18, 'triangle', 0.1), 90);
}

export function playWarningBuzz(audio) {
  blip(audio, 160, 0.3, 'sawtooth', 0.08, 110);
}

export function playDockClunk(audio) {
  blip(audio, 220, 0.18, 'square', 0.08, 140);
  setTimeout(() => blip(audio, 440, 0.22, 'sine', 0.1), 120);
}

export function playClick(audio) {
  blip(audio, 520, 0.07, 'sine', 0.08);
}

export function playWinFanfare(audio) {
  [523, 659, 784, 1046].forEach((f, i) => {
    setTimeout(() => blip(audio, f, 0.3, 'triangle', 0.1), i * 140);
  });
}

export function playLoseDrone(audio) {
  blip(audio, 220, 0.9, 'sawtooth', 0.07, 55);
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (muted && audio.thrustOsc) stopThrustHum(audio);
}

// A quiet continuous hum while the engines burn; started and stopped by the
// main loop so it never drones on a title screen.
export function startThrustHum(audio) {
  if (!audio.ctx || audio.muted || audio.thrustOsc) return;
  try {
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, audio.ctx.currentTime);
    gain.gain.setValueAtTime(0.035, audio.ctx.currentTime);
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start();
    audio.thrustOsc = osc;
    audio.thrustGain = gain;
  } catch {
    audio.thrustOsc = null;
  }
}

export function stopThrustHum(audio) {
  if (!audio.thrustOsc) return;
  try {
    audio.thrustOsc.stop();
  } catch {
    // Already stopped.
  }
  audio.thrustOsc = null;
  audio.thrustGain = null;
}
