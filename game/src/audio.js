// All sound is synthesised with WebAudio: a piston engine whose note follows
// the throttle, slipstream noise that grows with airspeed, and small musical
// cues for rings, drops, warnings and the landing. Nothing is loaded.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;
  let lastBeep = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseLength = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freq, seconds, type = 'sine', volume = 0.16, delay = 0, slideTo = null) {
    if (!ctx || muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
    update(throttle, speed, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const engineLevel = muted || !flying ? 0 : 0.028 + throttle * 0.075;
      engineGain.gain.setTargetAtTime(engineLevel, t, 0.09);
      engineOsc.frequency.setTargetAtTime(52 + throttle * 88 + speed * 0.22, t, 0.09);
      const windLevel = muted || !flying ? 0 : Math.min(0.11, Math.max(0, speed - 22) * 0.0018);
      windGain.gain.setTargetAtTime(windLevel, t, 0.15);
    },
    ring() { tone(880, 0.22, 'sine', 0.18); tone(1318, 0.34, 'sine', 0.16, 0.09); },
    pickup() { tone(660, 0.16, 'triangle', 0.16); tone(990, 0.24, 'triangle', 0.14, 0.08); },
    drop() { tone(520, 0.4, 'sine', 0.12, 0, 240); },
    thud() { tone(82, 0.35, 'sine', 0.3, 0, 38); tone(190, 0.12, 'square', 0.05); },
    crash() {
      tone(64, 0.9, 'sawtooth', 0.3, 0, 26);
      tone(140, 0.5, 'square', 0.14, 0.02, 40);
    },
    warning(now) {
      if (now - lastBeep < 0.85) return;
      lastBeep = now;
      tone(1175, 0.11, 'square', 0.055);
      tone(1175, 0.11, 'square', 0.055, 0.16);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, 'triangle', 0.17, i * 0.13));
    },
    click() { tone(740, 0.07, 'triangle', 0.1); },
  };
}
