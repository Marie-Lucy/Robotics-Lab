/**
 * Tiny procedural sound effects with the Web Audio API: no audio files.
 * Every call is wrapped so a missing or blocked AudioContext is silent.
 */
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  try {
    if (!ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function noiseBuffer(a: AudioContext, seconds: number) {
  const b = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * seconds)), a.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function tone(a: AudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = "sine") {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** A part snapping into its footprint: a short plastic click and a soft thump. */
export function sfxSnap() {
  const a = ac();
  if (!a) return;
  try {
    const t = a.currentTime;
    const src = a.createBufferSource();
    src.buffer = noiseBuffer(a, 0.04);
    const f = a.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 3200;
    f.Q.value = 1.4;
    const g = a.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t);
    tone(a, 140, t, 0.09, 0.25);
  } catch {
    /* sound is optional */
  }
}

/** A wrong spot: a low, soft "boop" that slides down. */
export function sfxMiss() {
  const a = ac();
  if (!a) return;
  try {
    const t = a.currentTime;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(180, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 0.25);
  } catch {
    /* sound is optional */
  }
}

/** Solder sizzle: filtered noise that runs until the returned stop() is called. */
export function sfxSizzle(): () => void {
  const a = ac();
  if (!a) return () => {};
  try {
    const t = a.currentTime;
    const src = a.createBufferSource();
    src.buffer = noiseBuffer(a, 1);
    src.loop = true;
    const f = a.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 2400;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.08);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t);
    return () => {
      try {
        const e = a.currentTime;
        g.gain.cancelScheduledValues(e);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), e);
        g.gain.exponentialRampToValueAtTime(0.0001, e + 0.12);
        src.stop(e + 0.15);
      } catch {
        /* already stopped */
      }
    };
  } catch {
    return () => {};
  }
}

/** Joint done: a tiny bright tick. */
export function sfxJoint() {
  const a = ac();
  if (!a) return;
  try {
    tone(a, 1760, a.currentTime, 0.07, 0.06);
  } catch {
    /* sound is optional */
  }
}

/** Board powers on: a rising three-note chime. */
export function sfxPowerOn() {
  const a = ac();
  if (!a) return;
  try {
    const t = a.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => tone(a, f, t + i * 0.11, 0.5, 0.12));
  } catch {
    /* sound is optional */
  }
}
