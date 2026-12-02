// Sound, synthesised with WebAudio: no audio files, no network. An engine hum that rises
// with speed, a filtered-noise drift hiss, and beeps for the countdown and the finish.
// Everything is guarded: if the browser refuses audio, the game stays silent, never broken.

export function createAudio() {
  return {
    ctx: null,
    engineOsc: null,
    engineGain: null,
    driftNoise: null,
    driftGain: null,
    enabled: false,
  };
}

/** Call from a user gesture (a key press, a click) to unlock audio. */
export function unlockAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 420;
    osc.connect(low);
    low.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    audio.engineOsc = osc;
    audio.engineGain = gain;

    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start();
    audio.driftNoise = noise;
    audio.driftGain = noiseGain;
    audio.enabled = true;
  } catch {
    audio.ctx = null;
    audio.enabled = false;
  }
}

/** The engine follows the player's speed; the drift hiss follows the slide. */
export function updateAudio(audio, speed, drift, boosting) {
  if (!audio.enabled || !audio.ctx) return;
  const t = audio.ctx.currentTime;
  const rev = 55 + Math.abs(speed) * 0.32 + (boosting > 0 ? 45 : 0);
  audio.engineOsc.frequency.setTargetAtTime(rev, t, 0.05);
  audio.engineGain.gain.setTargetAtTime(Math.abs(speed) > 20 ? 0.045 : 0, t, 0.1);
  audio.driftGain.gain.setTargetAtTime(drift > 0.35 ? 0.05 * drift : 0, t, 0.08);
}

/** One short beep: the countdown lights and the finish. */
export function beep(audio, freq, seconds, when = 0) {
  if (!audio.enabled || !audio.ctx) return;
  try {
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.06, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  } catch {
    // A beep is never worth breaking the race over.
  }
}

export function countdownBeeps(audio) {
  beep(audio, 440, 0.12, 0);
  beep(audio, 440, 0.12, 0.7);
  beep(audio, 440, 0.12, 1.4);
  beep(audio, 880, 0.35, 2.1);
}

export function finishBeeps(audio) {
  beep(audio, 523, 0.14, 0);
  beep(audio, 659, 0.14, 0.16);
  beep(audio, 784, 0.3, 0.32);
}
