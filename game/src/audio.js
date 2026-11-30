// Lanternfall — procedural WebAudio sounds. No audio files: every sound is
// synthesized from oscillators and filtered noise. The context is created
// only after the first user gesture; if audio is blocked the game stays
// silent and keeps running.
export function createAudio() {
  let ctx = null;
  let master = null;
  let drone = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
      return true;
    } catch (e) {
      return false;
    }
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!ensure()) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, cutoff, gain) {
    if (!ensure()) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff || 1200;
    const g = ctx.createGain();
    g.gain.value = gain || 0.25;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.18, 990);
    },
    chop() {
      noiseBurst(0.08, 900, 0.3);
      tone(140, 0.08, 'triangle', 0.2, 90);
    },
    swing() {
      noiseBurst(0.06, 2400, 0.12);
    },
    hit() {
      tone(180, 0.1, 'square', 0.16, 110);
      noiseBurst(0.07, 700, 0.22);
    },
    hurt() {
      tone(220, 0.25, 'sawtooth', 0.16, 110);
    },
    craft() {
      tone(523, 0.12, 'sine', 0.18);
      setTimeout(() => tone(784, 0.16, 'sine', 0.18), 90);
    },
    cook() {
      noiseBurst(0.25, 500, 0.2);
      tone(392, 0.2, 'sine', 0.14, 523);
    },
    eat() {
      noiseBurst(0.1, 800, 0.2);
      setTimeout(() => noiseBurst(0.1, 800, 0.18), 130);
    },
    kill() {
      tone(330, 0.2, 'triangle', 0.16, 110);
      noiseBurst(0.2, 500, 0.18);
    },
    nightDrone() {
      if (!ensure()) return;
      if (drone) return;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 55;
      const g = ctx.createGain();
      g.gain.value = 0.05;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lg = ctx.createGain();
      lg.gain.value = 0.02;
      lfo.connect(lg);
      lg.connect(g.gain);
      osc.connect(g);
      g.connect(master);
      osc.start();
      lfo.start();
      drone = { osc, lfo, g };
    },
    stopDrone() {
      if (!drone) return;
      try {
        drone.osc.stop();
        drone.lfo.stop();
      } catch (e) {
        /* already stopped */
      }
      drone = null;
    },
    bird() {
      const f = 2200 + Math.random() * 1200;
      tone(f, 0.08, 'sine', 0.06, f * 1.4);
      setTimeout(() => tone(f * 1.2, 0.06, 'sine', 0.05, f * 0.9), 110);
    },
  };
}
