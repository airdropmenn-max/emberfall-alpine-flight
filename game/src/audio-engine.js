// audio-engine.js — every sound is synthesised live with WebAudio: the
// radial engine hum tracks throttle, wind rises with airspeed, and rings,
// cargo, switches and touchdowns each get their own small voice. Nothing is
// loaded from disk or network, and nothing starts before the pilot's first
// key press or click (browser autoplay rules).

export function createAudioEngine() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, windFilter = null;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    // Engine: two detuned saws through a lowpass, plus a sub sine thump.
    engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    const osc2 = ctx.createOscillator(); osc2.type = 'square';
    const sub = ctx.createOscillator(); sub.type = 'sine';
    engineOsc.connect(engineFilter); osc2.connect(engineFilter); sub.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start(); osc2.start(); sub.start();
    engineOsc._partner = osc2; engineOsc._sub = sub; engineOsc._filter = engineFilter;

    // Wind: looped filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(ctx.destination);
    noise.start();
    engineOsc._noiseBuffer = buffer;
  }

  function update(flight) {
    if (!ctx || !engineOsc) return;
    const t = ctx.currentTime;
    const rpm = 38 + flight.throttle * 74 + flight.speed * 0.12;
    engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    engineOsc._partner.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.08);
    engineOsc._sub.frequency.setTargetAtTime(rpm * 0.5, t, 0.08);
    engineOsc._filter.frequency.setTargetAtTime(320 + flight.throttle * 900, t, 0.1);
    engineGain.gain.setTargetAtTime(flight.crashed ? 0.0 : 0.028 + flight.throttle * 0.05, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.09, flight.speed * 0.0009), t, 0.15);
    windFilter.frequency.setTargetAtTime(480 + flight.speed * 9, t, 0.15);
  }

  function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function thud(strength = 1) {
    if (!ctx) return;
    const src = ctx.createBufferSource(); src.buffer = engineOsc._noiseBuffer;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.34 * strength, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.42);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(); src.stop(ctx.currentTime + 0.45);
    tone(58, 0.35, 'sine', 0.2 * strength, 0, 34);
  }

  return {
    ensureStarted, update,
    ringChime() { tone(880, 0.34, 'sine', 0.13); tone(1318, 0.5, 'sine', 0.11, 0.09); },
    stageFanfare() { [523, 659, 784].forEach((f, i) => tone(f, 0.42, 'triangle', 0.12, i * 0.11)); },
    cargoRelease() { tone(320, 0.5, 'sine', 0.09, 0, 140); },
    cargoLanded(good) { thud(0.55); if (good) { tone(784, 0.3, 'sine', 0.11, 0.12); tone(1046, 0.44, 'sine', 0.11, 0.24); } },
    switchClick() { tone(1450, 0.05, 'square', 0.045); },
    stallBeep() { tone(1180, 0.13, 'square', 0.05); },
    touchdownThud(sink) { thud(Math.min(1.4, 0.35 + sink * 0.24)); },
    crash() { thud(1.5); tone(90, 0.9, 'sawtooth', 0.16, 0, 30); },
  };
}
