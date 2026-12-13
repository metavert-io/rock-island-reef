// The sound, made live with Web Audio (no recordings): under water the diver's regulator (a hiss drawn in on each breath,
// a rumble of bubbles on each breath out, pops as they go), the reef's crackle of snapping shrimp all round, a parrotfish's
// crunch when one bites the rock near you, now and then a boat's engine passing overhead; above water, waves lapping at the
// rocks, wind, and birds in the jungle. Going under muffles the air's sounds and brings up the water's. Starts on the first
// click (browsers ask for a gesture); M mutes.
export function createAudio() {
  let ctx = null, master = null, started = false, muted = false;
  const N = {};
  const noiseBuffer = (seconds = 2, colour = 'white') => {
    const len = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (colour === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    return b;
  };
  const loopNoise = (colour, gain, filter) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(3, colour); s.loop = true;
    const f = ctx.createBiquadFilter(); Object.assign(f, { type: filter.type }); f.frequency.value = filter.f; f.Q.value = filter.q ?? 0.7;
    const g = ctx.createGain(); g.gain.value = gain; s.connect(f).connect(g); s.start(); return { s, f, g };
  };
  function start() {
    if (started) return; started = true;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    // two beds: the air (muffled under water) and the water
    N.air = ctx.createGain(); N.airLP = ctx.createBiquadFilter(); N.airLP.type = 'lowpass'; N.airLP.frequency.value = 18000; N.air.connect(N.airLP).connect(master);
    N.water = ctx.createGain(); N.water.gain.value = 0; N.water.connect(master);
    // air: surf lapping (brown noise swelling and falling), wind (high noise, slow gusts)
    N.surf = loopNoise('brown', 0.25, { type: 'lowpass', f: 600 }); N.surf.g.connect(N.air);
    N.wind = loopNoise('white', 0.025, { type: 'bandpass', f: 900, q: 0.4 }); N.wind.g.connect(N.air);
    // water: the deep hum of the sea (very low), the shrimp crackle comes in clicks (below)
    N.hum = loopNoise('brown', 0.18, { type: 'lowpass', f: 180 }); N.hum.g.connect(N.water);
    N.click = noiseBuffer(0.02, 'white');
    N.reg = ctx.createGain(); N.reg.connect(master);
  }
  // a short burst through a filter, panned (a click, a pop, a crunch)
  const burst = (dest, { f = 4000, q = 2, gain = 0.2, dur = 0.01, pan = 0, type = 'bandpass', at = 0 }) => {
    const s = ctx.createBufferSource(); s.buffer = N.click; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(), t = ctx.currentTime + at; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan; s.connect(fl).connect(g).connect(p).connect(dest); s.start(t); s.stop(t + dur + 0.05);
  };
  const tone = (dest, { f0, f1, dur, gain, pan = 0, at = 0, type = 'sine' }) => {
    const o = ctx.createOscillator(); o.type = type; const g = ctx.createGain(), t = ctx.currentTime + at; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan; o.connect(g).connect(p).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  };
  // the regulator: a breath in (a filtered hiss with the valve's whistle), a breath out (a burble of low noise and bubbles)
  function inhale() {
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(2.2, 'white'); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 1.2;
    const g = ctx.createGain(), t = ctx.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.25); g.gain.setValueAtTime(0.09, t + 1.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
    f.frequency.setValueAtTime(1800, t); f.frequency.linearRampToValueAtTime(2800, t + 1.8);
    s.connect(f).connect(g).connect(N.reg); s.start(t); s.stop(t + 2.1);
  }
  function exhale() {
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(2.8, 'brown'); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const am = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 17; lg.gain.value = 0.5; lfo.connect(lg).connect(am.gain); am.gain.value = 0.6;
    const g = ctx.createGain(), t = ctx.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.12); g.gain.setValueAtTime(0.45, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    s.connect(f).connect(am).connect(g).connect(N.reg); s.start(t); s.stop(t + 2.7); lfo.start(t); lfo.stop(t + 2.7);
    // bubbles popping and gurgling as they rise past the ears
    for (let k = 0; k < 26; k++) tone(N.reg, { f0: 300 + Math.random() * 500, f1: 600 + Math.random() * 900, dur: 0.05 + Math.random() * 0.06, gain: 0.03 + Math.random() * 0.03, pan: (Math.random() - 0.5) * 1.4, at: 0.2 + Math.random() * 2.2 });
  }
  let shrimpAcc = 0, birdT = 2, boatT = 25 + Math.random() * 30, boat = null, lastUnder = false;
  return {
    start, get started() { return started; },
    get muted() { return muted; },
    setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.1); },
    breath(kind) { if (!started || !lastUnder) return; kind === 'in' ? inhale() : exhale(); },
    // a parrotfish (or a bumphead) biting the rock this far away
    crunch(distance, pan = 0) { if (!started || !lastUnder || distance > 12) return; const g = Math.min(0.35, 0.8 / (1 + distance)); for (let k = 0; k < 5; k++) burst(N.water, { f: 1500 + Math.random() * 1500, q: 1.2, gain: g * (0.6 + Math.random() * 0.4), dur: 0.03, pan, at: k * 0.07 + Math.random() * 0.02 }); },
    step(dt, { under, depth, night, nearSurf }) {
      if (!started) return;
      const t = ctx.currentTime;
      if (under !== lastUnder) {
        // going under: the air muffled and lowered, the water's sounds up; surfacing: the other way, a splash
        N.airLP.frequency.setTargetAtTime(under ? 350 : 18000, t, 0.08); N.air.gain.setTargetAtTime(under ? 0.25 : 1, t, 0.1); N.water.gain.setTargetAtTime(under ? 1 : 0, t, 0.15);
        for (let k = 0; k < 14; k++) burst(master, { f: 800 + Math.random() * 3000, q: 0.8, gain: 0.08, dur: 0.12, pan: (Math.random() - 0.5), at: Math.random() * 0.4, type: 'bandpass' });
        lastUnder = under;
      }
      // the surf: swelling and falling, louder near the islands' rocks; wind gusting
      N.surf.g.gain.setTargetAtTime((0.12 + 0.18 * nearSurf) * (0.6 + 0.4 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1)), t, 0.3);
      N.wind.g.gain.setTargetAtTime(0.02 + 0.015 * Math.sin(t * 0.13), t, 0.5);
      if (under) {
        // snapping shrimp: a crackle of clicks all round, thicker on the reef, quieter at night's start (they go on all night)
        shrimpAcc += dt * (night ? 25 : 40) * Math.max(0.3, 1 - depth / 40);
        while (shrimpAcc > 1) { shrimpAcc -= 1; burst(N.water, { f: 3500 + Math.random() * 5000, q: 3, gain: 0.02 + Math.random() * 0.05, dur: 0.006 + Math.random() * 0.006, pan: Math.random() * 2 - 1, at: Math.random() * 0.03 }); }
        N.hum.g.gain.setTargetAtTime(0.14 + Math.min(depth, 30) * 0.004, t, 0.5);
      } else if (!night) {
        // birds in the jungle: a call now and then (a rising whistle, a trill)
        birdT -= dt;
        if (birdT < 0) { birdT = 1.5 + Math.random() * 5; const pan = Math.random() * 1.6 - 0.8, f = 1800 + Math.random() * 1800; if (Math.random() < 0.5) tone(N.air, { f0: f, f1: f * 1.6, dur: 0.25, gain: 0.03, pan }); else for (let k = 0; k < 6; k++) tone(N.air, { f0: f * 1.2, f1: f, dur: 0.06, gain: 0.025, pan, at: k * 0.08 }); }
      }
      // now and then a boat's engine passing overhead: a low drone rising and falling, crossing from one side to the other
      boatT -= dt;
      if (boatT < 0 && !boat) {
        boatT = 70 + Math.random() * 60;
        const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), T = ctx.currentTime, D = 18;
        o.type = 'sawtooth'; o.frequency.setValueAtTime(48, T); o.frequency.linearRampToValueAtTime(44, T + D); o2.type = 'square'; o2.frequency.setValueAtTime(97, T); o2.frequency.linearRampToValueAtTime(88, T + D);
        f.type = 'lowpass'; f.frequency.value = 260; g.gain.setValueAtTime(0.0001, T); g.gain.exponentialRampToValueAtTime(0.12, T + D * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, T + D);
        p.pan.setValueAtTime(-0.9, T); p.pan.linearRampToValueAtTime(0.9, T + D);
        o.connect(f); o2.connect(f); f.connect(g).connect(p).connect(master); o.start(T); o2.start(T); o.stop(T + D); o2.stop(T + D);
        boat = true; setTimeout(() => { boat = null; }, D * 1000);
      }
    },
  };
}
