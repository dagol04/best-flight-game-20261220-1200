// audio.js — everything is synthesised with WebAudio: a puttering prop,
// wind that rises with speed, ring chimes and soft thumps. No samples.

export function makeAudio() {
  let ctx = null, master = null, engineOsc = null, engineGain = null;
  let windSrc = null, windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();

    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 700;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();
    return true;
  }

  function tone(freq, dur, type = "sine", gain = 0.16, when = 0) {
    if (!ensure()) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    setMuted(m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.5;
      return muted;
    },
    update(throttle, speed, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + throttle * 88, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed / 1400) : 0, t, 0.15);
    },
    ring() { tone(880, 0.22, "sine", 0.18); tone(1318, 0.34, "sine", 0.14, 0.09); },
    miss() { tone(220, 0.3, "triangle", 0.12); },
    thump() { tone(64, 0.35, "sine", 0.3); },
    crash() { tone(48, 0.8, "sawtooth", 0.22); tone(90, 0.5, "square", 0.1, 0.05); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, "triangle", 0.16, i * 0.13)); },
    stallHorn() { tone(740, 0.16, "square", 0.05); },
  };
}
