// Lanternmere soundscape: every sound is synthesised with WebAudio, no audio files.
// A lazy AudioContext is created on the first user gesture; M mutes the whole mere.
let ctx = null, master = null, muted = false, ambienceStarted = false;

export function audioReady() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
  const compressor = ctx.createDynamicsCompressor();   // keeps splashes + jingles from clipping
  master.connect(compressor); compressor.connect(ctx.destination);
  startAmbience();
  return true;
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.linearRampToValueAtTime(muted ? 0 : 0.9, ctx.currentTime + 0.15);
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master); osc.start(t0); osc.stop(t0 + dur + 0.05);
}
function noise(dur, { gain = 0.2, from = 400, to = 1200, delay = 0, q = 0.8 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter); filter.connect(g); g.connect(master); src.start(t0);
}

// Gentle water: looped filtered noise breathing on a slow LFO, plus rare droplet plinks.
function startAmbience() {
  if (ambienceStarted || !ctx) return; ambienceStarted = true;
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0); let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; data[i] = last * 3.2; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 520;
  const g = ctx.createGain(); g.gain.value = 0.055;
  const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
  lfo.frequency.value = 0.09; lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain); lfoGain.connect(g.gain);
  src.connect(filter); filter.connect(g); g.connect(master); src.start(); lfo.start();
  const plink = () => { tone(900 + Math.random() * 900, 0.35, { gain: 0.025, slideTo: 500 }); setTimeout(plink, 4000 + Math.random() * 9000); };
  setTimeout(plink, 2500);
}

export const sfx = {
  cast(power = .5) { noise(0.3 + power * .3, { gain: 0.08 + power * .09, from: 420, to: 1400 + power * 1600 }); },
  splash(big = false) { noise(big ? 0.5 : 0.3, { gain: big ? 0.3 : 0.16, from: 900, to: 300 }); tone(220, 0.18, { gain: 0.05, slideTo: 90 }); },
  nibble()  { tone(660, 0.09, { type: 'triangle', gain: 0.1 }); },
  bite()    { tone(880, 0.12, { type: 'triangle', gain: 0.16 }); tone(1174, 0.16, { type: 'triangle', gain: 0.14, delay: 0.09 }); },
  hook()    { noise(0.18, { gain: 0.22, from: 1400, to: 500 }); tone(180, 0.2, { gain: 0.12, slideTo: 70 }); },
  reel()    { tone(1500 + Math.random() * 500, 0.03, { type: 'square', gain: 0.018 }); },
  strain()  { tone(90 + Math.random() * 40, 0.22, { type: 'sawtooth', gain: 0.035 }); },
  snap()    { noise(0.12, { gain: 0.3, from: 3000, to: 700 }); tone(1200, 0.3, { gain: 0.1, slideTo: 200 }); },
  escape()  { noise(0.4, { gain: 0.18, from: 700, to: 250 }); tone(392, 0.3, { gain: 0.07, slideTo: 262, delay: 0.05 }); },
  catchJingle(rare = 0) {
    const base = [523, 659, 784, 1046];
    base.forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.13, delay: i * 0.11 }));
    if (rare >= 2) [1318, 1568].forEach((f, i) => tone(f, 0.7, { type: 'triangle', gain: 0.12, delay: 0.45 + i * 0.14 }));
  },
  coin()    { tone(1568, 0.12, { type: 'square', gain: 0.05 }); tone(2093, 0.28, { type: 'square', gain: 0.045, delay: 0.07 }); },
  buy()     { sfx.coin(); tone(784, 0.3, { type: 'triangle', gain: 0.1, delay: 0.12 }); },
  deny()    { tone(196, 0.25, { type: 'triangle', gain: 0.1 }); },
  ui()      { tone(740, 0.07, { type: 'triangle', gain: 0.06 }); },
  dayEnd()  { [392, 330, 262].forEach((f, i) => tone(f, 0.8, { type: 'triangle', gain: 0.09, delay: i * 0.22 })); },
};
