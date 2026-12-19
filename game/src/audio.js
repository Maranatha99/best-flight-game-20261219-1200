// Generated Web Audio: radial engine, wind rush, scoop spray, splash,
// alarm and UI chimes. No audio files, no network. Starts lazily on the
// first user gesture (browser autoplay rules); M mutes.

let ctx = null;
let master = null;
let engineOsc = null, engineGain = null, engineFilter = null;
let windGain = null;
let muted = false;

function noiseBuffer(seconds = 2) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

  // Engine: detuned saws through a lowpass — a lazy radial burble.
  engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 62;
  const sub = ctx.createOscillator();
  sub.type = 'square';
  sub.frequency.value = 31;
  const subGain = ctx.createGain();
  subGain.gain.value = 0.5;
  engineOsc.connect(engineFilter);
  sub.connect(subGain).connect(engineFilter);
  engineFilter.connect(engineGain).connect(master);
  engineOsc.start(); sub.start();

  // Wind: looped noise, band-passed, gain follows airspeed.
  const windSrc = ctx.createBufferSource();
  windSrc.buffer = noiseBuffer(3);
  windSrc.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 720;
  windFilter.Q.value = 0.55;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  windSrc.connect(windFilter).connect(windGain).connect(master);
  windSrc.start();
}

// Called every frame while flying; cheap parameter ramps only.
export function engineSound(throttle, knots, scooping) {
  if (!ctx) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(54 + throttle * 74, t, 0.09);
  engineFilter.frequency.setTargetAtTime(340 + throttle * 760, t, 0.09);
  engineGain.gain.setTargetAtTime(0.05 + throttle * 0.11, t, 0.12);
  windGain.gain.setTargetAtTime(Math.min(0.16, knots / 1400) + (scooping ? 0.07 : 0), t, 0.15);
}

export function quietEngine() {
  if (!ctx) return;
  const t = ctx.currentTime;
  engineGain.gain.setTargetAtTime(0, t, 0.2);
  windGain.gain.setTargetAtTime(0, t, 0.2);
}

function burst({ freq = 900, q = 0.7, dur = 0.5, gain = 0.3, type = 'bandpass', sweepTo = null }) {
  if (!ctx || muted) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(1);
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  src.connect(filter).connect(g).connect(master);
  src.start();
  src.stop(ctx.currentTime + dur + 0.05);
}

export const splashSound = () => burst({ freq: 1400, sweepTo: 320, dur: 0.85, gain: 0.42 });
export const dropSound = () => burst({ freq: 500, sweepTo: 1800, dur: 0.45, gain: 0.2 });
export const thudSound = () => burst({ freq: 130, q: 1.4, dur: 0.4, gain: 0.5, type: 'lowpass' });

export function chime(notes = [660, 880, 990]) {
  if (!ctx || muted) return;
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    const start = ctx.currentTime + i * 0.11;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
    osc.connect(g).connect(master);
    osc.start(start); osc.stop(start + 0.55);
  });
}

export function alarm() {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = 1175;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.05, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
  osc.connect(g).connect(master);
  osc.start(); osc.stop(ctx.currentTime + 0.18);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;
